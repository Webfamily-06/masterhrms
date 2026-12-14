"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.jobBoardRouter = void 0;
const express_1 = require("express");
const job_board_service_1 = require("../services/job-board.service");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
exports.jobBoardRouter = (0, express_1.Router)();
/**
 * GET /api/job-board/public/:tenantId
 * Public discovery endpoint for active job postings
 */
exports.jobBoardRouter.get("/public/:tenantId", async (req, res) => {
    try {
        const { tenantId } = req.params;
        const { departmentId, location, search } = req.query;
        const jobs = await job_board_service_1.JobBoardService.listPublishedJobs(tenantId, {
            departmentId: departmentId ? String(departmentId) : undefined,
            location: location ? String(location) : undefined,
            search: search ? String(search) : undefined,
        });
        return res.json({ jobs, total: jobs.length });
    }
    catch (err) {
        console.error("[job-board:public:list] error:", err);
        return res.status(500).json({ error: err.message || "Failed to load public job postings." });
    }
});
/**
 * GET /api/job-board/public/:tenantId/track/:trackingId
 * Public sanitized candidate tracking portal endpoint (optional ?email= verification)
 */
exports.jobBoardRouter.get("/public/:tenantId/track/:trackingId", async (req, res) => {
    try {
        const { tenantId, trackingId } = req.params;
        const email = req.query?.email ? String(req.query.email) : undefined;
        const tracking = await job_board_service_1.JobBoardService.trackApplicationByCode(tenantId, trackingId, email);
        if (!tracking) {
            return res.status(404).json({
                error: "Application not found for the provided tracking ID.",
                code: "APPLICATION_NOT_FOUND",
            });
        }
        return res.json(tracking);
    }
    catch (err) {
        if (err instanceof job_board_service_1.JobBoardError) {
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
exports.jobBoardRouter.post("/public/:tenantId/apply/:jobPostingId", async (req, res) => {
    try {
        const { tenantId, jobPostingId } = req.params;
        const { fullName, email, phone, resumeUrl, coverLetter, portfolioUrl, yearsOfExperience, expectedSalary } = req.body || {};
        if (!fullName || !email) {
            return res.status(400).json({ error: "Full name and email are required to apply." });
        }
        const application = await job_board_service_1.JobBoardService.submitApplication(tenantId, jobPostingId, {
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
    }
    catch (err) {
        if (err instanceof job_board_service_1.DuplicateApplicationError) {
            return res.status(409).json({
                error: err.message,
                code: err.code,
                trackingId: err.trackingId,
            });
        }
        if (err instanceof job_board_service_1.JobBoardError) {
            return res.status(err.statusCode).json({ error: err.message, code: err.code });
        }
        console.error("[job-board:apply] error:", err);
        return res.status(500).json({ error: err.message || "Failed to submit application." });
    }
});
exports.jobBoardRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
/**
 * GET /api/job-board/internal/openings
 * Authenticated Internal Job Mobility portal openings enriched with HRM Employee profile & application status
 */
exports.jobBoardRouter.get("/internal/openings", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        const userId = req.user?.userId || req.user?.id;
        const { departmentId, location, search, employmentType } = req.query;
        const result = await job_board_service_1.JobBoardService.listInternalOpenings(tenantId, userId, {
            departmentId: departmentId ? String(departmentId) : undefined,
            location: location ? String(location) : undefined,
            search: search ? String(search) : undefined,
            employmentType: employmentType ? String(employmentType) : undefined,
        });
        return res.json(result);
    }
    catch (err) {
        if (err instanceof job_board_service_1.JobBoardError) {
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
exports.jobBoardRouter.post("/internal/apply/:jobPostingId", async (req, res) => {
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
        const application = await job_board_service_1.JobBoardService.submitInternalApplication(tenantId, req.params.jobPostingId, userId, {
            coverNote: coverNote ?? coverLetter,
            resumeUrl,
            portfolioUrl,
        });
        return res.status(201).json({
            application,
            trackingId: application.trackingId,
            source: application.source,
        });
    }
    catch (err) {
        if (err instanceof job_board_service_1.DuplicateApplicationError) {
            return res.status(409).json({
                error: err.message,
                code: err.code,
                trackingId: err.trackingId,
            });
        }
        if (err instanceof job_board_service_1.JobBoardError) {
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
exports.jobBoardRouter.get("/headcount-budget/:departmentId", async (req, res) => {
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
        const validation = await job_board_service_1.JobBoardService.validateDepartmentHeadcountBudget(tenantId, req.params.departmentId, requestedOpenings, proposedAnnualBudget);
        return res.json({ validation });
    }
    catch (err) {
        if (err instanceof job_board_service_1.JobBoardError) {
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
exports.jobBoardRouter.post("/candidates/:candidateId/onboarding-handoff", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        const { buddyEmployeeId, hrOwnerEmployeeId, targetJoiningDate } = req.body || {};
        const handoff = await job_board_service_1.JobBoardService.buildOfferBuddyOnboardingHandoff(tenantId, req.params.candidateId, {
            buddyEmployeeId,
            hrOwnerEmployeeId,
            targetJoiningDate,
        });
        return res.json({ handoff });
    }
    catch (err) {
        if (err instanceof job_board_service_1.JobBoardError) {
            return res.status(err.statusCode).json({ error: err.message, code: err.code });
        }
        console.error("[job-board:onboarding-handoff] error:", err);
        return res.status(500).json({ error: err.message || "Failed to build onboarding handoff." });
    }
});
/**
 * PUT /api/job-board/candidates/:candidateId/stage
 * Recruiter updates candidate stage
 */
exports.jobBoardRouter.put("/candidates/:candidateId/stage", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId || "default";
        const { stage, notes } = req.body || {};
        if (!stage) {
            return res.status(400).json({ error: "Candidate stage is required." });
        }
        const candidate = await job_board_service_1.JobBoardService.updateCandidateStage(tenantId, req.params.candidateId, stage, notes);
        return res.json({ candidate });
    }
    catch (err) {
        if (err instanceof job_board_service_1.JobBoardError) {
            return res.status(err.statusCode).json({ error: err.message, code: err.code });
        }
        console.error("[job-board:stage:update] error:", err);
        return res.status(500).json({ error: err.message || "Failed to update candidate stage." });
    }
});
