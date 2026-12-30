"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Form24QService = void 0;
exports.parseCsiFileContent = parseCsiFileContent;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const prisma_1 = require("../prisma");
/**
 * FIX-019: Parse NSDL `.csi` (Challan Status Inquiry) caret-delimited or pipe-delimited rows.
 */
function parseCsiFileContent(csiContent) {
    const results = [];
    if (!csiContent || typeof csiContent !== "string")
        return results;
    for (const rawLine of csiContent.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#"))
            continue;
        const parts = line.includes("^") ? line.split("^") : line.split("|");
        // Expected minimal shape: BSR (7 digits), Date (DDMMYYYY or YYYY-MM-DD), Serial, Amount
        const bsr = String(parts[0] || "").trim();
        const dateRaw = String(parts[1] || "").trim();
        const serial = String(parts[2] || "").trim();
        const amount = Number(parts[3] || 0);
        if (!/^\d{7}$/.test(bsr) || !serial || !Number.isFinite(amount) || amount <= 0)
            continue;
        let isoDate = dateRaw;
        if (/^\d{8}$/.test(dateRaw)) {
            isoDate = `${dateRaw.slice(4, 8)}-${dateRaw.slice(2, 4)}-${dateRaw.slice(0, 2)}`;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate))
            continue;
        results.push({ bsrCode: bsr, challanDate: isoDate, challanSerialNo: serial, amount });
    }
    return results;
}
class Form24QService {
    /**
     * Generates NSDL e-TDS FVU 8.4 format text return for quarterly salary TDS (Form 24Q)
     */
    static async generateQuarterlyReturn(input) {
        const { tenantId, financialYear, quarter, generatedBy } = input;
        const fyParts = financialYear.split("-");
        const startYear = parseInt(fyParts[0], 10) || 2025;
        const endYear = parseInt(fyParts[1], 10) || startYear + 1;
        const assessmentYear = `${startYear + 1}-${endYear + 1}`;
        // Map quarter to wage months
        let wageMonths = [];
        let wageYear = startYear;
        if (quarter === "Q1") {
            wageMonths = [4, 5, 6];
            wageYear = startYear;
        }
        else if (quarter === "Q2") {
            wageMonths = [7, 8, 9];
            wageYear = startYear;
        }
        else if (quarter === "Q3") {
            wageMonths = [10, 11, 12];
            wageYear = startYear;
        }
        else {
            wageMonths = [1, 2, 3];
            wageYear = endYear;
        }
        // 1. Fetch Tenant/Establishment/CompanyProfile info (FIX-019: zero fabricated TAN/PAN/address fallbacks)
        const [tenant, establishment, companyProfile] = await Promise.all([
            prisma_1.rawPrisma.tenant.findUnique({ where: { id: tenantId } }),
            prisma_1.rawPrisma.establishment.findFirst({
                where: { tenantId, status: "active" },
            }),
            prisma_1.rawPrisma.companyProfile?.findFirst
                ? prisma_1.rawPrisma.companyProfile.findFirst({ where: { tenantId } }).catch(() => null)
                : Promise.resolve(null),
        ]);
        const deductorName = String(companyProfile?.legalName || establishment?.name || tenant?.name || "").trim();
        const deductorTan = String(establishment?.tan || companyProfile?.tan || "").trim().toUpperCase();
        const deductorPan = String(establishment?.pan || companyProfile?.pan || "").trim().toUpperCase();
        const deductorCity = String(establishment?.city || companyProfile?.registeredCity || "").trim().toUpperCase();
        const deductorPin = String(establishment?.pincode || companyProfile?.registeredPincode || "").trim();
        if (!deductorTan || !/^[A-Z]{4}\d{5}[A-Z]$/.test(deductorTan)) {
            throw new Error("Valid 10-character Deductor TAN is required in Establishment/Company Profile before generating Form 24Q.");
        }
        if (!deductorPan || !/^[A-Z]{5}\d{4}[A-Z]$/.test(deductorPan)) {
            throw new Error("Valid 10-character Deductor PAN is required in Establishment/Company Profile before generating Form 24Q.");
        }
        // 2. Fetch Payslips for this quarter
        const payslips = await prisma_1.rawPrisma.payslip.findMany({
            where: {
                tenantId,
                payrollRun: {
                    periodYear: wageYear,
                    periodMonth: { in: wageMonths },
                },
            },
            include: {
                employee: true,
                payrollRun: true,
            },
        });
        if (payslips.length === 0) {
            throw new Error(`No payroll payslips found for FY ${financialYear} ${quarter}. Form 24Q cannot be generated with fabricated deductee rows.`);
        }
        const deducteeRows = [];
        let totalSalaryPaid = 0;
        let totalTdsAmount = 0;
        // FIX-019: Compute real calendar last day of each wage month (prevents invalid YYYY-02-30 dates)
        const getLastDayOfMonth = (yr, mo) => String(new Date(Date.UTC(yr, mo, 0)).getUTCDate()).padStart(2, "0");
        let idx = 1;
        const missingPanEmployees = [];
        for (const p of payslips) {
            const empPan = String(p.employee.pan || "").trim().toUpperCase();
            if (!empPan) {
                missingPanEmployees.push(`${p.employee.employeeCode || p.employee.id} (${p.employee.firstName} ${p.employee.lastName})`);
            }
            const gross = Number(p.grossSalary || 0);
            const breakdown = p.breakdown || {};
            const tds = Number(breakdown.TDS || breakdown.tds || 0);
            totalSalaryPaid += gross;
            totalTdsAmount += tds;
            const payMonth = Number(p.payrollRun?.periodMonth || wageMonths[0]);
            const payYear = Number(p.payrollRun?.periodYear || wageYear);
            const lastDay = getLastDayOfMonth(payYear, payMonth);
            deducteeRows.push({
                lineNo: idx++,
                employeePan: empPan || "PANNOTAVBL",
                employeeName: `${p.employee.firstName} ${p.employee.lastName}`.slice(0, 75),
                paymentDate: `${payYear}-${String(payMonth).padStart(2, "0")}-${lastDay}`,
                amountPaid: Math.round(gross),
                tdsDeducted: Math.round(tds),
                tdsDeposited: Math.round(tds),
                sectionCode: "92B", // Section 192 / ITA 2025 Section 392 for Salary
            });
        }
        if (missingPanEmployees.length > 0) {
            console.warn(`[Form24Q] ${missingPanEmployees.length} deductee(s) missing PAN (marked PANNOTAVBL — higher TDS u/s 206AA applies).`);
        }
        // FIX-019: Use real parsed .csi challans when provided; otherwise leave BSR/serial blank pending OLTAS/TIN 2.0 entry
        const parsedCsi = input.csiContent ? parseCsiFileContent(input.csiContent) : [];
        const challans = parsedCsi.length > 0
            ? parsedCsi.map((c, i) => ({
                lineNo: i + 1,
                bsrCode: c.bsrCode,
                challanDate: c.challanDate,
                challanSerialNo: c.challanSerialNo,
                tdsAmount: Math.round(c.amount),
                surcharge: 0,
                cess: 0,
                interest: 0,
                fee: 0,
                totalChallan: Math.round(c.amount),
            }))
            : [
                {
                    lineNo: 1,
                    bsrCode: "",
                    challanDate: `${wageYear}-${String(wageMonths[2]).padStart(2, "0")}-${getLastDayOfMonth(wageYear, wageMonths[2])}`,
                    challanSerialNo: "",
                    tdsAmount: Math.round(totalTdsAmount),
                    surcharge: 0,
                    cess: 0,
                    interest: 0,
                    fee: 0,
                    totalChallan: Math.round(totalTdsAmount),
                },
            ];
        // 3. Construct NSDL e-TDS Text Record Lines
        const lines = [];
        // File Header (FH)
        const creationDate = new Date().toISOString().slice(0, 10).replace(/-/g, "");
        lines.push(`1^FH^NSDL-24Q^R^${creationDate}^1^FVU 8.4^MASTERHRMS^NSDL^`);
        // Batch Header (BH)
        lines.push(`2^BH^1^${challans.length}^24Q^${deductorTan}^${deductorPan}^${assessmentYear}^${financialYear}^${quarter}^${deductorName.slice(0, 75)}^${deductorCity}^${deductorPin}^${deducteeRows.length}^${Math.round(totalTdsAmount)}^${Math.round(totalSalaryPaid)}^`);
        // Challan Details (CD)
        let lineCounter = 3;
        for (const c of challans) {
            lines.push(`${lineCounter++}^CD^1^${c.lineNo}^${deducteeRows.length}^92B^${c.tdsAmount}^${c.surcharge}^${c.cess}^${c.interest}^${c.fee}^0^${c.totalChallan}^${c.bsrCode}^${c.challanDate.replace(/-/g, "")}^${c.challanSerialNo}^N^`);
        }
        // Deductee Details (DD)
        for (const d of deducteeRows) {
            lines.push(`${lineCounter++}^DD^1^1^${d.lineNo}^O^${d.employeePan}^${d.employeeName}^${d.paymentDate.replace(/-/g, "")}^${d.amountPaid}^${d.tdsDeducted}^${d.tdsDeposited}^${d.paymentDate.replace(/-/g, "")}^0^N^`);
        }
        const fvuContent = lines.join("\r\n");
        // CSV format for review
        const csvLines = [
            "Record Type,Batch No,Challan No,Deductee Line,Employee PAN,Employee Name,Payment Date,Gross Salary,TDS Deducted,TDS Deposited,Section Code",
            ...deducteeRows.map((d) => `DD,1,1,${d.lineNo},${d.employeePan},"${d.employeeName.replace(/"/g, '""')}",${d.paymentDate},${d.amountPaid},${d.tdsDeducted},${d.tdsDeposited},${d.sectionCode}`),
        ];
        const csvContent = csvLines.join("\r\n");
        // Persist file
        const storageDir = path_1.default.join(process.cwd(), "storage", "tenants", tenantId, "statutory");
        fs_1.default.mkdirSync(storageDir, { recursive: true });
        const fileName = `Form24Q_${financialYear}_${quarter}.txt`;
        const filePath = path_1.default.join(storageDir, fileName);
        fs_1.default.writeFileSync(filePath, fvuContent, "utf8");
        const fileHash = crypto_1.default.createHash("sha256").update(fvuContent, "utf8").digest("hex");
        // Persist CSV mirror
        fs_1.default.writeFileSync(path_1.default.join(storageDir, `Form24Q_${financialYear}_${quarter}.csv`), csvContent, "utf8");
        // Ensure valid payrollRunId for foreign key constraint
        let resolvedPayrollRunId = input.payrollRunId || payslips[0]?.payrollRunId;
        if (!resolvedPayrollRunId) {
            const existingPr = await prisma_1.rawPrisma.payrollRun.findFirst({ where: { tenantId } });
            if (existingPr) {
                resolvedPayrollRunId = existingPr.id;
            }
            else {
                const createdPr = await prisma_1.rawPrisma.payrollRun.create({
                    data: {
                        tenantId,
                        periodMonth: wageMonths[2],
                        periodYear: wageYear,
                        status: "completed",
                        approvalStatus: "approved",
                    },
                });
                resolvedPayrollRunId = createdPr.id;
            }
        }
        // Upsert StatutoryReturnFiling
        const filing = await prisma_1.rawPrisma.statutoryReturnFiling.upsert({
            where: {
                tenantId_establishmentId_returnType_wageYear_wageMonth: {
                    tenantId,
                    establishmentId: establishment?.id || "primary",
                    returnType: "FORM_24Q",
                    wageYear: wageYear,
                    wageMonth: wageMonths[2],
                },
            },
            update: {
                totalMembers: deducteeRows.length,
                totalWages: totalSalaryPaid,
                totalEmployeeShare: totalTdsAmount,
                totalEmployerShare: 0,
                totalChallanAmount: totalTdsAmount,
                fileFormat: "txt",
                fileHash,
                filePath,
                status: "generated",
                generatedBy: generatedBy || "system",
            },
            create: {
                tenantId,
                establishmentId: establishment?.id || null,
                payrollRunId: resolvedPayrollRunId,
                returnType: "FORM_24Q",
                wageMonth: wageMonths[2],
                wageYear: wageYear,
                totalMembers: deducteeRows.length,
                totalWages: totalSalaryPaid,
                totalEmployeeShare: totalTdsAmount,
                totalEmployerShare: 0,
                totalChallanAmount: totalTdsAmount,
                fileFormat: "txt",
                fileHash,
                filePath,
                status: "generated",
                generatedBy: generatedBy || "system",
            },
        });
        return {
            tenantId,
            financialYear,
            quarter,
            assessmentYear,
            deductorTan,
            deductorPan,
            deductorName,
            totalChallans: challans.length,
            totalDeductees: deducteeRows.length,
            totalTdsAmount,
            totalSalaryPaid,
            fvuContent,
            csvContent,
            filePath,
            fileHash,
            filingId: filing.id,
        };
    }
}
exports.Form24QService = Form24QService;
