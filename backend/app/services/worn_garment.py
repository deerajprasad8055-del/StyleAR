"""Route photos with human evidence through garment-only semantic masks."""
import atexit
from collections import OrderedDict
from hashlib import sha256
import os
from pathlib import Path
import struct
import subprocess
from threading import Lock, Timer, Thread
import logging

import cv2
import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / ".fit-env" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
SNAPSHOTS = ROOT / "models/fashn/hf/hub/models--fashn-ai--fashn-human-parser/snapshots"
GARMENTS = {"Tops": (3,), "Dresses": (4,), "Bottoms": (5, 6)}
_lock = Lock()
_worker = None
_labels = OrderedDict()
_loading = False


def clear_hanger(rgb):
    """Require a narrow central hook, widening shoulders and an empty lower border."""
    if min(rgb.size) < 160:
        return False
    small = np.asarray(rgb.resize((256, 320), Image.Resampling.BILINEAR))
    edges = cv2.Canny(cv2.GaussianBlur(small, (3, 3), 0), 24, 58)
    if edges[-8:].any() or edges[:, :4].any() or edges[:, -4:].any():
        return False
    rows = np.flatnonzero(edges.any(axis=1))
    if not rows.size or rows[0] > 42:
        return False
    y = rows[0]
    ys, xs = np.nonzero(edges[y:y+24])
    if (np.unique(ys).size < 17 or np.ptp(xs) > 29 or
            abs(np.mean(xs) - 128) > 23):
        return False
    # A thin hook must lead directly into a wide product silhouette.
    shoulders = edges[y+48:y+95]
    return bool(shoulders[:, :70].any(axis=1).sum() >= 10 and
                shoulders[:, -70:].any(axis=1).sum() >= 10)


def _snapshot():
    if PYTHON.is_file():
        return next((p.parent for p in SNAPSHOTS.glob("*/model.safetensors")
                     if (p.parent / "config.json").is_file()), None)


def _ensure_ready(snapshot):
    # Called only under _lock. The ready byte separates loading from inference.
    global _worker, _loading
    if _worker is not None and _worker.poll() is None:
        return
    _stop()
    _loading = True
    try:
        _worker = subprocess.Popen(
            [str(PYTHON), "-B", str(ROOT / "garment_parser_worker.py"), str(snapshot)],
            cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        timer = Timer(90, _worker.kill)
        timer.daemon = True
        timer.start()
        try:
            if _worker.stdout.read(1) != b"R":
                raise OSError("Parser did not start")
        finally:
            timer.cancel()
    finally:
        _loading = False


def preload_parser():
    def load():
        snapshot = _snapshot()
        if snapshot:
            with _lock:
                try:
                    _ensure_ready(snapshot)
                except OSError:
                    _stop()
                    logging.exception("Garment parser preload failed")
    Thread(target=load, daemon=True, name="garment-preload").start()


@atexit.register
def _stop():
    global _worker
    if _worker is not None:
        _worker.kill()
        _worker.wait()
        _worker.stdin.close()
        _worker.stdout.close()
        _worker = None


def _parse(sample, snapshot, report):
    # Reuse label planes across garment switches. Never cache the source RGB.
    packet = struct.pack(">II", *sample.size) + sample.tobytes()
    key = sha256(packet).digest()
    report("loading" if _loading else "waiting")
    with _lock:
        if key in _labels:
            _labels.move_to_end(key)
            return _labels[key]
        try:
            if _worker is None or _worker.poll() is not None:
                report("loading")
                _ensure_ready(snapshot)
            report("parsing")
            timeout = Timer(90, _worker.kill)
            timeout.daemon = True
            timeout.start()
            try:
                _worker.stdin.write(packet)
                _worker.stdin.flush()
                size = sample.width * sample.height
                data = _worker.stdout.read(size)
                if len(data) != size:
                    raise OSError("Incomplete parser result")
            finally:
                timeout.cancel()
        except OSError as exc:
            _stop()
            raise ValueError("Local clothing analysis failed. Please retry the upload.") from exc
        labels = np.frombuffer(data, dtype=np.uint8).reshape(sample.height, sample.width)
        _labels[key] = labels
        if len(_labels) > 8:
            _labels.popitem(last=False)
        return labels


def isolate_labels(source, labels, category, tolerance):
    # Face/hair, bare limbs, hands, feet or exposed torso. A neckline can
    # be the only visible skin when the shopper has already cropped the head.
    counts = np.bincount(labels.ravel(), minlength=18)
    person = counts[[1, 2, 12, 13, 14, 15, 16]].sum()
    if person < max(20, labels.size * .003):
        return None
    selected = np.isin(labels, GARMENTS[category]).astype(np.uint8)
    _, components, stats, _ = cv2.connectedComponentsWithStats(selected)
    areas = stats[1:, cv2.CC_STAT_AREA]
    if not areas.size or areas.max() < max(100, labels.size * .012):
        raise ValueError("No clear garment of that type found. Check the category and front view.")
    if np.count_nonzero(areas > .4 * areas.max()) > 1:
        raise ValueError("Choose a photo with one clearly visible garment of this type.")
    mask = (components == 1 + areas.argmax()).astype(np.uint8) * 255
    # Contract only the uncertain edge. Preserve internal print and neckline holes.
    radius = max(1, round(max(labels.shape) * (.001 + tolerance / 16000)))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2*radius+1, 2*radius+1))
    edge = cv2.erode(mask, kernel)
    edge = cv2.GaussianBlur(edge, (5, 5), .9)
    matte = cv2.resize(np.minimum(edge, mask), source.size, interpolation=cv2.INTER_LINEAR)
    item = source.copy()
    item.putalpha(Image.fromarray(np.minimum(matte, np.asarray(source.getchannel("A")))))
    box = item.getchannel("A").getbbox()
    if not box or min(box[2]-box[0], box[3]-box[1]) < 40:
        raise ValueError("Too little visible fabric. Use a closer front view.")
    return item.crop(box)


def worn_item(source, category, tolerance, report=lambda stage: None):
    if category not in GARMENTS:
        return None
    snapshot = _snapshot()
    if snapshot is None:
        return None
    sample = source.copy()
    sample.thumbnail((896, 896))
    rgb = Image.new("RGB", sample.size, "white")
    rgb.paste(sample, mask=sample.getchannel("A"))
    if category == "Tops" and clear_hanger(rgb):
        report("hanger")
        return None
    labels = _parse(rgb, snapshot, report)
    report("isolating")
    return isolate_labels(source, labels, category, tolerance)
