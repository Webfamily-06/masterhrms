import { Router, Response } from "express";
import PDFDocument from "pdfkit";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { isHrAdminActor, requireHrAdminGuard, resolveActorEmployee } from "../middleware/domain-rbac.middleware";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { AuditService } from "../services/audit.service";

export const trainingRouter = Router();

const SAFE_TRAINING_EMPLOYEE_SELECT = {
  id: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  email: true,
  position: true,
  department: { select: { id: true, name: true } },
};

function isTrainingAdminOrTrainer(req: AuthRequest): boolean {
  if (isHrAdminActor(req, ["hrm.training"])) return true;
  const roles = (req.user?.roles || []).map((r) => String(r || "").toLowerCase().trim());
  const wsRole = String((req.user as any)?.workspaceRole || "").toLowerCase().trim();
  return roles.includes("trainer") || roles.includes("instructor") || wsRole === "trainer" || wsRole === "instructor";
}
trainingRouter.use(
  requireAuth,
  resolveTenantContext,
  requireHrAdminGuard({
    allowReads: true,
    allowSelfService: [
      { method: "POST", pattern: /^\/enrollments\/?$/ },
      { method: "PUT", pattern: /^\/enrollments\/[^/]+\/progress\/?$/ },
    ],
    allowedPermissions: ["hrm.training"],
    deniedMessage: "Forbidden: HR or Workspace Administrator privileges are required to manage training programs and certifications.",
  })
);



// GET /api/training/courses (List courses)
trainingRouter.get("/courses", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    // seed disabled

    const { category, search } = req.query;
    const where: any = { tenantId };
    if (category && category !== "all") {
      where.category = String(category);
    }
    if (search) {
      where.OR = [
        { title: { contains: String(search) } },
        { description: { contains: String(search) } },
        { instructor: { contains: String(search) } },
      ];
    }

    const courses = await prisma.trainingCourse.findMany({
      where,
      include: {
        modules: {
          orderBy: { orderIndex: "asc" },
        },
        _count: {
          select: { enrollments: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(courses);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list courses." });
  }
});

// POST /api/training/courses (Create course)
trainingRouter.post("/courses", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { title, category, instructor, durationHours, isMandatory, passingScore, description, bannerUrl, modules } = req.body;

    if (!title) return res.status(400).json({ error: "Course title is required." });

    const baseSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

    const course = await prisma.trainingCourse.create({
      data: {
        tenantId,
        title,
        slug,
        category: category || "Compliance & Security",
        instructor: instructor || "Internal Academy",
        durationHours: durationHours ? Number(durationHours) : 4.0,
        isMandatory: isMandatory !== undefined ? Boolean(isMandatory) : false,
        passingScore: passingScore ? Number(passingScore) : 80,
        description: description || null,
        bannerUrl: bannerUrl || null,
        status: "published",
      },
    });

    if (modules && Array.isArray(modules)) {
      for (let i = 0; i < modules.length; i++) {
        const m = modules[i];
        await prisma.courseModule.create({
          data: {
            courseId: course.id,
            orderIndex: m.orderIndex || i + 1,
            title: m.title || `Lesson ${i + 1}`,
            durationMinutes: m.durationMinutes ? Number(m.durationMinutes) : 30,
            content: m.content || null,
            videoUrl: m.videoUrl || null,
          },
        });
      }
    }

    const created = await prisma.trainingCourse.findUnique({
      where: { id: course.id },
      include: { modules: { orderBy: { orderIndex: "asc" } } },
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "TRAINING_COURSE_CREATED",
      entityType: "TrainingCourse",
      entityId: course.id,
      newState: { title: created?.title, category: created?.category },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create course." });
  }
});

// GET /api/training/courses/:id (Course details + curriculum + scoped enrollments)
trainingRouter.get("/courses/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }
    const canViewAllEnrollments = isTrainingAdminOrTrainer(req);
    const actorEmp = !canViewAllEnrollments
      ? await resolveActorEmployee(tenantId, req.user?.userId)
      : null;

    const courseInclude = {
      modules: { orderBy: { orderIndex: "asc" as const } },
      enrollments: {
        ...(canViewAllEnrollments
          ? {}
          : { where: { employeeId: actorEmp?.id || "__none__" } }),
        include: {
          employee: {
            select: SAFE_TRAINING_EMPLOYEE_SELECT,
          },
        },
        orderBy: { createdAt: "desc" as const },
      },
    };
    const course =
      typeof (prisma as any).trainingCourse?.findFirst === "function"
        ? await prisma.trainingCourse.findFirst({ where: { id, tenantId }, include: courseInclude })
        : await prisma.trainingCourse.findUnique({ where: { id }, include: courseInclude });

    if (!course || course.tenantId !== tenantId) {
      return res.status(404).json({ error: "Course not found." });
    }

    return res.json(course);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch course details." });
  }
});

// PUT /api/training/courses/:id (Update course)
trainingRouter.put("/courses/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;

    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }
    const existing =
      typeof (prisma as any).trainingCourse?.findFirst === "function"
        ? await prisma.trainingCourse.findFirst({ where: { id, tenantId } })
        : await prisma.trainingCourse.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Course not found." });
    }

    const { title, category, instructor, durationHours, isMandatory, passingScore, description, status } = req.body;

    const updated = await prisma.trainingCourse.update({
      where: { id },
      data: {
        ...(title && { title }),
        ...(category && { category }),
        ...(instructor && { instructor }),
        ...(durationHours !== undefined && { durationHours: Number(durationHours) }),
        ...(isMandatory !== undefined && { isMandatory: Boolean(isMandatory) }),
        ...(passingScore !== undefined && { passingScore: Number(passingScore) }),
        ...(description !== undefined && { description }),
        ...(status && { status }),
      },
      include: { modules: true },
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "TRAINING_COURSE_UPDATED",
      entityType: "TrainingCourse",
      entityId: id,
      newState: { title: updated.title, status: updated.status },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update course." });
  }
});

// DELETE /api/training/courses/:id
trainingRouter.delete("/courses/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;

    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }
    const existing =
      typeof (prisma as any).trainingCourse?.findFirst === "function"
        ? await prisma.trainingCourse.findFirst({ where: { id, tenantId } })
        : await prisma.trainingCourse.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Course not found." });
    }

    await prisma.trainingCourse.delete({ where: { id } });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "TRAINING_COURSE_DELETED",
      entityType: "TrainingCourse",
      entityId: id,
      oldState: { title: existing.title },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.json({ success: true, message: "Course deleted." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete course." });
  }
});

// GET /api/training/enrollments (List student enrollments across tenant)
trainingRouter.get("/enrollments", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { courseId, employeeId, status, search } = req.query;

    const where: any = { tenantId };
    if (!isTrainingAdminOrTrainer(req)) {
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      if (!actorEmp) {
        return res.json([]);
      }
      where.employeeId = actorEmp.id;
    } else if (employeeId && employeeId !== "all") {
      where.employeeId = String(employeeId);
    }
    if (courseId && courseId !== "all") {
      where.courseId = String(courseId);
    }
    if (status && status !== "all") {
      where.status = String(status);
    }
    if (search) {
      where.OR = [
        { course: { title: { contains: String(search) } } },
        { employee: { firstName: { contains: String(search) } } },
        { employee: { lastName: { contains: String(search) } } },
        { certificateId: { contains: String(search) } },
      ];
    }

    const enrollments = await prisma.courseEnrollment.findMany({
      where,
      include: {
        course: true,
        employee: {
          select: SAFE_TRAINING_EMPLOYEE_SELECT,
        },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(enrollments);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list enrollments." });
  }
});

// POST /api/training/enrollments (Enroll employee or bulk-enroll department)
trainingRouter.post("/enrollments", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { courseId, employeeIds } = req.body;

    if (!courseId || !employeeIds || !Array.isArray(employeeIds) || employeeIds.length === 0) {
      return res.status(400).json({ error: "Course ID and at least one employee are required." });
    }

    if (!isHrAdminActor(req, ["hrm.training"])) {
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      const allSelf = Boolean(actorEmp && employeeIds.every((eid: any) => String(eid) === actorEmp.id));
      if (!allSelf) {
        return res.status(403).json({
          error: "Forbidden: Employees can only enroll themselves in training courses.",
          code: "TRAINING_ENROLLMENT_FORBIDDEN",
        });
      }
    }

    let enrolledCount = 0;

    for (const empId of employeeIds) {
      await prisma.courseEnrollment.upsert({
        where: {
          tenantId_courseId_employeeId: {
            tenantId,
            courseId,
            employeeId: empId,
          },
        },
        create: {
          tenantId,
          courseId,
          employeeId: empId,
          status: "not_started",
          progressPercent: 0,
        },
        update: {},
      });
      enrolledCount++;
    }

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "TRAINING_ENROLLMENT_BATCH_CREATED",
      entityType: "TrainingCourse",
      entityId: String(courseId),
      newState: { enrolledCount },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: `Successfully enrolled ${enrolledCount} staff member(s) into course!`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to enroll staff." });
  }
});

// PUT /api/training/enrollments/:id/progress (Update student progress & generate certificate)
trainingRouter.put("/enrollments/:id/progress", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { progressPercent, score } = req.body;
    const tenantId = req.user?.tenantId;

    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }
    const existing =
      typeof (prisma as any).courseEnrollment?.findFirst === "function"
        ? await prisma.courseEnrollment.findFirst({ where: { id, tenantId }, include: { course: true } })
        : await prisma.courseEnrollment.findUnique({ where: { id }, include: { course: true } });

    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Enrollment record not found." });
    }

    if (!isHrAdminActor(req, ["hrm.training"])) {
      const actorEmp = tenantId ? await resolveActorEmployee(tenantId, req.user?.userId) : null;
      if (!actorEmp || existing.employeeId !== actorEmp.id) {
        return res.status(403).json({
          error: "Forbidden: You can only update your own training progress.",
          code: "TRAINING_PROGRESS_FORBIDDEN",
        });
      }
    }

    const progress = Math.min(100, Math.max(0, Number(progressPercent)));
    const examScore = score !== undefined ? Number(score) : existing.score;

    let status = existing.status;
    let certificateId = existing.certificateId;
    let certifiedAt = existing.certifiedAt;
    let expiryDate = existing.expiryDate;

    if (progress > 0 && progress < 100) {
      status = "in_progress";
    } else if (progress === 100) {
      const isPassed = examScore !== null && examScore >= existing.course.passingScore;
      if (isPassed) {
        status = "completed";
        if (!certificateId) {
          const rand = Math.floor(1000 + Math.random() * 9000);
          certificateId = `CERT-${rand}`;
          certifiedAt = new Date();
          const exp = new Date();
          exp.setFullYear(exp.getFullYear() + 1);
          expiryDate = exp;
        }
      } else {
        status = "in_progress";
      }
    }

    const updated = await prisma.courseEnrollment.update({
      where: { id },
      data: {
        progressPercent: progress,
        score: examScore,
        status,
        certificateId,
        certifiedAt,
        expiryDate,
      },
      include: {
        course: true,
        employee: { select: SAFE_TRAINING_EMPLOYEE_SELECT },
      },
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "TRAINING_PROGRESS_UPDATED",
      entityType: "CourseEnrollment",
      entityId: id,
      newState: { progressPercent: progress, status, certificateId: certificateId || null },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.json({
      success: true,
      message: status === "completed" ? `Course completed & Certificate issued (${certificateId})!` : "Learning progress updated.",
      enrollment: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update progress." });
  }
});

// GET /api/training/summary (Academy analytics)
trainingRouter.get("/summary", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const totalCourses = await prisma.trainingCourse.count({ where: { tenantId } });
    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (courseEnrollment) totals
    const allEnrollments = await prisma.courseEnrollment.findMany({ where: { tenantId } });

    const totalEnrolled = allEnrollments.length;
    const completedCount = allEnrollments.filter((e) => e.status === "completed").length;
    const inProgressCount = allEnrollments.filter((e) => e.status === "in_progress").length;

    const complianceRate = totalEnrolled > 0 ? Math.round((completedCount / totalEnrolled) * 100) : 100;

    return res.json({
      totalCourses,
      totalEnrolled,
      completedCount,
      inProgressCount,
      complianceRate,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate academy summary." });
  }
});

// GET /api/training/certifications (List issued certifications for tenant)
trainingRouter.get("/certifications", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { search, courseId, employeeId } = req.query;
    const where: any = {
      tenantId,
      certificateId: { not: null },
    };

    if (!isTrainingAdminOrTrainer(req)) {
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      if (!actorEmp) return res.json([]);
      where.employeeId = actorEmp.id;
    } else if (employeeId && employeeId !== "all") {
      where.employeeId = String(employeeId);
    }
    if (courseId && courseId !== "all") {
      where.courseId = String(courseId);
    }
    if (search) {
      where.OR = [
        { certificateId: { contains: String(search) } },
        { course: { title: { contains: String(search) } } },
        { employee: { firstName: { contains: String(search) } } },
        { employee: { lastName: { contains: String(search) } } },
      ];
    }

    const certifications = await prisma.courseEnrollment.findMany({
      where,
      include: {
        course: true,
        employee: {
          select: SAFE_TRAINING_EMPLOYEE_SELECT,
        },
      },
      orderBy: { certifiedAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(certifications);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list certifications." });
  }
});

// POST /api/training/certifications (Issue / Grant a certification)
trainingRouter.post("/certifications", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const roles = (req.user?.roles || []).map((r) => String(r || "").toLowerCase().trim());
    const isAuthorized =
      isHrAdminActor(req, ["hrm.training"]) ||
      roles.some((r) => ["admin", "super_admin", "tenant_admin", "workspace_admin", "company_admin", "owner", "hr_admin", "hr_manager"].includes(r));
    if (!isAuthorized) {
      return res.status(403).json({ error: "Forbidden: Insufficient privileges to issue certifications." });
    }

    const { employeeId, courseId, certifiedAt, expiryDate, certificateId, score } = req.body;

    if (!employeeId || !courseId) {
      return res.status(400).json({ error: "Both employeeId and courseId are required." });
    }

    // Verify employee tenant boundary
    const emp = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, tenantId: true },
    });
    if (!emp || emp.tenantId !== tenantId) {
      return res.status(400).json({ error: "Invalid employee or cross-tenant assignment rejected." });
    }

    // Verify course tenant boundary
    const crs = await prisma.trainingCourse.findUnique({
      where: { id: courseId },
      select: { id: true, tenantId: true },
    });
    if (!crs || crs.tenantId !== tenantId) {
      return res.status(400).json({ error: "Invalid training course or cross-tenant course rejected." });
    }

    const finalCertId = certificateId?.trim() || `CERT-${Math.floor(100000 + Math.random() * 900000)}`;

    const certification = await prisma.courseEnrollment.upsert({
      where: {
        tenantId_courseId_employeeId: {
          tenantId,
          courseId,
          employeeId,
        },
      },
      create: {
        tenantId,
        courseId,
        employeeId,
        status: "completed",
        progressPercent: 100,
        score: score !== undefined ? Number(score) : 100,
        certificateId: finalCertId,
        certifiedAt: certifiedAt ? new Date(certifiedAt) : new Date(),
        expiryDate: expiryDate ? new Date(expiryDate) : null,
      },
      update: {
        status: "completed",
        progressPercent: 100,
        score: score !== undefined ? Number(score) : 100,
        certificateId: finalCertId,
        certifiedAt: certifiedAt ? new Date(certifiedAt) : new Date(),
        expiryDate: expiryDate ? new Date(expiryDate) : null,
      },
      include: {
        course: true,
        employee: {
          select: SAFE_TRAINING_EMPLOYEE_SELECT,
        },
      },
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "TRAINING_CERTIFICATION_ISSUED",
      entityType: "CourseEnrollment",
      entityId: certification.id,
      newState: { employeeId, courseId, certificateId: finalCertId },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: `Certification issued successfully (${finalCertId})`,
      certification,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to issue certification." });
  }
});

// DELETE /api/training/certifications/:id (Revoke certification)
trainingRouter.delete("/certifications/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const roles = (req.user?.roles || []).map((r) => String(r || "").toLowerCase().trim());
    const isAuthorized =
      isHrAdminActor(req, ["hrm.training"]) ||
      roles.some((r) => ["admin", "super_admin", "tenant_admin", "workspace_admin", "company_admin", "owner", "hr_admin", "hr_manager"].includes(r));
    if (!isAuthorized) {
      return res.status(403).json({ error: "Forbidden: Insufficient privileges to revoke certifications." });
    }

    const { id } = req.params;
    const existing =
      typeof (prisma as any).courseEnrollment?.findFirst === "function"
        ? await prisma.courseEnrollment.findFirst({ where: { id, tenantId } })
        : await prisma.courseEnrollment.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Certification record not found." });
    }

    await prisma.courseEnrollment.delete({ where: { id } });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "TRAINING_CERTIFICATION_REVOKED",
      entityType: "CourseEnrollment",
      entityId: id,
      oldState: { certificateId: existing.certificateId, courseId: existing.courseId, employeeId: existing.employeeId },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.json({ success: true, message: "Certification record revoked successfully." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to revoke certification." });
  }
});

// FIX-059: Real DB-backed Training Analytics Export (CSV / PDF)
trainingRouter.get("/analytics/export", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    const format = String(req.query.format || "csv").toLowerCase();

    const enrollments = await prisma.courseEnrollment.findMany({
      where: { tenantId },
      include: {
        course: { select: { title: true, category: true } },
        employee: { select: { employeeCode: true, firstName: true, lastName: true, position: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 2000,
    });

    const rows = (enrollments as any[]).map((en) => ({
      employeeCode: en.employee?.employeeCode || "",
      employeeName: `${en.employee?.firstName || ""} ${en.employee?.lastName || ""}`.trim(),
      designation: en.employee?.position || "",
      courseTitle: en.course?.title || "",
      category: en.course?.category || "",
      status: en.status || "",
      progressPercent: Number(en.progressPercent ?? 0),
      score: en.score ?? "",
      certificateId: en.certificateId || "",
    }));

    if (format === "pdf") {
      const pdfBuf = await new Promise<Buffer>((resolve, reject) => {
        const doc = new PDFDocument({ margin: 36, size: "A4", layout: "landscape" });
        const chunks: Buffer[] = [];
        doc.on("data", (c: Buffer) => chunks.push(c));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        doc.fontSize(15).font("Helvetica-Bold").text("MasterHRMS Learning Analytics Report");
        doc.fontSize(9).font("Helvetica").text(`Generated: ${new Date().toISOString()} | Total Records: ${rows.length}`);
        doc.moveDown(0.8);

        const headers = ["Emp Code", "Employee", "Course", "Category", "Status", "Progress%", "Certificate"];
        const colW = 105;
        let y = doc.y;
        doc.font("Helvetica-Bold").fontSize(8.5);
        headers.forEach((h, i) => doc.text(h, 36 + i * colW, y, { width: colW - 4, lineBreak: false }));
        y += 16;
        doc.font("Helvetica").fontSize(8);
        for (const r of rows) {
          if (y > doc.page.height - 50) {
            doc.addPage();
            y = 36;
          }
          const vals = [r.employeeCode, r.employeeName, r.courseTitle, r.category, r.status, `${r.progressPercent}%`, r.certificateId];
          vals.forEach((v, i) => doc.text(String(v ?? "").slice(0, 22), 36 + i * colW, y, { width: colW - 4, lineBreak: false }));
          y += 14;
        }
        doc.end();
      });

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="learning-analytics-${new Date().toISOString().slice(0, 10)}.pdf"`);
      return res.send(pdfBuf);
    }

    const esc = (v: any) => {
      let s = v === null || v === undefined ? "" : String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ["Employee Code", "Employee", "Designation", "Course", "Category", "Status", "Progress %", "Score", "Certificate ID"].join(",");
    const body = rows.map((r) => [r.employeeCode, r.employeeName, r.designation, r.courseTitle, r.category, r.status, r.progressPercent, r.score, r.certificateId].map(esc).join(","));
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="learning-analytics-${new Date().toISOString().slice(0, 10)}.csv"`);
    return res.send([header, ...body].join("\r\n"));
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to export training analytics." });
  }
});
