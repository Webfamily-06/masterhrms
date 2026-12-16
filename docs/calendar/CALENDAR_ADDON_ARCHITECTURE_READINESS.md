# MasterHRMS Calendar Module — Add-on Architecture Readiness Audit

**Audit Date:** 2026-12-16  
**Scope:** Forensic evaluation of existing catalog seeds, pricing, entitlement enforcement, sidebar/page guards, and external Calendar provider infrastructure (`google-calendar`, `outlook-calendar`) prior to designing or implementing a Calendar Add-on.

---

## 1. Existing Catalog & Add-on Inventory for Calendar

| Slug / ID | Defined In | Current Status & Tier | Entitlement / Navigation Reality |
|---|---|---|---|
| **Workspace Calendar** (`calendar`, `/tenant/calendar`, `/hr/calendar`, `/me/calendar`, `/calendar`) | `CMS/src/nav/common-apps.ts:160-191` (`COMMON_APPS_REGISTRY`); `mobile-app/utils/navigation-registry.ts:84-93` | **Ungated Core Common App** (`addonSlug: none`, `coreModule: null` in `SUPERAPP_TO_CORE`) | Accessible to all authenticated tenant users without add-on purchase or core module license. Not in `CANONICAL_CATALOG_REGISTRY` or `ROUTE_ENTITLEMENT_MAP`. |
| **`google-calendar`** (`ADDON-026`) | `server/src/seeds/canonical-133-addons.seed.ts:552-572`; `tenant-productivity-oauth.routes.ts:624` | Paid Add-on (`$39/mo` seed pricing), **seeded as `status: "available"`** | **Self-disabled bug:** `UnifiedCatalogService.getCatalog()` (`L1716-1718`) & `entitlements.ts:316` treat any status `!== "active"` as `platform_disabled`, hiding it from `/api/commerce/catalog` & blocking install unless manually set to `"active"` in `/super/marketplace`. Missing from `commerce-pricing.config.ts`, `ADDON_ALIASES`, `LAUNCH_URLS`, and `addons.routes.ts` `getRelatedSlugs`. |
| **`outlook-calendar`** (`ADDON-027`) | `server/src/seeds/canonical-133-addons.seed.ts:573-593`; `tenant-productivity-oauth.routes.ts:625` | Paid Add-on (`$39/mo` seed pricing), **seeded as `status: "available"`** | Identical `"available"` -> `platform_disabled` bug and catalog/pricing omission. |
| **`google-meet`** (`ADDON-020`) | `server/src/seeds/canonical-133-addons.seed.ts:427-446` | Paid Add-on (`$49/mo`), **`status: "available"`** | Missing from `commerce-pricing.config.ts` & `CANONICAL_CATALOG_REGISTRY`. |
| **`google-workspace`** (`ADDON-021`) | `canonical-133-addons.seed.ts:448`; `unified-catalog.service.ts:314`; `commerce-pricing.config.ts` | Paid (`$149/mo`, `$1490/yr`, `status: "active"`), included in Growth & Sovereign plans | Mis-applied as the gate for stub routes `/api/calendar/google-sync` (`calendar.routes.ts:3127,3131`) instead of `google-calendar`. |
| **`meeting-hub`** (`ADDON-113`) | `canonical-133-addons.seed.ts:2380`; `addon-navigation.ts:1474` | Paid Add-on (`$49/mo`), **`status: "available"`** | Marked `installableSlug` of `calendar-bookings-conferencing-suite`, yet Meetings routes (`/api/hr-meetings`, `/api/hr/meetings`) enforce zero entitlement checks. |
| **`internal-reminders`** (`ADDON-120`) | `canonical-133-addons.seed.ts:2527`; `server/src/modules/internal-reminders/manifest.ts` | Free System Add-on (`0/0` in `commerce-pricing.config.ts`, `status: "active"`, `FREE_SYSTEM_ADDONS`) | Properly gated via `requireEntitlement("internal-reminders")` on `internal-reminders.routes.ts:13`. |
| **`calendar-bookings-conferencing-suite`** (`suite_13_calendar_bookings`) | `unified-catalog.service.ts:3811-3882`; `addon-navigation.ts:178-187` | Unified Suite (`readiness: "live"`, `installableSlug: "meeting-hub"`) | Consolidates 14 slugs in backend (`calendar`, `google-calendar`, `outlook-calendar`, `bookings`, `meeting-hub`, `zoom`, `google-meet`, etc.); `google-outlook-cal-sync` connector marked `readiness: "planned"`, `defaultEnabled: false`. |

---

## 2. Subscription, Purchase & Entitlement Lifecycle Assessment

- **Purchase / Install / Trial (`server/src/routes/addons.routes.ts`)**:
  - Supports Free/Plan-Included instant install (`POST /:addonSlug/install`), 14-day Trial (`POST /:addonSlug/trial` — **bug at `L1838-1864`**: uses raw `addonSlug` instead of `cleanSlug`), Razorpay/PayPal/Stripe checkout + verification (`POST /:addonSlug/checkout`, `verify-payment`, `submit-offline-payment`), enable/disable/cancel/uninstall, and encrypted per-addon config (`GET/PUT /:addonSlug/config`).
- **Middleware (`server/src/middleware/entitlements.ts`)**:
  - `checkTenantEntitlement` handles Super Admin bypass, `superAdminOverride`, `trial` expiry check (`L371`), and expired read-only downgrade (`requireEntitlement` passes `GET`/`HEAD` with `X-Subscription-Expired: true` while blocking mutations with `403`).
- **External Calendar Provider Gating Gap (`tenant-productivity-oauth.routes.ts:622-651`)**:
  - `isTenantAddonEntitledForProvider` queries `prisma.tenantAddon` manually and ignores `superAdminOverride`, `platformDisabled`, Growth/Sovereign plan inclusions (`google-workspace`), and `calendar-bookings-conferencing-suite` ownership.
- **UI Guard Absence**:
  - Neither `/calendar`, `/hr/calendar`, `/me/calendar`, `/tenant/calendar` nor `/hr/meetings`, `/hr/zoom-meetings` wraps its page in `<PlanGuard>` or `<CoreModuleGuard>`. Un-entitled add-on links are simply hidden in `dreams-sidebar.tsx`, `hr-sidebar.ts`, and `employee-sidebar.ts` rather than displaying an upgrade/lock prompt.

---

## 3. External Calendar Provider Reality (`Google Calendar` & `Outlook Calendar`)

- **OAuth & Credentials (Implemented)**:
  - `PlatformIntegrationsStudio.tsx` (`prod-google-calendar`, `prod-outlook-calendar`), `/google-calendar/oauth/callback`, `/outlook-calendar/callback`, and `tenantProductivityOAuthRouter` store AES-256 encrypted tokens (`calendarId`, `serviceAccountJson`, `accessToken`, `refreshToken`) and fetch user profile info (`/oauth2/v2/userinfo` / `graph.microsoft.com/v1.0/me`).
  - **Gap:** `POST /google-calendar/verify` only validates JWT token generation—it never queries Google Calendar API (`/calendar/v3/calendars/...`) to confirm mailbox/calendar access!
- **Actual Calendar Event Sync (STUBBED / NOT IMPLEMENTED)**:
  - **Zero** `googleapis.com/calendar/v3` or `graph.microsoft.com/v1.0/me/calendars/events` client calls exist in `server/src/` (aside from optional one-way gateway triggers in `ExternalGatewaysService`).
  - `/api/calendar/google-sync` & `/api/calendar/google-sync/status` are inert placeholders returning `{ success: true, status: "idle" }`.
  - No `ExternalCalendarMapping` or push webhook storage exists in `schema.prisma`.

---

## 4. Recommended Feature Separation: Core vs Premium Add-on vs External Providers

Do **NOT** paywall existing baseline HR/employee capabilities that already ship as Common App / Core HRMS workflows:

### Tier A — Core Workspace Calendar (Remains Free / Included in Base Platform & Common Apps)
- Monthly / Week / Day / List / Year calendar views (Web + Mobile).
- Personal & Team event CRUD, `allDay`, basic recurrence (`DAILY/WEEKLY/MONTHLY/YEARLY`), basic visibility (`personal`, `team`, `organization`), member sharing & RSVP (`accepted/tentative/declined`), basic in-app reminders.
- Read projections of core HRMS events: Company Holidays, Approved Leaves, Work Anniversaries/Birthdays (HR/ME), and Workspace To-Do due dates.
- Standard `.ics` single-event & feed download (`/api/calendar/export/ics`) and Google Calendar web quick-add link.

### Tier B — Premium Calendar Suite Add-on (`calendar-bookings-conferencing-suite` / `calendar-pro` / `meeting-hub`)
*(Capabilities currently exposed ungated in `calendar.routes.ts` & `hr/meetings` or missing enterprise depth)*:
- **Public Appointment Booking Pages & Slot Scheduling** (`/api/calendar/bookings/*`, `/api/calendar/public/bookings/*`) with custom branding, intake questions, buffer times, and calendar busy-time blocking.
- **6-Provider Video Conferencing Vault & Automated Room Provisioning** (`/api/calendar/conferencing/*` — upgrade from deterministic hashes to real Zoom/Google Meet/MS Teams/Webex API room provisioning).
- **Meeting Room Resource Booking, Capacity & Multi-Room Conflict Engine** (`MeetingRoom`, `CalendarConflictService` + team availability Free/Busy grid).
- **Automated Cross-Module Bi-Directional Sync & SLA Schedules** (Projects Milestones/Tasks, CRM Follow-up pipelines, Helpdesk SLAs, Onboarding/Interview scheduling).
- **Enterprise Calendar Governance**: Event audit trails (`/audit-logs`), multi-channel scheduled reminder escalation (`email` + SMS/WhatsApp/push), role-scoped Calendar permissions (`hrm.events.*` & `hrm.calendar.*`), and `.ics` bulk import (`POST /api/calendar/import/ics`).

### Tier C — External Calendar Provider Add-ons (`google-calendar`, `outlook-calendar`)
- Separately purchasable OAuth/Service-Account integrations (unlockable individually via `$39/mo` or bundled in `calendar-bookings-conferencing-suite` / Growth+Sovereign plans):
  - Two-way Google Calendar API v3 event sync, push webhooks (`watch`), free/busy lookup, and multi-calendar selector.
  - Two-way Microsoft Graph Calendar (`/v1.0/me/calendars/*/events`) delta sync, Teams onlineMeeting provisioning, and Microsoft change-notification webhooks.
  - Apple iCloud / CalDAV / `.ics` subscription feed tokens (tokenized private iCal feed URLs with rotation/revocation).

---

## 5. Technical Prerequisites Before Add-on Enforcement

1. Align `"available"` -> `"active"` lifecycle across `canonical-133-addons.seed.ts`, `UnifiedCatalogService`, and `super/marketplace` so paid calendar slugs (`google-calendar`, `outlook-calendar`, `meeting-hub`, `google-meet`) are purchasable cleanly.
2. Add missing pricing entries in `commerce-pricing.config.ts`, aliases in `ADDON_ALIASES`, launch URLs in `LAUNCH_URLS`, and `getRelatedSlugs` mappings in `addons.routes.ts`.
3. Unify entitlement checking (`tenant-productivity-oauth.routes.ts` -> reuse `checkTenantEntitlement`, and `/api/calendar/google-sync*` -> gate on `google-calendar` with suite/plan alias support instead of `google-workspace` alone).
4. Close RBAC/employee bypasses on `/api/calendar/bookings/*`, `/conferencing/*`, and `/categories*` before gating them behind premium add-on middleware (`requireEntitlement`).
