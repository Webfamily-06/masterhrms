"""Download and strictly verify official OpenCV Zoo YuNet (MIT) + SFace (Apache-2.0) ONNX models.

Reads pinned SHA-256 digests and exact sizes from `models.manifest.json`.
Rejects and deletes any corrupted, truncated, or modified artifact (non-zero exit).

Usage:
  python scripts/download_models.py --output-dir ./models
  python scripts/download_models.py --output-dir ./models --verify-only
"""

import argparse
import hashlib
import json
import os
import sys
import urllib.request

DEFAULT_MANIFEST = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "models.manifest.json"))


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest().lower()


def verify_artifact(path: str, expected_sha256: str, expected_size: int) -> tuple[bool, str]:
    if not os.path.isfile(path):
        return False, "file_missing"
    actual_size = os.path.getsize(path)
    if expected_size and actual_size != expected_size:
        return False, f"size_mismatch (expected={expected_size}, actual={actual_size})"
    actual_sha = sha256_file(path)
    if actual_sha != expected_sha256.lower():
        return False, f"sha256_mismatch (expected={expected_sha256.lower()}, actual={actual_sha})"
    return True, actual_sha


def load_manifest(manifest_path: str) -> list[dict]:
    with open(manifest_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    models = data.get("models")
    if not isinstance(models, list) or not models:
        raise ValueError("Invalid models manifest: missing 'models' list.")
    return models


def main() -> int:
    parser = argparse.ArgumentParser(description="Download & verify commercially licensed OpenCV Zoo ONNX models.")
    parser.add_argument("--output-dir", default="./models")
    parser.add_argument("--manifest", default=DEFAULT_MANIFEST)
    parser.add_argument("--verify-only", action="store_true", help="Only verify existing files against manifest.")
    args = parser.parse_args()

    models = load_manifest(args.manifest)
    os.makedirs(args.output_dir, exist_ok=True)
    failed = False

    for model in models:
        filename = model["filename"]
        expected_sha = model["sha256"].strip().lower()
        expected_size = int(model.get("sizeBytes", 0))
        dest = os.path.join(args.output_dir, filename)

        if not args.verify_only:
            ok_existing, _ = verify_artifact(dest, expected_sha, expected_size)
            if ok_existing:
                print(f"[OK] {filename} already present and matches pinned SHA-256.")
                continue
            print(f"Downloading {filename} ({model['license']})...")
            tmp_dest = dest + ".download.tmp"
            urllib.request.urlretrieve(model["sourceUrl"], tmp_dest)
            ok, detail = verify_artifact(tmp_dest, expected_sha, expected_size)
            if not ok:
                try:
                    os.remove(tmp_dest)
                except OSError:
                    pass
                print(f"[FAIL] {filename}: rejected downloaded artifact ({detail})", file=sys.stderr)
                failed = True
                continue
            os.replace(tmp_dest, dest)
            print(f"[VERIFIED] {filename} ({expected_size} bytes, sha256={detail})")
        else:
            ok, detail = verify_artifact(dest, expected_sha, expected_size)
            if ok:
                print(f"[VERIFIED] {filename} ({expected_size} bytes, sha256={detail})")
            else:
                print(f"[FAIL] {filename}: {detail}", file=sys.stderr)
                failed = True

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
