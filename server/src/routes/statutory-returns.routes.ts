import { Router, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { prisma } from '../prisma';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { resolveTenantContext } from '../middleware/tenant-context.middleware';
import { matchesPermissionCode } from '../lib/permission-matcher';
import { StatutoryReturnService } from '../services/statutory-return.service';
import { Form16Service } from '../services/form-16.service';
import { Form24QService } from '../services/form-24q.service';
import { EpfoEsicService } from '../services/epfo-esic.service';
import { AuditService } from '../services/audit.service';

export const statutoryReturnsRouter = Router();

const STATUTORY_PAYROLL_ROLES = new Set([
  'super_admin',
  'tenant_admin',
  'workspace_admin',
  'company_admin',
  'owner',
  'admin',
  'hr_admin',
  'hr_manager',
  'payroll_manager',
  'payroll_officer',
  'finance_admin',
  'finance_manager',
  'workspace admin',
  'tenant admin',
  'company admin',
  'hr admin',
  'hr manager',
]);

function requireStatutoryPayrollAccess(req: AuthRequest, res: Response, next: any) {
  const user = req.user;
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const isGet = req.method.toUpperCase() === 'GET' || req.method.toUpperCase() === 'HEAD';
  const denied = (user.deniedPermissions || []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);
  const granted = (user.permissions || []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);
  const requiredCodes = isGet
    ? ['hrm.payroll.view', 'hrm.payroll.manage', 'hrm.payroll', 'payroll.manage']
    : ['hrm.payroll.manage', 'hrm.payroll.run', 'hrm.payroll.approve', 'hrm.payroll', 'payroll.manage'];

  if (
    denied.length > 0 &&
    (denied.includes('*') ||
      denied.includes('hrm.*') ||
      denied.includes('hrm.payroll') ||
      denied.includes('hrm.payroll.*') ||
      requiredCodes.some((c) => matchesPermissionCode(c, denied)))
  ) {
    return res.status(403).json({ error: 'Forbidden: Statutory payroll permission is explicitly denied.' });
  }

  if (granted.length > 0 && requiredCodes.some((c) => matchesPermissionCode(c, granted))) {
    return next();
  }

  const roles = [
    ...(user.roles || []),
    String((user as any).workspaceRole || ''),
  ].map((r) => String(r).toLowerCase().trim());
  if (roles.some((r) => STATUTORY_PAYROLL_ROLES.has(r))) {
    return next();
  }
  return res.status(403).json({ error: 'Forbidden: Payroll or Statutory Admin role required.' });
}

// Enforce authentication, tenant isolation, and unified payroll RBAC boundaries
statutoryReturnsRouter.use(
  requireAuth,
  resolveTenantContext,
  requireStatutoryPayrollAccess
);

/**
 * 1. GET /api/payroll/statutory/filings
 * List generated statutory return filings
 */
statutoryReturnsRouter.get('/filings', async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = (req as any).tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required' });

    const { returnType, wageYear, wageMonth, status } = req.query;
    const where: any = { tenantId };

    if (returnType) where.returnType = String(returnType);
    if (wageYear) where.wageYear = Number(wageYear);
    if (wageMonth) where.wageMonth = Number(wageMonth);
    if (status) where.status = String(status);

    // @bounded-exception: export-report-statutory — Complete dataset required for GET /filings (statutoryReturnFiling) export/statutory accuracy
    const filings = await prisma.statutoryReturnFiling.findMany({
      where,
      orderBy: [{ wageYear: 'desc' }, { wageMonth: 'desc' }, { createdAt: 'desc' }],
      include: {
        establishment: {
          select: {
            id: true,
            name: true,
            epfCode: true,
            esicCode: true,
            stateCode: true,
          },
        },
        payrollRun: {
          select: {
            id: true,
            periodMonth: true,
            periodYear: true,
            approvalStatus: true,
          },
        },
      },
    });

    return res.json({ filings });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to fetch statutory filings' });
  }
});

/**
 * 2. POST /api/payroll/statutory/epf/generate
 * Generate EPFO ECR v2.0 text file
 */
statutoryReturnsRouter.post('/epf/generate', async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = (req as any).tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required' });

    const { payrollRunId, establishmentId } = req.body;
    if (!payrollRunId) {
      return res.status(400).json({ error: 'payrollRunId is required' });
    }

    const result = await StatutoryReturnService.generateEpfEcr({
      tenantId,
      payrollRunId,
      establishmentId,
      generatedBy: req.user?.email || 'admin',
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "STATUTORY_EPF_GENERATED",
      entityType: "StatutoryFiling",
      entityId: (result as any).filingId || result.fileName || tenantId,
      newState: { fileName: result.fileName, totalMembers: result.totalMembers },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: `EPFO ECR file ${result.fileName} generated successfully for ${result.totalMembers} members.`,
      filing: result.filing,
      fileName: result.fileName,
      fileHash: result.fileHash,
      totalMembers: result.totalMembers,
      totalChallan: result.totalChallan,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to generate EPFO ECR return' });
  }
});

/**
 * 3. POST /api/payroll/statutory/esic/generate
 * Generate ESIC Monthly Return (.xlsx or .csv)
 */
statutoryReturnsRouter.post('/esic/generate', async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = (req as any).tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required' });

    const { payrollRunId, establishmentId, format = 'xlsx' } = req.body;
    if (!payrollRunId) {
      return res.status(400).json({ error: 'payrollRunId is required' });
    }

    const result = await StatutoryReturnService.generateEsicReturn({
      tenantId,
      payrollRunId,
      establishmentId,
      format: format === 'csv' ? 'csv' : 'xlsx',
      generatedBy: req.user?.email || 'admin',
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "STATUTORY_ESIC_GENERATED",
      entityType: "StatutoryFiling",
      entityId: (result as any).filingId || result.fileName || tenantId,
      newState: { fileName: result.fileName, totalMembers: result.totalMembers },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: `ESIC Monthly Return ${result.fileName} generated successfully for ${result.totalMembers} members.`,
      filing: result.filing,
      fileName: result.fileName,
      fileHash: result.fileHash,
      totalMembers: result.totalMembers,
      totalChallan: result.totalChallan,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to generate ESIC return' });
  }
});

/**
 * 4. GET /api/payroll/statutory/filings/:id/download
 * Download generated statutory return file
 */
statutoryReturnsRouter.get('/filings/:id/download', async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = (req as any).tenantId || req.user?.tenantId;
    const { id } = req.params;

    const filing = await prisma.statutoryReturnFiling.findFirst({
      where: { id, tenantId },
    });

    if (!filing || !filing.filePath || !fs.existsSync(filing.filePath)) {
      return res.status(404).json({ error: 'Statutory return file not found on disk.' });
    }

    const ext = filing.fileFormat === 'xlsx' ? 'xlsx' : filing.fileFormat === 'csv' ? 'csv' : 'txt';
    const mime =
      ext === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : ext === 'csv'
        ? 'text/csv'
        : 'text/plain';

    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filing.filePath)}"`);
    res.setHeader('Content-Type', mime);
    res.setHeader('X-File-Hash-SHA256', filing.fileHash || '');

    const fileStream = fs.createReadStream(filing.filePath);
    return fileStream.pipe(res);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Download failed' });
  }
});

/**
 * 5. POST /api/payroll/statutory/filings/:id/record-challan
 * Record portal submission TRRN or Challan payment confirmation
 */
statutoryReturnsRouter.post('/filings/:id/record-challan', async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = (req as any).tenantId || req.user?.tenantId;
    const { id } = req.params;
    const { challanTrrn, status = 'paid' } = req.body;

    if (!challanTrrn) {
      return res.status(400).json({ error: 'challanTrrn is required (EPFO TRRN or ESIC Challan Number)' });
    }

    const filing = await prisma.statutoryReturnFiling.findFirst({
      where: { id, tenantId },
    });

    if (!filing) return res.status(404).json({ error: 'Filing not found' });

    const updated = await prisma.statutoryReturnFiling.update({
      where: { id },
      data: {
        challanTrrn: String(challanTrrn).trim(),
        status,
        uploadedAt: new Date(),
      },
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "STATUTORY_CHALLAN_RECORDED",
      entityType: "StatutoryFiling",
      entityId: req.params.id,
      newState: { challanTrrn, status: "filed" },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Challan reference ${challanTrrn} recorded successfully.`,
      filing: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to record challan' });
  }
});

/**
 * 6. POST /api/payroll/statutory/form16/generate
 * Generate Annual Form 16 Part A & Part B PDF (FN-022)
 */
statutoryReturnsRouter.post('/form16/generate', async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = (req as any).tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required' });

    const { employeeId, financialYear = '2025-2026', regime = 'new' } = req.body;
    if (!employeeId) {
      return res.status(400).json({ error: 'employeeId is required for Form 16 generation' });
    }

    const result = await Form16Service.generateForm16({
      tenantId,
      employeeId,
      financialYear,
      regime,
      generatedBy: req.user?.email || 'admin',
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "STATUTORY_FORM16_GENERATED",
      entityType: "StatutoryFiling",
      entityId: (result as any).filingId || result.employeeCode || tenantId,
      newState: { employeeCode: result.employeeCode },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: `Form 16 generated successfully for ${result.employeeName} (${result.employeeCode})`,
      form16: result,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to generate Form 16' });
  }
});

/**
 * 7. POST /api/payroll/statutory/form24q/generate
 * Generate NSDL e-TDS FVU text return for Form 24Q (FN-023)
 */
statutoryReturnsRouter.post('/form24q/generate', async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = (req as any).tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required' });

    const { financialYear = '2025-2026', quarter = 'Q1', payrollRunId } = req.body;

    const result = await Form24QService.generateQuarterlyReturn({
      tenantId,
      financialYear,
      quarter,
      payrollRunId,
      generatedBy: req.user?.email || 'admin',
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "STATUTORY_FORM24Q_GENERATED",
      entityType: "StatutoryFiling",
      entityId: (result as any).filingId || `${result.financialYear}-${result.quarter}`,
      newState: { quarter: result.quarter, financialYear: result.financialYear },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: `Form 24Q Quarterly Return generated for ${result.quarter} (${result.financialYear})`,
      form24q: result,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to generate Form 24Q return' });
  }
});

/**
 * 8. POST /api/payroll/statutory/claims/generate
 * Generate EPFO Form 19/10C/31 & ESIC Form 1 Claims (FN-024)
 */
statutoryReturnsRouter.post('/claims/generate', async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = (req as any).tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required' });

    const { employeeId, claimType, reason, requestedAmount, bankAccountNumber, ifscCode } = req.body;

    if (!employeeId || !claimType) {
      return res.status(400).json({ error: 'employeeId and claimType are required (FORM_19, FORM_10C, FORM_31, ESIC_FORM_1)' });
    }

    const result = await EpfoEsicService.generateClaim({
      tenantId,
      employeeId,
      claimType,
      reason,
      requestedAmount,
      bankAccountNumber,
      ifscCode,
      generatedBy: req.user?.email || 'admin',
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "STATUTORY_CLAIM_GENERATED",
      entityType: "StatutoryClaim",
      entityId: String(employeeId),
      newState: { claimType, employeeId },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: `${result.claimTitle} generated successfully for ${result.employeeName}`,
      claim: result,
    });
  } catch (err: any) {
    const status = typeof err?.statusCode === "number" ? err.statusCode : 400;
    return res.status(status).json({
      error: err.message || 'Failed to generate statutory claim',
      ...(err?.code ? { code: err.code } : {}),
      ...(Array.isArray(err?.missingFields) ? { missingFields: err.missingFields } : {}),
    });
  }
});

