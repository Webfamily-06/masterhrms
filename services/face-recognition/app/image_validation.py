"""Safe image decoding & validation (no raw image persistence or logging)."""

import base64
import binascii
import re
from typing import Tuple

_DATA_URI_RE = re.compile(r"^data:(image/(?:jpeg|jpg|png|webp));base64,(.+)$", re.DOTALL | re.IGNORECASE)
_JPEG_MAGIC = b"\xff\xd8\xff"
_PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
_RIFF_MAGIC = b"RIFF"
_WEBP_TAG = b"WEBP"


class ImageValidationError(ValueError):
    def __init__(self, message: str, code: str = "INVALID_IMAGE") -> None:
        super().__init__(message)
        self.code = code


def _has_supported_magic(raw: bytes) -> bool:
    if raw.startswith(_JPEG_MAGIC):
        return True
    if raw.startswith(_PNG_MAGIC):
        return True
    if len(raw) >= 12 and raw[:4] == _RIFF_MAGIC and raw[8:12] == _WEBP_TAG:
        return True
    return False


def decode_base64_image(image_input: str, max_image_bytes: int) -> bytes:
    """Validate format, MIME, base64 encoding, magic bytes, and byte cap without storing image."""
    if not isinstance(image_input, str) or not image_input.strip():
        raise ImageValidationError("Image payload is required.", code="EMPTY_IMAGE")

    payload = image_input.strip()
    match = _DATA_URI_RE.match(payload)
    if match:
        b64_data = match.group(2).strip()
    elif payload.lower().startswith("data:"):
        raise ImageValidationError(
            "Unsupported data URI MIME type. Only image/jpeg, image/png, and image/webp are accepted.",
            code="UNSUPPORTED_MIME",
        )
    else:
        b64_data = payload

    # Guard before decoding to avoid memory spikes on oversized payloads
    if len(b64_data) > int(max_image_bytes * 1.45) + 64:
        raise ImageValidationError(
            f"Image exceeds maximum allowed size of {max_image_bytes} bytes.",
            code="IMAGE_TOO_LARGE",
        )

    try:
        raw = base64.b64decode(b64_data, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ImageValidationError("Image is not valid base64 data.", code="INVALID_BASE64") from exc

    if len(raw) == 0:
        raise ImageValidationError("Decoded image is empty.", code="EMPTY_IMAGE")
    if len(raw) > max_image_bytes:
        raise ImageValidationError(
            f"Image exceeds maximum allowed size of {max_image_bytes} bytes.",
            code="IMAGE_TOO_LARGE",
        )
    if not _has_supported_magic(raw):
        raise ImageValidationError(
            "Image header bytes do not match JPEG, PNG, or WEBP.",
            code="UNSUPPORTED_FORMAT",
        )
    return raw


def decode_to_bgr_matrix(raw: bytes, min_dim: int, max_dim: int) -> Tuple[object, int, int]:
    """Decode validated bytes into an OpenCV BGR matrix and enforce dimension bounds."""
    try:
        import cv2
        import numpy as np
    except ImportError as exc:
        raise RuntimeError("OpenCV (cv2) or numpy is not installed in this environment.") from exc

    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ImageValidationError("Image could not be decoded.", code="CORRUPT_IMAGE")

    height, width = int(img.shape[0]), int(img.shape[1])
    if width < min_dim or height < min_dim:
        raise ImageValidationError(
            f"Image dimensions ({width}x{height}) are below minimum {min_dim}x{min_dim}.",
            code="IMAGE_TOO_SMALL",
        )
    if width > max_dim or height > max_dim:
        raise ImageValidationError(
            f"Image dimensions ({width}x{height}) exceed maximum {max_dim}x{max_dim}.",
            code="IMAGE_TOO_LARGE_DIMENSIONS",
        )
    return img, width, height
