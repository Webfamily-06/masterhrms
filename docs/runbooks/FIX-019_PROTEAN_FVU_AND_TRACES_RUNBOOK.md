# FIX-019 — Protean (NSDL) Form 24Q FVU & TRACES Form 16 Runbook

> **Official Compliance Restriction:** Protean's `TDS_FVU_STANDALONE.jar` is strictly a **GUI-only** Java Swing utility with **no official headless CLI arguments**. MasterHRMS **never** simulates, fakes, or auto-marks `.fvu` validation as passed.

## 1. TRACES Form 16 Part A ZIP + Part B PDF Merger

### Runtime & Dependencies
- Script: `server/scripts/traces_part_a_merge.py`
- Node wrapper: `server/src/services/statutory/traces-merge.service.ts` (`execFile`, zero shell interpolation)
- Python requirements: `server/scripts/requirements.txt` (pinned `pypdf`)
- Env var override: `TRACES_PYTHON_BIN` (defaults to `py` on Windows, `python3` on Linux/macOS; Docker sets `/opt/traces-venv/bin/python`)

### Security & Integrity Guarantees
- Strict **Zip-Slip path traversal protection** (`os.path.realpath` prefix check)
- Malformed ZIP, missing password, and corrupt PDF errors return structured JSON (`status: "invalid_input" | "error" | "dependency_missing"`) with `merged: false`
- Original TRACES ZIP and Part B PDFs are **never modified or overwritten** (`originalsPreserved: true`)
- PAN matching extracts `[A-Z]{5}[0-9]{4}[A-Z]` from filenames; unmatched Part A PDFs are explicitly returned in `unmatchedPartA`

### Windows Development Setup
```powershell
py -m pip install -r server/scripts/requirements.txt
py -c "import pypdf; print(pypdf.__version__)"
```

### Final Genuine Compliance Validation Checklist (Required Before Production Filing)
1. Download a genuine authorized Form 16 Part A `.zip` from TRACES (with official TAN password).
2. Generate matching Part B PDFs containing each employee's PAN in the filename.
3. Run `TracesMergeService.mergePartAZipWithPartB(...)` into an isolated output directory.
4. Verify page counts, digital signatures (note: PDF page merging does **not** preserve cryptographic signatures on Part A — re-sign via DSC if your filing process requires signed merged PDFs), and SHA-256 unchanged on inputs.

---

## 2. Official Protean/NSDL Form 24Q FVU Validation (Compliance Workstation)

Service: `server/src/services/statutory/nsdl-fvu-runner.service.ts`

### Honest Readiness Statuses
| Status | Meaning | `fvuValidated` |
|---|---|---|
| `invalid_input` | Missing `.txt`/`.csi` file or missing mandatory `^FH^` / `^BH^` header records | `false` |
| `java_missing` | Java JRE/JDK not found on `PATH` or `NSDL_FVU_JAVA_BIN` | `false` |
| `binary_missing` | `NSDL_FVU_JAR_PATH` unset or `TDS_FVU_STANDALONE.jar` missing | `false` |
| `gui_only_manual_required` | Java + official JAR verified; immutable temp copies staged for GUI run | `false` |

### Compliance Workstation Setup
1. Install official Eclipse Temurin / Oracle Java JRE/JDK matching the current Protean FVU version notes (check Protean/TIN-NSDL download page).
2. Download and extract the official **e-TDS/TCS FVU Standalone JAR** package from Protean (`https://www.protean-tinpan.com`).
3. Configure:
   - `NSDL_FVU_JAVA_BIN=java` (or full path to `java.exe`)
   - `NSDL_FVU_JAR_PATH=<extracted-dir>/TDS_FVU_STANDALONE.jar`
4. Run `NsdlFvuRunnerService.prepareOfficialFvuValidation(...)` to verify headers and stage immutable temp copies (`stagedInputPath`, `stagedCsiPath`).
5. Launch the official GUI **from inside its extracted directory**:
   ```powershell
   java -jar TDS_FVU_STANDALONE.jar
   ```
6. Select the staged `.txt` file, genuine `.csi` Challan Status Inquiry file downloaded from e-Filing portal, and output folder. Upload the resulting `.fvu` + signed Form 27A via the authorized TIN-FC / e-Filing portal.
