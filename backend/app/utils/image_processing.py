import base64
import io
import os
import shutil
import requests
from pathlib import Path
from PIL import Image

def base64_to_pil(base64_str: str) -> Image.Image:
    if "base64," in base64_str:
        base64_str = base64_str.split("base64,")[1]
    # Handle possible padding issues
    base64_str = base64_str.strip()
    missing_padding = len(base64_str) % 4
    if missing_padding:
        base64_str += '=' * (4 - missing_padding)
    img_data = base64.b64decode(base64_str)
    return Image.open(io.BytesIO(img_data))

def pil_to_base64(img: Image.Image, format: str = "PNG", **options) -> str:
    buffered = io.BytesIO()
    img.save(buffered, format=format, **options)
    return base64.b64encode(buffered.getvalue()).decode("utf-8")

def save_temp_image(data_or_path: str, filename: str) -> str:
    """
    Saves image to filename. Handles:
    1. Base64 strings (with or without data:image/png;base64, prefix)
    2. Local file path on disk (e.g. from frontend public/ or catalog assets)
    """
    if not data_or_path:
        raise ValueError("Empty image data provided")

    # If it's an existing file path, copy directly
    clean_path = data_or_path.lstrip("/")
    candidates = [
        data_or_path,
        clean_path,
        os.path.join("frontend", "public", clean_path),
        os.path.join("..", "frontend", "public", clean_path)
    ]
    for c in candidates:
        if os.path.isfile(c):
            shutil.copy(c, filename)
            return filename

    # Otherwise decode as base64
    base64_str = data_or_path
    if "base64," in base64_str:
        base64_str = base64_str.split("base64,")[1]
    
    base64_str = base64_str.strip()
    missing_padding = len(base64_str) % 4
    if missing_padding:
        base64_str += '=' * (4 - missing_padding)

    img_data = base64.b64decode(base64_str)
    os.makedirs(os.path.dirname(os.path.abspath(filename)), exist_ok=True)
    with open(filename, "wb") as f:
        f.write(img_data)
    return filename

def download_image(url: str, filename: str, timeout: int = 10) -> str:
    """Downloads image from URL with a safe timeout and status verification."""
    os.makedirs(os.path.dirname(os.path.abspath(filename)), exist_ok=True)
    response = requests.get(url, stream=True, timeout=timeout)
    response.raise_for_status()
    with open(filename, 'wb') as f:
        for chunk in response.iter_content(chunk_size=8192):
            if chunk:
                f.write(chunk)
    return filename
