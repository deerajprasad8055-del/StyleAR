"""Offline CPU worker for the optional local fitting environment."""
import os
import struct
import sys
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
    stream = sys.stdin.buffer
    while header := stream.read(8):
        width, height = struct.unpack(">II", header)
        if not (0 < width <= 896 and 0 < height <= 896):
            raise ValueError("Invalid parser input size")
        image = Image.frombytes("RGB", (width, height), stream.read(width * height * 3))
        labels = parser.predict(image)
        if labels.shape != (height, width):
            raise ValueError("Unexpected parser output size")
        output.write(labels.astype("uint8").tobytes())
        output.flush()
        del image, labels


if __name__ == "__main__":
    main()
