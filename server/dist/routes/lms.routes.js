"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.lmsRouter = void 0;
const express_1 = require("express");
const lms_service_1 = require("../services/lms.service");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
exports.lmsRouter = (0, express_1.Router)();
exports.lmsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
function resolveTenantId(req) {
    const tid = req.tenantId || req.user?.tenantId;
    return typeof tid === "string" && tid.trim().length > 0 ? tid.trim() : null;
}
function isLmsAdminOrInstructor(req) {
    if ((0, hr_rbac_middleware_1.isHrOrAdminUser)(req, ["hrm.training", "training.manage", "lms.manage"])) {
        return true;
    }
    const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase().trim());
    const wsRole = String(req.user?.workspaceRole || "").toLowerCase().trim();
    return (roles.includes("instructor") ||
        roles.includes("trainer") ||
        wsRole === "instructor" ||
        wsRole === "trainer");
}
function handleLmsError(res, err, fallbackMessage, tag) {
    if (err instanceof lms_service_1.LmsServiceError) {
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
exports.lmsRouter.get("/dashboard", async (req, res) => {
    try {
        const tenantId = resolveTenantId(req);
        if (!tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        const metrics = await lms_service_1.LmsService.getLmsDashboardMetrics(tenantId);
        return res.json({ data: metrics, ...metrics });
    }
    catch (err) {
        return handleLmsError(res, err, "Failed to load LMS dashboard metrics.", "lms:dashboard");
    }
});
/**
 * GET /api/lms/courses
 * List tenant course catalog with enrollment counts and safe assessment metadata
 */
exports.lmsRouter.get("/courses", async (req, res) => {
    try {
        const tenantId = resolveTenantId(req);
        if (!tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        const category = typeof req.query.category === "string" ? req.query.category : undefined;
        const search = typeof req.query.search === "string" ? req.query.search : undefined;
        const courses = await lms_service_1.LmsService.listCourses(tenantId, { category, search });
        return res.json({ data: courses, courses });
    }
    catch (err) {
        return handleLmsError(res, err, "Failed to list courses.", "lms:course:list");
    }
});
/**
 * POST /api/lms/courses
 * Create new course
 */
exports.lmsRouter.post("/courses", async (req, res) => {
    try {
        const tenantId = resolveTenantId(req);
        if (!tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        const { title, slug, category, instructor, durationHours, isMandatory, passingScore, description } = req.body;
        if (!title) {
            return res.status(400).json({ error: "Course title is required." });
        }
        const course = await lms_service_1.LmsService.createCourse(tenantId, {
            title,
            slug,
            category,
            instructor,
            durationHours,
            isMandatory,
            passingScore,
            description,
        });
        return res.status(201).json({ course });
    }
    catch (err) {
        return handleLmsError(res, err, "Failed to create course.", "lms:course:create");
    }
});
/**
 * GET /api/lms/courses/:courseId/assessment
 * Fetch course assessment. Strictly strips `correctIndex` for non-admin learners.
 */
exports.lmsRouter.get("/courses/:courseId/assessment", async (req, res) => {
    try {
        const tenantId = resolveTenantId(req);
        if (!tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        const canViewAnswerKey = isLmsAdminOrInstructor(req);
        const learnerPreviewRequested = String(req.query.mode || "").toLowerCase() === "learner";
        const includeAnswerKey = canViewAnswerKey && !learnerPreviewRequested;
        const assessment = await lms_service_1.LmsService.getCourseAssessment(tenantId, req.params.courseId, {
            includeAnswerKey,
        });
        return res.json({ data: assessment, assessment });
    }
    catch (err) {
        return handleLmsError(res, err, "Failed to load course assessment.", "lms:assessment:get");
    }
});
/**
 * PUT /api/lms/courses/:courseId/assessment
 * Save or update course assessment question bank (Admin / HR / Instructor only)
 */
exports.lmsRouter.put("/courses/:courseId/assessment", async (req, res) => {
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
        const assessment = await lms_service_1.LmsService.saveCourseAssessment(tenantId, req.params.courseId, {
            questions,
            maxAttempts,
            passingScoreOverride,
            title,
            instructions,
        });
        return res.json({ data: assessment, assessment });
    }
    catch (err) {
        return handleLmsError(res, err, "Failed to save course assessment.", "lms:assessment:save");
    }
});
/**
 * POST /api/lms/courses/:courseId/enroll
 * Enroll employee into course
 */
exports.lmsRouter.post("/courses/:courseId/enroll", async (req, res) => {
    try {
        const tenantId = resolveTenantId(req);
        if (!tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        const { employeeId } = req.body;
        if (!employeeId) {
            return res.status(400).json({ error: "Employee ID is required." });
        }
        const enrollment = await lms_service_1.LmsService.enrollEmployee(tenantId, req.params.courseId, employeeId);
        return res.status(201).json({ enrollment });
    }
    catch (err) {
        return handleLmsError(res, err, "Failed to enroll employee.", "lms:course:enroll");
    }
});
/**
 * POST /api/lms/enrollments/:enrollmentId/progress
 * Record course lesson progress
 */
exports.lmsRouter.post("/enrollments/:enrollmentId/progress", async (req, res) => {
    try {
        const tenantId = resolveTenantId(req);
        if (!tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        const { progressPercentage, score } = req.body;
        const enrollment = await lms_service_1.LmsService.updateProgress(tenantId, req.params.enrollmentId, Number(progressPercentage), score !== undefined ? Number(score) : undefined);
        return res.json({ enrollment });
    }
    catch (err) {
        return handleLmsError(res, err, "Failed to update progress.", "lms:progress:update");
    }
});
/**
 * POST /api/lms/enrollments/:enrollmentId/submit-exam
 * Submit learner exam answers for strict server-side auto-grading, retry enforcement & certificate issuance
 */
exports.lmsRouter.post("/enrollments/:enrollmentId/submit-exam", async (req, res) => {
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
        const result = await lms_service_1.LmsService.submitExamAttempt(tenantId, req.params.enrollmentId, answers, {
            actorUserId: req.user?.userId || req.user?.id,
            isAdmin: isLmsAdminOrInstructor(req),
        });
        return res.json({ data: result, ...result });
    }
    catch (err) {
        return handleLmsError(res, err, "Failed to grade exam submission.", "lms:exam:submit");
    }
});
/**
 * GET /api/lms/enrollments/:enrollmentId/certificate
 * Get completion certificate
 */
exports.lmsRouter.get("/enrollments/:enrollmentId/certificate", async (req, res) => {
    try {
        const tenantId = resolveTenantId(req);
        if (!tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        const cert = await lms_service_1.LmsService.getCertificate(tenantId, req.params.enrollmentId);
        return res.json({ certificate: cert });
    }
    catch (err) {
        return handleLmsError(res, err, "Failed to fetch certificate.", "lms:certificate");
    }
});
/**
 * GET /api/lms/certificates/verify/:code
 * Verify cryptographic HMAC-signed LMS certificate authenticity within tenant scope
 */
exports.lmsRouter.get("/certificates/verify/:code", async (req, res) => {
    try {
        const tenantId = resolveTenantId(req);
        if (!tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        const verification = await lms_service_1.LmsService.verifyCertificateCode(tenantId, req.params.code);
        if (!verification.valid) {
            const status = verification.reason === "CERTIFICATE_NOT_FOUND" ? 404 : 400;
            return res.status(status).json({
                data: verification,
                ...verification,
                error: verification.message || "Certificate verification failed.",
            });
        }
        return res.json({ data: verification, ...verification });
    }
    catch (err) {
        return handleLmsError(res, err, "Failed to verify certificate code.", "lms:certificate:verify");
    }
});
