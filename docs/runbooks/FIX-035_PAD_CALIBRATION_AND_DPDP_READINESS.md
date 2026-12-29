# FIX-035 — PAD Provider Evaluation, Threshold Calibration & DPDP Privacy Readiness

> **Status:** Local Security & Readiness Preparation Only — **DO NOT enable production face matching, purchase paid providers, or process real employee biometrics without separate explicit approval.**

---

## Phase 1 — Presentation Attack Detection (PAD) / Liveness Provider Evaluation

MasterHRMS keeps `/v1/liveness` **strictly fail-closed** (`HTTP 503`, `isLive: false`) until an independently validated PAD verifier is wired to `FACE_LIVENESS_SERVICE_URL`.

| Criteria | Silent-Face / `MiniFASNetV2` (Self-Hosted OSS) | AWS Rekognition Face Liveness | Azure AI Face Liveness | FaceTec (Server SDK) | iProov |
|---|---|---|---|---|---|
| **Commercial License** | **Apache-2.0** (code & weights; verify training dataset caveats) | AWS Customer Agreement (commercial SaaS) | Microsoft Online Services Terms (gated Responsible AI approval required) | Commercial Enterprise SDK License | Commercial Enterprise SaaS/Agreement |
| **ISO/IEC 30107-3 Evidence** | **None** (no iBeta L1/L2 certification) | **iBeta Level 1 & Level 2** (`0%` APCER reported on tested spoof species) | **iBeta Level 1 & Level 2** (`0%` penetration rate reported) | **iBeta Level 1 & Level 2** (`0%` attack success rate reported) | **iBeta Level 1 & Level 2** (`0%` attack success rate reported) |
| **Recurring Cost** | Infra only (no per-check fee) | Pay-as-you-go: **$0.0150/check** (first 500k/mo, US East baseline), $0.0125 (next 2.5M), $0.0100 (>3M) *(+ face compare/egress)* | **~$15.00 / 1,000 checks** (`~$0.0150/check`) + standard Face API tiers *(verify exact region rate card)* | **Quote required** (annual/tiered license; no external per-check cloud fee) | **Quote required** (volume-tiered + annual minimum) |
| **Hosting Requirements** | Self-hosted Docker (CPU/light GPU) | AWS Cloud API (short video stream via AWS Amplify/SDK) | Azure Cloud API (client Liveness SDK + backend session token) | **Self-hosted / On-prem** (customer VPC/bare-metal; no biometric egress to FaceTec) | Cloud-first (iSOC threat ops); on-prem/localized options negotiated for enterprise |
| **Data Processing & Privacy** | Images stay inside customer VPC | Ephemeral video streamed to selected AWS region *(verify India `ap-south-1` availability before approval)* | Processed in approved Azure region *(verify India region & retention)* | **All biometric data stays inside customer VPC** | Cloud-processed unless enterprise localized option negotiated |
| **Replay & Mask Resistance** | **Weak–Moderate** (RGB-only; degrades on high-DPI OLED replays, harsh light, 3D masks) | **Strong** (L1/L2 tested prints, screens, masks + active color flash session) | **Strong** (L1/L2 tested prints, 2D/3D masks, screen replays) | **Strong** (3D FaceMap from 2D camera, L1/L2 tested) | **Strong** (Dynamic Liveness / Flashmark + iSOC active threat response) |
| **Integration Compatibility** | Direct fit inside Python microservice, **but insufficient alone** | Requires client SDK session flow + backend adapter behind `LivenessVerifier` | Requires client SDK + Responsible AI onboarding + backend adapter | Requires FaceTec mobile/web SDK + self-hosted Server SDK behind `LivenessVerifier` | Requires iProov client SDK + backend adapter behind `LivenessVerifier` |

> **Cost & Regional Reminder:** Pricing above reflects verified public baselines as of research date (`2026-12-29`). Confirm exact India-region (`ap-south-1` / `Central India`) availability, taxes, and contract terms directly with the selected vendor before purchasing.

### Recommendation (Non-Binding, Requires Approval)
1. **Strict data residency / high volume:** Request quotes for **FaceTec Server SDK** (true self-hosted inside MasterHRMS VPC).
2. **Fastest time-to-production (pay-as-you-go):** Pilot **AWS Rekognition Face Liveness** (subject to confirming India-region processing, DPDP Data Processor DPA, and budget cap per tenant).
3. **Never ship** `MiniFASNetV2` or blink/head-turn alone as a sole anti-spoof gate for payroll-linked attendance.

---

## Phase 2 — Face Matching Threshold Calibration Methodology

> **Important Honesty Note:** The earlier 2-person public-domain NASA portrait test (`same: 80.1% / cos 0.6017`, `diff: 59.3% & 55.3% / cos 0.1862 & 0.1067`) **only proved pipeline mechanics**. It is **NOT** statistically valid evidence of production accuracy.

### Critical Scale Finding: Current `78.0%` vs OpenCV Zoo Default
MasterHRMS scales raw cosine similarity `c ∈ [-1, 1]` using `scorePct = ((c + 1) / 2) × 100`:

| Operating Point | Raw SFace Cosine | MasterHRMS Scaled `%` | Operational Meaning |
|---|---:|---:|---|
| OpenCV Zoo SFace LFW default | `0.363` | `68.15%` | Balanced LFW reference (`~99.4%` accuracy per OpenCV Zoo README) |
| **Current MasterHRMS default** | **`0.560`** | **`78.0%`** | **Significantly stricter** — prioritizes low FAR (blocks impostors), higher risk of FRR (rejecting real employees in tough light/pose) |
| Tight high-security band | `0.600–0.650` | `80.0%–82.5%` | Very low FAR; typically requires controlled lighting & enrollment photos |

**Production threshold is NOT modified automatically.**

### Consented Representative Calibration Protocol
1. **Cohort & Written Consent:** Enroll a minimum of **100–200 consented volunteers** spanning diverse skin tones, ages, genders, eyewear, facial hair, and headwear (representative of Indian enterprise workforce), with explicit calibration-only DPDP consent and scheduled deletion post-study.
2. **Capture Matrix (per participant):**
   - `1` enrollment photo (neutral indoor lighting, frontal pose)
   - Genuine probe matrix across **lighting** (indoor bright, dim, backlit), **pose** (frontal, ±15° yaw/pitch), **appearance** (glasses on/off, mild expression), and **device quality** (budget Android, flagship Android, iOS, office webcam/kiosk).
3. **Pair Generation:**
   - **Genuine pairs:** Every probe vs same person's enrollment (`N_genuine ≥ 1,000`)
   - **Impostor pairs:** Cross-person pairs across different identities (`N_impostor ≥ 10,000`, including same-gender / similar-age hard negatives)
4. **Metrics to Measure Across `raw ∈ [0.30, 0.75]` (step `0.01`):**
   - **FAR** (False Acceptance Rate) = `FP / (FP + TN)` *(target for payroll attendance: `≤ 0.1%` / `1 in 1,000` or stricter)*
   - **FRR** (False Rejection Rate) = `FN / (FN + TP)` *(target: `≤ 2–5%` depending on fallback UX)*
   - **TAR** (True Acceptance Rate) = `1 − FRR`
   - **EER** (Equal Error Rate where `FAR == FRR`) & **DET curve**
   - **Demographic parity check:** Compare FAR/FRR deltas across skin-tone, gender, and age bands; investigate any subgroup gap exceeding `2×`.
   - **Stability:** Bootstrap 95% confidence intervals (1,000 resamples) and verify stability across low-resolution/compressed probes.
5. **Sign-off Gate:** Only update `SIMILARITY_THRESHOLD_PCT` after HR + Security review the DET curve, approve the exact target FAR/FRR trade-off, and configure a non-biometric manual fallback for genuine rejects.

---

## Phase 3 — India DPDP Act 2023 & DPDP Rules 2025 Biometric Readiness

> **Disclaimer:** Technical readiness blueprint — **not legal advice**. Have qualified Indian privacy counsel verify exact rules in force on your deployment date.

### Verified Regulatory Rollout Timeline (DPDP Rules, 2025 — notified Nov 13, 2025)
- **Stage 1 (Nov 13, 2025 — in force):** Data Protection Board of India (DPBI) & foundational definitions.
- **Stage 2 (Nov 13, 2026 — in force):** Consent Manager framework (Rule 4).
- **Stage 3 (May 13, 2027 — upcoming full enforcement):** Core Data Fiduciary obligations — notice, consent, Rule 6 reasonable security safeguards, Rule 7 breach notification, Rule 8 retention/erasure, Data Principal rights. Statutory penalties up to **₹250 crore** for serious safeguard/breach failures.

### Required Technical & Operational Controls

1. **Purpose Limitation (Attendance Only):**
   - Process facial templates **solely** for employee attendance verification (explicitly prohibit surveillance, mood analysis, productivity scoring, or cross-tenant reuse).
2. **Employee Consent Workflow & Non-Biometric Alternative:**
   - Present a **plain-language, itemized notice** (English + applicable regional languages) specifying data collected (128-d embedding, NOT raw selfie storage unless explicitly required), purpose, retention window, recipient processors (e.g., PAD vendor if any), and Data Principal rights.
   - Capture **free, specific, informed, unambiguous opt-in consent** (`employee_biometric_consents` table: `tenant_id`, `employee_id`, `notice_version`, `language`, `consented_at`, `ip_hash`, `channel`, `status`).
   - Provide an **equivalent non-biometric attendance method** (PIN/RFID card, geo-fenced web check-in, or supervisor check-in) so employees can decline or withdraw consent without employment penalty.
3. **Consent Withdrawal Handling:**
   - Self-service toggle in `/me/profile` / Privacy Settings ("Withdraw Face Attendance Consent").
   - Withdrawal **immediately**: sets consent status `WITHDRAWN`, disables biometric check-in flag, **cryptographically erases** the employee's stored embedding vector, switches employee to fallback method, and logs an immutable audit event.
4. **Data Retention & Secure Deletion Policy:**
   - **Live check-in selfies:** Processed **strictly in memory**; **zero disk persistence** and zero image logging (`--no-access-log` enabled).
   - **Enrolled 128-d embeddings:** Retained **only while active AND consented**. Automatically purged within **24–72 hours** of consent withdrawal or employee exit/termination completion (purge proof logged without storing biometric data).
   - **Attendance result logs:** Retain only non-biometric outcome metadata (`matched`/`mismatch`, timestamp, provider version, `livenessPassed`) per statutory labour/payroll retention rules (never embeddings/images).
5. **Encryption & Key Management (aligned with `FIX-017`):**
   - Encrypt stored embedding vectors at rest with **AES-256-GCM** using a **dedicated** key (`BIOMETRIC_ENCRYPTION_KEY`, separate from `PII_ENCRYPTION_KEY` & `PII_BLIND_INDEX_KEY`) with key-version envelope tags (`enc:v1:k<N>:`).
   - Transmit strictly over **HTTPS/TLS 1.3 or internal mTLS**; never return raw embeddings to browser/mobile clients.
6. **Biometric Access Restrictions (Least Privilege):**
   - Only internal attendance backend service account may call `/v1/embed` & `/v1/liveness` via rotated internal API key / mTLS client cert.
   - HR/IT admins **cannot** view, download, or export raw biometric embeddings — only enrollment status (`enrolled: true/false`, `consentedAt`, `keyVersion`).
7. **Immutable Audit Trail:**
   - Record every enrollment, re-enrollment, verification outcome, consent grant/withdrawal, deletion event, admin override, and key rotation with `tenantId`, `employeeId`, `actorId`, `timestamp`, `action`, and `reason` (zero raw biometrics).
8. **Incident Response & Breach Notification (Rule 7 + CERT-In):**
   - Detect anomalous auth failures (`401` spikes), unexpected egress, or key exposure.
   - Immediately revoke `FACE_SERVICE_API_KEY` / rotate `BIOMETRIC_ENCRYPTION_KEY` and disable `FACE_MATCH_PROVIDER` (automatic fail-closed fallback to non-biometric check-in).
   - Preserve forensic logs (no raw biometrics), notify **DPBI** and **affected employees without undue delay** per Rule 7 requirements, and evaluate **CERT-In** mandatory reporting obligations (6-hour window for covered cyber incidents) with Legal/Security lead.

---

## Phase 5 — Production Enablement Checklist (Explicit Approval Gate)

- [ ] **PAD Blocker Cleared:** Approved ISO/IEC 30107-3 L1/L2 PAD provider integrated behind `FACE_LIVENESS_SERVICE_URL` and spoof-tested (printed photo, OLED replay, video replay).
- [ ] **Calibration Blocker Cleared:** Consented representative cohort study completed; FAR/FRR/TAR/EER & demographic parity signed off; threshold locked.
- [ ] **Privacy / DPDP Blocker Cleared:** Legal counsel reviewed notice/consent copy, non-biometric fallback live, encrypted template storage + withdrawal purge implemented, Rule 7 breach playbook rehearsed.
- [ ] **Infrastructure Blocker Cleared:** Deployed via private internal-only network with HTTPS/mTLS, secret manager injection, resource limits, monitoring alerts, and zero public port exposure (see [FIX-035_PRIVATE_DEPLOYMENT_RUNBOOK.md](FIX-035_PRIVATE_DEPLOYMENT_RUNBOOK.md)).
- [ ] **Executive Sign-Off:** Separate explicit approval recorded from Product, Security/DPO, HR, and Finance before setting `FACE_MATCH_PROVIDER=self_hosted_yunet_sface` in production.
