import { Router, Response } from "express";
import crypto from "crypto";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { getTenantDb } from "../context/tenant-context";
import {
  INDIA_STATE_MIN_DAILY_WAGES,
  evaluateClraWorkerCompliance,
} from "../services/wave2-enterprise-engine.service";

const HR_CLRA_ROLES = [
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "admin",
  "company_admin",
  "hr_admin",
  "hr_manager",
  "hr",
];
const VALID_CLRA_SKILLS = ["unskilled", "semi_skilled", "skilled", "highly_skilled"];

function requireClraAdmin(req: AuthRequest, res: Response, next: any) {
  const roles = req.user?.roles || [];
  if (roles.some((r) => HR_CLRA_ROLES.includes(r))) return next();
  return res.status(403).json({ error: "Forbidden: HR or Plant Compliance Admin role required." });
}

export const hrClraRouter = Router();
hrClraRouter.use(requireAuth, resolveTenantContext, requireAddon("clra-management"), requireClraAdmin);

hrClraRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();

    const [agencies, workers, establishments] = await Promise.all([
      db.contractorAgency.findMany({
        where: { tenantId },
        include: {
          establishment: { select: { id: true, name: true, stateCode: true, clraLicenceNo: true } },
          _count: { select: { workers: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.contractWorker.findMany({
        where: { tenantId },
        include: {
          contractorAgency: { select: { id: true, agencyName: true, clraLicenseNumber: true } },
          establishment: { select: { id: true, name: true, stateCode: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.establishment.findMany({
        where: { tenantId },
        select: { id: true, name: true, stateCode: true, clraLicenceNo: true },
        orderBy: { name: "asc" },
      }),
    ]);

    const now = new Date();
    const enrichedWorkers = workers.map((w: any) => {
      const audit = evaluateClraWorkerCompliance({
        dailyWageInr: Number(w.dailyWageInr),
        workStateCode: w.workStateCode,
        skillCategory: w.skillCategory,
        gatePassValidUntil: w.gatePassValidUntil,
        asOfDate: now,
      });
      return {
        ...w,
        audit,
        estimatedMonthlyWageInr: Math.round(Number(w.dailyWageInr || 0) * Number(w.daysWorkedCurrentMonth || 0)),
      };
    });

    const nonCompliantWages = enrichedWorkers.filter((w: any) => !w.audit.wageCompliant).length;
    const expiredGatePasses = enrichedWorkers.filter((w: any) => !w.audit.gatePassValid).length;
    const expiringLicenses = agencies.filter(
      (a: any) => new Date(a.licenseValidUntil).getTime() - now.getTime() < 30 * 86400000
    ).length;

    return res.json({
      stats: {
        totalAgencies: agencies.length,
        totalWorkers: enrichedWorkers.length,
        nonCompliantWages,
        expiredGatePasses,
        expiringLicenses,
        monthlyContractWageBillInr: enrichedWorkers.reduce((s: number, w: any) => s + w.estimatedMonthlyWageInr, 0),
      },
      agencies,
      workers: enrichedWorkers,
      establishments,
      minWageBenchmarks: INDIA_STATE_MIN_DAILY_WAGES,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load CLRA management overview." });
  }
});

hrClraRouter.post("/agencies", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const {
      establishmentId,
      agencyName,
      contactPerson,
      phone,
      email,
      gstin,
      clraLicenseNumber,
      licenseValidUntil,
      maxLicensedWorkers = 50,
      epfSubCode,
      esicSubCode,
    } = req.body;

    if (!agencyName?.trim() || !contactPerson?.trim() || !clraLicenseNumber?.trim()) {
      return res.status(400).json({ error: "Agency name, contact person, and CLRA license number are required." });
    }
    const parsedMaxWorkers = Math.round(Number(maxLicensedWorkers));
    if (!Number.isFinite(parsedMaxWorkers) || parsedMaxWorkers < 1 || parsedMaxWorkers > 100000) {
      return res.status(400).json({ error: "Licensed worker cap must be a positive integer (1 to 100,000)." });
    }
    let parsedValidUntil = new Date(Date.now() + 365 * 86400000);
    if (licenseValidUntil) {
      parsedValidUntil = new Date(licenseValidUntil);
      if (Number.isNaN(parsedValidUntil.getTime())) {
        return res.status(400).json({ error: "Invalid CLRA license expiry date." });
      }
    }

    const created = await db.contractorAgency.create({
      data: {
        tenantId,
        establishmentId: establishmentId || null,
        agencyName: String(agencyName).trim(),
        contactPerson: String(contactPerson).trim(),
        phone: String(phone || "—").trim(),
        email: email ? String(email).trim().toLowerCase() : null,
        gstin: gstin ? String(gstin).trim().toUpperCase() : null,
        clraLicenseNumber: String(clraLicenseNumber).trim().toUpperCase(),
        licenseValidUntil: parsedValidUntil,
        maxLicensedWorkers: parsedMaxWorkers,
        epfSubCode: epfSubCode ? String(epfSubCode).trim() : null,
        esicSubCode: esicSubCode ? String(esicSubCode).trim() : null,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to register contractor agency." });
  }
});

hrClraRouter.post("/workers", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const {
      contractorAgencyId,
      establishmentId,
      fullName,
      phone,
      aadhaarMasked,
      skillCategory = "semi_skilled",
      workStateCode = "TN",
      dailyWageInr,
      gatePassValidUntil,
      daysWorkedCurrentMonth = 26,
    } = req.body;

    const parsedWage = Number(dailyWageInr);
    const parsedDays = Math.round(Number(daysWorkedCurrentMonth ?? 0));
    if (!contractorAgencyId || !fullName?.trim() || !Number.isFinite(parsedWage) || parsedWage <= 0) {
      return res.status(400).json({ error: "Contractor agency, worker full name, and a positive daily wage are required." });
    }
    if (!Number.isFinite(parsedDays) || parsedDays < 0 || parsedDays > 31) {
      return res.status(400).json({ error: "Days worked must be a whole number between 0 and 31." });
    }
    if (!VALID_CLRA_SKILLS.includes(String(skillCategory))) {
      return res.status(400).json({ error: "Invalid skill category selected." });
    }

    const agency = await db.contractorAgency.findFirst({
      where: { id: contractorAgencyId, tenantId },
      include: { _count: { select: { workers: true } } },
    });
    if (!agency) return res.status(404).json({ error: "Contractor agency not found." });
    if (agency._count.workers >= agency.maxLicensedWorkers) {
      return res.status(400).json({
        error: `CLRA License worker cap exceeded (${agency._count.workers}/${agency.maxLicensedWorkers}). Renew license capacity first.`,
      });
    }

    const passExpiry = gatePassValidUntil
      ? new Date(gatePassValidUntil)
      : new Date(Date.now() + 180 * 86400000);
    if (Number.isNaN(passExpiry.getTime())) {
      return res.status(400).json({ error: "Invalid gate pass validity date." });
    }

    const audit = evaluateClraWorkerCompliance({
      dailyWageInr: parsedWage,
      workStateCode,
      skillCategory,
      gatePassValidUntil: passExpiry,
    });

    const workerCode = `CW-${new Date().getFullYear()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const gatePassNumber = `GP-${String(workStateCode).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const created = await db.contractWorker.create({
      data: {
        tenantId,
        contractorAgencyId,
        establishmentId: establishmentId || agency.establishmentId || null,
        workerCode,
        fullName: String(fullName).trim(),
        phone: phone ? String(phone).trim() : null,
        aadhaarMasked: aadhaarMasked || null,
        skillCategory,
        workStateCode: String(workStateCode).toUpperCase(),
        dailyWageInr: parsedWage,
        statutoryMinDailyWageInr: audit.statutoryMinDailyWageInr,
        wageCompliant: audit.wageCompliant,
        gatePassNumber,
        gatePassValidUntil: passExpiry,
        daysWorkedCurrentMonth: parsedDays,
      },
    });
    return res.status(201).json({ worker: created, audit });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to register contract worker." });
  }
});

hrClraRouter.post("/workers/:id/attendance", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const { daysWorkedCurrentMonth, dailyWageInr } = req.body;
    const worker = await db.contractWorker.findFirst({ where: { id: req.params.id, tenantId } });
    if (!worker) return res.status(404).json({ error: "Contract worker not found." });

    const nextWage = dailyWageInr != null ? Number(dailyWageInr) : Number(worker.dailyWageInr);
    if (!Number.isFinite(nextWage) || nextWage <= 0) {
      return res.status(400).json({ error: "Daily wage must be a positive number." });
    }
    const nextDays =
      daysWorkedCurrentMonth != null ? Math.round(Number(daysWorkedCurrentMonth)) : worker.daysWorkedCurrentMonth;
    if (!Number.isFinite(nextDays) || nextDays < 0 || nextDays > 31) {
      return res.status(400).json({ error: "Days worked must be between 0 and 31." });
    }
    const audit = evaluateClraWorkerCompliance({
      dailyWageInr: nextWage,
      workStateCode: worker.workStateCode,
      skillCategory: worker.skillCategory,
      gatePassValidUntil: worker.gatePassValidUntil,
    });

    const updated = await db.contractWorker.update({
      where: { id: worker.id },
      data: {
        daysWorkedCurrentMonth: nextDays,
        dailyWageInr: nextWage,
        statutoryMinDailyWageInr: audit.statutoryMinDailyWageInr,
        wageCompliant: audit.wageCompliant,
      },
    });
    return res.json({ worker: updated, audit });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update contract worker attendance/wage." });
  }
});
