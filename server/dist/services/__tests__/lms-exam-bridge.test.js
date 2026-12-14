"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const state = vitest_1.vi.hoisted(() => ({
    courses: [],
    enrollments: [],
    employees: [],
    settings: [],
    idCounter: 1,
}));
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
        if (cond && typeof cond === "object" && !Array.isArray(cond)) {
            if ("contains" in cond) {
                const needle = String(cond.contains || "").toLowerCase();
                const hay = String(row[key] || "").toLowerCase();
                if (!hay.includes(needle))
                    return false;
                continue;
            }
            if ("equals" in cond) {
                if (row[key] !== cond.equals)
                    return false;
                continue;
            }
        }
        if (row[key] !== cond)
            return false;
    }
    return true;
}
function hydrateEnrollment(row, include) {
    const course = state.courses.find((c) => c.id === row.courseId) || null;
    const employee = state.employees.find((e) => e.id === row.employeeId) || null;
    return {
        ...row,
        ...(include?.course ? { course } : {}),
        ...(include?.employee ? { employee } : {}),
    };
}
const mockPrisma = vitest_1.vi.hoisted(() => ({
    trainingCourse: {
        create: vitest_1.vi.fn(async (args) => {
            const now = new Date("2026-06-01T10:00:00.000Z");
            const rec = {
                id: `course-${state.idCounter++}`,
                status: "published",
                passingScore: 80,
                durationHours: 4,
                isMandatory: false,
                createdAt: now,
                updatedAt: now,
                ...args.data,
            };
            state.courses.push(rec);
            return rec;
        }),
        findFirst: vitest_1.vi.fn(async (args) => {
            return state.courses.find((c) => matchWhere(c, args?.where)) || null;
        }),
        findMany: vitest_1.vi.fn(async (args) => {
            return state.courses
                .filter((c) => matchWhere(c, args?.where))
                .map((c) => ({
                ...c,
                ...(args?.include?._count
                    ? {
                        _count: {
                            enrollments: state.enrollments.filter((e) => e.courseId === c.id).length,
                            modules: 0,
                        },
                    }
                    : {}),
            }));
        }),
    },
    courseEnrollment: {
        create: vitest_1.vi.fn(async (args) => {
            const now = new Date("2026-06-02T10:00:00.000Z");
            const rec = {
                id: `enr-${state.idCounter++}`,
                progressPercent: 0,
                score: null,
                isPassed: null,
                status: "in_progress",
                certificateId: null,
                certifiedAt: null,
                completionDate: null,
                assessments: [],
                createdAt: now,
                updatedAt: now,
                ...args.data,
            };
            state.enrollments.push(rec);
            return rec;
        }),
        findFirst: vitest_1.vi.fn(async (args) => {
            const match = state.enrollments.find((e) => matchWhere(e, args?.where));
            return match ? hydrateEnrollment(match, args?.include) : null;
        }),
        findMany: vitest_1.vi.fn(async (args) => {
            return state.enrollments
                .filter((e) => matchWhere(e, args?.where))
                .map((e) => hydrateEnrollment(e, args?.include));
        }),
        update: vitest_1.vi.fn(async (args) => {
            const idx = state.enrollments.findIndex((e) => e.id === args?.where?.id);
            if (idx === -1)
                throw new Error("Enrollment not found");
            const next = {
                ...state.enrollments[idx],
                ...Object.fromEntries(Object.entries(args.data || {}).filter(([, v]) => v !== undefined)),
                updatedAt: new Date("2026-06-15T12:00:00.000Z"),
            };
            state.enrollments[idx] = next;
            return next;
        }),
    },
    setting: {
        findFirst: vitest_1.vi.fn(async (args) => {
            return state.settings.find((s) => matchWhere(s, args?.where)) || null;
        }),
        findMany: vitest_1.vi.fn(async (args) => {
            return state.settings.filter((s) => matchWhere(s, args?.where));
        }),
        upsert: vitest_1.vi.fn(async (args) => {
            const keyObj = args?.where?.scope_scopeId_key;
            const idx = state.settings.findIndex((s) => s.scope === keyObj?.scope &&
                s.scopeId === keyObj?.scopeId &&
                s.key === keyObj?.key);
            if (idx >= 0) {
                const updated = {
                    ...state.settings[idx],
                    ...args.update,
                    updatedAt: new Date(),
                };
                state.settings[idx] = updated;
                return updated;
            }
            const created = {
                id: `set-${state.idCounter++}`,
                ...args.create,
                createdAt: new Date(),
                updatedAt: new Date(),
            };
            state.settings.push(created);
            return created;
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
const lms_service_1 = require("../lms.service");
const lms_routes_1 = require("../../routes/lms.routes");
function invokeRouter(router, opts) {
    return new Promise((resolve, reject) => {
        const queryObj = { ...(opts.query || {}) };
        const qIdx = opts.url.indexOf("?");
        if (qIdx !== -1) {
            const sp = new URLSearchParams(opts.url.slice(qIdx + 1));
            sp.forEach((v, k) => {
                queryObj[k] = v;
            });
        }
        const req = {
            method: opts.method.toUpperCase(),
            url: opts.url,
            originalUrl: opts.url,
            baseUrl: "",
            path: qIdx === -1 ? opts.url : opts.url.slice(0, qIdx),
            query: queryObj,
            body: opts.body ?? {},
            params: {},
            headers: {},
            user: opts.user,
        };
        let statusCode = 200;
        const res = {
            status(code) {
                statusCode = code;
                return this;
            },
            json(payload) {
                resolve({
                    statusCode,
                    body: payload,
                    text: JSON.stringify(payload),
                });
                return this;
            },
            send(payload) {
                resolve({
                    statusCode,
                    body: payload,
                    text: typeof payload === "string" ? payload : JSON.stringify(payload),
                });
                return this;
            },
        };
        router(req, res, (err) => {
            if (err)
                return reject(err);
            resolve({ statusCode: 404, body: { error: "Not Found" }, text: '{"error":"Not Found"}' });
        });
    });
}
(0, vitest_1.describe)("Plan 2.4 — Corporate Learning Bridge (LMS Assessments, Auto-Grading & Verifiable Certificates)", () => {
    const TENANT_ALPHA = "tenant-alpha";
    const TENANT_BETA = "tenant-beta";
    const adminUser = {
        userId: "user-hr-admin",
        tenantId: TENANT_ALPHA,
        roles: ["hr_admin"],
        workspaceRole: "HR Admin",
        permissions: ["hrm.training.manage"],
    };
    const learnerUser = {
        userId: "user-emp-1",
        tenantId: TENANT_ALPHA,
        roles: ["employee"],
        workspaceRole: "Employee",
        permissions: [],
    };
    const otherLearnerUser = {
        userId: "user-emp-2",
        tenantId: TENANT_ALPHA,
        roles: ["employee"],
        workspaceRole: "Employee",
        permissions: [],
    };
    const betaAdminUser = {
        userId: "user-beta-admin",
        tenantId: TENANT_BETA,
        roles: ["admin"],
        workspaceRole: "Workspace Admin",
        permissions: [],
    };
    const sampleQuestions = [
        {
            id: "q1",
            prompt: "Which header prevents MIME-type sniffing attacks?",
            options: ["X-Powered-By", "X-Content-Type-Options: nosniff", "Accept-Encoding"],
            correctIndex: 1,
            points: 2,
        },
        {
            id: "q2",
            prompt: "Which IPv4 block corresponds to AWS/GCP cloud metadata IMDS?",
            options: ["169.254.169.254", "8.8.8.8", "1.1.1.1"],
            correctIndex: 0,
            points: 3,
        },
        {
            id: "q3",
            prompt: "How must HMAC signatures be compared on the server?",
            options: ["Using ===", "Using constant-time comparison", "Using startsWith"],
            correctIndex: 1,
            points: 5,
        },
    ];
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        state.idCounter = 1;
        state.settings = [];
        state.employees = [
            {
                id: "emp-1",
                tenantId: TENANT_ALPHA,
                userId: "user-emp-1",
                employeeCode: "EMP-101",
                firstName: "Aarav",
                lastName: "Sharma",
            },
            {
                id: "emp-2",
                tenantId: TENANT_ALPHA,
                userId: "user-emp-2",
                employeeCode: "EMP-102",
                firstName: "Diya",
                lastName: "Menon",
            },
            {
                id: "emp-beta-1",
                tenantId: TENANT_BETA,
                userId: "user-beta-emp",
                employeeCode: "B-001",
                firstName: "Kabir",
                lastName: "Roy",
            },
        ];
        state.courses = [
            {
                id: "course-sec-101",
                tenantId: TENANT_ALPHA,
                title: "Enterprise Security & Zero Trust",
                slug: "enterprise-security-zero-trust",
                category: "Compliance & Security",
                instructor: "CISO Office",
                durationHours: 4,
                isMandatory: true,
                passingScore: 80,
                status: "published",
                createdAt: new Date("2026-05-01T00:00:00.000Z"),
                updatedAt: new Date("2026-05-01T00:00:00.000Z"),
            },
            {
                id: "course-draft-202",
                tenantId: TENANT_ALPHA,
                title: "Leadership Foundations (Draft)",
                slug: "leadership-foundations",
                category: "Leadership & Management",
                instructor: "People Ops",
                durationHours: 2,
                isMandatory: false,
                passingScore: 75,
                status: "draft",
                createdAt: new Date("2026-05-02T00:00:00.000Z"),
                updatedAt: new Date("2026-05-02T00:00:00.000Z"),
            },
            {
                id: "course-beta-1",
                tenantId: TENANT_BETA,
                title: "Beta Safety Protocol",
                slug: "beta-safety",
                category: "Operations",
                instructor: "Beta Trainer",
                durationHours: 3,
                isMandatory: true,
                passingScore: 70,
                status: "published",
                createdAt: new Date("2026-05-03T00:00:00.000Z"),
                updatedAt: new Date("2026-05-03T00:00:00.000Z"),
            },
        ];
        state.enrollments = [
            {
                id: "enr-alpha-1",
                tenantId: TENANT_ALPHA,
                courseId: "course-sec-101",
                employeeId: "emp-1",
                progressPercent: 40,
                score: null,
                isPassed: null,
                status: "in_progress",
                certificateId: null,
                certifiedAt: null,
                completionDate: null,
                assessments: [],
                createdAt: new Date("2026-06-01T00:00:00.000Z"),
                updatedAt: new Date("2026-06-01T00:00:00.000Z"),
            },
            {
                id: "enr-alpha-2",
                tenantId: TENANT_ALPHA,
                courseId: "course-sec-101",
                employeeId: "emp-2",
                progressPercent: 20,
                score: null,
                isPassed: null,
                status: "in_progress",
                certificateId: null,
                certifiedAt: null,
                completionDate: null,
                assessments: [],
                createdAt: new Date("2026-06-01T00:00:00.000Z"),
                updatedAt: new Date("2026-06-01T00:00:00.000Z"),
            },
        ];
    });
    // ═══════════════════════════════════════════════════════════════════
    // 1. ASSESSMENT BUILDER VALIDATION, RBAC & LEARNER ANSWER KEY STRIPPING
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Course assessment builder & learner-safe redaction", () => {
        (0, vitest_1.it)("persists tenant-scoped questions in Setting(lms_assessments) and rejects invalid correctIndex", async () => {
            // Out-of-bounds correctIndex must fail with 400
            await (0, vitest_1.expect)((0, lms_service_1.saveCourseAssessment)(TENANT_ALPHA, "course-sec-101", {
                questions: [
                    {
                        id: "bad-q",
                        prompt: "Invalid option index?",
                        options: ["Yes", "No"],
                        correctIndex: 5,
                    },
                ],
            })).rejects.toSatisfy((err) => err instanceof lms_service_1.LmsServiceError &&
                err.statusCode === 400 &&
                err.code === "INVALID_CORRECT_INDEX");
            // Negative correctIndex must fail with 400
            await (0, vitest_1.expect)((0, lms_service_1.saveCourseAssessment)(TENANT_ALPHA, "course-sec-101", {
                questions: [
                    {
                        id: "neg-q",
                        prompt: "Negative index?",
                        options: ["A", "B"],
                        correctIndex: -1,
                    },
                ],
            })).rejects.toThrow(lms_service_1.LmsServiceError);
            // Cross-tenant course save fails with 404
            await (0, vitest_1.expect)((0, lms_service_1.saveCourseAssessment)(TENANT_BETA, "course-sec-101", {
                questions: sampleQuestions,
            })).rejects.toSatisfy((err) => err instanceof lms_service_1.LmsServiceError && err.statusCode === 404);
            // Valid save succeeds and stores in setting group `lms_assessments`
            const saved = await (0, lms_service_1.saveCourseAssessment)(TENANT_ALPHA, "course-sec-101", {
                title: "Zero Trust Certification Exam",
                maxAttempts: 2,
                passingScoreOverride: 70,
                questions: sampleQuestions,
            });
            (0, vitest_1.expect)(saved.courseId).toBe("course-sec-101");
            (0, vitest_1.expect)(saved.maxAttempts).toBe(2);
            (0, vitest_1.expect)(saved.passingScore).toBe(70);
            (0, vitest_1.expect)(saved.totalPoints).toBe(10);
            (0, vitest_1.expect)(state.settings).toHaveLength(1);
            (0, vitest_1.expect)(state.settings[0]).toMatchObject({
                scope: "TENANT",
                scopeId: TENANT_ALPHA,
                group: lms_service_1.LMS_ASSESSMENT_SETTING_GROUP,
                key: "lms_assessment:course-sec-101",
            });
        });
        (0, vitest_1.it)("gates PUT /courses/:courseId/assessment to Admin/HR and strictly strips correctIndex for learners on GET", async () => {
            // Plain employee cannot save an assessment -> 403
            const forbiddenPut = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "PUT",
                url: "/courses/course-sec-101/assessment",
                user: learnerUser,
                body: { questions: sampleQuestions, maxAttempts: 3 },
            });
            (0, vitest_1.expect)(forbiddenPut.statusCode).toBe(403);
            (0, vitest_1.expect)(forbiddenPut.body.code).toBe("LMS_ADMIN_REQUIRED");
            // HR Admin saves assessment -> 200
            const okPut = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "PUT",
                url: "/courses/course-sec-101/assessment",
                user: adminUser,
                body: { questions: sampleQuestions, maxAttempts: 3, passingScoreOverride: 75 },
            });
            (0, vitest_1.expect)(okPut.statusCode).toBe(200);
            (0, vitest_1.expect)(okPut.body.assessment.questions).toHaveLength(3);
            // Learner fetches assessment (even trying to pass ?mode=admin&includeAnswerKey=true!)
            const learnerGet = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "GET",
                url: "/courses/course-sec-101/assessment?mode=admin&includeAnswerKey=true",
                user: learnerUser,
            });
            (0, vitest_1.expect)(learnerGet.statusCode).toBe(200);
            (0, vitest_1.expect)(learnerGet.body.assessment.configured).toBe(true);
            (0, vitest_1.expect)(learnerGet.body.assessment.questions).toHaveLength(3);
            // CRITICAL SECURITY ASSERTION: zero correctIndex anywhere in learner payload!
            (0, vitest_1.expect)(learnerGet.text).not.toContain("correctIndex");
            for (const q of learnerGet.body.assessment.questions) {
                (0, vitest_1.expect)(q).not.toHaveProperty("correctIndex");
                (0, vitest_1.expect)(Object.keys(q).sort()).toEqual(["id", "options", "points", "prompt"]);
            }
            // Admin gets answer key for authoring, unless explicitly requesting ?mode=learner
            const adminGet = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "GET",
                url: "/courses/course-sec-101/assessment",
                user: adminUser,
            });
            (0, vitest_1.expect)(adminGet.statusCode).toBe(200);
            (0, vitest_1.expect)(adminGet.body.assessment.questions[0].correctIndex).toBe(1);
            const adminLearnerPreview = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "GET",
                url: "/courses/course-sec-101/assessment?mode=learner",
                user: adminUser,
            });
            (0, vitest_1.expect)(adminLearnerPreview.statusCode).toBe(200);
            (0, vitest_1.expect)(adminLearnerPreview.text).not.toContain("correctIndex");
            // Direct service default also fails closed (strips correctIndex)
            const directDefault = await (0, lms_service_1.getCourseAssessment)(TENANT_ALPHA, "course-sec-101");
            (0, vitest_1.expect)(JSON.stringify(directDefault)).not.toContain("correctIndex");
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 2. SERVER-SIDE AUTO-GRADING, SPOOFING PREVENTION & RETRY LIMIT
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Server-side auto-grading, retry limits & anti-spoofing", () => {
        (0, vitest_1.it)("grades weighted answers strictly server-side, ignores spoofed score payloads, and enforces maxAttempts", async () => {
            await (0, lms_service_1.saveCourseAssessment)(TENANT_ALPHA, "course-sec-101", {
                maxAttempts: 2,
                passingScoreOverride: 70, // 7/10 points required
                questions: sampleQuestions, // q1=2pts(idx 1), q2=3pts(idx 0), q3=5pts(idx 1)
            });
            // Attempt 1: Learner gets only q1 right (2/10 = 20% < 70%) AND tries to spoof score=100 & passed=true
            const attempt1 = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "POST",
                url: "/enrollments/enr-alpha-1/submit-exam",
                user: learnerUser,
                body: {
                    answers: { q1: 1, q2: 2, q3: 0 },
                    score: 100,
                    scorePercent: 100,
                    passed: true,
                    status: "completed",
                    certificateCode: "MH-CERT-2026-DEADBEEF-CAFEBABE",
                },
            });
            (0, vitest_1.expect)(attempt1.statusCode).toBe(200);
            (0, vitest_1.expect)(attempt1.body.scorePercent).toBe(20);
            (0, vitest_1.expect)(attempt1.body.earnedPoints).toBe(2);
            (0, vitest_1.expect)(attempt1.body.totalPoints).toBe(10);
            (0, vitest_1.expect)(attempt1.body.correctCount).toBe(1);
            (0, vitest_1.expect)(attempt1.body.passed).toBe(false);
            (0, vitest_1.expect)(attempt1.body.status).toBe("in_progress");
            (0, vitest_1.expect)(attempt1.body.progressPercent).toBe(40); // unchanged from prior progress
            (0, vitest_1.expect)(attempt1.body.certificateCode).toBeNull();
            (0, vitest_1.expect)(attempt1.body.attemptNumber).toBe(1);
            (0, vitest_1.expect)(attempt1.body.attemptsRemaining).toBe(1);
            (0, vitest_1.expect)(attempt1.text).not.toContain("correctIndex");
            // IDOR check: Another learner cannot submit for enr-alpha-1 -> 403
            const idorRes = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "POST",
                url: "/enrollments/enr-alpha-1/submit-exam",
                user: otherLearnerUser,
                body: { answers: { q1: 1, q2: 0, q3: 1 } },
            });
            (0, vitest_1.expect)(idorRes.statusCode).toBe(403);
            (0, vitest_1.expect)(idorRes.body.code).toBe("FORBIDDEN_ENROLLMENT_ACCESS");
            // Attempt 2: Learner gets q2 (3pts) + q3 (5pts) right = 8/10 = 80% >= 70% -> PASS + HMAC certificate!
            const attempt2 = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "POST",
                url: "/enrollments/enr-alpha-1/submit-exam",
                user: learnerUser,
                body: {
                    answers: { q1: 0, q2: 0, q3: 1 },
                },
            });
            (0, vitest_1.expect)(attempt2.statusCode).toBe(200);
            (0, vitest_1.expect)(attempt2.body.scorePercent).toBe(80);
            (0, vitest_1.expect)(attempt2.body.earnedPoints).toBe(8);
            (0, vitest_1.expect)(attempt2.body.totalPoints).toBe(10);
            (0, vitest_1.expect)(attempt2.body.passed).toBe(true);
            (0, vitest_1.expect)(attempt2.body.status).toBe("completed");
            (0, vitest_1.expect)(attempt2.body.progressPercent).toBe(100);
            (0, vitest_1.expect)(attempt2.body.attemptsRemaining).toBe(0);
            (0, vitest_1.expect)(attempt2.body.certificateCode).toMatch(/^MH-CERT-\d{4}-[0-9A-F]{8}-[0-9A-F]{8}$/);
            (0, vitest_1.expect)(attempt2.body.issuedAt).toBeTruthy();
            // Attempt 3: Exceeds maxAttempts (2) -> HTTP 429 MAX_ATTEMPTS_EXCEEDED
            const attempt3 = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "POST",
                url: "/enrollments/enr-alpha-1/submit-exam",
                user: learnerUser,
                body: {
                    answers: { q1: 1, q2: 0, q3: 1 },
                },
            });
            (0, vitest_1.expect)(attempt3.statusCode).toBe(429);
            (0, vitest_1.expect)(attempt3.body.code).toBe("MAX_ATTEMPTS_EXCEEDED");
            (0, vitest_1.expect)(attempt3.body.details).toMatchObject({ maxAttempts: 2, attemptsUsed: 2 });
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 3. CRYPTOGRAPHIC HMAC CERTIFICATE VERIFICATION (VALID VS FORGED)
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("HMAC-signed verifiable certificates", () => {
        (0, vitest_1.it)("verifies authentic HMAC-signed codes and rejects forged, tampered, and cross-tenant codes", async () => {
            await (0, lms_service_1.saveCourseAssessment)(TENANT_ALPHA, "course-sec-101", {
                maxAttempts: 3,
                questions: sampleQuestions,
            });
            const passResult = await (0, lms_service_1.submitExamAttempt)(TENANT_ALPHA, "enr-alpha-1", {
                q1: 1,
                q2: 0,
                q3: 1,
            });
            (0, vitest_1.expect)(passResult.passed).toBe(true);
            (0, vitest_1.expect)(passResult.scorePercent).toBe(100);
            const validCode = passResult.certificateCode;
            (0, vitest_1.expect)(validCode).toMatch(/^MH-CERT-\d{4}-[0-9A-F]{8}-[0-9A-F]{8}$/);
            // 1. Valid code verifies cleanly at service and HTTP layer
            const verified = await (0, lms_service_1.verifyCertificateCode)(TENANT_ALPHA, validCode);
            (0, vitest_1.expect)(verified).toMatchObject({
                valid: true,
                code: validCode,
                enrollmentId: "enr-alpha-1",
                courseId: "course-sec-101",
                courseTitle: "Enterprise Security & Zero Trust",
                recipientName: "Aarav Sharma",
                employeeCode: "EMP-101",
                score: 100,
                issuer: "MasterHRMS Academy",
            });
            (0, vitest_1.expect)(verified.issuedAt).toBeTruthy();
            const httpValid = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "GET",
                url: `/certificates/verify/${validCode.toLowerCase()}`,
                user: learnerUser,
            });
            (0, vitest_1.expect)(httpValid.statusCode).toBe(200);
            (0, vitest_1.expect)(httpValid.body.valid).toBe(true);
            (0, vitest_1.expect)(httpValid.body.recipientName).toBe("Aarav Sharma");
            // 2. Malformed code rejected with INVALID_CODE_FORMAT (400)
            const malformed = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "GET",
                url: "/certificates/verify/NOT-A-VALID-CERT",
                user: learnerUser,
            });
            (0, vitest_1.expect)(malformed.statusCode).toBe(400);
            (0, vitest_1.expect)(malformed.body.valid).toBe(false);
            (0, vitest_1.expect)(malformed.body.reason).toBe("INVALID_CODE_FORMAT");
            // 3. Forged signature (mutated last hex char) rejected with 404 (not in DB)
            const lastChar = validCode.slice(-1);
            const flippedChar = lastChar === "F" ? "0" : "F";
            const forgedCode = `${validCode.slice(0, -1)}${flippedChar}`;
            const forgedRes = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "GET",
                url: `/certificates/verify/${forgedCode}`,
                user: learnerUser,
            });
            (0, vitest_1.expect)(forgedRes.statusCode).toBe(404);
            (0, vitest_1.expect)(forgedRes.body.valid).toBe(false);
            (0, vitest_1.expect)(forgedRes.body.reason).toBe("CERTIFICATE_NOT_FOUND");
            // 4. Tampered DB record (forged HMAC stored directly on a completed enrollment) -> caught by timingSafeEqualHex!
            state.enrollments[1].status = "completed";
            state.enrollments[1].score = 95;
            state.enrollments[1].certificateId = "MH-CERT-2026-1234ABCD-DEADBEEF";
            state.enrollments[1].certifiedAt = new Date("2026-06-15T12:00:00.000Z");
            const tamperedCheck = await (0, lms_service_1.verifyCertificateCode)(TENANT_ALPHA, "MH-CERT-2026-1234ABCD-DEADBEEF");
            (0, vitest_1.expect)(tamperedCheck.valid).toBe(false);
            (0, vitest_1.expect)(tamperedCheck.reason).toBe("SIGNATURE_MISMATCH");
            const httpTampered = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "GET",
                url: "/certificates/verify/MH-CERT-2026-1234ABCD-DEADBEEF",
                user: learnerUser,
            });
            (0, vitest_1.expect)(httpTampered.statusCode).toBe(400);
            (0, vitest_1.expect)(httpTampered.body.valid).toBe(false);
            (0, vitest_1.expect)(httpTampered.body.reason).toBe("SIGNATURE_MISMATCH");
            // 5. Cross-tenant verification fails closed (Tenant Beta cannot verify Tenant Alpha's valid code)
            const crossTenant = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "GET",
                url: `/certificates/verify/${validCode}`,
                user: betaAdminUser,
            });
            (0, vitest_1.expect)(crossTenant.statusCode).toBe(404);
            (0, vitest_1.expect)(crossTenant.body.valid).toBe(false);
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 4. LMS DASHBOARD METRICS, COURSE CATALOG & LEGACY COMPATIBILITY
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("LMS dashboard aggregation, course catalog & backward compatibility", () => {
        (0, vitest_1.it)("computes accurate tenant-scoped dashboard metrics and serves GET /dashboard & GET /courses", async () => {
            await (0, lms_service_1.saveCourseAssessment)(TENANT_ALPHA, "course-sec-101", {
                maxAttempts: 3,
                questions: sampleQuestions,
            });
            // emp-1 passes with 100% (certificate issued)
            await (0, lms_service_1.submitExamAttempt)(TENANT_ALPHA, "enr-alpha-1", { q1: 1, q2: 0, q3: 1 });
            // emp-2 fails with 50% (only q3 = 5/10 pts)
            await (0, lms_service_1.submitExamAttempt)(TENANT_ALPHA, "enr-alpha-2", { q1: 0, q2: 2, q3: 1 });
            const metrics = await (0, lms_service_1.getLmsDashboardMetrics)(TENANT_ALPHA);
            (0, vitest_1.expect)(metrics).toEqual({
                totalCourses: 2,
                publishedCourses: 1,
                totalEnrollments: 2,
                completedEnrollments: 1,
                inProgressEnrollments: 1,
                completionRate: 50,
                examPassRate: 50,
                certificatesIssued: 1,
                averageScore: 75,
                configuredAssessments: 1,
            });
            const dashRes = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "GET",
                url: "/dashboard",
                user: adminUser,
            });
            (0, vitest_1.expect)(dashRes.statusCode).toBe(200);
            (0, vitest_1.expect)(dashRes.body.data).toEqual(metrics);
            (0, vitest_1.expect)(dashRes.body.completionRate).toBe(50);
            // Tenant Beta has 1 published course, 0 enrollments -> zero division safe
            const betaMetrics = await (0, lms_service_1.getLmsDashboardMetrics)(TENANT_BETA);
            (0, vitest_1.expect)(betaMetrics).toEqual({
                totalCourses: 1,
                publishedCourses: 1,
                totalEnrollments: 0,
                completedEnrollments: 0,
                inProgressEnrollments: 0,
                completionRate: 0,
                examPassRate: 0,
                certificatesIssued: 0,
                averageScore: 0,
                configuredAssessments: 0,
            });
            // GET /courses lists tenant courses with enrollment counts & safe assessment summary (no correctIndex)
            const coursesRes = await invokeRouter(lms_routes_1.lmsRouter, {
                method: "GET",
                url: "/courses",
                user: learnerUser,
            });
            (0, vitest_1.expect)(coursesRes.statusCode).toBe(200);
            (0, vitest_1.expect)(coursesRes.body.courses).toHaveLength(2);
            (0, vitest_1.expect)(coursesRes.text).not.toContain("correctIndex");
            const secCourse = coursesRes.body.courses.find((c) => c.id === "course-sec-101");
            (0, vitest_1.expect)(secCourse).toMatchObject({
                enrollmentCount: 2,
                hasAssessment: true,
                questionCount: 3,
                maxAttempts: 3,
                passingScoreEffective: 80,
            });
        });
        (0, vitest_1.it)("preserves legacy createCourse, enrollEmployee, updateProgress & getCertificate methods", async () => {
            const course = await lms_service_1.LmsService.createCourse(TENANT_BETA, {
                title: "Fire Safety Basics",
                passingScore: 70,
            });
            (0, vitest_1.expect)(course.tenantId).toBe(TENANT_BETA);
            const enr = await lms_service_1.LmsService.enrollEmployee(TENANT_BETA, course.id, "emp-beta-1");
            (0, vitest_1.expect)(enr.status).toBe("in_progress");
            const updated = await lms_service_1.LmsService.updateProgress(TENANT_BETA, enr.id, 100, 92);
            (0, vitest_1.expect)(updated.status).toBe("completed");
            (0, vitest_1.expect)(updated.certificateId).toMatch(/^CERT-/);
            const cert = await lms_service_1.LmsService.getCertificate(TENANT_BETA, enr.id);
            (0, vitest_1.expect)(cert).toMatchObject({
                courseTitle: "Fire Safety Basics",
                recipientName: "Kabir Roy",
                score: 92,
                issuer: "MasterHRMS Academy",
            });
        });
    });
});
