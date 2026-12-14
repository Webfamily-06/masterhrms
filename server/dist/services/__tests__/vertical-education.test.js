"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const crypto_1 = __importDefault(require("crypto"));
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const credential_vault_service_1 = require("../security/credential-vault.service");
// ─── Hoisted Prisma & Auth Middleware Mocks (DB-Free Deterministic Suite) ────
const mockState = vitest_1.vi.hoisted(() => ({
    settings: new Map(),
}));
function settingCompositeKey(scope, scopeId, key) {
    return `${scope}::${scopeId ?? ""}::${key}`;
}
const mockPrisma = vitest_1.vi.hoisted(() => ({
    setting: {
        findFirst: vitest_1.vi.fn(async (args) => {
            const w = args?.where || {};
            const entry = mockState.settings.get(settingCompositeKey(w.scope || "TENANT", w.scopeId, w.key));
            if (!entry)
                return null;
            if (w.group && entry.group !== w.group)
                return null;
            return entry;
        }),
        create: vitest_1.vi.fn(async (args) => {
            const data = args?.data || {};
            const k = settingCompositeKey(data.scope || "TENANT", data.scopeId, data.key);
            const now = new Date();
            const record = {
                id: `set_${mockState.settings.size + 1}_${crypto_1.default.randomBytes(4).toString("hex")}`,
                version: 1,
                ...data,
                createdAt: now,
                updatedAt: now,
            };
            mockState.settings.set(k, record);
            return record;
        }),
        update: vitest_1.vi.fn(async (args) => {
            const targetId = args?.where?.id;
            for (const [k, entry] of mockState.settings.entries()) {
                if (entry.id === targetId) {
                    const data = { ...(args?.data || {}) };
                    let nextVersion = entry.version || 1;
                    if (data.version && typeof data.version === "object" && data.version.increment) {
                        nextVersion += Number(data.version.increment);
                        delete data.version;
                    }
                    const updated = { ...entry, ...data, version: nextVersion, updatedAt: new Date() };
                    mockState.settings.set(k, updated);
                    return updated;
                }
            }
            throw new Error(`Setting '${targetId}' not found`);
        }),
        upsert: vitest_1.vi.fn(async (args) => {
            const uniq = args?.where?.scope_scopeId_key;
            const k = settingCompositeKey(uniq.scope, uniq.scopeId, uniq.key);
            const existing = mockState.settings.get(k);
            const now = new Date();
            const record = existing
                ? { ...existing, ...args.update, version: (existing.version || 1) + 1, updatedAt: now }
                : {
                    id: `set_${mockState.settings.size + 1}_${crypto_1.default.randomBytes(4).toString("hex")}`,
                    version: 1,
                    ...args.create,
                    createdAt: now,
                    updatedAt: now,
                };
            mockState.settings.set(k, record);
            return record;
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
            return res.status(401).json({ error: "Unauthorized: Missing or invalid token format" });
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
const education_vertical_service_1 = require("../verticals/education-vertical.service");
const verticals_education_routes_1 = require("../../routes/verticals-education.routes");
// ─── In-Process HTTP Invocation Helper ───────────────────────────────────────
async function invokeApp(app, method, path, body, extraHeaders) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                reject(new Error("Failed to bind ephemeral port"));
                return;
            }
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const headers = { ...(extraHeaders || {}) };
            if (payload !== undefined) {
                headers["content-type"] = "application/json";
                headers["content-length"] = Buffer.byteLength(payload);
            }
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers,
            }, (res) => {
                const chunks = [];
                res.on("data", (chunk) => chunks.push(chunk));
                res.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try {
                        json = text ? JSON.parse(text) : null;
                    }
                    catch {
                        json = null;
                    }
                    server.close(() => resolve({ status: res.statusCode || 0, json, text }));
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload !== undefined)
                req.write(payload);
            req.end();
        });
    });
}
// ─── Unit Tests: EducationVerticalService ────────────────────────────────────
(0, vitest_1.describe)("EducationVerticalService — Admissions, Timetable Clash Guard, GPA, Scholarships & Library", () => {
    let store;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        mockState.settings.clear();
        store = new education_vertical_service_1.InMemoryEducationStore();
        education_vertical_service_1.EducationVerticalService.setStore(store);
    });
    (0, vitest_1.afterEach)(() => {
        education_vertical_service_1.EducationVerticalService.resetStore();
    });
    // ─── 1. Admissions, Capacity Guard, Health Vault & Cohort Promotion ────────
    (0, vitest_1.describe)("Admissions -> Enrolled Students, Capacity Guard, FERPA Health Vault & Cohort Promotion", () => {
        (0, vitest_1.it)("enforces class capacity caps (HTTP 409 CLASS_CAPACITY_FULL), encrypts health notes with tenant AAD, and promotes/graduates cohorts", async () => {
            const grade10 = await education_vertical_service_1.EducationVerticalService.createClassRoom("tenant-edu", {
                name: "Grade 10 - Section A",
                gradeLevel: "Grade 10",
                section: "A",
                roomNumber: "R-101",
                capacity: 2,
                homeroomEmployeeId: "emp-teacher-1",
                branchName: "Main Campus",
            });
            const grade11 = await education_vertical_service_1.EducationVerticalService.createClassRoom("tenant-edu", {
                name: "Grade 11 - Section A",
                gradeLevel: "Grade 11",
                section: "A",
                roomNumber: "R-201",
                capacity: 1, // intentionally small to test promotion capacity guard
                branchName: "Main Campus",
            });
            const grade11Large = await education_vertical_service_1.EducationVerticalService.createClassRoom("tenant-edu", {
                name: "Grade 11 - Section B",
                gradeLevel: "Grade 11",
                section: "B",
                roomNumber: "R-202",
                capacity: 5,
                branchName: "Main Campus",
            });
            const rawHealthSecret = "Severe peanut allergy; carries EpiPen Jr in backpack";
            const adm1 = await education_vertical_service_1.EducationVerticalService.submitAdmission("tenant-edu", {
                studentName: "Ananya Sharma",
                guardianName: "Rajesh Sharma",
                guardianEmail: "rajesh.sharma@example.com",
                targetClassId: grade10.id,
                branchName: "Main Campus",
                healthNotes: rawHealthSecret,
                bloodGroup: "O+",
            });
            const adm2 = await education_vertical_service_1.EducationVerticalService.submitAdmission("tenant-edu", {
                studentName: "Rohan Verma",
                guardianName: "Meena Verma",
                guardianEmail: "meena.verma@example.com",
                targetClassId: grade10.id,
            });
            const adm3 = await education_vertical_service_1.EducationVerticalService.submitAdmission("tenant-edu", {
                studentName: "Kabir Nair",
                guardianName: "Suresh Nair",
                guardianEmail: "suresh.nair@example.com",
                targetClassId: grade10.id,
            });
            const year = new Date().getUTCFullYear();
            (0, vitest_1.expect)(adm1.admissionNumber).toBe(`ADM-${year}-0001`);
            (0, vitest_1.expect)(adm2.admissionNumber).toBe(`ADM-${year}-0002`);
            (0, vitest_1.expect)(adm3.admissionNumber).toBe(`ADM-${year}-0003`);
            (0, vitest_1.expect)(adm1.status).toBe("pending");
            (0, vitest_1.expect)(adm1.hasHealthNotes).toBe(true);
            (0, vitest_1.expect)(adm1.healthNotesMasked).toBe("[ENCRYPTED_FERPA_RECORD]");
            (0, vitest_1.expect)(JSON.stringify(adm1)).not.toContain(rawHealthSecret);
            (0, vitest_1.expect)(adm1.encryptedHealthNotesEnvelope).toBeUndefined();
            // Raw store MUST NOT contain plaintext health notes — only valid AES-256-GCM v1 envelope
            const rawSnapshot = store.getRawSnapshot();
            (0, vitest_1.expect)(JSON.stringify(rawSnapshot)).not.toContain(rawHealthSecret);
            const storedAdm1 = rawSnapshot.admissions["tenant-edu"][0];
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(storedAdm1.encryptedHealthNotesEnvelope)).toBe(true);
            // Cross-tenant AAD replay MUST fail closed
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-other", (0, education_vertical_service_1.buildStudentHealthVaultNamespace)(adm1.admissionNumber), storedAdm1.encryptedHealthNotesEnvelope)).toThrowError(credential_vault_service_1.CredentialVaultError);
            // Enroll first two students -> succeeds with sequential STU-YYYY-XXXX numbers
            const enr1 = await education_vertical_service_1.EducationVerticalService.approveAndEnrollAdmission("tenant-edu", adm1.id);
            const enr2 = await education_vertical_service_1.EducationVerticalService.approveAndEnrollAdmission("tenant-edu", adm2.id);
            (0, vitest_1.expect)(enr1.student.studentNumber).toBe(`STU-${year}-0001`);
            (0, vitest_1.expect)(enr2.student.studentNumber).toBe(`STU-${year}-0002`);
            (0, vitest_1.expect)(enr1.admission.status).toBe("approved");
            (0, vitest_1.expect)(enr2.classRoom.enrolledCount).toBe(2);
            (0, vitest_1.expect)(enr2.classRoom.availableSeats).toBe(0);
            (0, vitest_1.expect)(JSON.stringify(enr1.student)).not.toContain(rawHealthSecret);
            // Authorized FERPA decryption recovers exact health notes & blood group
            const decryptedHealth = await education_vertical_service_1.EducationVerticalService.getStudentHealthNotes("tenant-edu", enr1.student.id);
            (0, vitest_1.expect)(decryptedHealth.healthNotes).toBe(rawHealthSecret);
            (0, vitest_1.expect)(decryptedHealth.bloodGroup).toBe("O+");
            // Double-enrolling an already approved admission fails 409
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.approveAndEnrollAdmission("tenant-edu", adm1.id)).rejects.toMatchObject({ statusCode: 409, code: "ADMISSION_ALREADY_APPROVED" });
            // Third enrollment into capacity-2 class MUST fail with HTTP 409 CLASS_CAPACITY_FULL
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.approveAndEnrollAdmission("tenant-edu", adm3.id)).rejects.toThrowError(education_vertical_service_1.EducationVerticalError);
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.approveAndEnrollAdmission("tenant-edu", adm3.id)).rejects.toMatchObject({
                statusCode: 409,
                code: "CLASS_CAPACITY_FULL",
            });
            // Cohort promotion into undersized Grade 11 (capacity 1) MUST fail 409 CLASS_CAPACITY_FULL
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.promoteAcademicCohort("tenant-edu", {
                fromClassId: grade10.id,
                toClassId: grade11.id,
            })).rejects.toMatchObject({
                statusCode: 409,
                code: "CLASS_CAPACITY_FULL",
            });
            // Promote entire Grade 10 cohort (2 students) into Grade 11 Section B (capacity 5)
            const promotion = await education_vertical_service_1.EducationVerticalService.promoteAcademicCohort("tenant-edu", {
                fromClassId: grade10.id,
                toClassId: grade11Large.id,
            });
            (0, vitest_1.expect)(promotion.mode).toBe("promote");
            (0, vitest_1.expect)(promotion.promotedCount).toBe(2);
            (0, vitest_1.expect)(promotion.graduatedCount).toBe(0);
            (0, vitest_1.expect)(promotion.students.every((s) => s.classId === grade11Large.id)).toBe(true);
            (0, vitest_1.expect)(promotion.students[0].promotionHistory).toHaveLength(1);
            const refreshedClasses = await education_vertical_service_1.EducationVerticalService.listClassRooms("tenant-edu");
            (0, vitest_1.expect)(refreshedClasses.find((c) => c.id === grade10.id)?.enrolledCount).toBe(0);
            (0, vitest_1.expect)(refreshedClasses.find((c) => c.id === grade11Large.id)?.enrolledCount).toBe(2);
            (0, vitest_1.expect)(refreshedClasses.find((c) => c.id === grade11Large.id)?.availableSeats).toBe(3);
            // Graduate Grade 11 Section B cohort to Alumni registry
            const graduation = await education_vertical_service_1.EducationVerticalService.promoteAcademicCohort("tenant-edu", {
                fromClassId: grade11Large.id,
                graduateToAlumni: true,
                graduationYear: 2027,
            });
            (0, vitest_1.expect)(graduation.mode).toBe("graduate");
            (0, vitest_1.expect)(graduation.graduatedCount).toBe(2);
            (0, vitest_1.expect)(graduation.students.every((s) => s.status === "graduate")).toBe(true);
            (0, vitest_1.expect)(graduation.alumni).toHaveLength(2);
            (0, vitest_1.expect)(graduation.alumni[0].graduationYear).toBe(2027);
            const alumniRegistry = await education_vertical_service_1.EducationVerticalService.listAlumni("tenant-edu");
            (0, vitest_1.expect)(alumniRegistry).toHaveLength(2);
            const afterGradClasses = await education_vertical_service_1.EducationVerticalService.listClassRooms("tenant-edu");
            (0, vitest_1.expect)(afterGradClasses.find((c) => c.id === grade11Large.id)?.enrolledCount).toBe(0);
        });
    });
    // ─── 2. Clash-Free Timetable & Teacher Workload ────────────────────────────
    (0, vitest_1.describe)("Timetable Clash Guard (Teacher, Room & Class) & Weekly Workload Projection", () => {
        (0, vitest_1.it)("blocks teacher, room, and class overlaps with HTTP 409 TIMETABLE_CLASH while allowing adjacent slots and projecting weekly hours", async () => {
            const classA = await education_vertical_service_1.EducationVerticalService.createClassRoom("tenant-edu", {
                name: "Grade 9A",
                gradeLevel: "Grade 9",
                section: "A",
                roomNumber: "Room-101",
                capacity: 30,
            });
            const classB = await education_vertical_service_1.EducationVerticalService.createClassRoom("tenant-edu", {
                name: "Grade 9B",
                gradeLevel: "Grade 9",
                section: "B",
                roomNumber: "Room-102",
                capacity: 30,
            });
            const faculty = await education_vertical_service_1.EducationVerticalService.registerFaculty("tenant-edu", {
                employeeId: "emp-math-01",
                name: "Dr. Meera Iyer",
                department: "Mathematics",
                subjects: ["Algebra", "Calculus"],
            });
            (0, vitest_1.expect)(faculty.employeeId).toBe("emp-math-01");
            // Duplicate HRMS employeeId registration rejected 409
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.registerFaculty("tenant-edu", {
                employeeId: "emp-math-01",
                name: "Dr. Meera Iyer",
                department: "Mathematics",
                subjects: ["Algebra"],
            })).rejects.toMatchObject({ statusCode: 409, code: "FACULTY_ALREADY_REGISTERED" });
            // Base period: Mon (1) 09:00–10:30, Class 9A, Room-101, Teacher emp-math-01
            const p1 = await education_vertical_service_1.EducationVerticalService.schedulePeriod("tenant-edu", {
                classId: classA.id,
                roomNumber: "Room-101",
                teacherEmployeeId: "emp-math-01",
                subjectName: "Algebra",
                dayOfWeek: 1,
                startTime: "09:00",
                endTime: "10:30",
            });
            (0, vitest_1.expect)(p1.durationMinutes).toBe(90);
            (0, vitest_1.expect)(p1.teacherName).toBe("Dr. Meera Iyer");
            // 1) Teacher double-booking (different class & room, overlapping 10:00–11:00) -> 409 teacher_busy
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.schedulePeriod("tenant-edu", {
                classId: classB.id,
                roomNumber: "Room-102",
                teacherEmployeeId: "emp-math-01",
                subjectName: "Calculus",
                dayOfWeek: 1,
                startTime: "10:00",
                endTime: "11:00",
            })).rejects.toMatchObject({
                statusCode: 409,
                code: "TIMETABLE_CLASH",
                details: vitest_1.expect.objectContaining({ conflictReason: "teacher_busy" }),
            });
            // 2) Room double-booking (different class & teacher, case-insensitive room, 09:30–10:15) -> 409 room_busy
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.schedulePeriod("tenant-edu", {
                classId: classB.id,
                roomNumber: "room-101",
                teacherEmployeeId: "emp-phys-02",
                subjectName: "Physics",
                dayOfWeek: 1,
                startTime: "09:30",
                endTime: "10:15",
            })).rejects.toMatchObject({
                statusCode: 409,
                code: "TIMETABLE_CLASH",
                details: vitest_1.expect.objectContaining({ conflictReason: "room_busy" }),
            });
            // 3) Class double-booking (same classA, different room & teacher, 08:30–09:15) -> 409 class_busy
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.schedulePeriod("tenant-edu", {
                classId: classA.id,
                roomNumber: "Lab-301",
                teacherEmployeeId: "emp-chem-03",
                subjectName: "Chemistry",
                dayOfWeek: 1,
                startTime: "08:30",
                endTime: "09:15",
            })).rejects.toMatchObject({
                statusCode: 409,
                code: "TIMETABLE_CLASH",
                details: vitest_1.expect.objectContaining({ conflictReason: "class_busy" }),
            });
            // 4) Back-to-back adjacent slot (10:30–11:15) on Monday AND Saturday (day 6) -> ALLOWED
            const p2 = await education_vertical_service_1.EducationVerticalService.schedulePeriod("tenant-edu", {
                classId: classB.id,
                roomNumber: "Room-102",
                teacherEmployeeId: "emp-math-01",
                subjectName: "Calculus",
                dayOfWeek: 1,
                startTime: "10:30",
                endTime: "11:15",
            });
            const p3 = await education_vertical_service_1.EducationVerticalService.schedulePeriod("tenant-edu", {
                classId: classA.id,
                roomNumber: "Room-101",
                teacherEmployeeId: "emp-math-01",
                subjectName: "Algebra Lab",
                dayOfWeek: 6,
                startTime: "09:00",
                endTime: "10:00",
            });
            (0, vitest_1.expect)(p2.durationMinutes).toBe(45);
            (0, vitest_1.expect)(p3.dayName).toBe("Saturday");
            // Invalid dayOfWeek (7 = Sunday) & invalid time range rejected 400
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.schedulePeriod("tenant-edu", {
                classId: classA.id,
                roomNumber: "Room-101",
                teacherEmployeeId: "emp-math-01",
                subjectName: "Extra",
                dayOfWeek: 7,
                startTime: "09:00",
                endTime: "10:00",
            })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_DAY_OF_WEEK" });
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.schedulePeriod("tenant-edu", {
                classId: classA.id,
                roomNumber: "Room-101",
                teacherEmployeeId: "emp-math-01",
                subjectName: "Extra",
                dayOfWeek: 2,
                startTime: "11:00",
                endTime: "10:00",
            })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_TIME_RANGE" });
            // Weekly workload projection: 90 + 45 + 60 = 195 minutes = 3.25 hours across 3 periods
            const workload = await education_vertical_service_1.EducationVerticalService.getTeacherWorkload("tenant-edu", "emp-math-01");
            (0, vitest_1.expect)(workload.periodCount).toBe(3);
            (0, vitest_1.expect)(workload.totalMinutes).toBe(195);
            (0, vitest_1.expect)(workload.totalHours).toBe(3.25);
            (0, vitest_1.expect)(workload.totalHoursStr).toBe("3.25");
            (0, vitest_1.expect)(workload.uniqueClassIds).toHaveLength(2);
            (0, vitest_1.expect)(workload.dailyBreakdown).toHaveLength(2);
        });
    });
    // ─── 3. Exams, Credit-Weighted 4.0 GPA & Scholarships / Net Tuition ────────
    (0, vitest_1.describe)("Exams Credit-Weighted GPA (Decimal.js) & Scholarship/Sibling Net Tuition", () => {
        (0, vitest_1.it)("computes exact credit-weighted percentage, 4.0 GPA, standing, and exact net tuition clamped >= 0.00", async () => {
            const cls = await education_vertical_service_1.EducationVerticalService.createClassRoom("tenant-edu", {
                name: "Grade 12 Science",
                gradeLevel: "Grade 12",
                section: "S1",
                roomNumber: "S-401",
                capacity: 25,
            });
            const admHonor = await education_vertical_service_1.EducationVerticalService.submitAdmission("tenant-edu", {
                studentName: "Diya Menon",
                guardianName: "Arun Menon",
                guardianEmail: "arun.menon@example.com",
                targetClassId: cls.id,
            });
            const { student: honorStudent } = await education_vertical_service_1.EducationVerticalService.approveAndEnrollAdmission("tenant-edu", admHonor.id);
            const admProb = await education_vertical_service_1.EducationVerticalService.submitAdmission("tenant-edu", {
                studentName: "Dev Kapoor",
                guardianName: "Neha Kapoor",
                guardianEmail: "neha.kapoor@example.com",
                targetClassId: cls.id,
            });
            const { student: probStudent } = await education_vertical_service_1.EducationVerticalService.approveAndEnrollAdmission("tenant-edu", admProb.id);
            // Honor Student scores:
            // Math: 95/100 (95.00%, A, 4.0 GP) * 4 credits = 380 pct-cr, 16.0 gp-cr
            // Physics: 85/100 (85.00%, B, 3.0 GP) * 2 credits = 170 pct-cr, 6.0 gp-cr
            // Weighted % = 550 / 6 = 91.6666... -> 91.67% (A-)
            // Weighted GPA = 22 / 6 = 3.6666... -> 3.67 (Honors)
            await education_vertical_service_1.EducationVerticalService.recordExamScore("tenant-edu", {
                studentId: honorStudent.id,
                termName: "Fall 2026",
                subjectName: "Mathematics",
                score: 95,
                maxScore: 100,
                creditHours: 4,
            });
            await education_vertical_service_1.EducationVerticalService.recordExamScore("tenant-edu", {
                studentId: honorStudent.id,
                termName: "Fall 2026",
                subjectName: "Physics",
                score: 85,
                maxScore: 100,
                creditHours: 2,
            });
            const honorCard = await education_vertical_service_1.EducationVerticalService.generateReportCard("tenant-edu", honorStudent.id, "Fall 2026");
            (0, vitest_1.expect)(honorCard.totalCredits).toBe(6);
            (0, vitest_1.expect)(honorCard.weightedPercentage).toBe(91.67);
            (0, vitest_1.expect)(honorCard.weightedPercentageStr).toBe("91.67");
            (0, vitest_1.expect)(honorCard.gpa).toBe(3.67);
            (0, vitest_1.expect)(honorCard.gpaStr).toBe("3.67");
            (0, vitest_1.expect)(honorCard.gpaScale).toBe(4.0);
            (0, vitest_1.expect)(honorCard.letterGrade).toBe("A-");
            (0, vitest_1.expect)(honorCard.standing).toBe("Honors");
            (0, vitest_1.expect)(honorCard.subjects).toHaveLength(2);
            // Probation Student: 55/100 (F, 0.0 GP) * 3 credits + 68/100 (D+, 1.3 GP) * 2 credits
            // Weighted % = (165 + 136) / 5 = 60.20%, GPA = 2.6 / 5 = 0.52 (Probation)
            await education_vertical_service_1.EducationVerticalService.recordExamScore("tenant-edu", {
                studentId: probStudent.id,
                termName: "Fall 2026",
                subjectName: "Mathematics",
                score: 55,
                maxScore: 100,
                creditHours: 3,
            });
            await education_vertical_service_1.EducationVerticalService.recordExamScore("tenant-edu", {
                studentId: probStudent.id,
                termName: "Fall 2026",
                subjectName: "English",
                score: 68,
                maxScore: 100,
                creditHours: 2,
            });
            const probCard = await education_vertical_service_1.EducationVerticalService.generateReportCard("tenant-edu", probStudent.id, "Fall 2026");
            (0, vitest_1.expect)(probCard.weightedPercentage).toBe(60.2);
            (0, vitest_1.expect)(probCard.gpa).toBe(0.52);
            (0, vitest_1.expect)(probCard.standing).toBe("Probation");
            // Scholarships + Sibling Discount Net Tuition (Decimal.js exact cent math)
            // Gross = 1234.56
            // Merit Scholarship: 33.33% -> 1234.56 * 0.3333 = 411.478848 -> 411.48
            // STEM Stipend: fixed 150.00 -> 150.00
            // Scholarship total = 561.48
            // Sibling Discount: 7.5% -> 1234.56 * 0.075 = 92.592 -> 92.59
            // Total deductions = 654.07
            // Net tuition = 1234.56 - 654.07 = 580.49
            await education_vertical_service_1.EducationVerticalService.grantScholarship("tenant-edu", {
                studentId: honorStudent.id,
                name: "Dean's Merit Waiver",
                waiverType: "percentage",
                waiverValue: 33.33,
                academicYear: "2026-2027",
            });
            await education_vertical_service_1.EducationVerticalService.grantScholarship("tenant-edu", {
                studentId: honorStudent.id,
                name: "STEM Excellence Grant",
                waiverType: "fixed",
                waiverValue: 150,
                academicYear: "2026-2027",
            });
            const tuition = await education_vertical_service_1.EducationVerticalService.calculateNetTuition("tenant-edu", {
                studentId: honorStudent.id,
                grossFee: 1234.56,
                siblingDiscountPercent: 7.5,
                academicYear: "2026-2027",
            });
            (0, vitest_1.expect)(tuition.grossFee).toBe(1234.56);
            (0, vitest_1.expect)(tuition.scholarshipWaiver).toBe(561.48);
            (0, vitest_1.expect)(tuition.siblingDiscount).toBe(92.59);
            (0, vitest_1.expect)(tuition.totalDeductions).toBe(654.07);
            (0, vitest_1.expect)(tuition.netTuition).toBe(580.49);
            (0, vitest_1.expect)(tuition.netTuitionStr).toBe("580.49");
            (0, vitest_1.expect)(tuition.clampedToZero).toBe(false);
            // Over-waived fee MUST clamp cleanly to 0.00 (never negative)
            const clampedTuition = await education_vertical_service_1.EducationVerticalService.calculateNetTuition("tenant-edu", {
                studentId: honorStudent.id,
                grossFee: 200,
                siblingDiscountPercent: 50,
                academicYear: "2026-2027",
            });
            // 33.33% of 200 (66.66) + fixed 150 = 216.66 + sibling 100 = 316.66 > 200 -> clamped 0.00
            (0, vitest_1.expect)(clampedTuition.netTuition).toBe(0);
            (0, vitest_1.expect)(clampedTuition.netTuitionStr).toBe("0.00");
            (0, vitest_1.expect)(clampedTuition.clampedToZero).toBe(true);
        });
    });
    // ─── 4. Campus Library Circulation, Availability Lock & Overdue Fines ──────
    (0, vitest_1.describe)("Campus Library Circulation, Copy Availability Lock & Decimal.js Overdue Fines", () => {
        (0, vitest_1.it)("blocks over-borrowing with HTTP 409 NO_COPIES_AVAILABLE and computes exact daily overdue fines", async () => {
            const book = await education_vertical_service_1.EducationVerticalService.addLibraryBook("tenant-edu", {
                isbn: "978-0-262-03384-8",
                title: "Introduction to Algorithms",
                author: "Cormen et al.",
                totalCopies: 1,
                dailyFineRate: 1.35,
                category: "Computer Science",
            });
            (0, vitest_1.expect)(book.availableCopies).toBe(1);
            // Duplicate ISBN rejected 409
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.addLibraryBook("tenant-edu", {
                isbn: "978-0-262-03384-8",
                title: "Duplicate Book",
                author: "Someone",
                totalCopies: 2,
                dailyFineRate: 1,
            })).rejects.toMatchObject({ statusCode: 409, code: "DUPLICATE_ISBN" });
            // Checkout the sole available copy
            const loan = await education_vertical_service_1.EducationVerticalService.checkoutBook("tenant-edu", {
                bookId: book.id,
                borrowerId: "stu-001",
                borrowerName: "Ananya Sharma",
                checkedOutAt: "2026-09-01T10:00:00.000Z",
                dueDate: "2026-09-10T10:00:00.000Z",
            });
            (0, vitest_1.expect)(loan.status).toBe("checked_out");
            // Second checkout when availableCopies === 0 MUST fail with HTTP 409 NO_COPIES_AVAILABLE
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.checkoutBook("tenant-edu", {
                bookId: book.id,
                borrowerId: "stu-002",
                borrowerName: "Rohan Verma",
                dueDate: "2026-09-15T10:00:00.000Z",
            })).rejects.toMatchObject({
                statusCode: 409,
                code: "NO_COPIES_AVAILABLE",
            });
            // Return 5 days late: 5 * 1.35 = 6.75 exact Decimal.js fine
            const returned = await education_vertical_service_1.EducationVerticalService.returnBook("tenant-edu", loan.id, {
                returnedAt: "2026-09-15T10:00:00.000Z",
            });
            (0, vitest_1.expect)(returned.loan.status).toBe("returned");
            (0, vitest_1.expect)(returned.loan.overdueDays).toBe(5);
            (0, vitest_1.expect)(returned.loan.fineAmount).toBe(6.75);
            (0, vitest_1.expect)(returned.loan.fineAmountStr).toBe("6.75");
            (0, vitest_1.expect)(returned.book.availableCopies).toBe(1);
            // Double return rejected 409
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.returnBook("tenant-edu", loan.id, {
                returnedAt: "2026-09-16T10:00:00.000Z",
            })).rejects.toMatchObject({ statusCode: 409, code: "LOAN_ALREADY_RETURNED" });
            // Re-checkout now succeeds and on-time return accrues 0.00 fine
            const loan2 = await education_vertical_service_1.EducationVerticalService.checkoutBook("tenant-edu", {
                bookId: book.id,
                borrowerId: "stu-002",
                borrowerName: "Rohan Verma",
                checkedOutAt: "2026-09-16T10:00:00.000Z",
                dueDate: "2026-09-25T10:00:00.000Z",
            });
            const onTimeReturn = await education_vertical_service_1.EducationVerticalService.returnBook("tenant-edu", loan2.id, {
                returnedAt: "2026-09-24T10:00:00.000Z",
            });
            (0, vitest_1.expect)(onTimeReturn.loan.overdueDays).toBe(0);
            (0, vitest_1.expect)(onTimeReturn.loan.fineAmount).toBe(0);
            (0, vitest_1.expect)(onTimeReturn.loan.fineAmountStr).toBe("0.00");
        });
    });
    // ─── 5. Cross-Tenant Isolation & Prisma Setting Persistence ────────────────
    (0, vitest_1.describe)("Cross-Tenant Isolation & PrismaEducationStore Setting Persistence", () => {
        (0, vitest_1.it)("isolates all entities strictly between tenants", async () => {
            const clsA = await education_vertical_service_1.EducationVerticalService.createClassRoom("tenant-alpha", {
                name: "Alpha Grade 8",
                gradeLevel: "Grade 8",
                section: "A",
                roomNumber: "A-101",
                capacity: 10,
            });
            const admA = await education_vertical_service_1.EducationVerticalService.submitAdmission("tenant-alpha", {
                studentName: "Alpha Student",
                guardianName: "Alpha Guardian",
                guardianEmail: "alpha@example.com",
                targetClassId: clsA.id,
                healthNotes: "Asthma inhaler",
            });
            const { student: stuA } = await education_vertical_service_1.EducationVerticalService.approveAndEnrollAdmission("tenant-alpha", admA.id);
            // Tenant Beta sees zero classes, admissions, students, or books from Tenant Alpha
            (0, vitest_1.expect)(await education_vertical_service_1.EducationVerticalService.listClassRooms("tenant-beta")).toEqual([]);
            (0, vitest_1.expect)(await education_vertical_service_1.EducationVerticalService.listAdmissions("tenant-beta")).toEqual([]);
            (0, vitest_1.expect)(await education_vertical_service_1.EducationVerticalService.listStudents("tenant-beta")).toEqual([]);
            // Tenant Beta cannot access Tenant Alpha's student health notes or record scores for them
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.getStudentHealthNotes("tenant-beta", stuA.id)).rejects.toMatchObject({ statusCode: 404, code: "STUDENT_NOT_FOUND" });
            await (0, vitest_1.expect)(education_vertical_service_1.EducationVerticalService.recordExamScore("tenant-beta", {
                studentId: stuA.id,
                termName: "Fall 2026",
                subjectName: "Math",
                score: 90,
                maxScore: 100,
                creditHours: 3,
            })).rejects.toMatchObject({ statusCode: 404, code: "STUDENT_NOT_FOUND" });
        });
        (0, vitest_1.it)("persists state via Prisma Setting (scope=TENANT, group=vertical_education) with zero plaintext health leaks", async () => {
            education_vertical_service_1.EducationVerticalService.setStore(new education_vertical_service_1.PrismaEducationStore());
            const cls = await education_vertical_service_1.EducationVerticalService.createClassRoom("tenant-prisma", {
                name: "Prisma Grade 7",
                gradeLevel: "Grade 7",
                section: "A",
                roomNumber: "P-101",
                capacity: 20,
            });
            const secretMedicalNote = "Type-1 Diabetes insulin schedule 12:30 PM";
            await education_vertical_service_1.EducationVerticalService.submitAdmission("tenant-prisma", {
                studentName: "Prisma Learner",
                guardianName: "Parent Prisma",
                guardianEmail: "parent@prisma-school.edu",
                targetClassId: cls.id,
                healthNotes: secretMedicalNote,
            });
            const storedAdmissionsSetting = mockState.settings.get(settingCompositeKey("TENANT", "tenant-prisma", "edu_admissions"));
            (0, vitest_1.expect)(storedAdmissionsSetting).toBeDefined();
            (0, vitest_1.expect)(storedAdmissionsSetting.group).toBe(education_vertical_service_1.EDUCATION_VERTICAL_SETTING_GROUP);
            (0, vitest_1.expect)(JSON.stringify(storedAdmissionsSetting)).not.toContain(secretMedicalNote);
            const listed = await education_vertical_service_1.EducationVerticalService.listAdmissions("tenant-prisma");
            (0, vitest_1.expect)(listed).toHaveLength(1);
            (0, vitest_1.expect)(listed[0].hasHealthNotes).toBe(true);
        });
    });
});
// ─── Express HTTP Integration Tests ──────────────────────────────────────────
(0, vitest_1.describe)("verticals-education.routes.ts — Express HTTP Integration", () => {
    let store;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        mockState.settings.clear();
        store = new education_vertical_service_1.InMemoryEducationStore();
        education_vertical_service_1.EducationVerticalService.setStore(store);
    });
    (0, vitest_1.afterEach)(() => {
        education_vertical_service_1.EducationVerticalService.resetStore();
    });
    function buildEducationApp(userResolver) {
        const app = (0, express_1.default)();
        app.use(express_1.default.json());
        app.use((req, _res, next) => {
            const user = userResolver();
            if (user) {
                req.user = user;
                req.tenantId = user.tenantId;
            }
            next();
        });
        app.use(["/api/verticals/education", "/api/v1/verticals/education"], verticals_education_routes_1.verticalsEducationRouter);
        return app;
    }
    (0, vitest_1.it)("rejects unauthenticated requests with HTTP 401 across all Education vertical routes", async () => {
        const app = buildEducationApp(() => null);
        (0, vitest_1.expect)((await invokeApp(app, "GET", "/api/verticals/education/overview")).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "GET", "/api/verticals/education/classes")).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "POST", "/api/verticals/education/classes", {})).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "POST", "/api/verticals/education/admissions", {})).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "GET", "/api/verticals/education/students")).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "GET", "/api/verticals/education/alumni")).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "POST", "/api/verticals/education/timetable/periods", {})).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "POST", "/api/verticals/education/exams/scores", {})).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "POST", "/api/verticals/education/fees/calculate", {})).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "POST", "/api/verticals/education/library/checkout", {})).status).toBe(401);
    });
    (0, vitest_1.it)("executes full HTTP lifecycle: 409 class capacity full, 409 timetable clash, 200 GPA report card, net tuition & 200 library overdue fine return", async () => {
        const app = buildEducationApp(() => ({
            userId: "admin-edu-1",
            tenantId: "tenant-school-http",
            roles: ["workspace_admin"],
        }));
        // 1. Create capacity-1 classroom & register faculty
        const clsRes = await invokeApp(app, "POST", "/api/v1/verticals/education/classes", {
            name: "Grade 10 Honors",
            gradeLevel: "Grade 10",
            section: "H1",
            roomNumber: "Room-301",
            capacity: 1,
        });
        (0, vitest_1.expect)(clsRes.status).toBe(201);
        const classId = clsRes.json.id;
        const cls2Res = await invokeApp(app, "POST", "/api/v1/verticals/education/classes", {
            name: "Grade 10 General",
            gradeLevel: "Grade 10",
            section: "G1",
            roomNumber: "Room-302",
            capacity: 20,
        });
        (0, vitest_1.expect)(cls2Res.status).toBe(201);
        const class2Id = cls2Res.json.id;
        const facRes = await invokeApp(app, "POST", "/api/v1/verticals/education/faculty", {
            employeeId: "emp-t-100",
            name: "Prof. Vikram Deshmukh",
            department: "Science",
            subjects: ["Physics", "Astronomy"],
        });
        (0, vitest_1.expect)(facRes.status).toBe(201);
        // 2. Submit 2 admissions -> enroll #1 succeeds (200), enroll #2 hits HTTP 409 CLASS_CAPACITY_FULL
        const adm1 = await invokeApp(app, "POST", "/api/v1/verticals/education/admissions", {
            studentName: "Tara Kulkarni",
            guardianName: "Sandeep Kulkarni",
            guardianEmail: "sandeep@example.com",
            targetClassId: classId,
            healthNotes: "Mild dust allergy",
        });
        (0, vitest_1.expect)(adm1.status).toBe(201);
        (0, vitest_1.expect)(adm1.json.hasHealthNotes).toBe(true);
        (0, vitest_1.expect)(adm1.text).not.toContain("Mild dust allergy");
        const adm2 = await invokeApp(app, "POST", "/api/v1/verticals/education/admissions", {
            studentName: "Arjun Bose",
            guardianName: "Ritu Bose",
            guardianEmail: "ritu@example.com",
            targetClassId: classId,
        });
        (0, vitest_1.expect)(adm2.status).toBe(201);
        const enr1 = await invokeApp(app, "POST", `/api/v1/verticals/education/admissions/${adm1.json.id}/enroll`);
        (0, vitest_1.expect)(enr1.status).toBe(200);
        const studentId = enr1.json.student.id;
        const enr2Full = await invokeApp(app, "POST", `/api/v1/verticals/education/admissions/${adm2.json.id}/enroll`);
        (0, vitest_1.expect)(enr2Full.status).toBe(409);
        (0, vitest_1.expect)(enr2Full.json.code).toBe("CLASS_CAPACITY_FULL");
        // Authorized health notes endpoint decrypts cleanly
        const healthRes = await invokeApp(app, "GET", `/api/v1/verticals/education/students/${studentId}/health-notes`);
        (0, vitest_1.expect)(healthRes.status).toBe(200);
        (0, vitest_1.expect)(healthRes.json.healthNotes).toBe("Mild dust allergy");
        // 3. Timetable scheduling -> 201 created, overlapping teacher/room/class -> HTTP 409 TIMETABLE_CLASH
        const per1 = await invokeApp(app, "POST", "/api/v1/verticals/education/timetable/periods", {
            classId,
            roomNumber: "Room-301",
            teacherEmployeeId: "emp-t-100",
            subjectName: "Physics",
            dayOfWeek: 2,
            startTime: "10:00",
            endTime: "11:00",
        });
        (0, vitest_1.expect)(per1.status).toBe(201);
        const clashRes = await invokeApp(app, "POST", "/api/v1/verticals/education/timetable/periods", {
            classId: class2Id,
            roomNumber: "Room-302",
            teacherEmployeeId: "emp-t-100",
            subjectName: "Astronomy",
            dayOfWeek: 2,
            startTime: "10:30",
            endTime: "11:30",
        });
        (0, vitest_1.expect)(clashRes.status).toBe(409);
        (0, vitest_1.expect)(clashRes.json.code).toBe("TIMETABLE_CLASH");
        (0, vitest_1.expect)(clashRes.json.details.conflictReason).toBe("teacher_busy");
        const workloadRes = await invokeApp(app, "GET", "/api/v1/verticals/education/timetable/teacher/emp-t-100");
        (0, vitest_1.expect)(workloadRes.status).toBe(200);
        (0, vitest_1.expect)(workloadRes.json.totalMinutes).toBe(60);
        (0, vitest_1.expect)(workloadRes.json.totalHours).toBe(1);
        // 4. Exams & 200 GPA Report Card
        const sc1 = await invokeApp(app, "POST", "/api/v1/verticals/education/exams/scores", {
            studentId,
            termName: "Midterm 2026",
            subjectName: "Physics",
            score: 98,
            maxScore: 100,
            creditHours: 4,
        });
        (0, vitest_1.expect)(sc1.status).toBe(201);
        const sc2 = await invokeApp(app, "POST", "/api/v1/verticals/education/exams/scores", {
            studentId,
            termName: "Midterm 2026",
            subjectName: "History",
            score: 88,
            maxScore: 100,
            creditHours: 2,
        });
        (0, vitest_1.expect)(sc2.status).toBe(201);
        const reportRes = await invokeApp(app, "GET", `/api/v1/verticals/education/students/${studentId}/report-card?termName=Midterm%202026`);
        (0, vitest_1.expect)(reportRes.status).toBe(200);
        // (98*4 + 88*2)/6 = 568/6 = 94.67%, GPA = (4.0*4 + 3.3*2)/6 = 22.6/6 = 3.77 (Honors)
        (0, vitest_1.expect)(reportRes.json.weightedPercentage).toBe(94.67);
        (0, vitest_1.expect)(reportRes.json.gpa).toBe(3.77);
        (0, vitest_1.expect)(reportRes.json.standing).toBe("Honors");
        // 5. Scholarships & Net Tuition Calculation
        const schRes = await invokeApp(app, "POST", "/api/v1/verticals/education/scholarships", {
            studentId,
            name: "National Merit",
            waiverType: "percentage",
            waiverValue: 25,
            academicYear: "2026-2027",
        });
        (0, vitest_1.expect)(schRes.status).toBe(201);
        const feeRes = await invokeApp(app, "POST", "/api/v1/verticals/education/fees/calculate", {
            studentId,
            grossFee: 4000,
            siblingDiscountPercent: 10,
            academicYear: "2026-2027",
        });
        (0, vitest_1.expect)(feeRes.status).toBe(200);
        (0, vitest_1.expect)(feeRes.json.scholarshipWaiver).toBe(1000);
        (0, vitest_1.expect)(feeRes.json.siblingDiscount).toBe(400);
        (0, vitest_1.expect)(feeRes.json.netTuition).toBe(2600);
        // 6. Campus Library Checkout, 409 NO_COPIES_AVAILABLE, and 200 Overdue Fine Return
        const bookRes = await invokeApp(app, "POST", "/api/v1/verticals/education/library/books", {
            isbn: "978-0-13-110362-7",
            title: "The C Programming Language",
            author: "Kernighan & Ritchie",
            totalCopies: 1,
            dailyFineRate: 2.5,
        });
        (0, vitest_1.expect)(bookRes.status).toBe(201);
        const checkoutRes = await invokeApp(app, "POST", "/api/v1/verticals/education/library/checkout", {
            bookId: bookRes.json.id,
            borrowerId: studentId,
            borrowerName: "Tara Kulkarni",
            checkedOutAt: "2026-10-01T09:00:00.000Z",
            dueDate: "2026-10-10T09:00:00.000Z",
        });
        (0, vitest_1.expect)(checkoutRes.status).toBe(201);
        const emptyCopyRes = await invokeApp(app, "POST", "/api/v1/verticals/education/library/checkout", {
            bookId: bookRes.json.id,
            borrowerId: "stu-other",
            borrowerName: "Another Student",
            dueDate: "2026-10-15T09:00:00.000Z",
        });
        (0, vitest_1.expect)(emptyCopyRes.status).toBe(409);
        (0, vitest_1.expect)(emptyCopyRes.json.code).toBe("NO_COPIES_AVAILABLE");
        const returnRes = await invokeApp(app, "POST", `/api/v1/verticals/education/library/loans/${checkoutRes.json.id}/return`, {
            returnedAt: "2026-10-14T09:00:00.000Z", // 4 days overdue * 2.50 = 10.00
        });
        (0, vitest_1.expect)(returnRes.status).toBe(200);
        (0, vitest_1.expect)(returnRes.json.loan.overdueDays).toBe(4);
        (0, vitest_1.expect)(returnRes.json.loan.fineAmount).toBe(10);
        (0, vitest_1.expect)(returnRes.json.loan.fineAmountStr).toBe("10.00");
        (0, vitest_1.expect)(returnRes.json.book.availableCopies).toBe(1);
        // 7. Cohort Graduation to Alumni & Overview KPI check
        const gradRes = await invokeApp(app, "POST", "/api/v1/verticals/education/classes/promote", {
            fromClassId: classId,
            graduateToAlumni: true,
            graduationYear: 2027,
        });
        (0, vitest_1.expect)(gradRes.status).toBe(200);
        (0, vitest_1.expect)(gradRes.json.graduatedCount).toBe(1);
        const alumniRes = await invokeApp(app, "GET", "/api/v1/verticals/education/alumni");
        (0, vitest_1.expect)(alumniRes.status).toBe(200);
        (0, vitest_1.expect)(alumniRes.json.total).toBe(1);
        const overviewRes = await invokeApp(app, "GET", "/api/v1/verticals/education/overview");
        (0, vitest_1.expect)(overviewRes.status).toBe(200);
        (0, vitest_1.expect)(overviewRes.json.counts.classes).toBe(2);
        (0, vitest_1.expect)(overviewRes.json.counts.alumni).toBe(1);
        (0, vitest_1.expect)(overviewRes.json.counts.timetablePeriods).toBe(1);
        (0, vitest_1.expect)(overviewRes.json.totalFinesCollected).toBe(10);
    });
});
