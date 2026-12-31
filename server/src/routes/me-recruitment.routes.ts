import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { getTenantDb } from "../context/tenant-context";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const meRecruitmentRouter = Router();
meRecruitmentRouter.use(requireAuth, resolveTenantContext);

// =========================================================================
// 1. INTERNAL JOB BOARD (/me/recruitment/job-postings)
// =========================================================================
meRecruitmentRouter.get("/job-postings", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();

    const jobs = await db.jobPosting.findMany({
      where: {
        tenantId,
        status: "published",
      },
      include: {
        department: true,
        designation: true,
        branch: true,
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });
    return res.json(jobs);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch internal job postings." });
  }
});

// Apply internally
meRecruitmentRouter.post("/job-postings/:id/apply", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const user = req.user!;
    const userId = user.userId || (user as any).id;
    const db = getTenantDb();

    const employee = await db.employee.findFirst({
      where: { tenantId, userId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
      },
    });

    const job = await db.jobPosting.findFirst({
      where: { id: req.params.id, tenantId, status: "published" },
    });
    if (!job) return res.status(404).json({ error: "Job posting not available for internal application." });

    const candidate = await db.jobCandidate.create({
      data: {
        tenantId,
        jobPostingId: job.id,
        fullName: employee ? `${employee.firstName} ${employee.lastName}` : (user.email.split("@")[0] || "Internal Applicant"),
        email: user.email,
        phone: employee?.phone || null,
        stage: "applied",
        currentCompany: "Internal Employee",
        interviewerNotes: `Internal application by Employee ID ${employee?.id || "N/A"}`,
      },
    });

    return res.status(201).json({ success: true, candidateId: candidate.id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});


// =========================================================================
// 2. MY INTERVIEWS PANEL (/me/recruitment/interviews)
// =========================================================================
meRecruitmentRouter.get("/interviews", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const userId = req.user?.userId || (req.user as any)?.id;
    const db = getTenantDb();

    const employee = await db.employee.findFirst({
      where: { tenantId, userId },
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
    });

    if (!employee) {
      return res.json([]);
    }

    const interviews = await db.jobCandidateInterview.findMany({
      where: {
        tenantId,
        interviewerId: employee.id,
      },
      include: {
        candidate: {
          select: {
            id: true,
            fullName: true,
            email: true,
            resumeUrl: true,
            yearsOfExperience: true,
            currentCompany: true,
            jobPosting: { select: { id: true, title: true, department: true } },
          },
        },
      },
      orderBy: { scheduledAt: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(interviews);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});


// =========================================================================
// 3. MY ONBOARDING TASKS (/me/recruitment/onboarding)
// =========================================================================
meRecruitmentRouter.get("/onboarding", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const userId = req.user?.userId || (req.user as any)?.id;
    const userEmail = req.user?.email ? String(req.user.email).trim() : "";
    const db = getTenantDb();

    const employee = userId
      ? await db.employee.findFirst({ where: { tenantId, userId }, select: { id: true } })
      : null;

    const onboardingFilters: any[] = [];
    if (employee) {
      onboardingFilters.push({ hrOwnerId: employee.id }, { buddyId: employee.id });
    }
    if (userEmail) {
      onboardingFilters.push({ candidate: { email: userEmail } });
    }

    if (onboardingFilters.length === 0) {
      return res.json([]);
    }

    const tasks = await db.candidateOnboardingTask.findMany({
      where: {
        tenantId,
        onboarding: {
          OR: onboardingFilters,
        },
      },
      include: {
        onboarding: {
          include: {
            candidate: true,
          },
        },
      },
      orderBy: { sequence: "asc" },
      take: 50,
    });

    return res.json(tasks);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});


// =========================================================================
// 4. MY ASSESSMENTS (/me/recruitment/assessments)
// =========================================================================
meRecruitmentRouter.get("/assessments", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const userId = req.user?.userId || (req.user as any)?.id;
    const userEmail = req.user?.email ? String(req.user.email).trim() : "";
    const db = getTenantDb();

    const employee = userId
      ? await db.employee.findFirst({ where: { tenantId, userId }, select: { id: true } })
      : null;

    const assessmentFilters: any[] = [];
    if (employee) {
      assessmentFilters.push({ evaluatorId: employee.id });
    }
    if (userEmail) {
      assessmentFilters.push({ candidate: { email: userEmail } });
    }

    if (assessmentFilters.length === 0) {
      return res.json([]);
    }

    const assessments = await db.candidateAssessment.findMany({
      where: {
        tenantId,
        OR: assessmentFilters,
      },
      include: {
        template: true,
        candidate: true,
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return res.json(assessments);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});


// =========================================================================
// 5. MY CAREER & REFERRALS (/me/recruitment/career)
// =========================================================================
meRecruitmentRouter.get("/career", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const userId = req.user?.userId || (req.user as any)?.id;
    const db = getTenantDb();

    const employee = await db.employee.findFirst({
      where: { tenantId, userId },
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
    });

    const referrals = employee
      ? await db.employeeReferral.findMany({
          where: { tenantId, referrerId: employee.id },
          orderBy: { createdAt: "desc" },
          take: resolveSafeTake(req),
          skip: resolveSafeSkip(req, resolveSafeTake(req)),
        })
      : [];

    return res.json({ employee, referrals });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});
