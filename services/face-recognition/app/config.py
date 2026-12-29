"""Environment configuration for the YuNet + SFace face recognition microservice.

All settings fail closed by default:
- Internal service API key is required when REQUIRE_AUTH=true (default).
- Liveness mode defaults to `fail_closed` until a reliable anti-spoof model is configured.
"""

from dataclasses import dataclass
import json
import os


def _load_manifest_checksums() -> dict[str, str]:
    manifest_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "models.manifest.json"))
    if not os.path.isfile(manifest_path):
        return {}
    try:
        with open(manifest_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        out: dict[str, str] = {}
        for m in data.get("models", []):
            mid = str(m.get("id", "")).strip().lower()
            sha = str(m.get("sha256", "")).strip().lower()
            if mid and sha:
                out[mid] = sha
        return out
    except (OSError, ValueError):
        return {}


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _env_int(name: str, default: int, minimum: int = 1) -> int:
    try:
        val = int(os.getenv(name, str(default)).strip())
        return max(minimum, val)
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, str(default)).strip())
    except ValueError:
        return default


@dataclass(frozen=True)
class Settings:
    host: str
    port: int
    require_auth: bool
    internal_api_key: str
    max_request_bytes: int
    max_image_bytes: int
    min_image_dim: int
    max_image_dim: int
    request_timeout_sec: float
    yunet_model_path: str
    yunet_model_sha256: str
    yunet_score_threshold: float
    sface_model_path: str
    sface_model_sha256: str
    similarity_threshold_pct: float
    liveness_mode: str


def load_settings() -> Settings:
    pinned = _load_manifest_checksums()
    return Settings(
        host=os.getenv("HOST", "0.0.0.0").strip(),
        port=_env_int("PORT", 8081),
        require_auth=_env_bool("REQUIRE_AUTH", True),
        internal_api_key=os.getenv("FACE_SERVICE_API_KEY", "").strip(),
        max_request_bytes=_env_int("MAX_REQUEST_BYTES", 6 * 1024 * 1024),
        max_image_bytes=_env_int("MAX_IMAGE_BYTES", 4 * 1024 * 1024),
        min_image_dim=_env_int("MIN_IMAGE_DIM", 64),
        max_image_dim=_env_int("MAX_IMAGE_DIM", 4096),
        request_timeout_sec=_env_float("REQUEST_TIMEOUT_SEC", 8.0),
        yunet_model_path=os.getenv("YUNET_MODEL_PATH", "/models/face_detection_yunet_2023mar.onnx").strip(),
        yunet_model_sha256=os.getenv("YUNET_MODEL_SHA256", pinned.get("yunet", "")).strip().lower(),
        yunet_score_threshold=_env_float("YUNET_SCORE_THRESHOLD", 0.75),
        sface_model_path=os.getenv("SFACE_MODEL_PATH", "/models/face_recognition_sface_2021dec.onnx").strip(),
        sface_model_sha256=os.getenv("SFACE_MODEL_SHA256", pinned.get("sface", "")).strip().lower(),
        similarity_threshold_pct=_env_float("SIMILARITY_THRESHOLD_PCT", 78.0),
        liveness_mode=os.getenv("LIVENESS_MODE", "fail_closed").strip().lower(),
    )
