# MasterHRMS Performance, Page Load Speed, Chrome DevTools Profiler & Dead/Overlapping Code Audit

**Audit Date:** 2026-12-22  
**Auditor:** `perf-auditor` (Swarm Role #8)  
**Target Environment:** Live CMS `http://default-tenant.localhost:3000` (`next dev -p 3000 --webpack`, PID 5692) · Live API `http://localhost:4000` (Express + Prisma + Supabase PostgreSQL, PID 2072) · Compiled Production Artifacts `CMS/.next/`  
**Scope:** 14 key Tenant, HR, Payroll & Employee routes (live Chrome DevTools Protocol profiling + production `.next` bundle manifests) + Full Static Audit of `CMS/src/` (1,640 files), `CMS/public/` (138.09 MB), `CMS/package.json`, root `package.json`, and `server/src/` (687 files, 200 routers, 3,091 endpoints).  
**Governance Compliance:** 100% Read-Only / Audit-Only (zero source or schema modifications).

---

## 1. Executive Summary & Production Performance Verdict

**Production Performance Readiness Verdict: `NO-GO (P0 BLOCKED)` — Score: `28 / 100`**

Even setting aside development-mode compilation overhead, MasterHRMS currently ships **3.95 MB – 5.46 MB of uncompressed production JavaScript** plus **2.82 MB of render-blocking CSS** (**6.77 MB – 8.28 MB of code on every workspace route**), fires **16–18 API calls in a 2-wave serial waterfall on mount** (including universal duplicate `GET /api/calls/pending` and duplicate `GET /api/workspace/subscription`), and suffers from **uncached multi-stage Supabase PostgreSQL round-trips** causing core endpoints like `/api/v1/hr/attendance/matrix` (**2,711 ms median**), `/api/me/dashboard` (**2,448 ms median**), and `/api/auth/me` (**2,013 ms median**, blocking every workspace page!) to exceed 2 seconds even under zero concurrency.

### Headline Quantified Findings

| Severity | Finding | Verified Empirical Evidence | Estimated User Impact |
| --- | --- | --- | --- |
| **P0-Blocker** | **2.45 MB `EmptyState` 179-SVG Monster Chunk loaded on ALL 625 workspace routes** | `CMS/.next/static/chunks/d51d4f631410bc99.js` (**2,447.7 KB**) statically pulled into every route via `WorkspaceShell` → `dreams-sidebar.tsx:9` → `report-view.tsx:52` → `empty-state.tsx` AND `realtime-notification-drawer.tsx:25` → `empty-state.tsx` | **61.5%** of every workspace route's production JS is unused inline SVG paths |
| **P0-Blocker** | **2.82 MB Render-Blocking CSS + 5 Redundant Icon Packs + Bootstrap on every page** | `CMS/src/app/(workspace)/layout.tsx:20-26` loads `bootstrap-dashboard.css` (**1,316.6 KB**, used by 12 files), FontAwesome (**74 KB**, used by **0 files**), Tabler (**204.2 KB**, **3 files**), Lucide static font (**96.4 KB**, **6 files**), Phosphor x3 (**407 KB**), plus Tailwind `globals.css` (**725.3 KB**) | Severe FCP/LCP delay + massive style recalc & memory overhead |
| **P0-Blocker** | **2-Wave Serial Mount Waterfall (16–18 APIs) gated behind 2.0s `/api/auth/me`** | Direct port-4000 `/api/auth/me` median **2,013 ms** (25.8 KB); Wave 2 (11 calls) cannot begin until `/api/auth/me` resolves; 6 redundant bootstrap endpoints fetch overlapping branding/config/Pusher/version data already returned by `/api/v1/public/app-config` | **4–12s LCP** on dashboards; every cold page load stalls 2–4s waiting on shell auth |
| **P0-Blocker** | **Next.js Dev Server OOM Crash (`--webpack` + 625 routes + 43 mega-files)** | Live `next dev -p 3000 --webpack` (PID 5692) climbed **8.61 GB → 14.1 GB → 15.8 GB → 25.96 GB RAM** and **OOM-exited (`ERR_CONNECTION_REFUSED`)**, timing out `/me/attendance` (35s) even after restart under 8 GB heap cap | Dev/CI crashes under multi-route navigation; severe container OOM risk |
| **P0-Blocker** | **Prisma N+1 Transaction Crash on Employee Creation & O(N×D) Attendance Loops** | `employee.service.ts:416,1172-1215` runs **44–66 sequential queries** inside a 5,000ms `$transaction` (crashes `POST /api/hr/employees` in 10.5–16.8s); `attendance.routes.ts:758-785` runs `3 × Employees × Days` sequential queries; **76 N+1 hotspots** & **479 unbounded `findMany()` calls** | Broken employee creation; quadratic DB collapse at >100 employees |
| **P1-High** | **Duplicate Mount APIs + 3 Permanent Sub-Second Timers + 1s Full-Page Re-renders** | `GET /api/calls/pending` fires **2x** on every single page mount (`435ms × 2`); `GET /api/workspace/subscription` fires **2x** on `/tenant/dashboard` & `/tenant/settings`; `FloatingMiniCallWidget.tsx:53,112` (400ms & 600ms) & `useAppConfig.ts:351` (400ms) run forever; `me/dashboard/page.tsx:121` re-renders full 984L page every 1s | Wasted DB pool slots, severe TBT (**265–1,560 ms**), constant main-thread churn |
| **P1-High** | **Static `exceljs` + `jspdf` Import Bloats `/hr/employees` to 5.46 MB Prod JS** | `export-utils.ts:1-3` statically imports `exceljs` (913 KB) + `jspdf` (409 KB) + `html2canvas` (193 KB) + `canvg` (154 KB) on initial mount; only `12 / 1,640` CMS files use `next/dynamic`; `602 / 625` (96.3%) workspace pages are `'use client'` | `/hr/employees` transfers **24.76 MB dev / 5.46 MB prod JS** (54.3% unused V8 bytes) |
| **P1-High** | **Massive Dead, Orphaned & Overlapping Code Footprint** | **48 verified 0-import CMS files (11,769 LOC)** + **35 demo UI-kit pages (6,271 LOC)** + **20 unused/dead-wrapper CMS npm packages** + **15 unused Express routers (2,164 LOC)** + **12 orphaned server files (1,192 LOC)** + **1.13 MB dead JSON files** + **101.3 MB duplicated `public/assets` vs `public/ui-assets`** + **94 mega-files >2,000 LOC** (led by `15,562L` `unified-chat-app.tsx`) | Inflates build times, memory usage, maintenance cost, and bundle fragmentation |

### Measurement Methodology & Tooling Transparency

- **Chrome DevTools Protocol (CDP) Live Profiling:** Because MCP tool declarations (`chrome-devtools-mcp`) are not exposed inside native swarm worker sessions, `perf-auditor` executed direct **Chrome DevTools Protocol (CDP)** instrumentation against real Headless Google Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`, viewport `1440×900`, `Network.setCacheDisabled: true`, `Performance.enable`, V8 `Profiler.startPreciseCoverage`, and `PerformanceObserver` for FCP/LCP/CLS/LongTasks) over `http://default-tenant.localhost:3000`.
- **Isolating Dev-Mode vs Production Overhead:** Because the live CMS runs `next dev -p 3000 --webpack` (unminified chunks + on-demand webpack compilation) and hit **25.96 GB RAM** under concurrent swarm testing, we paired every live Chrome CDP trace with:
  1. **Compiled Production `.next` Manifest Audit** (`CMS/.next/server/app/(workspace)/**/page_client-reference-manifest.js` + `CMS/.next/static/chunks/`) to report exact **minified production JS & CSS bundle weights** for all **14/14** routes.
  2. **Direct Express Port-4000 API Benchmarks** (`http://127.0.0.1:4000`, 3 sequential warm runs per endpoint across 36 routes) to isolate pure **Express + Prisma + Supabase PostgreSQL** latency from Next.js proxy/dev compilation.
  3. **22-Second Idle Soak Captures** on `/tenant/dashboard` and `/hr/dashboard` to observe post-mount background polling and Wave-2 waterfalls.

---

## 2. Live Page Load Performance Matrix & Production Bundle Audit (14 Heavy Pages)

### 2.1 Live Chrome DevTools Protocol (CDP) Metrics (`http://default-tenant.localhost:3000`, Warm Navigation)

*Thresholds (web.dev / Lighthouse): TTFB `<800ms` good / `>1800ms` poor · FCP `<1800ms` / `>3000ms` · LCP `<2500ms` / `>4000ms` · TBT `<200ms` / `>600ms` · CLS `<0.1` good.*

| Role | Route | Warm HTTP (ms) | TTFB (ms) | FCP (ms) | LCP (ms) | DCL (ms) | Load (ms) | TBT (ms) | CLS | Dev JS Transferred (KB) | V8 Unused JS % | JS Heap (MB) | DOM Nodes | Mount APIs | Dup APIs | APIs >500ms | Console Errs |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Tenant | `/tenant/dashboard`¹ | 29,106 | **97** | **800** | **800** | 798 | **12,948** | **1,560** | 0.0000 | **17,732.9** | —² | **40.9** | 261 | **18¹** | **2¹** | **4+** | 0 |
| Tenant | `/tenant/users` | 18,158 | **54** | **856** | **856** | 834 | **10,059** | **460** | 0.0000 | **18,327.4** | —² | 31.2 | 260 | 7 | **1** | **6** | 0 |
| Tenant | `/tenant/roles` | 9,608 | **109** | **780** | **780** | 771 | **11,230** | **265** | 0.0057 | **18,429.2** | —² | 39.6 | 246 | 7 | **1** | 0 | 0 |
| Tenant | `/tenant/settings` | 2,968 | **5,923** | **6,060** | **6,060** | 6,051 | **9,564** | **577** | 0.0019 | **22,726.0** | —² | 33.6 | **2,481** | **18** | **2** | **7** | 0 |
| HR | `/hr/dashboard` | 3,070 | **6,223** | **6,324** | **12,348** | 6,319 | **8,855** | **928** | 0.0009 | **19,575.9** | —² | 38.8 | **1,802** | **16** | **1** | **11** | 0 |
| HR | `/hr/employees` | 7,123 | 795 | *T/O³* | *T/O³* | *T/O³* | *T/O³* | — | — | **24,760.7** | **54.3%** | **49.3** | **2,036** | 7 | **1** | **7** | 0 |
| HR | `/hr/attendance` | 13,369 | **4,054** | **5,608** | **5,608** | 5,601 | *T/O³* | — | — | **20,312.4** | **22.4%** | **55.8** | **4,145** | **18** | **1** | **18** | 0 |
| HR | `/hr/leave` | 12,113 | **39** | **496** | **6,220** | 486 | 2,689 | **614** | 0.0014 | **17,506.1** | —² | 36.9 | **1,577** | **16** | **1** | **12** | 0 |
| HR | `/hr/payroll/command-hub` | 4,213 | 873 | 1,852 | 1,852 | 1,849 | *T/O³* | — | — | **17,674.9** | 10.0% | 25.3 | 375 | 7 | **1** | **4** | 0 |
| HR | `/hr/payroll/runs` | 12,582 | **3,434** | **4,732** | **4,732** | 4,718 | *T/O³* | — | — | **22,702.8** | **35.7%** | 32.5 | **2,038** | **16** | **1** | **13** | 0 |
| HR | `/hr/recruitment` | 12,280 | **5,646** | **6,436** | **6,436** | 6,434 | *T/O³* | — | — | **17,545.4** | **41.7%** | 30.8 | **1,605** | **17** | **1** | **17** | 0 |
| Employee | `/me/dashboard` | 6,899 | *T/O³* | *T/O³* | *T/O³* | *T/O³* | *T/O³* | — | — | **18,226.2** | **99.0%⁴** | **45.4** | **2,140** | **16** | **1** | **16** | 0 |
| Employee | `/me/attendance`⁵ | `30,014*` | *T/O* | *T/O* | *T/O* | *T/O* | *T/O* | — | — | — | — | — | — | — | — | — | — |
| Employee | `/me/payroll/payslips` | 5,725 | **32** | **252** | **6,956** | 232 | **3,645** | **668** | 0.0019 | **22,752.3** | —² | **40.3** | **1,159** | **16** | **1** | **10** | 0 |

**Measurement Notes (Strict Evidence Standard):**
1. `/tenant/dashboard` timed out during initial saturation before PID 5692 OOM-exited at 25.96 GB RAM, then completed cleanly on the freshly restarted CMS server (TTFB `97ms`, Load `12,948ms`, **TBT `1,560ms`** — worst main-thread blocking of all 14 routes!). Its 18 mount APIs (including **2 duplicates**: `GET /api/calls/pending` x2 and `GET /api/workspace/subscription` x2) were captured in full during the 22s soak.
2. Where V8 `Profiler.takePreciseCoverage` was skipped on fast follow-up passes or exceeded the 5s CDP safety timeout on 17–22 MB unminified webpack bundles, unused % is marked `—²` rather than fabricated.
3. On `/hr/employees`, `/hr/attendance`, `/hr/payroll/command-hub`, `/hr/payroll/runs`, `/hr/recruitment`, and `/me/dashboard`, DOM and mount APIs loaded, while `window.load` exceeded 35s due to slow chunk/font/API completion under PID 5692 memory pressure.
4. `/me/dashboard` showed 99.0% unused JS at capture time because the page remained blocked on `GET /api/me/dashboard` (**8,945 ms** in Chrome) and `GET /api/me/dashboard/masterhrms-widgets` (**3,355 ms**).
5. `/me/attendance` timed out on cold webpack compile (`35,008 ms` pre-OOM and `30,014 ms` post-restart) — directly demonstrating how `--webpack` cold compilation of 1,640+ files + 179 SVGs stalls single routes past 30s. Its compiled production bundle weight (`3,988.6 KB JS + 2.82 MB CSS`) and direct Port-4000 backend latency (`/api/me/attendance/records` `521 ms`) are fully measured below.
6. **13 of 14 routes captured live in Chrome CDP** and **14 of 14 routes measured in compiled production `.next` manifests**. **CLS is consistently excellent (`0.0000 – 0.0057`)** across all completed routes — layout stability is NOT a bottleneck; **JS/CSS payload size, TBT (`265–1,560 ms`), TTFB/LCP (`4.7s–12.3s`), and API waterfall latency** are the critical bottlenecks.

### 2.2 Compiled Production Build Bundle Matrix (All 14/14 Routes — `CMS/.next/`)

To eliminate any dev-mode distortion, we extracted exact compiled production JS & CSS chunks referenced by every route's `CMS/.next/server/app/(workspace)/**/page_client-reference-manifest.js`, plus the 7 external render-blocking `<link rel="stylesheet">` files hard-coded in `CMS/src/app/(workspace)/layout.tsx:20-26` (**2,098.2 KB uncompressed**):

| Route | Prod JS (KB, Uncompressed) | JS Chunks | Next.js CSS (KB) | External Layout CSS (KB) | **Total Uncompressed Code (MB)** | Includes `2,447.7 KB` EmptyState Chunk? | Route-Specific Heavy Chunks |
| --- | ---: | ---: | ---: | ---: | ---: | :---: | --- |
| `/hr/employees` | **5,455.2** | **32** | 725.3 | 2,098.2 | **8.28 MB** | **YES (`44.9%`)** | `8244f5f2` (**913.0 KB `exceljs`**), `8e065152` (**409.1 KB `jspdf`**), `a24c9e68` (297.5 KB Shell+Lenis) |
| `/hr/dashboard` | **4,525.1** | **30** | 725.3 | 2,098.2 | **7.35 MB** | **YES (`54.1%`)** | `68491cf5` (**378.0 KB `recharts`**) + lazy `05a78003` (**928.3 KB `apexcharts`**) = **1.31 MB dual chart libs!** |
| `/me/dashboard` | **4,062.4** | 28 | 725.3 | 2,098.2 | **6.89 MB** | **YES (`60.3%`)** | + lazy `05a78003` (**928.3 KB `apexcharts`**) + `motion` |
| `/tenant/settings` | **4,053.4** | 28 | 725.3 | 2,098.2 | **6.88 MB** | **YES (`60.4%`)** | `tenant-system-settings-console.tsx` (2,583 LOC) |
| `/tenant/users` | **4,029.5** | 28 | 725.3 | 2,098.2 | **6.85 MB** | **YES (`60.7%`)** | `a24c9e68` (297.5 KB), `297ad984` (174.7 KB Radix+Motion) |
| `/tenant/roles` | **4,024.0** | 28 | 725.3 | 2,098.2 | **6.85 MB** | **YES (`60.8%`)** | `manage-roles-console.tsx` (1,960 LOC) |
| `/tenant/dashboard` | **3,993.5** | 26 | 725.3 | 2,098.2 | **6.82 MB** | **YES (`61.3%`)** | + lazy `05a78003` (**928.3 KB `apexcharts`**) |
| `/me/attendance` | **3,988.6** | 26 | 725.3 | 2,098.2 | **6.81 MB** | **YES (`61.4%`)** | Shared workspace baseline |
| `/hr/attendance` | **3,986.0** | 27 | 725.3 | 2,098.2 | **6.81 MB** | **YES (`61.4%`)** | Re-exports `records/page.tsx` (1,993 LOC, imports `exceljs`/`jspdf`) |
| `/hr/recruitment` | **3,981.0** | 26 | 725.3 | 2,098.2 | **6.80 MB** | **YES (`61.5%`)** | Shared workspace baseline |
| `/me/payroll/payslips` | **3,977.0** | 26 | 725.3 | 2,098.2 | **6.80 MB** | **YES (`61.5%`)** | + `AnimatedApexChart` (dynamic `apexcharts`) |
| `/hr/leave` | **3,975.2** | 26 | 725.3 | 2,098.2 | **6.80 MB** | **YES (`61.6%`)** | Shared workspace baseline |
| `/hr/payroll/runs` | **3,961.9** | 26 | 725.3 | 2,098.2 | **6.79 MB** | **YES (`61.8%`)** | Shared workspace baseline |
| `/hr/payroll/command-hub` | **3,951.3** | 26 | 725.3 | 2,098.2 | **6.78 MB** | **YES (`61.9%`)** | Shared workspace baseline |

> **Key Takeaway:** Across the entire `CMS/.next/static/chunks/` production build there are **872 JS chunks totaling 50.9 MB**, and **every single workspace page pays a mandatory 3.95 MB JS + 2.82 MB CSS (= 6.77 MB) floor** before rendering a single pixel of page-specific UI.

---

## 3. Slow API Breakdown (>500 ms), Mount Waterfalls & Duplicate Calls

### 3.1 Direct Backend Express API Benchmark (`http://127.0.0.1:4000`, 3 Warm Runs Each)

Benchmarking directly against Express on port 4000 (completely bypassing Next.js) proves that slowness is **not merely a Next.js dev-server artifact**: **21 of 31 active `HTTP 200` endpoints exceed 500 ms median** (and **8 exceed 1,000 ms median**), whereas the in-memory cached `/api/system/maintenance-status` responds in **1 ms** — proving the bottleneck is **multi-stage uncached remote Supabase PostgreSQL round-trips**!

| Severity | Role | Endpoint | HTTP | Median (ms) | Max (ms) | Payload (KB) | Observed in Chrome (ms) | Primary Bottleneck & Source Location |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| **P0** | HR | `GET /api/v1/hr/attendance/matrix?year=2026&month=12...` | 200 | **2,711** | **3,828** | **136.3** | **4,921** | 6 unbounded `findMany()` tables + zero pagination (`hr-attendance.routes.ts:249-310`); O(N×31) dense matrix JSON (136 KB for just 13 employees!) |
| **P0** | Emp | `GET /api/me/dashboard` | 200 | **2,448** | **2,739** | 12.3 | **8,945** | 7+ sequential DB stages (`employee-self-service.routes.ts:441-750`) + unbounded YTD attendance scan; **polled every 30s** (`me/dashboard/page.tsx:131`) |
| **P0** | Tenant | `GET /api/auth/me` | 200 | **2,013** | **2,863** | **25.8** | **2,145–4,123** | 6+ sequential DB stages + duplicate `tenantAddon` query (`auth.routes.ts:2150-2285`) + 400+ permission strings; **blocks Wave 2 on EVERY page!** |
| **P0** | HR | `GET /api/hr/employees?page=1&limit=25` | 200 | **1,312** | **1,403** | 22.9 | **2,138–3,367** | Deep multi-relation joins + metadata lookups (`hr-employees.routes.ts` / `employee.service.ts`) |
| **P0** | Tenant | `GET /api/public/workspace` | 200 | **1,104** | **1,206** | 0.6 | **2,199–3,726** | Uncached `workspaceHostMiddleware` + `resolveBranding()` multi-query chain (`workspace-routing.routes.ts:81-145`); redundant with `app-config` |
| **P1** | Tenant | `GET /api/workspace/settings` | 200 | **1,085** | **1,374** | 0.8 | — | Uncached multi-group settings DB reads (`workspace.routes.ts`) |
| **P0** | Tenant | `GET /api/v1/public/app-config?pathname=...` | 200 | **1,048** | **1,178** | 2.9 | **2,198–3,572** | Uncached 6-source `Promise.all` (`app-config.routes.ts:75-86`); **re-keyed on pathname/context**; already includes branding + Pusher + maintenance + version |
| **P1** | Tenant | `GET /api/hr/organization/announcements?status=published&limit=5` | 200 | **998** | **1,771** | 6.6 | **3,354** | Mounted widget on ALL 3 dashboards (`OrganizationAnnouncementsWidget`) with uncached nested joins |
| **P1** | HR | `GET /api/hr/leave/applications` | 200 | **984** | 985 | 15.5 | — | Unbounded/deep joins across employee, leaveType, approvers (`leave.routes.ts`) |
| **P1** | Tenant | `GET /api/workspace/roles` | 200 | **904** | **2,898** | **41.1** | — | Full role-permission join graph dumped on mount (`workspace.routes.ts`) |
| **P1** | Emp | `GET /api/me/dashboard/masterhrms-widgets` | 200 | **901** | **1,113** | 2.0 | **3,355** | Multi-domain aggregation (`masterhrms-widgets.service.ts`), **polled every 20s** (`me-widgets-deck.tsx:88`) |
| **P1** | HR | `GET /api/v1/hr/employees?limit=200` | 200 | **869** | **1,317** | 22.9 | **2,138** | Triggered on `/hr/attendance` just to populate filter dropdown! |
| **P1** | HR | `GET /api/v1/hr/leave/applications?limit=200` | 200 | **704** | 827 | 15.5 | — | Fetches up to 200 full records on `/hr/leave` overview mount |
| **P1** | HR | `GET /api/hr/attendance/records` | 200 | **682** | 685 | **45.3** | — | Heavy default attendance payload (`attendance.routes.ts`) |
| **P1** | Tenant | `GET /api/workspace/users` | 200 | **649** | 678 | 8.6 | — | Full workspace member + RBAC + override joins (`workspace.routes.ts`) |
| **P1** | HR | `GET /api/hr/recruitment/candidates` | 200 | **615** | 688 | 6.3 | **1,993** | Fires alongside 3 other recruitment queries on `/hr/recruitment` mount |
| **P1** | HR | `GET /api/hr/dashboard` | 200 | **609** | **1,335** | 1.8 | — | 9 unbounded `findMany()` calls (`hr-dashboard.routes.ts:47-105`), **polled every 30s** (`hrm-dashboard/page.tsx:89`) |
| **P1** | HR | `GET /api/hr/dashboard/masterhrms-widgets` | 200 | **603** | **1,168** | 5.2 | — | Heavy 8-widget aggregation (`masterhrms-widgets.service.ts`), **polled every 20s** (`hr-widgets-deck.tsx:36`) |
| **P1** | Tenant | `GET /api/addons/entitlements` | 200 | **595** | **1,191** | **101.8** | **1,759–1,996** | **101.8 KB JSON payload** fetched on EVERY workspace page (`navigation-resolver.ts:486`), overlapping `/api/auth/me`! |
| **P1** | Emp | `GET /api/me/attendance/records` | 200 | **521** | 521 | 11.0 | — | Employee attendance records list |
| **P2** | Tenant | `GET /api/stores/mine` | 200 | **495** | 518 | 0.1 | — | Mounted in `WorkspaceShell` via `RetailHeaderTools` (`retail-header-tools.tsx:48`) even for pure HRMS tenants! |
| **P0** | All | `GET /api/calls/pending` | 200 | **435** | **545** | 0.0 | **1,112–3,553** | **Fires 2x on EVERY page mount** + every window `focus` (`incoming-call-context.tsx:745-765`); hits 2 PostgreSQL tables (`call` + `callHistoryRecord`, `call.routes.ts:75-135`) even when `activeCalls` Map is empty! |
| **P2** | HR | `GET /api/hr/recruitment/job-postings` | 200 | 422 | 441 | 2.0 | 1,891 | Fires on `/hr/recruitment` mount |
| **P2** | HR | `GET /api/payroll/cycles` | 200 | 400 | 421 | 1.0 | — | Legacy/competing 16-stage payroll engine (`payroll-cycles.routes.ts`) |
| **P2** | Tenant | `GET /api/workspace/system-settings/public` | 200 | 397 | 445 | 3.4 | **810–3,070** | 3rd overlapping tenant branding/config fetch (`workspace-settings-context.tsx:255`) |
| **P2** | Emp | `GET /api/v1/me/payroll/payslips` | 200 | 377 | 394 | 0.1 | — | Returns 0 published slips for test employee |
| **P2** | HR | `GET /api/v1/hr/payroll/runs` | 200 | 263–339 | 393 | 12.1 | — | Canonical Paydesk runs list |
| **P1** | Tenant | `GET /api/workspace/subscription` | 200 | 301 | **694** | 0.3 | **2,475** | **Fires 2x** on `/tenant/dashboard` & `/tenant/settings`; `staleTime: 5000, refetchOnMount: true` (`WorkspaceShell.tsx:649-653`) |
| **P2** | All | `GET /api/shared/notifications?limit=30` | 200 | 249 | 255 | 6.6 | **953–1,991** | Fires on every shell mount (`lib/socket.ts`) |
| **P2** | All | `GET /api/platform/notifications/popups/active` | 200 | 247 | 252 | 0.0 | **956–1,034** | Fires on every shell mount & polls every 90s (`PlatformBroadcastBanner.tsx:198-202`) |
| **OK** | All | `GET /api/system/maintenance-status` | 200 | **1** | **4** | 0.3 | 2,026–3,044* | **1 ms direct** (in-memory cached in `maintenance.ts:18`); slow in Chrome only due to Next.js dev proxy queuing |

*Also confirmed from live backend write path (`hr-core` #29 + verified at `server/src/services/employee.service.ts:416,1172-1215`): **`POST /api/hr/employees`** takes **10,500–16,800 ms** and **crashes with HTTP 400 Prisma 5,000ms `$transaction` timeout** because `setEmployeeMetadata()` executes 44–66 sequential `customField.findFirst` + `customFieldValue.upsert` queries inside the interactive transaction.*

### 3.2 Exact 2-Wave Serial Mount Waterfall (Captured Live on `/tenant/dashboard`)

Every workspace page triggers **16–18 API calls across two strictly serialized waves** because `WorkspaceShell` gates Wave 2 behind `profile?.tenant_id` from `/api/auth/me` (**2,013 ms median**):

```text
WAVE 1 (Fires immediately on hydration — 7 requests, 2,000–4,100 ms bottleneck):
  1. GET /api/auth/me                                 [2,013 ms direct | 25.8 KB]  <-- BLOCKS ALL OF WAVE 2!
  2. GET /api/calls/pending                           [  435 ms direct]  \___ DUPLICATE (2x every single mount!)
  3. GET /api/calls/pending                           [  435 ms direct]  /
  4. GET /api/public/workspace                        [1,104 ms direct]  \___ 3x OVERLAPPING BRANDING/CONFIG!
  5. GET /api/v1/public/app-config?pathname=...       [1,048 ms direct]  |    (already contains branding + pusher +
  6. GET /api/workspace/system-settings/public        [  397 ms direct]  /     maintenance + versionPolicy!)
  7. GET /api/system/maintenance-status               [    1 ms direct]  <-- Already inside app-config!

--- 2.0s to 4.1s STALL waiting for /api/auth/me to return profile.tenant_id ---

WAVE 2 (Fires ONLY after /api/auth/me resolves — 11 more requests):
  8.  GET /api/addons/entitlements                    [  595 ms direct | 101.8 KB!!] <-- Overlaps /api/auth/me!
  9.  GET /api/workspace/subscription                 [  301 ms direct]  \___ DUPLICATE (2x on /tenant/dashboard &
  10. GET /api/workspace/subscription                 [  301 ms direct]  /    /tenant/settings — mismatched queryKeys!)
  11. GET /api/stores/mine                            [  495 ms direct]  <-- Retail tool mounted on HRMS pages!
  12. GET /api/shared/notifications?limit=30          [  249 ms direct]
  13. GET /api/pusher/config                          [  692 ms Chrome]  <-- Already inside app-config!
  14. GET /api/v1/public/version-policy?platform=web  [  ~250 ms]        <-- Already inside app-config!
  15. GET /api/platform/notifications/popups/active   [  247 ms direct]
  16. GET /api/hr/organization/announcements?limit=5  [  998 ms direct]
  17. GET /api/hr/dashboard                           [  609 ms direct]  (Page's actual primary data!)
  18. GET /api/todos                                  [  ~300 ms]
```

### 3.3 Root Cause of Every Duplicate / Overlapping Mount API Call

| Duplicate / Overlapping Pattern | Exact Frontend Callers (File:Line) | Why Deduplication Fails |
| --- | --- | --- |
| **`GET /api/calls/pending` (2x on EVERY page mount + every window `focus` / `online`)** | `CMS/src/context/incoming-call-context.tsx:740-765` | Raw `useEffect(() => { checkPendingCall(); ... })` bypassing TanStack Query; no in-flight deduplication guard; React StrictMode double-invokes mount effect and `window.focus` re-triggers unthrottled; mounted inside Root `AppProviders.tsx:28` even on non-chat/marketing routes. |
| **`GET /api/workspace/subscription` (2x on `/tenant/dashboard` & `/tenant/settings`)** | 1. `WorkspaceShell.tsx:648-653` (`queryKey: ["workspace-subscription-shell", tenantId]`, `staleTime: 5000, refetchOnMount: true`)<br>2. `tenant/dashboard/page.tsx:99-109` (`queryKey: ["tenant-admin-dashboard-subscription"]`)<br>3. `hz-settings-overview.tsx:85` (raw `api.get`)<br>4. `plan-guard.tsx:59`, `subscription/page.tsx:111`, `tenant-addon-storefront.tsx:376` | **6 separate callers using different React Query keys or raw `api.get`** instead of one shared `useWorkspaceSubscription()` hook with `staleTime: 5 * 60_000`. |
| **`POST /api/notifications/push/subscribe` + `GET /api/notifications/push/status` on mount** | 1. `incoming-call-context.tsx:221,255,305-341` (fires on mount AND on `auth-token-changed` event whenever `Notification.permission === "granted"`)<br>2. `unified-chat-app.tsx:8166` & `chat-power-tools.tsx:866` (`POST /chat/push/subscribe`) | Re-posts identical push subscription to backend on every hard page load and splits push subscription across two separate endpoints (`/notifications/push/subscribe` vs `/chat/push/subscribe`). |
| **6-Way Overlapping Bootstrap / Branding / Config Calls** | 1. `useAppConfig.ts:375` (`/v1/public/app-config`)<br>2. `useTenantBranding.ts:69` (`/public/workspace`)<br>3. `workspace-settings-context.tsx:255` (`/workspace/system-settings/public`)<br>4. `WorkspaceShell.tsx:681` (`/system/maintenance-status`)<br>5. `lib/socket.ts` (`/pusher/config`)<br>6. `VersionUpdateBanner.tsx:37` (`/v1/public/version-policy`) | `server/src/routes/app-config.routes.ts:75-86` **ALREADY aggregates** branding, maintenance, Pusher config, Firebase config, and version policy in one payload, yet 5 other hooks fetch them independently! Moreover, `useAppConfig`, `useTenantBranding`, and `WorkspaceSettingsProvider` all fight to mutate `document.documentElement` CSS variables (`--primary`, `data-theme`, `data-layout`, `document.title`). |
| **`/api/addons/entitlements` (101.8 KB) overlapping `/api/auth/me` (25.8 KB)** | `navigation-resolver.ts:481-494` vs `lib/session.ts:73` | `/api/auth/me` already returns `enabledModules`, `coreModules`, and `activeAddons`; `useNavigationResolver()` still fetches the entire 101.8 KB catalog metadata on every workspace shell mount! |

---

## 4. Production Bundle, CSS & Static Asset Bloat Forensics

### 4.1 P0 Smoking Gun: The 2.45 MB (`d51d4f631410bc99.js`) `EmptyState` 179-SVG Chunk

Inspection of the largest production chunk in `CMS/.next/static/chunks/` revealed that **`d51d4f631410bc99.js` is 2,447.7 KB (2.45 MB uncompressed JS)** and consists of **184 files / 2,509 KB of raw inline JSX SVG paths** (`CMS/src/components/empty-states/illustrations/` — 179 animated illustrations including unrelated templates like `EmptyImageOutfits.tsx` 23.6 KB, `EmptyImageConcerts.tsx` 23.5 KB, `EmptyImageWeather.tsx` 29.2 KB, `EmptyImageWatchlist.tsx` 22.2 KB, `EmptyImageWebhooks.tsx` 60.1 KB!).

Because `CMS/src/components/empty-states/resolve-illustration.ts:2-8` builds a static eager `Map` over all 179 components and `empty-states/index.ts:3` re-exports `export * from "./illustrations"`, **ANY single import of `<EmptyState />` bundles ALL 179 illustrations!** Worse, **TWO static import paths inside `WorkspaceShell`** force this 2.45 MB chunk onto **ALL 625 workspace routes**:

1. `CMS/src/app/(workspace)/layout.tsx:3` → `WorkspaceShell.tsx:4` (`DreamsSidebar`) → **`dreams-sidebar.tsx:9`** (`import { getEffectiveReportRoles, isUserAuthorizedForReport } from "@/components/smart-reports/report-view"` — importing 2 tiny helper functions from a **1,632-line** page component!) → `report-view.tsx:52` (`EmptyState`) → `system-states/empty-state.tsx:7` → `empty-states/index.ts:3` → **ALL 179 SVGs (2.45 MB)**.
2. `CMS/src/app/(workspace)/layout.tsx:3` → `WorkspaceShell.tsx:6` (`RealtimeNotificationDrawer`) → **`realtime-notification-drawer.tsx:25`** (`EmptyState`) → `empty-states/index.ts:3` → **ALL 179 SVGs (2.45 MB)**.

*Fix Impact:* Extracting `getEffectiveReportRoles` to a 40-line pure TS helper + switching `EmptyState` illustrations to `next/dynamic` / static `.svg` files in `public/` immediately deletes **2,447.7 KB (-61.5%)** from **every single workspace route**!

### 4.2 P0 Smoking Gun: 2.82 MB Render-Blocking CSS & 5 Redundant Icon Libraries

`CMS/src/app/(workspace)/layout.tsx:20-26` injects **7 blocking `<link rel="stylesheet">` tags** on every workspace page ON TOP of Tailwind's `globals.css` (**725.3 KB** compiled):

| Stylesheet / Icon Pack | File Path | CSS Size (KB) | WOFF2 Font Size (KB) | Actual Files Using It in `CMS/src/` | Verdict |
| --- | --- | ---: | ---: | ---: | --- |
| Bootstrap Dashboard CSS | `CMS/public/assets/css/bootstrap-dashboard.css` | **1,316.6** | — | **12 files** | **REMOVE** — replace 12 legacy Bootstrap classes with Tailwind |
| Compiled Global/Tailwind CSS | `CMS/.next/static/chunks/be479e87c0e9f42b.css` (`globals.css` + `master-hrms.css` 2,705L) | **725.3** | — | All pages | **TRIM** — split marketing styles & dead widget CSS |
| Phosphor Duotone | `CMS/public/ui-assets/libs/@phosphor-icons/web/duotone/style.css` | **237.9** | 160.6 | 237 files (shared w/ regular/fill) | Consolidate to single Phosphor weight or `lucide-react` |
| Tabler Icons Webfont | `CMS/public/ui-assets/libs/@tabler/icons-webfont/tabler-icons.min.css` | **204.2** | **446.7** | **3 files** | **REMOVE** — migrate 3 files to `lucide-react` |
| Lucide Static Webfont | `CMS/public/ui-assets/libs/lucide-static/font/lucide.css` | **96.4** | **266.6** | **6 files** | **REMOVE** — `lucide-react` is already used in **625 files**! |
| Phosphor Fill | `CMS/public/ui-assets/libs/@phosphor-icons/web/fill/style.css` | **88.3** | 128.7 | (subset of 237) | Consolidate |
| Phosphor Regular | `CMS/public/ui-assets/libs/@phosphor-icons/web/regular/style.css` | **80.8** | 143.9 | (subset of 237) | Consolidate |
| FontAwesome Free | `CMS/public/ui-assets/libs/@fortawesome/fontawesome-free/css/all.min.css` | **74.0** | **242.0** | **0 files (ZERO!!)** | **DELETE IMMEDIATELY** |
| **TOTAL PER PAGE** | — | **2,823.5 KB (2.82 MB)** | **1,388.5 KB (1.39 MB)** | — | **Cuttable to ~180 KB (-93.6% CSS!)** |

### 4.3 Top Production JS Chunks & Missing Code-Splitting (`CMS/.next/static/chunks/`)

Only **12 out of 1,640 files** in `CMS/src/` use `next/dynamic`. Top compiled production chunks:

| Chunk | Size (KB) | Contents | Root Cause & Fix |
| --- | ---: | --- | --- |
| `d51d4f631410bc99.js` | **2,447.7** | All 179 `EmptyState` SVG illustrations | Eager static Map in `empty-states/resolve-illustration.ts:2` + `dreams-sidebar.tsx:9` |
| `05a78003d469bd96.js` | **928.3** | `apexcharts` | Statically imported in `project-dashboard/page.tsx`, `project-analytics/page.tsx`; overlaps `recharts` |
| `8244f5f2cde681e0.js` | **913.0** | `exceljs` (+ `@noble/post-quantum`) | **Statically imported** in `CMS/src/lib/export-utils.ts:1` & `hr/attendance/records/page.tsx` → bloats `/hr/employees`, `/hr/attendance`, `/hr/organization/holidays`, `/hr/reports/performance`, `/hr/reports/recruitment` even when Export is never clicked! Convert to `await import("exceljs")` inside `exportToExcel()`. |
| `1874b5422442c7c4.js` | **489.2** | `socket.io-client` + `pusher-js` + TanStack Query | Dual realtime engines (`lib/socket.ts:2` statically imports `socket.io-client` even on Vercel where `SOCKET_URL === null`!) |
| `8e065152d9703a66.js` + `034945ea...` + `c22a4bf3...` | **756.9** (`409.1`+`193.4`+`154.5`) | `jspdf` + `html2canvas` + `canvg` + `dompurify` | Statically imported via `export-utils.ts:2-3` & `hr/attendance/records/page.tsx`. Convert to lazy `await import("jspdf")` on button click. |
| `68491cf5bd41af85.js` & `a4623a63856b8e78.js` | **378.0 × 2** | **Duplicate `recharts` chunks** | Used by only 2 widgets (`masterhrms-widgets/hr/attrition.tsx`, `finance/spending.tsx`) + dead `ui/chart.tsx`! Remove `recharts` or lazy-load. |
| `5e90b64be85ad300.js` & `9c21d808b434da71.js` | **327.6 × 2** | **Duplicate `react-markdown` + `remark`/`rehype` chunks** | Statically imported in 5 CMS/blog files |
| `a24c9e68e221d423.js` | **297.5** | `WorkspaceShell` + `lenis` + Radix + Query | `SmoothScrollProvider` (`smooth-scroll.tsx:2`) statically bundles `lenis` into RootLayout despite returning `<>{children}</>` on all workspace routes; `AppShell.tsx:4-5` statically bundles marketing `Navbar` + `Footer` into RootLayout! |

### 4.4 `CMS/public/` Static Asset Bloat (138.09 MB)

| Directory | Size (MB) | Files | Finding |
| --- | ---: | ---: | --- |
| `CMS/public/assets` | **57.78** | 578 | Legacy SmartHR/Dreams template static libs (`echarts`, `jquery`, `quill`, `fullcalendar`, `bootstrap.bundle`, `dataTables`, `preline`, `chart.js`) |
| `CMS/public/ui-assets` | **43.52** | 151 | **Duplicated copy** of the same template vendor libs (`echarts`, `preline`, `dataTables`, icon fonts including 2.75 MB `tabler-icons.ttf`, 818 KB `.eot`, etc.) |
| `CMS/public/videos` | 15.21 | 1 | Uncompressed marketing video |
| `CMS/public/images` + `downloads` + `flags` + `FILE-MANAGER` | 18.47 | 451 | Unoptimized assets (compounded by `images: { unoptimized: true }` in `CMS/next.config.ts:9`) |

---

## 5. Dead, Unused & Orphaned Code Audit (`CMS/src/`, `package.json`, `server/src/`)

### 5.1 Verified Zero-Import Orphaned Frontend Files (`CMS/src/` — 48 Files, 11,769 LOC)

Every file below was cross-checked across the entire repository (`CMS/src/`, `CMS/next.config.ts`, `CMS/tsconfig.json`, `scripts/`) and verified to have **zero imports** in `CMS/src/` (excluding `.d.ts` ambient type files).

| Category | Exact File Path | Lines | KB | Notes / Safe Action |
| --- | --- | ---: | ---: | --- |
| Dead Console/Studio | `CMS/src/components/integrations/integrations-hub-studio.tsx` | **1,568** | 69.5 | Superseded by `TenantIntegrationsStudio.tsx` — **delete** |
| Dead App Clone | `CMS/src/components/apps/taskboard/classic-taskboard-app.tsx` | **1,386** | 52.0 | Superseded by Projects Kanban — **delete** |
| Dead Chart Script | `CMS/src/lib/dashboard-charts.ts` | **1,114** | 47.2 | Legacy jQuery/Apex DOM initializer — **delete** |
| Dead View | `CMS/src/components/assets/asset-dashboard-view.tsx` | **1,111** | 53.2 | Unused duplicate of `asset-dashboard/page.tsx` — **delete** |
| Dead Dialog | `CMS/src/components/manage-tenant-addons-dialog.tsx` | **934** | 41.1 | Superseded by `tenant-addon-storefront.tsx` — **delete** |
| Dead Panel | `CMS/src/components/super/integrations/PlatformProductivityOAuthPanel.tsx` | **567** | 26.4 | Absorbed into `PlatformIntegrationsStudio.tsx` — **delete** |
| Dead Widget | `CMS/src/components/announcements/employee-announcements-widget.tsx` | **397** | 16.0 | Superseded by `organization-announcements-widget.tsx` — **delete** |
| Dead Auth Forms | `CMS/src/components/auth/login-form.tsx` (283L) & `sign-up-form.tsx` (127L) | **410** | 14.8 | Superseded by `UnifiedAuthPage.tsx` (and contains stale demo creds) — **delete** |
| Dead Navigation | `CMS/src/components/navigation/portal-sidebar.tsx` (273L), `nav/chat-navigation.ts` (59L), `nav/todo-navigation.ts` (52L) | **384** | 15.2 | Unused legacy nav configs — **delete** |
| Dead Components | `components/ui/global-list-action-toolbar.tsx` (278L), `components/avatar-cropper-dialog.tsx` (274L), `components/ai/scoped-form-ai-helper.ts` (109L), `components/workspace-policy-dialog.tsx` (81L), `components/shared/social-icons.tsx` (55L), `components/marketing/marketing-layout.tsx` (42L), `components/shared/layout/navbar/plan-support-menu-link.tsx` (39L) | **878** | 33.8 | Zero callers anywhere — **delete** |
| Dead Libs/Hooks | `common-flows/errors/error-mapper.ts` (196L), `lib/pdf-generator.ts` (193L), `lib/super-utils.ts` (99L), `lib/error-capture.ts` (82L), `hooks/use-slightly-move-on-mouse-move.ts` (80L), `lib/workspace.ts` (69L), `lib/error-page.ts` (31L), `lib/auth.ts` (27L) | **777** | 28.1 | Dead utilities & legacy shims — **delete** |
| Dead App Shims & Barrels | `components/apps/calendar/classic-calendar-app.tsx` (13L), `components/apps/todo/classic-todo-app.tsx` (13L), `components/animation/logo-orbit/index.ts` (5L), `components/animation/logos-carousel/index.ts` (5L), `components/shared/ui/modal/index.ts` (3L) | **39** | 1.1 | Zero callers — **delete** |
| **15 Dead shadcn/ui Wrappers** | `components/ui/chart.tsx` (332L), `carousel.tsx` (241L), `menubar.tsx` (230L), `context-menu.tsx` (188L), `calendar.tsx` (178L), `form.tsx` (172L), `empty.tsx` (139L), `navigation-menu.tsx` (121L), `breadcrumb.tsx` (102L), `drawer.tsx` (100L), `pagination.tsx` (99L), `input-otp.tsx` (70L), `toggle-group.tsx` (58L), `resizable.tsx` (38L), `hover-card.tsx` (28L), `sonner.tsx` (24L), `aspect-ratio.tsx` (6L) | **2,126** | 69.5 | **0 imports in `CMS/src/`**; deleting these also unlocks removing **12 unused npm dependencies**! |

### 5.2 Dead / Unlinked Workspace Routes (`CMS/src/app/(workspace)/`)

1. **35 Template UI-Kit Demo Pages (6,271 LOC)** shipped live inside the production workspace route tree (`ui-accordion`, `ui-alerts`, `ui-avatar`, `ui-badges`, `ui-breadcrumb`, `ui-buttons`, `ui-buttons-group`, `ui-cards`, `ui-clipboard`, `ui-collapse`, `ui-colors`, `ui-dragula`, `ui-dropdowns`, `ui-grid`, `ui-images`, `ui-lightbox`, `ui-modals`, `ui-nav-tabs`, `ui-offcanvas`, `ui-pagination`, `ui-popovers`, `ui-progress`, `ui-rangeslider`, `ui-typography`, `chart-apex`, `chart-c3`, `chart-flot`, `chart-js`, `chart-morris`, `data-tables`, `form-editors`, `form-elements`, `form-pickers`, `form-select2`, `tables-basic`) — `chart-morris/page.tsx:75` even ships a `setInterval`!
2. **Additional Unlinked Workspace Pages:** `/attendance-report` (406L), `/employee-report` (422L), `/vendor-dashboard` (214L, duplicated by `/vendor/dashboard`), `/me/lifecycle/terminations` (8L admin leak), `/me/recruitment/interview-rounds` (75L), `/me/recruitment/job-locations` (73L).
3. *Positive Check:* **0 `page.tsx` routes** are directly shadowed by `CMS/next.config.ts` `redirects()` (clean migration on previously redirected slugs).

### 5.3 Unused, Dead-Wrapper & Overlapping `package.json` Dependencies

- **8 Completely Unused Dependencies in `CMS/package.json` (0 imports anywhere):**
  `@astryxdesign/core`, `@astryxdesign/theme-neutral`, `@hookform/resolvers`, `@stylexjs/stylex`, `canvas-confetti`, `leaflet`, `react-fast-marquee`, `react-leaflet` (+ `@types/leaflet` in `devDependencies`).
- **12 Effectively Dead Dependencies in `CMS/package.json` (imported ONLY by the 15 orphaned `components/ui/*` files above):**
  `embla-carousel-react` (`ui/carousel.tsx`), `react-day-picker` (`ui/calendar.tsx`), `react-hook-form` (`ui/form.tsx`), `input-otp` (`ui/input-otp.tsx`), `react-resizable-panels` (`ui/resizable.tsx`), `vaul` (`ui/drawer.tsx`), `@radix-ui/react-aspect-ratio`, `@radix-ui/react-context-menu`, `@radix-ui/react-hover-card`, `@radix-ui/react-menubar`, `@radix-ui/react-navigation-menu`, `@radix-ui/react-toggle-group`.
- **Single-Purpose Heavy Bloat Packages in `CMS/package.json`:**
  - `three` (`^0.185.1`, ~650 KB!) — used **only** for a 3D otter animation on 404/error pages (`components/error-pages/compass-otter-scene.tsx`)!
  - `flatpickr` (`^4.6.13`) — imported **only** in `CMS/src/lib/init-dashboard.ts`!
  - `swiper` (`^12.1.2`) — imported **only** in 1 marketing animation component (`split-slide.tsx`), overlapping `embla-carousel-react`.
  - `recharts` (`^2.15.4`, 378 KB × 2 chunks) — used in only **2 widgets** (`hr/attrition.tsx`, `finance/spending.tsx`) while `apexcharts`/`react-apexcharts` powers 35+ charts!
  - `gsap` + `@gsap/react` (21 files) **AND** `motion` (40 files) — two heavy animation engines shipped simultaneously.
  - `socket.io-client` **AND** `pusher-js` — two realtime engines in `CMS/src/lib/socket.ts`.
- **Root `package.json` Hygiene Debt:**
  - Still named `"tanstack_start_ts"` with **11 leftover TanStack Start / Vite / Nitro packages** (`@tanstack/react-router`, `@tanstack/react-start`, `@tanstack/router-plugin`, `@tailwindcss/vite`, `@vitejs/plugin-react`, `vite`, `vite-tsconfig-paths`, `nitro`, `i18next`, `react-i18next`, `border-beam`).
  - **54 duplicated dependencies** declared in BOTH root `package.json` and `CMS/package.json`, with **36 active version drifts** (including `zod` `^3.24.2` vs `^4.6.7`, `lucide-react` `^0.575.0` vs `^1.60.0`, `react-hook-form` `^7.71.2` vs `^7.90.0`, `@radix-ui/*` 27 mismatched packages) — forcing duplicate module copies in `node_modules` and webpack graphs!
- **`server/package.json` Misplaced Dev Packages:** `@types/archiver`, `@types/compression`, `@types/multer`, and `prisma` CLI sit in production `dependencies` instead of `devDependencies`.

### 5.4 Unused / Orphaned Backend Routers, Files & Artifacts (`server/src/`)

1. **15 Mounted Express Routers with ZERO Frontend/Mobile Callers (2,164 LOC, 30 wasted `app.use()` mounts at `server/src/index.ts:1025-1064`):**
   `newsletter.routes.ts` (144L), `diagrams.routes.ts` (96L), `portfolio.routes.ts` (97L), `resume-builder.routes.ts` (96L), `spreadsheet.routes.ts` (115L), `retainer.routes.ts` (168L), `time-tracker.routes.ts` (165L), `restaurant-menu.routes.ts` (95L), `google-leads.routes.ts` (130L), `job-board.routes.ts` (280L), `ebook.routes.ts` (125L), `roadmap-central.routes.ts` (112L), `request-management.routes.ts` (122L), `sidebar-menu.routes.ts` (92L), `external-gateways.routes.ts` (327L). Every one is mounted **twice** (`/api/*` and `/api/v1/*`), adding middleware dispatch overhead on every unmatched request.
2. **12 Verified 0-Import Orphaned Server Files (1,192 LOC):**
   - `server/src/lib/seed-rbac.ts` (394L), `server/src/services/tenant-quota.service.ts` (179L — only referenced in dead JSON matrix!), `server/src/seed_invoice_902.ts` (157L), `server/src/seed_cms.ts` (47L)
   - **8 unimported module manifests (415L):** `modules/{backup-restore,internal-reminders,activity-logs,outbound-webhooks,public-api,two-factor-auth,notice-board,sms-gateway}/manifest.ts`.
3. **1.13 MB of Generated JSON Artifacts Checked Into `server/src/`:**
   - `server/src/discovered_endpoints.json` (**39,373 lines / 1,068.1 KB**)
   - `server/src/function_master_matrix.json` (**2,073 lines / 67.4 KB**) — move out of `server/src/` into `docs/` or build artifacts so `tsx watch` / `tsc` never scan/copy them.

---

## 6. Overlapping / Duplicated Code & Mega-Files Inventory

### 6.1 Top Mega-Files (>2,000 Lines — 43 in `CMS/src/` + 51 in `server/src/`)

| Layer | File Path | Lines | Size (KB) | Performance / Maintainability Impact |
| --- | --- | ---: | ---: | --- |
| **CMS** | `CMS/src/components/chat/unified-chat-app.tsx` | **15,562** | **676.9** | Single 15.5K-line client component with 10 `setInterval` timers + 2 `refetchInterval` hooks; massive webpack compile & parse cost |
| **CMS** | `CMS/src/app/(workspace)/verticals/pack-builder/page.tsx` | 4,903 | 214.4 | Monolithic vertical studio (plus `hospitality` 4,267L, `fleet-ops` 4,154L, `healthcare` 4,130L, `education` 3,802L) |
| **CMS** | `CMS/src/app/(workspace)/hr/leave/encashment-compoff/page.tsx` | **4,324** | 185.5 | Single monolithic client page (+ 1,556L `/me/leave/encashment-compoff/page.tsx`) |
| **CMS** | `CMS/src/components/super/integrations/PlatformIntegrationsStudio.tsx` | 4,070 | 217.4 | Monolithic integrations component |
| **CMS** | `CMS/src/app/(workspace)/hr/employees/[id]/page.tsx` | **3,847** | 190.5 | 17-tab monolith (+ `employees/[id]/edit/page.tsx` 2,228L + `employees/new/page.tsx` 2,143L + `employees/page.tsx` 2,132L = **10,350 LOC across 4 employee pages**) |
| **CMS** | `CMS/src/app/(workspace)/accounting/page.tsx` | **3,315** | 157.6 | Monolithic finance page |
| **CMS** | `CMS/src/app/(workspace)/hr/meetings/page.tsx` | 3,123 | 131.6 | Monolithic meetings page |
| **CMS** | `CMS/src/app/(workspace)/hr/settings/page.tsx` | **3,074** | 136.2 | Monolithic settings page overlapping `tenant-system-settings-console.tsx` (**2,583L**) |
| **CMS** | `CMS/src/components/layout/WorkspaceShell.tsx` | **2,748** | **140.2** | **Loaded on ALL 625 workspace pages!** Embeds 65+ static icons, 150+ search items (many pointing to redirected legacy URLs), command palette, subscription guards, impersonation banner, and `useRouterState()` |
| **CMS** | `CMS/src/components/dreams-sidebar.tsx` | **1,736** | 69.2 | **Loaded on ALL 625 workspace pages!** Statically imports `report-view.tsx` (1,632L) pulling in the 2.45 MB `EmptyState` chunk |
| **CMS** | `CMS/src/app/(workspace)/hr/payroll/runs/[id]/page.tsx` | 2,112 | 96.9 | Payroll run detail monolith (+ `hr/payroll/payslips/page.tsx` 1,831L, `hr/leave/applications/page.tsx` 2,053L, `hr/attendance/records/page.tsx` 1,993L) |
| **Server** | `server/src/routes/super.routes.ts` | **7,030** | 270.0 | Monolithic Express router |
| **Server** | `server/src/services/leave-encashment-compoff.service.ts` | **6,868** | 242.4 | 38 unbounded `findMany()` + 5 N+1 loops |
| **Server** | `server/src/routes/chat.routes.ts` | 6,360 | 235.1 | Monolithic chat router |
| **Server** | `server/src/routes/hr-payroll.routes.ts` + `payroll.routes.ts` | **5,433 + 2,965** | 312.0 | **Competing dual payroll routers** (+ `paydesk-payroll.service.ts` 5,010L + `payroll-orchestrator.service.ts` 2,304L) |
| **Server** | `server/src/routes/workspace.routes.ts` | 4,637 | 170.9 | 21 unbounded `findMany()` |
| **Server** | `server/src/routes/auth.routes.ts` | 4,038 | 154.8 | Houses 2,013 ms `/auth/me` handler |
| **Server** | `server/src/routes/employee-self-service.routes.ts` | 3,442 | 120.6 | Houses 2,448 ms `/me/dashboard` handler + 24 unbounded `findMany()` |

### 6.2 Overlapping Backend Route Stacks & Frontend Duplicates

- **Overlapping Express Backend Domains (`200 route files / 3,091 endpoints`):**
  - **Payroll (10 route files, 12,672 LOC):** `hr-payroll.routes.ts` (5,433L), `payroll.routes.ts` (2,965L), `payroll-phase1.routes.ts` (791L), `paydesk-payroll.routes.ts` (714L), `me-payroll.routes.ts` (616L), `payroll-cycles.routes.ts` (591L), `contract-billing.routes.ts` (525L), `statutory-registers.routes.ts` (374L), `bank-disbursement.routes.ts` (357L), `statutory-returns.routes.ts` (316L).
  - **Attendance (9 route files, 10,534 LOC):** `biometric.routes.ts` (2,783L), `hr-attendance.routes.ts` (2,498L), `attendance.routes.ts` (1,154L), `timesheets.routes.ts` (1,002L), `shifts.routes.ts` (790L), `smart-attendance.routes.ts` (766L), `field-operations.routes.ts` (688L), `me-attendance.routes.ts` (488L), `attendance-verification.routes.ts` (365L).
  - **Employees (4 route files, 5,521 LOC):** `employee-self-service.routes.ts` (3,442L), `employees.routes.ts` (1,371L — mounted as a **4-prefix fallback** behind `hrEmployeesRouter` at `server/src/index.ts:825-826`), `hr-employees.routes.ts` (537L), `hr-profile-changes.routes.ts` (171L).
  - **Recruitment (5 route files, 5,995 LOC):** `hr-recruitment.routes.ts` (3,062L) + overlapping `recruitment.routes.ts` (1,595L) + `preboarding-bgv.routes.ts` (821L) + `job-board.routes.ts` (280L) + `me-recruitment.routes.ts` (237L).
  - **Email/Mail (5 route files, 5,561 LOC):** `user-email-accounts.routes.ts` (1,924L), `user-email-features.routes.ts` (1,779L), `mail.routes.ts` (868L), `hr-mail-templates.routes.ts` (817L), `email.routes.ts` (173L).
  - **Leave (4 files, 4,938 LOC)** · **Files/Media/Storage (6 files, 4,895 LOC)** · **Dashboard (3 files, 3,486 LOC)** · **Documents (5 files, 3,817 LOC)** · **Projects (3 files, 6,582 LOC)**.
  - **Excessive Multi-Prefix Alias Mounting (`server/src/index.ts:754-1080`):** e.g., `awardsRouter` mounted **6×** (L830-835), `outboundWebhooksRouter` mounted **5×** (L901-905), `hrProfileChangesRouter` mounted **4×** (L801-804).
- **Overlapping Frontend Files & Abstractions:**
  - Duplicate `cn()` utilities: `CMS/src/lib/utils.ts` AND `CMS/src/utils/cn.ts`.
  - Duplicate API clients: `CMS/src/lib/api.ts` AND `CMS/src/lib/paydesk-api.ts`.
  - 4 competing sidebar components (`dreams-sidebar.tsx`, orphaned `portal-sidebar.tsx`, `projects-left-sidebar.tsx`, `ui/sidebar.tsx`).
  - 33 separate `*dashboard*/page.tsx` routes and 53 payroll/payslip pages (see `07_PAGE_CONSOLIDATION_AND_SIMPLIFICATION.md` for full IA consolidation map).

---

## 7. React / Next.js Runtime & Backend Prisma Bottlenecks

### 7.1 Frontend React / Next.js Runtime Bottlenecks

1. **96.3% Client-Side Pages (`602 / 625` workspace pages are `'use client'`):** Almost zero React Server Component (RSC) streaming or server-side data prefetching; users get blank/skeleton screens until 4–5.5 MB JS downloads, hydrates, executes `/auth/me` (2s), and fetches Wave 2 APIs.
2. **Dev Server Forces `--webpack` Over Turbopack (`CMS/package.json:9`):** `"dev": "node --no-experimental-webstorage ../node_modules/next/dist/bin/next dev -p 3000 --webpack"` forces Webpack on Next.js 16.5.3 despite `turbopack: { root }` already configured in `next.config.ts:27`. Combined with missing `experimental.optimizePackageImports` (`lucide-react`, `recharts`, `date-fns`, `@radix-ui/*`), Webpack parses the full barrel graph per route and grew to **25.96 GB RAM (PID 5692)** under multi-route navigation.
3. **`useRouterState()` Triggers Full `WorkspaceShell` Re-Render on Every Query Param Change (`CMS/src/lib/router-compat.tsx:89-99`):** Even when `WorkspaceShell.tsx:456` calls `useRouterState({ select: (r) => r.location.pathname })`, `router-compat.tsx:91` unconditionally invokes `useSearchParams()`, forcing `<Suspense>` around the entire workspace and re-rendering the 2,748-line `WorkspaceShell` + 1,736-line `DreamsSidebar` on every `?tab=` or `?page=` change.
4. **3 Permanent Sub-Second `setInterval` Loops Running Forever on Every Page:**
   - `CMS/src/components/calling/floating-mini-call-widget.tsx:53`: `setInterval(checkRoute, 400)` (mounted globally in `AppProviders`!)
   - `CMS/src/components/calling/floating-mini-call-widget.tsx:112`: `setInterval(streamSync, 600)` (runs forever **even with no active call**!)
   - `CMS/src/lib/useAppConfig.ts:351`: `setInterval(handlePathChange, 400)` (polls `window.location.pathname` instead of Next.js `usePathname()`, and tears down/re-adds 4 window listeners on every navigation!).
5. **1-Second Full-Page Re-Render Loops:**
   - `CMS/src/app/(workspace)/me/dashboard/page.tsx:121`: `setInterval(() => setNowTick(Date.now()), 1000)` sits at the root of the **984-line** dashboard page, re-rendering the entire component tree (KPIs, ApexCharts, widgets, tables) every single second! Same pattern at `CMS/src/app/(workspace)/me/attendance/page.tsx:186`. Extract the live punch timer into a tiny isolated `<LivePunchClock />` leaf component.
6. **Broken Context Memoization & Global DOM MutationObservers / TreeWalkers:**
   - `CMS/src/context/workspace-settings-context.tsx:267-279,456`: Creates fresh `system`, `brand`, `currency`, `workingDays` object literals every render and passes them into `useMemo`'s dependency array — **invalidating `useMemo` on every render** of the root provider!
   - `CMS/src/context/workspace-settings-context.tsx:317-344`: Walks **every text node in `document.body`** via `document.createTreeWalker` on **every route change**, even when `targetLang === "en"`.
   - `CMS/src/context/incoming-call-context.tsx:769`: `<IncomingCallContext.Provider value={{ ... }}>` passes an unmemoized inline object literal at the RootLayout level.
   - `CMS/src/app/layout.tsx:167`: Attaches a `MutationObserver` on `document.documentElement` (`subtree: true, childList: true, attributes: true`) during the critical initial 4 seconds of hydration, burning main-thread CPU on every hydrated node.
7. **Aggressive Polling Inventory (`43` React Query `refetchInterval` + `38` `setInterval`):**
   - `hr-widgets-deck.tsx:36`, `me-widgets-deck.tsx:88`, `finance-widgets-deck.tsx:30`, `sales-crm-widgets-deck.tsx:25`: **`20s` polling** (hitting 603–901 ms endpoints!)
   - `hrm-dashboard/page.tsx:89`, `me/dashboard/page.tsx:131`, `me/attendance/page.tsx:200`, `hr/attendance/matrix/page.tsx:163`, `sales-dashboard/page.tsx:49,64,77,89` (**4× simultaneous 30s polls!**), `crm-dashboard`, `pos-dashboard`, `inventory-dashboard`, `project-dashboard`: **`30s` polling**
   - `hr/attendance/live/page.tsx:62` & `unified-chat-app.tsx:2312`: **`10s` polling**; `tenant/audit-logs/page.tsx:64`, `integrations/page.tsx:131,162`, `cronjob/page.tsx:215,239`: **`10s–15s` polling** (almost none specify `refetchIntervalInBackground: false`!).
8. **Global `images: { unoptimized: true }` (`CMS/next.config.ts:9`):** Disables Next.js automatic AVIF/WebP conversion and responsive resizing across the entire app.

### 7.2 Backend Express & Prisma Bottlenecks

1. **76 Verified Prisma N+1 / Sequential Loop Hotspots in HR/Payroll/Attendance:**
   - **P0 — `server/src/services/employee.service.ts:416,1172-1215`:** `setEmployeeMetadata` runs 44–66 sequential `findFirst`/`upsert` calls inside `createEmployeeAtomic`'s 5,000ms `$transaction` → causes live `POST /api/hr/employees` timeout failure! Fix: batch `findMany({ where: { label: { in: keys } } })` + `createMany` / `Promise.all` outside or in 2 bulk queries.
   - **P0 — `server/src/routes/attendance.routes.ts:758-785`:** `while (cur <= endDay) { for (const emp of employees) { await attendance.findUnique; await leaveRequest.findFirst; await attendance.upsert; } }` — **O(Days × Employees × 3)** sequential queries (**45,000 queries** for 500 employees over 30 days!).
   - **P0 — `server/src/services/attendance-automation.service.ts:194-216, 255-275, 392-426`:** 3 nightly cron methods iterate `for (const emp of employees)` executing 2–3 sequential queries per employee instead of bulk prefetch + `createMany({ skipDuplicates: true })`.
   - **P1 — `server/src/routes/hr-attendance.routes.ts:739-765`:** Bulk attendance save runs `2 × N` sequential `findUnique` + `upsert` inside `$transaction`.
   - **P1 — `server/src/services/payroll-orchestrator.service.ts:862, 1666-1700`:** Sequential `payslip.create` + `payrollSnapshot.create` loop and `4 × N` sequential loan/installment queries per payslip inside finalize `$transaction`.
   - **P1 — `server/src/services/paydesk-payroll.service.ts:1321, 3057, 4059, 4361, 4594, 4790`:** Sequential loops creating variable inputs, updating payslips, upserting GL mappings, and resolving Chart of Accounts one by one.
2. **479 Unbounded `findMany()` Calls (Zero `take` Limit) Across Hot HR/Payroll Files:**
   Led by `paydesk-payroll.service.ts` (**65**), `leave-encashment-compoff.service.ts` (**38**), `hr-payroll.routes.ts` (**35**), `leave.service.ts` (**34**), `employee-self-service.routes.ts` (**24**), `hr-recruitment.routes.ts` (**23**), `hr-training.routes.ts` (**23**), `workspace.routes.ts` (**21**), `hr-lifecycle.routes.ts` (**21**), `hr-attendance.routes.ts` (**20**), `hr-documents.routes.ts` (**19**), `payroll.routes.ts` (**16**), `dashboard.routes.ts` (**13**). Notably `hr-dashboard.routes.ts:47-105` fetches ALL employees + 5 days of ALL attendance rows into Node memory just to compute counts instead of `prisma.employee.groupBy()`!
3. **Backend Constant DB Polling & 5-Second Maintenance Cache TTL:**
   - `server/src/index.ts:1354-1367`: 4 background workers poll PostgreSQL continuously (`OutboxService` **3s**, `MailBackgroundWorker` **3s**, `EmailOutboxService` **5s**, `WebhookRetryWorker` **5s**) + `ChatScheduledMessages` **30s** + 15 managed cron jobs (~1.1 DB queries/sec at zero traffic).
   - `server/src/middleware/maintenance.ts:19`: `CACHE_TTL_MS = 5000` causes **3 parallel Supabase queries** every 5 seconds on the hot API request path despite `invalidateMaintenanceCache()` already existing at line 65.
4. **Prisma Schema Index Audit (`server/prisma/schema.prisma`, 446 models / 11,123 lines):**
   Core models are generally well-indexed, with **3 high-impact missing composite indexes**:
   - `Payslip`: add `@@index([tenantId, periodYear, periodMonth])` and `@@index([tenantId, employeeId, periodYear, periodMonth])`
   - `Notification`: add `@@index([tenantId, userId, createdAt])`
   - `Attendance`: add `@@index([tenantId, date, status])`

---

## 8. Prioritized Speedup Plan (Quick Wins vs Structural Fixes)

### Phase A — Quick Wins (1–3 Days · Highest ROI · Zero Breaking Changes)

| # | Action | Exact Files to Change | Quantified Impact |
| --- | --- | --- | --- |
| **Q1** | **Kill the 2.45 MB `EmptyState` chunk on every workspace route:** Move `getEffectiveReportRoles` + `isUserAuthorizedForReport` out of `report-view.tsx` into `lib/report-access.ts`; replace eager 179-SVG `Map` in `empty-states/resolve-illustration.ts` with `next/dynamic` per-illustration or lightweight static `<img src="/empty-states/{name}.svg">` | `dreams-sidebar.tsx:9`, `report-view.tsx:52`, `realtime-notification-drawer.tsx:25`, `empty-states/index.ts`, `resolve-illustration.ts` | **-2,447.7 KB (-61.5%) production JS on ALL 625 workspace routes** |
| **Q2** | **Delete 1.7 MB unused render-blocking CSS + 3 redundant icon fonts from WorkspaceLayout:** Remove FontAwesome (0 uses), Tabler (migrate 3 files), Lucide static font (migrate 6 files to `lucide-react`), and eliminate `bootstrap-dashboard.css` (migrate 12 files to Tailwind) | `CMS/src/app/(workspace)/layout.tsx:20-26` | **-1,691 KB (-60%+) render-blocking CSS & -955 KB WOFF2 fonts on every page** |
| **Q3** | **Lazy-load `exceljs` + `jspdf` inside export handlers:** Convert static top-level imports in `export-utils.ts:1-3` and `hr/attendance/records/page.tsx` to `const ExcelJS = (await import("exceljs")).default` inside click handlers | `CMS/src/lib/export-utils.ts:1-3`, `hr/attendance/records/page.tsx` | **-1.67 MB production JS on `/hr/employees` (`5.46 MB → 3.79 MB`) & `/hr/attendance`** |
| **Q4** | **Fix `POST /api/hr/employees` P0 timeout + batch `setEmployeeMetadata`:** Fetch existing custom fields in 1 `findMany`, create missing in 1 `createMany`, upsert values via `Promise.all` outside or at end of transaction | `server/src/services/employee.service.ts:416,1172-1215` | **`POST /api/hr/employees`: 10.5–16.8s CRASH → <400 ms 201 OK** |
| **Q5** | **Eliminate duplicate `calls/pending` & `workspace/subscription` + remove 3 forever 400ms/600ms timers:** Wrap `calls/pending` in TanStack Query (`staleTime: 60s`, disabled when Socket.IO is connected, guarded off non-workspace routes); unify all 6 `/workspace/subscription` callers onto 1 shared `useWorkspaceSubscription()` hook (`staleTime: 5m`); replace `FloatingMiniCallWidget` & `useAppConfig` `400ms/600ms` timers with Next.js `usePathname()` & event-driven mount | `incoming-call-context.tsx:740-769`, `WorkspaceShell.tsx:648`, `tenant/dashboard/page.tsx:99`, `floating-mini-call-widget.tsx:53,112`, `useAppConfig.ts:351` | **-2 to -4 wasted API calls per page mount; zero idle 400ms/600ms main-thread timers** |
| **Q6** | **Add short-TTL in-memory caching on 4 hot read-mostly backend endpoints + raise maintenance TTL:** Cache `/api/auth/me` (15–30s keyed by `userId+tenantId+permissionVersion`, invalidated on role/module change), `/api/public/workspace` (5m by host), `/api/v1/public/app-config` (2m by host+scope), `/api/addons/entitlements` (60s + slim payload), and raise `maintenance.ts:19` `CACHE_TTL_MS` from `5s → 60s` | `auth.routes.ts:2150`, `workspace-routing.routes.ts:81`, `app-config.routes.ts:34`, `addons.routes.ts`, `maintenance.ts:19` | **`/api/auth/me`: 2,013ms → <50ms; `/public/workspace` & `app-config`: 1,100ms → <15ms; cuts cold LCP by 3–5s!** |
| **Q7** | **Enable `experimental.optimizePackageImports`, drop `--webpack` in dev, lazy-load marketing `Navbar`/`Footer`/`Lenis`:** Add `optimizePackageImports: ["lucide-react","date-fns","recharts","@radix-ui/react-icons"]` in `CMS/next.config.ts`; switch `CMS/package.json` `dev` script to Turbopack (`next dev -p 3000`); dynamically import `Navbar`, `Footer` (in `AppShell.tsx`) and `ReactLenis` (in `smooth-scroll.tsx`) only on marketing routes | `CMS/next.config.ts`, `CMS/package.json:9`, `AppShell.tsx:4-5`, `smooth-scroll.tsx:2` | **Dev RAM: 25.96 GB → <3 GB; faster cold compiles; leaner workspace RootLayout** |
| **Q8** | **Fix `me/dashboard` 1-second full-page re-render + `WorkspaceSettingsProvider` broken `useMemo` & English `TreeWalker`:** Extract `nowTick` into `<LivePunchClock />`; wrap `system`/`brand`/`currency` in `useMemo` and skip `collectTextNodes()` when `targetLang === "en"` and `originalTextMapRef` is empty; set `refetchIntervalInBackground: false` on all 43 polling queries (and increase `20s/30s` dashboard polls to `60s–120s` or WebSocket invalidation) | `me/dashboard/page.tsx:121`, `me/attendance/page.tsx:186`, `workspace-settings-context.tsx:267,317,456` | **Eliminates 60 full-page React renders/min on `/me/dashboard` and ~70% idle DB polling load** |

### Phase B — Structural Fixes (1–3 Weeks · Long-Term Scalability & Maintainability)

| # | Initiative | Scope & Exact Targets | Expected Impact |
| --- | --- | --- | --- |
| **S1** | **Collapse 6-Way Bootstrap Waterfall into 1 `/api/v1/workspace/bootstrap` Endpoint** | Merge `/auth/me` (slimmed permissions), `/public/workspace`, `/v1/public/app-config`, `/workspace/system-settings/public`, `/workspace/subscription`, `/addons/entitlements` (slugs only, not 101.8 KB catalog!), `/pusher/config`, `/system/maintenance-status`, and `/v1/public/version-policy` into **1 cached bootstrap response (<15 KB, <80 ms)** | **Mount API calls: `16–18 → 3–4` (-78%); eliminates the entire 2-wave serial stall** |
| **S2** | **Paginate & SQL-Aggregate Heavy HR/Employee Endpoints + Add 3 Composite Indexes** | Add server-side pagination (`page`/`limit=25`) to `/api/v1/hr/attendance/matrix` (`hr-attendance.routes.ts:225`); collapse 7 sequential DB waves in `/api/me/dashboard` (`employee-self-service.routes.ts:441`) into 2 parallel batches; replace 9 unbounded `findMany()` in `hr-dashboard.routes.ts:47-105` with `groupBy`/`count`; refactor `attendance.routes.ts:758`, `attendance-automation.service.ts:194,392`, and `payroll-orchestrator.service.ts:862,1666` to bulk `createMany`/set queries; add 3 composite Prisma indexes | **`/api/v1/hr/attendance/matrix`: 2,711ms / 136 KB → <250ms / 25 KB; `/api/me/dashboard`: 2,448ms → <350ms; safe to 5,000+ employees** |
| **S3** | **Purge Verified Dead Code, Unused Packages, Demo Pages & Duplicate `public/` Assets** | Delete 48 orphaned CMS files (`11,769 LOC`), 35 UI-kit demo pages (`6,271 LOC`), 15 unused Express routers (`2,164 LOC`), 12 orphaned server files (`1,192 LOC`), 20 dead CMS deps + 11 legacy TanStack/Vite root deps + 36 root/CMS version drifts, `server/src/discovered_endpoints.json` (`1.07 MB`), and deduplicate `CMS/public/assets` vs `ui-assets` (`~85 MB` recoverable) | **-21,396 LOC dead code, -31 packages, -85 MB static repo bloat, faster `tsc` & Docker/Vercel builds** |
| **S4** | **Split Mega-Files & Decouple `WorkspaceShell` from `useSearchParams()`** | Remove `router-compat.tsx` `useSearchParams()` dependency from `WorkspaceShell.tsx`; dynamically load `CommandDialog`, `AICopilotWidget` (1,051L), `RetailHeaderTools` (only if `isPosEntitled`), `FullScreenIncomingCall`, and `RealtimeNotificationDrawer` content on interaction; split `unified-chat-app.tsx` (15,562L), `WorkspaceShell.tsx` (2,748L), `hr/employees/[id]/page.tsx` (3,847L), `hr/settings/page.tsx` (3,074L), and consolidate dual chart (`recharts` → `apexcharts`), animation (`gsap` → `motion`), and realtime (`socket.io` vs `pusher`) libraries | **Workspace shell chunk: ~297 KB → <120 KB; eliminates TBT >500ms; cuts cold compilation RAM dramatically** |
| **S5** | **Adopt Server Components (`RSC`) for Initial Workspace Data & Enable Next.js Image Optimization** | Convert top-level dashboard/directory routes to thin RSC wrappers prefetching initial data into TanStack Query `HydrationBoundary`; remove `images.unoptimized: true` (`CMS/next.config.ts:9`); consolidate overlapping Express route stacks (10 payroll → 3, 9 attendance → 3, 5 recruitment → 2) | **Production LCP: `4.7–12.3s → <1.5s`; TBT: `460–928ms → <120ms`** |

### Projected Before → After Performance Budget (After Phase A + Phase B)

| Metric | Measured Baseline (Today) | Target After Phase A (Quick Wins) | Target After Phase B (Structural) |
| --- | --- | --- | --- |
| **Production JS / Workspace Page** | **3.95 – 5.46 MB** | **1.45 – 1.85 MB** (`-63%`) | **< 650 KB** (`-85%`) |
| **Render-Blocking CSS / Page** | **2.82 MB** | **~900 KB** (`-68%`) | **< 180 KB** (`-93%`) |
| **API Calls on Page Mount** | **16 – 18 (2 serial waves)** | **11 – 13 (0 duplicates)** | **3 – 4 (1 parallel wave)** |
| **Median `/api/auth/me` Latency** | **2,013 ms** | **< 50 ms** (cached) | **< 40 ms** (in bootstrap) |
| **Median `/api/me/dashboard` Latency** | **2,448 ms** | **~1,100 ms** | **< 350 ms** |
| **Median `/api/v1/hr/attendance/matrix`** | **2,711 ms (136 KB)** | **~900 ms** | **< 250 ms (paginated)** |
| **Warm Page LCP (Dashboards)** | **4.7 – 12.3 s** | **1.8 – 2.8 s** | **< 1.5 s** |
| **Total Blocking Time (TBT)** | **265 – 1,560 ms** | **< 250 ms** | **< 120 ms** |
| **Dev Server Peak RAM (`next dev`)** | **25.96 GB (OOM risk)** | **< 4 GB** (Turbopack) | **< 2.5 GB** (consolidated IA) |
