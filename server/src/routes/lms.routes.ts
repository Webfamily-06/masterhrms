import { Router, Response } from "express";
import { LmsService, LmsServiceError } from "../services/lms.service";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { isHrOrAdminUser } from "../middleware/hr-rbac.middleware";
import { resolveActorEmployee } from "../middleware/domain-rbac.middleware";
import { AuditService } from "../services/audit.service";
import { prisma } from "../prisma";

export const lmsRouter = Router();

lmsRouter.use(requireAuth, resolveTenantContext as any);

function resolveTenantId(req: AuthRequest): string | null {
  const tid = req.tenantId || req.user?.tenantId;
  return typeof tid === "string" && tid.trim().length > 0 ? tid.trim() : null;
}

function isLmsAdminOrInstructor(req: AuthRequest): boolean {
  if (isHrOrAdminUser(req, ["hrm.training", "training.manage", "lms.manage"])) {
    return true;
  }
  const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase().trim());
  const wsRole = String((req.user as any)?.workspaceRole || "").toLowerCase().trim();
  return (
    roles.includes("instructor") ||
    roles.includes("trainer") ||
    wsRole === "instructor" ||
    wsRole === "trainer"
  );
}

function handleLmsError(res: Response, err: any, fallbackMessage: string, tag?: string) {
  if (err instanceof LmsServiceError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }
  if (tag) {
    console.error(`[${tag}] error:`, err);
  }
  return res.status(500).json({ error: err?.message || fallbackMessage });
}

/**
 * GET /api/lms/dashboard
 * Unified LMS dashboard telemetry bridging Courses, Enrollments, Exams & Certificates
 */
lmsRouter.get("/dashboard", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }

    const metrics = await LmsService.getLmsDashboardMetrics(tenantId);
    return res.json({ data: metrics, ...metrics });
  } catch (err: any) {
    return handleLmsError(res, err, "Failed to load LMS dashboard metrics.", "lms:dashboard");
  }
});

/**
 * GET /api/lms/courses
 * List tenant course catalog with enrollment counts and safe assessment metadata
 */
lmsRouter.get("/courses", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }

    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const courses = await LmsService.listCourses(tenantId, { category, search });
    return res.json({ data: courses, courses });
  } catch (err: any) {
    return handleLmsError(res, err, "Failed to list courses.", "lms:course:list");
  }
});

/**
 * POST /api/lms/courses
 * Create new course
 */
lmsRouter.post("/courses", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }
    if (!isLmsAdminOrInstructor(req)) {
      return res.status(403).json({
        error: "Forbidden: Admin, HR, or Instructor privileges are required to create courses.",
        code: "LMS_ADMIN_REQUIRED",
      });
    }
    const { title, slug, category, instructor, durationHours, isMandatory, passingScore, description } =
      req.body;

    if (!title) {
      return res.status(400).json({ error: "Course title is required." });
    }

    const course = await LmsService.createCourse(tenantId, {
      title,
      slug,
      category,
      instructor,
      durationHours,
      isMandatory,
      passingScore,
      description,
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || req.user?.id,
      actorEmail: req.user?.email,
      action: "LMS_COURSE_CREATED",
      entityType: "TrainingCourse",
      entityId: course.id,
      newState: { title: course.title, category: course.category, isMandatory: course.isMandatory },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json({ course });
  } catch (err: any) {
    return handleLmsError(res, err, "Failed to create course.", "lms:course:create");
  }
});

/**
 * GET /api/lms/courses/:courseId/assessment
 * Fetch course assessment. Strictly strips `correctIndex` for non-admin learners.
 */
lmsRouter.get("/courses/:courseId/assessment", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }

    const canViewAnswerKey = isLmsAdminOrInstructor(req);
    const learnerPreviewRequested = String(req.query.mode || "").toLowerCase() === "learner";
    const includeAnswerKey = canViewAnswerKey && !learnerPreviewRequested;

    const assessment = await LmsService.getCourseAssessment(tenantId, req.params.courseId, {
      includeAnswerKey,
    });

    return res.json({ data: assessment, assessment });
  } catch (err: any) {
    return handleLmsError(res, err, "Failed to load course assessment.", "lms:assessment:get");
  }
});

/**
 * PUT /api/lms/courses/:courseId/assessment
 * Save or update course assessment question bank (Admin / HR / Instructor only)
 */
lmsRouter.put("/courses/:courseId/assessment", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }

    if (!isLmsAdminOrInstructor(req)) {
      return res.status(403).json({
        error: "Forbidden: Admin, HR, or Instructor privileges are required to configure course assessments.",
        code: "LMS_ADMIN_REQUIRED",
      });
    }

    const { questions, maxAttempts, passingScoreOverride, title, instructions } = req.body || {};
    const assessment = await LmsService.saveCourseAssessment(tenantId, req.params.courseId, {
      questions,
      maxAttempts,
      passingScoreOverride,
      title,
      instructions,
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || req.user?.id,
      actorEmail: req.user?.email,
      action: "LMS_ASSESSMENT_UPDATED",
      entityType: "TrainingCourse",
      entityId: req.params.courseId,
      newState: { questionCount: Array.isArray(questions) ? questions.length : 0, maxAttempts, passingScoreOverride },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.json({ data: assessment, assessment });
  } catch (err: any) {
    return handleLmsError(res, err, "Failed to save course assessment.", "lms:assessment:save");
  }
});

/**
 * POST /api/lms/courses/:courseId/enroll
 * Enroll employee into course
 */
lmsRouter.post("/courses/:courseId/enroll", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }
    const { employeeId: requestedEmployeeId } = req.body || {};

    let targetEmployeeId = requestedEmployeeId ? String(requestedEmployeeId).trim() : "";
    if (!isLmsAdminOrInstructor(req)) {
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId || req.user?.id);
      if (!actorEmp) {
        return res.status(403).json({
          error: "Forbidden: No linked employee profile found for enrollment.",
          code: "LMS_ENROLLMENT_FORBIDDEN",
        });
      }
      if (targetEmployeeId && targetEmployeeId !== actorEmp.id) {
        return res.status(403).json({
          error: "Forbidden: Learners can only enroll themselves in courses.",
          code: "LMS_ENROLLMENT_FORBIDDEN",
        });
      }
      targetEmployeeId = actorEmp.id;
    }

    if (!targetEmployeeId) {
      return res.status(400).json({ error: "Employee ID is required." });
    }

    const enrollment = await LmsService.enrollEmployee(tenantId, req.params.courseId, targetEmployeeId);

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || req.user?.id,
      actorEmail: req.user?.email,
      action: "LMS_ENROLLMENT_CREATED",
      entityType: "CourseEnrollment",
      entityId: enrollment.id,
      newState: { courseId: req.params.courseId, employeeId: targetEmployeeId },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json({ enrollment });
  } catch (err: any) {
    return handleLmsError(res, err, "Failed to enroll employee.", "lms:course:enroll");
  }
});

/**
 * POST /api/lms/enrollments/:enrollmentId/progress
 * Record course lesson progress
 */
lmsRouter.post("/enrollments/:enrollmentId/progress", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }
    const { progressPercentage, score } = req.body || {};

    const isAdmin = isLmsAdminOrInstructor(req);
    if (!isAdmin) {
      if (score !== undefined && score !== null) {
        return res.status(403).json({
          error: "Forbidden: Learners cannot directly set exam scores. Submit exam answers via submit-exam.",
          code: "LMS_SCORE_OVERRIDE_FORBIDDEN",
        });
      }
      const existingEnrollment = await prisma.courseEnrollment.findFirst({
        where: { id: req.params.enrollmentId, tenantId },
        select: { id: true, employeeId: true },
      });
      if (!existingEnrollment) {
        return res.status(404).json({ error: "Enrollment not found." });
      }
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId || req.user?.id);
      if (!actorEmp || existingEnrollment.employeeId !== actorEmp.id) {
        return res.status(403).json({
          error: "Forbidden: You can only update progress on your own course enrollment.",
          code: "LMS_PROGRESS_FORBIDDEN",
        });
      }
    }

    const enrollment = await LmsService.updateProgress(
      tenantId,
      req.params.enrollmentId,
      Number(progressPercentage),
      isAdmin && score !== undefined ? Number(score) : undefined
    );

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || req.user?.id,
      actorEmail: req.user?.email,
      action: "LMS_PROGRESS_UPDATED",
      entityType: "CourseEnrollment",
      entityId: req.params.enrollmentId,
      newState: { progressPercentage: Number(progressPercentage), scoreOverridden: Boolean(isAdmin && score !== undefined) },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.json({ enrollment });
  } catch (err: any) {
    return handleLmsError(res, err, "Failed to update progress.", "lms:progress:update");
  }
});

/**
 * POST /api/lms/enrollments/:enrollmentId/submit-exam
 * Submit learner exam answers for strict server-side auto-grading, retry enforcement & certificate issuance
 */
lmsRouter.post("/enrollments/:enrollmentId/submit-exam", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }

    // Strictly extract ONLY answers — never accept client-supplied score, passed, or certificateCode
    const answers = req.body?.answers;
    if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
      return res.status(400).json({
        error: "Answers object mapping question IDs to selected option indices is required.",
        code: "INVALID_ANSWERS",
      });
    }

    const result = await LmsService.submitExamAttempt(
      tenantId,
      req.params.enrollmentId,
      answers,
      {
        actorUserId: req.user?.userId || req.user?.id,
        isAdmin: isLmsAdminOrInstructor(req),
      }
    );

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || req.user?.id,
      actorEmail: req.user?.email,
      action: "LMS_EXAM_SUBMITTED",
      entityType: "CourseEnrollment",
      entityId: req.params.enrollmentId,
      newState: { passed: (result as any).passed, score: (result as any).score, attemptNumber: (result as any).attemptNumber },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.json({ data: result, ...result });
  } catch (err: any) {
    return handleLmsError(res, err, "Failed to grade exam submission.", "lms:exam:submit");
  }
});

/**
 * GET /api/lms/enrollments/:enrollmentId/certificate
 * Get completion certificate
 */
lmsRouter.get("/enrollments/:enrollmentId/certificate", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }
    const cert = await LmsService.getCertificate(tenantId, req.params.enrollmentId, {
      actorUserId: req.user?.userId || req.user?.id,
      isAdmin: isLmsAdminOrInstructor(req),
    });
    return res.json({ certificate: cert });
  } catch (err: any) {
    return handleLmsError(res, err, "Failed to fetch certificate.", "lms:certificate");
  }
});

/**
 * GET /api/lms/certificates/verify/:code
 * Verify cryptographic HMAC-signed LMS certificate authenticity within tenant scope
 */
lmsRouter.get("/certificates/verify/:code", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }

    const verification = await LmsService.verifyCertificateCode(tenantId, req.params.code);
    if (!verification.valid) {
      const status = verification.reason === "CERTIFICATE_NOT_FOUND" ? 404 : 400;
      return res.status(status).json({
        data: verification,
        ...verification,
        error: verification.message || "Certificate verification failed.",
      });
    }

    return res.json({ data: verification, ...verification });
  } catch (err: any) {
    return handleLmsError(res, err, "Failed to verify certificate code.", "lms:certificate:verify");
  }
});
