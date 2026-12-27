"""One offline FASHN inference. Release CUDA memory on process exit."""
import io
import sys

output = sys.stdout.buffer
sys.stdout = sys.stderr

import torch
from PIL import Image
from fashn_vton import TryOnPipeline


def main():
    size = int.from_bytes(sys.stdin.buffer.read(4), "big")
    person = Image.open(io.BytesIO(sys.stdin.buffer.read(size)))
    garment = Image.open(io.BytesIO(sys.stdin.buffer.read()))
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA is unavailable in .fit-env")
    pipeline = TryOnPipeline(weights_dir="models/fashn", device="cuda")
    result = pipeline(person_image=person, garment_image=garment,
                      category=sys.argv[1], garment_photo_type="flat-lay",
                      segmentation_free=False, num_timesteps=30)
    result.images[0].save(output, format="PNG")


if __name__ == "__main__":
    main()
