# StyleAR — Virtual Try-On Fashion System Using AR & AI

[![Stack](https://img.shields.io/badge/Stack-React%2019%20%7C%20FastAPI%20%7C%20SQLite3-blue)](https://github.com)
[![AI Engine](https://img.shields.io/badge/AI-IDM--VTON%20%7C%20rembg%20%7C%20OpenCV-orange)](https://github.com)
[![3D & AR](https://img.shields.io/badge/3D%2F%20AR-MediaPipe%20%7C%20Three.js%20%7C%20pygltflib-purple)](https://github.com)
[![License](https://img.shields.io/badge/License-Academic-green)](https://github.com)

**StyleAR** is an enterprise-grade, end-to-end Virtual Fitting Room and Augmented Reality fashion platform. Users can capture or upload their photo, browse multi-category garments (Tops, Bottoms, Dresses), customize size and color variants, and receive instant photorealistic 2D try-on composites alongside interactive 3D GLB mesh models running live in the browser.

---

## 📑 Table of Contents

- [Key Features](#-key-features)
- [System Architecture & Pipeline](#-system-architecture--pipeline)
- [Tech Stack](#-tech-stack)
- [Project Directory Structure](#-project-directory-structure)
- [Garment Categories & Size Engine](#-garment-categories--size-engine)
- [Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [1. Backend Setup](#1--backend-setup)
  - [2. Frontend Setup](#2--frontend-setup)
- [API Reference](#-api-reference)
- [Database Schema](#-database-schema)
- [Default Credentials](#-default-credentials)
- [Academic & Presentation Resources](#-academic--presentation-resources)
- [License](#-license)

---

## ✨ Key Features

### 👗 Comprehensive Garment Support & Fitting
- **Multi-Category Coverage**: High-precision virtual try-on supporting **Tops** (tees, shirts, jackets, hoodies), **Bottoms** (jeans, palazzo pants, skirts, chinos), and **Dresses** (summer wraps, evening slips, maxi dresses).
- **Anatomical Landmark Geometry**: Automatically locates collar notches, shoulder seams, sleeve cuffs, torso waistlines, hip contours, and hemlines for realistic garment alignment.
- **Dynamic Size Calibration**: Interactive size guide (XS to XL) with physical dimensions in cm and inches that proportionally scales garment drape and mesh volume.
- **Custom Uploads**: Supports trying on user-uploaded garment images with automated background removal and boundary detection.

### 🤖 Dual-Engine 2D Virtual Try-On
- **Local Fallback Engine**: Sub-second OpenCV + `rembg` geometric warping, alpha matting, color tinting, and edge blending for offline or zero-latency usage.
- **Cloud AI Try-On**: Integration with state-of-the-art **IDM-VTON** via Hugging Face space for photorealistic fabric texture and fold synthesis.
- **Dual Output Preview**: Side-by-side or toggleable comparison between standard high-precision composite and AI-enhanced mode.
- **Before / After Slider**: Interactive draggable comparison slider for reviewing fit accuracy against the original user photo.

### 🧊 3D Procedural Mesh & Live AR Mirror
- **Procedural 3D GLB Generator**: Asynchronous background generation using `pygltflib` creating 3D mesh models with realistic depth extrusion, vertex normals, and UV texture mapping.
- **Dual 3D Models**: Generates both the full-body try-on avatar and an isolated 3D garment mesh.
- **Interactive Three.js Canvas**: Built on `@react-three/fiber` and `@react-three/drei` with orbit controls, lighting presets, and zoom/pan controls.
- **MediaPipe Smart Mirror**: Real-time 33-keypoint body pose tracking via `@mediapipe/pose` providing an augmented reality mirror experience over live webcam streams.
- **Pose Guidance System**: Live visual cues and posture coaching to help users align properly within the camera frame.

### 🛍️ E-Commerce & Management Suite
- **Cart & Checkout**: Persistent cart storage (`localStorage`), multi-item selection, quantity controls, and multi-step delivery address entry.
- **Email Notifications**: Automated HTML order confirmation receipts and OTP delivery via Python Gmail SMTP SSL.
- **Customer Portal**: Account registration, login, order history tracking, and OTP-based password recovery.
- **Admin Dashboard**: Live metrics, revenue calculations, inventory stock management, and order status lifecycle updates (`Processing`, `Shipped`, `Delivered`).
- **Dark & Light Modes**: Seamless theme switching across all views.

---

## 🔄 System Architecture & Pipeline

```
                                  [ User Input ]
                         Webcam Photo / Image Upload
                                      │
                                      ▼
                         FastAPI Gateway (Port 8000)
                                      │
        ┌─────────────────────────────┴─────────────────────────────┐
        ▼                                                           ▼
[ 2D Try-On Pipeline ]                                     [ 3D Mesh Pipeline ]
        │                                                  (Background Task)
        ├─► rembg Silhouette Extraction                             │
        ├─► Garment Boundary & Color Sampling                       ├─► Foreground Alpha Cutout
        ├─► MediaPipe / Haar Pose Estimation                        ├─► Depth Map & Extrusion
        ├─► Category-Specific Landmark Mapping                      ├─► Vertex Normals & UV Map
        │   (Shoulders / Waist / Hips / Hemline)                    ├─► pygltflib GLB Packing
        ├─► Affine Warping & Natural Drape                          │   (Body Model + Garment Model)
        ├─► Lighting & Contrast Blending                            ▼
        ├─► IDM-VTON Cloud Enhancement (Async)           Served via /static/*.glb
        ▼                                                           │
Return 2D Results (Standard + AI)                                   ▼
        │                                              React Three Fiber Orbit Viewer
        └─────────────────────────────┬─────────────────────────────┘
                                      ▼
                                [ Frontend ]
                     React 19 + Three.js + Tailwind CSS
```

---

## 🛠️ Tech Stack

| Domain | Technology | Description |
|--------|------------|-------------|
| **Frontend Framework** | React 19, Vite 8 | High-performance SPA with client-side routing |
| **Styling & Icons** | Tailwind CSS 3.4, Lucide React | Glassmorphic dark/light UI with smooth micro-animations |
| **3D Rendering** | Three.js, `@react-three/fiber`, `@react-three/drei` | In-browser GLTF/GLB 3D model rendering & interaction |
| **AR & Pose Estimation** | `@mediapipe/pose`, `@mediapipe/camera_utils`, `react-webcam` | Real-time body keypoint detection and tracking |
| **Backend Framework** | FastAPI (Python 3.10+), Uvicorn | High-throughput asynchronous REST API |
| **Database** | SQLite3 (`stylear.db`) | Lightweight relational storage for users, orders, and OTPs |
| **Try-On AI Engines** | `gradio_client` (IDM-VTON), `rembg` (u2net / u2net_cloth_seg) | Cloud diffusion model & localized neural segmentation |
| **Computer Vision** | OpenCV (`opencv-python`), Pillow | Landmark warping, floodfill extraction, Haar cascades |
| **3D Generation** | `pygltflib`, `numpy` | Procedural binary GLTF/GLB mesh builder |
| **Email Service** | Python `smtplib`, `email.mime` | Secure Gmail SMTP SSL dispatch |
| **HTTP Client** | `axios` | Asynchronous backend API communication |

---

## 📁 Project Directory Structure

```
virtual-try-on-fashion-system-using-ar/
├── README.md                                # Project documentation
├── Technical-flow.png                       # System architecture diagram
├── Vertual Try On Fashion System using GAN & AR.pdf # Project research publication / report
├── Virtual Try-On Fashion System PPT 1.pptx # Project presentation slide deck
│
├── backend/
│   ├── app/
│   │   ├── main.py                          # FastAPI application, route handlers & static mounting
│   │   ├── api_models.py                    # Pydantic schemas (TryOnRequest, OrderRequest, etc.)
│   │   ├── services/
│   │   │   ├── database.py                  # SQLite3 database helper (users, orders, OTPs)
│   │   │   ├── email_service.py             # SMTP email dispatcher for receipts and OTPs
│   │   │   ├── gan_service.py               # Singleton caches for rembg sessions & Gradio client
│   │   │   ├── mesh_service.py              # Procedural 3D GLB mesh generator via pygltflib
│   │   │   └── vton_service.py              # Multi-category try-on, landmark warping & IDM-VTON
│   │   ├── utils/
│   │   │   └── image_processing.py          # Base64 image decode, caching & download utilities
│   │   └── cascades/                        # OpenCV Haar cascade models (face, body, smile, eyes)
│   ├── temp_assets/                         # Ephemeral runtime try-on photos & generated GLBs
│   ├── stylear.db                           # SQLite3 persistent database
│   ├── requirements.txt                     # Backend Python dependencies
│   ├── check_api.py                         # Diagnostic health script
│   └── .env                                 # Private SMTP configuration credentials
│
└── frontend/
    ├── public/
    │   ├── catalogs/                        # Catalog preview images
    │   ├── fashion_ar_bg.jpg                # Dark mode hero background
    │   ├── fashion_ar_bg_light.jpg          # Light mode hero background
    │   ├── favicon.svg                      # Browser favicon
    │   └── icons.svg                        # Vector icons
    ├── src/
    │   ├── App.jsx                          # Root router, user state, cart state & checkout
    │   ├── App.css / index.css              # Global styles, Tailwind directives & glassmorphism
    │   ├── main.jsx                         # React 19 application mount
    │   ├── assets/                          # Static branding assets
    │   ├── data/
    │   │   └── garmentInventory.js          # Catalog items, color swatches, stock & size charts
    │   ├── components/
    │   │   ├── CameraCapture.jsx            # Webcam capture & photo upload with pose outline
    │   │   ├── GarmentSelector.jsx          # Catalog filter, color swatch & size selector
    │   │   ├── SizeChartModal.jsx           # Interactive size guide (cm/in) with fit specs
    │   │   ├── ResultViewer.jsx             # 2D output display (standard/AI) & 3D model trigger
    │   │   ├── BeforeAfterComparison.jsx    # Interactive split-view comparison slider
    │   │   ├── LiveARViewer.jsx             # Live webcam AR garment overlay
    │   │   ├── SmartMirrorWebcam.jsx        # MediaPipe real-time pose estimation canvas
    │   │   ├── PoseGuidance.jsx             # User posture and positioning coaching overlays
    │   │   ├── ModelViewer.jsx              # React Three Fiber 3D GLB viewport
    │   │   ├── LoadingOverlay.jsx           # Animated multistep pipeline progress modal
    │   │   └── Footer.jsx                   # Application footer
    │   └── pages/
    │       ├── LandingPage.jsx              # Landing hero, feature highlights & quick try-on
    │       ├── LoginPage.jsx                # Customer authentication
    │       ├── RegisterPage.jsx             # Customer registration
    │       ├── ForgotPasswordPage.jsx       # OTP email delivery and password reset
    │       ├── AdminLoginPage.jsx           # Admin authentication portal
    │       ├── AdminDashboard.jsx           # Inventory stock editor, order tracker & metrics
    │       └── SmartMirror.jsx              # Dedicated fullscreen AR mirror view
    ├── index.html                           # HTML5 host document
    ├── vite.config.js                       # Vite bundler configuration
    ├── tailwind.config.js                   # Tailwind design tokens & plugins
    └── package.json                         # Node.js dependencies & build scripts
```

---

## 📏 Garment Categories & Size Engine

StyleAR includes physical garment dimension calibration defined in `frontend/src/data/garmentInventory.js` and parsed in `backend/app/services/vton_service.py`:

| Category | Available Garments | Key Geometric Anchor Points | Size Range |
|----------|-------------------|-----------------------------|------------|
| **Tops** | Crewneck Tees, Oxford Shirts, Denim Jackets, Heavyweight Hoodies | Collar notch, left/right shoulder tips, armpits, hemline | XS – XL |
| **Bottoms** | Straight-Leg Jeans, Palazzo Trousers, Pleated Skirts, Chinos | Waistline band, hip width, inseam, hem cuffs | XS – XL |
| **Dresses** | Summer Wrap Dresses, Satin Slip Dresses, Tiered Maxi, Linen Dresses | Shoulder span, bust line, waistline, flared skirt hem | XS – XL |

### Size Scaling Multipliers
- **XS**: `0.88x` width / `0.90x` length — Slim / Form-Fitting
- **S**: `0.94x` width / `0.95x` length — Tailored Fit
- **M**: `1.00x` width / `1.00x` length — Regular / Standard Fit
- **L**: `1.07x` width / `1.05x` length — Relaxed Fit
- **XL**: `1.15x` width / `1.10x` length — Oversized / Loose Fit

---

## 🚀 Getting Started

### ⚡ Quick Start (Windows)
Double-click **`run.bat`** in the project root directory, or run from terminal:
```cmd
.\run.bat
```
This automatically validates environments, boots the **FastAPI Backend (port 8000)** and **Vite Frontend (port 5173)** in dedicated consoles, and opens your browser directly to `http://localhost:5173`.

---

### Prerequisites

- **Python**: v3.10 or higher
- **Node.js**: v18 or higher (LTS recommended)
- **Git**
- Optional: Gmail account with an [App Password](https://myaccount.google.com/apppasswords) for SMTP email features.

---

### 1 — Backend Setup

```bash
# Navigate to backend directory
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# macOS / Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

#### Configure Environment Variables
Create a `.env` file inside `backend/`:

```env
SMTP_USERNAME=your-email@gmail.com
SMTP_PASSWORD=your-gmail-16-char-app-password
```

> **Note**: If SMTP credentials are not configured, orders and OTPs will still be logged to the console and database, allowing offline testing without breaking the app.

#### Start the Backend Server

```bash
python -m app.main
```

The backend server starts at **`http://localhost:8000`**.
- Interactive Swagger API docs: `http://localhost:8000/docs`
- Redoc API docs: `http://localhost:8000/redoc`
- Static 3D asset directory: `http://localhost:8000/static/`

---

### 2 — Frontend Setup

In a new terminal window:

```bash
# Navigate to frontend directory
cd frontend

# Install npm dependencies
npm install

# Start the Vite development server
npm run dev
```

Open **`http://localhost:5173`** in your browser.

---

## 🔌 API Reference

### Virtual Try-On & 3D Assets

#### `POST /try-on`
Executes the try-on pipeline and schedules background 3D GLB mesh generation.

- **Request Body (`TryOnRequest`)**:
  ```json
  {
    "image": "data:image/png;base64,...",
    "garment_id": "inv-tee-pink",
    "garment_image": "https://... or base64",
    "garment_name": "Fitted Crewneck Cotton Tee",
    "garment_category": "Tops",
    "garment_color": "Pastel Pink",
    "garment_size": "M",
    "garment_measurements": { "chestCm": 100, "lengthCm": 65 },
    "pose_landmarks": [],
    "fit_scale": 1.0,
    "vertical_offset": 0.0
  }
  ```
- **Response (`TryOnResponse`)**:
  ```json
  {
    "status": "success",
    "message": "Success: High-Precision 2D Try-On Models Generated",
    "try_on_image_url": "http://localhost:8000/static/tryon_<session_id>.png",
    "ai_try_on_image_url": "http://localhost:8000/static/ai_tryon_<session_id>.png",
    "mesh_url": "http://localhost:8000/static/model_<session_id>.glb",
    "garment_mesh_url": "http://localhost:8000/static/garment_model_<session_id>.glb"
  }
  ```

#### `GET /mesh-status/{session_id}`
Polls generation progress of the background 3D GLB mesh.
- **Response**:
  ```json
  {
    "session_id": "...",
    "ready": true,
    "mesh_url": "http://localhost:8000/static/model_<session_id>.glb",
    "garment_mesh_url": "http://localhost:8000/static/garment_model_<session_id>.glb"
  }
  ```

---

### Authentication & Password Reset

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/register` | Register new customer account (`email`, `password`) |
| `POST` | `/login` | Authenticate customer or administrator |
| `POST` | `/forgot-password` | Generate 6-digit OTP and send via SMTP |
| `POST` | `/reset-password` | Verify OTP expiration & update account password |

---

### Orders & Administration

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/order` | Place order, persist in SQLite, and dispatch email receipt |
| `GET` | `/orders/{email}` | Retrieve order history for customer email |
| `GET` | `/admin/orders` | Fetch all system orders for admin dashboard |
| `POST` | `/admin/update-order` | Update order status (`Processing`, `Shipped`, `Delivered`) |

---

## 🗄️ Database Schema

The system uses an embedded SQLite database (`backend/stylear.db`) initialized automatically on startup:

```sql
-- Registered Customers & Admins
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'customer',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Customer Orders & Tracking
CREATE TABLE orders (
    id TEXT PRIMARY KEY,
    customer_email TEXT NOT NULL,
    items TEXT NOT NULL,         -- JSON payload of purchased garments
    address TEXT NOT NULL,       -- JSON payload of delivery address
    total_price TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    status TEXT DEFAULT 'Processing',
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- One-Time Passwords for Account Recovery
CREATE TABLE otps (
    email TEXT PRIMARY KEY,
    otp TEXT NOT NULL,
    expires_at DATETIME NOT NULL
);
```

---

## Local accounts

For a new database, set STYLEAR_ADMIN_EMAIL and STYLEAR_ADMIN_PASSWORD in the
ignored backend/.env before starting the API. Existing accounts keep their passwords.
The admin portal checks the account role through the local login API. Keep this
prototype on a trusted machine. The database stores passwords in plain text.

### Customer Account
- Click **Sign In** → **Create Account** to register a personal account, or use any test customer credentials.

---

## Local webcam fitting and AI photo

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

## 📚 Academic & Presentation Resources

- 📊 **Architecture Diagram**: [Technical-flow.png](Technical-flow.png)
- 📄 **Research Paper / Publication**: [Vertual Try On Fashion System using GAN & AR.pdf](Vertual%20Try%20On%20Fashion%20System%20using%20GAN%20&%20AR.pdf)
- 📑 **Presentation Slide Deck**: [Virtual Try-On Fashion System PPT 1.pptx](Virtual%20Try-On%20Fashion%20System%20PPT%201.pptx)
- 🎬 **Video Demonstration**: [Watch Walkthrough on Google Drive](https://drive.google.com/file/d/1zZpav3E9YkJFUZIaGMyuAOny20pB5YVm/view?usp=drive_link)

---

## 📄 License

Academic and commercial demonstration project developed by **JupiterKing Technologies**. All rights reserved.


