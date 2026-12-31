import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { requireHrAdminGuard } from "../middleware/domain-rbac.middleware";
import { resolveTenantId } from "../lib/tenant";
import { broadcastToTenant } from "../socket";
import {
  IPAAS_CONNECTOR_CATALOG,
  WorkflowDagError,
  WorkflowDagService,
  validateDagGraph,
} from "../services/workflow-dag.service";
import { SsrfGuardError } from "../services/security/ssrf-guard.service";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { AuditService } from "../services/audit.service";

export const workflowsRouter = Router();
workflowsRouter.use(
  requireAuth,
  resolveTenantContext,
  requireHrAdminGuard({
    allowReads: false,
    allowedPermissions: ["workflows.manage", "tenant.workflows", "tenant.workflows.manage"],
    deniedMessage: "Forbidden: Administrator or HR privileges are required to view, modify, or execute workflows.",
  })
);

function sendWorkflowDagError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof WorkflowDagError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }
  if (err instanceof SsrfGuardError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
  }
  const anyErr = err as any;
  const status =
    typeof anyErr?.statusCode === "number"
      ? anyErr.statusCode
      : typeof anyErr?.status === "number"
        ? anyErr.status
        : 500;
  return res.status(status).json({
    error: anyErr?.message || fallbackMessage,
    ...(anyErr?.code ? { code: anyErr.code } : {}),
  });
}

function extractTriggerPayload(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {};
  }
  const obj = body as Record<string, unknown>;
  if (
    obj.triggerPayload &&
    typeof obj.triggerPayload === "object" &&
    !Array.isArray(obj.triggerPayload)
  ) {
    return obj.triggerPayload as Record<string, unknown>;
  }
  if (obj.payload && typeof obj.payload === "object" && !Array.isArray(obj.payload)) {
    return obj.payload as Record<string, unknown>;
  }
  return obj;
}

// GET /api/workflows/rules - List all automation rules for tenant
workflowsRouter.get("/rules", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const rules = await prisma.automationRule.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(
      rules.map((r) => ({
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
      }))
    );
  } catch (err: any) {
    console.error("[GET /api/workflows/rules] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch automation rules" });
  }
});

// POST /api/workflows/rules - Create automation rule
workflowsRouter.post("/rules", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const body = req.body;

    if (!body.name?.trim()) {
      return res.status(400).json({ error: "Rule name is required." });
    }

    const created = await prisma.automationRule.create({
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

    broadcastToTenant(tenantId, "workflow:rule:created", { id: created.id, name: created.name });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "workflow.rule.created",
      entityType: "AutomationRule",
      entityId: created.id,
      newState: {
        name: created.name,
        triggerEvent: created.triggerEvent,
        actionType: created.actionType,
        isActive: created.isActive,
      },
    }).catch(() => {});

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
  } catch (err: any) {
    console.error("[POST /api/workflows/rules] error:", err);
    return res.status(500).json({ error: err.message || "Failed to create automation rule" });
  }
});

// PUT /api/workflows/rules/:id - Update rule
workflowsRouter.put("/rules/:id", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const body = req.body;

    const existing = await prisma.automationRule.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Rule not found." });

    const dataToUpdate: any = {};
    if (body.name !== undefined) dataToUpdate.name = body.name.trim();
    if (body.triggerEvent !== undefined) dataToUpdate.triggerEvent = body.triggerEvent;
    if (body.condition !== undefined) dataToUpdate.condition = body.condition;
    if (body.actionType !== undefined) dataToUpdate.actionType = body.actionType;
    if (body.actionDescription !== undefined) dataToUpdate.actionDescription = body.actionDescription;
    if (body.isActive !== undefined) dataToUpdate.isActive = Boolean(body.isActive);

    const updated = await prisma.automationRule.update({ where: { id }, data: dataToUpdate });

    broadcastToTenant(tenantId, "workflow:rule:updated", { id: updated.id });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "workflow.rule.updated",
      entityType: "AutomationRule",
      entityId: updated.id,
      oldState: {
        name: existing.name,
        triggerEvent: existing.triggerEvent,
        actionType: existing.actionType,
        isActive: existing.isActive,
      },
      newState: {
        name: updated.name,
        triggerEvent: updated.triggerEvent,
        actionType: updated.actionType,
        isActive: updated.isActive,
      },
    }).catch(() => {});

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
  } catch (err: any) {
    console.error("[PUT /api/workflows/rules/:id] error:", err);
    return res.status(500).json({ error: err.message || "Failed to update rule" });
  }
});

// DELETE /api/workflows/rules/:id - Delete rule
workflowsRouter.delete("/rules/:id", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const deleted = await prisma.automationRule.deleteMany({ where: { id, tenantId } });
    if (deleted.count === 0) return res.status(404).json({ error: "Rule not found." });

    broadcastToTenant(tenantId, "workflow:rule:deleted", { id });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "workflow.rule.deleted",
      entityType: "AutomationRule",
      entityId: id,
    }).catch(() => {});

    return res.json({ success: true });
  } catch (err: any) {
    console.error("[DELETE /api/workflows/rules/:id] error:", err);
    return res.status(500).json({ error: err.message || "Failed to delete rule" });
  }
});

// GET /api/workflows/logs - List execution logs for tenant
workflowsRouter.get("/logs", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const logs = await prisma.automationLog.findMany({
      where: { tenantId },
      orderBy: { executedAt: "desc" },
      take: 100,
    });

    return res.json(
      logs.map((l) => ({
        id: l.id,
        ruleId: l.ruleId,
        ruleName: l.ruleName,
        triggerEvent: l.triggerEvent,
        entityDetails: l.entityDetails,
        status: l.status,
        executedAt: l.executedAt.toISOString(),
      }))
    );
  } catch (err: any) {
    console.error("[GET /api/workflows/logs] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch execution logs" });
  }
});

// POST /api/workflows/rules/:id/trigger - Trigger/test a rule (creates log entry)
workflowsRouter.post("/rules/:id/trigger", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const { entityDetails } = req.body;

    const rule = await prisma.automationRule.findFirst({ where: { id, tenantId } });
    if (!rule) return res.status(404).json({ error: "Rule not found." });

    // Create log entry and increment execution count
    const [log] = await prisma.$transaction([
      prisma.automationLog.create({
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
      prisma.automationRule.update({
        where: { id: rule.id },
        data: {
          executionCount: { increment: 1 },
          lastExecutedAt: new Date(),
        },
      }),
    ]);

    broadcastToTenant(tenantId, "workflow:rule:triggered", { ruleId: id, logId: log.id });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "workflow.rule.triggered",
      entityType: "AutomationRule",
      entityId: rule.id,
      newState: { logId: log.id, triggerEvent: rule.triggerEvent, status: log.status },
    }).catch(() => {});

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
  } catch (err: any) {
    console.error("[POST /api/workflows/rules/:id/trigger] error:", err);
    return res.status(500).json({ error: err.message || "Failed to trigger rule" });
  }
});

// ═════════════════════════════════════════════════════════════════════
// VISUAL WORKFLOW DAG ENGINE (/api/workflows/dags/* & /api/workflows/ipaas/*)
// ═════════════════════════════════════════════════════════════════════
workflowsRouter.use(
  ["/dags", "/dags/*", "/ipaas", "/ipaas/*"],
  requireAuth,
  resolveTenantContext,
  requireAddon("workflows")
);

// GET /api/workflows/dags - List tenant DAG definitions
workflowsRouter.get("/dags", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const dags = await WorkflowDagService.getDefaultInstance().listDags(tenantId);
    return res.json({
      success: true,
      dags,
      count: dags.length,
    });
  } catch (err) {
    return sendWorkflowDagError(res, err, "Failed to list workflow DAGs.");
  }
});

// POST /api/workflows/dags/validate - Topological validation & Kahn's cycle detection
workflowsRouter.post("/dags/validate", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { nodes, edges } = req.body || {};
    const result = validateDagGraph(nodes, edges);
    return res.json(result);
  } catch (err) {
    return sendWorkflowDagError(res, err, "Failed to validate workflow DAG.");
  }
});

// POST /api/workflows/dags - Create (or upsert by id) a validated workflow DAG
workflowsRouter.post("/dags", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const dag = await WorkflowDagService.getDefaultInstance().saveDag(
      tenantId,
      req.body || {},
      req.user?.userId
    );
    broadcastToTenant(tenantId, "workflow:dag:saved", { id: dag.id, name: dag.name });
    return res.status(201).json({
      success: true,
      dag,
    });
  } catch (err) {
    return sendWorkflowDagError(res, err, "Failed to save workflow DAG.");
  }
});

// GET /api/workflows/dags/:id - Fetch a single tenant DAG
workflowsRouter.get("/dags/:id", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const dag = await WorkflowDagService.getDefaultInstance().getDag(tenantId, req.params.id);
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
  } catch (err) {
    return sendWorkflowDagError(res, err, "Failed to fetch workflow DAG.");
  }
});

// PUT /api/workflows/dags/:id - Update a tenant DAG (re-runs Kahn's cycle detection)
workflowsRouter.put("/dags/:id", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const dag = await WorkflowDagService.getDefaultInstance().updateDag(
      tenantId,
      req.params.id,
      req.body || {},
      req.user?.userId
    );
    broadcastToTenant(tenantId, "workflow:dag:updated", { id: dag.id, version: dag.version });
    return res.json({
      success: true,
      dag,
    });
  } catch (err) {
    return sendWorkflowDagError(res, err, "Failed to update workflow DAG.");
  }
});

// DELETE /api/workflows/dags/:id - Delete a tenant DAG
workflowsRouter.delete("/dags/:id", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const deleted = await WorkflowDagService.getDefaultInstance().deleteDag(
      tenantId,
      req.params.id,
      req.user?.userId
    );
    if (!deleted) {
      return res.status(404).json({
        error: `Workflow DAG '${req.params.id}' not found.`,
        code: "WORKFLOW_DAG_NOT_FOUND",
      });
    }
    broadcastToTenant(tenantId, "workflow:dag:deleted", { id: req.params.id });
    return res.json({
      success: true,
      id: req.params.id,
    });
  } catch (err) {
    return sendWorkflowDagError(res, err, "Failed to delete workflow DAG.");
  }
});

// POST /api/workflows/dags/:id/simulate - Dry-run simulation with full step trace & HMAC preview
workflowsRouter.post("/dags/:id/simulate", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const triggerPayload = extractTriggerPayload(req.body);
    const run = await WorkflowDagService.getDefaultInstance().executeDag(
      tenantId,
      req.params.id,
      triggerPayload,
      {
        dryRun: true,
        actorId: req.user?.userId,
      }
    );
    return res.json({
      success: true,
      dryRun: true,
      run,
    });
  } catch (err) {
    return sendWorkflowDagError(res, err, "Failed to simulate workflow DAG.");
  }
});

// POST /api/workflows/dags/:id/execute - Live DAG execution with recorded step trace
workflowsRouter.post("/dags/:id/execute", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const triggerPayload = extractTriggerPayload(req.body);
    const run = await WorkflowDagService.getDefaultInstance().executeDag(
      tenantId,
      req.params.id,
      triggerPayload,
      {
        dryRun: false,
        actorId: req.user?.userId,
      }
    );
    broadcastToTenant(tenantId, "workflow:dag:executed", {
      dagId: req.params.id,
      runId: run.id,
      status: run.status,
    });
    return res.json({
      success: true,
      dryRun: false,
      run,
    });
  } catch (err) {
    return sendWorkflowDagError(res, err, "Failed to execute workflow DAG.");
  }
});

// GET /api/workflows/dags/:id/runs - List execution trace history for a DAG
workflowsRouter.get("/dags/:id/runs", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const runs = await WorkflowDagService.getDefaultInstance().listRuns(
      tenantId,
      req.params.id,
      limit
    );
    return res.json({
      success: true,
      dagId: req.params.id,
      runs,
      count: runs.length,
    });
  } catch (err) {
    return sendWorkflowDagError(res, err, "Failed to fetch workflow DAG runs.");
  }
});

// ═════════════════════════════════════════════════════════════════════
// UNIFIED iPaaS CONNECTOR HUB (/api/workflows/ipaas/*)
// ═════════════════════════════════════════════════════════════════════

// GET /api/workflows/ipaas/connectors - List unified iPaaS connectors (masked secrets only)
workflowsRouter.get("/ipaas/connectors", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const connectors = await WorkflowDagService.getDefaultInstance().listIpaasConnectors(tenantId);
    return res.json({
      success: true,
      catalog: IPAAS_CONNECTOR_CATALOG,
      connectors,
      count: connectors.length,
    });
  } catch (err) {
    return sendWorkflowDagError(res, err, "Failed to list iPaaS connectors.");
  }
});

// PUT /api/workflows/ipaas/connectors/:providerKey - SSRF-validated & Vault-encrypted connector config
workflowsRouter.put("/ipaas/connectors/:providerKey", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const connector = await WorkflowDagService.getDefaultInstance().saveIpaasConnector(
      tenantId,
      req.params.providerKey,
      req.body || {},
      req.user?.userId
    );
    broadcastToTenant(tenantId, "workflow:ipaas:updated", {
      providerKey: connector.providerKey,
      enabled: connector.enabled,
    });
    return res.json({
      success: true,
      connector,
    });
  } catch (err) {
    return sendWorkflowDagError(res, err, "Failed to save iPaaS connector configuration.");
  }
});
