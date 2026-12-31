import { Router, Response } from "express";
import { z } from "zod";
import { rawPrisma } from "../prisma";
import { requireAuth, requireRole, AuthRequest } from "../middleware/auth";
import { resolveTenantContextOrPlatformSuper } from "../middleware/tenant-context.middleware";
import { requireHrOrAdmin } from "../middleware/hr-rbac.middleware";
import { getTenantDb } from "../context/tenant-context";
import { writeSuperAuditLog } from "../lib/super-audit";
import {
  REPORT_ENTITY_CATALOG,
  runCustomReportQuery,
  renderCustomReportCsv,
  renderCustomReportPdf,
  dispatchScheduledCustomReports,
  validateReportSpec,
} from "../services/reports/custom-report-builder.service";
import {
  seedCanonicalRoleTemplates,
  assignMultiRolesToUser,
  revokeRoleFromUser,
  resolveAggregatedMultiRoleAssignment,
} from "../services/rbac/role-templates.service";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

/**
 * Approved Wave 4 Additive Schema APIs:
 *   - FIX-056: /job-grades
 *   - FIX-061: /helpdesk-escalation-rules & /helpdesk-tickets/:id/csat
 *   - FIX-063: /report-definitions
 *   - FIX-065: /role-templates (canonical module.resource.action catalog)
 */
export const wave4ApprovedRouter = Router();
wave4ApprovedRouter.use(requireAuth, resolveTenantContextOrPlatformSuper, (req: AuthRequest, res: Response, next) => {
  // Platform-wide canonical role templates (/role-templates*) must remain reachable
  // by Platform Super Admins whose session has tenantId === null.
  if (req.path.startsWith("/role-templates")) {
    return next();
  }
  if (!req.user?.tenantId && !(req as any).tenantContext?.tenantId) {
    return res.status(403).json({ error: "Forbidden: Missing tenant context." });
  }
  return next();
});

const requireAdmin = requireHrOrAdmin({
  allowedPermissions: ["hrm.organization.manage", "settings.manage", "hrm.dashboard.view"],
  deniedMessage: "Forbidden: HR or Workspace Admin privileges required.",
});

// --- FIX-056: Job Grades ---
wave4ApprovedRouter.get("/job-grades", async (req: AuthRequest, res: Response) => {
  try {
    const db = getTenantDb();
    const items = await db.jobGrade.findMany({
      where: { tenantId: req.user?.tenantId! },
      orderBy: [{ rank: "asc" }, { code: "asc" }],
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });
    return res.json({ data: items });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load job grades." });
  }
});

wave4ApprovedRouter.post("/job-grades", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const name = String(req.body?.name || "").trim();
    const code = String(req.body?.code || `GR-${Date.now().toString().slice(-4)}`).trim().toUpperCase();
    if (!name) return res.status(400).json({ error: "Job grade name is required." });
    const created = await db.jobGrade.create({
      data: {
        tenantId,
        code,
        name,
        rank: Math.max(1, Math.round(Number(req.body?.rank ?? 1))),
        minCtc: Math.max(0, Number(req.body?.minCtc ?? 0)),
        maxCtc: Math.max(0, Number(req.body?.maxCtc ?? 0)),
        description: req.body?.description ? String(req.body.description).trim() : null,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create job grade." });
  }
});

wave4ApprovedRouter.put("/job-grades/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const existing = await db.jobGrade.findFirst({ where: { id: req.params.id, tenantId }, select: { id: true } });
    if (!existing) return res.status(404).json({ error: "Job grade not found." });
    const updated = await db.jobGrade.update({
      where: { id: existing.id },
      data: {
        ...(req.body?.name !== undefined ? { name: String(req.body.name).trim() } : {}),
        ...(req.body?.rank !== undefined ? { rank: Math.max(1, Math.round(Number(req.body.rank))) } : {}),
        ...(req.body?.minCtc !== undefined ? { minCtc: Math.max(0, Number(req.body.minCtc)) } : {}),
        ...(req.body?.maxCtc !== undefined ? { maxCtc: Math.max(0, Number(req.body.maxCtc)) } : {}),
        ...(req.body?.status !== undefined ? { status: req.body.status === "inactive" ? "inactive" : "active" } : {}),
      },
    });
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update job grade." });
  }
});

wave4ApprovedRouter.delete("/job-grades/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const existing = await db.jobGrade.findFirst({ where: { id: req.params.id, tenantId }, select: { id: true } });
    if (!existing) return res.status(404).json({ error: "Job grade not found." });
    await db.jobGrade.delete({ where: { id: existing.id } });
    return res.json({ deleted: true, id: existing.id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete job grade." });
  }
});

// --- FIX-061: Helpdesk Escalation Rules & CSAT ---
wave4ApprovedRouter.get("/helpdesk-escalation-rules", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = getTenantDb();
    const items = await db.helpdeskEscalationRule.findMany({
      where: { tenantId: req.user?.tenantId! },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });
    return res.json({ data: items });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load escalation rules." });
  }
});

wave4ApprovedRouter.post("/helpdesk-escalation-rules", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const name = String(req.body?.name || "").trim();
    if (!name) return res.status(400).json({ error: "Rule name is required." });
    const created = await db.helpdeskEscalationRule.create({
      data: {
        tenantId,
        name,
        category: req.body?.category ? String(req.body.category).trim() : null,
        priority: req.body?.priority ? String(req.body.priority).trim() : null,
        escalateAfterHours: Math.max(1, Math.round(Number(req.body?.escalateAfterHours ?? 24))),
        escalateToRole: String(req.body?.escalateToRole || "hr_admin").trim(),
        isActive: req.body?.isActive !== false,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create escalation rule." });
  }
});

wave4ApprovedRouter.delete("/helpdesk-escalation-rules/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const existing = await db.helpdeskEscalationRule.findFirst({ where: { id: req.params.id, tenantId }, select: { id: true } });
    if (!existing) return res.status(404).json({ error: "Escalation rule not found." });
    await db.helpdeskEscalationRule.delete({ where: { id: existing.id } });
    return res.json({ deleted: true, id: existing.id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete escalation rule." });
  }
});

wave4ApprovedRouter.post("/helpdesk-tickets/:id/csat", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const rating = Math.round(Number(req.body?.rating));
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: "CSAT rating must be an integer between 1 and 5." });
    }
    const db = getTenantDb();
    const ticket = await db.helpdeskTicket.findFirst({ where: { id: req.params.id, tenantId }, select: { id: true } });
    if (!ticket) return res.status(404).json({ error: "Helpdesk ticket not found." });
    const updated = await db.helpdeskTicket.update({
      where: { id: ticket.id },
      data: {
        csatRating: rating,
        csatFeedback: req.body?.feedback ? String(req.body.feedback).trim().slice(0, 1000) : null,
      },
      select: { id: true, ticketCode: true, csatRating: true, csatFeedback: true },
    });
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to record CSAT rating." });
  }
});

// --- FIX-063: Saved Custom Report Definitions, Builder Preview, Export & Scheduled Email ---
wave4ApprovedRouter.get("/report-definitions/catalog", requireAdmin, async (_req: AuthRequest, res: Response) => {
  return res.json({ data: REPORT_ENTITY_CATALOG });
});

wave4ApprovedRouter.post("/report-definitions/preview", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const result = await runCustomReportQuery(
      tenantId,
      {
        entitySource: req.body?.entitySource,
        selectedFields: req.body?.selectedFields,
        filters: req.body?.filters,
        sortBy: req.body?.sortBy,
        sortDir: req.body?.sortDir,
        page: req.body?.page,
        pageSize: req.body?.pageSize,
      },
      db
    );
    return res.json(result);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to run report preview." });
  }
});

wave4ApprovedRouter.post("/report-definitions/export", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const format = String(req.body?.format || "csv").toLowerCase();
    const title = String(req.body?.title || "Custom Report").trim();
    const result = await runCustomReportQuery(
      tenantId,
      {
        entitySource: req.body?.entitySource,
        selectedFields: req.body?.selectedFields,
        filters: req.body?.filters,
        sortBy: req.body?.sortBy,
        sortDir: req.body?.sortDir,
        page: 1,
        pageSize: 2000,
        maxLimit: 2000,
      },
      db
    );
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50) || "custom-report";
    if (format === "pdf") {
      const pdfBuf = await renderCustomReportPdf(result, title);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${slug}.pdf"`);
      return res.send(pdfBuf);
    }
    const csv = renderCustomReportCsv(result);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${slug}.csv"`);
    return res.send(csv);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to export custom report." });
  }
});

wave4ApprovedRouter.get("/report-definitions", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = getTenantDb();
    // @bounded-exception: export-report-statutory — Complete dataset required for GET /report-definitions (reportDefinition) export/statutory accuracy
    const items = await db.reportDefinition.findMany({
      where: { tenantId: req.user?.tenantId! },
      orderBy: { createdAt: "desc" },
    });
    return res.json({ data: items });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load report definitions." });
  }
});

wave4ApprovedRouter.post("/report-definitions", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const name = String(req.body?.name || "").trim();
    const entitySource = String(req.body?.entitySource || "").trim();
    if (!name || !entitySource) {
      return res.status(400).json({ error: "Report name and entitySource are required." });
    }
    // Validate allowed entity source & field allowlist before saving
    validateReportSpec({
      entitySource,
      selectedFields: Array.isArray(req.body?.selectedFields) ? req.body.selectedFields : undefined,
    });
    const db = getTenantDb();
    const created = await db.reportDefinition.create({
      data: {
        tenantId,
        name,
        description: req.body?.description ? String(req.body.description).trim() : null,
        entitySource: entitySource.toLowerCase(),
        selectedFieldsJson: Array.isArray(req.body?.selectedFields) ? req.body.selectedFields : [],
        filtersJson: req.body?.filters && typeof req.body.filters === "object" ? req.body.filters : {},
        groupByField: req.body?.groupByField ? String(req.body.groupByField).trim() : null,
        scheduleCron: req.body?.scheduleCron ? String(req.body.scheduleCron).trim() : null,
        recipientsJson: Array.isArray(req.body?.recipients) ? req.body.recipients : [],
        createdBy: req.user?.userId || null,
        isActive: req.body?.isActive !== false,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to save report definition." });
  }
});

wave4ApprovedRouter.post("/report-definitions/:id/run", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const def = await db.reportDefinition.findFirst({ where: { id: req.params.id, tenantId } });
    if (!def) return res.status(404).json({ error: "Report definition not found." });
    const result = await runCustomReportQuery(
      tenantId,
      {
        entitySource: def.entitySource,
        selectedFields: Array.isArray(def.selectedFieldsJson) ? (def.selectedFieldsJson as string[]) : undefined,
        filters: { ...((def.filtersJson as any) || {}), ...(req.body?.filters || {}) },
        sortBy: req.body?.sortBy,
        sortDir: req.body?.sortDir,
        page: req.body?.page,
        pageSize: req.body?.pageSize,
      },
      db
    );
    return res.json({ definition: def, ...result });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to execute saved report." });
  }
});

wave4ApprovedRouter.post("/report-definitions/:id/export", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const def = await db.reportDefinition.findFirst({ where: { id: req.params.id, tenantId } });
    if (!def) return res.status(404).json({ error: "Report definition not found." });
    const format = String(req.body?.format || req.query.format || "csv").toLowerCase();
    const result = await runCustomReportQuery(
      tenantId,
      {
        entitySource: def.entitySource,
        selectedFields: Array.isArray(def.selectedFieldsJson) ? (def.selectedFieldsJson as string[]) : undefined,
        filters: (def.filtersJson as any) || {},
        page: 1,
        pageSize: 2000,
        maxLimit: 2000,
      },
      db
    );
    const slug = def.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50) || "report";
    if (format === "pdf") {
      const pdfBuf = await renderCustomReportPdf(result, def.name);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${slug}.pdf"`);
      return res.send(pdfBuf);
    }
    const csv = renderCustomReportCsv(result);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${slug}.csv"`);
    return res.send(csv);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to export saved report." });
  }
});

wave4ApprovedRouter.post("/report-definitions/:id/dispatch", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const def = await db.reportDefinition.findFirst({ where: { id: req.params.id, tenantId } });
    if (!def) return res.status(404).json({ error: "Report definition not found." });

    // P4-HR08-001: Strictly scope dispatch to the single requested :id within tenantId
    const scopedDb = new Proxy(db as any, {
      get(target, prop, receiver) {
        if (prop === "reportDefinition") {
          return new Proxy(target.reportDefinition, {
            get(rdTarget, rdProp, rdReceiver) {
              if (rdProp === "findMany") {
                return (args: any = {}) =>
                  rdTarget.findMany({
                    ...args,
                    where: {
                      ...(args?.where || {}),
                      id: def.id,
                      tenantId,
                    },
                  });
              }
              const v = Reflect.get(rdTarget, rdProp, rdReceiver);
              return typeof v === "function" ? v.bind(rdTarget) : v;
            },
          });
        }
        const val = Reflect.get(target, prop, receiver);
        return typeof val === "function" ? val.bind(target) : val;
      },
    });

    const summary = await dispatchScheduledCustomReports({ db: scopedDb, tenantId });
    return res.json({ ...summary, reportDefinitionId: def.id });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to dispatch report email." });
  }
});

wave4ApprovedRouter.delete("/report-definitions/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const existing = await db.reportDefinition.findFirst({ where: { id: req.params.id, tenantId }, select: { id: true } });
    if (!existing) return res.status(404).json({ error: "Report definition not found." });
    await db.reportDefinition.delete({ where: { id: existing.id } });
    return res.json({ deleted: true, id: existing.id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete report definition." });
  }
});

// --- FIX-065: Canonical RoleTemplate Catalog & Super-Admin CRUD ---
const requireSuperAdminOnly = requireRole("super_admin");

const roleTemplatePermissionCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[a-z0-9_]+([.:][a-z0-9_*]+)*$/i, "Invalid permission code format");

const createRoleTemplateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Role template code must be at least 2 characters")
    .max(64, "Role template code must be at most 64 characters"),
  name: z.string().trim().min(2, "Role template name must be at least 2 characters").max(120),
  description: z.string().trim().max(500).optional().nullable(),
  permissions: z.array(roleTemplatePermissionCodeSchema).max(200).optional().default([]),
});

const updateRoleTemplateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  permissions: z.array(roleTemplatePermissionCodeSchema).max(200).optional(),
});

const requireRoleTemplatesRead = (req: AuthRequest, res: Response, next: any) => {
  if (req.user?.roles?.includes("super_admin")) {
    return next();
  }
  return requireAdmin(req, res, next);
};

function getRoleTemplateDb(req: AuthRequest) {
  return (req as any).tenantContext?.db || rawPrisma;
}

wave4ApprovedRouter.get("/role-templates", requireRoleTemplatesRead, async (req: AuthRequest, res: Response) => {
  try {
    const db = getRoleTemplateDb(req);
    let items = await db.roleTemplate.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      take: 200,
    });
    if (items.length === 0) {
      await seedCanonicalRoleTemplates(db);
      items = await db.roleTemplate.findMany({
        where: { isActive: true },
        orderBy: { code: "asc" },
        take: 200,
      });
    }
    return res.json({ data: items });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load role templates." });
  }
});

wave4ApprovedRouter.post("/role-templates/seed", requireSuperAdminOnly, async (req: AuthRequest, res: Response) => {
  try {
    const db = getRoleTemplateDb(req);
    const force = Boolean(req.body?.force);
    const summary = await seedCanonicalRoleTemplates(db, { force });
    await writeSuperAuditLog(req, {
      action: "role_templates.seed",
      entityType: "RoleTemplate",
      entityId: "canonical",
      after: { force, ...summary },
    });
    return res.json({ success: true, ...summary });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to seed role templates." });
  }
});

wave4ApprovedRouter.post("/role-templates", requireSuperAdminOnly, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createRoleTemplateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid role template payload.",
        details: parsed.error.issues,
      });
    }
    const db = getRoleTemplateDb(req);
    const rawCode = parsed.data.code.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
    if (!/^[a-z][a-z0-9_]{1,63}$/.test(rawCode)) {
      return res.status(400).json({
        error: "Role template code must start with a letter and contain only lowercase letters, numbers, or underscores.",
      });
    }
    const existing = await db.roleTemplate.findUnique({ where: { code: rawCode } });
    if (existing?.isSystem) {
      return res.status(409).json({
        error: "Core system role templates already exist. Use PUT /role-templates/:code to update permissions.",
      });
    }
    const permissions = Array.from(new Set(parsed.data.permissions));
    const created = await db.roleTemplate.upsert({
      where: { code: rawCode },
      create: {
        code: rawCode,
        name: parsed.data.name,
        description: parsed.data.description || null,
        permissionsJson: permissions,
        isSystem: false,
        isActive: true,
      },
      update: {
        name: parsed.data.name,
        description: parsed.data.description || null,
        permissionsJson: permissions,
        isActive: true,
      },
    });
    await writeSuperAuditLog(req, {
      action: existing ? "role_template.upsert" : "role_template.create",
      entityType: "RoleTemplate",
      entityId: created.code,
      before: existing ? { name: existing.name, permissions: existing.permissionsJson } : null,
      after: { code: created.code, name: created.name, permissionCount: permissions.length },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to save role template." });
  }
});

wave4ApprovedRouter.put("/role-templates/:code", requireSuperAdminOnly, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = updateRoleTemplateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid role template update payload.",
        details: parsed.error.issues,
      });
    }
    const db = getRoleTemplateDb(req);
    const existing = await db.roleTemplate.findUnique({ where: { code: req.params.code } });
    if (!existing) return res.status(404).json({ error: "Role template not found." });
    const permissions = parsed.data.permissions !== undefined ? Array.from(new Set(parsed.data.permissions)) : undefined;
    const updated = await db.roleTemplate.update({
      where: { code: existing.code },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.description !== undefined ? { description: parsed.data.description || null } : {}),
        ...(permissions !== undefined ? { permissionsJson: permissions } : {}),
      },
    });
    await writeSuperAuditLog(req, {
      action: "role_template.update",
      entityType: "RoleTemplate",
      entityId: updated.code,
      before: { name: existing.name, permissions: existing.permissionsJson },
      after: { name: updated.name, permissions: updated.permissionsJson },
    });
    return res.json(updated);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to update role template." });
  }
});

wave4ApprovedRouter.delete("/role-templates/:code", requireSuperAdminOnly, async (req: AuthRequest, res: Response) => {
  try {
    const db = getRoleTemplateDb(req);
    const existing = await db.roleTemplate.findUnique({ where: { code: req.params.code } });
    if (!existing) return res.status(404).json({ error: "Role template not found." });
    if (existing.isSystem) {
      return res.status(403).json({ error: "Core system role templates cannot be deleted." });
    }
    await db.roleTemplate.delete({ where: { code: existing.code } });
    await writeSuperAuditLog(req, {
      action: "role_template.delete",
      entityType: "RoleTemplate",
      entityId: existing.code,
      before: { code: existing.code, name: existing.name, permissions: existing.permissionsJson },
    });
    return res.json({ deleted: true, code: existing.code });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to delete role template." });
  }
});

// --- FIX-066: Tenant-Scoped Multi-Role Assignment & Revocation ---
wave4ApprovedRouter.get("/users/:userId/roles", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const aggregated = await resolveAggregatedMultiRoleAssignment(db, tenantId, req.params.userId);
    return res.json({
      userId: req.params.userId,
      roles: aggregated.roles,
      permissions: aggregated.permissionCodes,
      permissionScopes: aggregated.permissionScopes,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to resolve user roles." });
  }
});

wave4ApprovedRouter.put("/users/:userId/roles", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const roleIds = Array.isArray(req.body?.roleIds) ? req.body.roleIds : [];
    const result = await assignMultiRolesToUser(db, {
      tenantId,
      actorId: req.user?.userId || "system",
      actorRoles: req.user?.roles || [],
      actorPermissions: req.user?.permissions || [],
      targetUserId: req.params.userId,
      roleIds,
    });
    return res.json({
      success: true,
      userId: req.params.userId,
      roles: result.roles,
      permissions: result.permissionCodes,
      permissionScopes: result.permissionScopes,
    });
  } catch (err: any) {
    return res.status(err?.statusCode || 400).json({ error: err.message || "Failed to assign roles.", code: err?.code });
  }
});

wave4ApprovedRouter.delete("/users/:userId/roles/:roleId", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const result = await revokeRoleFromUser(db, {
      tenantId,
      actorId: req.user?.userId || "system",
      targetUserId: req.params.userId,
      roleIdToRevoke: req.params.roleId,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(err?.statusCode || 400).json({ error: err.message || "Failed to revoke role." });
  }
});
