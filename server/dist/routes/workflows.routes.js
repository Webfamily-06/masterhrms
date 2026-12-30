"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.workflowsRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const tenant_1 = require("../lib/tenant");
const socket_1 = require("../socket");
const workflow_dag_service_1 = require("../services/workflow-dag.service");
const ssrf_guard_service_1 = require("../services/security/ssrf-guard.service");
const pagination_1 = require("../lib/pagination");
exports.workflowsRouter = (0, express_1.Router)();
exports.workflowsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, domain_rbac_middleware_1.requireHrAdminGuard)({
    allowReads: true,
    allowedPermissions: ["workflows.manage", "tenant.workflows"],
    deniedMessage: "Forbidden: Administrator or HR privileges are required to modify or execute workflows.",
}));
function sendWorkflowDagError(res, err, fallbackMessage) {
    if (err instanceof workflow_dag_service_1.WorkflowDagError) {
        return res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
            ...(err.details ? { details: err.details } : {}),
        });
    }
    if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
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
function extractTriggerPayload(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return {};
    }
    const obj = body;
    if (obj.triggerPayload &&
        typeof obj.triggerPayload === "object" &&
        !Array.isArray(obj.triggerPayload)) {
        return obj.triggerPayload;
    }
    if (obj.payload && typeof obj.payload === "object" && !Array.isArray(obj.payload)) {
        return obj.payload;
    }
    return obj;
}
// GET /api/workflows/rules - List all automation rules for tenant
exports.workflowsRouter.get("/rules", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const rules = await prisma_1.prisma.automationRule.findMany({
            where: { tenantId },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(rules.map((r) => ({
            id: r.id,
            name: r.name,
            triggerEvent: r.triggerEvent,
            condition: r.condition,
            actionType: r.actionType,
            actionDescription: r.actionDescription,
            isActive: r.isActive,
            executionCount: r.executionCount,
            lastExecutedAt: r.lastExecutedAt?.toISOString() || null,
            createdAt: r.createdAt.toISOString(),
            updatedAt: r.updatedAt.toISOString(),
        })));
    }
    catch (err) {
        console.error("[GET /api/workflows/rules] error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch automation rules" });
    }
});
// POST /api/workflows/rules - Create automation rule
exports.workflowsRouter.post("/rules", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const body = req.body;
        if (!body.name?.trim()) {
            return res.status(400).json({ error: "Rule name is required." });
        }
        const created = await prisma_1.prisma.automationRule.create({
            data: {
                tenantId,
                name: body.name.trim(),
                triggerEvent: body.triggerEvent || "expense_submitted",
                condition: body.condition?.trim() || "",
                actionType: body.actionType || "escalate_to_director",
                actionDescription: body.actionDescription?.trim() || "",
                isActive: true,
                executionCount: 0,
            },
        });
        (0, socket_1.broadcastToTenant)(tenantId, "workflow:rule:created", { id: created.id, name: created.name });
        return res.status(201).json({
            id: created.id,
            name: created.name,
            triggerEvent: created.triggerEvent,
            condition: created.condition,
            actionType: created.actionType,
            actionDescription: created.actionDescription,
            isActive: created.isActive,
            executionCount: created.executionCount,
            lastExecutedAt: null,
            createdAt: created.createdAt.toISOString(),
            updatedAt: created.updatedAt.toISOString(),
        });
    }
    catch (err) {
        console.error("[POST /api/workflows/rules] error:", err);
        return res.status(500).json({ error: err.message || "Failed to create automation rule" });
    }
});
// PUT /api/workflows/rules/:id - Update rule
exports.workflowsRouter.put("/rules/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const body = req.body;
        const existing = await prisma_1.prisma.automationRule.findFirst({ where: { id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Rule not found." });
        const dataToUpdate = {};
        if (body.name !== undefined)
            dataToUpdate.name = body.name.trim();
        if (body.triggerEvent !== undefined)
            dataToUpdate.triggerEvent = body.triggerEvent;
        if (body.condition !== undefined)
            dataToUpdate.condition = body.condition;
        if (body.actionType !== undefined)
            dataToUpdate.actionType = body.actionType;
        if (body.actionDescription !== undefined)
            dataToUpdate.actionDescription = body.actionDescription;
        if (body.isActive !== undefined)
            dataToUpdate.isActive = Boolean(body.isActive);
        const updated = await prisma_1.prisma.automationRule.update({ where: { id }, data: dataToUpdate });
        (0, socket_1.broadcastToTenant)(tenantId, "workflow:rule:updated", { id: updated.id });
        return res.json({
            id: updated.id,
            name: updated.name,
            triggerEvent: updated.triggerEvent,
            condition: updated.condition,
            actionType: updated.actionType,
            actionDescription: updated.actionDescription,
            isActive: updated.isActive,
            executionCount: updated.executionCount,
            lastExecutedAt: updated.lastExecutedAt?.toISOString() || null,
            createdAt: updated.createdAt.toISOString(),
            updatedAt: updated.updatedAt.toISOString(),
        });
    }
    catch (err) {
        console.error("[PUT /api/workflows/rules/:id] error:", err);
        return res.status(500).json({ error: err.message || "Failed to update rule" });
    }
});
// DELETE /api/workflows/rules/:id - Delete rule
exports.workflowsRouter.delete("/rules/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const deleted = await prisma_1.prisma.automationRule.deleteMany({ where: { id, tenantId } });
        if (deleted.count === 0)
            return res.status(404).json({ error: "Rule not found." });
        (0, socket_1.broadcastToTenant)(tenantId, "workflow:rule:deleted", { id });
        return res.json({ success: true });
    }
    catch (err) {
        console.error("[DELETE /api/workflows/rules/:id] error:", err);
        return res.status(500).json({ error: err.message || "Failed to delete rule" });
    }
});
// GET /api/workflows/logs - List execution logs for tenant
exports.workflowsRouter.get("/logs", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const logs = await prisma_1.prisma.automationLog.findMany({
            where: { tenantId },
            orderBy: { executedAt: "desc" },
            take: 100,
        });
        return res.json(logs.map((l) => ({
            id: l.id,
            ruleId: l.ruleId,
            ruleName: l.ruleName,
            triggerEvent: l.triggerEvent,
            entityDetails: l.entityDetails,
            status: l.status,
            executedAt: l.executedAt.toISOString(),
        })));
    }
    catch (err) {
        console.error("[GET /api/workflows/logs] error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch execution logs" });
    }
});
// POST /api/workflows/rules/:id/trigger - Trigger/test a rule (creates log entry)
exports.workflowsRouter.post("/rules/:id/trigger", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { entityDetails } = req.body;
        const rule = await prisma_1.prisma.automationRule.findFirst({ where: { id, tenantId } });
        if (!rule)
            return res.status(404).json({ error: "Rule not found." });
        // Create log entry and increment execution count
        const [log] = await prisma_1.prisma.$transaction([
            prisma_1.prisma.automationLog.create({
                data: {
                    tenantId,
                    ruleId: rule.id,
                    ruleName: rule.name,
                    triggerEvent: rule.triggerEvent,
                    entityDetails: entityDetails || `Manual test trigger — ${new Date().toLocaleString()}`,
                    status: "Success",
                    executedAt: new Date(),
                },
            }),
            prisma_1.prisma.automationRule.update({
                where: { id: rule.id },
                data: {
                    executionCount: { increment: 1 },
                    lastExecutedAt: new Date(),
                },
            }),
        ]);
        (0, socket_1.broadcastToTenant)(tenantId, "workflow:rule:triggered", { ruleId: id, logId: log.id });
        return res.json({
            success: true,
            log: {
                id: log.id,
                ruleName: log.ruleName,
                triggerEvent: log.triggerEvent,
                entityDetails: log.entityDetails,
                status: log.status,
                executedAt: log.executedAt.toISOString(),
            },
        });
    }
    catch (err) {
        console.error("[POST /api/workflows/rules/:id/trigger] error:", err);
        return res.status(500).json({ error: err.message || "Failed to trigger rule" });
    }
});
// ═════════════════════════════════════════════════════════════════════
// VISUAL WORKFLOW DAG ENGINE (/api/workflows/dags/* & /api/workflows/ipaas/*)
// ═════════════════════════════════════════════════════════════════════
exports.workflowsRouter.use(["/dags", "/dags/*", "/ipaas", "/ipaas/*"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("workflows"));
// GET /api/workflows/dags - List tenant DAG definitions
exports.workflowsRouter.get("/dags", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const dags = await workflow_dag_service_1.WorkflowDagService.getDefaultInstance().listDags(tenantId);
        return res.json({
            success: true,
            dags,
            count: dags.length,
        });
    }
    catch (err) {
        return sendWorkflowDagError(res, err, "Failed to list workflow DAGs.");
    }
});
// POST /api/workflows/dags/validate - Topological validation & Kahn's cycle detection
exports.workflowsRouter.post("/dags/validate", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { nodes, edges } = req.body || {};
        const result = (0, workflow_dag_service_1.validateDagGraph)(nodes, edges);
        return res.json(result);
    }
    catch (err) {
        return sendWorkflowDagError(res, err, "Failed to validate workflow DAG.");
    }
});
// POST /api/workflows/dags - Create (or upsert by id) a validated workflow DAG
exports.workflowsRouter.post("/dags", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const dag = await workflow_dag_service_1.WorkflowDagService.getDefaultInstance().saveDag(tenantId, req.body || {}, req.user?.userId);
        (0, socket_1.broadcastToTenant)(tenantId, "workflow:dag:saved", { id: dag.id, name: dag.name });
        return res.status(201).json({
            success: true,
            dag,
        });
    }
    catch (err) {
        return sendWorkflowDagError(res, err, "Failed to save workflow DAG.");
    }
});
// GET /api/workflows/dags/:id - Fetch a single tenant DAG
exports.workflowsRouter.get("/dags/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const dag = await workflow_dag_service_1.WorkflowDagService.getDefaultInstance().getDag(tenantId, req.params.id);
        if (!dag) {
            return res.status(404).json({
                error: `Workflow DAG '${req.params.id}' not found.`,
                code: "WORKFLOW_DAG_NOT_FOUND",
            });
        }
        return res.json({
            success: true,
            dag,
        });
    }
    catch (err) {
        return sendWorkflowDagError(res, err, "Failed to fetch workflow DAG.");
    }
});
// PUT /api/workflows/dags/:id - Update a tenant DAG (re-runs Kahn's cycle detection)
exports.workflowsRouter.put("/dags/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const dag = await workflow_dag_service_1.WorkflowDagService.getDefaultInstance().updateDag(tenantId, req.params.id, req.body || {}, req.user?.userId);
        (0, socket_1.broadcastToTenant)(tenantId, "workflow:dag:updated", { id: dag.id, version: dag.version });
        return res.json({
            success: true,
            dag,
        });
    }
    catch (err) {
        return sendWorkflowDagError(res, err, "Failed to update workflow DAG.");
    }
});
// DELETE /api/workflows/dags/:id - Delete a tenant DAG
exports.workflowsRouter.delete("/dags/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const deleted = await workflow_dag_service_1.WorkflowDagService.getDefaultInstance().deleteDag(tenantId, req.params.id, req.user?.userId);
        if (!deleted) {
            return res.status(404).json({
                error: `Workflow DAG '${req.params.id}' not found.`,
                code: "WORKFLOW_DAG_NOT_FOUND",
            });
        }
        (0, socket_1.broadcastToTenant)(tenantId, "workflow:dag:deleted", { id: req.params.id });
        return res.json({
            success: true,
            id: req.params.id,
        });
    }
    catch (err) {
        return sendWorkflowDagError(res, err, "Failed to delete workflow DAG.");
    }
});
// POST /api/workflows/dags/:id/simulate - Dry-run simulation with full step trace & HMAC preview
exports.workflowsRouter.post("/dags/:id/simulate", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const triggerPayload = extractTriggerPayload(req.body);
        const run = await workflow_dag_service_1.WorkflowDagService.getDefaultInstance().executeDag(tenantId, req.params.id, triggerPayload, {
            dryRun: true,
            actorId: req.user?.userId,
        });
        return res.json({
            success: true,
            dryRun: true,
            run,
        });
    }
    catch (err) {
        return sendWorkflowDagError(res, err, "Failed to simulate workflow DAG.");
    }
});
// POST /api/workflows/dags/:id/execute - Live DAG execution with recorded step trace
exports.workflowsRouter.post("/dags/:id/execute", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const triggerPayload = extractTriggerPayload(req.body);
        const run = await workflow_dag_service_1.WorkflowDagService.getDefaultInstance().executeDag(tenantId, req.params.id, triggerPayload, {
            dryRun: false,
            actorId: req.user?.userId,
        });
        (0, socket_1.broadcastToTenant)(tenantId, "workflow:dag:executed", {
            dagId: req.params.id,
            runId: run.id,
            status: run.status,
        });
        return res.json({
            success: true,
            dryRun: false,
            run,
        });
    }
    catch (err) {
        return sendWorkflowDagError(res, err, "Failed to execute workflow DAG.");
    }
});
// GET /api/workflows/dags/:id/runs - List execution trace history for a DAG
exports.workflowsRouter.get("/dags/:id/runs", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const limit = req.query.limit ? Number(req.query.limit) : 50;
        const runs = await workflow_dag_service_1.WorkflowDagService.getDefaultInstance().listRuns(tenantId, req.params.id, limit);
        return res.json({
            success: true,
            dagId: req.params.id,
            runs,
            count: runs.length,
        });
    }
    catch (err) {
        return sendWorkflowDagError(res, err, "Failed to fetch workflow DAG runs.");
    }
});
// ═════════════════════════════════════════════════════════════════════
// UNIFIED iPaaS CONNECTOR HUB (/api/workflows/ipaas/*)
// ═════════════════════════════════════════════════════════════════════
// GET /api/workflows/ipaas/connectors - List unified iPaaS connectors (masked secrets only)
exports.workflowsRouter.get("/ipaas/connectors", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const connectors = await workflow_dag_service_1.WorkflowDagService.getDefaultInstance().listIpaasConnectors(tenantId);
        return res.json({
            success: true,
            catalog: workflow_dag_service_1.IPAAS_CONNECTOR_CATALOG,
            connectors,
            count: connectors.length,
        });
    }
    catch (err) {
        return sendWorkflowDagError(res, err, "Failed to list iPaaS connectors.");
    }
});
// PUT /api/workflows/ipaas/connectors/:providerKey - SSRF-validated & Vault-encrypted connector config
exports.workflowsRouter.put("/ipaas/connectors/:providerKey", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const connector = await workflow_dag_service_1.WorkflowDagService.getDefaultInstance().saveIpaasConnector(tenantId, req.params.providerKey, req.body || {}, req.user?.userId);
        (0, socket_1.broadcastToTenant)(tenantId, "workflow:ipaas:updated", {
            providerKey: connector.providerKey,
            enabled: connector.enabled,
        });
        return res.json({
            success: true,
            connector,
        });
    }
    catch (err) {
        return sendWorkflowDagError(res, err, "Failed to save iPaaS connector configuration.");
    }
});
