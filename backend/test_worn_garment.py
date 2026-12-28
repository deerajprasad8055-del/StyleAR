import unittest

import numpy as np
from PIL import Image, ImageDraw
from unittest.mock import patch

from app.services.worn_garment import isolate_labels, clear_hanger, worn_item
from app.services.vton_service import analyze_garment_geometry


class WornGarmentTest(unittest.TestCase):
    def test_switching_garments_reuses_only_recent_label_maps(self):
        from collections import OrderedDict
        from app.services import worn_garment as service
        with patch.object(service, "_labels", OrderedDict()), patch.object(service, "_worker") as worker:
            worker.poll.return_value = None
            worker.stdout.read.return_value = bytes(16)

            def parse(i):
                return service._parse(Image.new("RGB", (4, 4), (i, 0, 0)), None, lambda _: None)

            first = parse(0)
            parse(1)
            self.assertIs(parse(0), first)
            self.assertEqual(worker.stdin.write.call_count, 2)
            for i in range(2, 9):
                parse(i)
            self.assertEqual(len(service._labels), 8)
            self.assertIs(parse(0), first)
            parse(1)
            self.assertEqual(worker.stdin.write.call_count, 10)

    def test_hanger_skips_worker_but_head_and_crop_do_not(self):
        for background in ("tan", "white", "navy"):
            photo = Image.new("RGBA", (256, 320), background)
            pen = ImageDraw.Draw(photo)
            pen.arc((118, 8, 138, 28), 170, 450, fill="gray", width=3)
            pen.line((128, 27, 128, 43), fill="gray", width=3)
            pen.polygon([(128, 40), (220, 77), (240, 270), (16, 270), (36, 77)], "maroon")
            self.assertTrue(clear_hanger(photo.convert("RGB")))
            with patch("app.services.worn_garment._snapshot", return_value=True), \
                    patch("app.services.worn_garment._parse") as parse:
                stages = []
                self.assertIsNone(worn_item(photo, "Tops", 32, stages.append))
                parse.assert_not_called()
                self.assertEqual(stages, ["hanger"])
                pen.ellipse((90, 5, 166, 70), fill="sienna")
                parse.return_value = np.zeros((320, 256), dtype=np.uint8)
                worn_item(photo, "Tops", 32)
                parse.assert_called_once()
                self.assertFalse(clear_hanger(photo.crop((0, 48, 256, 320)).convert("RGB")))

    def setUp(self):
        self.labels = np.zeros((400, 280), dtype=np.uint8)
        a = self.labels
        a[10:70, 110:170] = 1
        a[70:290, 70:210] = 3
        a[85:130, 30:250] = 3
        a[70:110, 120:160] = 16
        a[120:265, 30:60] = a[120:265, 220:250] = 3
        a[265:290, 30:60] = a[265:290, 220:250] = 13
        a[290:390, 70:210] = 6
        a[2:5, 2:5] = 3
        self.photo = Image.new("RGBA", (280, 400), "white")
        self.photo.putpixel((140, 180), (32, 53, 92, 255))

    def test_texture_and_open_neck_preserved(self):
        for strength in (4, 32, 96):
            top = isolate_labels(self.photo, self.labels, "Tops", strength)
            self.assertTrue(all(216 <= side <= 220 for side in top.size))
            self.assertEqual(top.getpixel((top.width//2, top.height//2)), (32, 53, 92, 255))
            self.assertEqual(top.getpixel((110, 20))[3], 0)
            self.assertEqual(top.getpixel((15, 210))[3], 0)
            self.assertTrue(analyze_garment_geometry(top, "Tops")["long_sleeves"])

    def test_neck_without_face_or_limbs(self):
        labels = self.labels[70:265].copy()
        item = isolate_labels(self.photo.crop((0, 70, 280, 265)), labels, "Tops", 32)
        self.assertEqual(item.getpixel((110, 20))[3], 0)
        labels[labels == 16] = 0
        self.assertIsNone(isolate_labels(self.photo, labels, "Tops", 32))

    def test_only_selected_category(self):
        item = isolate_labels(self.photo, self.labels, "Bottoms", 32)
        self.assertEqual(item.size, (140, 100))
        with self.assertRaises(ValueError):
            isolate_labels(self.photo, self.labels, "Dresses", 32)
        self.labels[self.labels == 3] = 4
        self.assertEqual(isolate_labels(self.photo, self.labels, "Dresses", 32).size, (220, 220))

    def test_ambiguous_subjects_rejected(self):
        with self.assertRaises(ValueError):
            isolate_labels(self.photo, np.tile(self.labels, (1, 2)), "Tops", 32)
