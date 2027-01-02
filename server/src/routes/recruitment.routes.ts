import { lockWorkspaceCapacity } from "../services/workspace-policy.service";
import { Router, Response } from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { getUploadsRoot } from "../services/media/media.service";
import { prisma, rawPrisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { provisionEmployeeUser } from "../lib/auth-helpers";
import { parsePaginationParams, formatPaginatedResponse, resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { AuditService } from "../services/audit.service";
import { OutboxService } from "../services/outbox.service";
import { requireTurnstile } from "../middleware/turnstile.middleware";
import {
  isRecruiterOrHrActor,
  requireRecruiterOrHrGuard,
  requireHrAdminGuard,
  resolveActorEmployee,
} from "../middleware/domain-rbac.middleware";

export const recruitmentRouter = Router();
recruitmentRouter.use(
  requireAuth,
  resolveTenantContext,
  requireRecruiterOrHrGuard({
    allowSelfService: [
      { method: "GET", pattern: /^\/jobs\/?$/ },
      { method: "GET", pattern: /^\/jobs\/[^/]+\/?$/ },
      { method: "GET", pattern: /^\/referrals\/?$/ },
      { method: "POST", pattern: /^\/referrals\/?$/ },
    ],
    allowedPermissions: ["hrm.recruitment"],
    deniedMessage: "Forbidden: HR, Recruiter, or Manager privileges are required to access recruitment records.",
  })
);
export const publicJobsRouter = Router();

/**
 * =============================================================
 * TENANT RECRUITMENT ENDPOINTS (Protected with requireAuth)
 * =============================================================
 */

// GET /api/recruitment/jobs (List job postings for tenant)
recruitmentRouter.get("/jobs", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    const { status, departmentId, search } = req.query;

    const where: any = { tenantId };
    if (status && status !== "all") {
      where.status = String(status);
    }
    if (departmentId && departmentId !== "all") {
      where.departmentId = String(departmentId);
    }
    if (search) {
      where.OR = [
        { title: { contains: String(search) } },
        { location: { contains: String(search) } },
      ];
    }

    const pagination = parsePaginationParams(req, "createdAt", 20);

    const [total, jobs] = await Promise.all([
      prisma.jobPosting.count({ where }),
      prisma.jobPosting.findMany({
        where,
        include: {
          department: true,
          _count: {
            select: {
              candidates: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
      }),
    ]);

    if (pagination.isPaginated) {
      return res.json(formatPaginatedResponse(jobs, total, pagination));
    }

    res.setHeader("X-Total-Count", String(total));
    return res.json(jobs);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to list job postings." });
  }
});

// POST /api/recruitment/jobs (Create new job posting)
recruitmentRouter.post("/jobs", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    const {
      title,
      departmentId,
      description,
      requirements,
      benefits,
      location,
      employmentType,
      experienceLevel,
      salaryMin,
      salaryMax,
      openingsCount,
      status,
      closingDate,
    } = req.body;

    if (!title || !description) {
      return res.status(400).json({ error: "Job title and description are required." });
    }

    // Auto-generate clean URL slug
    const baseSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

    const job = await prisma.jobPosting.create({
      data: {
        tenantId,
        departmentId: departmentId || null,
        title,
        slug,
        description,
        requirements: requirements || null,
        benefits: benefits || null,
        location: location || "Remote",
        employmentType: employmentType || "full_time",
        experienceLevel: experienceLevel || "Mid-Level",
        salaryMin: salaryMin ? Number(salaryMin) : null,
        salaryMax: salaryMax ? Number(salaryMax) : null,
        openingsCount: openingsCount ? Number(openingsCount) : 1,
        status: status || "published",
        closingDate: closingDate ? new Date(closingDate) : null,
      },
      include: {
        department: true,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "recruitment.job.created",
      entityType: "JobPosting",
      entityId: job.id,
      newState: { title: job.title, status: job.status, location: job.location },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "recruitment.job.created",
      entityType: "job_posting",
      entityId: job.id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { title: job.title, status: job.status },
    }).catch(() => {});

    return res.status(201).json(job);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to create job posting." });
  }
});

// GET /api/recruitment/jobs/:id (Single job details + recruiter-only candidates breakdown)
recruitmentRouter.get("/jobs/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }
    const canViewCandidates = isRecruiterOrHrActor(req, ["hrm.recruitment"]);

    const jobInclude = {
      department: true,
      ...(canViewCandidates
        ? {
            candidates: {
              include: {
                interviews: {
                  include: {
                    interviewer: {
                      select: { id: true, firstName: true, lastName: true, email: true },
                    },
                  },
                },
              },
              orderBy: { createdAt: "desc" as const },
            },
          }
        : {}),
    };
    const job =
      typeof (prisma as any).jobPosting?.findFirst === "function"
        ? await prisma.jobPosting.findFirst({ where: { id, tenantId }, include: jobInclude })
        : await prisma.jobPosting.findUnique({ where: { id }, include: jobInclude });

    if (!job || job.tenantId !== tenantId) {
      return res.status(404).json({ error: "Job posting not found." });
    }

    return res.json(job);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to get job posting." });
  }
});

// PUT /api/recruitment/jobs/:id (Update job specifications)
recruitmentRouter.put("/jobs/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }

    const existing =
      typeof (prisma as any).jobPosting?.findFirst === "function"
        ? await prisma.jobPosting.findFirst({ where: { id, tenantId } })
        : await prisma.jobPosting.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Job posting not found." });
    }

    const {
      title,
      departmentId,
      description,
      requirements,
      benefits,
      location,
      employmentType,
      experienceLevel,
      salaryMin,
      salaryMax,
      openingsCount,
      status,
      closingDate,
    } = req.body;

    const updated = await prisma.jobPosting.update({
      where: { id },
      data: {
        ...(title && { title }),
        ...(departmentId !== undefined && { departmentId: departmentId || null }),
        ...(description && { description }),
        ...(requirements !== undefined && { requirements }),
        ...(benefits !== undefined && { benefits }),
        ...(location !== undefined && { location }),
        ...(employmentType && { employmentType }),
        ...(experienceLevel && { experienceLevel }),
        ...(salaryMin !== undefined && { salaryMin: salaryMin ? Number(salaryMin) : null }),
        ...(salaryMax !== undefined && { salaryMax: salaryMax ? Number(salaryMax) : null }),
        ...(openingsCount !== undefined && { openingsCount: Number(openingsCount) }),
        ...(status && { status }),
        ...(closingDate !== undefined && { closingDate: closingDate ? new Date(closingDate) : null }),
      },
      include: {
        department: true,
      },
    });

    await AuditService.logMutation({
      tenantId: existing.tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "recruitment.job.updated",
      entityType: "JobPosting",
      entityId: id,
      oldState: { title: existing.title, status: existing.status },
      newState: { title: updated.title, status: updated.status },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId: existing.tenantId,
      eventType: "recruitment.job.updated",
      entityType: "job_posting",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { title: updated.title, status: updated.status },
    }).catch(() => {});

    return res.json(updated);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to update job posting." });
  }
});

// DELETE /api/recruitment/jobs/:id
recruitmentRouter.delete("/jobs/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }

    const existing =
      typeof (prisma as any).jobPosting?.findFirst === "function"
        ? await prisma.jobPosting.findFirst({ where: { id, tenantId } })
        : await prisma.jobPosting.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Job posting not found." });
    }

    await prisma.jobPosting.delete({ where: { id } });

    await AuditService.logMutation({
      tenantId: existing.tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "recruitment.job.deleted",
      entityType: "JobPosting",
      entityId: id,
      oldState: { title: existing.title },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId: existing.tenantId,
      eventType: "recruitment.job.deleted",
      entityType: "job_posting",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { title: existing.title },
    }).catch(() => {});

    return res.json({ success: true, message: "Job posting deleted successfully." });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to delete job posting." });
  }
});

// GET /api/recruitment/candidates (List & filter pipeline candidates)
recruitmentRouter.get("/candidates", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    const { jobPostingId, stage, search } = req.query;

    const where: any = { tenantId };
    if (jobPostingId && jobPostingId !== "all") {
      where.jobPostingId = String(jobPostingId);
    }
    if (stage && stage !== "all") {
      where.stage = String(stage);
    }
    if (search) {
      where.OR = [
        { fullName: { contains: String(search) } },
        { email: { contains: String(search) } },
        { currentCompany: { contains: String(search) } },
      ];
    }

    const pagination = parsePaginationParams(req, "createdAt", 20);

    const [total, candidates] = await Promise.all([
      prisma.jobCandidate.count({ where }),
      prisma.jobCandidate.findMany({
        where,
        include: {
          jobPosting: {
            include: {
              department: true,
            },
          },
          interviews: {
            include: {
              interviewer: {
                select: { id: true, firstName: true, lastName: true, email: true },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
      }),
    ]);

    if (pagination.isPaginated) {
      return res.json(formatPaginatedResponse(candidates, total, pagination));
    }

    res.setHeader("X-Total-Count", String(total));
    return res.json(candidates);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to list candidates." });
  }
});

// POST /api/recruitment/candidates (Manual candidate addition)
recruitmentRouter.post("/candidates", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    const {
      jobPostingId,
      fullName,
      email,
      phone,
      resumeUrl,
      portfolioUrl,
      coverLetter,
      yearsOfExperience,
      currentCompany,
      expectedSalary,
      stage,
      rating,
      interviewerNotes,
    } = req.body;

    if (!jobPostingId || !fullName || !email) {
      return res.status(400).json({ error: "Job posting, full name, and email are required." });
    }

    const candidate = await prisma.jobCandidate.create({
      data: {
        tenantId,
        jobPostingId,
        fullName,
        email,
        phone: phone || null,
        resumeUrl: resumeUrl || null,
        portfolioUrl: portfolioUrl || null,
        coverLetter: coverLetter || null,
        yearsOfExperience: yearsOfExperience ? Number(yearsOfExperience) : 0,
        currentCompany: currentCompany || null,
        expectedSalary: expectedSalary ? Number(expectedSalary) : null,
        stage: stage || "applied",
        rating: rating ? Number(rating) : 0,
        interviewerNotes: interviewerNotes || null,
      },
      include: {
        jobPosting: {
          include: {
            department: true,
          },
        },
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "recruitment.candidate.created",
      entityType: "JobCandidate",
      entityId: candidate.id,
      newState: { fullName: candidate.fullName, email: candidate.email, jobPostingId: candidate.jobPostingId },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "recruitment.candidate.created",
      entityType: "candidate",
      entityId: candidate.id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { fullName: candidate.fullName, email: candidate.email, stage: candidate.stage },
    }).catch(() => {});

    return res.status(201).json(candidate);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to create candidate." });
  }
});

// GET /api/recruitment/candidates/:id (Single candidate details)
recruitmentRouter.get("/candidates/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }

    const candInclude = {
      jobPosting: {
        include: { department: true },
      },
      interviews: {
        include: {
          interviewer: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
        },
      },
    };
    const candidate =
      typeof (prisma as any).jobCandidate?.findFirst === "function"
        ? await prisma.jobCandidate.findFirst({ where: { id, tenantId }, include: candInclude })
        : await prisma.jobCandidate.findUnique({ where: { id }, include: candInclude });

    if (!candidate || candidate.tenantId !== tenantId) {
      return res.status(404).json({ error: "Candidate not found." });
    }

    return res.json(candidate);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to get candidate." });
  }
});

// PUT /api/recruitment/candidates/:id (Update candidate details)
recruitmentRouter.put("/candidates/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }

    const existing =
      typeof (prisma as any).jobCandidate?.findFirst === "function"
        ? await prisma.jobCandidate.findFirst({ where: { id, tenantId } })
        : await prisma.jobCandidate.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Candidate not found." });
    }

    const {
      fullName,
      email,
      phone,
      resumeUrl,
      portfolioUrl,
      coverLetter,
      yearsOfExperience,
      currentCompany,
      expectedSalary,
      interviewerNotes,
      stage,
      rating,
    } = req.body;

    const updated = await prisma.jobCandidate.update({
      where: { id },
      data: {
        ...(fullName && { fullName }),
        ...(email && { email }),
        ...(phone !== undefined && { phone: phone || null }),
        ...(resumeUrl !== undefined && { resumeUrl: resumeUrl || null }),
        ...(portfolioUrl !== undefined && { portfolioUrl: portfolioUrl || null }),
        ...(coverLetter !== undefined && { coverLetter: coverLetter || null }),
        ...(yearsOfExperience !== undefined && { yearsOfExperience: Number(yearsOfExperience) }),
        ...(currentCompany !== undefined && { currentCompany: currentCompany || null }),
        ...(expectedSalary !== undefined && { expectedSalary: expectedSalary ? Number(expectedSalary) : null }),
        ...(interviewerNotes !== undefined && { interviewerNotes: interviewerNotes || null }),
        ...(stage && { stage }),
        ...(rating !== undefined && { rating: Number(rating) }),
      },
      include: {
        jobPosting: { include: { department: true } },
      },
    });

    await AuditService.logMutation({
      tenantId: existing.tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "recruitment.candidate.updated",
      entityType: "JobCandidate",
      entityId: id,
      oldState: { fullName: existing.fullName, email: existing.email },
      newState: { fullName: updated.fullName, email: updated.email },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId: existing.tenantId,
      eventType: "recruitment.candidate.updated",
      entityType: "candidate",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { fullName: updated.fullName, email: updated.email },
    }).catch(() => {});

    return res.json(updated);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to update candidate." });
  }
});

// DELETE /api/recruitment/candidates/:id (Delete candidate)
recruitmentRouter.delete("/candidates/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }

    const existing =
      typeof (prisma as any).jobCandidate?.findFirst === "function"
        ? await prisma.jobCandidate.findFirst({ where: { id, tenantId } })
        : await prisma.jobCandidate.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Candidate not found." });
    }

    await prisma.jobCandidate.delete({ where: { id } });

    await AuditService.logMutation({
      tenantId: existing.tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "recruitment.candidate.deleted",
      entityType: "JobCandidate",
      entityId: id,
      oldState: { fullName: existing.fullName, email: existing.email },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId: existing.tenantId,
      eventType: "recruitment.candidate.deleted",
      entityType: "candidate",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { fullName: existing.fullName },
    }).catch(() => {});

    return res.json({ success: true, message: "Candidate deleted successfully." });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to delete candidate." });
  }
});

// PUT /api/recruitment/candidates/:id/stage (Update Kanban Stage)
recruitmentRouter.put("/candidates/:id/stage", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { stage } = req.body;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }

    const existing =
      typeof (prisma as any).jobCandidate?.findFirst === "function"
        ? await prisma.jobCandidate.findFirst({ where: { id, tenantId } })
        : await prisma.jobCandidate.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Candidate not found." });
    }

    const validStages = ["applied", "screening", "interview", "offered", "hired", "rejected"];
    if (!validStages.includes(stage)) {
      return res.status(400).json({ error: "Invalid recruitment stage." });
    }

    const updated = await prisma.jobCandidate.update({
      where: { id },
      data: { stage },
      include: {
        jobPosting: {
          include: { department: true },
        },
      },
    });

    await AuditService.logMutation({
      tenantId: existing.tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "recruitment.candidate.stage_changed",
      entityType: "JobCandidate",
      entityId: id,
      oldState: { stage: existing.stage },
      newState: { stage: updated.stage },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId: existing.tenantId,
      eventType: "recruitment.candidate.stage_changed",
      entityType: "candidate",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { fullName: updated.fullName, oldStage: existing.stage, newStage: updated.stage },
    }).catch(() => {});

    return res.json(updated);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to update candidate stage." });
  }
});

// PUT /api/recruitment/candidates/:id/scorecard (Update Rating & Notes)
recruitmentRouter.put("/candidates/:id/scorecard", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { rating, interviewerNotes } = req.body;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }

    const existing =
      typeof (prisma as any).jobCandidate?.findFirst === "function"
        ? await prisma.jobCandidate.findFirst({ where: { id, tenantId } })
        : await prisma.jobCandidate.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Candidate not found." });
    }

    const updated = await prisma.jobCandidate.update({
      where: { id },
      data: {
        ...(rating !== undefined && { rating: Number(rating) }),
        ...(interviewerNotes !== undefined && { interviewerNotes }),
      },
      include: {
        jobPosting: { include: { department: true } },
      },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to update scorecard." });
  }
});

// POST /api/recruitment/candidates/:id/convert-to-employee (1-Click Hired to Staff Onboarding)
recruitmentRouter.post(
  "/candidates/:id/convert-to-employee",
  requireAuth,
  resolveTenantContext,
  requireHrAdminGuard({
    allowedPermissions: ["hrm.employees.create", "hrm.recruitment"],
    deniedMessage: "Forbidden: HR Administrator privileges are required to convert a candidate to an employee.",
  }),
  async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;

    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }
    const convertInclude = {
      jobPosting: {
        include: { department: true },
      },
    };
    const candidate =
      typeof (prisma as any).jobCandidate?.findFirst === "function"
        ? await prisma.jobCandidate.findFirst({ where: { id, tenantId }, include: convertInclude })
        : await prisma.jobCandidate.findUnique({ where: { id }, include: convertInclude });

    if (!candidate || candidate.tenantId !== tenantId) {
      return res.status(404).json({ error: "Candidate not found." });
    }

    if (candidate.isConvertedToEmployee) {
      return res.status(400).json({ error: "This candidate has already been converted to an employee." });
    }

    // Split candidate name into First and Last name
    const nameParts = candidate.fullName.trim().split(" ");
    const firstName = nameParts[0] || "Staff";
    const lastName = nameParts.slice(1).join(" ") || "Member";

    // Auto-generate employee code (e.g. EMP-9821)
    const randomCode = Math.floor(1000 + Math.random() * 9000);
    const employeeCode = `EMP-${randomCode}`;

    // Execute Prisma Transaction: Create Employee, auto-provision User, and mark candidate converted
    const result = await prisma.$transaction(async (tx: any) => {
      await lockWorkspaceCapacity(tx, candidate.tenantId, "employees");
      const cleanEmail = candidate.email.toLowerCase().trim();
      let userId: string | undefined;
      try {
        userId = await provisionEmployeeUser(tx, {
          tenantId: candidate.tenantId,
          email: cleanEmail,
          firstName,
          lastName,
          phone: candidate.phone,
        });
      } catch (e) { throw e; }

      const employee = await tx.employee.create({
        data: {
          tenantId: candidate.tenantId,
          userId: userId || null,
          firstName,
          lastName,
          email: cleanEmail,
          phone: candidate.phone,
          position: candidate.jobPosting?.title || "Team Member",
          employeeCode,
          departmentId: candidate.jobPosting?.departmentId || null,
          salary: candidate.expectedSalary || candidate.jobPosting?.salaryMin || 0,
          status: "active",
          employmentType: (candidate.jobPosting?.employmentType as any) || "full_time",
          joinedAt: new Date(),
        },
        include: {
          department: true,
        },
      });

      const updatedCandidate = await tx.jobCandidate.update({
        where: { id: candidate.id },
        data: {
          stage: "hired",
          isConvertedToEmployee: true,
        },
      });

      return { employee, updatedCandidate };
    });

    return res.status(201).json({
      success: true,
      message: `Candidate ${candidate.fullName} successfully converted to Employee (${result.employee.employeeCode})!`,
      employee: result.employee,
      candidate: result.updatedCandidate,
    });
  } catch (err: any) {
    console.error("[convert-to-employee] error:", err);
    return res.status(err.status || 500).json({
      error: err.message || "Failed to convert candidate to employee.",
      code: err.code || (err.status === 409 ? "QUOTA_EXCEEDED" : "INTERNAL_ERROR"),
    });
  }
});

// POST /api/recruitment/candidates/:id/interviews (Schedule Interview)
recruitmentRouter.post("/candidates/:id/interviews", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { interviewerId, interviewType, scheduledAt, meetingLink, feedback } = req.body;
    const tenantId = req.user?.tenantId;

    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }
    const candidate =
      typeof (prisma as any).jobCandidate?.findFirst === "function"
        ? await prisma.jobCandidate.findFirst({ where: { id, tenantId } })
        : await prisma.jobCandidate.findUnique({ where: { id } });
    if (!candidate || candidate.tenantId !== tenantId) {
      return res.status(404).json({ error: "Candidate not found." });
    }

    const interview = await prisma.jobCandidateInterview.create({
      data: {
        candidateId: id,
        interviewerId: interviewerId || null,
        interviewType: interviewType || "Technical Round",
        scheduledAt: new Date(scheduledAt),
        meetingLink: meetingLink || null,
        feedback: feedback || null,
        status: "scheduled",
      },
      include: {
        interviewer: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
    });

    // Automatically advance stage to "interview" if currently in applied/screening
    if (["applied", "screening"].includes(candidate.stage)) {
      await prisma.jobCandidate.update({
        where: { id },
        data: { stage: "interview" },
      });
    }

    return res.status(201).json(interview);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to schedule interview." });
  }
});

/**
 * =============================================================
 * PUBLIC CAREERS PORTAL ENDPOINTS (Public - No requireAuth)
 * =============================================================
 */

const PUBLIC_JOB_META_GROUP = "job_posting_meta";
const PUBLIC_CANDIDATE_META_GROUP = "candidate_profile_meta";

function mergePublicJobWithMeta(job: any, meta: any) {
  const m = meta && typeof meta === "object" ? meta : {};
  return {
    ...job,
    priority: m.priority ?? "Low",
    skills: Array.isArray(m.skills) ? m.skills : [],
    startDate: m.startDate ?? null,
    jobApplicationType: m.jobApplicationType ?? "Existing Link",
    applicationUrl: m.applicationUrl ?? "",
    featuredJob: Boolean(m.featuredJob),
    minExperience: m.minExperience ?? 0,
    maxExperience: m.maxExperience ?? 0,
    customQuestions: Array.isArray(m.customQuestions) ? m.customQuestions : [],
    needToAsk: m.needToAsk ?? { gender: false, dateOfBirth: false },
    needToShowOption: m.needToShowOption ?? { coverLetter: false, termsAndConditions: false },
  };
}

async function resolvePublicTenant(req: any, explicitSlug?: string) {
  const select = { id: true, name: true, slug: true, logoUrl: true };

  // 1. Subdomain / custom-domain resolved by workspaceHostMiddleware
  if (req.resolvedTenant?.id) {
    const byHost = await rawPrisma.tenant.findUnique({
      where: { id: req.resolvedTenant.id },
      select,
    });
    if (byHost) return byHost;
  }

  // 2. Explicit slug param, query ?tenant=, or x-tenant-slug header
  const candidateSlug = String(
    (explicitSlug && explicitSlug !== "default" && explicitSlug !== "current" ? explicitSlug : "") ||
      req.query?.tenant ||
      req.headers?.["x-tenant-slug"] ||
      ""
  )
    .trim()
    .toLowerCase();

  if (candidateSlug) {
    const bySlug = await rawPrisma.tenant.findFirst({
      where: { OR: [{ slug: candidateSlug }, { id: candidateSlug }] },
      select,
    });
    if (bySlug) return bySlug;
  }

  // 3. Fallback to first tenant (for localhost / root /careers)
  return rawPrisma.tenant.findFirst({
    orderBy: { createdAt: "asc" },
    select,
  });
}

const PUBLISHED_STATUSES = ["published", "Published", "PUBLISHED", "open", "Open", "OPEN"];

async function listPublicJobsForTenant(tenant: any) {
  const [jobs, jobTypes, jobLocations, sources, seoSetting] = await Promise.all([
    // @bounded-exception: internal-service-helper — Internal FN listPublicJobsForTenant (jobPosting) requires complete scoped set for transactional/business integrity
    rawPrisma.jobPosting.findMany({
      where: {
        tenantId: tenant.id,
        status: { in: PUBLISHED_STATUSES },
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        type: { select: { id: true, name: true } },
        jobLocation: { select: { id: true, name: true, city: true, country: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    // @bounded-exception: internal-service-helper — Internal FN listPublicJobsForTenant (jobType) requires complete scoped set for transactional/business integrity
    rawPrisma.jobType.findMany({
      where: { tenantId: tenant.id, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    // @bounded-exception: internal-service-helper — Internal FN listPublicJobsForTenant (jobLocation) requires complete scoped set for transactional/business integrity
    rawPrisma.jobLocation.findMany({
      where: { tenantId: tenant.id, isActive: true },
      select: { id: true, name: true, city: true, country: true },
      orderBy: { name: "asc" },
    }),
    // @bounded-exception: internal-service-helper — Internal FN listPublicJobsForTenant (candidateSource) requires complete scoped set for transactional/business integrity
    rawPrisma.candidateSource.findMany({
      where: { tenantId: tenant.id, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    rawPrisma.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenant.id,
        key: "career_page_seo",
      },
    }),
  ]);

  const jobIds = jobs.map((j: any) => j.id);
  const metaRows = jobIds.length
    // @bounded-exception: internal-service-helper — Internal FN listPublicJobsForTenant (setting) requires complete scoped set for transactional/business integrity
    ? await rawPrisma.setting.findMany({
        where: {
          scope: "TENANT",
          scopeId: tenant.id,
          group: PUBLIC_JOB_META_GROUP,
          key: { in: jobIds },
        },
      })
    : [];
  const metaMap = new Map<string, any>(metaRows.map((r: any) => [r.key, r.valueJson]));
  const enrichedJobs = jobs.map((j: any) => mergePublicJobWithMeta(j, metaMap.get(j.id)));

  return {
    tenant,
    jobs: enrichedJobs,
    jobTypes,
    jobLocations,
    sources,
    seo: (seoSetting?.valueJson as any) || null,
  };
}

// GET /api/public/jobs (Resolves tenant from Host subdomain or default)
publicJobsRouter.get("/", async (req, res) => {
  try {
    const tenant = await resolvePublicTenant(req);
    if (!tenant) {
      return res.status(404).json({ error: "Company careers portal not found." });
    }
    const payload = await listPublicJobsForTenant(tenant);
    return res.json(payload);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to fetch careers." });
  }
});

// GET /api/public/jobs/:tenantSlug (List published openings for a company)
publicJobsRouter.get("/:tenantSlug", async (req, res) => {
  try {
    const { tenantSlug } = req.params;
    const tenant = await resolvePublicTenant(req, tenantSlug);
    if (!tenant) {
      return res.status(404).json({ error: "Company careers portal not found." });
    }
    const payload = await listPublicJobsForTenant(tenant);
    return res.json(payload);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to fetch careers." });
  }
});

// GET /api/public/jobs/:tenantSlug/:jobSlug (Single public job details + similar jobs)
publicJobsRouter.get("/:tenantSlug/:jobSlug", async (req, res) => {
  try {
    const { tenantSlug, jobSlug } = req.params;
    const tenant = await resolvePublicTenant(req, tenantSlug);

    if (!tenant) {
      return res.status(404).json({ error: "Company not found." });
    }

    const job = await rawPrisma.jobPosting.findFirst({
      where: {
        tenantId: tenant.id,
        OR: [{ slug: jobSlug }, { id: jobSlug }],
        status: { in: PUBLISHED_STATUSES },
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        type: { select: { id: true, name: true } },
        jobLocation: { select: { id: true, name: true, city: true, country: true } },
      },
    });

    if (!job) {
      return res.status(404).json({ error: "Job opening not found or no longer active." });
    }

    const [metaRow, similarRaw, sources, seoSetting] = await Promise.all([
      rawPrisma.setting.findFirst({
        where: {
          scope: "TENANT",
          scopeId: tenant.id,
          group: PUBLIC_JOB_META_GROUP,
          key: job.id,
        },
      }),
      rawPrisma.jobPosting.findMany({
        where: {
          tenantId: tenant.id,
          status: { in: PUBLISHED_STATUSES },
          id: { not: job.id },
        },
        include: {
          branch: { select: { id: true, name: true } },
          jobLocation: { select: { id: true, name: true, city: true, country: true } },
          type: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 4,
      }),
      rawPrisma.candidateSource.findMany({
        where: { tenantId: tenant.id, isActive: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
        take: resolveSafeTake(req),
        skip: resolveSafeSkip(req, resolveSafeTake(req)),
      }),
      rawPrisma.setting.findFirst({
        where: {
          scope: "TENANT",
          scopeId: tenant.id,
          key: "career_page_seo",
        },
      }),
    ]);

    return res.json({
      tenant,
      job: mergePublicJobWithMeta(job, metaRow?.valueJson),
      similarJobs: similarRaw,
      sources,
      seo: (seoSetting?.valueJson as any) || null,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to fetch job details." });
  }
});

// POST /api/public/jobs/:jobId/apply (Public candidate application submission)
publicJobsRouter.post("/:jobId/apply", requireTurnstile("job_apply"), async (req, res) => {
  try {
    const { jobId } = req.params;
    const {
      firstName,
      lastName,
      fullName,
      email,
      phone,
      gender,
      dateOfBirth,
      address,
      city,
      state,
      zipCode,
      country,
      currentPosition,
      currentCompany,
      yearsOfExperience,
      currentSalary,
      expectedSalary,
      resumeUrl,
      resumeFileName,
      coverLetterUrl,
      coverLetterFileName,
      portfolioUrl,
      coverLetter,
      sourceId,
      sourceName,
      screeningAnswers,
      acceptedTerms,
    } = req.body;

    const resolvedName = String(
      fullName || [firstName, lastName].filter(Boolean).join(" ")
    ).trim();

    if (!resolvedName || !email) {
      return res.status(400).json({ error: "Your name and email address are required to apply." });
    }

    const job = await rawPrisma.jobPosting.findFirst({
      where: { OR: [{ id: jobId }, { slug: jobId }] },
    });

    if (!job || !["published", "open"].includes(String(job.status || "").toLowerCase())) {
      return res.status(400).json({ error: "This job opening is no longer accepting applications." });
    }

    // Check if duplicate application
    const existing = await rawPrisma.jobCandidate.findFirst({
      where: {
        jobPostingId: job.id,
        email: String(email).trim().toLowerCase(),
      },
    });

    if (existing) {
      return res.status(400).json({ error: "You have already submitted an application for this position." });
    }

    // Resolve sourceId by ID or name if provided
    let resolvedSourceId: string | null = sourceId ? String(sourceId) : null;
    if (!resolvedSourceId && sourceName) {
      const matchedSource = await rawPrisma.candidateSource.findFirst({
        where: {
          tenantId: job.tenantId,
          name: { equals: String(sourceName).trim(), mode: "insensitive" },
        },
        select: { id: true },
      });
      if (matchedSource) resolvedSourceId = matchedSource.id;
    }

    const locationStr = [city, state, country].filter(Boolean).join(", ") || null;

    // FIX-036: Persist base64 resume/cover-letter uploads to disk storage instead of truncating in VarChar(500)
    const persistPublicCareerFile = (rawVal: unknown, folder: "resumes" | "covers"): string | null => {
      if (!rawVal) return null;
      const trimmed = String(rawVal).trim();
      if (!trimmed) return null;
      if (!trimmed.startsWith("data:")) {
        return trimmed.slice(0, 500);
      }
      const match = trimmed.match(
        /^data:(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i
      );
      if (!match) {
        const err: any = new Error("Unsupported attachment format. Allowed: PDF, DOC, DOCX, PNG, JPG, or WEBP.");
        err.statusCode = 400;
        throw err;
      }
      const mime = match[1].toLowerCase();
      const buffer = Buffer.from(match[2], "base64");
      if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
        const err: any = new Error("Uploaded attachment must be between 1 byte and 10 MB.");
        err.statusCode = 400;
        throw err;
      }
      if (mime === "application/pdf" && buffer.slice(0, 4).toString("ascii") !== "%PDF") {
        const err: any = new Error("Invalid PDF file signature.");
        err.statusCode = 400;
        throw err;
      }
      if (mime === "image/png" && (buffer.length < 8 || buffer[0] !== 0x89 || buffer[1] !== 0x50)) {
        const err: any = new Error("Invalid PNG file signature.");
        err.statusCode = 400;
        throw err;
      }
      if ((mime === "image/jpeg" || mime === "image/jpg") && (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8)) {
        const err: any = new Error("Invalid JPEG file signature.");
        err.statusCode = 400;
        throw err;
      }
      const ext =
        mime === "application/pdf"
          ? "pdf"
          : mime === "application/msword"
          ? "doc"
          : mime.includes("wordprocessingml")
          ? "docx"
          : mime.includes("png")
          ? "png"
          : mime.includes("webp")
          ? "webp"
          : "jpg";
      const safeTenant = String(job.tenantId || "default").replace(/[^a-zA-Z0-9_-]/g, "");
      const destDir = path.join(getUploadsRoot(), "careers", safeTenant, folder);
      fs.mkdirSync(destDir, { recursive: true });
      const storedName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
      fs.writeFileSync(path.join(destDir, storedName), buffer);
      return `/uploads/careers/${safeTenant}/${folder}/${storedName}`;
    };

    const persistedResumeUrl = persistPublicCareerFile(resumeUrl, "resumes");
    const persistedCoverLetterUrl = persistPublicCareerFile(coverLetterUrl, "covers");

    const candidate = await rawPrisma.jobCandidate.create({
      data: {
        tenantId: job.tenantId,
        jobPostingId: job.id,
        sourceId: resolvedSourceId,
        fullName: resolvedName,
        email: String(email).trim().toLowerCase(),
        phone: phone ? String(phone).trim() : null,
        resumeUrl: persistedResumeUrl,
        portfolioUrl: portfolioUrl ? String(portfolioUrl).trim() : null,
        coverLetter: coverLetter ? String(coverLetter).trim() : null,
        yearsOfExperience: yearsOfExperience !== undefined && yearsOfExperience !== "" ? Number(yearsOfExperience) : 0,
        currentCompany: currentCompany ? String(currentCompany).trim() : null,
        currentCtc: currentSalary !== undefined && currentSalary !== "" ? Number(currentSalary) : null,
        expectedSalary: expectedSalary !== undefined && expectedSalary !== "" ? Number(expectedSalary) : null,
        location: locationStr,
        stage: "new",
      },
    });

    // Save extended profile & screening metadata so HR sees full profile on /hr/recruitment/candidates/[id]
    const profileMeta = {
      firstName: firstName || null,
      lastName: lastName || null,
      gender: gender || null,
      dateOfBirth: dateOfBirth || null,
      address: address || null,
      city: city || null,
      state: state || null,
      zipCode: zipCode || null,
      country: country || null,
      location: locationStr,
      currentPosition: currentPosition || null,
      currentSalary: currentSalary !== undefined && currentSalary !== "" ? Number(currentSalary) : null,
      resumeFileName: resumeFileName || null,
      coverLetterUrl: persistedCoverLetterUrl,
      coverLetterFileName: coverLetterFileName || null,
      sourceName: sourceName || null,
      screeningAnswers: Array.isArray(screeningAnswers) ? screeningAnswers : [],
      acceptedTerms: Boolean(acceptedTerms),
      appliedVia: "public_career_portal",
    };

    await rawPrisma.setting.create({
      data: {
        scope: "TENANT",
        scopeId: job.tenantId,
        group: PUBLIC_CANDIDATE_META_GROUP,
        key: candidate.id,
        valueJson: profileMeta,
        valueType: "json",
        updatedBy: "public_applicant",
      },
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: "Application submitted successfully! Our hiring team will review your profile.",
      candidateId: candidate.id,
    });
  } catch (err: any) {
    console.error("[public/jobs/apply] error:", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to submit application." });
  }
});

/**
 * =============================================================
 * CAMPUS HIRING & DRIVES (Tenant isolated)
 * =============================================================
 */

// GET /api/recruitment/campus-candidates
recruitmentRouter.get("/campus-candidates", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { search, status, role, graduationYear } = req.query;
    const where: any = { tenantId };

    if (status && status !== "all") {
      where.status = String(status);
    }
    if (role && role !== "all") {
      where.jobRole = { contains: String(role) };
    }
    if (graduationYear && graduationYear !== "all") {
      where.graduationYear = String(graduationYear);
    }
    if (search) {
      where.OR = [
        { studentName: { contains: String(search) } },
        { email: { contains: String(search) } },
        { branch: { contains: String(search) } },
        { jobRole: { contains: String(search) } },
        { recruiterName: { contains: String(search) } },
      ];
    }

    const candidates = await prisma.campusCandidate.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(candidates);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list campus candidates." });
  }
});

// POST /api/recruitment/campus-candidates
recruitmentRouter.post("/campus-candidates", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const roles = req.user?.roles || [];
    const isAuthorized = roles.some((r) => ["admin", "super_admin", "tenant_admin", "hr_admin"].includes(r));
    if (!isAuthorized) {
      return res.status(403).json({ error: "Forbidden: Insufficient privileges to add campus candidates." });
    }

    const {
      studentName,
      email,
      phone,
      avatarUrl,
      collegeName,
      branch,
      graduationYear,
      jobRole,
      recruiterName,
      recruiterId,
      status,
    } = req.body;

    if (!studentName || !graduationYear) {
      return res.status(400).json({ error: "Student Name and Graduation Year are required." });
    }

    // Verify recruiter if specified
    if (recruiterId) {
      const rec = await prisma.employee.findUnique({
        where: { id: recruiterId },
        select: { id: true, tenantId: true },
      });
      if (!rec || rec.tenantId !== tenantId) {
        return res.status(400).json({ error: "Invalid recruiter or cross-tenant recruiter rejected." });
      }
    }

    const candidate = await prisma.campusCandidate.create({
      data: {
        tenantId,
        studentName: studentName.trim(),
        email: email ? email.trim().toLowerCase() : "",
        phone: phone ? phone.trim() : null,
        avatarUrl: avatarUrl ? avatarUrl.trim() : null,
        collegeName: collegeName ? collegeName.trim() : null,
        branch: branch ? branch.trim() : "B.E/CSE",
        graduationYear: String(graduationYear).trim(),
        jobRole: jobRole ? jobRole.trim() : "Software Engineer",
        recruiterName: recruiterName ? recruiterName.trim() : null,
        recruiterId: recruiterId || null,
        status: status || "Applied",
      },
    });

    return res.status(201).json({
      success: true,
      message: "Campus candidate added successfully!",
      candidate,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to add campus candidate." });
  }
});

// PUT /api/recruitment/campus-candidates/:id
recruitmentRouter.put("/campus-candidates/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { id } = req.params;
    const existing =
      typeof (prisma as any).campusCandidate?.findFirst === "function"
        ? await prisma.campusCandidate.findFirst({ where: { id, tenantId } })
        : await prisma.campusCandidate.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Campus candidate not found." });
    }

    const {
      studentName,
      email,
      phone,
      avatarUrl,
      collegeName,
      branch,
      graduationYear,
      jobRole,
      recruiterName,
      status,
    } = req.body;

    const updated = await prisma.campusCandidate.update({
      where: { id },
      data: {
        ...(studentName && { studentName: studentName.trim() }),
        ...(email !== undefined && { email: email.trim().toLowerCase() }),
        ...(phone !== undefined && { phone: phone ? phone.trim() : null }),
        ...(avatarUrl !== undefined && { avatarUrl }),
        ...(collegeName !== undefined && { collegeName }),
        ...(branch && { branch: branch.trim() }),
        ...(graduationYear && { graduationYear: String(graduationYear).trim() }),
        ...(jobRole && { jobRole: jobRole.trim() }),
        ...(recruiterName !== undefined && { recruiterName }),
        ...(status && { status }),
      },
    });

    return res.json({
      success: true,
      message: "Candidate updated successfully.",
      candidate: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update candidate." });
  }
});

// DELETE /api/recruitment/campus-candidates/:id
recruitmentRouter.delete("/campus-candidates/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const roles = req.user?.roles || [];
    const isAuthorized = roles.some((r) => ["admin", "super_admin", "tenant_admin", "hr_admin"].includes(r));
    if (!isAuthorized) {
      return res.status(403).json({ error: "Forbidden: Insufficient privileges to delete campus candidates." });
    }

    const { id } = req.params;
    const existing =
      typeof (prisma as any).campusCandidate?.findFirst === "function"
        ? await prisma.campusCandidate.findFirst({ where: { id, tenantId } })
        : await prisma.campusCandidate.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Campus candidate not found." });
    }

    await prisma.campusCandidate.delete({ where: { id } });
    return res.json({ success: true, message: "Campus candidate record deleted." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete candidate." });
  }
});

/**
 * =============================================================
 * EMPLOYEE REFERRALS SYSTEM (Tenant isolated)
 * =============================================================
 */

// GET /api/recruitment/referrals
recruitmentRouter.get("/referrals", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { search, role, status } = req.query;
    const where: any = { tenantId };

    if (!isRecruiterOrHrActor(req, ["hrm.recruitment"])) {
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      if (!actorEmp) {
        return res.json([]);
      }
      where.referrerId = actorEmp.id;
    }

    if (status && status !== "all") {
      where.status = String(status);
    }
    if (role && role !== "all") {
      where.jobTitle = { contains: String(role) };
    }
    if (search) {
      where.OR = [
        { referralCode: { contains: String(search) } },
        { jobTitle: { contains: String(search) } },
        { refereeName: { contains: String(search) } },
        { refereeEmail: { contains: String(search) } },
        { referrer: { firstName: { contains: String(search) } } },
        { referrer: { lastName: { contains: String(search) } } },
      ];
    }

    const referrals = await prisma.employeeReferral.findMany({
      where,
      include: {
        referrer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            position: true,
            department: {
              select: { id: true, name: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(referrals);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list employee referrals." });
  }
});

// POST /api/recruitment/referrals
recruitmentRouter.post("/referrals", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const {
      referrerId: requestedReferrerId,
      jobTitle,
      refereeName,
      refereeEmail,
      refereePhone,
      refereeAvatarUrl,
      bonusAmount,
      notes,
    } = req.body;

    const isRecruiterOrAdmin = isRecruiterOrHrActor(req, ["hrm.recruitment"]);
    let resolvedReferrerId = requestedReferrerId ? String(requestedReferrerId).trim() : "";

    if (!isRecruiterOrAdmin) {
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      if (!actorEmp) {
        return res.status(403).json({
          error: "Forbidden: No linked employee profile found to submit a referral.",
        });
      }
      resolvedReferrerId = actorEmp.id;
    }

    if (!resolvedReferrerId || !jobTitle || !refereeName || !refereeEmail) {
      return res.status(400).json({ error: "Referrer, Job Title, Referee Name, and Email are required." });
    }

    // Verify referrer employee belongs to tenant
    const referrer = await prisma.employee.findUnique({
      where: { id: resolvedReferrerId },
      select: { id: true, tenantId: true },
    });
    if (!referrer || referrer.tenantId !== tenantId) {
      return res.status(400).json({ error: "Invalid referring employee or cross-tenant assignment rejected." });
    }

    const totalCount = await prisma.employeeReferral.count({ where: { tenantId } });
    const referralCode = `Reff-${String(totalCount + 1).padStart(3, "0")}`;

    const resolvedBonusAmount = isRecruiterOrAdmin && bonusAmount !== undefined ? Number(bonusAmount) : 100;

    const referral = await prisma.employeeReferral.create({
      data: {
        tenantId,
        referralCode,
        referrerId: resolvedReferrerId,
        jobTitle: jobTitle.trim(),
        refereeName: refereeName.trim(),
        refereeEmail: refereeEmail.trim().toLowerCase(),
        refereePhone: refereePhone ? refereePhone.trim() : null,
        refereeAvatarUrl: refereeAvatarUrl || null,
        bonusAmount: resolvedBonusAmount,
        status: "pending",
        notes: notes ? notes.trim() : null,
      },
      include: {
        referrer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            position: true,
            department: { select: { id: true, name: true } },
          },
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: `Referral registered successfully (${referralCode})`,
      referral,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create referral." });
  }
});

// PUT /api/recruitment/referrals/:id
recruitmentRouter.put("/referrals/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { id } = req.params;
    const existing =
      typeof (prisma as any).employeeReferral?.findFirst === "function"
        ? await prisma.employeeReferral.findFirst({ where: { id, tenantId } })
        : await prisma.employeeReferral.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Referral record not found." });
    }

    const { jobTitle, refereeName, refereeEmail, refereePhone, bonusAmount, status, notes } = req.body;

    const updated = await prisma.employeeReferral.update({
      where: { id },
      data: {
        ...(jobTitle && { jobTitle: jobTitle.trim() }),
        ...(refereeName && { refereeName: refereeName.trim() }),
        ...(refereeEmail && { refereeEmail: refereeEmail.trim().toLowerCase() }),
        ...(refereePhone !== undefined && { refereePhone }),
        ...(bonusAmount !== undefined && { bonusAmount: Number(bonusAmount) }),
        ...(status && { status }),
        ...(notes !== undefined && { notes }),
      },
      include: {
        referrer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            position: true,
            department: true,
          },
        },
      },
    });

    return res.json({
      success: true,
      message: "Referral updated successfully.",
      referral: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update referral." });
  }
});

// DELETE /api/recruitment/referrals/:id
recruitmentRouter.delete("/referrals/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const roles = req.user?.roles || [];
    const isAuthorized = roles.some((r) => ["admin", "super_admin", "tenant_admin", "hr_admin"].includes(r));
    if (!isAuthorized) {
      return res.status(403).json({ error: "Forbidden: Insufficient privileges to delete referrals." });
    }

    const { id } = req.params;
    const existing =
      typeof (prisma as any).employeeReferral?.findFirst === "function"
        ? await prisma.employeeReferral.findFirst({ where: { id, tenantId } })
        : await prisma.employeeReferral.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Referral record not found." });
    }

    await prisma.employeeReferral.delete({ where: { id } });
    return res.json({ success: true, message: "Referral record deleted." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete referral." });
  }
});

