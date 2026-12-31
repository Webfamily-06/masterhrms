# MasterHRMS Phase 2 (Super Admin Portal) — Complete Module Discovery & Execution Plan

- **Phase:** 2 of 11 — Super Admin Portal Complete Platform Transformation
- **Baseline Commit:** `295a5181` (Zero source modifications during Wave 1 discovery)
- **Discovery Coverage:** 100% read-only audit of all **46** Super Admin frontend routes (`44` under `CMS/src/app/super/` + `2` auth entrypoints `/super06` & `/super-login`), `SuperShell.tsx`, `Super06AuthPage.tsx`, `10` components under `CMS/src/components/super/`, `4` under `CMS/src/components/super-notifications/`, `SuperR2StorageTab.tsx`, `250+` backend endpoints across `8` dedicated `super*.routes.ts` + `16` shared platform/ops routers, all `464` Prisma models, and `mobile-app/` Super Admin enforcement.

---

## 1. Master Super Admin Module Inventory (`SA-01` through `SA-15`)

| Module ID | Canonical Module Name | Frontend Routes (`CMS/src/app/`) | Primary Backend Routers & Services (`server/src/`) | Primary Prisma Models / Storage | Mobile Scope | Discovered Findings (P0/P1/P2/P3) |
|---|---|---|---|---|---|---|
| **`SA-01`** | **Super Admin Dashboard, Auth Shell & Navigation** | `/super`, `/super06`, `/super-login`, `super/layout.tsx`, `SuperShell.tsx`, `Super06AuthPage.tsx` | `routes/super-insights.routes.ts`, `routes/super.routes.ts` (`/stats`, `/impersonate`, `/leave-impersonation`), `routes/auth.routes.ts` (`/super-login`), `middleware/maintenance.ts`, `middleware/auth.ts` | `Tenant`, `User`, `DeviceSession`, `TenantSubscription`, `BillingInvoice`, `PaymentGatewayTransaction`, `PlatformSupportTicket` | Web-only (`super_admin_blocked` across 9 layers) | **8** (2/2/3/1) |
| **`SA-02`** | **Company / Tenant Management & Custom Domains** | `/super/tenants`, `/super/domains`, `/super/domains/documentation` | `routes/super.routes.ts` (`/tenants*`, `/domains*`, `/impersonate`), `routes/super-tenant-lifecycle.routes.ts`, `services/subscription-lifecycle.service.ts` | `Tenant`, `TenantSubscription`, `TenantDomain`, `WorkspaceSlugHistory`, `WorkspaceSlugRedirect`, `Setting(lifecycle)` | Tenant suspension/offboarding propagates to mobile sessions | **7** (0/4/3/0) |
| **`SA-03`** | **Subscription & Billing Management** | `/super/plans`, `/super/transactions`, `/super/coupons`, `/super/referrals` | `routes/super.routes.ts` (`/plans*`, `/transactions*`, `/coupons*`, `/referral*`), `services/referral.service.ts`, `routes/billing.routes.ts` | `SubscriptionPlan`, `CommercialPriceSchedule`, `TenantSubscription`, `BillingInvoice`, `CommerceOrder`, `Coupon`, `CouponRedemption`, `PaymentGatewayTransaction`, `Setting(referral)` | Subscription status enforced on tenant mobile sessions | **6** (1/3/2/0) |
| **`SA-04`** | **Add-On Manager** | `/super/marketplace` | `routes/super.routes.ts` (`/addons*`, `/tenants/:id/addons*`), `routes/addons.routes.ts` | `Addon`, `TenantAddon`, `CmsPage(system-addons-categories, addon-releases-*)` | Add-on entitlement gates mobile module visibility | **3** (0/0/2/1) |
| **`SA-05`** | **User & Account Administration** | `/super/users`, `/super/profile` | `routes/super.routes.ts` (`/users*`, `/login-history*`), `routes/auth.routes.ts` | `User`, `Profile`, `UserRole`, `LoginHistory`, `DeviceSession`, `TwoFactorOtp` | Password reset / 2FA reset / role revocation revokes mobile sessions | **4** (0/4/0/0) |
| **`SA-06`** | **Role, Permission & Access Management** | `/super/roles`, `/super/compliance` | `routes/wave4-approved-apis.routes.ts` (`/role-templates*`), `routes/compliance-control.routes.ts`, `routes/hrm-extensions.routes.ts` (`/banned-ips`) | `RoleTemplate`, `Permission`, `WorkspaceRole`, `RolePermission`, `StatutoryRule`, `StatutoryRuleAuditLog`, `BannedIp` | RBAC permissionVersion bump updates mobile claims | **5** (1/2/2/0) |
| **`SA-07`** | **Menu Builder & Module Management** | `/super/modules` (+ canonical `CMS/src/nav/super-sidebar.ts`) | `routes/super.routes.ts` (`/core-modules`, `/tenants/:id/core-modules*`) | `TenantModule`, `Setting` *(No separate Menu Builder DB table — documented scope)* | Core module toggles affect tenant mobile nav | **3** (0/1/2/0) |
| **`SA-08`** | **System Settings & Platform Configuration** | `/super/settings` (8 settings cards: 4 mounted, 4 orphaned), `/super/app-versions`, `/super/languages`, `/super/files/storage` (`SuperR2StorageTab`) | `routes/super.routes.ts` (`/settings`, `/languages*`), `routes/settings.routes.ts`, `routes/common-flows.routes.ts` (`/super/version-policy`), `routes/super-storage.routes.ts`, `services/storage/r2-tenant-storage.service.ts`, `routes/hrm-extensions.routes.ts` (`/system/clear-cache`) | `Setting`, `SettingSecret`, `SettingAudit`, `CmsPage(system-platform-settings, system-language-*)`, `StorageQuota`, `StorageUsage`, `StorageRetentionPolicy` | Maintenance mode & App Version Policy directly govern mobile bootstrap | **9** (4/1/4/0) |
| **`SA-09`** | **Integrations Management & Developer Portal** | `/super/integrations` (`PlatformIntegrationsStudio`, `PlatformDigitalWalletPanel`), `/super/developer` | `routes/super-integrations.routes.ts`, `routes/tenant-productivity-oauth.routes.ts`, `routes/pusher.routes.ts`, `routes/super-api-keys.routes.ts`, `routes/docs.routes.ts`, `services/digital-id-wallet-config.service.ts` | `CmsPage(system-platform-integrations, system-platform-digital-wallet)`, `Setting(PLATFORM)`, `Setting(platform_api_keys)` | Realtime Pusher & OAuth config consumed by mobile | **8** (3/4/1/0) |
| **`SA-10`** | **Audit Logs & Activity Monitoring** | `/super/audit-logs` | `routes/super.routes.ts` (`/audit-logs`, `/config-audit`), `services/config-audit.service.ts`, `middleware/super-audit.middleware.ts` | `SettingAudit(scope: PLATFORM, key: super_audit.*)`, `AuditLog` (`P1-AUDIT-005` DB trigger pending) | Web-only console; audits mobile-affecting actions | **3** (0/1/2/0) |
| **`SA-11`** | **Notification Management** | `/super/notifications` (`CreateNotificationWizard`, `DeliveryReportsPanel`, `MaintenanceWishesTemplates`), `/super/email-templates`, `/super/whatsapp-templates` | `routes/global-notifications.routes.ts`, `routes/super-broadcasts.routes.ts`, `routes/super-whatsapp-templates.routes.ts`, `routes/super.routes.ts` (`/smtp/test-otp-email`, `/email-templates/test`) | `GlobalNotification*` (5 tables), `CmsPage(system-email-templates, system-whatsapp-templates)`, `Setting(broadcasts)` | Global notifications & broadcasts render in mobile banner/inbox (`extra.eas.projectId` external gate) | **6** (2/1/3/0) |
| **`SA-12`** | **Backup & Restore Administration** | `/super/backup` | `routes/super.routes.ts` (`/backup/*`), `services/backup.service.ts` | Local disk `server/backups/` *(No Backup DB table; Supabase Free-Tier `REM-04` gate)* | Web-only (`N/A` on mobile) | **3** (2/1/0/0) |
| **`SA-13`** | **Platform Reports & Analytics** | `/super/analytics`, `/super/tenant-usage-metrics` | `routes/super.routes.ts` (`/analytics/telemetry`, `/tenant-usage-metrics*`), `services/tenant-usage-metrics.service.ts`, `routes/super-storage.routes.ts` (`/analytics/*`) | `Tenant`, `TenantUsage`, `StorageUsage`, `StorageSnapshot`, `LoginHistory`, `MediaFile`, `CmsPage(system-analytics-config)` | Web-only (`N/A` on mobile) | **3** (0/3/0/0) |
| **`SA-14`** | **CMS & Platform Content Administration** | `/super/cms`, `/super/cms/new`, `/super/cms/[id]/edit`, `/super/blogs`, `/super/blogs/new`, `/super/blogs/[id]`, `/super/blogs/[id]/edit`, `/super/blogs/categories`, `/super/blogs/tags`, `/super/case-studies`, `/super/enquiries`, `/super/files` | `routes/cms.routes.ts`, `routes/media.routes.ts`, `routes/files.routes.ts` | `CmsPage`, `MediaFile`, `FileVersion`, `FileAcl`, `FileLink` | Web-only (`N/A` on mobile) | **6** (3/1/2/0) |
| **`SA-15`** | **Platform Support & Operational Administration** | `/super/support`, `/super/agents`, `/super/sla-policies`, `/super/escalation-rules`, `/super/bug-reports` | `routes/platform-support.routes.ts`, `routes/super.routes.ts` (`/support/agents*`, `/sla-policies*`, `/escalation-rules*`), `routes/common-flows.routes.ts` (`/super/bug-reports*`), `routes/hrm-extensions.routes.ts` (`/system/cronjobs*`), `routes/managed-scheduler.routes.ts` | `PlatformSupportTicket`, `PlatformTicketMessage`, `CmsPage(system-support-agents, system-sla-policies, system-escalation-rules)`, `Setting(bug_reports)`, `SystemCronJob`, `ScheduledJobRun` | Mobile users submit bug reports (`/api/v1/bug-reports`) visible in `/super/bug-reports` | **5** (0/4/1/0) |
| **TOTAL** | **15 Canonical Modules** | **46 Routes** (44 `/super/*` + 2 Auth) | **8 Dedicated + 16 Shared Routers** | **Zero DDL Required for Phase 2** | **9-Layer Web-Only Block + Platform Control Propagation** | **79** (`18 P0`, `32 P1`, `27 P2`, `2 P3`) |

---

## 2. Complete Route-to-Module Map (All 46 Routes Verified)

1. `/super06` (`SA-01`), `/super-login` (`SA-01`), `/super` (`SA-01`)
2. `/super/tenants` (`SA-02`), `/super/domains` (`SA-02`), `/super/domains/documentation` (`SA-02`)
3. `/super/plans` (`SA-03`), `/super/transactions` (`SA-03`), `/super/coupons` (`SA-03`), `/super/referrals` (`SA-03`)
4. `/super/marketplace` (`SA-04`)
5. `/super/users` (`SA-05`), `/super/profile` (`SA-05`)
6. `/super/roles` (`SA-06`), `/super/compliance` (`SA-06`)
7. `/super/modules` (`SA-07`)
8. `/super/settings` (`SA-08`), `/super/app-versions` (`SA-08`), `/super/languages` (`SA-08`), `/super/files/storage` (`SA-08`)
9. `/super/integrations` (`SA-09`), `/super/developer` (`SA-09`)
10. `/super/audit-logs` (`SA-10`)
11. `/super/notifications` (`SA-11`), `/super/email-templates` (`SA-11`), `/super/whatsapp-templates` (`SA-11`)
12. `/super/backup` (`SA-12`)
13. `/super/analytics` (`SA-13`), `/super/tenant-usage-metrics` (`SA-13`)
14. `/super/cms`, `/super/cms/new`, `/super/cms/[id]/edit`, `/super/blogs`, `/super/blogs/new`, `/super/blogs/[id]`, `/super/blogs/[id]/edit`, `/super/blogs/categories`, `/super/blogs/tags`, `/super/case-studies`, `/super/enquiries`, `/super/files` (`SA-14`)
15. `/super/support`, `/super/agents`, `/super/sla-policies`, `/super/escalation-rules`, `/super/bug-reports` (`SA-15`)

*(5 legacy redirect shims in `CMS/next.config.ts`: `/super/media -> /super/files`, `/super/api-docs|/super/doc|/super/docs -> /super/developer`, `/super/tenant-support-tickets -> /super/support`.)*

---

## 3. Prioritized Six-Wave Module Execution Plan

Each module executes strictly in sequence **Wave 1 (Discovery — Complete) → Wave 2 (Website UI/UX) → Wave 3 (Backend/DB/API) → Wave 4 (Website E2E Verification) → Wave 5 (Mobile Integration/Scope Verification) → Wave 6 (Final QA, Automated Tests, Module Report & CSV Update)** before starting the next module. P0 issues are resolved strictly within their owning module:

| Execution Order | Module | Owned P0s Resolved in Module | Core Verification Suite Added | Module Report Deliverable |
|---:|---|---|---|---|
| 1 | **`SA-01`** Dashboard, Auth Shell & Nav | `P2-SA01-002`, `P2-SA01-003` (+ P1 `maintenanceMiddleware`) | `phase2-sa01-dashboard-shell.test.ts` + CMS test | `PHASE2_DASHBOARD_REPORT.md` |
| 2 | **`SA-02`** Company / Tenant Management | P1 delete confirm, cache invalidation, governance confirmations | `phase2-sa02-tenants-domains.test.ts` | `PHASE2_TENANT_MANAGEMENT_REPORT.md` |
| 3 | **`SA-03`** Subscription & Billing | `P2-SA03-001` (+ P1 fake referrals, Socket leak, tx pagination) | `phase2-sa03-billing-plans.test.ts` | `PHASE2_SUBSCRIPTION_BILLING_REPORT.md` |
| 4 | **`SA-04`** Add-On Manager | Cache invalidation, Zod validation, marketplace UX | `phase2-sa04-addons.test.ts` | `PHASE2_ADDON_MANAGER_REPORT.md` |
| 5 | **`SA-05`** User & Account Admin | P1 revocation/cache, login-history immutability, role fix | `phase2-sa05-users-accounts.test.ts` | `PHASE2_USER_ACCOUNT_REPORT.md` |
| 6 | **`SA-06`** Roles, RBAC & Compliance | `P2-SA06-001` (`/super/roles` 403 fix) + Compliance draft bug | `phase2-sa06-rbac-compliance.test.ts` | `PHASE2_RBAC_PERMISSION_REPORT.md` |
| 7 | **`SA-07`** Menu Builder & Modules | Core module disable confirmation, bounded query, `super-sidebar.ts` | `phase2-sa07-modules-nav.test.ts` | `PHASE2_MENU_MODULE_REPORT.md` |
| 8 | **`SA-08`** System Settings & Config | `P2-SA08-001`..`004` (secret masking, 4 cards, maintenance confirm, R2 IDs) | `phase2-sa08-settings-storage.test.ts` | `PHASE2_SYSTEM_SETTINGS_REPORT.md` |
| 9 | **`SA-09`** Integrations & Developer | `P2-SA09-001`..`003` (plaintext secret stop, IDs, cookie auth, SSRF, docs proxy) | `phase2-sa09-integrations-dev.test.ts` | `PHASE2_INTEGRATIONS_REPORT.md` |
| 10 | **`SA-10`** Audit Logs & Monitoring | `JWT_SECRET` leak fix, search debounce, preserve `P1-AUDIT-005` | `phase2-sa10-audit-monitoring.test.ts` | `PHASE2_AUDIT_LOG_REPORT.md` |
| 11 | **`SA-11`** Notification Management | `P2-SA11-001`, `P2-SA11-002` (email keystroke flood, broadcast confirms, WA spinner) | `phase2-sa11-notifications.test.ts` | `PHASE2_NOTIFICATION_REPORT.md` |
| 12 | **`SA-12`** Backup & Restore Admin | `P2-SA12-001` (honest integrity/validation, no fake probe, `REM-04` disclosure) | `phase2-sa12-backup.test.ts` | `PHASE2_BACKUP_RESTORE_REPORT.md` |
| 13 | **`SA-13`** Platform Reports & Analytics | Unbounded `loginHistory` fix, GA4 XSS validation, `forecast` tab | `phase2-sa13-analytics.test.ts` | `PHASE2_ANALYTICS_REPORT.md` |
| 14 | **`SA-14`** CMS & Content Admin | `P2-SA14-001`..`003` (`GET /cms/blogs/:id` secret leak, `GET /cms/pages`, file manager auth) | `phase2-sa14-cms-files.test.ts` | `PHASE2_CMS_SUPPORT_REPORT.md` (Part A) |
| 15 | **`SA-15`** Platform Support & Ops | Dummy agents removal, PUT schema fixes, honest cron runner, support UX | `phase2-sa15-support-ops.test.ts` | `PHASE2_CMS_SUPPORT_REPORT.md` (Part B) |
| Final | **Cross-Module Integration, Security, Mobile, DB & Regression Sign-off** | Full regression diff + security/mobile/DB/completion reports | Full Server + CMS + Mobile + Playwright E2E | Reports #19–#24 + validated CSV |

---

## 4. Schema-Change Gate Confirmation
All 15 modules (`SA-01`..`SA-15`) have been verified against `server/prisma/schema.prisma` (`464` models). **Zero Prisma schema modifications or database migrations are required** to remediate all `75` code-executable Phase 2 findings. All structural DB improvements (`P1-AUDIT-005`/`MIG-P1-01`, `REM-05`, storage/billing indexes) remain documented in `PHASE2_DATABASE_IMPACT_REPORT.md` and strictly gated on explicit user approval after `REM-04`.
