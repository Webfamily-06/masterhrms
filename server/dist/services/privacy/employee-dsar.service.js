"use strict";
/**
 * FIX-067 (GAP-059): Employee DSAR Privacy Export & Reviewable Erasure Request Workflow
 *
 * Security & Indian DPDP Act 2023 compliance:
 * - Strictly self-only: validates `employee.id === req.employee.id && employee.userId === req.user.userId && employee.tenantId === tenantId`.
 * - Classifies every personal data domain with applicable statutory legal-hold retention rules.
 * - Never leaks encrypted ciphertext, decryption keys, password hashes, or PII into application logs.
 * - Never performs automatic bulk destruction or erasure of statutory/tax/payroll records.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.INDIAN_HRMS_DATA_INVENTORY_POLICY = void 0;
exports.buildEmployeePrivacyExport = buildEmployeePrivacyExport;
exports.createEmployeeErasureRequest = createEmployeeErasureRequest;
exports.listEmployeeErasureRequests = listEmployeeErasureRequests;
const crypto_1 = __importDefault(require("crypto"));
const audit_service_1 = require("../audit.service");
exports.INDIAN_HRMS_DATA_INVENTORY_POLICY = [
    {
        category: "personal_profile_and_contact",
        legalBasis: "Employment Contract & DPDP Act Sec 7(i) (Employment Purpose)",
        retentionPeriod: "Duration of employment + 3 years post-exit (non-statutory fields erasable after DPO review)",
        erasableOnRequest: true,
    },
    {
        category: "statutory_payroll_and_tax",
        legalBasis: "Income-tax Act 1961 Sec 44AA / EPF Act 1952 / ESI Act 1948",
        retentionPeriod: "8 Financial Years from end of relevant Assessment Year",
        erasableOnRequest: false,
        legalHoldReason: "Mandatory statutory tax, PF, ESI, and Form 16/24Q audit retention.",
    },
    {
        category: "attendance_and_leave_registers",
        legalBasis: "State Shops & Establishments Act / Code on Wages Muster Roll",
        retentionPeriod: "5 Years from closure of calendar/financial year",
        erasableOnRequest: false,
        legalHoldReason: "Mandatory labour inspection muster roll and leave encashment audit trail.",
    },
    {
        category: "documents_and_assets",
        legalBasis: "Corporate Governance & Asset Custody Audit",
        retentionPeriod: "3 Years post-exit clearance",
        erasableOnRequest: true,
    },
    {
        category: "helpdesk_and_learning_records",
        legalBasis: "Workplace Compliance & POSH/Safety Training Proof",
        retentionPeriod: "3 Years (POSH / safety compliance certificates retained per statutory requirement)",
        erasableOnRequest: true,
    },
];
const DSAR_ERASURE_GROUP = "dsar_erasure_requests";
function maskId(val) {
    if (!val)
        return null;
    const s = String(val).trim();
    if (s.length <= 4)
        return "****";
    return `${"*".repeat(Math.max(4, s.length - 4))}${s.slice(-4)}`;
}
/**
 * Generates an authenticated, strictly self-scoped DSAR personal data export package.
 */
async function buildEmployeePrivacyExport(db, params) {
    const { tenantId, userId, employeeId, actorEmail } = params;
    const employee = await db.employee.findFirst({
        where: { id: employeeId, tenantId },
        select: {
            id: true,
            tenantId: true,
            userId: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            position: true,
            employmentType: true,
            employmentCategory: true,
            status: true,
            joinedAt: true,
            dateOfBirth: true,
            gender: true,
            maritalStatus: true,
            bloodGroup: true,
            addressLine1: true,
            addressLine2: true,
            city: true,
            district: true,
            state: true,
            postalCode: true,
            emergencyContactName: true,
            emergencyContactRelationship: true,
            emergencyContactPhone: true,
            taxRegime: true,
            pan: true,
            aadhaar: true,
            uan: true,
            esiNumber: true,
            bankName: true,
            bankAccount: true,
            bankIfsc: true,
            department: { select: { name: true } },
            branch: { select: { name: true, code: true } },
            designation: { select: { name: true } },
        },
    });
    if (!employee) {
        const err = new Error("Employee record not found in your organization.");
        err.statusCode = 404;
        throw err;
    }
    if (employee.userId !== userId) {
        const err = new Error("Forbidden: Privacy data export is strictly limited to your own verified identity.");
        err.statusCode = 403;
        err.code = "DSAR_IDENTITY_MISMATCH";
        throw err;
    }
    const [attendanceCount, leaveRequests, payslips, documents, helpdeskTickets, enrollments] = await Promise.all([
        db.attendance?.count ? db.attendance.count({ where: { tenantId, employeeId } }) : Promise.resolve(0),
        db.leaveRequest?.findMany
            ? db.leaveRequest.findMany({
                where: { tenantId, employeeId },
                select: { id: true, startDate: true, endDate: true, days: true, status: true, createdAt: true },
                orderBy: { createdAt: "desc" },
                take: 200,
            })
            : Promise.resolve([]),
        db.payslip?.findMany
            ? db.payslip.findMany({
                where: { tenantId, employeeId },
                select: { id: true, month: true, year: true, grossSalary: true, netSalary: true, status: true, createdAt: true },
                orderBy: { createdAt: "desc" },
                take: 120,
            })
            : Promise.resolve([]),
        db.companyDocument?.findMany
            ? db.companyDocument.findMany({
                where: { tenantId, employeeId },
                select: { id: true, documentCode: true, title: true, category: true, status: true, createdAt: true },
                orderBy: { createdAt: "desc" },
                take: 200,
            })
            : Promise.resolve([]),
        db.helpdeskTicket?.findMany
            ? db.helpdeskTicket.findMany({
                where: { tenantId, employeeId },
                select: { id: true, ticketCode: true, subject: true, category: true, status: true, createdAt: true },
                orderBy: { createdAt: "desc" },
                take: 200,
            })
            : Promise.resolve([]),
        db.courseEnrollment?.findMany
            ? db.courseEnrollment.findMany({
                where: { tenantId, employeeId },
                select: { id: true, status: true, progressPercent: true, certificateId: true, certifiedAt: true },
                orderBy: { createdAt: "desc" },
                take: 200,
            })
            : Promise.resolve([]),
    ]);
    const exportId = `DSAR-EXP-${crypto_1.default.randomUUID().slice(0, 8).toUpperCase()}`;
    const generatedAt = new Date().toISOString();
    // Audit log WITHOUT recording sensitive employee PII values
    await audit_service_1.AuditService.logMutation({
        tenantId,
        actorId: userId,
        actorEmail,
        action: "DSAR_PRIVACY_EXPORT",
        entityType: "Employee",
        entityId: employeeId,
        newState: {
            exportId,
            generatedAt,
            counts: {
                attendanceCount,
                leaveRequests: leaveRequests.length,
                payslips: payslips.length,
                documents: documents.length,
                helpdeskTickets: helpdeskTickets.length,
                enrollments: enrollments.length,
            },
        },
    }, db);
    return {
        exportId,
        generatedAt,
        schemaVersion: "1.0-dpdp-dsar",
        subject: {
            employeeId: employee.id,
            employeeCode: employee.employeeCode,
            fullName: `${employee.firstName || ""} ${employee.lastName || ""}`.trim(),
            email: employee.email,
            status: employee.status,
        },
        dataInventory: exports.INDIAN_HRMS_DATA_INVENTORY_POLICY,
        records: {
            profile: {
                firstName: employee.firstName,
                lastName: employee.lastName,
                email: employee.email,
                phone: employee.phone,
                dateOfBirth: employee.dateOfBirth,
                gender: employee.gender,
                maritalStatus: employee.maritalStatus,
                bloodGroup: employee.bloodGroup,
                address: {
                    line1: employee.addressLine1,
                    line2: employee.addressLine2,
                    city: employee.city,
                    district: employee.district,
                    state: employee.state,
                    postalCode: employee.postalCode,
                },
                emergencyContact: {
                    name: employee.emergencyContactName,
                    relationship: employee.emergencyContactRelationship,
                    phone: employee.emergencyContactPhone,
                },
                employment: {
                    department: employee.department?.name || null,
                    branch: employee.branch?.name || null,
                    designation: employee.designation?.name || null,
                    position: employee.position,
                    employmentType: employee.employmentType,
                    employmentCategory: employee.employmentCategory,
                    joinedAt: employee.joinedAt,
                },
                statutoryMasked: {
                    taxRegime: employee.taxRegime,
                    pan: maskId(employee.pan),
                    aadhaar: maskId(employee.aadhaar),
                    uan: maskId(employee.uan),
                    esiNumber: maskId(employee.esiNumber),
                    bankName: employee.bankName,
                    bankAccount: maskId(employee.bankAccount),
                    bankIfsc: employee.bankIfsc,
                },
            },
            attendanceSummary: { totalRecordsHeld: attendanceCount },
            leaveRequests,
            payslips,
            documents,
            helpdeskTickets,
            learningEnrollments: enrollments,
        },
    };
}
/**
 * Records a reviewable DPDP Erasure Request while strictly respecting statutory legal holds.
 * NEVER destroys employee data automatically.
 */
async function createEmployeeErasureRequest(db, params) {
    const { tenantId, userId, employeeId, actorEmail, reason } = params;
    const cleanReason = String(reason || "").trim();
    if (cleanReason.length < 10) {
        const err = new Error("Please provide a clear reason (at least 10 characters) for your erasure request.");
        err.statusCode = 400;
        throw err;
    }
    const employee = await db.employee.findFirst({
        where: { id: employeeId, tenantId },
        select: { id: true, userId: true, tenantId: true, employeeCode: true, status: true },
    });
    if (!employee) {
        const err = new Error("Employee record not found.");
        err.statusCode = 404;
        throw err;
    }
    if (employee.userId !== userId) {
        const err = new Error("Forbidden: You may only submit a data erasure request for your own account.");
        err.statusCode = 403;
        err.code = "DSAR_IDENTITY_MISMATCH";
        throw err;
    }
    const requestedCategories = Array.isArray(params.requestedCategories) && params.requestedCategories.length > 0
        ? params.requestedCategories.map((c) => String(c).trim())
        : ["personal_profile_and_contact", "documents_and_assets", "helpdesk_and_learning_records"];
    const policyMap = new Map(exports.INDIAN_HRMS_DATA_INVENTORY_POLICY.map((p) => [p.category, p]));
    const legalHoldCategories = requestedCategories.filter((cat) => {
        const pol = policyMap.get(cat);
        return pol ? !pol.erasableOnRequest : false;
    });
    const eligibleForReview = requestedCategories.filter((cat) => !legalHoldCategories.includes(cat));
    // Active employees also carry an employment-contract hold on core operational identity
    const activeEmploymentHold = String(employee.status || "").toLowerCase() === "active";
    const requestId = `DSAR-ERA-${crypto_1.default.randomUUID().slice(0, 8).toUpperCase()}`;
    const record = {
        requestId,
        tenantId,
        employeeId,
        employeeCode: employee.employeeCode,
        status: "pending_dpo_review",
        reason: cleanReason.slice(0, 1000),
        requestedCategories,
        eligibleForReview,
        legalHoldApplied: legalHoldCategories.length > 0 || activeEmploymentHold,
        legalHoldReasons: [
            ...(activeEmploymentHold
                ? ["Active employment relationship: statutory & operational identity records remain under employment legal hold until separation."]
                : []),
            ...legalHoldCategories.map((cat) => `${cat}: ${policyMap.get(cat)?.legalHoldReason || "Statutory retention mandatory."}`),
        ],
        autoDeletedRecords: 0, // Strictly zero automatic destruction
        submittedAt: new Date().toISOString(),
    };
    await db.setting.create({
        data: {
            scope: "TENANT",
            scopeId: tenantId,
            group: DSAR_ERASURE_GROUP,
            key: `${employeeId}:${requestId}`,
            valueType: "json",
            valueJson: record,
            updatedBy: userId,
        },
    });
    await audit_service_1.AuditService.logMutation({
        tenantId,
        actorId: userId,
        actorEmail,
        action: "DSAR_ERASURE_REQUESTED",
        entityType: "Employee",
        entityId: employeeId,
        newState: {
            requestId,
            status: record.status,
            legalHoldApplied: record.legalHoldApplied,
            requestedCategories,
        },
    }, db);
    return record;
}
async function listEmployeeErasureRequests(db, tenantId, employeeId) {
    const rows = await db.setting.findMany({
        where: {
            scope: "TENANT",
            scopeId: tenantId,
            group: DSAR_ERASURE_GROUP,
            key: { startsWith: `${employeeId}:` },
        },
        orderBy: { createdAt: "desc" },
    });
    return rows.map((r) => r.valueJson).filter(Boolean);
}
