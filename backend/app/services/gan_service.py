import os
import uuid
import shutil
import numpy as np
from PIL import Image

# --- Lazy-loaded singletons to avoid slow imports at startup ---
_gradio_client = None
_rembg_session = None
_cloth_session = None


def _get_rembg_session():
    """Lazy-load and cache the rembg ONNX session (loads ~170MB model only once)."""
    global _rembg_session
    if _rembg_session is None:
        from rembg import new_session
        _rembg_session = new_session(model_name="u2net")
        print("[perf] rembg ONNX session loaded (cached for future calls)")
    return _rembg_session


def _rembg_remove(data):
    """Run background removal using the cached session."""
    from rembg import remove
    return remove(data, session=_get_rembg_session())


def _get_cloth_session():
    """Lazy-load and cache the u2net_cloth_seg ONNX session."""
    global _cloth_session
    if _cloth_session is None:
        from rembg import new_session
        _cloth_session = new_session(model_name="u2net_cloth_seg")
        print("[perf] cloth_seg ONNX session loaded (cached for future calls)")
    return _cloth_session


def _cloth_seg_remove(data, only_mask=True):
    """Run clothing segmentation using the cached session."""
    from rembg import remove
    return remove(data, session=_get_cloth_session(), only_mask=only_mask)


def _get_gradio_client():
    """Lazy-load and cache the Gradio client (connects to HuggingFace once)."""
    global _gradio_client
    if _gradio_client is None:
        from gradio_client import Client
        try:
            _gradio_client = Client("yisol/IDM-VTON")
            print("[perf] Gradio client connected (cached for future calls)")
        except Exception as e:
            print(f"Warning: Failed to initialize Gradio Client: {e}")
            raise
    return _gradio_client


from concurrent.futures import ThreadPoolExecutor, TimeoutError

_gan_executor = ThreadPoolExecutor(max_workers=2)

def run_gan_vton(user_image_path: str, garment_image_path: str, garment_description: str = "shirt", timeout: float = 3.0) -> str:
    """
    Calls cloud-based GAN with a strict 3s timeout. If the request exceeds the timeout
    (e.g., due to Hugging Face queue congestion), it aborts immediately to trigger the local fallback.
    """
    import time
    start = time.time()
    print(f"Submitting GAN task with strict {timeout}s timeout...")
    future = _gan_executor.submit(_run_gan_vton_core, user_image_path, garment_image_path, garment_description)
    try:
        result_path = future.result(timeout=timeout)
        elapsed = time.time() - start
        print(f"GAN completed in {elapsed:.2f}s, result: {result_path}")
        return result_path
    except TimeoutError:
        elapsed = time.time() - start
        print(f"GAN timed out after {elapsed:.2f}s (limit {timeout}s). Falling back immediately to local pipeline.")
        raise TimeoutError(f"Cloud VTON synthesis timed out after {timeout} seconds.")

def _run_gan_vton_core(user_image_path: str, garment_image_path: str, garment_description: str = "shirt") -> str:
    """
    Core implementation: Calls a cloud-based GAN to generate a photorealistic try-on result and 
    composites it back onto the original background for a perfect result.
    """
    from gradio_client import handle_file

    client = _get_gradio_client()

    print(f"Executing GAN Synthesis for: {garment_description}...")
    
    try:
        # 0. Normalize inputs to 768x1024 (IDM-VTON native resolution)
        print("Normalizing images for GAN...")
        with Image.open(user_image_path) as uimg:
            uimg.convert("RGB").resize((768, 1024), Image.LANCZOS).save(user_image_path)
        with Image.open(garment_image_path) as gimg:
            gimg.convert("RGB").resize((768, 1024), Image.LANCZOS).save(garment_image_path)

        # 1. Run the GAN model using the correct API endpoint (/tryon)
        result = client.predict(
            dict={"background": handle_file(user_image_path), "layers": [], "composite": None},
            garm_img=handle_file(garment_image_path),
            garment_des=garment_description,
            is_checked=True,
            is_checked_crop=False,
            denoise_steps=30,
            seed=42,
            api_name="/tryon"
        )

        # yisol/IDM-VTON returns (output, masked_image_output)
        if isinstance(result, (list, tuple)) and len(result) > 0:
            generated_img_path = result[0]
        else:
            generated_img_path = result

        # 2. Post-processing: Composite onto original background
        print("Compositing result onto original background...")
        original = Image.open(user_image_path).convert("RGBA")
        generated = Image.open(generated_img_path).convert("RGBA")
        
        if generated.size != original.size:
            generated = generated.resize(original.size, Image.LANCZOS)
            
        # Extract person from generated (uses cached session)
        person_cutout = _rembg_remove(generated)
        
        final_result = original.copy()
        final_result.alpha_composite(person_cutout)
        
        # 3. Save and Return
        out_dir = os.path.dirname(user_image_path)
        out_filename = f"gan_vton_{uuid.uuid4().hex}.png"
        final_path = os.path.join(out_dir, out_filename)
        
        final_result.convert("RGB").save(final_path, quality=95)
        
        print(f"GAN Synthesis & Compositing Complete: {final_path}")
        return final_path

    except Exception as e:
        print(f"GAN Synthesis Failed: {e}")
        raise e

