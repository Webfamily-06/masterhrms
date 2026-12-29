import { Router, Response, NextFunction } from "express";
import multer from "multer";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireHrOrAdmin } from "../middleware/hr-rbac.middleware";
import {
  AlumniLmsService,
  AlumniLmsHttpError,
  requireNonAlumniActiveEmployee,
  isAlumniOnlySession,
} from "../services/alumni-lms.service";
import {
  extractAndStoreScormPackage,
  ScormSecurityError,
} from "../services/lms/scorm-package.service";
import { AuditService } from "../services/audit.service";
import { getTenantDb } from "../context/tenant-context";
import PDFDocument from "pdfkit";

export { requireNonAlumniActiveEmployee, isAlumniOnlySession };

const scormManifestUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

function optionalScormMultipart(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.is("multipart/form-data")) {
    return scormManifestUpload.single("file")(req as any, res as any, (err: any) => {
      if (err) {
        return res.status(400).json({
          error: err?.message || "Failed to read uploaded SCORM package file.",
          code: "SCORM_UPLOAD_ERROR",
        });
      }
      return next();
    });
  }
  return next();
}

function handleRouteError(res: Response, err: any, fallbackMessage: string) {
  if (err instanceof AlumniLmsHttpError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }
  const status = err?.statusCode || err?.status || 500;
  const raw = String(err?.message || fallbackMessage);
  const safeMsg = /prisma|invocation|\/Users\/|C:\\Users\\/i.test(raw) ? fallbackMessage : raw;
  return res.status(status).json({ error: safeMsg });
}

// =========================================================================
// 1. ME ALUMNI PORTAL ROUTER (Mounted at /api/me/lifecycle/alumni)
//    Strictly self-scoped, read-only historical artifacts + re-issuance req
// =========================================================================

export const meAlumniRouter = Router();
meAlumniRouter.use(requireAuth, resolveTenantContext);

meAlumniRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const overview = await AlumniLmsService.getAlumniOverview(tenantId, req);
    return res.json(overview);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load alumni overview.");
  }
});

meAlumniRouter.post("/tax-pack-request", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const result = await AlumniLmsService.createAlumniTaxPackRequest(
      tenantId,
      req,
      req.body || {}
    );
    return res.status(201).json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to submit document re-issuance request.");
  }
});

// =========================================================================
// 2. HR POST-F&F ADDITIONAL SETTLEMENTS ROUTER
//    Mounted at /api/v1/hr/lifecycle/post-fnf (and /api/hr/lifecycle/post-fnf)
// =========================================================================

export const hrPostFnfRouter = Router();
hrPostFnfRouter.use(
  requireAuth,
  resolveTenantContext,
  requireHrOrAdmin({
    allowedPermissions: ["hrm.lifecycle.manage", "hrm.payroll.manage", "lifecycle.manage"],
    allowedRoles: ["payroll_admin", "payroll_manager", "finance_manager", "finance"],
    deniedMessage:
      "Access denied: HR, Payroll, or Finance Administrator privileges are required for Post-F&F settlements.",
  })
);

hrPostFnfRouter.get("/summary", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const summary = await AlumniLmsService.listPostFnfSummary(tenantId, req);
    return res.json(summary);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load Post-F&F summary.");
  }
});

hrPostFnfRouter.get("/:exitId/adjustments", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const data = await AlumniLmsService.getPostFnfAdjustments(tenantId, req.params.exitId, req);
    return res.json(data);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load Post-F&F adjustments.");
  }
});

hrPostFnfRouter.post("/:exitId/adjustments", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    const result = await AlumniLmsService.createPostFnfAdjustment(
      tenantId,
      req.params.exitId,
      actorId,
      req.user?.email,
      req.body || {},
      req
    );
    return res.status(201).json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to create Post-F&F adjustment.");
  }
});

hrPostFnfRouter.patch("/:exitId/adjustments/:adjustmentId", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    const result = await AlumniLmsService.updatePostFnfAdjustment(
      tenantId,
      req.params.exitId,
      req.params.adjustmentId,
      actorId,
      req.user?.email,
      req.body || {},
      req
    );
    return res.json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to update Post-F&F adjustment.");
  }
});

// Body-based PATCH convenience alias (accepts { adjustmentId, status, payoutReference, ... })
hrPostFnfRouter.patch("/:exitId/adjustments", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const adjustmentId = String(req.body?.adjustmentId || req.body?.id || "").trim();
    if (!adjustmentId) {
      return res.status(400).json({ error: "adjustmentId is required.", code: "ADJUSTMENT_ID_REQUIRED" });
    }
    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    const result = await AlumniLmsService.updatePostFnfAdjustment(
      tenantId,
      req.params.exitId,
      adjustmentId,
      actorId,
      req.user?.email,
      req.body || {},
      req
    );
    return res.json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to update Post-F&F adjustment.");
  }
});

hrPostFnfRouter.delete("/:exitId/adjustments/:adjustmentId", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    const result = await AlumniLmsService.deletePostFnfAdjustment(
      tenantId,
      req.params.exitId,
      req.params.adjustmentId,
      actorId,
      req
    );
    return res.json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to delete Post-F&F adjustment.");
  }
});

// =========================================================================
// 3. HR CORPORATE LMS ROUTER (Mounted at /api/hr/training/lms)
//    Strictly HR/Admin/Trainer guarded
// =========================================================================

export const hrLmsRouter = Router();
hrLmsRouter.use(
  requireAuth,
  resolveTenantContext,
  requireHrOrAdmin({
    allowedPermissions: ["hrm.training.manage", "training.manage", "lms.manage"],
    allowedRoles: ["trainer", "learning_admin"],
    deniedMessage:
      "Access denied: HR Administrator or Trainer privileges are required to manage LMS courses and learning plans.",
  })
);

hrLmsRouter.get("/courses", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const courses = await AlumniLmsService.listHrCourses(tenantId, req);
    return res.json(courses);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to list LMS courses.");
  }
});

hrLmsRouter.get("/courses/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const course = await AlumniLmsService.getHrCourse(tenantId, req.params.id, req);
    return res.json(course);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load LMS course.");
  }
});

hrLmsRouter.post("/courses", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    const course = await AlumniLmsService.createHrCourse(tenantId, actorId, req.body || {}, req);
    return res.status(201).json(course);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to create LMS course.");
  }
});

hrLmsRouter.put("/courses/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    const course = await AlumniLmsService.updateHrCourse(
      tenantId,
      req.params.id,
      actorId,
      req.body || {},
      req
    );
    return res.json(course);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to update LMS course.");
  }
});

hrLmsRouter.delete("/courses/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    const result = await AlumniLmsService.deleteHrCourse(tenantId, req.params.id, actorId, req);
    return res.json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to delete LMS course.");
  }
});

hrLmsRouter.get("/learning-plans", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const plans = await AlumniLmsService.listHrLearningPlans(tenantId, req);
    return res.json(plans);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to list learning plans.");
  }
});

hrLmsRouter.post("/learning-plans", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    const plan = await AlumniLmsService.createHrLearningPlan(tenantId, actorId, req.body || {}, req);
    return res.status(201).json(plan);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to create learning plan.");
  }
});

hrLmsRouter.put("/learning-plans/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    const plan = await AlumniLmsService.updateHrLearningPlan(
      tenantId,
      req.params.id,
      actorId,
      req.body || {},
      req
    );
    return res.json(plan);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to update learning plan.");
  }
});

hrLmsRouter.delete("/learning-plans/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    const result = await AlumniLmsService.deleteHrLearningPlan(tenantId, req.params.id, actorId, req);
    return res.json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to delete learning plan.");
  }
});

hrLmsRouter.post("/learning-plans/:id/enroll", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    const result = await AlumniLmsService.enrollMatchingEmployeesForPlan(
      tenantId,
      req.params.id,
      actorId,
      { employeeIds: Array.isArray(req.body?.employeeIds) ? req.body.employeeIds : undefined },
      req
    );
    return res.status(201).json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to enroll matching employees.");
  }
});

hrLmsRouter.post(
  "/scorm/parse-manifest",
  optionalScormMultipart,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

      const uploadedFile = (req as any).file as Express.Multer.File | undefined;
      const body = req.body || {};

      let parsed;
      if (uploadedFile?.buffer && uploadedFile.buffer.length > 0) {
        const isZip =
          /\.zip$/i.test(uploadedFile.originalname || "") ||
          (uploadedFile.buffer.length >= 4 &&
            uploadedFile.buffer.readUInt32LE(0) === 0x04034b50);
        parsed = AlumniLmsService.parseScormManifest(
          isZip
            ? {
                zipBuffer: uploadedFile.buffer,
                fileName: uploadedFile.originalname,
                packageUrl: body.packageUrl || undefined,
              }
            : {
                manifestXml: uploadedFile.buffer.toString("utf8"),
                fileName: uploadedFile.originalname,
                packageUrl: body.packageUrl || undefined,
              }
        );
      } else {
        parsed = AlumniLmsService.parseScormManifest({
          manifestXml: body.manifestXml,
          xml: body.xml,
          imsmanifestXml: body.imsmanifestXml,
          zipBase64: body.zipBase64 || body.packageBase64 || body.fileBase64,
          fileName: body.fileName,
          packageUrl: body.packageUrl,
          metadata:
            body.metadata ||
            (!body.manifestXml && !body.xml && !body.imsmanifestXml && !body.zipBase64 && (body.title || body.launchHref || body.entryPoint)
              ? body
              : undefined),
        });
      }

      return res.json({
        success: true,
        manifest: parsed,
        ...parsed,
      });
    } catch (err: any) {
      return handleRouteError(res, err, "Failed to parse SCORM manifest.");
    }
  }
);

// FIX-059: Isolated SCORM ZIP validation + safe R2 extraction
hrLmsRouter.post(
  "/scorm/upload-package",
  optionalScormMultipart,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
      const uploadedFile = (req as any).file as Express.Multer.File | undefined;
      const zipBuffer =
        uploadedFile?.buffer ||
        (req.body?.zipBase64 ? Buffer.from(String(req.body.zipBase64), "base64") : null);

      if (!zipBuffer || zipBuffer.length === 0) {
        return res.status(400).json({ error: "A SCORM .zip package file is required.", code: "SCORM_FILE_REQUIRED" });
      }

      const metadata = await extractAndStoreScormPackage({
        tenantId,
        zipBuffer,
        packageId: req.body?.packageId ? String(req.body.packageId) : undefined,
      });

      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId || "hr_admin",
        actorEmail: req.user?.email,
        action: "LMS_SCORM_PACKAGE_UPLOADED",
        entityType: "ScormPackage",
        entityId: metadata.packageId,
        newState: {
          title: metadata.title,
          scormVersion: metadata.scormVersion,
          fileCount: metadata.fileCount,
          storagePrefix: metadata.storagePrefix,
          manifestSha256: metadata.manifestSha256,
        },
      }).catch(() => {});

      return res.status(201).json({ success: true, package: metadata });
    } catch (err: any) {
      if (err instanceof ScormSecurityError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return handleRouteError(res, err, "Failed to validate and store SCORM package.");
    }
  }
);

// FIX-059: Real DB-backed LMS analytics export (CSV / PDF)
hrLmsRouter.get("/analytics/export", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const format = String(req.query.format || "csv").toLowerCase();
    const db = getTenantDb();

    const enrollments = await db.courseEnrollment.findMany({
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
        doc.fontSize(9).font("Helvetica").text(`Generated: ${new Date().toISOString()} | Total Enrollments: ${rows.length}`);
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
    return handleRouteError(res, err, "Failed to export LMS analytics.");
  }
});

hrLmsRouter.get("/certificates", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const certificates = await AlumniLmsService.listCertificates(tenantId, undefined, req);
    return res.json(certificates);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load LMS certificates.");
  }
});

// =========================================================================
// 4. ESS CORPORATE LMS ROUTER (Mounted at /api/me/training/lms)
//    Strictly self-scoped + non-alumni write guard
// =========================================================================

export const meLmsRouter = Router();
meLmsRouter.use(requireAuth, resolveTenantContext, requireNonAlumniActiveEmployee);

meLmsRouter.get("/courses", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const courses = await AlumniLmsService.getLearnerCourses(tenantId, req);
    return res.json(courses);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load learner LMS courses.");
  }
});

meLmsRouter.get("/learning-plans", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const plans = await AlumniLmsService.getLearnerLearningPlans(tenantId, req);
    return res.json(plans);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load assigned learning plans.");
  }
});

meLmsRouter.get("/certificates", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const employee = await AlumniLmsService.resolveActiveLearnerEmployee(tenantId, req);
    if (!employee) return res.json([]);
    const certs = await AlumniLmsService.listCertificates(tenantId, employee.id, req);
    return res.json(certs);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load learner LMS certificates.");
  }
});

meLmsRouter.post("/lessons/:courseId/:lessonId/complete", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const result = await AlumniLmsService.completeContentLesson(
      tenantId,
      req,
      req.params.courseId,
      req.params.lessonId
    );
    return res.json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to mark lesson complete.");
  }
});

meLmsRouter.get("/scorm/:courseId/:lessonId/cmi", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const result = await AlumniLmsService.getScormCmi(
      tenantId,
      req,
      req.params.courseId,
      req.params.lessonId
    );
    return res.json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load SCORM CMI state.");
  }
});

meLmsRouter.post("/scorm/:courseId/:lessonId/cmi", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const result = await AlumniLmsService.saveScormCmi(
      tenantId,
      req,
      req.params.courseId,
      req.params.lessonId,
      req.body || {}
    );
    return res.json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to persist SCORM CMI state.");
  }
});

meLmsRouter.get("/quizzes/:courseId/:lessonId/start", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const result = await AlumniLmsService.startQuiz(
      tenantId,
      req,
      req.params.courseId,
      req.params.lessonId
    );
    return res.json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to start quiz.");
  }
});

meLmsRouter.post("/quizzes/:courseId/:lessonId/submit", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });
    const result = await AlumniLmsService.submitQuiz(
      tenantId,
      req,
      req.params.courseId,
      req.params.lessonId,
      req.body || {}
    );
    return res.json(result);
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to grade quiz submission.");
  }
});
