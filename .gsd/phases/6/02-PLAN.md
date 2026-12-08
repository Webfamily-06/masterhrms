---
phase: 6
plan: 2
wave: 1
depends_on: []
files_modified:
  - mobile-app/services/storage.ts
  - mobile-app/store/app-store.ts
  - mobile-app/services/hrms-api.ts
  - mobile-app/app/(tabs)/requests.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "mobile-app/store/app-store.ts hydrates and persists MobileBootstrapManifest (enabledModuleKeys, modules, branding, counts) for instant offline-first RBAC gating"
    - "mobile-app/services/hrms-api.ts exposes strongly typed Super-App API methods for Bootstrap, Push Registration, Offline Punch Idempotent Sync, Projects, Field Sales, CRM Leads, and Support Tickets"
    - "Pre-existing TypeScript union typing error in mobile-app/app/(tabs)/requests.tsx (lines 222-248) is fixed cleanly so npm --prefix mobile-app run typecheck exits 0"
  artifacts:
    - "mobile-app/services/storage.ts adds MOBILE_BOOTSTRAP key"
    - "mobile-app/store/app-store.ts exports MobileBootstrapManifest types and mobileBootstrap state/actions"
    - "mobile-app/services/hrms-api.ts exports typed Super-App methods for all 5 WorkDo mobile domains"
    - "mobile-app/app/(tabs)/requests.tsx passes tsc --noEmit with 0 errors"
  key_links:
    - "hrms-api.ts calls /api/v1/mobile/bootstrap, /api/v1/mobile/sync-offline-punches, /api/v1/mobile/push/register, /api/projects/*, /api/sales*, /api/crm/leads*, and /api/helpdesk/tickets*"
---

# Plan 6.2: Mobile Super-App Core Store, RBAC Bootstrap Types, Unified API Client & Requests Typecheck Fix

<objective>
Upgrade `mobile-app`'s core state store and API client to support dynamic tenant RBAC module manifests and all 5 WorkDo mobile verticals (`Attendance`, `Projects`, `Sales`, `Leads`, `Support Tickets`), while fixing the pre-existing TypeScript error in `app/(tabs)/requests.tsx` so `mobile-app` builds with 0 TS errors.

Purpose: Provide clean, strongly typed, offline-cached foundations consumed by Wave 2 mobile screens without duplicating fetch/unwrap logic.
Output: Upgraded `storage.ts`, `app-store.ts`, `hrms-api.ts`, and typecheck-clean `requests.tsx`.
</objective>

<context>
Load for context:
- mobile-app/AGENTS.md
- .agents/skills/vercel-react-native-skills/SKILL.md
- mobile-app/services/storage.ts
- mobile-app/store/app-store.ts
- mobile-app/services/hrms-api.ts
- mobile-app/app/(tabs)/requests.tsx
</context>

<tasks>

<task type="auto">
  <name>Add MobileBootstrapManifest offline cache to storage.ts & app-store.ts and extend hrms-api.ts for all 5 WorkDo mobile verticals</name>
  <files>mobile-app/services/storage.ts, mobile-app/store/app-store.ts, mobile-app/services/hrms-api.ts</files>
  <action>
    1. Read `mobile-app/services/storage.ts`, `mobile-app/store/app-store.ts`, and `mobile-app/services/hrms-api.ts` completely before editing.
    2. In `mobile-app/services/storage.ts`: add `MOBILE_BOOTSTRAP: 'mhrms_mobile_bootstrap'` to `STORAGE_KEYS`.
    3. In `mobile-app/store/app-store.ts`:
       - Export `MobileSuperAppModuleKey = 'attendance' | 'projects' | 'sales' | 'leads' | 'tickets' | 'ess' | 'approvals' | 'chat' | 'calendar'`.
       - Export `MobileSuperAppModuleDescriptor { key: MobileSuperAppModuleKey; label: string; route: string; enabled: boolean; canCreate: boolean; canApprove: boolean; badgeCount?: number; description?: string; }` and `MobileBootstrapManifest`.
       - Add `mobileBootstrap: MobileBootstrapManifest | null`, `setMobileBootstrap: (manifest: MobileBootstrapManifest | null) => Promise<void>`, hydrate `MOBILE_BOOTSTRAP` in `hydrate()`, and clear `MOBILE_BOOTSTRAP` in `signOut()`.
    4. In `mobile-app/services/hrms-api.ts`:
       - Preserve 100% of existing methods!
       - Add strongly typed methods using safe `unwrapData` / `asArray` unwraps:
         - `getMobileBootstrap(): Promise<MobileBootstrapManifest>` -> `GET /api/v1/mobile/bootstrap`
         - `syncOfflinePunchesV2(punches: OfflinePunchItem[])` -> `POST /api/v1/mobile/sync-offline-punches` (and keep existing `syncOfflinePunches` working cleanly)
         - `registerMobilePushDevice(payload: { deviceId: string; platform: 'ios' | 'android' | 'web'; pushToken: string; appVersion?: string; deviceName?: string })` -> `POST /api/v1/mobile/push/register`
         - `getUnifiedMobileApprovals()` -> `GET /api/v1/mobile/approvals/unified` and `decideUnifiedMobileApproval(id, decision, comment?)` -> `POST /api/v1/mobile/approvals/${id}/decision`
         - **Projects**: `getMobileProjects()`, `getMobileProjectDetail(projectId)`, `createMobileProjectTask(projectId, payload)`, `updateMobileProjectTask(projectId, taskId, patch)` (`/api/projects/workspace`, `/api/projects/${projectId}/workspace-detail`, `/api/projects/${projectId}/tasks`, `/api/projects/${projectId}/tasks/${taskId}`)
         - **Sales**: `getMobileSales(params?)`, `createMobileSale(payload)` (`/api/sales`)
         - **Leads**: `getMobileLeads()`, `createMobileLead(payload)`, `updateMobileLeadStage(leadId, stage)` (`/api/crm/leads`, `/api/crm/leads/${leadId}`)
         - **Support Tickets**: `getMobileTickets()`, `createMobileTicket(payload)`, `replyMobileTicket(ticketId, message)` (`/api/helpdesk/tickets`, `/api/helpdesk/tickets/${ticketId}/reply`)
    AVOID: Breaking any existing `hrmsApi` method signatures or removing existing Zustand actions.
  </action>
  <verify>npm --prefix mobile-app run typecheck</verify>
  <done>storage.ts, app-store.ts, and hrms-api.ts compile cleanly with full Super-App typing.</done>
</task>

<task type="auto">
  <name>Fix pre-existing TypeScript union typing error in mobile-app/app/(tabs)/requests.tsx</name>
  <files>mobile-app/app/(tabs)/requests.tsx</files>
  <action>
    1. Read `mobile-app/app/(tabs)/requests.tsx` completely to inspect how `teamApprovals` is constructed (lines 1-270).
    2. Properly type `teamApprovals` items as `Record<string, unknown>` (or a dedicated `TeamApprovalItem` interface extending `Record<string, unknown>`) so lines 222-248 (`item.employee`, `item.employeeName`, `item.id`, `item.status`, `item.reason`, `item.title`, `item.fieldCategory`) compile with zero TypeScript errors.
    3. Keep 100% of existing leave, regularization, and profile change approval UI and behavior intact.
    AVOID: Using `any` where a clean `TeamApprovalItem` interface works, or breaking existing approval flows.
  </action>
  <verify>npm --prefix mobile-app run typecheck</verify>
  <done>npm --prefix mobile-app run typecheck exits 0 with 0 errors.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix mobile-app run typecheck` exits 0 with 0 errors
- [ ] `mobile-app/store/app-store.ts` persists and clears `MOBILE_BOOTSTRAP` cleanly
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
