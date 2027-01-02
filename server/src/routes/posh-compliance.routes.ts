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
import { resolveSafeTake } from "../lib/pagination";
import { AuditService } from "../services/audit.service";

const HR_POSH_ROLES = [
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "admin",
  "company_admin",
  "hr_admin",
  "hr_manager",
  "hr",
];
const VALID_ICC_ROLES = ["presiding_officer", "internal_member", "external_ngo_member"];
const VALID_POSH_CASE_STATUSES = ["received", "reported", "conciliation", "inquiry_in_progress", "action_taken", "closed"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

async function isActiveIccMember(db: any, tenantId: string, req: AuthRequest): Promise<boolean> {
  const email = String(req.user?.email || "").trim().toLowerCase();
  const emp = await resolveCurrentEmployee(db, tenantId, req);
  if (!emp?.id && !email) return false;
  const member = await db.poshIccMember.findFirst({
    where: {
      tenantId,
      isActive: true,
      OR: [
        ...(emp?.id ? [{ employeeId: emp.id }] : []),
        ...(email ? [{ email: { equals: email, mode: "insensitive" } }] : []),
      ],
    },
    select: { id: true },
  });
  return Boolean(member);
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

    const [iccMembers, cases, calendarTasks, establishments, employees, callerIsIccMember] = await Promise.all([
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (poshIccMember) totals
      db.poshIccMember.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (poshComplaintCase) totals
      db.poshComplaintCase.findMany({
        where: { tenantId },
        include: { complainant: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } },
        orderBy: { reportedAt: "desc" },
      }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (statutoryCalendarTask) totals
      db.statutoryCalendarTask.findMany({
        where: { tenantId },
        include: { establishment: { select: { id: true, name: true, stateCode: true } } },
        orderBy: { dueDate: "asc" },
      }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (establishment) totals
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
      isActiveIccMember(db, tenantId, req),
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

    // FIX-008 (POSH Act 2013 Sec 16): Individual case details are STRICTLY restricted to active ICC members!
    // Non-ICC HR/Tenant Admins receive committee quorum, calendar filings & anonymized aggregate Sec 21 counts only.
    return res.json({
      quorum,
      section21Report,
      iccMembers,
      cases: callerIsIccMember ? enrichedCases : [],
      casesRedactedForConfidentiality: !callerIsIccMember,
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
    const cleanName = String(fullName || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanName || !cleanEmail) {
      return res.status(400).json({ error: "Member full name and email are required." });
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      return res.status(400).json({ error: "Please provide a valid email address." });
    }
    if (!VALID_ICC_ROLES.includes(String(iccRole))) {
      return res.status(400).json({ error: "Invalid ICC role selected." });
    }
    if (iccRole === "external_ngo_member" && !String(organizationName || "").trim()) {
      return res.status(400).json({ error: "External NGO / legal organization name is required for external members." });
    }
    let parsedTermEnd = new Date(Date.now() + 3 * 365 * 86400000);
    if (termEndsAt) {
      parsedTermEnd = new Date(termEndsAt);
      if (Number.isNaN(parsedTermEnd.getTime())) {
        return res.status(400).json({ error: "Invalid term end date." });
      }
    }
    if (employeeId) {
      const empExists = await db.employee.findFirst({ where: { id: String(employeeId), tenantId }, select: { id: true } });
      if (!empExists) return res.status(404).json({ error: "Selected employee not found in this workspace." });
    }
    const created = await db.poshIccMember.create({
      data: {
        tenantId,
        employeeId: employeeId || null,
        fullName: cleanName,
        email: cleanEmail,
        phone: phone ? String(phone).trim() : null,
        iccRole,
        organizationName: organizationName ? String(organizationName).trim() : null,
        termEndsAt: parsedTermEnd,
      },
    });
    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "POSH_ICC_MEMBER_ADDED",
      entityType: "PoshIccMember",
      entityId: created.id,
      newState: { iccRole: created.iccRole, isActive: true },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to add ICC committee member." });
  }
});

hrPoshComplianceRouter.patch("/cases/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();

    // FIX-008 (POSH Act 2013 Sec 16): Strictly restrict POSH case mutations to active ICC members
    const callerIsIccMember = await isActiveIccMember(db, tenantId, req);
    if (!callerIsIccMember) {
      return res.status(403).json({
        error: "Forbidden: Under POSH Act Section 16, only active Internal Committee (ICC) members may access or update POSH cases.",
        code: "POSH_ICC_MEMBER_REQUIRED",
      });
    }
    const { status, findingsSummary, actionRecommended } = req.body;
    if (status && !VALID_POSH_CASE_STATUSES.includes(String(status))) {
      return res.status(400).json({ error: "Invalid POSH case status." });
    }
    const updated = await db.poshComplaintCase.updateMany({
      where: { id: req.params.id, tenantId },
      data: {
        ...(status ? { status } : {}),
        ...(findingsSummary !== undefined ? { findingsSummary: String(findingsSummary || "").trim() || null } : {}),
        ...(actionRecommended !== undefined ? { actionRecommended: String(actionRecommended || "").trim() || null } : {}),
        ...(status === "closed" ? { closedAt: new Date() } : {}),
      },
    });
    if (updated.count === 0) {
      return res.status(404).json({ error: "POSH case not found." });
    }
    // POSH Act 2013 Sec 16: Never log complainant/respondent identities or narrative details.
    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "POSH_CASE_UPDATED",
      entityType: "PoshCase",
      entityId: req.params.id,
      newState: { status: req.body?.status || undefined, redactedPerSec16: true },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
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
    const year = req.body.year != null ? Number(req.body.year) : now.getFullYear();
    const month = req.body.month != null ? Number(req.body.month) : now.getMonth() + 1;
    if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
      return res.status(400).json({ error: "Valid calendar year (2000-2100) and month (1-12) are required." });
    }
    const establishmentId = req.body.establishmentId || null;

    const generated = generateIndiaStatutoryCalendarForMonth(year, month);
    const created = [];
    for (const item of generated) {
      const exists = await db.statutoryCalendarTask.findFirst({
        where: {
          tenantId,
          complianceType: item.complianceType,
          periodLabel: item.periodLabel,
          establishmentId: establishmentId || null,
        },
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
    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "STATUTORY_CALENDAR_GENERATED",
      entityType: "StatutoryCalendarTask",
      entityId: `${tenantId}-calendar`,
      newState: { createdCount: created.length },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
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
    const cleanRef = String(challanRef || "").trim();
    const updated = await db.statutoryCalendarTask.updateMany({
      where: { id: req.params.id, tenantId },
      data: {
        status: "filed",
        challanRef: cleanRef || `TRRN-${Date.now().toString().slice(-8)}`,
        filedBy: actor,
        filedAt: new Date(),
        notes: notes ? String(notes).trim() : undefined,
      },
    });
    if (updated.count === 0) {
      return res.status(404).json({ error: "Statutory calendar task not found." });
    }
    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "STATUTORY_FILING_MARKED_FILED",
      entityType: "StatutoryCalendarTask",
      entityId: req.params.id,
      newState: { status: "filed" },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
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
      take: resolveSafeTake(req),
    });
    const myCases = emp
      ? await db.poshComplaintCase.findMany({
          where: { tenantId, complainantEmployeeId: emp.id },
          orderBy: { reportedAt: "desc" },
          take: resolveSafeTake(req),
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
    // POSH Act 2013 Sec 16: Strictly redact complaint narrative & identities from audit log.
    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: null,
      action: "POSH_CASE_LODGED",
      entityType: "PoshCase",
      entityId: created.id,
      newState: { status: "received", conciliationRequested: Boolean(conciliationRequested), redactedPerSec16: true },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.status(201).json({ caseRecord: created, sla });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to lodge confidential POSH complaint." });
  }
});
