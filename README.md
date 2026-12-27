# StyleAR

Preview clothing on a live webcam feed or compare sizes on one photo. StyleAR runs on a local Windows machine with a browser and a Python API.

[Getting started](#getting-started) · [Try a garment](#try-a-garment) · [How it works](#how-it-works) · [Verification](#verification)

## Try a garment

The catalog has 12 styles in 30 color variants. Six outfit presets pair tops with trousers, jeans or a skirt. **Samples** opens six local product images across the three categories in the same cutout dialog as personal uploads.

1. Open **General Try-On**. Pick a top, bottom or dress. Use **Complete outfits** to start with a coordinated top and bottom, then choose each size independently.
2. For a shopping photo, use **Upload product images** or paste an image. Choose the category, check the cutout and confirm **Use this garment**. Start with the complete original. Clear front views with visible hems and cuffs work best.
3. In **Live fitting**, face the camera and keep your shoulders visible. Step back until the hips, knees and ankles are visible for trousers and long dresses. Raise an arm to check the sleeves.
4. For a camera-free demo, open **2D Capture Result**, choose a sample wearer or your own photo, and switch between XS and XL. **Compare View** shows the original alongside the preview. Download the result as a PNG.

The Store supports account and cart workflows. Custom uploads and the paired bottom are preview-only. Adding a paired catalog top to the cart adds the top alone.

## Getting started

On the prepared Windows demo machine, run **run.bat** from the project root. It checks for local dependencies, starts or reuses the API and Vite, then opens [StyleAR](http://127.0.0.1:5173/). Keep the service windows open. The launcher does not install packages.

For a fresh checkout, use Python 3.13, Node.js with npm, and a WebGL-capable browser. Camera use requires permission. From the repository root in PowerShell, prepare the environments once.

```powershell
py -3.13 -m venv backend\venv
.\backend\venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm ci --prefix frontend
.\run.bat
```

The API listens on [127.0.0.1:8000](http://127.0.0.1:8000/) and exposes [interactive API documentation](http://127.0.0.1:8000/docs). For a new machine, review the [local assets](#local-assets) before expecting the same tracking and AI features as the demo laptop.

## How it works

| Module | Implementation |
| --- | --- |
| Interface | React, Vite and Tailwind CSS handle the catalog, uploads, sizes, outfit selection and comparison. |
| Garment preparation | FastAPI receives the garment image. Pillow, NumPy and OpenCV prepare the transparent texture and measure the silhouette. When the local FASHN human parser is available, its labels can separate clothing from the source model. Otherwise the importer uses background removal. |
| Live fitting | MediaPipe estimates pose and optional body and hand labels in the browser. Three.js and WebGL shaders position the torso and move sleeve textures with the arms. A paired bottom follows the lower body independently. |
| 2D capture | The browser analyzes the original wearer photo and reuses the fitting renderer. Size changes reuse the same source photo. |
| AI photo | A separate local PyTorch worker runs FASHN VTON 1.5 on one garment and one still image. It needs dedicated model files and CUDA for the demo setup. |
| Storage | SQLite stores local accounts, orders and reset codes. Browser history and generated files can remain on the device. |

**What to expect.** Sizes change the visual preview. They do not establish physical fit. A single camera cannot recover fabric hidden under crossed arms. Busy backgrounds, covered cuffs, fast motion and hands near the collar can cause visible artifacts. A tracking indicator confirms detection only.

## Verification

Run the following from the repository root after setup.

```powershell
Push-Location frontend
node --test src/*.test.js
npm run build
Pop-Location
Push-Location backend
.\venv\Scripts\python.exe -B -m unittest test_fitting test_ai_photo test_worn_garment
Pop-Location
```

With both services running, open [renderer checks](http://127.0.0.1:5173/fit-check.html) for synthetic arm poses, outfits and dresses. The [trouser checks](http://127.0.0.1:5173/pants-check.html) cover lower-body rendering. Synthetic checks exercise placement and coverage. Test on a wearer separately.

## Local configuration

Use only demo accounts and keep the API on loopback. Set optional SMTP_USERNAME and SMTP_PASSWORD in the ignored backend/.env for email features. Keep credentials, customer data and personal captures out of Git.

## Local accounts

For a new database, set STYLEAR_ADMIN_EMAIL and STYLEAR_ADMIN_PASSWORD in the
ignored backend/.env before starting the API. Existing accounts keep their passwords.
The admin portal checks the account role through the local login API. Keep this
prototype on a trusted machine. The database stores passwords in plain text.

### Customer Account
- Click **Sign In** → **Create Account** to register a personal account, or use any test customer credentials.

---

## Local assets

Live fitting runs a small neural illumination estimator on every tracked frame. It uses pooled camera samples to light the catalog fabric. The geometry still comes from pose and body masks. Full-frame generative video is not implemented. Run `backend/venv/Scripts/python.exe -B backend/train_fabric.py` from the project root to regenerate `frontend/src/foldShader.js` with NumPy and synthetic patches. No webcam data is used for training.

The optional [Hand Landmarker model](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) belongs at `frontend/public/models/hand_landmarker.task`. The hand counter shows how many detections matched the wearer's wrists. The renderer combines a 21-point outline with skin and clothing labels. If the model is missing or a hand is hidden, the pose-based mask remains available.

Open General Try-On at http://127.0.0.1:5173 with the API on port 8000. Face the camera with your head, shoulders and the full target garment area visible. **Body parts active** confirms that MediaPipe has segmented the camera frame. **Pose only** means the overlay is running without clothing labels.

**AI photo** sends one clean webcam frame and the selected cutout to the local API. The offline FASHN worker uses human parsing and generates a still for tops, bottoms or one-piece garments. It loads the model per request and releases GPU memory when finished. The result estimates appearance and does not simulate the selected size. The catalog visuals are representative.

**AI fabric** is an experimental live option for tops. Face forward with level shoulders and keep hands and objects away from your chest when you press it. Keep the garment selected while the local model generates a reference from one frame. This can take several minutes. You can move during processing. When **AI fabric on** appears, the renderer transfers folds and shading from the segmented front panel onto the moving catalog texture and continues tracking the sleeves separately. Use **Reset** to remove the reference. The app keeps the reference in memory for the current garment. Changing garments or refreshing the page discards it.

The generated panel can change details such as prints and buttons. Its folds come from the calibration pose. The live renderer still estimates depth and occlusion from a single camera. Crossed arms, props and fast movement can produce edge errors. The displayed fps and milliseconds measure pose update rate and average frame processing time.

The following machine-local assets are excluded from Git. To reproduce this Windows setup on another machine, use the following versions and paths.

- Save the [MediaPipe multiclass model](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite) under `frontend/public/models/` with its original filename.
- Use Python 3.13 in `backend/.fit-env` with PyTorch 2.9.1 and torchvision 0.24.1 from the CUDA 12.8 index. Install [FASHN VTON 1.5](https://github.com/fashn-AI/fashn-vton-1.5/tree/194a30deb69ebf9acc445a13a8695a0d85aa16ea) and transformers 4.57.6 in that environment.
- Place [model.safetensors](https://huggingface.co/fashn-ai/fashn-vton-1.5) in `backend/models/fashn/` and [DWPose](https://huggingface.co/fashn-ai/DWPose) files `yolox_l.onnx` and `dw-ll_ucoco_384.onnx` in its `dwpose/` subdirectory.
- Set HF_HOME to the absolute path of `backend/models/fashn/hf` while caching the [human parser](https://huggingface.co/fashn-ai/fashn-human-parser) with Hugging Face Hub snapshot_download. Include JSON and safetensors files. Review the separate parser license before redistribution or commercial use.

## Project history and rights

This repository continues work from [JkjupiterKing/virtual-try-on-fashion-system-using-ar](https://github.com/JkjupiterKing/virtual-try-on-fashion-system-using-ar) at commit fc01e62. The independent repository starts with a snapshot of that work and subsequent local development.

## 📄 License

Academic and commercial demonstration project developed by **JupiterKing Technologies**. All rights reserved.


