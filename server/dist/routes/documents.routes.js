"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.documentsRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const permission_matcher_1 = require("../lib/permission-matcher");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const pagination_1 = require("../lib/pagination");
const storage_factory_1 = require("../services/factories/storage.factory");
const audit_service_1 = require("../services/audit.service");
const document_compliance_service_js_1 = require("../services/document-compliance.service.js");
const outbox_service_js_1 = require("../services/outbox.service.js");
const notification_service_js_1 = require("../services/notification.service.js");
const document_upload_validation_1 = require("../lib/document-upload-validation");
exports.documentsRouter = (0, express_1.Router)();
exports.documentsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
// Standard default company document templates
const DEFAULT_TEMPLATES = [
    {
        title: "Enterprise Master Employment Contract",
        category: "Employment Contract",
        fileName: "master-employment-agreement-2026.pdf",
        fileSize: "2.4 MB",
        fileType: "application/pdf",
        requiresSignature: true,
        notes: "Standard full-time permanent employment terms, compensation, IP assignment, and benefits.",
    },
    {
        title: "Non-Disclosure & Confidentiality Agreement (NDA)",
        category: "NDA & IP Agreement",
        fileName: "global-confidentiality-nda.pdf",
        fileSize: "1.1 MB",
        fileType: "application/pdf",
        requiresSignature: true,
        notes: "Confidentiality of trade secrets, customer data, software source code, and intellectual property.",
    },
    {
        title: "Corporate Code of Business Conduct & Ethics",
        category: "Company Policy",
        fileName: "code-of-business-conduct-v4.pdf",
        fileSize: "3.2 MB",
        fileType: "application/pdf",
        requiresSignature: true,
        notes: "Workplace anti-harassment, anti-bribery, insider trading prohibition, and whistleblower policies.",
    },
    {
        title: "Cybersecurity & Acceptable Asset Use Policy",
        category: "Company Policy",
        fileName: "cybersecurity-acceptable-use-policy.pdf",
        fileSize: "1.8 MB",
        fileType: "application/pdf",
        requiresSignature: true,
        notes: "Zero-trust access rules, multi-factor authentication requirements, and data classification guidelines.",
    },
];
// GET /api/documents (List documents)
exports.documentsRouter.get("/", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const currentUserId = req.user?.userId;
        const userRoles = req.user?.roles || [];
        const isSuperAdmin = userRoles.includes("super_admin");
        const isTenantAdmin = userRoles.includes("tenant_admin") || userRoles.includes("admin");
        const isHr = userRoles.includes("hr_admin") || userRoles.includes("hr");
        let currentEmpId;
        if (currentUserId) {
            const emp = await prisma_1.prisma.employee.findFirst({
                where: { tenantId, userId: currentUserId },
                select: { id: true },
            });
            currentEmpId = emp?.id;
        }
        const { category, status, employeeId, search } = req.query;
        const where = { tenantId };
        if (category && category !== "all") {
            where.category = String(category);
        }
        if (status && status !== "all") {
            where.status = String(status);
        }
        const andConditions = [];
        // Access Scoping
        if (!isSuperAdmin && !isTenantAdmin) {
            if (isHr) {
                // HR can see public templates, policies, and standard employee documents,
                // but cannot see private personal/compensation files of employees unless shared or owned
                andConditions.push({
                    OR: [
                        { category: { notIn: ["Personal", "Compensation"] } },
                        { notes: { not: { contains: "[Private]" } } },
                        ...(currentEmpId ? [{ employeeId: currentEmpId }] : []),
                        ...(currentUserId ? [{ notes: { contains: `[Owner:${currentUserId}]` } }] : []),
                        ...(currentUserId ? [{ notes: { contains: `[SharedWith:${currentUserId}]` } }] : []),
                    ],
                });
            }
            else {
                // Regular Employee scoping:
                // Visible only if: assigned to employee, created by user, explicitly shared, or public policy
                const empConditions = [
                    ...(currentUserId ? [{ notes: { contains: `[Owner:${currentUserId}]` } }] : []),
                    ...(currentUserId ? [{ notes: { contains: `[SharedWith:${currentUserId}]` } }] : []),
                    { notes: { contains: "[SharedWith:all]" } },
                    {
                        AND: [
                            { employeeId: null },
                            { category: { in: ["Company Policy", "Handbook", "General", "Corporate Policy"] } },
                            { notes: { not: { contains: "[Private]" } } },
                        ],
                    },
                ];
                if (currentEmpId) {
                    empConditions.push({ employeeId: currentEmpId });
                    empConditions.push({ notes: { contains: `[SharedWith:${currentEmpId}]` } });
                }
                andConditions.push({ OR: empConditions });
            }
        }
        if (employeeId && employeeId !== "all") {
            if (!isSuperAdmin && !isTenantAdmin && !isHr && employeeId !== currentEmpId) {
                return res.status(403).json({ error: "Access denied: Cannot query other employees' documents." });
            }
            where.employeeId = String(employeeId);
        }
        if (search) {
            andConditions.push({
                OR: [
                    { documentCode: { contains: String(search) } },
                    { title: { contains: String(search) } },
                    { fileName: { contains: String(search) } },
                    { signerName: { contains: String(search) } },
                    { employee: { firstName: { contains: String(search) } } },
                    { employee: { lastName: { contains: String(search) } } },
                ],
            });
        }
        if (andConditions.length > 0) {
            where.AND = andConditions;
        }
        const pagination = (0, pagination_1.parsePaginationParams)(req, "createdAt", 20);
        const [total, documents] = await Promise.all([
            prisma_1.prisma.companyDocument.count({ where }),
            prisma_1.prisma.companyDocument.findMany({
                where,
                include: {
                    employee: {
                        include: { department: true },
                    },
                },
                orderBy: { createdAt: "desc" },
                ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
            }),
        ]);
        if (pagination.isPaginated) {
            return res.json((0, pagination_1.formatPaginatedResponse)(documents, total, pagination));
        }
        res.setHeader("X-Total-Count", String(total));
        return res.json(documents);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list documents." });
    }
});
// POST /api/documents (Upload / Create document entry)
exports.documentsRouter.post("/", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const currentUserId = req.user?.userId;
        const userRoles = req.user?.roles || [];
        const isSuperAdmin = userRoles.includes("super_admin");
        const isTenantAdmin = userRoles.includes("tenant_admin") || userRoles.includes("admin");
        const isHr = userRoles.includes("hr_admin") || userRoles.includes("hr");
        let currentEmpId;
        if (currentUserId) {
            const emp = await prisma_1.prisma.employee.findFirst({
                where: { tenantId, userId: currentUserId },
                select: { id: true },
            });
            currentEmpId = emp?.id;
        }
        const { title, category, employeeId, fileName, fileSize, fileType, fileUrl, requiresSignature, expiryDate, notes, } = req.body;
        if (!title)
            return res.status(400).json({ error: "Document title is required." });
        // FIX-039: Validate category-specific extension, MIME consistency & binary magic bytes
        const uploadValidation = (0, document_upload_validation_1.validateDocumentUploadPayload)({
            category: category || "Employment Contract",
            fileName: fileName || undefined,
            fileType: fileType || (fileName ? undefined : "application/pdf"),
            fileUrl: typeof fileUrl === "string" ? fileUrl : undefined,
        });
        if (!uploadValidation.valid) {
            const rejectionCode = uploadValidation.code || "INVALID_DOCUMENT_SIGNATURE";
            const statusCode = rejectionCode === "DOCUMENT_TOO_LARGE"
                ? 413
                : rejectionCode === "UNSAFE_DOCUMENT_EXTENSION" ||
                    rejectionCode === "UNSUPPORTED_DOCUMENT_MIME" ||
                    rejectionCode === "INVALID_DOCUMENT_SIGNATURE"
                    ? 400
                    : uploadValidation.statusCode || 400;
            return res.status(statusCode).json({
                error: uploadValidation.error,
                code: rejectionCode,
            });
        }
        let resolvedEmployeeId = employeeId || null;
        if (!isSuperAdmin && !isTenantAdmin && !isHr) {
            if (employeeId && employeeId !== currentEmpId) {
                return res.status(403).json({
                    error: "Access denied: Cannot upload documents for another employee.",
                    code: "DOCUMENT_ACCESS_DENIED",
                });
            }
            resolvedEmployeeId = currentEmpId || null;
        }
        else if (resolvedEmployeeId) {
            const targetEmployee = await prisma_1.prisma.employee.findFirst({
                where: { id: String(resolvedEmployeeId), tenantId },
                select: { id: true },
            });
            if (!targetEmployee) {
                return res.status(404).json({
                    error: "Target employee does not exist in your organization.",
                    code: "CROSS_TENANT_EMPLOYEE_FORBIDDEN",
                });
            }
        }
        // Embed owner tag and private flag in notes for persistent tracking
        let enrichedNotes = notes || "";
        if (currentUserId && !enrichedNotes.includes("[Owner:")) {
            enrichedNotes = enrichedNotes ? `${enrichedNotes} [Owner:${currentUserId}]` : `[Owner:${currentUserId}]`;
        }
        if ((category === "Personal" || category === "Compensation") && !enrichedNotes.includes("[Private]")) {
            enrichedNotes = `${enrichedNotes} [Private]`;
        }
        const randomCode = Math.floor(1000 + Math.random() * 9000);
        const documentCode = `DOC-${randomCode}`;
        const doc = await prisma_1.prisma.companyDocument.create({
            data: {
                tenantId,
                documentCode,
                title,
                category: category || "Employment Contract",
                employeeId: resolvedEmployeeId,
                fileName: fileName || `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`,
                fileSize: fileSize || "1.5 MB",
                fileType: fileType || "application/pdf",
                fileUrl: fileUrl || null,
                requiresSignature: requiresSignature !== undefined ? Boolean(requiresSignature) : true,
                status: requiresSignature ? "pending_signature" : "verified",
                expiryDate: expiryDate ? new Date(expiryDate) : null,
                notes: enrichedNotes || null,
            },
            include: {
                employee: { include: { department: true } },
            },
        });
        return res.status(201).json(doc);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create document." });
    }
});
// GET /api/documents/compliance/summary (HR Compliance Dashboard Stats & Breakdown)
exports.documentsRouter.get("/compliance/summary", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const departmentId = req.query.departmentId;
        const summary = await document_compliance_service_js_1.DocumentComplianceService.getTenantComplianceSummary(tenantId, {
            departmentId: departmentId && departmentId !== "all" ? departmentId : undefined,
        });
        return res.json(summary);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to calculate document compliance summary." });
    }
});
// GET /api/documents/compliance/expiring (Expiring and Expired Documents List)
exports.documentsRouter.get("/compliance/expiring", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { days, stage, departmentId, search, page, limit } = req.query;
        const result = await document_compliance_service_js_1.DocumentComplianceService.getExpiringDocumentsList(tenantId, {
            days: days !== undefined ? Number(days) : undefined,
            stage: stage,
            departmentId: departmentId && departmentId !== "all" ? departmentId : undefined,
            search: search,
            page: page ? Number(page) : 1,
            limit: limit ? Number(limit) : 20,
        });
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch expiring documents list." });
    }
});
// GET /api/documents/compliance/employee/:id (Individual Employee Document Checklist & Status)
exports.documentsRouter.get("/compliance/employee/:id", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { id: employeeId } = req.params;
        const detail = await document_compliance_service_js_1.DocumentComplianceService.getEmployeeDocumentCompliance(tenantId, employeeId);
        return res.json(detail);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch employee document compliance." });
    }
});
// GET /api/documents/:id (Single document details with privacy check)
exports.documentsRouter.get("/:id", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        const currentUserId = req.user?.userId;
        const userRoles = req.user?.roles || [];
        const isSuperAdmin = userRoles.includes("super_admin");
        const isTenantAdmin = userRoles.includes("tenant_admin") || userRoles.includes("admin");
        const isHr = userRoles.includes("hr_admin") || userRoles.includes("hr");
        let currentEmpId;
        if (currentUserId) {
            const emp = await prisma_1.prisma.employee.findFirst({
                where: { tenantId, userId: currentUserId },
                select: { id: true },
            });
            currentEmpId = emp?.id;
        }
        const doc = await prisma_1.prisma.companyDocument.findUnique({
            where: { id },
            include: {
                employee: { include: { department: true } },
            },
        });
        if (!doc || (tenantId && doc.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Document not found." });
        }
        const isOwner = (currentEmpId && doc.employeeId === currentEmpId) ||
            (currentUserId && doc.notes && doc.notes.includes(`[Owner:${currentUserId}]`));
        const isShared = doc.notes && ((currentUserId && doc.notes.includes(`[SharedWith:${currentUserId}]`)) ||
            (currentEmpId && doc.notes.includes(`[SharedWith:${currentEmpId}]`)) ||
            doc.notes.includes("[SharedWith:all]"));
        const isPublicPolicy = !doc.employeeId && !doc.notes?.includes("[Private]") &&
            ["Company Policy", "Handbook", "General", "Corporate Policy"].includes(doc.category || "");
        const isPrivate = (doc.category === "Compensation" || doc.category === "Personal" || doc.notes?.includes("[Private]"));
        if (!isSuperAdmin && !isTenantAdmin) {
            if (isPrivate) {
                if (!isOwner && !isShared) {
                    return res.status(403).json({ error: "Access denied: This document is private to its owner.", code: "DOCUMENT_ACCESS_DENIED" });
                }
            }
            else if (!isHr && !isOwner && !isShared && !isPublicPolicy) {
                return res.status(403).json({ error: "Access denied: You do not have permission to access this document.", code: "DOCUMENT_ACCESS_DENIED" });
            }
        }
        return res.json(doc);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch document." });
    }
});
// POST /api/documents/:id/share - Explicit file sharing
exports.documentsRouter.post("/:id/share", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        const currentUserId = req.user?.userId;
        const { targetUserId, targetEmployeeId, isPublic } = req.body;
        const doc = await prisma_1.prisma.companyDocument.findUnique({ where: { id } });
        if (!doc || (tenantId && doc.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Document not found." });
        }
        let currentEmpId;
        if (currentUserId) {
            const emp = await prisma_1.prisma.employee.findFirst({
                where: { tenantId, userId: currentUserId },
                select: { id: true },
            });
            currentEmpId = emp?.id;
        }
        const userRoles = req.user?.roles || [];
        const isOwner = (currentEmpId && doc.employeeId === currentEmpId) ||
            (currentUserId && doc.notes && doc.notes.includes(`[Owner:${currentUserId}]`));
        const isAdmin = userRoles.includes("super_admin") || userRoles.includes("tenant_admin") || userRoles.includes("admin") || userRoles.includes("hr_admin");
        if (!isOwner && !isAdmin) {
            return res.status(403).json({ error: "Forbidden: Only the document owner or an administrator can share this file." });
        }
        let shareToken = "";
        if (isPublic) {
            shareToken = "[SharedWith:all]";
        }
        else if (targetUserId) {
            const userInTenant = await prisma_1.prisma.user.findFirst({
                where: { id: targetUserId, profile: { tenantId } },
            });
            if (!userInTenant) {
                return res.status(400).json({
                    error: "Target user does not exist in your organization.",
                    code: "CROSS_TENANT_SHARING_FORBIDDEN"
                });
            }
            shareToken = `[SharedWith:${targetUserId}]`;
        }
        else if (targetEmployeeId) {
            const empInTenant = await prisma_1.prisma.employee.findFirst({
                where: { id: targetEmployeeId, tenantId },
            });
            if (!empInTenant) {
                return res.status(400).json({
                    error: "Target employee does not exist in your organization.",
                    code: "CROSS_TENANT_SHARING_FORBIDDEN"
                });
            }
            shareToken = `[SharedWith:${targetEmployeeId}]`;
        }
        else {
            return res.status(400).json({ error: "targetUserId, targetEmployeeId, or isPublic is required to share." });
        }
        let newNotes = doc.notes || "";
        if (!newNotes.includes(shareToken)) {
            newNotes = newNotes ? `${newNotes} ${shareToken}` : shareToken;
        }
        const updated = await prisma_1.prisma.companyDocument.update({
            where: { id },
            data: { notes: newNotes },
            include: { employee: { include: { department: true } } },
        });
        return res.json({ success: true, message: "Document shared successfully", document: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to share document." });
    }
});
// DELETE /api/documents/:id/share - Revoke document sharing
exports.documentsRouter.delete("/:id/share", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        const { targetUserId, targetEmployeeId, revokeAll } = req.body;
        const doc = await prisma_1.prisma.companyDocument.findUnique({ where: { id } });
        if (!doc || (tenantId && doc.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Document not found." });
        }
        let shareToken = "";
        if (revokeAll) {
            shareToken = "[SharedWith:all]";
        }
        else if (targetUserId) {
            shareToken = `[SharedWith:${targetUserId}]`;
        }
        else if (targetEmployeeId) {
            shareToken = `[SharedWith:${targetEmployeeId}]`;
        }
        let newNotes = doc.notes || "";
        if (shareToken && newNotes.includes(shareToken)) {
            newNotes = newNotes.replace(shareToken, "").trim();
        }
        const updated = await prisma_1.prisma.companyDocument.update({
            where: { id },
            data: { notes: newNotes },
            include: { employee: { include: { department: true } } },
        });
        return res.json({ success: true, message: "Share revoked successfully", document: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to revoke share." });
    }
});
// POST /api/documents/:id/sign (Execute Digital E-Signature)
exports.documentsRouter.post("/:id/sign", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const { signatureDataUrl, signerName } = req.body;
        const tenantId = req.user?.tenantId;
        const clientIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";
        if (!signatureDataUrl || !signerName) {
            return res.status(400).json({ error: "Signature data and signer name are required." });
        }
        const existing = await prisma_1.prisma.companyDocument.findUnique({ where: { id } });
        if (!existing || (tenantId && existing.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Document not found." });
        }
        const signed = await prisma_1.prisma.companyDocument.update({
            where: { id },
            data: {
                signatureDataUrl,
                signerName,
                signedAt: new Date(),
                signerIp: String(clientIp),
                status: "signed",
            },
            include: {
                employee: { include: { department: true } },
            },
        });
        return res.json({
            success: true,
            message: `Document ${signed.documentCode} successfully signed with digital audit trail!`,
            document: signed,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to sign document." });
    }
});
// Handle Verify Document (Verification & Certification)
async function handleVerifyDocument(req, res) {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        const verifierName = req.user?.email || "Compliance Officer";
        const userRoles = req.user?.roles || [];
        const userPerms = req.user?.permissions || [];
        const isEmployeeOnly = userRoles.length === 1 && userRoles[0] === "employee";
        const canVerify = (0, permission_matcher_1.matchesPermissionCode)("hrm.documents.verify", userPerms) ||
            userRoles.includes("super_admin") ||
            userRoles.includes("hr_admin") ||
            userRoles.includes("admin");
        if (isEmployeeOnly || !canVerify) {
            return res.status(403).json({
                error: "Forbidden: You do not have permission to verify or approve employee documents. Only authorized HR personnel may verify documents.",
            });
        }
        const existing = await prisma_1.prisma.companyDocument.findUnique({ where: { id } });
        if (!existing || (tenantId && existing.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Document not found." });
        }
        const verified = await prisma_1.prisma.companyDocument.update({
            where: { id },
            data: {
                status: "verified",
                verifiedBy: verifierName,
                verifiedAt: new Date(),
            },
            include: {
                employee: { include: { department: true } },
            },
        });
        return res.json({
            success: true,
            message: `Document ${verified.documentCode} verified and certified!`,
            document: verified,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to verify document." });
    }
}
// PUT & POST /api/documents/:id/verify (Verify Document / Mark Approved)
exports.documentsRouter.put("/:id/verify", auth_1.requireAuth, handleVerifyDocument);
exports.documentsRouter.post("/:id/verify", auth_1.requireAuth, handleVerifyDocument);
// POST /api/documents/:id/reject (HR rejects document with mandatory reason)
exports.documentsRouter.post("/:id/reject", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const { reason } = req.body;
        const tenantId = req.user?.tenantId;
        const reviewerName = req.user?.name || req.user?.email || "HR Reviewer";
        if (!reason || !reason.trim()) {
            return res.status(400).json({ error: "Rejection reason is mandatory." });
        }
        const userRoles = req.user?.roles || [];
        const userPerms = req.user?.permissions || [];
        const isEmployeeOnly = userRoles.length === 1 && userRoles[0] === "employee";
        const canVerify = (0, permission_matcher_1.matchesPermissionCode)("hrm.documents.verify", userPerms) ||
            userRoles.includes("super_admin") ||
            userRoles.includes("hr_admin") ||
            userRoles.includes("admin");
        if (isEmployeeOnly || !canVerify) {
            return res.status(403).json({
                error: "Forbidden: You do not have permission to reject employee documents. Only authorized HR personnel may reject documents.",
            });
        }
        const existing = await prisma_1.prisma.companyDocument.findUnique({ where: { id } });
        if (!existing || (tenantId && existing.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Document not found." });
        }
        const rejected = await prisma_1.prisma.companyDocument.update({
            where: { id },
            data: {
                status: "rejected",
                notes: `Rejected: ${reason.trim()}`,
                verifiedBy: reviewerName,
                verifiedAt: new Date(),
            },
            include: {
                employee: { include: { department: true } },
            },
        });
        try {
            await audit_service_1.AuditService.logMutation({
                tenantId: existing.tenantId,
                actorId: req.user?.userId || "system",
                action: "DOCUMENT_REJECTED",
                entityType: "CompanyDocument",
                entityId: id,
                metadata: {
                    documentCode: existing.documentCode,
                    title: existing.title,
                    reason: reason.trim(),
                    reviewer: reviewerName,
                },
            });
        }
        catch (auditErr) {
            console.warn("[documents.reject] Audit log creation failed:", auditErr?.message);
        }
        return res.json({
            success: true,
            message: `Document ${rejected.documentCode} has been marked as rejected.`,
            document: rejected,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to reject document." });
    }
});
// POST /api/documents/:id/renew (Submit Document Renewal)
exports.documentsRouter.post("/:id/renew", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const currentUserId = req.user?.userId;
        const userRoles = req.user?.roles || [];
        const isSuperAdmin = userRoles.includes("super_admin");
        const isTenantAdmin = userRoles.includes("tenant_admin") || userRoles.includes("admin");
        const isHr = userRoles.includes("hr_admin") || userRoles.includes("hr");
        let currentEmpId;
        if (currentUserId) {
            const emp = await prisma_1.prisma.employee.findFirst({
                where: { tenantId, userId: currentUserId },
                select: { id: true },
            });
            currentEmpId = emp?.id;
        }
        const predecessor = await prisma_1.prisma.companyDocument.findUnique({
            where: { id },
            include: {
                employee: {
                    select: { id: true, userId: true, firstName: true, lastName: true },
                },
            },
        });
        if (!predecessor || predecessor.tenantId !== tenantId) {
            return res.status(404).json({ error: "Predecessor document not found." });
        }
        // Permission check: HR/Admin OR document owner
        const isOwner = predecessor.employeeId && predecessor.employeeId === currentEmpId;
        const canRenew = isSuperAdmin || isTenantAdmin || isHr || isOwner;
        if (!canRenew) {
            return res.status(403).json({
                error: "Forbidden: You are not authorized to renew this document.",
            });
        }
        const { fileUrl, fileName, fileSize = "1.5 MB", fileType = "application/pdf", expiryDate, notes, title, } = req.body;
        if (!fileUrl && !fileName) {
            return res.status(400).json({ error: "Replacement file (fileUrl or fileName) is required for document renewal." });
        }
        const randomSuffix = Math.floor(1000 + Math.random() * 9000);
        const newDocCode = `DOC-RNW-${randomSuffix}`;
        const renewalTitle = title || predecessor.title;
        const renewalExpiry = expiryDate ? new Date(expiryDate) : null;
        // Execute atomic update + insert
        const [updatedPredecessor, newDocument] = await prisma_1.prisma.$transaction([
            prisma_1.prisma.companyDocument.update({
                where: { id: predecessor.id },
                data: {
                    status: "superseded",
                    notes: predecessor.notes
                        ? `${predecessor.notes}\n[Superseded by renewal ${newDocCode} on ${new Date().toISOString()}]`
                        : `[Superseded by renewal ${newDocCode} on ${new Date().toISOString()}]`,
                },
            }),
            prisma_1.prisma.companyDocument.create({
                data: {
                    tenantId,
                    employeeId: predecessor.employeeId,
                    documentTypeId: predecessor.documentTypeId,
                    documentCode: newDocCode,
                    title: renewalTitle,
                    category: predecessor.category,
                    fileName: fileName || `${renewalTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-renewal.pdf`,
                    fileSize,
                    fileType,
                    fileUrl: fileUrl || null,
                    requiresSignature: false,
                    status: "pending_verification",
                    expiryDate: renewalExpiry,
                    notes: notes ? `Renewal submission for predecessor ${predecessor.documentCode}: ${notes}` : `Renewal submission for predecessor ${predecessor.documentCode}`,
                },
                include: {
                    employee: { include: { department: true } },
                    documentType: true,
                },
            }),
        ]);
        // Audit logging
        try {
            await audit_service_1.AuditService.logMutation({
                tenantId,
                actorId: currentUserId || "system",
                action: "DOCUMENT_RENEWAL_SUBMITTED",
                entityType: "CompanyDocument",
                entityId: newDocument.id,
                metadata: {
                    predecessorId: predecessor.id,
                    predecessorCode: predecessor.documentCode,
                    newDocumentCode: newDocument.documentCode,
                    employeeId: predecessor.employeeId,
                },
            });
        }
        catch (auditErr) {
            console.warn("[documents.renew] Audit log creation failed:", auditErr.message);
        }
        // Transactional Outbox Event
        try {
            await outbox_service_js_1.OutboxService.createOutboxEvent({
                tenantId,
                eventType: "DOCUMENT_RENEWAL_SUBMITTED",
                entityType: "CompanyDocument",
                entityId: newDocument.id,
                actorId: currentUserId,
                payload: {
                    predecessorId: predecessor.id,
                    predecessorCode: predecessor.documentCode,
                    newDocumentId: newDocument.id,
                    newDocumentCode: newDocument.documentCode,
                    employeeId: predecessor.employeeId,
                    title: newDocument.title,
                    expiryDate: newDocument.expiryDate,
                },
            });
        }
        catch (outboxErr) {
            console.warn("[documents.renew] Outbox event creation failed:", outboxErr.message);
        }
        // In-app notifications
        try {
            const hrRoles = await prisma_1.prisma.userRole.findMany({
                where: {
                    tenantId,
                    role: { in: ["hr_admin", "super_admin"] },
                },
                select: { userId: true },
                take: 5,
            });
            const empName = predecessor.employee
                ? `${predecessor.employee.firstName || ""} ${predecessor.employee.lastName || ""}`.trim()
                : "An employee";
            for (const hr of hrRoles) {
                await notification_service_js_1.NotificationService.createNotification({
                    tenantId,
                    userId: hr.userId,
                    title: `Document Renewal Submitted: ${newDocument.title}`,
                    message: `${empName} has submitted a renewal document for verification.`,
                    type: "DOCUMENT_RENEWAL_PENDING",
                    actionUrl: "/hr/documents/compliance",
                    metadata: {
                        documentId: newDocument.id,
                        predecessorId: predecessor.id,
                    },
                });
            }
        }
        catch (notifErr) {
            console.warn("[documents.renew] Notification failed:", notifErr.message);
        }
        return res.status(201).json({
            success: true,
            message: `Document renewal submitted successfully (${newDocument.documentCode}). Predecessor superseded and renewal submitted for verification.`,
            document: newDocument,
            predecessor: updatedPredecessor,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to renew document." });
    }
});
// DELETE /api/documents/:id (Delete document)
exports.documentsRouter.delete("/:id", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        const userRoles = req.user?.roles || [];
        const userPerms = req.user?.permissions || [];
        const isEmployeeOnly = userRoles.length === 1 && userRoles[0] === "employee";
        const canDelete = (0, permission_matcher_1.matchesPermissionCode)("hrm.documents.delete", userPerms) ||
            userRoles.includes("super_admin") ||
            userRoles.includes("hr_admin") ||
            userRoles.includes("admin");
        if (isEmployeeOnly || !canDelete) {
            return res.status(403).json({
                error: "Forbidden: You do not have permission to delete employee documents.",
            });
        }
        const existing = await prisma_1.prisma.companyDocument.findUnique({ where: { id } });
        if (!existing || (tenantId && existing.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Document not found or access denied." });
        }
        await prisma_1.prisma.companyDocument.delete({ where: { id } });
        return res.json({ success: true, message: "Document deleted from vault." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete document." });
    }
});
// GET /api/documents/summary (Metrics)
exports.documentsRouter.get("/summary/stats", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary/stats (companyDocument) totals
        const allDocs = await prisma_1.prisma.companyDocument.findMany({ where: { tenantId } });
        const totalDocs = allDocs.length;
        const pendingSignatures = allDocs.filter((d) => d.status === "pending_signature").length;
        const signedCount = allDocs.filter((d) => d.status === "signed").length;
        const verifiedCount = allDocs.filter((d) => d.status === "verified").length;
        return res.json({
            totalDocs,
            pendingSignatures,
            signedCount,
            verifiedCount,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate document metrics." });
    }
});
/**
 * GET /api/documents/:id/stream
 * Secure authenticated binary document streaming route with tenant isolation,
 * ownership checks, on-the-fly decryption, and hardened security headers.
 */
exports.documentsRouter.get("/:id/stream", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context is required." });
        }
        // 1. Fetch StoredDocument or CompanyDocument metadata
        const storedDoc = await prisma_1.prisma.storedDocument.findFirst({
            where: { id, tenantId },
        });
        let companyDoc = null;
        if (!storedDoc) {
            companyDoc = await prisma_1.prisma.companyDocument.findFirst({
                where: { id, tenantId },
            });
        }
        if (!storedDoc && !companyDoc) {
            return res.status(404).json({ error: "Document not found or access denied." });
        }
        // 2. Ownership / RBAC check
        const currentUserId = req.user?.userId || req.user?.id;
        const userRoles = req.user?.roles || [];
        const isSuperAdmin = userRoles.includes("super_admin");
        const isTenantAdmin = userRoles.includes("tenant_admin") || userRoles.includes("admin");
        const isHr = userRoles.includes("hr_admin") || userRoles.includes("hr");
        let currentEmpId;
        if (currentUserId) {
            const emp = await prisma_1.prisma.employee.findFirst({
                where: { tenantId, userId: currentUserId },
                select: { id: true },
            });
            currentEmpId = emp?.id;
        }
        if (storedDoc) {
            if (!isSuperAdmin && !isTenantAdmin && !isHr && storedDoc.uploadedById && storedDoc.uploadedById !== currentUserId) {
                return res.status(403).json({
                    error: "Forbidden: You do not have permission to access this private document.",
                    code: "DOCUMENT_ACCESS_DENIED"
                });
            }
        }
        else if (companyDoc) {
            const isOwner = (currentEmpId && companyDoc.employeeId === currentEmpId) ||
                (currentUserId && companyDoc.notes && companyDoc.notes.includes(`[Owner:${currentUserId}]`));
            const isShared = companyDoc.notes && ((currentUserId && companyDoc.notes.includes(`[SharedWith:${currentUserId}]`)) ||
                (currentEmpId && companyDoc.notes.includes(`[SharedWith:${currentEmpId}]`)) ||
                companyDoc.notes.includes("[SharedWith:all]"));
            // FIX-005 (P3-06): Fail closed for ALL employee-attached / statutory documents (PAN, Aadhaar, Bank Proof, Contracts, etc.)
            const isPublicCompanyPolicy = !companyDoc.employeeId &&
                !companyDoc.notes?.includes("[Private]") &&
                ["policy", "policies", "handbook", "template", "announcement", "public"].includes(String(companyDoc.category || "").toLowerCase().trim());
            if (!isSuperAdmin && !isTenantAdmin && !isHr) {
                if (!isPublicCompanyPolicy && !isOwner && !isShared) {
                    return res.status(403).json({
                        error: "Forbidden: You do not have permission to access this document.",
                        code: "DOCUMENT_ACCESS_DENIED"
                    });
                }
            }
        }
        // 3. Decrypt and stream from active tenant storage driver (fail closed if binary unavailable)
        const storage = await storage_factory_1.StorageFactory.getDriver("TENANT", tenantId);
        let streamResult;
        try {
            streamResult = await storage.getStream(tenantId, id);
        }
        catch (streamErr) {
            const errCode = String(streamErr?.code || streamErr?.name || "");
            const isMissing = /ENOENT|NoSuchKey|NotFound|404/i.test(errCode + " " + String(streamErr?.message || ""));
            return res.status(isMissing ? 404 : 502).json({
                error: isMissing
                    ? "Document binary content was not found in tenant storage."
                    : "Unable to stream document from tenant storage backend.",
                code: isMissing ? "DOCUMENT_CONTENT_UNAVAILABLE" : "STORAGE_STREAM_ERROR",
            });
        }
        const { stream, metadata } = streamResult;
        // 4. Hardened Security Headers (never render active HTML/SVG/XML inline)
        const mime = String(metadata.mimeType || "application/octet-stream").toLowerCase();
        const forceAttachment = mime.includes("svg") ||
            mime.includes("html") ||
            mime.includes("xml") ||
            /\.(svg|svgz|html?|xhtml|xml)$/i.test(String(metadata.originalName || ""));
        res.setHeader("Content-Type", metadata.mimeType || "application/octet-stream");
        res.setHeader("Content-Length", metadata.sizeBytes.toString());
        res.setHeader("Content-Disposition", `${forceAttachment ? "attachment" : "inline"}; filename="${encodeURIComponent(metadata.originalName)}"`);
        res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
        res.setHeader("X-Document-Sha256", metadata.sha256Hash);
        // 5. Pipe decrypted binary stream to client
        stream.pipe(res);
    }
    catch (err) {
        console.error(`[GET /api/documents/:id/stream ERROR]:`, err);
        return res.status(500).json({ error: err.message || "Failed to stream document." });
    }
});
