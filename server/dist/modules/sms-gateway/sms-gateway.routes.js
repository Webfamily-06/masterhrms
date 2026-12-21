"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.smsGatewayRouter = void 0;
const express_1 = require("express");
const sms_gateway_service_1 = require("./sms-gateway.service");
const auth_1 = require("../../middleware/auth");
const tenant_context_middleware_1 = require("../../middleware/tenant-context.middleware");
const super_audit_1 = require("../../lib/super-audit");
const entitlements_1 = require("../../middleware/entitlements");
const domain_rbac_middleware_1 = require("../../middleware/domain-rbac.middleware");
const omnichannel_broker_service_1 = require("../../services/omnichannel-broker.service");
exports.smsGatewayRouter = (0, express_1.Router)();
const requireSmsDispatchAdmin = (0, domain_rbac_middleware_1.requireWorkspaceAdminRoleGuard)({
    allowedPermissions: ["communications.sms.send", "messaging.dispatch", "tenant.settings.manage"],
    deniedMessage: "Forbidden: Administrator or Messaging Operations privileges are required to dispatch SMS or omnichannel messages.",
});
exports.smsGatewayRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireEntitlement)("sms-gateway"));
function resolveTenantContext(req) {
    const tenantId = req.tenantId || req.user?.tenantId || undefined;
    const userId = req.user?.userId || req.user?.id || undefined;
    return { tenantId, userId };
}
function handleOmnichannelError(res, err, fallbackMessage) {
    if (err instanceof omnichannel_broker_service_1.SsrfGuardError) {
        return res.status(400).json({
            error: err.message,
            code: err.code,
        });
    }
    if (err instanceof omnichannel_broker_service_1.OmnichannelBrokerError) {
        return res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
            ...(err.details ? { details: err.details } : {}),
        });
    }
    const message = err instanceof Error ? err.message : fallbackMessage;
    return res.status(400).json({ error: message || fallbackMessage });
}
// 1. Get SMS configuration (credentials masked)
exports.smsGatewayRouter.get("/config", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const config = await sms_gateway_service_1.SmsGatewayService.getConfig(tenantId);
        res.json({ config });
    }
    catch (err) {
        res.status(500).json({ error: err.message || "Failed to fetch SMS configuration" });
    }
});
// 2. Update SMS configuration
exports.smsGatewayRouter.put("/config", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const { provider, enabled, sandboxMode, senderId, apiKey, apiSecret, authKey, templateId, route, dltEntityId } = req.body;
        const effectiveApiKey = apiKey !== undefined ? apiKey : authKey;
        const updated = await sms_gateway_service_1.SmsGatewayService.updateConfig(tenantId, userId, {
            provider,
            enabled,
            sandboxMode,
            senderId,
            apiKey: effectiveApiKey,
            apiSecret,
            ...(templateId !== undefined ? { templateId } : {}),
            ...(route !== undefined ? { route } : {}),
            ...(dltEntityId !== undefined ? { dltEntityId } : {}),
        });
        res.json({ success: true, config: updated });
    }
    catch (err) {
        res.status(400).json({ error: err.message || "Failed to update SMS configuration" });
    }
});
// 3. Test SMS provider connection
exports.smsGatewayRouter.post("/test", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const result = await sms_gateway_service_1.SmsGatewayService.testConnection(tenantId);
        res.json(result);
    }
    catch (err) {
        res.status(400).json({ error: err.message || "SMS connection test failed" });
    }
});
// 4. Send SMS (sandbox / simulated) & /test-send alias
const handleSendSms = async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const recipientPhone = req.body.recipientPhone || req.body.recipient;
        const messageText = req.body.messageText || req.body.message;
        const senderId = req.body.senderId;
        const idempotencyKey = req.body.idempotencyKey;
        if (!recipientPhone || !messageText) {
            return res.status(400).json({ error: "Recipient phone and message text are required" });
        }
        const result = await sms_gateway_service_1.SmsGatewayService.sendSms({
            tenantId,
            recipientPhone,
            messageText,
            senderId,
            idempotencyKey,
            actorId: userId,
        });
        res.json({
            success: true,
            result,
            messageId: result.messageId || result.externalId || `sms_${Date.now()}`,
        });
    }
    catch (err) {
        res.status(400).json({ error: err.message || "Failed to dispatch SMS" });
    }
};
exports.smsGatewayRouter.post("/send", requireSmsDispatchAdmin, handleSendSms);
exports.smsGatewayRouter.post("/test-send", requireSmsDispatchAdmin, handleSendSms);
// ═══════════════════════════════════════════════════════════════════════
// Phase 5 — Omnichannel Messaging Broker (21 Providers) & Unified Inbox
// ═══════════════════════════════════════════════════════════════════════
// 5. List all 21 omnichannel providers with tenant config state (strictly masked)
exports.smsGatewayRouter.get("/omnichannel/providers", async (req, res) => {
    try {
        const { tenantId } = resolveTenantContext(req);
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const category = typeof req.query.category === "string" ? req.query.category : undefined;
        const enabledOnly = req.query.enabledOnly === "true" || req.query.enabled === "true";
        const providers = await omnichannel_broker_service_1.OmnichannelBrokerService.listProviders(tenantId, {
            category,
            enabledOnly,
        });
        const counts = {
            sms: providers.filter((p) => p.category === "sms").length,
            chat_social: providers.filter((p) => p.category === "chat_social").length,
            helpdesk_email: providers.filter((p) => p.category === "helpdesk_email").length,
        };
        res.json({
            providers,
            total: providers.length,
            counts,
        });
    }
    catch (err) {
        return handleOmnichannelError(res, err, "Failed to list omnichannel providers");
    }
});
// 6. Save omnichannel provider config (Vault AES-256-GCM encryption + SSRF validation)
exports.smsGatewayRouter.put("/omnichannel/providers/:providerKey", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const { tenantId, userId } = resolveTenantContext(req);
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const provider = await omnichannel_broker_service_1.OmnichannelBrokerService.saveProviderConfig(tenantId, req.params.providerKey, req.body || {}, userId || "system");
        res.json({
            success: true,
            provider,
        });
    }
    catch (err) {
        return handleOmnichannelError(res, err, "Failed to save omnichannel provider configuration");
    }
});
// 7. Single omnichannel dispatch (E.164, template interpolation, idempotency, rate limit, failover)
exports.smsGatewayRouter.post("/omnichannel/dispatch", requireSmsDispatchAdmin, async (req, res) => {
    try {
        const { tenantId, userId } = resolveTenantContext(req);
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const delivery = await omnichannel_broker_service_1.OmnichannelBrokerService.dispatchMessage(tenantId, req.body || {}, userId || "system");
        res.json({
            success: true,
            delivery,
            ...delivery,
        });
    }
    catch (err) {
        return handleOmnichannelError(res, err, "Failed to dispatch omnichannel message");
    }
});
// 8. Bulk omnichannel dispatch with recipient deduplication
exports.smsGatewayRouter.post("/omnichannel/bulk-dispatch", requireSmsDispatchAdmin, async (req, res) => {
    try {
        const { tenantId, userId } = resolveTenantContext(req);
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const result = await omnichannel_broker_service_1.OmnichannelBrokerService.dispatchBulk(tenantId, req.body || {}, userId || "system");
        res.json({
            success: true,
            ...result,
        });
    }
    catch (err) {
        return handleOmnichannelError(res, err, "Failed to execute bulk omnichannel dispatch");
    }
});
// 9. List PII-masked delivery telemetry logs
exports.smsGatewayRouter.get("/omnichannel/logs", async (req, res) => {
    try {
        const { tenantId } = resolveTenantContext(req);
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const limit = typeof req.query.limit === "string" && Number.isFinite(Number(req.query.limit))
            ? Number(req.query.limit)
            : undefined;
        const failedOver = req.query.failedOver === "true"
            ? true
            : req.query.failedOver === "false"
                ? false
                : undefined;
        const logs = await omnichannel_broker_service_1.OmnichannelBrokerService.listDeliveryLogs(tenantId, {
            channel: typeof req.query.channel === "string" ? req.query.channel : undefined,
            providerKey: typeof req.query.providerKey === "string" ? req.query.providerKey : undefined,
            status: typeof req.query.status === "string" ? req.query.status : undefined,
            batchId: typeof req.query.batchId === "string" ? req.query.batchId : undefined,
            failedOver,
            limit,
        });
        res.json({
            logs,
            total: logs.length,
        });
    }
    catch (err) {
        return handleOmnichannelError(res, err, "Failed to fetch omnichannel delivery logs");
    }
});
// 10. Unified Omnichannel Inbox — list multi-channel conversations
exports.smsGatewayRouter.get("/inbox/conversations", async (req, res) => {
    try {
        const { tenantId } = resolveTenantContext(req);
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const limit = typeof req.query.limit === "string" && Number.isFinite(Number(req.query.limit))
            ? Number(req.query.limit)
            : undefined;
        const conversations = await omnichannel_broker_service_1.OmnichannelBrokerService.listConversations(tenantId, {
            status: typeof req.query.status === "string" ? req.query.status : undefined,
            channel: typeof req.query.channel === "string" ? req.query.channel : undefined,
            providerKey: typeof req.query.providerKey === "string" ? req.query.providerKey : undefined,
            assignedAgentId: typeof req.query.assignedAgentId === "string" ? req.query.assignedAgentId : undefined,
            search: typeof req.query.search === "string" ? req.query.search : undefined,
            limit,
        });
        res.json({
            conversations,
            total: conversations.length,
        });
    }
    catch (err) {
        return handleOmnichannelError(res, err, "Failed to list inbox conversations");
    }
});
// 11. Unified Omnichannel Inbox — ingest sanitized inbound message
exports.smsGatewayRouter.post("/inbox/inbound", async (req, res) => {
    try {
        const { tenantId } = resolveTenantContext(req);
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const result = await omnichannel_broker_service_1.OmnichannelBrokerService.ingestInboundMessage(tenantId, req.body || {});
        res.status(result.created ? 201 : 200).json({
            success: true,
            ...result,
        });
    }
    catch (err) {
        return handleOmnichannelError(res, err, "Failed to ingest inbound message");
    }
});
// 12. Unified Omnichannel Inbox — send sanitized agent reply over channel/provider
exports.smsGatewayRouter.post("/inbox/conversations/:id/reply", async (req, res) => {
    try {
        const { tenantId, userId } = resolveTenantContext(req);
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const bodyText = req.body?.body ?? req.body?.message ?? "";
        const agentId = req.body?.agentId || userId || "agent";
        const agentName = req.body?.agentName ||
            req.user?.profile?.fullName ||
            req.user?.email ||
            "Support Agent";
        const result = await omnichannel_broker_service_1.OmnichannelBrokerService.replyToConversation(tenantId, req.params.id, {
            agentId,
            agentName,
            body: bodyText,
            fallbackProviderKey: req.body?.fallbackProviderKey,
            simulatePrimaryFailure: Boolean(req.body?.simulatePrimaryFailure),
        });
        res.json({
            success: true,
            ...result,
        });
    }
    catch (err) {
        return handleOmnichannelError(res, err, "Failed to send conversation reply");
    }
});
// 13. Unified Omnichannel Inbox — assign agent and/or update status
exports.smsGatewayRouter.patch("/inbox/conversations/:id", async (req, res) => {
    try {
        const { tenantId, userId } = resolveTenantContext(req);
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const assignedAgentId = req.body?.assignedAgentId ?? req.body?.agentId;
        const assignedAgentName = req.body?.assignedAgentName ?? req.body?.agentName;
        const status = req.body?.status;
        if (assignedAgentId === undefined && status === undefined) {
            return res.status(400).json({
                error: "Provide assignedAgentId/agentId and/or status to update conversation.",
            });
        }
        let conversation = null;
        if (assignedAgentId !== undefined) {
            conversation = await omnichannel_broker_service_1.OmnichannelBrokerService.assignConversation(tenantId, req.params.id, {
                agentId: String(assignedAgentId),
                agentName: assignedAgentName ? String(assignedAgentName) : undefined,
                actor: userId || "system",
            });
        }
        if (status !== undefined) {
            conversation = await omnichannel_broker_service_1.OmnichannelBrokerService.updateConversationStatus(tenantId, req.params.id, {
                status: String(status),
                actor: userId || "system",
            });
        }
        res.json({
            success: true,
            conversation,
        });
    }
    catch (err) {
        return handleOmnichannelError(res, err, "Failed to update conversation");
    }
});
// 14. Unified Omnichannel Inbox — escalate conversation to Helpdesk Ticket reference
exports.smsGatewayRouter.post("/inbox/conversations/:id/escalate", async (req, res) => {
    try {
        const { tenantId, userId } = resolveTenantContext(req);
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const result = await omnichannel_broker_service_1.OmnichannelBrokerService.escalateConversationToTicket(tenantId, req.params.id, {
            priority: req.body?.priority || "high",
            summary: req.body?.summary || req.body?.reason || "",
            actor: req.body?.actor || userId || "system",
        });
        res.json({
            success: true,
            ...result,
        });
    }
    catch (err) {
        return handleOmnichannelError(res, err, "Failed to escalate conversation");
    }
});
