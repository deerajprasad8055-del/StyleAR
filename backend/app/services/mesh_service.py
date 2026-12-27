import os
import io
import struct
import uuid
import numpy as np
from PIL import Image
from app.services.gan_service import _rembg_remove
from pygltflib import (
    GLTF2,
    Scene,
    Node,
    Mesh,
    Primitive,
    Buffer,
    BufferView,
    Accessor,
    Asset,
    Material,
    PbrMetallicRoughness,
    TextureInfo,
    Texture,
    Sampler,
    Image as GLTFImage,
)

MAX_MESH_WIDTH = 144
MAX_MESH_HEIGHT = 192
MESH_DEPTH_SCALE = 0.08
BACK_THICKNESS = 0.06
ALPHA_THRESHOLD = 0.05


def _extract_subject_rgba(image_path: str) -> Image.Image:
    """
    Remove background and tightly crop around the person/body.
    Keeps transparent background so model-viewer shows body-only texture.
    Uses cached rembg session for performance. Skips rembg if already transparent.
    """
    with Image.open(image_path) as src:
        src_rgba = src.convert("RGBA")
        arr = np.asarray(src_rgba)
        
        # Check if already transparent (e.g. pre-isolated clean garment)
        is_transparent = np.mean(arr[:, :, 3] < 240) > 0.05
        if is_transparent:
            cutout = src_rgba
        else:
            orig_w, orig_h = src_rgba.size
            max_infer_dim = 448
            scale = max_infer_dim / max(orig_w, orig_h)
            if scale < 1.0:
                small_w = max(2, int(orig_w * scale))
                small_h = max(2, int(orig_h * scale))
                small_img = src_rgba.resize((small_w, small_h), Image.BILINEAR)
                raw = io.BytesIO()
                small_img.save(raw, format="PNG")
                try:
                    cutout_result = _rembg_remove(raw.getvalue())
                    small_cutout = Image.open(io.BytesIO(cutout_result)).convert("RGBA")
                    small_alpha = small_cutout.split()[-1]
                    full_alpha = small_alpha.resize((orig_w, orig_h), Image.BILINEAR)
                    cutout = src_rgba.copy()
                    cutout.putalpha(full_alpha)
                except Exception:
                    cutout = src_rgba
            else:
                raw = io.BytesIO()
                src_rgba.save(raw, format="PNG")
                try:
                    cutout_result = _rembg_remove(raw.getvalue())
                    cutout = Image.open(io.BytesIO(cutout_result)).convert("RGBA")
                except Exception:
                    cutout = src_rgba

    cutout_arr = np.asarray(cutout).astype(np.uint8)
    alpha = cutout_arr[:, :, 3]
    ys, xs = np.where(alpha > 16)

    if len(xs) == 0 or len(ys) == 0:
        return cutout

    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())

    # Add padding around body bounds.
    pad_x = max(10, int((x1 - x0 + 1) * 0.12))
    pad_y = max(10, int((y1 - y0 + 1) * 0.10))

    x0 = max(0, x0 - pad_x)
    y0 = max(0, y0 - pad_y)
    x1 = min(cutout.width - 1, x1 + pad_x)
    y1 = min(cutout.height - 1, y1 + pad_y)

    crop = cutout.crop((x0, y0, x1 + 1, y1 + 1))

    # Normalize into portrait canvas to keep consistent framing (full body style).
    target_w, target_h = 768, 1024
    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    scale = min(target_w / max(1, crop.width), target_h / max(1, crop.height))
    nw = max(2, int(crop.width * scale))
    nh = max(2, int(crop.height * scale))
    resized = crop.resize((nw, nh), Image.LANCZOS)
    ox = (target_w - nw) // 2
    oy = (target_h - nh) // 2
    canvas.alpha_composite(resized, (ox, oy))
    return canvas


def _to_image_arrays(image_path: str):
    im = _extract_subject_rgba(image_path)
    w, h = im.size

    # Texture resolution: retain crisp details (up to 512px) for Three.js rendering
    tex_im = im
    if max(w, h) > 512:
        tex_scale = 512.0 / max(w, h)
        tex_im = im.resize((max(2, int(w * tex_scale)), max(2, int(h * tex_scale))), Image.LANCZOS)

    png_buf = io.BytesIO()
    tex_im.save(png_buf, format="PNG")
    png_bytes = png_buf.getvalue()

    # Geometry grid (scaled to MAX_MESH_WIDTH x MAX_MESH_HEIGHT for smooth vertex count)
    scale = min(MAX_MESH_WIDTH / max(1, w), MAX_MESH_HEIGHT / max(1, h), 1.0)
    grid_im = im
    if scale < 1.0:
        grid_im = im.resize((max(2, int(w * scale)), max(2, int(h * scale))), Image.LANCZOS)
    rgba = np.asarray(grid_im).astype(np.float32) / 255.0

    return rgba, png_bytes


def _build_height_mesh(rgba: np.ndarray):
    """
    Vectorized mesh construction using NumPy operations for fast GLB assembly.
    """
    h, w, _ = rgba.shape
    rgb = rgba[:, :, :3]
    alpha = rgba[:, :, 3]

    # Luma-derived relative depth; weighted by alpha mask.
    luma = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    luma_range = luma.max() - luma.min()
    if luma_range > 1e-6:
        luma = (luma - luma.min()) / luma_range
    else:
        luma[:] = 0.0
    depth = luma * alpha * MESH_DEPTH_SCALE
    mask = alpha > ALPHA_THRESHOLD

    xs = np.linspace(-0.5, 0.5, w, dtype=np.float32)
    aspect = h / w
    ys_vals = np.linspace(0.5 * aspect, -0.5 * aspect, h, dtype=np.float32)

    # --- Vectorized vertex generation ---
    fg_ys, fg_xs = np.where(mask)
    n_fg = len(fg_ys)

    if n_fg == 0:
        all_pos = [(-0.5, -0.5, 0.0), (0.5, -0.5, 0.0), (0.5, 0.5, 0.0), (-0.5, 0.5, 0.0)]
        all_uv = [(0.0, 1.0), (1.0, 1.0), (1.0, 0.0), (0.0, 0.0)]
        indices = [0, 1, 2, 0, 2, 3]
        return all_pos, all_uv, indices

    idx_map = -np.ones((h, w), dtype=np.int32)
    idx_map[fg_ys, fg_xs] = np.arange(n_fg, dtype=np.int32)

    # Front vertices
    front_x = xs[fg_xs]
    front_y = ys_vals[fg_ys]
    front_z = depth[fg_ys, fg_xs].astype(np.float32)

    # Back vertices (same x, y but flat negative z)
    back_z = np.full(n_fg, -BACK_THICKNESS, dtype=np.float32)

    # UVs
    u_vals = fg_xs.astype(np.float32) / max(w - 1, 1)
    v_vals = fg_ys.astype(np.float32) / max(h - 1, 1)

    front_pos = np.column_stack([front_x, front_y, front_z])
    back_pos = np.column_stack([front_x, front_y, back_z])
    all_pos_arr = np.vstack([front_pos, back_pos])

    all_uv_arr = np.column_stack([u_vals, v_vals])
    all_uv_arr = np.vstack([all_uv_arr, all_uv_arr])

    front_count = n_fg

    # --- Vectorized face generation ---
    iy_range = np.arange(h - 1)
    ix_range = np.arange(w - 1)
    grid_iy, grid_ix = np.meshgrid(iy_range, ix_range, indexing='ij')
    grid_iy = grid_iy.ravel()
    grid_ix = grid_ix.ravel()

    a = idx_map[grid_iy, grid_ix]
    b = idx_map[grid_iy, grid_ix + 1]
    c = idx_map[grid_iy + 1, grid_ix]
    d = idx_map[grid_iy + 1, grid_ix + 1]

    valid1 = (a >= 0) & (b >= 0) & (c >= 0)
    tri1 = np.column_stack([a[valid1], b[valid1], c[valid1]])

    valid2 = (b >= 0) & (d >= 0) & (c >= 0)
    tri2 = np.column_stack([b[valid2], d[valid2], c[valid2]])

    back_tri1 = np.column_stack([
        a[valid1] + front_count,
        c[valid1] + front_count,
        b[valid1] + front_count
    ])
    back_tri2 = np.column_stack([
        b[valid2] + front_count,
        c[valid2] + front_count,
        d[valid2] + front_count
    ])

    all_tris = [tri1, tri2, back_tri1, back_tri2]

    # --- Vectorized side walls (boundary edges) ---
    v_wall_tris = []
    # Horizontal pairs: (iy, ix) and (iy, ix + 1)
    cur_m = mask[:, :-1]
    right_m = mask[:, 1:]
    valid_pair_r = cur_m & right_m

    top_cond = np.zeros_like(valid_pair_r)
    top_cond[0, :] = True
    top_cond[1:, :] = ~mask[:-1, :-1]
    r_top = valid_pair_r & top_cond
    r_ys, r_xs = np.where(r_top)
    if len(r_ys) > 0:
        fc = idx_map[r_ys, r_xs]
        bc = fc + front_count
        fn = idx_map[r_ys, r_xs + 1]
        bn = fn + front_count
        v_wall_tris.append(np.column_stack([fc, fn, bc]))
        v_wall_tris.append(np.column_stack([fn, bn, bc]))

    bot_cond = np.zeros_like(valid_pair_r)
    bot_cond[-1, :] = True
    bot_cond[:-1, :] = ~mask[1:, :-1]
    r_bot = valid_pair_r & bot_cond
    r_ys, r_xs = np.where(r_bot)
    if len(r_ys) > 0:
        fc = idx_map[r_ys, r_xs]
        bc = fc + front_count
        fn = idx_map[r_ys, r_xs + 1]
        bn = fn + front_count
        v_wall_tris.append(np.column_stack([fn, fc, bn]))
        v_wall_tris.append(np.column_stack([fc, bc, bn]))

    # Vertical pairs: (iy, ix) and (iy + 1, ix)
    cur_m2 = mask[:-1, :]
    down_m = mask[1:, :]
    valid_pair_d = cur_m2 & down_m

    left_cond = np.zeros_like(valid_pair_d)
    left_cond[:, 0] = True
    left_cond[:, 1:] = ~mask[:-1, :-1]
    d_left = valid_pair_d & left_cond
    d_ys, d_xs = np.where(d_left)
    if len(d_ys) > 0:
        fc = idx_map[d_ys, d_xs]
        bc = fc + front_count
        fn = idx_map[d_ys + 1, d_xs]
        bn = fn + front_count
        v_wall_tris.append(np.column_stack([fn, fc, bn]))
        v_wall_tris.append(np.column_stack([fc, bc, bn]))

    right_cond = np.zeros_like(valid_pair_d)
    right_cond[:, -1] = True
    right_cond[:, :-1] = ~mask[:-1, 1:]
    d_right = valid_pair_d & right_cond
    d_ys, d_xs = np.where(d_right)
    if len(d_ys) > 0:
        fc = idx_map[d_ys, d_xs]
        bc = fc + front_count
        fn = idx_map[d_ys + 1, d_xs]
        bn = fn + front_count
        v_wall_tris.append(np.column_stack([fc, fn, bc]))
        v_wall_tris.append(np.column_stack([fn, bn, bc]))

    if v_wall_tris:
        all_tris.append(np.vstack(v_wall_tris))

    valid_tris = [t for t in all_tris if len(t) > 0]
    if valid_tris:
        all_indices = np.vstack(valid_tris).ravel()
    else:
        all_indices = np.array([], dtype=np.int32)

    all_pos = [tuple(row) for row in all_pos_arr.tolist()]
    all_uv = [tuple(row) for row in all_uv_arr.tolist()]
    indices = all_indices.tolist()

    if not all_pos or not indices:
        all_pos = [(-0.5, -0.5, 0.0), (0.5, -0.5, 0.0), (0.5, 0.5, 0.0), (-0.5, 0.5, 0.0)]
        all_uv = [(0.0, 1.0), (1.0, 1.0), (1.0, 0.0), (0.0, 0.0)]
        indices = [0, 1, 2, 0, 2, 3]

    return all_pos, all_uv, indices


def generate_mesh(image_path: str, out_path: str = None) -> str:
    """
    Generates a local pseudo-3D .glb from a single 2D image:
    - front surface uses image-derived height
    - back surface adds thickness
    - side walls close the silhouette boundary
    - outputs directly to out_path if specified
    """
    if out_path is None:
        out_dir = os.path.dirname(os.path.abspath(image_path)) or "."
        out_path = os.path.join(out_dir, f"mesh_{uuid.uuid4().hex}.glb")
    else:
        os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)

    rgba, png_bytes = _to_image_arrays(image_path)
    positions, uvs, indices = _build_height_mesh(rgba)

    def pad4(b: bytes) -> bytes:
        return b + (b"\x00" * ((4 - (len(b) % 4)) % 4))

    pos_bytes = b"".join(struct.pack("<3f", *p) for p in positions)
    uv_bytes = b"".join(struct.pack("<2f", *uv) for uv in uvs)
    use_u32 = len(positions) > 65535
    if use_u32:
        idx_bytes = b"".join(struct.pack("<I", i) for i in indices)
        idx_component_type = 5125
    else:
        idx_bytes = b"".join(struct.pack("<H", i) for i in indices)
        idx_component_type = 5123

    pos_off = 0
    uv_off = pos_off + len(pos_bytes)
    idx_off = uv_off + len(uv_bytes)
    idx_blob = pad4(idx_bytes)
    img_off = idx_off + len(idx_blob)
    img_blob = pad4(png_bytes)
    binary_blob = pos_bytes + uv_bytes + idx_blob + img_blob

    bv_positions = BufferView(buffer=0, byteOffset=pos_off, byteLength=len(pos_bytes), target=34962)
    bv_uvs = BufferView(buffer=0, byteOffset=uv_off, byteLength=len(uv_bytes), target=34962)
    bv_indices = BufferView(buffer=0, byteOffset=idx_off, byteLength=len(idx_bytes), target=34963)
    bv_image = BufferView(buffer=0, byteOffset=img_off, byteLength=len(png_bytes))

    xs = [p[0] for p in positions]
    ys = [p[1] for p in positions]
    zs = [p[2] for p in positions]
    acc_positions = Accessor(
        bufferView=0,
        byteOffset=0,
        componentType=5126,
        count=len(positions),
        type="VEC3",
        min=[min(xs), min(ys), min(zs)],
        max=[max(xs), max(ys), max(zs)],
    )
    acc_uvs = Accessor(
        bufferView=1,
        byteOffset=0,
        componentType=5126,
        count=len(uvs),
        type="VEC2",
    )
    acc_indices = Accessor(
        bufferView=2,
        byteOffset=0,
        componentType=idx_component_type,
        count=len(indices),
        type="SCALAR",
    )

    gltf = GLTF2(
        asset=Asset(version="2.0", generator="virtual-try-on local-mesh"),
        buffers=[Buffer(byteLength=len(binary_blob))],
        bufferViews=[bv_positions, bv_uvs, bv_indices, bv_image],
        accessors=[acc_positions, acc_uvs, acc_indices],
        samplers=[Sampler(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)],
        images=[GLTFImage(bufferView=3, mimeType="image/png")],
        textures=[Texture(sampler=0, source=0)],
        materials=[
            Material(
                name="TryOnMaterial",
                pbrMetallicRoughness=PbrMetallicRoughness(
                    baseColorTexture=TextureInfo(index=0),
                    metallicFactor=0.0,
                    roughnessFactor=1.0,
                ),
                doubleSided=True,
            )
        ],
        meshes=[
            Mesh(
                primitives=[
                    Primitive(
                        attributes={"POSITION": 0, "TEXCOORD_0": 1},
                        indices=2,
                        material=0,
                    )
                ]
            )
        ],
        nodes=[Node(mesh=0)],
        scenes=[Scene(nodes=[0])],
        scene=0,
    )
    gltf.set_binary_blob(binary_blob)
    gltf.save_binary(out_path)
    return out_path
