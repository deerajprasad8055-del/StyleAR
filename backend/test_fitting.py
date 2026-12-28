"""Run from backend with venv/Scripts/python.exe -B -m unittest test_fitting."""
import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from app.services.vton_service import (
    analyze_garment_geometry, extract_garment_item, run_local_tryon_fallback,
)


class ShopperTests(unittest.TestCase):
    def test_dark_dress_ignores_nearby_tag_and_preserves_straps(self):
        source = Image.new("RGBA", (400, 500), "white")
        pen = ImageDraw.Draw(source)
        pen.polygon([(145, 65), (255, 65), (330, 470), (70, 470)], fill="#181818")
        for x in (146, 252):
            pen.rectangle((x, 15, x+2, 68), fill="black")
        pen.rectangle((332, 450, 377, 470), fill="maroon")
        pen.rectangle((175, 195, 225, 275), fill="white")
        item = extract_garment_item(source, "Dresses", shopper=True)
        self.assertLess(item.width, 270)
        self.assertGreater(item.height, 450)
        self.assertEqual(item.getpixel((item.width//2, 220)), (255, 255, 255, 255))

    def test_one_touching_sleeve_uses_balanced_lower_panel(self):
        shirt = Image.new("RGBA", (400, 490))
        draw = ImageDraw.Draw(shirt)
        draw.rectangle((68, 0, 332, 489), fill="pink")
        draw.rectangle((0, 80, 55, 390), fill="pink")
        draw.rectangle((332, 80, 399, 390), fill="pink")
        geometry = analyze_garment_geometry(shirt, "Tops")
        self.assertAlmostEqual(geometry["armpit_l"][0], 68, delta=2)
        self.assertAlmostEqual(geometry["armpit_r"][0], 332, delta=2)
        self.assertTrue(geometry["long_sleeves"])

    def test_dark_trousers_on_framed_gradient_with_display_base(self):
        ramp = np.interp(np.arange(640),[0,380,560],[54,142,118]).astype(np.uint8)
        source = Image.fromarray(np.tile(ramp[:,None],(1,360))).convert("RGBA")
        draw = ImageDraw.Draw(source)
        draw.rectangle((0,560,359,639),fill=(60,60,60))
        draw.rectangle((0,604,359,639),fill=(16,16,16))
        draw.rectangle((0,0,359,639),outline="white",width=6)
        draw.rectangle((76,50,284,217),fill=(14,14,14))
        for x in [76,192]:
            draw.rectangle((x,206,x+92,585),fill=(14,14,14))
        draw.ellipse((223,143,257,176),fill="white")
        for box in [source.getbbox(),(72,40,289,593)]:
            for t in (4,32,96):
                with self.subTest(box=box,tolerance=t):
                    cut=extract_garment_item(source.crop(box),"Bottoms",shopper=True,tolerance=t)
                    geometry=analyze_garment_geometry(cut,"Bottoms")
                    self.assertTrue(geometry['separate_legs'])
                    self.assertAlmostEqual(geometry['waist_w'],208,delta=6)
                    self.assertAlmostEqual(cut.height,536,delta=6)
                    self.assertEqual(cut.getpixel((cut.width//2,400))[3],0)
                    self.assertEqual(cut.getpixel((164,110)),(255,255,255,255))

    def test_coloured_shadows_hanger_and_touching_cuffs(self):
        for backdrop,cloth in [((214,185,165),(116,65,28)), ((168,192,210),(22,86,121))]:
            image = Image.new("RGB",(480,600),backdrop)
            draw = ImageDraw.Draw(image)
            shadow = tuple(int(c*.8) for c in backdrop)
            draw.rectangle((42,122,454,483),fill=shadow)
            draw.polygon([(120,109),(200,72),(280,72),(360,109),
                          (440,142),(440,451),(370,451),(370,552),
                          (110,552),(110,451),(40,451),(40,142)], fill=cloth)
            draw.line([(240,8),(240,49)],fill="black",width=3)
            draw.polygon([(240,41),(288,76),(279,91),(240,66),(198,91),(192,76)],
                         fill=(195,124,54))
            draw.rectangle((234,106,246,520),fill="white")
            cut = extract_garment_item(image,shopper=True)
            g = analyze_garment_geometry(cut)
            self.assertTrue(g["long_sleeves"])
            self.assertFalse(g["longTop"])
            self.assertAlmostEqual(g["armpit_r"][0]-g["armpit_l"][0],260,delta=8)
            self.assertLess(cut.height,490)
            self.assertLess(cut.width,410)
            self.assertEqual(cut.getpixel((cut.width//2,190)),(255,255,255,255))

    def test_flared_hem_is_not_part_of_sleeve(self):
        image = Image.new("RGBA",(400,544))
        draw = ImageDraw.Draw(image)
        draw.rectangle((8,35,392,215),fill="navy")
        draw.rectangle((5,160,74,320),fill="navy")
        draw.rectangle((326,160,395,320),fill="navy")
        draw.rectangle((94,0,306,460),fill="navy")
        draw.rectangle((74,460,326,543),fill="navy")
        g = analyze_garment_geometry(image)
        self.assertTrue(g["longTop"])
        self.assertAlmostEqual(g["sleeve_end"],.6,delta=.02)

    def test_pale_fabric_on_shaded_backdrop(self):
        # The backdrop spans some of the same tones as the folded fabric.
        ramp = np.linspace(175, 223, 400, dtype=np.uint8)
        source = Image.fromarray(np.tile(ramp, (420, 1))).convert("RGBA")
        draw = ImageDraw.Draw(source)
        draw.polygon([(25,112),(105,48),(198,25),(295,48),(375,112),
                      (347,168),(307,150),(307,392),(93,392),(93,150),
                      (53,168)], fill=(240,241,240))
        draw.rectangle((120,90,198,353), fill=(196,196,196))
        draw.rectangle((180,113,214,133), fill=(21,27,31))
        for strength in (4,32,96):
            with self.subTest(strength=strength):
                cut = np.asarray(extract_garment_item(source, shopper=True, tolerance=strength))
                self.assertTrue(340 <= cut.shape[1] <= 365)
                self.assertTrue(355 <= cut.shape[0] <= 385)
                self.assertTrue((cut[90:322,98:241,3] == 255).all())
                self.assertTrue((cut[180,130,:3] == 196).all())
                self.assertTrue((cut[100,173,:3] == [21,27,31]).all())
                self.assertEqual(cut[260,12,3], 0)

    def test_white_on_white_with_dark_frame(self):
        im = Image.new("RGB", (300, 320), (235,)*3)
        draw = ImageDraw.Draw(im)
        draw.rectangle((1, 1, 298, 318), fill=(247,)*3)
        draw.polygon([(30,85),(150,32),(270,85),(270,150),(230,150),
                      (230,290),(70,290),(70,150),(30,150)],fill=(237,)*3)
        draw.rectangle((110,110,190,155),fill="white")
        cut = np.asarray(extract_garment_item(im.convert("RGBA"),shopper=True))
        self.assertTrue(238 <= cut.shape[1] <= 246)
        self.assertEqual(cut[5,5,3],0)
        self.assertTrue((cut[95,120] == 255).all())
        self.assertTrue((cut[60,50] == [237,237,237,255]).all())

    def test_grid_needs_crop_and_transparent_print_survives(self):
        im = Image.new("RGBA",(300,200))
        draw=ImageDraw.Draw(im)
        draw.rectangle((20,20,110,180),fill="red")
        draw.rectangle((180,20,270,180),fill="blue")
        with self.assertRaisesRegex(ValueError,"Several objects"):
            extract_garment_item(im,shopper=True)
        cut=extract_garment_item(im.crop((0,0,130,200)),shopper=True)
        self.assertEqual(cut.getpixel((40,60)),(255,0,0,255))


class FitTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        Image.new("RGB", (400, 600), "white").save(self.root / "person.png")
        self.pose = [None] * 33
        for i, x, y in [(0, 165, 55), (11, 215, 130), (12, 115, 130),
                        (23, 200, 300), (24, 130, 300), (25, 200, 425),
                        (26, 130, 425), (27, 200, 550), (28, 130, 550)]:
            self.pose[i] = dict(x=x / 400, y=y / 600)
        self.shirt = Image.new("RGBA", (200, 190))
        draw = ImageDraw.Draw(self.shirt)
        draw.rectangle((98, 0, 102, 29), fill="black")
        draw.rectangle((50, 30, 149, 189), fill="red")
        for x in (0, 170):
            draw.rectangle((x, 30, x + 29, 150), fill="red")
        draw.rectangle((0, 30, 199, 65), fill="red")

    def render(self, garment=None, **options):
        (garment or self.shirt).save(self.root / "item.png")
        path = run_local_tryon_fallback(
            str(self.root / "person.png"), str(self.root / "item.png"),
            pose_landmarks=self.pose, **options,
        )
        with Image.open(path) as output:
            pixels = np.asarray(output)
            return (pixels[:, :, 0] > 140) & (pixels[:, :, 1] < 80)

    def test_trousers_and_skirts_have_distinct_leg_geometry(self):
        garment = Image.new("RGBA", (160, 320), "navy")
        draw = ImageDraw.Draw(garment)
        draw.rectangle((72, 287, 88, 319), fill=(0, 0, 0, 0))
        self.assertFalse(analyze_garment_geometry(garment, "Bottoms")["separate_legs"])
        draw.rectangle((72, 113, 88, 319), fill=(0, 0, 0, 0))
        self.assertTrue(analyze_garment_geometry(garment, "Bottoms")["separate_legs"])

    def test_hanger_and_detached_sleeve_rows(self):
        item = extract_garment_item(self.shirt)
        self.assertEqual(item.size, (200, 160))
        geom = analyze_garment_geometry(item)
        self.assertEqual(geom["armpit_r"][0] - geom["armpit_l"][0], 99)

    def test_chest_center_and_size_grading(self):
        widths = []
        for size in ("XS", "M", "XL"):
            fitted = self.render(garment_size=size)
            self.assertFalse(fitted[:90].any())
            # Only count the connected chest panel. The XS sleeve tips
            # also fall inside a fixed-width sampling window.
            gaps = np.flatnonzero(~fitted[230])
            x = np.arange(gaps[gaps < 165].max() + 1, gaps[gaps > 165].min())
            self.assertAlmostEqual(x.mean(), 165, delta=2)
            widths.append(len(x))
        self.assertLess(widths[0], widths[1])
        self.assertLess(widths[1], widths[2])
        self.assertAlmostEqual(widths[1], 124, delta=3)

    def test_torso_length_does_not_change_width(self):
        short = self.render()
        for i in (23, 24):
            self.pose[i]["y"] = 330 / 600
        tall = self.render()
        self.assertEqual(short[230].sum(), tall[230].sum())
        self.assertGreater(np.where(tall)[0].max(), np.where(short)[0].max() + 20)

    def test_tilt_and_offset(self):
        self.pose[11]["y"] = 150 / 600
        fit = self.render()
        self.assertGreater(fit[:, 210].argmax(), fit[:, 120].argmax() + 12)
        moved = self.render(vertical_offset=.05)
        self.assertAlmostEqual(moved[:, 210].argmax() - fit[:, 210].argmax(), 30, delta=1)

    def test_hip_only_pose_and_ankle_length(self):
        self.pose[11] = self.pose[12] = None
        pants = Image.new("RGBA", (130, 240))
        ImageDraw.Draw(pants).rectangle((15, 0, 114, 239), fill="red")
        mask = self.render(pants, category="Bottoms")
        self.assertAlmostEqual(np.flatnonzero(mask[310]).mean(), 165, delta=2)
        self.assertAlmostEqual(np.where(mask)[0].max(), 550, delta=3)

    def test_dress_uses_knees_when_ankles_are_visible(self):
        dress = Image.new("RGBA", (140, 260))
        ImageDraw.Draw(dress).rectangle((20, 0, 119, 259), fill="red")
        mask = self.render(dress, category="Dresses")
        self.assertAlmostEqual(np.where(mask)[0].max(), 449, delta=3)

    def test_hand_and_wooden_hanger_above_dark_tee(self):
        item = Image.new("RGBA", (200, 320))
        draw = ImageDraw.Draw(item)
        draw.rectangle((90, 0, 199, 24), fill="peachpuff")
        draw.rectangle((99, 25, 101, 48), fill="gray")
        draw.polygon([(100, 49), (40, 90), (160, 90)], fill="tan")
        draw.rectangle((15, 91, 184, 319), fill="black")
        clean = np.asarray(extract_garment_item(item))
        self.assertLess(clean.shape[0], 250)
        self.assertLess(clean[:, :, :3][clean[:, :, 3] > 40].max(), 50)

    def test_independent_sleeves_and_low_confidence_fallback(self):
        tee = Image.new("RGBA", (160, 180))
        draw = ImageDraw.Draw(tee)
        draw.rectangle((30, 0, 129, 179), fill="red")
        draw.rectangle((0, 20, 159, 80), fill="red")
        original = self.render(tee)
        self.pose[13] = dict(x=.72, y=.37, visibility=.98)
        self.pose[14] = dict(x=.09, y=.37, visibility=.1)
        aligned = self.render(tee)
        np.testing.assert_array_equal(original[:, :200], aligned[:, :200])
        self.assertGreater(np.flatnonzero(aligned[180]).max(),
                           np.flatnonzero(original[180]).max())
        self.pose[13]["visibility"] = .1
        np.testing.assert_array_equal(original, self.render(tee))
