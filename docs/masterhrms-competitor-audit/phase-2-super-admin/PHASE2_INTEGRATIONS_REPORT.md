# Phase 2 — Module SA-09: Integrations & Developer Portal Report

**Date:** 31 December 2026  
**Module:** `SA-09` — Platform Integrations Studio, Digital Wallets, Pusher, Developer Portal & Platform API Keys  
**Status:** **SIGNED OFF (`8/8` findings VERIFIED — `3/3` P0s resolved)**  

---

## 1. Findings Closed

| Finding ID | Priority | Scope | Resolution Summary |
|---|---|---|---|
| `P2-SA09-001` | **P0** | [super-integrations.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/super-integrations.routes.ts) | Stopped mirroring plaintext `razorpayKeySecret` into `CmsPage("system-platform-settings")`; applied `stripSecretsFromPlatformCmsContent()` so only non-secret status/keyId/mode sync to `CmsPage` while encrypted secrets stay exclusively in `SettingsService`. |
| `P2-SA09-002` | **P0** | [PlatformIntegrationsStudio.tsx](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/super/integrations/PlatformIntegrationsStudio.tsx), [PlatformDigitalWalletPanel.tsx](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/super/integrations/PlatformDigitalWalletPanel.tsx), [digital-id-wallet-config.service.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/digital-id-wallet-config.service.ts) | Removed all hardcoded live GCP (`device-streaming-0088b1c6`), Cloudflare (`6ee2405f8bca6108f0ce4f9d57058214`), and Firebase (`masterhrms-ab50b`) IDs; guarded secret reveal behind explicit `confirmAction` and ephemeral view-only `revealedSecrets` state with 30s auto-hide (never writing revealed plaintext into `draft`); stripped masked `"••••"` bullets from Productivity OAuth saves, Wallet saves, and test payloads. |
| `P2-SA09-003` | **P0** | [developer/page.tsx](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/super/developer/page.tsx) | Added `credentials: "include"` on both `/docs/metadata` and live API Tester `fetch()` calls (restoring cookie-authenticated Super Admin access); added `ConfirmationDialog` before non-GET mutating API Tester requests; replaced hard 100-endpoint truncation with 50/page pagination; rejected past API key expiration dates. |
| `P2-SA09-004` | **P1** | [super-integrations.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/super-integrations.routes.ts) | Enforced `SsrfGuardService.assertSafeOutboundUrl()` on `POST /super/integrations/webhook-gateway/test` (`400 SSRF_HOST_BLOCKED` on private/loopback/metadata endpoints). |
| `P2-SA09-005` | **P1** | [pusher.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/pusher.routes.ts) & [docs.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/docs.routes.ts) | Restricted `POST /api/pusher/test` strictly to `requireSuperAdmin` with audit logging; removed dev-mode auth bypass from `POST /api/docs/execute` (unconditional `requireAuth, requireSuperAdmin`), enforced strict blocked-header sanitization (`cookie`, `x-diag-token`, `host`, `x-forwarded-*`, `x-test-mock-dns`), forwarded caller's own cookies/auth safely, and recorded `docs.execute` super audit logs. |
| `P2-SA09-006` | **P1** | [super-integrations.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/super-integrations.routes.ts) & [tenant-productivity-oauth.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/tenant-productivity-oauth.routes.ts) | Mounted `superAuditMiddleware("super-integrations")`; stopped auto-marking `connected: true` on save without explicit flag or resetting verification status when credentials change; labeled syntax-only connector tests (`verificationMode: "syntax_only"`) and OAuth discovery checks (`verificationMode: "discovery_only"`) truthfully. |
| `P2-SA09-007` | **P1** | [super-api-keys.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/super-api-keys.routes.ts) | Exported fail-closed `verifyPlatformApiKey()` and `requirePlatformApiKey(requiredScope?)` using constant-time SHA-256 `crypto.timingSafeEqual`, status/revocation/expiry/scope enforcement, backed by atomic `scopeId: "platform"` storage. |
| `P2-SA09-008` | **P2** | [PlatformIntegrationsStudio.tsx](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/super/integrations/PlatformIntegrationsStudio.tsx) | Added error alert + Retry banner across integration queries; added `confirmAction` before iCloud Mail publish/unpublish; replaced both `Math.random()` verify token generators with `crypto.getRandomValues`; replaced broken tenant `/hr/*` & `/me/*` `<Link>`s with code labels; honored `statusFilter` for the Digital Wallet section. |

---

## 2. Verification Evidence

- **Server Suite:** [phase2-sa09-integrations-dev.test.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/tests/phase2-sa09-integrations-dev.test.ts) — **4/4 PASSED**
- **CMS Suite:** [phase2-sa09-integrations-dev.test.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/tests/phase2-sa09-integrations-dev.test.ts) — **2/2 PASSED**
- **Schema / DDL Impact:** Zero Prisma schema changes; zero database migrations.
