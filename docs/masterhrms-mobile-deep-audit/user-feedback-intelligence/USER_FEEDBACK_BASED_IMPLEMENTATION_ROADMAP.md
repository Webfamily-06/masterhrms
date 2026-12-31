# Phase 9 — User Feedback-Based Implementation Roadmap

- **Research Date:** December 30, 2026
- **Baseline Cross-Reference:** MasterHRMS Mobile Deep Audit (`c91248da`, 60 existing tracked gaps `GAP-M001..GAP-M060`).
- **Governance:** **RESEARCH & PLANNING PHASE ONLY — ZERO source code modified.** This roadmap supplements and plugs cleanly into [MOBILE_IMPLEMENTATION_PRIORITY_ROADMAP.md](../MOBILE_IMPLEMENTATION_PRIORITY_ROADMAP.md) **without duplicating** any existing `GAP-M001..GAP-M060` entries.

---

## 1. User Feedback Prioritization Framework

Every market-intelligence opportunity was scored across 7 criteria:
1. **Complaint Frequency** (number of competitors affected out of 20)
2. **Severity** (payroll deduction, login lockout, data loss, privacy/compliance risk, store rejection)
3. **Independent Source Verification** (Play Store, App Store, Reddit/Quora, G2/Capterra/Gartner/Trustpilot/SoftwareSuggest, Release Notes)
4. **Relevance to MasterHRMS Indian + Global Customers**
5. **Verified MasterHRMS Implementation Gap** (cross-checked against `MOBILE_GAP_REGISTER.csv`)
6. **Technical Complexity**
7. **Execution Dependencies**

### Priority Tiers
- **P0 (Critical Security, Privacy, Data Integrity or Store-Blocking):** Must execute in **Wave 0–1** (boosts urgency on existing P0 gaps + establishes privacy governance guard).
- **P1 (Repeated Industry-Wide Workflow Failures Driving 1-Star Reviews):** 5 net-new items (`UF-001` through `UF-005`) mapped into **Waves 0, 1, and 2**.
- **P2 (High-ROI Frequently Requested & 2025–2026 Market-Standard Capabilities):** 6 net-new items (`UF-006` through `UF-011`) mapped into **Waves 3 and 4**.
- **P3 (Craft, Retention & Resilience Refinements):** 1 net-new item (`UF-012`) mapped into **Wave 4**.

---

## 2. Existing Audit Gaps Validated & Priority-Reinforced by Market Intelligence (Zero Duplication)

These existing gaps in [MOBILE_GAP_REGISTER.csv](../MOBILE_GAP_REGISTER.csv) are **directly validated** as the exact defects generating the highest 1-star review volume across competing HRMS apps — they are **not duplicated** as new IDs, and their Wave 0–2 sequencing is strongly reaffirmed:

| Market-Validated Pain Cluster | Competitors Hit (of 20) | Already Tracked MasterHRMS Gap IDs | Why Market Intelligence Reinforces Immediate Fix |
|---|---|---|---|
| **SSO / OAuth / Biometric Login Traps** | 14 / 20 | `GAP-M020` | #1 global 1-star mobile HRMS complaint across Workday, SAP, Oracle, Dayforce, Rippling, Keka |
| **Offline Attendance Sync Data Loss** | 7 / 20 | `GAP-M005` | Fixing MasterHRMS's silent Setting-JSON sink immediately beats Zoho People, Workday & Rippling |
| **Unclosable Alerts, Missed Pushes & Broken Deep Links** | 10 / 20 | `GAP-M001..M004`, `GAP-M022..M024`, `GAP-M030`, `GAP-M042` | SAP SuccessFactors & Workday get hammered for broken deep links and missing approval alerts |
| **Selfie AI Reliability, Anti-Spoofing & DPDP Consent** | 6 / 20 | `GAP-M008`, `GAP-M009`, `GAP-M010` | Indoor lighting/camera bugs & personal-device biometric anxiety dominate India Play Store reviews |
| **Native Field Maps, Mock-GPS & Background Tracking** | 10 / 20 | `GAP-M006`, `GAP-M007`, `GAP-M025`, `GAP-M026` | Field workforce accuracy vs battery/privacy trust is the #1 Indian frontline battleground |
| **Android vs. iOS Crash Parity & Store Compliance** | 11 / 20 | `GAP-M017`, `GAP-M018`, `GAP-M021`, `GAP-M043`, `GAP-M044` | Prevents SAP SuccessFactors' ~2.7 Android vs ~4.7 iOS catastrophe and Apple 2.5.4/3.1.1 rejection |
| **Enterprise Chat Reliability & Location Sharing** | 2+ / 20 | `GAP-M027`, `GAP-M028`, `GAP-M029`, `GAP-M050` | Avoids PeopleStrong *Zippi* send/freeze bugs and eliminates chaotic WhatsApp shadow-IT |
| **Manager Lockout, Shift Swaps, Payroll & EWA Transparency** | 9 / 20 | `GAP-M031..M034`, `GAP-M047`, `GAP-M056` | Captures HROne/greytHR/Dayforce loyalty while avoiding Wallet confusion & manual receipt entry |
| **Dark Mode & Accessibility** | 9 / 20 | `GAP-M058` | Avoids UKG Pro's notorious "no Dark Mode" frontline backlash |

---

## 3. Net-New User-Feedback Opportunities (`UF-001` through `UF-012`)

These **12 net-new improvements** were discovered specifically through Phase 9 user-feedback intelligence and are **not covered** by `GAP-M001..GAP-M060`:

| ID | Priority | Target Wave | Feature / Improvement | Market Evidence (Sources & Competitors) | Dependencies |
|---|---|---|---|---|---|
| **`UF-001`** | **P1** | **Wave 0** | **Login Hygiene & Recovery Suite:** Auto-trim whitespace on email/phone/tenant inputs, SMS OTP auto-fill (`oneTimeCode` / SMS Retriever), device clock-skew check against server `Date` header, and 1-tap "Reset Session & Retry" diagnostic drawer | greytHR Visage v2.0.5 whitespace hotfix & Auto Date/Time docs; Keka OTP auto-fill; Workday/SAP/Oracle/Dayforce uninstall-to-recover Reddit loops (5 sources) | Co-delivered with `GAP-M020` |
| **`UF-002`** | **P1** | **Wave 1** | **Fair Geofencing UX & 1-Tap GPS Exception:** Display live GPS accuracy radius (`±Xm`), support configurable server-validated indoor accuracy tolerance buffer, and offer 1-tap "Submit Exception with GPS Proof" fallback when indoor drift occurs | #1 Indian employee complaint across Keka, greytHR, Zoho People, factoHR, Rippling, BambooHR, Dayforce (5 sources) | Builds on `GAP-M007` & `GAP-M026` |
| **`UF-003`** | **P1** | **Wave 2** | **Privacy-First Shift-Scoped GPS Guarantee & Battery Governance:** Default to `WhenInUse` point-in-time GPS for non-field staff; scope background telemetry strictly to active field-shift windows with visible `"Tracking Active — Stops Automatically at Punch-Out"` badge, adaptive motion-aware polling & Privacy Permissions screen | High-emotion `r/IndianWorkplace` & `r/developersIndia` BYOD backlash + Android battery drain reviews across Keka, Darwinbox, greytHR, HROne, Pocket HRMS (4 sources) | Co-delivered with `GAP-M025` & `GAP-M009` |
| **`UF-004`** | **P1** | **Wave 2** | **Missed-Swipe Prevention & 1-Tap Check-In:** Configurable local pre-shift / end-of-shift punch reminder notifications + iOS/Android Home-Screen Quick-Punch Widget + App-Icon long-press quick actions | Employees building DIY Python/GitHub bots for greytHR/Keka to avoid missed-swipe LOP; UKG Pro multi-tap complaints; Keka shortcuts & Zoho widgets praised (4 sources) | Builds on `GAP-M035` + native prebuild |
| **`UF-005`** | **P1** | **Wave 0/1** | **Peak-Hour Idempotent Punch & Network-Switch Resilience:** Enforce client `clientRequestId` idempotency, bounded `10s` punch timeout with automatic offline-queue handoff (zero infinite spinner), visible pending-sync receipt badge, and automatic React Query/HTTP recovery on Wi-Fi↔cellular switches | Morning 9–10 AM punch timeouts across Keka, Darwinbox, HROne, ZingHR, factoHR; Zoho People mobile-data infinite loading loops (5 sources) | Co-delivered with `GAP-M005` & `GAP-M030` |
| **`UF-006`** | **P2** | **Wave 3** | **In-App Authenticated PDF/Document Viewer & Biometric Salary Blur:** View payslips, Form 16, letters & HR policies cleanly in-app (no forced local storage download) with 1-tap share/export and optional Face ID / Biometric privacy mask on pay cards | Pocket HRMS force-download complaints; Personio/BambooHR missing mobile doc auditability; greytHR/Keka/factoHR payslip loyalty (4 sources) | Builds on `GAP-M012`, `GAP-M034`, `GAP-M045`, `GAP-M057` |
| **`UF-007`** | **P2** | **Wave 3** | **Actionable Push Notifications & Multi-Select Bulk Manager Inbox:** Clear leaves, regularizations, expenses & shift swaps in <3 taps via bulk-select inbox and native notification Approve/Reject actions (biometric-gated for finance) | HROne "Super Inbox" praise; UKG Pro 2025–2026 actionable push rollout; Darwinbox/Oracle approval click-fatigue complaints (4 sources) | Builds on `GAP-M032` & `GAP-M042` |
| **`UF-008`** | **P2** | **Wave 3** | **RBAC-Scoped Conversational HR Assistant:** Natural-language mobile drawer for company policy Q&A (with citations), leave balance lookups, payslip summaries & confirmation-gated request creation | 11 of 20 competitors shipped 2025–2026 mobile AI assistants (Super Agent, Zia, OneAI, smHRty, Jinie, Joule, Bryte, Ask BambooHR, Zim AI) (5 sources) | Wires existing `wave3-talent-ewa-ai.routes.ts` |
| **`UF-009`** | **P2** | **Wave 3** | **Conflict-Transparent Shift Calendar & Upfront Swap Eligibility:** Display exact rule explanations before shift-swap submission (e.g., overtime cap, rest period, inactive approver) and clean overnight/multi-segment weekly shift cards | UKG Pro & Dayforce Reddit threads calling shift swaps "a war"; Dayforce `2026.1.0` overnight shift calendar patch (3 sources) | Co-delivered with `GAP-M031` |
| **`UF-010`** | **P2** | **Wave 4** | **Vernacular Multi-Language Mobile UI & Screen-Reader Parity:** Live language toggle (English, Hindi, Tamil, Telugu, Kannada — extensible) backed by existing vernacular routes + complete VoiceOver/TalkBack `accessibilityLabel`/`accessibilityRole` audit | Keka (6 languages), ZingHR (26 languages), HROne (multilingual), greytHR (Bahasa + TalkBack payslip widgets), BambooHR (Spanish/French late-2026) (4 sources) | Connects existing `wave3-vernacular-integrations-plant.routes.ts` + `GAP-M058` |
| **`UF-011`** | **P2** | **Wave 3** | **Graceful Notice-Period (LWD) & Read-Only Post-Exit Alumni Document Mode:** Preserve read-only mobile access through Last Working Day and post-exit `/alumni` mode for final payslips, Form 16, and relieving letters | greytHR 2025–2026 Future LWD Access & Zoho People 2025–2026 Alumni Portal addressing premature offboarding lockouts (3 sources) | Builds on `GAP-M037` & existing `/alumni` route |
| **`UF-012`** | **P3** | **Wave 4** | **Mid-Form Draft Auto-Save, Digital Employee ID Card & Upload Guardrails:** Local AsyncStorage draft persistence for leave/expense/timesheet forms, upgraded Digital ID Card (`sheets/qr-badge.tsx`), pre-upload file-size limits, and transparent non-admin helpdesk/bug routing | Workday mid-form crash data loss; Keka 2025–2026 Digital ID Card praise; Personio `2026.42.0+` upload caps & in-app feedback; Rippling non-admin support dead-ends (4 sources) | Builds on `GAP-M017`, `GAP-M018`, `GAP-M054`, `GAP-M058` |

---

## 4. Explicit Scope Guardrails (Requests Evaluated & Intentionally Rejected / Deferred)
1. **Stealth 24×7 Off-Hours GPS Surveillance (`REQ-018`):** **REJECTED.** Violates Apple/Google store review guidelines, Indian DPDP Act data-minimization principles, and causes severe 1-star employee revolts.
2. **Complex DAG Payroll Formulas / Statutory ECR-24Q / SAML XML Authoring on Mobile (`REQ-017`):** **DEFERRED TO WEB (`GAP-M059`, `GAP-M060`).** Competitor reviews consistently show cramming heavy administrative authoring onto phones causes click-fatigue and bugs; keep clean mobile approvals + Web handoff.
