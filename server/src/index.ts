import "express-async-errors";
import { ensureLocalEnvLoaded } from "./lib/db-url";
import { resolveBackgroundWorkerConfig } from "./lib/db-safety-guard";
ensureLocalEnvLoaded();

import path from "path";
import fs from "fs";
import crypto from "crypto";
import cookieParser from "cookie-parser";
import { validateServerEnv } from "./config/env";
import { buildApiErrorEnvelope } from "./lib/api-contract";
import { logger, requestCorrelationMiddleware } from "./lib/logger";
import {
  redMetricsMiddleware,
  requireMetricsAccess,
  metricsRouteHandler,
  getRuntimeTelemetrySnapshot,
} from "./lib/metrics";
import { captureException, isOtelEnabled, isSentryEnabled } from "./lib/telemetry";
import { csrfCookieProtectionMiddleware } from "./lib/auth-cookies";
import { enforceIdempotency } from "./middleware/idempotency.middleware";
import { IdempotencyService } from "./services/idempotency.service";
import { TenantConnectionManager } from "./services/tenant-connection-manager.service";

// Centralized environment detection (local `.env` loading is handled strictly by `ensureLocalEnvLoaded()` above so test runs never inherit production `.env` credentials)
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT);

// Global BigInt JSON serialization support for Express API boundaries
if (!(BigInt.prototype as any).toJSON) {
  (BigInt.prototype as any).toJSON = function () {
    const intVal = Number(this);
    return Number.isSafeInteger(intVal) ? intVal : this.toString();
  };
}

// Global process error logging (ensures crashes appear in Vercel runtime logs without secret leakage)
process.on("unhandledRejection", (reason: any) => {
  captureException(reason instanceof Error ? reason : new Error(String(reason?.message || reason)), {
    tags: { source: "unhandledRejection" },
  });
});

process.on("uncaughtException", (err: Error) => {
  captureException(err, { tags: { source: "uncaughtException" } });
  if (process.env.NODE_ENV !== "test" && !isServerless) {
    void handleGracefulShutdown("uncaughtException");
  }
});

import { validateStartupCryptoConfig, getEmailCryptoConfigDiagnostics, timingSafeEqualString } from "./lib/crypto-config";
import { ensurePqcReady } from "./lib/pqc-crypto";
import { validateTenantModelClassifications } from "./config/tenant-models.config";
import { apiErrorSanitizerMiddleware, sanitizeErrorMessage } from "./lib/sanitize-error";

const REQUIRED_ENV_VARS = ["DATABASE_URL", "JWT_SECRET"];
export function getMissingRequiredEnvNames(): string[] {
  return REQUIRED_ENV_VARS.filter((name) => !process.env[name] || process.env[name]?.trim() === "");
}
const envValidation = validateServerEnv();
if (!envValidation.valid) {
  const msg = `🛑 [CONFIG] Invalid environment configuration: ${envValidation.errors.join("; ")}`;
  logger.error({ errors: envValidation.errors }, "startup_env_invalid");
  if (process.env.NODE_ENV === "production") {
    throw new Error(msg);
  }
}
for (const warning of envValidation.warnings) {
  logger.warn({ warning }, "startup_env_warning");
}

// SEC-006: Validate tenant model classifications have zero conflicts on startup
const modelClassificationCheck = validateTenantModelClassifications();
if (!modelClassificationCheck.valid) {
  const msg = `🛑 [CRITICAL SECURITY] Tenant model classification conflicts: ${modelClassificationCheck.conflicts.join("; ")}`;
  logger.error({ conflicts: modelClassificationCheck.conflicts }, "tenant_model_classification_conflict");
  if (process.env.NODE_ENV === "production") {
    throw new Error(msg);
  }
}

// SEC-010: Fail closed in production when mandatory cryptographic secrets are missing or weak
const cryptoStartupCheck = validateStartupCryptoConfig({
  checkAllServices: process.env.NODE_ENV === "production",
});
if (!cryptoStartupCheck.valid) {
  const msg = `🛑 [CRITICAL SECURITY] Cryptographic configuration errors on startup: ${cryptoStartupCheck.errors.join("; ")}`;
  logger.error({ errors: cryptoStartupCheck.errors }, "crypto_config_invalid");
  if (process.env.NODE_ENV === "production") {
    throw new Error(msg);
  }
}
if (cryptoStartupCheck.warnings.length > 0 && process.env.NODE_ENV === "production") {
  for (const warning of cryptoStartupCheck.warnings) {
    logger.warn({ warning }, "crypto_security_notice");
  }
}

import express from "express";
import cors from "cors";
import compression from "compression";
import { prefersHtmlErrorResponse, renderCompassOtterErrorHtml } from "./lib/compass-otter-error-page";
import { authRouter } from "./routes/auth.routes";
import { workspaceRouter } from "./routes/workspace.routes";
import { workspaceBootstrapRouter } from "./routes/workspace-bootstrap.routes";
import { hrEmailAutoTriggerMiddleware } from "./middleware/hr-email-auto-trigger.middleware";
import { workspaceRoutingRouter } from "./routes/workspace-routing.routes";
import { tenantDomainRouter } from "./routes/tenant-domain.routes";
import { workspaceHostMiddleware } from "./middleware/workspace-host.middleware";
import { getBaseDomain, getCachedCustomDomain, setCachedCustomDomain } from "./lib/workspace-host";
import { rawPrisma, prisma as proxiedPrisma } from "./prisma";
const prisma = rawPrisma || proxiedPrisma;
import { cmsRouter } from "./routes/cms.routes";
import { dashboardRouter } from "./routes/dashboard.routes";
import { employeesRouter } from "./routes/employees.routes";
import { hrEmployeesRouter } from "./routes/hr-employees.routes";
import { attendanceRouter } from "./routes/attendance.routes";
import { leaveRouter } from "./routes/leave.routes";
import { payrollRouter } from "./routes/payroll.routes";
import { payrollPhase1Router } from "./routes/payroll-phase1.routes";
import { payrollCyclesRouter } from "./routes/payroll-cycles.routes";
import {
  paydeskPayrollRouter,
  paydeskSearchRouter,
  paydeskNotificationPreferencesRouter,
} from "./routes/paydesk-payroll.routes";
import { PaydeskPayrollService } from "./services/paydesk-payroll.service";
import { runProjectOverdueAndDigestCron } from "./cron/project-digest.cron";
import { bankDisbursementRouter } from "./routes/bank-disbursement.routes";
import { statutoryReturnsRouter } from "./routes/statutory-returns.routes";
import { contractBillingRouter } from "./routes/contract-billing.routes";
import { statutoryRegistersRouter } from "./routes/statutory-registers.routes";
import { invoicesRouter } from "./routes/invoices.routes";
import { crmRouter } from "./routes/crm.routes";
import { superRouter } from "./routes/super.routes";
import { superStorageRouter } from "./routes/super-storage.routes";
import { superInsightsRouter } from "./routes/super-insights.routes";
import { superBroadcastsRouter, platformBroadcastsRouter } from "./routes/super-broadcasts.routes";
import {
  superGlobalNotificationsRouter,
  platformGlobalNotificationsRouter,
} from "./routes/global-notifications.routes";
import {
  commonFlowsPublicRouter,
  commonFlowsAuthRouter,
  commonFlowsSuperRouter,
  commonFlowsSuperBugReportsRouter,
} from "./routes/common-flows.routes";
import { GlobalNotificationQueueService } from "./services/global-notifications/global-notification-queue.service";
import { superTenantLifecycleRouter } from "./routes/super-tenant-lifecycle.routes";
import { superApiKeysRouter } from "./routes/super-api-keys.routes";
import { superIntegrationsRouter } from "./routes/super-integrations.routes";
import { tenantStorageRouter } from "./routes/tenant-storage.routes";
import { addonsRouter } from "./routes/addons.routes";
import { emailRouter } from "./routes/email.routes";
import { mailRouter } from "./routes/mail.routes";
import { userEmailAccountsRouter, handleMailOAuthCallback } from "./routes/user-email-accounts.routes";
import { okrRouter } from "./routes/okr.routes";
import { hrAppraisalsRouter, meAppraisalsRouter } from "./routes/appraisal-cycles.routes";
import { hrCompensationRouter, meCompensationRouter } from "./routes/compensation-planning.routes";
import { hrPreboardingRouter, publicPreboardingRouter } from "./routes/preboarding-bgv.routes";
import { hrSmartAttendanceRouter, meSmartAttendanceRouter } from "./routes/smart-attendance.routes";
import { hrWhatsappBotRouter, meWhatsappBotRouter, publicWhatsappWebhookRouter } from "./routes/whatsapp-ess.routes";
import { whatsappEmbeddedSignupRouter } from "./routes/whatsapp-embedded-signup.routes";
import { superWhatsappTemplatesRouter } from "./routes/super-whatsapp-templates.routes";
import { hrEngagementRouter, meEngagementRouter } from "./routes/engagement-suite.routes";
import { hrBenefitsRouter, meBenefitsRouter } from "./routes/benefits-admin.routes";
import { hrPoshComplianceRouter, mePoshRouter } from "./routes/posh-compliance.routes";
import { hrExitIntelligenceRouter } from "./routes/exit-intelligence.routes";
import { hrClraRouter } from "./routes/clra-management.routes";
import { hrOrgEntitiesRouter } from "./routes/hr-org-entities.routes";
import { wave4ApprovedRouter } from "./routes/wave4-approved-apis.routes";
import { markDeprecatedRoute } from "./middleware/deprecation-headers.middleware";
import {
  hrSuccessionSkillsRouter,
  meSuccessionSkillsRouter,
  hrEwaRouter,
  meEwaRouter,
  hrPeopleAnalyticsAiRouter,
} from "./routes/wave3-talent-ewa-ai.routes";
import {
  hrEnterpriseIntegrationsRouter,
  hrPlantOpsRouter,
} from "./routes/wave3-vernacular-integrations-plant.routes";
import { assetsRouter } from "./routes/assets.routes";
import { figmaSuiteRouter } from "./routes/figma-suite.routes";
import { recruitmentRouter, publicJobsRouter } from "./routes/recruitment.routes";
import { shiftsRouter } from "./routes/shifts.routes";
import { expensesRouter } from "./routes/expenses.routes";
import { trainingRouter } from "./routes/training.routes";
import { offboardingRouter } from "./routes/offboarding.routes";
import { documentsRouter } from "./routes/documents.routes";
import { fbpRouter } from "./routes/fbp.routes";
import { helpdeskRouter } from "./routes/helpdesk.routes";
import { platformSupportRouter } from "./routes/platform-support.routes";
import { announcementsRouter } from "./routes/announcements.routes";
import { organizationRouter } from "./routes/organization.routes";
import { hrDashboardRouter } from "./routes/hr-dashboard.routes";
import { tenantOnboardingRouter } from "./routes/tenant-onboarding.routes";
import { documentTypesRouter } from "./routes/document-types.routes";
import { hrMeetingsRouter } from "./routes/hr-meetings.routes";
import { videoConferencingRouter } from "./routes/video-conferencing.routes";
import { feedbackRouter } from "./routes/feedback.routes";
import { knowledgeBaseRouter } from "./routes/knowledge-base.routes";
import { financialGoalsRouter } from "./routes/financial-goals.routes";
import { teamWorkloadRouter } from "./routes/team-workload.routes";
import { lmsRouter } from "./routes/lms.routes";
import { formsRouter } from "./routes/forms.routes";
import { esignatureRouter } from "./routes/esignature.routes";
import { complianceRouter } from "./routes/compliance.routes";
import { biometricRouter, publicBiometricRouter, iclockRouter } from "./routes/biometric.routes";
import accountingRouter from "./routes/accounting.routes";
import { aiRouter } from "./routes/ai.routes";
import { productsRouter } from "./routes/products.routes";
import { salesRouter } from "./routes/sales.routes";
import { storesRouter } from "./routes/stores.routes";
import { batchesRouter } from "./routes/batches.routes";
import { stockTakesRouter } from "./routes/stock-takes.routes";
import { promotionsRouter } from "./routes/promotions.routes";
import { quotationsRouter } from "./routes/quotations.routes";
import { customersRouter } from "./routes/customers.routes";
import { chatRouter } from "./routes/chat.routes";
import { chatExtensionsRouter } from "./routes/chat-extensions.routes";
import { pushRouter } from "./routes/push.routes";
import { callRouter } from "./routes/call.routes";
import { qzRouter } from "./routes/qz.routes";
import { transfersRouter } from "./routes/transfers.routes";
import { ecommerceRouter } from "./routes/ecommerce.routes";
import { integrationRouter } from "./routes/integration.routes";
import {
  tenantProductivityOAuthRouter,
  handleProductivityOAuthCallback,
} from "./routes/tenant-productivity-oauth.routes";
import { strategyStudioRouter } from "./routes/strategy-studio.routes";
import { woocommerceRouter } from "./routes/woocommerce.routes";
import { shopifyRouter } from "./routes/shopify.routes";
import { alertsRouter } from "./routes/alerts.routes";
import { WebhookRetryWorker } from "./modules/outbound-webhooks/webhook-retry.worker";
import { AttendanceAutomationService } from "./services/attendance-automation.service";
import { projectsRouter } from "./routes/projects.routes";
import { projectsWorkspaceRouter } from "./routes/projects-workspace.routes";
import { projectsPublicRouter, projectsExpansionRouter } from "./routes/projects-expansion.routes";
import { suppliersRouter } from "./routes/suppliers.routes";
import { purchasesRouter } from "./routes/purchases.routes";
import { adjustmentsRouter } from "./routes/adjustments.routes";
import { paymentsRouter, razorpayWebhookHandler } from "./routes/payments.routes";
import { docsRouter } from "./routes/docs.routes";
import { returnsRouter } from "./routes/returns.routes";
import { clientRouter } from "./routes/client.routes";
import { vendorPortalRouter } from "./routes/vendor-portal.routes";
import { awardsRouter } from "./routes/awards.routes";
import { certificateStudioRouter } from "./routes/certificate-studio.routes";
import { warningsRouter } from "./routes/warnings.routes";
import { workflowsRouter } from "./routes/workflows.routes";
import { overtimeRouter, wfhRouter, handleReviewOvertimeRequest, handleReviewWfhRequest, promotionRouter, probationRouter, providentFundRouter, bannedIpRouter, systemMaintenanceRouter } from "./routes/hrm-extensions.routes";
import { budgetsRouter } from "./routes/budgets.routes";
import { customFieldsRouter } from "./routes/custom-fields.routes";
import { campaignsRouter } from "./routes/campaigns.routes";
import { todosRouter } from "./routes/todos.routes";
import { notesRouter } from "./routes/notes.routes";
import { calendarRouter } from "./routes/calendar.routes";
import { pusherRouter } from "./routes/pusher.routes";
import { requireActiveSubscription } from "./middleware/subscription";
import { maintenanceMiddleware } from "./middleware/maintenance";
import { billingRouter, handleRazorpayWebhook } from "./routes/billing.routes";
import aiAssistantRouter from "./routes/ai-assistant.routes";
import aiDocumentRouter from "./routes/ai-document.routes";
import planningStrategyRouter from "./routes/planning-strategy.routes";
import { commerceRouter } from "./routes/commerce.routes";
import { timesheetsRouter } from "./routes/timesheets.routes";
import { settingsRouter } from "./routes/settings.routes";
import { mediaRouter } from "./routes/media.routes";
import { filesRouter } from "./routes/files.routes";
import { publicFilesRouter } from "./routes/public-files.routes";
import { webdavRouter } from "./routes/webdav.routes";
import { appConfigRouter } from "./routes/app-config.routes";
import { employeeSelfServiceRouter } from "./routes/employee-self-service.routes";
import { verifyDigitalIdToken } from "./services/digital-id-wallet.service";
import { hrProfileChangesRouter } from "./routes/hr-profile-changes.routes";
import { companyProfileRouter } from "./routes/company-profile.routes";
import { SettingsService } from "./services/settings/settings.service";
import { getUploadsRoot, MediaService } from "./services/media/media.service";
import { uploadsSecurityMiddleware, isPublicUploadPath } from "./middleware/uploads-security.middleware";
import { requireAuth, requireSuperAdmin } from "./middleware/auth";
import { resolveTenantContext } from "./middleware/tenant-context.middleware";
import { platformFoundationRouter } from "./routes/platform-foundation.routes";
import { OutboxService } from "./services/outbox.service";
import { EmailOutboxService } from "./services/email-outbox.service";
import { MailBackgroundWorker } from "./services/email/mail-background-worker.service";
import {
  securityHeadersMiddleware,
  prototypePollutionSanitizerMiddleware,
  authRateLimiter,
  globalApiRateLimiter,
  publicApiRateLimiter,
  aiEndpointRateLimiter,
  scimRateLimiter,
} from "./middleware/security-hardening.middleware";
import { getLoginQueueStats } from "./lib/password-worker-pool";
import { getLockoutTrackerStats } from "./lib/login-protection";
import { ConfigAuditService } from "./services/config-audit.service";
import { twoFactorRouter } from "./modules/two-factor-auth/two-factor.routes";
import { backupRestoreRouter } from "./modules/backup-restore/backup-restore.routes";
import { activityLogsRouter } from "./modules/activity-logs/activity-logs.routes";
import { internalRemindersRouter } from "./modules/internal-reminders/internal-reminders.routes";
import { publicApiRouter } from "./modules/public-api/public-api.routes";
import { PublicApiService } from "./modules/public-api/public-api.service";
import { samlSsoRouter } from "./routes/saml-sso.routes";
import { masterhrmsSuiteBridgesRouter } from "./routes/masterhrms-suite-bridges.routes";
import { attendanceVerificationRouter } from "./routes/attendance-verification.routes";
import { fieldOperationsRouter } from "./routes/field-operations.routes";
import { supergroupsRouter, scimRouter } from "./routes/supergroups-scim.routes";
import { noticeBoardRouter } from "./modules/notice-board/notice-board.routes";
import { zoomWebhookPublicRouter } from "./routes/zoom-webhook.routes";
import { outboundWebhooksRouter } from "./modules/outbound-webhooks/outbound-webhooks.routes";
import { smsGatewayRouter } from "./modules/sms-gateway/sms-gateway.routes";
import { smartDashboardRouter } from "./routes/smart-dashboard.routes";
import { smartReportsRouter } from "./routes/smart-reports.routes";
import { aiBusinessAdvisorRouter } from "./routes/ai-business-advisor.routes";
import { suggestionBoxRouter } from "./routes/suggestion-box.routes";
import { UnifiedCatalogService } from "./services/unified-catalog.service";

import http from "http";
import { initSocket, closeSocket } from "./socket";
import { runBiometricAutoSync } from "./cron/biometric-sync";
import { runBiometricReconciliation } from "./cron/biometric-reconcile.cron";
import { runSubscriptionExpiryRemindersCron } from "./cron/subscription-reminder.cron";
import { runDocumentExpiryCron } from "./cron/document-expiry.cron";
import { runProbationContractExpiryCron } from "./cron/probation-contract-expiry.cron";
import { runReportingManagerChangeScheduler } from "./cron/reporting-manager-change.cron";
import { runExpireTrialsCron, runRenewalsAndGraceCron } from "./cron/saas-billing.cron";
import { runComplaintFollowUpReminderCron } from "./cron/complaint-followup-reminder.cron";
import {
  runAttendanceMissingPunchAlertCron,
  runHelpdeskSlaEscalationCron,
  runLeavePeriodicAccrualCron,
  runLeaveYearEndRolloverCron,
  runLmsCertExpiryCron,
  runReportsScheduledDispatchCron,
} from "./cron/wave2-core-automations.cron";
import {
  startChatScheduledMessagesCron,
  stopChatScheduledMessagesCron,
} from "./cron/chat-scheduled-messages";
import { CalendarReminderScheduler, registerCalendarReminderSchedule } from "./services/calendar-reminder.scheduler";
import { backgroundTaskMiddleware } from "./lib/background-tasks";
import { managedSchedulerRouter } from "./routes/managed-scheduler.routes";
import { ManagedSchedulerService } from "./services/scheduler/managed-scheduler.service";
import { mobileSuperappRouter } from "./routes/mobile-superapp.routes";
import { verticalsHealthcareRouter } from "./routes/verticals-healthcare.routes";
import { verticalsEducationRouter } from "./routes/verticals-education.routes";
import { verticalsOperationsRouter } from "./routes/verticals-operations.routes";
import { verticalsPacksRouter } from "./routes/verticals-packs.routes";

const app = express();
app.disable("x-powered-by");
const PORT = process.env.PORT || 4000;
const HOST = process.env.HOST || "0.0.0.0";
let isShuttingDown = false;

// Enable reverse-proxy header trust (X-Forwarded-For, X-Forwarded-Proto) for Nginx / Cloudflare
app.set("trust proxy", 1);

// Observability: Correlation IDs, W3C traceparent, Pino request logs, and RED/USE Prometheus metrics
app.use(requestCorrelationMiddleware);
app.use(redMetricsMiddleware);

// Cookie parser for HttpOnly session & refresh cookies (CHK-04.01)
app.use(cookieParser());

// Ensure ESM post-quantum crypto modules are loaded before any route runs (Vercel Node 24 CJS/ESM compat)
app.use(async (_req, _res, next) => {
  try {
    await ensurePqcReady();
    next();
  } catch (err) {
    next(err);
  }
});

// Serverless-safe realtime delivery: hold the response until tracked Pusher / Web Push work completes
app.use(backgroundTaskMiddleware);

app.use(securityHeadersMiddleware);

import {
  allowedOrigins,
  isOriginAllowed,
  isSameHostOrigin,
  resolveTrustedRequestHost,
} from "./lib/cors-origin";
export { isOriginAllowed };

app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    if (!origin) {
      return callback(null, { origin: true, credentials: true });
    }
    const reqHost = resolveTrustedRequestHost(req.headers);
    if (isOriginAllowed(origin) || isSameHostOrigin(origin, reqHost)) {
      return callback(null, { origin: true, credentials: true });
    }
    return callback(null, { origin: false, credentials: true });
  }),
);

// Explicit 403 response for disallowed origin if origin header was sent and rejected
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const reqHost = resolveTrustedRequestHost(req.headers);
  if (origin && !isOriginAllowed(origin) && !isSameHostOrigin(origin, reqHost)) {
    return res.status(403).json({
      error: "CORS origin forbidden",
      code: "CORS_DISALLOWED",
      origin,
    });
  }
  next();
});

// CSRF protection for cookie-authenticated state-changing requests (CHK-04.07)
app.use(csrfCookieProtectionMiddleware);

app.post("/api/payments/razorpay/webhook", express.raw({ type: "application/json" }), razorpayWebhookHandler);

// PENTEST-005 (PT-DOS-01): Enforce strict 256kb JSON limit on unauthenticated auth credential endpoints
// before the 50mb global parser to prevent memory exhaustion DoS attacks.
const strictAuthJsonParser = express.json({
  limit: "256kb",
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  },
});
app.use(
  [
    "/api/auth/login",
    "/api/v1/auth/login",
    "/api/auth/unlock",
    "/api/v1/auth/unlock",
    "/api/auth/super-login",
    "/api/v1/auth/super-login",
    "/api/auth/register",
    "/api/v1/auth/register",
    "/api/auth/forgot-password",
    "/api/v1/auth/forgot-password",
    "/api/auth/reset-password",
    "/api/v1/auth/reset-password",
    "/api/auth/verify-reset-otp",
    "/api/v1/auth/verify-reset-otp",
    "/api/auth/2fa/verify-login",
    "/api/v1/auth/2fa/verify-login",
  ],
  strictAuthJsonParser
);

app.use(
  express.json({
    limit: "50mb",
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// P1-API-007: Recursively strip prototype-pollution keys (__proto__, constructor, prototype) globally
app.use(prototypePollutionSanitizerMiddleware);

// Global API Error Sanitizer: strip raw Prisma invocation frames and local filesystem paths from 4xx/5xx JSON payloads
app.use(apiErrorSanitizerMiddleware);

// Clean JSON 413 response for oversized payloads (never leak Express HTML stack traces)
app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err && (err.type === "entity.too.large" || err.status === 413)) {
    return res.status(413).json({
      error: "Request payload exceeds the maximum allowed size for this endpoint.",
      code: "PAYLOAD_TOO_LARGE",
    });
  }
  return next(err);
});
// NOTE: Do NOT include "multipart/*" or "*/*" here — multer handles multipart/form-data
// and express.text consuming it first causes "Unexpected end of form" errors in multer.
app.use(
  express.text({
    type: (req) => {
      const ct = req.headers["content-type"] || "";
      // Skip multipart — let multer handle it
      if (ct.startsWith("multipart/")) return false;
      // Match text/* and application/octet-stream only
      return ct.startsWith("text/") || ct === "application/octet-stream";
    },
  }),
);
const uploadsDir = getUploadsRoot();
try {
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
} catch (e: any) {
  console.warn("⚠️ [UPLOADS] Read-only or inaccessible uploads directory:", e?.message);
}

// Static route for Addon Icons
const addonsIconsDir = fs.existsSync(path.resolve(__dirname, "../public/addons-icons"))
  ? path.resolve(__dirname, "../public/addons-icons")
  : path.resolve(__dirname, "../../public/addons-icons");

if (fs.existsSync(addonsIconsDir)) {
  app.use(
    ["/addons-icons", "/api/addons-icons"],
    express.static(addonsIconsDir, {
      maxAge: "30d",
      etag: true,
      lastModified: true,
    })
  );
}

// Static route for Compass Otter Error Assets
const errorOtterDir = fs.existsSync(path.resolve(__dirname, "../public/assets/error-otter"))
  ? path.resolve(__dirname, "../public/assets/error-otter")
  : path.resolve(__dirname, "../../public/assets/error-otter");

if (fs.existsSync(errorOtterDir)) {
  app.use(
    ["/assets/error-otter", "/api/assets/error-otter"],
    express.static(errorOtterDir, {
      maxAge: "30d",
      etag: true,
      lastModified: true,
    })
  );
}

app.use(
  ["/uploads", "/api/uploads"],
  uploadsSecurityMiddleware,
  express.static(uploadsDir, {
    maxAge: "7d",
    etag: true,
    lastModified: true,
    fallthrough: true,
  }),
  async (req, res) => {
    try {
      const relPath = decodeURIComponent(req.path || "").replace(/^[/\\]+/, "");
      if (!relPath || relPath.includes("..")) {
        return res.status(404).json({ error: "File not found" });
      }
      const blob = await MediaService.fetchMediaBlobByRelativePath(
        relPath,
        (req as any).verifiedUploadTenantId
      );
      if (!blob) {
        return res.status(404).json({ error: "File not found" });
      }
      // Cache warm copy on local `/tmp/uploads` atomically in background for subsequent requests
      void (async () => {
        try {
          const abs = path.resolve(uploadsDir, relPath);
          if (abs.startsWith(path.resolve(uploadsDir))) {
            const dir = path.dirname(abs);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            const tmpPath = `${abs}.tmp.${process.pid}.${Date.now()}`;
            await fs.promises.writeFile(tmpPath, blob.buffer);
            await fs.promises.rename(tmpPath, abs);
          }
        } catch { }
      })();

      const mime = blob.mimeType || "application/octet-stream";
      const lowerRel = relPath.toLowerCase();
      const isActiveMarkup =
        mime.includes("svg") ||
        mime.includes("html") ||
        mime.includes("xml") ||
        lowerRel.endsWith(".svg") ||
        lowerRel.endsWith(".html") ||
        lowerRel.endsWith(".htm");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", isPublicUploadPath(relPath) ? "public, max-age=86400" : "private, max-age=300");
      if (isActiveMarkup) {
        res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
        res.setHeader("Content-Disposition", "attachment");
      }
      res.setHeader("Content-Type", mime);

      const total = blob.buffer.length;
      const range = req.headers.range;
      if (range && range.startsWith("bytes=")) {
        const [startStr, endStr] = range.replace(/bytes=/, "").split("-");
        const start = Math.max(0, parseInt(startStr, 10) || 0);
        const end = endStr ? Math.min(total - 1, parseInt(endStr, 10)) : total - 1;
        if (start <= end && start < total) {
          res.status(206);
          res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
          res.setHeader("Content-Length", String(end - start + 1));
          return res.end(blob.buffer.subarray(start, end + 1));
        }
      }
      res.setHeader("Content-Length", String(total));
      return res.end(blob.buffer);
    } catch {
      return res.status(404).json({ error: "File not found" });
    }
  }
);
app.use(compression()); // Gzip all responses — 60-80% smaller payloads

// ── 1. Core Platform Health Probes & Secured Metrics (Bypass host, auth, & subscription middlewares) ──
// CHK-12.01: Liveness ONLY detects process/event-loop hang (stays 200 during graceful drain so K8s doesn't SIGKILL)
app.get(["/api/health/live", "/health/live", "/live"], (_req, res) => {
  return res.status(200).json({
    status: isShuttingDown ? "draining" : "alive",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    service: "Master HRMS API",
  });
});

app.get(["/api/health/db", "/health/db"], async (_req, res) => {
  if (!process.env.DATABASE_URL) {
    return res.status(503).json({ ok: false, error: "DATABASE_URL is not configured" });
  }
  try {
    const timeoutMs = 1500;
    const dbPingPromise = prisma.$queryRaw`SELECT 1`;
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Database ping timed out")), timeoutMs)
    );
    await Promise.race([dbPingPromise, timeoutPromise]);
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(503).json({ ok: false, error: "Database unreachable" });
  }
});

// CHK-12.02: Readiness flips immediately to 503 during shutdown or DB outage (1s DB ping budget)
app.get(["/api/health/ready", "/health/ready", "/ready"], async (_req, res) => {
  if (isShuttingDown) {
    return res.status(503).json({ status: "not_ready", error: "Server is shutting down" });
  }
  if (!process.env.DATABASE_URL) {
    return res.status(503).json({
      status: "not_ready",
      timestamp: new Date().toISOString(),
      database: { status: "disconnected" },
      error: "DATABASE_URL is not configured",
    });
  }
  const timeoutMs = 1000;
  const startTime = Date.now();
  try {
    const dbPingPromise = (async () => {
      await prisma.$queryRaw`SELECT 1`;
      return Date.now() - startTime;
    })();
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Database readiness ping timed out")), timeoutMs)
    );
    const latencyMs = await Promise.race([dbPingPromise, timeoutPromise]);
    return res.status(200).json({
      status: "ready",
      timestamp: new Date().toISOString(),
      database: { status: "connected", latencyMs },
    });
  } catch {
    return res.status(503).json({
      status: "not_ready",
      timestamp: new Date().toISOString(),
      database: { status: "disconnected" },
      error: "Primary database readiness check failed",
    });
  }
});

// CHK-11.06: Secured Prometheus RED/USE /metrics endpoint
app.get(["/metrics", "/api/metrics"], requireMetricsAccess, metricsRouteHandler);

// GET /api/health — Minimal high-availability response
app.get(["/api/health", "/health"], (_req, res) => {
  return res.status(200).json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    service: "Master HRMS API",
  });
});

// GET /api/subdomain-check — Lightweight subdomain reachability probe.
// Required directly on Express because Vercel rewrites /api/(.*) to service "server",
// shadowing CMS/src/app/api/subdomain-check/route.ts in production.
app.options(["/api/subdomain-check", "/subdomain-check"], (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  return res.status(204).end();
});

app.get(["/api/subdomain-check", "/subdomain-check"], (req, res) => {
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({
    ok: true,
    service: "masterhrms-api",
    host,
    baseDomain: getBaseDomain(),
  });
});

// Public Digital Employee ID QR verification endpoint (scanned from Apple Wallet, Google Wallet, or ID Badge)
app.get("/api/v1/digital-id/verify/:token", async (req, res) => {
  try {
    const decoded = verifyDigitalIdToken(String(req.params.token || ""));
    if (!decoded || typeof decoded.e !== "string") {
      return res.status(404).json({
        verified: false,
        error: "Invalid or tampered Digital Employee ID badge.",
      });
    }
    const emp = await (rawPrisma || prisma).employee.findUnique({
      where: { id: decoded.e },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        status: true,
        department: { select: { name: true } },
        designation: { select: { name: true } },
        tenant: { select: { name: true } },
      },
    });
    if (!emp) {
      return res.status(404).json({ verified: false, error: "Employee badge no longer active." });
    }
    const active = String(emp.status || "").toUpperCase() === "ACTIVE";
    return res.json({
      verified: active,
      status: emp.status,
      employeeCode: emp.employeeCode,
      fullName: `${emp.firstName || ""} ${emp.lastName || ""}`.trim(),
      designation: emp.designation?.name || "Employee",
      department: emp.department?.name || "General",
      organization: emp.tenant?.name || "Master HRMS",
      verifiedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[GET /api/v1/digital-id/verify] Error:", err);
    return res.status(500).json({ verified: false, error: "Unable to verify badge right now." });
  }
});

// GET /api/health/queues — Protected queue observability (Super Admin or x-diag-token)
app.get(["/api/health/queues", "/health/queues"], (req, res, next) => {
  const diagToken = process.env.DIAG_TOKEN;
  const headerToken = typeof req.headers["x-diag-token"] === "string" ? req.headers["x-diag-token"] : "";
  if (diagToken && headerToken && timingSafeEqualString(headerToken, diagToken)) {
    return next();
  }
  return requireAuth(req as any, res, (authErr?: any) => {
    if (authErr) return next(authErr);
    return requireSuperAdmin(req as any, res, next);
  });
}, async (_req, res) => {
  const outbox = await OutboxService.getQueueMetrics();
  return res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    loginQueue: getLoginQueueStats(),
    lockoutTracker: getLockoutTrackerStats(),
    outboxQueue: outbox,
  });
});

// Temporary diagnostics endpoint (protected by x-diag-token header)
app.get(["/api/health/diag", "/health/diag"], (req, res) => {
  const diagToken = process.env.DIAG_TOKEN;
  const headerToken = typeof req.headers["x-diag-token"] === "string" ? req.headers["x-diag-token"] : "";
  if (!diagToken || !headerToken || !timingSafeEqualString(headerToken, diagToken)) {
    return res.status(403).json({ error: "Forbidden" });
  }
  return res.status(200).json({
    nodeEnv: process.env.NODE_ENV || "unknown",
    isVercel: Boolean(process.env.VERCEL),
    hasDatabaseUrl: Boolean(process.env.DATABASE_URL),
    hasJwtSecret: Boolean(process.env.JWT_SECRET),
    hasFileSigningSecret: Boolean(process.env.FILE_SIGNING_SECRET),
    hasStorageEncryptionKey: Boolean(process.env.STORAGE_ENCRYPTION_KEY),
    hasConnectorEncryptionKey: Boolean(process.env.CONNECTOR_ENCRYPTION_KEY || process.env.TOKEN_ENCRYPTION_KEY),
    hasEmailCryptoSecret: Boolean(process.env.EMAIL_CRYPTO_SECRET || process.env.ENCRYPTION_KEY),
    hasSettingsEncryptionKey: Boolean(process.env.SETTINGS_ENCRYPTION_KEY || process.env.ENCRYPTION_KEY),
    hasCorsOrigin: Boolean(process.env.CORS_ORIGIN),
    hasBaseDomain: Boolean(process.env.BASE_DOMAIN),
    missingRequiredEnv: getMissingRequiredEnvNames(),
    baseDomain: getBaseDomain(),
    emailCrypto: getEmailCryptoConfigDiagnostics(),
    observability: {
      structuredLogger: "pino",
      metricsEndpoint: "/metrics",
      sentryEnabled: isSentryEnabled(),
      otelEnabled: isOtelEnabled(),
    },
    runtime: getRuntimeTelemetrySnapshot(),
  });
});

// ── 2. Required Environment Configuration Guard ────────────────
app.use((req, res, next) => {
  if (req.path.startsWith("/api/health") || req.path.startsWith("/health") || req.path === "/metrics" || req.path === "/api/metrics") {
    return next();
  }
  const missing = getMissingRequiredEnvNames();
  if (missing.length > 0) {
    const requestId = (req as any).requestId || (req.headers["x-request-id"] as string) || crypto.randomUUID();
    return res.status(503).json({
      error: "Service unavailable due to missing required platform configuration.",
      code: "MISSING_ENV_CONFIGURATION",
      missingRequired: missing,
      requestId,
    });
  }
  next();
});

app.use((req, res, next) => {
  if (isShuttingDown && !req.path.startsWith("/api/health/live") && !req.path.startsWith("/health/live")) {
    res.setHeader("Connection", "close");
    return res.status(503).json({ error: "Server is undergoing graceful shutdown." });
  }
  next();
});

// ── 3. Platform Identity, Rate Limiting, Idempotency, Host, Maintenance & Subscription Pipeline ──
app.use("/api", globalApiRateLimiter);
// CHK-07.05: Enforce PostgreSQL-backed idempotency on all high-risk financial & HR mutating routes
app.use(
  [
    "/api/payroll",
    "/api/v1/payroll",
    "/api/payroll-cycles",
    "/api/billing",
    "/api/payments",
    "/api/addons",
    "/api/me/ewa",
    "/api/hr/ewa",
    "/api/sales",
    "/api/expenses",
    "/api/leave",
    "/api/leaves",
    "/api/employees",
    "/api/v1/employees",
    "/api/hr/employees",
    "/api/v1/hr/employees",
    "/api/assets",
    "/api/addons/assets",
    "/api/invoices",
  ],
  enforceIdempotency
);
app.use(workspaceHostMiddleware); // Host resolution
app.use(maintenanceMiddleware);
app.use("/api", requireActiveSubscription);

// Settings & Media & App-Config (Phase 1)
app.use("/api/v1/settings", settingsRouter);
app.use("/api/v1/media", mediaRouter);
app.use("/api/media", mediaRouter);
app.use("/api/v1/files", filesRouter);
app.use("/api/files", filesRouter);
app.use("/api/v1/super/storage", superStorageRouter);
app.use("/api/super/storage", superStorageRouter);
app.use("/api/v1/super/insights", superInsightsRouter);
app.use("/api/super/insights", superInsightsRouter);
app.use("/api/v1/super/broadcasts", superBroadcastsRouter);
app.use("/api/super/broadcasts", superBroadcastsRouter);
app.use("/api/v1/platform/broadcasts", platformBroadcastsRouter);
app.use("/api/platform/broadcasts", platformBroadcastsRouter);
app.use("/api/v1/super/notifications", superGlobalNotificationsRouter);
app.use("/api/super/notifications", superGlobalNotificationsRouter);
app.use("/api/v1/platform/notifications", platformGlobalNotificationsRouter);
app.use("/api/platform/notifications", platformGlobalNotificationsRouter);
// FIX-050: Canonical OpenAPI 3.1 JSON Spec endpoint under /api/v1/public/openapi.json
app.get("/api/v1/public/openapi.json", (_req, res) => {
  res.json(PublicApiService.getOpenApiSpec());
});
app.use("/api/v1/public", publicApiRateLimiter, commonFlowsPublicRouter);
app.use("/api/public", publicApiRateLimiter, commonFlowsPublicRouter);
app.use("/api/v1/common", commonFlowsAuthRouter);
app.use("/api/common", commonFlowsAuthRouter);
app.use("/api/v1/super/version-policy", commonFlowsSuperRouter);
app.use("/api/super/version-policy", commonFlowsSuperRouter);
app.use("/api/v1/super/bug-reports", commonFlowsSuperBugReportsRouter);
app.use("/api/super/bug-reports", commonFlowsSuperBugReportsRouter);
app.use("/api/v1/super/lifecycle", superTenantLifecycleRouter);
app.use("/api/super/lifecycle", superTenantLifecycleRouter);
app.use("/api/v1/super/api-keys", superApiKeysRouter);
app.use("/api/super/api-keys", superApiKeysRouter);
app.use("/api/v1/super/integrations", superIntegrationsRouter);
app.use("/api/super/integrations", superIntegrationsRouter);
app.use("/api/v1/tenant/storage", tenantStorageRouter);
app.use("/api/tenant/storage", tenantStorageRouter);
app.use("/api/v1/public/files", publicFilesRouter);
app.use("/api/public/files", publicFilesRouter);
app.use("/webdav", webdavRouter);
app.use("/api/v1/public", appConfigRouter);
app.use("/api/public", appConfigRouter);
app.use("/api", appConfigRouter);

// Employee Self-Service (ESS) Routes (/api/v1/me & /api/me)
app.use(["/api/v1/me/notifications/preferences", "/api/me/notifications/preferences"], paydeskNotificationPreferencesRouter);
app.use("/api/v1/me", employeeSelfServiceRouter);
app.use("/api/me", employeeSelfServiceRouter);

// HR Profile Change Requests Queue (/api/v1/hr/requests/profile-changes & aliases)
app.use("/api/v1/hr/requests/profile-changes", hrProfileChangesRouter);
app.use("/api/hr/requests/profile-changes", hrProfileChangesRouter);
app.use("/api/v1/hr/profile-changes", hrProfileChangesRouter);
app.use("/api/hr/profile-changes", hrProfileChangesRouter);

// Company Profile & GST (Phase 2 Wave 2.1)
app.use("/api/v1/company-profile", companyProfileRouter);
app.use("/api/company-profile", companyProfileRouter);

// Mount Routes
app.use("/api", hrEmailAutoTriggerMiddleware);
app.use("/api/billing", billingRouter);
app.use("/api/commerce", commerceRouter);
app.post("/api/webhooks/razorpay", handleRazorpayWebhook);
app.use(["/api/webhooks/zoom", "/api/v1/webhooks/zoom"], zoomWebhookPublicRouter);
app.use(["/api/auth", "/api/v1/auth"], authRateLimiter, authRouter);
app.use(["/api/onboarding", "/api/v1/onboarding"], tenantOnboardingRouter);
app.use("/api/workspace/custom-domain", tenantDomainRouter);
app.use(["/api/v1/workspace/bootstrap", "/api/workspace/bootstrap"], workspaceBootstrapRouter);
app.use("/api/workspace", workspaceRoutingRouter);
app.use("/api", workspaceRoutingRouter);
app.use("/api/workspace", workspaceRouter);
app.use("/api/cms", cmsRouter);
app.use("/api/dashboard", dashboardRouter); // Aggregation endpoint — replaces N individual calls
app.use("/api/v1/dashboard", dashboardRouter);
// Mount canonical hrEmployeesRouter (DataScope/FLS/Zod/Employee 360) BEFORE legacy employeesRouter fallback
app.use(["/api/hr/employees", "/api/v1/hr/employees"], hrEmployeesRouter);
app.use(["/api/employees", "/api/v1/employees", "/api/hr/employees", "/api/v1/hr/employees"], employeesRouter);
app.use("/api/attendance", attendanceRouter);
app.use("/api/leave", leaveRouter);
app.use("/api/leaves", leaveRouter);
app.use("/api/hr/awards", awardsRouter);
app.use("/api/v1/hr/awards", awardsRouter);
app.use("/api/awards", awardsRouter);
app.use("/api/v1/awards", awardsRouter);
app.use("/api/hr/lifecycle/awards", awardsRouter);
app.use("/api/v1/hr/lifecycle/awards", awardsRouter);
app.use("/api/certificate-studio", certificateStudioRouter);
app.use("/api/v1/certificate-studio", certificateStudioRouter);
app.use("/api/warnings", warningsRouter);
app.use(["/api/v1/payroll/suite", "/api/payroll/suite"], paydeskPayrollRouter);
app.use(["/api/v1/search", "/api/search"], paydeskSearchRouter);
app.use("/api/payroll/cycles", payrollCyclesRouter);
app.use("/api/payroll-cycles", payrollCyclesRouter);
app.use("/api/payroll", markDeprecatedRoute("/api/v1/hr/payroll"), payrollRouter);
app.use("/api/payroll", markDeprecatedRoute("/api/v1/hr/payroll"), payrollPhase1Router);
app.use("/api/payroll/disbursement", bankDisbursementRouter);
app.use("/api/payroll/statutory", statutoryReturnsRouter);
app.use("/api/payroll/statutory-forms", statutoryRegistersRouter);
app.use("/api/payroll/statutory-registers", statutoryRegistersRouter);
app.use("/api/staffing", contractBillingRouter);
app.use("/api/payroll/billing", contractBillingRouter);
app.use("/api/invoices", invoicesRouter);
app.use("/api/crm", crmRouter);
app.use(["/api/super/whatsapp-templates", "/api/v1/super/whatsapp-templates"], superWhatsappTemplatesRouter);
app.use("/api/v1/super", superRouter);
app.use("/api/super", superRouter);
app.use("/api/addons", addonsRouter);
app.use(["/api/addons/okr", "/api/okr"], okrRouter);
app.use(["/api/hr/appraisals", "/api/v1/hr/appraisals"], hrAppraisalsRouter);
app.use(["/api/me/appraisals", "/api/v1/me/appraisals"], meAppraisalsRouter);
app.use(["/api/hr/compensation", "/api/v1/hr/compensation"], hrCompensationRouter);
app.use(["/api/me/compensation", "/api/v1/me/compensation"], meCompensationRouter);
app.use(["/api/hr/preboarding", "/api/v1/hr/preboarding"], hrPreboardingRouter);
app.use(["/api/public/preboarding", "/api/v1/public/preboarding"], publicApiRateLimiter, publicPreboardingRouter);
app.use(["/api/hr/smart-attendance", "/api/v1/hr/smart-attendance"], hrSmartAttendanceRouter);
app.use(["/api/me/smart-attendance", "/api/v1/me/smart-attendance"], meSmartAttendanceRouter);
app.use(["/api/hr/whatsapp-bot", "/api/v1/hr/whatsapp-bot"], hrWhatsappBotRouter);
app.use(["/api/me/whatsapp-bot", "/api/v1/me/whatsapp-bot"], meWhatsappBotRouter);
app.use(["/api/public/whatsapp-ess", "/api/v1/public/whatsapp-ess"], publicWhatsappWebhookRouter);
app.use(["/api/whatsapp/embedded-signup", "/api/v1/whatsapp/embedded-signup"], whatsappEmbeddedSignupRouter);
app.use(["/api/hr/engagement", "/api/v1/hr/engagement"], hrEngagementRouter);
app.use(["/api/me/engagement", "/api/v1/me/engagement"], meEngagementRouter);
app.use(["/api/hr/benefits", "/api/v1/hr/benefits"], hrBenefitsRouter);
app.use(["/api/me/benefits", "/api/v1/me/benefits"], meBenefitsRouter);
app.use(["/api/hr/posh-compliance", "/api/v1/hr/posh-compliance"], hrPoshComplianceRouter);
app.use(["/api/me/posh", "/api/v1/me/posh"], mePoshRouter);
app.use(["/api/hr/exit-intelligence", "/api/v1/hr/exit-intelligence"], hrExitIntelligenceRouter);
app.use(["/api/hr/clra", "/api/v1/hr/clra"], hrClraRouter);
app.use(["/api/hr/org-setup", "/api/v1/hr/org-setup"], hrOrgEntitiesRouter);
app.use(["/api/hr/wave4", "/api/v1/hr/wave4"], wave4ApprovedRouter);
app.use(["/api/hr/succession-skills", "/api/v1/hr/succession-skills"], hrSuccessionSkillsRouter);
app.use(["/api/me/career-skills", "/api/v1/me/career-skills"], meSuccessionSkillsRouter);
app.use(["/api/hr/ewa", "/api/v1/hr/ewa"], hrEwaRouter);
app.use(["/api/me/ewa", "/api/v1/me/ewa"], meEwaRouter);
app.use(["/api/hr/people-analytics-ai", "/api/v1/hr/people-analytics-ai"], hrPeopleAnalyticsAiRouter);
app.use(["/api/hr/enterprise-integrations", "/api/v1/hr/enterprise-integrations"], hrEnterpriseIntegrationsRouter);
app.use(["/api/hr/plant-ops", "/api/v1/hr/plant-ops"], hrPlantOpsRouter);
app.use("/api/addons/assets", markDeprecatedRoute("/api/v1/hr/assets"), assetsRouter);
app.use("/api/assets", markDeprecatedRoute("/api/v1/hr/assets"), assetsRouter);
app.use("/api/v1/two-factor-auth", twoFactorRouter);
app.use("/api/two-factor-auth", twoFactorRouter);
app.use("/api/v1/backup-restore", backupRestoreRouter);
app.use("/api/backup-restore", backupRestoreRouter);
app.use("/api/v1/activity-logs", activityLogsRouter);
app.use("/api/activity-logs", activityLogsRouter);
app.use("/api/v1/reminders", internalRemindersRouter);
app.use("/api/reminders", internalRemindersRouter);
app.use("/api/v1/internal-reminders", internalRemindersRouter);
app.use("/api/internal-reminders", internalRemindersRouter);
app.use("/api/v1/public-api", publicApiRouter);
app.use("/api/public-api", publicApiRouter);
// FIX-051: Enterprise SAML 2.0 SP Metadata, Fail-Closed ACS & Tenant IdP Config routes
app.use(["/api/v1/saml", "/api/saml"], samlSsoRouter);
app.use("/api/v1/notice-board", noticeBoardRouter);
app.use("/api/notice-board", noticeBoardRouter);
app.use("/api/v1/addons/webhook", outboundWebhooksRouter);
app.use("/api/addons/webhook", outboundWebhooksRouter);
app.use("/api/v1/webhook", outboundWebhooksRouter);
app.use("/api/v1/outbound-webhooks", outboundWebhooksRouter);
app.use("/api/outbound-webhooks", outboundWebhooksRouter);
app.use("/api/v1/addons/ai-assistant", aiEndpointRateLimiter, aiAssistantRouter);
app.use("/api/addons/ai-assistant", aiEndpointRateLimiter, aiAssistantRouter);
app.use("/api/v1/addons/ai-document", aiEndpointRateLimiter, aiDocumentRouter);
app.use("/api/addons/ai-document", aiEndpointRateLimiter, aiDocumentRouter);
app.use("/api/v1/addons/planning", planningStrategyRouter);
app.use("/api/addons/planning", planningStrategyRouter);
app.use("/api/v1/sms-gateway", smsGatewayRouter);
app.use("/api/sms-gateway", smsGatewayRouter);
app.use("/api/v1/suggestion-box", suggestionBoxRouter);
app.use("/api/suggestion-box", suggestionBoxRouter);
app.use("/api/recruitment", recruitmentRouter);
app.use("/api/addons/recruitment", recruitmentRouter);
app.use("/api/public/jobs", publicApiRateLimiter, publicJobsRouter);
app.use("/api/shifts", shiftsRouter);
app.use("/api/expenses", expensesRouter);
app.use("/api/training", trainingRouter);
app.use("/api/offboarding", offboardingRouter);
app.use("/api/documents", documentsRouter);
app.use("/api/fbp", markDeprecatedRoute("/api/v1/hr/benefits"), fbpRouter);
app.use("/api/helpdesk", helpdeskRouter);
app.use("/api/support/platform", platformSupportRouter);
app.use("/api/announcements", announcementsRouter);
app.use("/api/forms", formsRouter);
app.use("/api/esignature", esignatureRouter);
app.use("/api/v1/esignature", esignatureRouter);
app.use("/api/compliance", complianceRouter);
app.use("/api/accounting", accountingRouter);
app.use("/api/ai", aiEndpointRateLimiter, aiRouter);
app.use("/api/products", productsRouter);
app.use("/api/sales", salesRouter);
app.use(["/api/stores", "/api/v1/stores"], storesRouter);
app.use(["/api/batches", "/api/v1/batches"], batchesRouter);
app.use(["/api/stock-takes", "/api/v1/stock-takes"], stockTakesRouter);
app.use(["/api/retail-promotions", "/api/v1/retail-promotions"], promotionsRouter);
app.use(["/api/quotations", "/api/v1/quotations"], quotationsRouter);
app.use("/api/customers", customersRouter);
app.use("/api/chat", chatExtensionsRouter);
app.use("/api/chat", chatRouter);
app.use("/api/notifications/push", pushRouter);
app.use("/api/push", pushRouter);
app.use(["/api/calls", "/api/v1/calls"], callRouter);
app.use("/api/biometric", biometricRouter);
app.use("/api/public/biometric", publicBiometricRouter);
app.use("/iclock", iclockRouter);
app.use("/api/qz", qzRouter);
app.use("/api/transfers", transfersRouter);
app.use("/api/ecommerce", ecommerceRouter);
app.use("/api/integrations/productivity", tenantProductivityOAuthRouter);
// Direct callback aliases matching Google Cloud Console / Azure / Zoho / Sage / Xero / QuickBooks / Salesforce URIs
app.get("/google-slides/oauth/callback", (req, res) => handleProductivityOAuthCallback("google-slides", req, res));
app.get("/google-sheets/oauth/callback", (req, res) => handleProductivityOAuthCallback("google-sheets", req, res));
app.get("/auth/onenote/callback", (req, res) => handleProductivityOAuthCallback("onenote", req, res));
app.get("/google-form/oauth/callback", (req, res) => handleProductivityOAuthCallback("google-form", req, res));
app.get("/google-docs/oauth/callback", (req, res) => handleProductivityOAuthCallback("google-docs", req, res));
app.get("/google-meet/oauth/callback", (req, res) => handleProductivityOAuthCallback("google-meet", req, res));
app.get("/zoom-meeting/oauth/callback", (req, res) => handleProductivityOAuthCallback("zoom-meeting", req, res));
app.get("/microsoft-teams/oauth/callback", (req, res) => handleProductivityOAuthCallback("microsoft-teams", req, res));
app.get("/zoho-meeting/oauth/callback", (req, res) => handleProductivityOAuthCallback("zoho-meeting", req, res));
app.get("/google-calendar/oauth/callback", (req, res) => handleProductivityOAuthCallback("google-calendar", req, res));
app.get("/outlook-calendar/callback", (req, res) => handleProductivityOAuthCallback("outlook-calendar", req, res));
app.get("/zohomeeting/handle/callback", (req, res) => handleProductivityOAuthCallback("zoho-meeting", req, res));
app.get("/sage/auth/callback", (req, res) => handleProductivityOAuthCallback("sage", req, res));
app.get("/xero/auth/callback", (req, res) => handleProductivityOAuthCallback("xero", req, res));
app.get("/quickbooks/auth/callback", (req, res) => handleProductivityOAuthCallback("quickbooks", req, res));
app.get("/salesforce/auth/callback", (req, res) => handleProductivityOAuthCallback("salesforce", req, res));
app.use("/api/integrations", integrationRouter);
app.use("/api/strategy-studio", strategyStudioRouter);
app.use("/api/woocommerce", woocommerceRouter);
app.use("/api/shopify", shopifyRouter);
app.use("/api/alerts", alertsRouter);
app.use("/api/projects", projectsPublicRouter);
app.use("/api/projects", projectsExpansionRouter);
app.use("/api/projects", projectsWorkspaceRouter);
app.use("/api/projects", projectsRouter);
app.use("/api/suppliers", suppliersRouter);
app.use("/api/purchases", purchasesRouter);
app.use("/api/adjustments", adjustmentsRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/docs", docsRouter);
app.use("/api/returns", returnsRouter);
app.use("/api/client", clientRouter);
app.use("/api/vendor-portal", vendorPortalRouter);
app.use("/api/timesheets", timesheetsRouter);
app.use("/api/workspace/timesheets", timesheetsRouter);
app.use("/api/workflows", workflowsRouter);
app.use("/api/overtime", overtimeRouter);
app.use("/api/wfh", wfhRouter);
// P8-API-002: Backward-compatible manager action aliases delegating to canonical review handlers
app.post("/api/v1/hr/attendance/wfh-requests/:id/action", requireAuth, resolveTenantContext, handleReviewWfhRequest);
app.post("/api/v1/hr/attendance/overtime-requests/:id/action", requireAuth, resolveTenantContext, handleReviewOvertimeRequest);
app.use("/api/promotions", promotionRouter);
app.use("/api/probation", probationRouter);
app.use("/api/budgets", budgetsRouter);
app.use("/api/provident-funds", providentFundRouter);
app.use("/api/banned-ips", bannedIpRouter);
app.use("/api/system", systemMaintenanceRouter);
app.use("/api/custom-fields", customFieldsRouter);
app.use("/api/campaigns", campaignsRouter);
app.use("/api/todos", todosRouter);
app.use("/api/notes", notesRouter);
app.use("/api/calendar", calendarRouter);
app.use("/api/pusher", pusherRouter);
app.use("/api/email", emailRouter);
app.use("/api/mail", mailRouter);
app.use("/api/v1/mail", mailRouter);
app.get("/api/oauth/mail/:provider/callback", handleMailOAuthCallback);
app.use("/api/user/email-accounts", userEmailAccountsRouter);
app.use("/api/smart-dashboard", smartDashboardRouter);
app.use("/api/smart-reports", smartReportsRouter);
app.use("/api/ai-business-advisor", aiBusinessAdvisorRouter);
app.use("/api/organization", organizationRouter);
app.use("/api/v1/organization", organizationRouter);
app.use("/api/hr/dashboard", hrDashboardRouter);
app.use("/api/v1/hr/dashboard", hrDashboardRouter);
app.use("/api/hr/organization", organizationRouter);
app.use("/api/v1/hr/organization", organizationRouter);
app.use("/api/document-types", documentTypesRouter);
app.use("/api/v1/document-types", documentTypesRouter);
app.use("/api/hr-meetings", hrMeetingsRouter);
app.use("/api/v1/hr-meetings", hrMeetingsRouter);
app.use("/api/video-conferencing", videoConferencingRouter);
app.use("/api/v1/video-conferencing", videoConferencingRouter);
app.use("/api/feedback", feedbackRouter);
app.use("/api/v1/feedback", feedbackRouter);
app.use("/api/knowledge-base", knowledgeBaseRouter);
app.use("/api/v1/knowledge-base", knowledgeBaseRouter);
app.use("/api/financial-goals", financialGoalsRouter);
app.use("/api/v1/financial-goals", financialGoalsRouter);
app.use("/api/team-workload", teamWorkloadRouter);
app.use("/api/v1/team-workload", teamWorkloadRouter);
app.use("/api/lms", lmsRouter);
app.use("/api/v1/lms", lmsRouter);
app.use(["/api/figma-suite", "/api/v1/figma-suite"], figmaSuiteRouter);
app.use(["/api/scheduler", "/api/v1/scheduler"], managedSchedulerRouter);
app.use(["/api/mobile", "/api/v1/mobile"], mobileSuperappRouter);
app.use(["/api/verticals/healthcare", "/api/v1/verticals/healthcare"], verticalsHealthcareRouter);
app.use(["/api/verticals/education", "/api/v1/verticals/education"], verticalsEducationRouter);
app.use(["/api/verticals/operations", "/api/v1/verticals/operations"], verticalsOperationsRouter);
app.use(["/api/verticals/packs", "/api/v1/verticals/packs"], verticalsPacksRouter);
app.use(["/api/masterhrms-suite", "/api/v1/masterhrms-suite"], masterhrmsSuiteBridgesRouter);
app.use(["/api/attendance-verification", "/api/v1/attendance-verification"], attendanceVerificationRouter);
app.use(["/api/field-ops", "/api/v1/field-ops"], fieldOperationsRouter);

// Phase 3 Track 1: Dynamic Employee Graph, Supergroups, OOO Delegations & SCIM 2.0
app.use(["/api/v1/supergroups", "/api/supergroups"], supergroupsRouter);
app.use(["/api/scim/v2", "/api/v1/scim/v2"], scimRateLimiter, scimRouter);

// Platform Foundation APIs (v1 & unversioned alias)
app.use("/api/v1", platformFoundationRouter);
app.use("/api", platformFoundationRouter);

// 404 Not Found Handler (Compass Otter HTML for browser navigations, strict JSON for API/XHR clients)
app.use((req: express.Request, res: express.Response) => {
  if (prefersHtmlErrorResponse(req)) {
    return res
      .status(404)
      .setHeader("Content-Type", "text/html; charset=utf-8")
      .setHeader(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self' data:; font-src 'self' https://fonts.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'"
      )
      .send(
        renderCompassOtterErrorHtml({
          statusCode: 404,
          codeLabel: "404",
          headline: "Uh-oh! This page is lost",
          subcopy: "We'll steer you back to familiar waters — the endpoint or page you requested was not found.",
          ctaLabel: "Take me home",
          ctaHref: "/",
          topActionLabel: "Sign in",
          topActionHref: "/auth",
        })
      );
  }
  return res.status(404).json(
    buildApiErrorEnvelope({
      status: 404,
      error: "Not found",
      code: "NOT_FOUND",
      path: req.path,
      requestId: (req as any).requestId || req.headers["x-request-id"],
    })
  );
});

// Global Error Handler
app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const requestId = (req as any).requestId || req.headers["x-request-id"] || crypto.randomUUID();
  const statusCode = Number(err?.status || err?.statusCode) || 500;
  captureException(err, {
    statusCode,
    tags: { route: req.path, method: req.method },
    userId: (req as any).user?.userId,
    tenantId: (req as any).user?.tenantId || (req as any).tenantId,
  });
  const clientError = sanitizeErrorMessage(err, statusCode);

  if (prefersHtmlErrorResponse(req)) {
    return res
      .status(statusCode)
      .setHeader("Content-Type", "text/html; charset=utf-8")
      .setHeader(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self' data:; font-src 'self' https://fonts.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'"
      )
      .send(
        renderCompassOtterErrorHtml({
          statusCode,
          codeLabel: String(statusCode),
          headline: statusCode === 403 ? "Hold on! This area is restricted" : "Uh-oh! Something went off course",
          subcopy:
            statusCode === 403
              ? "You do not have permission to access this resource."
              : "Our crew is already checking the charts. Try again in a moment or head back home.",
          ctaLabel: "Take me home",
          ctaHref: "/",
          requestId: String(requestId),
        })
      );
  }

  return res.status(statusCode).json(
    buildApiErrorEnvelope({
      status: statusCode,
      error: clientError,
      code: typeof err?.code === "string" && err.code.trim() ? err.code.trim() : undefined,
      requestId: String(requestId),
    })
  );
});

function registerPlatformScheduledJobs(): void {
  ManagedSchedulerService.registerJob({
    jobKey: "biometric.auto_sync",
    name: "Biometric Punch Auto-Sync",
    category: "attendance",
    description: "Pulls attendance logs from online ZKTeco biometric devices with auto-sync enabled.",
    scheduleLabel: "Every 30 minutes",
    intervalMs: 30 * 60 * 1000,
    maxAttempts: 3,
    backoffBaseMs: 10_000,
    tenantScoped: false,
    handler: async () => runBiometricAutoSync(),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "biometric.reconcile",
    name: "Nightly Biometric Reconciliation",
    category: "attendance",
    description: "Replays offline biometric buffer, resolves unmatched punch logs, and computes monthly LOP summaries.",
    scheduleLabel: "Daily at 02:00 IST (20:30 UTC)",
    dailyUtcHour: 20,
    dailyUtcMinute: 30,
    maxAttempts: 3,
    backoffBaseMs: 30_000,
    tenantScoped: false,
    handler: async () => runBiometricReconciliation(),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "subscription.expiry_reminders",
    name: "Subscription Expiry Reminders",
    category: "billing",
    description: "Dispatches multi-channel subscription expiry reminders with dynamic paid-stop guard.",
    scheduleLabel: "Daily at 08:00 UTC",
    dailyUtcHour: 8,
    dailyUtcMinute: 0,
    maxAttempts: 3,
    backoffBaseMs: 30_000,
    tenantScoped: false,
    handler: async () => runSubscriptionExpiryRemindersCron(),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "leave.compoff_expiry",
    name: "Comp-Off Credit Expiry Sweep",
    category: "leave",
    description: "Idempotent comp-off credit expiration and pre-expiry notification sweep across workspaces.",
    scheduleLabel: "Daily at 01:30 UTC",
    dailyUtcHour: 1,
    dailyUtcMinute: 30,
    maxAttempts: 3,
    backoffBaseMs: 15_000,
    tenantScoped: false,
    handler: async () => AttendanceAutomationService.runGlobalCompOffExpirySweep(),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "documents.expiry_monitor",
    name: "Document Expiry & Compliance Monitor",
    category: "compliance",
    description: "Transitions past-due employee documents to expired and dispatches 30d/15d/7d/expired alerts.",
    scheduleLabel: "Daily at 01:00 UTC",
    dailyUtcHour: 1,
    dailyUtcMinute: 0,
    maxAttempts: 3,
    backoffBaseMs: 15_000,
    tenantScoped: true,
    handler: async (ctx) =>
      runDocumentExpiryCron(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "hr.probation_contract_expiry",
    name: "Probation & Contract Expiry Monitor",
    category: "hr",
    description: "Evaluates employee probation milestones and employment contract expirations.",
    scheduleLabel: "Daily at 01:15 UTC",
    dailyUtcHour: 1,
    dailyUtcMinute: 15,
    maxAttempts: 3,
    backoffBaseMs: 15_000,
    tenantScoped: true,
    handler: async (ctx) =>
      runProbationContractExpiryCron(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "hr.reporting_manager_sweep",
    name: "Reporting Manager Change Scheduler",
    category: "hr",
    description: "Applies approved future-effective reporting manager transitions when due.",
    scheduleLabel: "Daily at 02:30 UTC",
    dailyUtcHour: 2,
    dailyUtcMinute: 30,
    maxAttempts: 3,
    backoffBaseMs: 15_000,
    tenantScoped: true,
    handler: async (ctx) =>
      runReportingManagerChangeScheduler(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "billing.saas_lifecycle",
    name: "SaaS Billing Trial Expiration & Grace Enforcement",
    category: "billing",
    description: "Transitions expired trials to past_due and suspends subscriptions past grace period.",
    scheduleLabel: "Daily at 03:00 UTC",
    dailyUtcHour: 3,
    dailyUtcMinute: 0,
    maxAttempts: 3,
    backoffBaseMs: 30_000,
    tenantScoped: false,
    handler: async () => {
      const trialsResult = await runExpireTrialsCron();
      const renewalsResult = await runRenewalsAndGraceCron();
      return { trialsResult, renewalsResult };
    },
  });

  ManagedSchedulerService.registerJob({
    jobKey: "global_notifications.schedule_and_expiry",
    name: "Global Notifications Scheduler & Maintenance Lifecycle",
    category: "notifications",
    description: "Publishes due scheduled global notifications, expires stale campaigns, and advances maintenance announcement windows.",
    scheduleLabel: "Every 1 minute",
    intervalMs: 60_000,
    maxAttempts: 3,
    backoffBaseMs: 10_000,
    tenantScoped: false,
    handler: async () => GlobalNotificationQueueService.processScheduledAndExpired(),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "global_notifications.retry_deliveries",
    name: "Global Notification Delivery Retry Worker",
    category: "notifications",
    description: "Retries failed push/email deliveries with exponential backoff and moves exhausted attempts to dead_letter.",
    scheduleLabel: "Every 2 minutes",
    intervalMs: 120_000,
    maxAttempts: 3,
    backoffBaseMs: 15_000,
    tenantScoped: false,
    handler: async () => GlobalNotificationQueueService.processRetryQueue(),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "global_notifications.automated_wishes",
    name: "Tenant-Scoped Automated Wishes Engine",
    category: "notifications",
    description: "Dispatches opt-in tenant birthday and work anniversary wishes strictly within each tenant's boundary.",
    scheduleLabel: "Daily at 09:00 UTC",
    dailyUtcHour: 9,
    dailyUtcMinute: 0,
    maxAttempts: 3,
    backoffBaseMs: 30_000,
    tenantScoped: false,
    handler: async () => GlobalNotificationQueueService.processAutomatedWishes(),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "compliance.complaint_followup",
    name: "Complaint Follow-up Morning Reminders",
    category: "compliance",
    description: "Dispatches morning office-time in-app reminders for employee complaint follow-ups due today.",
    scheduleLabel: "Daily at 09:00 local office time",
    dailyLocalHour: 9,
    dailyLocalMinute: 0,
    runIfMissedToday: true,
    maxAttempts: 3,
    backoffBaseMs: 15_000,
    tenantScoped: false,
    handler: async () => runComplaintFollowUpReminderCron(),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "payroll.autopilot_tick",
    name: "Payroll Autopilot Pre-Run Checks",
    category: "payroll",
    description: "Executes scheduled pre-run payroll autopilot checks (attendance sync, bank verification, tax tables, overtime pricing, reimbursements, GL draft) for enabled workspaces.",
    scheduleLabel: "Every 60 minutes",
    intervalMs: 60 * 60 * 1000,
    maxAttempts: 3,
    backoffBaseMs: 30_000,
    tenantScoped: false,
    handler: async () => PaydeskPayrollService.runAutopilotTickForAllTenants(),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "projects.overdue_and_digest",
    name: "Project Overdue Automations & Digest Summaries",
    category: "projects",
    description: "Evaluates overdue project tasks, triggers task.overdue workflow rules, and dispatches preference-respecting reminders.",
    scheduleLabel: "Every 60 minutes",
    intervalMs: 60 * 60 * 1000,
    maxAttempts: 2,
    backoffBaseMs: 30_000,
    tenantScoped: false,
    handler: async () => runProjectOverdueAndDigestCron(),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "idempotency.purge_stale",
    name: "Idempotency Lock Recovery & TTL Purge",
    category: "system",
    description: "Reclaims stuck PROCESSING idempotency locks (>5m) and purges expired keys (>72h).",
    scheduleLabel: "Every 15 minutes",
    intervalMs: 15 * 60 * 1000,
    maxAttempts: 2,
    backoffBaseMs: 10_000,
    tenantScoped: false,
    handler: async () => IdempotencyService.purgeExpiredAndReclaimStale(),
  });

  // FIX-031 (GAP-024): 6 core Wave 2 automation jobs registered on ManagedSchedulerService
  ManagedSchedulerService.registerJob({
    jobKey: "leave.periodic_accrual",
    name: "Periodic Leave Accrual Sync",
    category: "leave",
    description: "Synchronizes employee yearly/monthly leave accruals idempotently across active workspaces.",
    scheduleLabel: "Daily at 02:00 UTC",
    dailyUtcHour: 2,
    dailyUtcMinute: 0,
    maxAttempts: 3,
    backoffBaseMs: 30_000,
    tenantScoped: true,
    handler: async (ctx) => runLeavePeriodicAccrualCron(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "leave.year_end_rollover",
    name: "Year-End Leave Carry-Forward Rollover",
    category: "leave",
    description: "Idempotent carry-forward rollover check executing within the Jan 1-3 UTC window.",
    scheduleLabel: "Daily at 03:30 UTC (acts Jan 1-3)",
    dailyUtcHour: 3,
    dailyUtcMinute: 30,
    maxAttempts: 3,
    backoffBaseMs: 30_000,
    tenantScoped: true,
    handler: async (ctx) => runLeaveYearEndRolloverCron(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "attendance.missing_punch_alert",
    name: "Missing Check-Out Punch Alerts",
    category: "attendance",
    description: "Sends deduplicated alerts to employees whose previous-day attendance has check-in without check-out.",
    scheduleLabel: "Daily at 04:00 UTC",
    dailyUtcHour: 4,
    dailyUtcMinute: 0,
    maxAttempts: 3,
    backoffBaseMs: 15_000,
    tenantScoped: true,
    handler: async (ctx) => runAttendanceMissingPunchAlertCron(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "lms.cert_expiry",
    name: "LMS Certification Expiry Monitor",
    category: "learning",
    description: "Dispatches deduplicated 30d/7d/expired alerts for CourseEnrollment certifications.",
    scheduleLabel: "Daily at 05:00 UTC",
    dailyUtcHour: 5,
    dailyUtcMinute: 0,
    maxAttempts: 3,
    backoffBaseMs: 15_000,
    tenantScoped: true,
    handler: async (ctx) => runLmsCertExpiryCron(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "helpdesk.sla_escalation",
    name: "Helpdesk Ticket SLA Escalation Sweep",
    category: "helpdesk",
    description: "Scans open helpdesk tickets exceeding slaHours and dispatches deduplicated escalation notifications.",
    scheduleLabel: "Every 60 minutes",
    intervalMs: 60 * 60 * 1000,
    maxAttempts: 2,
    backoffBaseMs: 15_000,
    tenantScoped: true,
    handler: async (ctx) => runHelpdeskSlaEscalationCron(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
  });

  ManagedSchedulerService.registerJob({
    jobKey: "reports.scheduled_dispatch",
    name: "Scheduled Reports Dispatch",
    category: "reports",
    description: "Dispatches configured recurring report exports when ScheduledReport schedules are present.",
    scheduleLabel: "Every 60 minutes",
    intervalMs: 60 * 60 * 1000,
    maxAttempts: 2,
    backoffBaseMs: 15_000,
    tenantScoped: false,
    handler: async () => runReportsScheduledDispatchCron(),
  });

  // Register Calendar & Todo Reminder Sweep cleanly on ManagedSchedulerService (single managed tick; zero duplicate timer)
  registerCalendarReminderSchedule(ManagedSchedulerService);
}

// Register all recurring platform jobs so /api/scheduler always reflects the authoritative catalog
registerPlatformScheduledJobs();

let server: http.Server | undefined;

if (!isServerless && process.env.NODE_ENV !== "test") {
  server = http.createServer(app);
  initSocket(server, allowedOrigins);

  // Batch S-0: Controlled background worker & scheduled job startup.
  // Production preserves all workers by default; local development pauses workers
  // unless explicitly enabled via ENABLE_BACKGROUND_WORKERS=true (and external
  // customer email/webhook/scheduler dispatch also requires ALLOW_LOCAL_EXTERNAL_DISPATCH=true
  // when targeting the shared production database).
  const workerPlan = resolveBackgroundWorkerConfig(process.env);
  const enabledWorkerSet = new Set(workerPlan.enabledWorkers);

  if (enabledWorkerSet.has("outbox")) {
    OutboxService.startProcessor(3000);
  }
  if (enabledWorkerSet.has("email_outbox")) {
    EmailOutboxService.startWorker(5000);
  }
  if (enabledWorkerSet.has("mail_worker")) {
    MailBackgroundWorker.startWorker(3000);
  }
  if (enabledWorkerSet.has("webhook_retry")) {
    WebhookRetryWorker.start(5000);
  }
  if (enabledWorkerSet.has("chat_scheduled") && process.env.VERCEL !== "1") {
    startChatScheduledMessagesCron();
  }
  if (enabledWorkerSet.has("scheduler")) {
    ManagedSchedulerService.startAll();
  }

  if (workerPlan.enabledWorkers.length === 0) {
    console.log(`⏸️ [WORKERS] ${workerPlan.reason}`);
    console.log(`ℹ️ [WORKERS] ${workerPlan.howToEnableLocally}`);
  } else {
    console.log(
      `⚙️ [WORKERS] Active workers: [${workerPlan.enabledWorkers.join(", ")}]` +
        (workerPlan.pausedWorkers.length > 0
          ? ` | Paused: [${workerPlan.pausedWorkers.join(", ")}]`
          : "")
    );
  }

  server.listen(Number(PORT), HOST, async () => {
    console.log(`🚀 Master HRMS Backend Server running on http://${HOST}:${PORT}`);
    console.log(`🔌 Database Provider: Supabase PostgreSQL (Prisma ORM connected)`);
    console.log(`⚡ WebSocket Server: Ready on ws://${HOST}:${PORT}`);

    try {
      await SettingsService.ensureDefaultSettings();
      console.log(`⚙️ [STARTUP] Platform default settings verified in database.`);

      await UnifiedCatalogService.ensureCanonicalAddonsInDb();
      console.log(`📦 [STARTUP] Canonical Add-ons verified in database.`);

      const { ensureHrmPermissionsSeeded } = await import("./lib/hrm-permissions-catalog");
      await ensureHrmPermissionsSeeded();
      console.log(`🔐 [STARTUP] HRM & Tenant Function Permission catalog verified in database.`);

      const { ensureTenantProjectRolePermissions } = await import("./services/tenant-lifecycle-sync.service");
      const prjSync = await ensureTenantProjectRolePermissions();
      console.log(`🔐 [STARTUP] Project RBAC synced for existing tenants (Employee roles: ${prjSync.employeeRolesUpdated}, HR roles: ${prjSync.hrRolesUpdated}).`);

      const audit = ConfigAuditService.auditEnvironment();
      console.log(`🛡️ [CONFIG AUDIT] Score: ${audit.score}/100 | Pass: ${audit.summary.passed} | Warn: ${audit.summary.warnings} | Fail: ${audit.summary.failures}`);
    } catch (err: any) {
      console.error(`⚠️ [STARTUP] Initialization warning:`, err?.message || err);
    }
  });
}

// Graceful Process Shutdown Handler (SIGTERM & SIGINT — CHK-10.10, CHK-12.03)
const handleGracefulShutdown = async (signal: string) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  const shutdownTimeoutMs = Math.max(5000, Number(process.env.SHUTDOWN_TIMEOUT_MS || 30_000));
  logger.warn({ signal, shutdownTimeoutMs }, "graceful_shutdown_initiated");

  const forceKillTimer = setTimeout(() => {
    logger.error({ signal, shutdownTimeoutMs }, "graceful_shutdown_timeout_forced_exit");
    process.exit(1);
  }, shutdownTimeoutMs);
  if (forceKillTimer.unref) forceKillTimer.unref();

  const stopResources = async () => {
    // 1. Terminate ALL background workers & managed schedulers (incl. WebhookRetryWorker)
    OutboxService.stopProcessor();
    EmailOutboxService.stopWorker();
    MailBackgroundWorker.stopWorker();
    WebhookRetryWorker.stop();
    CalendarReminderScheduler.stop();
    stopChatScheduledMessagesCron();
    ManagedSchedulerService.stopAll();

    // 2. Drain Socket.IO connections
    await closeSocket();

    // 3. Disconnect all tenant & primary Prisma pools
    await TenantConnectionManager.getInstance().shutdownAll().catch(() => {});
    await prisma.$disconnect();
    logger.info({ signal }, "graceful_shutdown_completed");
  };

  if (server) {
    server.close(async () => {
      logger.info("http_listener_closed");
      try {
        await stopResources();
        process.exit(0);
      } catch (shutdownErr: any) {
        logger.error({ err: shutdownErr?.message }, "graceful_shutdown_error");
        process.exit(1);
      }
    });
  } else {
    try {
      await stopResources();
    } catch (_) {}
    process.exit(0);
  }
};

process.on("SIGTERM", () => handleGracefulShutdown("SIGTERM"));
process.on("SIGINT", () => handleGracefulShutdown("SIGINT"));
// MasterHRMS Platform Server active

(app as any).server = server;

// Crucial: CommonJS export compatibility for Vercel Serverless Function entry point
if (typeof module !== "undefined" && module.exports) {
  module.exports = app;
  (module.exports as any).default = app;
}

export { app, server };
export default app;


