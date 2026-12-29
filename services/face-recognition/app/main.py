"""FastAPI application exposing authenticated internal contracts:
  - GET  /health/live
  - GET  /health/ready
  - POST /v1/embed      (OpenCV YuNet MIT + SFace Apache-2.0)
  - POST /v1/liveness   (Independent anti-spoof verifier, fail-closed by default)

Security controls:
  - Constant-time internal API key verification (`Authorization: Bearer` or `X-Internal-Service-Key`).
  - Strict request byte cap and image dimension validation.
  - Per-request execution timeout (`asyncio.wait_for`).
  - Zero logging or persistence of raw images or embedding vectors.
"""

import asyncio
import hmac
import logging
from typing import List, Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .config import Settings, load_settings
from .detector import FaceDetectionError, ModelUnavailableError, YuNetDetector
from .embedder import SFaceEmbedder
from .image_validation import ImageValidationError, decode_base64_image, decode_to_bgr_matrix
from .liveness import resolve_liveness_verifier

# Never log request bodies, image payloads, or embedding vectors
logger = logging.getLogger("masterhrms.face_service")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")


class EmbedRequest(BaseModel):
    image: str = Field(..., min_length=1, description="Base64 or data URI image (JPEG/PNG/WEBP)")


class LivenessRequest(BaseModel):
    image: str = Field(..., min_length=1, description="Primary live frame (base64 or data URI)")
    frames: Optional[List[str]] = Field(default=None, description="Optional multi-frame sequence for active challenge")
    challengeType: Optional[str] = Field(default=None, description="Optional challenge type e.g. blink|head_turn")


def create_app(settings: Optional[Settings] = None) -> FastAPI:
    cfg = settings or load_settings()
    detector = YuNetDetector(cfg.yunet_model_path, cfg.yunet_score_threshold, cfg.yunet_model_sha256)
    embedder = SFaceEmbedder(cfg.sface_model_path, cfg.sface_model_sha256)
    liveness_verifier = resolve_liveness_verifier(cfg.liveness_mode)

    app = FastAPI(
        title="MasterHRMS Face Recognition Microservice",
        version="1.0.0",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    @app.middleware("http")
    async def security_guard_middleware(request: Request, call_next):
        path = request.url.path
        if path in ("/health/live", "/health/ready"):
            return await call_next(request)

        # Reject oversized payloads before body parsing
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > cfg.max_request_bytes:
                    return JSONResponse(
                        status_code=413,
                        content={"error": "Request payload exceeds size limit.", "code": "PAYLOAD_TOO_LARGE"},
                    )
            except ValueError:
                return JSONResponse(
                    status_code=400,
                    content={"error": "Invalid Content-Length header.", "code": "INVALID_HEADER"},
                )

        # Constant-time internal service authentication (fail closed when REQUIRE_AUTH=true)
        if cfg.require_auth:
            if not cfg.internal_api_key:
                return JSONResponse(
                    status_code=503,
                    content={
                        "error": "Internal service authentication key is not configured.",
                        "code": "SERVICE_AUTH_UNCONFIGURED",
                    },
                )
            presented = request.headers.get("x-internal-service-key", "").strip()
            if not presented:
                auth_header = request.headers.get("authorization", "").strip()
                if auth_header.lower().startswith("bearer "):
                    presented = auth_header[7:].strip()
            if not presented or not hmac.compare_digest(presented, cfg.internal_api_key):
                return JSONResponse(
                    status_code=401,
                    content={"error": "Unauthorized internal service request.", "code": "UNAUTHORIZED"},
                )

        return await call_next(request)

    @app.get("/health/live")
    async def health_live():
        return {"status": "ok", "service": "masterhrms-face-recognition"}

    @app.get("/health/ready")
    async def health_ready():
        yunet_err = None
        sface_err = None
        yunet_ok = detector.is_available()
        sface_ok = embedder.is_available()
        if yunet_ok and not detector.is_loaded():
            try:
                await asyncio.to_thread(detector.preload)
            except ModelUnavailableError as exc:
                yunet_ok = False
                yunet_err = exc.code
        if sface_ok and not embedder.is_loaded():
            try:
                await asyncio.to_thread(embedder.preload)
            except ModelUnavailableError as exc:
                sface_ok = False
                sface_err = exc.code

        auth_ok = (not cfg.require_auth) or bool(cfg.internal_api_key)
        ready = yunet_ok and sface_ok and auth_ok
        payload = {
            "status": "ready" if ready else "not_ready",
            "models": {
                "yunet": {
                    "available": yunet_ok,
                    "loaded": detector.is_loaded(),
                    "sha256Pinned": bool(cfg.yunet_model_sha256),
                    "license": detector.model_license,
                    **({"error": yunet_err} if yunet_err else {}),
                },
                "sface": {
                    "available": sface_ok,
                    "loaded": embedder.is_loaded(),
                    "sha256Pinned": bool(cfg.sface_model_sha256),
                    "license": embedder.model_license,
                    **({"error": sface_err} if sface_err else {}),
                },
            },
            "authConfigured": auth_ok,
            "livenessMode": cfg.liveness_mode,
        }
        return JSONResponse(status_code=200 if ready else 503, content=payload)

    def _run_embed(image_str: str) -> dict:
        raw = decode_base64_image(image_str, cfg.max_image_bytes)
        image_bgr, width, height = decode_to_bgr_matrix(raw, cfg.min_image_dim, cfg.max_image_dim)
        face, det_score = detector.detect_single_face(image_bgr, width, height)
        embedding = embedder.extract_embedding(image_bgr, face)
        return {
            "embedding": embedding,
            "model": embedder.model_name,
            "detector": detector.model_name,
            "modelLicense": "MIT (YuNet) + Apache-2.0 (SFace)",
            "faceCount": 1,
            "detScore": det_score,
        }

    @app.post("/v1/embed")
    async def embed(req: EmbedRequest):
        try:
            result = await asyncio.wait_for(
                asyncio.to_thread(_run_embed, req.image),
                timeout=cfg.request_timeout_sec,
            )
            return result
        except asyncio.TimeoutError:
            return JSONResponse(status_code=504, content={"error": "Face embedding timed out.", "code": "TIMEOUT"})
        except ImageValidationError as exc:
            status = 413 if exc.code == "IMAGE_TOO_LARGE" else 400
            return JSONResponse(status_code=status, content={"error": str(exc), "code": exc.code})
        except FaceDetectionError as exc:
            return JSONResponse(status_code=422, content={"error": str(exc), "code": exc.code})
        except ModelUnavailableError as exc:
            return JSONResponse(status_code=503, content={"error": str(exc), "code": exc.code})
        except RuntimeError as exc:
            logger.error("embed runtime error code=DEPENDENCY_UNAVAILABLE")
            return JSONResponse(status_code=503, content={"error": str(exc), "code": "DEPENDENCY_UNAVAILABLE"})

    @app.post("/v1/liveness")
    async def liveness(req: LivenessRequest):
        try:
            raw_primary = decode_base64_image(req.image, cfg.max_image_bytes)
            frames_raw = None
            if req.frames:
                if len(req.frames) > 10:
                    return JSONResponse(
                        status_code=400,
                        content={"error": "Maximum 10 frames allowed per liveness challenge.", "code": "TOO_MANY_FRAMES"},
                    )
                frames_raw = [decode_base64_image(f, cfg.max_image_bytes) for f in req.frames]

            outcome = await asyncio.wait_for(
                asyncio.to_thread(liveness_verifier.verify, raw_primary, frames_raw, req.challengeType),
                timeout=cfg.request_timeout_sec,
            )
            status_code = 200 if outcome.code == "OK" else 503
            return JSONResponse(
                status_code=status_code,
                content={
                    "isLive": outcome.is_live,
                    "confidence": outcome.confidence,
                    "provider": outcome.provider,
                    "mode": outcome.mode,
                    "code": outcome.code,
                    "reason": outcome.reason,
                },
            )
        except asyncio.TimeoutError:
            return JSONResponse(
                status_code=504,
                content={"isLive": False, "error": "Liveness verification timed out.", "code": "TIMEOUT"},
            )
        except ImageValidationError as exc:
            status = 413 if exc.code == "IMAGE_TOO_LARGE" else 400
            return JSONResponse(status_code=status, content={"isLive": False, "error": str(exc), "code": exc.code})
        except HTTPException:
            raise

    return app


app = create_app()
