"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.bankDisbursementRouter = void 0;
const express_1 = require("express");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const bank_payout_service_1 = require("../services/bank-payout.service");
const bank_adapters_1 = require("../services/bank-adapters");
const digital_signature_service_1 = require("../services/digital-signature.service");
const direct_bank_payout_service_1 = require("../services/banking/direct-bank-payout.service");
const security_cache_1 = require("../lib/security-cache");
const audit_service_1 = require("../services/audit.service");
const pagination_1 = require("../lib/pagination");
exports.bankDisbursementRouter = (0, express_1.Router)();
const directPayoutIdempotencyCache = (0, security_cache_1.createBoundedSecurityCache)({
    namespace: 'payroll:direct_payout_idempotency',
    maxKeys: 5_000,
    defaultTtlMs: 24 * 60 * 60 * 1000,
    serialize: (v) => JSON.stringify(v),
    deserialize: (raw) => {
        try {
            return JSON.parse(raw);
        }
        catch {
            return null;
        }
    },
});
/**
 * FIX-072: Unauthenticated HMAC-SHA256 verified RazorpayX payout UTR webhook receiver.
 * Mounted BEFORE requireAuth and strictly fail-closed when RAZORPAYX_WEBHOOK_SECRET is unset
 * or signature fails constant-time verification.
 */
exports.bankDisbursementRouter.post('/webhooks/razorpayx', async (req, res) => {
    try {
        const signature = String(req.headers['x-razorpay-signature'] || '').trim();
        const rawBody = typeof req.rawBody === 'string'
            ? req.rawBody
            : Buffer.isBuffer(req.rawBody)
                ? req.rawBody.toString('utf8')
                : JSON.stringify(req.body || {});
        const verified = (0, direct_bank_payout_service_1.verifyAndParseRazorpayXWebhook)(rawBody, signature);
        if (!verified.valid) {
            return res.status(verified.statusCode).json({
                ok: false,
                error: verified.error,
                code: verified.code,
            });
        }
        let updatedItems = 0;
        if (verified.payoutId) {
            const mappedStatus = verified.payoutStatus === 'processed'
                ? 'success'
                : verified.payoutStatus === 'reversed' || verified.payoutStatus === 'rejected' || verified.payoutStatus === 'cancelled'
                    ? 'failed'
                    : 'processing';
            const result = await prisma_1.rawPrisma.bankDisbursementItem.updateMany({
                where: { transactionReference: verified.payoutId },
                data: {
                    status: mappedStatus,
                    ...(verified.utr ? { utrNumber: verified.utr } : {}),
                    ...(mappedStatus === 'success' ? { settledAt: new Date() } : {}),
                },
            });
            updatedItems = result.count;
        }
        return res.json({
            ok: true,
            event: verified.event,
            payoutId: verified.payoutId,
            utr: verified.utr,
            status: verified.payoutStatus,
            reconciledItems: updatedItems,
        });
    }
    catch (err) {
        return res.status(500).json({
            ok: false,
            error: err?.message || 'Webhook processing failed.',
            code: 'WEBHOOK_PROCESSING_ERROR',
        });
    }
});
// Enforce authentication, tenant isolation & Payroll/Finance/Admin RBAC across bank disbursement operations
exports.bankDisbursementRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, domain_rbac_middleware_1.requirePayrollFinanceGuard)({
    allowedPermissions: ['payroll.disbursement', 'hrm.payroll', 'finance.payroll'],
    deniedMessage: 'Forbidden: Only Payroll, Finance, or Workspace Administrators may access bank disbursement operations.',
}));
/**
 * 1. GET /api/payroll/disbursement/banks
 * List supported corporate banking adapters & capabilities
 */
exports.bankDisbursementRouter.get('/banks', (req, res) => {
    return res.json({
        banks: (0, bank_adapters_1.getSupportedBanks)(),
    });
});
/**
 * 1B. GET /api/payroll/disbursement/direct-payout/status (FIX-072)
 * Reports honest fail-closed gateway readiness without exposing credentials.
 */
exports.bankDisbursementRouter.get('/direct-payout/status', (_req, res) => {
    return res.json((0, direct_bank_payout_service_1.getDirectBankPayoutStatus)());
});
/**
 * 1C. POST /api/payroll/disbursement/batches/:id/direct-payout (FIX-072)
 * Fail-closed Direct Bank API Payout dispatcher enforcing:
 *   - Mandatory Idempotency-Key (prevent double salary transfer)
 *   - Maker-Checker Segregation of Duties (approvedBy !== createdBy)
 *   - Fail-closed 503 when RazorpayX credentials are unset (never simulates transfer)
 */
exports.bankDisbursementRouter.post('/batches/:id/direct-payout', async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: 'Tenant context required' });
        const idempotencyKey = String(req.headers['idempotency-key'] ||
            req.headers['x-idempotency-key'] ||
            req.headers['x-payout-idempotency'] ||
            req.body?.idempotencyKey ||
            '').trim();
        if (!idempotencyKey || idempotencyKey.length < 8) {
            return res.status(400).json({
                ok: false,
                error: 'Idempotency-Key header (minimum 8 characters) is mandatory for direct bank payouts.',
                code: 'IDEMPOTENCY_KEY_REQUIRED',
            });
        }
        const batch = await prisma_1.prisma.bankDisbursementBatch.findFirst({
            where: { id: req.params.id, tenantId },
            include: { items: true },
        });
        if (!batch) {
            return res.status(404).json({ ok: false, error: 'Payout batch not found.' });
        }
        if (!['approved', 'generated'].includes(String(batch.status || '').toLowerCase())) {
            return res.status(409).json({
                ok: false,
                error: `Batch must be in 'approved' or 'generated' status before direct payout (current: '${batch.status}').`,
                code: 'BATCH_NOT_APPROVED',
            });
        }
        const maker = String(batch.generatedBy || '').trim();
        const checker = String(req.body?.approvedBy || batch.reconciledBy || req.user?.email || '').trim();
        if (!maker || !checker || maker.toLowerCase() === checker.toLowerCase()) {
            return res.status(403).json({
                ok: false,
                provider: 'razorpayx',
                status: 'rejected_sod',
                code: 'SOD_VIOLATION',
                error: 'Segregation of Duties violation: direct bank payout requires an independent approver (approvedBy !== createdBy).',
            });
        }
        const replayKey = `${tenantId}:${batch.id}:${idempotencyKey}`;
        const cachedReplay = await directPayoutIdempotencyCache.getAsync(replayKey);
        if (cachedReplay) {
            res.setHeader('X-Idempotency-Replayed', 'true');
            return res.json(cachedReplay);
        }
        const gatewayStatus = (0, direct_bank_payout_service_1.getDirectBankPayoutStatus)();
        if (!gatewayStatus.configured) {
            return res.status(503).json({
                ok: false,
                provider: 'unconfigured_fail_closed',
                status: 'unconfigured',
                code: 'DIRECT_PAYOUT_UNCONFIGURED',
                error: gatewayStatus.message,
                missingConfig: gatewayStatus.missingConfig,
            });
        }
        const mode = (['NEFT', 'IMPS', 'RTGS'].includes(String(req.body?.mode || '').toUpperCase())
            ? String(req.body.mode).toUpperCase()
            : 'NEFT');
        const itemResults = [];
        for (const item of batch.items) {
            if (item.status === 'success' || item.status === 'queued')
                continue;
            const result = await (0, direct_bank_payout_service_1.dispatchRazorpayXPayout)({
                idempotencyKey: `${idempotencyKey}:${item.id}`,
                payrollRunId: batch.payrollRunId,
                employeeId: item.employeeId,
                beneficiaryName: item.beneficiaryName,
                accountNumber: item.accountNumber,
                ifsc: item.ifscCode,
                amountInr: Number(item.amount || 0),
                mode,
                narration: `Salary ${batch.batchReference}`,
                createdBy: maker,
                approvedBy: checker,
            });
            if (result.ok && result.payoutId) {
                await prisma_1.prisma.bankDisbursementItem.update({
                    where: { id: item.id },
                    data: {
                        status: 'processing',
                        transactionReference: result.payoutId,
                        utrNumber: result.utr || null,
                        initiatedAt: new Date(),
                        rail: mode,
                    },
                });
            }
            itemResults.push({
                itemId: item.id,
                employeeId: item.employeeId,
                ok: result.ok,
                status: result.status,
                payoutId: result.payoutId,
                utr: result.utr,
                error: result.error,
            });
        }
        const queuedCount = itemResults.filter((r) => r.ok).length;
        const failedCount = itemResults.length - queuedCount;
        const responsePayload = {
            ok: failedCount === 0,
            provider: 'razorpayx',
            batchId: batch.id,
            batchReference: batch.batchReference,
            idempotencyKey,
            queuedCount,
            failedCount,
            results: itemResults,
        };
        if (queuedCount > 0) {
            await directPayoutIdempotencyCache.setAsync(replayKey, responsePayload);
        }
        await audit_service_1.AuditService.log({
            tenantId,
            actorId: req.user?.userId || checker,
            action: 'DIRECT_BANK_PAYOUT_DISPATCHED',
            entityType: 'BankDisbursementBatch',
            entityId: batch.id,
            details: {
                batchReference: batch.batchReference,
                maker,
                checker,
                queuedCount,
                failedCount,
            },
        }).catch(() => { });
        return res.status(failedCount === 0 ? 200 : 207).json(responsePayload);
    }
    catch (err) {
        return res.status(500).json({
            ok: false,
            error: err?.message || 'Direct bank payout dispatch failed.',
            code: 'DIRECT_PAYOUT_ERROR',
        });
    }
});
/**
 * 2. GET /api/payroll/disbursement/batches
 * List payout batches for the tenant
 */
exports.bankDisbursementRouter.get('/batches', async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: 'Tenant context required' });
        const { status, bankCode, payrollRunId } = req.query;
        const where = { tenantId };
        if (status)
            where.status = String(status);
        if (bankCode)
            where.bankCode = String(bankCode).toUpperCase();
        if (payrollRunId)
            where.payrollRunId = String(payrollRunId);
        const batches = await prisma_1.prisma.bankDisbursementBatch.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            include: {
                payrollRun: {
                    select: {
                        id: true,
                        periodMonth: true,
                        periodYear: true,
                        approvalStatus: true,
                        status: true,
                    },
                },
                _count: {
                    select: { items: true },
                },
            },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ batches });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to fetch payout batches' });
    }
});
/**
 * 3. GET /api/payroll/disbursement/batches/:id
 * Get single batch details with masked account numbers
 */
exports.bankDisbursementRouter.get('/batches/:id', async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const { id } = req.params;
        const batch = await prisma_1.prisma.bankDisbursementBatch.findFirst({
            where: { id, tenantId },
            include: {
                payrollRun: true,
                items: {
                    include: {
                        employee: {
                            select: {
                                id: true,
                                employeeCode: true,
                                firstName: true,
                                lastName: true,
                                department: { select: { name: true } },
                            },
                        },
                    },
                },
            },
        });
        if (!batch)
            return res.status(404).json({ error: 'Payout batch not found' });
        // Mask sensitive bank account numbers in API response
        const maskedItems = batch.items.map((item) => ({
            ...item,
            accountNumber: bank_payout_service_1.BankPayoutService.maskAccountNumber(item.accountNumber),
        }));
        const itemCountByEmp = new Map();
        for (const item of batch.items) {
            itemCountByEmp.set(item.employeeId, (itemCountByEmp.get(item.employeeId) || 0) + 1);
        }
        let splitEmployeeCount = 0;
        let splitLegCount = 0;
        for (const c of itemCountByEmp.values()) {
            if (c > 1) {
                splitEmployeeCount += 1;
                splitLegCount += c;
            }
        }
        const multiBankSplitApplied = splitEmployeeCount > 0;
        return res.json({
            batch: {
                ...batch,
                debitAccountNumber: bank_payout_service_1.BankPayoutService.maskAccountNumber(batch.debitAccountNumber),
                items: maskedItems,
            },
            multiBankSplitApplied,
            splitLegCount,
            splitEmployeeCount,
            metadata: {
                multiBankSplitApplied,
                splitLegCount,
                splitEmployeeCount,
                totalInstructionRows: maskedItems.length,
                uniqueEmployeeCount: itemCountByEmp.size,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to fetch batch details' });
    }
});
/**
 * 3B. POST /api/payroll/disbursement/batches/preview
 * Read-only payout batch preview with Multi-Bank Paycheck Split expansion (masked account numbers)
 */
exports.bankDisbursementRouter.post('/batches/preview', async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: 'Tenant context required' });
        const { payrollRunId, bankCode = 'HDFC', narration } = req.body || {};
        if (!payrollRunId) {
            return res.status(400).json({
                error: 'Missing required parameter: payrollRunId is mandatory.',
            });
        }
        const preview = await bank_payout_service_1.BankPayoutService.previewPayoutBatch({
            tenantId,
            payrollRunId: String(payrollRunId),
            bankCode: String(bankCode).toUpperCase(),
            narration,
        });
        return res.json({
            success: true,
            ...preview,
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || 'Failed to preview payout batch' });
    }
});
/**
 * 4. POST /api/payroll/disbursement/batches
 * Create a new payout batch from an eligible payroll run
 */
exports.bankDisbursementRouter.post('/batches', async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: 'Tenant context required' });
        const { payrollRunId, bankCode, debitAccountNumber, clientCode, narration } = req.body;
        if (!payrollRunId || !bankCode || !debitAccountNumber) {
            return res.status(400).json({
                error: 'Missing required parameters: payrollRunId, bankCode, and debitAccountNumber are mandatory.',
            });
        }
        const result = await bank_payout_service_1.BankPayoutService.createPayoutBatch({
            tenantId,
            payrollRunId,
            bankCode: bankCode.toUpperCase(),
            debitAccountNumber,
            clientCode,
            narration,
            generatedBy: req.user?.email || 'admin',
        });
        return res.status(201).json({
            success: true,
            message: `Bank disbursement batch ${result.batch.batchReference} created successfully.`,
            batch: result.batch,
            validation: result.validation,
            eligibleCount: result.eligibleCount,
            skippedCount: result.skippedCount,
            skippedRecords: result.skippedRecords,
            multiBankSplitApplied: Boolean(result.multiBankSplitApplied),
            splitLegCount: Number(result.splitLegCount || 0),
            splitEmployeeCount: Number(result.splitEmployeeCount || 0),
            splitPreviewMetadata: result.splitPreviewMetadata || null,
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || 'Failed to create payout batch' });
    }
});
/**
 * 5. POST /api/payroll/disbursement/batches/:id/approve
 * Finance approval of payout batch
 */
exports.bankDisbursementRouter.post('/batches/:id/approve', async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const { id } = req.params;
        const updated = await bank_payout_service_1.BankPayoutService.approveBatch(tenantId, id, req.user?.email || 'finance_admin');
        return res.json({
            success: true,
            message: 'Batch approved for bank file generation.',
            batch: updated,
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || 'Approval failed' });
    }
});
/**
 * 6. POST /api/payroll/disbursement/batches/:id/generate
 * Generate the bank file and optionally apply detached digital signature
 */
exports.bankDisbursementRouter.post('/batches/:id/generate', async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const { id } = req.params;
        const { digitallySign = false, signerName } = req.body;
        const result = await bank_payout_service_1.BankPayoutService.generateBatchFile(tenantId, id, {
            digitallySign: Boolean(digitallySign),
            signerName: signerName || req.user?.email,
        });
        return res.json({
            success: true,
            message: `File ${result.fileName} generated successfully.`,
            batch: result.batch,
            fileName: result.fileName,
            fileHash: result.fileHash,
            isDigitallySigned: result.isDigitallySigned,
            signatureDigest: result.signatureDigest,
            multiBankSplitApplied: Boolean(result.multiBankSplitApplied),
            splitLegCount: Number(result.splitLegCount || 0),
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || 'File generation failed' });
    }
});
/**
 * 7. GET /api/payroll/disbursement/batches/:id/download
 * Download generated bank file
 */
exports.bankDisbursementRouter.get('/batches/:id/download', async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const { id } = req.params;
        const batch = await prisma_1.prisma.bankDisbursementBatch.findFirst({
            where: { id, tenantId },
        });
        if (!batch || !batch.filePath || !fs_1.default.existsSync(batch.filePath)) {
            return res.status(404).json({ error: 'Payout file not found or not yet generated.' });
        }
        // Increment download audit counter
        await prisma_1.prisma.bankDisbursementBatch.update({
            where: { id },
            data: { downloadCount: { increment: 1 } },
        });
        res.setHeader('Content-Disposition', `attachment; filename="${path_1.default.basename(batch.filePath)}"`);
        res.setHeader('Content-Type', batch.formatType === 'csv' ? 'text/csv' : 'text/plain');
        res.setHeader('X-File-Hash-SHA256', batch.fileHash || '');
        const fileStream = fs_1.default.createReadStream(batch.filePath);
        return fileStream.pipe(res);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Download failed' });
    }
});
/**
 * 8. GET /api/payroll/disbursement/batches/:id/signature
 * Download detached PKCS#7 digital signature file (.sig)
 */
exports.bankDisbursementRouter.get('/batches/:id/signature', async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const { id } = req.params;
        const batch = await prisma_1.prisma.bankDisbursementBatch.findFirst({
            where: { id, tenantId },
        });
        if (!batch || !batch.isDigitallySigned || !batch.signatureDigest) {
            return res.status(404).json({ error: 'Digital signature not found for this batch.' });
        }
        const sigBuffer = Buffer.from(batch.signatureDigest, 'base64');
        res.setHeader('Content-Disposition', `attachment; filename="${batch.batchReference}.sig"`);
        res.setHeader('Content-Type', 'application/pkcs7-signature');
        return res.send(sigBuffer);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to download signature' });
    }
});
/**
 * 9. POST /api/payroll/disbursement/batches/:id/verify-signature
 * Verify detached digital signature against stored file
 */
exports.bankDisbursementRouter.post('/batches/:id/verify-signature', async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const { id } = req.params;
        const batch = await prisma_1.prisma.bankDisbursementBatch.findFirst({
            where: { id, tenantId },
        });
        if (!batch || !batch.filePath || !fs_1.default.existsSync(batch.filePath)) {
            return res.status(404).json({ error: 'Payout file not found.' });
        }
        if (!batch.isDigitallySigned || !batch.signatureDigest) {
            return res.status(400).json({ error: 'Batch is not digitally signed.' });
        }
        const fileContent = fs_1.default.readFileSync(batch.filePath);
        const verification = digital_signature_service_1.DigitalSignatureService.verifySignature(fileContent, batch.signatureDigest);
        return res.json({
            batchReference: batch.batchReference,
            signerIdentity: batch.signerIdentity,
            signedAt: batch.signedAt,
            verification,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Verification failed' });
    }
});
/**
 * 10. POST /api/payroll/disbursement/batches/:id/disburse
 * Finalize batch disbursement (money transmitted to bank)
 */
exports.bankDisbursementRouter.post('/batches/:id/disburse', async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const { id } = req.params;
        const { notes } = req.body;
        const updated = await bank_payout_service_1.BankPayoutService.disburseBatch(tenantId, id, req.user?.email || 'finance_admin', notes);
        return res.json({
            success: true,
            message: `Batch ${updated.batchReference} marked as disbursed.`,
            batch: updated,
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || 'Disbursement finalization failed' });
    }
});
/**
 * 11. POST /api/payroll/disbursement/batches/:id/cancel
 * Cancel draft/generated batch
 */
exports.bankDisbursementRouter.post('/batches/:id/cancel', async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const { id } = req.params;
        const { reason } = req.body;
        const updated = await bank_payout_service_1.BankPayoutService.cancelBatch(tenantId, id, reason);
        return res.json({
            success: true,
            message: 'Batch cancelled. Included employees are now unlocked for fresh batch creation.',
            batch: updated,
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || 'Cancellation failed' });
    }
});
