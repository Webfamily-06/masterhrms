import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth.js";
import { resolveTenantContext } from "../middleware/tenant-context.middleware.js";
import { getTenantDb } from "../context/tenant-context.js";
import { TrainingService } from "../services/training.service.js";
import { meLmsRouter } from "./alumni-lms.routes.js";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const meTrainingRouter = Router();
meTrainingRouter.use(requireAuth, resolveTenantContext);
meTrainingRouter.use("/lms", meLmsRouter);

async function resolveEmployee(req: AuthRequest) {
  const tenantId = req.user?.tenantId!;
  const user = req.user!;
  const userId = user.userId || (user as any).id;
  if (!tenantId || !userId) return null;
  const db = getTenantDb();
  return await db.employee.findFirst({
    where: {
      tenantId,
      userId,
      status: { notIn: ["terminated", "inactive"] },
    },
    select: {
      id: true,
      employeeCode: true,
      firstName: true,
      lastName: true,
      email: true,
    },
  });
}

// My Trainings (Enrollments)
meTrainingRouter.get("/trainings", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json([]);

    const enrollments = await TrainingService.getEmployeeTrainings(tenantId, employee.id);
    return res.json(enrollments);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// My Sessions / Available Sessions
meTrainingRouter.get("/sessions", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json([]);

    const sessions = await TrainingService.getEmployeeSessions(tenantId, employee.id);
    return res.json(sessions);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Browse Programs (M-P0-26: always include normalized `name` alongside `title`)
meTrainingRouter.get("/programs", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const programs = await TrainingService.listPrograms(
      tenantId,
      req.query.category as string,
      req.query.search as string
    );
    const normalized = (programs || []).map((p: any) => ({
      ...p,
      name: p.name || p.title || "Untitled Program",
      title: p.title || p.name || "Untitled Program",
    }));
    return res.json(normalized);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Self-Register for a Session
meTrainingRouter.post("/sessions/:id/register", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(403).json({ error: "Employee profile not found" });

    const registration = await TrainingService.registerSession(tenantId, req.params.id, employee.id);
    return res.status(201).json(registration);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// Self-update training progress (M-P0-06: enforce enrollment ownership & disallow arbitrary self-scoring/auto-certification)
meTrainingRouter.patch("/trainings/:id/progress", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(403).json({ error: "Employee profile not found" });

    const updated = await TrainingService.updateProgress(
      tenantId,
      req.params.id,
      req.body?.progress,
      undefined,
      {
        expectedEmployeeId: employee.id,
        allowSelfScore: false,
      }
    );
    return res.json(updated);
  } catch (err: any) {
    const status = err?.statusCode || (err?.code === "FORBIDDEN" ? 403 : err?.code === "NOT_FOUND" ? 404 : 400);
    return res.status(status).json({ error: err.message || "Failed to update training progress." });
  }
});

// My Certifications (strictly scoped to caller employee, safe employee projection)
meTrainingRouter.get("/certifications", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json([]);

    const db = getTenantDb();
    const certs = await db.courseEnrollment.findMany({
      where: {
        tenantId,
        employeeId: employee.id,
        certificateId: { not: null },
      },
      include: {
        course: true,
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
            position: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { certifiedAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });
    return res.json(certs);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});
