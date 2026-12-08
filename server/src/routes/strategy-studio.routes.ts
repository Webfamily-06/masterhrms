import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { resolveTenantId } from "../lib/tenant";
import { checkTenantEntitlement } from "../middleware/entitlements";
import {
  StrategyStudioService,
  StrategyStudioError,
  StrategyMatrixType,
} from "../services/strategy-studio.service";
import { AiGatewayError } from "../services/ai-gateway.service";

export const strategyStudioRouter = Router();

strategyStudioRouter.use(requireAuth, resolveTenantContext);

const STRATEGY_SUITE_SLUGS = [
  "planning",
  "executive-strategy-studio",
  "strategy-studio",
  "swot",
  "pestel",
] as const;

function sendRouteError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof StrategyStudioError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
  }
  if (err instanceof AiGatewayError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
  }
  const anyErr = err as any;
  const status = typeof anyErr?.statusCode === "number"
    ? anyErr.statusCode
    : typeof anyErr?.status === "number"
      ? anyErr.status
      : 500;
  return res.status(status).json({
    error: anyErr?.message || fallbackMessage,
    ...(anyErr?.code ? { code: anyErr.code } : {}),
  });
}

// Enforce unified Planning & Executive Strategy Studio entitlement across all routes
strategyStudioRouter.use(async (req: AuthRequest, res: Response, next) => {
  const tenantId = resolveTenantId(req, res);
  if (!tenantId) return;

  const isSuper = req.user?.roles?.includes("super_admin") || false;
  const checks = await Promise.all(
    STRATEGY_SUITE_SLUGS.map((slug) => checkTenantEntitlement(tenantId, slug, isSuper))
  );
  const entitled = checks.some((c) => c.entitled);
  if (!entitled) {
    const primaryCheck = checks[0];
    return res.status(403).json({
      error:
        "Executive Strategy Studio (Planning & Strategy Engine) is required and is currently not active or expired on this workspace.",
      code: "DEPENDENCY_UNAVAILABLE",
      requiredAddon: "planning",
      status: primaryCheck?.status,
    });
  }
  next();
});

/**
 * GET /api/strategy-studio/frameworks
 * Return all 8 unified strategic frameworks consolidating WorkDo's 9 Planning SKUs
 */
strategyStudioRouter.get("/frameworks", (_req: AuthRequest, res: Response) => {
  const frameworks = StrategyStudioService.getAllFrameworks();
  return res.json({
    success: true,
    frameworks,
    count: frameworks.length,
  });
});

/**
 * GET /api/strategy-studio/telemetry-snapshot
 * Aggregate live Master HRMS workforce, department, OKR, and revenue-vs-payroll context (zero PII)
 */
strategyStudioRouter.get("/telemetry-snapshot", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const telemetry = await StrategyStudioService.getLiveHrmsTelemetrySnapshot(tenantId);
    return res.json({ success: true, telemetry });
  } catch (err) {
    return sendRouteError(res, err, "Failed to compute live HRMS telemetry snapshot.");
  }
});

/**
 * GET /api/strategy-studio/templates/:type
 * Get complete framework template schema (supports aliases such as `pest` -> `pestel`, `bmc` -> `business-model-canvas`)
 */
strategyStudioRouter.get("/templates/:type", (req: AuthRequest, res: Response) => {
  try {
    const type = req.params.type as StrategyMatrixType;
    const template = StrategyStudioService.getTemplate(type);
    return res.json({ success: true, template });
  } catch (err) {
    return sendRouteError(res, err, "Failed to resolve strategy template.");
  }
});

/**
 * GET /api/strategy-studio/documents
 * List durable strategy documents for tenant (optionally filtered by framework type)
 */
strategyStudioRouter.get("/documents", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const rawType = typeof req.query.type === "string" && req.query.type.trim() ? req.query.type.trim() : undefined;
    const docs = await StrategyStudioService.listDocuments(tenantId, rawType);
    return res.json({ success: true, documents: docs });
  } catch (err) {
    return sendRouteError(res, err, "Failed to list strategy documents.");
  }
});

/**
 * GET /api/strategy-studio/documents/:id
 * Fetch a single strategy document scoped to the active tenant
 */
strategyStudioRouter.get("/documents/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const doc = await StrategyStudioService.getDocument(tenantId, req.params.id);
    if (!doc) {
      return res.status(404).json({ error: "Strategy document not found.", code: "DOCUMENT_NOT_FOUND" });
    }
    return res.json({ success: true, document: doc });
  } catch (err) {
    return sendRouteError(res, err, "Failed to retrieve strategy document.");
  }
});

/**
 * POST /api/strategy-studio/documents
 * Create and durably persist a new strategy canvas from one of the 8 unified templates
 */
strategyStudioRouter.post("/documents", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { matrixType = "swot", title = "Untitled Strategy Canvas", description, initialItems } = req.body || {};

    const doc = await StrategyStudioService.createDocument(
      tenantId,
      { matrixType, title, description, initialItems },
      req.user?.userId
    );

    return res.status(201).json({ success: true, document: doc });
  } catch (err) {
    return sendRouteError(res, err, "Failed to create strategy document.");
  }
});

/**
 * DELETE /api/strategy-studio/documents/:id
 * Delete a strategy document scoped to the active tenant
 */
strategyStudioRouter.delete("/documents/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const result = await StrategyStudioService.deleteDocument(tenantId, req.params.id, req.user?.userId);
    return res.json({ success: true, ...result });
  } catch (err) {
    return sendRouteError(res, err, "Failed to delete strategy document.");
  }
});

/**
 * POST /api/strategy-studio/documents/:id/items
 * Add an analytical item to a framework section
 */
strategyStudioRouter.post("/documents/:id/items", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { category, text, impactScore, tags } = req.body || {};
    if (!category || !text) {
      return res.status(400).json({ error: "Category and text are required.", code: "INVALID_ITEM" });
    }

    const doc = await StrategyStudioService.addItem(
      tenantId,
      req.params.id,
      category,
      { text, impactScore, tags },
      req.user?.userId
    );

    return res.json({ success: true, document: doc });
  } catch (err) {
    return sendRouteError(res, err, "Failed to add strategy item.");
  }
});

/**
 * PATCH /api/strategy-studio/documents/:id/items/:itemId
 * Update an item's text, impact score, category, or tags
 */
strategyStudioRouter.patch("/documents/:id/items/:itemId", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { text, impactScore, category, tags } = req.body || {};
    const doc = await StrategyStudioService.updateItem(
      tenantId,
      req.params.id,
      req.params.itemId,
      { text, impactScore, category, tags },
      req.user?.userId
    );

    return res.json({ success: true, document: doc });
  } catch (err) {
    return sendRouteError(res, err, "Failed to update strategy item.");
  }
});

/**
 * DELETE /api/strategy-studio/documents/:id/items/:itemId
 * Remove an item from a strategy document
 */
strategyStudioRouter.delete("/documents/:id/items/:itemId", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const doc = await StrategyStudioService.deleteItem(
      tenantId,
      req.params.id,
      req.params.itemId,
      req.user?.userId
    );

    return res.json({ success: true, document: doc });
  } catch (err) {
    return sendRouteError(res, err, "Failed to delete strategy item.");
  }
});

/**
 * POST /api/strategy-studio/documents/:id/ai-draft
 * Generate PII-redacted, telemetry-grounded strategic draft items via TenantAiGatewayService
 */
strategyStudioRouter.post("/documents/:id/ai-draft", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { promptContext, appendToDocument } = req.body || {};
    const result = await StrategyStudioService.generateAiDraftItems(tenantId, req.params.id, {
      promptContext: typeof promptContext === "string" ? promptContext : undefined,
      appendToDocument: appendToDocument !== false,
      actorId: req.user?.userId,
    });

    return res.json({ success: true, ...result });
  } catch (err) {
    return sendRouteError(res, err, "Failed to generate AI strategy draft items.");
  }
});

/**
 * GET /api/strategy-studio/documents/:id/export
 * Export strategy matrix document as structured JSON and Markdown
 */
strategyStudioRouter.get("/documents/:id/export", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const rawFormat = String(req.query.format || "json").toLowerCase();
    const format = rawFormat === "markdown" || rawFormat === "md" ? "markdown" : "json";
    const exported = await StrategyStudioService.exportDocument(tenantId, req.params.id, format);
    return res.json({ success: true, ...exported });
  } catch (err) {
    return sendRouteError(res, err, "Failed to export strategy document.");
  }
});
