import os
import sys

# Add backend to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.services.mesh_service import generate_mesh

inventory_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "Inventory")
models_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "public", "models")
os.makedirs(models_dir, exist_ok=True)

targets = [
    ("White_floral.webp", "dress_floral.glb"),
    ("Wtrouser.webp", "skirt_trouser.glb"),
    ("Pink_single_shoulder.jpg", "top_pink.glb"),
    ("Light_blue_tshirt.jpg", "tshirt_blue.glb"),
]

for src_name, dst_name in targets:
    src_path = os.path.join(inventory_dir, src_name)
    dst_path = os.path.join(models_dir, dst_name)
    if os.path.exists(src_path):
        print(f"Generating 3D mesh: {src_name} -> {dst_name}...")
        try:
            generate_mesh(src_path, out_path=dst_path)
            print(f"Success! Generated: {dst_path} ({os.path.getsize(dst_path)} bytes)")
        except Exception as e:
            print(f"Failed {src_name}: {e}")
    else:
        print(f"File not found: {src_path}")

print("All preset 3D models processed!")
