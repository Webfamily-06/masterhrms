"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.verticalsEducationRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const credential_vault_service_1 = require("../services/security/credential-vault.service");
const education_vertical_service_1 = require("../services/verticals/education-vertical.service");
exports.verticalsEducationRouter = (0, express_1.Router)();
// Guard every 7B Education Vertical endpoint with JWT auth and strict tenant context isolation
exports.verticalsEducationRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
function extractCallerContext(req) {
    const tenantId = req.user?.tenantId || req.tenantId || null;
    const userId = req.user?.userId || req.user?.id || null;
    return { tenantId, userId };
}
function handleRouteError(res, err, fallbackMessage) {
    if (err instanceof education_vertical_service_1.EducationVerticalError) {
        return res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
            ...(err.details ? { details: err.details } : {}),
        });
    }
    if (err instanceof credential_vault_service_1.CredentialVaultError) {
        return res.status(400).json({
            error: err.message,
            code: err.code,
        });
    }
    console.error("[VerticalsEducationRoutes Error]:", err);
    return res.status(500).json({
        error: fallbackMessage,
        code: "INTERNAL_ERROR",
    });
}
function missingContext(res) {
    return res.status(403).json({
        error: "Forbidden: Valid authenticated tenant context required.",
        code: "MISSING_CONTEXT",
    });
}
// ─── Overview ────────────────────────────────────────────────────────────────
/**
 * GET /api/verticals/education/overview
 */
exports.verticalsEducationRouter.get("/overview", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const overview = await education_vertical_service_1.EducationVerticalService.getOverview(tenantId);
        return res.status(200).json(overview);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load Education vertical overview.");
    }
});
// ─── Classes & Cohort Promotion ──────────────────────────────────────────────
/**
 * GET /api/verticals/education/classes
 */
exports.verticalsEducationRouter.get("/classes", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const classes = await education_vertical_service_1.EducationVerticalService.listClassRooms(tenantId);
        return res.status(200).json({ classes, total: classes.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list classrooms.");
    }
});
/**
 * POST /api/verticals/education/classes
 */
exports.verticalsEducationRouter.post("/classes", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const created = await education_vertical_service_1.EducationVerticalService.createClassRoom(tenantId, req.body || {}, userId);
        return res.status(201).json(created);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create classroom.");
    }
});
/**
 * POST /api/verticals/education/classes/promote
 */
exports.verticalsEducationRouter.post("/classes/promote", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const result = await education_vertical_service_1.EducationVerticalService.promoteAcademicCohort(tenantId, req.body || {}, userId);
        return res.status(200).json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to promote academic cohort.");
    }
});
// ─── HRMS-Bound Faculty ──────────────────────────────────────────────────────
/**
 * GET /api/verticals/education/faculty
 */
exports.verticalsEducationRouter.get("/faculty", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const faculty = await education_vertical_service_1.EducationVerticalService.listFaculty(tenantId);
        return res.status(200).json({ faculty, total: faculty.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list faculty.");
    }
});
/**
 * POST /api/verticals/education/faculty
 */
exports.verticalsEducationRouter.post("/faculty", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const faculty = await education_vertical_service_1.EducationVerticalService.registerFaculty(tenantId, req.body || {}, userId);
        return res.status(201).json(faculty);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to register faculty member.");
    }
});
// ─── Admissions, Students & Alumni ───────────────────────────────────────────
/**
 * GET /api/verticals/education/admissions
 */
exports.verticalsEducationRouter.get("/admissions", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const status = typeof req.query.status === "string" ? req.query.status : undefined;
        const branchName = typeof req.query.branchName === "string" ? req.query.branchName : undefined;
        const admissions = await education_vertical_service_1.EducationVerticalService.listAdmissions(tenantId, {
            status,
            branchName,
        });
        return res.status(200).json({ admissions, total: admissions.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list admissions.");
    }
});
/**
 * POST /api/verticals/education/admissions
 */
exports.verticalsEducationRouter.post("/admissions", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const admission = await education_vertical_service_1.EducationVerticalService.submitAdmission(tenantId, req.body || {}, userId);
        return res.status(201).json(admission);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to submit student admission.");
    }
});
/**
 * POST /api/verticals/education/admissions/:id/enroll
 */
exports.verticalsEducationRouter.post("/admissions/:id/enroll", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const enrolled = await education_vertical_service_1.EducationVerticalService.approveAndEnrollAdmission(tenantId, req.params.id, userId);
        return res.status(200).json(enrolled);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to approve and enroll student admission.");
    }
});
/**
 * GET /api/verticals/education/students
 */
exports.verticalsEducationRouter.get("/students", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const classId = typeof req.query.classId === "string" ? req.query.classId : undefined;
        const status = typeof req.query.status === "string" ? req.query.status : undefined;
        const students = await education_vertical_service_1.EducationVerticalService.listStudents(tenantId, { classId, status });
        return res.status(200).json({ students, total: students.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list students.");
    }
});
/**
 * GET /api/verticals/education/students/:id/health-notes
 */
exports.verticalsEducationRouter.get("/students/:id/health-notes", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const decrypted = await education_vertical_service_1.EducationVerticalService.getStudentHealthNotes(tenantId, req.params.id);
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        return res.status(200).json(decrypted);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to decrypt student health notes.");
    }
});
/**
 * GET /api/verticals/education/alumni
 */
exports.verticalsEducationRouter.get("/alumni", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const alumni = await education_vertical_service_1.EducationVerticalService.listAlumni(tenantId);
        return res.status(200).json({ alumni, total: alumni.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list alumni registry.");
    }
});
// ─── Clash-Free Timetable & Teacher Workload ─────────────────────────────────
/**
 * GET /api/verticals/education/timetable
 */
exports.verticalsEducationRouter.get("/timetable", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const classId = typeof req.query.classId === "string" ? req.query.classId : undefined;
        const teacherEmployeeId = typeof req.query.teacherEmployeeId === "string" ? req.query.teacherEmployeeId : undefined;
        const roomNumber = typeof req.query.roomNumber === "string" ? req.query.roomNumber : undefined;
        let dayOfWeek;
        if (typeof req.query.dayOfWeek === "string" && req.query.dayOfWeek.trim().length > 0) {
            const parsed = Number(req.query.dayOfWeek);
            if (!Number.isInteger(parsed) || parsed < 1 || parsed > 6) {
                return res.status(400).json({
                    error: "dayOfWeek filter must be an integer between 1 (Monday) and 6 (Saturday).",
                    code: "INVALID_DAY_OF_WEEK",
                });
            }
            dayOfWeek = parsed;
        }
        const periods = await education_vertical_service_1.EducationVerticalService.listTimetable(tenantId, {
            classId,
            teacherEmployeeId,
            roomNumber,
            dayOfWeek,
        });
        return res.status(200).json({ periods, total: periods.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load class timetable.");
    }
});
/**
 * POST /api/verticals/education/timetable/periods
 */
exports.verticalsEducationRouter.post("/timetable/periods", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const period = await education_vertical_service_1.EducationVerticalService.schedulePeriod(tenantId, req.body || {}, userId);
        return res.status(201).json(period);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to schedule timetable period.");
    }
});
/**
 * GET /api/verticals/education/timetable/teacher/:employeeId
 */
exports.verticalsEducationRouter.get("/timetable/teacher/:employeeId", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const workload = await education_vertical_service_1.EducationVerticalService.getTeacherWorkload(tenantId, req.params.employeeId);
        return res.status(200).json(workload);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to compute teacher weekly workload.");
    }
});
// ─── Exams & Report Cards ────────────────────────────────────────────────────
/**
 * GET /api/verticals/education/exams/scores
 */
exports.verticalsEducationRouter.get("/exams/scores", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const studentId = typeof req.query.studentId === "string" ? req.query.studentId : undefined;
        const termName = typeof req.query.termName === "string"
            ? req.query.termName
            : typeof req.query.term === "string"
                ? req.query.term
                : undefined;
        const scores = await education_vertical_service_1.EducationVerticalService.listExamScores(tenantId, {
            studentId,
            termName,
        });
        return res.status(200).json({ scores, total: scores.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list exam scores.");
    }
});
/**
 * POST /api/verticals/education/exams/scores
 */
exports.verticalsEducationRouter.post("/exams/scores", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const scoreRecord = await education_vertical_service_1.EducationVerticalService.recordExamScore(tenantId, req.body || {}, userId);
        return res.status(201).json(scoreRecord);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to record exam score.");
    }
});
/**
 * GET /api/verticals/education/students/:id/report-card?termName=Fall%202026
 */
exports.verticalsEducationRouter.get("/students/:id/report-card", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const rawTerm = typeof req.query.termName === "string"
            ? req.query.termName
            : typeof req.query.term === "string"
                ? req.query.term
                : "";
        if (!rawTerm.trim()) {
            return res.status(400).json({
                error: "Query parameter 'termName' is required.",
                code: "INVALID_INPUT",
            });
        }
        const reportCard = await education_vertical_service_1.EducationVerticalService.generateReportCard(tenantId, req.params.id, rawTerm);
        return res.status(200).json(reportCard);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to generate student report card.");
    }
});
// ─── Scholarships & Net Tuition Calculator ───────────────────────────────────
/**
 * GET /api/verticals/education/scholarships
 */
exports.verticalsEducationRouter.get("/scholarships", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const studentId = typeof req.query.studentId === "string" ? req.query.studentId : undefined;
        const academicYear = typeof req.query.academicYear === "string" ? req.query.academicYear : undefined;
        const scholarships = await education_vertical_service_1.EducationVerticalService.listScholarships(tenantId, {
            studentId,
            academicYear,
        });
        return res.status(200).json({ scholarships, total: scholarships.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list scholarships.");
    }
});
/**
 * POST /api/verticals/education/scholarships
 */
exports.verticalsEducationRouter.post("/scholarships", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const scholarship = await education_vertical_service_1.EducationVerticalService.grantScholarship(tenantId, req.body || {}, userId);
        return res.status(201).json(scholarship);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to grant scholarship.");
    }
});
/**
 * POST /api/verticals/education/fees/calculate
 */
exports.verticalsEducationRouter.post("/fees/calculate", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const calculation = await education_vertical_service_1.EducationVerticalService.calculateNetTuition(tenantId, req.body || {});
        return res.status(200).json(calculation);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to calculate net tuition.");
    }
});
// ─── Campus Library Circulation ──────────────────────────────────────────────
/**
 * GET /api/verticals/education/library/books
 */
exports.verticalsEducationRouter.get("/library/books", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const books = await education_vertical_service_1.EducationVerticalService.listLibraryBooks(tenantId);
        return res.status(200).json({ books, total: books.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list library books.");
    }
});
/**
 * POST /api/verticals/education/library/books
 */
exports.verticalsEducationRouter.post("/library/books", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const book = await education_vertical_service_1.EducationVerticalService.addLibraryBook(tenantId, req.body || {}, userId);
        return res.status(201).json(book);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to add library book.");
    }
});
/**
 * GET /api/verticals/education/library/loans
 */
exports.verticalsEducationRouter.get("/library/loans", async (req, res) => {
    try {
        const { tenantId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const status = typeof req.query.status === "string" ? req.query.status : undefined;
        const borrowerId = typeof req.query.borrowerId === "string" ? req.query.borrowerId : undefined;
        const bookId = typeof req.query.bookId === "string" ? req.query.bookId : undefined;
        const loans = await education_vertical_service_1.EducationVerticalService.listLibraryLoans(tenantId, {
            status,
            borrowerId,
            bookId,
        });
        return res.status(200).json({ loans, total: loans.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list library loans.");
    }
});
/**
 * POST /api/verticals/education/library/checkout
 */
exports.verticalsEducationRouter.post("/library/checkout", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const loan = await education_vertical_service_1.EducationVerticalService.checkoutBook(tenantId, req.body || {}, userId);
        return res.status(201).json(loan);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to check out library book.");
    }
});
/**
 * POST /api/verticals/education/library/loans/:id/return
 */
exports.verticalsEducationRouter.post("/library/loans/:id/return", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId)
            return missingContext(res);
        const returned = await education_vertical_service_1.EducationVerticalService.returnBook(tenantId, req.params.id, req.body || {}, userId);
        return res.status(200).json(returned);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to process library book return.");
    }
});
