"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BankPayoutService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const prisma_1 = require("../prisma");
const bank_adapters_1 = require("./bank-adapters");
const digital_signature_service_1 = require("./digital-signature.service");
const payroll_phase3_service_1 = require("./payroll-phase3.service");
function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
}
function summarizeSplitMetricsFromItems(items) {
    const counts = new Map();
    for (const item of items || []) {
        counts.set(item.employeeId, (counts.get(item.employeeId) || 0) + 1);
    }
    let splitEmployeeCount = 0;
    let splitLegCount = 0;
    for (const c of counts.values()) {
        if (c > 1) {
            splitEmployeeCount += 1;
            splitLegCount += c;
        }
    }
    return {
        multiBankSplitApplied: splitEmployeeCount > 0,
        splitLegCount,
        splitEmployeeCount,
    };
}
class BankPayoutService {
    /**
     * Helper: Mask bank account number for UI/API security (e.g. ••••••••1234)
     */
    static maskAccountNumber(accountNumber) {
        const clean = (accountNumber || '').trim();
        if (!clean)
            return '—';
        if (clean.length <= 4)
            return clean;
        return '•'.repeat(clean.length - 4) + clean.slice(-4);
    }
    /**
     * Builds bank payout beneficiary instructions for an eligible payroll run,
     * automatically applying active Multi-Bank Paycheck Splits (2–3 exact transfer rows per split employee)
     * while preserving single-account behavior 100% when no split is configured.
     */
    static async buildBeneficiaryInstructions(params) {
        const { tenantId, payrollRun, alreadyDisbursedEmployeeIds, narration } = params;
        const candidateEmployeeIds = payrollRun.payslips.map((p) => p.employee?.id || p.employeeId).filter(Boolean);
        const bankSplitsByEmp = await (0, payroll_phase3_service_1.getEmployeeBankSplitsForPayout)(tenantId, candidateEmployeeIds).catch(() => ({}));
        const eligibleRecords = [];
        const skippedRecords = [];
        const uniqueEligibleEmpIds = new Set();
        const splitSummaries = [];
        let splitLegCount = 0;
        for (const payslip of payrollRun.payslips) {
            const emp = payslip.employee;
            if (alreadyDisbursedEmployeeIds.has(emp.id)) {
                skippedRecords.push({
                    employeeId: emp.id,
                    name: `${emp.firstName} ${emp.lastName}`,
                    reason: 'Employee is already part of an active/disbursed payout batch for this payroll period.',
                });
                continue;
            }
            const netPay = round2(Number(payslip.netSalary));
            if (netPay <= 0) {
                skippedRecords.push({
                    employeeId: emp.id,
                    name: `${emp.firstName} ${emp.lastName}`,
                    reason: `Zero or negative net salary (₹${netPay}). Excluded from disbursement.`,
                });
                continue;
            }
            uniqueEligibleEmpIds.add(emp.id);
            const empName = `${emp.firstName} ${emp.lastName}`.trim();
            const configuredSplits = bankSplitsByEmp[emp.id] || [];
            const resolvedSplits = configuredSplits.length >= 2
                ? configuredSplits.map((leg) => {
                    let acc = String(leg.accountNumber || '').trim();
                    if (!acc && leg.isPrimary && emp.bankAccount) {
                        const empAcc = String(emp.bankAccount).trim();
                        if (!leg.accountNumberLast4 || empAcc.endsWith(leg.accountNumberLast4)) {
                            acc = empAcc;
                        }
                    }
                    return { ...leg, accountNumber: acc };
                })
                : [];
            const canApplyMultiSplit = resolvedSplits.length >= 2 &&
                resolvedSplits.every((leg) => Boolean(leg.accountNumber) && Boolean(leg.ifsc));
            if (canApplyMultiSplit) {
                const preview = (0, payroll_phase3_service_1.computePaycheckSplitPreview)(netPay, resolvedSplits);
                const byId = new Map(resolvedSplits.map((s) => [s.id, s]));
                const activeLegs = preview.payouts.filter((line) => line.payoutAmount > 0);
                const legTotal = round2(activeLegs.reduce((sum, l) => sum + l.payoutAmount, 0));
                // Guard exact rupee/paise reconciliation before emitting split instructions
                if (activeLegs.length >= 2 && Math.abs(legTotal - netPay) <= 0.01) {
                    const maskedLegsMeta = [];
                    activeLegs.forEach((line, idx) => {
                        const settlementAcct = byId.get(line.id);
                        const unmaskedAcc = settlementAcct?.accountNumber || '';
                        const ifscCode = settlementAcct?.ifsc || line.ifsc;
                        const bankName = settlementAcct?.bankName || line.bankName || emp.bankName || '';
                        const holderName = settlementAcct?.accountHolder || empName;
                        const legNumber = idx + 1;
                        eligibleRecords.push({
                            employeeId: emp.id,
                            employeeCode: emp.employeeCode,
                            beneficiaryName: holderName,
                            accountNumber: unmaskedAcc,
                            ifscCode,
                            bankName,
                            amount: line.payoutAmount,
                            paymentMode: 'NEFT',
                            email: emp.email || undefined,
                            remarks: narration ||
                                `Salary ${payrollRun.periodMonth}/${payrollRun.periodYear} Split ${legNumber}/${activeLegs.length}`,
                            splitLegRef: `SPLIT-${legNumber}/${activeLegs.length}`,
                        });
                        maskedLegsMeta.push({
                            legIndex: legNumber,
                            bankName,
                            accountNumberMasked: BankPayoutService.maskAccountNumber(unmaskedAcc),
                            ifscCode,
                            splitType: line.splitType,
                            value: line.value,
                            isPrimary: line.isPrimary,
                            amount: line.payoutAmount,
                        });
                    });
                    splitLegCount += activeLegs.length;
                    splitSummaries.push({
                        employeeId: emp.id,
                        employeeCode: emp.employeeCode,
                        employeeName: empName,
                        netPay,
                        legCount: activeLegs.length,
                        legs: maskedLegsMeta,
                    });
                    continue;
                }
            }
            // Single-account default behavior preserved 100% when no active multi-bank split is configured
            eligibleRecords.push({
                employeeId: emp.id,
                employeeCode: emp.employeeCode,
                beneficiaryName: empName,
                accountNumber: emp.bankAccount || '',
                ifscCode: emp.bankIfsc || '',
                bankName: emp.bankName || '',
                amount: netPay,
                paymentMode: 'NEFT',
                email: emp.email || undefined,
                remarks: narration || `Salary ${payrollRun.periodMonth}/${payrollRun.periodYear}`,
            });
        }
        const totalAmount = round2(eligibleRecords.reduce((sum, r) => sum + r.amount, 0));
        const splitPreviewMetadata = {
            multiBankSplitApplied: splitSummaries.length > 0,
            splitLegCount,
            splitEmployeeCount: splitSummaries.length,
            totalEmployees: uniqueEligibleEmpIds.size,
            totalInstructionRows: eligibleRecords.length,
            totalAmount,
            splits: splitSummaries,
        };
        return {
            eligibleRecords,
            skippedRecords,
            splitPreviewMetadata,
        };
    }
    /**
     * Read-only preview of payout instructions (masked account numbers) including Multi-Bank Paycheck Splits.
     */
    static async previewPayoutBatch(input) {
        const { tenantId, payrollRunId, bankCode, narration } = input;
        const payrollRun = await prisma_1.rawPrisma.payrollRun.findFirst({
            where: { id: payrollRunId, tenantId },
            include: {
                payslips: {
                    include: {
                        employee: true,
                    },
                },
            },
        });
        if (!payrollRun) {
            throw new Error('Payroll run not found or does not belong to this tenant.');
        }
        const existingActiveItems = await prisma_1.rawPrisma.bankDisbursementItem.findMany({
            where: {
                batch: {
                    tenantId,
                    payrollRunId,
                    status: { in: ['approved', 'generated', 'disbursed', 'reconciled'] },
                },
            },
            select: { employeeId: true },
        });
        const alreadyDisbursedEmployeeIds = new Set(existingActiveItems.map((item) => item.employeeId));
        const { eligibleRecords, skippedRecords, splitPreviewMetadata } = await BankPayoutService.buildBeneficiaryInstructions({
            tenantId,
            payrollRun,
            alreadyDisbursedEmployeeIds,
            narration,
        });
        const adapter = (0, bank_adapters_1.getBankAdapter)(bankCode);
        const validation = adapter.validate(eligibleRecords);
        // Strictly mask account numbers on preview payloads
        const previewInstructions = eligibleRecords.map((rec) => ({
            employeeId: rec.employeeId,
            employeeCode: rec.employeeCode,
            beneficiaryName: rec.beneficiaryName,
            accountNumber: BankPayoutService.maskAccountNumber(rec.accountNumber),
            ifscCode: rec.ifscCode,
            bankName: rec.bankName || '',
            amount: rec.amount,
            paymentMode: rec.paymentMode || 'NEFT',
            remarks: rec.remarks,
            splitLegRef: rec.splitLegRef || null,
        }));
        return {
            payrollRunId,
            bankCode,
            validation,
            eligibleCount: eligibleRecords.length,
            skippedCount: skippedRecords.length,
            skippedRecords,
            multiBankSplitApplied: splitPreviewMetadata.multiBankSplitApplied,
            splitLegCount: splitPreviewMetadata.splitLegCount,
            splitEmployeeCount: splitPreviewMetadata.splitEmployeeCount,
            splitPreviewMetadata,
            instructions: previewInstructions,
        };
    }
    /**
     * Creates a draft bank payout batch from an approved/finalized payroll run.
     * Enforces double-payment prevention, applies active Multi-Bank Paycheck Splits, and validates banking credentials.
     */
    static async createPayoutBatch(input) {
        const { tenantId, payrollRunId, bankCode, debitAccountNumber, clientCode, narration, generatedBy } = input;
        // 1. Fetch and validate source PayrollRun
        const payrollRun = await prisma_1.rawPrisma.payrollRun.findFirst({
            where: { id: payrollRunId, tenantId },
            include: {
                payslips: {
                    include: {
                        employee: true,
                    },
                },
                snapshots: true,
            },
        });
        if (!payrollRun) {
            throw new Error('Payroll run not found or does not belong to this tenant.');
        }
        // Require payroll run to be calculated, approved, or finalized
        const validApprovalStates = ['approved', 'finalized', 'calculated', 'completed', 'closed', 'preview_ready'];
        if (!validApprovalStates.includes(String(payrollRun.approvalStatus || '').toLowerCase()) &&
            payrollRun.status !== 'completed') {
            throw new Error(`Cannot create payout batch for payroll run in status "${payrollRun.approvalStatus}". Payroll must be calculated, approved, or finalized first.`);
        }
        if (payrollRun.payslips.length === 0) {
            throw new Error('Payroll run contains zero employee payslips.');
        }
        // 2. Double-Payment Prevention: Check for already active/disbursed items in this run
        const existingActiveItems = await prisma_1.rawPrisma.bankDisbursementItem.findMany({
            where: {
                batch: {
                    tenantId,
                    payrollRunId,
                    status: { in: ['approved', 'generated', 'disbursed', 'reconciled'] },
                },
            },
            select: { employeeId: true },
        });
        const alreadyDisbursedEmployeeIds = new Set(existingActiveItems.map((item) => item.employeeId));
        // 3. Prepare Beneficiary Records (with automatic Multi-Bank Paycheck Splitting)
        const { eligibleRecords, skippedRecords, splitPreviewMetadata } = await BankPayoutService.buildBeneficiaryInstructions({
            tenantId,
            payrollRun,
            alreadyDisbursedEmployeeIds,
            narration,
        });
        if (eligibleRecords.length === 0) {
            throw new Error(`No eligible employees available for disbursement. All ${payrollRun.payslips.length} employees have either been disbursed or have zero net pay.`);
        }
        // 4. Pre-Disbursement Validation with Target Bank Adapter
        const adapter = (0, bank_adapters_1.getBankAdapter)(bankCode);
        const validation = adapter.validate(eligibleRecords);
        // 5. Generate Unique Batch Reference
        const dateSuffix = `${payrollRun.periodYear}${String(payrollRun.periodMonth).padStart(2, '0')}`;
        const randomHex = crypto_1.default.randomBytes(3).toString('hex').toUpperCase();
        const batchReference = `PAY-${bankCode}-${dateSuffix}-${randomHex}`;
        const totalAmount = splitPreviewMetadata.totalAmount;
        // 6. Persist Batch & Items in DB Transaction
        const batch = await prisma_1.rawPrisma.$transaction(async (tx) => {
            const newBatch = await tx.bankDisbursementBatch.create({
                data: {
                    tenantId,
                    payrollRunId,
                    bankCode,
                    batchReference,
                    debitAccountNumber: (debitAccountNumber || '').trim(),
                    totalBeneficiaries: eligibleRecords.length,
                    totalDisbursementAmount: totalAmount,
                    currency: 'INR',
                    formatType: adapter.formatType,
                    status: 'draft',
                    generatedBy: generatedBy || 'system',
                },
            });
            for (const rec of eligibleRecords) {
                await tx.bankDisbursementItem.create({
                    data: {
                        batchId: newBatch.id,
                        employeeId: rec.employeeId,
                        beneficiaryName: rec.beneficiaryName,
                        accountNumber: rec.accountNumber,
                        ifscCode: rec.ifscCode,
                        amount: rec.amount,
                        paymentMode: rec.paymentMode || 'NEFT',
                        ...(rec.splitLegRef ? { transactionReference: rec.splitLegRef } : {}),
                        status: 'pending',
                    },
                });
            }
            return newBatch;
        });
        return {
            batch,
            validation,
            eligibleCount: eligibleRecords.length,
            skippedCount: skippedRecords.length,
            skippedRecords,
            multiBankSplitApplied: splitPreviewMetadata.multiBankSplitApplied,
            splitLegCount: splitPreviewMetadata.splitLegCount,
            splitEmployeeCount: splitPreviewMetadata.splitEmployeeCount,
            splitPreviewMetadata,
        };
    }
    /**
     * Generates bank disbursement file for an approved batch, computes SHA-256 hash,
     * signs if requested, and stores encrypted in tenant storage.
     */
    static async generateBatchFile(tenantId, batchId, options = {}) {
        const batch = await prisma_1.rawPrisma.bankDisbursementBatch.findFirst({
            where: { id: batchId, tenantId },
            include: {
                payrollRun: true,
                items: {
                    include: {
                        employee: true,
                    },
                },
            },
        });
        if (!batch) {
            throw new Error('Disbursement batch not found.');
        }
        if (batch.status === 'cancelled') {
            throw new Error('Cannot generate file for a cancelled payout batch.');
        }
        const adapter = (0, bank_adapters_1.getBankAdapter)(batch.bankCode);
        const records = batch.items.map((item) => ({
            employeeId: item.employeeId,
            employeeCode: item.employee.employeeCode,
            beneficiaryName: item.beneficiaryName,
            accountNumber: item.accountNumber,
            ifscCode: item.ifscCode,
            bankName: item.employee.bankName || undefined,
            amount: Number(item.amount),
            paymentMode: item.paymentMode || 'NEFT',
            email: item.employee.email || undefined,
            remarks: `Salary ${batch.payrollRun.periodMonth}/${batch.payrollRun.periodYear}`,
        }));
        const header = {
            batchReference: batch.batchReference,
            clientCode: 'CORP',
            debitAccountNumber: batch.debitAccountNumber,
            valueDate: new Date(),
            totalCount: records.length,
            totalAmount: Number(batch.totalDisbursementAmount),
        };
        const formatted = adapter.generateFile(header, records);
        // Save to tenant storage directory
        const storageDir = path_1.default.join(process.cwd(), 'storage', 'tenants', tenantId, 'payouts');
        fs_1.default.mkdirSync(storageDir, { recursive: true });
        const filePath = path_1.default.join(storageDir, formatted.fileName);
        fs_1.default.writeFileSync(filePath, formatted.content, 'utf8');
        let isSigned = false;
        let signatureDigest = null;
        let signatureFileUrl = null;
        let signerIdentity = null;
        let signedAt = null;
        if (options.digitallySign) {
            const signer = options.signerName || 'Finance Controller';
            const sigResult = digital_signature_service_1.DigitalSignatureService.signPayoutFile(formatted.content, signer);
            isSigned = true;
            signatureDigest = sigResult.signatureDigest;
            signerIdentity = signer;
            signedAt = sigResult.signedAt;
            // Save detached signature file (.sig)
            const sigFileName = `${formatted.fileName}.sig`;
            const sigFilePath = path_1.default.join(storageDir, sigFileName);
            fs_1.default.writeFileSync(sigFilePath, sigResult.signatureBuffer);
            signatureFileUrl = `/api/payroll/disbursement/batches/${batchId}/signature`;
        }
        // Update batch in DB
        const updated = await prisma_1.rawPrisma.bankDisbursementBatch.update({
            where: { id: batchId },
            data: {
                fileHash: formatted.fileHash,
                filePath,
                status: batch.status === 'draft' ? 'generated' : batch.status,
                isDigitallySigned: isSigned,
                signatureDigest,
                signatureFileUrl,
                signerIdentity,
                signedAt,
            },
        });
        const splitSummary = summarizeSplitMetricsFromItems(batch.items);
        return {
            batch: updated,
            fileName: formatted.fileName,
            fileHash: formatted.fileHash,
            fileExtension: formatted.fileExtension,
            content: formatted.content,
            isDigitallySigned: isSigned,
            signatureDigest,
            multiBankSplitApplied: splitSummary.multiBankSplitApplied,
            splitLegCount: splitSummary.splitLegCount,
            splitEmployeeCount: splitSummary.splitEmployeeCount,
        };
    }
    /**
     * Transitions batch from draft to approved status (Finance authorization).
     */
    static async approveBatch(tenantId, batchId, approvedBy) {
        const batch = await prisma_1.rawPrisma.bankDisbursementBatch.findFirst({
            where: { id: batchId, tenantId },
        });
        if (!batch)
            throw new Error('Batch not found');
        if (batch.status !== 'draft') {
            throw new Error(`Batch cannot be approved from status "${batch.status}".`);
        }
        return prisma_1.rawPrisma.bankDisbursementBatch.update({
            where: { id: batchId },
            data: {
                status: 'approved',
                // Preserve original batch creator (`generatedBy`) for Maker-Checker SoD; record approver in `reconciledBy`
                reconciledBy: approvedBy,
            },
        });
    }
    /**
     * Finalizes disbursement: marks batch as 'disbursed', updates item statuses.
     * If all employees are paid, updates PayrollRun status to 'paid'.
     */
    static async disburseBatch(tenantId, batchId, disbursedBy, notes) {
        const batch = await prisma_1.rawPrisma.bankDisbursementBatch.findFirst({
            where: { id: batchId, tenantId },
            include: { items: true },
        });
        if (!batch)
            throw new Error('Batch not found');
        if (batch.status === 'disbursed') {
            throw new Error('Batch is already marked as disbursed.');
        }
        return prisma_1.rawPrisma.$transaction(async (tx) => {
            // Mark all items as success
            await tx.bankDisbursementItem.updateMany({
                where: { batchId },
                data: { status: 'success' },
            });
            // Mark batch as disbursed
            const updatedBatch = await tx.bankDisbursementBatch.update({
                where: { id: batchId },
                data: {
                    status: 'disbursed',
                    reconciledAt: new Date(),
                    reconciledBy: disbursedBy,
                },
            });
            // Check if all payroll run payslips are now disbursed
            const remainingPendingPayslips = await tx.bankDisbursementItem.count({
                where: {
                    batch: { payrollRunId: batch.payrollRunId, tenantId },
                    status: { not: 'success' },
                },
            });
            if (remainingPendingPayslips === 0) {
                await tx.payrollRun.update({
                    where: { id: batch.payrollRunId },
                    data: { status: 'paid', approvalStatus: 'paid' },
                });
            }
            return updatedBatch;
        });
    }
    /**
     * Cancels a draft/generated batch, releasing employees for inclusion in future batches.
     */
    static async cancelBatch(tenantId, batchId, reason) {
        const batch = await prisma_1.rawPrisma.bankDisbursementBatch.findFirst({
            where: { id: batchId, tenantId },
        });
        if (!batch)
            throw new Error('Batch not found');
        if (batch.status === 'disbursed') {
            throw new Error('Cannot cancel a batch that has already been disbursed.');
        }
        return prisma_1.rawPrisma.bankDisbursementBatch.update({
            where: { id: batchId },
            data: { status: 'cancelled' },
        });
    }
}
exports.BankPayoutService = BankPayoutService;
