import { Router, Request, Response } from "express";
import {
  DuplicateApplicationError,
  JobBoardError,
  JobBoardService,
} from "../services/job-board.service";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";

export const jobBoardRouter = Router();

/**
 * GET /api/job-board/public/:tenantId
 * Public discovery endpoint for active job postings
 */
jobBoardRouter.get("/public/:tenantId", async (req: Request, res: Response) => {
  try {
    const { tenantId } = req.params;
    const { departmentId, location, search } = req.query;

    const jobs = await JobBoardService.listPublishedJobs(tenantId, {
      departmentId: departmentId ? String(departmentId) : undefined,
      location: location ? String(location) : undefined,
      search: search ? String(search) : undefined,
    });

    return res.json({ jobs, total: jobs.length });
  } catch (err: any) {
    console.error("[job-board:public:list] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load public job postings." });
  }
});

/**
 * GET /api/job-board/public/:tenantId/track/:trackingId
 * Public sanitized candidate tracking portal endpoint (optional ?email= verification)
 */
jobBoardRouter.get("/public/:tenantId/track/:trackingId", async (req: Request, res: Response) => {
  try {
    const { tenantId, trackingId } = req.params;
    const email = req.query?.email ? String(req.query.email) : undefined;

    const tracking = await JobBoardService.trackApplicationByCode(tenantId, trackingId, email);
    if (!tracking) {
      return res.status(404).json({
        error: "Application not found for the provided tracking ID.",
        code: "APPLICATION_NOT_FOUND",
      });
    }

    return res.json(tracking);
  } catch (err: any) {
    if (err instanceof JobBoardError) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    console.error("[job-board:public:track] error:", err);
    return res.status(500).json({ error: err.message || "Failed to track application status." });
  }
});

/**
 * POST /api/job-board/public/:tenantId/apply/:jobPostingId
 * Public candidate application submission with deduplication (409) & deterministic Tracking ID
 */
jobBoardRouter.post("/public/:tenantId/apply/:jobPostingId", async (req: Request, res: Response) => {
  try {
    const { tenantId, jobPostingId } = req.params;
    const { fullName, email, phone, resumeUrl, coverLetter, portfolioUrl, yearsOfExperience, expectedSalary } =
      req.body || {};

    if (!fullName || !email) {
      return res.status(400).json({ error: "Full name and email are required to apply." });
    }

    const application = await JobBoardService.submitApplication(tenantId, jobPostingId, {
      fullName,
      email,
      phone,
      resumeUrl,
      coverLetter,
      portfolioUrl,
      yearsOfExperience: yearsOfExperience ? Number(yearsOfExperience) : 0,
      expectedSalary: expectedSalary ? Number(expectedSalary) : undefined,
    });

    return res.status(201).json({ application, trackingId: application.trackingId });
  } catch (err: any) {
    if (err instanceof DuplicateApplicationError) {
      return res.status(409).json({
        error: err.message,
        code: err.code,
        trackingId: err.trackingId,
      });
    }
    if (err instanceof JobBoardError) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    console.error("[job-board:apply] error:", err);
    return res.status(500).json({ error: err.message || "Failed to submit application." });
  }
});

jobBoardRouter.use(requireAuth, resolveTenantContext as any);

/**
 * GET /api/job-board/internal/openings
 * Authenticated Internal Job Mobility portal openings enriched with HRM Employee profile & application status
 */
jobBoardRouter.get("/internal/openings", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }
    const userId = req.user?.userId || req.user?.id;
    const { departmentId, location, search, employmentType } = req.query;

    const result = await JobBoardService.listInternalOpenings(tenantId, userId, {
      departmentId: departmentId ? String(departmentId) : undefined,
      location: location ? String(location) : undefined,
      search: search ? String(search) : undefined,
      employmentType: employmentType ? String(employmentType) : undefined,
    });

    return res.json(result);
  } catch (err: any) {
    if (err instanceof JobBoardError) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    console.error("[job-board:internal:openings] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load internal job openings." });
  }
});

/**
 * POST /api/job-board/internal/apply/:jobPostingId
 * Authenticated one-click Internal Job Mobility application auto-populated from HRM Employee record
 */
jobBoardRouter.post("/internal/apply/:jobPostingId", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }
    const userId = req.user?.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized: Missing user identity." });
    }

    const { coverNote, coverLetter, resumeUrl, portfolioUrl } = req.body || {};
    const application = await JobBoardService.submitInternalApplication(
      tenantId,
      req.params.jobPostingId,
      userId,
      {
        coverNote: coverNote ?? coverLetter,
        resumeUrl,
        portfolioUrl,
      }
    );

    return res.status(201).json({
      application,
      trackingId: application.trackingId,
      source: application.source,
    });
  } catch (err: any) {
    if (err instanceof DuplicateApplicationError) {
      return res.status(409).json({
        error: err.message,
        code: err.code,
        trackingId: err.trackingId,
      });
    }
    if (err instanceof JobBoardError) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    console.error("[job-board:internal:apply] error:", err);
    return res.status(500).json({ error: err.message || "Failed to submit internal application." });
  }
});

/**
 * GET /api/job-board/headcount-budget/:departmentId
 * Recruiter department headcount & hiring budget validation
 */
jobBoardRouter.get("/headcount-budget/:departmentId", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }
    const requestedOpenings = req.query?.requestedOpenings
      ? Number(req.query.requestedOpenings)
      : 1;
    const proposedAnnualBudget = req.query?.proposedAnnualBudget
      ? Number(req.query.proposedAnnualBudget)
      : undefined;

    const validation = await JobBoardService.validateDepartmentHeadcountBudget(
      tenantId,
      req.params.departmentId,
      requestedOpenings,
      proposedAnnualBudget
    );

    return res.json({ validation });
  } catch (err: any) {
    if (err instanceof JobBoardError) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    console.error("[job-board:headcount-budget] error:", err);
    return res.status(500).json({ error: err.message || "Failed to validate headcount budget." });
  }
});

/**
 * POST /api/job-board/candidates/:candidateId/onboarding-handoff
 * Recruiter offer-to-employee buddy onboarding handoff metadata builder
 */
jobBoardRouter.post(
  "/candidates/:candidateId/onboarding-handoff",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.tenantId || req.user?.tenantId;
      if (!tenantId) {
        return res.status(403).json({ error: "Forbidden: Missing tenant context." });
      }
      const { buddyEmployeeId, hrOwnerEmployeeId, targetJoiningDate } = req.body || {};

      const handoff = await JobBoardService.buildOfferBuddyOnboardingHandoff(
        tenantId,
        req.params.candidateId,
        {
          buddyEmployeeId,
          hrOwnerEmployeeId,
          targetJoiningDate,
        }
      );

      return res.json({ handoff });
    } catch (err: any) {
      if (err instanceof JobBoardError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      console.error("[job-board:onboarding-handoff] error:", err);
      return res.status(500).json({ error: err.message || "Failed to build onboarding handoff." });
    }
  }
);

/**
 * PUT /api/job-board/candidates/:candidateId/stage
 * Recruiter updates candidate stage
 */
jobBoardRouter.put("/candidates/:candidateId/stage", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId || "default";
    const { stage, notes } = req.body || {};

    if (!stage) {
      return res.status(400).json({ error: "Candidate stage is required." });
    }

    const candidate = await JobBoardService.updateCandidateStage(
      tenantId,
      req.params.candidateId,
      stage,
      notes
    );
    return res.json({ candidate });
  } catch (err: any) {
    if (err instanceof JobBoardError) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    console.error("[job-board:stage:update] error:", err);
    return res.status(500).json({ error: err.message || "Failed to update candidate stage." });
  }
});
