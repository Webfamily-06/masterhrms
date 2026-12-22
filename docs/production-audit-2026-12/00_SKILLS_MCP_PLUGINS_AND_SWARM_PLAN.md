# MasterHRMS Production Readiness Audit — Verified Skills, MCPs, Plugins & Swarm Execution Charter

**Date:** 2026-12-22  
**Target Workspace:** `default-tenant` (`tenant-default-001` — TSV GLOBAL SOLUTIONS PVT LTD)  
**Live Local Endpoints:** CMS `http://default-tenant.localhost:3000` (HTTP 200) | API `http://localhost:4000` (Healthy)  
**Measured Route Footprint:** **625 total workspace pages** (`221` HR `/hr/*` · `102` Employee `/me/*` · `33` Tenant `/tenant/*` · `269` ERP/POS/CRM/Finance/Apps)

---

## 1. Verified Skills Inventory (Relevant to This Mission)

| Category | Skill Name | Verified Path / Availability | Assigned Swarm Role(s) | Exact Purpose in Audit |
| --- | --- | --- | --- | --- |
| **Swarm Orchestration** | `swarm` (`native_swarm`) | Built-in (`SKILL.md` verified) | Coordinator | Multi-agent board coordination, sharded pools (`emp-1..5`, `bench-1..5`), peer handoffs |
| **Swarm UI & Health** | `swarm_pane` & `swarm_monitor` | Built-in (`SKILL.md` verified) | Coordinator, `monitor` | Live Overview `plan.json`, screenshot timeline, automatic stall detection |
| **Browser Automation** | `playwright-cli` & `webapp-testing` | Installed (`node_modules/playwright` verified) | `tenant-agent`, `hr-core`, `hr-payroll`, `hr-talent`, `emp-1..5` | Isolated headless Chromium end-to-end flow execution, console/network capture, screenshots |
| **Browser Diagnostics & Perf** | `chrome-devtools` (`chrome-devtools-plugin`) | Installed plugin + MCP verified | `perf-auditor` | Lighthouse audits, Performance Traces (LCP/FCP/CLS/TBT), network waterfall & bundle latency |
| **UX & Flow Audit** | `ux-audit`, `ux-flow`, `web-design-guidelines`, `ui-review`, `ui-a11y` | Installed skills | `ia-optimizer`, `hr-payroll`, `emp-1..5` | Touchpoint reduction, Nielsen heuristics, Hick's/Jakob's law checks, form & settings consolidation |
| **Performance & Code Quality** | `performance-engineer`, `web-perf`, `code-reviewer`, `simplify-code` | Installed skills | `perf-auditor`, `ia-optimizer` | Unused code, duplicate/overlapping routes & components, N+1/waterfall query detection |
| **Competitive Research** | `search-specialist`, `competitor-analysis`, `product-manager` | Installed skills + `search_web` | `bench-1..5` | Deep-dive workflow comparison across Keka, Zoho People, Rippling, Darwinbox, BambooHR/Gusto |
| **Verification & Reporting** | `verification-before-completion`, `planning-with-files` | Installed skills | `verifier` | Evidence-based bug validation, deduplication, and master production readiness report compilation |

---

## 2. Verified MCP Servers Inventory

| MCP Server | Status | Assigned Agent(s) | Role in This Mission |
| --- | --- | --- | --- |
| `chrome-devtools-mcp` | **Active (Verified)** | `perf-auditor` (exclusive owner to prevent tab collisions) | `lighthouse_audit`, `performance_start_trace`/`stop_trace`, `list_network_requests`, `list_console_messages`, `take_heapsnapshot` |
| `playwright` (MCP) + local `node_modules/playwright` | **Active (Verified)** | `tenant-agent`, `hr-core`, `hr-payroll`, `hr-talent`, `emp-1..5` (each launches isolated Playwright Chromium via `node_modules/playwright` for zero contention) | Real interactive E2E browser execution across Tenant, HR, and 5 concurrent Employee personas |
| `io-github-thedaviddias-front-end-checklist` | **Available** | `perf-auditor`, `ia-optimizer` | Front-end performance, bundle, accessibility, and production readiness rule checks |
| `graphify` | **Available** | `perf-auditor`, `ia-optimizer` | Codebase dependency graph inspection for dead/orphaned modules and overlapping routes |
| `prisma` / `supabase` | **Available (Read-Only Only)** | Strictly **read-only** inspection if needed | Verify schema/data state without mutating production tables |
| `context7` / `search_web` | **Available** | `bench-1..5` | Live web research into top 5 HRMS competitors' current 2025–2026 UX flows |
| *(Out of Scope for This Mission)* | `figma`, `postman`, `rea`, `sentry`, `vercel-plugin`, `whywontai`, `uiable`, `google-health-developer` | Not invoked | Excluded to keep execution focused and lean |

---

## 3. Verified Installed Plugins Inventory

| Plugin | Status | Used For |
| --- | --- | --- |
| `chrome-devtools-plugin` | Installed & Active | Powers `chrome-devtools` skill + `chrome-devtools-mcp` performance/Lighthouse/trace auditing |
| `modern-web-guidance-plugin` | Installed | Modern React/Next.js performance, hydration, and bundle best-practice checks |
| `browse` | Installed | Live web inspection support for competitor research |
| `coderabbit` / `ponytail` | Installed | Dead-code, complexity-cut, and code-debt audit heuristics |
| `supabase` / `vercel-plugin` | Installed | Deployment/runtime awareness (no unapproved production pushes or DB mutations) |

---

## 4. Swarm Roster & Zero-Collision Ownership Matrix (18 Agents + Monitor)

| Thread | Worker Name | Scope & Live Flows Owned | Deliverable Markdown File |
| --- | --- | --- | --- |
| **1. Tenant Admin Flow** | `tenant-agent` | Tenant Admin (`company@masterhrms.com`): Workspace Dashboard, Org Setup, Branches/Depts/Designations, Roles/Users, Modules, Policies, Billing/Settings, Approvals oversight | `docs/production-audit-2026-12/01_TENANT_ADMIN_FLOW_AUDIT.md` |
| **2. HR End-to-End Flows** | `hr-core` | HR (`hr@masterhrms.com`): Employee creation (`[SWARM-AUDIT]` test user), Onboarding, Directory, Attendance, Shifts, Regularization, WFH, Leave Policies/Balances/Approvals | `docs/production-audit-2026-12/02_HR_CORE_ATTENDANCE_LEAVE_AUDIT.md` |
| **2. HR End-to-End Flows** | `hr-payroll` | HR Payroll E2E: Structures, Components, Employee Salaries, Variable Inputs, Runs, Off-Cycle, Simulator, Approvals, Disbursements, Payslips, Statutory (PF/ESIC/TDS/Forms), F&F + **3-Step Simple Payroll Redesign** | `docs/production-audit-2026-12/03_HR_PAYROLL_FLOW_AND_SIMPLIFICATION.md` |
| **2. HR End-to-End Flows** | `hr-talent` | HR Talent & Lifecycle E2E: Recruitment (ATS/Jobs/Pipeline/Interviews/Offers), Performance/OKRs/Appraisals, Training/LMS, Assets, Promotions/Transfers/Warnings, Resignations/Exit Checklist & Clearance | `docs/production-audit-2026-12/04_HR_TALENT_ASSETS_EXIT_AUDIT.md` |
| **3. 5x Employee Flows** | `emp-1` | Employee Portal (`/me/*`): Onboarding, Profile, Attendance Web Check-In/Out, Matrix, Regularization, Shifts/Swaps, WFH, Overtime | `docs/production-audit-2026-12/05_EMP_1_ATTENDANCE_ONBOARDING.md` |
| **3. 5x Employee Flows** | `emp-2` | Employee Portal (`/me/*`): Leave Application, Balances, Comp-Off, Holidays, Org Chart/Directory, Manager/Team Hub & Approvals | `docs/production-audit-2026-12/05_EMP_2_LEAVE_APPROVALS.md` |
| **3. 5x Employee Flows** | `emp-3` | Employee Portal (`/me/*`): Payslips, Salary Structure, Tax Declarations, Reimbursements/Loans, Benefits/EWA, HR Letters/Documents & Acknowledgements | `docs/production-audit-2026-12/05_EMP_3_PAYROLL_DOCS_BENEFITS.md` |
| **3. 5x Employee Flows** | `emp-4` | Employee Portal (`/me/*`): Performance Goals/OKRs, Reviews/Appraisals, Feedback, Skills/Career, Training/LMS, Certifications, Engagement & Awards | `docs/production-audit-2026-12/05_EMP_4_PERFORMANCE_TRAINING.md` |
| **3. 5x Employee Flows** | `emp-5` | Employee Portal (`/me/*`): My Assets & Requests, Helpdesk Tickets, Resignation/Exit Checklist, Business Trips/Complaints, Common Apps (Chat, Calendar, To-do, Mail) | `docs/production-audit-2026-12/05_EMP_5_ASSETS_EXIT_APPS.md` |
| **4. 5x Competitor Benchmarks** | `bench-1` | Deep-dive **Keka HR** vs MasterHRMS (Payroll simplicity, Attendance/Leave, ESS, Settings UX) | `docs/production-audit-2026-12/06_BENCH_1_KEKA_HR.md` |
| **4. 5x Competitor Benchmarks** | `bench-2` | Deep-dive **Zoho People & Zoho Payroll** vs MasterHRMS (Modular HR, Onboarding, LMS, Settings) | `docs/production-audit-2026-12/06_BENCH_2_ZOHO_PEOPLE.md` |
| **4. 5x Competitor Benchmarks** | `bench-3` | Deep-dive **Rippling** vs MasterHRMS (Unified employee graph, 1-click Onboarding/Offboarding, Assets/IT) | `docs/production-audit-2026-12/06_BENCH_3_RIPPLING.md` |
| **4. 5x Competitor Benchmarks** | `bench-4` | Deep-dive **Darwinbox** vs MasterHRMS (Enterprise India/APAC HRMS, Exit/Clearance, Helpdesk, Mobile ESS) | `docs/production-audit-2026-12/06_BENCH_4_DARWINBOX.md` |
| **4. 5x Competitor Benchmarks** | `bench-5` | Deep-dive **BambooHR & Gusto** vs MasterHRMS (Ultra-simple HR IA, 3-step Payroll UX, minimal clicks) | `docs/production-audit-2026-12/06_BENCH_5_BAMBOOHR_GUSTO.md` |
| **5. IA & Page Consolidation** | `ia-optimizer` | Audit all 221 HR + 102 Employee + 33 Tenant pages → Single-Page Tabbed Settings/Master Consolidation Blueprint & Click/Touchpoint Reduction Plan | `docs/production-audit-2026-12/07_PAGE_CONSOLIDATION_AND_SIMPLIFICATION.md` |
| **6. Speed & Dead Code** | `perf-auditor` | Chrome DevTools MCP Lighthouse + Performance Traces (LCP/FCP/TBT/API waterfalls) + Static Unused Code, Duplicate Pages & Overlapping API/Component Audit | `docs/production-audit-2026-12/08_PERFORMANCE_SPEED_AND_DEAD_CODE_AUDIT.md` |
| **7. Master QA Compiler** | `verifier` | Cross-verify all 16 reports, deduplicate P0/P1/P2 defects, verify critical blockers, and compile the executive go-live readiness dossier | `docs/production-audit-2026-12/MASTER_PRODUCTION_READINESS_REPORT.md` |
| **Swarm Health** | `monitor` | Stall watchdog (`swarm_monitor` skill) | Monitors board progress |

---

## 5. Non-Negotiable Audit Governance Rules

1. **Audit-Only (Zero Source Edits):** Workers must NOT modify application source code (`CMS/src/`, `server/src/`, `server/prisma/`). Only write to your assigned markdown file under `docs/production-audit-2026-12/`.
2. **Non-Destructive Live Testing:** Any test records created via live UI/API (test employee, test leave request, test ticket, etc.) MUST be prefixed with `[SWARM-AUDIT]` and cleaned up (or listed explicitly for cleanup) without deleting or altering any real tenant data.
3. **Browser Isolation:** `perf-auditor` is the sole user of `chrome-devtools-mcp`. All other browser-testing workers launch their own isolated headless Playwright Chromium via `require("C:/Users/TSV Global Solutions/Documents/hrms/node_modules/playwright")` with `X-App-Host: default-tenant.localhost:3000`.
4. **Evidence Standard:** Every reported defect MUST include exact route URL, API endpoint + HTTP status, console/network error text, step where the flow stopped, severity (`P0-Blocker` / `P1-High` / `P2-Medium`), and a concrete simplification recommendation.
