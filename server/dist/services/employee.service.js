"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmployeeService = exports.EMPLOYEE_PHYSICAL_COLUMNS_SELECT = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const password_worker_pool_1 = require("../lib/password-worker-pool");
const tenant_context_1 = require("../context/tenant-context");
const auth_helpers_1 = require("../lib/auth-helpers");
const audit_service_1 = require("./audit.service");
const outbox_service_1 = require("./outbox.service");
const notification_service_1 = require("./notification.service");
const field_security_1 = require("../lib/field-security");
const allowed_actions_1 = require("../lib/allowed-actions");
const data_scope_1 = require("../lib/data-scope");
const employee_system_id_service_1 = require("./employee-system-id.service");
const employee_schema_1 = require("../schemas/employee.schema");
const reporting_hierarchy_validator_1 = require("../lib/reporting-hierarchy-validator");
const auth_1 = require("../middleware/auth");
const media_service_1 = require("./media/media.service");
const supergroups_service_1 = require("./supergroups.service");
const alumni_lms_service_1 = require("./alumni-lms.service");
const pii_encryption_1 = require("../lib/pii-encryption");
const workspace_policy_service_1 = require("./workspace-policy.service");
const document_upload_validation_1 = require("../lib/document-upload-validation");
const DATA_URL_MIME_EXT = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
    "application/pdf": "pdf",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};
/**
 * Persists base64 Data URLs to the uploads root so VARCHAR(500) columns never overflow.
 * Falls back safely to null for VarChar columns if writing fails, while preserving <=500 URLs as-is.
 */
function persistOptionalDataUrl(rawUrl, subDir, prefix) {
    if (!rawUrl || typeof rawUrl !== "string") {
        return { url: null, mimeType: null, fileSizeLabel: null };
    }
    const trimmed = rawUrl.trim();
    if (!trimmed)
        return { url: null, mimeType: null, fileSizeLabel: null };
    if (!trimmed.startsWith("data:")) {
        return { url: trimmed.length <= 500 ? trimmed : trimmed.slice(0, 500), mimeType: null, fileSizeLabel: null };
    }
    const match = trimmed.match(/^data:([^;]+);base64,(.+)$/);
    if (!match)
        return { url: null, mimeType: null, fileSizeLabel: null };
    const mimeType = match[1].toLowerCase();
    const ext = DATA_URL_MIME_EXT[mimeType] || "bin";
    try {
        const buffer = Buffer.from(match[2], "base64");
        if (buffer.length === 0)
            return { url: null, mimeType, fileSizeLabel: null };
        const targetDir = path_1.default.join((0, media_service_1.getUploadsRoot)(), subDir);
        if (!fs_1.default.existsSync(targetDir))
            fs_1.default.mkdirSync(targetDir, { recursive: true });
        const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "emp";
        const fileName = `${safePrefix}-${Date.now()}-${crypto_1.default.randomBytes(4).toString("hex")}.${ext}`;
        fs_1.default.writeFileSync(path_1.default.join(targetDir, fileName), buffer);
        const kb = buffer.length / 1024;
        const fileSizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(kb))} KB`;
        return { url: `/uploads/${subDir}/${fileName}`, mimeType, fileSizeLabel };
    }
    catch {
        return { url: null, mimeType, fileSizeLabel: null };
    }
}
exports.EMPLOYEE_PHYSICAL_COLUMNS_SELECT = {
    id: true,
    tenantId: true,
    userId: true,
    departmentId: true,
    branchId: true,
    designationId: true,
    managerId: true,
    employeeCode: true,
    firstName: true,
    lastName: true,
    email: true,
    phone: true,
    position: true,
    employmentType: true,
    employmentCategory: true,
    contractEndDate: true,
    status: true,
    salary: true,
    joinedAt: true,
    pan: true,
    aadhaar: true,
    uan: true,
    esiNumber: true,
    bankName: true,
    bankAccount: true,
    bankIfsc: true,
    bankBranch: true,
    dateOfBirth: true,
    gender: true,
    maritalStatus: true,
    bloodGroup: true,
    addressLine1: true,
    addressLine2: true,
    city: true,
    district: true,
    postalCode: true,
    emergencyContactName: true,
    emergencyContactRelationship: true,
    emergencyContactPhone: true,
    taxRegime: true,
    state: true,
    workStateCode: true,
    establishmentId: true,
    clientId: true,
    pfNumber: true,
    pfEligible: true,
    pfCalculationMethod: true,
    pfCustomCap: true,
    esiEligible: true,
    ptEligible: true,
    tdsEligible: true,
    createdAt: true,
    updatedAt: true,
};
class EmployeeService {
    /**
     * ATOMIC EMPLOYEE CREATION (8-Step Wizard Target)
     * Executes inside a single transactional boundary:
     * Employee + User Account + Org Assignment + AuditLog + OutboxEvent + Notification
     * Rolls back completely if any step fails.
     */
    static async createEmployeeAtomic(tenantId, actorId, input) {
        const db = (0, tenant_context_1.getTenantDb)();
        // 1. Pre-validation: uniqueness within tenant
        if (input.employeeCode) {
            const existingCode = await db.employee.findFirst({
                where: { tenantId, employeeCode: input.employeeCode },
                select: { id: true },
            });
            if (existingCode) {
                throw new Error(`An employee with code '${input.employeeCode}' already exists in this workspace.`);
            }
        }
        const existingEmail = await db.employee.findFirst({
            where: { tenantId, email: input.email.toLowerCase().trim() },
            select: { id: true },
        });
        if (existingEmail) {
            throw new Error(`An employee with email '${input.email}' already exists in this workspace.`);
        }
        // M-P0-21: Perform CPU-heavy password hashing and disk writes BEFORE opening the interactive DB transaction
        const persistedAvatar = persistOptionalDataUrl(input.avatarUrl, "avatars", input.employeeCode || input.email || "emp");
        const safeAvatarUrl = persistedAvatar.url || (input.avatarUrl && !input.avatarUrl.startsWith("data:") ? input.avatarUrl : null);
        const generatedSecurePassword = `${crypto_1.default.randomBytes(18).toString("base64url")}A1!`;
        const rawPassword = input.password?.trim() || generatedSecurePassword;
        const preHashedPassword = input.createLoginAccount !== false ? await (0, password_worker_pool_1.hashPasswordQueued)(rawPassword) : null;
        const preparedDocs = (input.documents || []).map((doc) => {
            const docTitle = String(doc.title || doc.documentType || doc.category || "Employee Document").trim();
            const docCategory = String(doc.category || doc.documentType || "Other").trim();
            const rawUrl = doc.fileUrl || doc.mediaUrl;
            if (doc.fileName || (typeof rawUrl === "string" && rawUrl.startsWith("data:"))) {
                const check = (0, document_upload_validation_1.validateDocumentUploadPayload)({
                    category: docCategory,
                    fileName: doc.fileName || undefined,
                    fileUrl: typeof rawUrl === "string" ? rawUrl : undefined,
                });
                if (!check.valid) {
                    throw new Error(check.error || "Invalid employee document upload.");
                }
            }
            const persistedDoc = persistOptionalDataUrl(rawUrl, "employee-docs", `${input.employeeCode || input.email || "emp"}-${docCategory}`);
            const safeFileName = doc.fileName?.trim() ||
                `${docTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "document"}.pdf`;
            const docNotes = doc.documentNumber?.trim() ? `Document No: ${doc.documentNumber.trim()}` : null;
            return {
                docTitle,
                docCategory,
                persistedDoc,
                safeFileName,
                docNotes,
                expiryDate: doc.expiryDate ? new Date(doc.expiryDate) : null,
            };
        });
        // 2. Execute Transaction (lean & fast — zero bcrypt/disk I/O and zero metadata loops inside tx)
        const { employee: result, systemId: createdSystemId } = await db.$transaction(async (tx) => {
            // Step A: Optional User Account provisioning (uses preHashedPassword computed before tx)
            let userId = null;
            if (input.createLoginAccount !== false) {
                try {
                    userId = await (0, auth_helpers_1.provisionEmployeeUser)(tx, {
                        tenantId,
                        email: input.email,
                        firstName: input.firstName,
                        lastName: input.lastName,
                        phone: input.phone,
                        avatarUrl: safeAvatarUrl,
                        password: rawPassword,
                        preHashedPassword,
                        userRole: input.userRole || null,
                        workspaceRole: input.workspaceRole || null,
                        roleId: input.roleId || null,
                    });
                }
                catch (err) {
                    // If user provisioning fails, rethrow to abort employee creation
                    throw new Error(`Failed to provision user access: ${err.message}`);
                }
            }
            // Step B: Generate immutable System ID & Create Employee record
            const systemId = await employee_system_id_service_1.EmployeeSystemIdService.generateSystemId(tenantId, input.branchId, tx);
            const finalEmployeeCode = input.employeeCode ? input.employeeCode.trim() : systemId;
            // Validate reporting hierarchy if manager is specified
            const targetManagerId = input.managerId || input.reportingToId || null;
            if (targetManagerId) {
                const hierarchyCheck = await (0, reporting_hierarchy_validator_1.validateReportingHierarchy)(tenantId, null, targetManagerId, tx);
                if (!hierarchyCheck.valid) {
                    throw new Error(hierarchyCheck.error);
                }
            }
            const employee = await tx.employee.create({
                data: {
                    tenantId,
                    userId,
                    employeeCode: finalEmployeeCode,
                    firstName: input.firstName.trim(),
                    lastName: input.lastName.trim(),
                    email: input.email.toLowerCase().trim(),
                    phone: (0, employee_schema_1.normalizePhoneE164)(input.phone) || null,
                    position: input.position || null,
                    branchId: input.branchId || null,
                    departmentId: input.departmentId || null,
                    designationId: input.designationId || null,
                    managerId: targetManagerId,
                    employmentType: input.employmentType || "full_time",
                    employmentCategory: input.employmentCategory || "permanent",
                    contractEndDate: input.contractEndDate ? new Date(input.contractEndDate) : null,
                    status: input.status || "active",
                    state: input.state || null,
                    salary: input.salary !== undefined && input.salary !== null ? String(input.salary) : null,
                    joinedAt: input.joinedAt ? new Date(input.joinedAt) : new Date(),
                    dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : null,
                    gender: input.gender || null,
                    taxRegime: input.taxRegime || "new",
                    pfEligible: input.pfEligible !== false,
                    esiEligible: input.esiEligible !== false,
                    ptEligible: input.ptEligible !== false,
                    tdsEligible: input.tdsEligible !== false,
                    pan: input.pan || null,
                    aadhaar: input.aadhaar || null,
                    uan: input.uan || null,
                    esiNumber: input.esiNumber || null,
                    pfNumber: input.pfNumber || null,
                    bankName: input.bankName || null,
                    bankAccount: input.bankAccount || null,
                    bankIfsc: input.bankIfsc || null,
                    bankBranch: input.bankBranch || null,
                    // FIX-017 Phase 4: Dual-write encrypted PII envelopes & blind indexes
                    ...(0, pii_encryption_1.buildEmployeePiiDualWriteData)(tenantId, {
                        pan: input.pan ?? null,
                        aadhaar: input.aadhaar ?? null,
                        uan: input.uan ?? null,
                        esiNumber: input.esiNumber ?? null,
                        pfNumber: input.pfNumber ?? null,
                        bankAccount: input.bankAccount ?? null,
                        bankIfsc: input.bankIfsc ?? null,
                    }),
                    maritalStatus: input.maritalStatus || null,
                    bloodGroup: input.bloodGroup || null,
                    addressLine1: input.addressLine1 || input.address || null,
                    addressLine2: input.addressLine2 || null,
                    city: input.city || null,
                    district: input.district || null,
                    postalCode: input.postalCode || input.zipCode || null,
                    emergencyContactName: input.emergencyContactName || null,
                    emergencyContactRelationship: input.emergencyContactRelationship || null,
                    emergencyContactPhone: (0, employee_schema_1.normalizePhoneE164)(input.emergencyContactPhone) || null,
                },
                include: {
                    department: { select: { id: true, name: true } },
                    branch: { select: { id: true, name: true, code: true } },
                    designation: { select: { id: true, name: true } },
                },
            });
            // Step B3: Optional Shift Roster assignment
            if (input.shiftId) {
                try {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    await tx.shiftRoster.upsert({
                        where: {
                            tenantId_employeeId_rosterDate: {
                                tenantId,
                                employeeId: employee.id,
                                rosterDate: today,
                            },
                        },
                        create: {
                            tenantId,
                            employeeId: employee.id,
                            shiftId: input.shiftId,
                            rosterDate: today,
                        },
                        update: {
                            shiftId: input.shiftId,
                        },
                    });
                }
                catch (shiftErr) {
                    console.warn("[createEmployeeAtomic] Shift roster warning:", shiftErr?.message || shiftErr);
                }
            }
            // Step C: Optional documents attachment (files already persisted before tx)
            if (preparedDocs.length > 0) {
                await tx.companyDocument.createMany({
                    data: preparedDocs.map((doc) => ({
                        tenantId,
                        employeeId: employee.id,
                        documentCode: `DOC-${Math.floor(100000 + Math.random() * 900000)}`,
                        title: doc.docTitle.slice(0, 200),
                        category: doc.docCategory.slice(0, 100),
                        fileName: doc.safeFileName.slice(0, 200),
                        fileUrl: doc.persistedDoc.url,
                        fileSize: doc.persistedDoc.fileSizeLabel || "1.0 MB",
                        fileType: doc.persistedDoc.mimeType || "application/pdf",
                        status: "pending_verification",
                        requiresSignature: false,
                        expiryDate: doc.expiryDate,
                        notes: doc.docNotes,
                    })),
                });
            }
            // Step D: Masked audit logging (sensitive PII stripped/masked)
            const auditPayload = {
                id: employee.id,
                employeeCode: employee.employeeCode,
                name: `${employee.firstName} ${employee.lastName}`,
                email: employee.email,
                branchId: employee.branchId,
                departmentId: employee.departmentId,
                designationId: employee.designationId,
                status: employee.status,
                hasPan: !!employee.pan,
                hasAadhaar: !!employee.aadhaar,
                hasBankAccount: !!employee.bankAccount,
            };
            await audit_service_1.AuditService.logMutation({
                tenantId,
                actorId,
                action: "EMPLOYEE_CREATE",
                entityType: "Employee",
                entityId: employee.id,
                newState: auditPayload,
            }, tx);
            // Step E: Outbox event emission
            await outbox_service_1.OutboxService.createOutboxEvent({
                tenantId,
                eventType: "employee.created",
                entityType: "Employee",
                entityId: employee.id,
                actorId,
                payload: {
                    id: employee.id,
                    employeeCode: employee.employeeCode,
                    name: `${employee.firstName} ${employee.lastName}`,
                    email: employee.email,
                    department: employee.department?.name,
                    branch: employee.branch?.name,
                },
            }, tx);
            return { employee, systemId };
        }, { timeout: 20000, maxWait: 10000 });
        // Step B2 (Post-Commit, Batched): Persist extended fields, address, blood group & immutable System ID in metadata
        // Running AFTER commit guarantees zero orphaned CustomFieldValue rows on rollback and zero interactive-tx timeout!
        const resolvedAddressLine1 = input.addressLine1 || input.address || undefined;
        const resolvedPostalCode = input.postalCode || input.zipCode || undefined;
        await EmployeeService.setEmployeeMetadata(tenantId, result.id, {
            systemId: createdSystemId,
            bloodGroup: input.bloodGroup,
            maritalStatus: input.maritalStatus,
            district: input.district,
            country: input.country || "India",
            addressLine1: resolvedAddressLine1,
            addressLine2: input.addressLine2,
            city: input.city,
            state: input.state,
            postalCode: resolvedPostalCode,
            emergencyContactName: input.emergencyContactName,
            emergencyContactRelationship: input.emergencyContactRelationship,
            emergencyContactRelationshipOther: input.emergencyContactRelationshipOther,
            emergencyContactPhone: (0, employee_schema_1.normalizePhoneE164)(input.emergencyContactPhone) || input.emergencyContactPhone,
            avatarUrl: safeAvatarUrl || input.avatarUrl,
            shiftId: input.shiftId,
            attendancePolicyId: input.attendancePolicyId,
            userRole: input.userRole || "employee",
            createLoginAccount: input.createLoginAccount !== false ? "true" : "false",
            onboardingNotes: input.onboardingNotes,
            accountHolderName: input.accountHolderName || `${input.firstName} ${input.lastName}`.trim(),
            bicSwift: input.bicSwift || input.bankIfsc,
            taxPayerId: input.taxPayerId || input.pan,
        });
        // Step F: Non-blocking batched Day-1 provisioning (default shift, pro-rated annual leave accruals, default onboarding checklist)
        let day1Provisioning = {
            shiftAssigned: false,
            shiftId: input.shiftId || null,
            leaveEntriesCreated: 0,
            onboardingCreated: false,
        };
        if (input.autoProvisionDay1 !== false) {
            day1Provisioning = await EmployeeService.provisionDay1Defaults(tenantId, actorId, result, input);
        }
        // Step F2 (Phase 3B): Post-commit SCIM outbound provisioning webhooks & Onboarding LMS auto-enrollment (fail-safe)
        try {
            await Promise.allSettled([
                (0, supergroups_service_1.dispatchLifecycleProvisioningEvent)(tenantId, "employee.created", result),
                (0, alumni_lms_service_1.autoEnrollEmployeeInMatchingLearningPlans)(tenantId, result, { actorId }),
            ]);
        }
        catch {
            // Fail-safe: never block new hire creation on downstream provisioning or LMS enrollment
        }
        // Step G: Asynchronous notification to HR team
        try {
            await notification_service_1.NotificationService.sendNotification({
                tenantId,
                recipientUserId: actorId,
                title: "Employee Onboarded Successfully",
                message: `${result.firstName} ${result.lastName} (${result.employeeCode}) has been created in the directory.`,
                type: "SUCCESS",
                metadata: { employeeId: result.id, day1Provisioning },
            });
        }
        catch {
            // Non-blocking notification dispatch
        }
        return result;
    }
    /**
     * M-P1-07: Non-blocking post-commit Day-1 provisioning for newly created employees.
     * Batches default shift assignment, pro-rated annual leave accruals (isSynced: true),
     * and default onboarding checklist assignment without ever holding open the employee tx.
     */
    static async provisionDay1Defaults(tenantId, actorId, employee, input = {}) {
        const db = (0, tenant_context_1.getTenantDb)();
        const joinedDate = employee.joinedAt ? new Date(employee.joinedAt) : new Date();
        const safeJoinDate = Number.isNaN(joinedDate.getTime()) ? new Date() : joinedDate;
        const targetYear = safeJoinDate.getUTCFullYear();
        const empGender = String(employee.gender || input.gender || "").trim().toLowerCase();
        const [shiftRes, leaveRes, onboardingRes] = await Promise.allSettled([
            // 1. Default Shift Assignment (up to 7 upcoming days batched via createMany)
            (async () => {
                let resolvedShiftId = input.shiftId || null;
                if (!resolvedShiftId && db?.shiftDefinition?.findFirst) {
                    const defaultShift = (await db.shiftDefinition.findFirst({
                        where: {
                            tenantId,
                            OR: [
                                { code: { in: ["GEN", "GENERAL", "DAY", "DEFAULT"] } },
                                { name: { contains: "General", mode: "insensitive" } },
                            ],
                        },
                        orderBy: { createdAt: "asc" },
                        select: { id: true },
                    })) ||
                        (await db.shiftDefinition.findFirst({
                            where: { tenantId, code: { not: "OFF" } },
                            orderBy: { createdAt: "asc" },
                            select: { id: true },
                        }));
                    resolvedShiftId = defaultShift?.id || null;
                }
                if (!resolvedShiftId)
                    return { assigned: false, shiftId: null };
                const baseUtc = new Date(Date.UTC(safeJoinDate.getUTCFullYear(), safeJoinDate.getUTCMonth(), safeJoinDate.getUTCDate()));
                const rosterRows = [];
                for (let offset = 0; offset < 7; offset++) {
                    const d = new Date(baseUtc.getTime() + offset * 86_400_000);
                    rosterRows.push({
                        tenantId,
                        employeeId: employee.id,
                        shiftId: resolvedShiftId,
                        rosterDate: d,
                        status: "assigned",
                    });
                }
                if (db?.shiftRoster?.createMany) {
                    await db.shiftRoster.createMany({
                        data: rosterRows,
                        skipDuplicates: true,
                    });
                }
                else if (db?.shiftRoster?.upsert) {
                    await db.shiftRoster.upsert({
                        where: {
                            tenantId_employeeId_rosterDate: {
                                tenantId,
                                employeeId: employee.id,
                                rosterDate: baseUtc,
                            },
                        },
                        create: rosterRows[0],
                        update: { shiftId: resolvedShiftId },
                    });
                }
                if (!input.shiftId) {
                    await EmployeeService.setEmployeeMetadata(tenantId, employee.id, { shiftId: resolvedShiftId }).catch(() => { });
                }
                return { assigned: true, shiftId: resolvedShiftId };
            })(),
            // 2. Pro-Rated Annual Leave Entitlements (ACCRUAL ledger entries so isSynced: true immediately)
            (async () => {
                if (!db?.leaveType?.findMany || !db?.leaveLedgerEntry?.createMany)
                    return 0;
                const startOfYear = new Date(Date.UTC(targetYear, 0, 1, 0, 0, 0));
                const endOfYear = new Date(Date.UTC(targetYear, 11, 31, 23, 59, 59, 999));
                const [leaveTypes, existingAccruals] = await Promise.all([
                    db.leaveType.findMany({
                        where: { tenantId, status: "active" },
                    }),
                    db.leaveLedgerEntry?.findMany
                        ? db.leaveLedgerEntry.findMany({
                            where: {
                                tenantId,
                                employeeId: employee.id,
                                entryType: "ACCRUAL",
                                effectiveAt: { gte: startOfYear, lte: endOfYear },
                            },
                            select: { leaveTypeId: true },
                        })
                        : Promise.resolve([]),
                ]);
                if (!Array.isArray(leaveTypes) || leaveTypes.length === 0)
                    return 0;
                const existingSet = new Set((existingAccruals || []).map((e) => e.leaveTypeId));
                const isExternalContractor = employee.employmentCategory === "vendor_outsourced" ||
                    employee.employmentCategory === "consultant_freelancer";
                // Remaining calendar months in joining year (inclusive of joining month; min 1, max 12)
                const remainingMonths = Math.max(1, Math.min(12, 12 - safeJoinDate.getUTCMonth()));
                const prorationFactor = remainingMonths / 12;
                const entries = [];
                for (const lt of leaveTypes) {
                    if (existingSet.has(lt.id))
                        continue;
                    if (isExternalContractor && lt.isPaid)
                        continue;
                    const label = `${lt.name || ""} ${lt.code || ""}`.toLowerCase();
                    const isCombinedParental = /maternity.*paternity|paternity.*maternity|parental/.test(label);
                    if (!isCombinedParental && empGender) {
                        if (/\bmaternity\b/.test(label) && empGender === "male")
                            continue;
                        if (/\bpaternity\b/.test(label) && empGender === "female")
                            continue;
                    }
                    const annualQuota = Number(lt.daysPerYear ?? 0);
                    // Statutory/special leaves (Maternity/Paternity/Bereavement) & 0-day types keep base quota; annual/casual/sick prorate to nearest 0.5 day
                    const isStatutoryFixed = /\b(maternity|paternity|bereavement|marriage|comp|compensatory)\b/.test(label);
                    const rawProRated = annualQuota <= 0 || isStatutoryFixed || remainingMonths === 12
                        ? annualQuota
                        : Math.max(0.5, Math.round(annualQuota * prorationFactor * 2) / 2);
                    entries.push({
                        tenantId,
                        employeeId: employee.id,
                        leaveTypeId: lt.id,
                        entryType: "ACCRUAL",
                        days: rawProRated,
                        balance: rawProRated,
                        notes: `${targetYear} pro-rated Day-1 entitlement (${remainingMonths}/12 mo) for ${lt.name}`,
                        effectiveAt: safeJoinDate,
                    });
                }
                if (entries.length === 0)
                    return 0;
                await db.leaveLedgerEntry.createMany({ data: entries });
                return entries.length;
            })(),
            // 3. Default Onboarding Checklist Assignment (when tenant has an active template)
            (async () => {
                if (!db?.onboardingChecklistTemplate?.findFirst || !db?.candidateOnboarding?.create)
                    return false;
                const template = (employee.departmentId
                    ? await db.onboardingChecklistTemplate.findFirst({
                        where: { tenantId, isActive: true, departmentId: employee.departmentId },
                        include: { items: { where: { isActive: true }, orderBy: { sequence: "asc" } } },
                        orderBy: { createdAt: "asc" },
                    })
                    : null) ||
                    (await db.onboardingChecklistTemplate.findFirst({
                        where: { tenantId, isActive: true },
                        include: { items: { where: { isActive: true }, orderBy: { sequence: "asc" } } },
                        orderBy: { createdAt: "asc" },
                    }));
                if (!template)
                    return false;
                let candidate = db?.jobCandidate?.findFirst
                    ? await db.jobCandidate.findFirst({
                        where: { tenantId, email: employee.email.toLowerCase().trim() },
                        select: { id: true },
                    })
                    : null;
                if (!candidate && db?.jobPosting?.findFirst && db?.jobCandidate?.create) {
                    const firstJob = await db.jobPosting.findFirst({
                        where: { tenantId },
                        select: { id: true },
                        orderBy: { createdAt: "desc" },
                    });
                    if (!firstJob)
                        return false;
                    candidate = await db.jobCandidate.create({
                        data: {
                            tenantId,
                            jobPostingId: firstJob.id,
                            fullName: `${employee.firstName} ${employee.lastName}`.trim() || employee.email,
                            email: employee.email.toLowerCase().trim(),
                            phone: employee.phone || null,
                            stage: "hired",
                        },
                        select: { id: true },
                    });
                }
                if (!candidate)
                    return false;
                const existingOnboarding = db?.candidateOnboarding?.findFirst
                    ? await db.candidateOnboarding.findFirst({
                        where: { tenantId, candidateId: candidate.id },
                        select: { id: true },
                    })
                    : null;
                if (existingOnboarding)
                    return false;
                const items = Array.isArray(template.items) ? template.items : [];
                await db.candidateOnboarding.create({
                    data: {
                        tenantId,
                        candidateId: candidate.id,
                        templateId: template.id,
                        joiningDate: safeJoinDate,
                        status: "pending",
                        itAccountCreated: input.createLoginAccount !== false,
                        ...(items.length > 0
                            ? {
                                tasks: {
                                    create: items.map((it, idx) => ({
                                        tenantId,
                                        title: it.title,
                                        description: it.description || null,
                                        category: it.category || "document",
                                        isMandatory: it.isMandatory !== false,
                                        sequence: it.sequence || idx + 1,
                                        dueOffsetDays: Number(it.dueOffsetDays) || idx + 1,
                                        status: "pending",
                                    })),
                                },
                            }
                            : {}),
                    },
                });
                return true;
            })(),
        ]);
        const shiftData = shiftRes.status === "fulfilled"
            ? shiftRes.value
            : { assigned: false, shiftId: input.shiftId || null };
        const leaveCount = leaveRes.status === "fulfilled" ? leaveRes.value : 0;
        const onboardingCreated = onboardingRes.status === "fulfilled" ? onboardingRes.value : false;
        if (shiftData.assigned || leaveCount > 0 || onboardingCreated) {
            await audit_service_1.AuditService.logMutation({
                tenantId,
                actorId,
                action: "EMPLOYEE_DAY1_PROVISIONED",
                entityType: "Employee",
                entityId: employee.id,
                newState: {
                    shiftAssigned: shiftData.assigned,
                    shiftId: shiftData.shiftId,
                    leaveEntriesCreated: leaveCount,
                    onboardingCreated,
                },
            }).catch(() => { });
        }
        return {
            shiftAssigned: shiftData.assigned,
            shiftId: shiftData.shiftId,
            leaveEntriesCreated: leaveCount,
            onboardingCreated,
        };
    }
    /**
     * LIST EMPLOYEES WITH DATA SCOPING & FIELD-LEVEL SECURITY
     */
    static async listEmployees(tenantId, userContext, userPermissions, query, permissionScopes = {}) {
        const db = (0, tenant_context_1.getTenantDb)();
        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
        const skip = (page - 1) * limit;
        // FIX-002: NEVER trust client-supplied query.dataScope; derive strictly server-side (default non-admin -> SELF)
        const effectiveScope = (0, data_scope_1.resolveEffectiveEmployeeDataScope)(userContext, userPermissions, permissionScopes);
        const scopeFilter = (0, data_scope_1.buildDataScopeFilter)(effectiveScope, userContext, "employee");
        const where = {
            tenantId,
            ...scopeFilter,
        };
        if (query.search) {
            where.OR = [
                { firstName: { contains: query.search, mode: "insensitive" } },
                { lastName: { contains: query.search, mode: "insensitive" } },
                { employeeCode: { contains: query.search, mode: "insensitive" } },
                { email: { contains: query.search, mode: "insensitive" } },
                { position: { contains: query.search, mode: "insensitive" } },
            ];
        }
        if (query.branchId && query.branchId !== "all")
            where.branchId = query.branchId;
        if (query.departmentId && query.departmentId !== "all")
            where.departmentId = query.departmentId;
        if (query.designationId && query.designationId !== "all")
            where.designationId = query.designationId;
        if (query.status && query.status !== "all") {
            if (query.status === "inactive") {
                where.status = { not: "active" };
            }
            else if (query.status === "probation") {
                where.probationRecords = { some: { status: { in: ["active", "extended", "ongoing"] } } };
            }
            else {
                where.status = query.status;
            }
        }
        if (query.employmentType && query.employmentType !== "all")
            where.employmentType = query.employmentType;
        if (query.managerId)
            where.managerId = query.managerId;
        const sortBy = query.sortBy || "createdAt";
        const sortOrder = query.sortOrder === "asc" ? "asc" : "desc";
        // Base scope for counting tab tallies across the tenant (respecting selected org filters)
        const baseWhere = { tenantId, ...scopeFilter };
        if (query.branchId && query.branchId !== "all")
            baseWhere.branchId = query.branchId;
        if (query.departmentId && query.departmentId !== "all")
            baseWhere.departmentId = query.departmentId;
        if (query.designationId && query.designationId !== "all")
            baseWhere.designationId = query.designationId;
        if (query.employmentType && query.employmentType !== "all")
            baseWhere.employmentType = query.employmentType;
        const [total, rawEmployees, allCount, activeCount, inactiveCount, probationCount, terminatedCount] = await Promise.all([
            db.employee.count({ where }),
            db.employee.findMany({
                where,
                select: {
                    ...exports.EMPLOYEE_PHYSICAL_COLUMNS_SELECT,
                    department: { select: { id: true, name: true } },
                    branch: { select: { id: true, name: true, code: true } },
                    designation: { select: { id: true, name: true } },
                    manager: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
                    user: {
                        select: {
                            id: true,
                            email: true,
                            roles: {
                                where: { tenantId },
                                select: { id: true, role: true },
                            },
                            profile: { select: { avatarUrl: true } },
                        },
                    },
                },
                orderBy: { [sortBy]: sortOrder },
                skip,
                take: limit,
            }),
            db.employee.count({ where: baseWhere }),
            db.employee.count({ where: { ...baseWhere, status: "active" } }),
            db.employee.count({ where: { ...baseWhere, status: { not: "active" } } }),
            db.employee.count({ where: { ...baseWhere, probationRecords: { some: { status: { in: ["active", "extended", "ongoing"] } } } } }),
            db.employee.count({ where: { ...baseWhere, status: "terminated" } }),
        ]);
        // Apply Field-Level Security mask (explicitly passing canViewCompensation)
        const canViewSensitive = userContext.isTenantAdmin ||
            userContext.isSuperAdmin ||
            userContext.roles.some((r) => ["admin", "hr_admin", "HR Manager", "tenant_admin", "owner", "super_admin", "Workspace Admin"].includes(r)) ||
            userPermissions.includes("hr:employee:sensitive:read") ||
            userPermissions.includes("hrm.employees.salary.view") ||
            userPermissions.includes("hrm.payroll.view");
        const maskedEmployees = rawEmployees.map((emp) => (0, field_security_1.sanitizeSensitiveFields)(emp, {
            canViewSensitive,
            canViewCompensation: canViewSensitive || emp.id === userContext.employeeId,
            isSelf: emp.id === userContext.employeeId,
        }));
        // Attach allowed actions
        const withActions = (0, allowed_actions_1.attachAllowedActions)("Employee", maskedEmployees, userContext, userPermissions);
        const enrichedEmployees = withActions.map((emp) => ({
            ...emp,
            loginStatus: emp.userId ? "active" : "inactive",
            avatarUrl: emp.user?.profile?.avatarUrl || null,
        }));
        return {
            data: enrichedEmployees,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            statusCounts: {
                all: allCount,
                active: activeCount,
                inactive: inactiveCount,
                probation: probationCount,
                terminated: terminatedCount,
            },
        };
    }
    /**
     * EMPLOYEE 360 CONSOLIDATED PROFILE
     */
    static async getEmployee360(tenantId, employeeId, userContext, userPermissions) {
        const db = (0, tenant_context_1.getTenantDb)();
        const employee = await db.employee.findFirst({
            where: { id: employeeId, tenantId },
            select: {
                ...exports.EMPLOYEE_PHYSICAL_COLUMNS_SELECT,
                department: true,
                branch: {
                    select: {
                        id: true,
                        tenantId: true,
                        name: true,
                        code: true,
                        address: true,
                        phone: true,
                        email: true,
                        status: true,
                        createdAt: true,
                        updatedAt: true,
                    },
                },
                designation: true,
                manager: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        employeeCode: true,
                        email: true,
                        position: true,
                    },
                },
                subordinates: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        employeeCode: true,
                        position: true,
                        status: true,
                    },
                },
                user: {
                    select: {
                        id: true,
                        email: true,
                        roles: { select: { role: true } },
                        profile: {
                            select: {
                                id: true,
                                fullName: true,
                                avatarUrl: true,
                                phone: true,
                            },
                        },
                    },
                },
                companyDocuments: {
                    orderBy: { createdAt: "desc" },
                },
                generatedLetters: {
                    include: { template: true },
                    orderBy: { issuedAt: "desc" },
                },
                probationRecords: {
                    orderBy: { createdAt: "desc" },
                    take: 1,
                },
                shiftRosters: {
                    include: { shift: true },
                    orderBy: { rosterDate: "desc" },
                    take: 1,
                },
                employeeContracts: {
                    include: { contractType: true },
                    orderBy: { createdAt: "desc" },
                    take: 1,
                },
                changeRequests: {
                    orderBy: { createdAt: "desc" },
                    take: 10,
                },
                awards: {
                    include: { awardType: true },
                    orderBy: { awardDate: "desc" },
                },
                promotionRecords: {
                    orderBy: { promotionDate: "desc" },
                    take: 20,
                },
                transfers: {
                    orderBy: { effectiveDate: "desc" },
                    take: 20,
                },
                disciplinaryWarnings: {
                    include: { warningType: true },
                    orderBy: { warningDate: "desc" },
                    take: 20,
                },
                employeeExits: {
                    include: { checklists: true },
                    orderBy: { createdAt: "desc" },
                    take: 5,
                },
                attendance: {
                    orderBy: { date: "desc" },
                    take: 30,
                },
                leaveRequests: {
                    include: { leaveType: true },
                    orderBy: { createdAt: "desc" },
                    take: 20,
                },
                payslips: {
                    orderBy: { createdAt: "desc" },
                    take: 12,
                },
                assignedAssets: {
                    select: {
                        id: true,
                        name: true,
                        assetTag: true,
                        category: true,
                        serialNumber: true,
                        status: true,
                        condition: true,
                        assignedAt: true,
                    },
                    take: 20,
                },
                assignedTrainingTasks: {
                    include: { training: true },
                    take: 20,
                },
                courseEnrollments: {
                    include: { course: true },
                    take: 20,
                },
            },
        });
        if (!employee) {
            const notFoundErr = new Error("Employee not found in current workspace");
            notFoundErr.statusCode = 404;
            throw notFoundErr;
        }
        // FIX-003: Enforce server-side DataScope & canAccessRecord() to block intra-tenant IDOR
        const isSelf = employee.id === userContext.employeeId || employee.userId === userContext.userId;
        if (!isSelf) {
            const effectiveScope = (0, data_scope_1.resolveEffectiveEmployeeDataScope)(userContext, userPermissions, userContext?.permissionScopes || {});
            if (!(0, data_scope_1.canAccessRecord)({
                id: employee.id,
                employeeId: employee.id,
                departmentId: employee.departmentId,
                branchId: employee.branchId,
            }, effectiveScope, userContext)) {
                const forbiddenErr = new Error("Forbidden: You do not have permission to view this employee profile.");
                forbiddenErr.statusCode = 403;
                throw forbiddenErr;
            }
        }
        // Apply Field Security Mask
        const canViewSensitive = userContext.isTenantAdmin ||
            userContext.isSuperAdmin ||
            userContext.roles.some((r) => ["admin", "hr_admin", "HR Manager", "tenant_admin", "owner", "super_admin", "Workspace Admin"].includes(r)) ||
            userPermissions.includes("hr:employee:sensitive:read") ||
            userPermissions.includes("hrm.employees.salary.view") ||
            userPermissions.includes("hrm.payroll.view");
        const canViewCompensation = canViewSensitive || isSelf;
        const masked = (0, field_security_1.sanitizeSensitiveFields)(employee, {
            canViewSensitive,
            canViewCompensation,
            isSelf,
        });
        const metadata = await EmployeeService.getEmployeeMetadata(tenantId, employee.id);
        const resolvedShiftId = metadata.shiftId || employee.shiftRosters?.[0]?.shiftId || null;
        const resolvedPolicyId = metadata.attendancePolicyId || null;
        // Fetch related Audit Logs, Document Types, Shift, and Attendance Policy for complete 360 governance
        const [auditLogs, documentTypes, resolvedShift, resolvedAttendancePolicy] = await Promise.all([
            db.auditLog.findMany({
                where: { tenantId, entityType: "Employee", entityId: employee.id },
                select: {
                    id: true,
                    action: true,
                    actorId: true,
                    createdAt: true,
                    afterJson: true,
                },
                orderBy: { createdAt: "desc" },
                take: 20,
            }).catch(() => []),
            db.documentType.findMany({
                where: { tenantId, isActive: true },
                select: { id: true, name: true, code: true, isRequired: true },
                orderBy: { name: "asc" },
            }).catch(() => []),
            employee.shiftRosters?.[0]?.shift
                ? Promise.resolve(employee.shiftRosters[0].shift)
                : resolvedShiftId
                    ? db.shiftDefinition.findFirst({ where: { id: resolvedShiftId, tenantId } }).catch(() => null)
                    : Promise.resolve(null),
            resolvedPolicyId
                ? db.attendancePolicy.findFirst({ where: { id: resolvedPolicyId, tenantId } }).catch(() => null)
                : db.attendancePolicy.findFirst({ where: { tenantId, isDefault: true } }).catch(() => null),
        ]);
        let qualifications = [];
        try {
            qualifications = metadata.qualifications ? JSON.parse(metadata.qualifications) : [];
        }
        catch { }
        let workExperience = [];
        try {
            workExperience = metadata.workExperience ? JSON.parse(metadata.workExperience) : [];
        }
        catch { }
        let familyMembers = [];
        try {
            familyMembers = metadata.familyMembers ? JSON.parse(metadata.familyMembers) : [];
        }
        catch { }
        const resolvedRoles = Array.isArray(employee.user?.roles)
            ? employee.user.roles.map((r) => r.role).filter(Boolean)
            : [];
        const transformedEmployee = {
            ...masked,
            systemId: metadata.systemId || employee.id,
            bloodGroup: masked.bloodGroup || metadata.bloodGroup || null,
            maritalStatus: masked.maritalStatus || metadata.maritalStatus || null,
            district: masked.district || metadata.district || null,
            avatarUrl: employee.user?.profile?.avatarUrl || metadata.avatarUrl || null,
            addressLine1: masked.addressLine1 || metadata.addressLine1 || "",
            addressLine2: masked.addressLine2 || metadata.addressLine2 || "",
            city: masked.city || metadata.city || "",
            state: employee.state || metadata.state || "",
            country: metadata.country || "India",
            postalCode: masked.postalCode || metadata.postalCode || "",
            emergencyContactName: masked.emergencyContactName || metadata.emergencyContactName || "",
            emergencyContactRelationship: masked.emergencyContactRelationship || metadata.emergencyContactRelationship || "",
            emergencyContactRelationshipOther: metadata.emergencyContactRelationshipOther || "",
            emergencyContactPhone: masked.emergencyContactPhone || metadata.emergencyContactPhone || "",
            accountHolderName: metadata.accountHolderName || `${employee.firstName} ${employee.lastName}`,
            bicSwift: canViewSensitive || isSelf ? (metadata.bicSwift || employee.bankIfsc || "") : (masked.bankIfsc || null),
            taxPayerId: canViewSensitive || isSelf ? (metadata.taxPayerId || employee.pan || "") : (masked.pan || null),
            shiftId: resolvedShiftId,
            shift: resolvedShift,
            attendancePolicyId: resolvedAttendancePolicy?.id || resolvedPolicyId,
            attendancePolicy: resolvedAttendancePolicy,
            userRole: resolvedRoles[0] || metadata.userRole || (employee.userId ? "employee" : null),
            createLoginAccount: Boolean(employee.userId),
            onboardingNotes: metadata.onboardingNotes || "",
            qualifications,
            workExperience,
            familyMembers,
            auditLogs,
            documentTypes,
        };
        // Attach allowed actions
        const withActions = (0, allowed_actions_1.attachAllowedActions)("Employee", transformedEmployee, userContext, userPermissions);
        return withActions;
    }
    /**
     * EMPLOYEE IMPORT: DRY RUN VALIDATION
     */
    static async validateImportDryRun(tenantId, records) {
        const db = (0, tenant_context_1.getTenantDb)();
        // Preload tenant master caches for rapid validation
        const [existingEmployees, branches, departments, designations] = await Promise.all([
            db.employee.findMany({
                where: { tenantId },
                select: { employeeCode: true, email: true },
            }),
            db.branch.findMany({
                where: { tenantId },
                select: { id: true, name: true, code: true },
            }),
            db.department.findMany({
                where: { tenantId },
                select: { id: true, name: true },
            }),
            db.designation.findMany({
                where: { tenantId },
                select: { id: true, name: true },
            }),
        ]);
        const existingCodeSet = new Set(existingEmployees.map((e) => e.employeeCode.toLowerCase()));
        const existingEmailSet = new Set(existingEmployees.map((e) => e.email.toLowerCase()));
        const branchNameMap = new Map(branches.map((b) => [b.name.toLowerCase(), b.id]));
        const branchCodeMap = new Map(branches.filter((b) => b.code).map((b) => [b.code.toLowerCase(), b.id]));
        const deptMap = new Map(departments.map((d) => [d.name.toLowerCase(), d.id]));
        const desigMap = new Map(designations.map((d) => [d.name.toLowerCase(), d.id]));
        const validationErrors = [];
        const validRows = [];
        const batchCodeSet = new Set();
        const batchEmailSet = new Set();
        records.forEach((row, index) => {
            const rowNum = index + 1;
            const rowErrors = [];
            // Required fields
            const firstName = String(row.firstName || "").trim();
            const lastName = String(row.lastName || "").trim();
            const email = String(row.email || "").toLowerCase().trim();
            const code = String(row.employeeCode || row.code || "").trim();
            if (!firstName)
                rowErrors.push("First name is required");
            if (!lastName)
                rowErrors.push("Last name is required");
            if (!email) {
                rowErrors.push("Email is required");
            }
            else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                rowErrors.push("Invalid email format");
            }
            if (!code)
                rowErrors.push("Employee code is required");
            // Duplicate checks
            if (code) {
                const lowerCode = code.toLowerCase();
                if (existingCodeSet.has(lowerCode)) {
                    rowErrors.push(`Employee code '${code}' already exists in workspace`);
                }
                if (batchCodeSet.has(lowerCode)) {
                    rowErrors.push(`Duplicate employee code '${code}' within import batch`);
                }
                batchCodeSet.add(lowerCode);
            }
            if (email) {
                if (existingEmailSet.has(email)) {
                    rowErrors.push(`Email '${email}' already exists in workspace`);
                }
                if (batchEmailSet.has(email)) {
                    rowErrors.push(`Duplicate email '${email}' within import batch`);
                }
                batchEmailSet.add(email);
            }
            // Foreign key lookups
            let resolvedBranchId = null;
            if (row.branch) {
                const bKey = String(row.branch).toLowerCase().trim();
                resolvedBranchId = branchCodeMap.get(bKey) || branchNameMap.get(bKey) || null;
                if (!resolvedBranchId) {
                    rowErrors.push(`Branch '${row.branch}' not found`);
                }
            }
            let resolvedDeptId = null;
            if (row.department) {
                const dKey = String(row.department).toLowerCase().trim();
                resolvedDeptId = deptMap.get(dKey) || null;
                if (!resolvedDeptId) {
                    rowErrors.push(`Department '${row.department}' not found`);
                }
            }
            let resolvedDesigId = null;
            if (row.designation) {
                const dgKey = String(row.designation).toLowerCase().trim();
                resolvedDesigId = desigMap.get(dgKey) || null;
                if (!resolvedDesigId) {
                    rowErrors.push(`Designation '${row.designation}' not found`);
                }
            }
            if (rowErrors.length > 0) {
                rowErrors.forEach((msg) => {
                    validationErrors.push({ row: rowNum, field: "general", message: msg });
                });
            }
            else {
                validRows.push({
                    firstName,
                    lastName,
                    email,
                    employeeCode: code,
                    phone: row.phone || null,
                    position: row.position || null,
                    branchId: resolvedBranchId,
                    departmentId: resolvedDeptId,
                    designationId: resolvedDesigId,
                    employmentType: row.employmentType || "full_time",
                    status: row.status || "active",
                    salary: row.salary || null,
                    joinedAt: row.joinedAt || row.joinDate || new Date().toISOString(),
                    pan: row.pan || null,
                    aadhaar: row.aadhaar || null,
                    bankAccount: row.bankAccount || null,
                    bankIfsc: row.bankIfsc || null,
                });
            }
        });
        return {
            totalRecords: records.length,
            validCount: validRows.length,
            errorCount: validationErrors.length,
            errors: validationErrors,
            preview: validRows.slice(0, 10),
            canCommit: validationErrors.length === 0 && validRows.length > 0,
            validatedRows: validRows,
        };
    }
    /**
     * EMPLOYEE IMPORT: COMMIT CONFIRMED BATCH
     */
    static async commitImport(tenantId, actorId, validatedRows) {
        const db = (0, tenant_context_1.getTenantDb)();
        let importedCount = 0;
        for (const record of validatedRows) {
            await EmployeeService.createEmployeeAtomic(tenantId, actorId, {
                ...record,
                createLoginAccount: true,
            });
            importedCount++;
        }
        return {
            success: true,
            importedCount,
        };
    }
    /**
     * Helper to fetch employee extended metadata stored in custom field values
     */
    static async getEmployeeMetadata(tenantId, employeeId) {
        const db = (0, tenant_context_1.getTenantDb)();
        try {
            const values = await db.customFieldValue.findMany({
                where: { tenantId, entityId: employeeId },
                include: { customField: true },
            });
            const result = {};
            for (const v of values) {
                if (v.customField?.label) {
                    result[v.customField.label] = v.value || "";
                }
            }
            return result;
        }
        catch (err) {
            console.warn("[getEmployeeMetadata Warning]:", err);
            return {};
        }
    }
    /**
     * Helper to persist employee extended metadata into custom field values (M-P0-21: batched queries instead of 44+ sequential calls)
     */
    static async setEmployeeMetadata(tenantId, employeeId, metadata) {
        const entries = Object.entries(metadata).filter(([, val]) => val !== undefined);
        if (entries.length === 0)
            return;
        const db = (0, tenant_context_1.getTenantDb)();
        try {
            const keys = entries.map(([key]) => key);
            // 1. Fetch all existing CustomField definitions in one query
            const existingFields = await db.customField.findMany({
                where: { tenantId, module: "EMPLOYEE", label: { in: keys } },
                select: { id: true, label: true },
            });
            const fieldByLabel = new Map(existingFields.map((f) => [f.label, f.id]));
            // 2. Batch-create any missing CustomField definitions
            const missingKeys = keys.filter((k) => !fieldByLabel.has(k));
            if (missingKeys.length > 0) {
                await db.customField.createMany({
                    data: missingKeys.map((label) => ({
                        tenantId,
                        module: "EMPLOYEE",
                        label,
                        fieldType: "text",
                        status: "active",
                    })),
                    skipDuplicates: true,
                });
                const createdFields = await db.customField.findMany({
                    where: { tenantId, module: "EMPLOYEE", label: { in: missingKeys } },
                    select: { id: true, label: true },
                });
                for (const f of createdFields) {
                    fieldByLabel.set(f.label, f.id);
                }
            }
            const resolvedPairs = entries
                .map(([key, val]) => ({
                customFieldId: fieldByLabel.get(key),
                value: val === null ? "" : String(val),
            }))
                .filter((p) => Boolean(p.customFieldId));
            if (resolvedPairs.length === 0)
                return;
            // 3. Fetch existing values for this employee in one query
            const existingValues = await db.customFieldValue.findMany({
                where: {
                    tenantId,
                    entityId: employeeId,
                    customFieldId: { in: resolvedPairs.map((p) => p.customFieldId) },
                },
                select: { customFieldId: true },
            });
            const existingFieldIds = new Set(existingValues.map((v) => v.customFieldId));
            const toCreate = resolvedPairs.filter((p) => !existingFieldIds.has(p.customFieldId));
            const toUpdate = resolvedPairs.filter((p) => existingFieldIds.has(p.customFieldId));
            // 4. Bulk insert new values & parallel-update any existing values
            if (toCreate.length > 0) {
                await db.customFieldValue.createMany({
                    data: toCreate.map((p) => ({
                        tenantId,
                        customFieldId: p.customFieldId,
                        entityId: employeeId,
                        value: p.value,
                    })),
                    skipDuplicates: true,
                });
            }
            if (toUpdate.length > 0) {
                await Promise.all(toUpdate.map((p) => db.customFieldValue.update({
                    where: {
                        customFieldId_entityId: {
                            customFieldId: p.customFieldId,
                            entityId: employeeId,
                        },
                    },
                    data: { value: p.value },
                })));
            }
        }
        catch (err) {
            console.warn("[setEmployeeMetadata Batch Warning]:", err);
        }
    }
    /**
     * UPDATE EMPLOYEE
     * Updates an existing employee with comprehensive validation, role authorization,
     * sensitive financial field enforcement, avatar/password updates, and metadata persistence.
     */
    static async updateEmployee(tenantId, actorId, employeeId, input, userContext, userPermissions) {
        const db = (0, tenant_context_1.getTenantDb)();
        // 1. Employee existence check
        const existing = await db.employee.findFirst({
            where: { id: employeeId, tenantId },
            select: {
                ...exports.EMPLOYEE_PHYSICAL_COLUMNS_SELECT,
                department: true,
                branch: {
                    select: {
                        id: true,
                        tenantId: true,
                        name: true,
                        code: true,
                        address: true,
                        phone: true,
                        email: true,
                        status: true,
                        createdAt: true,
                        updatedAt: true,
                    },
                },
                designation: true,
                user: { include: { profile: true } },
            },
        });
        if (!existing) {
            const err = new Error("Employee not found in current workspace");
            err.statusCode = 404;
            throw err;
        }
        // 2. Role authorization check: Employees cannot edit employee records
        const isEmployeeRoleOnly = userContext.roles.length === 1 && userContext.roles[0] === "employee";
        if (isEmployeeRoleOnly) {
            const err = new Error("Forbidden: Employees are not permitted to edit employee records.");
            err.statusCode = 403;
            throw err;
        }
        // 3. Validation: Code uniqueness within tenant (excluding this employee)
        if (input.employeeCode && input.employeeCode.trim() !== existing.employeeCode) {
            const codeDuplicate = await db.employee.findFirst({
                where: {
                    tenantId,
                    employeeCode: input.employeeCode.trim(),
                    id: { not: employeeId },
                },
            });
            if (codeDuplicate) {
                const err = new Error(`An employee with code '${input.employeeCode}' already exists in this workspace.`);
                err.statusCode = 400;
                throw err;
            }
        }
        // 4. Validation: Email uniqueness & format (excluding this employee)
        if (input.email && input.email.toLowerCase().trim() !== existing.email.toLowerCase()) {
            const emailTrimmed = input.email.toLowerCase().trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
                const err = new Error("Invalid email format");
                err.statusCode = 400;
                throw err;
            }
            const emailDuplicate = await db.employee.findFirst({
                where: {
                    tenantId,
                    email: emailTrimmed,
                    id: { not: employeeId },
                },
            });
            if (emailDuplicate) {
                const err = new Error(`An employee with email '${input.email}' already exists in this workspace.`);
                err.statusCode = 400;
                throw err;
            }
        }
        // 5. Validation: Foreign keys belong to tenant
        if (input.branchId && input.branchId !== existing.branchId) {
            const branch = await db.branch.findFirst({ where: { id: input.branchId, tenantId } });
            if (!branch) {
                const err = new Error("Selected branch does not belong to this workspace.");
                err.statusCode = 400;
                throw err;
            }
        }
        if (input.departmentId && input.departmentId !== existing.departmentId) {
            const dept = await db.department.findFirst({ where: { id: input.departmentId, tenantId } });
            if (!dept) {
                const err = new Error("Selected department does not belong to this workspace.");
                err.statusCode = 400;
                throw err;
            }
        }
        if (input.designationId && input.designationId !== existing.designationId) {
            const desig = await db.designation.findFirst({ where: { id: input.designationId, tenantId } });
            if (!desig) {
                const err = new Error("Selected designation does not belong to this workspace.");
                err.statusCode = 400;
                throw err;
            }
        }
        // 5b. Validation: Reporting hierarchy & manager
        const targetManagerId = input.managerId !== undefined ? input.managerId : input.reportingToId;
        if (targetManagerId !== undefined) {
            const cleanMgrId = targetManagerId === "" ? null : targetManagerId;
            if (cleanMgrId !== existing.managerId) {
                const hierarchyCheck = await (0, reporting_hierarchy_validator_1.validateReportingHierarchy)(tenantId, employeeId, cleanMgrId, db);
                if (!hierarchyCheck.valid) {
                    const err = new Error(hierarchyCheck.error);
                    err.statusCode = 400;
                    throw err;
                }
            }
        }
        // 6. Sensitive Financial & Statutory authorization check
        const hasSensitivePermission = userPermissions.includes("hr:employee:sensitive:write") ||
            userPermissions.includes("hr:sensitive:write") ||
            userPermissions.includes("hrm.sensitive.edit") ||
            userContext.isSuperAdmin ||
            userContext.roles.includes("super_admin") ||
            ((userContext.isTenantAdmin || userContext.roles.includes("admin") || userContext.roles.includes("Workspace Admin") || userContext.roles.includes("hr_admin") || userContext.roles.includes("HR Manager")) &&
                (userPermissions.length === 0 || userPermissions.includes("hr:employee:sensitive:write") || userPermissions.includes("hrm.sensitive.edit")));
        const currentMeta = await EmployeeService.getEmployeeMetadata(tenantId, employeeId);
        const sensitiveFieldsToCheck = [
            { name: "salary", cur: existing.salary ? String(existing.salary) : "", inputVal: input.salary },
            { name: "bankName", cur: existing.bankName || "", inputVal: input.bankName },
            { name: "bankAccount", cur: existing.bankAccount || "", inputVal: input.bankAccount },
            { name: "bankIfsc", cur: existing.bankIfsc || currentMeta.bicSwift || "", inputVal: input.bicSwift || input.bankIfsc },
            { name: "bankBranch", cur: existing.bankBranch || "", inputVal: input.bankBranch },
            { name: "pan", cur: existing.pan || currentMeta.taxPayerId || "", inputVal: input.taxPayerId || input.pan },
            { name: "accountHolderName", cur: currentMeta.accountHolderName || "", inputVal: input.accountHolderName },
        ];
        const isModifyingSensitive = sensitiveFieldsToCheck.some((s) => {
            if (s.inputVal === undefined)
                return false;
            const cleanInput = s.inputVal === null ? "" : String(s.inputVal).trim();
            const cleanCur = s.cur.trim();
            return cleanInput !== "" && cleanInput !== cleanCur;
        });
        if (isModifyingSensitive && !hasSensitivePermission) {
            const err = new Error("Forbidden: You do not have explicit permission (hr:employee:sensitive:write) to modify sensitive financial or banking records.");
            err.statusCode = 403;
            throw err;
        }
        // 7. Atomic Execution
        const isReactivation = existing.status === "terminated" &&
            input.status !== undefined &&
            input.status !== "terminated";
        const updatedEmp = await db.$transaction(async (tx) => {
            // FIX-075: Enforce workspace seat-limit atomically on employee reactivation
            if (isReactivation) {
                await (0, workspace_policy_service_1.lockWorkspaceCapacity)(tx, tenantId, "employees", 1);
            }
            const updateData = {};
            if (input.firstName !== undefined)
                updateData.firstName = input.firstName.trim();
            if (input.lastName !== undefined)
                updateData.lastName = input.lastName.trim();
            if (input.employeeCode !== undefined)
                updateData.employeeCode = input.employeeCode.trim();
            if (input.email !== undefined)
                updateData.email = input.email.toLowerCase().trim();
            if (input.phone !== undefined)
                updateData.phone = (0, employee_schema_1.normalizePhoneE164)(input.phone);
            if (input.dateOfBirth !== undefined)
                updateData.dateOfBirth = input.dateOfBirth ? new Date(input.dateOfBirth) : null;
            if (input.gender !== undefined)
                updateData.gender = input.gender || null;
            if (input.position !== undefined)
                updateData.position = input.position ? String(input.position).trim() : null;
            if (input.branchId !== undefined)
                updateData.branchId = input.branchId || null;
            if (input.departmentId !== undefined)
                updateData.departmentId = input.departmentId || null;
            if (input.designationId !== undefined)
                updateData.designationId = input.designationId || null;
            if (targetManagerId !== undefined)
                updateData.managerId = targetManagerId === "" ? null : (targetManagerId || null);
            if (input.joinedAt !== undefined)
                updateData.joinedAt = input.joinedAt ? new Date(input.joinedAt) : null;
            if (input.employmentType !== undefined)
                updateData.employmentType = input.employmentType;
            if (input.employmentCategory !== undefined)
                updateData.employmentCategory = input.employmentCategory || null;
            if (input.contractEndDate !== undefined) {
                updateData.contractEndDate = input.contractEndDate ? new Date(input.contractEndDate) : null;
            }
            if (input.status !== undefined)
                updateData.status = input.status;
            if (input.state !== undefined)
                updateData.state = input.state || null;
            if (input.maritalStatus !== undefined)
                updateData.maritalStatus = input.maritalStatus || null;
            if (input.bloodGroup !== undefined)
                updateData.bloodGroup = input.bloodGroup || null;
            if (input.addressLine1 !== undefined)
                updateData.addressLine1 = input.addressLine1 || null;
            if (input.addressLine2 !== undefined)
                updateData.addressLine2 = input.addressLine2 || null;
            if (input.city !== undefined)
                updateData.city = input.city || null;
            if (input.district !== undefined)
                updateData.district = input.district || null;
            if (input.postalCode !== undefined)
                updateData.postalCode = input.postalCode || null;
            if (input.emergencyContactName !== undefined)
                updateData.emergencyContactName = input.emergencyContactName || null;
            if (input.emergencyContactRelationship !== undefined)
                updateData.emergencyContactRelationship = input.emergencyContactRelationship || null;
            if (input.emergencyContactPhone !== undefined)
                updateData.emergencyContactPhone = (0, employee_schema_1.normalizePhoneE164)(input.emergencyContactPhone) || null;
            if (hasSensitivePermission) {
                if (input.salary !== undefined) {
                    updateData.salary = input.salary !== null && input.salary !== "" ? String(input.salary) : null;
                }
                if (input.bankName !== undefined)
                    updateData.bankName = input.bankName || null;
                if (input.bankAccount !== undefined)
                    updateData.bankAccount = input.bankAccount || null;
                if (input.bicSwift !== undefined || input.bankIfsc !== undefined) {
                    updateData.bankIfsc = input.bicSwift || input.bankIfsc || null;
                }
                if (input.bankBranch !== undefined)
                    updateData.bankBranch = input.bankBranch || null;
                if (input.taxPayerId !== undefined || input.pan !== undefined) {
                    updateData.pan = input.taxPayerId || input.pan || null;
                }
                if (input.aadhaar !== undefined)
                    updateData.aadhaar = input.aadhaar || null;
                if (input.uan !== undefined)
                    updateData.uan = input.uan || null;
                if (input.esiNumber !== undefined)
                    updateData.esiNumber = input.esiNumber || null;
                if (input.pfNumber !== undefined)
                    updateData.pfNumber = input.pfNumber || null;
                if (input.taxRegime !== undefined)
                    updateData.taxRegime = input.taxRegime === "old" ? "old" : "new";
                if (input.pfEligible !== undefined)
                    updateData.pfEligible = Boolean(input.pfEligible);
                if (input.esiEligible !== undefined)
                    updateData.esiEligible = Boolean(input.esiEligible);
                if (input.ptEligible !== undefined)
                    updateData.ptEligible = Boolean(input.ptEligible);
                if (input.tdsEligible !== undefined)
                    updateData.tdsEligible = Boolean(input.tdsEligible);
            }
            // FIX-017 Phase 4: Dual-write updated PII fields into encrypted & blind-index columns
            Object.assign(updateData, (0, pii_encryption_1.buildEmployeePiiDualWriteData)(tenantId, updateData));
            const emp = await tx.employee.update({
                where: { id: employeeId },
                data: updateData,
                select: {
                    ...exports.EMPLOYEE_PHYSICAL_COLUMNS_SELECT,
                    department: true,
                    branch: true,
                    designation: true,
                },
            });
            // Update User password, email (FIX-075 sync), and avatar if user exists
            if (existing.userId) {
                const userUpdateData = {};
                if (input.password && input.password.trim().length > 0) {
                    userUpdateData.passwordHash = await (0, password_worker_pool_1.hashPasswordQueued)(input.password.trim());
                }
                if (updateData.email && updateData.email !== existing.user?.email?.toLowerCase().trim()) {
                    const emailConflict = await tx.user.findUnique({
                        where: { email: updateData.email },
                        select: { id: true },
                    });
                    if (emailConflict && emailConflict.id !== existing.userId) {
                        const err = new Error(`Login email '${updateData.email}' is already associated with another user account.`);
                        err.statusCode = 409;
                        throw err;
                    }
                    userUpdateData.email = updateData.email;
                }
                if (Object.keys(userUpdateData).length > 0) {
                    await tx.user.update({
                        where: { id: existing.userId },
                        data: userUpdateData,
                    });
                    (0, auth_1.invalidateAuthCache)(existing.userId, tenantId);
                }
                const profileData = {};
                if (input.firstName !== undefined || input.lastName !== undefined) {
                    const fn = input.firstName !== undefined ? input.firstName.trim() : existing.firstName;
                    const ln = input.lastName !== undefined ? input.lastName.trim() : existing.lastName;
                    profileData.fullName = `${fn} ${ln}`.trim();
                }
                if (userUpdateData.email)
                    profileData.email = userUpdateData.email;
                if (input.phone !== undefined)
                    profileData.phone = input.phone || null;
                if (input.avatarUrl !== undefined)
                    profileData.avatarUrl = input.avatarUrl || null;
                if (Object.keys(profileData).length > 0) {
                    try {
                        await tx.profile.upsert({
                            where: { userId: existing.userId },
                            create: {
                                userId: existing.userId,
                                tenantId,
                                ...profileData,
                            },
                            update: {
                                tenantId,
                                ...profileData,
                            },
                        });
                    }
                    catch (profileErr) {
                        console.warn("Profile synchronization non-fatal warning:", profileErr.message);
                    }
                }
            }
            // FIX-075: Revoke all active device sessions immediately when employee transitions to terminated
            if (existing.userId && updateData.status === "terminated" && existing.status !== "terminated") {
                await tx.deviceSession.updateMany({
                    where: { userId: existing.userId, revoked: false },
                    data: { revoked: true, revokedAt: new Date() },
                });
            }
            // Upsert Shift Roster if shiftId provided
            if (input.shiftId) {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                await tx.shiftRoster.upsert({
                    where: {
                        tenantId_employeeId_rosterDate: {
                            tenantId,
                            employeeId,
                            rosterDate: today,
                        },
                    },
                    create: {
                        tenantId,
                        employeeId,
                        shiftId: input.shiftId,
                        rosterDate: today,
                    },
                    update: {
                        shiftId: input.shiftId,
                    },
                });
            }
            // Attach any inline documents if provided
            if (input.documents && input.documents.length > 0) {
                for (const doc of input.documents) {
                    const docCategory = doc.category || doc.documentType || "Employment Contract";
                    const rawUrl = doc.mediaUrl || doc.fileUrl || null;
                    if (doc.fileName || (typeof rawUrl === "string" && rawUrl.startsWith("data:"))) {
                        const check = (0, document_upload_validation_1.validateDocumentUploadPayload)({
                            category: docCategory,
                            fileName: doc.fileName || undefined,
                            fileUrl: typeof rawUrl === "string" ? rawUrl : undefined,
                        });
                        if (!check.valid) {
                            throw new Error(check.error || "Invalid employee document upload.");
                        }
                    }
                    const randomCode = Math.floor(1000 + Math.random() * 9000);
                    await tx.companyDocument.create({
                        data: {
                            tenantId,
                            employeeId,
                            documentCode: `DOC-${randomCode}`,
                            title: doc.title,
                            category: docCategory,
                            fileName: doc.fileName || `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`,
                            fileUrl: rawUrl,
                            fileSize: "1.2 MB",
                            fileType: "application/pdf",
                            status: "verified",
                            requiresSignature: false,
                            expiryDate: doc.expiryDate ? new Date(doc.expiryDate) : null,
                        },
                    });
                }
            }
            // Audit log mutation
            await audit_service_1.AuditService.logMutation({
                tenantId,
                actorId,
                action: "EMPLOYEE_UPDATE",
                entityType: "Employee",
                entityId: employeeId,
                oldState: {
                    employeeCode: existing.employeeCode,
                    email: existing.email,
                    status: existing.status,
                    branchId: existing.branchId,
                    departmentId: existing.departmentId,
                    designationId: existing.designationId,
                },
                newState: {
                    employeeCode: emp.employeeCode,
                    email: emp.email,
                    status: emp.status,
                    branchId: emp.branchId,
                    departmentId: emp.departmentId,
                    designationId: emp.designationId,
                },
            }, tx);
            // Outbox event
            await outbox_service_1.OutboxService.createOutboxEvent({
                tenantId,
                eventType: "employee.updated",
                entityType: "Employee",
                entityId: employeeId,
                actorId,
                payload: {
                    id: employeeId,
                    employeeCode: emp.employeeCode,
                    name: `${emp.firstName} ${emp.lastName}`,
                    email: emp.email,
                    department: emp.department?.name,
                    branch: emp.branch?.name,
                },
            }, tx);
            return emp;
        });
        // 8. Persist Contact & Extended fields in CustomFieldValues
        const metaUpdates = {
            bloodGroup: input.bloodGroup,
            avatarUrl: input.avatarUrl,
            addressLine1: input.addressLine1,
            addressLine2: input.addressLine2,
            city: input.city,
            district: input.district,
            state: input.state,
            country: input.country,
            postalCode: input.postalCode,
            emergencyContactName: input.emergencyContactName,
            emergencyContactRelationship: input.emergencyContactRelationship,
            emergencyContactRelationshipOther: input.emergencyContactRelationshipOther,
            emergencyContactPhone: input.emergencyContactPhone,
            shiftId: input.shiftId,
            attendancePolicyId: input.attendancePolicyId,
        };
        if (hasSensitivePermission) {
            if (input.accountHolderName !== undefined)
                metaUpdates.accountHolderName = input.accountHolderName;
            if (input.bicSwift !== undefined)
                metaUpdates.bicSwift = input.bicSwift;
            if (input.taxPayerId !== undefined)
                metaUpdates.taxPayerId = input.taxPayerId;
        }
        await EmployeeService.setEmployeeMetadata(tenantId, employeeId, metaUpdates);
        // Phase 3B: Post-commit SCIM outbound provisioning sync on employee update (fail-safe)
        try {
            await (0, supergroups_service_1.dispatchLifecycleProvisioningEvent)(tenantId, "employee.updated", updatedEmp || { ...existing, id: employeeId });
        }
        catch {
            // Fail-safe: never block employee profile updates
        }
        // 9. Return fresh 360 profile
        return await EmployeeService.getEmployee360(tenantId, employeeId, userContext, userPermissions);
    }
    /**
     * CHANGE EMPLOYEE PASSWORD
     * Securely updates an employee's authentication credential using bcrypt (10 rounds).
     * Validates permissions, tenant isolation, password policy, and logs an audit record.
     * Zero plaintext password storage, zero credential leakage.
     */
    static async changeEmployeePassword(tenantId, actorId, employeeId, newPassword, userContext) {
        const db = (0, tenant_context_1.getTenantDb)();
        // 1. Password policy validation (must be at least 6 characters)
        if (!newPassword || typeof newPassword !== "string" || newPassword.trim().length < 6) {
            const err = new Error("Password must be at least 6 characters long.");
            err.statusCode = 400;
            throw err;
        }
        // 2. Fetch employee with tenant isolation
        const employee = await db.employee.findFirst({
            where: { id: employeeId, tenantId },
            select: {
                ...exports.EMPLOYEE_PHYSICAL_COLUMNS_SELECT,
                user: {
                    include: {
                        roles: { where: { tenantId } },
                    },
                },
            },
        });
        if (!employee) {
            const err = new Error("Employee not found in current workspace.");
            err.statusCode = 404;
            throw err;
        }
        // 3. Authorization check: caller must have administrative permissions or be the employee
        const canManage = userContext.roles.some((r) => ["admin", "hr_admin", "super_admin", "Workspace Admin", "tenant_admin"].includes(r)) || (userContext.employeeId === employeeId);
        if (!canManage) {
            const err = new Error("Forbidden: You do not have permission to change this employee's password.");
            err.statusCode = 403;
            throw err;
        }
        // 4. Protect super admins from non-super admins
        const isCallerSuperAdmin = userContext.roles.includes("super_admin");
        if (employee.user?.roles?.some((r) => r.role === "super_admin") && !isCallerSuperAdmin) {
            const err = new Error("Forbidden: Cannot reset Super Administrator password.");
            err.statusCode = 403;
            throw err;
        }
        // 5. Hash password with Argon2id via worker pool
        const passwordHash = await (0, password_worker_pool_1.hashPasswordQueued)(newPassword.trim());
        // 6. Transactional update or provisioning
        await db.$transaction(async (tx) => {
            let targetUserId = employee.userId;
            if (!targetUserId) {
                // Provision new user login account
                targetUserId = await (0, auth_helpers_1.provisionEmployeeUser)(tx, {
                    tenantId,
                    email: employee.email,
                    firstName: employee.firstName,
                    lastName: employee.lastName,
                    phone: employee.phone,
                    password: newPassword.trim(),
                    employeeId: employee.id,
                });
                await tx.employee.update({
                    where: { id: employeeId },
                    data: { userId: targetUserId },
                    select: { id: true, userId: true },
                });
            }
            else {
                const normalizedEmail = employee.email ? employee.email.toLowerCase().trim() : null;
                const userUpdateData = { passwordHash };
                // Sync User.email with Employee.email if the employee's email was updated after creation
                if (normalizedEmail && employee.user?.email?.toLowerCase().trim() !== normalizedEmail) {
                    const emailConflict = await tx.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } });
                    if (!emailConflict || emailConflict.id === targetUserId) {
                        userUpdateData.email = normalizedEmail;
                    }
                }
                // Update existing user's passwordHash (and synced email)
                await tx.user.update({
                    where: { id: targetUserId },
                    data: userUpdateData,
                });
                // Ensure user has profile (with synced email) and employee role in this tenant
                await tx.profile.upsert({
                    where: { userId: targetUserId },
                    create: {
                        userId: targetUserId,
                        tenantId,
                        fullName: `${employee.firstName} ${employee.lastName}`.trim(),
                        email: normalizedEmail || employee.email,
                    },
                    update: {
                        tenantId,
                        ...(userUpdateData.email ? { email: userUpdateData.email } : {}),
                        fullName: `${employee.firstName} ${employee.lastName}`.trim() || undefined,
                    },
                });
                const existingRole = await tx.userRole.findFirst({
                    where: { userId: targetUserId, tenantId },
                });
                if (!existingRole) {
                    await tx.userRole.create({
                        data: { userId: targetUserId, tenantId, role: "employee" },
                    });
                }
                await tx.userRole.upsert({
                    where: {
                        userId_role_tenantId: {
                            userId: targetUserId,
                            role: "employee",
                            tenantId,
                        },
                    },
                    create: {
                        userId: targetUserId,
                        role: "employee",
                        tenantId,
                    },
                    update: {},
                });
            }
        });
        // 7. Audit log (never log password or hash)
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId,
            action: "EMPLOYEE_PASSWORD_RESET",
            entityType: "Employee",
            entityId: employeeId,
            metadata: {
                employeeCode: employee.employeeCode,
                employeeName: `${employee.firstName} ${employee.lastName}`.trim(),
                email: employee.email,
            },
        });
        return {
            success: true,
            message: `Password successfully updated for ${employee.firstName} ${employee.lastName}.`,
        };
    }
    /**
     * TOGGLE EMPLOYEE ACCOUNT STATUS
     * Activates or deactivates an employee's login access in this workspace.
     * Does NOT alter employment status (active / on_leave / terminated), salary, attendance, or payroll.
     * Enforces self-deactivation protection, Super Admin protection, and logs an audit trail.
     */
    static async toggleEmployeeAccountStatus(tenantId, actorId, employeeId, userContext) {
        const db = (0, tenant_context_1.getTenantDb)();
        // 1. Fetch employee with tenant isolation
        const employee = await db.employee.findFirst({
            where: { id: employeeId, tenantId },
            select: {
                ...exports.EMPLOYEE_PHYSICAL_COLUMNS_SELECT,
                user: {
                    include: {
                        roles: { where: { tenantId } },
                    },
                },
            },
        });
        if (!employee) {
            const err = new Error("Employee not found in current workspace.");
            err.statusCode = 404;
            throw err;
        }
        // 2. Authorization check
        const canManage = userContext.roles.some((r) => ["admin", "hr_admin", "super_admin", "Workspace Admin", "tenant_admin"].includes(r));
        if (!canManage) {
            const err = new Error("Forbidden: You do not have permission to toggle employee account status.");
            err.statusCode = 403;
            throw err;
        }
        // 3. Prevent self-deactivation
        if (employee.userId && employee.userId === actorId) {
            const err = new Error("You cannot deactivate your own administrative login account.");
            err.statusCode = 400;
            throw err;
        }
        // 4. Protect super admins
        if (employee.user?.roles?.some((r) => r.role === "super_admin")) {
            const err = new Error("Super Administrator accounts cannot be modified or deactivated.");
            err.statusCode = 403;
            throw err;
        }
        const isCurrentlyActive = Boolean(employee.userId);
        const targetStatus = isCurrentlyActive ? "inactive" : "active";
        await db.$transaction(async (tx) => {
            if (targetStatus === "inactive") {
                // Deactivate: remove tenant roles & role assignments, and unlink userId
                if (employee.userId) {
                    await tx.deviceSession.updateMany({
                        where: { userId: employee.userId, revoked: false },
                        data: { revoked: true, revokedAt: new Date() },
                    });
                    await tx.userRole.deleteMany({
                        where: {
                            userId: employee.userId,
                            tenantId,
                        },
                    });
                    await tx.userRoleAssignment.deleteMany({
                        where: {
                            userId: employee.userId,
                            tenantId,
                        },
                    });
                    await tx.employee.update({
                        where: { id: employeeId },
                        data: { userId: null },
                        select: { id: true, userId: true },
                    });
                    (0, auth_1.invalidateAuthCache)(employee.userId, tenantId);
                }
            }
            else {
                // Activate: provision if missing or restore userRole
                let targetUserId = employee.userId;
                if (!targetUserId) {
                    const existingUser = await tx.user.findUnique({
                        where: { email: employee.email.toLowerCase().trim() },
                    });
                    if (existingUser) {
                        const linkedOther = await tx.employee.findFirst({
                            where: {
                                tenantId,
                                userId: existingUser.id,
                                id: { not: employeeId },
                            },
                            select: { id: true, firstName: true, lastName: true, employeeCode: true },
                        });
                        if (linkedOther) {
                            const err = new Error(`This user account (${existingUser.email}) is already assigned to employee ${linkedOther.firstName} ${linkedOther.lastName} (${linkedOther.employeeCode}). Each employee must have an independent login account.`);
                            err.statusCode = 409;
                            err.code = "EMPLOYEE_USER_CONFLICT";
                            throw err;
                        }
                        targetUserId = existingUser.id;
                    }
                    else {
                        targetUserId = await (0, auth_helpers_1.provisionEmployeeUser)(tx, {
                            tenantId,
                            email: employee.email,
                            firstName: employee.firstName,
                            lastName: employee.lastName,
                            phone: employee.phone,
                            employeeId: employee.id,
                        });
                    }
                    await tx.employee.update({
                        where: { id: employeeId },
                        data: { userId: targetUserId },
                        select: { id: true, userId: true },
                    });
                }
                await tx.userRole.upsert({
                    where: {
                        userId_role_tenantId: {
                            userId: targetUserId,
                            role: "employee",
                            tenantId,
                        },
                    },
                    create: {
                        userId: targetUserId,
                        role: "employee",
                        tenantId,
                    },
                    update: {},
                });
                await tx.profile.upsert({
                    where: { userId: targetUserId },
                    create: {
                        userId: targetUserId,
                        tenantId,
                        fullName: `${employee.firstName} ${employee.lastName}`.trim(),
                        email: employee.email,
                    },
                    update: {
                        tenantId,
                    },
                });
            }
        });
        // Audit log
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId,
            action: targetStatus === "inactive" ? "EMPLOYEE_ACCOUNT_DEACTIVATED" : "EMPLOYEE_ACCOUNT_ACTIVATED",
            entityType: "Employee",
            entityId: employeeId,
            oldState: {
                loginStatus: isCurrentlyActive ? "active" : "inactive",
            },
            newState: {
                loginStatus: targetStatus,
            },
            metadata: {
                employeeCode: employee.employeeCode,
                employeeName: `${employee.firstName} ${employee.lastName}`.trim(),
                email: employee.email,
            },
        });
        return {
            success: true,
            loginStatus: targetStatus,
            message: `Login account access for ${employee.firstName} ${employee.lastName} has been ${targetStatus === "active" ? "activated" : "deactivated"}.`,
        };
    }
}
exports.EmployeeService = EmployeeService;
