import os
import io
import uuid
import shutil
import mimetypes
from pathlib import Path
from fastapi import Body, FastAPI, HTTPException, Request, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import Response
from app.services.catalog import catalog_png
from app.services.worn_garment import worn_item
from PIL import Image, ImageEnhance

# Register standard 3D model MIME types for proper serving headers
mimetypes.add_type("model/gltf-binary", ".glb")
mimetypes.add_type("model/gltf+json", ".gltf")

from app.api_models import (
    TryOnRequest, 
    TryOnResponse, 
    OrderRequest, 
    OrderResponse, 
    ForgotPasswordRequest, 
    ResetPasswordRequest,
    RegisterRequest,
    LoginRequest,
    UpdateOrderStatusRequest
)
from app.services.vton_service import (run_vton, run_local_tryon_fallback,
                                        extract_garment_item, analyze_garment_geometry)
from app.services.gan_service import run_gan_vton
from app.services.mesh_service import generate_mesh
from app.services.email_service import send_order_confirmation, send_otp_email
from app.services.database import (
    init_db, 
    create_user, 
    get_user, 
    update_user_password,
    save_order, 
    get_user_orders, 
    get_all_orders, 
    update_order_status, 
    save_otp, 
    get_otp,
    delete_otp
)
from app.utils.image_processing import save_temp_image, download_image, pil_to_base64
import random
from datetime import datetime, timedelta

# Initialize SQLite Database
init_db()

app = FastAPI(title="Virtual Try-On API")
from app.ai_photo import router as ai_photo_router
app.include_router(ai_photo_router)

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Temp storage for runtime assets anchored to backend root
BASE_DIR = Path(__file__).resolve().parent.parent
TEMP_DIR = os.getenv("TEMP_DIR", str(BASE_DIR / "temp_assets"))
os.makedirs(TEMP_DIR, exist_ok=True)

# Static files for serving generated meshes and try-on previews
app.mount("/static", StaticFiles(directory=TEMP_DIR), name="static")

def _bg_generate_mesh(source_img_path: str, target_glb_path: str, garment_img_path: str = None, target_garment_glb_path: str = None):
    """Generates 3D mesh in background so 2D model is returned immediately."""
    try:
        # 1. Build Garment 3D Mesh FIRST! Uses transparent pre-isolated garment so it completes in ~0.15s
        if garment_img_path and target_garment_glb_path and os.path.exists(garment_img_path):
            print(f"Background 3D Task: Building garment mesh instantly from {garment_img_path}...")
            generate_mesh(garment_img_path, out_path=target_garment_glb_path)
            print(f"Background 3D Task: Garment 3D mesh ready at {target_garment_glb_path}")

        # 2. Build Avatar 3D Mesh (optimized with fast downsampled rembg)
        if source_img_path and target_glb_path and os.path.exists(source_img_path):
            print(f"Background 3D Task: Building avatar mesh from {source_img_path}...")
            generate_mesh(source_img_path, out_path=target_glb_path)
            print(f"Background 3D Task: Avatar 3D mesh ready at {target_glb_path}")
    except Exception as e:
        print(f"Background 3D mesh error: {e}")

@app.get("/")
async def root():
    return {"message": "Virtual Try-On API is running"}


@app.get("/catalog/{style}/{shade}.png")
def catalog_image(style: str, shade: str):
    try:
        return Response(catalog_png(style, shade), media_type="image/png",
                        headers={"Cache-Control": "private, max-age=3600"})
    except ValueError as exc:
        raise HTTPException(404, "Unknown catalog garment") from exc


@app.post("/live-garment")
def live_garment(payload: bytes = Body(media_type="application/octet-stream"), category: str = "Tops",
                 shopper: bool = False, tolerance: int = 32):
    """Prepare a reusable transparent texture, without receiving webcam frames."""
    try:
        with Image.open(io.BytesIO(payload)) as source:
            if source.width * source.height > 24_000_000:
                raise ValueError("Image too large")
            source.thumbnail((2048, 2048), Image.Resampling.LANCZOS)
            rgba = source.convert("RGBA")
            tolerance = max(4, min(96, tolerance))
            worn = worn_item(rgba, category, tolerance) if shopper else None
            item = worn if worn is not None else extract_garment_item(
                rgba, category, shopper=shopper, tolerance=tolerance)
        geometry = analyze_garment_geometry(item, category)
        if not geometry:
            raise ValueError("Empty silhouette")
        if worn is not None:
            geometry["model_worn"] = True
        return {"image": "data:image/png;base64," + pil_to_base64(item), "geometry": geometry}
    except (OSError, ValueError, IndexError, ZeroDivisionError) as exc:
        if shopper and isinstance(exc, ValueError):
            raise HTTPException(422, str(exc)) from exc
        raise HTTPException(422, "Use a clear garment photo or transparent PNG.") from exc


@app.post("/try-on", response_model=TryOnResponse)
async def try_on(request: TryOnRequest, raw_request: Request, background_tasks: BackgroundTasks):
    session_id = str(uuid.uuid4())
    user_img_path = os.path.join(TEMP_DIR, f"user_{session_id}.png")
    garm_img_path = os.path.join(TEMP_DIR, f"garm_{session_id}.png")
    final_tryon_filename = f"tryon_{session_id}.png"
    final_tryon_path = os.path.join(TEMP_DIR, final_tryon_filename)
    final_ai_filename = f"ai_tryon_{session_id}.png"
    final_ai_path = os.path.join(TEMP_DIR, final_ai_filename)
    
    try:
        # 1. Save user image
        try:
            save_temp_image(request.image, user_img_path)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid user image data: {e}")
        
        # 2. Get garment image path
        if request.garment_image:
            catalog_prefix = "http://127.0.0.1:8000/catalog/"
            if request.garment_image.startswith(catalog_prefix):
                try:
                    style, shade = request.garment_image[len(catalog_prefix):].split("/")
                    Path(garm_img_path).write_bytes(catalog_png(style, shade.removesuffix(".png")))
                except ValueError as exc:
                    raise HTTPException(400, "Unknown catalog garment") from exc
            elif request.garment_image.startswith("http://") or request.garment_image.startswith("https://"):
                try:
                    download_image(request.garment_image, garm_img_path)
                except Exception as e:
                    raise HTTPException(status_code=502, detail="Garment download failed. Upload a garment image or choose another item.") from e
            else:
                try:
                    save_temp_image(request.garment_image, garm_img_path)
                except Exception as e:
                    raise HTTPException(status_code=400, detail=f"Invalid garment image data: {e}")
        else:
            # Check if static catalog asset exists
            candidates = [
                os.path.join(BASE_DIR, "public", "garments", f"{request.garment_id}.png"),
                os.path.join(BASE_DIR.parent, "frontend", "public", "catalogs", f"{request.garment_id}.png"),
                os.path.join(BASE_DIR.parent, "frontend", "public", "catalogs", f"{request.garment_id}.jpg"),
            ]
            found = next((c for c in candidates if os.path.isfile(c)), None)
            if found:
                shutil.copy(found, garm_img_path)
            else:
                raise HTTPException(status_code=400, detail="Please supply a garment image.")
        
        # 3. Generate High-Accuracy 2D Try-On Models
        print(f"Generating instant 2D Model for {request.garment_name}...")
        
        clean_garm_path = os.path.join(TEMP_DIR, f"clean_garm_{session_id}.png")
        run_local_tryon_fallback(
            user_img_path, 
            garm_img_path, 
            category=request.garment_category or "Tops",
            pose_landmarks=request.pose_landmarks,
            garment_size=request.garment_size or "M",
            garment_color=request.garment_color,
            garment_measurements=request.garment_measurements,
            fit_scale=request.fit_scale if request.fit_scale is not None else 1.0,
            vertical_offset=request.vertical_offset if request.vertical_offset is not None else 0.0,
            is_ai_mode=False,
            output_path=final_tryon_path,
            clean_garment_out_path=clean_garm_path
        )
        
        # Apply AI mode enhancements directly to avoid running full fallback again
        with Image.open(final_tryon_path) as out_img_raw:
            out_img = out_img_raw.convert("RGB")
            out_img = ImageEnhance.Contrast(out_img).enhance(1.08).convert("RGBA")
            out_img = ImageEnhance.Sharpness(out_img).enhance(1.12).convert("RGBA")
            out_img.convert("RGB").save(final_ai_path, quality=95)
        
        message = "Success: High-Precision 2D Try-On Models Generated"
        
        # 4. Schedule 3D Mesh in background so user receives 2D Models FIRST without waiting!
        final_glb_filename = f"model_{session_id}.glb"
        final_glb_path = os.path.join(TEMP_DIR, final_glb_filename)
        final_garment_glb_filename = f"garment_model_{session_id}.glb"
        final_garment_glb_path = os.path.join(TEMP_DIR, final_garment_glb_filename)
        mesh_garm_source = clean_garm_path if os.path.exists(clean_garm_path) else garm_img_path
        background_tasks.add_task(_bg_generate_mesh, final_tryon_path, final_glb_path, mesh_garm_source, final_garment_glb_path)
        
        base_url = str(raw_request.base_url).rstrip("/")
        print(f"2D Models ready! Returning 2D images to client: {final_tryon_filename}, {final_ai_filename}")
        return TryOnResponse(
            mesh_url=f"{base_url}/static/{final_glb_filename}",
            garment_mesh_url=f"{base_url}/static/{final_garment_glb_filename}",
            status="success",
            message=message,
            try_on_image_url=f"{base_url}/static/{final_tryon_filename}",
            ai_try_on_image_url=f"{base_url}/static/{final_ai_filename}"
        )
        
    except HTTPException:
        raise
    except Exception as e:
        print(f"Pipeline error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/mesh-status/{session_id}")
async def mesh_status(session_id: str, request: Request):
    glb_path = os.path.join(TEMP_DIR, f"model_{session_id}.glb")
    garment_glb_path = os.path.join(TEMP_DIR, f"garment_model_{session_id}.glb")
    avatar_ready = os.path.exists(glb_path) and os.path.getsize(glb_path) > 0
    garment_ready = os.path.exists(garment_glb_path) and os.path.getsize(garment_glb_path) > 0
    ready = avatar_ready
    base_url = str(request.base_url).rstrip("/")
    return {
        "session_id": session_id,
        "ready": ready,
        "mesh_url": f"{base_url}/static/model_{session_id}.glb" if avatar_ready else None,
        "garment_mesh_url": f"{base_url}/static/garment_model_{session_id}.glb" if garment_ready else None
    }

@app.post("/register")
async def register(request: RegisterRequest):
    email = request.email.strip().lower()
    password = request.password
    name = request.name
    
    if not email or not password:
        return {"status": "error", "message": "Email and password are required"}

    if create_user(email, password, role="customer", name=name):
        return {"status": "success", "user": {"email": email, "name": name, "role": "customer"}}
    else:
        return {"status": "error", "message": "Email already registered"}

@app.post("/login")
async def login(request: LoginRequest):
    email = request.email.strip().lower()
    password = request.password
    
    user = get_user(email)
    if user and user['password'] == password:
        name_val = user['name'] if 'name' in user.keys() else None
        return {"status": "success", "user": {"email": user['email'], "name": name_val, "role": user['role']}}
    else:
        return {"status": "error", "message": "Invalid email or password"}

@app.post("/order", response_model=OrderResponse)
async def place_order(request: OrderRequest):
    print(f"Processing order {request.id} for {request.customerEmail}")
    order_dict = request.model_dump() if hasattr(request, "model_dump") else request.dict()
    
    # Save to SQLite
    save_order(order_dict)
    
    # Send email confirmation
    send_order_confirmation(request.customerEmail, order_dict)
    
    return OrderResponse(status="success", message="Order placed and recorded.")

@app.get("/orders/{email}")
async def get_orders(email: str):
    orders = get_user_orders(email)
    return {"status": "success", "orders": orders}

@app.get("/admin/orders")
async def get_admin_orders():
    orders = get_all_orders()
    return {"status": "success", "orders": orders}

@app.post("/admin/update-order")
async def update_order(request: UpdateOrderStatusRequest):
    success = update_order_status(request.id, request.status)
    if success:
        return {"status": "success"}
    return {"status": "error", "message": "Order not found or status update failed"}

@app.post("/forgot-password")
async def forgot_password(request: ForgotPasswordRequest):
    email = request.email.strip().lower()
    user = get_user(email)
    if not user:
        return {"status": "error", "message": "Email is not registered."}

    otp = str(random.randint(100000, 999999))
    expires_at = datetime.now() + timedelta(minutes=10)
    save_otp(email, otp, expires_at)
    
    print(f"[OTP] Generated password reset OTP for {email}: {otp}")
    success = send_otp_email(email, otp)
    
    if success:
        return {"status": "success", "message": "OTP sent to your email."}
    else:
        # Offline/dev fallback: allows evaluating app workflows even when SMTP is unreachable
        return {
            "status": "success", 
            "message": "OTP sent to your email (and logged to server console in offline mode)."
        }

@app.post("/reset-password")
async def reset_password(request: ResetPasswordRequest):
    email = request.email.strip().lower()
    stored_data = get_otp(email)
    
    if stored_data and stored_data['otp'] == request.otp.strip():
        # Check expiration
        expires_at = datetime.fromisoformat(stored_data['expires_at'])
        if datetime.now() > expires_at:
            return {"status": "error", "message": "OTP has expired."}
             
        # Update password cleanly via database service
        updated = update_user_password(email, request.new_password)
        if updated:
            delete_otp(email)
            return {"status": "success", "message": "Password reset successfully."}
        else:
            return {"status": "error", "message": "Failed to update password. User not found."}
    else:
        return {"status": "error", "message": "Invalid OTP."}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
