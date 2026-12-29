"""OpenCV SFace (Apache-2.0 License) face embedding module.

Provenance:
  Model: face_recognition_sface_2021dec.onnx
  Source: https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface
  License: Apache-2.0 License (free for commercial use)

IMPORTANT: Do NOT substitute InsightFace non-commercial pretrained weights (`buffalo_l`, `buffalo_s`, `antelopev2`).
"""

import math
import os
from typing import List

from .detector import ModelUnavailableError, verify_model_sha256


def compute_cosine_similarity_pct(a: List[float], b: List[float]) -> float:
    """Pure cosine similarity scaled to [0.0, 100.0] matching Node.js face-provider.interface.ts."""
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = 0.0
    norm_a = 0.0
    norm_b = 0.0
    for va, vb in zip(a, b):
        fa = float(va)
        fb = float(vb)
        if not (math.isfinite(fa) and math.isfinite(fb)):
            return 0.0
        dot += fa * fb
        norm_a += fa * fa
        norm_b += fb * fb
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    sim = dot / (math.sqrt(norm_a) * math.sqrt(norm_b))
    return max(0.0, min(100.0, round(((sim + 1.0) / 2.0) * 1000.0) / 10.0))


class SFaceEmbedder:
    model_name = "sface"
    model_license = "Apache-2.0 (OpenCV Zoo SFace)"

    def __init__(self, model_path: str, expected_sha256: str = "") -> None:
        self.model_path = model_path
        self.expected_sha256 = expected_sha256
        self._recognizer = None

    def is_available(self) -> bool:
        return bool(self.model_path and os.path.isfile(self.model_path))

    def is_loaded(self) -> bool:
        return self._recognizer is not None

    def preload(self) -> None:
        self._ensure_loaded()

    def _ensure_loaded(self):
        if not self.is_available():
            raise ModelUnavailableError(
                "SFace ONNX model file is missing. Run scripts/download_models.py to install official Apache-2.0 weights.",
                code="SFACE_MODEL_MISSING",
            )
        import cv2

        if self._recognizer is None:
            verify_model_sha256(self.model_path, self.expected_sha256)
            try:
                self._recognizer = cv2.FaceRecognizerSF.create(self.model_path, "")
            except Exception as exc:
                raise ModelUnavailableError(
                    f"Failed to initialize SFace ONNX model: {exc}",
                    code="MODEL_LOAD_FAILED",
                ) from exc
        return self._recognizer

    def extract_embedding(self, image_bgr, detected_face) -> List[float]:
        """Align cropped face and return normalized 128-d SFace feature vector."""
        import numpy as np

        recognizer = self._ensure_loaded()
        aligned = recognizer.alignCrop(image_bgr, detected_face)
        raw_feature = recognizer.feature(aligned)
        vec = np.asarray(raw_feature, dtype=np.float32).flatten()
        norm = float(np.linalg.norm(vec))
        if not math.isfinite(norm) or norm == 0.0:
            raise ValueError("Generated embedding vector has zero or non-finite norm.")
        normalized = (vec / norm).tolist()
        return [round(float(x), 7) for x in normalized]
