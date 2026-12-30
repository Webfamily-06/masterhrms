"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.publicPreboardingRouter = exports.hrPreboardingRouter = void 0;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const media_service_1 = require("../services/media/media.service");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_1 = require("../context/tenant-context");
const prisma_1 = require("../prisma");
const audit_service_1 = require("../services/audit.service");
const auth_helpers_1 = require("../lib/auth-helpers");
const password_worker_pool_1 = require("../lib/password-worker-pool");
const leave_service_1 = require("../services/leave.service");
const pii_encryption_1 = require("../lib/pii-encryption");
const preboarding_verification_service_1 = require("../services/preboarding-verification.service");
const pagination_1 = require("../lib/pagination");
const HR_PREBOARD_ROLES = [
    "super_admin",
    "tenant_admin",
    "company_admin",
    "hr_admin",
    "hr_manager",
    "hr",
    "recruiter",
];
function requirePreboardAdmin(req, res, next) {
    const roles = req.user?.roles || [];
    if (roles.some((r) => HR_PREBOARD_ROLES.includes(r)))
        return next();
    return res.status(403).json({ error: "Forbidden: HR or Recruiter role required." });
}
async function refreshCaseProgress(db, caseId) {
    const rec = await db.preboardingCase.findUnique({
        where: { id: caseId },
        include: { documents: true, checks: true },
    });
    if (!rec)
        return null;
    const progress = (0, preboarding_verification_service_1.computePreboardingProgress)({
        personalDetailsJson: rec.personalDetailsJson,
        documents: rec.documents || [],
        checks: rec.checks || [],
        esignStatus: rec.esignStatus,
    });
    let nextStatus = rec.status;
    if (rec.status !== "converted" && rec.status !== "dropped") {
        if (progress.readyToJoin) {
            nextStatus = "ready_to_join";
        }
        else if (rec.bgvStatus === "in_progress") {
            nextStatus = "bgv_in_progress";
        }
        else if (progress.progressPct >= 50) {
            nextStatus = "kyc_verified";
        }
        else if (progress.progressPct > 0) {
            nextStatus = "in_progress";
        }
    }
    const updated = await db.preboardingCase.update({
        where: { id: caseId },
        data: {
            progressPct: progress.progressPct,
            status: nextStatus,
        },
        include: {
            department: { select: { id: true, name: true } },
            branch: { select: { id: true, name: true } },
            documents: { orderBy: { createdAt: "asc" } },
            checks: { orderBy: { createdAt: "desc" } },
        },
    });
    return { caseRecord: updated, progress };
}
exports.hrPreboardingRouter = (0, express_1.Router)();
exports.hrPreboardingRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("preboarding-bgv"), requirePreboardAdmin);
exports.hrPreboardingRouter.get("/cases", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const [cases, departments, branches, offers] = await Promise.all([
            db.preboardingCase.findMany({
                where: { tenantId },
                include: {
                    department: { select: { id: true, name: true } },
                    branch: { select: { id: true, name: true } },
                    documents: { select: { id: true, status: true, isMandatory: true } },
                    checks: { select: { id: true, checkType: true, status: true, provider: true } },
                },
                orderBy: { createdAt: "desc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.department.findMany({
                where: { tenantId },
                select: { id: true, name: true },
                orderBy: { name: "asc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.branch.findMany({
                where: { tenantId },
                select: { id: true, name: true },
                orderBy: { name: "asc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.candidateOffer.findMany({
                where: { tenantId, status: { in: ["accepted", "sent", "approved"] } },
                include: {
                    candidate: { select: { id: true, fullName: true, email: true, phone: true } },
                    designation: { select: { name: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 40,
            }),
        ]);
        const stats = {
            total: cases.length,
            inProgress: cases.filter((c) => ["invited", "in_progress", "kyc_verified", "bgv_in_progress"].includes(c.status)).length,
            readyToJoin: cases.filter((c) => c.status === "ready_to_join").length,
            converted: cases.filter((c) => c.status === "converted").length,
            bgvClear: cases.filter((c) => c.bgvStatus === "verified").length,
        };
        return res.json({ cases, stats, departments, branches, offers });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load pre-boarding cases." });
    }
});
exports.hrPreboardingRouter.post("/cases", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { offerId, candidateId, candidateName, candidateEmail, candidatePhone, designationTitle, departmentId, branchId, employmentType = "full_time", joiningDate, annualCtc, notes, } = req.body;
        let resolvedName = candidateName;
        let resolvedEmail = candidateEmail;
        let resolvedPhone = candidatePhone || null;
        let resolvedDesignation = designationTitle || "Associate";
        let resolvedDeptId = departmentId || null;
        let resolvedBranchId = branchId || null;
        let resolvedJoiningDate = joiningDate ? new Date(joiningDate) : new Date(Date.now() + 14 * 86400000);
        let resolvedAnnualCtc = Number(annualCtc || 0);
        let resolvedCandidateId = candidateId || null;
        if (offerId) {
            const offer = await db.candidateOffer.findFirst({
                where: { id: offerId, tenantId },
                include: { candidate: true, designation: true },
            });
            if (offer) {
                resolvedName = resolvedName || offer.candidate?.fullName;
                resolvedEmail = resolvedEmail || offer.candidate?.email;
                resolvedPhone = resolvedPhone || offer.candidate?.phone || null;
                resolvedDesignation = designationTitle || offer.designation?.name || resolvedDesignation;
                resolvedDeptId = resolvedDeptId || offer.departmentId || null;
                resolvedBranchId = resolvedBranchId || offer.branchId || null;
                resolvedJoiningDate = joiningDate ? new Date(joiningDate) : offer.joiningDate;
                resolvedAnnualCtc = annualCtc ? Number(annualCtc) : Number(offer.annualCtc || 0);
                resolvedCandidateId = resolvedCandidateId || offer.candidateId;
            }
        }
        if (!resolvedName || !resolvedEmail) {
            return res.status(400).json({ error: "Candidate name and email are required." });
        }
        const tenant = await (prisma_1.rawPrisma || prisma_1.prisma).tenant.findUnique({
            where: { id: tenantId },
            select: { name: true },
        });
        const portalToken = crypto_1.default.randomBytes(32).toString("hex");
        const letterNumber = `APPT-${new Date().getFullYear()}-${crypto_1.default.randomBytes(3).toString("hex").toUpperCase()}`;
        const letterHtml = (0, preboarding_verification_service_1.buildAppointmentLetterHtml)({
            companyName: tenant?.name || "MasterHRMS Organization",
            letterNumber,
            candidateName: resolvedName,
            designationTitle: resolvedDesignation,
            joiningDate: resolvedJoiningDate.toISOString().split("T")[0],
            annualCtc: resolvedAnnualCtc,
            employmentType,
        });
        const created = await db.preboardingCase.create({
            data: {
                tenantId,
                candidateId: resolvedCandidateId,
                offerId: offerId || null,
                portalToken,
                tokenExpiresAt: new Date(Date.now() + 45 * 86400000),
                candidateName: String(resolvedName).trim(),
                candidateEmail: String(resolvedEmail).trim().toLowerCase(),
                candidatePhone: resolvedPhone,
                designationTitle: resolvedDesignation,
                departmentId: resolvedDeptId,
                branchId: resolvedBranchId,
                employmentType: employmentType === "fixed_term" ? "fixed_term" : "full_time",
                joiningDate: resolvedJoiningDate,
                annualCtc: resolvedAnnualCtc > 0 ? resolvedAnnualCtc : null,
                appointmentLetterNumber: letterNumber,
                appointmentLetterHtml: letterHtml,
                notes: notes || null,
                documents: {
                    create: preboarding_verification_service_1.DEFAULT_PREBOARDING_DOCS.map((doc) => ({
                        tenantId,
                        docType: doc.docType,
                        title: doc.title,
                        isMandatory: doc.isMandatory,
                        status: "pending",
                    })),
                },
            },
            include: {
                documents: true,
                checks: true,
                department: { select: { id: true, name: true } },
                branch: { select: { id: true, name: true } },
            },
        });
        return res.status(201).json({
            caseRecord: created,
            portalPath: `/portal/preboarding/${created.portalToken}`,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create pre-boarding case." });
    }
});
exports.hrPreboardingRouter.get("/cases/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const rec = await db.preboardingCase.findFirst({
            where: { id: req.params.id, tenantId },
            include: {
                department: { select: { id: true, name: true } },
                branch: { select: { id: true, name: true } },
                documents: { orderBy: { createdAt: "asc" } },
                checks: { orderBy: { createdAt: "desc" } },
            },
        });
        if (!rec)
            return res.status(404).json({ error: "Pre-boarding case not found." });
        const progress = (0, preboarding_verification_service_1.computePreboardingProgress)({
            personalDetailsJson: rec.personalDetailsJson,
            documents: rec.documents || [],
            checks: rec.checks || [],
            esignStatus: rec.esignStatus,
        });
        return res.json({
            caseRecord: rec,
            progress,
            portalPath: `/portal/preboarding/${rec.portalToken}`,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch pre-boarding case." });
    }
});
exports.hrPreboardingRouter.post("/cases/:id/verify-kyc", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || req.user?.userId || "HR";
        const db = (0, tenant_context_1.getTenantDb)();
        const rec = await db.preboardingCase.findFirst({ where: { id: req.params.id, tenantId } });
        if (!rec)
            return res.status(404).json({ error: "Pre-boarding case not found." });
        const { checkType, payload = {} } = req.body;
        if (!["aadhaar_ekyc", "pan_verify", "bank_penny_drop", "uan_epfo"].includes(checkType)) {
            return res.status(400).json({ error: "Unsupported KYC check type." });
        }
        const result = (0, preboarding_verification_service_1.runSandboxKycAdapter)({
            checkType,
            candidateName: rec.candidateName,
            payload,
        });
        const checkRow = await db.candidateVerificationCheck.create({
            data: {
                tenantId,
                preboardingCaseId: rec.id,
                checkType,
                provider: result.provider,
                inputSummary: result.inputSummary,
                status: result.status,
                externalRefId: result.externalRefId,
                confidenceScore: result.confidenceScore,
                resultJson: result.resultJson,
                remarks: result.remarks,
                verifiedBy: actor,
                verifiedAt: result.status === "verified" ? new Date() : null,
            },
        });
        // Update masked KYC profile snapshot safely
        const currentKyc = rec.kycProfileJson || {};
        const mergedKyc = { ...currentKyc };
        if (checkType === "aadhaar_ekyc" && result.status === "verified") {
            mergedKyc.aadhaarMasked = result.resultJson.maskedAadhaar;
        }
        else if (checkType === "pan_verify" && result.status === "verified") {
            mergedKyc.pan = result.resultJson.pan;
        }
        else if (checkType === "bank_penny_drop" && result.status === "verified") {
            mergedKyc.bankAccount = String(payload.bankAccount || "").replace(/\s/g, "");
            mergedKyc.bankIfsc = result.resultJson.ifsc;
            mergedKyc.bankName = result.resultJson.bankName;
        }
        else if (checkType === "uan_epfo" && result.status === "verified") {
            mergedKyc.uan = result.resultJson.uan;
        }
        await db.preboardingCase.update({
            where: { id: rec.id },
            data: { kycProfileJson: mergedKyc },
        });
        const refreshed = await refreshCaseProgress(db, rec.id);
        return res.status(201).json({ check: checkRow, ...refreshed });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to execute KYC verification." });
    }
});
exports.hrPreboardingRouter.post("/cases/:id/order-bgv", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || req.user?.userId || "HR";
        const db = (0, tenant_context_1.getTenantDb)();
        const rec = await db.preboardingCase.findFirst({ where: { id: req.params.id, tenantId } });
        if (!rec)
            return res.status(404).json({ error: "Pre-boarding case not found." });
        const { vendor = "sandbox_bgv_v1", packageChecks, currentCompany } = req.body;
        const bgvOrder = (0, preboarding_verification_service_1.runSandboxBgvOrderAdapter)({
            candidateName: rec.candidateName,
            currentCompany: currentCompany || rec.personalDetailsJson?.currentCompany || null,
            vendor,
            packageChecks,
        });
        const createdChecks = [];
        for (const c of bgvOrder.checks) {
            const row = await db.candidateVerificationCheck.create({
                data: {
                    tenantId,
                    preboardingCaseId: rec.id,
                    checkType: c.checkType,
                    provider: c.provider,
                    inputSummary: c.inputSummary,
                    status: c.status,
                    externalRefId: c.externalRefId,
                    confidenceScore: c.confidenceScore,
                    resultJson: c.resultJson,
                    remarks: c.remarks,
                    verifiedBy: actor,
                    verifiedAt: new Date(),
                },
            });
            createdChecks.push(row);
        }
        await db.preboardingCase.update({
            where: { id: rec.id },
            data: {
                bgvVendor: bgvOrder.vendor,
                bgvOrderRef: bgvOrder.orderRef,
                bgvStatus: "verified",
            },
        });
        const refreshed = await refreshCaseProgress(db, rec.id);
        return res.status(201).json({ bgvOrder: { vendor: bgvOrder.vendor, orderRef: bgvOrder.orderRef }, checks: createdChecks, ...refreshed });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to place BGV order." });
    }
});
exports.hrPreboardingRouter.post("/cases/:id/checks/:checkId/override", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || req.user?.userId || "HR";
        const db = (0, tenant_context_1.getTenantDb)();
        const { status, remarks } = req.body;
        if (!["verified", "discrepancy", "failed", "pending"].includes(status)) {
            return res.status(400).json({ error: "Invalid verification status." });
        }
        const updated = await db.candidateVerificationCheck.updateMany({
            where: { id: req.params.checkId, preboardingCaseId: req.params.id, tenantId },
            data: {
                status,
                remarks: remarks || undefined,
                verifiedBy: actor,
                verifiedAt: status === "verified" ? new Date() : null,
            },
        });
        if (updated.count === 0)
            return res.status(404).json({ error: "Verification check not found." });
        const refreshed = await refreshCaseProgress(db, req.params.id);
        return res.json(refreshed);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update verification check." });
    }
});
exports.hrPreboardingRouter.post("/cases/:id/documents/:docId/review", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || req.user?.userId || "HR";
        const db = (0, tenant_context_1.getTenantDb)();
        const { status, rejectionReason } = req.body;
        if (!["verified", "rejected"].includes(status)) {
            return res.status(400).json({ error: "Document review status must be verified or rejected." });
        }
        const updated = await db.preboardingDocument.updateMany({
            where: { id: req.params.docId, preboardingCaseId: req.params.id, tenantId },
            data: {
                status,
                rejectionReason: status === "rejected" ? rejectionReason || "Document unclear; please re-upload." : null,
                verifiedBy: actor,
                verifiedAt: status === "verified" ? new Date() : null,
            },
        });
        if (updated.count === 0)
            return res.status(404).json({ error: "Document record not found." });
        const refreshed = await refreshCaseProgress(db, req.params.id);
        return res.json(refreshed);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to review document." });
    }
});
exports.hrPreboardingRouter.post("/cases/:id/convert-to-employee", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || req.user?.id || "system";
        const db = (0, tenant_context_1.getTenantDb)();
        const rec = await db.preboardingCase.findFirst({
            where: { id: req.params.id, tenantId },
            include: { documents: true, checks: true },
        });
        if (!rec)
            return res.status(404).json({ error: "Pre-boarding case not found." });
        if (rec.status === "converted" && rec.convertedEmployeeId) {
            return res.status(400).json({ error: "Candidate has already been converted to an active Employee." });
        }
        // FIX-077: Enforce mandatory BGV/document verification gates unless authorized admin supplies forceConversion + reason
        const incompleteDocs = (rec.documents || []).filter((d) => d.isRequired !== false && !["verified", "approved"].includes(String(d.status || "").toLowerCase()));
        const failedChecks = (rec.checks || []).filter((c) => ["failed", "discrepancy"].includes(String(c.status || "").toLowerCase()));
        if (incompleteDocs.length > 0 || failedChecks.length > 0) {
            const roles = req.user?.roles || [];
            const canForce = roles.some((r) => ["super_admin", "tenant_admin", "workspace_admin", "admin", "hr_admin"].includes(r));
            const force = req.body?.forceConversion === true;
            const forceReason = String(req.body?.forceReason || "").trim();
            if (!force || !canForce || forceReason.length < 10) {
                return res.status(409).json({
                    error: "Mandatory pre-boarding documents or BGV checks are incomplete/failed. Provide authorized forceConversion=true and forceReason (min 10 chars) to override.",
                    code: "PREBOARDING_GATES_INCOMPLETE",
                    incompleteDocsCount: incompleteDocs.length,
                    failedChecksCount: failedChecks.length,
                });
            }
            await audit_service_1.AuditService.logMutation({
                tenantId,
                actorId,
                action: "PREBOARDING_FORCE_CONVERSION_OVERRIDE",
                entityType: "PreboardingCase",
                entityId: rec.id,
                metadata: { reason: forceReason, incompleteDocsCount: incompleteDocs.length, failedChecksCount: failedChecks.length },
            });
        }
        const existingEmail = await db.employee.findFirst({
            where: { tenantId, email: rec.candidateEmail },
        });
        if (existingEmail) {
            return res.status(409).json({
                error: `An employee with email ${rec.candidateEmail} already exists (${existingEmail.employeeCode}).`,
            });
        }
        const nameParts = String(rec.candidateName || "New Joiner").trim().split(/\s+/);
        const firstName = nameParts[0] || "New";
        const lastName = nameParts.slice(1).join(" ") || "Joiner";
        const employeeCode = String(req.body.employeeCode || "").trim() ||
            `EMP-${new Date().getFullYear()}-${crypto_1.default.randomBytes(2).toString("hex").toUpperCase()}`;
        const pd = rec.personalDetailsJson || {};
        const kyc = rec.kycProfileJson || {};
        const annualCtc = Number(rec.annualCtc || 0);
        const monthlyCtc = annualCtc > 0 ? Math.round((annualCtc / 12) * 100) / 100 : null;
        // M-P0-35: Provision/link a real User login account so converted hires can sign in immediately
        const initialPassword = typeof req.body?.password === "string" && req.body.password.trim().length >= 8
            ? req.body.password.trim()
            : `Welcome@${crypto_1.default.randomBytes(4).toString("hex")}`;
        const preHashedPassword = await (0, password_worker_pool_1.hashPasswordQueued)(initialPassword);
        const provisionedUserId = await (0, auth_helpers_1.provisionEmployeeUser)(prisma_1.rawPrisma || db, {
            tenantId,
            email: rec.candidateEmail,
            firstName,
            lastName,
            phone: rec.candidatePhone || pd.phone || null,
            password: initialPassword,
            preHashedPassword,
            userRole: "employee",
        });
        const employee = await db.employee.create({
            data: {
                tenantId,
                userId: provisionedUserId,
                employeeCode,
                firstName,
                lastName,
                email: rec.candidateEmail.toLowerCase().trim(),
                phone: rec.candidatePhone || pd.phone || null,
                position: rec.designationTitle || "Associate",
                departmentId: rec.departmentId || null,
                branchId: rec.branchId || null,
                employmentType: rec.employmentType === "fixed_term" ? "fixed_term" : "full_time",
                status: "active",
                joinedAt: rec.joiningDate,
                salary: monthlyCtc,
                pan: kyc.pan || null,
                aadhaar: kyc.aadhaarMasked || null,
                uan: kyc.uan || null,
                bankName: kyc.bankName || null,
                bankAccount: kyc.bankAccount || null,
                bankIfsc: kyc.bankIfsc || null,
                // FIX-017 Phase 4: Dual-write encrypted PII envelopes & blind indexes
                ...(0, pii_encryption_1.buildEmployeePiiDualWriteData)(tenantId, {
                    pan: kyc.pan || null,
                    aadhaar: kyc.aadhaarMasked || null,
                    uan: kyc.uan || null,
                    bankAccount: kyc.bankAccount || null,
                    bankIfsc: kyc.bankIfsc || null,
                }),
                dateOfBirth: pd.dateOfBirth ? new Date(pd.dateOfBirth) : null,
                gender: pd.gender || null,
                fatherOrSpouseName: pd.fatherOrSpouseName || null,
                presentAddress: pd.presentAddress || null,
                permanentAddress: pd.permanentAddress || null,
                emergencyContactName: pd.emergencyContactName || null,
                emergencyContactRelationship: pd.emergencyContactRelationship || null,
                emergencyContactPhone: pd.emergencyContactPhone || null,
                appointmentLetterIssuedAt: rec.esignSignedAt || new Date(),
                appointmentLetterNumber: rec.appointmentLetterNumber || null,
            },
        });
        // M-P0-35: Seed basic Day-1 entitlements (leave accruals, default shift roster, and onboarding checklist)
        try {
            const joiningYear = new Date(rec.joiningDate || Date.now()).getUTCFullYear();
            await leave_service_1.LeaveService.synchronizeEmployeeYearlyAccruals(tenantId, joiningYear, actorId, employee.id).catch(() => { });
            const defaultShift = await db.shiftDefinition.findFirst({
                where: { tenantId },
                orderBy: { createdAt: "asc" },
                select: { id: true },
            });
            if (defaultShift) {
                const joinDay = new Date(rec.joiningDate || Date.now());
                joinDay.setUTCHours(0, 0, 0, 0);
                await db.shiftRoster
                    .upsert({
                    where: {
                        tenantId_employeeId_rosterDate: {
                            tenantId,
                            employeeId: employee.id,
                            rosterDate: joinDay,
                        },
                    },
                    create: {
                        tenantId,
                        employeeId: employee.id,
                        shiftId: defaultShift.id,
                        rosterDate: joinDay,
                        status: "assigned",
                    },
                    update: { shiftId: defaultShift.id },
                })
                    .catch(() => { });
            }
            if (rec.candidateId) {
                const existingOnboarding = await db.candidateOnboarding.findFirst({
                    where: { tenantId, candidateId: rec.candidateId },
                    select: { id: true },
                });
                if (!existingOnboarding) {
                    const defaultTemplate = await db.onboardingChecklistTemplate.findFirst({
                        where: { tenantId, isActive: true },
                        include: { items: { orderBy: { sequence: "asc" } } },
                        orderBy: { createdAt: "asc" },
                    });
                    await db.candidateOnboarding
                        .create({
                        data: {
                            tenantId,
                            candidateId: rec.candidateId,
                            templateId: defaultTemplate?.id || null,
                            joiningDate: rec.joiningDate,
                            status: "in_progress",
                            itAccountCreated: true,
                            tasks: defaultTemplate && Array.isArray(defaultTemplate.items) && defaultTemplate.items.length > 0
                                ? {
                                    create: defaultTemplate.items.map((it, idx) => ({
                                        tenantId,
                                        title: it.title,
                                        description: it.description || null,
                                        category: it.category || "Onboarding",
                                        isMandatory: it.isMandatory !== false,
                                        sequence: it.sequence || idx + 1,
                                        dueOffsetDays: Number(it.dueOffsetDays) || idx + 1,
                                        status: "pending",
                                    })),
                                }
                                : undefined,
                        },
                    })
                        .catch(() => { });
                }
            }
        }
        catch {
            // Non-blocking Day-1 entitlement seeding
        }
        if (annualCtc > 0 && monthlyCtc) {
            await db.employeeSalaryAssignment.create({
                data: {
                    tenantId,
                    employeeId: employee.id,
                    ctcAnnual: annualCtc,
                    ctcMonthly: monthlyCtc,
                    effectiveFrom: rec.joiningDate,
                    isCurrent: true,
                    taxRegime: "new",
                    remarks: `Auto-provisioned from Pre-boarding Case ${rec.appointmentLetterNumber || rec.id}`,
                },
            });
        }
        let letterId = rec.appointmentLetterId || null;
        if (rec.appointmentLetterHtml) {
            const letter = await db.generatedLetter.create({
                data: {
                    tenantId,
                    employeeId: employee.id,
                    letterType: "appointment_letter",
                    title: `Mandatory Appointment Letter — ${rec.appointmentLetterNumber || employeeCode}`,
                    contentHtml: rec.appointmentLetterHtml,
                    issuedById: actorId,
                },
            });
            letterId = letter.id;
        }
        if (rec.candidateId) {
            await db.jobCandidate
                .updateMany({
                where: { id: rec.candidateId, tenantId },
                data: { isConvertedToEmployee: true, convertedEmployeeId: employee.id, stage: "hired" },
            })
                .catch(() => { });
        }
        const updatedCase = await db.preboardingCase.update({
            where: { id: rec.id },
            data: {
                status: "converted",
                progressPct: 100,
                convertedEmployeeId: employee.id,
                appointmentLetterId: letterId,
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PREBOARDING_CONVERTED_TO_EMPLOYEE",
            entityType: "PreboardingCase",
            entityId: rec.id,
            details: { employeeId: employee.id, employeeCode: employee.employeeCode },
        }).catch(() => { });
        return res.status(201).json({
            employee,
            caseRecord: updatedCase,
            message: `${employee.firstName} ${employee.lastName} (${employee.employeeCode}) converted to active Day-1 Employee.`,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to convert candidate to Employee." });
    }
});
// =========================================================================
// PUBLIC TOKENIZED CANDIDATE PRE-BOARDING PORTAL (/api/public/preboarding)
// No main-app login required; strictly scoped to cryptographically random portalToken.
// =========================================================================
exports.publicPreboardingRouter = (0, express_1.Router)();
async function resolvePublicCaseByToken(token) {
    const db = prisma_1.rawPrisma || prisma_1.prisma;
    const rec = await db.preboardingCase.findUnique({
        where: { portalToken: token },
        include: {
            tenant: { select: { id: true, name: true, slug: true } },
            department: { select: { name: true } },
            branch: { select: { name: true } },
            documents: { orderBy: { createdAt: "asc" } },
            checks: { orderBy: { createdAt: "desc" } },
        },
    });
    if (!rec)
        return { error: "Invalid pre-boarding invitation link.", status: 404 };
    if (rec.tokenExpiresAt && new Date(rec.tokenExpiresAt) < new Date()) {
        return { error: "This pre-boarding link has expired. Please request a fresh link from HR.", status: 410 };
    }
    return { db, rec };
}
exports.publicPreboardingRouter.get("/:token", async (req, res) => {
    try {
        const resolved = await resolvePublicCaseByToken(req.params.token);
        if ("error" in resolved)
            return res.status(resolved.status).json({ error: resolved.error });
        const { rec } = resolved;
        const progress = (0, preboarding_verification_service_1.computePreboardingProgress)({
            personalDetailsJson: rec.personalDetailsJson,
            documents: rec.documents || [],
            checks: rec.checks || [],
            esignStatus: rec.esignStatus,
        });
        return res.json({
            companyName: rec.tenant?.name || "MasterHRMS Organization",
            caseRecord: {
                id: rec.id,
                candidateName: rec.candidateName,
                candidateEmail: rec.candidateEmail,
                candidatePhone: rec.candidatePhone,
                designationTitle: rec.designationTitle,
                departmentName: rec.department?.name || null,
                branchName: rec.branch?.name || null,
                employmentType: rec.employmentType,
                joiningDate: rec.joiningDate,
                annualCtc: rec.annualCtc,
                status: rec.status,
                progressPct: progress.progressPct,
                personalDetailsJson: rec.personalDetailsJson || {},
                kycProfileJson: rec.kycProfileJson || {},
                appointmentLetterNumber: rec.appointmentLetterNumber,
                appointmentLetterHtml: rec.appointmentLetterHtml,
                esignStatus: rec.esignStatus,
                esignSignedAt: rec.esignSignedAt,
                bgvStatus: rec.bgvStatus,
                documents: rec.documents,
                checks: rec.checks.map((c) => ({
                    id: c.id,
                    checkType: c.checkType,
                    provider: c.provider,
                    inputSummary: c.inputSummary,
                    status: c.status,
                    confidenceScore: c.confidenceScore,
                    remarks: c.remarks,
                    verifiedAt: c.verifiedAt,
                })),
            },
            progress,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load pre-boarding portal." });
    }
});
exports.publicPreboardingRouter.put("/:token/personal", async (req, res) => {
    try {
        const resolved = await resolvePublicCaseByToken(req.params.token);
        if ("error" in resolved)
            return res.status(resolved.status).json({ error: resolved.error });
        const { db, rec } = resolved;
        if (rec.status === "converted") {
            return res.status(400).json({ error: "Pre-boarding is already completed and converted." });
        }
        const pd = {
            ...(rec.personalDetailsJson || {}),
            dateOfBirth: req.body.dateOfBirth || null,
            gender: req.body.gender || null,
            fatherOrSpouseName: req.body.fatherOrSpouseName || null,
            presentAddress: req.body.presentAddress || null,
            permanentAddress: req.body.permanentAddress || null,
            emergencyContactName: req.body.emergencyContactName || null,
            emergencyContactRelationship: req.body.emergencyContactRelationship || null,
            emergencyContactPhone: req.body.emergencyContactPhone || null,
            currentCompany: req.body.currentCompany || null,
        };
        await db.preboardingCase.update({
            where: { id: rec.id },
            data: {
                candidatePhone: req.body.phone || rec.candidatePhone,
                personalDetailsJson: pd,
            },
        });
        const refreshed = await refreshCaseProgress(db, rec.id);
        return res.json(refreshed);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save personal details." });
    }
});
exports.publicPreboardingRouter.post("/:token/documents/:docId/upload", async (req, res) => {
    try {
        const resolved = await resolvePublicCaseByToken(req.params.token);
        if ("error" in resolved)
            return res.status(resolved.status).json({ error: resolved.error });
        const { db, rec } = resolved;
        const { fileName, fileDataUrl, fileUrl } = req.body || {};
        if (!fileName)
            return res.status(400).json({ error: "Document file name is required." });
        // FIX-036: Persist real validated file bytes to uploads storage (reject fake uploaded:// URLs)
        const rawData = typeof fileDataUrl === "string" && fileDataUrl.startsWith("data:")
            ? fileDataUrl
            : typeof fileUrl === "string" && fileUrl.startsWith("data:")
                ? fileUrl
                : null;
        if (!rawData) {
            return res.status(400).json({
                error: "Real document bytes (fileDataUrl) are required. Placeholder uploaded:// links are rejected.",
                code: "PREBOARDING_FILE_BYTES_REQUIRED",
            });
        }
        const match = rawData.match(/^data:(application\/pdf|image\/(?:png|jpeg|jpg|webp)|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document);base64,(.+)$/i);
        if (!match) {
            return res.status(400).json({ error: "Unsupported format. Allowed: PDF, PNG, JPG, WEBP, or DOCX." });
        }
        const mime = match[1].toLowerCase();
        const buffer = Buffer.from(match[2], "base64");
        if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
            return res.status(400).json({ error: "Document must be between 1 byte and 10 MB." });
        }
        if (mime === "application/pdf" && buffer.slice(0, 4).toString("ascii") !== "%PDF") {
            return res.status(400).json({ error: "Invalid PDF file signature." });
        }
        if (mime === "image/png" && (buffer.length < 8 || buffer[0] !== 0x89 || buffer[1] !== 0x50)) {
            return res.status(400).json({ error: "Invalid PNG file signature." });
        }
        if ((mime === "image/jpeg" || mime === "image/jpg") && (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8)) {
            return res.status(400).json({ error: "Invalid JPEG file signature." });
        }
        const ext = mime === "application/pdf" ? "pdf" : mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : mime.includes("wordprocessingml") ? "docx" : "jpg";
        const safeTenant = String(rec.tenantId || "default").replace(/[^a-zA-Z0-9_-]/g, "");
        const safeDoc = String(req.params.docId || "doc").replace(/[^a-zA-Z0-9_-]/g, "");
        const destDir = path_1.default.join((0, media_service_1.getUploadsRoot)(), "preboarding", safeTenant);
        fs_1.default.mkdirSync(destDir, { recursive: true });
        const storedName = `${safeDoc}-${Date.now()}-${crypto_1.default.randomBytes(6).toString("hex")}.${ext}`;
        fs_1.default.writeFileSync(path_1.default.join(destDir, storedName), buffer);
        const persistedUrl = `/uploads/preboarding/${safeTenant}/${storedName}`;
        const updated = await db.preboardingDocument.updateMany({
            where: { id: req.params.docId, preboardingCaseId: rec.id },
            data: {
                fileName: String(fileName).slice(0, 250),
                fileUrl: persistedUrl,
                status: "uploaded",
                rejectionReason: null,
                uploadedAt: new Date(),
            },
        });
        if (updated.count === 0)
            return res.status(404).json({ error: "Document item not found." });
        const refreshed = await refreshCaseProgress(db, rec.id);
        return res.json(refreshed);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to upload document." });
    }
});
exports.publicPreboardingRouter.post("/:token/verify-kyc", async (req, res) => {
    try {
        const resolved = await resolvePublicCaseByToken(req.params.token);
        if ("error" in resolved)
            return res.status(resolved.status).json({ error: resolved.error });
        const { db, rec } = resolved;
        const { checkType, payload = {} } = req.body;
        if (!["aadhaar_ekyc", "pan_verify", "bank_penny_drop", "uan_epfo"].includes(checkType)) {
            return res.status(400).json({ error: "Unsupported KYC verification type." });
        }
        const result = (0, preboarding_verification_service_1.runSandboxKycAdapter)({
            checkType,
            candidateName: rec.candidateName,
            payload,
        });
        const checkRow = await db.candidateVerificationCheck.create({
            data: {
                tenantId: rec.tenantId,
                preboardingCaseId: rec.id,
                checkType,
                provider: result.provider,
                inputSummary: result.inputSummary,
                status: result.status,
                externalRefId: result.externalRefId,
                confidenceScore: result.confidenceScore,
                resultJson: result.resultJson,
                remarks: result.remarks,
                verifiedBy: "candidate_self_kyc",
                verifiedAt: result.status === "verified" ? new Date() : null,
            },
        });
        const mergedKyc = { ...(rec.kycProfileJson || {}) };
        if (checkType === "aadhaar_ekyc" && result.status === "verified") {
            mergedKyc.aadhaarMasked = result.resultJson.maskedAadhaar;
        }
        else if (checkType === "pan_verify" && result.status === "verified") {
            mergedKyc.pan = result.resultJson.pan;
        }
        else if (checkType === "bank_penny_drop" && result.status === "verified") {
            mergedKyc.bankAccount = String(payload.bankAccount || "").replace(/\s/g, "");
            mergedKyc.bankIfsc = result.resultJson.ifsc;
            mergedKyc.bankName = result.resultJson.bankName;
        }
        else if (checkType === "uan_epfo" && result.status === "verified") {
            mergedKyc.uan = result.resultJson.uan;
        }
        await db.preboardingCase.update({
            where: { id: rec.id },
            data: { kycProfileJson: mergedKyc },
        });
        const refreshed = await refreshCaseProgress(db, rec.id);
        return res.status(201).json({ check: checkRow, ...refreshed });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to verify KYC." });
    }
});
exports.publicPreboardingRouter.post("/:token/esign-appointment", async (req, res) => {
    try {
        const resolved = await resolvePublicCaseByToken(req.params.token);
        if ("error" in resolved)
            return res.status(resolved.status).json({ error: resolved.error });
        const { db, rec } = resolved;
        const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
            req.socket?.remoteAddress ||
            "127.0.0.1";
        await db.preboardingCase.update({
            where: { id: rec.id },
            data: {
                esignStatus: "sandbox_signed",
                esignSignedAt: new Date(),
                esignProvider: "sandbox_esign_v1",
                esignIp: ip,
            },
        });
        const refreshed = await refreshCaseProgress(db, rec.id);
        return res.json({
            adapter: "sandbox_esign_v1",
            message: "Mandatory Appointment Letter e-signed via Sandbox e-Sign adapter.",
            ...refreshed,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to e-sign appointment letter." });
    }
});
