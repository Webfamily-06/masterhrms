"""Unit tests for MasterHRMS Face Recognition Microservice core modules.

Runs with stdlib `unittest` so it works both in CI and minimal dev hosts without OpenCV installed.
"""

import base64
import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.config import load_settings
from app.detector import ModelUnavailableError, YuNetDetector
from app.embedder import SFaceEmbedder, compute_cosine_similarity_pct
from app.image_validation import ImageValidationError, decode_base64_image
from app.liveness import FailClosedLivenessVerifier, resolve_liveness_verifier


class FaceMicroserviceCoreTests(unittest.TestCase):
    def test_cosine_similarity_matches_node_contract(self):
        self.assertEqual(compute_cosine_similarity_pct([1, 0, 0], [1, 0, 0]), 100.0)
        self.assertEqual(compute_cosine_similarity_pct([1, 0, 0], [-1, 0, 0]), 0.0)
        self.assertEqual(compute_cosine_similarity_pct([1, 0], [1, 0, 0]), 0.0)
        self.assertEqual(compute_cosine_similarity_pct([0, 0, 0], [1, 0, 0]), 0.0)
        self.assertEqual(compute_cosine_similarity_pct([float("nan"), 0.0], [1.0, 0.0]), 0.0)

    def test_image_validation_accepts_valid_png_magic(self):
        png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
        uri = "data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")
        self.assertEqual(decode_base64_image(uri, 1024), png_bytes)

    def test_image_validation_rejects_svg_and_bad_magic_and_oversized(self):
        with self.assertRaises(ImageValidationError) as ctx:
            decode_base64_image("data:image/svg+xml;base64,PHN2Zz4=", 1024)
        self.assertEqual(ctx.exception.code, "UNSUPPORTED_MIME")

        fake_b64 = base64.b64encode(b"NOT_AN_IMAGE").decode("ascii")
        with self.assertRaises(ImageValidationError) as ctx2:
            decode_base64_image(fake_b64, 1024)
        self.assertEqual(ctx2.exception.code, "UNSUPPORTED_FORMAT")

        big_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 2048
        big_b64 = base64.b64encode(big_png).decode("ascii")
        with self.assertRaises(ImageValidationError) as ctx3:
            decode_base64_image(big_b64, 512)
        self.assertEqual(ctx3.exception.code, "IMAGE_TOO_LARGE")

    def test_missing_models_fail_closed(self):
        det = YuNetDetector("/nonexistent/yunet.onnx")
        emb = SFaceEmbedder("/nonexistent/sface.onnx")
        self.assertFalse(det.is_available())
        self.assertFalse(emb.is_available())
        with self.assertRaises(ModelUnavailableError):
            det.detect_single_face(None, 128, 128)
        with self.assertRaises(ModelUnavailableError):
            emb.extract_embedding(None, None)

    def test_liveness_always_defaults_fail_closed(self):
        verifier = resolve_liveness_verifier("fail_closed")
        self.assertIsInstance(verifier, FailClosedLivenessVerifier)
        out = verifier.verify(b"\x89PNG\r\n\x1a\n")
        self.assertFalse(out.is_live)
        self.assertEqual(out.code, "LIVENESS_MODEL_NOT_CONFIGURED")

    def test_config_defaults_secure(self):
        cfg = load_settings()
        self.assertTrue(cfg.require_auth)
        self.assertEqual(cfg.liveness_mode, "fail_closed")
        self.assertGreaterEqual(cfg.similarity_threshold_pct, 70.0)


if __name__ == "__main__":
    unittest.main()
