import os
import uuid
import io
import math
from PIL import Image, ImageFilter, ImageChops, ImageEnhance
import numpy as np
import cv2

_global_face_cascade = None
_global_upperbody_cascade = None

def _get_cached_face_cascade():
    global _global_face_cascade
    if _global_face_cascade is None:
        p = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        if not os.path.exists(p):
            local_c = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "cascades", "haarcascade_frontalface_default.xml")
            if os.path.exists(local_c):
                p = local_c
        if os.path.exists(p):
            _global_face_cascade = cv2.CascadeClassifier(p)
    return _global_face_cascade

def _get_cached_upperbody_cascade():
    global _global_upperbody_cascade
    if _global_upperbody_cascade is None:
        p = cv2.data.haarcascades + "haarcascade_upperbody.xml"
        if not os.path.exists(p):
            local_c = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "cascades", "haarcascade_upperbody.xml")
            if os.path.exists(local_c):
                p = local_c
        if os.path.exists(p):
            _global_upperbody_cascade = cv2.CascadeClassifier(p)
    return _global_upperbody_cascade


# Reuse shared sessions from gan_service
from app.services.gan_service import _rembg_remove, _cloth_seg_remove, _get_gradio_client

# IDM-VTON Hugging Face Space
VTON_SPACE = "yisol/IDM-VTON"

SIZE_SCALE_FACTORS = {
    "XS": {"width": 0.88, "length": 0.90, "label": "Slim / Form-Fitting"},
    "S":  {"width": 0.94, "length": 0.95, "label": "Tailored Fit"},
    "M":  {"width": 1.00, "length": 1.00, "label": "Regular Fit (Standard)"},
    "L":  {"width": 1.07, "length": 1.05, "label": "Comfort / Loose Fit"},
    "XL": {"width": 1.15, "length": 1.10, "label": "Relaxed / Oversized"},
}

DEFAULT_SIZE_SPECS = {
    "Tops": {
        "XS": {"shoulderCm": 46, "chestCm": 108, "waistCm": 92,  "lengthCm": 69, "sleeveCm": 22},
        "S":  {"shoulderCm": 49, "chestCm": 116, "waistCm": 100, "lengthCm": 73, "sleeveCm": 24},
        "M":  {"shoulderCm": 52, "chestCm": 124, "waistCm": 108, "lengthCm": 77, "sleeveCm": 26},
        "L":  {"shoulderCm": 55, "chestCm": 132, "waistCm": 116, "lengthCm": 81, "sleeveCm": 28},
        "XL": {"shoulderCm": 58, "chestCm": 140, "waistCm": 124, "lengthCm": 85, "sleeveCm": 30},
    },
    "Bottoms": {
        "XS": {"waistCm": 66, "hipCm": 88,  "inseamCm": 74, "lengthCm": 96},
        "S":  {"waistCm": 72, "hipCm": 94,  "inseamCm": 76, "lengthCm": 99},
        "M":  {"waistCm": 80, "hipCm": 102, "inseamCm": 78, "lengthCm": 102},
        "L":  {"waistCm": 88, "hipCm": 110, "inseamCm": 80, "lengthCm": 105},
        "XL": {"waistCm": 96, "hipCm": 118, "inseamCm": 82, "lengthCm": 108},
    },
    "Dresses": {
        "XS": {"shoulderCm": 37, "bustCm": 84,  "waistCm": 66, "hipCm": 90,  "lengthCm": 108},
        "S":  {"shoulderCm": 39, "bustCm": 90,  "waistCm": 72, "hipCm": 96,  "lengthCm": 112},
        "M":  {"shoulderCm": 42, "bustCm": 98,  "waistCm": 80, "hipCm": 104, "lengthCm": 116},
        "L":  {"shoulderCm": 45, "bustCm": 106, "waistCm": 88, "hipCm": 112, "lengthCm": 120},
        "XL": {"shoulderCm": 48, "bustCm": 114, "waistCm": 96, "hipCm": 120, "lengthCm": 124},
    }
}

def run_vton(user_image_path: str, garment_image_path: str, description: str = "garment", category: str = "tops") -> str:
    """
    Calls the IDM-VTON API on Hugging Face space.
    Falls back to local heuristic-based try-on if API fails.
    """
    try:
        from gradio_client import handle_file

        client = _get_gradio_client()
        
        vton_category = "upper_body"
        if category.lower() in ["bottoms", "pants", "skirts", "trouser", "jean"]:
            vton_category = "lower_body"
        elif category.lower() in ["dresses", "fullbody", "suit"]:
            vton_category = "dresses"

        result = client.predict(
            dict={"background": handle_file(user_image_path), "layers": [], "composite": None},
            garm_img=handle_file(garment_image_path),
            garment_des=description,
            is_checked=True,
            is_checked_crop=False,
            denoise_steps=30,
            seed=42,
            api_name="/tryon"
        )
        
        if isinstance(result, (list, tuple)) and len(result) > 0:
            return result[0]
        return result
    except Exception as e:
        print(f"Error in IDM-VTON API: {e}. Falling back to local processing...")
        return run_local_tryon_fallback(user_image_path, garment_image_path, category)


def _crop_garment(image, category):
    # Ignore faint edge noise and a narrow, centered hanger above the collar.
    alpha = image.getchannel("A")
    box = alpha.point(lambda a: 255 if a > 40 else 0).getbbox()
    if not box:
        raise ValueError("No garment silhouette found. Use a transparent garment image.")
    image = image.crop(box)
    if any(k in category.lower() for k in ("top", "shirt", "dress", "jacket")):
        mask = np.asarray(image.getchannel("A")) > 40
        h, w = mask.shape
        widths = mask.sum(axis=1)
        # A narrow hook can connect a hand to a wooden hanger. Look
        # for a sustained thin bridge, then follow the torso fabric colour
        # through the collar region only, leaving prints below it intact.
        hook = np.flatnonzero((widths > 0) & (widths < .035 * w))
        hook = hook[hook < .32 * h]
        if hook.size >= max(4, .02 * h) and widths[:hook[-1]].max() > .15 * w:
            start = int(hook[-1]) + 1
            rgb = np.asarray(image)[:, :, :3]
            swatch = rgb[int(.55*h):int(.75*h), int(.35*w):int(.65*w)]
            fabric = np.median(swatch, axis=(0, 1))
            similar = cv2.inRange(rgb, fabric - 50, fabric + 50) > 0
            fabric_rows = (similar & mask).sum(axis=1)
            body = np.flatnonzero(fabric_rows[start:] > .55 * w)
            if body.size and start + body[0] < .48 * h:
                end = start + int(body[0])
                rgba = np.array(image)
                rgba[:start, :, 3] = 0
                rgba[start:end, :, 3] *= similar[start:end]
                # Reconstruct the top seam behind the hanger ends from
                # adjacent fabric, tapering the extension towards the chest.
                occupied = rgba[:, :, 3] > 40
                edge = occupied.argmax(axis=0).astype(np.float32)
                collar = int(np.flatnonzero(fabric_rows[start:] > .16 * w)[0]) + start
                x = np.arange(w, dtype=np.float32)
                weight = np.clip((.29 - np.abs(x / w - .5)) / .12, 0, 1)
                shift = np.clip(edge - collar + .045 * h, 0, .088 * h) * weight
                shift = cv2.GaussianBlur(shift[None, :], (0, 1), w * .015)
                limit = min(h, collar + int(.16 * h))
                yy, xx = np.indices((limit, w), dtype=np.float32)
                yy += shift * np.clip(1 - (yy - collar) / (.15 * h), 0, 1)
                # Interpolate premultiplied colours to avoid a pale hanger fringe.
                strip = np.asarray(Image.fromarray(rgba[:limit]).convert("RGBa"))
                warped = cv2.remap(strip, xx, yy, cv2.INTER_LINEAR)
                rgba[:limit] = np.asarray(Image.frombytes("RGBa", (w, limit), warped.tobytes()).convert("RGBA"))
                # Bridge small gaps left where the wooden hanger crossed the seam.
                top = (rgba[:, :, 3] > 128).argmax(axis=0)
                for col in np.flatnonzero(weight > .55):
                    first = top[col]
                    target = max(0, round(collar - .043 * h + .085 * h * (1 - weight[col])))
                    if target < first < target + .045 * h:
                        rgba[target:first, col] = rgba[first + 1, col]
                image = Image.fromarray(rgba)
                return image.crop(image.getchannel("A").getbbox())
        broad = np.flatnonzero(widths >= w * 0.12)
        if broad.size:
            y = int(broad[0])
            if 0.04 * h <= y <= 0.3 * h:
                _, xs = np.where(mask[:y])
                if xs.size and np.max(abs(xs - w / 2)) < w * 0.12:
                    image = image.crop((0, y, w, h))
    return image


def _color_outline(rgb, border, strength):
    """Separate coloured fabric from cast shadows along its Lab colour direction."""
    h, w = rgb.shape[:2]
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)
    samples = cv2.cvtColor(border.reshape(-1, 1, 3), cv2.COLOR_RGB2LAB)[:, 0]
    bg = np.median(samples, axis=0).astype(np.float32)
    cloth = np.median(lab[h//3:2*h//3, w//3:2*w//3], axis=(0,1))
    delta = cloth - bg
    noise = np.percentile(np.linalg.norm(samples[:,1:] - bg[1:], axis=1), 75)
    if np.linalg.norm(delta[1:]) < max(10 if abs(delta[0]) > 70 else 14, 3*noise):
        return None
    # Lightness varies strongly within a shadow. Downweight it in the
    # projection while retaining a contribution from dark seams.
    axis = delta * [.01, 1, 1]
    axis = (axis / np.dot(delta, axis)).astype(np.float32)
    score = cv2.transform(lab.astype(np.float32), axis[None,:]) - bg.dot(axis)
    scale = min(h,w)
    score = cv2.GaussianBlur(score,(0,0), max(.75,scale/800))
    mask = (score > np.interp(strength,[4,32,96],[.46,.53,.62])).astype(np.uint8)
    r = max(1,round(scale*.005))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1))
    mask = cv2.morphologyEx(mask,cv2.MORPH_CLOSE,kernel)
    contours, _ = cv2.findContours(mask,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    # Restore enclosed prints, plackets and contrasting inner layers.
    cv2.drawContours(mask,contours,-1,1,cv2.FILLED)
    mask = cv2.morphologyEx(mask,cv2.MORPH_OPEN,kernel)
    if .09 < mask.mean() < .88:
        return mask


def _remove_hanger_cap(image):
    """Remove a centrally protruding wooden hanger only above a supported collar."""
    rgba = np.array(image)
    h,w = rgba.shape[:2]
    mask = rgba[:,:,3] > 128
    widths = mask.sum(axis=1)
    rows = np.flatnonzero(widths > .045*w)
    if not rows.size or rows[0] > .22*h:
        return image
    y = rows[0]
    xs = np.flatnonzero(mask[y])
    if xs[-1]-xs[0] > .13*w or abs(xs.mean()/w-.5) > .09:
        return image
    x = int(xs.mean())
    top = rgba[:y+int(.16*h),:,:3]
    wood = np.median(top[y:y+max(2,int(.024*h)),x-int(.016*w):x+int(.016*w)+1], axis=(0,1))
    body = np.median(rgba[h//3:2*h//3,w//3:2*w//3,:3],axis=(0,1))
    if wood[0]-wood[2] < 32 or np.linalg.norm(wood-body) < 52 or wood[0] < 140:
        return image
    near = cv2.inRange(top, wood-44, wood+44)
    near[~mask[:len(top)]] = 0
    _, labels = cv2.connectedComponents(near)
    label = labels[y+int(.012*h),x]
    if not label:
        return image
    cap = labels == label
    ys,xs = np.where(cap)
    if not (.1*w < np.ptp(xs) < .30*w and .04*h < np.ptp(ys) < .15*h):
        return image
    # Two sloping wooden arms meet over a darker inner neckline.
    ends = ys[np.abs(xs-x) > .36*np.ptp(xs)]
    if not ends.size or ends.max()-np.flatnonzero(cap[:,x])[-1] < .016*h:
        return image
    r = max(1,round(.002*w))
    removed = cv2.dilate(cap.astype(np.uint8),np.ones((2*r+1,2*r+1),np.uint8))
    rgba[:y,:,3] = 0
    rgba[:len(top),:,3] *= 1-removed
    return Image.fromarray(rgba)


def _studio_outline(rgb, strength, dark_backdrop=False, bottoms=False):
    """Trace local transitions on shaded backdrops where global colour overlaps cloth."""
    h, w = rgb.shape[:2]
    scale = min(h, w)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    sigma = max(.85, scale / 750)
    smooth = cv2.GaussianBlur(gray.astype(np.float32), (0, 0), sigma)
    gradient = cv2.magnitude(cv2.Sobel(smooth, cv2.CV_32F, 1, 0),
                             cv2.Sobel(smooth, cv2.CV_32F, 0, 1))
    # Bridge small breaks before tracing exterior contours. Keep the edge
    # threshold independent of the slider so weak seams don't disappear.
    edges = (gradient > 14 / sigma**.7).astype(np.uint8)
    if dark_backdrop:
        # When the item is much brighter than the set, avoid linking its
        # hem to texture on a dark floor or display stand.
        center = np.median(smooth[h//3:2*h//3,w//3:2*w//3])
        sides = np.median(smooth[:,[w//32,-w//32]])
        if center > sides+55:
            edges[smooth < center*.55] = 0
    margin = max(1, scale // 100)
    edges[:margin] = edges[-margin:] = 0
    edges[:, :margin] = edges[:, -margin:] = 0
    radius = max(2, round(scale * .012))
    def disk(r):
        return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2*r+1, 2*r+1))
    closed = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, disk(radius))
    contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    mask = np.zeros_like(edges)
    cv2.drawContours(mask, contours, -1, 1, cv2.FILLED)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, disk(max(2, radius//2)))
    trim = round(scale * np.interp(strength, [4, 32, 96], [0, .0025, .005]))
    if trim:
        mask = cv2.erode(mask, disk(trim))
    if bottoms and dark_backdrop:
        # The stand may close the inseam at the cuffs. A real gap has a
        # smooth background corridor between two textured inner leg edges.
        flat = (gradient < 7).astype(np.uint8)
        flat = cv2.morphologyEx(flat,cv2.MORPH_OPEN,disk(max(2,scale//130)))
        _, labels, stats, _ = cv2.connectedComponentsWithStats(flat)
        label = labels[int(.68*h),w//2]
        x,y,width,height,_ = stats[label]
        if (label and .18*h < y < .57*h and y+height > .85*h
                and .025*w < width < .22*w and abs(x+width/2-w/2) < .06*w):
            gap = cv2.dilate((labels == label).astype(np.uint8), disk(max(2,scale//240)))
            mask[gap > 0] = 0
    if .06 < mask.mean() < .86:
        return mask


def _hanging_shirt(rgb, mask, strength):
    """Refine a frontal collared shirt on a warm studio wall with cast shadows."""
    h,w = mask.shape
    if min(h,w)<180 or not .34<mask.mean()<.8:
        return mask
    # A small orange hanger over a wide, continuous chest.
    r,g,b = rgb.astype(np.int16).transpose(2,0,1)
    wood = (r>145) & (r-g>35) & (g-b>28) & (r-b>85)
    wood[int(h*.24):] = False
    wood[:,:int(w*.36)] = wood[:,int(w*.64):] = False
    yy,xx=np.where(wood)
    if len(xx)<.001*h*w or not .09*w<np.ptp(xx)<.26*w or abs(xx.mean()/w-.5)>.06:
        return mask
    if mask[h//4:h//2,w//3:2*w//3].mean()<.93:
        return mask
    scale=min(1,500/w,660/h)
    small=cv2.resize(rgb,None,fx=scale,fy=scale,interpolation=cv2.INTER_AREA)
    sh,sw=small.shape[:2]
    labels=cv2.resize(mask,(sw,sh),interpolation=cv2.INTER_NEAREST)+2
    labels[:max(1,round(yy.min()*scale)-2)]=labels[-1:]=0
    labels[:,:2]=labels[:,-2:]=0
    labels[sh//3:int(.83*sh),int(.28*sw):int(.72*sw)]=1
    labels[cv2.resize(wood.astype(np.uint8),(sw,sh))>0]=0
    cv2.setRNGSeed(42)
    cv2.grabCut(small,labels,None,None,None,3,cv2.GC_INIT_WITH_MASK)
    outline=cv2.resize(labels%2,(w,h),interpolation=cv2.INTER_NEAREST)
    contours,_=cv2.findContours(outline,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    cv2.drawContours(outline,contours,-1,1,cv2.FILLED)
    radius=max(1,round(w*.003))
    disk=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*radius+1,2*radius+1))
    outline=cv2.morphologyEx(outline,cv2.MORPH_OPEN,disk)
    if not .30<outline.mean()<.84:
        return mask
    return cv2.erode(outline,disk,iterations=int(np.interp(strength,[4,32,96],[0,1,2])))


def _dark_trousers(rgb, strength):
    """Dark pair on a graduated grey set, possibly inside a white screenshot frame."""
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    h,w = gray.shape
    smooth = cv2.GaussianBlur(gray,(0,0),max(.8,w/600))
    # Require two dark bands with a substantially lighter gap. Border
    # strips are unreliable when a tight crop touches one of the legs.
    band = smooth[int(h*.53):int(h*.77)]
    profile = np.median(band,axis=0)
    gap = np.median(profile[int(.47*w):int(.53*w)])
    legs = max(np.percentile(profile[int(w*a):int(w*b)],25)
               for a,b in ((.14,.41),(.59,.86)))
    if legs > 48 or not legs+42 < gap < 215:
        return None
    # Track the bright end of each row while excluding the white frame.
    light = np.percentile(np.minimum(smooth,210),90,axis=1)
    # A light logo can dominate a tightly cropped row. Interpolate from
    # the unobstructed backdrop instead of letting the threshold jump.
    ramp = np.interp(np.arange(h)/h,[0,.30,.62,1],[.46,.68,.94,.94])*gap
    limit = np.clip(np.clip(light,ramp*.94,ramp*1.07)*
                    np.interp(strength,[4,32,96],[.86,.84,.78]),36,125)
    mask = (smooth < limit[:,None]).astype(np.uint8)
    # A dark display base starts with a sharp, broad change at the sides
    # and between the cuffs. Preserve each cuff until it meets the base.
    center = np.median(smooth[:,int(.47*w):int(.53*w)],axis=1)
    drop = np.flatnonzero((center < gap*.68) & (light < gap*.8) & (np.arange(h)>.72*h))
    if drop.size:
        y = int(drop[0])
        base = mask[max(0,y-int(.025*h)):y].mean(axis=0) > .75
        if .2 < base.mean() < .93:
            mask[y:] &= base
            for a,b in ((0,w//2),(w//2,w)):
                rows = smooth[y:,a:b][:,base[a:b]]
                if rows.shape[1] < .09*w:
                    return None
                clear = np.flatnonzero(np.percentile(rows,25,axis=1) > max(32,legs+23))
                if clear.size:
                    mask[y+clear[0]:,a:b] = 0
                # At the floor the cuffs are darker than the illuminated slab.
                mask[y:,a:b] &= smooth[y:,a:b] < max(36,legs+28)
    r = max(2,round(.005*w))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1))
    mask = cv2.morphologyEx(mask,cv2.MORPH_CLOSE,kernel)
    contours,_ = cv2.findContours(mask,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    cv2.drawContours(mask,contours,-1,1,cv2.FILLED)
    mask = cv2.morphologyEx(mask,cv2.MORPH_OPEN,kernel)
    if .18 < mask.mean() < .93:
        return mask


def extract_garment_item(garment_img: Image.Image, category: str = "tops", *, shopper=False, tolerance=32) -> Image.Image:
    """
    Extracts isolated garment cleanly:
    - If transparent PNG, crops to alpha bounding box.
    - If solid/white background (e.g. e-commerce/inventory uploads), isolates garment via edge floodfill.
    """
    img_np = np.array(garment_img)
    if garment_img.mode == 'RGBA':
        alpha = img_np[:, :, 3]
        if shopper and np.mean(alpha < 32) > .01:
            return single_product(garment_img, category)
        if not shopper and np.mean(alpha < 240) > 0.03:  # Genuine transparency detected
            bbox = garment_img.split()[-1].getbbox()
            if bbox:
                return _crop_garment(garment_img, category)
    
    # Process RGB / Solid background
    rgb = img_np[:, :, :3]
    h, w = rgb.shape[:2]
    
    # Sample boundary corners to determine background color
    corners = [rgb[0, 0], rgb[0, w-1], rgb[h-1, 0], rgb[h-1, w-1]]
    bg_color = np.median(corners, axis=0)
    flat_light = False
    dress_component = None
    outline = None
    if shopper:
        # JPEG corners often contain a one-pixel frame darker than the studio
        # backdrop. Sample inset strips and check agreement before lowering
        # the threshold for white-on-white products.
        k = max(1, min(h, w) // 80)
        if min(h, w) < 12:
            raise ValueError("Use a larger garment photo.")
        border = np.concatenate([strip.reshape(-1, 3) for strip in (
            rgb[k:2*k], rgb[-2*k:-k], rgb[:, k:2*k], rgb[:, -2*k:-k])])
        bg_color = np.median(border, axis=0)
        spread = np.linalg.norm(border - bg_color, axis=1)
        flat_light = bg_color.min() > 210 and np.percentile(spread, 80) < 8
        variation = np.median(spread)
        if category.lower() in ("bottoms","trousers","pants"):
            outline = _dark_trousers(rgb,tolerance)
        if outline is None and not flat_light and variation < 70:
            outline = _color_outline(rgb, border, tolerance)
            if outline is None and (bg_color.min() > 135 or variation > 8):
                outline = _studio_outline(rgb, tolerance, bg_color.max() < 135,
                                          category.lower() in ("bottoms","trousers","pants"))
                if outline is not None and category.lower()=="tops" and bg_color[0]-bg_color[2]>20:
                    outline = _hanging_shirt(rgb, outline, tolerance)
    
    if outline is not None:
        alpha = outline * 255
    else:
        # Calculate color distance from background
        diff = np.linalg.norm(rgb.astype(np.float32) - bg_color.astype(np.float32), axis=2)
        if flat_light:
            # Smooth the distance field only. Texture, placket and white highlights
            # stay at source resolution. Never flood from a dark outer border.
            raw_diff = diff
            diff = cv2.GaussianBlur(diff, (5, 5), 1)
            diff[:k] = diff[-k:] = 0
            diff[:, :k] = diff[:, -k:] = 0
            # A saturated shirt against white can tolerate removal of a wider
            # JPEG halo. Keep the low threshold on pale products and prints.
            sample = rgb[h//4:3*h//4, w//3:2*w//3]
            contrast = float(np.percentile(np.ptp(sample, axis=2), 50))
            distance = np.percentile(diff[h//4:3*h//4, w//3:2*w//3], 60)
            # Neutral dark dresses also have high contrast. A pale JPEG
            # halo can join a price label to the skirt and shift the anchor.
            if category.lower() == "dresses" and distance > 240:
                contrast = max(contrast, 90)
                # Establish connectivity before smoothing bridges small gaps.
                # Only trim outside a dominant silhouette, preserving the
                # usual multi-product rejection when several items compete.
                _, ids, stats, _ = cv2.connectedComponentsWithStats((raw_diff > 55).astype(np.uint8))
                sizes = stats[1:, cv2.CC_STAT_AREA]
                if sizes.size and sizes.max() > .12*h*w and (sizes > .1*sizes.max()).sum() == 1:
                    dress_component = np.pad((ids == 1+sizes.argmax()).astype(np.uint8), 1)
                    # Exclude only exterior noise, never enclosed light prints.
                    cv2.floodFill(dress_component, None, (0, 0), 2)
                    dress_component = (dress_component[1:-1, 1:-1] != 2).astype(np.uint8)
            tolerance = max(3, min(.5 * distance, np.interp(contrast, [25, 90], [14, 80]),
                                   tolerance * np.interp(contrast, [25, 90], [.375, 1.45])))
        is_bg = diff < tolerance
        if not shopper:
            is_bg |= (rgb.min(axis=2) > 238)

        # A padded rim connects every eligible perimeter pixel to one seed.
        padded = np.pad(is_bg.astype(np.uint8), 1, constant_values=1)
        cv2.floodFill(padded, None, (0, 0), 128)
        bg_map = padded[1:-1,1:-1]

        # For bottoms, also clear out the white/background inseam gap between legs
        cat_lower = (category or "").lower()
        is_bottom_cat = any(k in cat_lower for k in ["bottom", "pant", "skirt", "trouser", "jean", "short"])
        if is_bottom_cat and not shopper:
            num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(is_bg.astype(np.uint8))
            for label_idx in range(1, num_labels):
                cY = centroids[label_idx][1]
                cX = centroids[label_idx][0]
                if cY > h * 0.30 and abs(cX - w // 2) < w * 0.42:
                    bg_map[labels == label_idx] = 128

        external_bg = bg_map == 128
        alpha = (~external_bg).astype(np.uint8) * 255

    # Clean up minor edge noise and soften alpha
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    alpha = cv2.morphologyEx(alpha, cv2.MORPH_CLOSE, kernel)
    if flat_light:
        alpha = cv2.medianBlur(alpha, 5)
    alpha = cv2.GaussianBlur(alpha, (3, 3), 0)
    if dress_component is not None:
        alpha[cv2.dilate(dress_component, kernel) == 0] = 0
    
    # Remove the background-coloured antialias fringe before magnifying
    # small catalogue photos. Fill edge colours from the nearest interior.
    interior = cv2.erode(alpha, kernel) > 240
    if interior.any():
        _, labels = cv2.distanceTransformWithLabels(
            (~interior).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        edge = (~interior) & (alpha > 0)
        rgb = rgb.copy()
        rgb[edge] = rgb[interior][labels[edge] - 1]
    rgba = np.dstack([rgb, alpha])
    garm_clean = Image.fromarray(rgba, 'RGBA')
    if shopper:
        if category.lower() in ("tops","dresses"):
            garm_clean = _remove_hanger_cap(garm_clean)
        return single_product(garm_clean, category)
    return _crop_garment(garm_clean, category)


def single_product(image, category):
    """Reject ambiguous shop grids. Strip detached price tags and small specks."""
    rgba = np.array(image)
    alpha = rgba[:, :, 3]
    _, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 40).astype(np.uint8))
    areas = stats[1:, cv2.CC_STAT_AREA]
    if not areas.size or areas.max() < max(256, alpha.size * .025):
        raise ValueError("No clear item. Reduce background removal or crop closer.")
    main = 1 + int(areas.argmax())
    if (areas > areas.max() * .24).sum() > 1:
        raise ValueError("Several objects detected. Drag a crop around one garment.")
    if areas.max() > alpha.size * .965:
        raise ValueError("Background unclear. Leave a plain margin or use a transparent PNG.")
    # Retain original soft edge pixels adjacent to the selected component.
    keep = cv2.dilate((labels == main).astype(np.uint8), np.ones((3, 3), np.uint8))
    alpha[keep == 0] = 0
    return _crop_garment(Image.fromarray(rgba), category)


def analyze_garment_geometry(garment_rgba: Image.Image, category: str = "Tops") -> dict:
    """
    Analyzes garment alpha mask to precisely detect its true anatomical landmark features:
    - Collar opening and notch
    - True left and right shoulder seam points
    - Left and right sleeve tips
    - Left and right armpits (torso side junctions)
    - Left, center, and right bottom hem
    """
    arr = np.array(garment_rgba)
    alpha = arr[:, :, 3]
    h, w = alpha.shape
    
    mask = alpha > 40
    ys, xs = np.where(mask)
    if len(xs) == 0:
        return None
    
    y_min, y_max = int(ys.min()), int(ys.max())
    x_min, x_max = int(xs.min()), int(xs.max())
    garment_w = max(1, x_max - x_min)
    garment_h = max(1, y_max - y_min)
    cx = (x_min + x_max) // 2

    cat_lower = (category or "").lower()
    is_bottom_cat = any(k in cat_lower for k in ["bottom", "pant", "skirt", "trouser", "jean", "short"])
    if is_bottom_cat:
        waist_y = min(h - 1, max(0, y_min + max(1, int(garment_h * 0.05))))
        row_waist = np.where(mask[waist_y, :])[0]
        if len(row_waist) > 0:
            w_left, w_right = int(row_waist.min()), int(row_waist.max())
        else:
            w_left, w_right = x_min, x_max
            
        hip_y = min(h - 1, max(0, y_min + int(garment_h * 0.25)))
        row_hip = np.where(mask[hip_y, :])[0]
        if len(row_hip) > 0:
            h_left, h_right = int(row_hip.min()), int(row_hip.max())
        else:
            h_left, h_right = w_left, w_right

        hem_y = max(y_min, min(h - 1, y_max - 2))
        # Require fabric on both sides of a persistent central gap.
        # A single slit or a transparent pixel is insufficient to split a skirt.
        band = mask[int(h*.62):int(h*.90)]
        split = (band[:, :w//2].any(axis=1) & band[:, w//2:].any(axis=1)
                 & ~band[:, cx])
        style = garment_rgba.info.get("catalog_style", "")
        legs = style.startswith("inv-pant-") or (
            not style.startswith("inv-skirt-") and split.size and split.mean() > .72)
        return {
            'is_bottom': True,
            'separate_legs': bool(legs),
            'collar': (float(cx), float(y_min)),
            'waist_l': (float(w_left), float(waist_y)),
            'waist_r': (float(w_right), float(waist_y)),
            'waist_cx': float((w_left + w_right) / 2.0),
            'waist_w': float(max(10, w_right - w_left)),
            'hip_l': (float(h_left), float(hip_y)),
            'hip_r': (float(h_right), float(hip_y)),
            'hip_w': float(max(10, h_right - h_left)),
            'hem_c': (float(cx), float(hem_y)),
            'shoulder_span': float(max(10, w_right - w_left)),
            'garment_width': float(garment_w),
            'garment_height': float(garment_h),
            'center_x': float(cx),
            'y_min': float(y_min),
            'y_max': float(hem_y)
        }
    
    # 1. Collar Opening: center point at topmost row band
    collar_y = y_min
    for y in range(y_min, min(y_min + int(garment_h * 0.25), h)):
        if mask[y, cx]:
            collar_y = y
            break
            
    # 2. Shoulder Seam Points:
    # Analyzes row band 15% to 30% from top
    shoulder_y = min(h - 1, max(0, y_min + int(garment_h * 0.18)))
    row_shoulders = np.where(mask[shoulder_y, :])[0]
    if len(row_shoulders) > 0:
        s_left = int(row_shoulders.min())
        s_right = int(row_shoulders.max())
    else:
        s_left = cx - int(garment_w * 0.35)
        s_right = cx + int(garment_w * 0.35)
        
    # Check if sleeves extend significantly further than shoulders (e.g. long sleeves vs short sleeves)
    sleeve_y = min(h - 1, max(0, y_min + int(garment_h * 0.35)))
    row_sleeves = np.where(mask[sleeve_y, :])[0]
    if len(row_sleeves) > 0:
        sl_left = int(row_sleeves.min())
        sl_right = int(row_sleeves.max())
    else:
        sl_left, sl_right = s_left, s_right
        
    # Measure the central fabric panel below the armpits, excluding
    # separated sleeves. A band avoids sensitivity to a single noisy row.
    panels = []
    for y in range(y_min + int(garment_h * .52), y_min + int(garment_h * .74)):
        edges = np.flatnonzero(np.diff(np.r_[False, alpha[y] > 128, False]))
        for left, right in edges.reshape(-1, 2):
            if left <= cx < right and right - left >= garment_w * .28:
                panels.append((left, right - 1))
                break
    armpit_y = int(y_min + garment_h * .56)
    ap_left, ap_right = np.median(panels, axis=0) if panels else (s_left, s_right)

    # Touching sleeves form one broad run through the chest. Look for
    # bilateral cuff ends followed by a sustained narrower central hem.
    if cat_lower in ("tops", "shirt", "jacket") and (
            ap_right-ap_left > .81*garment_w or
            (min(ap_left,w-ap_right)<.12*w and abs((ap_left+ap_right)/2-cx)>.03*w)):
        for start in range(int(.63*h),int(.88*h),max(1,h//100)):
            band = mask[start:start+max(3,int(.07*h))]
            occupied = band.mean(axis=0) > .8
            if not occupied[cx]:
                continue
            gaps = np.flatnonzero(~occupied)
            if not (np.any(gaps < cx) and np.any(gaps > cx)):
                continue
            left,right = gaps[gaps < cx][-1]+1,gaps[gaps > cx][0]-1
            if (.48*w < right-left < .79*w and min(left,w-right) > .09*w
                    and abs((left+right)/2-cx) < .03*w and band[:,cx].mean() > .9):
                ap_left,ap_right = left,right
                break

    # In the local flat lays the jacket and hoodie sleeves touch the
    # torso. Their seam locations are known even without an alpha gap.
    seams = {"inv-jacket-denim": (.18, .82), "inv-hoodie-red": (.19, .81)}
    style = garment_rgba.info.get("catalog_style")
    if style in seams:
        ap_left, ap_right = (fraction * w for fraction in seams[style])

    # 4. Waist: ~65% down
    waist_y = min(h - 1, max(0, y_min + int(garment_h * 0.68)))
    row_waist = np.where(mask[waist_y, :])[0]
    if len(row_waist) > 0:
        w_left = int(row_waist.min())
        w_right = int(row_waist.max())
    else:
        w_left = cx - int(garment_w * 0.28)
        w_right = cx + int(garment_w * 0.28)
        
    # 5. Hem: at bottom
    hem_y = max(y_min, min(h - 1, y_max - 2))
    row_hem = np.where(mask[hem_y, :])[0]
    if len(row_hem) > 0:
        h_left = int(row_hem.min())
        h_right = int(row_hem.max())
    else:
        h_left, h_right = w_left, w_right
        
    # Both the live renderer and still compositor use this fabric anchor.
    panel = ap_right - ap_left
    columns = [int(cx + side * panel * .37) for side in (-1, 1)]
    tops = [np.flatnonzero(mask[:, x]) for x in columns if 0 <= x < w]
    seam_y = None
    if len(tops) == 2 and all(t.size and t[0] < h * .22 for t in tops):
        seam_y = float((tops[0][0] + tops[1][0]) / 2)
    long_sleeves = bool(np.count_nonzero(mask[int(h * .58):].any(axis=0)) > panel * 1.16)
    sleeve_end = None
    long_top = False
    if not style and cat_lower in ("tops","shirt","jacket") and .4*w < panel < .81*w:
        # Require material on both outer sides. A flaring hem and the
        # lower edge of an open placket must not become cuff texture.
        left = mask[:, :int(.7*ap_left)].sum(axis=1)
        right = mask[:, int(ap_right+.3*(w-ap_right)):].sum(axis=1)
        cuff = np.flatnonzero(np.minimum(left,right) > .03*w)
        if cuff.size > .09*h:
            sleeve_end = float(min(1, (cuff[-1]+1)/h+.012))
            long_sleeves = sleeve_end > .55
            long_top = bool(2.2 < h/panel and .54 < sleeve_end < .75
                            and mask[int(.91*h)].sum() > .84*panel)
    shoulder_span = max(10, abs(s_right - s_left))
    
    return {
        'collar': (float(cx), float(collar_y)),
        'style': style,
        'seam_y': seam_y,
        'long_sleeves': long_sleeves,
        'sleeve_end': sleeve_end,
        'longTop': long_top,
        'shoulder_l': (float(s_left), float(shoulder_y)),
        'shoulder_r': (float(s_right), float(shoulder_y)),
        'sleeve_l': (float(sl_left), float(sleeve_y)),
        'sleeve_r': (float(sl_right), float(sleeve_y)),
        'armpit_l': (float(ap_left), float(armpit_y)),
        'armpit_r': (float(ap_right), float(armpit_y)),
        'waist_l': (float(w_left), float(waist_y)),
        'waist_r': (float(w_right), float(waist_y)),
        'hem_l': (float(h_left), float(hem_y)),
        'hem_c': (float(cx), float(hem_y)),
        'hem_r': (float(h_right), float(hem_y)),
        'shoulder_span': float(shoulder_span),
        'garment_width': float(garment_w),
        'garment_height': float(garment_h),
        'center_x': float(cx),
        'y_min': float(y_min),
        'y_max': float(hem_y)
    }


def get_cloth_segmentation_mask(user_orig: Image.Image) -> np.ndarray:
    """
    Runs u2net_cloth_seg on the user image to locate existing clothing.
    Returns binary mask (uint8, 0 or 255) of size (uh, uw).
    """
    try:
        raw_io = io.BytesIO()
        user_orig.save(raw_io, format="PNG")
        mask_bytes = _cloth_seg_remove(raw_io.getvalue(), only_mask=True)
        mask_img = Image.open(io.BytesIO(mask_bytes)).convert("L")
        if mask_img.size != user_orig.size:
            mask_img = mask_img.resize(user_orig.size, Image.BILINEAR)
        return np.array(mask_img) > 120
    except Exception as e:
        print(f"[warning] cloth_seg fallback failed: {e}")
        return None


def _align_sleeves(canvas, arms, span, panel_width, garment_width, short_sleeves):
    """Remap the outer fabric toward each elbow without shifting the chest print."""
    h, w = canvas.shape[:2]
    if not arms or garment_width < panel_width * 1.12:
        return canvas
    grid_y, grid_x = np.indices((h, w), dtype=np.float32)
    src_x, src_y = grid_x.copy(), grid_y.copy()
    left, right = arms[0][0], arms[1][0]
    cx = (left["x"] + right["x"]) / 2
    tilt = math.atan2(right["y"] - left["y"], right["x"] - left["x"])
    for sign, (shoulder, elbow) in zip((-1, 1), arms):
        if not elbow or elbow["vis"] < .55:
            continue
        dy = elbow["y"] - shoulder["y"]
        dx = sign * (elbow["x"] - shoulder["x"])
        if abs(tilt) > math.radians(25) or not .25 * span < dy < 1.4 * span or not -.25 * span < dx < span:
            continue
        # Work outward from the panel seam in the tilted shirt frame.
        y = grid_y - shoulder["y"]
        axis = cx - (grid_y - (left["y"] + right["y"]) / 2) * math.tan(tilt)
        lateral = sign * (grid_x - axis)
        slope = np.clip(dx / dy + sign * math.tan(tilt), -.2, .85)
        reach = np.clip(y / dy, 0, 1) * dy * slope
        ease = np.clip((y / span + .24) / .3, 0, 1)
        outer = garment_width / 2
        seam = panel_width / 2
        # Keep the torso width stable while widening the sleeve over the arm.
        target = (.88 * span + reach * .41) if short_sleeves else (.76 * span + reach * .7)
        target *= panel_width / (1.24 * span)
        delta = np.clip(target - outer, -.32 * span, .28 * span) * ease
        blend = np.clip((lateral - seam) / np.maximum(outer + delta - seam, 1), 0, 1)
        src_x -= sign * delta * blend
        if short_sleeves:
            cuff = np.clip((lateral - seam) / (.1 * span), 0, 1)
            src_y += np.clip(y, 0, span) * .24 * cuff
    return cv2.remap(canvas, src_x, src_y, cv2.INTER_LINEAR)


def run_local_tryon_fallback(
    user_image_path: str, 
    garment_image_path: str, 
    category: str = "tops", 
    pose_landmarks: list = None,
    garment_size: str = "M",
    garment_color: str = None,
    garment_measurements: dict = None,
    fit_scale: float = 1.0,
    vertical_offset: float = 0.0,
    is_ai_mode: bool = False,
    output_path: str = None,
    clean_garment_out_path: str = None
) -> str:
    """
    Fit a 2D garment to pose landmarks and composite with soft shadows.
    """
    with Image.open(user_image_path) as u:
        user_orig = u.convert("RGBA")
        if max(user_orig.size) > 1024:
            user_orig.thumbnail((1024, 1024), Image.LANCZOS)
    with Image.open(garment_image_path) as g:
        garment_orig = g.convert("RGBA")

    uw, uh = user_orig.size
    garment_item = extract_garment_item(garment_orig, category=category)
    if clean_garment_out_path:
        try:
            garment_item.save(clean_garment_out_path, format="PNG")
        except Exception as e:
            print(f"[vton] Warning saving clean garment: {e}")
    gw, gh = garment_item.size
    print(f"[vton] Isolated garment item: {gw}x{gh}, category={category}, size={garment_size}")

    cat_lower = (category or "").lower()
    is_bottom = any(k in cat_lower for k in ["bottom", "pant", "skirt", "trouser", "jean", "short"])
    is_dress = any(k in cat_lower for k in ["dress", "fullbody", "suit", "anarkali", "kurti"])

    # ─────────────────────────────────────────────────────────────────────────
    # 1. Size Grade Multipliers (XS, S, M, L, XL)
    # ─────────────────────────────────────────────────────────────────────────
    SIZE_GRADE_FACTORS = {
        "XS": 0.88,
        "S":  0.94,
        "M":  1.00,
        "L":  1.08,
        "XL": 1.18,
    }
    size_grade = SIZE_GRADE_FACTORS.get(garment_size, 1.00)
    effective_scale = size_grade * (fit_scale if fit_scale is not None else 1.0)

    # ─────────────────────────────────────────────────────────────────────────
    # 2. Extract Garment Feature Landmarks
    # ─────────────────────────────────────────────────────────────────────────
    geom = analyze_garment_geometry(garment_item, category=category)
    if not geom:
        print("[vton] Could not extract garment geometry, falling back to bounding box")
        geom = {
            'collar': (gw / 2.0, 0.0),
            'shoulder_l': (gw * 0.15, gh * 0.18),
            'shoulder_r': (gw * 0.85, gh * 0.18),
            'sleeve_l': (0.0, gh * 0.35),
            'sleeve_r': (float(gw), gh * 0.35),
            'armpit_l': (gw * 0.20, gh * 0.42),
            'armpit_r': (gw * 0.80, gh * 0.42),
            'waist_l': (gw * 0.22, gh * 0.68),
            'waist_r': (gw * 0.78, gh * 0.68),
            'waist_cx': gw / 2.0,
            'waist_w': gw * 0.75,
            'hem_l': (gw * 0.22, float(gh)),
            'hem_c': (gw / 2.0, float(gh)),
            'hem_r': (gw * 0.78, float(gh)),
            'shoulder_span': gw * 0.70,
            'garment_width': float(gw),
            'garment_height': float(gh),
            'center_x': gw / 2.0,
            'y_min': 0.0,
            'y_max': float(gh)
        }

    # ─────────────────────────────────────────────────────────────────────────
    # 3. Detect User Body Landmarks & Pose (Upper & Lower Body)
    # ─────────────────────────────────────────────────────────────────────────
    arms = []
    body_detected = False
    shoulder_cx, shoulder_cy = uw / 2.0, uh * 0.32
    neck_x = uw / 2.0
    shoulder_dist = uw * 0.22
    chin_protect_y = uh * 0.20
    neck_base_y = uh * 0.27
    shoulder_top_y = uh * 0.29
    torso_h = uh * 0.26
    roll_deg = 0.0

    # Lower body state (waistline, hips, knees, ankles)
    lower_body_detected = False
    waist_cy = uh * 0.50
    hip_cx = uw / 2.0
    hip_cy = uh * 0.55
    hip_dist = uw * 0.12
    outer_hip_width = uw * 0.28
    leg_span = uh * 0.44
    lower_body_cx = uw / 2.0
    has_ankles = False
    has_knees = False

    if pose_landmarks and len(pose_landmarks) >= 13:
        try:
            def _extract_pt(lm):
                if lm is None:
                    return None
                vis = lm.get("visibility", 1.0) if isinstance(lm, dict) else getattr(lm, "visibility", 1.0)
                x = (lm.get("x") if isinstance(lm, dict) else lm.x) * uw
                y = (lm.get("y") if isinstance(lm, dict) else lm.y) * uh
                return {"x": float(x), "y": float(y), "vis": float(vis)}

            ls = _extract_pt(pose_landmarks[11])
            rs = _extract_pt(pose_landmarks[12])
            nose = _extract_pt(pose_landmarks[0]) if len(pose_landmarks) > 0 else None

            if ls and rs and ls["vis"] > 0.15 and rs["vis"] > 0.15:
                # Guarantee viewer-left (smaller x) and viewer-right (larger x)
                pt_l = ls if ls["x"] < rs["x"] else rs
                pt_r = rs if ls["x"] < rs["x"] else ls

                shoulder_cx = (pt_l["x"] + pt_r["x"]) / 2.0
                shoulder_cy = (pt_l["y"] + pt_r["y"]) / 2.0
                neck_x = shoulder_cx
                dx = pt_r["x"] - pt_l["x"]
                dy = pt_r["y"] - pt_l["y"]
                shoulder_dist = max(30.0, math.hypot(dx, dy))
                shoulder_top_y = shoulder_cy - (shoulder_dist * 0.14)

                # Natural shoulder tilt
                if abs(dy) > 1.5:
                    tilt = -math.degrees(math.atan2(dy, dx))
                    if abs(tilt) <= 25.0:
                        roll_deg = tilt

                if nose and nose["vis"] > 0.15:
                    nose_y = nose["y"]
                    chin_protect_y = nose_y + (shoulder_cy - nose_y) * 0.55
                else:
                    chin_protect_y = shoulder_cy - shoulder_dist * 0.35

                neck_base_y = shoulder_cy - (shoulder_dist * 0.10)
                body_detected = True
                print(f"[vton] Verified upper pose: center=({shoulder_cx:.1f}, {shoulder_cy:.1f}), neck=({neck_x:.1f}, {neck_base_y:.1f}), span={shoulder_dist:.1f}px")

            if body_detected and len(pose_landmarks) > 14 and not (is_bottom or is_dress):
                arms = sorted([(ls, _extract_pt(pose_landmarks[13])),
                               (rs, _extract_pt(pose_landmarks[14]))],
                              key=lambda pair: pair[0]["x"])

            # Extract lower body landmarks: hips (23, 24), knees (25, 26), ankles (27, 28)
            lh = _extract_pt(pose_landmarks[23]) if len(pose_landmarks) > 23 else None
            rh = _extract_pt(pose_landmarks[24]) if len(pose_landmarks) > 24 else None
            lk = _extract_pt(pose_landmarks[25]) if len(pose_landmarks) > 25 else None
            rk = _extract_pt(pose_landmarks[26]) if len(pose_landmarks) > 26 else None
            la = _extract_pt(pose_landmarks[27]) if len(pose_landmarks) > 27 else None
            ra = _extract_pt(pose_landmarks[28]) if len(pose_landmarks) > 28 else None

            if lh and rh and lh["vis"] > 0.15 and rh["vis"] > 0.15:
                h_l = lh if lh["x"] < rh["x"] else rh
                h_r = rh if lh["x"] < rh["x"] else lh
                hip_cx = (h_l["x"] + h_r["x"]) / 2.0
                hip_cy = (h_l["y"] + h_r["y"]) / 2.0
                h_dx = h_r["x"] - h_l["x"]
                h_dy = h_r["y"] - h_l["y"]
                hip_dist = max(20.0, math.hypot(h_dx, h_dy))

                # Pelvic tilt for bottoms
                if abs(h_dy) > 1.5:
                    hip_tilt = -math.degrees(math.atan2(h_dy, h_dx))
                    if abs(hip_tilt) <= 25.0 and is_bottom:
                        roll_deg = hip_tilt

                # Natural waistband sits ~32% above hip joints towards shoulders/navel
                if body_detected:
                    torso_h = max(30.0, hip_cy - shoulder_cy)
                    waist_cy = hip_cy - (torso_h * 0.32)
                    outer_hip_width = max(hip_dist * 2.35, shoulder_dist * 1.05)
                else:
                    waist_cy = hip_cy - (hip_dist * 0.55)
                    outer_hip_width = hip_dist * 2.35

                # Detect knees and ankles for leg span
                if la and ra and la["vis"] > 0.15 and ra["vis"] > 0.15:
                    has_ankles = True
                    ankle_cy = (la["y"] + ra["y"]) / 2.0
                    leg_span = max(80.0, ankle_cy - waist_cy)
                    lower_body_cx = hip_cx
                if lk and rk and lk["vis"] > 0.15 and rk["vis"] > 0.15:
                    has_knees = True
                    knee_cy = (lk["y"] + rk["y"]) / 2.0
                if has_knees and not has_ankles:
                    leg_span = max(80.0, (knee_cy - waist_cy) * 1.95)
                    lower_body_cx = hip_cx
                elif not has_ankles:
                    leg_span = max(80.0, hip_dist * 4.4)
                    lower_body_cx = hip_cx

                lower_body_detected = True
                print(f"[vton] Verified lower body pose: waist_cy={waist_cy:.1f}, leg_span={leg_span:.1f}px, outer_hip_w={outer_hip_width:.1f}px, cx={lower_body_cx:.1f}")
        except Exception as e:
            print(f"[vton] Error parsing pose landmarks: {e}")

    # Fallback to OpenCV frontal face & upper body cascades if pose tracking was unavailable or incomplete
    if not body_detected and not (is_bottom and lower_body_detected):
        print("[vton] Falling back to OpenCV face & upper body detection for anatomical body estimation")
        gray = cv2.cvtColor(np.array(user_orig)[:, :, :3], cv2.COLOR_RGB2GRAY)
        face_cascade = _get_cached_face_cascade()
        faces = face_cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=4, minSize=(30, 30)) if face_cascade else []
        valid_faces = [f for f in faces if f[1] < uh * 0.50]
        if len(valid_faces) > 0:
            fx, fy, fw, fh = min(valid_faces, key=lambda f: abs((f[0] + f[2]/2) - uw/2))
            neck_x = fx + fw / 2.0
            shoulder_cx = neck_x
            chin_protect_y = fy + fh
            neck_base_y = chin_protect_y + (fh * 0.18)
            shoulder_top_y = chin_protect_y + (fh * 0.30)
            shoulder_cy = chin_protect_y + (fh * 0.45)
            shoulder_dist = fw * 1.85
            roll_deg = 0.0

            head_h = fh
            torso_h = fh * 2.2
            waist_cy = shoulder_cy + torso_h
            hip_cx = shoulder_cx
            outer_hip_width = fw * 2.65
            leg_span = min(uh - waist_cy - 15, head_h * 3.8)
            lower_body_cx = hip_cx
            lower_body_detected = True
            body_detected = True
        else:
            if not body_detected:
                neck_x = uw / 2.0
                shoulder_cx = uw / 2.0
                shoulder_cy = uh * 0.32
                chin_protect_y = uh * 0.22
                neck_base_y = uh * 0.27
                shoulder_dist = uw * 0.22
                roll_deg = 0.0
            waist_cy = uh * 0.50
            hip_cx = uw / 2.0
            outer_hip_width = uw * 0.28
            leg_span = uh * 0.44
            lower_body_cx = hip_cx

    # ─────────────────────────────────────────────────────────────────────────
    # 4. Anatomical Sizing & Proportion Calculation
    # ─────────────────────────────────────────────────────────────────────────
    g_aspect = gw / max(1.0, gh)

    # Fit width and drop independently. Joint distances are internal,
    # so allow room for tissue and fabric outside the tracked points.
    if is_bottom:
        if body_detected and not lower_body_detected:
            lower_body_cx = shoulder_cx
            waist_cy = shoulder_cy + shoulder_dist
            outer_hip_width = shoulder_dist * 1.2
            leg_span = shoulder_dist * 2.5
        scale_x = outer_hip_width * .84 / max(10, geom["waist_w"])
        scale_y = scale_x
        if g_aspect < .70 and (has_ankles or has_knees):
            scale_y = leg_span / max(10, gh - geom["waist_l"][1])
    else:
        panel = geom["armpit_r"][0] - geom["armpit_l"][0]
        reference = geom["shoulder_span"] if is_dress else panel
        scale_x = shoulder_dist * 1.24 / max(10, reference, gw * .35)
        scale_y = scale_x
        drop = max(10, gh - geom["collar"][1])
        if body_detected and lower_body_detected and torso_h > shoulder_dist * .65:
            if is_dress:
                length = (knee_cy - neck_base_y) * 1.08 if has_knees else torso_h * 2.1
            else:
                length = hip_cy - neck_base_y + torso_h * .08
            # Retain the proportions of cropped tops and long dresses.
            scale_y = np.clip(length / drop, scale_x * .75, scale_x * 1.25)

    target_fit_w = round(np.clip(gw * scale_x * effective_scale, 2, 4 * uw))
    target_fit_h = round(np.clip(gh * scale_y * effective_scale, 2, 5 * max(uw, uh)))
    scale_x, scale_y = target_fit_w / gw, target_fit_h / gh

    # High-quality Lanczos scaling
    garment_scaled = garment_item.resize((target_fit_w, target_fit_h), Image.LANCZOS)

    # Apply subtle 3D anatomical volume depth shading across garment fabric
    gf_np = np.array(garment_scaled)
    if gf_np.shape[2] == 4 and target_fit_w > 10:
        xs = np.linspace(-1.0, 1.0, target_fit_w)
        cylinder_shading = 1.0 - 0.18 * (xs ** 2)
        for c in range(3):
            gf_np[:, :, c] = np.clip(gf_np[:, :, c].astype(np.float32) * cylinder_shading[np.newaxis, :], 0, 255).astype(np.uint8)
        garment_scaled = Image.fromarray(gf_np)

    # ─────────────────────────────────────────────────────────────────────────
    # 5. Anatomical Placement & Landmark Anchoring
    # ─────────────────────────────────────────────────────────────────────────
    if is_bottom:
        anchor_x, anchor_y = geom["waist_cx"], geom["waist_l"][1]
        dest_x, dest_y = lower_body_cx, waist_cy
    else:
        anchor_x, anchor_y = geom["collar"]
        dest_x, dest_y = neck_x, neck_base_y
        if body_detected and not is_dress and geom.get("seam_y") is not None:
            anchor_y = geom["seam_y"]
            dest_y = shoulder_top_y - shoulder_dist * .045

    garment_fitted = garment_scaled
    if abs(roll_deg) >= .75:
        garment_fitted = garment_scaled.rotate(roll_deg, resample=Image.BICUBIC, expand=True)
    else:
        roll_deg = 0
    rf_w, rf_h = garment_fitted.size
    rad = math.radians(roll_deg)
    dx = anchor_x * scale_x - target_fit_w / 2
    dy = anchor_y * scale_y - target_fit_h / 2
    paste_x = round(dest_x - rf_w / 2 - dx * math.cos(rad) - dy * math.sin(rad))
    paste_y = round(dest_y + vertical_offset * uh - rf_h / 2 + dx * math.sin(rad) - dy * math.cos(rad))

    # Assemble onto full-sized canvas
    garment_canvas = Image.new("RGBA", (uw, uh), (0, 0, 0, 0))

    px1 = max(0, paste_x)
    py1 = max(0, paste_y)
    px2 = min(uw, paste_x + rf_w)
    py2 = min(uh, paste_y + rf_h)

    gx1 = max(0, -paste_x)
    gy1 = max(0, -paste_y)
    gx2 = gx1 + (px2 - px1)
    gy2 = gy1 + (py2 - py1)

    if px2 > px1 and py2 > py1 and gx2 > gx1 and gy2 > gy1:
        g_crop = garment_fitted.crop((gx1, gy1, gx2, gy2))
        garment_canvas.paste(g_crop, (px1, py1))

    # ─────────────────────────────────────────────────────────────────────────
    # 6. Face Occlusion Cutoff & Soft Feathering
    # ─────────────────────────────────────────────────────────────────────────
    gc_np = np.array(garment_canvas)
    if arms:
        gc_np = _align_sleeves(gc_np, arms, shoulder_dist, panel * scale_x,
                               target_fit_w, not geom.get("long_sleeves"))
    user_np = np.array(user_orig)

    if chin_protect_y and not is_bottom:
        # Feather a curved neckline under the jaw without cutting a
        # rectangular notch out of the shoulders.
        radius = shoulder_dist * .25
        distance = (np.arange(uw) - neck_x) / radius
        edge = chin_protect_y + shoulder_dist * (.06 - .23 * distance ** 2)
        rows = min(uh, max(0, math.ceil(edge.max()) + 5))
        fade = np.clip((np.arange(rows)[:, None] - edge) / 5, 0, 1)
        gc_np[:rows, :, 3] = gc_np[:rows, :, 3] * fade
    elif is_bottom:
        # Soft feather top waistband edge (4 rows) for natural seamless waist integration
        wb_top = max(0, int(paste_y))
        if wb_top < uh:
            for r in range(wb_top, min(uh, wb_top + 4)):
                t = (r - wb_top + 1) / 4.0
                gc_np[r, :, 3] = (gc_np[r, :, 3].astype(np.float32) * t).astype(np.uint8)

    # ─────────────────────────────────────────────────────────────────────────
    # 7. Ambient Contact Shadow & Seamless Photographic Compositing
    # ─────────────────────────────────────────────────────────────────────────
    # Soft alpha edge
    garment_alpha = gc_np[:, :, 3].astype(np.float32) / 255.0
    garment_alpha_smooth = cv2.GaussianBlur(garment_alpha, (3, 3), 0.5)

    # Ambient Contact Shadow under neckline and armpit seams
    shadow_mask = cv2.dilate(gc_np[:, :, 3], cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)), iterations=1)
    shadow_mask = cv2.GaussianBlur(shadow_mask.astype(np.float32), (7, 7), 1.5) / 255.0
    ambient_shadow = np.clip(1.0 - (shadow_mask * (1.0 - garment_alpha_smooth) * 0.32), 0.68, 1.0)

    # Composite:
    # 1. Subtle contact shadow on user
    composite_rgb = user_np[:, :, :3].astype(np.float32)
    for c in range(3):
        composite_rgb[:, :, c] *= ambient_shadow

    # 2. Blend fitted garment over user
    g_rgb = gc_np[:, :, :3].astype(np.float32)
    alpha_3d = garment_alpha_smooth[:, :, np.newaxis]

    composite_rgb = composite_rgb * (1.0 - alpha_3d) + g_rgb * alpha_3d
    composite_rgb = np.clip(composite_rgb, 0, 255).astype(np.uint8)

    out_img = Image.fromarray(composite_rgb)

    if is_ai_mode:
        out_img = ImageEnhance.Contrast(out_img).enhance(1.06)
        out_img = ImageEnhance.Sharpness(out_img).enhance(1.10)

    suffix = "ai_tryon" if is_ai_mode else "local_tryon"
    out_path = output_path or os.path.join(os.path.dirname(user_image_path), f"{suffix}_{uuid.uuid4().hex}.png")
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    out_img.convert("RGB").save(out_path, quality=95)
    print(f"[vton] Synthesis complete: {out_path} (Size {garment_size}, effective_scale={effective_scale:.2f})")
    return out_path
