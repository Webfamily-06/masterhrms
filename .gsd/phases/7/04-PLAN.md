---
phase: 7
plan: 4
wave: 2
depends_on: ["01", "02", "03"]
files_modified:
  - server/src/index.ts
  - CMS/src/app/(workspace)/verticals/healthcare/page.tsx
  - CMS/src/app/(workspace)/verticals/education/page.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "server/src/index.ts mounts all 3 Tier-1 vertical routers at /api/verticals/healthcare, /api/verticals/education, and /api/verticals/operations (plus /api/v1/verticals/* aliases)"
    - "/verticals/healthcare delivers an AGENTS.md Root Theme 7A Healthcare ERP Console (Clinical KPIs, Doctors & Patients with PHI Vault modal, Ward Bed Map & Discharge/Cleaning, Pharmacy FEFO & Lab/Blood Bank, Unified Encounter Billing)"
    - "/verticals/education delivers an AGENTS.md Root Theme 7B Education ERP Console (Campus KPIs, Admissions & Students + Cohort Promotion, Clash-Free Timetable, Exams/GPA & Scholarships, Campus Library Circulation)"
    - "Both CMS pages pass AGENTS.md (max-w-7xl mx-auto, PageHeader, StatCard, @/components/ui/*, Lucide icons, ZERO raw emojis, safe API unwraps) and Modern Web Guidance (tabIndex={0} tables, overscroll-contain dialogs, single-row accessible tabs)"
  artifacts:
    - "server/src/index.ts mounts verticalsHealthcareRouter, verticalsEducationRouter, and verticalsOperationsRouter"
    - "CMS/src/app/(workspace)/verticals/healthcare/page.tsx exists and passes tsc --noEmit"
    - "CMS/src/app/(workspace)/verticals/education/page.tsx exists and passes tsc --noEmit"
  key_links:
    - "healthcare/page.tsx calls /verticals/healthcare/* endpoints from Plan 7.1"
    - "education/page.tsx calls /verticals/education/* endpoints from Plan 7.2"
---

# Plan 7.4: Vertical Router Mounting & 7A Healthcare + 7B Education CMS Workspaces

<objective>
Mount all three Phase 7 Tier-1 Vertical routers cleanly in `server/src/index.ts` and deliver the production `AGENTS.md`-compliant CMS workspaces for **7A Healthcare (`/verticals/healthcare`)** and **7B Education (`/verticals/education`)**.

Purpose: Expose live, unified Tier-1 Healthcare & Education ERP consoles inside Master HRMS without duplicating core employee/payroll tables.
Output: Updated `server/src/index.ts`, new `healthcare/page.tsx` and `education/page.tsx`, passing `npm run typecheck:server` and `npm run cms:typecheck`.
</objective>

<context>
Load for context:
- AGENTS.md
- .agents/skills/modern-web-guidance/SKILL.md
- server/src/index.ts
- server/src/routes/verticals-healthcare.routes.ts
- server/src/routes/verticals-education.routes.ts
- server/src/routes/verticals-operations.routes.ts
</context>

<tasks>

<task type="auto">
  <name>Mount verticalsHealthcareRouter, verticalsEducationRouter, and verticalsOperationsRouter in server/src/index.ts</name>
  <files>server/src/index.ts</files>
  <action>
    1. Read the router import and mount sections of `server/src/index.ts`.
    2. Import `verticalsHealthcareRouter` from `./routes/verticals-healthcare.routes`, `verticalsEducationRouter` from `./routes/verticals-education.routes`, and `verticalsOperationsRouter` from `./routes/verticals-operations.routes`.
    3. Mount them cleanly at:
       - `app.use(["/api/verticals/healthcare", "/api/v1/verticals/healthcare"], verticalsHealthcareRouter);`
       - `app.use(["/api/verticals/education", "/api/v1/verticals/education"], verticalsEducationRouter);`
       - `app.use(["/api/verticals/operations", "/api/v1/verticals/operations"], verticalsOperationsRouter);`
    AVOID: Modifying any unrelated routes or middleware ordering in `server/src/index.ts`.
  </action>
  <verify>npm run typecheck:server</verify>
  <done>All 3 vertical routers are mounted cleanly and typecheck:server exits 0.</done>
</task>

<task type="auto">
  <name>Create /verticals/healthcare (7A Healthcare Suite) and /verticals/education (7B Education Suite) CMS Pages</name>
  <files>CMS/src/app/(workspace)/verticals/healthcare/page.tsx, CMS/src/app/(workspace)/verticals/education/page.tsx</files>
  <action>
    Read `server/src/routes/verticals-healthcare.routes.ts` and `server/src/routes/verticals-education.routes.ts` first so every endpoint path, payload field, and response key matches 100%!
    1. Create `CMS/src/app/(workspace)/verticals/healthcare/page.tsx`:
       - Outer wrapper `<div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">`, `<PageHeader title="Healthcare & Hospital Suite" ... />`, 4 `<StatCard>` KPIs, single-row horizontally scrollable 5-tab `TabsList` (`flex-nowrap overflow-x-auto`, active bottom border):
         - **`Doctors & Appointments`**: register HRMS-bound doctor (with license expiry badge), schedule outpatient appointment (surfaces HTTP 422 license-expired guard cleanly).
         - **`Patients & PHI Vault`**: register patient, view decrypted PHI clinical notes (`GET /verticals/healthcare/patients/:id/phi`) inside an `overscroll-contain` dialog, view HIPAA audit log (`GET /verticals/healthcare/phi-audit`), and generate **Unified Encounter Bill** (`GET /verticals/healthcare/patients/:id/encounter-bill`).
         - **`Ward Bed Map`**: visual color-coded bed status cards (`Available`, `Occupied`, `Cleaning`, `Maintenance`, `Isolation`), Admit Patient dialog, Discharge action (showing itemized bed charges), and Mark Cleaned action.
         - **`Pharmacy FEFO`**: add medicine batches with expiry tracking and Dispense Medicine modal (showing FEFO selected batches or HTTP 422 expired-batch blocks).
         - **`Lab & Blood Bank`**: order/advance Lab & Radiology tests + register Blood Bank units & run ABO/Rh compatibility-guarded transfusion modal.
    2. Create `CMS/src/app/(workspace)/verticals/education/page.tsx`:
       - Outer wrapper `<div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">`, `<PageHeader title="School & Institute Suite" ... />`, 4 `<StatCard>` KPIs, single-row horizontally scrollable 5-tab `TabsList`:
         - **`Admissions & Students`**: submit admission, approve/enroll into class (showing capacity meter & 409 full guard), view enrolled students & Alumni registry, and **Promote Cohort** dialog.
         - **`Clash-Free Timetable`**: Mon–Sat schedule grid/table (`tabIndex={0}`), Schedule Period dialog (surfacing HTTP 409 teacher/room/class clash messages clearly), and Teacher Weekly Workload lookup.
         - **`Exams & Report Cards`**: record exam scores and view credit-weighted 4.0-scale GPA Report Card dialog.
         - **`Scholarships & Tuition`**: grant percentage/fixed scholarships and interactive Net Tuition Calculator (`POST /verticals/education/fees/calculate` with sibling discount).
         - **`Campus Library`**: book inventory, Checkout Book dialog, and Return Book action showing automatic overdue fines.
    3. Strictly enforce `AGENTS.md` + Modern Web Guidance on both pages: `tabIndex={0}` `role="region"` tables, `overscroll-contain` on every dialog, Lucide icons ONLY, **ZERO raw emojis**, safe API unwraps `res?.data || res || {}`.
    AVOID: Raw emojis, `dangerouslySetInnerHTML`, or touching `CMS/src/app/(workspace)/verticals/hospitality` or `fleet-ops` (owned by Plan 7.5).
  </action>
  <verify>npm run cms:typecheck</verify>
  <done>Both Healthcare and Education CMS pages compile cleanly with 0 TypeScript errors and 0 raw emojis.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm run typecheck:server` and `npm run cms:typecheck` both exit 0
- [ ] Both `/verticals/healthcare` and `/verticals/education` pass `AGENTS.md` Root Theme, Modern Web Guidance, and 0-emoji audit
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
