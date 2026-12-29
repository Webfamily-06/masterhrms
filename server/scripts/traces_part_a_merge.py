"""
FIX-019: TRACES Form 16 Part A ZIP Processor & Part A + Part B PDF Merger.

Uses:
  - Python stdlib `zipfile` with strict Zip-Slip path traversal protection.
  - `pypdf` for lossless PDF page merging (never modifies original input ZIP or PDFs).

Usage:
  python traces_part_a_merge.py --traces-zip <part_a.zip> --part-b-dir <part_b_pdfs> --output-dir <out_dir> [--password <zip_pw>]

Returns structured JSON on stdout. Exits non-zero with clear JSON error when dependencies or inputs are invalid.
"""

import argparse
import json
import os
import re
import sys
import tempfile
import zipfile

PAN_REGEX = re.compile(r"([A-Z]{5}[0-9]{4}[A-Z])")


def safe_extract_zip(zip_path: str, dest_dir: str, password: str | None = None) -> list[str]:
    extracted = []
    dest_real = os.path.realpath(dest_dir)
    pwd_bytes = password.encode("utf-8") if password else None
    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.infolist():
            if member.is_dir():
                continue
            target_path = os.path.realpath(os.path.join(dest_real, member.filename))
            if not target_path.startswith(dest_real + os.sep):
                raise ValueError(f"Blocked unsafe ZIP path traversal entry: {member.filename}")
            os.makedirs(os.path.dirname(target_path), exist_ok=True)
            with zf.open(member, "r", pwd=pwd_bytes) as src, open(target_path, "wb") as dst:
                dst.write(src.read())
            if target_path.lower().endswith(".pdf"):
                extracted.append(target_path)
    return extracted


def extract_pan_from_filename(file_path: str) -> str | None:
    match = PAN_REGEX.search(os.path.basename(file_path).upper())
    return match.group(1) if match else None


def main() -> int:
    parser = argparse.ArgumentParser(description="Merge TRACES Form 16 Part A ZIP with Part B PDFs.")
    parser.add_argument("--traces-zip", required=True)
    parser.add_argument("--part-b-dir", required=True)
    parser.add_argument("--output-dir", required=True)
    parser.add_argument("--password", default=None)
    args = parser.parse_args()

    try:
        from pypdf import PdfReader, PdfWriter
    except ImportError:
        print(json.dumps({
            "status": "dependency_missing",
            "merged": False,
            "error": "Python package 'pypdf' is not installed. Run: pip install pypdf",
        }))
        return 2

    if not os.path.isfile(args.traces_zip):
        print(json.dumps({"status": "invalid_input", "merged": False, "error": "TRACES Part A ZIP file not found."}))
        return 1
    if not os.path.isdir(args.part_b_dir):
        print(json.dumps({"status": "invalid_input", "merged": False, "error": "Part B PDF directory not found."}))
        return 1

    os.makedirs(args.output_dir, exist_ok=True)

    # Index Part B PDFs by PAN without altering originals
    part_b_by_pan: dict[str, str] = {}
    for name in os.listdir(args.part_b_dir):
        if name.lower().endswith(".pdf"):
            full = os.path.join(args.part_b_dir, name)
            pan = extract_pan_from_filename(full)
            if pan:
                part_b_by_pan[pan] = full

    merged_files = []
    unmatched_part_a = []

    with tempfile.TemporaryDirectory(prefix="masterhrms-traces-") as tmp_dir:
        try:
            part_a_pdfs = safe_extract_zip(args.traces_zip, tmp_dir, args.password)
        except ValueError as err:
            print(json.dumps({
                "status": "invalid_input",
                "merged": False,
                "error": str(err),
                "originalsPreserved": True,
            }))
            return 1
        except (zipfile.BadZipFile, RuntimeError, OSError) as err:
            print(json.dumps({
                "status": "invalid_input",
                "merged": False,
                "error": f"Invalid or unreadable TRACES ZIP archive: {err}",
                "originalsPreserved": True,
            }))
            return 1

        for part_a_path in part_a_pdfs:
            pan = extract_pan_from_filename(part_a_path)
            if not pan or pan not in part_b_by_pan:
                unmatched_part_a.append(os.path.basename(part_a_path))
                continue

            try:
                writer = PdfWriter()
                for src_pdf in (part_a_path, part_b_by_pan[pan]):
                    reader = PdfReader(src_pdf)
                    for page in reader.pages:
                        writer.add_page(page)

                out_path = os.path.join(args.output_dir, f"{pan}_Form16_Merged.pdf")
                with open(out_path, "wb") as out_f:
                    writer.write(out_f)
                merged_files.append({"pan": pan, "outputPath": out_path})
            except Exception as err:
                print(json.dumps({
                    "status": "error",
                    "merged": False,
                    "error": f"Failed merging PDF for PAN {pan}: {err}",
                    "originalsPreserved": True,
                }))
                return 1

    print(json.dumps({
        "status": "ok",
        "merged": len(merged_files) > 0,
        "mergedCount": len(merged_files),
        "mergedFiles": merged_files,
        "unmatchedPartA": unmatched_part_a,
        "originalsPreserved": True,
    }))
    return 0


if __name__ == "__main__":
    sys.exit(main())
