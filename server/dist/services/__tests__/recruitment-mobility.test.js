"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const state = vitest_1.vi.hoisted(() => ({
    departments: [],
    employees: [],
    jobPostings: [],
    jobCandidates: [],
    jobCandidateInterviews: [],
    candidateSources: [],
    candidateOffers: [],
    candidateOnboardings: [],
    workforcePositions: [],
    idCounter: 1,
}));
function matchStringFilter(actual, filter) {
    if (filter === undefined)
        return true;
    if (typeof filter === "string")
        return actual === filter;
    if (filter && typeof filter === "object") {
        if (filter.equals !== undefined) {
            if (filter.mode === "insensitive") {
                return String(actual || "").toLowerCase() === String(filter.equals).toLowerCase();
            }
            return actual === filter.equals;
        }
        if (filter.contains !== undefined) {
            if (filter.mode === "insensitive") {
                return String(actual || "")
                    .toLowerCase()
                    .includes(String(filter.contains).toLowerCase());
            }
            return String(actual || "").includes(String(filter.contains));
        }
        if (Array.isArray(filter.in)) {
            return filter.in.includes(actual);
        }
        if (Array.isArray(filter.notIn)) {
            return !filter.notIn.includes(actual);
        }
    }
    return true;
}
function matchDateFilter(actual, filter) {
    if (!filter || typeof filter !== "object")
        return true;
    const ts = actual instanceof Date ? actual.getTime() : new Date(actual).getTime();
    if (filter.gte !== undefined && ts < new Date(filter.gte).getTime())
        return false;
    if (filter.gt !== undefined && ts <= new Date(filter.gt).getTime())
        return false;
    if (filter.lte !== undefined && ts > new Date(filter.lte).getTime())
        return false;
    if (filter.lt !== undefined && ts >= new Date(filter.lt).getTime())
        return false;
    return true;
}
function matchWhere(row, where) {
    if (!where)
        return true;
    for (const [key, cond] of Object.entries(where)) {
        if (cond === undefined)
            continue;
        if (key === "OR" && Array.isArray(cond)) {
            if (!cond.some((sub) => matchWhere(row, sub)))
                return false;
            continue;
        }
        if (key === "createdAt" && typeof cond === "object" && cond !== null) {
            if (!matchDateFilter(row[key], cond))
                return false;
            continue;
        }
        if (!matchStringFilter(row[key], cond))
            return false;
    }
    return true;
}
function hydrateCandidate(c, includeOrSelect) {
    const jobPosting = state.jobPostings.find((j) => j.id === c.jobPostingId) || null;
    const interviews = state.jobCandidateInterviews
        .filter((iv) => iv.candidateId === c.id)
        .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
    const offers = state.candidateOffers
        .filter((o) => o.candidateId === c.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const onboarding = state.candidateOnboardings.find((o) => o.candidateId === c.id) || null;
    // Deliberately return ALL fields (including sensitive ones) on raw candidate/interview
    // to prove trackApplicationByCode strips them even if the DB layer returned extra columns!
    return {
        ...c,
        ...(includeOrSelect?.jobPosting ? { jobPosting } : {}),
        ...(includeOrSelect?.interviews ? { interviews } : {}),
        ...(includeOrSelect?.offers ? { offers } : {}),
        ...(includeOrSelect?.onboarding ? { onboarding } : {}),
    };
}
const mockPrisma = vitest_1.vi.hoisted(() => ({
    jobPosting: {
        findMany: vitest_1.vi.fn(async (args) => {
            return state.jobPostings.filter((j) => matchWhere(j, args?.where));
        }),
        findFirst: vitest_1.vi.fn(async (args) => {
            return state.jobPostings.find((j) => matchWhere(j, args?.where)) || null;
        }),
    },
    jobCandidate: {
        findFirst: vitest_1.vi.fn(async (args) => {
            const list = state.jobCandidates
                .filter((c) => matchWhere(c, args?.where))
                .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
            const first = list[0];
            return first ? hydrateCandidate(first, args?.include || args?.select) : null;
        }),
        findMany: vitest_1.vi.fn(async (args) => {
            return state.jobCandidates
                .filter((c) => matchWhere(c, args?.where))
                .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                .map((c) => hydrateCandidate(c, args?.include || args?.select));
        }),
        create: vitest_1.vi.fn(async (args) => {
            const now = new Date("2026-06-15T10:00:00.000Z");
            const record = {
                id: `cand-uuid-${state.idCounter++}`,
                rating: 0,
                interviewerNotes: null,
                isConvertedToEmployee: false,
                createdAt: now,
                updatedAt: now,
                ...args.data,
            };
            state.jobCandidates.push(record);
            return record;
        }),
        update: vitest_1.vi.fn(async (args) => {
            const idx = state.jobCandidates.findIndex((c) => c.id === args?.where?.id);
            if (idx === -1)
                throw new Error("Candidate not found");
            const updated = {
                ...state.jobCandidates[idx],
                ...args.data,
                updatedAt: new Date("2026-06-20T12:00:00.000Z"),
            };
            state.jobCandidates[idx] = updated;
            return updated;
        }),
    },
    employee: {
        findFirst: vitest_1.vi.fn(async (args) => {
            return state.employees.find((e) => matchWhere(e, args?.where)) || null;
        }),
    },
    candidateSource: {
        findFirst: vitest_1.vi.fn(async (args) => {
            return state.candidateSources.find((s) => matchWhere(s, args?.where)) || null;
        }),
    },
    department: {
        findFirst: vitest_1.vi.fn(async (args) => {
            const dept = state.departments.find((d) => matchWhere(d, args?.where));
            if (!dept)
                return null;
            const empCount = state.employees.filter((e) => e.tenantId === dept.tenantId && e.departmentId === dept.id).length;
            return {
                ...dept,
                _count: { employees: empCount },
            };
        }),
    },
    workforcePosition: {
        findMany: vitest_1.vi.fn(async (args) => {
            return state.workforcePositions.filter((wp) => matchWhere(wp, args?.where));
        }),
    },
    candidateOnboarding: {
        update: vitest_1.vi.fn(async (args) => {
            const idx = state.candidateOnboardings.findIndex((o) => o.id === args?.where?.id);
            if (idx === -1)
                throw new Error("Onboarding not found");
            const updated = { ...state.candidateOnboardings[idx], ...args.data };
            state.candidateOnboardings[idx] = updated;
            return updated;
        }),
    },
}));
vitest_1.vi.mock("../../prisma", () => ({
    prisma: mockPrisma,
    rawPrisma: mockPrisma,
}));
vitest_1.vi.mock("../../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        return next();
    },
}));
vitest_1.vi.mock("../../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (req, res, next) => {
        if (!req.user?.tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        req.tenantId = req.user.tenantId;
        return next();
    },
}));
const job_board_service_1 = require("../job-board.service");
const job_board_routes_1 = require("../../routes/job-board.routes");
function createTestApp(authUser) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use((req, _res, next) => {
        if (authUser) {
            req.user = authUser;
        }
        next();
    });
    app.use("/api/job-board", job_board_routes_1.jobBoardRouter);
    return app;
}
async function invokeApp(app, method, path, body) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                reject(new Error("Failed to bind ephemeral port"));
                return;
            }
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: payload
                    ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
                    : {},
            }, (res) => {
                const chunks = [];
                res.on("data", (chunk) => chunks.push(chunk));
                res.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try {
                        json = JSON.parse(text);
                    }
                    catch {
                        json = null;
                    }
                    server.close(() => resolve({ status: res.statusCode || 500, json, text }));
                });
            });
            req.on("error", (err) => {
                server.close(() => reject(err));
            });
            if (payload)
                req.write(payload);
            req.end();
        });
    });
}
(0, vitest_1.describe)("Phase 2.1 — Recruitment Public Tracking, Deduplication & Internal Mobility", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        state.idCounter = 1;
        state.departments = [
            { id: "dept-eng", tenantId: "tenant-alpha", name: "Engineering" },
            { id: "dept-fin", tenantId: "tenant-alpha", name: "Finance" },
            { id: "dept-beta", tenantId: "tenant-beta", name: "Operations" },
        ];
        state.employees = [
            {
                id: "emp-alpha-1",
                tenantId: "tenant-alpha",
                userId: "user-alpha-1",
                employeeCode: "EMP-1001",
                firstName: "Priya",
                lastName: "Nair",
                email: "Priya.Nair@acme.io",
                phone: "+91-9876543210",
                position: "Senior Engineer",
                status: "active",
                departmentId: "dept-eng",
                designationId: "desig-se",
                joinedAt: new Date("2023-01-15T00:00:00.000Z"),
                department: { id: "dept-eng", name: "Engineering" },
                designation: { id: "desig-se", name: "Senior Software Engineer" },
                branch: { id: "branch-blr", name: "Bengaluru HQ" },
            },
            {
                id: "emp-alpha-buddy",
                tenantId: "tenant-alpha",
                userId: "user-alpha-buddy",
                employeeCode: "EMP-1002",
                firstName: "Rohan",
                lastName: "Verma",
                email: "rohan.verma@acme.io",
                phone: "+91-9811122233",
                position: "Staff Architect",
                status: "active",
                departmentId: "dept-eng",
                designationId: "desig-arch",
                department: { id: "dept-eng", name: "Engineering" },
                designation: { id: "desig-arch", name: "Staff Architect" },
                branch: { id: "branch-blr", name: "Bengaluru HQ" },
            },
            {
                id: "emp-beta-1",
                tenantId: "tenant-beta",
                userId: "user-beta-1",
                employeeCode: "EMP-9001",
                firstName: "Maya",
                lastName: "Singh",
                email: "maya.singh@beta.io",
                phone: "+91-9000000001",
                position: "Ops Lead",
                status: "active",
                departmentId: "dept-beta",
                designationId: "desig-ops",
                department: { id: "dept-beta", name: "Operations" },
                designation: { id: "desig-ops", name: "Operations Lead" },
                branch: null,
            },
        ];
        state.jobPostings = [
            {
                id: "job-alpha-1",
                tenantId: "tenant-alpha",
                departmentId: "dept-eng",
                designationId: "desig-lead",
                title: "Principal Backend Engineer",
                slug: "principal-backend-engineer",
                jobCode: "JOB-ENG-001",
                location: "Bengaluru / Hybrid",
                employmentType: "full_time",
                experienceLevel: "Lead",
                salaryMin: 3500000,
                salaryMax: 4800000,
                budgetMax: 5000000,
                openingsCount: 2,
                headcountApproved: 3,
                status: "published",
                description: "Lead distributed HRMS backend services.",
                requirements: "TypeScript, PostgreSQL, Prisma",
                benefits: "ESOPs, Health Cover",
                createdAt: new Date("2026-05-01T00:00:00.000Z"),
                department: { id: "dept-eng", name: "Engineering" },
                designation: { id: "desig-lead", name: "Principal Engineer" },
                branch: { id: "branch-blr", name: "Bengaluru HQ" },
            },
            {
                id: "job-alpha-internal",
                tenantId: "tenant-alpha",
                departmentId: "dept-fin",
                designationId: "desig-fpa",
                title: "FP&A Strategy Manager (Internal)",
                slug: "fpa-strategy-manager-internal",
                jobCode: "JOB-FIN-002",
                location: "Remote",
                employmentType: "full_time",
                experienceLevel: "Senior",
                salaryMin: 2400000,
                salaryMax: 3200000,
                budgetMax: 3200000,
                openingsCount: 1,
                status: "internal",
                description: "Internal mobility opening for Finance Strategy.",
                requirements: "3+ years FP&A",
                benefits: "Flexible Hours",
                createdAt: new Date("2026-05-10T00:00:00.000Z"),
                department: { id: "dept-fin", name: "Finance" },
                designation: { id: "desig-fpa", name: "Finance Manager" },
                branch: null,
            },
            {
                id: "job-alpha-draft",
                tenantId: "tenant-alpha",
                departmentId: "dept-eng",
                title: "Confidential Draft Role",
                slug: "confidential-draft-role",
                location: "Remote",
                employmentType: "full_time",
                experienceLevel: "Mid-Level",
                openingsCount: 1,
                status: "draft",
                description: "Not yet published.",
                createdAt: new Date("2026-05-11T00:00:00.000Z"),
            },
            {
                id: "job-beta-1",
                tenantId: "tenant-beta",
                departmentId: "dept-beta",
                title: "Beta Tenant Operations Director",
                slug: "beta-ops-director",
                location: "Mumbai",
                employmentType: "full_time",
                experienceLevel: "Director",
                openingsCount: 1,
                status: "published",
                description: "Tenant Beta exclusive job.",
                createdAt: new Date("2026-05-12T00:00:00.000Z"),
            },
        ];
        state.candidateSources = [
            { id: "src-internal-alpha", tenantId: "tenant-alpha", name: "Internal Mobility", code: "internal_mobility" },
        ];
        state.jobCandidates = [];
        state.jobCandidateInterviews = [];
        state.candidateOffers = [];
        state.candidateOnboardings = [];
        state.workforcePositions = [
            {
                id: "wp-eng-1",
                tenantId: "tenant-alpha",
                departmentId: "dept-eng",
                status: "active",
                sanctionedHeadcount: 5,
                filledHeadcount: 2,
                totalBudgetAmount: 10000000,
            },
        ];
    });
    // ═══════════════════════════════════════════════════════════════════
    // 1. DETERMINISTIC TRACKING ID GENERATION
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("generateTrackingId", () => {
        (0, vitest_1.it)("produces deterministic TRK-YYYY-XXXXXX codes without requiring DB migrations", () => {
            const createdAt = new Date("2026-07-04T09:30:00.000Z");
            const idA1 = (0, job_board_service_1.generateTrackingId)("550e8400-e29b-41d4-a716-446655440000", createdAt);
            const idA2 = job_board_service_1.JobBoardService.generateTrackingId("550e8400-e29b-41d4-a716-446655440000", createdAt);
            const idB = (0, job_board_service_1.generateTrackingId)("660f9511-f3ac-52e5-b827-557766551111", createdAt);
            const idPrevYear = (0, job_board_service_1.generateTrackingId)("550e8400-e29b-41d4-a716-446655440000", "2025-11-20T00:00:00.000Z");
            (0, vitest_1.expect)(idA1).toMatch(/^TRK-2026-[A-Z0-9]{6}$/);
            (0, vitest_1.expect)(idA1).toBe(idA2);
            (0, vitest_1.expect)(idB).toMatch(/^TRK-2026-[A-Z0-9]{6}$/);
            (0, vitest_1.expect)(idB).not.toBe(idA1);
            (0, vitest_1.expect)(idPrevYear).toMatch(/^TRK-2025-[A-Z0-9]{6}$/);
            (0, vitest_1.expect)(idPrevYear.slice(-6)).toBe(idA1.slice(-6));
        });
        (0, vitest_1.it)("throws 400 JobBoardError when candidateId is empty", () => {
            (0, vitest_1.expect)(() => (0, job_board_service_1.generateTrackingId)("   ")).toThrow(job_board_service_1.JobBoardError);
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 2. DUPLICATE DETECTION & HTTP 409 ON PUBLIC APPLY
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Duplicate application detection & HTTP 409", () => {
        (0, vitest_1.it)("detects normalized lowercase email + jobPostingId duplicates and returns HTTP 409 with existing trackingId", async () => {
            const app = createTestApp();
            const firstRes = await invokeApp(app, "POST", "/api/job-board/public/tenant-alpha/apply/job-alpha-1", {
                fullName: "Aarav Mehta",
                email: "Aarav.Mehta@Example.COM ",
                phone: "+91-9988776655",
                expectedSalary: 4200000,
            });
            (0, vitest_1.expect)(firstRes.status).toBe(201);
            (0, vitest_1.expect)(firstRes.json.trackingId).toMatch(/^TRK-2026-[A-Z0-9]{6}$/);
            (0, vitest_1.expect)(firstRes.json.application.trackingId).toBe(firstRes.json.trackingId);
            (0, vitest_1.expect)(firstRes.json.application.email).toBe("aarav.mehta@example.com");
            (0, vitest_1.expect)(state.jobCandidates).toHaveLength(1);
            // Re-apply with mixed casing and leading/trailing spaces -> must return 409 + existing trackingId
            const dupRes = await invokeApp(app, "POST", "/api/job-board/public/tenant-alpha/apply/job-alpha-1", {
                fullName: "Aarav Mehta",
                email: "  aarav.mehta@example.com",
            });
            (0, vitest_1.expect)(dupRes.status).toBe(409);
            (0, vitest_1.expect)(dupRes.json.code).toBe("DUPLICATE_APPLICATION");
            (0, vitest_1.expect)(dupRes.json.trackingId).toBe(firstRes.json.trackingId);
            (0, vitest_1.expect)(dupRes.json.existingApplicationId).toBeUndefined();
            (0, vitest_1.expect)(dupRes.text).not.toContain(firstRes.json.application.id);
            // Verify zero duplicate candidate rows were persisted
            (0, vitest_1.expect)(state.jobCandidates).toHaveLength(1);
            // Direct service checkDuplicateApplication confirms duplicate
            const check = await (0, job_board_service_1.checkDuplicateApplication)("tenant-alpha", "job-alpha-1", "AARAV.MEHTA@EXAMPLE.COM");
            (0, vitest_1.expect)(check.isDuplicate).toBe(true);
            (0, vitest_1.expect)(check.trackingId).toBe(firstRes.json.trackingId);
            // Direct submitApplication throws DuplicateApplicationError(409)
            await (0, vitest_1.expect)(job_board_service_1.JobBoardService.submitApplication("tenant-alpha", "job-alpha-1", {
                fullName: "Aarav Mehta",
                email: "aarav.mehta@example.com",
            })).rejects.toSatisfy((err) => err instanceof job_board_service_1.DuplicateApplicationError &&
                err.statusCode === 409 &&
                err.trackingId === firstRes.json.trackingId);
            // Same email applying to a different tenant succeeds cleanly
            const otherTenantRes = await invokeApp(app, "POST", "/api/job-board/public/tenant-beta/apply/job-beta-1", {
                fullName: "Aarav Mehta",
                email: "aarav.mehta@example.com",
            });
            (0, vitest_1.expect)(otherTenantRes.status).toBe(201);
            (0, vitest_1.expect)(state.jobCandidates).toHaveLength(2);
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 3. PUBLIC TRACKING PORTAL — ZERO INTERNAL LEAKS & TENANT ISOLATION
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Public Tracking Portal redaction & timeline (GET /public/:tenantId/track/:trackingId)", () => {
        (0, vitest_1.it)("returns ordered timeline & upcoming interview slot while strictly stripping internal notes, ratings, salary, feedback, and DB IDs", async () => {
            const candidateId = "cand-secret-9988";
            const createdAt = new Date("2026-06-10T08:00:00.000Z");
            const trackingId = (0, job_board_service_1.generateTrackingId)(candidateId, createdAt);
            state.jobCandidates.push({
                id: candidateId,
                tenantId: "tenant-alpha",
                jobPostingId: "job-alpha-1",
                fullName: "Kavya Deshmukh",
                email: "kavya.deshmukh@example.com",
                phone: "+91-9123456789",
                resumeUrl: "https://private-bucket.local/resumes/kavya.pdf",
                coverLetter: "PRIVATE_COVER_LETTER_CONTENT",
                stage: "interview",
                rating: 4.8,
                expectedSalary: 4650000,
                currentCtc: 3400000,
                interviewerNotes: "INTERNAL_ONLY_NOTE: Strong architecture depth, negotiate down to 42L",
                rejectionReason: "INTERNAL_REJECTION_PLACEHOLDER",
                createdAt,
                updatedAt: new Date("2026-06-14T15:30:00.000Z"),
            });
            state.jobCandidateInterviews.push({
                id: "iv-1",
                tenantId: "tenant-alpha",
                candidateId,
                interviewerId: "emp-alpha-buddy",
                roundName: "System Design Round",
                interviewType: "Technical Round",
                scheduledAt: new Date("2099-07-01T10:30:00.000Z"),
                durationMinutes: 60,
                mode: "virtual",
                status: "scheduled",
                meetingLink: "https://meet.internal.acme/secret-panel-room-44",
                feedback: "SECRET_INTERVIEWER_FEEDBACK_DO_NOT_LEAK",
                notes: "SECRET_INTERVIEW_PANEL_NOTE",
                criteriaRatingsJson: { systemDesign: 5, communication: 4 },
                recommendation: "strong_hire",
            }, {
                id: "iv-cancelled",
                tenantId: "tenant-alpha",
                candidateId,
                roundName: "Cancelled Phone Screen",
                interviewType: "Phone Screen",
                scheduledAt: new Date("2099-06-28T09:00:00.000Z"),
                durationMinutes: 30,
                mode: "phone",
                status: "cancelled",
                feedback: "CANCELLED_SECRET",
            });
            const app = createTestApp();
            const res = await invokeApp(app, "GET", `/api/job-board/public/tenant-alpha/track/${trackingId}`);
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(res.json.trackingId).toBe(trackingId);
            (0, vitest_1.expect)(res.json.candidateFirstName).toBe("Kavya");
            (0, vitest_1.expect)(res.json.jobTitle).toBe("Principal Backend Engineer");
            (0, vitest_1.expect)(res.json.currentStage).toBe("interview");
            (0, vitest_1.expect)(res.json.timelineSteps.map((s) => s.label)).toEqual([
                "Application Submitted",
                "Screening",
                "Interview",
                "Offer",
                "Hired",
            ]);
            (0, vitest_1.expect)(res.json.timelineSteps.map((s) => s.status)).toEqual([
                "completed",
                "completed",
                "current",
                "upcoming",
                "upcoming",
            ]);
            // Upcoming interview contains safe schedule metadata only (cancelled round excluded)
            (0, vitest_1.expect)(res.json.scheduledInterviews).toHaveLength(1);
            (0, vitest_1.expect)(res.json.upcomingInterview).toEqual({
                roundName: "System Design Round",
                interviewType: "Technical Round",
                scheduledAt: "2099-07-01T10:30:00.000Z",
                durationMinutes: 60,
                format: "virtual",
                status: "scheduled",
            });
            // STRICT REDACTION ASSERTIONS: zero internal notes, ratings, salary, feedback, PII, or raw DB IDs
            const rawJson = res.text;
            const forbiddenSubstrings = [
                "INTERNAL_ONLY_NOTE",
                "INTERNAL_REJECTION_PLACEHOLDER",
                "SECRET_INTERVIEWER_FEEDBACK_DO_NOT_LEAK",
                "SECRET_INTERVIEW_PANEL_NOTE",
                "CANCELLED_SECRET",
                "PRIVATE_COVER_LETTER_CONTENT",
                "secret-panel-room-44",
                "strong_hire",
                "4650000",
                "3400000",
                "4.8",
                "Deshmukh",
                "kavya.deshmukh@example.com",
                "+91-9123456789",
                candidateId,
                "job-alpha-1",
                "tenant-alpha",
                "emp-alpha-buddy",
                "iv-1",
            ];
            for (const secret of forbiddenSubstrings) {
                (0, vitest_1.expect)(rawJson).not.toContain(secret);
            }
            const forbiddenKeys = [
                "id",
                "tenantId",
                "jobPostingId",
                "candidateId",
                "interviewerNotes",
                "notes",
                "rating",
                "expectedSalary",
                "currentCtc",
                "rejectionReason",
                "feedback",
                "criteriaRatingsJson",
                "recommendation",
                "meetingLink",
                "email",
                "phone",
                "resumeUrl",
                "coverLetter",
            ];
            for (const key of forbiddenKeys) {
                (0, vitest_1.expect)(res.json).not.toHaveProperty(key);
                (0, vitest_1.expect)(res.json.upcomingInterview).not.toHaveProperty(key);
            }
            // Optional email verification query param works and rejects mismatches
            const emailOk = await invokeApp(app, "GET", `/api/job-board/public/tenant-alpha/track/${trackingId}?email=KAVYA.DESHMUKH@EXAMPLE.COM`);
            (0, vitest_1.expect)(emailOk.status).toBe(200);
            const emailWrong = await invokeApp(app, "GET", `/api/job-board/public/tenant-alpha/track/${trackingId}?email=intruder@example.com`);
            (0, vitest_1.expect)(emailWrong.status).toBe(404);
            // Cross-tenant query MUST fail closed with 404
            const crossTenant = await invokeApp(app, "GET", `/api/job-board/public/tenant-beta/track/${trackingId}`);
            (0, vitest_1.expect)(crossTenant.status).toBe(404);
            // Invalid tracking code format returns 404
            const malformed = await invokeApp(app, "GET", "/api/job-board/public/tenant-alpha/track/INVALID-CODE");
            (0, vitest_1.expect)(malformed.status).toBe(404);
            // Direct named export check
            const directResult = await (0, job_board_service_1.trackApplicationByCode)("tenant-alpha", trackingId);
            (0, vitest_1.expect)(directResult?.candidateFirstName).toBe("Kavya");
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 4. INTERNAL JOB MOBILITY (AUTHENTICATED HRM EMPLOYEE AUTO-POPULATION)
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Internal Job Mobility (/internal/openings & /internal/apply/:jobPostingId)", () => {
        (0, vitest_1.it)("requires authentication on internal mobility endpoints", async () => {
            const anonApp = createTestApp();
            const openingsRes = await invokeApp(anonApp, "GET", "/api/job-board/internal/openings");
            (0, vitest_1.expect)(openingsRes.status).toBe(401);
            const applyRes = await invokeApp(anonApp, "POST", "/api/job-board/internal/apply/job-alpha-1", {});
            (0, vitest_1.expect)(applyRes.status).toBe(401);
        });
        (0, vitest_1.it)("lists tenant-scoped published & internal openings and auto-populates HRM Employee details on one-click apply", async () => {
            const empApp = createTestApp({
                userId: "user-alpha-1",
                tenantId: "tenant-alpha",
                email: "priya.nair@acme.io",
                roles: ["employee"],
            });
            // Browse internal openings before applying
            const openingsBefore = await invokeApp(empApp, "GET", "/api/job-board/internal/openings");
            (0, vitest_1.expect)(openingsBefore.status).toBe(200);
            (0, vitest_1.expect)(openingsBefore.json.total).toBe(2); // published + internal; excludes draft & tenant-beta
            (0, vitest_1.expect)(openingsBefore.json.openings.map((o) => o.id).sort()).toEqual([
                "job-alpha-1",
                "job-alpha-internal",
            ]);
            (0, vitest_1.expect)(openingsBefore.json.employeeProfile).toMatchObject({
                employeeId: "emp-alpha-1",
                employeeCode: "EMP-1001",
                firstName: "Priya",
                lastName: "Nair",
                email: "priya.nair@acme.io",
                phone: "+91-9876543210",
                department: "Engineering",
                designation: "Senior Software Engineer",
            });
            const engJobBefore = openingsBefore.json.openings.find((o) => o.id === "job-alpha-1");
            (0, vitest_1.expect)(engJobBefore.isSameDepartment).toBe(true);
            (0, vitest_1.expect)(engJobBefore.alreadyApplied).toBe(false);
            // One-click internal apply auto-populates from HRM Employee record
            const applyRes = await invokeApp(empApp, "POST", "/api/job-board/internal/apply/job-alpha-internal", {
                coverNote: "Excited to transition into FP&A Strategy with my engineering analytics background.",
            });
            (0, vitest_1.expect)(applyRes.status).toBe(201);
            (0, vitest_1.expect)(applyRes.json.source).toBe("internal_mobility");
            (0, vitest_1.expect)(applyRes.json.trackingId).toMatch(/^TRK-2026-[A-Z0-9]{6}$/);
            (0, vitest_1.expect)(applyRes.json.application).toMatchObject({
                tenantId: "tenant-alpha",
                jobPostingId: "job-alpha-internal",
                fullName: "Priya Nair",
                email: "priya.nair@acme.io",
                phone: "+91-9876543210",
                sourceId: "src-internal-alpha",
                stage: "applied",
                coverLetter: "Excited to transition into FP&A Strategy with my engineering analytics background.",
            });
            (0, vitest_1.expect)(applyRes.json.application.tags).toContain("internal_mobility");
            (0, vitest_1.expect)(applyRes.json.application.tags).toContain("department:Engineering");
            (0, vitest_1.expect)(applyRes.json.application.tags).toContain("designation:Senior Software Engineer");
            (0, vitest_1.expect)(applyRes.json.application.employeeSnapshot).toMatchObject({
                firstName: "Priya",
                lastName: "Nair",
                email: "priya.nair@acme.io",
                phone: "+91-9876543210",
                department: "Engineering",
                designation: "Senior Software Engineer",
            });
            // Duplicate internal application to same job posting returns 409 + existing trackingId
            const dupInternal = await invokeApp(empApp, "POST", "/api/job-board/internal/apply/job-alpha-internal", { coverNote: "Trying again" });
            (0, vitest_1.expect)(dupInternal.status).toBe(409);
            (0, vitest_1.expect)(dupInternal.json.code).toBe("DUPLICATE_APPLICATION");
            (0, vitest_1.expect)(dupInternal.json.trackingId).toBe(applyRes.json.trackingId);
            // Openings list now reflects alreadyApplied + applicationTrackingId
            const openingsAfter = await (0, job_board_service_1.listInternalOpenings)("tenant-alpha", "user-alpha-1");
            const appliedOpening = openingsAfter.openings.find((o) => o.id === "job-alpha-internal");
            (0, vitest_1.expect)(appliedOpening?.alreadyApplied).toBe(true);
            (0, vitest_1.expect)(appliedOpening?.applicationTrackingId).toBe(applyRes.json.trackingId);
            // Cross-tenant job posting application fails closed with 404
            const crossTenantApply = await invokeApp(empApp, "POST", "/api/job-board/internal/apply/job-beta-1", {});
            (0, vitest_1.expect)(crossTenantApply.status).toBe(404);
            // User without HRM employee record in tenant fails closed with 404
            await (0, vitest_1.expect)((0, job_board_service_1.submitInternalApplication)("tenant-alpha", "job-alpha-1", "ghost-user-999")).rejects.toSatisfy((err) => err instanceof job_board_service_1.JobBoardError && err.statusCode === 404 && err.code === "EMPLOYEE_PROFILE_NOT_FOUND");
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 5. HEADCOUNT BUDGET VALIDATION & BUDDY ONBOARDING HANDOFF
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Recruiter headcount budget validation & buddy onboarding handoff", () => {
        (0, vitest_1.it)("validates department headcount and compensation budget caps strictly within tenant", async () => {
            // dept-eng: 2 active employees + 2 active job openings = 4; sanctioned cap = 5; total budget = 10,000,000; committed = 5,000,000
            const okCheck = await (0, job_board_service_1.validateDepartmentHeadcountBudget)("tenant-alpha", "dept-eng", 1, 4500000);
            (0, vitest_1.expect)(okCheck.allowed).toBe(true);
            (0, vitest_1.expect)(okCheck.currentHeadcount).toBe(2);
            (0, vitest_1.expect)(okCheck.activeJobOpenings).toBe(2);
            (0, vitest_1.expect)(okCheck.projectedHeadcount).toBe(5);
            (0, vitest_1.expect)(okCheck.sanctionedHeadcount).toBe(5);
            (0, vitest_1.expect)(okCheck.withinHeadcountBudget).toBe(true);
            (0, vitest_1.expect)(okCheck.withinCompBudget).toBe(true);
            (0, vitest_1.expect)(okCheck.warnings).toHaveLength(0);
            // Requesting 2 more openings (projected 6 > cap 5) and 6,000,000 budget (> 5,000,000 remaining) fails validation
            const overCheck = await (0, job_board_service_1.validateDepartmentHeadcountBudget)("tenant-alpha", "dept-eng", 2, 6000000);
            (0, vitest_1.expect)(overCheck.allowed).toBe(false);
            (0, vitest_1.expect)(overCheck.withinHeadcountBudget).toBe(false);
            (0, vitest_1.expect)(overCheck.withinCompBudget).toBe(false);
            (0, vitest_1.expect)(overCheck.warnings).toHaveLength(2);
            // Cross-tenant department rejected with 404
            await (0, vitest_1.expect)((0, job_board_service_1.validateDepartmentHeadcountBudget)("tenant-alpha", "dept-beta", 1)).rejects.toSatisfy((err) => err instanceof job_board_service_1.JobBoardError && err.statusCode === 404);
        });
        (0, vitest_1.it)("builds offer-to-employee buddy onboarding handoff metadata and enforces tenant-scoped buddy lookup", async () => {
            const candidateId = "cand-offer-77";
            const createdAt = new Date("2026-06-01T00:00:00.000Z");
            state.jobCandidates.push({
                id: candidateId,
                tenantId: "tenant-alpha",
                jobPostingId: "job-alpha-1",
                fullName: "Siddharth Rao",
                email: "siddharth.rao@example.com",
                stage: "offered",
                createdAt,
                updatedAt: createdAt,
            });
            state.candidateOffers.push({
                id: "offer-77",
                tenantId: "tenant-alpha",
                candidateId,
                departmentId: "dept-eng",
                designationId: "desig-lead",
                status: "accepted",
                joiningDate: new Date("2026-07-15T00:00:00.000Z"),
                createdAt,
            });
            state.candidateOnboardings.push({
                id: "onb-77",
                tenantId: "tenant-alpha",
                candidateId,
                offerId: "offer-77",
                joiningDate: new Date("2026-07-15T00:00:00.000Z"),
                status: "pending",
                buddyId: null,
                hrOwnerId: null,
            });
            const handoff = await (0, job_board_service_1.buildOfferBuddyOnboardingHandoff)("tenant-alpha", candidateId, {
                buddyEmployeeId: "emp-alpha-buddy",
            });
            (0, vitest_1.expect)(handoff.trackingId).toBe((0, job_board_service_1.generateTrackingId)(candidateId, createdAt));
            (0, vitest_1.expect)(handoff.readyForConversion).toBe(true);
            (0, vitest_1.expect)(handoff.offerId).toBe("offer-77");
            (0, vitest_1.expect)(handoff.offerStatus).toBe("accepted");
            (0, vitest_1.expect)(handoff.buddy).toEqual({
                id: "emp-alpha-buddy",
                employeeCode: "EMP-1002",
                fullName: "Rohan Verma",
                email: "rohan.verma@acme.io",
            });
            (0, vitest_1.expect)(state.candidateOnboardings[0].buddyId).toBe("emp-alpha-buddy");
            // Cross-tenant buddy assignment fails closed with 404
            await (0, vitest_1.expect)((0, job_board_service_1.buildOfferBuddyOnboardingHandoff)("tenant-alpha", candidateId, {
                buddyEmployeeId: "emp-beta-1",
            })).rejects.toSatisfy((err) => err instanceof job_board_service_1.JobBoardError && err.statusCode === 404 && err.code === "BUDDY_NOT_FOUND");
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 6. BACKWARD COMPATIBILITY OF EXISTING ENDPOINTS
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Backward compatibility", () => {
        (0, vitest_1.it)("preserves GET /public/:tenantId and PUT /candidates/:candidateId/stage", async () => {
            const app = createTestApp({
                userId: "user-alpha-1",
                tenantId: "tenant-alpha",
                roles: ["hr_admin"],
            });
            const listRes = await invokeApp(app, "GET", "/api/job-board/public/tenant-alpha");
            (0, vitest_1.expect)(listRes.status).toBe(200);
            (0, vitest_1.expect)(listRes.json.total).toBe(1); // Only published jobs on public endpoint
            (0, vitest_1.expect)(listRes.json.jobs[0].id).toBe("job-alpha-1");
            const created = await job_board_service_1.JobBoardService.submitApplication("tenant-alpha", "job-alpha-1", {
                fullName: "Neha Kulkarni",
                email: "neha.kulkarni@example.com",
            });
            const stageRes = await invokeApp(app, "PUT", `/api/job-board/candidates/${created.id}/stage`, {
                stage: "screening",
                notes: "Shortlisted for technical screen",
            });
            (0, vitest_1.expect)(stageRes.status).toBe(200);
            (0, vitest_1.expect)(stageRes.json.candidate.stage).toBe("screening");
            (0, vitest_1.expect)(stageRes.json.candidate.interviewerNotes).toBe("Shortlisted for technical screen");
        });
    });
});
