import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth.js";
import { resolveTenantContext } from "../middleware/tenant-context.middleware.js";
import { getTenantDb } from "../context/tenant-context.js";
import { documentService } from "../services/document.service.js";
import { DocumentComplianceService } from "../services/document-compliance.service.js";
import { ContractLifecycleService } from "../services/contract-lifecycle.service.js";
import { AuditService } from "../services/audit.service.js";
import { OutboxService } from "../services/outbox.service.js";
import { NotificationService } from "../services/notification.service.js";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { validateDocumentUploadPayload } from "../lib/document-upload-validation";

export const meDocumentsRouter = Router();
meDocumentsRouter.use(requireAuth, resolveTenantContext);

function isSafeDocumentFileUrl(rawUrl: unknown): boolean {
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

async function resolveEmployee(
  req: AuthRequest,
  options: { allowTerminated?: boolean } = {}
) {
  const tenantId = req.user?.tenantId!;
  const user = req.user!;
  const userId = user.userId || (user as any).id;
  if (!tenantId || !userId) return null;
  const db = getTenantDb();
  const excludedStatuses = (options.allowTerminated ? ["inactive"] : ["terminated", "inactive"]) as any[];
  return await db.employee.findFirst({
    where: {
      tenantId,
      userId,
      status: { notIn: excludedStatuses },
    },
  });
}

// My Company Documents (P4-HR06-001: allow terminated employees read-only access to own historical docs
// and expose employee-owned verified/signed/pending_verification docs alongside published company policies)
meDocumentsRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req, { allowTerminated: true });
    if (!employee) return res.json([]);

    const db = getTenantDb();
    const docs = await db.companyDocument.findMany({
      where: {
        tenantId,
        AND: [
          {
            OR: [
              {
                employeeId: employee.id,
                status: { in: ["published", "verified", "signed", "pending_verification"] },
              },
              {
                employeeId: null,
                status: "published",
              },
            ],
          },
          {
            NOT: [
              { notes: { contains: "[Private]", mode: "insensitive" } },
              { title: { contains: "[Private]", mode: "insensitive" } },
            ],
          },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const formatted = docs.map((d: any) => ({
      ...d,
      requiresAcknowledgment: Boolean(d.requiresSignature),
      lastUpdate: d.effectiveDate
        ? new Date(d.effectiveDate).toISOString().split("T")[0]
        : d.updatedAt
          ? new Date(d.updatedAt).toISOString().split("T")[0]
          : "",
    }));
    return res.json(formatted);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// My HR-Issued Letters (M-P0-34 + P4-HR06-001: allow terminated employees read-only access to issued letters)
meDocumentsRouter.get("/letters", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req, { allowTerminated: true });
    if (!employee) return res.json([]);

    const letters = await documentService.listGeneratedLetters(tenantId, {
      employeeId: employee.id,
      letterType: req.query.letterType ? String(req.query.letterType) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    return res.json(letters);
  } catch (err: any) {
    return res.status(500).json({ error: "Failed to load HR letters." });
  }
});

meDocumentsRouter.get("/letters/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req, { allowTerminated: true });
    if (!employee) return res.status(404).json({ error: "Letter not found." });

    const letter = await documentService.getGeneratedLetter(tenantId, req.params.id);
    if (!letter || letter.employeeId !== employee.id) {
      return res.status(404).json({ error: "Letter not found." });
    }
    return res.json(letter);
  } catch (err: any) {
    return res.status(404).json({ error: "Letter not found." });
  }
});

// My Contracts (read-only access preserved for terminated employees)
meDocumentsRouter.get("/contracts", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req, { allowTerminated: true });
    if (!employee) return res.json([]);

    const contracts = await documentService.listContracts(tenantId, {
      employeeId: employee.id,
    });
    const now = new Date();
    const evaluated = contracts.map((c: any) => {
      const cls = ContractLifecycleService.classifyContract(c, now);
      return {
        ...c,
        classification: cls.classification,
        daysRemaining: cls.daysRemaining,
        isExpired: cls.isExpired,
        isExpiringSoon: cls.isExpiringSoon,
        stage: cls.stage,
      };
    });
    return res.json(evaluated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// My Acknowledgements (read-only access preserved for terminated employees)
meDocumentsRouter.get("/acknowledgements", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req, { allowTerminated: true });
    if (!employee) return res.json([]);

    const acks = await documentService.listAcknowledgements(tenantId, {
      employeeId: employee.id,
    });
    return res.json(acks);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Acknowledge Policy / Document
meDocumentsRouter.post("/acknowledgements/:documentId", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(403).json({ error: "Employee profile not found" });

    const ipAddress = req.ip || (req.headers["x-forwarded-for"] as string) || "127.0.0.1";
    const result = await documentService.submitAcknowledgement(
      tenantId,
      employee.id,
      req.params.documentId,
      ipAddress,
      req.body.comments
    );
    return res.json(result);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// My Document / Letter Requests (read-only access preserved for terminated employees)
meDocumentsRouter.get("/requests", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req, { allowTerminated: true });
    if (!employee) return res.json([]);

    const requests = await documentService.listRequests(tenantId, {
      employeeId: employee.id,
    });
    return res.json(requests);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

meDocumentsRouter.post("/requests", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(403).json({ error: "Employee profile not found" });

    const request = await documentService.createRequest(tenantId, employee.id, req.body);
    return res.status(201).json(request);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// GET /api/v1/me/documents/compliance (My Mandatory Compliance Status & Checklist)
meDocumentsRouter.get("/compliance", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req, { allowTerminated: true });
    if (!employee) return res.status(403).json({ error: "Employee profile not found" });

    const compliance = await DocumentComplianceService.getEmployeeDocumentCompliance(tenantId, employee.id);
    return res.json(compliance);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/me/documents/:id/renew (Submit renewal for my document)
meDocumentsRouter.post("/:id/renew", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(403).json({ error: "Employee profile not found" });

    const { id } = req.params;
    const db = getTenantDb();

    const predecessor = await db.companyDocument.findUnique({
      where: { id },
      include: {
        employee: { select: { id: true, userId: true, firstName: true, lastName: true } },
      },
    });

    if (!predecessor || predecessor.tenantId !== tenantId || predecessor.employeeId !== employee.id) {
      return res.status(404).json({ error: "Document not found or you do not have permission to renew it." });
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

    const uploadValidation = validateDocumentUploadPayload({
      category: predecessor.category || "General",
      fileName: fileName || undefined,
      fileType: fileType || (fileName ? undefined : "application/pdf"),
      fileUrl: typeof fileUrl === "string" ? fileUrl : undefined,
    });
    if (!uploadValidation.valid) {
      return res.status(uploadValidation.statusCode || 400).json({
        error: uploadValidation.error,
        code: uploadValidation.code || "INVALID_DOCUMENT_SIGNATURE",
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

    const [updatedPredecessor, newDocument] = await db.$transaction([
      db.companyDocument.update({
        where: { id: predecessor.id },
        data: {
          status: "superseded",
          notes: predecessor.notes
            ? `${predecessor.notes}\n[Superseded by renewal ${newDocCode} on ${new Date().toISOString()}]`
            : `[Superseded by renewal ${newDocCode} on ${new Date().toISOString()}]`,
        },
      }),
      db.companyDocument.create({
        data: {
          tenantId,
          employeeId: employee.id,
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
          notes: notes ? `Self-service renewal: ${notes}` : `Self-service renewal for predecessor ${predecessor.documentCode}`,
        },
        include: {
          employee: { include: { department: true } },
          documentType: true,
        },
      }),
    ]);

    // Audit Log
    try {
      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId || "system",
        action: "DOCUMENT_RENEWAL_SUBMITTED",
        entityType: "CompanyDocument",
        entityId: newDocument.id,
        metadata: {
          predecessorId: predecessor.id,
          predecessorCode: predecessor.documentCode,
          newDocumentCode: newDocument.documentCode,
          selfService: true,
        },
      });
    } catch (auditErr: any) {
      console.warn("[meDocuments.renew] Audit log creation failed:", auditErr.message);
    }

    // Outbox Event
    try {
      await OutboxService.createOutboxEvent({
        tenantId,
        eventType: "DOCUMENT_RENEWAL_SUBMITTED",
        entityType: "CompanyDocument",
        entityId: newDocument.id,
        actorId: req.user?.userId,
        payload: {
          predecessorId: predecessor.id,
          predecessorCode: predecessor.documentCode,
          newDocumentId: newDocument.id,
          newDocumentCode: newDocument.documentCode,
          employeeId: employee.id,
          selfService: true,
        },
      });
    } catch (outboxErr: any) {
      console.warn("[meDocuments.renew] Outbox event failed:", outboxErr.message);
    }

    // Notify HR
    try {
      const hrRoles = await db.userRole.findMany({
        where: {
          tenantId,
          role: { in: ["hr_admin", "super_admin"] },
        },
        select: { userId: true },
        take: 5,
      });

      const empName = `${employee.firstName || ""} ${employee.lastName || ""}`.trim() || "An employee";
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
      console.warn("[meDocuments.renew] Notification failed:", notifErr.message);
    }

    return res.status(201).json({
      success: true,
      message: `Document renewal submitted successfully (${newDocument.documentCode}). Awaiting HR verification.`,
      document: newDocument,
      predecessor: updatedPredecessor,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});
