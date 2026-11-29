import { Router, Response } from "express";
import crypto from "crypto";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { getTenantDb } from "../context/tenant-context";
import {
  computePoshInquiryDeadline,
  generateIndiaStatutoryCalendarForMonth,
  validateIccCommitteeQuorum,
} from "../services/wave2-enterprise-engine.service";

const HR_POSH_ROLES = ["super_admin", "tenant_admin", "company_admin", "hr_admin", "hr_manager", "hr"];

function requirePoshAdmin(req: AuthRequest, res: Response, next: any) {
  const roles = req.user?.roles || [];
  if (roles.some((r) => HR_POSH_ROLES.includes(r))) return next();
  return res.status(403).json({ error: "Forbidden: HR or ICC Admin role required." });
}

async function resolveCurrentEmployee(db: any, tenantId: string, req: AuthRequest) {
  const userId = req.user?.userId || (req.user as any)?.id;
  const email = req.user?.email;
  return db.employee.findFirst({
    where: { tenantId, OR: [...(userId ? [{ userId }] : []), ...(email ? [{ email }] : [])] },
    select: { id: true, employeeCode: true, firstName: true, lastName: true },
  });
}

// =========================================================================
// HR POSH / ICC & STATUTORY COMPLIANCE CALENDAR (/api/hr/posh-compliance)
// =========================================================================

export const hrPoshComplianceRouter = Router();
hrPoshComplianceRouter.use(requireAuth, resolveTenantContext, requireAddon("posh-compliance"), requirePoshAdmin);

hrPoshComplianceRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();

    const [iccMembers, cases, calendarTasks, establishments, employees] = await Promise.all([
      db.poshIccMember.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
      db.poshComplaintCase.findMany({
        where: { tenantId },
        include: { complainant: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } },
        orderBy: { reportedAt: "desc" },
      }),
      db.statutoryCalendarTask.findMany({
        where: { tenantId },
        include: { establishment: { select: { id: true, name: true, stateCode: true } } },
        orderBy: { dueDate: "asc" },
      }),
      db.establishment.findMany({
        where: { tenantId },
        select: { id: true, name: true, stateCode: true },
        orderBy: { name: "asc" },
      }),
      db.employee.findMany({
        where: { tenantId, status: { not: "terminated" } },
        select: { id: true, employeeCode: true, firstName: true, lastName: true, email: true },
        orderBy: { firstName: "asc" },
        take: 200,
      }),
    ]);

    const quorum = validateIccCommitteeQuorum(iccMembers);
    const enrichedCases = cases.map((c: any) => ({
      ...c,
      complainant: c.isAnonymous ? null : c.complainant,
      sla: computePoshInquiryDeadline(c.reportedAt),
    }));

    const currentYear = new Date().getFullYear();
    const yearCases = enrichedCases.filter((c: any) => new Date(c.reportedAt).getFullYear() === currentYear);
    const section21Report = {
      calendarYear: currentYear,
      complaintsReceived: yearCases.length,
      complaintsDisposed: yearCases.filter((c: any) => ["action_taken", "closed"].includes(c.status)).length,
      pendingBeyond90Days: yearCases.filter((c: any) => !["action_taken", "closed"].includes(c.status) && c.sla.isOverdue).length,
      iccQuorumCompliant: quorum.isCompliant,
    };

    return res.json({
      quorum,
      section21Report,
      iccMembers,
      cases: enrichedCases,
      calendarTasks,
      establishments,
      employees,
      stats: {
        activeIccMembers: iccMembers.filter((m: any) => m.isActive).length,
        openPoshCases: enrichedCases.filter((c: any) => !["closed"].includes(c.status)).length,
        upcomingFilings: calendarTasks.filter((t: any) => t.status !== "filed").length,
        filedTasks: calendarTasks.filter((t: any) => t.status === "filed").length,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load POSH & Statutory Calendar overview." });
  }
});

hrPoshComplianceRouter.post("/icc-members", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const { employeeId, fullName, email, phone, iccRole = "internal_member", organizationName, termEndsAt } = req.body;
    if (!fullName?.trim() || !email?.trim()) {
      return res.status(400).json({ error: "Member full name and email are required." });
    }
    const created = await db.poshIccMember.create({
      data: {
        tenantId,
        employeeId: employeeId || null,
        fullName: String(fullName).trim(),
        email: String(email).trim().toLowerCase(),
        phone: phone || null,
        iccRole,
        organizationName: organizationName || null,
        termEndsAt: termEndsAt ? new Date(termEndsAt) : new Date(Date.now() + 3 * 365 * 86400000),
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to add ICC committee member." });
  }
});

hrPoshComplianceRouter.patch("/cases/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const { status, findingsSummary, actionRecommended } = req.body;
    const updated = await db.poshComplaintCase.updateMany({
      where: { id: req.params.id, tenantId },
      data: {
        ...(status ? { status } : {}),
        ...(findingsSummary !== undefined ? { findingsSummary } : {}),
        ...(actionRecommended !== undefined ? { actionRecommended } : {}),
        ...(status === "closed" ? { closedAt: new Date() } : {}),
      },
    });
    return res.json({ updatedCount: updated.count });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update POSH case." });
  }
});

hrPoshComplianceRouter.post("/calendar/generate-month", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const now = new Date();
    const year = Number(req.body.year || now.getFullYear());
    const month = Number(req.body.month || now.getMonth() + 1);
    const establishmentId = req.body.establishmentId || null;

    const generated = generateIndiaStatutoryCalendarForMonth(year, month);
    const created = [];
    for (const item of generated) {
      const exists = await db.statutoryCalendarTask.findFirst({
        where: { tenantId, complianceType: item.complianceType, periodLabel: item.periodLabel },
      });
      if (!exists) {
        const row = await db.statutoryCalendarTask.create({
          data: {
            tenantId,
            establishmentId,
            complianceType: item.complianceType,
            title: item.title,
            periodLabel: item.periodLabel,
            dueDate: item.dueDate,
            status: "upcoming",
          },
        });
        created.push(row);
      }
    }
    return res.status(201).json({ createdCount: created.length, tasks: created });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate statutory calendar tasks." });
  }
});

hrPoshComplianceRouter.post("/calendar/:id/mark-filed", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actor = req.user?.email || req.user?.userId || "Compliance Admin";
    const db = getTenantDb();
    const { challanRef, notes } = req.body;
    const updated = await db.statutoryCalendarTask.updateMany({
      where: { id: req.params.id, tenantId },
      data: {
        status: "filed",
        challanRef: challanRef || `TRRN-${Date.now().toString().slice(-8)}`,
        filedBy: actor,
        filedAt: new Date(),
        notes: notes || undefined,
      },
    });
    return res.json({ updatedCount: updated.count });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to mark filing completed." });
  }
});

// =========================================================================
// EMPLOYEE CONFIDENTIAL POSH REPORTING PORTAL (/api/me/posh)
// =========================================================================

export const mePoshRouter = Router();
mePoshRouter.use(requireAuth, resolveTenantContext, requireAddon("posh-compliance"));

mePoshRouter.get("/my-cases", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    const iccMembers = await db.poshIccMember.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, fullName: true, email: true, iccRole: true, organizationName: true },
    });
    const myCases = emp
      ? await db.poshComplaintCase.findMany({
          where: { tenantId, complainantEmployeeId: emp.id },
          orderBy: { reportedAt: "desc" },
        })
      : [];
    return res.json({
      iccMembers,
      myCases: myCases.map((c: any) => ({ ...c, sla: computePoshInquiryDeadline(c.reportedAt) })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load POSH portal." });
  }
});

mePoshRouter.post("/cases", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    const { respondentName, incidentDate, summary, isAnonymous = false, conciliationRequested = false } = req.body;
    if (!respondentName?.trim() || !summary?.trim()) {
      return res.status(400).json({ error: "Respondent name and incident summary are required." });
    }

    const reportedAt = new Date();
    const sla = computePoshInquiryDeadline(reportedAt);
    const caseCode = `POSH-${reportedAt.getFullYear()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    const created = await db.poshComplaintCase.create({
      data: {
        tenantId,
        caseCode,
        complainantEmployeeId: emp?.id || null,
        isAnonymous: Boolean(isAnonymous),
        respondentName: String(respondentName).trim(),
        incidentDate: incidentDate ? new Date(incidentDate) : reportedAt,
        reportedAt,
        inquiryDeadlineAt: sla.inquiryDeadlineAt,
        summary: String(summary).trim(),
        conciliationRequested: Boolean(conciliationRequested),
        status: "received",
      },
    });
    return res.status(201).json({ caseRecord: created, sla });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to lodge confidential POSH complaint." });
  }
});
