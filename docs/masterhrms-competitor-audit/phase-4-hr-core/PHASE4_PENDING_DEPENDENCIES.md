# Phase 4 — Pending External & Database Approval Dependencies

**Status:** Preserved honestly from Phases 1–3. Zero production DDL, zero schema changes, zero `.env` edits, zero production deployments, and zero paid vendor activations are performed in Phase 4.

| Gate ID | Upstream Ref | Affected HR Modules | Severity | Status | Owner | Exact Remaining Prerequisite |
|---|---|---|---|---|---|---|
| `P4-DEP-001` | P2-SA12-003 / REM-04 | HR-09 | P0 | `EXTERNAL_DEPENDENCY` | Project Owner | Verified off-site R2 + isolated restore; 4 owner actions pending |
| `P4-DEP-002` | P1-AUDIT-005 & Target 1 migrations | HR-01 / HR-07 | P1 | `DB_APPROVAL_PENDING` | Project Owner / DBA | App-layer append-only verified; zero production DDL executed in Phase 4 |
| `P4-DEP-003` | FIX-068 / FIX-017 | HR-01 / HR-09 | P1 | `EXTERNAL_DEPENDENCY` | Project Owner / DevOps | Bounded in-process fallback active; dual-key PII code ready |
| `P4-DEP-004` | P2-SA11-006 | HR-09 | P2 | `EXTERNAL_DEPENDENCY` | Project Owner / Mobile Ops | Web Push & backend push endpoints verified; EAS project binding required |
| `P4-DEP-005` | FIX-051 / FIX-049 / FIX-035 | HR-02 / HR-06 | P2 | `EXTERNAL_DEPENDENCY` | Project Owner | All fail closed cleanly until external packages/credentials are approved |

## Governance Rules Enforced During Phase 4

1. **Zero Production DDL:** `server/prisma/schema.prisma` and `server/prisma/migrations/**` remain completely untouched. All Phase 4 fixes operate safely within the existing verified database schema.
2. **Fail-Closed Vendor Boundaries:** Commercial PAD liveness (`FIX-035`), CCA Aadhaar eSign (`FIX-049`), and live SAML XMLDSig ACS (`FIX-051`) remain fail-closed unless explicitly approved and provisioned.
3. **Zero Unapproved Environment / Secret Mutations:** `.env`, `server/.env`, `CMS/.env*`, and `mobile-app/.env` remain untouched.
