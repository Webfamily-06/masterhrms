# Phase 10 — Platform Discovery Report

**Timestamp:** `2027-01-02T10:50:00+05:30`  
**Repository:** `c:\Users\TSV Global Solutions\Documents\hrms` (`HEAD=36daaafa`)

## Verified Monorepo Inventory
| Layer | Metric | Verified Count |
|---|---|---:|
| CMS / Web Frontend (`CMS/src/app`) | Next.js App Router Pages (`page.tsx`) | 711 |
| CMS / Web Frontend (`CMS/src/app`) | Layouts (`layout.tsx`) | 31 |
| CMS / Web Frontend (`CMS/src/app/api`) | Next.js API Route Handlers | 4 |
| CMS / Web Frontend (`CMS/src`) | Automated Test Files | 51 |
| Backend (`server/src/routes`) | Express Route Files | 188 |
| Backend (`server/src/routes`) | Route Handlers (`router.<method>`) | 3,616 |
| Backend (`server/src/index.ts`) | Mounted Middleware/Router Prefixes | 214 |
| Backend (`server/src/services`) | Service Modules | 344 |
| Backend (`server/src/cron`) | Cron Jobs | 11 |
| Backend (`server/src/tests`) | Test Files | 124 |
| Prisma (`server/prisma/schema.prisma`) | Models | 464 |
| Prisma (`server/prisma/schema.prisma`) | Enums | 9 |
| Prisma (`server/prisma/schema.prisma`) | `@@index` / `@@unique` Declarations | 887 |
| Mobile (`mobile-app/app`) | Screens / Layouts / Sheets (`.tsx`) | 124 |
| Mobile (`mobile-app/tests`) | Test Files | 40 |
| E2E (`tests/e2e`) | Playwright Spec Files | 11 |

## Phase 0–9 Documentation Packs Verified
- `docs/masterhrms-phase1`: 16 files
- `docs/masterhrms-phase5-manager-portal`: 20 files
- `docs/masterhrms-phase6-employee-ess`: 21 files
- `docs/masterhrms-phase7-extended-enterprise`: 20 files
- `docs/masterhrms-phase8-api-finalization`: 20 files
- `docs/masterhrms-phase9-mobile-integration`: 21 files

## Key Architectural Findings
- `user-email-features.routes.ts` is mounted inside `user-email-accounts.routes.ts` (L514) **after** `userEmailAccountsRouter.use(requireAuth, resolveTenantContext)` (L88).
- `chat-extensions.routes.ts` enforces `requireAuth` + `resolveTenantContext` via router middleware (L30), allowing only signed HMAC attachment downloads through to `chatRouter`.
- `payroll-phase3.routes.ts` enforces `requirePhase3PayrollAdmin` via `router.use` (L117).
- `cms.routes.ts` authorizes protected/internal slugs via `cmsRouter.use` (L237); `POST /enquiries` is public and hardened with `sensitiveEndpointLimiter` (`P10-SEC-002`).
- Local `.env` and `server/.env` share the production Supabase PostgreSQL database; therefore mutating E2E specs (`journey-1..5.spec.ts`) were **never** executed against live local ports.
