import { Router, Response } from "express";
import multer from "multer";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireCoreModule } from "../middleware/entitlements";
import {
  isManagerOrAboveActor,
  isPayrollOrFinanceActor,
  requireManagerOrAboveGuard,
  requirePayrollFinanceGuard,
  resolveActorEmployee,
} from "../middleware/domain-rbac.middleware";
import { autoPostExpenseToLedger } from "../services/ledger-posting.service";
import { StorageFactory } from "../services/factories/storage.factory";
import { validateFileBuffer, MAX_UPLOAD_SIZE_BYTES } from "../services/storage/file-validator";
import { tesseractOcrService } from "../services/ocr/tesseract-ocr.service";
import { ReimbursementApprovalService } from "../services/reimbursement-approval.service";
import { AuditService } from "../services/audit.service";
import { OutboxService } from "../services/outbox.service";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const expensesRouter = Router();
expensesRouter.use(requireAuth, resolveTenantContext, requireCoreModule("finance"));
const approvalService = new ReimbursementApprovalService(prisma as any);

// CA-17: Strict non-PII employee projection (never leak salary, pan, aadhaar, bankAccount, bankIfsc)
const SAFE_EXPENSE_EMPLOYEE_SELECT = {
  id: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  email: true,
  department: { select: { id: true, name: true } },
};

// Configure disk-backed streaming memory buffer with strict 10MB early rejection
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES, // 10 Megabytes
  },
});

// Default seed categories for new tenants
const DEFAULT_EXPENSE_CATEGORIES = [
  { name: "Travel & Mileage", code: "TRV", monthlyLimit: 50000, requiresReceipt: true, icon: "Plane" },
  { name: "Client Meals & Food", code: "MEL", monthlyLimit: 20000, requiresReceipt: true, icon: "Coffee" },
  { name: "IT Hardware & Equipment", code: "EQP", monthlyLimit: 100000, requiresReceipt: true, icon: "Laptop" },
  { name: "Software Subscriptions", code: "SFT", monthlyLimit: 35000, requiresReceipt: true, icon: "Layers" },
  { name: "Medical Reimbursement", code: "MED", monthlyLimit: 25000, requiresReceipt: true, icon: "Plus" },
  { name: "General Office Supplies", code: "GEN", monthlyLimit: 15000, requiresReceipt: false, icon: "Receipt" },
];

/**
 * Auto-seed default expense categories if tenant has none
 */
async function ensureSeedCategories(tenantId: string) {
  const count = await prisma.expenseCategory.count({ where: { tenantId } });
  if (count === 0) {
    for (const c of DEFAULT_EXPENSE_CATEGORIES) {
      await prisma.expenseCategory.create({
        data: {
          tenantId,
          name: c.name,
          code: c.code,
          monthlyLimit: c.monthlyLimit,
          requiresReceipt: c.requiresReceipt,
          icon: c.icon,
        },
      });
    }
  }
}

// GET /api/expenses/categories (List expense categories)
expensesRouter.get("/categories", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    await ensureSeedCategories(tenantId);

    const categories = await prisma.expenseCategory.findMany({
      where: { tenantId },
      include: {
        _count: {
          select: { claims: true },
        },
      },
      orderBy: { createdAt: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(categories);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list expense categories." });
  }
});

// POST /api/expenses/categories (Create category — Finance/HR/Admin only)
expensesRouter.post(
  "/categories",
  requireAuth,
  requirePayrollFinanceGuard({
    allowedPermissions: ["finance.expenses", "hrm.expenses"],
    deniedMessage: "Forbidden: Finance, HR, or Admin privileges are required to create expense categories.",
  }),
  async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { name, code, monthlyLimit, requiresReceipt, icon } = req.body;

    if (!name || !code) {
      return res.status(400).json({ error: "Category name and code are required." });
    }

    const category = await prisma.expenseCategory.create({
      data: {
        tenantId,
        name,
        code: String(code).toUpperCase().trim(),
        monthlyLimit: monthlyLimit ? Number(monthlyLimit) : null,
        requiresReceipt: requiresReceipt !== undefined ? Boolean(requiresReceipt) : true,
        icon: icon || "Receipt",
      },
    });

    return res.status(201).json(category);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create category." });
  }
});

// PUT /api/expenses/categories/:id (Update category — Finance/HR/Admin only)
expensesRouter.put(
  "/categories/:id",
  requireAuth,
  requirePayrollFinanceGuard({
    allowedPermissions: ["finance.expenses", "hrm.expenses"],
    deniedMessage: "Forbidden: Finance, HR, or Admin privileges are required to update expense categories.",
  }),
  async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;

    const existing = await prisma.expenseCategory.findUnique({ where: { id } });
    if (!existing || (tenantId && existing.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Category not found." });
    }

    const { name, code, monthlyLimit, requiresReceipt, icon } = req.body;

    const updated = await prisma.expenseCategory.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(code && { code: String(code).toUpperCase().trim() }),
        ...(monthlyLimit !== undefined && { monthlyLimit: monthlyLimit ? Number(monthlyLimit) : null }),
        ...(requiresReceipt !== undefined && { requiresReceipt: Boolean(requiresReceipt) }),
        ...(icon && { icon }),
      },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update category." });
  }
});

// DELETE /api/expenses/categories/:id (Delete category — Finance/HR/Admin only)
expensesRouter.delete(
  "/categories/:id",
  requireAuth,
  requirePayrollFinanceGuard({
    allowedPermissions: ["finance.expenses", "hrm.expenses"],
    deniedMessage: "Forbidden: Finance, HR, or Admin privileges are required to delete expense categories.",
  }),
  async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;

    const existing = await prisma.expenseCategory.findUnique({ where: { id } });
    if (!existing || (tenantId && existing.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Category not found." });
    }

    const claimsCount = await prisma.expenseClaim.count({ where: { categoryId: id } });
    if (claimsCount > 0) {
      return res.status(400).json({ error: `Cannot delete: Category has ${claimsCount} claims filed under it.` });
    }

    await prisma.expenseCategory.delete({ where: { id } });
    return res.json({ success: true, message: "Category deleted." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete category." });
  }
});

// GET /api/expenses/claims (List expense claims with filters)
expensesRouter.get("/claims", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { status, categoryId, employeeId, search } = req.query;

    const where: any = { tenantId };
    const isFinanceOrHrAdmin = isPayrollOrFinanceActor(req, ["finance.expenses", "hrm.expenses"]);
    if (!isFinanceOrHrAdmin) {
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      if (!actorEmp) {
        return res.json([]);
      }
      if (isManagerOrAboveActor(req, ["hrm.expenses.approve"])) {
        // P5-MGR06-001: Non-HR/non-Finance managers see only their own claims and their direct reports' claims
        if (employeeId && employeeId !== "all") {
          const requestedId = String(employeeId);
          if (requestedId === actorEmp.id) {
            where.employeeId = actorEmp.id;
          } else {
            where.AND = [
              { employeeId: requestedId },
              { employee: { managerId: actorEmp.id } },
            ];
          }
        } else {
          where.OR = [
            { employeeId: actorEmp.id },
            { employee: { managerId: actorEmp.id } },
          ];
        }
      } else {
        where.employeeId = actorEmp.id;
      }
    } else if (employeeId && employeeId !== "all") {
      where.employeeId = String(employeeId);
    }
    if (status && status !== "all") {
      where.status = String(status);
    }
    if (categoryId && categoryId !== "all") {
      where.categoryId = String(categoryId);
    }
    if (search) {
      where.OR = [
        { claimCode: { contains: String(search) } },
        { title: { contains: String(search) } },
        { merchant: { contains: String(search) } },
        { employee: { firstName: { contains: String(search) } } },
        { employee: { lastName: { contains: String(search) } } },
      ];
    }

    const claims = await prisma.expenseClaim.findMany({
      where,
      include: {
        employee: {
          select: SAFE_EXPENSE_EMPLOYEE_SELECT,
        },
        category: true,
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(claims);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list expense claims." });
  }
});

/**
 * POST /api/expenses/claims/upload-receipt
 * Multipart upload endpoint:
 * 1. Checks 10MB limit and validates binary magic bytes (PDF, PNG, JPEG)
 * 2. Encrypts payload with AES-256-GCM and stores in tenant directory
 * 3. Persists StoredDocument with SHA-256 hash
 * 4. Runs self-hosted Tesseract OCR (Advisory)
 * 5. Checks for duplicate receipt hashes within last 60 days
 */
expensesRouter.post(
  "/claims/upload-receipt",
  requireAuth,
  upload.single("receipt"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: "No receipt file provided in multipart payload." });
      }

      // 1. Binary Magic Bytes & Size Validation
      const val = validateFileBuffer(file.buffer, file.originalname, file.mimetype);
      if (!val.isValid) {
        return res.status(400).json({ error: val.error });
      }

      // 2. Encrypt and save to tenant-isolated disk storage via StorageFactory
      const storage = await StorageFactory.getDriver("TENANT", tenantId);
      const stored = await storage.save(
        tenantId,
        {
          buffer: file.buffer,
          originalName: file.originalname,
          mimeType: val.detectedMime!,
          sizeBytes: file.size,
        },
        "expense_receipt",
        undefined,
        (req.user as any)?.userId || (req.user as any)?.id
      );

      // 3. Advisory OCR extraction (Local self-hosted)
      const ocrResult = await tesseractOcrService.processReceiptBuffer(
        file.buffer,
        val.detectedMime!
      );

      // 4. Duplicate receipt detection (look for existing receipt with identical SHA-256 in last 60 days)
      const sixtyDaysAgo = new Date();
      sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

      const existingReceiptHash = await prisma.expenseClaim.findFirst({
        where: {
          tenantId,
          receiptHash: stored.sha256Hash,
          createdAt: { gte: sixtyDaysAgo },
          status: { not: "rejected" },
        },
        select: { id: true, claimCode: true, merchant: true, amount: true },
      });

      return res.status(201).json({
        success: true,
        storedDocument: stored,
        streamUrl: `/api/documents/${stored.id}/stream`,
        ocr: ocrResult,
        isDuplicateWarning: Boolean(existingReceiptHash),
        duplicateNotice: existingReceiptHash
          ? `Receipt hash matches existing claim ${existingReceiptHash.claimCode} (${existingReceiptHash.merchant} ₹${existingReceiptHash.amount}).`
          : undefined,
      });
    } catch (err: any) {
      console.error("[RECEIPT UPLOAD ERROR]:", err);
      return res.status(500).json({ error: err.message || "Failed to process receipt upload." });
    }
  }
);

// POST /api/expenses/claims (Submit expense claim)
expensesRouter.post("/claims", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const {
      employeeId,
      categoryId,
      title,
      amount,
      expenseDate,
      merchant,
      description,
      receiptUrl,
      receiptName,
      storedDocumentId,
      receiptHash,
      receiptPath,
      receiptMime,
      receiptSize,
      ocrExtracted,
      ocrConfidence,
      ocrStatus,
      isDuplicateWarning,
    } = req.body;

    if (!categoryId || !title || !amount || !merchant) {
      return res.status(400).json({ error: "Category, title, amount, and merchant are required." });
    }

    // FIX-007: Prevent employee IDOR — only HR/Finance/Admin may submit claims on behalf of another employee
    const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
    const canSubmitForOthers = isPayrollOrFinanceActor(req) || isManagerOrAboveActor(req);
    const resolvedEmployeeId =
      employeeId && String(employeeId).trim()
        ? String(employeeId).trim()
        : actorEmp?.id || "";

    if (!resolvedEmployeeId) {
      return res.status(400).json({ error: "A valid employee profile is required to submit an expense claim." });
    }
    if (!canSubmitForOthers && actorEmp?.id && resolvedEmployeeId !== actorEmp.id) {
      return res.status(403).json({
        error: "Forbidden: You can only submit expense claims for your own employee profile.",
        code: "EXPENSE_IDOR_FORBIDDEN",
      });
    }
    if (!canSubmitForOthers && !actorEmp?.id) {
      return res.status(403).json({
        error: "Forbidden: No linked employee profile found for your account.",
        code: "EXPENSE_EMPLOYEE_REQUIRED",
      });
    }

    const claim = await prisma.$transaction(async (tx) => {
      // PO-DEC-03: Enforce category monthly spending limit inside transaction
      const limitCheck = await approvalService.checkCategoryMonthlyLimit(
        tenantId,
        resolvedEmployeeId,
        categoryId,
        Number(amount),
        expenseDate ? new Date(expenseDate) : new Date(),
        tx
      );

      if (!limitCheck.withinLimit) {
        const err: any = new Error(
          `Expense claim exceeds monthly spending limit for this category. Limit: ₹${limitCheck.monthlyLimit}, Current: ₹${limitCheck.currentMonthlySpend}, Claim: ₹${amount}, Projected Total: ₹${limitCheck.projectedTotal}.`
        );
        err.statusCode = 400;
        err.categoryLimit = limitCheck;
        throw err;
      }

      // Duplicate detection across last 60 days
      const sixtyDaysAgo = new Date();
      sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

      const dupClaim = await tx.expenseClaim.findFirst({
        where: {
          tenantId,
          employeeId: resolvedEmployeeId,
          amount: Number(amount),
          merchant: String(merchant).trim(),
          expenseDate: { gte: sixtyDaysAgo },
          status: { not: "rejected" },
        },
      });

      const duplicateFlag = isDuplicateWarning || Boolean(dupClaim);

      // Generate unique claim code (e.g. EXP-8429)
      const randomCode = Math.floor(1000 + Math.random() * 9000);
      const claimCode = `EXP-${randomCode}`;

      const created = await tx.expenseClaim.create({
        data: {
          tenantId,
          employeeId: resolvedEmployeeId,
          categoryId,
          claimCode,
          title,
          amount: Number(amount),
          expenseDate: expenseDate ? new Date(expenseDate) : new Date(),
          merchant,
          description: description || null,
          receiptUrl: storedDocumentId ? `/api/documents/${storedDocumentId}/stream` : (receiptUrl || null),
          receiptName: receiptName || null,
          storedDocumentId: storedDocumentId || null,
          receiptHash: receiptHash || null,
          receiptPath: receiptPath || null,
          receiptMime: receiptMime || null,
          receiptSize: receiptSize ? Number(receiptSize) : null,
          ocrExtracted: ocrExtracted ? ocrExtracted : undefined,
          ocrConfidence: ocrConfidence ? Number(ocrConfidence) : null,
          ocrStatus: ocrStatus || (ocrExtracted ? "completed" : "not_processed"),
          isDuplicateWarning: duplicateFlag,
          status: "pending",
        },
        include: {
          employee: { select: SAFE_EXPENSE_EMPLOYEE_SELECT },
          category: true,
        },
      });

      // Link storedDocument entityId if provided
      if (storedDocumentId) {
        await tx.storedDocument.updateMany({
          where: { id: storedDocumentId, tenantId },
          data: { entityId: created.id },
        });
      }

      return created;
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "expense.claim.created",
      entityType: "ExpenseClaim",
      entityId: claim.id,
      newState: { claimCode: claim.claimCode, title: claim.title, amount: Number(claim.amount), merchant: claim.merchant },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "expense.claim.created",
      entityType: "expense_claim",
      entityId: claim.id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { claimCode: claim.claimCode, amount: Number(claim.amount), merchant: claim.merchant },
    }).catch(() => {});

    return res.status(201).json(claim);
  } catch (err: any) {
    if (err.statusCode === 400) {
      return res.status(400).json({ error: err.message, categoryLimit: err.categoryLimit });
    }
    return res.status(500).json({ error: err.message || "Failed to submit expense claim." });
  }
});

// GET /api/expenses/claims/authorized-for-payroll (Mounted BEFORE /claims/:id so it is never shadowed)
expensesRouter.get(
  "/claims/authorized-for-payroll",
  requireAuth,
  requirePayrollFinanceGuard({
    allowedPermissions: ["finance.expenses", "hrm.payroll", "hrm.expenses"],
    deniedMessage: "Forbidden: Payroll or Finance privileges are required to view payroll-authorized claims.",
  }),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

      const { periodMonth = new Date().getMonth() + 1, periodYear = new Date().getFullYear(), employeeIds } = req.query;

      const empIdArray = employeeIds ? String(employeeIds).split(",").map((s) => s.trim()) : undefined;

      const claims = await approvalService.getAuthorizedClaimsForPayroll(
        tenantId,
        Number(periodMonth),
        Number(periodYear),
        empIdArray
      );

      return res.json({
        success: true,
        periodMonth: Number(periodMonth),
        periodYear: Number(periodYear),
        count: claims.length,
        totalAmount: claims.reduce((sum, c) => sum + Number(c.amount), 0),
        claims,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to retrieve authorized claims." });
    }
  }
);

// GET /api/expenses/claims/:id (Get single claim details — owner or Manager/Finance/Admin)
expensesRouter.get("/claims/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const claim = await prisma.expenseClaim.findFirst({
      where: { id, tenantId },
      include: {
        employee: { select: SAFE_EXPENSE_EMPLOYEE_SELECT },
        category: true,
      },
    });

    if (!claim) {
      return res.status(404).json({ error: "Expense claim not found." });
    }

    if (!isManagerOrAboveActor(req, ["finance.expenses", "hrm.expenses"])) {
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      const ownerRec = await prisma.employee.findFirst({
        where: { id: claim.employeeId, tenantId },
        select: { userId: true },
      });
      const isOwner = Boolean(
        (ownerRec?.userId && ownerRec.userId === req.user?.userId) ||
          (actorEmp && claim.employeeId === actorEmp.id)
      );
      if (!isOwner) {
        return res.status(403).json({ error: "Forbidden: You can only view your own expense claims." });
      }
    }

    return res.json(claim);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch claim." });
  }
});

// PUT /api/expenses/claims/:id (Update pending claim — owner or Finance/Admin)
expensesRouter.put("/claims/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const existing = await prisma.expenseClaim.findFirst({
      where: { id, tenantId },
      include: { employee: { select: { userId: true } } },
    });

    if (!existing) {
      return res.status(404).json({ error: "Expense claim not found." });
    }

    if (!isPayrollOrFinanceActor(req, ["finance.expenses", "hrm.expenses"])) {
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      const isOwner = Boolean(
        existing.employee?.userId === req.user?.userId || (actorEmp && existing.employeeId === actorEmp.id)
      );
      if (!isOwner) {
        return res.status(403).json({ error: "Forbidden: You can only edit your own pending expense claims." });
      }
    }

    if (existing.status !== "pending") {
      return res.status(400).json({ error: `Cannot edit claim with status '${existing.status}'. Only pending claims can be updated.` });
    }

    const { title, amount, merchant, description, categoryId, expenseDate } = req.body;

    const updated = await prisma.expenseClaim.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(amount !== undefined && { amount: Number(amount) }),
        ...(merchant !== undefined && { merchant }),
        ...(description !== undefined && { description }),
        ...(categoryId !== undefined && { categoryId }),
        ...(expenseDate !== undefined && { expenseDate: new Date(expenseDate) }),
      },
      include: {
        employee: { select: SAFE_EXPENSE_EMPLOYEE_SELECT },
        category: true,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "expense.claim.updated",
      entityType: "ExpenseClaim",
      entityId: id,
      oldState: { title: existing.title, amount: Number(existing.amount), merchant: existing.merchant },
      newState: { title: updated.title, amount: Number(updated.amount), merchant: updated.merchant },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "expense.claim.updated",
      entityType: "expense_claim",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { claimCode: updated.claimCode, amount: Number(updated.amount), merchant: updated.merchant },
    }).catch(() => {});

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update expense claim." });
  }
});

// POST /api/expenses/claims/:id/ocr-process (Re-trigger advisory OCR on stored receipt)
expensesRouter.post("/claims/:id/ocr-process", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const claim = await prisma.expenseClaim.findFirst({
      where: { id, tenantId },
      include: { employee: { select: { id: true, userId: true } } },
    });
    if (!claim) return res.status(404).json({ error: "Expense claim not found." });

    if (!isPayrollOrFinanceActor(req, ["finance.expenses", "hrm.expenses"]) && !isManagerOrAboveActor(req, ["finance.expenses", "hrm.expenses"])) {
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      const isOwner = Boolean(
        (claim.employee?.userId && claim.employee.userId === req.user?.userId) ||
          (actorEmp && claim.employeeId === actorEmp.id)
      );
      if (!isOwner) {
        return res.status(403).json({ error: "Forbidden: You can only run OCR on your own expense claims." });
      }
    }

    if (!claim.storedDocumentId) {
      return res.status(400).json({ error: "Claim does not have an attached stored document for OCR." });
    }

    const storage = await StorageFactory.getDriver("TENANT", tenantId);
    const { buffer, metadata } = await storage.getBuffer(tenantId, claim.storedDocumentId);
    const ocrResult = await tesseractOcrService.processReceiptBuffer(buffer, metadata.mimeType);

    const updated = await prisma.expenseClaim.update({
      where: { id },
      data: {
        ocrExtracted: ocrResult.extracted as any,
        ocrConfidence: ocrResult.confidence,
        ocrStatus: ocrResult.success ? "completed" : "failed",
      },
      include: {
        employee: { select: SAFE_EXPENSE_EMPLOYEE_SELECT },
        category: true,
      },
    });

    return res.json({
      success: true,
      claim: updated,
      ocr: ocrResult,
    });
  } catch (err: any) {
    console.error("[CLAIM OCR PROCESS ERROR]:", err);
    return res.status(500).json({ error: err.message || "Failed to process claim OCR." });
  }
});


function resolveCanonicalExpenseApproverRole(req: AuthRequest): "finance" | "manager" | null {
  if (isPayrollOrFinanceActor(req, ["finance.expenses.approve", "finance.expenses"])) {
    return "finance";
  }
  if (isManagerOrAboveActor(req, ["hrm.expenses.approve"])) {
    return "manager";
  }
  return null;
}

async function assertNotSelfExpenseClaim(
  tenantId: string,
  claimId: string,
  actorUserId?: string,
  approverRole?: "finance" | "manager"
): Promise<{ allowed: boolean; status?: number; error?: string; code?: string }> {
  const claim = await prisma.expenseClaim.findFirst({
    where: { id: claimId, tenantId },
    include: { employee: { select: { id: true, userId: true, managerId: true } } },
  });
  if (!claim) {
    return { allowed: false, status: 404, error: "Expense claim not found.", code: "NOT_FOUND" };
  }
  const actorEmp = await resolveActorEmployee(tenantId, actorUserId);
  const isSelf = Boolean(
    (actorUserId && claim.employee?.userId && claim.employee.userId === actorUserId) ||
      (actorEmp && claim.employeeId === actorEmp.id)
  );
  if (isSelf) {
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: You cannot approve, reject, or reimburse your own expense claim.",
      code: "SELF_APPROVAL_FORBIDDEN",
    };
  }
  // P5-MGR06-001: Manager-tier approvers may only review direct reports' expense claims
  if (approverRole === "manager") {
    if (!actorEmp || claim.employee?.managerId !== actorEmp.id) {
      return {
        allowed: false,
        status: 403,
        error: "Forbidden: Managers can only review expense claims submitted by their direct reports.",
        code: "EXPENSE_MANAGER_SCOPE_FORBIDDEN",
      };
    }
  }
  return { allowed: true };
}

// PUT /api/expenses/claims/:id/status (Approval action with canonical RBAC & anti-self-approval)
expensesRouter.put(
  "/claims/:id/status",
  requireAuth,
  requireManagerOrAboveGuard({
    allowedPermissions: ["finance.expenses.approve", "hrm.expenses.approve"],
    deniedMessage: "Forbidden: Manager, Finance, or Admin privileges are required to review expense claims.",
  }),
  async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const { status, action, approverNotes, reimbursementMethod } = req.body;
      const tenantId = req.user?.tenantId;

      if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

      const approverRole = resolveCanonicalExpenseApproverRole(req);
      if (!approverRole) {
        return res.status(403).json({
          error: "Forbidden: Insufficient role to approve or reject expense claims.",
          code: "APPROVER_ROLE_REQUIRED",
        });
      }

      // Map legacy status parameter to approval action if needed
      let approvalAction: "manager_approve" | "finance_approve" | "reject" = "manager_approve";
      if (action) {
        approvalAction = action;
      } else if (status === "finance_approved") {
        approvalAction = "finance_approve";
      } else if (status === "rejected") {
        approvalAction = "reject";
      } else {
        approvalAction = "manager_approve";
      }

      if (approvalAction === "finance_approve" && approverRole !== "finance") {
        return res.status(403).json({
          error: "Forbidden: Finance or Administrator privileges are required for finance-tier approval.",
          code: "FINANCE_ROLE_REQUIRED",
        });
      }

      const selfCheck = await assertNotSelfExpenseClaim(tenantId, id, req.user?.userId, approverRole);
      if (!selfCheck.allowed) {
        return res.status(selfCheck.status || 403).json({ error: selfCheck.error, code: selfCheck.code });
      }

      const userName = req.user?.email || "Approver";
      const result = await approvalService.processApproval({
        tenantId,
        claimId: id,
        action: approvalAction,
        approverRole,
        approverName: userName,
        approverNotes,
        reimbursementMethod,
      });

      return res.json({
        success: true,
        message: result.message,
        claim: result.claim,
        requiresSecondaryApproval: result.requiresSecondaryApproval,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to update claim status." });
    }
  }
);

// FN-055: Multi-Level Expense Approval / Quick Approval Endpoints
const handleExpenseApprove = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { action, approverNotes, reimbursementMethod } = req.body;
    const tenantId = req.user?.tenantId;

    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const approverRole = resolveCanonicalExpenseApproverRole(req);
    if (!approverRole) {
      return res.status(403).json({
        error: "Forbidden: Manager, Finance, or Admin privileges are required to approve expenses.",
        code: "APPROVER_ROLE_REQUIRED",
      });
    }

    const approvalAction: "manager_approve" | "finance_approve" | "reject" =
      action || (approverRole === "finance" ? "finance_approve" : "manager_approve");

    if (approvalAction === "finance_approve" && approverRole !== "finance") {
      return res.status(403).json({
        error: "Forbidden: Finance or Administrator privileges are required for finance-tier approval.",
        code: "FINANCE_ROLE_REQUIRED",
      });
    }

    const selfCheck = await assertNotSelfExpenseClaim(tenantId, id, req.user?.userId, approverRole);
    if (!selfCheck.allowed) {
      return res.status(selfCheck.status || 403).json({ error: selfCheck.error, code: selfCheck.code });
    }

    const userName = req.user?.email || "Approver";
    const result = await approvalService.processApproval({
      tenantId,
      claimId: id,
      action: approvalAction,
      approverRole,
      approverName: userName,
      approverNotes,
      reimbursementMethod,
    });

    return res.json({
      success: true,
      message: result.message,
      claim: result.claim,
      requiresSecondaryApproval: result.requiresSecondaryApproval,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to approve expense." });
  }
};

expensesRouter.put("/:id/approve", requireAuth, handleExpenseApprove);
expensesRouter.post("/:id/approve", requireAuth, handleExpenseApprove);
expensesRouter.put("/claims/:id/approve", requireAuth, handleExpenseApprove);
expensesRouter.post("/claims/:id/approve", requireAuth, handleExpenseApprove);

// FN-055: Quick Rejection Endpoints
const handleExpenseReject = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { reason, approverNotes } = req.body;
    const tenantId = req.user?.tenantId;

    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const approverRole = resolveCanonicalExpenseApproverRole(req);
    if (!approverRole) {
      return res.status(403).json({
        error: "Forbidden: Manager, Finance, or Admin privileges are required to reject expenses.",
        code: "APPROVER_ROLE_REQUIRED",
      });
    }

    const selfCheck = await assertNotSelfExpenseClaim(tenantId, id, req.user?.userId);
    if (!selfCheck.allowed) {
      return res.status(selfCheck.status || 403).json({ error: selfCheck.error, code: selfCheck.code });
    }

    const userName = req.user?.email || "Approver";
    const result = await approvalService.processApproval({
      tenantId,
      claimId: id,
      action: "reject",
      approverRole,
      approverName: userName,
      approverNotes: approverNotes || reason || "Expense claim rejected by approver.",
    });

    return res.json({
      success: true,
      message: result.message || "Expense claim rejected successfully.",
      claim: result.claim,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to reject expense." });
  }
};

expensesRouter.put("/:id/reject", requireAuth, handleExpenseReject);
expensesRouter.post("/:id/reject", requireAuth, handleExpenseReject);
expensesRouter.put("/claims/:id/reject", requireAuth, handleExpenseReject);
expensesRouter.post("/claims/:id/reject", requireAuth, handleExpenseReject);

// (GET /claims/authorized-for-payroll moved above GET /claims/:id to prevent route shadowing)

// POST /api/expenses/claims/:id/reimburse (Execute reimbursement / Link to Payroll — Finance/Payroll/Admin only)
expensesRouter.post(
  "/claims/:id/reimburse",
  requireAuth,
  requirePayrollFinanceGuard({
    allowedPermissions: ["finance.expenses.reimburse", "finance.expenses", "hrm.payroll"],
    deniedMessage: "Forbidden: Finance or Payroll privileges are required to reimburse expense claims.",
  }),
  async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const { reimbursementMethod, payrollMonth, approverNotes } = req.body;
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

      const selfCheck = await assertNotSelfExpenseClaim(tenantId, id, req.user?.userId);
      if (!selfCheck.allowed) {
        return res.status(selfCheck.status || 403).json({ error: selfCheck.error, code: selfCheck.code });
      }

      // FIX-014: Atomic guard preventing double-pay of reimbursed or payroll-queued expense claims
      const existing = await prisma.expenseClaim.findUnique({ where: { id } });
      if (!existing || existing.tenantId !== tenantId) {
        return res.status(404).json({ error: "Expense claim not found." });
      }
      if (existing.status === "reimbursed") {
        return res.status(409).json({
          error: "Expense claim has already been reimbursed.",
          code: "EXPENSE_ALREADY_REIMBURSED",
        });
      }
      if (existing.payrollRunId) {
        return res.status(409).json({
          error: "Expense claim is already queued in a payroll run and cannot be reimbursed directly.",
          code: "EXPENSE_QUEUED_IN_PAYROLL",
        });
      }

      const updated = await prisma.$transaction(async (tx: any) => {
        const claimed = await tx.expenseClaim.updateMany({
          where: {
            id,
            tenantId,
            payrollRunId: null,
            status: { not: "reimbursed" },
          },
          data: {
            status: "reimbursed",
            reimbursementMethod: reimbursementMethod || "payroll_addition",
            payrollMonth: payrollMonth || new Date().toISOString().slice(0, 7),
            reimbursedAt: new Date(),
            approverNotes: approverNotes || existing.approverNotes,
          },
        });
        if (claimed.count === 0) {
          const err: any = new Error("Expense claim was already reimbursed or attached to a payroll run.");
          err.statusCode = 409;
          err.code = "EXPENSE_REIMBURSEMENT_CONFLICT";
          throw err;
        }
        return tx.expenseClaim.findUnique({
          where: { id },
          include: {
            employee: { select: SAFE_EXPENSE_EMPLOYEE_SELECT },
            category: true,
          },
        });
      });

      // ⚡ Auto-post to Double-Entry General Ledger
      autoPostExpenseToLedger({
        tenantId: existing.tenantId,
        claimId: existing.id,
        title: `${existing.claimCode} - ${existing.title}`,
        amount: Number(existing.amount),
        paymentMode: reimbursementMethod || "Cash",
      }).catch((e) => console.error("Auto-post expense to ledger error:", e));

      await AuditService.logMutation({
        tenantId: existing.tenantId,
        actorId: (req.user as any)?.userId || (req.user as any)?.id,
        actorEmail: req.user?.email,
        action: "expense.claim.reimbursed",
        entityType: "ExpenseClaim",
        entityId: id,
        oldState: { status: existing.status },
        newState: { status: "reimbursed", reimbursementMethod: updated.reimbursementMethod },
      }).catch(() => {});

      await OutboxService.createOutboxEvent({
        tenantId: existing.tenantId,
        eventType: "expense.claim.reimbursed",
        entityType: "expense_claim",
        entityId: id,
        actorId: (req.user as any)?.userId || (req.user as any)?.id,
        payload: { claimCode: existing.claimCode, amount: Number(existing.amount), status: "reimbursed" },
      }).catch(() => {});

      return res.json({
        success: true,
        message: `Expense claim ${existing.claimCode} marked as Reimbursed (${updated.reimbursementMethod?.replace("_", " ")})!`,
        claim: updated,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to reimburse claim." });
    }
  }
);

// DELETE /api/expenses/claims/:id (Delete claim — owner of pending claim or Finance/Admin)
expensesRouter.delete("/claims/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Tenant context is required.", code: "TENANT_CONTEXT_REQUIRED" });
    }

    const existing = await prisma.expenseClaim.findUnique({
      where: { id },
      include: { employee: { select: { userId: true } } },
    });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Expense claim not found." });
    }

    if (!isPayrollOrFinanceActor(req, ["finance.expenses", "hrm.expenses"])) {
      const actorEmp = tenantId ? await resolveActorEmployee(tenantId, req.user?.userId) : null;
      const isOwner = Boolean(
        existing.employee?.userId === req.user?.userId || (actorEmp && existing.employeeId === actorEmp.id)
      );
      if (!isOwner) {
        return res.status(403).json({ error: "Forbidden: You can only delete your own pending expense claims." });
      }
      if (existing.status !== "pending") {
        return res.status(403).json({ error: "Forbidden: Only pending claims can be deleted by the submitter." });
      }
    }

    if (existing.status === "reimbursed") {
      return res.status(400).json({ error: "Cannot delete a reimbursed claim." });
    }

    await prisma.expenseClaim.delete({ where: { id } });

    await AuditService.logMutation({
      tenantId: existing.tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "expense.claim.deleted",
      entityType: "ExpenseClaim",
      entityId: id,
      oldState: { claimCode: existing.claimCode, title: existing.title, amount: Number(existing.amount) },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId: existing.tenantId,
      eventType: "expense.claim.deleted",
      entityType: "expense_claim",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { claimCode: existing.claimCode },
    }).catch(() => {});

    return res.json({ success: true, message: "Expense claim deleted." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete expense claim." });
  }
});

// GET /api/expenses/summary (Aggregate spending analytics — role-scoped)
expensesRouter.get("/summary", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const summaryWhere: any = { tenantId };
    const isFinanceOrAdmin = isPayrollOrFinanceActor(req, ["finance.expenses", "hrm.expenses"]);
    if (!isFinanceOrAdmin) {
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      if (!actorEmp) {
        return res.json({
          totalClaims: 0,
          pendingAmount: 0,
          approvedAmount: 0,
          reimbursedAmount: 0,
          categorySpend: {},
        });
      }
      if (isManagerOrAboveActor(req, ["finance.expenses", "hrm.expenses"])) {
        summaryWhere.OR = [
          { employeeId: actorEmp.id },
          { employee: { managerId: actorEmp.id } },
        ];
      } else {
        summaryWhere.employeeId = actorEmp.id;
      }
    }

    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (expenseClaim) totals
    const allClaims = await prisma.expenseClaim.findMany({
      where: summaryWhere,
      include: { category: true },
    });

    let pendingAmount = 0;
    let approvedAmount = 0;
    let reimbursedAmount = 0;

    const categorySpend: Record<string, number> = {};

    for (const c of allClaims) {
      const amt = Number(c.amount) || 0;
      if (c.status === "pending") pendingAmount += amt;
      else if (["manager_approved", "finance_approved"].includes(c.status)) approvedAmount += amt;
      else if (c.status === "reimbursed") reimbursedAmount += amt;

      const catName = c.category?.name || "General";
      categorySpend[catName] = (categorySpend[catName] || 0) + amt;
    }

    return res.json({
      totalClaims: allClaims.length,
      pendingAmount,
      approvedAmount,
      reimbursedAmount,
      categorySpend,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate expense summary." });
  }
});
