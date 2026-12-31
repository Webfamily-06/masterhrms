import { Router, Response, NextFunction } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { checkTenantEntitlement, requireCoreModule, requireEntitlement } from "../middleware/entitlements";
import { isSuperAdminUser } from "../lib/super-audit";
import { prisma } from "../prisma";
import { SmartReportsService } from "../services/smart-reports.service";
import { RetailReportsService } from "../services/retail-reports.service";
import { resolveStoreScope, StoreScopedRequest } from "../middleware/store-scope.middleware";

export const smartReportsRouter = Router();

// Guard all report routes with Authentication, Tenant Context & Store Scope.
// Core retail reports are authorized under core `commerce` module; BI enterprise reports use `smart-reports` entitlement.
smartReportsRouter.use(requireAuth, resolveTenantContext, resolveStoreScope);

const requireCommerceCore = requireCoreModule("commerce");
const requireSmartReportsAddon = requireEntitlement("smart-reports");

function requireReportEntitlement(reportIdParam?: string) {
  return (req: StoreScopedRequest, res: Response, next: NextFunction) => {
    const id = reportIdParam || String(req.params.reportId || req.query.report || "catalogue");
    if (id === "catalogue") {
      return next();
    }
    if (RetailReportsService.isRetailReport(id)) {
      return requireCommerceCore(req, res, next);
    }
    return requireSmartReportsAddon(req, res, next);
  };
}

/**
 * Role-Based Access Control configuration for Smart Reports & Retail Reports
 */
export const REPORT_ROLES: Record<string, string[]> = {
  "attendance-summary": ["super_admin", "admin", "tenant_admin", "workspace_admin", "company_admin", "owner", "hr_admin", "hr_manager", "store_manager", "manager", "operations_manager"],
  "payroll-sheet": ["super_admin", "admin", "tenant_admin", "workspace_admin", "company_admin", "owner", "hr_admin", "payroll_admin", "payroll_manager", "payroll_officer", "finance_admin", "hr_manager"],
  "leave-report": ["super_admin", "admin", "tenant_admin", "workspace_admin", "company_admin", "owner", "hr_admin", "hr_manager", "store_manager", "manager", "operations_manager"],
  "sales-invoice": ["super_admin", "admin", "tenant_admin", "workspace_admin", "company_admin", "owner", "accountant", "finance_manager", "finance_admin", "store_manager", "sales_manager"],
  "purchase-invoice": ["super_admin", "admin", "tenant_admin", "workspace_admin", "company_admin", "owner", "accountant", "finance_manager", "finance_admin", "store_manager", "inventory_manager"],
  "deal-pipeline": ["super_admin", "admin", "tenant_admin", "workspace_admin", "company_admin", "owner", "sales_admin", "sales_manager", "crm_manager", "sales_rep", "store_manager", "manager"],
  "product-stock": ["super_admin", "admin", "tenant_admin", "workspace_admin", "company_admin", "owner", "inventory_manager", "warehouse_manager", "operations_manager", "store_manager", "manager"],
  "project-progress": ["super_admin", "admin", "tenant_admin", "workspace_admin", "company_admin", "owner", "hr_admin", "hr_manager", "project_manager", "operations_manager", "manager", "team_lead"],
  ...RetailReportsService.getRetailReportRolesMap(),
};

export function getUserRoles(req: AuthRequest): string[] {
  const out: string[] = [];
  if (req.user?.roles && Array.isArray(req.user.roles)) {
    out.push(...req.user.roles);
  }
  if ((req.user as any)?.role) {
    out.push(String((req.user as any).role));
  }
  if (req.user?.workspaceRole) {
    const ws = String(req.user.workspaceRole).trim().toLowerCase();
    out.push(ws, ws.replace(/[\s-]+/g, "_"));
  }
  return out.length > 0 ? Array.from(new Set(out)) : ["employee"];
}

export function checkReportAuthorization(reportId: string, userRoles: string[]): boolean {
  if (reportId === "catalogue") return true;
  const allowed = REPORT_ROLES[reportId];
  if (!allowed) return false;
  return userRoles.some((r) => allowed.includes(r));
}

function requireReportRole(reportId: string) {
  return (req: AuthRequest, res: Response, next: () => void) => {
    const roles = getUserRoles(req);
    if (!checkReportAuthorization(reportId, roles)) {
      return res.status(403).json({
        error: `Forbidden: Insufficient permissions for '${reportId}'. Required roles: ${REPORT_ROLES[reportId]?.join(", ")}`,
      });
    }
    next();
  };
}

const TENANT_WIDE_HR_REPORT_ROLES = new Set([
  "super_admin",
  "admin",
  "tenant_admin",
  "workspace_admin",
  "company_admin",
  "owner",
  "hr_admin",
  "hr_manager",
  "payroll_admin",
  "payroll_manager",
  "payroll_officer",
  "finance_admin",
]);

/**
 * P4-HR08-005: Restrict non-HR managers (`manager`, `store_manager`, `operations_manager`)
 * strictly to their own employee record, direct reports, and departments they head.
 * Returns `null` when the caller has tenant-wide HR/Admin visibility.
 */
async function resolveScopedHrEmployeeIds(
  req: AuthRequest | StoreScopedRequest | undefined,
  tenantId: string
): Promise<string[] | null> {
  if (!req) return null;
  const roles = getUserRoles(req).map((r) => String(r).toLowerCase().trim());
  if (roles.some((r) => TENANT_WIDE_HR_REPORT_ROLES.has(r))) {
    return null;
  }

  const userId = req.user?.userId || (req.user as any)?.id;
  if (!userId) return [];

  const callerEmp = await prisma.employee.findFirst({
    where: { tenantId, userId },
    select: { id: true, departmentId: true },
  });
  if (!callerEmp) return [];

  const directReports = await prisma.employee.findMany({
    where: { tenantId, managerId: callerEmp.id },
    select: { id: true },
  });

  let managedDeptEmpIds: string[] = [];
  if (typeof prisma.department?.findMany === "function") {
    const managedDepts = await prisma.department.findMany({
      where: { tenantId, headEmployeeId: callerEmp.id },
      select: { id: true },
    });
    const managedDeptIds = managedDepts.map((d: any) => d.id).filter(Boolean);
    if (managedDeptIds.length > 0) {
      const deptEmps = await prisma.employee.findMany({
        where: { tenantId, departmentId: { in: managedDeptIds } },
        select: { id: true },
      });
      managedDeptEmpIds = deptEmps.map((e: any) => e.id);
    }
  }

  return Array.from(
    new Set([callerEmp.id, ...directReports.map((d: any) => d.id), ...managedDeptEmpIds])
  );
}

async function fetchReportData(
  reportId: string,
  tenantId: string,
  query: any,
  req?: StoreScopedRequest,
  options: { isExport?: boolean } = {}
) {
  if (RetailReportsService.isRetailReport(reportId)) {
    return RetailReportsService.generateReport(reportId, tenantId, {
      ...query,
      warehouseId: query?.warehouseId || req?.storeScope?.activeWarehouseId || undefined,
      allowedWarehouseIds: req?.storeScope?.allowedWarehouseIds || undefined,
    });
  }
  const enrichedQuery: any = { ...query, isExport: Boolean(options.isExport) };
  if (reportId === "attendance-summary" || reportId === "leave-report") {
    const scopedIds = await resolveScopedHrEmployeeIds(req, tenantId);
    if (scopedIds !== null) {
      if (query?.employeeId && !scopedIds.includes(String(query.employeeId))) {
        const err: any = new Error("Forbidden: You can only report on your direct reports or managed department.");
        err.status = 403;
        throw err;
      }
      enrichedQuery.allowedEmployeeIds = scopedIds;
    }
  } else if (reportId === "project-progress") {
    const scopedIds = await resolveScopedHrEmployeeIds(req, tenantId);
    if (scopedIds !== null) {
      enrichedQuery.allowedOwnerIds = scopedIds;
      if (req?.user?.userId && !scopedIds.includes(req.user.userId)) {
        enrichedQuery.allowedOwnerIds = [...scopedIds, req.user.userId];
      }
      if (typeof prisma.department?.findMany === "function" && scopedIds.length > 0) {
        const callerEmp = await prisma.employee.findFirst({
          where: { tenantId, userId: req?.user?.userId || "" },
          select: { id: true, departmentId: true },
        });
        const managedDepts = callerEmp
          ? await prisma.department.findMany({
              where: { tenantId, headEmployeeId: callerEmp.id },
              select: { id: true },
            }).catch(() => [])
          : [];
        enrichedQuery.allowedDepartmentIds = Array.from(
          new Set(
            [
              callerEmp?.departmentId,
              ...managedDepts.map((d: any) => d.id),
            ].filter(Boolean)
          )
        );
      }
    }
  }

  switch (reportId) {
    case "attendance-summary":
      return SmartReportsService.getAttendanceSummary(tenantId, enrichedQuery);
    case "payroll-sheet":
      return SmartReportsService.getPayrollSheet(tenantId, enrichedQuery);
    case "leave-report":
      return SmartReportsService.getLeaveReport(tenantId, enrichedQuery);
    case "sales-invoice":
      return SmartReportsService.getSalesInvoiceReport(tenantId, enrichedQuery);
    case "purchase-invoice":
      return SmartReportsService.getPurchaseInvoiceReport(tenantId, enrichedQuery);
    case "deal-pipeline":
      return SmartReportsService.getDealPipelineReport(tenantId, enrichedQuery);
    case "product-stock":
      return SmartReportsService.getProductStockReport(tenantId, enrichedQuery);
    case "project-progress":
      return SmartReportsService.getProjectProgressReport(tenantId, enrichedQuery);
    case "catalogue":
      return getFilteredCatalogueCards(tenantId, req ? isSuperAdminUser(req) : false);
    default:
      return null;
  }
}

async function getFilteredCatalogueCards(tenantId: string, isSuperAdmin: boolean) {
  const [hrmsEnt, commerceEnt, financeEnt, crmEnt, inventoryEnt, projectsEnt] = await Promise.all([
    checkTenantEntitlement(tenantId, "hrms", isSuperAdmin),
    checkTenantEntitlement(tenantId, "commerce", isSuperAdmin),
    checkTenantEntitlement(tenantId, "finance", isSuperAdmin),
    checkTenantEntitlement(tenantId, "crm", isSuperAdmin),
    checkTenantEntitlement(tenantId, "inventory", isSuperAdmin),
    checkTenantEntitlement(tenantId, "projects", isSuperAdmin),
  ]);

  const isCardEntitled = (cardId: string): boolean => {
    switch (cardId) {
      case "attendance-summary":
      case "payroll-sheet":
      case "leave-report":
        return hrmsEnt.entitled;
      case "sales-invoice":
      case "purchase-invoice":
        return financeEnt.entitled || commerceEnt.entitled;
      case "deal-pipeline":
        return crmEnt.entitled;
      case "product-stock":
        return inventoryEnt.entitled || commerceEnt.entitled;
      case "project-progress":
        return projectsEnt.entitled;
      default:
        return commerceEnt.entitled;
    }
  };

  const [coreCards, retailCards] = await Promise.all([
    SmartReportsService.getCatalogueOverview(tenantId),
    commerceEnt.entitled ? RetailReportsService.getRetailCatalogueCards(tenantId) : Promise.resolve([]),
  ]);

  return [
    ...coreCards.filter((card) => isCardEntitled(card.id)),
    ...retailCards,
  ];
}

// GET /api/smart-reports/catalogue — filters by tenant's enabled modules so pure-HRMS tenants work cleanly
smartReportsRouter.get("/catalogue", async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const cards = await getFilteredCatalogueCards(tenantId, isSuperAdminUser(req));
    return res.json({ success: true, data: cards });
  } catch (error: any) {
    console.error("SmartReports Catalogue Error:", error);
    return res.status(500).json({ error: error.message || "Failed to fetch catalogue" });
  }
});

// Dedicated report endpoints with entitlement + granular role protection
smartReportsRouter.get("/attendance-summary", requireReportEntitlement("attendance-summary"), requireReportRole("attendance-summary"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const data = await fetchReportData("attendance-summary", tenantId, req.query, req);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(error?.status || 500).json({ error: error.message || "Failed to fetch attendance summary" });
  }
});

smartReportsRouter.get("/payroll-sheet", requireReportEntitlement("payroll-sheet"), requireReportRole("payroll-sheet"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const data = await fetchReportData("payroll-sheet", tenantId, req.query, req);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(error?.status || 500).json({ error: error.message || "Failed to fetch payroll sheet" });
  }
});

smartReportsRouter.get("/leave-report", requireReportEntitlement("leave-report"), requireReportRole("leave-report"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const data = await fetchReportData("leave-report", tenantId, req.query, req);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(error?.status || 500).json({ error: error.message || "Failed to fetch leave report" });
  }
});

smartReportsRouter.get("/sales-invoice", requireReportEntitlement("sales-invoice"), requireReportRole("sales-invoice"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const data = await SmartReportsService.getSalesInvoiceReport(tenantId, req.query);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to fetch sales invoice report" });
  }
});

smartReportsRouter.get("/purchase-invoice", requireReportEntitlement("purchase-invoice"), requireReportRole("purchase-invoice"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const data = await SmartReportsService.getPurchaseInvoiceReport(tenantId, req.query);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to fetch purchase invoice report" });
  }
});

smartReportsRouter.get("/deal-pipeline", requireReportEntitlement("deal-pipeline"), requireReportRole("deal-pipeline"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const data = await SmartReportsService.getDealPipelineReport(tenantId, req.query);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to fetch deal pipeline report" });
  }
});

smartReportsRouter.get("/product-stock", requireReportEntitlement("product-stock"), requireReportRole("product-stock"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const data = await SmartReportsService.getProductStockReport(tenantId, req.query);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to fetch product stock report" });
  }
});

smartReportsRouter.get("/project-progress", requireReportEntitlement("project-progress"), requireReportRole("project-progress"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const data = await fetchReportData("project-progress", tenantId, req.query, req);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(error?.status || 500).json({ error: error.message || "Failed to fetch project progress report" });
  }
});

// GET /api/smart-reports/export (query param: ?report=...&format=csv|json)
smartReportsRouter.get("/export", requireReportEntitlement(), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const report = (req.query.report as string) || "catalogue";
    const format = ((req.query.format as string) || "json").toLowerCase();

    // Enforce identical least-privilege authorization on exports
    const userRoles = getUserRoles(req);
    if (!checkReportAuthorization(report, userRoles)) {
      return res.status(403).json({
        error: `Forbidden: Insufficient permissions to export '${report}'. Required roles: ${REPORT_ROLES[report]?.join(", ")}`,
      });
    }

    const exportData = await fetchReportData(report, tenantId, req.query, req, { isExport: true });
    if (!exportData) {
      return res.status(404).json({ error: `Report '${report}' not found.` });
    }

    if (format === "csv") {
      const csv = SmartReportsService.generateCsv(report, exportData);
      res.setHeader("Content-Disposition", `attachment; filename="${report}-${Date.now()}.csv"`);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      return res.send(csv);
    }

    res.setHeader("Content-Disposition", `attachment; filename="${report}-${Date.now()}.json"`);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.send(JSON.stringify(exportData, null, 2));
  } catch (error: any) {
    return res.status(error?.status || 500).json({ error: error.message || "Failed to export report" });
  }
});

// GET /api/smart-reports/report/:reportId (alias compatibility)
smartReportsRouter.get("/report/:reportId", requireReportEntitlement(), async (req: StoreScopedRequest, res: Response) => {
  const { reportId } = req.params;
  const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
  try {
    if (!REPORT_ROLES[reportId] && reportId !== "catalogue") {
      return res.status(404).json({ error: `Report '${reportId}' not found.` });
    }
    const userRoles = getUserRoles(req);
    if (!checkReportAuthorization(reportId, userRoles)) {
      return res.status(403).json({
        error: `Forbidden: Insufficient permissions for '${reportId}'. Required roles: ${REPORT_ROLES[reportId]?.join(", ")}`,
      });
    }

    const data = await fetchReportData(reportId, tenantId, req.query, req);
    if (!data) {
      return res.status(404).json({ error: `Report '${reportId}' not found.` });
    }
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(error?.status || 500).json({ error: error.message || "Failed to fetch report" });
  }
});

// GET /api/smart-reports/export/:reportId (alias compatibility with ?format=csv|json)
smartReportsRouter.get("/export/:reportId", requireReportEntitlement(), async (req: StoreScopedRequest, res: Response) => {
  const { reportId } = req.params;
  const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
  const format = ((req.query.format as string) || "json").toLowerCase();
  try {
    if (!REPORT_ROLES[reportId] && reportId !== "catalogue") {
      return res.status(404).json({ error: `Report '${reportId}' not found.` });
    }
    const userRoles = getUserRoles(req);
    if (!checkReportAuthorization(reportId, userRoles)) {
      return res.status(403).json({
        error: `Forbidden: Insufficient permissions to export '${reportId}'. Required roles: ${REPORT_ROLES[reportId]?.join(", ")}`,
      });
    }

    const exportData = await fetchReportData(reportId, tenantId, req.query, req, { isExport: true });
    if (!exportData) {
      return res.status(404).json({ error: `Report '${reportId}' not found.` });
    }

    if (format === "csv") {
      const csv = SmartReportsService.generateCsv(reportId, exportData);
      res.setHeader("Content-Disposition", `attachment; filename="${reportId}-${Date.now()}.csv"`);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      return res.send(csv);
    }

    res.setHeader("Content-Disposition", `attachment; filename="${reportId}-${Date.now()}.json"`);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.send(JSON.stringify(exportData, null, 2));
  } catch (error: any) {
    return res.status(error?.status || 500).json({ error: error.message || "Failed to export report" });
  }
});

// FIX-063: Single canonical dynamic endpoint placed AFTER static routes
smartReportsRouter.get("/:reportId", requireReportEntitlement(), async (req: StoreScopedRequest, res: Response) => {
  const { reportId } = req.params;
  const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
  try {
    if (!REPORT_ROLES[reportId]) {
      return res.status(404).json({ error: `Report '${reportId}' not found.` });
    }
    const userRoles = getUserRoles(req);
    if (!checkReportAuthorization(reportId, userRoles)) {
      return res.status(403).json({
        error: `Forbidden: Insufficient permissions for '${reportId}'. Required roles: ${REPORT_ROLES[reportId]?.join(", ")}`,
      });
    }
    const data = await fetchReportData(reportId, tenantId, req.query, req);
    if (!data) return res.status(404).json({ error: `Report '${reportId}' not found.` });
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(error?.status || 500).json({ error: error.message || "Failed to fetch report" });
  }
});

