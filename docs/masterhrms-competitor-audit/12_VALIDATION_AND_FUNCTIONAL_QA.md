# 12 — VALIDATION & FUNCTIONAL QA AUDIT (PHASE 8)

> **Cross-Reference:** Comprehensive field-level validation test matrix is exported in `VALIDATION_TEST_MATRIX.csv`.

---

## 2. Phase 8 – Validation & Functional QA Audit

### 2.1 Input Validation Matrix

| Field / Rule | Frontend (`CMS/src`) | Backend (`server/src`) | Gap / Verdict |
| :--- | :--- | :--- | :--- |
| Required / Zod Middleware | Manual step checks | `validateBody` (`validate.middleware.ts:29`) used on **only 3 routes**: `PUT /api/employees/:id`, `POST /api/hr/employees`, `PUT /api/hr/employees/:id`. `validateParams`/`validateQuery` have **0 usages**. | **[P1]** Near-zero Zod adoption; `createEmployeeSchema` (`employee.schema.ts:175`) uses `.passthrough()` |
| Age / DOB Restriction | `new/page.tsx:504-506`: **`ageYears < 14`** | `employee.schema.ts:52-60,128`: **`isAtLeast18YearsOld`** | **[P1]** Direct conflict! Ages 14–17 pass all UI steps then fail HTTP 400 on final submit |
| Indian Aadhaar | `new/page.tsx:540`: `/^\d{12}$/` | `employee.schema.ts:7`: `/^(?:\d{12}\|\d{4}[ -]\d{4}[ -]\d{4})$/` | **[P1]** Accepts `0`/`1` prefix & lacks UIDAI Verhoeff checksum |
| Indian PAN / IFSC / PIN | Regex checked on `/hr/employees/new` only | Checked in `employee.schema.ts`; **skipped** in `POST /api/employees/bulk-import` (`employees.routes.ts:1221-1315`) and Quick Hire | **[P1]** Bulk import accepts invalid PAN/Aadhaar/IFSC/PIN/DOB |
| Bank Account Number | `new/page.tsx:547`: `/^\d{9,18}$/` | `employee.schema.ts:149`: arbitrary 50-char string | **[P2]** Backend accepts non-numeric strings |
| Salary Bounds | Non-negative check | `employee.schema.ts:125`: `num >= 0`, **no upper ceiling** | **[P2]** Values `≥10^10` overflow `Decimal(12,2)` (`schema.prisma:Employee.salary`) |
| File Upload Validation | Client MIME hints | `file-validator.ts:19-248` (`validateFileBuffer` 10MB PDF/PNG/JPEG; `validateWorkspaceUploadBuffer` 25MB broad allowlist): checks magic bytes, blocks PE/ELF/Mach-O, `#!/`, `<?php`, `<script`, `<html`, `<svg`, path traversal | **STRONG** (minor note: `media.routes.ts:9` multer limit is `30 MB`, slightly above validator's `25 MB` default) |

### 2.2 Interaction, CRUD, Atomicity & Reliability QA

- **[P1] Pagination Adoption Gap:** Only `72` helper usages (`server/src/lib/pagination.ts`) vs `1,145` `.findMany(` calls across `server/src/routes`. Unbounded reads found in `GET /api/v1/hr/attendance/regularizations` (`hr-attendance.routes.ts:1698`), `shifts/swaps` (`L2251`), `timesheets` (`L2305`), and `GET /api/employees` when `page`/`limit` are omitted (`employees.routes.ts:241`).
- **[P2] Soft Delete vs Hard Delete Inconsistency:** `DELETE /api/employees/:id` (`employees.routes.ts:740-820`) safely executes a transactional soft delete (`status: "terminated", userId: null`, releases assets, cancels pending leaves, revokes `DeviceSession`s, logs `EMPLOYEE_ARCHIVED`). However, `DELETE` on departments (`employees.routes.ts:950`), attendance policies (`hr-attendance.routes.ts:1680`), and shifts (`L2169`) executes hard `.delete()`.
- **[P3] Media Upload Size Cap Mismatch:** `media.routes.ts:9` sets multer `fileSize: 30 * 1024 * 1024` (30 MB) while `validateWorkspaceUploadBuffer` defaults to 25 MB, causing unnecessary memory buffering before rejection.
- **Verified Strong QA Controls:**
  - **Transactions (`$transaction`):** Verified on critical multi-table flows — Employee update/password/account toggle (`employee.service.ts:1770,2083,2250`), Leave apply/approve/reject/cancel & encashment (`leave.service.ts:1835,2049,2325,2662,2795`), Payroll runs/batches/orchestration (`hr-payroll.routes.ts` 10 txns, `payroll-orchestrator.service.ts:1029,1846`, `paydesk-payroll.service.ts:3909,4901`), and Candidate conversion (`recruitment.routes.ts:723`, `recruitment.service.ts:339,680`).
  - **Idempotency:** Server-side PostgreSQL-backed `enforceIdempotency` (`idempotency.middleware.ts:10`, mounted at `index.ts:822-842`) **AND** client-side automatic UUID `Idempotency-Key` header generation verified in `CMS/src/lib/api.ts:299-302,377-385` (`IDEMPOTENT_MUTATION_PATTERN` covers payroll, bank disbursement, billing, payments, addons checkout, leave, bulk import/quick-hire, asset assign, invoices).
  - **Error Sanitization:** `apiErrorSanitizerMiddleware` (`sanitize-error.ts:201`, `index.ts:525`) globally scrubs Prisma codes, SQL fragments, stack frames, and OS file paths from 4xx/5xx responses.

---
