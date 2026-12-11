# MasterHRMS — Cross-Platform Common Flows Web QA Matrix

**Web App:** `CMS/` (Next.js 16 + React 19 + TanStack Query + MasterHRMS Root Design System)  
**Compile Verification:** `cd CMS && npx tsc --noEmit` → **PASS (0 errors)**  
**API Verification:** `server/tests/common-flows-e2e.test.ts` → **PASS (5/5)**

| Flow | Expected Result | Actual Result | API Result | Recovery Result | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| Web Version Mismatch & Stale Asset Update | Shows `VersionUpdateBanner` inside `WorkspaceShell`; clears Cache Storage and reloads with `sessionStorage` anti-loop guard | Mounted via `CommonFlowHost` in `WorkspaceShell.tsx` | `200` (`/v1/public/version-policy?platform=web`) | Max 1 auto-reload per version per session + hard-refresh instruction | **PASS** | `VersionUpdateBanner.tsx`, `CF-02` |
| Web Bug Report Dialog & `/me/report-bug` | Accessible via route `/me/report-bug` or `hrms:open-bug-report` event; attaches optional screenshot & safe browser diagnostics | Implemented in `BugReportDialog.tsx` + `me/report-bug/page.tsx` | `201` (`BUG-YYYYMMDD-XXXXXX`) | Inline validation + report history list | **PASS** | `CF-05` |
| Web Browser Permissions (`/me/permissions`) | Real checks for Notifications, Camera, Microphone, Geolocation; honest `unsupported` notices for Gallery & Biometrics; browser padlock site-settings instructions | Implemented in `browser-permissions.ts` + `me/permissions/page.tsx` | Browser APIs | Refresh Status + site-settings instructions | **PASS** | `browser-permissions.ts` |
| HTTP 400–504 Error Mapping | Maps all status codes distinctly with idempotent-only retry policy & animated SVG `<EmptyState />` | Implemented in `CMS/src/common-flows/errors/error-mapper.ts` | Verified | Preserves `/403`, `/404`, `/500`, `/session-expired`, `/offline`, `/maintenance` | **PASS** | `error-mapper.ts` |
| Super Admin Web Access vs Tenant Isolation | Super Admin allowed on Web (`200`), blocked from tenant-only screens without tenant context | Verified in `WorkspaceShell.tsx` + `CF-04` | `200` (`super-web=200`) | `AccessDenied` guard | **PASS** | `CF-04` |
| Network Disconnect / Connection Restored | Displays offline banner + toast on reconnect | Wired in `CommonFlowHost.tsx` + `OfflineBanner` | Browser `online`/`offline` | Automatic query recovery | **PASS** | `CommonFlowHost.tsx` |
