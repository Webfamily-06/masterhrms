# Model Licenses, Provenance & PAD Security Evaluation

This service strictly uses **commercially permissible** models and inference code.

## Approved & Pinned Stack (`models.manifest.json`)

| Component | Artifact | Upstream Source | Verified License | Size (bytes) | Pinned SHA-256 | Commercial Use |
|---|---|---|---|---:|---|---|
| Inference runtime | `opencv-python-headless==4.10.0.84` | `opencv/opencv-python` | Apache-2.0 / MIT | — | PyPI wheel | **Permitted** |
| Face detection | `face_detection_yunet_2023mar.onnx` | `opencv/opencv_zoo/models/face_detection_yunet` | **MIT License** (`Copyright (c) 2020 Shiqi Yu <shiqi.yu@gmail.com>`) | `232589` | `8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4` | **Permitted** |
| Face embedding | `face_recognition_sface_2021dec.onnx` | `opencv/opencv_zoo/models/face_recognition_sface` | **Apache-2.0 License** (`Yaoyao Zhong / OpenCV Zoo`) | `38696353` | `0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79` | **Permitted** |

### Verification Evidence (2026-12-29)
- Upstream license texts fetched directly from:
  - `https://raw.githubusercontent.com/opencv/opencv_zoo/main/models/face_detection_yunet/LICENSE`
  - `https://raw.githubusercontent.com/opencv/opencv_zoo/main/models/face_recognition_sface/LICENSE`
- SHA-256 checksums pinned in [models.manifest.json](models.manifest.json) and enforced both during download (`scripts/download_models.py --verify-only`) and **once at model initialization** inside `detector.py` / `embedder.py` (with `/health/ready` returning `503` on missing, corrupted, or checksum-mismatched files).
- Model binaries are ignored by Git (`*.onnx` and `services/face-recognition/models/` in root `.gitignore`) and mounted read-only (`:ro`) at runtime.

### Technical Notes from Upstream OpenCV Zoo
- **YuNet** detects faces roughly between `10×10` and `300×300` pixels best.
- **SFace** uses a MobileFaceNet backbone with 5-landmark alignment (`alignCrop`) returning 128-d feature vectors (reported LFW accuracy `0.9940` per OpenCV Zoo README).

## Explicitly Prohibited Models

- **InsightFace pretrained weights** (`buffalo_l`, `buffalo_s`, `antelopev2`, `scrfd_*`, `glintr100`, etc.): pretrained weights are licensed **Non-Commercial Research Only** despite MIT-licensed inference code. Do **NOT** deploy them in commercial MasterHRMS production without a signed commercial license agreement.

---

## Phase 4 — Presentation Attack Detection (PAD) / Liveness Security Assessment

> **Current Production Posture:** `/v1/liveness` remains **strictly fail-closed** (`HTTP 503`, `isLive: false`, `code: "LIVENESS_MODEL_NOT_CONFIGURED"`).

### Attack Vector Evaluation

| Attack Vector | Active Blink / Head-Turn Alone | Open-Source Passive (`MiniFASNetV2`) | Commercial ISO/IEC 30107-3 PAD (L1/L2) |
|---|---|---|---|
| **Printed photo (2D)** | Partially mitigated (static photo fails blink) | Moderate (moire/paper texture cues; sensitive to print quality & lighting) | Strong (iBeta Level 1/2 tested) |
| **Screen replay (photo/video on phone/tablet)** | **Vulnerable** (pre-recorded video blinks & turns head) | Moderate–Weak (fails on high-DPI OLED displays & curved glass) | Strong (screen reflection, flash-color/depth cues) |
| **Recorded / deepfake video injection** | **Vulnerable** | **Vulnerable** (no camera attestation or injection defense) | Strong (SDK-level camera integrity + challenge) |
| **3D / silicone / latex masks** | **Vulnerable** (live wearer blinks & turns head) | **Weak** (RGB-only models struggle with realistic silicone) | Strong (L2-certified material/depth/NIR analysis) |

### Evaluation of Commercially Licensed Self-Hosted PAD Candidate
- **`Silent-Face-Anti-Spoofing` / `MiniFASNetV2` (`minivision-ai`, Apache-2.0):**
  - Code and open weights (`2.7_80x80_MiniFASNetV2`) are **Apache-2.0** (commercially permissible with notice retention).
  - **Caveats before commercial production:** Academic training datasets behind many open FAS checkpoints carry domain/sensor bias and non-commercial dataset origins; RGB-only single-frame inference degrades significantly under backlight, low light, modern phone ISPs, OLED replays, and realistic 3D masks.
  - **Recommended path:** Treat `MiniFASNetV2` at most as a **secondary passive risk signal** combined with multi-frame challenge + server-issued nonce. For high-assurance commercial attendance/KYC, evaluate an **ISO/IEC 30107-3 Level 1/2** certified PAD provider (e.g., AWS Rekognition Face Liveness, Azure AI Face Liveness, FaceTec, iProov) behind the existing decoupled `FACE_LIVENESS_SERVICE_URL` contract — **only after explicit cost/privacy approval**.
