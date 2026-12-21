import { Router } from "express";
import { AiAssistantService, PLATFORM_LANGUAGES } from "../services/ai-assistant.service";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { requireWorkspaceAdminRoleGuard } from "../middleware/domain-rbac.middleware";
import { resolveTenantId } from "../lib/tenant";

const router = Router();
const requireAiConfigAdmin = requireWorkspaceAdminRoleGuard({
  allowedPermissions: ["ai.settings.manage", "tenant.settings.manage"],
  deniedMessage: "Forbidden: Workspace Administrator privileges are required to view or modify AI provider configuration.",
});

// Apply auth, tenant context, and add-on entitlement middlewares
router.use(requireAuth);
router.use(resolveTenantContext as any);
router.use(requireAddon("ai-assistant"));

/**
 * GET /settings - Retrieve provider config (Admin-only, masks secret keys)
 */
router.get("/settings", requireAiConfigAdmin as any, async (req: any, res) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const config = await AiAssistantService.getProviderConfig(tenantId);
    res.json(config);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /settings - Update provider config (Admin-only)
 */
router.put("/settings", requireAiConfigAdmin as any, async (req: any, res) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const config = await AiAssistantService.updateProviderConfig(tenantId, req.body);
    res.json(config);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * POST /settings/test - Test provider connection (Admin-only)
 */
router.post("/settings/test", requireAiConfigAdmin as any, async (req: any, res) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const result = await AiAssistantService.testConnection(tenantId, req.body?.apiKey);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * GET /providers - Get supported adapters
 */
router.get("/providers", (_req, res) => {
  res.json(AiAssistantService.getProviders());
});

/**
 * GET /models - Get models
 */
router.get("/models", async (req, res) => {
  try {
    const provider = req.query.provider as string | undefined;
    const models = await AiAssistantService.getModels(provider);
    res.json(models);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /languages - Platform language registry
 */
router.get("/languages", (_req, res) => {
  res.json(PLATFORM_LANGUAGES);
});

/**
 * GET /fields - Get field rules for installed modules
 */
router.get("/fields", async (req: any, res) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const fields = await AiAssistantService.getFieldRules(tenantId);
    res.json(fields);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /fields/:id - Update field rule toggle
 */
router.put("/fields/:id", requireAiConfigAdmin as any, async (req: any, res) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { isEnabled } = req.body;
    const updated = await AiAssistantService.updateFieldRule(tenantId, req.params.id, Boolean(isEnabled));
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * POST /generate - Generate content
 */
router.post("/generate", async (req: any, res) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const userId = req.user?.id || "user-unknown";
    const result = await AiAssistantService.generate(tenantId, userId, req.body);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * GET /history - Get generation logs
 */
router.get("/history", async (req: any, res) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const history = await AiAssistantService.getHistory(tenantId);
    res.json(history);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /history/:id - Get generation log detail
 */
router.get("/history/:id", async (req: any, res) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const detail = await AiAssistantService.getHistoryDetail(tenantId, req.params.id);
    if (!detail) {
      return res.status(404).json({ error: "Generation record not found" });
    }
    res.json(detail);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /usage - Get usage metrics
 */
router.get("/usage", async (req: any, res) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const analytics = await AiAssistantService.getUsageAnalytics(tenantId, from, to);
    res.json(analytics);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
