# Phase 10 — Performance Audit Report

**Timestamp:** `2027-01-02T10:50:00+05:30`

## Live Local Latency Spot-Checks (Measured Against Running Dev Servers)
| Endpoint | HTTP Status | Observed Latency | Notes |
|---|---:|---:|---|
| `GET http://127.0.0.1:4000/api/health` | `200` | **43.1 ms** | Lightweight health check |
| `GET http://127.0.0.1:4000/api/v1/auth/me` | `401` | **6.7 ms** | Fast fail-closed auth rejection |
| `GET http://127.0.0.1:3000/login` | `200` | **129.0 ms** | Next.js SSR dev response |
| `GET http://127.0.0.1:4000/api/billing/public-plans` | `200` | **796.4 ms – 4,685.5 ms** | Variance reflects live remote Supabase PostgreSQL (`ap-south-1`) round-trips under parallel test load — recommend short TTL cache (60–300s) for public plans in production |

## Static Performance Signals
- **Unbounded `.findMany({})` in routes:** `0` occurrences detected.
- **Prisma Index Coverage:** **887** `@@index` / `@@unique` declarations across **464** models.
- **CMS Optimization:** `optimizePackageImports` enabled for `lucide-react`, `date-fns`, `recharts`, `framer-motion`, `motion`; immutable 1-year `Cache-Control` on static asset paths; AVIF/WebP image formats enabled.
- **Recommendation (P2):** Cache `GET /api/billing/public-plans` via Upstash Redis once `DEP-003` is provisioned.
