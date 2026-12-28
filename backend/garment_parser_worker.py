"""Offline garment parser with optional CUDA acceleration."""
import os
import struct
import sys
import logging
from pathlib import Path

os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1")
output = sys.stdout.buffer
sys.stdout = sys.stderr

import torch
from PIL import Image
from fashn_human_parser import FashnHumanParser


def main():
    torch.set_num_threads(min(4, os.cpu_count() or 1))
    snapshot = Path(sys.argv[1]).resolve(strict=True)
    parser = FashnHumanParser(str(snapshot), device="cpu")
    # Keep the trained resolution and FP32 weights. Leave room for the
    # camera renderer and fall back on laptops without a usable CUDA runtime.
    if os.getenv("STYLEAR_PARSER_DEVICE") != "cpu" and torch.cuda.is_available():
        try:
            if torch.cuda.mem_get_info()[0] >= 4 * 1024**3:
                parser.model.to("cuda")
                parser.device = "cuda"
                parser.predict(Image.new("RGB", (64, 64)))
                torch.cuda.empty_cache()
        except RuntimeError:
            logging.warning("CUDA unavailable for clothing analysis, using CPU")
            parser.model.to("cpu")
            parser.device = "cpu"
            torch.cuda.empty_cache()
    print("Garment parser ready on", parser.device, file=sys.stderr, flush=True)
    output.write(b"R")
    output.flush()
    stream = sys.stdin.buffer
    while header := stream.read(8):
        width, height = struct.unpack(">II", header)
        if not (0 < width <= 896 and 0 < height <= 896):
            raise ValueError("Invalid parser input size")
        image = Image.frombytes("RGB", (width, height), stream.read(width * height * 3))
        try:
            labels = parser.predict(image)
        except RuntimeError:
            if parser.device != "cuda":
                raise
            logging.warning("Retrying clothing analysis on CPU")
            parser.model.to("cpu")
            parser.device = "cpu"
            torch.cuda.empty_cache()
            labels = parser.predict(image)
        if parser.device == "cuda":
            torch.cuda.empty_cache()
        if labels.shape != (height, width):
            raise ValueError("Unexpected parser output size")
        output.write(labels.astype("uint8").tobytes())
        output.flush()
        del image, labels


if __name__ == "__main__":
    main()
