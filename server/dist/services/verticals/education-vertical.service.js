"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EducationVerticalService = exports.InMemoryEducationStore = exports.PrismaEducationStore = exports.EducationVerticalError = exports.EDUCATION_HEALTH_VAULT_PREFIX = exports.EDUCATION_VERTICAL_SETTING_GROUP = void 0;
exports.buildStudentHealthVaultNamespace = buildStudentHealthVaultNamespace;
exports.mapPercentageToGrade = mapPercentageToGrade;
const crypto_1 = __importDefault(require("crypto"));
const decimal_js_1 = __importDefault(require("decimal.js"));
const prisma_1 = require("../../prisma");
const credential_vault_service_1 = require("../security/credential-vault.service");
/**
 * MASTERHRMS — 7B Education Vertical Engine (Phase 7 Wave 1, Plan 7.2)
 *
 * Consolidates WorkDo's Education add-ons (`School / Institute Management`,
 * `Exam`, `Scholarship`, `Library Management`) into a single HRMS-anchored
 * multi-tenant Education ERP engine:
 *  1. Academic Structure & HRMS-Bound Faculty (`createClassRoom`, `registerFaculty`)
 *     — faculty records anchor directly to Master HRMS `employeeId` (zero shadow HR tables).
 *  2. 5-Step Admissions -> Enrolled Students, Cohort Promotion & Alumni Graduation
 *     (`submitAdmission`, `approveAndEnrollAdmission`, `promoteAcademicCohort`)
 *     — generates sequential `ADM-YYYY-XXXX` & `STU-YYYY-XXXX`, encrypts sensitive
 *       FERPA/GDPR student health notes via `CredentialVaultService.encryptJson`
 *       with tenant+admission AAD, and enforces class capacity caps (`HTTP 409 CLASS_CAPACITY_FULL`).
 *  3. Clash-Free Class & Teacher Timetable (`schedulePeriod`, `getTeacherWorkload`)
 *     — Mon–Sat (`dayOfWeek: 1..6`) interval overlap detection across teacher, room,
 *       AND class (`HTTP 409 TIMETABLE_CLASH` with `teacher_busy` / `room_busy` / `class_busy`)
 *       plus `Decimal.js` weekly instructional hours projection.
 *  4. Exams, Credit-Weighted 4.0-Scale GPA Report Cards & Scholarships/Tuition
 *     (`recordExamScore`, `generateReportCard`, `grantScholarship`, `calculateNetTuition`)
 *     — all math computed with `Decimal.js` (zero IEEE-754 float drift), net tuition clamped `>= 0.00`.
 *  5. Campus Library Circulation (`addLibraryBook`, `checkoutBook`, `returnBook`)
 *     — enforces copy availability (`HTTP 409 NO_COPIES_AVAILABLE`) and calculates
 *       `Decimal.js` overdue daily fines on late returns.
 */
exports.EDUCATION_VERTICAL_SETTING_GROUP = "vertical_education";
exports.EDUCATION_HEALTH_VAULT_PREFIX = "education_student_health";
const KEY_CLASSES = "edu_classes";
const KEY_FACULTY = "edu_faculty";
const KEY_ADMISSIONS = "edu_admissions";
const KEY_STUDENTS = "edu_students";
const KEY_ALUMNI = "edu_alumni";
const KEY_TIMETABLE = "edu_timetable";
const KEY_EXAM_SCORES = "edu_exam_scores";
const KEY_SCHOLARSHIPS = "edu_scholarships";
const KEY_LIBRARY_BOOKS = "edu_library_books";
const KEY_LIBRARY_LOANS = "edu_library_loans";
const DAY_NAMES = {
    1: "Monday",
    2: "Tuesday",
    3: "Wednesday",
    4: "Thursday",
    5: "Friday",
    6: "Saturday",
};
const MS_PER_DAY = 24 * 60 * 60 * 1000;
function getDb() {
    return (prisma_1.rawPrisma || prisma_1.prisma);
}
function deepClone(value) {
    return JSON.parse(JSON.stringify(value));
}
function buildStudentHealthVaultNamespace(admissionNumber) {
    return `${exports.EDUCATION_HEALTH_VAULT_PREFIX}:${admissionNumber.trim()}`;
}
class EducationVerticalError extends Error {
    code;
    statusCode;
    details;
    constructor(code, message, statusCode = 400, details) {
        super(message);
        this.name = "EducationVerticalError";
        this.code = code;
        this.statusCode = statusCode;
        this.details = details;
        Object.setPrototypeOf(this, EducationVerticalError.prototype);
    }
}
exports.EducationVerticalError = EducationVerticalError;
// ─── Prisma Setting Persistence Store ────────────────────────────────────────
class PrismaEducationStore {
    async readSetting(tenantId, key, fallback) {
        const db = getDb();
        if (!db?.setting?.findFirst)
            return deepClone(fallback);
        const row = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.EDUCATION_VERTICAL_SETTING_GROUP,
                key,
            },
        });
        if (!row?.valueJson || typeof row.valueJson !== "object") {
            return deepClone(fallback);
        }
        const payload = row.valueJson;
        if (payload.data !== undefined) {
            return deepClone(payload.data);
        }
        return deepClone(fallback);
    }
    async writeSetting(tenantId, key, data, actorId) {
        const db = getDb();
        if (!db?.setting)
            return;
        const valueJson = {
            schemaVersion: 1,
            updatedAt: new Date().toISOString(),
            data: deepClone(data),
        };
        if (typeof db.setting.upsert === "function") {
            await db.setting.upsert({
                where: {
                    scope_scopeId_key: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        key,
                    },
                },
                create: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: exports.EDUCATION_VERTICAL_SETTING_GROUP,
                    key,
                    valueType: "json",
                    valueJson: valueJson,
                    isSecret: false,
                    updatedBy: actorId || null,
                },
                update: {
                    group: exports.EDUCATION_VERTICAL_SETTING_GROUP,
                    valueJson: valueJson,
                    updatedBy: actorId || null,
                },
            });
            return;
        }
        const existing = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.EDUCATION_VERTICAL_SETTING_GROUP,
                key,
            },
        });
        if (existing) {
            await db.setting.update({
                where: { id: existing.id },
                data: {
                    valueJson: valueJson,
                    updatedBy: actorId || null,
                    version: { increment: 1 },
                },
            });
        }
        else {
            await db.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: exports.EDUCATION_VERTICAL_SETTING_GROUP,
                    key,
                    valueType: "json",
                    valueJson: valueJson,
                    isSecret: false,
                    updatedBy: actorId || null,
                },
            });
        }
    }
    loadClasses(tenantId) {
        return this.readSetting(tenantId, KEY_CLASSES, []);
    }
    saveClasses(tenantId, rows, actorId) {
        return this.writeSetting(tenantId, KEY_CLASSES, rows, actorId);
    }
    loadFaculty(tenantId) {
        return this.readSetting(tenantId, KEY_FACULTY, []);
    }
    saveFaculty(tenantId, rows, actorId) {
        return this.writeSetting(tenantId, KEY_FACULTY, rows, actorId);
    }
    loadAdmissions(tenantId) {
        return this.readSetting(tenantId, KEY_ADMISSIONS, []);
    }
    saveAdmissions(tenantId, rows, actorId) {
        return this.writeSetting(tenantId, KEY_ADMISSIONS, rows, actorId);
    }
    loadStudents(tenantId) {
        return this.readSetting(tenantId, KEY_STUDENTS, []);
    }
    saveStudents(tenantId, rows, actorId) {
        return this.writeSetting(tenantId, KEY_STUDENTS, rows, actorId);
    }
    loadAlumni(tenantId) {
        return this.readSetting(tenantId, KEY_ALUMNI, []);
    }
    saveAlumni(tenantId, rows, actorId) {
        return this.writeSetting(tenantId, KEY_ALUMNI, rows, actorId);
    }
    loadTimetable(tenantId) {
        return this.readSetting(tenantId, KEY_TIMETABLE, []);
    }
    saveTimetable(tenantId, rows, actorId) {
        return this.writeSetting(tenantId, KEY_TIMETABLE, rows, actorId);
    }
    loadExamScores(tenantId) {
        return this.readSetting(tenantId, KEY_EXAM_SCORES, []);
    }
    saveExamScores(tenantId, rows, actorId) {
        return this.writeSetting(tenantId, KEY_EXAM_SCORES, rows, actorId);
    }
    loadScholarships(tenantId) {
        return this.readSetting(tenantId, KEY_SCHOLARSHIPS, []);
    }
    saveScholarships(tenantId, rows, actorId) {
        return this.writeSetting(tenantId, KEY_SCHOLARSHIPS, rows, actorId);
    }
    loadLibraryBooks(tenantId) {
        return this.readSetting(tenantId, KEY_LIBRARY_BOOKS, []);
    }
    saveLibraryBooks(tenantId, rows, actorId) {
        return this.writeSetting(tenantId, KEY_LIBRARY_BOOKS, rows, actorId);
    }
    loadLibraryLoans(tenantId) {
        return this.readSetting(tenantId, KEY_LIBRARY_LOANS, []);
    }
    saveLibraryLoans(tenantId, rows, actorId) {
        return this.writeSetting(tenantId, KEY_LIBRARY_LOANS, rows, actorId);
    }
}
exports.PrismaEducationStore = PrismaEducationStore;
// ─── Injectable In-Memory Store (Deterministic DB-Free Testing) ──────────────
class InMemoryEducationStore {
    classesByTenant = new Map();
    facultyByTenant = new Map();
    admissionsByTenant = new Map();
    studentsByTenant = new Map();
    alumniByTenant = new Map();
    timetableByTenant = new Map();
    examScoresByTenant = new Map();
    scholarshipsByTenant = new Map();
    libraryBooksByTenant = new Map();
    libraryLoansByTenant = new Map();
    async loadClasses(tenantId) {
        return deepClone(this.classesByTenant.get(tenantId) || []);
    }
    async saveClasses(tenantId, rows) {
        this.classesByTenant.set(tenantId, deepClone(rows));
    }
    async loadFaculty(tenantId) {
        return deepClone(this.facultyByTenant.get(tenantId) || []);
    }
    async saveFaculty(tenantId, rows) {
        this.facultyByTenant.set(tenantId, deepClone(rows));
    }
    async loadAdmissions(tenantId) {
        return deepClone(this.admissionsByTenant.get(tenantId) || []);
    }
    async saveAdmissions(tenantId, rows) {
        this.admissionsByTenant.set(tenantId, deepClone(rows));
    }
    async loadStudents(tenantId) {
        return deepClone(this.studentsByTenant.get(tenantId) || []);
    }
    async saveStudents(tenantId, rows) {
        this.studentsByTenant.set(tenantId, deepClone(rows));
    }
    async loadAlumni(tenantId) {
        return deepClone(this.alumniByTenant.get(tenantId) || []);
    }
    async saveAlumni(tenantId, rows) {
        this.alumniByTenant.set(tenantId, deepClone(rows));
    }
    async loadTimetable(tenantId) {
        return deepClone(this.timetableByTenant.get(tenantId) || []);
    }
    async saveTimetable(tenantId, rows) {
        this.timetableByTenant.set(tenantId, deepClone(rows));
    }
    async loadExamScores(tenantId) {
        return deepClone(this.examScoresByTenant.get(tenantId) || []);
    }
    async saveExamScores(tenantId, rows) {
        this.examScoresByTenant.set(tenantId, deepClone(rows));
    }
    async loadScholarships(tenantId) {
        return deepClone(this.scholarshipsByTenant.get(tenantId) || []);
    }
    async saveScholarships(tenantId, rows) {
        this.scholarshipsByTenant.set(tenantId, deepClone(rows));
    }
    async loadLibraryBooks(tenantId) {
        return deepClone(this.libraryBooksByTenant.get(tenantId) || []);
    }
    async saveLibraryBooks(tenantId, rows) {
        this.libraryBooksByTenant.set(tenantId, deepClone(rows));
    }
    async loadLibraryLoans(tenantId) {
        return deepClone(this.libraryLoansByTenant.get(tenantId) || []);
    }
    async saveLibraryLoans(tenantId, rows) {
        this.libraryLoansByTenant.set(tenantId, deepClone(rows));
    }
    getRawSnapshot() {
        return {
            classes: Object.fromEntries(this.classesByTenant.entries()),
            faculty: Object.fromEntries(this.facultyByTenant.entries()),
            admissions: Object.fromEntries(this.admissionsByTenant.entries()),
            students: Object.fromEntries(this.studentsByTenant.entries()),
            alumni: Object.fromEntries(this.alumniByTenant.entries()),
            timetable: Object.fromEntries(this.timetableByTenant.entries()),
            examScores: Object.fromEntries(this.examScoresByTenant.entries()),
            scholarships: Object.fromEntries(this.scholarshipsByTenant.entries()),
            libraryBooks: Object.fromEntries(this.libraryBooksByTenant.entries()),
            libraryLoans: Object.fromEntries(this.libraryLoansByTenant.entries()),
        };
    }
}
exports.InMemoryEducationStore = InMemoryEducationStore;
// ─── Validation, Calculation & Sanitization Helpers ──────────────────────────
function validateTenantId(tenantId) {
    if (typeof tenantId !== "string") {
        throw new EducationVerticalError("INVALID_TENANT", "tenantId must be a non-empty string.", 400);
    }
    const clean = tenantId.trim();
    if (!clean || clean === "default" || clean.includes(":") || clean.includes("\0")) {
        throw new EducationVerticalError("INVALID_TENANT", "Valid isolated tenantId is required and cannot contain ':' or null bytes.", 400);
    }
    return clean;
}
function requireNonEmptyString(value, fieldName, code = "INVALID_INPUT") {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new EducationVerticalError(code, `${fieldName} must be a non-empty string.`, 400);
    }
    return value.trim();
}
function parseFiniteDecimal(value, fieldName, code = "INVALID_INPUT") {
    if (value === null || value === undefined || value === "") {
        throw new EducationVerticalError(code, `${fieldName} must be a valid number.`, 400);
    }
    if (typeof value === "boolean") {
        throw new EducationVerticalError(code, `${fieldName} must be a valid number.`, 400);
    }
    try {
        const d = new decimal_js_1.default(value);
        if (!d.isFinite()) {
            throw new EducationVerticalError(code, `${fieldName} must be a finite number.`, 400);
        }
        return d;
    }
    catch (err) {
        if (err instanceof EducationVerticalError)
            throw err;
        throw new EducationVerticalError(code, `${fieldName} must be a valid number.`, 400);
    }
}
function parseTimeToMinutes(value, fieldName) {
    if (typeof value !== "string") {
        throw new EducationVerticalError("INVALID_TIME_FORMAT", `${fieldName} must be a string in 24-hour HH:mm format.`, 400);
    }
    const trimmed = value.trim();
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(trimmed);
    if (!match) {
        throw new EducationVerticalError("INVALID_TIME_FORMAT", `${fieldName} ('${trimmed}') must match 24-hour HH:mm format (00:00 to 23:59).`, 400);
    }
    const hours = Number(match[1]);
    const mins = Number(match[2]);
    return {
        normalized: `${match[1]}:${match[2]}`,
        minutes: hours * 60 + mins,
    };
}
function parseIsoDateMs(value, fieldName, code) {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new EducationVerticalError(code, `${fieldName} must be a valid ISO date string.`, 400);
    }
    const trimmed = value.trim();
    const parsed = new Date(trimmed);
    const ms = parsed.getTime();
    if (!Number.isFinite(ms)) {
        throw new EducationVerticalError(code, `${fieldName} ('${trimmed}') is not a valid date.`, 400);
    }
    return { iso: parsed.toISOString(), ms };
}
function nextSequentialCode(prefix, existingCodes, year) {
    const token = `${prefix}-${year}-`;
    let maxSeq = 0;
    for (const code of existingCodes) {
        if (code.startsWith(token)) {
            const tail = Number.parseInt(code.slice(token.length), 10);
            if (Number.isFinite(tail) && tail > maxSeq) {
                maxSeq = tail;
            }
        }
    }
    return `${token}${String(maxSeq + 1).padStart(4, "0")}`;
}
function mapPercentageToGrade(percentage) {
    if (percentage.gte(97))
        return { letterGrade: "A+", gradePoints: new decimal_js_1.default("4.0") };
    if (percentage.gte(93))
        return { letterGrade: "A", gradePoints: new decimal_js_1.default("4.0") };
    if (percentage.gte(90))
        return { letterGrade: "A-", gradePoints: new decimal_js_1.default("3.7") };
    if (percentage.gte(87))
        return { letterGrade: "B+", gradePoints: new decimal_js_1.default("3.3") };
    if (percentage.gte(83))
        return { letterGrade: "B", gradePoints: new decimal_js_1.default("3.0") };
    if (percentage.gte(80))
        return { letterGrade: "B-", gradePoints: new decimal_js_1.default("2.7") };
    if (percentage.gte(77))
        return { letterGrade: "C+", gradePoints: new decimal_js_1.default("2.3") };
    if (percentage.gte(73))
        return { letterGrade: "C", gradePoints: new decimal_js_1.default("2.0") };
    if (percentage.gte(70))
        return { letterGrade: "C-", gradePoints: new decimal_js_1.default("1.7") };
    if (percentage.gte(67))
        return { letterGrade: "D+", gradePoints: new decimal_js_1.default("1.3") };
    if (percentage.gte(60))
        return { letterGrade: "D", gradePoints: new decimal_js_1.default("1.0") };
    return { letterGrade: "F", gradePoints: new decimal_js_1.default("0.0") };
}
function determineAcademicStanding(gpa) {
    if (gpa.gte("3.50"))
        return "Honors";
    if (gpa.gte("2.00"))
        return "Pass";
    return "Probation";
}
function toSafeAdmission(record) {
    const { encryptedHealthNotesEnvelope: _ignored, ...rest } = record;
    return {
        ...rest,
        healthNotesMasked: record.hasHealthNotes ? "[ENCRYPTED_FERPA_RECORD]" : null,
    };
}
function toSafeStudent(record) {
    const { encryptedHealthNotesEnvelope: _ignored, ...rest } = record;
    return {
        ...rest,
        healthNotesMasked: record.hasHealthNotes ? "[ENCRYPTED_FERPA_RECORD]" : null,
    };
}
function syncClassCapacityCounts(classes, students) {
    const activeCountByClass = new Map();
    for (const s of students) {
        if (s.status === "active") {
            activeCountByClass.set(s.classId, (activeCountByClass.get(s.classId) || 0) + 1);
        }
    }
    return classes.map((c) => {
        const enrolledCount = activeCountByClass.get(c.id) || 0;
        return {
            ...c,
            enrolledCount,
            availableSeats: Math.max(0, c.capacity - enrolledCount),
        };
    });
}
// ─── EducationVerticalService ────────────────────────────────────────────────
class EducationVerticalService {
    static store = new PrismaEducationStore();
    static setStore(store) {
        EducationVerticalService.store = store;
    }
    static resetStore() {
        EducationVerticalService.store = new PrismaEducationStore();
    }
    // ── 1. Academic Structure & HRMS-Bound Faculty ────────────────────────────
    static async createClassRoom(tenantId, input, actorId) {
        const cleanTenant = validateTenantId(tenantId);
        const name = requireNonEmptyString(input?.name, "name");
        const gradeLevel = requireNonEmptyString(input?.gradeLevel, "gradeLevel");
        const section = requireNonEmptyString(input?.section, "section");
        const roomNumber = requireNonEmptyString(input?.roomNumber, "roomNumber");
        const capacityNum = Number(input?.capacity);
        if (!Number.isInteger(capacityNum) || capacityNum < 1) {
            throw new EducationVerticalError("INVALID_INPUT", "capacity must be a positive integer (>= 1).", 400);
        }
        const now = new Date().toISOString();
        const currentYear = new Date().getUTCFullYear();
        const academicYear = typeof input?.academicYear === "string" && input.academicYear.trim().length > 0
            ? input.academicYear.trim()
            : `${currentYear}-${currentYear + 1}`;
        const classes = await EducationVerticalService.store.loadClasses(cleanTenant);
        const record = {
            id: `cls_${crypto_1.default.randomBytes(6).toString("hex")}`,
            tenantId: cleanTenant,
            name,
            gradeLevel,
            section,
            roomNumber,
            capacity: capacityNum,
            enrolledCount: 0,
            availableSeats: capacityNum,
            homeroomEmployeeId: typeof input?.homeroomEmployeeId === "string" && input.homeroomEmployeeId.trim().length > 0
                ? input.homeroomEmployeeId.trim()
                : null,
            branchName: typeof input?.branchName === "string" && input.branchName.trim().length > 0
                ? input.branchName.trim()
                : null,
            academicYear,
            createdAt: now,
            updatedAt: now,
        };
        classes.push(record);
        await EducationVerticalService.store.saveClasses(cleanTenant, classes, actorId);
        return record;
    }
    static async listClassRooms(tenantId) {
        const cleanTenant = validateTenantId(tenantId);
        const [classes, students] = await Promise.all([
            EducationVerticalService.store.loadClasses(cleanTenant),
            EducationVerticalService.store.loadStudents(cleanTenant),
        ]);
        return syncClassCapacityCounts(classes, students);
    }
    static async registerFaculty(tenantId, input, actorId) {
        const cleanTenant = validateTenantId(tenantId);
        const employeeId = requireNonEmptyString(input?.employeeId, "employeeId");
        const name = requireNonEmptyString(input?.name, "name");
        const department = requireNonEmptyString(input?.department, "department");
        if (!Array.isArray(input?.subjects) || input.subjects.length === 0) {
            throw new EducationVerticalError("INVALID_INPUT", "subjects must be a non-empty array of subject names.", 400);
        }
        const subjects = Array.from(new Set(input.subjects
            .map((s) => (typeof s === "string" ? s.trim() : ""))
            .filter((s) => s.length > 0)));
        if (subjects.length === 0) {
            throw new EducationVerticalError("INVALID_INPUT", "subjects must contain at least one non-empty subject name.", 400);
        }
        const facultyList = await EducationVerticalService.store.loadFaculty(cleanTenant);
        if (facultyList.some((f) => f.employeeId === employeeId)) {
            throw new EducationVerticalError("FACULTY_ALREADY_REGISTERED", `HRMS employee '${employeeId}' is already registered as faculty in this workspace.`, 409, { employeeId });
        }
        const now = new Date().toISOString();
        const record = {
            id: `fac_${crypto_1.default.randomBytes(6).toString("hex")}`,
            tenantId: cleanTenant,
            employeeId,
            name,
            department,
            subjects,
            designation: typeof input?.designation === "string" && input.designation.trim().length > 0
                ? input.designation.trim()
                : null,
            branchName: typeof input?.branchName === "string" && input.branchName.trim().length > 0
                ? input.branchName.trim()
                : null,
            createdAt: now,
            updatedAt: now,
        };
        facultyList.push(record);
        await EducationVerticalService.store.saveFaculty(cleanTenant, facultyList, actorId);
        return record;
    }
    static async listFaculty(tenantId) {
        const cleanTenant = validateTenantId(tenantId);
        return EducationVerticalService.store.loadFaculty(cleanTenant);
    }
    // ── 2. Admissions -> Enrolled Students, Cohort Promotion & Alumni ────────
    static async submitAdmission(tenantId, input, actorId) {
        const cleanTenant = validateTenantId(tenantId);
        const studentName = requireNonEmptyString(input?.studentName, "studentName");
        const guardianName = requireNonEmptyString(input?.guardianName, "guardianName");
        const guardianEmail = requireNonEmptyString(input?.guardianEmail, "guardianEmail");
        const targetClassId = requireNonEmptyString(input?.targetClassId, "targetClassId");
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardianEmail)) {
            throw new EducationVerticalError("INVALID_INPUT", "guardianEmail must be a valid email address.", 400);
        }
        const [classes, admissions] = await Promise.all([
            EducationVerticalService.store.loadClasses(cleanTenant),
            EducationVerticalService.store.loadAdmissions(cleanTenant),
        ]);
        const targetClass = classes.find((c) => c.id === targetClassId);
        if (!targetClass) {
            throw new EducationVerticalError("CLASS_NOT_FOUND", `Target class '${targetClassId}' was not found in this workspace.`, 404, { targetClassId });
        }
        const nowDate = new Date();
        const now = nowDate.toISOString();
        const admissionNumber = nextSequentialCode("ADM", admissions.map((a) => a.admissionNumber), nowDate.getUTCFullYear());
        // FERPA/GDPR protection: encrypt optional health notes & blood group via CredentialVaultService
        const hasNotesText = typeof input?.healthNotes === "string"
            ? input.healthNotes.trim().length > 0
            : input?.healthNotes !== null &&
                input?.healthNotes !== undefined &&
                typeof input.healthNotes === "object" &&
                Object.keys(input.healthNotes).length > 0;
        const cleanBloodGroup = typeof input?.bloodGroup === "string" && input.bloodGroup.trim().length > 0
            ? input.bloodGroup.trim()
            : null;
        let encryptedHealthNotesEnvelope = null;
        if (hasNotesText || cleanBloodGroup) {
            const vaultPayload = {
                notes: typeof input?.healthNotes === "string"
                    ? input.healthNotes.trim()
                    : input?.healthNotes ?? null,
                bloodGroup: cleanBloodGroup,
                recordedAt: now,
            };
            encryptedHealthNotesEnvelope = credential_vault_service_1.CredentialVaultService.encryptJson(cleanTenant, buildStudentHealthVaultNamespace(admissionNumber), vaultPayload);
        }
        const documents = Array.isArray(input?.documents)
            ? input.documents.filter((d) => typeof d === "string" && d.trim().length > 0)
            : [];
        const record = {
            id: `adm_${crypto_1.default.randomBytes(6).toString("hex")}`,
            tenantId: cleanTenant,
            admissionNumber,
            studentName,
            guardianName,
            guardianEmail,
            targetClassId: targetClass.id,
            targetClassName: targetClass.name,
            branchName: typeof input?.branchName === "string" && input.branchName.trim().length > 0
                ? input.branchName.trim()
                : targetClass.branchName,
            dateOfBirth: typeof input?.dateOfBirth === "string" && input.dateOfBirth.trim().length > 0
                ? input.dateOfBirth.trim()
                : null,
            documents,
            encryptedHealthNotesEnvelope,
            hasHealthNotes: encryptedHealthNotesEnvelope !== null,
            status: "pending",
            enrolledStudentId: null,
            studentNumber: null,
            submittedAt: now,
            approvedAt: null,
            updatedAt: now,
        };
        admissions.push(record);
        await EducationVerticalService.store.saveAdmissions(cleanTenant, admissions, actorId);
        return toSafeAdmission(record);
    }
    static async listAdmissions(tenantId, filters) {
        const cleanTenant = validateTenantId(tenantId);
        const admissions = await EducationVerticalService.store.loadAdmissions(cleanTenant);
        return admissions
            .filter((a) => {
            if (filters?.status && a.status !== filters.status.trim().toLowerCase()) {
                return false;
            }
            if (filters?.branchName &&
                (a.branchName || "").toLowerCase() !== filters.branchName.trim().toLowerCase()) {
                return false;
            }
            return true;
        })
            .map(toSafeAdmission);
    }
    static async approveAndEnrollAdmission(tenantId, admissionId, actorId) {
        const cleanTenant = validateTenantId(tenantId);
        const cleanAdmissionId = requireNonEmptyString(admissionId, "admissionId");
        const [classes, admissions, students] = await Promise.all([
            EducationVerticalService.store.loadClasses(cleanTenant),
            EducationVerticalService.store.loadAdmissions(cleanTenant),
            EducationVerticalService.store.loadStudents(cleanTenant),
        ]);
        const admissionIdx = admissions.findIndex((a) => a.id === cleanAdmissionId);
        if (admissionIdx === -1) {
            throw new EducationVerticalError("ADMISSION_NOT_FOUND", `Admission '${cleanAdmissionId}' was not found in this workspace.`, 404, { admissionId: cleanAdmissionId });
        }
        const admission = admissions[admissionIdx];
        if (admission.status === "approved") {
            throw new EducationVerticalError("ADMISSION_ALREADY_APPROVED", `Admission '${admission.admissionNumber}' has already been approved and enrolled.`, 409, { admissionId: admission.id, studentId: admission.enrolledStudentId });
        }
        if (admission.status === "rejected") {
            throw new EducationVerticalError("ADMISSION_ALREADY_REJECTED", `Admission '${admission.admissionNumber}' was rejected and cannot be enrolled.`, 409, { admissionId: admission.id });
        }
        const classIdx = classes.findIndex((c) => c.id === admission.targetClassId);
        if (classIdx === -1) {
            throw new EducationVerticalError("CLASS_NOT_FOUND", `Target class '${admission.targetClassId}' was not found in this workspace.`, 404, { targetClassId: admission.targetClassId });
        }
        const targetClass = classes[classIdx];
        const currentEnrolledCount = students.filter((s) => s.classId === targetClass.id && s.status === "active").length;
        if (currentEnrolledCount >= targetClass.capacity) {
            throw new EducationVerticalError("CLASS_CAPACITY_FULL", `Class '${targetClass.name}' has reached its maximum capacity (${currentEnrolledCount}/${targetClass.capacity}).`, 409, {
                classId: targetClass.id,
                className: targetClass.name,
                capacity: targetClass.capacity,
                enrolledCount: currentEnrolledCount,
            });
        }
        const nowDate = new Date();
        const now = nowDate.toISOString();
        const studentNumber = nextSequentialCode("STU", students.map((s) => s.studentNumber), nowDate.getUTCFullYear());
        const newStudent = {
            id: `stu_${crypto_1.default.randomBytes(6).toString("hex")}`,
            tenantId: cleanTenant,
            studentNumber,
            admissionId: admission.id,
            admissionNumber: admission.admissionNumber,
            studentName: admission.studentName,
            guardianName: admission.guardianName,
            guardianEmail: admission.guardianEmail,
            classId: targetClass.id,
            className: targetClass.name,
            gradeLevel: targetClass.gradeLevel,
            section: targetClass.section,
            branchName: admission.branchName,
            dateOfBirth: admission.dateOfBirth,
            encryptedHealthNotesEnvelope: admission.encryptedHealthNotesEnvelope,
            hasHealthNotes: admission.hasHealthNotes,
            status: "active",
            promotionHistory: [],
            enrolledAt: now,
            graduatedAt: null,
            updatedAt: now,
        };
        const updatedAdmission = {
            ...admission,
            status: "approved",
            enrolledStudentId: newStudent.id,
            studentNumber,
            approvedAt: now,
            updatedAt: now,
        };
        const nextEnrolled = currentEnrolledCount + 1;
        const updatedClass = {
            ...targetClass,
            enrolledCount: nextEnrolled,
            availableSeats: Math.max(0, targetClass.capacity - nextEnrolled),
            updatedAt: now,
        };
        admissions[admissionIdx] = updatedAdmission;
        classes[classIdx] = updatedClass;
        students.push(newStudent);
        await Promise.all([
            EducationVerticalService.store.saveAdmissions(cleanTenant, admissions, actorId),
            EducationVerticalService.store.saveStudents(cleanTenant, students, actorId),
            EducationVerticalService.store.saveClasses(cleanTenant, classes, actorId),
        ]);
        return {
            admission: toSafeAdmission(updatedAdmission),
            student: toSafeStudent(newStudent),
            classRoom: updatedClass,
        };
    }
    static async listStudents(tenantId, filters) {
        const cleanTenant = validateTenantId(tenantId);
        const students = await EducationVerticalService.store.loadStudents(cleanTenant);
        return students
            .filter((s) => {
            if (filters?.classId && s.classId !== filters.classId.trim()) {
                return false;
            }
            if (filters?.status && s.status !== filters.status.trim().toLowerCase()) {
                return false;
            }
            return true;
        })
            .map(toSafeStudent);
    }
    static async getStudentHealthNotes(tenantId, studentId) {
        const cleanTenant = validateTenantId(tenantId);
        const cleanStudentId = requireNonEmptyString(studentId, "studentId");
        const students = await EducationVerticalService.store.loadStudents(cleanTenant);
        const student = students.find((s) => s.id === cleanStudentId);
        if (!student) {
            throw new EducationVerticalError("STUDENT_NOT_FOUND", `Student '${cleanStudentId}' was not found in this workspace.`, 404, { studentId: cleanStudentId });
        }
        if (!student.encryptedHealthNotesEnvelope) {
            throw new EducationVerticalError("HEALTH_NOTES_NOT_FOUND", `Student '${student.studentNumber}' has no encrypted health notes on file.`, 404, { studentId: student.id });
        }
        const decrypted = credential_vault_service_1.CredentialVaultService.decryptJson(cleanTenant, buildStudentHealthVaultNamespace(student.admissionNumber), student.encryptedHealthNotesEnvelope);
        return {
            studentId: student.id,
            studentNumber: student.studentNumber,
            admissionNumber: student.admissionNumber,
            healthNotes: decrypted.notes ?? null,
            bloodGroup: decrypted.bloodGroup ?? null,
            decryptedAt: new Date().toISOString(),
        };
    }
    static async promoteAcademicCohort(tenantId, input, actorId) {
        const cleanTenant = validateTenantId(tenantId);
        const fromClassId = requireNonEmptyString(input?.fromClassId, "fromClassId");
        const graduateToAlumni = Boolean(input?.graduateToAlumni);
        const toClassId = typeof input?.toClassId === "string" && input.toClassId.trim().length > 0
            ? input.toClassId.trim()
            : null;
        if (!graduateToAlumni && !toClassId) {
            throw new EducationVerticalError("INVALID_PROMOTION_TARGET", "Either 'toClassId' or 'graduateToAlumni: true' must be specified.", 400);
        }
        if (!graduateToAlumni && toClassId === fromClassId) {
            throw new EducationVerticalError("INVALID_PROMOTION_TARGET", "Cannot promote a cohort into the same source class.", 400);
        }
        const [classes, students, alumni] = await Promise.all([
            EducationVerticalService.store.loadClasses(cleanTenant),
            EducationVerticalService.store.loadStudents(cleanTenant),
            EducationVerticalService.store.loadAlumni(cleanTenant),
        ]);
        const fromClass = classes.find((c) => c.id === fromClassId);
        if (!fromClass) {
            throw new EducationVerticalError("CLASS_NOT_FOUND", `Source class '${fromClassId}' was not found in this workspace.`, 404, { fromClassId });
        }
        const filterIds = Array.isArray(input?.studentIds)
            ? new Set(input.studentIds.map((id) => String(id).trim()).filter(Boolean))
            : null;
        const cohortIndices = [];
        students.forEach((student, idx) => {
            if (student.classId === fromClass.id && student.status === "active") {
                if (!filterIds || filterIds.has(student.id)) {
                    cohortIndices.push(idx);
                }
            }
        });
        const nowDate = new Date();
        const now = nowDate.toISOString();
        if (graduateToAlumni) {
            const graduationYear = typeof input?.graduationYear === "number" &&
                Number.isInteger(input.graduationYear) &&
                input.graduationYear >= 1900 &&
                input.graduationYear <= 2100
                ? input.graduationYear
                : nowDate.getUTCFullYear();
            const updatedSafeStudents = [];
            const createdAlumni = [];
            for (const idx of cohortIndices) {
                const s = students[idx];
                const historyEntry = {
                    fromClassId: fromClass.id,
                    fromClassName: fromClass.name,
                    toClassId: null,
                    toClassName: "Alumni Registry",
                    mode: "graduate",
                    promotedAt: now,
                };
                const graduatedStudent = {
                    ...s,
                    status: "graduate",
                    graduatedAt: now,
                    updatedAt: now,
                    promotionHistory: [...s.promotionHistory, historyEntry],
                };
                students[idx] = graduatedStudent;
                updatedSafeStudents.push(toSafeStudent(graduatedStudent));
                const alumniEntry = {
                    id: `alu_${crypto_1.default.randomBytes(6).toString("hex")}`,
                    tenantId: cleanTenant,
                    studentId: graduatedStudent.id,
                    studentNumber: graduatedStudent.studentNumber,
                    studentName: graduatedStudent.studentName,
                    guardianEmail: graduatedStudent.guardianEmail,
                    graduatedFromClassId: fromClass.id,
                    graduatedFromClassName: fromClass.name,
                    gradeLevel: fromClass.gradeLevel,
                    graduationYear,
                    graduatedAt: now,
                };
                alumni.push(alumniEntry);
                createdAlumni.push(alumniEntry);
            }
            const syncedClasses = syncClassCapacityCounts(classes, students);
            await Promise.all([
                EducationVerticalService.store.saveStudents(cleanTenant, students, actorId),
                EducationVerticalService.store.saveAlumni(cleanTenant, alumni, actorId),
                EducationVerticalService.store.saveClasses(cleanTenant, syncedClasses, actorId),
            ]);
            return {
                mode: "graduate",
                fromClassId: fromClass.id,
                toClassId: null,
                promotedCount: updatedSafeStudents.length,
                graduatedCount: createdAlumni.length,
                students: updatedSafeStudents,
                alumni: createdAlumni,
            };
        }
        const toClass = classes.find((c) => c.id === toClassId);
        if (!toClass) {
            throw new EducationVerticalError("CLASS_NOT_FOUND", `Target class '${toClassId}' was not found in this workspace.`, 404, { toClassId });
        }
        const targetActiveCount = students.filter((s) => s.classId === toClass.id && s.status === "active").length;
        if (targetActiveCount + cohortIndices.length > toClass.capacity) {
            throw new EducationVerticalError("CLASS_CAPACITY_FULL", `Target class '${toClass.name}' cannot accept ${cohortIndices.length} promoted student(s): capacity is ${toClass.capacity} with ${targetActiveCount} already enrolled.`, 409, {
                classId: toClass.id,
                className: toClass.name,
                capacity: toClass.capacity,
                enrolledCount: targetActiveCount,
                incomingCount: cohortIndices.length,
                availableSeats: Math.max(0, toClass.capacity - targetActiveCount),
            });
        }
        const promotedStudents = [];
        for (const idx of cohortIndices) {
            const s = students[idx];
            const historyEntry = {
                fromClassId: fromClass.id,
                fromClassName: fromClass.name,
                toClassId: toClass.id,
                toClassName: toClass.name,
                mode: "promote",
                promotedAt: now,
            };
            const movedStudent = {
                ...s,
                classId: toClass.id,
                className: toClass.name,
                gradeLevel: toClass.gradeLevel,
                section: toClass.section,
                updatedAt: now,
                promotionHistory: [...s.promotionHistory, historyEntry],
            };
            students[idx] = movedStudent;
            promotedStudents.push(toSafeStudent(movedStudent));
        }
        const syncedClasses = syncClassCapacityCounts(classes, students);
        await Promise.all([
            EducationVerticalService.store.saveStudents(cleanTenant, students, actorId),
            EducationVerticalService.store.saveClasses(cleanTenant, syncedClasses, actorId),
        ]);
        return {
            mode: "promote",
            fromClassId: fromClass.id,
            toClassId: toClass.id,
            promotedCount: promotedStudents.length,
            graduatedCount: 0,
            students: promotedStudents,
            alumni: [],
        };
    }
    static async listAlumni(tenantId) {
        const cleanTenant = validateTenantId(tenantId);
        return EducationVerticalService.store.loadAlumni(cleanTenant);
    }
    // ── 3. Clash-Free Class & Teacher Timetable (Mon–Sat) ────────────────────
    static async schedulePeriod(tenantId, input, actorId) {
        const cleanTenant = validateTenantId(tenantId);
        const classId = requireNonEmptyString(input?.classId, "classId");
        const roomNumber = requireNonEmptyString(input?.roomNumber, "roomNumber");
        const teacherEmployeeId = requireNonEmptyString(input?.teacherEmployeeId, "teacherEmployeeId");
        const subjectName = requireNonEmptyString(input?.subjectName, "subjectName");
        const dayOfWeek = Number(input?.dayOfWeek);
        if (!Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 6) {
            throw new EducationVerticalError("INVALID_DAY_OF_WEEK", "dayOfWeek must be an integer between 1 (Monday) and 6 (Saturday).", 400);
        }
        const start = parseTimeToMinutes(input?.startTime, "startTime");
        const end = parseTimeToMinutes(input?.endTime, "endTime");
        if (end.minutes <= start.minutes) {
            throw new EducationVerticalError("INVALID_TIME_RANGE", `endTime ('${end.normalized}') must be strictly after startTime ('${start.normalized}').`, 400);
        }
        const [classes, faculty, periods] = await Promise.all([
            EducationVerticalService.store.loadClasses(cleanTenant),
            EducationVerticalService.store.loadFaculty(cleanTenant),
            EducationVerticalService.store.loadTimetable(cleanTenant),
        ]);
        const targetClass = classes.find((c) => c.id === classId);
        if (!targetClass) {
            throw new EducationVerticalError("CLASS_NOT_FOUND", `Class '${classId}' was not found in this workspace.`, 404, { classId });
        }
        const normalizedRoom = roomNumber.toLowerCase();
        for (const existing of periods) {
            if (existing.dayOfWeek !== dayOfWeek)
                continue;
            const overlaps = start.minutes < existing.endMinutes && existing.startMinutes < end.minutes;
            if (!overlaps)
                continue;
            const conflictReasons = [];
            if (existing.teacherEmployeeId === teacherEmployeeId) {
                conflictReasons.push("teacher_busy");
            }
            if (existing.roomNumber.trim().toLowerCase() === normalizedRoom) {
                conflictReasons.push("room_busy");
            }
            if (existing.classId === classId) {
                conflictReasons.push("class_busy");
            }
            if (conflictReasons.length > 0) {
                const primaryReason = conflictReasons[0];
                const reasonSummary = conflictReasons.join(", ");
                throw new EducationVerticalError("TIMETABLE_CLASH", `Timetable clash (${reasonSummary}) on ${DAY_NAMES[dayOfWeek]} between ${start.normalized}-${end.normalized} and existing period ${existing.startTime}-${existing.endTime} (${existing.subjectName}).`, 409, {
                    conflictReason: primaryReason,
                    conflictReasons,
                    conflictingPeriodId: existing.id,
                    dayOfWeek,
                    dayName: DAY_NAMES[dayOfWeek],
                    requestedSlot: `${start.normalized}-${end.normalized}`,
                    existingSlot: `${existing.startTime}-${existing.endTime}`,
                });
            }
        }
        const facultyMember = faculty.find((f) => f.employeeId === teacherEmployeeId) || null;
        const record = {
            id: `per_${crypto_1.default.randomBytes(6).toString("hex")}`,
            tenantId: cleanTenant,
            classId: targetClass.id,
            className: targetClass.name,
            roomNumber,
            teacherEmployeeId,
            teacherName: facultyMember?.name ?? null,
            subjectName,
            dayOfWeek,
            dayName: DAY_NAMES[dayOfWeek],
            startTime: start.normalized,
            endTime: end.normalized,
            startMinutes: start.minutes,
            endMinutes: end.minutes,
            durationMinutes: end.minutes - start.minutes,
            createdAt: new Date().toISOString(),
        };
        periods.push(record);
        await EducationVerticalService.store.saveTimetable(cleanTenant, periods, actorId);
        return record;
    }
    static async listTimetable(tenantId, filters) {
        const cleanTenant = validateTenantId(tenantId);
        const periods = await EducationVerticalService.store.loadTimetable(cleanTenant);
        return periods
            .filter((p) => {
            if (filters?.classId && p.classId !== filters.classId.trim())
                return false;
            if (filters?.teacherEmployeeId && p.teacherEmployeeId !== filters.teacherEmployeeId.trim()) {
                return false;
            }
            if (filters?.dayOfWeek !== undefined && p.dayOfWeek !== filters.dayOfWeek)
                return false;
            if (filters?.roomNumber &&
                p.roomNumber.trim().toLowerCase() !== filters.roomNumber.trim().toLowerCase()) {
                return false;
            }
            return true;
        })
            .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startMinutes - b.startMinutes);
    }
    static async getTeacherWorkload(tenantId, teacherEmployeeId) {
        const cleanTenant = validateTenantId(tenantId);
        const cleanTeacherId = requireNonEmptyString(teacherEmployeeId, "teacherEmployeeId");
        const [faculty, allPeriods] = await Promise.all([
            EducationVerticalService.store.loadFaculty(cleanTenant),
            EducationVerticalService.store.loadTimetable(cleanTenant),
        ]);
        const teacherPeriods = allPeriods
            .filter((p) => p.teacherEmployeeId === cleanTeacherId)
            .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startMinutes - b.startMinutes);
        const totalMinutes = teacherPeriods.reduce((acc, p) => acc + p.durationMinutes, 0);
        const totalHoursDec = new decimal_js_1.default(totalMinutes)
            .div(60)
            .toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const dailyBreakdown = [];
        for (let day = 1; day <= 6; day += 1) {
            const dayPeriods = teacherPeriods.filter((p) => p.dayOfWeek === day);
            if (dayPeriods.length > 0) {
                const dayMins = dayPeriods.reduce((acc, p) => acc + p.durationMinutes, 0);
                const dayHrs = new decimal_js_1.default(dayMins).div(60).toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
                dailyBreakdown.push({
                    dayOfWeek: day,
                    dayName: DAY_NAMES[day],
                    periodCount: dayPeriods.length,
                    minutes: dayMins,
                    hours: dayHrs.toNumber(),
                });
            }
        }
        const facultyMember = faculty.find((f) => f.employeeId === cleanTeacherId) || null;
        return {
            tenantId: cleanTenant,
            teacherEmployeeId: cleanTeacherId,
            teacherName: facultyMember?.name ?? null,
            department: facultyMember?.department ?? null,
            periodCount: teacherPeriods.length,
            totalMinutes,
            totalHours: totalHoursDec.toNumber(),
            totalHoursStr: totalHoursDec.toFixed(2),
            uniqueClassIds: Array.from(new Set(teacherPeriods.map((p) => p.classId))),
            uniqueSubjects: Array.from(new Set(teacherPeriods.map((p) => p.subjectName))),
            dailyBreakdown,
            periods: teacherPeriods,
        };
    }
    // ── 4. Exams, Credit-Weighted GPA Report Cards & Scholarships ────────────
    static async recordExamScore(tenantId, input, actorId) {
        const cleanTenant = validateTenantId(tenantId);
        const studentId = requireNonEmptyString(input?.studentId, "studentId");
        const termName = requireNonEmptyString(input?.termName, "termName");
        const subjectName = requireNonEmptyString(input?.subjectName, "subjectName");
        const scoreDec = parseFiniteDecimal(input?.score, "score", "INVALID_EXAM_SCORE");
        const maxScoreDec = parseFiniteDecimal(input?.maxScore, "maxScore", "INVALID_EXAM_SCORE");
        const creditHoursDec = parseFiniteDecimal(input?.creditHours, "creditHours", "INVALID_CREDIT_HOURS");
        if (maxScoreDec.lte(0)) {
            throw new EducationVerticalError("INVALID_EXAM_SCORE", "maxScore must be strictly greater than 0.", 400);
        }
        if (scoreDec.lt(0) || scoreDec.gt(maxScoreDec)) {
            throw new EducationVerticalError("INVALID_EXAM_SCORE", `score (${scoreDec.toString()}) must be between 0 and maxScore (${maxScoreDec.toString()}).`, 400);
        }
        if (creditHoursDec.lte(0)) {
            throw new EducationVerticalError("INVALID_CREDIT_HOURS", "creditHours must be strictly greater than 0.", 400);
        }
        const [students, scores] = await Promise.all([
            EducationVerticalService.store.loadStudents(cleanTenant),
            EducationVerticalService.store.loadExamScores(cleanTenant),
        ]);
        const student = students.find((s) => s.id === studentId);
        if (!student) {
            throw new EducationVerticalError("STUDENT_NOT_FOUND", `Student '${studentId}' was not found in this workspace.`, 404, { studentId });
        }
        const pctExact = scoreDec.div(maxScoreDec).mul(100);
        const pctRounded = pctExact.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const { letterGrade, gradePoints } = mapPercentageToGrade(pctExact);
        const now = new Date().toISOString();
        const existingIdx = scores.findIndex((s) => s.studentId === student.id &&
            s.termName.toLowerCase() === termName.toLowerCase() &&
            s.subjectName.toLowerCase() === subjectName.toLowerCase());
        const record = {
            id: existingIdx >= 0
                ? scores[existingIdx].id
                : `exm_${crypto_1.default.randomBytes(6).toString("hex")}`,
            tenantId: cleanTenant,
            studentId: student.id,
            studentNumber: student.studentNumber,
            termName,
            subjectName,
            score: scoreDec.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP).toNumber(),
            maxScore: maxScoreDec.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP).toNumber(),
            creditHours: creditHoursDec.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP).toNumber(),
            percentage: pctRounded.toNumber(),
            percentageStr: pctRounded.toFixed(2),
            letterGrade,
            gradePoints: gradePoints.toNumber(),
            recordedAt: existingIdx >= 0 ? scores[existingIdx].recordedAt : now,
            updatedAt: now,
        };
        if (existingIdx >= 0) {
            scores[existingIdx] = record;
        }
        else {
            scores.push(record);
        }
        await EducationVerticalService.store.saveExamScores(cleanTenant, scores, actorId);
        return record;
    }
    static async listExamScores(tenantId, filters) {
        const cleanTenant = validateTenantId(tenantId);
        const scores = await EducationVerticalService.store.loadExamScores(cleanTenant);
        return scores.filter((s) => {
            if (filters?.studentId && s.studentId !== filters.studentId.trim())
                return false;
            if (filters?.termName &&
                s.termName.toLowerCase() !== filters.termName.trim().toLowerCase()) {
                return false;
            }
            return true;
        });
    }
    static async generateReportCard(tenantId, studentId, termName) {
        const cleanTenant = validateTenantId(tenantId);
        const cleanStudentId = requireNonEmptyString(studentId, "studentId");
        const cleanTerm = requireNonEmptyString(termName, "termName");
        const [students, allScores] = await Promise.all([
            EducationVerticalService.store.loadStudents(cleanTenant),
            EducationVerticalService.store.loadExamScores(cleanTenant),
        ]);
        const student = students.find((s) => s.id === cleanStudentId);
        if (!student) {
            throw new EducationVerticalError("STUDENT_NOT_FOUND", `Student '${cleanStudentId}' was not found in this workspace.`, 404, { studentId: cleanStudentId });
        }
        const termScores = allScores.filter((s) => s.studentId === student.id && s.termName.toLowerCase() === cleanTerm.toLowerCase());
        if (termScores.length === 0) {
            throw new EducationVerticalError("NO_EXAM_SCORES_FOUND", `No exam scores recorded for student '${student.studentNumber}' in term '${cleanTerm}'.`, 404, { studentId: student.id, termName: cleanTerm });
        }
        let totalCredits = new decimal_js_1.default(0);
        let weightedPercentageNumerator = new decimal_js_1.default(0);
        let weightedGpaNumerator = new decimal_js_1.default(0);
        const subjects = termScores.map((entry) => {
            const scoreDec = new decimal_js_1.default(entry.score);
            const maxDec = new decimal_js_1.default(entry.maxScore);
            const creditsDec = new decimal_js_1.default(entry.creditHours);
            const exactPct = scoreDec.div(maxDec).mul(100);
            const roundedPct = exactPct.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
            const { letterGrade, gradePoints } = mapPercentageToGrade(exactPct);
            totalCredits = totalCredits.plus(creditsDec);
            weightedPercentageNumerator = weightedPercentageNumerator.plus(exactPct.mul(creditsDec));
            weightedGpaNumerator = weightedGpaNumerator.plus(gradePoints.mul(creditsDec));
            return {
                subjectName: entry.subjectName,
                score: entry.score,
                maxScore: entry.maxScore,
                creditHours: entry.creditHours,
                percentage: roundedPct.toNumber(),
                percentageStr: roundedPct.toFixed(2),
                letterGrade,
                gradePoints: gradePoints.toNumber(),
            };
        });
        const weightedPctExact = weightedPercentageNumerator.div(totalCredits);
        const weightedPctRounded = weightedPctExact.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const gpaRounded = weightedGpaNumerator
            .div(totalCredits)
            .toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const { letterGrade } = mapPercentageToGrade(weightedPctExact);
        const standing = determineAcademicStanding(gpaRounded);
        return {
            tenantId: cleanTenant,
            studentId: student.id,
            studentNumber: student.studentNumber,
            studentName: student.studentName,
            classId: student.classId,
            className: student.className,
            termName: termScores[0].termName,
            subjectCount: subjects.length,
            totalCredits: totalCredits.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP).toNumber(),
            weightedPercentage: weightedPctRounded.toNumber(),
            weightedPercentageStr: weightedPctRounded.toFixed(2),
            gpa: gpaRounded.toNumber(),
            gpaStr: gpaRounded.toFixed(2),
            gpaScale: 4.0,
            letterGrade,
            standing,
            subjects,
            generatedAt: new Date().toISOString(),
        };
    }
    static async grantScholarship(tenantId, input, actorId) {
        const cleanTenant = validateTenantId(tenantId);
        const studentId = requireNonEmptyString(input?.studentId, "studentId");
        const name = requireNonEmptyString(input?.name, "name");
        const academicYear = requireNonEmptyString(input?.academicYear, "academicYear");
        const rawWaiverType = typeof input?.waiverType === "string" ? input.waiverType.trim().toLowerCase() : "";
        if (rawWaiverType !== "percentage" && rawWaiverType !== "fixed") {
            throw new EducationVerticalError("INVALID_WAIVER_TYPE", "waiverType must be either 'percentage' or 'fixed'.", 400);
        }
        const waiverType = rawWaiverType;
        const waiverDec = parseFiniteDecimal(input?.waiverValue, "waiverValue", "INVALID_WAIVER_VALUE");
        if (waiverDec.lte(0)) {
            throw new EducationVerticalError("INVALID_WAIVER_VALUE", "waiverValue must be strictly greater than 0.", 400);
        }
        if (waiverType === "percentage" && waiverDec.gt(100)) {
            throw new EducationVerticalError("INVALID_WAIVER_VALUE", "Percentage scholarship waiverValue cannot exceed 100.", 400);
        }
        const [students, scholarships] = await Promise.all([
            EducationVerticalService.store.loadStudents(cleanTenant),
            EducationVerticalService.store.loadScholarships(cleanTenant),
        ]);
        const student = students.find((s) => s.id === studentId);
        if (!student) {
            throw new EducationVerticalError("STUDENT_NOT_FOUND", `Student '${studentId}' was not found in this workspace.`, 404, { studentId });
        }
        const roundedWaiver = waiverDec.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const record = {
            id: `sch_${crypto_1.default.randomBytes(6).toString("hex")}`,
            tenantId: cleanTenant,
            studentId: student.id,
            studentNumber: student.studentNumber,
            studentName: student.studentName,
            name,
            waiverType,
            waiverValue: roundedWaiver.toNumber(),
            waiverValueStr: roundedWaiver.toFixed(2),
            academicYear,
            status: "active",
            grantedAt: new Date().toISOString(),
        };
        scholarships.push(record);
        await EducationVerticalService.store.saveScholarships(cleanTenant, scholarships, actorId);
        return record;
    }
    static async listScholarships(tenantId, filters) {
        const cleanTenant = validateTenantId(tenantId);
        const scholarships = await EducationVerticalService.store.loadScholarships(cleanTenant);
        return scholarships.filter((s) => {
            if (filters?.studentId && s.studentId !== filters.studentId.trim())
                return false;
            if (filters?.academicYear &&
                s.academicYear.toLowerCase() !== filters.academicYear.trim().toLowerCase()) {
                return false;
            }
            return true;
        });
    }
    static async calculateNetTuition(tenantId, input) {
        const cleanTenant = validateTenantId(tenantId);
        const studentId = requireNonEmptyString(input?.studentId, "studentId");
        const grossDec = parseFiniteDecimal(input?.grossFee, "grossFee", "INVALID_GROSS_FEE");
        if (grossDec.lt(0)) {
            throw new EducationVerticalError("INVALID_GROSS_FEE", "grossFee must be greater than or equal to 0.", 400);
        }
        const siblingPctDec = input?.siblingDiscountPercent !== undefined &&
            input?.siblingDiscountPercent !== null &&
            input?.siblingDiscountPercent !== ""
            ? parseFiniteDecimal(input.siblingDiscountPercent, "siblingDiscountPercent", "INVALID_SIBLING_DISCOUNT")
            : new decimal_js_1.default(0);
        if (siblingPctDec.lt(0) || siblingPctDec.gt(100)) {
            throw new EducationVerticalError("INVALID_SIBLING_DISCOUNT", "siblingDiscountPercent must be between 0 and 100.", 400);
        }
        const academicYearFilter = typeof input?.academicYear === "string" && input.academicYear.trim().length > 0
            ? input.academicYear.trim()
            : null;
        const [students, scholarships] = await Promise.all([
            EducationVerticalService.store.loadStudents(cleanTenant),
            EducationVerticalService.store.loadScholarships(cleanTenant),
        ]);
        const student = students.find((s) => s.id === studentId);
        if (!student) {
            throw new EducationVerticalError("STUDENT_NOT_FOUND", `Student '${studentId}' was not found in this workspace.`, 404, { studentId });
        }
        const activeScholarships = scholarships.filter((s) => s.studentId === student.id &&
            s.status === "active" &&
            (!academicYearFilter || s.academicYear.toLowerCase() === academicYearFilter.toLowerCase()));
        let totalScholarshipWaiverDec = new decimal_js_1.default(0);
        const appliedScholarships = activeScholarships.map((sch) => {
            const amountDec = sch.waiverType === "percentage"
                ? grossDec.mul(sch.waiverValue).div(100).toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP)
                : new decimal_js_1.default(sch.waiverValue).toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
            totalScholarshipWaiverDec = totalScholarshipWaiverDec.plus(amountDec);
            return {
                scholarshipId: sch.id,
                name: sch.name,
                waiverType: sch.waiverType,
                waiverValue: sch.waiverValue,
                waiverAmount: amountDec.toNumber(),
                waiverAmountStr: amountDec.toFixed(2),
            };
        });
        const siblingDiscountDec = grossDec
            .mul(siblingPctDec)
            .div(100)
            .toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const totalDeductionsDec = totalScholarshipWaiverDec
            .plus(siblingDiscountDec)
            .toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const rawNetDec = grossDec.minus(totalDeductionsDec);
        const clampedToZero = rawNetDec.lt(0);
        const netTuitionDec = decimal_js_1.default.max(new decimal_js_1.default(0), rawNetDec).toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const grossRounded = grossDec.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const scholarshipRounded = totalScholarshipWaiverDec.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        return {
            tenantId: cleanTenant,
            studentId: student.id,
            studentNumber: student.studentNumber,
            studentName: student.studentName,
            academicYear: academicYearFilter,
            grossFee: grossRounded.toNumber(),
            grossFeeStr: grossRounded.toFixed(2),
            scholarshipWaiver: scholarshipRounded.toNumber(),
            scholarshipWaiverStr: scholarshipRounded.toFixed(2),
            siblingDiscountPercent: siblingPctDec.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP).toNumber(),
            siblingDiscount: siblingDiscountDec.toNumber(),
            siblingDiscountStr: siblingDiscountDec.toFixed(2),
            totalDeductions: totalDeductionsDec.toNumber(),
            totalDeductionsStr: totalDeductionsDec.toFixed(2),
            netTuition: netTuitionDec.toNumber(),
            netTuitionStr: netTuitionDec.toFixed(2),
            clampedToZero,
            appliedScholarships,
        };
    }
    // ── 5. Campus Library Circulation & Overdue Fines ────────────────────────
    static async addLibraryBook(tenantId, input, actorId) {
        const cleanTenant = validateTenantId(tenantId);
        const isbn = requireNonEmptyString(input?.isbn, "isbn");
        const title = requireNonEmptyString(input?.title, "title");
        const author = requireNonEmptyString(input?.author, "author");
        const totalCopies = Number(input?.totalCopies);
        if (!Number.isInteger(totalCopies) || totalCopies < 1) {
            throw new EducationVerticalError("INVALID_INPUT", "totalCopies must be a positive integer (>= 1).", 400);
        }
        const fineRateDec = parseFiniteDecimal(input?.dailyFineRate ?? 0, "dailyFineRate", "INVALID_INPUT");
        if (fineRateDec.lt(0)) {
            throw new EducationVerticalError("INVALID_INPUT", "dailyFineRate must be greater than or equal to 0.", 400);
        }
        const books = await EducationVerticalService.store.loadLibraryBooks(cleanTenant);
        if (books.some((b) => b.isbn.toLowerCase() === isbn.toLowerCase())) {
            throw new EducationVerticalError("DUPLICATE_ISBN", `A book with ISBN '${isbn}' already exists in this campus library.`, 409, { isbn });
        }
        const roundedFine = fineRateDec.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const now = new Date().toISOString();
        const record = {
            id: `bk_${crypto_1.default.randomBytes(6).toString("hex")}`,
            tenantId: cleanTenant,
            isbn,
            title,
            author,
            category: typeof input?.category === "string" && input.category.trim().length > 0
                ? input.category.trim()
                : null,
            totalCopies,
            availableCopies: totalCopies,
            dailyFineRate: roundedFine.toNumber(),
            dailyFineRateStr: roundedFine.toFixed(2),
            createdAt: now,
            updatedAt: now,
        };
        books.push(record);
        await EducationVerticalService.store.saveLibraryBooks(cleanTenant, books, actorId);
        return record;
    }
    static async listLibraryBooks(tenantId) {
        const cleanTenant = validateTenantId(tenantId);
        return EducationVerticalService.store.loadLibraryBooks(cleanTenant);
    }
    static async checkoutBook(tenantId, input, actorId) {
        const cleanTenant = validateTenantId(tenantId);
        const bookId = requireNonEmptyString(input?.bookId, "bookId");
        const borrowerId = requireNonEmptyString(input?.borrowerId, "borrowerId");
        const borrowerName = requireNonEmptyString(input?.borrowerName, "borrowerName");
        const due = parseIsoDateMs(input?.dueDate, "dueDate", "INVALID_DUE_DATE");
        const checkedOut = input?.checkedOutAt
            ? parseIsoDateMs(input.checkedOutAt, "checkedOutAt", "INVALID_INPUT")
            : { iso: new Date().toISOString(), ms: Date.now() };
        const [books, loans] = await Promise.all([
            EducationVerticalService.store.loadLibraryBooks(cleanTenant),
            EducationVerticalService.store.loadLibraryLoans(cleanTenant),
        ]);
        const bookIdx = books.findIndex((b) => b.id === bookId);
        if (bookIdx === -1) {
            throw new EducationVerticalError("BOOK_NOT_FOUND", `Library book '${bookId}' was not found in this workspace.`, 404, { bookId });
        }
        const book = books[bookIdx];
        if (book.availableCopies <= 0) {
            throw new EducationVerticalError("NO_COPIES_AVAILABLE", `No copies available for '${book.title}' (ISBN ${book.isbn}).`, 409, {
                bookId: book.id,
                isbn: book.isbn,
                totalCopies: book.totalCopies,
                availableCopies: book.availableCopies,
            });
        }
        const now = new Date().toISOString();
        const updatedBook = {
            ...book,
            availableCopies: book.availableCopies - 1,
            updatedAt: now,
        };
        books[bookIdx] = updatedBook;
        const loan = {
            id: `loan_${crypto_1.default.randomBytes(6).toString("hex")}`,
            tenantId: cleanTenant,
            bookId: book.id,
            isbn: book.isbn,
            bookTitle: book.title,
            borrowerId,
            borrowerName,
            checkedOutAt: checkedOut.iso,
            dueDate: due.iso,
            returnedAt: null,
            status: "checked_out",
            overdueDays: 0,
            dailyFineRate: book.dailyFineRate,
            dailyFineRateStr: book.dailyFineRateStr,
            fineAmount: 0,
            fineAmountStr: "0.00",
        };
        loans.push(loan);
        await Promise.all([
            EducationVerticalService.store.saveLibraryBooks(cleanTenant, books, actorId),
            EducationVerticalService.store.saveLibraryLoans(cleanTenant, loans, actorId),
        ]);
        return loan;
    }
    static async returnBook(tenantId, loanId, input, actorId) {
        const cleanTenant = validateTenantId(tenantId);
        const cleanLoanId = requireNonEmptyString(loanId, "loanId");
        const returned = input?.returnedAt
            ? parseIsoDateMs(input.returnedAt, "returnedAt", "INVALID_RETURN_DATE")
            : { iso: new Date().toISOString(), ms: Date.now() };
        const [books, loans] = await Promise.all([
            EducationVerticalService.store.loadLibraryBooks(cleanTenant),
            EducationVerticalService.store.loadLibraryLoans(cleanTenant),
        ]);
        const loanIdx = loans.findIndex((l) => l.id === cleanLoanId);
        if (loanIdx === -1) {
            throw new EducationVerticalError("LOAN_NOT_FOUND", `Library loan '${cleanLoanId}' was not found in this workspace.`, 404, { loanId: cleanLoanId });
        }
        const loan = loans[loanIdx];
        if (loan.status === "returned") {
            throw new EducationVerticalError("LOAN_ALREADY_RETURNED", `Library loan '${loan.id}' has already been returned.`, 409, { loanId: loan.id, returnedAt: loan.returnedAt });
        }
        const dueMs = new Date(loan.dueDate).getTime();
        let overdueDays = 0;
        if (returned.ms > dueMs) {
            overdueDays = Math.ceil((returned.ms - dueMs) / MS_PER_DAY);
        }
        const fineDec = new decimal_js_1.default(overdueDays)
            .mul(new decimal_js_1.default(loan.dailyFineRate))
            .toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const updatedLoan = {
            ...loan,
            returnedAt: returned.iso,
            status: "returned",
            overdueDays,
            fineAmount: fineDec.toNumber(),
            fineAmountStr: fineDec.toFixed(2),
        };
        loans[loanIdx] = updatedLoan;
        const bookIdx = books.findIndex((b) => b.id === loan.bookId);
        let updatedBook;
        if (bookIdx >= 0) {
            const book = books[bookIdx];
            updatedBook = {
                ...book,
                availableCopies: Math.min(book.totalCopies, book.availableCopies + 1),
                updatedAt: new Date().toISOString(),
            };
            books[bookIdx] = updatedBook;
        }
        else {
            updatedBook = {
                id: loan.bookId,
                tenantId: cleanTenant,
                isbn: loan.isbn,
                title: loan.bookTitle,
                author: "Unknown",
                category: null,
                totalCopies: 1,
                availableCopies: 1,
                dailyFineRate: loan.dailyFineRate,
                dailyFineRateStr: loan.dailyFineRateStr,
                createdAt: loan.checkedOutAt,
                updatedAt: new Date().toISOString(),
            };
        }
        await Promise.all([
            EducationVerticalService.store.saveLibraryLoans(cleanTenant, loans, actorId),
            EducationVerticalService.store.saveLibraryBooks(cleanTenant, books, actorId),
        ]);
        return {
            loan: updatedLoan,
            book: updatedBook,
        };
    }
    static async listLibraryLoans(tenantId, filters) {
        const cleanTenant = validateTenantId(tenantId);
        const loans = await EducationVerticalService.store.loadLibraryLoans(cleanTenant);
        return loans.filter((l) => {
            if (filters?.status && l.status !== filters.status.trim().toLowerCase())
                return false;
            if (filters?.borrowerId && l.borrowerId !== filters.borrowerId.trim())
                return false;
            if (filters?.bookId && l.bookId !== filters.bookId.trim())
                return false;
            return true;
        });
    }
    // ── 6. Campus KPI Overview ───────────────────────────────────────────────
    static async getOverview(tenantId) {
        const cleanTenant = validateTenantId(tenantId);
        const [classes, faculty, admissions, students, alumni, timetable, examScores, scholarships, books, loans,] = await Promise.all([
            EducationVerticalService.store.loadClasses(cleanTenant),
            EducationVerticalService.store.loadFaculty(cleanTenant),
            EducationVerticalService.store.loadAdmissions(cleanTenant),
            EducationVerticalService.store.loadStudents(cleanTenant),
            EducationVerticalService.store.loadAlumni(cleanTenant),
            EducationVerticalService.store.loadTimetable(cleanTenant),
            EducationVerticalService.store.loadExamScores(cleanTenant),
            EducationVerticalService.store.loadScholarships(cleanTenant),
            EducationVerticalService.store.loadLibraryBooks(cleanTenant),
            EducationVerticalService.store.loadLibraryLoans(cleanTenant),
        ]);
        const activeStudents = students.filter((s) => s.status === "active").length;
        const totalClassCapacity = classes.reduce((acc, c) => acc + c.capacity, 0);
        const utilizationPercent = totalClassCapacity > 0
            ? new decimal_js_1.default(activeStudents)
                .div(totalClassCapacity)
                .mul(100)
                .toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP)
                .toNumber()
            : 0;
        const totalFinesDec = loans.reduce((acc, l) => acc.plus(new decimal_js_1.default(l.fineAmount || 0)), new decimal_js_1.default(0));
        const totalFinesRounded = totalFinesDec.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        return {
            tenantId: cleanTenant,
            counts: {
                classes: classes.length,
                totalClassCapacity,
                faculty: faculty.length,
                pendingAdmissions: admissions.filter((a) => a.status === "pending").length,
                approvedAdmissions: admissions.filter((a) => a.status === "approved").length,
                totalAdmissions: admissions.length,
                activeStudents,
                alumni: alumni.length,
                timetablePeriods: timetable.length,
                examScoresRecorded: examScores.length,
                activeScholarships: scholarships.filter((s) => s.status === "active").length,
                libraryTitles: books.length,
                libraryTotalCopies: books.reduce((acc, b) => acc + b.totalCopies, 0),
                libraryAvailableCopies: books.reduce((acc, b) => acc + b.availableCopies, 0),
                activeLoans: loans.filter((l) => l.status === "checked_out").length,
            },
            utilizationPercent,
            totalFinesCollected: totalFinesRounded.toNumber(),
            totalFinesCollectedStr: totalFinesRounded.toFixed(2),
        };
    }
}
exports.EducationVerticalService = EducationVerticalService;
