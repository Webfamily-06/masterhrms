# MasterHRMS — Selfie AI Implementation Deep Forensic Audit

- **Audit Baseline Commit:** `c91248da` (HEAD of `main`)
- **Audit Mode:** Read-Only Forensic Source Verification (No source code modified)
- **Scope Inspected:**
  - **Mobile (`mobile-app/`):** `components/ess/smart-punch-panel.tsx`, `app/(tabs)/attendance/index.tsx`, `app/talento/attendance-status.tsx`, `components/hr/operations-panels.tsx` (`HrAttendancePanel`), `services/hrms-api.ts`, `services/permissions.ts`, `app/permissions.tsx`, `app.json`, `package.json`.
  - **Web (`CMS/`):** `src/app/(workspace)/me/attendance/smart/page.tsx`, `hr/attendance/smart/page.tsx`, `hr/attendance/kiosk/page.tsx`, `hr/attendance/verification/page.tsx`, `src/components/privacy/dpdp-biometric-consent-modal.tsx`.
  - **Backend (`server/` + `services/` + `docs/`):** `server/src/routes/{smart-attendance,attendance-verification,attendance,me-attendance,employee-self-service}.routes.ts`, `server/src/services/smart-attendance-engine.service.ts`, `server/src/services/smart-attendance/face-provider.interface.ts`, `server/src/services/privacy/biometric-consent.service.ts`, `server/prisma/schema.prisma` (`EmployeeFaceProfile`, `SmartAttendancePunch`, `AttendanceKioskDevice`, `Attendance`, `AttendancePolicy`), `services/face-recognition/app/{detector,embedder,liveness,image_validation}.py`, and `docs/runbooks/FIX-035_*`.

---

## 1. Executive Verdict — Real AI vs. Placeholder / Heuristic Reality

> **HONEST FORENSIC CONCLUSION:** **There is ZERO real AI/ML face detection, face matching, or liveness detection running in MasterHRMS Mobile, Web, or Backend runtime request paths today.**

Although a genuine, commercially licensed Python microservice (**OpenCV YuNet MIT + SFace Apache-2.0** in `services/face-recognition/`) and a typed Node.js provider client (`server/src/services/smart-attendance/face-provider.interface.ts`) were added to the repository under `FIX-035`, **`server/src/routes/smart-attendance.routes.ts` NEVER imports or invokes them** (only unit tests reference them).

Instead, live enrollment and attendance verification still execute `sandbox_face_v1` (`server/src/services/smart-attendance-engine.service.ts:104-222`), which:
1. Hashes raw base64 image strings with **SHA-256** (Prisma `EmployeeFaceProfile` does **not** even have an embedding vector column!).
2. Auto-approves **exact selfie replay** with **`98.4% matched, livenessPassed: true` EVEN IN `NODE_ENV=production`** (lines `158-164` run *before* the production guard!).
3. Auto-approves **ANY arbitrary photo** in non-production with a fabricated score `88.0%–96.5%` computed from the first hex byte of SHA-256 (`lines 204-211`) — **and if an operator sets `FACE_MATCH_PROVIDER=self_hosted_yunet_sface` in production, line `196`'s guard (`provider === "sandbox_face_v1"`) becomes FALSE and auto-approves ANY photo in production too!**
4. On Mobile specifically: `expo-camera` is never rendered (`CameraView` unused); `SmartPunchPanel` exposes a **"Gallery"** button (`launchImageLibraryAsync`) enabling 1-tap spoofing; the main Attendance tab's **"Selfie AI"** chip punches **without opening a camera or sending a photo**; and tapping **"Enroll Face"** always fails with **HTTP `403 BIOMETRIC_CONSENT_REQUIRED`** because Mobile has **zero DPDP biometric consent UI**.

---

## 2. Criterion-by-Criterion Forensic Audit Scorecard (11 Dimensions)

| # | Evaluation Dimension | Mobile (`mobile-app/`) | Web (`CMS/`) | Backend (`server/` + `services/`) | Official Classification (F1–F8) | Priority |
|---:|---|---|---|---|---|---|
| 1 | **Camera Integration** | `expo-camera` installed for permissions ONLY (zero `<CameraView>`). `SmartPunchPanel` uses `ImagePicker.launchCameraAsync`; main Attendance tab `"Selfie AI"` chip never opens camera at all (`attendance/index.tsx:354-371`) | Live browser `getUserMedia` `<video>` + `<canvas>` (320×240 JPEG); Kiosk falls back to synthetic `face-kiosk:` string if webcam absent | N/A | **F5 – Broken / F3 – UI Only (Attendance Tab)** | P0 |
| 2 | **Live Capture Enforcement (Anti-Gallery)** | **Explicit `"Gallery"` button (`smart-punch-panel.tsx:338-360,965-972`)** calls `launchImageLibraryAsync` — allows picking any old photo or colleague's photo! | ESS webcam canvas only (no gallery); Kiosk allows synthetic token | Zero EXIF, camera provenance, or live capture-nonce check | **F5 – Broken (Spoofable Bypass)** | P0 |
| 3 | **Face Detection** | None (no `expo-face-detector`, ML Kit, or VisionCamera in `package.json`) | None | Unwired OpenCV **YuNet** exists in `services/face-recognition/app/detector.py:1-106`, **never called by Node routes** | **F3 – UI Only / F7 – Missing On-Device Detection** | P0 |
| 4 | **Face Enrollment & Matching** | Sends base64 to `enroll-face` / `punch` (blocked by 403 consent on enroll) | ESS sends canvas base64; **HR Web sends fake string `"face-baseline:${id}\|enrolled"`** (`hr/attendance/smart/page.tsx:134-141`) | Runtime runs SHA-256 `sandbox_face_v1` (no Prisma vector column). Real **SFace 128-d** + `face-provider.interface.ts` is **dead code**. Env-var mismatch (`FACE_SERVICE_URL` vs `FACE_RECOGNITION_SERVICE_URL`) | **F3 – UI Only / Heuristic Stub (P0 prod guard bug)** | P0 |
| 5 | **AI Liveness / Anti-Spoofing (PAD)** | None | None | Runtime `livenessPassed` is heuristic/hardcoded `true`. Python `/v1/liveness` intentionally returns **HTTP 503 `LIVENESS_MODEL_NOT_CONFIGURED`** (`liveness.py:34-58`) pending commercial ISO 30107-3 PAD vendor (`FIX-035`) | **F7 – Missing Capability (Externally Blocked)** | P0 |
| 6 | **Backend Integration & API Flow** | Split across `/me/smart-attendance/punch`, `/me/attendance/punch`, and standalone `/attendance-verification/*` pre-checks (pre-check results are never attached to punch!) | Wired to `/me/smart-attendance/*`, `/hr/smart-attendance/*`, `/me/privacy/biometric-consent` | All routes mounted (`server/src/index.ts:965-966,1148`), but pre-check endpoints are decoupled from punch enforcement | **F4 – API Connected but Incomplete** | P1 |
| 7 | **Attendance Verification & Record Creation** | Ignores `verificationStatus === "flagged"` & `syncedToCoreAttendance === false` (`smart-punch-panel.tsx:439-461`) -> marks user Checked In anyway! | Shows punch status | **Unenrolled users auto-verify!** Core `AttendanceService.recordPunch` errors swallowed in `try/catch` (`smart-attendance.routes.ts:123-141`) while still returning HTTP 201 `verified`! | **F5 – Broken Functionality** | P0 |
| 8 | **Duplicate / Selfie Reuse Prevention** | None | None | **Zero pHash / SHA-256 denylist / nonce.** Exact replay **rewarded with 98.4% matched + `livenessPassed: true` in production** (`smart-attendance-engine.service.ts:158-164`). Raw base64 saved in Postgres `TEXT` (`slice(0,150000)` -> corrupts >112 KB images) | **F5 – Broken / F7 – Missing** | P0 |
| 9 | **Image Quality Checks (Blur, Brightness, Occlusion)** | None | None | None in Node runtime; unwired Python `image_validation.py:30-99` checks magic bytes, byte cap, min/max resolution, and YuNet score >= 0.75 (no blur/brightness/occlusion) | **F7 – Mobile-Specific & Backend Capability Missing** | P1 |
| 10 | **Processing Status, Retry & DPDP Consent** | Synthetic progress bar (`0.32 -> 0.78`), Dynamic Island pill, Retake/Clear. **ZERO DPDP biometric consent UI or API (`hrms-api.ts` never calls `/v1/me/privacy/biometric-consent`) -> Enroll ALWAYS hits 403!** | Full `DpdpBiometricConsentModal` + non-biometric fallback + one-tap withdraw (`me/attendance/smart/page.tsx:318-403`) | Enforces `403 BIOMETRIC_CONSENT_REQUIRED` on ESS enroll, **but HR enroll (`routes:490`) & `executeSmartPunch` skip consent check**, and withdrawal (`biometric-consent.service.ts:465-473`) sets `status: "revoked"` without erasing `enrolledPhotoUrl` / `faceSignatureHash`! | **F5 – Broken on Mobile (`F6` Missing DPDP Modal)** | P0 |
| 11 | **Audit Logs & HR Review Queue (Web <-> Mobile Sync)** | **No Mobile HR Smart Attendance Review Queue or Kiosk management** (`HrAttendancePanel` has 0 `/api/hr/smart-attendance/*` calls) | Full KPIs, `SmartAttendanceGeoMap`, Flagged Queue Approve/Reject, Kiosks CRUD — **but never renders `selfiePhotoUrl` vs `enrolledPhotoUrl` side-by-side** (HR reviews blind!) | `biometric-consent.service.ts:360,476` logs DPDP audit events, **but `smart-attendance.routes.ts` has ZERO `AuditService` calls** on enrollment, punches, kiosks, or HR reviews! | **F6 – Missing on Mobile / F4 Incomplete on Web & Backend** | P1 |

---

## 3. Exact Line-by-Line Forensic Evidence

### 3.1 Mobile Camera, Gallery Bypass & Attendance Tab Phantom Selfie
- **Unused `CameraView` (`mobile-app/package.json:20`, `services/permissions.ts:4`, `app/permissions.tsx:11`):** `expo-camera` (`~58.0.15`) is imported exclusively for permission queries. Zero `<CameraView>` components exist anywhere in `mobile-app/`.
- **Gallery Spoof Button (`mobile-app/components/ess/smart-punch-panel.tsx:338-360,965-972`):** Renders `"Gallery"` (`testID="smart-punch-upload-photo-btn"`) calling `ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.55 })`.
- **Attendance Tab Phantom Selfie (`mobile-app/app/(tabs)/attendance/index.tsx:55,354-371`):** Selecting the `"Selfie AI"` mode pill (`key: 'selfie_smart'`) on the primary Attendance tab and pressing Check In calls `hrmsApi.punchAttendance({ punchType, captureMode: 'selfie_mobile', latitude, longitude })` **without opening a camera or sending `selfiePhotoUrl`**. Server flags the punch (`livenessPassed: false`) and does NOT write to `Attendance`, yet line `366` sets `shiftState.checkedIn = true` and plays success haptics!
- **Pre-Check Disconnect (`smart-punch-panel.tsx:80-137`):** Standalone Geo/IP/QR validation buttons check `/api/v1/attendance-verification/*` and render local feedback text, but never attach the verification token/result to `POST /api/v1/me/smart-attendance/punch`.

### 3.2 Backend SHA-256 Stub, Production Fail-Closed Bypass & Unwired Python Microservice
- **Prisma Schema Missing Vector Column (`server/prisma/schema.prisma:8850-8867`):** `EmployeeFaceProfile` contains `enrolledPhotoUrl (@db.Text)`, `faceSignatureHash (VarChar 128)`, `provider`, `status`, `enrolledBy`, `enrolledAt` — **no embedding vector / encrypted template column**.
- **Critical Production Bypass (`server/src/services/smart-attendance-engine.service.ts:120-222`):**
  - Line `158`: `SHA-256(live) === enrolledSignature` -> returns **`98.4% matched, livenessPassed: true` BEFORE checking `NODE_ENV === "production"`** (exact selfie replay succeeds in production!).
  - Lines `175-187`: Prefix match before `|` or `face-kiosk:<employeeCode|employeeId>` -> **`93.6% matched, livenessPassed: true` BEFORE checking `NODE_ENV === "production"`**.
  - Line `196`: `if (provider === "sandbox_face_v1" && process.env.NODE_ENV === "production")` fails closed ONLY if `FACE_MATCH_PROVIDER` stays `"sandbox_face_v1"`. Setting `FACE_MATCH_PROVIDER=self_hosted_yunet_sface` while `smart-attendance.routes.ts` still calls `compareFaceSignatures` skips line `196` and falls into lines `204-211`, **auto-approving any base64 image at `88.0%–96.5%` in production!**
- **Unwired Real ML Code (`server/src/services/smart-attendance/face-provider.interface.ts:1-295`, `services/face-recognition/app/{detector,embedder,liveness}.py`):**
  - Real OpenCV YuNet (`detector.py`) + 128-d SFace (`embedder.py`) + HTTP client (`HttpSelfHostedFaceProvider`) exist in repo, but are **referenced ONLY in unit tests** (`final-readiness-qa.test.ts`, `final-blockers-closure.test.ts`).
  - Env-var drift: `face-provider.interface.ts:196-197` reads `FACE_MATCH_PROVIDER === "self_hosted_yunet_sface"` + `FACE_SERVICE_URL`, while `biometric-consent.service.ts:73-74` checks `FACE_MATCH_PROVIDER === "self_hosted_http"` + `FACE_RECOGNITION_SERVICE_URL`.
  - Liveness (`liveness.py:34-58`) is intentionally fail-closed (`HTTP 503 LIVENESS_MODEL_NOT_CONFIGURED`) as documented in `docs/runbooks/FIX-035_PAD_CALIBRATION_AND_DPDP_READINESS.md:7-28,104-109` pending commercial ISO/IEC 30107-3 PAD vendor approval (FaceTec / AWS Rekognition Face Liveness / Azure Face Liveness / iProov) and 100–200 volunteer calibration.

### 3.3 DPDP Biometric Compliance & Attendance Integrity Defects
- **Mobile 403 Deadlock (`smart-attendance.routes.ts:590-597` vs. `mobile-app/services/hrms-api.ts`):** Backend rejects `/me/smart-attendance/enroll-face` with `403 BIOMETRIC_CONSENT_REQUIRED` unless DPDP consent is granted, but Mobile has **zero UI and zero API calls** to `GET/POST /api/v1/me/privacy/biometric-consent` or `/withdraw` (unlike Web `dpdp-biometric-consent-modal.tsx`).
- **HR Enrollment Bypasses Consent & Stores Fake Token (`CMS/src/app/(workspace)/hr/attendance/smart/page.tsx:134-141`, `smart-attendance.routes.ts:490`):** Sends `selfiePhotoUrl: "face-baseline:${enrollEmpId}|enrolled"` with no DPDP consent check and no `assertValidBiometricToken`.
- **Swallowed Core `Attendance` Failure (`smart-attendance.routes.ts:123-141`):** Catches `AttendanceService.recordPunch` errors silently, stores `attendanceId: null`, and still returns HTTP `201` with `verificationStatus: "verified"`.
- **Incomplete Cryptographic Erasure (`biometric-consent.service.ts:465-473`):** Consent withdrawal sets `status = "revoked"` on `EmployeeFaceProfile` but leaves `enrolledPhotoUrl` and `faceSignatureHash` intact in PostgreSQL.
- **Zero Audit Trail (`smart-attendance.routes.ts`):** Zero `AuditService.logMutation` calls across face enrollment, smart punch, kiosk CRUD, and HR flagged-punch approvals/rejections.
