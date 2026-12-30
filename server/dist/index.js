"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.server = exports.app = exports.isOriginAllowed = void 0;
exports.getMissingRequiredEnvNames = getMissingRequiredEnvNames;
require("express-async-errors");
const db_url_1 = require("./lib/db-url");
const db_safety_guard_1 = require("./lib/db-safety-guard");
(0, db_url_1.ensureLocalEnvLoaded)();
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const crypto_1 = __importDefault(require("crypto"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const env_1 = require("./config/env");
const logger_1 = require("./lib/logger");
const metrics_1 = require("./lib/metrics");
const telemetry_1 = require("./lib/telemetry");
const auth_cookies_1 = require("./lib/auth-cookies");
const idempotency_middleware_1 = require("./middleware/idempotency.middleware");
const idempotency_service_1 = require("./services/idempotency.service");
const tenant_connection_manager_service_1 = require("./services/tenant-connection-manager.service");
// Centralized environment detection (local `.env` loading is handled strictly by `ensureLocalEnvLoaded()` above so test runs never inherit production `.env` credentials)
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT);
// Global BigInt JSON serialization support for Express API boundaries
if (!BigInt.prototype.toJSON) {
    BigInt.prototype.toJSON = function () {
        const intVal = Number(this);
        return Number.isSafeInteger(intVal) ? intVal : this.toString();
    };
}
// Global process error logging (ensures crashes appear in Vercel runtime logs without secret leakage)
process.on("unhandledRejection", (reason) => {
    (0, telemetry_1.captureException)(reason instanceof Error ? reason : new Error(String(reason?.message || reason)), {
        tags: { source: "unhandledRejection" },
    });
});
process.on("uncaughtException", (err) => {
    (0, telemetry_1.captureException)(err, { tags: { source: "uncaughtException" } });
    if (process.env.NODE_ENV !== "test" && !isServerless) {
        void handleGracefulShutdown("uncaughtException");
    }
});
const crypto_config_1 = require("./lib/crypto-config");
const pqc_crypto_1 = require("./lib/pqc-crypto");
const tenant_models_config_1 = require("./config/tenant-models.config");
const sanitize_error_1 = require("./lib/sanitize-error");
const REQUIRED_ENV_VARS = ["DATABASE_URL", "JWT_SECRET"];
function getMissingRequiredEnvNames() {
    return REQUIRED_ENV_VARS.filter((name) => !process.env[name] || process.env[name]?.trim() === "");
}
const envValidation = (0, env_1.validateServerEnv)();
if (!envValidation.valid) {
    const msg = `🛑 [CONFIG] Invalid environment configuration: ${envValidation.errors.join("; ")}`;
    logger_1.logger.error({ errors: envValidation.errors }, "startup_env_invalid");
    if (process.env.NODE_ENV === "production") {
        throw new Error(msg);
    }
}
for (const warning of envValidation.warnings) {
    logger_1.logger.warn({ warning }, "startup_env_warning");
}
// SEC-006: Validate tenant model classifications have zero conflicts on startup
const modelClassificationCheck = (0, tenant_models_config_1.validateTenantModelClassifications)();
if (!modelClassificationCheck.valid) {
    const msg = `🛑 [CRITICAL SECURITY] Tenant model classification conflicts: ${modelClassificationCheck.conflicts.join("; ")}`;
    logger_1.logger.error({ conflicts: modelClassificationCheck.conflicts }, "tenant_model_classification_conflict");
    if (process.env.NODE_ENV === "production") {
        throw new Error(msg);
    }
}
// SEC-010: Fail closed in production when mandatory cryptographic secrets are missing or weak
const cryptoStartupCheck = (0, crypto_config_1.validateStartupCryptoConfig)({
    checkAllServices: process.env.NODE_ENV === "production",
});
if (!cryptoStartupCheck.valid) {
    const msg = `🛑 [CRITICAL SECURITY] Cryptographic configuration errors on startup: ${cryptoStartupCheck.errors.join("; ")}`;
    logger_1.logger.error({ errors: cryptoStartupCheck.errors }, "crypto_config_invalid");
    if (process.env.NODE_ENV === "production") {
        throw new Error(msg);
    }
}
if (cryptoStartupCheck.warnings.length > 0 && process.env.NODE_ENV === "production") {
    for (const warning of cryptoStartupCheck.warnings) {
        logger_1.logger.warn({ warning }, "crypto_security_notice");
    }
}
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const compression_1 = __importDefault(require("compression"));
const compass_otter_error_page_1 = require("./lib/compass-otter-error-page");
const auth_routes_1 = require("./routes/auth.routes");
const workspace_routes_1 = require("./routes/workspace.routes");
const workspace_bootstrap_routes_1 = require("./routes/workspace-bootstrap.routes");
const hr_email_auto_trigger_middleware_1 = require("./middleware/hr-email-auto-trigger.middleware");
const workspace_routing_routes_1 = require("./routes/workspace-routing.routes");
const tenant_domain_routes_1 = require("./routes/tenant-domain.routes");
const workspace_host_middleware_1 = require("./middleware/workspace-host.middleware");
const workspace_host_1 = require("./lib/workspace-host");
const prisma_1 = require("./prisma");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
const cms_routes_1 = require("./routes/cms.routes");
const dashboard_routes_1 = require("./routes/dashboard.routes");
const employees_routes_1 = require("./routes/employees.routes");
const hr_employees_routes_1 = require("./routes/hr-employees.routes");
const attendance_routes_1 = require("./routes/attendance.routes");
const leave_routes_1 = require("./routes/leave.routes");
const payroll_routes_1 = require("./routes/payroll.routes");
const payroll_phase1_routes_1 = require("./routes/payroll-phase1.routes");
const payroll_cycles_routes_1 = require("./routes/payroll-cycles.routes");
const paydesk_payroll_routes_1 = require("./routes/paydesk-payroll.routes");
const paydesk_payroll_service_1 = require("./services/paydesk-payroll.service");
const project_digest_cron_1 = require("./cron/project-digest.cron");
const bank_disbursement_routes_1 = require("./routes/bank-disbursement.routes");
const statutory_returns_routes_1 = require("./routes/statutory-returns.routes");
const contract_billing_routes_1 = require("./routes/contract-billing.routes");
const statutory_registers_routes_1 = require("./routes/statutory-registers.routes");
const invoices_routes_1 = require("./routes/invoices.routes");
const crm_routes_1 = require("./routes/crm.routes");
const super_routes_1 = require("./routes/super.routes");
const super_storage_routes_1 = require("./routes/super-storage.routes");
const super_insights_routes_1 = require("./routes/super-insights.routes");
const super_broadcasts_routes_1 = require("./routes/super-broadcasts.routes");
const global_notifications_routes_1 = require("./routes/global-notifications.routes");
const common_flows_routes_1 = require("./routes/common-flows.routes");
const global_notification_queue_service_1 = require("./services/global-notifications/global-notification-queue.service");
const super_tenant_lifecycle_routes_1 = require("./routes/super-tenant-lifecycle.routes");
const super_api_keys_routes_1 = require("./routes/super-api-keys.routes");
const super_integrations_routes_1 = require("./routes/super-integrations.routes");
const tenant_storage_routes_1 = require("./routes/tenant-storage.routes");
const addons_routes_1 = require("./routes/addons.routes");
const email_routes_1 = require("./routes/email.routes");
const mail_routes_1 = require("./routes/mail.routes");
const user_email_accounts_routes_1 = require("./routes/user-email-accounts.routes");
const okr_routes_1 = require("./routes/okr.routes");
const appraisal_cycles_routes_1 = require("./routes/appraisal-cycles.routes");
const compensation_planning_routes_1 = require("./routes/compensation-planning.routes");
const preboarding_bgv_routes_1 = require("./routes/preboarding-bgv.routes");
const smart_attendance_routes_1 = require("./routes/smart-attendance.routes");
const whatsapp_ess_routes_1 = require("./routes/whatsapp-ess.routes");
const whatsapp_embedded_signup_routes_1 = require("./routes/whatsapp-embedded-signup.routes");
const super_whatsapp_templates_routes_1 = require("./routes/super-whatsapp-templates.routes");
const engagement_suite_routes_1 = require("./routes/engagement-suite.routes");
const benefits_admin_routes_1 = require("./routes/benefits-admin.routes");
const posh_compliance_routes_1 = require("./routes/posh-compliance.routes");
const exit_intelligence_routes_1 = require("./routes/exit-intelligence.routes");
const clra_management_routes_1 = require("./routes/clra-management.routes");
const hr_org_entities_routes_1 = require("./routes/hr-org-entities.routes");
const wave4_approved_apis_routes_1 = require("./routes/wave4-approved-apis.routes");
const deprecation_headers_middleware_1 = require("./middleware/deprecation-headers.middleware");
const wave3_talent_ewa_ai_routes_1 = require("./routes/wave3-talent-ewa-ai.routes");
const wave3_vernacular_integrations_plant_routes_1 = require("./routes/wave3-vernacular-integrations-plant.routes");
const assets_routes_1 = require("./routes/assets.routes");
const figma_suite_routes_1 = require("./routes/figma-suite.routes");
const recruitment_routes_1 = require("./routes/recruitment.routes");
const shifts_routes_1 = require("./routes/shifts.routes");
const expenses_routes_1 = require("./routes/expenses.routes");
const training_routes_1 = require("./routes/training.routes");
const offboarding_routes_1 = require("./routes/offboarding.routes");
const documents_routes_1 = require("./routes/documents.routes");
const fbp_routes_1 = require("./routes/fbp.routes");
const helpdesk_routes_1 = require("./routes/helpdesk.routes");
const platform_support_routes_1 = require("./routes/platform-support.routes");
const announcements_routes_1 = require("./routes/announcements.routes");
const organization_routes_1 = require("./routes/organization.routes");
const hr_dashboard_routes_1 = require("./routes/hr-dashboard.routes");
const tenant_onboarding_routes_1 = require("./routes/tenant-onboarding.routes");
const document_types_routes_1 = require("./routes/document-types.routes");
const hr_meetings_routes_1 = require("./routes/hr-meetings.routes");
const video_conferencing_routes_1 = require("./routes/video-conferencing.routes");
const feedback_routes_1 = require("./routes/feedback.routes");
const knowledge_base_routes_1 = require("./routes/knowledge-base.routes");
const financial_goals_routes_1 = require("./routes/financial-goals.routes");
const team_workload_routes_1 = require("./routes/team-workload.routes");
const lms_routes_1 = require("./routes/lms.routes");
const forms_routes_1 = require("./routes/forms.routes");
const esignature_routes_1 = require("./routes/esignature.routes");
const compliance_routes_1 = require("./routes/compliance.routes");
const biometric_routes_1 = require("./routes/biometric.routes");
const accounting_routes_1 = __importDefault(require("./routes/accounting.routes"));
const ai_routes_1 = require("./routes/ai.routes");
const products_routes_1 = require("./routes/products.routes");
const sales_routes_1 = require("./routes/sales.routes");
const stores_routes_1 = require("./routes/stores.routes");
const batches_routes_1 = require("./routes/batches.routes");
const stock_takes_routes_1 = require("./routes/stock-takes.routes");
const promotions_routes_1 = require("./routes/promotions.routes");
const quotations_routes_1 = require("./routes/quotations.routes");
const customers_routes_1 = require("./routes/customers.routes");
const chat_routes_1 = require("./routes/chat.routes");
const chat_extensions_routes_1 = require("./routes/chat-extensions.routes");
const push_routes_1 = require("./routes/push.routes");
const call_routes_1 = require("./routes/call.routes");
const qz_routes_1 = require("./routes/qz.routes");
const transfers_routes_1 = require("./routes/transfers.routes");
const ecommerce_routes_1 = require("./routes/ecommerce.routes");
const integration_routes_1 = require("./routes/integration.routes");
const tenant_productivity_oauth_routes_1 = require("./routes/tenant-productivity-oauth.routes");
const strategy_studio_routes_1 = require("./routes/strategy-studio.routes");
const woocommerce_routes_1 = require("./routes/woocommerce.routes");
const shopify_routes_1 = require("./routes/shopify.routes");
const alerts_routes_1 = require("./routes/alerts.routes");
const webhook_retry_worker_1 = require("./modules/outbound-webhooks/webhook-retry.worker");
const attendance_automation_service_1 = require("./services/attendance-automation.service");
const projects_routes_1 = require("./routes/projects.routes");
const projects_workspace_routes_1 = require("./routes/projects-workspace.routes");
const projects_expansion_routes_1 = require("./routes/projects-expansion.routes");
const suppliers_routes_1 = require("./routes/suppliers.routes");
const purchases_routes_1 = require("./routes/purchases.routes");
const adjustments_routes_1 = require("./routes/adjustments.routes");
const payments_routes_1 = require("./routes/payments.routes");
const docs_routes_1 = require("./routes/docs.routes");
const returns_routes_1 = require("./routes/returns.routes");
const client_routes_1 = require("./routes/client.routes");
const vendor_portal_routes_1 = require("./routes/vendor-portal.routes");
const awards_routes_1 = require("./routes/awards.routes");
const certificate_studio_routes_1 = require("./routes/certificate-studio.routes");
const warnings_routes_1 = require("./routes/warnings.routes");
const workflows_routes_1 = require("./routes/workflows.routes");
const hrm_extensions_routes_1 = require("./routes/hrm-extensions.routes");
const budgets_routes_1 = require("./routes/budgets.routes");
const custom_fields_routes_1 = require("./routes/custom-fields.routes");
const campaigns_routes_1 = require("./routes/campaigns.routes");
const todos_routes_1 = require("./routes/todos.routes");
const notes_routes_1 = require("./routes/notes.routes");
const calendar_routes_1 = require("./routes/calendar.routes");
const pusher_routes_1 = require("./routes/pusher.routes");
const subscription_1 = require("./middleware/subscription");
const maintenance_1 = require("./middleware/maintenance");
const billing_routes_1 = require("./routes/billing.routes");
const ai_assistant_routes_1 = __importDefault(require("./routes/ai-assistant.routes"));
const ai_document_routes_1 = __importDefault(require("./routes/ai-document.routes"));
const planning_strategy_routes_1 = __importDefault(require("./routes/planning-strategy.routes"));
const commerce_routes_1 = require("./routes/commerce.routes");
const timesheets_routes_1 = require("./routes/timesheets.routes");
const settings_routes_1 = require("./routes/settings.routes");
const media_routes_1 = require("./routes/media.routes");
const files_routes_1 = require("./routes/files.routes");
const public_files_routes_1 = require("./routes/public-files.routes");
const webdav_routes_1 = require("./routes/webdav.routes");
const app_config_routes_1 = require("./routes/app-config.routes");
const employee_self_service_routes_1 = require("./routes/employee-self-service.routes");
const digital_id_wallet_service_1 = require("./services/digital-id-wallet.service");
const hr_profile_changes_routes_1 = require("./routes/hr-profile-changes.routes");
const company_profile_routes_1 = require("./routes/company-profile.routes");
const settings_service_1 = require("./services/settings/settings.service");
const media_service_1 = require("./services/media/media.service");
const uploads_security_middleware_1 = require("./middleware/uploads-security.middleware");
const auth_1 = require("./middleware/auth");
const platform_foundation_routes_1 = require("./routes/platform-foundation.routes");
const outbox_service_1 = require("./services/outbox.service");
const email_outbox_service_1 = require("./services/email-outbox.service");
const mail_background_worker_service_1 = require("./services/email/mail-background-worker.service");
const security_hardening_middleware_1 = require("./middleware/security-hardening.middleware");
const password_worker_pool_1 = require("./lib/password-worker-pool");
const login_protection_1 = require("./lib/login-protection");
const config_audit_service_1 = require("./services/config-audit.service");
const two_factor_routes_1 = require("./modules/two-factor-auth/two-factor.routes");
const backup_restore_routes_1 = require("./modules/backup-restore/backup-restore.routes");
const activity_logs_routes_1 = require("./modules/activity-logs/activity-logs.routes");
const internal_reminders_routes_1 = require("./modules/internal-reminders/internal-reminders.routes");
const public_api_routes_1 = require("./modules/public-api/public-api.routes");
const public_api_service_1 = require("./modules/public-api/public-api.service");
const saml_sso_routes_1 = require("./routes/saml-sso.routes");
const masterhrms_suite_bridges_routes_1 = require("./routes/masterhrms-suite-bridges.routes");
const attendance_verification_routes_1 = require("./routes/attendance-verification.routes");
const field_operations_routes_1 = require("./routes/field-operations.routes");
const supergroups_scim_routes_1 = require("./routes/supergroups-scim.routes");
const notice_board_routes_1 = require("./modules/notice-board/notice-board.routes");
const zoom_webhook_routes_1 = require("./routes/zoom-webhook.routes");
const outbound_webhooks_routes_1 = require("./modules/outbound-webhooks/outbound-webhooks.routes");
const sms_gateway_routes_1 = require("./modules/sms-gateway/sms-gateway.routes");
const smart_dashboard_routes_1 = require("./routes/smart-dashboard.routes");
const smart_reports_routes_1 = require("./routes/smart-reports.routes");
const ai_business_advisor_routes_1 = require("./routes/ai-business-advisor.routes");
const suggestion_box_routes_1 = require("./routes/suggestion-box.routes");
const unified_catalog_service_1 = require("./services/unified-catalog.service");
const http_1 = __importDefault(require("http"));
const socket_1 = require("./socket");
const biometric_sync_1 = require("./cron/biometric-sync");
const biometric_reconcile_cron_1 = require("./cron/biometric-reconcile.cron");
const subscription_reminder_cron_1 = require("./cron/subscription-reminder.cron");
const document_expiry_cron_1 = require("./cron/document-expiry.cron");
const probation_contract_expiry_cron_1 = require("./cron/probation-contract-expiry.cron");
const reporting_manager_change_cron_1 = require("./cron/reporting-manager-change.cron");
const saas_billing_cron_1 = require("./cron/saas-billing.cron");
const complaint_followup_reminder_cron_1 = require("./cron/complaint-followup-reminder.cron");
const wave2_core_automations_cron_1 = require("./cron/wave2-core-automations.cron");
const chat_scheduled_messages_1 = require("./cron/chat-scheduled-messages");
const calendar_reminder_scheduler_1 = require("./services/calendar-reminder.scheduler");
const background_tasks_1 = require("./lib/background-tasks");
const managed_scheduler_routes_1 = require("./routes/managed-scheduler.routes");
const managed_scheduler_service_1 = require("./services/scheduler/managed-scheduler.service");
const mobile_superapp_routes_1 = require("./routes/mobile-superapp.routes");
const verticals_healthcare_routes_1 = require("./routes/verticals-healthcare.routes");
const verticals_education_routes_1 = require("./routes/verticals-education.routes");
const verticals_operations_routes_1 = require("./routes/verticals-operations.routes");
const verticals_packs_routes_1 = require("./routes/verticals-packs.routes");
const app = (0, express_1.default)();
exports.app = app;
const PORT = process.env.PORT || 4000;
const HOST = process.env.HOST || "0.0.0.0";
let isShuttingDown = false;
// Enable reverse-proxy header trust (X-Forwarded-For, X-Forwarded-Proto) for Nginx / Cloudflare
app.set("trust proxy", 1);
// Observability: Correlation IDs, W3C traceparent, Pino request logs, and RED/USE Prometheus metrics
app.use(logger_1.requestCorrelationMiddleware);
app.use(metrics_1.redMetricsMiddleware);
// Cookie parser for HttpOnly session & refresh cookies (CHK-04.01)
app.use((0, cookie_parser_1.default)());
// Ensure ESM post-quantum crypto modules are loaded before any route runs (Vercel Node 24 CJS/ESM compat)
app.use(async (_req, _res, next) => {
    try {
        await (0, pqc_crypto_1.ensurePqcReady)();
        next();
    }
    catch (err) {
        next(err);
    }
});
// Serverless-safe realtime delivery: hold the response until tracked Pusher / Web Push work completes
app.use(background_tasks_1.backgroundTaskMiddleware);
app.use(security_hardening_middleware_1.securityHeadersMiddleware);
const cors_origin_1 = require("./lib/cors-origin");
Object.defineProperty(exports, "isOriginAllowed", { enumerable: true, get: function () { return cors_origin_1.isOriginAllowed; } });
app.use((0, cors_1.default)((req, callback) => {
    const origin = req.headers.origin;
    if (!origin) {
        return callback(null, { origin: true, credentials: true });
    }
    const reqHost = req.headers["x-forwarded-host"] || req.headers.host;
    if ((0, cors_origin_1.isOriginAllowed)(origin) || (0, cors_origin_1.isSameHostOrigin)(origin, reqHost)) {
        return callback(null, { origin: true, credentials: true });
    }
    return callback(null, { origin: false, credentials: true });
}));
// Explicit 403 response for disallowed origin if origin header was sent and rejected
app.use((req, res, next) => {
    const origin = req.headers.origin;
    const reqHost = req.headers["x-forwarded-host"] || req.headers.host;
    if (origin && !(0, cors_origin_1.isOriginAllowed)(origin) && !(0, cors_origin_1.isSameHostOrigin)(origin, reqHost)) {
        return res.status(403).json({
            error: "CORS origin forbidden",
            code: "CORS_DISALLOWED",
            origin,
        });
    }
    next();
});
// CSRF protection for cookie-authenticated state-changing requests (CHK-04.07)
app.use(auth_cookies_1.csrfCookieProtectionMiddleware);
app.post("/api/payments/razorpay/webhook", express_1.default.raw({ type: "application/json" }), payments_routes_1.razorpayWebhookHandler);
// PENTEST-005 (PT-DOS-01): Enforce strict 256kb JSON limit on unauthenticated auth credential endpoints
// before the 50mb global parser to prevent memory exhaustion DoS attacks.
const strictAuthJsonParser = express_1.default.json({
    limit: "256kb",
    verify: (req, _res, buf) => {
        req.rawBody = buf;
    },
});
app.use([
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
], strictAuthJsonParser);
app.use(express_1.default.json({
    limit: "50mb",
    verify: (req, _res, buf) => {
        req.rawBody = buf;
    },
}));
app.use(express_1.default.urlencoded({ limit: "50mb", extended: true }));
// Global API Error Sanitizer: strip raw Prisma invocation frames and local filesystem paths from 4xx/5xx JSON payloads
app.use(sanitize_error_1.apiErrorSanitizerMiddleware);
// Clean JSON 413 response for oversized payloads (never leak Express HTML stack traces)
app.use((err, _req, res, next) => {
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
app.use(express_1.default.text({
    type: (req) => {
        const ct = req.headers["content-type"] || "";
        // Skip multipart — let multer handle it
        if (ct.startsWith("multipart/"))
            return false;
        // Match text/* and application/octet-stream only
        return ct.startsWith("text/") || ct === "application/octet-stream";
    },
}));
const uploadsDir = (0, media_service_1.getUploadsRoot)();
try {
    if (!fs_1.default.existsSync(uploadsDir)) {
        fs_1.default.mkdirSync(uploadsDir, { recursive: true });
    }
}
catch (e) {
    console.warn("⚠️ [UPLOADS] Read-only or inaccessible uploads directory:", e?.message);
}
// Static route for Addon Icons
const addonsIconsDir = fs_1.default.existsSync(path_1.default.resolve(__dirname, "../public/addons-icons"))
    ? path_1.default.resolve(__dirname, "../public/addons-icons")
    : path_1.default.resolve(__dirname, "../../public/addons-icons");
if (fs_1.default.existsSync(addonsIconsDir)) {
    app.use(["/addons-icons", "/api/addons-icons"], express_1.default.static(addonsIconsDir, {
        maxAge: "30d",
        etag: true,
        lastModified: true,
    }));
}
// Static route for Compass Otter Error Assets
const errorOtterDir = fs_1.default.existsSync(path_1.default.resolve(__dirname, "../public/assets/error-otter"))
    ? path_1.default.resolve(__dirname, "../public/assets/error-otter")
    : path_1.default.resolve(__dirname, "../../public/assets/error-otter");
if (fs_1.default.existsSync(errorOtterDir)) {
    app.use(["/assets/error-otter", "/api/assets/error-otter"], express_1.default.static(errorOtterDir, {
        maxAge: "30d",
        etag: true,
        lastModified: true,
    }));
}
app.use(["/uploads", "/api/uploads"], uploads_security_middleware_1.uploadsSecurityMiddleware, express_1.default.static(uploadsDir, {
    maxAge: "7d",
    etag: true,
    lastModified: true,
    fallthrough: true,
}), async (req, res) => {
    try {
        const relPath = decodeURIComponent(req.path || "").replace(/^[/\\]+/, "");
        if (!relPath || relPath.includes("..")) {
            return res.status(404).json({ error: "File not found" });
        }
        const blob = await media_service_1.MediaService.fetchMediaBlobByRelativePath(relPath);
        if (!blob) {
            return res.status(404).json({ error: "File not found" });
        }
        // Cache warm copy on local `/tmp/uploads` atomically in background for subsequent requests
        void (async () => {
            try {
                const abs = path_1.default.resolve(uploadsDir, relPath);
                if (abs.startsWith(path_1.default.resolve(uploadsDir))) {
                    const dir = path_1.default.dirname(abs);
                    if (!fs_1.default.existsSync(dir))
                        fs_1.default.mkdirSync(dir, { recursive: true });
                    const tmpPath = `${abs}.tmp.${process.pid}.${Date.now()}`;
                    await fs_1.default.promises.writeFile(tmpPath, blob.buffer);
                    await fs_1.default.promises.rename(tmpPath, abs);
                }
            }
            catch { }
        })();
        const mime = blob.mimeType || "application/octet-stream";
        const lowerRel = relPath.toLowerCase();
        const isActiveMarkup = mime.includes("svg") ||
            mime.includes("html") ||
            mime.includes("xml") ||
            lowerRel.endsWith(".svg") ||
            lowerRel.endsWith(".html") ||
            lowerRel.endsWith(".htm");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("Cache-Control", (0, uploads_security_middleware_1.isPublicUploadPath)(relPath) ? "public, max-age=86400" : "private, max-age=300");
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
    }
    catch {
        return res.status(404).json({ error: "File not found" });
    }
});
app.use((0, compression_1.default)()); // Gzip all responses — 60-80% smaller payloads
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
        const dbPingPromise = prisma.$queryRaw `SELECT 1`;
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Database ping timed out")), timeoutMs));
        await Promise.race([dbPingPromise, timeoutPromise]);
        return res.status(200).json({ ok: true });
    }
    catch {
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
            await prisma.$queryRaw `SELECT 1`;
            return Date.now() - startTime;
        })();
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Database readiness ping timed out")), timeoutMs));
        const latencyMs = await Promise.race([dbPingPromise, timeoutPromise]);
        return res.status(200).json({
            status: "ready",
            timestamp: new Date().toISOString(),
            database: { status: "connected", latencyMs },
        });
    }
    catch {
        return res.status(503).json({
            status: "not_ready",
            timestamp: new Date().toISOString(),
            database: { status: "disconnected" },
            error: "Primary database readiness check failed",
        });
    }
});
// CHK-11.06: Secured Prometheus RED/USE /metrics endpoint
app.get(["/metrics", "/api/metrics"], metrics_1.requireMetricsAccess, metrics_1.metricsRouteHandler);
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
        baseDomain: (0, workspace_host_1.getBaseDomain)(),
    });
});
// Public Digital Employee ID QR verification endpoint (scanned from Apple Wallet, Google Wallet, or ID Badge)
app.get("/api/v1/digital-id/verify/:token", async (req, res) => {
    try {
        const decoded = (0, digital_id_wallet_service_1.verifyDigitalIdToken)(String(req.params.token || ""));
        if (!decoded || typeof decoded.e !== "string") {
            return res.status(404).json({
                verified: false,
                error: "Invalid or tampered Digital Employee ID badge.",
            });
        }
        const emp = await (prisma_1.rawPrisma || prisma).employee.findUnique({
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
    }
    catch (err) {
        console.error("[GET /api/v1/digital-id/verify] Error:", err);
        return res.status(500).json({ verified: false, error: "Unable to verify badge right now." });
    }
});
// GET /api/health/queues — Protected queue observability (Super Admin or x-diag-token)
app.get(["/api/health/queues", "/health/queues"], (req, res, next) => {
    const diagToken = process.env.DIAG_TOKEN;
    const headerToken = typeof req.headers["x-diag-token"] === "string" ? req.headers["x-diag-token"] : "";
    if (diagToken && headerToken && (0, crypto_config_1.timingSafeEqualString)(headerToken, diagToken)) {
        return next();
    }
    return (0, auth_1.requireAuth)(req, res, (authErr) => {
        if (authErr)
            return next(authErr);
        return (0, auth_1.requireSuperAdmin)(req, res, next);
    });
}, async (_req, res) => {
    const outbox = await outbox_service_1.OutboxService.getQueueMetrics();
    return res.status(200).json({
        status: "ok",
        timestamp: new Date().toISOString(),
        loginQueue: (0, password_worker_pool_1.getLoginQueueStats)(),
        lockoutTracker: (0, login_protection_1.getLockoutTrackerStats)(),
        outboxQueue: outbox,
    });
});
// Temporary diagnostics endpoint (protected by x-diag-token header)
app.get(["/api/health/diag", "/health/diag"], (req, res) => {
    const diagToken = process.env.DIAG_TOKEN;
    if (!diagToken || req.headers["x-diag-token"] !== diagToken) {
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
        baseDomain: (0, workspace_host_1.getBaseDomain)(),
        emailCrypto: (0, crypto_config_1.getEmailCryptoConfigDiagnostics)(),
        observability: {
            structuredLogger: "pino",
            metricsEndpoint: "/metrics",
            sentryEnabled: (0, telemetry_1.isSentryEnabled)(),
            otelEnabled: (0, telemetry_1.isOtelEnabled)(),
        },
        runtime: (0, metrics_1.getRuntimeTelemetrySnapshot)(),
    });
});
// ── 2. Required Environment Configuration Guard ────────────────
app.use((req, res, next) => {
    if (req.path.startsWith("/api/health") || req.path.startsWith("/health") || req.path === "/metrics" || req.path === "/api/metrics") {
        return next();
    }
    const missing = getMissingRequiredEnvNames();
    if (missing.length > 0) {
        const requestId = req.requestId || req.headers["x-request-id"] || crypto_1.default.randomUUID();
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
app.use("/api", security_hardening_middleware_1.globalApiRateLimiter);
// CHK-07.05: Enforce PostgreSQL-backed idempotency on all high-risk financial & HR mutating routes
app.use([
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
], idempotency_middleware_1.enforceIdempotency);
app.use(workspace_host_middleware_1.workspaceHostMiddleware); // Host resolution
app.use(maintenance_1.maintenanceMiddleware);
app.use("/api", subscription_1.requireActiveSubscription);
// Settings & Media & App-Config (Phase 1)
app.use("/api/v1/settings", settings_routes_1.settingsRouter);
app.use("/api/v1/media", media_routes_1.mediaRouter);
app.use("/api/media", media_routes_1.mediaRouter);
app.use("/api/v1/files", files_routes_1.filesRouter);
app.use("/api/files", files_routes_1.filesRouter);
app.use("/api/v1/super/storage", super_storage_routes_1.superStorageRouter);
app.use("/api/super/storage", super_storage_routes_1.superStorageRouter);
app.use("/api/v1/super/insights", super_insights_routes_1.superInsightsRouter);
app.use("/api/super/insights", super_insights_routes_1.superInsightsRouter);
app.use("/api/v1/super/broadcasts", super_broadcasts_routes_1.superBroadcastsRouter);
app.use("/api/super/broadcasts", super_broadcasts_routes_1.superBroadcastsRouter);
app.use("/api/v1/platform/broadcasts", super_broadcasts_routes_1.platformBroadcastsRouter);
app.use("/api/platform/broadcasts", super_broadcasts_routes_1.platformBroadcastsRouter);
app.use("/api/v1/super/notifications", global_notifications_routes_1.superGlobalNotificationsRouter);
app.use("/api/super/notifications", global_notifications_routes_1.superGlobalNotificationsRouter);
app.use("/api/v1/platform/notifications", global_notifications_routes_1.platformGlobalNotificationsRouter);
app.use("/api/platform/notifications", global_notifications_routes_1.platformGlobalNotificationsRouter);
// FIX-050: Canonical OpenAPI 3.1 JSON Spec endpoint under /api/v1/public/openapi.json
app.get("/api/v1/public/openapi.json", (_req, res) => {
    res.json(public_api_service_1.PublicApiService.getOpenApiSpec());
});
app.use("/api/v1/public", security_hardening_middleware_1.publicApiRateLimiter, common_flows_routes_1.commonFlowsPublicRouter);
app.use("/api/public", security_hardening_middleware_1.publicApiRateLimiter, common_flows_routes_1.commonFlowsPublicRouter);
app.use("/api/v1/common", common_flows_routes_1.commonFlowsAuthRouter);
app.use("/api/common", common_flows_routes_1.commonFlowsAuthRouter);
app.use("/api/v1/super/version-policy", common_flows_routes_1.commonFlowsSuperRouter);
app.use("/api/super/version-policy", common_flows_routes_1.commonFlowsSuperRouter);
app.use("/api/v1/super/bug-reports", common_flows_routes_1.commonFlowsSuperBugReportsRouter);
app.use("/api/super/bug-reports", common_flows_routes_1.commonFlowsSuperBugReportsRouter);
app.use("/api/v1/super/lifecycle", super_tenant_lifecycle_routes_1.superTenantLifecycleRouter);
app.use("/api/super/lifecycle", super_tenant_lifecycle_routes_1.superTenantLifecycleRouter);
app.use("/api/v1/super/api-keys", super_api_keys_routes_1.superApiKeysRouter);
app.use("/api/super/api-keys", super_api_keys_routes_1.superApiKeysRouter);
app.use("/api/v1/super/integrations", super_integrations_routes_1.superIntegrationsRouter);
app.use("/api/super/integrations", super_integrations_routes_1.superIntegrationsRouter);
app.use("/api/v1/tenant/storage", tenant_storage_routes_1.tenantStorageRouter);
app.use("/api/tenant/storage", tenant_storage_routes_1.tenantStorageRouter);
app.use("/api/v1/public/files", public_files_routes_1.publicFilesRouter);
app.use("/api/public/files", public_files_routes_1.publicFilesRouter);
app.use("/webdav", webdav_routes_1.webdavRouter);
app.use("/api/v1/public", app_config_routes_1.appConfigRouter);
app.use("/api/public", app_config_routes_1.appConfigRouter);
app.use("/api", app_config_routes_1.appConfigRouter);
// Employee Self-Service (ESS) Routes (/api/v1/me & /api/me)
app.use(["/api/v1/me/notifications/preferences", "/api/me/notifications/preferences"], paydesk_payroll_routes_1.paydeskNotificationPreferencesRouter);
app.use("/api/v1/me", employee_self_service_routes_1.employeeSelfServiceRouter);
app.use("/api/me", employee_self_service_routes_1.employeeSelfServiceRouter);
// HR Profile Change Requests Queue (/api/v1/hr/requests/profile-changes & aliases)
app.use("/api/v1/hr/requests/profile-changes", hr_profile_changes_routes_1.hrProfileChangesRouter);
app.use("/api/hr/requests/profile-changes", hr_profile_changes_routes_1.hrProfileChangesRouter);
app.use("/api/v1/hr/profile-changes", hr_profile_changes_routes_1.hrProfileChangesRouter);
app.use("/api/hr/profile-changes", hr_profile_changes_routes_1.hrProfileChangesRouter);
// Company Profile & GST (Phase 2 Wave 2.1)
app.use("/api/v1/company-profile", company_profile_routes_1.companyProfileRouter);
app.use("/api/company-profile", company_profile_routes_1.companyProfileRouter);
// Mount Routes
app.use("/api", hr_email_auto_trigger_middleware_1.hrEmailAutoTriggerMiddleware);
app.use("/api/billing", billing_routes_1.billingRouter);
app.use("/api/commerce", commerce_routes_1.commerceRouter);
app.post("/api/webhooks/razorpay", billing_routes_1.handleRazorpayWebhook);
app.use(["/api/webhooks/zoom", "/api/v1/webhooks/zoom"], zoom_webhook_routes_1.zoomWebhookPublicRouter);
app.use(["/api/auth", "/api/v1/auth"], security_hardening_middleware_1.authRateLimiter, auth_routes_1.authRouter);
app.use(["/api/onboarding", "/api/v1/onboarding"], tenant_onboarding_routes_1.tenantOnboardingRouter);
app.use("/api/workspace/custom-domain", tenant_domain_routes_1.tenantDomainRouter);
app.use(["/api/v1/workspace/bootstrap", "/api/workspace/bootstrap"], workspace_bootstrap_routes_1.workspaceBootstrapRouter);
app.use("/api/workspace", workspace_routing_routes_1.workspaceRoutingRouter);
app.use("/api", workspace_routing_routes_1.workspaceRoutingRouter);
app.use("/api/workspace", workspace_routes_1.workspaceRouter);
app.use("/api/cms", cms_routes_1.cmsRouter);
app.use("/api/dashboard", dashboard_routes_1.dashboardRouter); // Aggregation endpoint — replaces N individual calls
app.use("/api/v1/dashboard", dashboard_routes_1.dashboardRouter);
// Mount canonical hrEmployeesRouter (DataScope/FLS/Zod/Employee 360) BEFORE legacy employeesRouter fallback
app.use(["/api/hr/employees", "/api/v1/hr/employees"], hr_employees_routes_1.hrEmployeesRouter);
app.use(["/api/employees", "/api/v1/employees", "/api/hr/employees", "/api/v1/hr/employees"], employees_routes_1.employeesRouter);
app.use("/api/attendance", attendance_routes_1.attendanceRouter);
app.use("/api/leave", leave_routes_1.leaveRouter);
app.use("/api/leaves", leave_routes_1.leaveRouter);
app.use("/api/hr/awards", awards_routes_1.awardsRouter);
app.use("/api/v1/hr/awards", awards_routes_1.awardsRouter);
app.use("/api/awards", awards_routes_1.awardsRouter);
app.use("/api/v1/awards", awards_routes_1.awardsRouter);
app.use("/api/hr/lifecycle/awards", awards_routes_1.awardsRouter);
app.use("/api/v1/hr/lifecycle/awards", awards_routes_1.awardsRouter);
app.use("/api/certificate-studio", certificate_studio_routes_1.certificateStudioRouter);
app.use("/api/v1/certificate-studio", certificate_studio_routes_1.certificateStudioRouter);
app.use("/api/warnings", warnings_routes_1.warningsRouter);
app.use(["/api/v1/payroll/suite", "/api/payroll/suite"], paydesk_payroll_routes_1.paydeskPayrollRouter);
app.use(["/api/v1/search", "/api/search"], paydesk_payroll_routes_1.paydeskSearchRouter);
app.use("/api/payroll/cycles", payroll_cycles_routes_1.payrollCyclesRouter);
app.use("/api/payroll-cycles", payroll_cycles_routes_1.payrollCyclesRouter);
app.use("/api/payroll", (0, deprecation_headers_middleware_1.markDeprecatedRoute)("/api/v1/hr/payroll"), payroll_routes_1.payrollRouter);
app.use("/api/payroll", (0, deprecation_headers_middleware_1.markDeprecatedRoute)("/api/v1/hr/payroll"), payroll_phase1_routes_1.payrollPhase1Router);
app.use("/api/payroll/disbursement", bank_disbursement_routes_1.bankDisbursementRouter);
app.use("/api/payroll/statutory", statutory_returns_routes_1.statutoryReturnsRouter);
app.use("/api/payroll/statutory-forms", statutory_registers_routes_1.statutoryRegistersRouter);
app.use("/api/payroll/statutory-registers", statutory_registers_routes_1.statutoryRegistersRouter);
app.use("/api/staffing", contract_billing_routes_1.contractBillingRouter);
app.use("/api/payroll/billing", contract_billing_routes_1.contractBillingRouter);
app.use("/api/invoices", invoices_routes_1.invoicesRouter);
app.use("/api/crm", crm_routes_1.crmRouter);
app.use(["/api/super/whatsapp-templates", "/api/v1/super/whatsapp-templates"], super_whatsapp_templates_routes_1.superWhatsappTemplatesRouter);
app.use("/api/v1/super", super_routes_1.superRouter);
app.use("/api/super", super_routes_1.superRouter);
app.use("/api/addons", addons_routes_1.addonsRouter);
app.use(["/api/addons/okr", "/api/okr"], okr_routes_1.okrRouter);
app.use(["/api/hr/appraisals", "/api/v1/hr/appraisals"], appraisal_cycles_routes_1.hrAppraisalsRouter);
app.use(["/api/me/appraisals", "/api/v1/me/appraisals"], appraisal_cycles_routes_1.meAppraisalsRouter);
app.use(["/api/hr/compensation", "/api/v1/hr/compensation"], compensation_planning_routes_1.hrCompensationRouter);
app.use(["/api/me/compensation", "/api/v1/me/compensation"], compensation_planning_routes_1.meCompensationRouter);
app.use(["/api/hr/preboarding", "/api/v1/hr/preboarding"], preboarding_bgv_routes_1.hrPreboardingRouter);
app.use(["/api/public/preboarding", "/api/v1/public/preboarding"], security_hardening_middleware_1.publicApiRateLimiter, preboarding_bgv_routes_1.publicPreboardingRouter);
app.use(["/api/hr/smart-attendance", "/api/v1/hr/smart-attendance"], smart_attendance_routes_1.hrSmartAttendanceRouter);
app.use(["/api/me/smart-attendance", "/api/v1/me/smart-attendance"], smart_attendance_routes_1.meSmartAttendanceRouter);
app.use(["/api/hr/whatsapp-bot", "/api/v1/hr/whatsapp-bot"], whatsapp_ess_routes_1.hrWhatsappBotRouter);
app.use(["/api/me/whatsapp-bot", "/api/v1/me/whatsapp-bot"], whatsapp_ess_routes_1.meWhatsappBotRouter);
app.use(["/api/public/whatsapp-ess", "/api/v1/public/whatsapp-ess"], whatsapp_ess_routes_1.publicWhatsappWebhookRouter);
app.use(["/api/whatsapp/embedded-signup", "/api/v1/whatsapp/embedded-signup"], whatsapp_embedded_signup_routes_1.whatsappEmbeddedSignupRouter);
app.use(["/api/hr/engagement", "/api/v1/hr/engagement"], engagement_suite_routes_1.hrEngagementRouter);
app.use(["/api/me/engagement", "/api/v1/me/engagement"], engagement_suite_routes_1.meEngagementRouter);
app.use(["/api/hr/benefits", "/api/v1/hr/benefits"], benefits_admin_routes_1.hrBenefitsRouter);
app.use(["/api/me/benefits", "/api/v1/me/benefits"], benefits_admin_routes_1.meBenefitsRouter);
app.use(["/api/hr/posh-compliance", "/api/v1/hr/posh-compliance"], posh_compliance_routes_1.hrPoshComplianceRouter);
app.use(["/api/me/posh", "/api/v1/me/posh"], posh_compliance_routes_1.mePoshRouter);
app.use(["/api/hr/exit-intelligence", "/api/v1/hr/exit-intelligence"], exit_intelligence_routes_1.hrExitIntelligenceRouter);
app.use(["/api/hr/clra", "/api/v1/hr/clra"], clra_management_routes_1.hrClraRouter);
app.use(["/api/hr/org-setup", "/api/v1/hr/org-setup"], hr_org_entities_routes_1.hrOrgEntitiesRouter);
app.use(["/api/hr/wave4", "/api/v1/hr/wave4"], wave4_approved_apis_routes_1.wave4ApprovedRouter);
app.use(["/api/hr/succession-skills", "/api/v1/hr/succession-skills"], wave3_talent_ewa_ai_routes_1.hrSuccessionSkillsRouter);
app.use(["/api/me/career-skills", "/api/v1/me/career-skills"], wave3_talent_ewa_ai_routes_1.meSuccessionSkillsRouter);
app.use(["/api/hr/ewa", "/api/v1/hr/ewa"], wave3_talent_ewa_ai_routes_1.hrEwaRouter);
app.use(["/api/me/ewa", "/api/v1/me/ewa"], wave3_talent_ewa_ai_routes_1.meEwaRouter);
app.use(["/api/hr/people-analytics-ai", "/api/v1/hr/people-analytics-ai"], wave3_talent_ewa_ai_routes_1.hrPeopleAnalyticsAiRouter);
app.use(["/api/hr/enterprise-integrations", "/api/v1/hr/enterprise-integrations"], wave3_vernacular_integrations_plant_routes_1.hrEnterpriseIntegrationsRouter);
app.use(["/api/hr/plant-ops", "/api/v1/hr/plant-ops"], wave3_vernacular_integrations_plant_routes_1.hrPlantOpsRouter);
app.use("/api/addons/assets", (0, deprecation_headers_middleware_1.markDeprecatedRoute)("/api/v1/hr/assets"), assets_routes_1.assetsRouter);
app.use("/api/assets", (0, deprecation_headers_middleware_1.markDeprecatedRoute)("/api/v1/hr/assets"), assets_routes_1.assetsRouter);
app.use("/api/v1/two-factor-auth", two_factor_routes_1.twoFactorRouter);
app.use("/api/two-factor-auth", two_factor_routes_1.twoFactorRouter);
app.use("/api/v1/backup-restore", backup_restore_routes_1.backupRestoreRouter);
app.use("/api/backup-restore", backup_restore_routes_1.backupRestoreRouter);
app.use("/api/v1/activity-logs", activity_logs_routes_1.activityLogsRouter);
app.use("/api/activity-logs", activity_logs_routes_1.activityLogsRouter);
app.use("/api/v1/reminders", internal_reminders_routes_1.internalRemindersRouter);
app.use("/api/reminders", internal_reminders_routes_1.internalRemindersRouter);
app.use("/api/v1/internal-reminders", internal_reminders_routes_1.internalRemindersRouter);
app.use("/api/internal-reminders", internal_reminders_routes_1.internalRemindersRouter);
app.use("/api/v1/public-api", public_api_routes_1.publicApiRouter);
app.use("/api/public-api", public_api_routes_1.publicApiRouter);
// FIX-051: Enterprise SAML 2.0 SP Metadata, Fail-Closed ACS & Tenant IdP Config routes
app.use(["/api/v1/saml", "/api/saml"], saml_sso_routes_1.samlSsoRouter);
app.use("/api/v1/notice-board", notice_board_routes_1.noticeBoardRouter);
app.use("/api/notice-board", notice_board_routes_1.noticeBoardRouter);
app.use("/api/v1/addons/webhook", outbound_webhooks_routes_1.outboundWebhooksRouter);
app.use("/api/addons/webhook", outbound_webhooks_routes_1.outboundWebhooksRouter);
app.use("/api/v1/webhook", outbound_webhooks_routes_1.outboundWebhooksRouter);
app.use("/api/v1/outbound-webhooks", outbound_webhooks_routes_1.outboundWebhooksRouter);
app.use("/api/outbound-webhooks", outbound_webhooks_routes_1.outboundWebhooksRouter);
app.use("/api/v1/addons/ai-assistant", security_hardening_middleware_1.aiEndpointRateLimiter, ai_assistant_routes_1.default);
app.use("/api/addons/ai-assistant", security_hardening_middleware_1.aiEndpointRateLimiter, ai_assistant_routes_1.default);
app.use("/api/v1/addons/ai-document", security_hardening_middleware_1.aiEndpointRateLimiter, ai_document_routes_1.default);
app.use("/api/addons/ai-document", security_hardening_middleware_1.aiEndpointRateLimiter, ai_document_routes_1.default);
app.use("/api/v1/addons/planning", planning_strategy_routes_1.default);
app.use("/api/addons/planning", planning_strategy_routes_1.default);
app.use("/api/v1/sms-gateway", sms_gateway_routes_1.smsGatewayRouter);
app.use("/api/sms-gateway", sms_gateway_routes_1.smsGatewayRouter);
app.use("/api/v1/suggestion-box", suggestion_box_routes_1.suggestionBoxRouter);
app.use("/api/suggestion-box", suggestion_box_routes_1.suggestionBoxRouter);
app.use("/api/recruitment", recruitment_routes_1.recruitmentRouter);
app.use("/api/addons/recruitment", recruitment_routes_1.recruitmentRouter);
app.use("/api/public/jobs", security_hardening_middleware_1.publicApiRateLimiter, recruitment_routes_1.publicJobsRouter);
app.use("/api/shifts", shifts_routes_1.shiftsRouter);
app.use("/api/expenses", expenses_routes_1.expensesRouter);
app.use("/api/training", training_routes_1.trainingRouter);
app.use("/api/offboarding", offboarding_routes_1.offboardingRouter);
app.use("/api/documents", documents_routes_1.documentsRouter);
app.use("/api/fbp", (0, deprecation_headers_middleware_1.markDeprecatedRoute)("/api/v1/hr/benefits"), fbp_routes_1.fbpRouter);
app.use("/api/helpdesk", helpdesk_routes_1.helpdeskRouter);
app.use("/api/support/platform", platform_support_routes_1.platformSupportRouter);
app.use("/api/announcements", announcements_routes_1.announcementsRouter);
app.use("/api/forms", forms_routes_1.formsRouter);
app.use("/api/esignature", esignature_routes_1.esignatureRouter);
app.use("/api/v1/esignature", esignature_routes_1.esignatureRouter);
app.use("/api/compliance", compliance_routes_1.complianceRouter);
app.use("/api/accounting", accounting_routes_1.default);
app.use("/api/ai", security_hardening_middleware_1.aiEndpointRateLimiter, ai_routes_1.aiRouter);
app.use("/api/products", products_routes_1.productsRouter);
app.use("/api/sales", sales_routes_1.salesRouter);
app.use(["/api/stores", "/api/v1/stores"], stores_routes_1.storesRouter);
app.use(["/api/batches", "/api/v1/batches"], batches_routes_1.batchesRouter);
app.use(["/api/stock-takes", "/api/v1/stock-takes"], stock_takes_routes_1.stockTakesRouter);
app.use(["/api/retail-promotions", "/api/v1/retail-promotions"], promotions_routes_1.promotionsRouter);
app.use(["/api/quotations", "/api/v1/quotations"], quotations_routes_1.quotationsRouter);
app.use("/api/customers", customers_routes_1.customersRouter);
app.use("/api/chat", chat_extensions_routes_1.chatExtensionsRouter);
app.use("/api/chat", chat_routes_1.chatRouter);
app.use("/api/notifications/push", push_routes_1.pushRouter);
app.use("/api/push", push_routes_1.pushRouter);
app.use(["/api/calls", "/api/v1/calls"], call_routes_1.callRouter);
app.use("/api/biometric", biometric_routes_1.biometricRouter);
app.use("/api/public/biometric", biometric_routes_1.publicBiometricRouter);
app.use("/iclock", biometric_routes_1.iclockRouter);
app.use("/api/qz", qz_routes_1.qzRouter);
app.use("/api/transfers", transfers_routes_1.transfersRouter);
app.use("/api/ecommerce", ecommerce_routes_1.ecommerceRouter);
app.use("/api/integrations/productivity", tenant_productivity_oauth_routes_1.tenantProductivityOAuthRouter);
// Direct callback aliases matching Google Cloud Console / Azure / Zoho / Sage / Xero / QuickBooks / Salesforce URIs
app.get("/google-slides/oauth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("google-slides", req, res));
app.get("/google-sheets/oauth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("google-sheets", req, res));
app.get("/auth/onenote/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("onenote", req, res));
app.get("/google-form/oauth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("google-form", req, res));
app.get("/google-docs/oauth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("google-docs", req, res));
app.get("/google-meet/oauth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("google-meet", req, res));
app.get("/zoom-meeting/oauth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("zoom-meeting", req, res));
app.get("/microsoft-teams/oauth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("microsoft-teams", req, res));
app.get("/zoho-meeting/oauth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("zoho-meeting", req, res));
app.get("/google-calendar/oauth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("google-calendar", req, res));
app.get("/outlook-calendar/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("outlook-calendar", req, res));
app.get("/zohomeeting/handle/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("zoho-meeting", req, res));
app.get("/sage/auth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("sage", req, res));
app.get("/xero/auth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("xero", req, res));
app.get("/quickbooks/auth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("quickbooks", req, res));
app.get("/salesforce/auth/callback", (req, res) => (0, tenant_productivity_oauth_routes_1.handleProductivityOAuthCallback)("salesforce", req, res));
app.use("/api/integrations", integration_routes_1.integrationRouter);
app.use("/api/strategy-studio", strategy_studio_routes_1.strategyStudioRouter);
app.use("/api/woocommerce", woocommerce_routes_1.woocommerceRouter);
app.use("/api/shopify", shopify_routes_1.shopifyRouter);
app.use("/api/alerts", alerts_routes_1.alertsRouter);
app.use("/api/projects", projects_expansion_routes_1.projectsPublicRouter);
app.use("/api/projects", projects_expansion_routes_1.projectsExpansionRouter);
app.use("/api/projects", projects_workspace_routes_1.projectsWorkspaceRouter);
app.use("/api/projects", projects_routes_1.projectsRouter);
app.use("/api/suppliers", suppliers_routes_1.suppliersRouter);
app.use("/api/purchases", purchases_routes_1.purchasesRouter);
app.use("/api/adjustments", adjustments_routes_1.adjustmentsRouter);
app.use("/api/payments", payments_routes_1.paymentsRouter);
app.use("/api/docs", docs_routes_1.docsRouter);
app.use("/api/returns", returns_routes_1.returnsRouter);
app.use("/api/client", client_routes_1.clientRouter);
app.use("/api/vendor-portal", vendor_portal_routes_1.vendorPortalRouter);
app.use("/api/timesheets", timesheets_routes_1.timesheetsRouter);
app.use("/api/workspace/timesheets", timesheets_routes_1.timesheetsRouter);
app.use("/api/workflows", workflows_routes_1.workflowsRouter);
app.use("/api/overtime", hrm_extensions_routes_1.overtimeRouter);
app.use("/api/wfh", hrm_extensions_routes_1.wfhRouter);
app.use("/api/promotions", hrm_extensions_routes_1.promotionRouter);
app.use("/api/probation", hrm_extensions_routes_1.probationRouter);
app.use("/api/budgets", budgets_routes_1.budgetsRouter);
app.use("/api/provident-funds", hrm_extensions_routes_1.providentFundRouter);
app.use("/api/banned-ips", hrm_extensions_routes_1.bannedIpRouter);
app.use("/api/system", hrm_extensions_routes_1.systemMaintenanceRouter);
app.use("/api/custom-fields", custom_fields_routes_1.customFieldsRouter);
app.use("/api/campaigns", campaigns_routes_1.campaignsRouter);
app.use("/api/todos", todos_routes_1.todosRouter);
app.use("/api/notes", notes_routes_1.notesRouter);
app.use("/api/calendar", calendar_routes_1.calendarRouter);
app.use("/api/pusher", pusher_routes_1.pusherRouter);
app.use("/api/email", email_routes_1.emailRouter);
app.use("/api/mail", mail_routes_1.mailRouter);
app.use("/api/v1/mail", mail_routes_1.mailRouter);
app.get("/api/oauth/mail/:provider/callback", user_email_accounts_routes_1.handleMailOAuthCallback);
app.use("/api/user/email-accounts", user_email_accounts_routes_1.userEmailAccountsRouter);
app.use("/api/smart-dashboard", smart_dashboard_routes_1.smartDashboardRouter);
app.use("/api/smart-reports", smart_reports_routes_1.smartReportsRouter);
app.use("/api/ai-business-advisor", ai_business_advisor_routes_1.aiBusinessAdvisorRouter);
app.use("/api/organization", organization_routes_1.organizationRouter);
app.use("/api/v1/organization", organization_routes_1.organizationRouter);
app.use("/api/hr/dashboard", hr_dashboard_routes_1.hrDashboardRouter);
app.use("/api/v1/hr/dashboard", hr_dashboard_routes_1.hrDashboardRouter);
app.use("/api/hr/organization", organization_routes_1.organizationRouter);
app.use("/api/v1/hr/organization", organization_routes_1.organizationRouter);
app.use("/api/document-types", document_types_routes_1.documentTypesRouter);
app.use("/api/v1/document-types", document_types_routes_1.documentTypesRouter);
app.use("/api/hr-meetings", hr_meetings_routes_1.hrMeetingsRouter);
app.use("/api/v1/hr-meetings", hr_meetings_routes_1.hrMeetingsRouter);
app.use("/api/video-conferencing", video_conferencing_routes_1.videoConferencingRouter);
app.use("/api/v1/video-conferencing", video_conferencing_routes_1.videoConferencingRouter);
app.use("/api/feedback", feedback_routes_1.feedbackRouter);
app.use("/api/v1/feedback", feedback_routes_1.feedbackRouter);
app.use("/api/knowledge-base", knowledge_base_routes_1.knowledgeBaseRouter);
app.use("/api/v1/knowledge-base", knowledge_base_routes_1.knowledgeBaseRouter);
app.use("/api/financial-goals", financial_goals_routes_1.financialGoalsRouter);
app.use("/api/v1/financial-goals", financial_goals_routes_1.financialGoalsRouter);
app.use("/api/team-workload", team_workload_routes_1.teamWorkloadRouter);
app.use("/api/v1/team-workload", team_workload_routes_1.teamWorkloadRouter);
app.use("/api/lms", lms_routes_1.lmsRouter);
app.use("/api/v1/lms", lms_routes_1.lmsRouter);
app.use(["/api/figma-suite", "/api/v1/figma-suite"], figma_suite_routes_1.figmaSuiteRouter);
app.use(["/api/scheduler", "/api/v1/scheduler"], managed_scheduler_routes_1.managedSchedulerRouter);
app.use(["/api/mobile", "/api/v1/mobile"], mobile_superapp_routes_1.mobileSuperappRouter);
app.use(["/api/verticals/healthcare", "/api/v1/verticals/healthcare"], verticals_healthcare_routes_1.verticalsHealthcareRouter);
app.use(["/api/verticals/education", "/api/v1/verticals/education"], verticals_education_routes_1.verticalsEducationRouter);
app.use(["/api/verticals/operations", "/api/v1/verticals/operations"], verticals_operations_routes_1.verticalsOperationsRouter);
app.use(["/api/verticals/packs", "/api/v1/verticals/packs"], verticals_packs_routes_1.verticalsPacksRouter);
app.use(["/api/masterhrms-suite", "/api/v1/masterhrms-suite"], masterhrms_suite_bridges_routes_1.masterhrmsSuiteBridgesRouter);
app.use(["/api/attendance-verification", "/api/v1/attendance-verification"], attendance_verification_routes_1.attendanceVerificationRouter);
app.use(["/api/field-ops", "/api/v1/field-ops"], field_operations_routes_1.fieldOperationsRouter);
// Phase 3 Track 1: Dynamic Employee Graph, Supergroups, OOO Delegations & SCIM 2.0
app.use(["/api/v1/supergroups", "/api/supergroups"], supergroups_scim_routes_1.supergroupsRouter);
app.use(["/api/scim/v2", "/api/v1/scim/v2"], security_hardening_middleware_1.scimRateLimiter, supergroups_scim_routes_1.scimRouter);
// Platform Foundation APIs (v1 & unversioned alias)
app.use("/api/v1", platform_foundation_routes_1.platformFoundationRouter);
app.use("/api", platform_foundation_routes_1.platformFoundationRouter);
// 404 Not Found Handler (Compass Otter HTML for browser navigations, strict JSON for API/XHR clients)
app.use((req, res) => {
    if ((0, compass_otter_error_page_1.prefersHtmlErrorResponse)(req)) {
        return res
            .status(404)
            .setHeader("Content-Type", "text/html; charset=utf-8")
            .setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; font-src 'self' https://fonts.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
            .send((0, compass_otter_error_page_1.renderCompassOtterErrorHtml)({
            statusCode: 404,
            codeLabel: "404",
            headline: "Uh-oh! This page is lost",
            subcopy: "We'll steer you back to familiar waters — the endpoint or page you requested was not found.",
            ctaLabel: "Take me home",
            ctaHref: "/",
            topActionLabel: "Sign in",
            topActionHref: "/auth",
        }));
    }
    return res.status(404).json({ error: "Not found", path: req.path });
});
// Global Error Handler
app.use((err, req, res, _next) => {
    const requestId = req.requestId || req.headers["x-request-id"] || crypto_1.default.randomUUID();
    const statusCode = Number(err?.status || err?.statusCode) || 500;
    (0, telemetry_1.captureException)(err, {
        statusCode,
        tags: { route: req.path, method: req.method },
        userId: req.user?.userId,
        tenantId: req.user?.tenantId || req.tenantId,
    });
    const clientError = (0, sanitize_error_1.sanitizeErrorMessage)(err, statusCode);
    if ((0, compass_otter_error_page_1.prefersHtmlErrorResponse)(req)) {
        return res
            .status(statusCode)
            .setHeader("Content-Type", "text/html; charset=utf-8")
            .setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; font-src 'self' https://fonts.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
            .send((0, compass_otter_error_page_1.renderCompassOtterErrorHtml)({
            statusCode,
            codeLabel: String(statusCode),
            headline: statusCode === 403 ? "Hold on! This area is restricted" : "Uh-oh! Something went off course",
            subcopy: statusCode === 403
                ? "You do not have permission to access this resource."
                : "Our crew is already checking the charts. Try again in a moment or head back home.",
            ctaLabel: "Take me home",
            ctaHref: "/",
            requestId: String(requestId),
        }));
    }
    return res.status(statusCode).json({ error: clientError, requestId });
});
function registerPlatformScheduledJobs() {
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
        jobKey: "biometric.auto_sync",
        name: "Biometric Punch Auto-Sync",
        category: "attendance",
        description: "Pulls attendance logs from online ZKTeco biometric devices with auto-sync enabled.",
        scheduleLabel: "Every 30 minutes",
        intervalMs: 30 * 60 * 1000,
        maxAttempts: 3,
        backoffBaseMs: 10_000,
        tenantScoped: false,
        handler: async () => (0, biometric_sync_1.runBiometricAutoSync)(),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        handler: async () => (0, biometric_reconcile_cron_1.runBiometricReconciliation)(),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        handler: async () => (0, subscription_reminder_cron_1.runSubscriptionExpiryRemindersCron)(),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        handler: async () => attendance_automation_service_1.AttendanceAutomationService.runGlobalCompOffExpirySweep(),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        handler: async (ctx) => (0, document_expiry_cron_1.runDocumentExpiryCron)(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        handler: async (ctx) => (0, probation_contract_expiry_cron_1.runProbationContractExpiryCron)(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        handler: async (ctx) => (0, reporting_manager_change_cron_1.runReportingManagerChangeScheduler)(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
            const trialsResult = await (0, saas_billing_cron_1.runExpireTrialsCron)();
            const renewalsResult = await (0, saas_billing_cron_1.runRenewalsAndGraceCron)();
            return { trialsResult, renewalsResult };
        },
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
        jobKey: "global_notifications.schedule_and_expiry",
        name: "Global Notifications Scheduler & Maintenance Lifecycle",
        category: "notifications",
        description: "Publishes due scheduled global notifications, expires stale campaigns, and advances maintenance announcement windows.",
        scheduleLabel: "Every 1 minute",
        intervalMs: 60_000,
        maxAttempts: 3,
        backoffBaseMs: 10_000,
        tenantScoped: false,
        handler: async () => global_notification_queue_service_1.GlobalNotificationQueueService.processScheduledAndExpired(),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
        jobKey: "global_notifications.retry_deliveries",
        name: "Global Notification Delivery Retry Worker",
        category: "notifications",
        description: "Retries failed push/email deliveries with exponential backoff and moves exhausted attempts to dead_letter.",
        scheduleLabel: "Every 2 minutes",
        intervalMs: 120_000,
        maxAttempts: 3,
        backoffBaseMs: 15_000,
        tenantScoped: false,
        handler: async () => global_notification_queue_service_1.GlobalNotificationQueueService.processRetryQueue(),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        handler: async () => global_notification_queue_service_1.GlobalNotificationQueueService.processAutomatedWishes(),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        handler: async () => (0, complaint_followup_reminder_cron_1.runComplaintFollowUpReminderCron)(),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
        jobKey: "payroll.autopilot_tick",
        name: "Payroll Autopilot Pre-Run Checks",
        category: "payroll",
        description: "Executes scheduled pre-run payroll autopilot checks (attendance sync, bank verification, tax tables, overtime pricing, reimbursements, GL draft) for enabled workspaces.",
        scheduleLabel: "Every 60 minutes",
        intervalMs: 60 * 60 * 1000,
        maxAttempts: 3,
        backoffBaseMs: 30_000,
        tenantScoped: false,
        handler: async () => paydesk_payroll_service_1.PaydeskPayrollService.runAutopilotTickForAllTenants(),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
        jobKey: "projects.overdue_and_digest",
        name: "Project Overdue Automations & Digest Summaries",
        category: "projects",
        description: "Evaluates overdue project tasks, triggers task.overdue workflow rules, and dispatches preference-respecting reminders.",
        scheduleLabel: "Every 60 minutes",
        intervalMs: 60 * 60 * 1000,
        maxAttempts: 2,
        backoffBaseMs: 30_000,
        tenantScoped: false,
        handler: async () => (0, project_digest_cron_1.runProjectOverdueAndDigestCron)(),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
        jobKey: "idempotency.purge_stale",
        name: "Idempotency Lock Recovery & TTL Purge",
        category: "system",
        description: "Reclaims stuck PROCESSING idempotency locks (>5m) and purges expired keys (>72h).",
        scheduleLabel: "Every 15 minutes",
        intervalMs: 15 * 60 * 1000,
        maxAttempts: 2,
        backoffBaseMs: 10_000,
        tenantScoped: false,
        handler: async () => idempotency_service_1.IdempotencyService.purgeExpiredAndReclaimStale(),
    });
    // FIX-031 (GAP-024): 6 core Wave 2 automation jobs registered on ManagedSchedulerService
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        handler: async (ctx) => (0, wave2_core_automations_cron_1.runLeavePeriodicAccrualCron)(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        handler: async (ctx) => (0, wave2_core_automations_cron_1.runLeaveYearEndRolloverCron)(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        handler: async (ctx) => (0, wave2_core_automations_cron_1.runAttendanceMissingPunchAlertCron)(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        handler: async (ctx) => (0, wave2_core_automations_cron_1.runLmsCertExpiryCron)(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
        jobKey: "helpdesk.sla_escalation",
        name: "Helpdesk Ticket SLA Escalation Sweep",
        category: "helpdesk",
        description: "Scans open helpdesk tickets exceeding slaHours and dispatches deduplicated escalation notifications.",
        scheduleLabel: "Every 60 minutes",
        intervalMs: 60 * 60 * 1000,
        maxAttempts: 2,
        backoffBaseMs: 15_000,
        tenantScoped: true,
        handler: async (ctx) => (0, wave2_core_automations_cron_1.runHelpdeskSlaEscalationCron)(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
    });
    managed_scheduler_service_1.ManagedSchedulerService.registerJob({
        jobKey: "reports.scheduled_dispatch",
        name: "Scheduled Reports Dispatch",
        category: "reports",
        description: "Dispatches configured recurring report exports when ScheduledReport schedules are present.",
        scheduleLabel: "Every 60 minutes",
        intervalMs: 60 * 60 * 1000,
        maxAttempts: 2,
        backoffBaseMs: 15_000,
        tenantScoped: false,
        handler: async () => (0, wave2_core_automations_cron_1.runReportsScheduledDispatchCron)(),
    });
    // Register Calendar & Todo Reminder Sweep cleanly on ManagedSchedulerService (single managed tick; zero duplicate timer)
    (0, calendar_reminder_scheduler_1.registerCalendarReminderSchedule)(managed_scheduler_service_1.ManagedSchedulerService);
}
// Register all recurring platform jobs so /api/scheduler always reflects the authoritative catalog
registerPlatformScheduledJobs();
let server;
if (!isServerless && process.env.NODE_ENV !== "test") {
    exports.server = server = http_1.default.createServer(app);
    (0, socket_1.initSocket)(server, cors_origin_1.allowedOrigins);
    // Batch S-0: Controlled background worker & scheduled job startup.
    // Production preserves all workers by default; local development pauses workers
    // unless explicitly enabled via ENABLE_BACKGROUND_WORKERS=true (and external
    // customer email/webhook/scheduler dispatch also requires ALLOW_LOCAL_EXTERNAL_DISPATCH=true
    // when targeting the shared production database).
    const workerPlan = (0, db_safety_guard_1.resolveBackgroundWorkerConfig)(process.env);
    const enabledWorkerSet = new Set(workerPlan.enabledWorkers);
    if (enabledWorkerSet.has("outbox")) {
        outbox_service_1.OutboxService.startProcessor(3000);
    }
    if (enabledWorkerSet.has("email_outbox")) {
        email_outbox_service_1.EmailOutboxService.startWorker(5000);
    }
    if (enabledWorkerSet.has("mail_worker")) {
        mail_background_worker_service_1.MailBackgroundWorker.startWorker(3000);
    }
    if (enabledWorkerSet.has("webhook_retry")) {
        webhook_retry_worker_1.WebhookRetryWorker.start(5000);
    }
    if (enabledWorkerSet.has("chat_scheduled") && process.env.VERCEL !== "1") {
        (0, chat_scheduled_messages_1.startChatScheduledMessagesCron)();
    }
    if (enabledWorkerSet.has("scheduler")) {
        managed_scheduler_service_1.ManagedSchedulerService.startAll();
    }
    if (workerPlan.enabledWorkers.length === 0) {
        console.log(`⏸️ [WORKERS] ${workerPlan.reason}`);
        console.log(`ℹ️ [WORKERS] ${workerPlan.howToEnableLocally}`);
    }
    else {
        console.log(`⚙️ [WORKERS] Active workers: [${workerPlan.enabledWorkers.join(", ")}]` +
            (workerPlan.pausedWorkers.length > 0
                ? ` | Paused: [${workerPlan.pausedWorkers.join(", ")}]`
                : ""));
    }
    server.listen(Number(PORT), HOST, async () => {
        console.log(`🚀 Master HRMS Backend Server running on http://${HOST}:${PORT}`);
        console.log(`🔌 Database Provider: Supabase PostgreSQL (Prisma ORM connected)`);
        console.log(`⚡ WebSocket Server: Ready on ws://${HOST}:${PORT}`);
        try {
            await settings_service_1.SettingsService.ensureDefaultSettings();
            console.log(`⚙️ [STARTUP] Platform default settings verified in database.`);
            await unified_catalog_service_1.UnifiedCatalogService.ensureCanonicalAddonsInDb();
            console.log(`📦 [STARTUP] Canonical Add-ons verified in database.`);
            const { ensureHrmPermissionsSeeded } = await Promise.resolve().then(() => __importStar(require("./lib/hrm-permissions-catalog")));
            await ensureHrmPermissionsSeeded();
            console.log(`🔐 [STARTUP] HRM & Tenant Function Permission catalog verified in database.`);
            const { ensureTenantProjectRolePermissions } = await Promise.resolve().then(() => __importStar(require("./services/tenant-lifecycle-sync.service")));
            const prjSync = await ensureTenantProjectRolePermissions();
            console.log(`🔐 [STARTUP] Project RBAC synced for existing tenants (Employee roles: ${prjSync.employeeRolesUpdated}, HR roles: ${prjSync.hrRolesUpdated}).`);
            const audit = config_audit_service_1.ConfigAuditService.auditEnvironment();
            console.log(`🛡️ [CONFIG AUDIT] Score: ${audit.score}/100 | Pass: ${audit.summary.passed} | Warn: ${audit.summary.warnings} | Fail: ${audit.summary.failures}`);
        }
        catch (err) {
            console.error(`⚠️ [STARTUP] Initialization warning:`, err?.message || err);
        }
    });
}
// Graceful Process Shutdown Handler (SIGTERM & SIGINT — CHK-10.10, CHK-12.03)
const handleGracefulShutdown = async (signal) => {
    if (isShuttingDown)
        return;
    isShuttingDown = true;
    const shutdownTimeoutMs = Math.max(5000, Number(process.env.SHUTDOWN_TIMEOUT_MS || 30_000));
    logger_1.logger.warn({ signal, shutdownTimeoutMs }, "graceful_shutdown_initiated");
    const forceKillTimer = setTimeout(() => {
        logger_1.logger.error({ signal, shutdownTimeoutMs }, "graceful_shutdown_timeout_forced_exit");
        process.exit(1);
    }, shutdownTimeoutMs);
    if (forceKillTimer.unref)
        forceKillTimer.unref();
    const stopResources = async () => {
        // 1. Terminate ALL background workers & managed schedulers (incl. WebhookRetryWorker)
        outbox_service_1.OutboxService.stopProcessor();
        email_outbox_service_1.EmailOutboxService.stopWorker();
        mail_background_worker_service_1.MailBackgroundWorker.stopWorker();
        webhook_retry_worker_1.WebhookRetryWorker.stop();
        calendar_reminder_scheduler_1.CalendarReminderScheduler.stop();
        (0, chat_scheduled_messages_1.stopChatScheduledMessagesCron)();
        managed_scheduler_service_1.ManagedSchedulerService.stopAll();
        // 2. Drain Socket.IO connections
        await (0, socket_1.closeSocket)();
        // 3. Disconnect all tenant & primary Prisma pools
        await tenant_connection_manager_service_1.TenantConnectionManager.getInstance().shutdownAll().catch(() => { });
        await prisma.$disconnect();
        logger_1.logger.info({ signal }, "graceful_shutdown_completed");
    };
    if (server) {
        server.close(async () => {
            logger_1.logger.info("http_listener_closed");
            try {
                await stopResources();
                process.exit(0);
            }
            catch (shutdownErr) {
                logger_1.logger.error({ err: shutdownErr?.message }, "graceful_shutdown_error");
                process.exit(1);
            }
        });
    }
    else {
        try {
            await stopResources();
        }
        catch (_) { }
        process.exit(0);
    }
};
process.on("SIGTERM", () => handleGracefulShutdown("SIGTERM"));
process.on("SIGINT", () => handleGracefulShutdown("SIGINT"));
// MasterHRMS Platform Server active
app.server = server;
// Crucial: CommonJS export compatibility for Vercel Serverless Function entry point
if (typeof module !== "undefined" && module.exports) {
    module.exports = app;
    module.exports.default = app;
}
exports.default = app;
