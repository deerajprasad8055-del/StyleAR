import io
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from PIL import Image

from app.ai_photo import GPU, generate, normalize


class PhotoTests(unittest.TestCase):
    def test_transparent_cutout_uses_white_background(self):
        source = io.BytesIO()
        image = Image.new("RGBA", (64, 64))
        image.putpixel((30, 30), (12, 45, 78, 255))
        image.save(source, "PNG")
        result = Image.open(io.BytesIO(normalize(source.getvalue())))
        self.assertEqual(result.getpixel((0, 0)), (255, 255, 255))
        self.assertEqual(result.getpixel((30, 30)), (12, 45, 78))

    @patch("app.ai_photo.subprocess.run")
    def test_invalid_frames_release_gpu(self, worker):
        for body in [b"", b"\0\0\0\x01xy", b"\xff" * 20]:
            with self.assertRaises(HTTPException) as error:
                generate(body, "tops")
            self.assertEqual(error.exception.status_code, 422)
            self.assertFalse(GPU.locked())
        worker.assert_not_called()

    def test_busy_inference(self):
        with GPU, self.assertRaises(HTTPException) as error:
            generate(b"", "tops")
        self.assertEqual(error.exception.status_code, 429)
