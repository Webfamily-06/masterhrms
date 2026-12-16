# MasterHRMS Unified Calendar — Multi-Tenant Isolation QA Report

**Audit Scope:** Tenant ID scoping, Prisma queries, `Setting`-based JSON blobs, public booking routing, cross-tenant ID guessing (`CAL-DEF-001`, `CAL-DEF-006`, `CAL-DEF-009`, `CAL-DEF-018`)

---

## 1. Tenant Isolation Architecture Review

| Surface | Tenant Scoping Mechanism | Findings | Risk Level |
|---|---|---|---|
| **Core Calendar (`/api/calendar/events`, `GET /:id`)** | `tenantId` resolved via middleware and filtered in Prisma `where` clauses | Cross-tenant `CalendarEvent` read/write protection passes P0 Vitest suite (`17/17`) | **PASS (Unit Verified)** |
| **Share Recipient Lookup (`CAL-DEF-009`)** | `recipientId` accepts `Employee.id` or `"all"` instead of canonical `User.id` (`calendar.routes.ts:1774-1788, 2267-2282, 3505-3519`) | Breaks same-tenant `User.id` access control & leaves unresolved share IDs (`"Former Member"`) | **HIGH** |
| **Todo Update & Delete (`CAL-DEF-001`)** | `TodoService.updateTaskStatus` scopes by `tenantId`, NOT `userId`/`employeeId` | Same-tenant horizontal IDOR across users (`PATCH /v1/{me,hr}/todo/items/status`); HR delete allows cross-user personal Todo deletion | **CRITICAL (Within-Tenant)** |
| **Bookings & Conferencing (`CAL-DEF-006`)** | Scoped per `tenantId` inside two `Setting` JSON blobs with in-memory `Map` lock `tenantLocks` | While `Setting` key includes tenant scope, concurrent serverless invocations do not share `Map` memory, risking intra-tenant lost updates & double bookings | **HIGH** |
| **Public Bookings Subscription Middleware (`CAL-DEF-018`)** | Global `requireActiveSubscription` (`index.ts:749`, `subscription.ts:7-20`) | Exempts `/api/public` & `/api/v1/public`, omitting `/api/calendar/public` (blocks logged-in expired-tenant visitors with `402`) | **MEDIUM** |
| **Eligible Recipients Email Match (`CAL-DEF-018`)** | `email: { in: emailsMissingEmp }` (`calendar.routes.ts:616-629`) | Case-sensitive Prisma `in` filter drops mixed-case tenant directory emails | **MEDIUM** |
| **ICS / CSV Exports (`CAL-DEF-002`)** | Tenant-filtered, but dumps all users' private Todos to tenant Admins & skips explicit `DENY` | Intra-tenant privacy boundary breach in exports | **CRITICAL** |

---

## 2. Live Multi-Tenant Database Verification Status

- `TEST_DATABASE_URL`: **UNSET**.
- `DATABASE_URL`: Points to remote Supabase (`aws-0-ap-south-1.pooler.supabase.com:6543`).
- Per read-only QA constraints, zero cross-tenant probe mutations were executed against the remote database. All tenant-isolation verification above is established from Stage A/B/C/P0 Vitest runs (`51/51` Calendar tests) and source code audit.
