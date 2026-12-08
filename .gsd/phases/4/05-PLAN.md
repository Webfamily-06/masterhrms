---
phase: 4
plan: 5
wave: 2
depends_on: ["01", "02", "03"]
files_modified:
  - CMS/src/app/(workspace)/workflows/page.tsx
  - CMS/src/app/(workspace)/esignature/page.tsx
  - CMS/src/app/(workspace)/hr/meetings/page.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "/workflows is upgraded to AGENTS.md Root Theme preserving existing Automation Rules & Execution Logs while adding Visual DAG Builder + Dry-Run Simulator and Vault-backed iPaaS Connectors (Zapier, n8n, Make, Pabbly, Webhook)"
    - "/esignature provides a complete AGENTS.md Root Theme Cryptographic E-Signature Envelope Studio (create sequential/parallel multi-signer envelopes, send & copy one-time signing links, verify SHA-256 document integrity, inspect audit trails)"
    - "/hr/meetings is upgraded to AGENTS.md Root Theme preserving internal meetings while adding Booking Pages & Open Slots Manager and the 6-Provider Video Conferencing Hub (Zoom, Google Meet, Jitsi, Zoho Meeting, Livestorm, Whereby)"
    - "All 3 pages strictly obey AGENTS.md (max-w-7xl mx-auto, PageHeader, @/components/ui/*, Lucide/Phosphor icons, ZERO raw emojis, safe res?.data || res || {} unwraps) and Modern Web Guidance (tabIndex={0} tables, overscroll-contain dialogs, single-row accessible tabs)"
  artifacts:
    - "CMS/src/app/(workspace)/workflows/page.tsx renders Visual DAG Studio + iPaaS Connectors alongside existing Rules and Logs"
    - "CMS/src/app/(workspace)/esignature/page.tsx exists and renders the Cryptographic E-Signature Envelope Console"
    - "CMS/src/app/(workspace)/hr/meetings/page.tsx renders Booking Pages & Slots and 6-Provider Video Conferencing Hub alongside existing internal meetings"
  key_links:
    - "workflows/page.tsx calls /workflows/dags*, /workflows/ipaas/*, and preserves /workflows/rules* and /workflows/logs"
    - "esignature/page.tsx calls /esignature/envelopes* endpoints built in Plan 4.2"
    - "hr/meetings/page.tsx calls /calendar/bookings/* and /calendar/conferencing/* endpoints built in Plan 4.3 while preserving /hr-meetings/*"
---

# Plan 4.5: Phase 4 Unified CMS Workspace UIs (Workflow DAG Studio, E-Signature Console, Bookings & 6-Provider Conferencing Hub)

<objective>
Ship the production `AGENTS.md`-compliant CMS interfaces for all three Phase 4 backend suites: upgrading `/workflows` into the Visual DAG & iPaaS Automation Studio, creating `/esignature` for Cryptographic E-Signature Envelopes, and upgrading `/hr/meetings` with Appointment Booking Pages and the 6-Provider Video Conferencing Hub.

Purpose: Give Workspace Admins, HR Managers, and Operations teams intuitive, keyboard-accessible, zero-emoji controls for DAG workflows, cryptographic document signing, public appointment slots, and 6-provider video conferencing.
Output: Upgraded `workflows/page.tsx`, new `esignature/page.tsx`, and upgraded `hr/meetings/page.tsx`, all passing `npm run typecheck:all` and `AGENTS.md` audit.
</objective>

<context>
Load for context:
- AGENTS.md
- .agents/skills/modern-web-guidance/SKILL.md
- CMS/src/app/(workspace)/workflows/page.tsx
- CMS/src/app/(workspace)/hr/meetings/page.tsx
- server/src/routes/workflows.routes.ts
- server/src/routes/esignature.routes.ts
- server/src/routes/calendar.routes.ts
</context>

<tasks>

<task type="auto">
  <name>Upgrade /workflows to AGENTS.md Root Theme with Visual DAG Builder, Dry-Run Simulator, and iPaaS Connectors Hub</name>
  <files>CMS/src/app/(workspace)/workflows/page.tsx</files>
  <action>
    Read `CMS/src/app/(workspace)/workflows/page.tsx` completely and upgrade it cleanly:
    1. Wrap page in `<div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">` with `<PageHeader>` and 4 `<StatCard>` KPIs (Active DAGs, Legacy Rules, Connected iPaaS Rails, Recent Executions).
    2. Keep a single-row horizontally scrollable `TabsList` (`flex-nowrap overflow-x-auto`) with non-color-only active bottom border (`data-[state=active]:border-b-2 data-[state=active]:border-primary`) offering 4 tabs:
       - **`Visual DAG Studio`** (default): list saved DAGs from `GET /workflows/dags`, Create/Edit DAG modal (`overscroll-contain`) supporting Trigger -> Condition (`field`, `operator`, `value`) -> True/False Action or iPaaS Webhook nodes with live `Validate Graph` call (`POST /workflows/dags/validate`, highlighting cycle errors cleanly), and a **`Dry-Run Simulator`** dialog (`POST /workflows/dags/:id/simulate`) accepting JSON trigger payload and displaying step-by-step branch execution trace + HMAC signature preview.
       - **`iPaaS Connectors`**: renders all 5 providers (`Zapier`, `n8n`, `Make`, `Pabbly Connect`, `Custom Webhook`) from `GET /workflows/ipaas/connectors` with `Configure` modal (`PUT /workflows/ipaas/connectors/:providerKey`, masked secret inputs + reveal toggle + SSRF-safe HTTPS URL notice).
       - **`Automation Rules`** (preserved 100% existing `/workflows/rules` CRUD & toggle).
       - **`Execution Logs`** (preserved 100% existing `/workflows/logs` inside a `tabIndex={0}` scrollable table region).
    3. Use ONLY `@/components/ui/*` primitives, Lucide icons, ZERO raw emojis, and safe unwraps `res?.data || res || {}`.
    AVOID: Breaking any existing `/workflows/rules` or `/workflows/logs` flow or using `eval`/unsafe HTML.
  </action>
  <verify>npm run cms:typecheck</verify>
  <done>/workflows compiles cleanly with DAG Builder, Dry-Run Simulator, iPaaS Hub, preserved Rules/Logs, and 0 raw emojis.</done>
</task>

<task type="auto">
  <name>Create /esignature Cryptographic E-Signature Envelope Console</name>
  <files>CMS/src/app/(workspace)/esignature/page.tsx</files>
  <action>
    Create `CMS/src/app/(workspace)/esignature/page.tsx` strictly following `AGENTS.md` Root Theme & Modern Web Guidance:
    1. Layout: `<div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">` with `<PageHeader title="Cryptographic E-Signature Studio" ... />` and 4 `<StatCard>` KPIs (Total Envelopes, Awaiting Signatures, Completed & Sealed, Integrity Verified).
    2. Envelope table inside `tabIndex={0}` `role="region"` scrollable container (`GET /esignature/envelopes`) showing Title, Signing Order (`Sequential` / `Parallel`), Signers progress (`signed/total`), SHA-256 Document Hash prefix, Status badge (`Draft`, `Sent`, `Partially Signed`, `Completed`, `Declined`, `Voided`), and Actions (`Send & Issue Links`, `Verify Integrity`, `Audit Trail`, `Void`).
    3. **`New E-Signature Envelope`** Radix `<Dialog>` (`overscroll-contain`): Title, Document Title, Document Content textarea, Signing Order selector (`sequential` | `parallel`), dynamic Signers builder (Name, Email, Role, Order) submitting to `POST /esignature/envelopes`.
    4. **One-Time Signing Links Dialog**: after calling `POST /esignature/envelopes/:id/send`, displays each signer's one-time signing token/link with one-click Copy button and explicit security banner noting raw tokens are hashed at rest and shown only once.
    5. **`Verify Document Integrity`** Dialog (`POST /esignature/envelopes/:id/verify`): allows pasting/verifying document text against the sealed SHA-256 + RSA-SHA256 certificate and clearly renders `Tamper-Free Sealed` vs `Tampering Detected` badges + full chronological audit trail.
    6. ZERO raw emojis; Lucide vector icons only; safe API unwraps `res?.data || res || {}`.
    AVOID: Displaying or caching raw signer tokens after the one-time send modal is dismissed.
  </action>
  <verify>npm run cms:typecheck</verify>
  <done>/esignature compiles cleanly with full multi-signer envelope lifecycle, integrity verifier, and 0 raw emojis.</done>
</task>

<task type="auto">
  <name>Upgrade /hr/meetings with Booking Pages & Slots Manager and 6-Provider Video Conferencing Hub</name>
  <files>CMS/src/app/(workspace)/hr/meetings/page.tsx</files>
  <action>
    Read `CMS/src/app/(workspace)/hr/meetings/page.tsx` completely and upgrade cleanly without breaking any existing HR Meetings functionality:
    1. Ensure outer wrapper uses `max-w-7xl mx-auto p-4 lg:p-6 space-y-6` and `<PageHeader>` with single-row scrollable `TabsList` (`flex-nowrap overflow-x-auto`, active bottom border):
       - **`Meetings Schedule`** (default — preserves 100% of existing internal HR meetings list, calendar/filters, create/edit/delete dialogs, and `/hr-meetings/*` queries).
       - **`Booking Pages & Appointments`**: consumes `GET/POST /calendar/bookings/types` and `GET /calendar/bookings/appointments`; lets admins create Booking Types (title, slug, duration, before/after buffers, max daily bookings, conference provider, weekday hours), copy public booking URL (`/api/calendar/public/bookings/:tenantId/:slug`), inspect live open slots for any date, and view/cancel booked appointments (`POST /calendar/bookings/appointments/:id/cancel`).
       - **`Video Conferencing Hub (6 Providers)`**: consumes `GET /calendar/conferencing/providers` (`Zoom`, `Google Meet`, `Jitsi`, `Zoho Meeting`, `Livestorm`, `Whereby`) with status badges, `Configure Provider` Radix `<Dialog>` (`overscroll-contain`, masked secret inputs + password reveal toggle + SSRF-safe Jitsi URL hint, submitting to `PUT /calendar/conferencing/providers/:providerId`), and `Provision Instant Room` dialog (`POST /calendar/conferencing/rooms`) displaying generated join URL, passcode, and `.ics` download/copy.
    2. Wrap all tables in `tabIndex={0}` scrollable regions, use ONLY Lucide/Phosphor vector icons, ZERO raw emojis, and safe unwraps `res?.data || res || {}`.
    AVOID: Breaking any existing `/hr-meetings/*` queries, modals, or room/type selectors.
  </action>
  <verify>npm run typecheck:all</verify>
  <done>/hr/meetings compiles cleanly with all 3 tabs, preserved internal meetings, and npm run typecheck:all exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm run typecheck:all` exits 0 across root, server, and CMS
- [ ] All 3 pages (`workflows/page.tsx`, `esignature/page.tsx`, `hr/meetings/page.tsx`) pass `AGENTS.md` Root Theme and 0-emoji audit
- [ ] All new tables use `tabIndex={0}` and all new dialogs use `overscroll-contain`
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
