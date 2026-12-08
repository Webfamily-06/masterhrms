---
phase: 7
plan: 5
wave: 2
depends_on: ["03"]
files_modified:
  - CMS/src/app/(workspace)/verticals/hospitality/page.tsx
  - CMS/src/app/(workspace)/verticals/fleet-ops/page.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "/verticals/hospitality delivers an AGENTS.md Root Theme 7C Hospitality, Property, Beauty Spa & Coworking Console (Hotel Rooms & Housekeeping Board with overbooking guard & coupons, Property Leases, Beauty Spa & Gift Cards, Coworking Desks)"
    - "/verticals/fleet-ops delivers an AGENTS.md Root Theme 7D Fleet, Logistics, Construction & Legal Console (Fleet Dispatch with Compliance Lockouts & TCO/km + Garage Work Orders, Courier/Freight Waybills & Tracking, Construction Sites & BOQ, Legal Cases with Conflict Guard & Trust Retainers)"
    - "Both CMS pages strictly pass AGENTS.md (max-w-7xl mx-auto, PageHeader, StatCard, @/components/ui/*, Lucide icons, ZERO raw emojis, safe API unwraps) and Modern Web Guidance (tabIndex={0} tables, overscroll-contain dialogs, single-row accessible tabs)"
  artifacts:
    - "CMS/src/app/(workspace)/verticals/hospitality/page.tsx exists and passes tsc --noEmit"
    - "CMS/src/app/(workspace)/verticals/fleet-ops/page.tsx exists and passes tsc --noEmit"
  key_links:
    - "hospitality/page.tsx calls /verticals/operations/hospitality/*, /property/*, /spa/*, and /coworking/* endpoints from Plan 7.3"
    - "fleet-ops/page.tsx calls /verticals/operations/fleet/*, /logistics/*, /construction/*, and /legal/* endpoints from Plan 7.3"
---

# Plan 7.5: 7C Hospitality/Property/Spa/Coworking & 7D Fleet/Logistics/Construction/Legal CMS Workspaces

<objective>
Deliver the production `AGENTS.md`-compliant CMS workspaces for **7C Hospitality, Property, Wellness & Coworking (`/verticals/hospitality`)** and **7D Fleet, Logistics, Construction & Legal (`/verticals/fleet-ops`)** wired directly to Plan 7.3's live backend APIs.

Purpose: Complete the full Tier-1 Industrial Verticals UI coverage across all 4 vertical domains with keyboard accessibility, zero emojis, and clean Decimal.js financial visibility.
Output: New `hospitality/page.tsx` and `fleet-ops/page.tsx`, passing `npm run cms:typecheck` and `AGENTS.md` / 0-emoji audit.
</objective>

<context>
Load for context:
- AGENTS.md
- .agents/skills/modern-web-guidance/SKILL.md
- server/src/routes/verticals-operations.routes.ts
- server/src/services/verticals/hospitality-property.service.ts
- server/src/services/verticals/fleet-logistics-legal.service.ts
</context>

<tasks>

<task type="auto">
  <name>Create /verticals/hospitality (7C Hotel PMS, Property Leases, Beauty Spa & Gift Cards, Coworking)</name>
  <files>CMS/src/app/(workspace)/verticals/hospitality/page.tsx</files>
  <action>
    Read `server/src/routes/verticals-operations.routes.ts` first so every endpoint path, method, payload, and response field matches 100%!
    Create `CMS/src/app/(workspace)/verticals/hospitality/page.tsx`:
    1. Outer wrapper `<div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">`, `<PageHeader title="Hospitality, Property & Wellness Suite" ... />`, 4 `<StatCard>` KPIs, single-row horizontally scrollable 4-tab `TabsList` (`flex-nowrap overflow-x-auto`, active bottom border):
       - **`Hotel Rooms & Housekeeping`**: physical room cards (`Available`, `Occupied`, `Dirty`, `Out of Order`), Register Room & Create Coupon modals, Book Room dialog (with coupon + facility addons + encrypted guest ID notice), Check-In / Check-Out actions (showing auto-dirty transition), and Mark Inspected action.
       - **`Property & Leases`**: register property units, create Lease dialog (surfacing HTTP 409 already-leased guard), active leases table inside `tabIndex={0}` `role="region"`.
       - **`Beauty Spa & Gift Cards`**: therapist appointments table + Book Spa dialog (HRMS therapist ID + overlap guard) + Gift Card Ledger (Issue Gift Card & Redeem Gift Card dialogs displaying remaining balance or 422/410 errors).
       - **`Coworking Spaces`**: hot-desks & meeting rooms cards, Register Desk & Reserve Desk Slot modals.
    2. Strictly obey `AGENTS.md` + Modern Web Guidance: `tabIndex={0}` tables, `overscroll-contain` on every dialog, Lucide icons ONLY, **ZERO raw emojis**, safe API unwraps.
    AVOID: Raw emojis, `dangerouslySetInnerHTML`, or touching `healthcare`/`education`/`server/*` files.
  </action>
  <verify>npm run cms:typecheck</verify>
  <done>/verticals/hospitality compiles cleanly with all 4 sub-verticals and 0 raw emojis.</done>
</task>

<task type="auto">
  <name>Create /verticals/fleet-ops (7D Fleet & Garage, Logistics/Courier, Construction Sites, Legal Cases)</name>
  <files>CMS/src/app/(workspace)/verticals/fleet-ops/page.tsx</files>
  <action>
    Create `CMS/src/app/(workspace)/verticals/fleet-ops/page.tsx`:
    1. Outer wrapper `<div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">`, `<PageHeader title="Fleet, Logistics, Construction & Legal Suite" ... />`, 4 `<StatCard>` KPIs, single-row horizontally scrollable 4-tab `TabsList` (`flex-nowrap overflow-x-auto`, active bottom border):
       - **`Fleet & Garage`**: Drivers (HRMS-bound + license expiry badges) & Vehicles (insurance/fitness expiry badges), Dispatch Trip Booking dialog (`BK-YYYY-XXXX`, surfacing HTTP 422 `COMPLIANCE_EXPIRED` lockout banners clearly), Odometer Logbook & **TCO per KM** modal, and Garage Work Orders.
       - **`Courier & Freight`**: Shipments table (`AWB-YYYY-XXXX`, actual vs volumetric weight, chargeable weight, status), Create Shipment modal, and Append Tracking Event modal (`booked` -> `picked_up` -> `in_transit` -> `out_for_delivery` -> `delivered`).
       - **`Construction & BOQ`**: Job Sites cards (contract budget vs BOQ utilization bar), Create Job Site, Add BOQ Line Item, and Log Daily Site Progress & Safety Inspection modals.
       - **`Legal Cases & Trust`**: Matters table (`CASE-YYYY-XXXX`, client vs opposing party, trust balance), Open Case modal (surfacing HTTP 409 `CONFLICT_OF_INTEREST` guard clearly), and Log Billable Time modal (with `Deduct from Client Trust` toggle surfacing HTTP 422 `INSUFFICIENT_TRUST_BALANCE`).
    2. Strictly obey `AGENTS.md` + Modern Web Guidance: `tabIndex={0}` tables, `overscroll-contain` on every dialog, Lucide icons ONLY, **ZERO raw emojis**, safe API unwraps.
    AVOID: Raw emojis, `dangerouslySetInnerHTML`, or touching any files outside `files_modified`.
  </action>
  <verify>npm run cms:typecheck</verify>
  <done>/verticals/fleet-ops compiles cleanly with all 4 sub-verticals and 0 raw emojis.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm run cms:typecheck` exits 0
- [ ] Both `/verticals/hospitality` and `/verticals/fleet-ops` pass `AGENTS.md` Root Theme, Modern Web Guidance, and 0-emoji audit
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
