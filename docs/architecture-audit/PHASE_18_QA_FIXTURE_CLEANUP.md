# Phase 18.3 — QA Fixture Governance & Cleanup Report

**Date:** 2026-12-14  
**Database Audited:** `aws-0-ap-south-1.pooler.supabase.com:6543` (`server/.env`)

---

## 1. Inventoried QA-Only Records

Read-only inspection confirmed strict separation between QA fixtures created for Phases 14–15 and pre-existing customer/platform records:

- **QA Tenants (`2`):**
  - `qa-org-a` — *QA Org A Technologies* (`id: 2203466a-a92c-4b5f-aac9-7f8802248e3f`)
  - `qa-org-b` — *QA Org B Enterprises* (`id: e113202e-34bc-4cba-8a67-60c9f689d123`)
- **QA Accounts (`10`):**
  - `qa-superadmin@masterhrms.local`
  - `qa-owner@qaorga.local`
  - `qa-wsadmin@qaorga.local`
  - `qa-hradmin@qaorga.local`
  - `qa-hrmanager@qaorga.local`
  - `qa-deptmgr@qaorga.local`
  - `qa-employee@qaorga.local`
  - `qa-customer@qaorga.local`
  - `qa-vendor@qaorga.local`
  - `qa-orgb-owner@qaorgb.local`
- **Scoped Child Records Owned by QA Tenants/Users:**
  - `workspace_roles`: `8`
  - `user_role_assignments`: `9`
  - `user_permission_overrides`: `0`
  - `device_sessions`: `154`
  - `tenant_addons`: `6`
  - `employees`: `3` | `customers`: `1` | `suppliers`: `1`
- **Preserved Pre-Existing Records (Untouched):**
  - Non-QA Tenants: `5`
  - Non-QA Users: `701`

---

## 2. Reusable Cleanup Governance Script

Created `scripts/cleanup_qa_fixtures.cjs` with strict fail-safe scoping:
- Defaults to **read-only `--dry-run` mode** (`node scripts/cleanup_qa_fixtures.cjs`) and requires explicit `--confirm` flag to mutate records.
- Deletes inside a single Prisma transaction **only** records linked to exact QA tenant slugs (`qa-org-a`, `qa-org-b`) or exact QA emails (`qa-*@qaorga.local`, `qa-*@qaorgb.local`, `qa-superadmin@masterhrms.local`).
- **Retention Decision:** Retained QA fixtures in the local development database for reproducible Playwright regression runs (`tests/e2e/enterprise-nav-rbac-addons.spec.ts`). Before promoting this database snapshot or sharing with external staging/production, execute:
  ```powershell
  node scripts/cleanup_qa_fixtures.cjs            # Inspect dry-run counts
  node scripts/cleanup_qa_fixtures.cjs --confirm  # Remove only QA fixtures
  ```
