"""Loopback-only photo inference, separate from the live WebGL renderer."""
import io
import os
from pathlib import Path
import subprocess
import threading
from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from PIL import Image, ImageOps

router = APIRouter()
ROOT = Path(__file__).resolve().parents[1]
PYTHON = ROOT / ".fit-env/Scripts/python.exe"
WEIGHTS = ROOT / "models/fashn"
GPU = threading.Lock()
LIMIT = 12 * 1024 * 1024
PNG = b"\x89PNG\r\n\x1a\n"


def normalize(payload):
    try:
        with Image.open(io.BytesIO(payload), formats=["PNG", "JPEG"]) as image:
            if min(image.size) < 32 or image.width * image.height > 12_000_000:
                raise ValueError("Image dimensions")
            rgba = ImageOps.exif_transpose(image).convert("RGBA")
            rgb = Image.new("RGB", rgba.size, "white")
            rgb.paste(rgba, mask=rgba.getchannel("A"))
            rgb.thumbnail((1536, 1536), Image.Resampling.LANCZOS)
            output = io.BytesIO()
            rgb.save(output, format="PNG")
            return output.getvalue()
    except (ValueError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(422, "Use a valid PNG or JPEG up to 12 megapixels.") from exc


def generate(body, category):
    if not GPU.acquire(blocking=False):
        raise HTTPException(429, "Another photo is processing. Try again shortly.")
    try:
        split = int.from_bytes(body[:4], "big") + 4
        if not 4 < split < len(body):
            raise HTTPException(422, "Two images required.")
        person = normalize(body[4:split])
        garment = normalize(body[split:])
        if not PYTHON.is_file() or not (WEIGHTS / "model.safetensors").is_file():
            raise HTTPException(503, "Local AI model is not installed.")
        try:
            run = subprocess.run(
                [str(PYTHON), "-B", str(ROOT / "fit_worker.py"), category],
                input=len(person).to_bytes(4, "big") + person + garment,
                cwd=ROOT, stdout=subprocess.PIPE, timeout=240,
                env=dict(os.environ, HF_HOME=str(WEIGHTS / "hf"), HF_HUB_OFFLINE="1",
                         HF_HUB_DISABLE_TELEMETRY="1", TRANSFORMERS_OFFLINE="1"),
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        except subprocess.TimeoutExpired as exc:
            raise HTTPException(504, "Local AI processing exceeded four minutes.") from exc
        start = run.stdout.find(PNG)
        if run.returncode or start < 0:
            raise HTTPException(503, "Local AI photo failed. Check model files and GPU memory.")
        return Response(run.stdout[start:], media_type="image/png", headers={"Cache-Control": "no-store"})
    finally:
        GPU.release()


@router.post("/ai-try-on")
async def photo(request: Request, category: Literal["tops", "bottoms", "one-pieces"]):
    if request.headers.get("origin") not in {"http://127.0.0.1:5173", "http://localhost:5173"}:
        raise HTTPException(403, "Use the local StyleAR app.")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > LIMIT:
            raise HTTPException(413, "Images exceed 12 MB.")
        body.extend(chunk)
    return await run_in_threadpool(generate, body, category)
