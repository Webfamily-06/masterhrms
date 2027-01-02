# MasterHRMS Phase 7 — Pending Dependency Register

| Gate ID | Status | Scope | Owner |
|---|---|---|---|
| `DEP-002` | **CLOSED — VERIFIED_COMPLETED** | Phase 0–6 Supabase migrations (7 Target 1 scopes verified applied) & `AUDIT-005` immutability trigger | DBA / Platform |
| `DEP-001` | **OPEN (External)** | R2 token rotation, physical key escrow retrieval, `server/uploads/` archive (~108.5 MB), Supabase Pro/PITR decision | Infra / Owner |
| `DEP-003` | **OPEN (External)** | Upstash Redis REST provisioning & `FIX-017` `PII_KEY_VERSION=2` rotation | Infra / Security |
| `DEP-004` | **OPEN (External)** | Real Expo EAS `extra.eas.projectId` (`eas init`) & FCM/APNs credentials | Mobile / Release |
| `DEP-005` | **OPEN (External)** | `@node-saml/node-saml`, CCA Aadhaar eSign ESP, ISO 30107-3 PAD provider, DPDP legal sign-off | Legal / Procurement |
