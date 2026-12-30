"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Form16Service = void 0;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const pdfkit_1 = __importDefault(require("pdfkit"));
const prisma_1 = require("../prisma");
const tds_calculator_service_1 = require("./tds-calculator.service");
class Form16Service {
    /**
     * Generates annual Form 16 Part A & Part B PDF and calculation model
     */
    static async generateForm16(input) {
        const { tenantId, employeeId, financialYear, generatedBy } = input;
        const regime = input.regime || "new";
        // Parse AY from FY (e.g. "2025-2026" -> AY "2026-2027")
        const fyParts = financialYear.split("-");
        const startYear = parseInt(fyParts[0], 10) || 2025;
        const endYear = parseInt(fyParts[1], 10) || startYear + 1;
        const assessmentYear = input.assessmentYear || `${startYear + 1}-${endYear + 1}`;
        // 1. Fetch Employee & Tenant info
        const [employee, tenant] = await Promise.all([
            prisma_1.rawPrisma.employee.findFirst({
                where: { id: employeeId, tenantId },
                include: { department: true, establishment: true },
            }),
            prisma_1.rawPrisma.tenant.findUnique({
                where: { id: tenantId },
            }),
        ]);
        if (!employee) {
            throw new Error(`Employee ${employeeId} not found for tenant ${tenantId}.`);
        }
        // 2. Fetch all payslips for this employee during the Financial Year
        // FY runs from April of startYear to March of endYear
        const payslips = await prisma_1.rawPrisma.payslip.findMany({
            where: {
                employeeId: employee.id,
                tenantId,
                payrollRun: {
                    OR: [
                        { periodYear: startYear, periodMonth: { gte: 4 } },
                        { periodYear: endYear, periodMonth: { lte: 3 } },
                    ],
                },
            },
            include: { payrollRun: true },
        });
        let totalGrossSalary = 0;
        let totalTdsDeducted = 0;
        let totalPtDeducted = 0;
        let totalPfDeducted = 0;
        for (const p of payslips) {
            totalGrossSalary += Number(p.grossSalary || 0);
            const breakdown = p.breakdown || {};
            totalTdsDeducted += Number(breakdown.TDS || breakdown.tds || 0);
            totalPtDeducted += Number(breakdown.PROFESSIONAL_TAX || breakdown.PT || 0);
            totalPfDeducted += Number(breakdown.EPF || breakdown.PF || 0);
        }
        // FIX-019: Require actual payslips & delegate tax math to canonical TdsCalculatorService (FY 25-26/26-27 + surcharge + cess)
        if (payslips.length === 0) {
            throw new Error(`No payroll payslips found for employee in FY ${financialYear}. Form 16 cannot be generated from fabricated estimates.`);
        }
        const professionalTax = Math.min(totalPtDeducted, 2500);
        const exemptAllowances = 0; // Populated only from verified payroll exemptions
        const taxInput = {
            annualGrossSalary: Math.max(0, totalGrossSalary - professionalTax),
            basicSalaryAnnual: totalGrossSalary * 0.5,
            hraReceivedAnnual: 0,
            regime,
            financialYear,
            section80C: regime === "new" ? 0 : Math.min(totalPfDeducted, 150000),
            section80D: 0, // Never fabricate ₹25,000 health insurance deduction without verified proof
        };
        const computed = regime === "old"
            ? tds_calculator_service_1.TdsCalculatorService.computeOldRegime(taxInput)
            : tds_calculator_service_1.TdsCalculatorService.computeNewRegime(taxInput, undefined, financialYear);
        const standardDeduction = computed.standardDeduction;
        const netSalary = Math.max(0, totalGrossSalary - standardDeduction - professionalTax);
        const sec80C = taxInput.section80C;
        const sec80D = 0;
        const sec80CCD = 0;
        const totalChapterVIA = sec80C;
        const totalTaxableIncome = computed.netTaxableIncome;
        const taxComputed = computed.taxBeforeRebate;
        const rebate87A = computed.rebate87A;
        const taxAfterRebate = computed.taxAfterRebate;
        const surcharge = computed.surcharge || 0;
        const educationCess = Math.round(computed.cess);
        const netTaxPayable = computed.totalAnnualTax;
        const balancePayableOrRefund = netTaxPayable - totalTdsDeducted;
        // FIX-019: Compute real quarter totals from payslips; do NOT fabricate TRACES receipt numbers, BSR codes, or challan serials
        const quarterDefs = [
            { quarter: "Q1 (Apr - Jun)", months: [4, 5, 6], defaultDate: `${startYear}-07-07` },
            { quarter: "Q2 (Jul - Sep)", months: [7, 8, 9], defaultDate: `${startYear}-10-07` },
            { quarter: "Q3 (Oct - Dec)", months: [10, 11, 12], defaultDate: `${startYear + 1}-01-07` },
            { quarter: "Q4 (Jan - Mar)", months: [1, 2, 3], defaultDate: `${endYear}-04-07` },
        ];
        const quarters = quarterDefs.map((qd) => {
            const qSlips = payslips.filter((p) => qd.months.includes(Number(p.payrollRun?.periodMonth || 0)));
            const qGross = qSlips.reduce((s, p) => s + Number(p.grossSalary || 0), 0);
            const qTds = qSlips.reduce((s, p) => {
                const bd = p.breakdown || {};
                return s + Number(bd.TDS || bd.tds || 0);
            }, 0);
            return {
                quarter: qd.quarter,
                receiptNumbers: "PENDING_TRACES_PART_A",
                amountPaid: Math.round(qGross),
                taxDeducted: Math.round(qTds),
                taxDeposited: Math.round(qTds),
                challanDate: qd.defaultDate,
                bsrCode: "",
                challanSerialNo: "",
            };
        });
        const companyProfile = prisma_1.rawPrisma.companyProfile?.findFirst
            ? await prisma_1.rawPrisma.companyProfile.findFirst({ where: { tenantId } }).catch(() => null)
            : null;
        const establishment = await prisma_1.rawPrisma.establishment.findFirst({
            where: { tenantId, status: "active" },
        }).catch(() => null);
        const employerName = String(companyProfile?.legalName || establishment?.name || tenant?.name || "").trim() || "Employer Name Not Configured";
        const employerTan = String(establishment?.tan || companyProfile?.tan || "").trim().toUpperCase();
        const employerPan = String(establishment?.pan || companyProfile?.pan || "").trim().toUpperCase();
        const employeePan = String(employee.pan || "").trim().toUpperCase() || "PAN_NOT_AVAILABLE";
        // 4. Build PDF with PDFKit
        const pdfBuffer = await this.renderForm16Pdf({
            employerName,
            employerTan,
            employerPan,
            employeeName: `${employee.firstName} ${employee.lastName}`,
            employeeCode: employee.employeeCode,
            employeePan,
            financialYear,
            assessmentYear,
            regime,
            quarters,
            grossSalary: totalGrossSalary,
            standardDeduction,
            professionalTax,
            exemptAllowances,
            totalTaxableIncome,
            taxComputed,
            rebate87A,
            educationCess,
            netTaxPayable,
            totalTdsDeducted,
            balancePayableOrRefund,
            chapterVIA: {
                section80C: sec80C,
                section80D: sec80D,
                section80CCD: sec80CCD,
                totalChapterVIA,
            },
        });
        const fileHash = crypto_1.default.createHash("sha256").update(pdfBuffer).digest("hex");
        const storageDir = path_1.default.join(process.cwd(), "storage", "tenants", tenantId, "statutory");
        fs_1.default.mkdirSync(storageDir, { recursive: true });
        const fileName = `Form16_${employee.employeeCode}_${financialYear}.pdf`;
        const filePath = path_1.default.join(storageDir, fileName);
        fs_1.default.writeFileSync(filePath, pdfBuffer);
        // Ensure valid payrollRunId for foreign key constraint
        let resolvedPayrollRunId = payslips[0]?.payrollRunId;
        if (!resolvedPayrollRunId) {
            const existingPr = await prisma_1.rawPrisma.payrollRun.findFirst({ where: { tenantId } });
            if (existingPr) {
                resolvedPayrollRunId = existingPr.id;
            }
            else {
                const createdPr = await prisma_1.rawPrisma.payrollRun.create({
                    data: {
                        tenantId,
                        periodMonth: 3,
                        periodYear: endYear,
                        status: "completed",
                        approvalStatus: "approved",
                    },
                });
                resolvedPayrollRunId = createdPr.id;
            }
        }
        // 5. Upsert StatutoryReturnFiling record
        await prisma_1.rawPrisma.statutoryReturnFiling.upsert({
            where: {
                tenantId_establishmentId_returnType_wageYear_wageMonth: {
                    tenantId,
                    establishmentId: employee.establishmentId || "primary",
                    returnType: "FORM_16",
                    wageYear: endYear,
                    wageMonth: 3,
                },
            },
            update: {
                totalMembers: 1,
                totalWages: totalGrossSalary,
                totalEmployeeShare: totalTdsDeducted,
                totalEmployerShare: 0,
                totalChallanAmount: totalTdsDeducted,
                fileFormat: "pdf",
                fileHash,
                filePath,
                status: "generated",
                generatedBy: generatedBy || "system",
            },
            create: {
                tenantId,
                establishmentId: employee.establishmentId || null,
                payrollRunId: resolvedPayrollRunId,
                returnType: "FORM_16",
                wageMonth: 3,
                wageYear: endYear,
                totalMembers: 1,
                totalWages: totalGrossSalary,
                totalEmployeeShare: totalTdsDeducted,
                totalEmployerShare: 0,
                totalChallanAmount: totalTdsDeducted,
                fileFormat: "pdf",
                fileHash,
                filePath,
                status: "generated",
                generatedBy: generatedBy || "system",
            },
        });
        return {
            tenantId,
            employeeId,
            employeeCode: employee.employeeCode,
            employeeName: `${employee.firstName} ${employee.lastName}`,
            pan: employeePan,
            tan: employerTan,
            employerName,
            financialYear,
            assessmentYear,
            regime,
            partA: {
                quarters,
                totalAmountPaid: totalGrossSalary,
                totalTaxDeducted: totalTdsDeducted,
                totalTaxDeposited: totalTdsDeducted,
            },
            partB: {
                grossSalary: totalGrossSalary,
                exemptAllowances,
                standardDeduction,
                professionalTax,
                netSalary,
                chapterVIA: {
                    section80C: sec80C,
                    section80D: sec80D,
                    section80CCD: sec80CCD,
                    totalChapterVIA,
                },
                totalTaxableIncome,
                taxComputed,
                rebate87A,
                surcharge,
                educationCess,
                netTaxPayable,
                tdsDeducted: totalTdsDeducted,
                balancePayableOrRefund,
            },
            pdfPath: filePath,
            pdfHash: fileHash,
            pdfBuffer,
        };
    }
    /**
     * Internal PDF generator for Form 16 Part A & Part B
     */
    static renderForm16Pdf(data) {
        return new Promise((resolve, reject) => {
            try {
                const doc = new pdfkit_1.default({ size: "A4", margin: 36 });
                const buffers = [];
                doc.on("data", (chunk) => buffers.push(chunk));
                doc.on("end", () => resolve(Buffer.concat(buffers)));
                // Header Title
                doc.fontSize(14).font("Helvetica-Bold").text("FORM NO. 16", { align: "center" });
                doc.fontSize(9).font("Helvetica").text("[See rule 31(1)(a)]", { align: "center" });
                doc.fontSize(10).font("Helvetica-Bold").text("PART A & PART B — CERTIFICATE UNDER SECTION 203 OF THE INCOME-TAX ACT, 1961", { align: "center" });
                doc.fontSize(9).font("Helvetica").text(`For Tax Deducted at Source on Salary | Assessment Year: ${data.assessmentYear}`, { align: "center" });
                doc.moveDown(0.8);
                // Employer & Employee Metadata Box
                doc.strokeColor("#CBD5E1").lineWidth(1).rect(36, doc.y, 523, 85).stroke();
                const startY = doc.y + 6;
                doc.fontSize(8).font("Helvetica-Bold").text("Employer Name & Address:", 44, startY);
                doc.font("Helvetica").text(data.employerName, 44, startY + 12);
                doc.font("Helvetica-Bold").text(`TAN: ${data.tan}  |  PAN: ${data.employerPan}`, 44, startY + 24);
                doc.font("Helvetica-Bold").text("Employee Name & Address:", 300, startY);
                doc.font("Helvetica").text(`${data.employeeName} (${data.employeeCode})`, 300, startY + 12);
                doc.font("Helvetica-Bold").text(`PAN: ${data.employeePan}`, 300, startY + 24);
                doc.font("Helvetica").text(`Financial Year: ${data.financialYear}  |  Tax Regime: ${data.regime.toUpperCase()}`, 300, startY + 36);
                doc.y = startY + 85;
                doc.moveDown(0.5);
                // PART A: Summary of Tax Deducted and Deposited
                doc.fontSize(10).font("Helvetica-Bold").fillColor("#1E293B").text("PART A — SUMMARY OF TAX DEDUCTED AND DEPOSITED (QUARTER-WISE)");
                doc.moveDown(0.3);
                doc.fontSize(7).font("Helvetica-Bold").fillColor("#0F172A");
                doc.text("Quarter", 40, doc.y, { width: 80 });
                doc.text("Gross Salary (₹)", 130, doc.y - 8, { width: 80, align: "right" });
                doc.text("Tax Deducted (₹)", 220, doc.y - 8, { width: 80, align: "right" });
                doc.text("Tax Deposited (₹)", 310, doc.y - 8, { width: 80, align: "right" });
                doc.text("Challan Date", 400, doc.y - 8, { width: 70 });
                doc.text("BSR & Serial", 480, doc.y - 8, { width: 75 });
                doc.moveDown(0.5);
                doc.strokeColor("#E2E8F0").lineWidth(0.5).moveTo(36, doc.y).lineTo(559, doc.y).stroke();
                doc.moveDown(0.3);
                doc.font("Helvetica").fontSize(7).fillColor("#334155");
                for (const q of data.quarters) {
                    const rowY = doc.y;
                    doc.text(q.quarter, 40, rowY, { width: 80 });
                    doc.text(q.amountPaid.toLocaleString("en-IN"), 130, rowY, { width: 80, align: "right" });
                    doc.text(q.taxDeducted.toLocaleString("en-IN"), 220, rowY, { width: 80, align: "right" });
                    doc.text(q.taxDeposited.toLocaleString("en-IN"), 310, rowY, { width: 80, align: "right" });
                    doc.text(q.challanDate, 400, rowY, { width: 70 });
                    doc.text(`${q.bsrCode}/${q.challanSerialNo}`, 480, rowY, { width: 75 });
                    doc.moveDown(0.4);
                }
                doc.moveDown(0.8);
                // PART B: Details of Salary Paid and Income Tax Computed
                doc.fontSize(10).font("Helvetica-Bold").fillColor("#1E293B").text("PART B — DETAILS OF SALARY PAID AND TAX COMPUTATION");
                doc.moveDown(0.4);
                const rows = [
                    ["1. Gross Salary (under section 17(1))", `₹ ${data.grossSalary.toLocaleString("en-IN")}`],
                    ["2. Less: Allowances exempt under section 10", `₹ ${data.exemptAllowances.toLocaleString("en-IN")}`],
                    ["3. Less: Standard Deduction under section 16(ia)", `₹ ${data.standardDeduction.toLocaleString("en-IN")}`],
                    ["4. Less: Tax on employment (Professional Tax) u/s 16(iii)", `₹ ${data.professionalTax.toLocaleString("en-IN")}`],
                    ["5. Deductions under Chapter VI-A (Section 80C + 80D)", `₹ ${data.chapterVIA.totalChapterVIA.toLocaleString("en-IN")}`],
                    ["6. Total Taxable Income (1 - 2 - 3 - 4 - 5)", `₹ ${data.totalTaxableIncome.toLocaleString("en-IN")}`],
                    ["7. Tax Computed on Total Income", `₹ ${data.taxComputed.toLocaleString("en-IN")}`],
                    ["8. Less: Tax Rebate under Section 87A", `₹ ${data.rebate87A.toLocaleString("en-IN")}`],
                    ["9. Health & Education Cess (4%)", `₹ ${data.educationCess.toLocaleString("en-IN")}`],
                    ["10. Total Tax Payable (7 - 8 + 9)", `₹ ${data.netTaxPayable.toLocaleString("en-IN")}`],
                    ["11. Less: Tax Deducted at Source (TDS Deposited)", `₹ ${data.totalTdsDeducted.toLocaleString("en-IN")}`],
                    ["12. Balance Tax Payable / (Refundable)", `₹ ${data.balancePayableOrRefund.toLocaleString("en-IN")}`],
                ];
                doc.fontSize(8);
                for (const [desc, val] of rows) {
                    const isHighlight = desc.startsWith("6.") || desc.startsWith("10.") || desc.startsWith("12.");
                    doc.font(isHighlight ? "Helvetica-Bold" : "Helvetica").fillColor(isHighlight ? "#0F172A" : "#334155");
                    doc.text(desc, 44, doc.y, { width: 380 });
                    doc.text(val, 430, doc.y - 10, { width: 120, align: "right" });
                    doc.moveDown(0.4);
                }
                doc.moveDown(1.5);
                doc.fontSize(8).font("Helvetica-Bold").text("Verification & Digital Attestation", { align: "left" });
                doc.fontSize(7).font("Helvetica").text("I certify that a sum of ₹" + data.totalTdsDeducted.toLocaleString("en-IN") + " has been deducted at source and deposited to the credit of the Central Government. The information given above is complete and correct.", { align: "justify" });
                doc.moveDown(1);
                doc.fontSize(7).font("Helvetica-Bold").text("Designated Signature / Authorised Signatory", 400, doc.y, { align: "right" });
                doc.fontSize(6).font("Helvetica").text("Generated automatically by MasterHRMS Statutory Engine", { align: "center" });
                doc.end();
            }
            catch (err) {
                reject(err);
            }
        });
    }
}
exports.Form16Service = Form16Service;
