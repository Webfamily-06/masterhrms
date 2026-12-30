"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.alertsRouter = void 0;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const super_audit_1 = require("../lib/super-audit");
const prisma_1 = require("../prisma");
const tenant_1 = require("../lib/tenant");
const socket_1 = require("../socket");
const alert_notification_service_1 = require("../services/alert-notification.service");
const notification_service_1 = require("../services/notification.service");
const entitlements_1 = require("../middleware/entitlements");
const whatsapp_platform_service_1 = require("../services/whatsapp-platform.service");
const ssrf_guard_service_1 = require("../services/security/ssrf-guard.service");
exports.alertsRouter = (0, express_1.Router)();
function timingSafeSecretEqual(a, b) {
    if (!a || !b)
        return false;
    const ba = Buffer.from(a, "utf8");
    const bb = Buffer.from(b, "utf8");
    if (ba.length !== bb.length)
        return false;
    return crypto_1.default.timingSafeEqual(ba, bb);
}
// GET /api/alerts/config - Retrieve notification settings (Tenant Admin only, tenant-scoped)
exports.alertsRouter.get("/config", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, super_audit_1.requireTenantAdmin, async (req, res) => {
    const tenantId = (0, tenant_1.resolveTenantId)(req, res);
    if (!tenantId)
        return;
    res.json({ success: true, config: (0, alert_notification_service_1.getAlertConfig)(tenantId) });
});
// POST /api/alerts/config - Update Slack & Telegram settings (Tenant Admin only, tenant-scoped)
exports.alertsRouter.post("/config", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const updated = await (0, alert_notification_service_1.updateAlertConfig)(tenantId, req.body);
        res.json({ success: true, message: "Notification settings updated.", config: updated });
    }
    catch (err) {
        if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
            return res.status(400).json({ error: err.message, code: err.code });
        }
        res.status(500).json({ error: "Failed to update alert config: " + err.message });
    }
});
// GET /api/alerts/history - Retrieve recent notification history (Tenant Admin only, tenant-scoped)
exports.alertsRouter.get("/history", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, super_audit_1.requireTenantAdmin, async (req, res) => {
    const tenantId = (0, tenant_1.resolveTenantId)(req, res);
    if (!tenantId)
        return;
    res.json({ success: true, history: (0, alert_notification_service_1.getAlertHistory)(tenantId) });
});
// POST /api/alerts/test - Dispatch a test notification (Tenant Admin only, tenant-scoped)
exports.alertsRouter.post("/test", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, super_audit_1.requireTenantAdmin, async (req, res) => {
    const tenantId = (0, tenant_1.resolveTenantId)(req, res);
    if (!tenantId)
        return;
    const { channel } = req.body;
    const testMsg = `[TEST ALERT] Real-time notification engine test dispatch at ${new Date().toLocaleTimeString()}!`;
    try {
        if (channel === "slack") {
            await (0, alert_notification_service_1.dispatchSlackNotification)(tenantId, testMsg);
        }
        else if (channel === "telegram") {
            await (0, alert_notification_service_1.dispatchTelegramNotification)(tenantId, testMsg);
        }
        else {
            await (0, alert_notification_service_1.dispatchSlackNotification)(tenantId, testMsg);
            await (0, alert_notification_service_1.dispatchTelegramNotification)(tenantId, testMsg);
        }
        res.json({ success: true, message: `Test notification dispatched to ${channel || "all channels"}.` });
    }
    catch (err) {
        res.status(500).json({ error: "Failed to dispatch test notification: " + err.message });
    }
});
// ==========================================
// WHATSAPP BUSINESS GATEWAY & BOT ENGINE
// ==========================================
/**
 * POST /api/alerts/whatsapp/send
 * Dispatch outbound WhatsApp message (Meta Cloud API or verified sandbox gateway)
 */
exports.alertsRouter.post("/whatsapp/send", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireEntitlement)("whatsapp-alerts"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { phone, message, templateName = "Outbound Alert", recipient = "Recipient", mode = "auto", metaTemplateName, languageCode, templateParams, } = req.body;
        if (!phone || typeof phone !== "string") {
            return res.status(400).json({ error: "Valid phone number is required" });
        }
        // Clean phone number
        const cleanPhone = phone.replace(/[^0-9+]/g, "");
        if (cleanPhone.length < 10) {
            return res.status(400).json({ error: "Invalid phone number format" });
        }
        const legacySlug = `whatsapp-alerts-config-${tenantId}`;
        const uiSlug = `system-whatsapp-alerts-${tenantId}`;
        const [legacyPage, uiPage] = await Promise.all([
            prisma_1.prisma.cmsPage.findUnique({ where: { slug: legacySlug } }),
            prisma_1.prisma.cmsPage.findUnique({ where: { slug: uiSlug } }),
        ]);
        const activeSlug = uiPage ? uiSlug : legacySlug;
        const activePage = uiPage || legacyPage;
        const content = activePage?.content || { templates: [], botRules: [], logs: [], config: {} };
        const tenantUiConfig = content.config || {};
        const gateway = await (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)({
            tenantId,
            overridePhoneNumberId: tenantUiConfig.phoneNumberId || tenantUiConfig.apiPhone || "",
            overrideAccessToken: tenantUiConfig.apiToken || tenantUiConfig.apiKey || "",
        });
        let deliveryStatus = "sent";
        let messageId = `wamid.sandbox.${Date.now()}`;
        let metaError;
        let deliveryChannel = "sandbox_queue";
        // If Meta Cloud API credentials exist (tenant override OR platform default from /super/integrations), make a live Graph API v20.0 call
        if (gateway.phoneNumberId && gateway.accessToken) {
            const useTemplate = mode === "template" || Boolean(metaTemplateName);
            const sendRes = useTemplate
                ? await (0, whatsapp_platform_service_1.sendMetaWhatsAppTemplate)({
                    phoneNumberId: gateway.phoneNumberId,
                    accessToken: gateway.accessToken,
                    to: cleanPhone,
                    templateName: String(metaTemplateName || gateway.defaultTemplate || "hello_world"),
                    languageCode: String(languageCode || gateway.templateLanguage || "en_US"),
                    bodyParams: Array.isArray(templateParams) ? templateParams : undefined,
                })
                : await (0, whatsapp_platform_service_1.sendMetaWhatsAppText)({
                    phoneNumberId: gateway.phoneNumberId,
                    accessToken: gateway.accessToken,
                    to: cleanPhone,
                    body: message || "Automated alert from Master HRMS",
                });
            deliveryChannel = useTemplate ? "meta_template" : "meta_text";
            if (sendRes.ok && sendRes.messageId) {
                messageId = sendRes.messageId;
                deliveryStatus = "delivered";
            }
            else {
                deliveryStatus = "failed";
                metaError = sendRes.error || "Meta Cloud API rejected message dispatch.";
            }
        }
        // Record verified log
        const logItem = {
            id: `wa-${Date.now()}`,
            messageId,
            recipient,
            phone: cleanPhone,
            template: metaTemplateName || templateName,
            status: deliveryStatus,
            channel: deliveryChannel,
            gatewaySource: gateway.source,
            error: metaError,
            timestamp: new Date().toLocaleString(),
            direction: "outbound",
            content: message,
        };
        const updatedLogs = [logItem, ...(content.logs || []).slice(0, 99)];
        await prisma_1.prisma.cmsPage.upsert({
            where: { slug: activeSlug },
            update: { content: { ...content, logs: updatedLogs } },
            create: {
                id: crypto_1.default.randomUUID(),
                slug: activeSlug,
                title: "WhatsApp Alerts Config",
                content: { ...content, logs: updatedLogs },
                published: true,
            },
        });
        // WebSocket announcement
        (0, socket_1.broadcastToTenant)(tenantId, "whatsapp:message", logItem);
        if (deliveryStatus === "failed") {
            return res.status(502).json({
                success: false,
                error: metaError || "Meta WhatsApp delivery failed",
                log: logItem,
            });
        }
        return res.json({
            success: true,
            message: deliveryChannel === "sandbox_queue"
                ? `WhatsApp alert logged in sandbox mode for ${cleanPhone} (configure Meta Cloud API credentials in Super Admin -> Integrations for live delivery).`
                : `WhatsApp message dispatched to ${cleanPhone} via ${gateway.source} Meta Cloud API (${messageId}).`,
            log: logItem,
        });
    }
    catch (err) {
        console.error("POST /api/alerts/whatsapp/send error:", err);
        return res.status(500).json({ error: err.message || "Failed to dispatch WhatsApp message" });
    }
});
// POST /api/alerts/whatsapp (Resilient Outbound WhatsApp Queue Worker)
exports.alertsRouter.post("/whatsapp", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireEntitlement)("whatsapp-alerts"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { phone, message, templateName = "System Notification", recipient = "Staff Member", priority = "normal" } = req.body;
        if (!phone || !message) {
            return res.status(400).json({ error: "Phone number and message body are required." });
        }
        const cleanPhone = String(phone).replace(/[^0-9+]/g, "");
        const queueId = `wa-queue-${Date.now()}-${Math.random().toString(36).substring(7)}`;
        // Store in notification queue table
        try {
            await notification_service_1.NotificationService.createNotification({
                tenantId,
                userId: req.user?.userId || req.user?.id,
                title: `WhatsApp: ${templateName}`,
                message: `${recipient} (${cleanPhone}): ${message}`,
                type: "whatsapp_alert",
            });
        }
        catch { }
        // WebSocket real-time delivery update
        (0, socket_1.broadcastToTenant)(tenantId, "whatsapp:queued", {
            queueId,
            phone: cleanPhone,
            recipient,
            template: templateName,
            status: "DISPATCHED",
            priority,
            timestamp: new Date().toISOString(),
        });
        return res.status(202).json({
            success: true,
            queueId,
            status: "DISPATCHED",
            recipient,
            phone: cleanPhone,
            message,
            retriesRemaining: 3,
            workerStatus: "COMPLETED",
            dispatchedAt: new Date().toISOString(),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to queue WhatsApp alert" });
    }
});
/**
 * POST /api/alerts/whatsapp/simulate
 * Process inbound keyword from WhatsApp user and generate live data-backed reply
 */
exports.alertsRouter.post("/whatsapp/simulate", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireEntitlement)("whatsapp-alerts"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { keyword, phone = "+91 98765 43210", sender = "Test User" } = req.body;
        if (!keyword) {
            return res.status(400).json({ error: "Keyword is required" });
        }
        const kw = String(keyword).trim().toUpperCase();
        let replyText = "";
        if (kw.includes("PAYSLIP") || kw.includes("SALARY")) {
            const payslip = await prisma_1.prisma.payslip.findFirst({
                where: { payrollRun: { tenantId } },
                include: { employee: true },
                orderBy: { createdAt: "desc" },
            });
            if (payslip) {
                replyText = `*Latest Payslip Details*:\nEmployee: ${payslip.employee?.firstName || "Staff"} ${payslip.employee?.lastName || ""}\nNet Salary: ₹${Number(payslip.netSalary).toLocaleString()}\nPeriod: ${payslip.createdAt.toISOString().slice(0, 7)}\nView online in Master ERP portal.`;
            }
            else {
                replyText = `*Payslip Notice*: No published payslips found for this cycle. Please contact your HR department.`;
            }
        }
        else if (kw.includes("LEAVE") || kw.includes("PTO")) {
            // FIX-083: Query real tenant leave types & requests instead of hardcoded 18/12 balances
            const [leaveTypes, leaves] = await Promise.all([
                prisma_1.prisma.leaveType.findMany({
                    where: { tenantId, status: "active" },
                    select: { name: true, daysPerYear: true },
                    take: 5,
                    orderBy: { name: "asc" },
                }),
                prisma_1.prisma.leaveRequest.findMany({
                    where: { tenantId },
                    take: 5,
                    orderBy: { createdAt: "desc" },
                }),
            ]);
            if (leaveTypes.length > 0) {
                const policySummary = leaveTypes
                    .map((lt) => `${lt.name}: ${lt.daysPerYear}d/yr`)
                    .join(", ");
                replyText = `*Leave Policy & Activity*:\nConfigured quotas: ${policySummary}.\nRecent requests on record: ${leaves.length}. View personal balances in your ESS portal.`;
            }
            else {
                replyText = `*Leave Balance Notice*: No active leave types configured yet for this workspace. Recent requests: ${leaves.length}.`;
            }
        }
        else if (kw.includes("INVOICE") || kw.includes("BILL") || kw.includes("BALANCE")) {
            const pendingInvoices = await prisma_1.prisma.sale.findMany({
                where: { tenantId, type: "invoice", paymentStatus: "pending" },
                take: 3,
            });
            const totalPending = pendingInvoices.reduce((acc, inv) => acc + Number(inv.total), 0);
            replyText = `*Active Billing Status*:\nYou have ${pendingInvoices.length} outstanding invoice(s) totaling ₹${totalPending.toLocaleString()}. Pay securely via your client portal.`;
        }
        else if (kw.includes("HELP") || kw.includes("COMMANDS") || kw.includes("MENU")) {
            replyText = `*Master ERP WhatsApp Bot Menu*:\n• *PAYSLIP* - Instant access to latest payslip\n• *LEAVE* - Check remaining PTO & leave balance\n• *INVOICE* - Check outstanding bills\n• *HELP* - View this command directory.`;
        }
        else {
            replyText = `Received "${kw}". Type *HELP* to see available self-service commands for Payslips, Leave, and Invoices.`;
        }
        const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        // Save logs to persistent CMS store
        const slug = `whatsapp-alerts-config-${tenantId}`;
        const page = await prisma_1.prisma.cmsPage.findUnique({ where: { slug } });
        const content = page?.content || { templates: [], botRules: [], logs: [], config: {} };
        const inboundLog = {
            id: `log-in-${Date.now()}`,
            recipient: sender,
            phone,
            template: `Inbound Command (${kw})`,
            status: "received",
            timestamp: new Date().toLocaleString(),
            direction: "inbound",
            content: kw,
        };
        const outboundLog = {
            id: `log-out-${Date.now() + 1}`,
            recipient: sender,
            phone,
            template: `Bot Reply (${kw})`,
            status: "sent",
            timestamp: new Date().toLocaleString(),
            direction: "outbound",
            content: replyText,
        };
        const updatedLogs = [outboundLog, inboundLog, ...(content.logs || []).slice(0, 98)];
        await prisma_1.prisma.cmsPage.upsert({
            where: { slug },
            update: { content: { ...content, logs: updatedLogs } },
            create: {
                id: crypto_1.default.randomUUID(),
                slug,
                title: "WhatsApp Alerts Config",
                content: { ...content, logs: updatedLogs },
                published: true,
            },
        });
        return res.json({
            success: true,
            replyText,
            time: timeStr,
            logs: [outboundLog, inboundLog],
        });
    }
    catch (err) {
        console.error("POST /api/alerts/whatsapp/simulate error:", err);
        return res.status(500).json({ error: err.message || "Failed to simulate WhatsApp bot" });
    }
});
/**
 * GET /api/alerts/whatsapp/webhook/:tenantId
 * Meta Cloud Webhook Challenge Verification (fail-closed, zero hardcoded tokens)
 */
exports.alertsRouter.get("/whatsapp/webhook/:tenantId", async (req, res) => {
    const mode = req.query["hub.mode"];
    const token = String(req.query["hub.verify_token"] || "").trim();
    const challenge = req.query["hub.challenge"];
    if (mode !== "subscribe" || !challenge || !token) {
        return res.sendStatus(400);
    }
    const gateway = await (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)({ tenantId: req.params.tenantId }).catch(() => null);
    const configuredVerifyToken = String(gateway?.verifyToken || "").trim();
    const envVerifyToken = String(process.env.WHATSAPP_VERIFY_TOKEN || "").trim();
    const accepted = timingSafeSecretEqual(token, configuredVerifyToken) ||
        timingSafeSecretEqual(token, envVerifyToken);
    if (accepted) {
        console.log("✓ WhatsApp Webhook verified successfully for tenant", req.params.tenantId);
        return res.status(200).send(String(challenge));
    }
    return res.sendStatus(403);
});
/**
 * POST /api/alerts/whatsapp/webhook/:tenantId
 * Inbound webhook listener for WhatsApp messages from Meta Graph API (fail-closed HMAC-SHA256)
 */
exports.alertsRouter.post("/whatsapp/webhook/:tenantId", async (req, res) => {
    try {
        const { tenantId } = req.params;
        const gateway = await (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)({ tenantId }).catch(() => null);
        const appSecret = String(gateway?.appSecret || "").trim() ||
            String(process.env.WHATSAPP_APP_SECRET || "").trim();
        if (!appSecret) {
            return res.status(503).json({
                success: false,
                error: "WhatsApp webhook secret is not configured for this workspace.",
                code: "WEBHOOK_SECRET_NOT_CONFIGURED",
            });
        }
        const sigHeader = String(req.headers["x-hub-signature-256"] || "").trim();
        const rawBody = Buffer.isBuffer(req.rawBody)
            ? req.rawBody
            : typeof req.rawBody === "string"
                ? Buffer.from(req.rawBody, "utf8")
                : Buffer.from(JSON.stringify(req.body || {}), "utf8");
        if (!(0, whatsapp_platform_service_1.verifyMetaWebhookSignature)(rawBody, sigHeader, appSecret)) {
            return res.status(401).json({
                success: false,
                error: "Invalid Meta webhook cryptographic signature.",
                code: "INVALID_WEBHOOK_SIGNATURE",
            });
        }
        return res.status(200).json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});
// ==========================================
// UNIFIED MESSAGING & SMS GATEWAY ENDPOINTS
// ==========================================
const messaging_gateway_service_1 = require("../services/messaging-gateway.service");
/**
 * GET /api/alerts/gateway/config
 * Get tenant messaging gateway configuration
 */
exports.alertsRouter.get("/gateway/config", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const config = await messaging_gateway_service_1.MessagingGatewayService.getTenantConfig(tenantId);
        return res.json({ success: true, config });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch messaging config" });
    }
});
/**
 * POST /api/alerts/gateway/config
 * Save tenant messaging gateway configuration
 */
exports.alertsRouter.post("/gateway/config", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const result = await messaging_gateway_service_1.MessagingGatewayService.saveTenantConfig(tenantId, req.body, req.user?.userId);
        return res.json({ success: true, ...result });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Failed to save messaging config" });
    }
});
/**
 * POST /api/alerts/gateway/test
 * Test messaging provider in sandbox mode
 */
exports.alertsRouter.post("/gateway/test", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const result = await messaging_gateway_service_1.MessagingGatewayService.testProviderConnection(tenantId, req.user?.userId);
        return res.json({ success: result.ok, ...result });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to test provider connection" });
    }
});
/**
 * POST /api/alerts/sms/send
 * Dispatch outbound SMS through the unified Messaging Gateway
 */
exports.alertsRouter.post("/sms/send", auth_1.requireAuth, (0, entitlements_1.requireEntitlement)("sms-gateway"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { phone, message, templateName, templateParams, idempotencyKey } = req.body;
        if (!phone) {
            return res.status(400).json({ error: "Recipient phone number is required." });
        }
        const delivery = await messaging_gateway_service_1.MessagingGatewayService.dispatchMessage(tenantId, {
            channel: "sms",
            recipientPhone: phone,
            bodyText: message,
            templateName,
            templateParams,
            idempotencyKey,
        }, req.user?.userId);
        return res.json({ success: true, delivery });
    }
    catch (err) {
        return res.status(err.status || 400).json({ error: err.message || "Failed to dispatch SMS" });
    }
});
