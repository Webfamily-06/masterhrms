"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.meLmsRouter = exports.hrLmsRouter = exports.hrPostFnfRouter = exports.meAlumniRouter = exports.isAlumniOnlySession = exports.requireNonAlumniActiveEmployee = void 0;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
const alumni_lms_service_1 = require("../services/alumni-lms.service");
Object.defineProperty(exports, "requireNonAlumniActiveEmployee", { enumerable: true, get: function () { return alumni_lms_service_1.requireNonAlumniActiveEmployee; } });
Object.defineProperty(exports, "isAlumniOnlySession", { enumerable: true, get: function () { return alumni_lms_service_1.isAlumniOnlySession; } });
const scorm_package_service_1 = require("../services/lms/scorm-package.service");
const audit_service_1 = require("../services/audit.service");
const tenant_context_1 = require("../context/tenant-context");
const pdfkit_1 = __importDefault(require("pdfkit"));
const scormManifestUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 25 * 1024 * 1024 },
});
function optionalScormMultipart(req, res, next) {
    if (req.is("multipart/form-data")) {
        return scormManifestUpload.single("file")(req, res, (err) => {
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
function handleRouteError(res, err, fallbackMessage) {
    if (err instanceof alumni_lms_service_1.AlumniLmsHttpError) {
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
exports.meAlumniRouter = (0, express_1.Router)();
exports.meAlumniRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
exports.meAlumniRouter.get("/overview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const overview = await alumni_lms_service_1.AlumniLmsService.getAlumniOverview(tenantId, req);
        return res.json(overview);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load alumni overview.");
    }
});
exports.meAlumniRouter.post("/tax-pack-request", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const result = await alumni_lms_service_1.AlumniLmsService.createAlumniTaxPackRequest(tenantId, req, req.body || {});
        return res.status(201).json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to submit document re-issuance request.");
    }
});
// =========================================================================
// 2. HR POST-F&F ADDITIONAL SETTLEMENTS ROUTER
//    Mounted at /api/v1/hr/lifecycle/post-fnf (and /api/hr/lifecycle/post-fnf)
// =========================================================================
exports.hrPostFnfRouter = (0, express_1.Router)();
exports.hrPostFnfRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, hr_rbac_middleware_1.requireHrOrAdmin)({
    allowedPermissions: ["hrm.lifecycle.manage", "hrm.payroll.manage", "lifecycle.manage"],
    allowedRoles: ["payroll_admin", "payroll_manager", "finance_manager", "finance"],
    deniedMessage: "Access denied: HR, Payroll, or Finance Administrator privileges are required for Post-F&F settlements.",
}));
exports.hrPostFnfRouter.get("/summary", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const summary = await alumni_lms_service_1.AlumniLmsService.listPostFnfSummary(tenantId, req);
        return res.json(summary);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load Post-F&F summary.");
    }
});
exports.hrPostFnfRouter.get("/:exitId/adjustments", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const data = await alumni_lms_service_1.AlumniLmsService.getPostFnfAdjustments(tenantId, req.params.exitId, req);
        return res.json(data);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load Post-F&F adjustments.");
    }
});
exports.hrPostFnfRouter.post("/:exitId/adjustments", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const actorId = req.user?.userId || req.user?.id || "hr_admin";
        const result = await alumni_lms_service_1.AlumniLmsService.createPostFnfAdjustment(tenantId, req.params.exitId, actorId, req.user?.email, req.body || {}, req);
        return res.status(201).json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create Post-F&F adjustment.");
    }
});
exports.hrPostFnfRouter.patch("/:exitId/adjustments/:adjustmentId", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const actorId = req.user?.userId || req.user?.id || "hr_admin";
        const result = await alumni_lms_service_1.AlumniLmsService.updatePostFnfAdjustment(tenantId, req.params.exitId, req.params.adjustmentId, actorId, req.user?.email, req.body || {}, req);
        return res.json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to update Post-F&F adjustment.");
    }
});
// Body-based PATCH convenience alias (accepts { adjustmentId, status, payoutReference, ... })
exports.hrPostFnfRouter.patch("/:exitId/adjustments", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const adjustmentId = String(req.body?.adjustmentId || req.body?.id || "").trim();
        if (!adjustmentId) {
            return res.status(400).json({ error: "adjustmentId is required.", code: "ADJUSTMENT_ID_REQUIRED" });
        }
        const actorId = req.user?.userId || req.user?.id || "hr_admin";
        const result = await alumni_lms_service_1.AlumniLmsService.updatePostFnfAdjustment(tenantId, req.params.exitId, adjustmentId, actorId, req.user?.email, req.body || {}, req);
        return res.json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to update Post-F&F adjustment.");
    }
});
exports.hrPostFnfRouter.delete("/:exitId/adjustments/:adjustmentId", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const actorId = req.user?.userId || req.user?.id || "hr_admin";
        const result = await alumni_lms_service_1.AlumniLmsService.deletePostFnfAdjustment(tenantId, req.params.exitId, req.params.adjustmentId, actorId, req);
        return res.json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to delete Post-F&F adjustment.");
    }
});
// =========================================================================
// 3. HR CORPORATE LMS ROUTER (Mounted at /api/hr/training/lms)
//    Strictly HR/Admin/Trainer guarded
// =========================================================================
exports.hrLmsRouter = (0, express_1.Router)();
exports.hrLmsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, hr_rbac_middleware_1.requireHrOrAdmin)({
    allowedPermissions: ["hrm.training.manage", "training.manage", "lms.manage"],
    allowedRoles: ["trainer", "learning_admin"],
    deniedMessage: "Access denied: HR Administrator or Trainer privileges are required to manage LMS courses and learning plans.",
}));
exports.hrLmsRouter.get("/courses", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const courses = await alumni_lms_service_1.AlumniLmsService.listHrCourses(tenantId, req);
        return res.json(courses);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list LMS courses.");
    }
});
exports.hrLmsRouter.get("/courses/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const course = await alumni_lms_service_1.AlumniLmsService.getHrCourse(tenantId, req.params.id, req);
        return res.json(course);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load LMS course.");
    }
});
exports.hrLmsRouter.post("/courses", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const actorId = req.user?.userId || req.user?.id || "hr_admin";
        const course = await alumni_lms_service_1.AlumniLmsService.createHrCourse(tenantId, actorId, req.body || {}, req);
        return res.status(201).json(course);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create LMS course.");
    }
});
exports.hrLmsRouter.put("/courses/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const actorId = req.user?.userId || req.user?.id || "hr_admin";
        const course = await alumni_lms_service_1.AlumniLmsService.updateHrCourse(tenantId, req.params.id, actorId, req.body || {}, req);
        return res.json(course);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to update LMS course.");
    }
});
exports.hrLmsRouter.delete("/courses/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const actorId = req.user?.userId || req.user?.id || "hr_admin";
        const result = await alumni_lms_service_1.AlumniLmsService.deleteHrCourse(tenantId, req.params.id, actorId, req);
        return res.json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to delete LMS course.");
    }
});
exports.hrLmsRouter.get("/learning-plans", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const plans = await alumni_lms_service_1.AlumniLmsService.listHrLearningPlans(tenantId, req);
        return res.json(plans);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list learning plans.");
    }
});
exports.hrLmsRouter.post("/learning-plans", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const actorId = req.user?.userId || req.user?.id || "hr_admin";
        const plan = await alumni_lms_service_1.AlumniLmsService.createHrLearningPlan(tenantId, actorId, req.body || {}, req);
        return res.status(201).json(plan);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create learning plan.");
    }
});
exports.hrLmsRouter.put("/learning-plans/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const actorId = req.user?.userId || req.user?.id || "hr_admin";
        const plan = await alumni_lms_service_1.AlumniLmsService.updateHrLearningPlan(tenantId, req.params.id, actorId, req.body || {}, req);
        return res.json(plan);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to update learning plan.");
    }
});
exports.hrLmsRouter.delete("/learning-plans/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const actorId = req.user?.userId || req.user?.id || "hr_admin";
        const result = await alumni_lms_service_1.AlumniLmsService.deleteHrLearningPlan(tenantId, req.params.id, actorId, req);
        return res.json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to delete learning plan.");
    }
});
exports.hrLmsRouter.post("/learning-plans/:id/enroll", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const actorId = req.user?.userId || req.user?.id || "hr_admin";
        const result = await alumni_lms_service_1.AlumniLmsService.enrollMatchingEmployeesForPlan(tenantId, req.params.id, actorId, { employeeIds: Array.isArray(req.body?.employeeIds) ? req.body.employeeIds : undefined }, req);
        return res.status(201).json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to enroll matching employees.");
    }
});
exports.hrLmsRouter.post("/scorm/parse-manifest", optionalScormMultipart, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const uploadedFile = req.file;
        const body = req.body || {};
        let parsed;
        if (uploadedFile?.buffer && uploadedFile.buffer.length > 0) {
            const isZip = /\.zip$/i.test(uploadedFile.originalname || "") ||
                (uploadedFile.buffer.length >= 4 &&
                    uploadedFile.buffer.readUInt32LE(0) === 0x04034b50);
            parsed = alumni_lms_service_1.AlumniLmsService.parseScormManifest(isZip
                ? {
                    zipBuffer: uploadedFile.buffer,
                    fileName: uploadedFile.originalname,
                    packageUrl: body.packageUrl || undefined,
                }
                : {
                    manifestXml: uploadedFile.buffer.toString("utf8"),
                    fileName: uploadedFile.originalname,
                    packageUrl: body.packageUrl || undefined,
                });
        }
        else {
            parsed = alumni_lms_service_1.AlumniLmsService.parseScormManifest({
                manifestXml: body.manifestXml,
                xml: body.xml,
                imsmanifestXml: body.imsmanifestXml,
                zipBase64: body.zipBase64 || body.packageBase64 || body.fileBase64,
                fileName: body.fileName,
                packageUrl: body.packageUrl,
                metadata: body.metadata ||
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
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to parse SCORM manifest.");
    }
});
// FIX-059: Isolated SCORM ZIP validation + safe R2 extraction
exports.hrLmsRouter.post("/scorm/upload-package", optionalScormMultipart, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const uploadedFile = req.file;
        const zipBuffer = uploadedFile?.buffer ||
            (req.body?.zipBase64 ? Buffer.from(String(req.body.zipBase64), "base64") : null);
        if (!zipBuffer || zipBuffer.length === 0) {
            return res.status(400).json({ error: "A SCORM .zip package file is required.", code: "SCORM_FILE_REQUIRED" });
        }
        const metadata = await (0, scorm_package_service_1.extractAndStoreScormPackage)({
            tenantId,
            zipBuffer,
            packageId: req.body?.packageId ? String(req.body.packageId) : undefined,
        });
        await audit_service_1.AuditService.logMutation({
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
        }).catch(() => { });
        return res.status(201).json({ success: true, package: metadata });
    }
    catch (err) {
        if (err instanceof scorm_package_service_1.ScormSecurityError) {
            return res.status(err.statusCode).json({ error: err.message, code: err.code });
        }
        return handleRouteError(res, err, "Failed to validate and store SCORM package.");
    }
});
// FIX-059: Real DB-backed LMS analytics export (CSV / PDF)
exports.hrLmsRouter.get("/analytics/export", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const format = String(req.query.format || "csv").toLowerCase();
        const db = (0, tenant_context_1.getTenantDb)();
        const enrollments = await db.courseEnrollment.findMany({
            where: { tenantId },
            include: {
                course: { select: { title: true, category: true } },
                employee: { select: { employeeCode: true, firstName: true, lastName: true, position: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 2000,
        });
        const rows = enrollments.map((en) => ({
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
            const pdfBuf = await new Promise((resolve, reject) => {
                const doc = new pdfkit_1.default({ margin: 36, size: "A4", layout: "landscape" });
                const chunks = [];
                doc.on("data", (c) => chunks.push(c));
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
        const esc = (v) => {
            let s = v === null || v === undefined ? "" : String(v);
            if (/^[=+\-@\t\r]/.test(s))
                s = `'${s}`;
            return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const header = ["Employee Code", "Employee", "Designation", "Course", "Category", "Status", "Progress %", "Score", "Certificate ID"].join(",");
        const body = rows.map((r) => [r.employeeCode, r.employeeName, r.designation, r.courseTitle, r.category, r.status, r.progressPercent, r.score, r.certificateId].map(esc).join(","));
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="learning-analytics-${new Date().toISOString().slice(0, 10)}.csv"`);
        return res.send([header, ...body].join("\r\n"));
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to export LMS analytics.");
    }
});
exports.hrLmsRouter.get("/certificates", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const certificates = await alumni_lms_service_1.AlumniLmsService.listCertificates(tenantId, undefined, req);
        return res.json(certificates);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load LMS certificates.");
    }
});
// =========================================================================
// 4. ESS CORPORATE LMS ROUTER (Mounted at /api/me/training/lms)
//    Strictly self-scoped + non-alumni write guard
// =========================================================================
exports.meLmsRouter = (0, express_1.Router)();
exports.meLmsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, alumni_lms_service_1.requireNonAlumniActiveEmployee);
exports.meLmsRouter.get("/courses", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const courses = await alumni_lms_service_1.AlumniLmsService.getLearnerCourses(tenantId, req);
        return res.json(courses);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load learner LMS courses.");
    }
});
exports.meLmsRouter.get("/learning-plans", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const plans = await alumni_lms_service_1.AlumniLmsService.getLearnerLearningPlans(tenantId, req);
        return res.json(plans);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load assigned learning plans.");
    }
});
exports.meLmsRouter.get("/certificates", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const employee = await alumni_lms_service_1.AlumniLmsService.resolveActiveLearnerEmployee(tenantId, req);
        if (!employee)
            return res.json([]);
        const certs = await alumni_lms_service_1.AlumniLmsService.listCertificates(tenantId, employee.id, req);
        return res.json(certs);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load learner LMS certificates.");
    }
});
exports.meLmsRouter.post("/lessons/:courseId/:lessonId/complete", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const result = await alumni_lms_service_1.AlumniLmsService.completeContentLesson(tenantId, req, req.params.courseId, req.params.lessonId);
        return res.json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to mark lesson complete.");
    }
});
exports.meLmsRouter.get("/scorm/:courseId/:lessonId/cmi", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const result = await alumni_lms_service_1.AlumniLmsService.getScormCmi(tenantId, req, req.params.courseId, req.params.lessonId);
        return res.json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load SCORM CMI state.");
    }
});
exports.meLmsRouter.post("/scorm/:courseId/:lessonId/cmi", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const result = await alumni_lms_service_1.AlumniLmsService.saveScormCmi(tenantId, req, req.params.courseId, req.params.lessonId, req.body || {});
        return res.json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to persist SCORM CMI state.");
    }
});
exports.meLmsRouter.get("/quizzes/:courseId/:lessonId/start", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const result = await alumni_lms_service_1.AlumniLmsService.startQuiz(tenantId, req, req.params.courseId, req.params.lessonId);
        return res.json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to start quiz.");
    }
});
exports.meLmsRouter.post("/quizzes/:courseId/:lessonId/submit", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const result = await alumni_lms_service_1.AlumniLmsService.submitQuiz(tenantId, req, req.params.courseId, req.params.lessonId, req.body || {});
        return res.json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to grade quiz submission.");
    }
});
