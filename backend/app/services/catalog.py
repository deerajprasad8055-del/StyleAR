"""Single-item transparent catalog textures shared by previews and snapshots."""
from functools import lru_cache
from io import BytesIO
from pathlib import Path
import re

import cv2
import numpy as np
from PIL import Image, PngImagePlugin

SHEET = Path(__file__).resolve().parents[3] / "frontend/public/catalogs/garments.png"
STYLES = (
    "inv-tee-pink", "inv-shirt-blue", "inv-jacket-denim", "inv-hoodie-red",
    "inv-dress-summer", "inv-dress-evening", "inv-dress-boho", "inv-dress-linen",
    "inv-pant-palazzo", "inv-pant-denim", "inv-skirt-pleated", "inv-pant-chino",
)


@lru_cache(maxsize=12)
def _tile(style):
    row, col = divmod(STYLES.index(style), 4)
    xs, ys = (0, 320, 615, 947, 1254), (0, 373, 822, 1254)
    with Image.open(SHEET) as sheet:
        tile = np.array(sheet.crop((xs[col], ys[row], xs[col+1], ys[row+1])))
    alpha = tile[:, :, 3]
    _, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 96).astype(np.uint8))
    main = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
    alpha[labels != main] = 0
    gray = cv2.cvtColor(tile, cv2.COLOR_RGBA2GRAY).astype(np.float32)
    return gray - np.median(gray[alpha > 128]), alpha


@lru_cache(maxsize=48)
def catalog_png(style: str, shade: str) -> bytes:
    if style not in STYLES or not re.fullmatch(r"[0-9a-fA-F]{6}", shade):
        raise ValueError("Unknown catalog garment")
    light, alpha = _tile(style)
    base = np.array(list(bytes.fromhex(shade)), dtype=np.float32)
    # Preserve neutral highlights, button details, and weave on dark fabrics.
    base = np.minimum(base, 231)
    rgb = base + light[..., None] * np.where(light[..., None] < 0, .74, 1.05)
    rgba = np.dstack((np.clip(rgb, 0, 255).astype(np.uint8), alpha))
    out = BytesIO()
    info = PngImagePlugin.PngInfo()
    info.add_text("catalog_style", style)
    Image.fromarray(rgba).save(out, format="PNG", pnginfo=info)
    return out.getvalue()
