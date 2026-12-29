"""OpenCV YuNet (MIT License) face detection module.

Provenance:
  Model: face_detection_yunet_2023mar.onnx
  Source: https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet
  License: MIT License (free for commercial use)
"""

import hashlib
import os
from typing import Tuple


class FaceDetectionError(ValueError):
    def __init__(self, message: str, code: str = "FACE_DETECTION_FAILED") -> None:
        super().__init__(message)
        self.code = code


class ModelUnavailableError(RuntimeError):
    def __init__(self, message: str, code: str = "MODEL_UNAVAILABLE") -> None:
        super().__init__(message)
        self.code = code


def verify_model_sha256(model_path: str, expected_sha256: str) -> None:
    if not expected_sha256:
        return
    h = hashlib.sha256()
    with open(model_path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    actual = h.hexdigest().lower()
    if actual != expected_sha256.lower():
        raise ModelUnavailableError(
            f"Model integrity check failed for {os.path.basename(model_path)}.",
            code="MODEL_CHECKSUM_MISMATCH",
        )


class YuNetDetector:
    model_name = "yunet"
    model_license = "MIT (OpenCV Zoo YuNet)"

    def __init__(self, model_path: str, score_threshold: float = 0.75, expected_sha256: str = "") -> None:
        self.model_path = model_path
        self.score_threshold = score_threshold
        self.expected_sha256 = expected_sha256
        self._detector = None

    def is_available(self) -> bool:
        return bool(self.model_path and os.path.isfile(self.model_path))

    def is_loaded(self) -> bool:
        return self._detector is not None

    def preload(self, width: int = 320, height: int = 320) -> None:
        self._ensure_loaded(width, height)

    def _ensure_loaded(self, width: int, height: int):
        if not self.is_available():
            raise ModelUnavailableError(
                "YuNet ONNX model file is missing. Run scripts/download_models.py to install official MIT weights.",
                code="YUNET_MODEL_MISSING",
            )
        import cv2

        if self._detector is None:
            verify_model_sha256(self.model_path, self.expected_sha256)
            try:
                self._detector = cv2.FaceDetectorYN.create(
                    self.model_path,
                    "",
                    (width, height),
                    self.score_threshold,
                    0.3,
                    5000,
                )
            except Exception as exc:
                raise ModelUnavailableError(
                    f"Failed to initialize YuNet ONNX model: {exc}",
                    code="MODEL_LOAD_FAILED",
                ) from exc
        else:
            self._detector.setInputSize((width, height))
        return self._detector

    def detect_single_face(self, image_bgr, width: int, height: int) -> Tuple[object, float]:
        """Require exactly one clear face; reject 0 faces or ambiguous multi-face frames."""
        detector = self._ensure_loaded(width, height)
        _, faces = detector.detect(image_bgr)
        if faces is None or len(faces) == 0:
            raise FaceDetectionError("No face detected in image.", code="NO_FACE_DETECTED")
        if len(faces) > 1:
            raise FaceDetectionError(
                f"Ambiguous image: expected exactly 1 face, found {len(faces)}.",
                code="MULTIPLE_FACES_DETECTED",
            )
        face = faces[0]
        score = float(face[-1])
        if score < self.score_threshold:
            raise FaceDetectionError(
                f"Face detection confidence ({score:.3f}) below threshold ({self.score_threshold:.3f}).",
                code="LOW_DETECTION_CONFIDENCE",
            )
        return face, round(score, 4)
