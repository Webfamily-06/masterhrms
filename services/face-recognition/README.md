# MasterHRMS Face Recognition Microservice (FIX-035)

Standalone, Dockerized **OpenCV YuNet (MIT) + SFace (Apache-2.0)** FastAPI microservice implementing the exact Node.js contract defined in `server/src/services/smart-attendance/face-provider.interface.ts`.

> **Production Safety Default:** Attendance face matching is **NOT** enabled automatically. Both the Node.js backend (`FACE_MATCH_PROVIDER` unset) and the microservice's independent liveness verifier (`LIVENESS_MODE=fail_closed`) default to **fail-closed**.

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/health/live` | None | Process liveness probe |
| `GET` | `/health/ready` | None | Readiness probe (verifies ONNX models + auth key present) |
| `POST` | `/v1/embed` | Internal API key | Detects **exactly 1 face** (YuNet) and returns 128-d L2-normalized SFace embedding |
| `POST` | `/v1/liveness` | Internal API key | Independent PAD / anti-spoof verification (`fail_closed` returns HTTP `503`, `isLive: false`) |

## Request & Response Contracts

### `POST /v1/embed`
Request:
```json
{ "image": "data:image/jpeg;base64,..." }
```
Response (`200`):
```json
{
  "embedding": [0.0123, -0.0456, "...128 floats..."],
  "model": "sface",
  "detector": "yunet",
  "modelLicense": "MIT (YuNet) + Apache-2.0 (SFace)",
  "faceCount": 1,
  "detScore": 0.9412
}
```

### `POST /v1/liveness`
Request:
```json
{ "image": "data:image/jpeg;base64,...", "frames": [], "challengeType": "blink" }
```
Default Fail-Closed Response (`503`):
```json
{
  "isLive": false,
  "confidence": 0.0,
  "provider": "fail_closed_unconfigured",
  "mode": "fail_closed",
  "code": "LIVENESS_MODEL_NOT_CONFIGURED",
  "reason": "..."
}
```

## Liveness & Anti-Spoof Security Notice

Face matching and liveness are **strictly decoupled**:
- Even an identical 100% cosine-similarity face embedding is **rejected** if `/v1/liveness` fails or is unavailable.
- A blink or head-turn challenge alone is **NOT** sufficient protection against high-definition video replay or virtual-camera injection attacks.
- Before enabling `FACE_MATCH_PROVIDER=self_hosted_yunet_sface` in production, integrate a commercially licensed Presentation Attack Detection (PAD) model/service tested against printed-photo, screen-replay, and mask attacks.

## Local Build & Run (Do NOT Expose Publicly)

```powershell
# 1. Download official MIT + Apache-2.0 ONNX models and note SHA-256 digests
py services/face-recognition/scripts/download_models.py --output-dir services/face-recognition/models

# 2. Build container
docker build -t masterhrms-face-recognition:1.0.0 services/face-recognition

# 3. Run bound strictly to localhost / private VPC network
docker run --rm -p 127.0.0.1:8081:8081 `
  -v "${PWD}/services/face-recognition/models:/models:ro" `
  -e REQUIRE_AUTH=true `
  -e FACE_SERVICE_API_KEY="<CSPRNG_KEY>" `
  -e YUNET_MODEL_SHA256="<PINNED_SHA256>" `
  -e SFACE_MODEL_SHA256="<PINNED_SHA256>" `
  -e LIVENESS_MODE=fail_closed `
  masterhrms-face-recognition:1.0.0
```

## Node.js Backend Env Vars (Production Integration — Require Approval)

```env
FACE_MATCH_PROVIDER=self_hosted_yunet_sface
FACE_SERVICE_URL=https://face.internal.masterhrms.local
FACE_LIVENESS_SERVICE_URL=https://liveness.internal.masterhrms.local
FACE_SERVICE_API_KEY=<SAME_CSPRNG_KEY>
FACE_LIVENESS_SERVICE_API_KEY=<SEPARATE_OR_SAME_KEY>
FACE_SERVICE_TIMEOUT_MS=8000
```

## Security Checklist
- Runs as non-root UID `10001` (`appuser`)
- `--no-access-log` enabled; raw images & embeddings are never logged or written to disk
- Always deploy behind private VPC / mTLS / internal HTTPS ingress (never public internet)
- Rotate `FACE_SERVICE_API_KEY` periodically via secret manager
