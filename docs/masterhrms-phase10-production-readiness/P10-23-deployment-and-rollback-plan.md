# Phase 10 — Deployment & Rollback Plan (Plan Only — Not Executed)

**Timestamp:** `2027-01-02T10:50:00+05:30`

1. **Pre-Deployment Gates:** Close `DEP-001` (backup/PITR/key escrow), `DEP-003` (Redis + PII key rotation approval), `DEP-004` (EAS `projectId` + FCM/APNs), and `DEP-005` (as required per tenant feature flag). Schedule P2 `npm audit` upgrades in a dedicated branch.
2. **Build Verification:** Run `npm run cms:build`, `server tsc --noEmit`, `mobile-app tsc --noEmit`, `prisma validate`, CMS Vitest (`42/42`), Mobile (`196/196`), and Server targeted/regression suites.
3. **Database Gate:** Verify latest encrypted R2 backup and checksums. **Do NOT rerun `DEP-002`.** Any future DDL requires explicit approval and reversible additive SQL.
4. **Deployment Sequence:** Backend API -> verify `/api/health` (`200`) & `/api/v1/auth/me` (`401`) & CORS negative (`403`) -> CMS/Web frontend -> verify `/login`, `/pricing`, `OfflineBanner`, authenticated smoke -> Mobile EAS build & physical Android/iOS smoke.
5. **Rollback Strategy:** Retain previous deployment artifact/tag for instant traffic cutback; keep schema changes additive/backward-compatible; never execute destructive rollbacks or `prisma migrate reset`.
