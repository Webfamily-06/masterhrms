import { Router, Response } from "express";
import { SmsGatewayService } from "./sms-gateway.service";
import { requireAuth, AuthRequest } from "../../middleware/auth";
import { resolveTenantContext as resolveTenantCtxMiddleware } from "../../middleware/tenant-context.middleware";
import { requireTenantAdmin } from "../../lib/super-audit";
import { requireEntitlement } from "../../middleware/entitlements";
import { requireWorkspaceAdminRoleGuard } from "../../middleware/domain-rbac.middleware";
import { matchesPermissionCode } from "../../lib/permission-matcher";
import {
  OmnichannelBrokerError,
  OmnichannelBrokerService,
  SsrfGuardError,
} from "../../services/omnichannel-broker.service";

export const smsGatewayRouter = Router();

const baseSmsDispatchGuard = requireWorkspaceAdminRoleGuard({
  allowedPermissions: [
    "communications.sms.send",
    "messaging.dispatch",
    "tenant.settings.manage",
    "communications.inbox.manage",
    "helpdesk.tickets.manage",
  ],
  deniedMessage: "Forbidden: Administrator or Messaging Operations privileges are required to dispatch or manage SMS, omnichannel, or inbox communications.",
});

const requireSmsDispatchAdmin = (req: AuthRequest, res: Response, next: Function) => {
  const denied = Array.isArray(req.user?.deniedPermissions) ? req.user!.deniedPermissions : [];
  if (
    denied.length > 0 &&
    (matchesPermissionCode("communications.sms.send", denied) ||
      matchesPermissionCode("messaging.dispatch", denied) ||
      matchesPermissionCode("communications.inbox.manage", denied))
  ) {
    return res.status(403).json({
      error: "Forbidden: Communications dispatch permission is explicitly denied for your account.",
      code: "RBAC_EXPLICIT_DENY",
    });
  }
  return baseSmsDispatchGuard(req as any, res, next as any);
};

smsGatewayRouter.use(requireAuth as any, resolveTenantCtxMiddleware as any, requireEntitlement("sms-gateway") as any);

function resolveTenantContext(req: AuthRequest): { tenantId?: string; userId?: string } {
  const tenantId = req.tenantId || req.user?.tenantId || undefined;
  const userId = req.user?.userId || req.user?.id || undefined;
  return { tenantId, userId };
}

function handleOmnichannelError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof SsrfGuardError) {
    return res.status(400).json({
      error: err.message,
      code: err.code,
    });
  }
  if (err instanceof OmnichannelBrokerError) {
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
smsGatewayRouter.get("/config", requireTenantAdmin as any, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

    const config = await SmsGatewayService.getConfig(tenantId);
    res.json({ config });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to fetch SMS configuration" });
  }
});

// 2. Update SMS configuration
smsGatewayRouter.put("/config", requireTenantAdmin as any, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const { provider, enabled, sandboxMode, senderId, apiKey, apiSecret, authKey, templateId, route, dltEntityId } = req.body;
    const effectiveApiKey = apiKey !== undefined ? apiKey : authKey;
    const updated = await SmsGatewayService.updateConfig(tenantId, userId, {
      provider,
      enabled,
      sandboxMode,
      senderId,
      apiKey: effectiveApiKey,
      apiSecret,
      ...(templateId !== undefined ? { templateId } : {}),
      ...(route !== undefined ? { route } : {}),
      ...(dltEntityId !== undefined ? { dltEntityId } : {}),
    } as any);

    res.json({ success: true, config: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update SMS configuration" });
  }
});

// 3. Test SMS provider connection
smsGatewayRouter.post("/test", requireTenantAdmin as any, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

    const result = await SmsGatewayService.testConnection(tenantId);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || "SMS connection test failed" });
  }
});

// 4. Send SMS (sandbox / simulated) & /test-send alias
const handleSendSms = async (req: AuthRequest, res: Response) => {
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

    const result = await SmsGatewayService.sendSms({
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
      messageId: (result as any).messageId || (result as any).externalId || `sms_${Date.now()}`,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to dispatch SMS" });
  }
};

smsGatewayRouter.post("/send", requireSmsDispatchAdmin as any, handleSendSms);
smsGatewayRouter.post("/test-send", requireSmsDispatchAdmin as any, handleSendSms);

// ═══════════════════════════════════════════════════════════════════════
// Phase 5 — Omnichannel Messaging Broker (21 Providers) & Unified Inbox
// ═══════════════════════════════════════════════════════════════════════

// 5. List all 21 omnichannel providers with tenant config state (strictly masked)
smsGatewayRouter.get("/omnichannel/providers", requireSmsDispatchAdmin as any, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = resolveTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

    const category =
      typeof req.query.category === "string" ? req.query.category : undefined;
    const enabledOnly =
      req.query.enabledOnly === "true" || req.query.enabled === "true";

    const providers = await OmnichannelBrokerService.listProviders(tenantId, {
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
  } catch (err: unknown) {
    return handleOmnichannelError(res, err, "Failed to list omnichannel providers");
  }
});

// 6. Save omnichannel provider config (Vault AES-256-GCM encryption + SSRF validation)
smsGatewayRouter.put(
  "/omnichannel/providers/:providerKey",
  requireTenantAdmin as any,
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId, userId } = resolveTenantContext(req);
      if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

      const provider = await OmnichannelBrokerService.saveProviderConfig(
        tenantId,
        req.params.providerKey,
        req.body || {},
        userId || "system"
      );

      res.json({
        success: true,
        provider,
      });
    } catch (err: unknown) {
      return handleOmnichannelError(res, err, "Failed to save omnichannel provider configuration");
    }
  }
);

// 7. Single omnichannel dispatch (E.164, template interpolation, idempotency, rate limit, failover)
smsGatewayRouter.post("/omnichannel/dispatch", requireSmsDispatchAdmin as any, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, userId } = resolveTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

    const delivery = await OmnichannelBrokerService.dispatchMessage(
      tenantId,
      req.body || {},
      userId || "system"
    );

    res.json({
      success: true,
      delivery,
      ...delivery,
    });
  } catch (err: unknown) {
    return handleOmnichannelError(res, err, "Failed to dispatch omnichannel message");
  }
});

// 8. Bulk omnichannel dispatch with recipient deduplication
smsGatewayRouter.post("/omnichannel/bulk-dispatch", requireSmsDispatchAdmin as any, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, userId } = resolveTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

    const result = await OmnichannelBrokerService.dispatchBulk(
      tenantId,
      req.body || {},
      userId || "system"
    );

    res.json({
      success: true,
      ...result,
    });
  } catch (err: unknown) {
    return handleOmnichannelError(res, err, "Failed to execute bulk omnichannel dispatch");
  }
});

// 9. List PII-masked delivery telemetry logs
smsGatewayRouter.get("/omnichannel/logs", requireSmsDispatchAdmin as any, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = resolveTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

    const limit =
      typeof req.query.limit === "string" && Number.isFinite(Number(req.query.limit))
        ? Number(req.query.limit)
        : undefined;
    const failedOver =
      req.query.failedOver === "true"
        ? true
        : req.query.failedOver === "false"
          ? false
          : undefined;

    const logs = await OmnichannelBrokerService.listDeliveryLogs(tenantId, {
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
  } catch (err: unknown) {
    return handleOmnichannelError(res, err, "Failed to fetch omnichannel delivery logs");
  }
});

// 10. Unified Omnichannel Inbox — list multi-channel conversations
smsGatewayRouter.get("/inbox/conversations", requireSmsDispatchAdmin as any, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = resolveTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

    const limit =
      typeof req.query.limit === "string" && Number.isFinite(Number(req.query.limit))
        ? Number(req.query.limit)
        : undefined;

    const conversations = await OmnichannelBrokerService.listConversations(tenantId, {
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      channel: typeof req.query.channel === "string" ? req.query.channel : undefined,
      providerKey: typeof req.query.providerKey === "string" ? req.query.providerKey : undefined,
      assignedAgentId:
        typeof req.query.assignedAgentId === "string" ? req.query.assignedAgentId : undefined,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      limit,
    });

    res.json({
      conversations,
      total: conversations.length,
    });
  } catch (err: unknown) {
    return handleOmnichannelError(res, err, "Failed to list inbox conversations");
  }
});

// 11. Unified Omnichannel Inbox — ingest sanitized inbound message
smsGatewayRouter.post("/inbox/inbound", requireSmsDispatchAdmin as any, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = resolveTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

    const result = await OmnichannelBrokerService.ingestInboundMessage(
      tenantId,
      req.body || {}
    );

    res.status(result.created ? 201 : 200).json({
      success: true,
      ...result,
    });
  } catch (err: unknown) {
    return handleOmnichannelError(res, err, "Failed to ingest inbound message");
  }
});

// 12. Unified Omnichannel Inbox — send sanitized agent reply over channel/provider
smsGatewayRouter.post(
  "/inbox/conversations/:id/reply",
  requireSmsDispatchAdmin as any,
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId, userId } = resolveTenantContext(req);
      if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

      const bodyText = req.body?.body ?? req.body?.message ?? "";
      // Strictly derive agent identity from verified req.user (never allow req.body spoofing)
      const agentId = userId || req.user?.userId || req.user?.id || "agent";
      const agentName =
        req.user?.profile?.fullName ||
        (req.user as any)?.name ||
        req.user?.email ||
        "Support Agent";

      const result = await OmnichannelBrokerService.replyToConversation(
        tenantId,
        req.params.id,
        {
          agentId,
          agentName,
          body: bodyText,
          fallbackProviderKey: req.body?.fallbackProviderKey,
          simulatePrimaryFailure: Boolean(req.body?.simulatePrimaryFailure),
        }
      );

      res.json({
        success: true,
        ...result,
      });
    } catch (err: unknown) {
      return handleOmnichannelError(res, err, "Failed to send conversation reply");
    }
  }
);

// 13. Unified Omnichannel Inbox — assign agent and/or update status
smsGatewayRouter.patch("/inbox/conversations/:id", requireSmsDispatchAdmin as any, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, userId } = resolveTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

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
      conversation = await OmnichannelBrokerService.assignConversation(
        tenantId,
        req.params.id,
        {
          agentId: String(assignedAgentId),
          agentName: assignedAgentName ? String(assignedAgentName) : undefined,
          actor: userId || "system",
        }
      );
    }

    if (status !== undefined) {
      conversation = await OmnichannelBrokerService.updateConversationStatus(
        tenantId,
        req.params.id,
        {
          status: String(status),
          actor: userId || "system",
        }
      );
    }

    res.json({
      success: true,
      conversation,
    });
  } catch (err: unknown) {
    return handleOmnichannelError(res, err, "Failed to update conversation");
  }
});

// 14. Unified Omnichannel Inbox — escalate conversation to Helpdesk Ticket reference
smsGatewayRouter.post(
  "/inbox/conversations/:id/escalate",
  requireSmsDispatchAdmin as any,
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId, userId } = resolveTenantContext(req);
      if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

      // Strictly derive actor from authenticated req.user (never req.body.actor)
      const verifiedActor = userId || req.user?.userId || req.user?.id || "system";

      const result = await OmnichannelBrokerService.escalateConversationToTicket(
        tenantId,
        req.params.id,
        {
          priority: req.body?.priority || "high",
          summary: req.body?.summary || req.body?.reason || "",
          actor: verifiedActor,
        }
      );

      res.json({
        success: true,
        ...result,
      });
    } catch (err: unknown) {
      return handleOmnichannelError(res, err, "Failed to escalate conversation");
    }
  }
);
