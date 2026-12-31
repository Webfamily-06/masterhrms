import { Router, Response } from "express";
import { prisma } from "../prisma";
import { hasAnyMappedPermission, matchesPermissionCode } from "../lib/permission-matcher";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { parsePaginationParams, formatPaginatedResponse } from "../lib/pagination";
import { StorageFactory } from "../services/factories/storage.factory";
import { AuditService } from "../services/audit.service";
import { DocumentComplianceService } from "../services/document-compliance.service.js";
import { DocumentExpiryService } from "../services/document-expiry.service.js";
import { OutboxService } from "../services/outbox.service.js";
import { NotificationService } from "../services/notification.service.js";
import { validateDocumentUploadPayload } from "../lib/document-upload-validation";

export const documentsRouter = Router();

documentsRouter.use(requireAuth, resolveTenantContext as any);

export function isSafeDocumentFileUrl(rawUrl: unknown): boolean {
  if (rawUrl === null || rawUrl === undefined || rawUrl === "") return true;
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !trimmed.includes("..") && !trimmed.includes("\\");
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const SAFE_DOCUMENT_EMPLOYEE_SELECT = {
  id: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  email: true,
  position: true,
  departmentId: true,
  department: {
    select: { id: true, name: true },
  },
} as const;

function resolveDocumentActorRoles(req: AuthRequest) {
  const rawRoles: string[] = [];
  if (Array.isArray(req.user?.roles)) rawRoles.push(...req.user.roles);
  if ((req.user as any)?.role) rawRoles.push(String((req.user as any).role));
  if (req.user?.workspaceRole) {
    const ws = String(req.user.workspaceRole).trim().toLowerCase();
    rawRoles.push(ws, ws.replace(/[\s-]+/g, "_"));
  }
  const roles = new Set(rawRoles.map((r) => String(r).trim().toLowerCase()).filter(Boolean));
  const perms = Array.isArray(req.user?.permissions) ? req.user.permissions : [];
  const denied = new Set(
    (Array.isArray(req.user?.deniedPermissions) ? req.user.deniedPermissions : [])
      .map((p) => String(p).trim().toLowerCase())
      .filter(Boolean)
  );

  const isSuperAdmin = roles.has("super_admin") || roles.has("platform_admin");
  const isTenantAdmin =
    roles.has("tenant_admin") ||
    roles.has("workspace_admin") ||
    roles.has("company_admin") ||
    roles.has("owner") ||
    roles.has("admin");
  const isHr = roles.has("hr_admin") || roles.has("hr_manager") || roles.has("hr");
  const isElevated = isSuperAdmin || isTenantAdmin || isHr;
  const hasExplicitPerm = (code: string) =>
    !denied.has("*") && !denied.has(code.toLowerCase()) && matchesPermissionCode(code, perms);

  return { roles, perms, denied, isSuperAdmin, isTenantAdmin, isHr, isElevated, hasExplicitPerm };
}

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
documentsRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const currentUserId = req.user?.userId;
    const { isSuperAdmin, isTenantAdmin, isHr, isElevated } = resolveDocumentActorRoles(req);

    let currentEmpId: string | undefined;
    if (currentUserId) {
      const emp = await prisma.employee.findFirst({
        where: { tenantId, userId: currentUserId },
        select: { id: true },
      });
      currentEmpId = emp?.id;
    }

    const { category, status, employeeId, search } = req.query;

    const where: any = { tenantId };
    if (category && category !== "all") {
      where.category = String(category);
    }
    if (status && status !== "all") {
      where.status = String(status);
    }

    const andConditions: any[] = [];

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
      } else {
        // Regular Employee scoping:
        // Visible only if: assigned to employee, created by user, explicitly shared, or public policy
        const empConditions: any[] = [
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

    const pagination = parsePaginationParams(req, "createdAt", 20);

    const [total, documents] = await Promise.all([
      prisma.companyDocument.count({ where }),
      prisma.companyDocument.findMany({
        where,
        include: {
          employee: {
            select: SAFE_DOCUMENT_EMPLOYEE_SELECT,
          },
        },
        orderBy: { createdAt: "desc" },
        ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
      }),
    ]);

    if (pagination.isPaginated) {
      return res.json(formatPaginatedResponse(documents, total, pagination));
    }

    res.setHeader("X-Total-Count", String(total));
    return res.json(documents);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list documents." });
  }
});

// POST /api/documents (Upload / Create document entry)
documentsRouter.post("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const currentUserId = req.user?.userId;
    const { isSuperAdmin, isTenantAdmin, isHr, isElevated } = resolveDocumentActorRoles(req);

    let currentEmpId: string | undefined;
    if (currentUserId) {
      const emp = await prisma.employee.findFirst({
        where: { tenantId, userId: currentUserId },
        select: { id: true },
      });
      currentEmpId = emp?.id;
    }

    const {
      title,
      category,
      employeeId,
      fileName,
      fileSize,
      fileType,
      fileUrl,
      requiresSignature,
      expiryDate,
      notes,
    } = req.body;

    if (!title) return res.status(400).json({ error: "Document title is required." });

    // FIX-039: Validate category-specific extension, MIME consistency & binary magic bytes
    const uploadValidation = validateDocumentUploadPayload({
      category: category || "Employment Contract",
      fileName: fileName || undefined,
      fileType: fileType || (fileName ? undefined : "application/pdf"),
      fileUrl: typeof fileUrl === "string" ? fileUrl : undefined,
    });
    if (!uploadValidation.valid) {
      const rejectionCode = uploadValidation.code || "INVALID_DOCUMENT_SIGNATURE";
      const statusCode =
        rejectionCode === "DOCUMENT_TOO_LARGE"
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

    if (fileUrl !== undefined && fileUrl !== null && String(fileUrl).trim() !== "" && !isSafeDocumentFileUrl(fileUrl)) {
      return res.status(400).json({
        error: "Invalid fileUrl scheme. Only https:, http:, or safe relative /api/... paths are permitted.",
        code: "UNSAFE_DOCUMENT_URL",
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
    } else if (resolvedEmployeeId) {
      const targetEmployee = await prisma.employee.findFirst({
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
    const resolvedRequiresSignature =
      requiresSignature !== undefined ? Boolean(requiresSignature) : true;
    // P4-HR06-002: Non-HR / regular employee uploads MUST never self-verify as "verified"
    const initialStatus = resolvedRequiresSignature
      ? "pending_signature"
      : isElevated
        ? "verified"
        : "pending_verification";

    const doc = await prisma.companyDocument.create({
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
        requiresSignature: resolvedRequiresSignature,
        status: initialStatus,
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        notes: enrichedNotes || null,
      },
      include: {
        employee: { select: SAFE_DOCUMENT_EMPLOYEE_SELECT },
      },
    });

    return res.status(201).json(doc);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create document." });
  }
});

// GET /api/documents/compliance/summary (HR Compliance Dashboard Stats & Breakdown)
documentsRouter.get("/compliance/summary", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { isElevated, hasExplicitPerm } = resolveDocumentActorRoles(req);
    if (!isElevated && !hasExplicitPerm("hrm.documents.manage")) {
      return res.status(403).json({
        error: "Forbidden: HR or administrator permissions are required to view organization document compliance.",
        code: "DOCUMENT_COMPLIANCE_FORBIDDEN",
      });
    }

    const departmentId = req.query.departmentId as string | undefined;
    const summary = await DocumentComplianceService.getTenantComplianceSummary(tenantId, {
      departmentId: departmentId && departmentId !== "all" ? departmentId : undefined,
    });

    return res.json(summary);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to calculate document compliance summary." });
  }
});

// GET /api/documents/compliance/expiring (Expiring and Expired Documents List)
documentsRouter.get("/compliance/expiring", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { isElevated, hasExplicitPerm } = resolveDocumentActorRoles(req);
    if (!isElevated && !hasExplicitPerm("hrm.documents.manage")) {
      return res.status(403).json({
        error: "Forbidden: HR or administrator permissions are required to view expiring tenant documents.",
        code: "DOCUMENT_COMPLIANCE_FORBIDDEN",
      });
    }

    const { days, stage, departmentId, search, page, limit } = req.query;
    const result = await DocumentComplianceService.getExpiringDocumentsList(tenantId, {
      days: days !== undefined ? Number(days) : undefined,
      stage: stage as string | undefined,
      departmentId: departmentId && departmentId !== "all" ? (departmentId as string) : undefined,
      search: search as string | undefined,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });

    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch expiring documents list." });
  }
});

// GET /api/documents/compliance/employee/:id (Individual Employee Document Checklist & Status)
documentsRouter.get("/compliance/employee/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { id: employeeId } = req.params;
    const { isElevated, hasExplicitPerm } = resolveDocumentActorRoles(req);

    if (!isElevated && !hasExplicitPerm("hrm.documents.manage")) {
      const currentUserId = req.user?.userId;
      const callerEmp = currentUserId
        ? await prisma.employee.findFirst({
            where: { tenantId, userId: currentUserId },
            select: { id: true },
          })
        : null;

      let isDirectManager = false;
      if (callerEmp && callerEmp.id !== employeeId) {
        const targetEmp = await prisma.employee.findFirst({
          where: { tenantId, id: employeeId },
          select: { id: true, managerId: true },
        });
        isDirectManager = Boolean(targetEmp?.managerId && targetEmp.managerId === callerEmp.id);
      }

      if (!callerEmp || (callerEmp.id !== employeeId && !isDirectManager)) {
        return res.status(403).json({
          error: "Forbidden: You can only view your own or direct reports' document compliance.",
          code: "DOCUMENT_COMPLIANCE_FORBIDDEN",
        });
      }
    }

    const detail = await DocumentComplianceService.getEmployeeDocumentCompliance(tenantId, employeeId);
    return res.json(detail);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch employee document compliance." });
  }
});

// GET /api/documents/:id (Single document details with privacy check)
documentsRouter.get("/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    const currentUserId = req.user?.userId;
    const { isSuperAdmin, isTenantAdmin, isHr, isElevated } = resolveDocumentActorRoles(req);

    let currentEmpId: string | undefined;
    if (currentUserId) {
      const emp = await prisma.employee.findFirst({
        where: { tenantId, userId: currentUserId },
        select: { id: true },
      });
      currentEmpId = emp?.id;
    }

    const doc = await prisma.companyDocument.findUnique({
      where: { id },
      include: {
        employee: { select: SAFE_DOCUMENT_EMPLOYEE_SELECT },
      },
    });

    if (!doc || (tenantId && doc.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Document not found." });
    }

    const isOwner = (currentEmpId && doc.employeeId === currentEmpId) ||
                    (currentUserId && doc.notes && doc.notes.includes(`[Owner:${currentUserId}]`));
    const isShared = doc.notes && (
      (currentUserId && doc.notes.includes(`[SharedWith:${currentUserId}]`)) ||
      (currentEmpId && doc.notes.includes(`[SharedWith:${currentEmpId}]`)) ||
      doc.notes.includes("[SharedWith:all]")
    );
    const isPublicPolicy = !doc.employeeId && !doc.notes?.includes("[Private]") &&
      ["Company Policy", "Handbook", "General", "Corporate Policy"].includes(doc.category || "");
    const isPrivate = (doc.category === "Compensation" || doc.category === "Personal" || doc.notes?.includes("[Private]"));

    if (!isSuperAdmin && !isTenantAdmin) {
      if (isPrivate) {
        if (!isOwner && !isShared) {
          return res.status(403).json({ error: "Access denied: This document is private to its owner.", code: "DOCUMENT_ACCESS_DENIED" });
        }
      } else if (!isHr && !isOwner && !isShared && !isPublicPolicy) {
        return res.status(403).json({ error: "Access denied: You do not have permission to access this document.", code: "DOCUMENT_ACCESS_DENIED" });
      }
    }

    return res.json(doc);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch document." });
  }
});

// POST /api/documents/:id/share - Explicit file sharing
documentsRouter.post("/:id/share", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    const currentUserId = req.user?.userId;
    const { targetUserId, targetEmployeeId, isPublic } = req.body;

    const doc = await prisma.companyDocument.findUnique({ where: { id } });
    if (!doc || (tenantId && doc.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Document not found." });
    }

    let currentEmpId: string | undefined;
    if (currentUserId) {
      const emp = await prisma.employee.findFirst({
        where: { tenantId, userId: currentUserId },
        select: { id: true },
      });
      currentEmpId = emp?.id;
    }
    const { isElevated } = resolveDocumentActorRoles(req);
    const isOwner = (currentEmpId && doc.employeeId === currentEmpId) ||
                    (currentUserId && doc.notes && doc.notes.includes(`[Owner:${currentUserId}]`));
    const isAdmin = isElevated;

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ error: "Forbidden: Only the document owner or an administrator can share this file." });
    }

    let shareToken = "";
    if (isPublic) {
      shareToken = "[SharedWith:all]";
    } else if (targetUserId) {
      const userInTenant = await prisma.user.findFirst({
        where: { id: targetUserId, profile: { tenantId } },
      });
      if (!userInTenant) {
        return res.status(400).json({
          error: "Target user does not exist in your organization.",
          code: "CROSS_TENANT_SHARING_FORBIDDEN"
        });
      }
      shareToken = `[SharedWith:${targetUserId}]`;
    } else if (targetEmployeeId) {
      const empInTenant = await prisma.employee.findFirst({
        where: { id: targetEmployeeId, tenantId },
      });
      if (!empInTenant) {
        return res.status(400).json({
          error: "Target employee does not exist in your organization.",
          code: "CROSS_TENANT_SHARING_FORBIDDEN"
        });
      }
      shareToken = `[SharedWith:${targetEmployeeId}]`;
    } else {
      return res.status(400).json({ error: "targetUserId, targetEmployeeId, or isPublic is required to share." });
    }

    let newNotes = doc.notes || "";
    if (!newNotes.includes(shareToken)) {
      newNotes = newNotes ? `${newNotes} ${shareToken}` : shareToken;
    }

    const updated = await prisma.companyDocument.update({
      where: { id },
      data: { notes: newNotes },
      include: { employee: { select: SAFE_DOCUMENT_EMPLOYEE_SELECT } },
    });

    return res.json({ success: true, message: "Document shared successfully", document: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to share document." });
  }
});

// DELETE /api/documents/:id/share - Revoke document sharing
documentsRouter.delete("/:id/share", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    const currentUserId = req.user?.userId;
    const { targetUserId, targetEmployeeId, revokeAll } = req.body;

    const doc = await prisma.companyDocument.findUnique({ where: { id } });
    if (!doc || (tenantId && doc.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Document not found." });
    }

    const { isElevated } = resolveDocumentActorRoles(req);
    const callerEmp = currentUserId
      ? await prisma.employee.findFirst({ where: { tenantId, userId: currentUserId }, select: { id: true } })
      : null;
    const isOwner =
      (callerEmp?.id && doc.employeeId === callerEmp.id) ||
      (currentUserId && doc.notes && doc.notes.includes(`[Owner:${currentUserId}]`));
    if (!isOwner && !isElevated) {
      return res.status(403).json({ error: "Forbidden: Only the document owner or an administrator can revoke sharing." });
    }

    let shareToken = "";
    if (revokeAll) {
      shareToken = "[SharedWith:all]";
    } else if (targetUserId) {
      shareToken = `[SharedWith:${targetUserId}]`;
    } else if (targetEmployeeId) {
      shareToken = `[SharedWith:${targetEmployeeId}]`;
    }

    let newNotes = doc.notes || "";
    if (shareToken && newNotes.includes(shareToken)) {
      newNotes = newNotes.replace(shareToken, "").trim();
    }

    const updated = await prisma.companyDocument.update({
      where: { id },
      data: { notes: newNotes },
      include: { employee: { select: SAFE_DOCUMENT_EMPLOYEE_SELECT } },
    });

    return res.json({ success: true, message: "Share revoked successfully", document: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to revoke share." });
  }
});

// POST /api/documents/:id/sign (Execute Digital E-Signature)
documentsRouter.post("/:id/sign", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { signatureDataUrl, signerName } = req.body;
    const tenantId = req.user?.tenantId;
    const currentUserId = req.user?.userId;
    const clientIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";

    if (!signatureDataUrl || !signerName) {
      return res.status(400).json({ error: "Signature data and signer name are required." });
    }

    const existing = await prisma.companyDocument.findUnique({ where: { id } });
    if (!existing || (tenantId && existing.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Document not found." });
    }

    const { isElevated } = resolveDocumentActorRoles(req);
    let currentEmpId: string | undefined;
    if (currentUserId) {
      const emp = await prisma.employee.findFirst({
        where: { tenantId, userId: currentUserId },
        select: { id: true },
      });
      currentEmpId = emp?.id;
    }

    const isOwner =
      (currentEmpId && existing.employeeId === currentEmpId) ||
      (currentUserId && existing.notes && existing.notes.includes(`[Owner:${currentUserId}]`));
    const isShared = Boolean(
      existing.notes &&
        ((currentUserId && existing.notes.includes(`[SharedWith:${currentUserId}]`)) ||
          (currentEmpId && existing.notes.includes(`[SharedWith:${currentEmpId}]`)) ||
          existing.notes.includes("[SharedWith:all]"))
    );
    const isPublicPolicy =
      !existing.employeeId &&
      !existing.notes?.includes("[Private]") &&
      ["Company Policy", "Handbook", "General", "Corporate Policy"].includes(existing.category || "");

    // P4-HR06-002: Never allow e-signing shared company-wide policies (mutating the shared row hides it from peers).
    // Direct callers to the per-employee Policy Acknowledgements workflow instead.
    if (existing.employeeId === null || isPublicPolicy) {
      return res.status(400).json({
        error: "Shared company-wide policies cannot be e-signed directly. Please submit a policy acknowledgement instead.",
        code: "POLICY_REQUIRES_ACKNOWLEDGEMENT",
      });
    }

    const canSign = Boolean(isElevated || isOwner);

    if (!canSign) {
      return res.status(403).json({
        error: "Forbidden: You are not authorized to sign this document.",
        code: "DOCUMENT_SIGN_FORBIDDEN",
      });
    }

    // P4-HR06-002: Prevent re-signing already-signed documents to preserve the legal signature audit trail
    if (String(existing.status || "").toLowerCase() === "signed" || Boolean(existing.signedAt)) {
      return res.status(409).json({
        error: "This document has already been signed and its legal audit trail cannot be overwritten.",
        code: "ALREADY_SIGNED",
      });
    }

    const signed = await prisma.companyDocument.update({
      where: { id },
      data: {
        signatureDataUrl,
        signerName,
        signedAt: new Date(),
        signerIp: String(clientIp),
        status: "signed",
      },
      include: {
        employee: { select: SAFE_DOCUMENT_EMPLOYEE_SELECT },
      },
    });

    return res.json({
      success: true,
      message: `Document ${signed.documentCode} successfully signed with digital audit trail!`,
      document: signed,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to sign document." });
  }
});

// Handle Verify Document (Verification & Certification)
async function handleVerifyDocument(req: AuthRequest, res: Response) {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    const verifierName = req.user?.email || "Compliance Officer";

    const { roles, isElevated, hasExplicitPerm } = resolveDocumentActorRoles(req);
    const isEmployeeOnly = roles.size === 1 && roles.has("employee");
    const canVerify = hasExplicitPerm("hrm.documents.verify") || isElevated;

    if (isEmployeeOnly || !canVerify) {
      return res.status(403).json({
        error: "Forbidden: You do not have permission to verify or approve employee documents. Only authorized HR personnel may verify documents.",
      });
    }

    const existing = await prisma.companyDocument.findUnique({ where: { id } });
    if (!existing || (tenantId && existing.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Document not found." });
    }

    const verified = await prisma.companyDocument.update({
      where: { id },
      data: {
        status: "verified",
        verifiedBy: verifierName,
        verifiedAt: new Date(),
      },
      include: {
        employee: { select: SAFE_DOCUMENT_EMPLOYEE_SELECT },
      },
    });

    return res.json({
      success: true,
      message: `Document ${verified.documentCode} verified and certified!`,
      document: verified,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to verify document." });
  }
}

// PUT & POST /api/documents/:id/verify (Verify Document / Mark Approved)
documentsRouter.put("/:id/verify", requireAuth, handleVerifyDocument);
documentsRouter.post("/:id/verify", requireAuth, handleVerifyDocument);

// POST /api/documents/:id/reject (HR rejects document with mandatory reason)
documentsRouter.post("/:id/reject", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const tenantId = req.user?.tenantId;
    const reviewerName = (req.user as any)?.name || (req.user as any)?.email || "HR Reviewer";

    if (!reason || !reason.trim()) {
      return res.status(400).json({ error: "Rejection reason is mandatory." });
    }

    const { roles, isElevated, hasExplicitPerm } = resolveDocumentActorRoles(req);
    const isEmployeeOnly = roles.size === 1 && roles.has("employee");
    const canVerify = hasExplicitPerm("hrm.documents.verify") || isElevated;

    if (isEmployeeOnly || !canVerify) {
      return res.status(403).json({
        error: "Forbidden: You do not have permission to reject employee documents. Only authorized HR personnel may reject documents.",
      });
    }

    const existing = await prisma.companyDocument.findUnique({
      where: { id },
      include: {
        employee: { select: { id: true, userId: true, firstName: true, lastName: true } },
      },
    });
    if (!existing || (tenantId && existing.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Document not found." });
    }

    // P4-HR06-004: Preserve existing [Private], [Owner:...], and [SharedWith:...] access-control tags in notes
    const preservedTags = Array.from(
      new Set(
        String(existing.notes || "").match(/\[(?:Private|Owner:[^\]]+|SharedWith:[^\]]+)\]/gi) || []
      )
    );
    const rejectionEntry = `Rejected: ${reason.trim()}`;
    const nextNotes =
      preservedTags.length > 0 ? `${preservedTags.join(" ")}\n${rejectionEntry}` : rejectionEntry;

    const rejected = await prisma.companyDocument.update({
      where: { id },
      data: {
        status: "rejected",
        notes: nextNotes,
        verifiedBy: reviewerName,
        verifiedAt: new Date(),
      },
      include: {
        employee: { select: SAFE_DOCUMENT_EMPLOYEE_SELECT },
      },
    });

    try {
      await AuditService.logMutation({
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
    } catch (auditErr: any) {
      console.warn("[documents.reject] Audit log creation failed:", auditErr?.message);
    }

    // P4-HR06-004: Emit employee notification matching compliance/page.tsx rejection confirmation
    try {
      const ownerTagMatch = String(existing.notes || "").match(/\[Owner:([^\]]+)\]/i);
      const notifyUserId = (existing as any).employee?.userId || ownerTagMatch?.[1] || null;
      if (notifyUserId) {
        await NotificationService.createNotification({
          tenantId: existing.tenantId,
          userId: notifyUserId,
          title: `Document Rejected: ${existing.title}`,
          message: `Your document "${existing.title}" (${existing.documentCode}) was rejected by ${reviewerName}. Reason: ${reason.trim()}. Please upload a replacement.`,
          type: "DOCUMENT_REJECTED",
          actionUrl: "/me/documents",
          metadata: {
            documentId: existing.id,
            documentCode: existing.documentCode,
            reason: reason.trim(),
            reviewer: reviewerName,
          },
        });
      }
    } catch (notifErr: any) {
      console.warn("[documents.reject] Employee notification failed:", notifErr?.message);
    }

    return res.json({
      success: true,
      message: `Document ${rejected.documentCode} has been marked as rejected.`,
      document: rejected,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to reject document." });
  }
});

// POST /api/documents/:id/renew (Submit Document Renewal)
documentsRouter.post("/:id/renew", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const currentUserId = req.user?.userId;
    const { isSuperAdmin, isTenantAdmin, isHr, isElevated } = resolveDocumentActorRoles(req);

    let currentEmpId: string | undefined;
    if (currentUserId) {
      const emp = await prisma.employee.findFirst({
        where: { tenantId, userId: currentUserId },
        select: { id: true },
      });
      currentEmpId = emp?.id;
    }

    const predecessor = await prisma.companyDocument.findUnique({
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

    const {
      fileUrl,
      fileName,
      fileSize = "1.5 MB",
      fileType = "application/pdf",
      expiryDate,
      notes,
      title,
    } = req.body;

    if (!fileUrl && !fileName) {
      return res.status(400).json({ error: "Replacement file (fileUrl or fileName) is required for document renewal." });
    }

    const renewUploadValidation = validateDocumentUploadPayload({
      category: predecessor.category || "General",
      fileName: fileName || undefined,
      fileType: fileType || (fileName ? undefined : "application/pdf"),
      fileUrl: typeof fileUrl === "string" ? fileUrl : undefined,
    });
    if (!renewUploadValidation.valid) {
      return res.status(renewUploadValidation.statusCode || 400).json({
        error: renewUploadValidation.error,
        code: renewUploadValidation.code || "INVALID_DOCUMENT_SIGNATURE",
      });
    }

    if (fileUrl !== undefined && fileUrl !== null && String(fileUrl).trim() !== "" && !isSafeDocumentFileUrl(fileUrl)) {
      return res.status(400).json({
        error: "Invalid fileUrl scheme. Only https:, http:, or safe relative /api/... paths are permitted.",
        code: "UNSAFE_DOCUMENT_URL",
      });
    }

    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const newDocCode = `DOC-RNW-${randomSuffix}`;
    const renewalTitle = title || predecessor.title;
    const renewalExpiry = expiryDate ? new Date(expiryDate) : null;

    // Execute atomic update + insert
    const [updatedPredecessor, newDocument] = await prisma.$transaction([
      prisma.companyDocument.update({
        where: { id: predecessor.id },
        data: {
          status: "superseded",
          notes: predecessor.notes
            ? `${predecessor.notes}\n[Superseded by renewal ${newDocCode} on ${new Date().toISOString()}]`
            : `[Superseded by renewal ${newDocCode} on ${new Date().toISOString()}]`,
        },
      }),
      prisma.companyDocument.create({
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
          employee: { select: SAFE_DOCUMENT_EMPLOYEE_SELECT },
          documentType: true,
        },
      }),
    ]);

    // Audit logging
    try {
      await AuditService.logMutation({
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
    } catch (auditErr: any) {
      console.warn("[documents.renew] Audit log creation failed:", auditErr.message);
    }

    // Transactional Outbox Event
    try {
      await OutboxService.createOutboxEvent({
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
    } catch (outboxErr: any) {
      console.warn("[documents.renew] Outbox event creation failed:", outboxErr.message);
    }

    // In-app notifications
    try {
      const hrRoles = await prisma.userRole.findMany({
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
        await NotificationService.createNotification({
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
    } catch (notifErr: any) {
      console.warn("[documents.renew] Notification failed:", notifErr.message);
    }

    return res.status(201).json({
      success: true,
      message: `Document renewal submitted successfully (${newDocument.documentCode}). Predecessor superseded and renewal submitted for verification.`,
      document: newDocument,
      predecessor: updatedPredecessor,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to renew document." });
  }
});

// DELETE /api/documents/:id (Delete document)
documentsRouter.delete("/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;

    const { roles, isElevated, hasExplicitPerm } = resolveDocumentActorRoles(req);
    const isEmployeeOnly = roles.size === 1 && roles.has("employee");
    const canDelete = hasExplicitPerm("hrm.documents.delete") || isElevated;

    if (isEmployeeOnly || !canDelete) {
      return res.status(403).json({
        error: "Forbidden: You do not have permission to delete employee documents.",
      });
    }

    const existing = await prisma.companyDocument.findUnique({ where: { id } });
    if (!existing || (tenantId && existing.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Document not found or access denied." });
    }

    await prisma.companyDocument.delete({ where: { id } });
    return res.json({ success: true, message: "Document deleted from vault." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete document." });
  }
});

// GET /api/documents/summary (Metrics)
documentsRouter.get("/summary/stats", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { isElevated, hasExplicitPerm } = resolveDocumentActorRoles(req);
    if (!isElevated && !hasExplicitPerm("hrm.documents.manage")) {
      return res.status(403).json({
        error: "Forbidden: HR or administrator permissions are required to view organization document metrics.",
        code: "DOCUMENT_STATS_FORBIDDEN",
      });
    }

    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary/stats (companyDocument) totals
    const allDocs = await prisma.companyDocument.findMany({ where: { tenantId } });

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
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate document metrics." });
  }
});

/**
 * GET /api/documents/:id/stream
 * Secure authenticated binary document streaming route with tenant isolation,
 * ownership checks, on-the-fly decryption, and hardened security headers.
 */
documentsRouter.get("/:id/stream", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    // 1. Fetch StoredDocument or CompanyDocument metadata
    const storedDoc = await prisma.storedDocument.findFirst({
      where: { id, tenantId },
    });

    let companyDoc: any = null;
    if (!storedDoc) {
      companyDoc = await prisma.companyDocument.findFirst({
        where: { id, tenantId },
      });
    }

    if (!storedDoc && !companyDoc) {
      return res.status(404).json({ error: "Document not found or access denied." });
    }

    // 2. Ownership / RBAC check
    const currentUserId = req.user?.userId || (req.user as any)?.id;
    const { isSuperAdmin, isTenantAdmin, isHr, isElevated } = resolveDocumentActorRoles(req);

    let currentEmpId: string | undefined;
    if (currentUserId) {
      const emp = await prisma.employee.findFirst({
        where: { tenantId, userId: currentUserId },
        select: { id: true },
      });
      currentEmpId = emp?.id;
    }

    if (storedDoc) {
      // P4-HR06-001: Allow HR/Admin, direct uploader, OR the owning employee when a tenant-scoped
      // CompanyDocument links to `/api/documents/${storedDoc.id}/stream` (or Storage ID) with employeeId === currentEmpId.
      // Still fail closed when storedDoc is unlinked and uploadedById is null/other.
      const isDirectUploader = Boolean(storedDoc.uploadedById && storedDoc.uploadedById === currentUserId);
      let isLinkedEmployeeDocOwner = false;
      if (!isElevated && !isDirectUploader && currentEmpId) {
        const expectedStreamPath = `/api/documents/${storedDoc.id}/stream`;
        const linkedCompanyDoc = await prisma.companyDocument.findFirst({
          where: {
            tenantId,
            employeeId: currentEmpId,
            OR: [
              { fileUrl: expectedStreamPath },
              { fileUrl: { contains: expectedStreamPath } },
              { notes: { contains: `Storage ID: ${storedDoc.id}` } },
            ],
          },
          select: { id: true, tenantId: true, employeeId: true, fileUrl: true, notes: true },
        });
        isLinkedEmployeeDocOwner = Boolean(
          linkedCompanyDoc &&
            linkedCompanyDoc.tenantId === tenantId &&
            linkedCompanyDoc.employeeId === currentEmpId &&
            (String(linkedCompanyDoc.fileUrl || "").includes(expectedStreamPath) ||
              String(linkedCompanyDoc.notes || "").includes(`Storage ID: ${storedDoc.id}`))
        );
      }

      if (!isElevated && !isDirectUploader && !isLinkedEmployeeDocOwner) {
        return res.status(403).json({
          error: "Forbidden: You do not have permission to access this private document.",
          code: "DOCUMENT_ACCESS_DENIED"
        });
      }
    } else if (companyDoc) {
      const isOwner = (currentEmpId && companyDoc.employeeId === currentEmpId) ||
                      (currentUserId && companyDoc.notes && companyDoc.notes.includes(`[Owner:${currentUserId}]`));
      const isShared = companyDoc.notes && (
        (currentUserId && companyDoc.notes.includes(`[SharedWith:${currentUserId}]`)) ||
        (currentEmpId && companyDoc.notes.includes(`[SharedWith:${currentEmpId}]`)) ||
        companyDoc.notes.includes("[SharedWith:all]")
      );
      // FIX-005 (P3-06): Fail closed for ALL employee-attached / statutory documents (PAN, Aadhaar, Bank Proof, Contracts, etc.)
      const isPublicCompanyPolicy =
        !companyDoc.employeeId &&
        !companyDoc.notes?.includes("[Private]") &&
        ["policy", "policies", "handbook", "template", "announcement", "public"].includes(
          String(companyDoc.category || "").toLowerCase().trim()
        );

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
    const storage = await StorageFactory.getDriver("TENANT", tenantId);
    let streamResult;
    try {
      streamResult = await storage.getStream(tenantId, id);
    } catch (streamErr: any) {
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
    const forceAttachment =
      mime.includes("svg") ||
      mime.includes("html") ||
      mime.includes("xml") ||
      /\.(svg|svgz|html?|xhtml|xml)$/i.test(String(metadata.originalName || ""));
    res.setHeader("Content-Type", metadata.mimeType || "application/octet-stream");
    res.setHeader("Content-Length", metadata.sizeBytes.toString());
    res.setHeader(
      "Content-Disposition",
      `${forceAttachment ? "attachment" : "inline"}; filename="${encodeURIComponent(metadata.originalName)}"`
    );
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("X-Document-Sha256", metadata.sha256Hash);

    // 5. Pipe decrypted binary stream to client
    stream.pipe(res);
  } catch (err: any) {
    console.error(`[GET /api/documents/:id/stream ERROR]:`, err);
    return res.status(500).json({ error: err.message || "Failed to stream document." });
  }
});

