# MASTERHRMS — Mail Module Integration Matrix

**Date:** 2026-12-17
**Legend:** ✅ Integrated via `MailDeliveryService` · ⚠️ Existing direct sender (not yet migrated) · ➖ No existing server email route identified · 🧪 Tested only with mocks

| Module | Target email capability | Current implementation | Status | Notes |
|---|---|---|---|---|
| **Central engine** | Unified send contract | `server/src/services/email/mail-delivery.service.ts` (`sendMail`) | ✅ NEW | Validation, sender routing, entitlement, quota, idempotency, tracking, retry |
| **Generic outbound** | `POST /api/email/send` | `server/src/routes/email.routes.ts` → `sendMail` | ✅ Integrated | Legacy callers get sender routing + delivery log; `GET /api/email/status` reports platform default + addon state |
| **CRM — proposals/quotations** | Proposal delivery with PDF | `server/src/services/sales-proposal.service.ts` (`dispatchProposalEmail`) → `sendMail({ sourceModule: "crm" })` | ✅ Integrated | Route forwards `senderId`/`requestedSenderId`, actor context; propagates engine error status/code 🧪 |
| **HR workflow automation (24 events)** | Employee create, leave status, payroll status, interview create/status, offer create, promotion, resignation, termination, warning, award, contract, transfer, trip, complaint, document assignment, user create, job applied | `server/src/services/hr-workflow-email.service.ts` → `sendMail({ sourceModule: hr/recruitment/payroll })` | ✅ Integrated | Notification toggles, persisted/custom templates, branding vars retained; auto-trigger middleware in `middleware/hr-email-auto-trigger.middleware.ts` unchanged 🧪 |
| **Webmail composer & empty state** | User business mail from connected mailbox or Default Mail (zero external accounts supported) | `CMS/src/components/email/mail-compose-modal.tsx` (`accountId=""` Default Mail mode) + `mailbox-client.tsx` (`Compose via Default Mail` banner) | ✅ Verified (Vitest + Playwright MCP) |Schedule send disabled for non-account senders; DevTools a11y 44px/16px labels clean |
| **Tenant admin mail console** | Connected accounts, default sender, module routing, shared mailboxes (tenant user picker + backend validation), delivery logs, retry, security info | `CMS/src/components/email/tenant-mail-settings.tsx` + `/tenant/mail-settings` (`usePermissions()`) | ✅ Integrated | RBAC admin gate on API + UI; shared mailbox user validation tested 🧪 |
| **User sender preferences** | My default sender + per-module overrides | `CMS/src/components/email/mail-preferences-card.tsx` on `/settings/email-accounts` | ✅ Verified (Chrome DevTools MCP) | Lists only selectable senders; `REAUTH_REQUIRED` excluded & warned |
| **Add-ons marketplace** | Mail addon clarity & live mailbox connection badges | `tenant-addon-storefront.tsx` banner + `/user/email-accounts` badges (`Default Mail Still Works Free`, `Connected (N)`, `Reconnect Needed`) | ✅ Integrated | Default Mail inclusion + add-on requirements explained |
| **Authentication** | Password reset, email verification, OTP/2FA, security alerts, welcome, password changed, trial activated | `server/src/lib/email.ts` (12 functions) + `EmailOutboxService` | ⚠️ Existing Platform Transactional Mail | Independent of mailboxes/add-ons; not migrated internally to mail engine (called outside tenant ALS in some flows). Reuse existing secure platform infrastructure per spec. |
| **Subscription / billing** | Subscription lifecycle, payment confirmation/rejection | `lib/email.ts` + `SubscriptionLifecycleService` / `billing.routes.ts` | ⚠️ Existing | Pre-existing lifecycle mail |
| **Calendar & Video Conferencing** | Meeting invitations (Zoom/Meet/Teams/Zoho) + ICS invites + event reminders | `conferencing-invitation.service.ts` (`sendExternalInvitations`) → `sendMail({ sourceModule: "calendar" })` + `VideoConferencingSchedulerPanel` (`<MailSenderSelect module="calendar" />`); legacy calendar/todo reminders on `lib/email.ts` / `todo-notification.service.ts` | ✅ Conferencing Integrated (Playwright MCP + 🧪); ⚠️ Event/Todo Reminders Existing Direct | Strips `hostUrl`; preserves legacy `MailerFactory.testTransport` partial mock fallback |
| **Tasks / To-Do** | Todo notification emails | `todo-notification.service.ts` (`sendTodoNotificationEmail`) | ⚠️ Existing Direct | Pre-existing direct helper |
| **Recruitment** | Candidate status / interview / offer invites | HR workflow auto-trigger + `conferencing-invitation.service.ts` → `sendMail({ sourceModule: "recruitment" | "calendar" })` | ✅ Integrated 🧪 | Uses sender routing & platform Default Mail |
| **Finance — invoices & receipts** | Invoice PDF delivery & payment receipt dispatch | `server/src/routes/invoices.routes.ts` (`buildInvoicePdfForSale`, `POST /:id/send`, optional `sendReceipt` on `POST /:id/payments`) → `sendMail({ sourceModule: "finance" })` + `CMS/src/app/(workspace)/invoices/page.tsx` (`<ModuleEmailSendDialog>`) | ✅ Integrated 🧪 | Real PDF buffer attached; verified in `mail-hybrid-security.test.ts` |
| **Payroll** | Confidential employee payslip email with PDF attachment & payroll run status | `PaydeskPayrollService.remindPayslip` & `dispatchRunPayslips` + `POST /payslips/:id/remind` & `/send` → `sendMail({ sourceModule: "payroll" })` + `hr/payroll/payslips/page.tsx` (`<ModuleEmailSendDialog lockRecipient />`) | ✅ Integrated 🧪 | `403 CONFIDENTIAL_PAYSLIP_RECIPIENT` locks to employee email; failed sends record `"failed"` honestly |
| **CRM — contacts & proposals** | Proposal delivery with PDF + Contact directory emails | `sales-proposal.service.ts` → `sendMail({ sourceModule: "crm" })`; `SendProposalDialog` (`<MailSenderSelect>`); `crm/page.tsx` (`<ModuleEmailSendDialog>` replacing raw `mailto:`) | ✅ Integrated 🧪 | Supports explicit sender selection & Default Mail |
| **Helpdesk** | Ticket requester/agent email updates | `server/src/routes/helpdesk.routes.ts` (`POST /tickets/:id/email-update`) → `sendMail({ sourceModule: "helpdesk" })` + `me/helpdesk/page.tsx` | ✅ Verified (Playwright MCP + Typecheck) | Tested opening `Email Ticket TCK-947551` live in Playwright (`200 /api/mail/senders?module=helpdesk`) |
| **Projects** | Project status updates to stakeholders/clients | `server/src/routes/projects.routes.ts` (`POST /:id/send-update`) → `sendMail({ sourceModule: "projects" })` + `projects-addon-workspace.tsx` | ✅ Verified (Playwright MCP + Typecheck) | Tested opening `Email Project Update` live in Playwright (`200 /api/mail/senders?module=projects`) |
| **Procurement** | Purchase Order vendor email dispatch | `server/src/routes/purchases.routes.ts` (`POST /:id/send`) → `sendMail({ sourceModule: "procurement" })` + `purchases/page.tsx` | ✅ Integrated | Server RBAC + `<ModuleEmailSendDialog module="procurement" />` |
| **Training & LMS** | Training session participant email notices | `server/src/routes/hr-training.routes.ts` (`POST /sessions/:id/notify`) → `sendMail({ sourceModule: "training" })` | ✅ Integrated | Server endpoint wired to central engine |
| **Performance** | Appraisal / review participant email notices | `server/src/routes/hr-performance.routes.ts` (`POST /reviews/:id/notify`) → `sendMail({ sourceModule: "performance" })` | ✅ Integrated | Server endpoint wired to central engine |
| **Newsletter** | Campaign dispatch | `newsletter.service.ts` — pre-existing stub marks campaign SENT without sending | ⚠️ Pre-existing broken | Not in hybrid scope; flagged from prior audit |
| **External gateways** | Sendinblue / Amazon SES helpers | `external-gateways.service.ts` | ⚠️ Existing direct | Out of central engine; entitlement-less |
| **Mobile app** | Mail-related API use | Reuses same backend APIs | ➖ Not assessed in depth | Out of scope for this phase |

## Integration pattern for remaining modules

```ts
import { sendMail } from "../services/email/mail-delivery.service";

const result = await sendMail({
  tenantId,
  userId: req.user?.id || req.user?.userId,
  actorEmail: req.user?.email,
  roles: req.user?.roles || [],
  isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
  sourceModule: "finance",             // finance | crm | recruitment | hr | projects | helpdesk | procurement ...
  sourceResourceId: invoice.id,
  to: recipientEmail,
  subject, html, text,
  attachments,                          // Buffer-based attachments
  requestedSenderId: req.body?.senderId || null,
  classification: "business",
  idempotencyKey: `invoice-send:${invoice.id}:${version}`,
});
```

Must be called inside an active tenant request context (`requireAuth` → `resolveTenantContext`), or `tenantStorage.run(...)` for background jobs. Platform transactional flows should use `classification: "transactional"` and stay on the platform default identity.
