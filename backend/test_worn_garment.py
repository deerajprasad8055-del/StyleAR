import unittest

import numpy as np
from PIL import Image

from app.services.worn_garment import isolate_labels
from app.services.vton_service import analyze_garment_geometry


class WornGarmentTest(unittest.TestCase):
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
