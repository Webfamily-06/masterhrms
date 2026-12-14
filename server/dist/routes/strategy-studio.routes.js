"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.strategyStudioRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const tenant_1 = require("../lib/tenant");
const entitlements_1 = require("../middleware/entitlements");
const strategy_studio_service_1 = require("../services/strategy-studio.service");
const ai_gateway_service_1 = require("../services/ai-gateway.service");
exports.strategyStudioRouter = (0, express_1.Router)();
exports.strategyStudioRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
const STRATEGY_SUITE_SLUGS = [
    "planning",
    "executive-strategy-studio",
    "strategy-studio",
    "swot",
    "pestel",
];
function sendRouteError(res, err, fallbackMessage) {
    if (err instanceof strategy_studio_service_1.StrategyStudioError) {
        return res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
        });
    }
    if (err instanceof ai_gateway_service_1.AiGatewayError) {
        return res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
        });
    }
    const anyErr = err;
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
exports.strategyStudioRouter.use(async (req, res, next) => {
    const tenantId = (0, tenant_1.resolveTenantId)(req, res);
    if (!tenantId)
        return;
    const isSuper = req.user?.roles?.includes("super_admin") || false;
    const checks = await Promise.all(STRATEGY_SUITE_SLUGS.map((slug) => (0, entitlements_1.checkTenantEntitlement)(tenantId, slug, isSuper)));
    const entitled = checks.some((c) => c.entitled);
    if (!entitled) {
        const primaryCheck = checks[0];
        return res.status(403).json({
            error: "Executive Strategy Studio (Planning & Strategy Engine) is required and is currently not active or expired on this workspace.",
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
exports.strategyStudioRouter.get("/frameworks", (_req, res) => {
    const frameworks = strategy_studio_service_1.StrategyStudioService.getAllFrameworks();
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
exports.strategyStudioRouter.get("/telemetry-snapshot", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const telemetry = await strategy_studio_service_1.StrategyStudioService.getLiveHrmsTelemetrySnapshot(tenantId);
        return res.json({ success: true, telemetry });
    }
    catch (err) {
        return sendRouteError(res, err, "Failed to compute live HRMS telemetry snapshot.");
    }
});
/**
 * GET /api/strategy-studio/templates/:type
 * Get complete framework template schema (supports aliases such as `pest` -> `pestel`, `bmc` -> `business-model-canvas`)
 */
exports.strategyStudioRouter.get("/templates/:type", (req, res) => {
    try {
        const type = req.params.type;
        const template = strategy_studio_service_1.StrategyStudioService.getTemplate(type);
        return res.json({ success: true, template });
    }
    catch (err) {
        return sendRouteError(res, err, "Failed to resolve strategy template.");
    }
});
/**
 * GET /api/strategy-studio/documents
 * List durable strategy documents for tenant (optionally filtered by framework type)
 */
exports.strategyStudioRouter.get("/documents", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const rawType = typeof req.query.type === "string" && req.query.type.trim() ? req.query.type.trim() : undefined;
        const docs = await strategy_studio_service_1.StrategyStudioService.listDocuments(tenantId, rawType);
        return res.json({ success: true, documents: docs });
    }
    catch (err) {
        return sendRouteError(res, err, "Failed to list strategy documents.");
    }
});
/**
 * GET /api/strategy-studio/documents/:id
 * Fetch a single strategy document scoped to the active tenant
 */
exports.strategyStudioRouter.get("/documents/:id", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const doc = await strategy_studio_service_1.StrategyStudioService.getDocument(tenantId, req.params.id);
        if (!doc) {
            return res.status(404).json({ error: "Strategy document not found.", code: "DOCUMENT_NOT_FOUND" });
        }
        return res.json({ success: true, document: doc });
    }
    catch (err) {
        return sendRouteError(res, err, "Failed to retrieve strategy document.");
    }
});
/**
 * POST /api/strategy-studio/documents
 * Create and durably persist a new strategy canvas from one of the 8 unified templates
 */
exports.strategyStudioRouter.post("/documents", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { matrixType = "swot", title = "Untitled Strategy Canvas", description, initialItems } = req.body || {};
        const doc = await strategy_studio_service_1.StrategyStudioService.createDocument(tenantId, { matrixType, title, description, initialItems }, req.user?.userId);
        return res.status(201).json({ success: true, document: doc });
    }
    catch (err) {
        return sendRouteError(res, err, "Failed to create strategy document.");
    }
});
/**
 * DELETE /api/strategy-studio/documents/:id
 * Delete a strategy document scoped to the active tenant
 */
exports.strategyStudioRouter.delete("/documents/:id", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const result = await strategy_studio_service_1.StrategyStudioService.deleteDocument(tenantId, req.params.id, req.user?.userId);
        return res.json({ success: true, ...result });
    }
    catch (err) {
        return sendRouteError(res, err, "Failed to delete strategy document.");
    }
});
/**
 * POST /api/strategy-studio/documents/:id/items
 * Add an analytical item to a framework section
 */
exports.strategyStudioRouter.post("/documents/:id/items", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { category, text, impactScore, tags } = req.body || {};
        if (!category || !text) {
            return res.status(400).json({ error: "Category and text are required.", code: "INVALID_ITEM" });
        }
        const doc = await strategy_studio_service_1.StrategyStudioService.addItem(tenantId, req.params.id, category, { text, impactScore, tags }, req.user?.userId);
        return res.json({ success: true, document: doc });
    }
    catch (err) {
        return sendRouteError(res, err, "Failed to add strategy item.");
    }
});
/**
 * PATCH /api/strategy-studio/documents/:id/items/:itemId
 * Update an item's text, impact score, category, or tags
 */
exports.strategyStudioRouter.patch("/documents/:id/items/:itemId", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { text, impactScore, category, tags } = req.body || {};
        const doc = await strategy_studio_service_1.StrategyStudioService.updateItem(tenantId, req.params.id, req.params.itemId, { text, impactScore, category, tags }, req.user?.userId);
        return res.json({ success: true, document: doc });
    }
    catch (err) {
        return sendRouteError(res, err, "Failed to update strategy item.");
    }
});
/**
 * DELETE /api/strategy-studio/documents/:id/items/:itemId
 * Remove an item from a strategy document
 */
exports.strategyStudioRouter.delete("/documents/:id/items/:itemId", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const doc = await strategy_studio_service_1.StrategyStudioService.deleteItem(tenantId, req.params.id, req.params.itemId, req.user?.userId);
        return res.json({ success: true, document: doc });
    }
    catch (err) {
        return sendRouteError(res, err, "Failed to delete strategy item.");
    }
});
/**
 * POST /api/strategy-studio/documents/:id/ai-draft
 * Generate PII-redacted, telemetry-grounded strategic draft items via TenantAiGatewayService
 */
exports.strategyStudioRouter.post("/documents/:id/ai-draft", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { promptContext, appendToDocument } = req.body || {};
        const result = await strategy_studio_service_1.StrategyStudioService.generateAiDraftItems(tenantId, req.params.id, {
            promptContext: typeof promptContext === "string" ? promptContext : undefined,
            appendToDocument: appendToDocument !== false,
            actorId: req.user?.userId,
        });
        return res.json({ success: true, ...result });
    }
    catch (err) {
        return sendRouteError(res, err, "Failed to generate AI strategy draft items.");
    }
});
/**
 * GET /api/strategy-studio/documents/:id/export
 * Export strategy matrix document as structured JSON and Markdown
 */
exports.strategyStudioRouter.get("/documents/:id/export", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const rawFormat = String(req.query.format || "json").toLowerCase();
        const format = rawFormat === "markdown" || rawFormat === "md" ? "markdown" : "json";
        const exported = await strategy_studio_service_1.StrategyStudioService.exportDocument(tenantId, req.params.id, format);
        return res.json({ success: true, ...exported });
    }
    catch (err) {
        return sendRouteError(res, err, "Failed to export strategy document.");
    }
});
