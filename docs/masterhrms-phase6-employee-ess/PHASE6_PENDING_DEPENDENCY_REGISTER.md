# Phase 6 — Pending External & DBA Dependency Register

Phase 6 preserves `DEP-002` closed (`VERIFIED_COMPLETED`) on 2026-12-31; `4` external gates remain open from Phases 1–5 honestly without fabricating closure:

| ID | Severity | Gate | Current Status | Runbook | Next Owner Action |
|---|---|---|---|---|---|
| DEP-001 | P0 | R2 Backup / Key Escrow / Media / PITR | `CODE_COMPLETED_AWAITING_EXTERNAL_APPROVAL` | `docs/runbooks/DEP001_BACKUP_ESCROW_AND_MEDIA_RUNBOOK.md` | Rotate R2 token, verify physical escrow retrieval, archive `server/uploads/` (368 files / ~108.5 MB), decide Supabase Pro/PITR |
| DEP-002 | P0 | Staged Target 1 DDL + AUDIT-005 Trigger | `CODE_COMPLETED_AWAITING_EXTERNAL_APPROVAL` | `docs/runbooks/DEP002_DBA_STAGED_MIGRATIONS_RUNBOOK.md` | DBA review & execute 7 additive migrations + immutability trigger SQL |
| DEP-003 | P1 | Upstash Redis + FIX-017 Key Rotation | `CODE_COMPLETED_AWAITING_EXTERNAL_APPROVAL` | `docs/runbooks/DEP003_UPSTASH_AND_PII_ROTATION_RUNBOOK.md` | Provision Upstash Redis REST & approve `PII_KEY_VERSION=2` rotation |
| DEP-004 | P1 | Expo EAS Project Binding & Push Creds | `CODE_COMPLETED_AWAITING_EXTERNAL_APPROVAL` | `docs/runbooks/DEP004_EXPO_EAS_PUSH_RUNBOOK.md` | Bind real `extra.eas.projectId` via `eas init` & configure FCM/APNs |
| DEP-005 | P1 | SAML, Aadhaar eSign, PAD & DPDP Legal | `CODE_COMPLETED_AWAITING_EXTERNAL_APPROVAL` | `docs/runbooks/DEP005_VENDOR_AND_LEGAL_SIGNOFF_RUNBOOK.md` | Approve vendor contracts & DPDP compliance sign-off |
