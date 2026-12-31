# MASTERHRMS — SUPABASE R2 REMOTE CHECKSUM & DECRYPTION VERIFICATION REPORT

**Date:** 31 December 2026 (`2026-12-31T07:05:09Z` – `2026-12-31T07:05:22Z`)  
**Gate Reference:** `P2-SA12-003` / `REM-04` (Section 5 — Remote Integrity Verification)  
**Bucket Verified:** `masterhrms-production-backups` (`6ee2405f8bca6108f0ce4f9d57058214`)  
**Verification Method:** `HeadObject` Content-Length + **Full Remote Download (`GetObject`) + Independent Local SHA-256 Computation** (ETag NOT used as a substitute) + **AES-256-GCM Authenticated Decryption & Plaintext SHA-256 Verification**  
**Overall Verification Verdict:** **PASS (`4 / 4` Remote SHA-256 Exact Match · `3 / 3` AES-256-GCM Decrypt Authentication & Plaintext SHA-256 Exact Match · Temp Verification Files Wiped)**

---

## 1. Remote Object Size & Independent Downloaded SHA-256 Parity (`4 / 4` PASS)

Every uploaded object was independently queried via `HeadObjectCommand`, downloaded to an isolated temporary verification directory (`_remote_verify_*`), hashed locally with `crypto.createHash("sha256")`, and compared bit-for-bit against the original artifact checksum:

| # | Object File | Expected Bytes | Remote `HeadObject` Bytes | Downloaded Bytes | Expected SHA-256 | Independently Downloaded SHA-256 | Exact Parity | Verified At (UTC) |
|---:|---|---:|---:|---:|---|---|---|---|
| 1 | `masterhrms_20261231_roles.sql.enc` | `334` | `334` | `334` | `31cee148c8ebbbaed72535477f135ba3149c47f53d141806d3488df494f88cc5` | `31cee148c8ebbbaed72535477f135ba3149c47f53d141806d3488df494f88cc5` | **EXACT MATCH** | `07:05:09.541Z` |
| 2 | `masterhrms_20261231_schema.sql.enc` | `823,914` | `823,914` | `823,914` | `d33d53014cd51f50b4bf6844eabcfc911bf4d78d7ac29a7b18437f4a2a838a41` | `d33d53014cd51f50b4bf6844eabcfc911bf4d78d7ac29a7b18437f4a2a838a41` | **EXACT MATCH** | `07:05:09.773Z` |
| 3 | `masterhrms_20261231_data.sql.enc` | `60,896,805` | `60,896,805` | `60,896,805` | `e0ac2ee5bff7fba4a7559f047b69e6e47196573a1c432b0124141d8b7f25e3d9` | `e0ac2ee5bff7fba4a7559f047b69e6e47196573a1c432b0124141d8b7f25e3d9` | **EXACT MATCH** | `07:05:22.436Z` |
| 4 | `SUPABASE_BACKUP_SHA256SUMS.txt` | `1,275` | `1,275` | `1,275` | `92297036ba0c20a93c98456efb0f7c5a95f2925cc85b5fae0bc815945ddb1c93` | `92297036ba0c20a93c98456efb0f7c5a95f2925cc85b5fae0bc815945ddb1c93` | **EXACT MATCH** | `07:05:22.762Z` |

---

## 2. AES-256-GCM Authenticated Decryption Spot-Check on Remote Downloads (`3 / 3` PASS)

Using the separately held local keyfile (`.backup_aes256gcm.key`, fingerprint `6e6dce7ea356ff6c` — never printed or uploaded), every downloaded `.enc` object was authenticated and decrypted in memory and its plaintext SHA-256 matched against `SUPABASE_BACKUP_SHA256SUMS.txt`:

| # | Remote Downloaded Artifact | GCM Auth Tag Verified | Decrypted Plaintext Bytes | Matches Original Plaintext SHA-256 | Result |
|---:|---|---|---:|---|---|
| 1 | `masterhrms_20261231_roles.sql.enc` | **`true`** | `297` | **`true`** (`25873cec...`) | **PASS** |
| 2 | `masterhrms_20261231_schema.sql.enc` | **`true`** | `823,877` | **`true`** (`11a13258...`) | **PASS** |
| 3 | `masterhrms_20261231_data.sql.enc` | **`true`** | `60,896,768` | **`true`** (`736b068f...`) | **PASS** |

---

## 3. Temporary Verification Artifact Cleanup

- Isolated temporary download directory deleted in `finally` block: **`cleanupCompleted: true`**.
- Zero plaintext SQL files written to disk during verification; zero temporary copies left behind.
