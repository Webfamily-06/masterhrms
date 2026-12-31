# Phase 5 — Frontend Route Mapping

| Web Route | File Path | Status / Behavior | Sidebar Highlight |
|---|---|---|---|
| `/manager-hub` | `CMS/src/app/(workspace)/manager-hub/page.tsx` | Redirects to `/me/team/hub` | Manager Command Hub |
| `/me/team/hub` | `CMS/src/app/(workspace)/me/team/hub/page.tsx` | Live 5-tab Command Hub (`P5-MGR01-001` redirect shadow removed in `CMS/next.config.ts`) | Manager Command Hub |
| `/me/team` | `CMS/src/app/(workspace)/me/team/page.tsx` | Direct reports directory with status filter & today attendance badges | My Team & Reports (exact match) |
| `/me/approvals` | `CMS/src/app/(workspace)/me/approvals/page.tsx` | Unified approvals console with masked PII & 8 queue filters | Team Approvals |
| `/me/leave/team-calendar` | `CMS/src/app/(workspace)/me/leave/team-calendar/page.tsx` | Team absence calendar with `Direct Reports` vs `Full Team` toggle | Team Absence Calendar (added) |
