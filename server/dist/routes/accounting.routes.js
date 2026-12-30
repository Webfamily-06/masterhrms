"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.accountingRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const tenant_1 = require("../lib/tenant");
const pagination_1 = require("../lib/pagination");
const fiscal_period_service_1 = require("../services/fiscal-period.service");
const entitlements_1 = require("../middleware/entitlements");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const bank_reconciliation_service_1 = require("../services/bank-reconciliation.service");
const finance_extensions_service_1 = require("../services/finance-extensions.service");
exports.accountingRouter = (0, express_1.Router)();
// Enforce Request-Scoped Tenant Context, Product Finance Entitlement & Finance/Accounting Write RBAC
exports.accountingRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("finance"), (0, domain_rbac_middleware_1.requirePayrollFinanceGuard)({
    allowReads: true,
    allowedPermissions: ["finance.accounts", "finance.journal", "finance.accounting"],
    deniedMessage: "Forbidden: Finance, Accounting, or Administrator privileges are required for accounting write operations.",
}));
// Standard 17 Seed Accounts
const DEFAULT_ACCOUNTS = [
    { code: "1010", name: "Petty Cash Fund", type: "asset", category: "current_asset" },
    { code: "1020", name: "Primary Operating Bank Account", type: "asset", category: "current_asset" },
    { code: "1030", name: "Accounts Receivable (Debtors)", type: "asset", category: "current_asset" },
    { code: "1040", name: "Merchandise Inventory", type: "asset", category: "current_asset" },
    { code: "1510", name: "Office Equipment & Furniture", type: "asset", category: "fixed_asset" },
    { code: "2010", name: "Accounts Payable (Creditors)", type: "liability", category: "current_liability" },
    { code: "2020", name: "GST / Sales Tax Payable", type: "liability", category: "current_liability" },
    { code: "2030", name: "Payroll & Salaries Payable", type: "liability", category: "current_liability" },
    { code: "3010", name: "Owner's Equity / Share Capital", type: "equity", category: "equity" },
    { code: "3020", name: "Retained Earnings", type: "equity", category: "equity" },
    { code: "4010", name: "Product Sales Revenue", type: "revenue", category: "direct_income" },
    { code: "4020", name: "Service & Consulting Fees", type: "revenue", category: "direct_income" },
    { code: "5010", name: "Employee Salaries & Wages", type: "expense", category: "direct_expense" },
    { code: "5020", name: "Office Rent & Utilities", type: "expense", category: "indirect_expense" },
    { code: "5030", name: "Marketing & Advertising", type: "expense", category: "indirect_expense" },
    { code: "5040", name: "Software Licenses & SaaS Tools", type: "expense", category: "indirect_expense" },
    { code: "5050", name: "Travel & Employee Reimbursements", type: "expense", category: "indirect_expense" },
];
async function ensureSeedAccounts(tenantId) {
    const count = await prisma_1.prisma.chartOfAccount.count({ where: { tenantId } });
    if (count === 0) {
        for (const acc of DEFAULT_ACCOUNTS) {
            await prisma_1.prisma.chartOfAccount.create({
                data: {
                    tenantId,
                    accountCode: acc.code,
                    accountName: acc.name,
                    accountType: acc.type,
                    category: acc.category,
                    isSystem: true,
                    balance: 0,
                },
            });
        }
    }
}
// -------------------------------------------------------------
// 1. DASHBOARD & OVERVIEW (100% REAL DATA FROM MYSQL)
// -------------------------------------------------------------
exports.accountingRouter.get("/dashboard", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        await ensureSeedAccounts(tenantId);
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate GET /dashboard (chartOfAccount) totals
        const accounts = await prisma_1.prisma.chartOfAccount.findMany({ where: { tenantId } });
        // Calculate Assets, Liabilities, Equity, Revenue, Expense from real account balances
        let totalAssets = 0;
        let totalLiabilities = 0;
        let totalEquity = 0;
        let totalRevenue = 0;
        let totalExpenses = 0;
        for (const acc of accounts) {
            const b = Number(acc.balance || 0);
            if (acc.accountType === "asset")
                totalAssets += b;
            else if (acc.accountType === "liability")
                totalLiabilities += b;
            else if (acc.accountType === "equity")
                totalEquity += b;
            else if (acc.accountType === "revenue")
                totalRevenue += b;
            else if (acc.accountType === "expense")
                totalExpenses += b;
        }
        const netIncome = totalRevenue - totalExpenses;
        // Fetch real recent revenue journal items
        const revenueItems = await prisma_1.prisma.journalItem.findMany({
            where: {
                journalEntry: { tenantId },
                account: { accountType: "revenue" },
            },
            include: {
                journalEntry: true,
                account: true,
            },
            orderBy: { createdAt: "desc" },
            take: 5,
        });
        const recentRevenues = revenueItems.map((item) => ({
            number: item.journalEntry.entryNumber,
            description: item.journalEntry.description || item.account.accountName,
            date: new Date(item.journalEntry.entryDate).toISOString().split("T")[0],
            amount: Number(item.credit || item.debit || 0),
        }));
        // Fetch real recent expense journal items
        const expenseItems = await prisma_1.prisma.journalItem.findMany({
            where: {
                journalEntry: { tenantId },
                account: { accountType: "expense" },
            },
            include: {
                journalEntry: true,
                account: true,
            },
            orderBy: { createdAt: "desc" },
            take: 5,
        });
        const recentExpenses = expenseItems.map((item) => ({
            number: item.journalEntry.entryNumber,
            description: item.journalEntry.description || item.account.accountName,
            date: new Date(item.journalEntry.entryDate).toISOString().split("T")[0],
            amount: Number(item.debit || item.credit || 0),
        }));
        // Real client & vendor counts from contracts / accounts
        const totalClients = await prisma_1.prisma.contract.count({
            where: { tenantId, contractType: "client_nda" },
        });
        const totalVendors = await prisma_1.prisma.contract.count({
            where: { tenantId, contractType: "vendor" },
        });
        return res.json({
            success: true,
            data: {
                totalAssets,
                totalLiabilities,
                totalEquity,
                totalRevenue,
                totalExpenses,
                netIncome,
                totalClients: totalClients || 0,
                totalVendors: totalVendors || 0,
                totalCustomerPayments: totalRevenue,
                totalVendorPayments: totalExpenses,
                recentRevenues,
                recentExpenses,
            },
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || "Failed to load accounting dashboard" });
    }
});
// -------------------------------------------------------------
// 2. CHART OF ACCOUNTS
// -------------------------------------------------------------
exports.accountingRouter.get("/accounts", (0, auth_1.requirePermission)("finance.accounts.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        await ensureSeedAccounts(tenantId);
        const accounts = await prisma_1.prisma.chartOfAccount.findMany({
            where: { tenantId },
            orderBy: { accountCode: "asc" },
            include: {
                _count: { select: { journalItems: true } },
            },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ success: true, data: accounts });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || "Failed to fetch accounts" });
    }
});
exports.accountingRouter.post("/accounts", (0, auth_1.requirePermission)("finance.accounts.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { accountCode, accountName, accountType, category, description, currency, balance, parentAccountId } = req.body;
        if (!accountCode || !accountName || !accountType) {
            return res.status(400).json({ error: "Code, name, and account type are required" });
        }
        const existing = await prisma_1.prisma.chartOfAccount.findFirst({
            where: { tenantId, accountCode },
        });
        if (existing) {
            return res.status(400).json({ error: "Account code already exists" });
        }
        if (parentAccountId) {
            const parent = await prisma_1.prisma.chartOfAccount.findFirst({ where: { id: parentAccountId, tenantId } });
            if (!parent)
                return res.status(400).json({ error: "Parent account must belong to this tenant" });
        }
        const account = await prisma_1.prisma.chartOfAccount.create({
            data: {
                tenantId,
                accountCode,
                accountName,
                accountType,
                category: category || "current_asset",
                currency: currency || "INR",
                description,
                parentAccountId: parentAccountId || null,
                balance: Number(balance || 0),
            },
        });
        return res.status(201).json({ success: true, data: account });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || "Failed to create account" });
    }
});
exports.accountingRouter.put("/accounts/:id", (0, auth_1.requirePermission)("finance.accounts.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const account = await prisma_1.prisma.chartOfAccount.findFirst({ where: { id: req.params.id, tenantId } });
        if (!account)
            return res.status(404).json({ error: "Account not found" });
        const { accountCode, accountName, accountType, category, description, currency, status, parentAccountId } = req.body;
        if (account.isSystem && ((accountCode && accountCode !== account.accountCode) || (accountName && accountName !== account.accountName))) {
            return res.status(400).json({ error: "System account code and name cannot be changed" });
        }
        if (parentAccountId === account.id)
            return res.status(400).json({ error: "An account cannot be its own parent" });
        if (parentAccountId) {
            const parent = await prisma_1.prisma.chartOfAccount.findFirst({ where: { id: parentAccountId, tenantId } });
            if (!parent)
                return res.status(400).json({ error: "Parent account must belong to this tenant" });
            let cursor = parent;
            while (cursor) {
                if (cursor.id === account.id)
                    return res.status(400).json({ error: "Circular account hierarchy is not allowed" });
                cursor = cursor.parentAccountId ? await prisma_1.prisma.chartOfAccount.findFirst({ where: { id: cursor.parentAccountId, tenantId } }) : null;
            }
        }
        if (accountCode && accountCode !== account.accountCode) {
            const duplicate = await prisma_1.prisma.chartOfAccount.findFirst({ where: { tenantId, accountCode } });
            if (duplicate)
                return res.status(400).json({ error: "Account code already exists" });
        }
        const updated = await prisma_1.prisma.chartOfAccount.update({ where: { id: account.id }, data: {
                ...(accountCode ? { accountCode } : {}), ...(accountName ? { accountName } : {}), ...(accountType ? { accountType } : {}),
                ...(category ? { category } : {}), ...(currency ? { currency } : {}), ...(description !== undefined ? { description } : {}),
                ...(status ? { status } : {}), ...(parentAccountId !== undefined ? { parentAccountId: parentAccountId || null } : {}),
            } });
        return res.json({ success: true, data: updated });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || "Failed to update account" });
    }
});
exports.accountingRouter.delete("/accounts/:id", (0, auth_1.requirePermission)("finance.accounts.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const account = await prisma_1.prisma.chartOfAccount.findFirst({ where: { id: req.params.id, tenantId }, include: { _count: { select: { journalItems: true, childAccounts: true } } } });
        if (!account)
            return res.status(404).json({ error: "Account not found" });
        if (account.isSystem)
            return res.status(400).json({ error: "System accounts cannot be deleted" });
        if (account._count.journalItems || account._count.childAccounts)
            return res.status(400).json({ error: "Accounts with journal entries or child accounts cannot be deleted" });
        await prisma_1.prisma.chartOfAccount.delete({ where: { id: account.id } });
        return res.status(204).send();
    }
    catch (error) {
        return res.status(500).json({ error: error.message || "Failed to delete account" });
    }
});
// Fiscal configuration is intentionally explicit: posting remains compatible for
// existing tenants until they create their first fiscal year and monthly periods.
exports.accountingRouter.get("/fiscal-years", (0, auth_1.requirePermission)("finance.accounts.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const data = await prisma_1.prisma.fiscalYear.findMany({ where: { tenantId }, include: { periods: { orderBy: { startDate: "asc" } } }, orderBy: { startDate: "desc" }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) });
        return res.json({ success: true, data });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || "Failed to list fiscal years" });
    }
});
exports.accountingRouter.post("/fiscal-years", (0, auth_1.requirePermission)("finance.accounts.manage"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, startDate, endDate, isCurrent = false } = req.body;
        if (!name || !startDate || !endDate)
            return res.status(400).json({ error: "Name, start date, and end date are required" });
        const start = (0, fiscal_period_service_1.parseAccountingDate)(startDate);
        const end = (0, fiscal_period_service_1.parseAccountingDate)(endDate);
        if (end < start)
            return res.status(400).json({ error: "Fiscal year end date cannot precede start date" });
        const overlap = await prisma_1.prisma.fiscalYear.findFirst({ where: { tenantId, startDate: { lte: end }, endDate: { gte: start } } });
        if (overlap)
            return res.status(400).json({ error: "Fiscal years cannot overlap" });
        const created = await prisma_1.prisma.$transaction(async (tx) => {
            if (isCurrent)
                await tx.fiscalYear.updateMany({ where: { tenantId, isCurrent: true }, data: { isCurrent: false } });
            return tx.fiscalYear.create({ data: { tenantId, name, startDate: start, endDate: end, isCurrent: Boolean(isCurrent) } });
        });
        return res.status(201).json({ success: true, data: created });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || "Failed to create fiscal year" });
    }
});
exports.accountingRouter.post("/fiscal-years/:id/periods", (0, auth_1.requirePermission)("finance.accounts.manage"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const year = await prisma_1.prisma.fiscalYear.findFirst({ where: { id: req.params.id, tenantId } });
        if (!year)
            return res.status(404).json({ error: "Fiscal year not found" });
        if (year.status === "closed")
            return res.status(400).json({ error: "Closed fiscal years cannot be changed" });
        const { name, startDate, endDate } = req.body;
        if (!name || !startDate || !endDate)
            return res.status(400).json({ error: "Name, start date, and end date are required" });
        const start = (0, fiscal_period_service_1.parseAccountingDate)(startDate);
        const end = (0, fiscal_period_service_1.parseAccountingDate)(endDate);
        if (end < start || start < year.startDate || end > year.endDate)
            return res.status(400).json({ error: "Period boundaries must be within the fiscal year" });
        const overlap = await prisma_1.prisma.accountingPeriod.findFirst({ where: { fiscalYearId: year.id, startDate: { lte: end }, endDate: { gte: start } } });
        if (overlap)
            return res.status(400).json({ error: "Accounting periods cannot overlap" });
        const period = await prisma_1.prisma.accountingPeriod.create({ data: { tenantId, fiscalYearId: year.id, name, startDate: start, endDate: end } });
        return res.status(201).json({ success: true, data: period });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || "Failed to create accounting period" });
    }
});
exports.accountingRouter.post("/periods/:id/:action(close|reopen)", (0, auth_1.requirePermission)("finance.accounts.manage"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const period = await prisma_1.prisma.accountingPeriod.findFirst({ where: { id: req.params.id, tenantId }, include: { fiscalYear: true } });
        if (!period)
            return res.status(404).json({ error: "Accounting period not found" });
        const closing = req.params.action === "close";
        if (period.fiscalYear.status === "closed" && !closing)
            return res.status(400).json({ error: "A period in a closed fiscal year cannot be reopened" });
        const data = await prisma_1.prisma.accountingPeriod.update({ where: { id: period.id }, data: closing ? { status: "closed", closedAt: new Date(), closedById: req.user.userId } : { status: "open", closedAt: null, closedById: null } });
        return res.json({ success: true, data });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || "Failed to change accounting period status" });
    }
});
// -------------------------------------------------------------
// 3. DOUBLE-ENTRY JOURNAL ENTRIES
// -------------------------------------------------------------
exports.accountingRouter.get("/journal-entries", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const pagination = (0, pagination_1.parsePaginationParams)(req, "entryDate", 25);
        const { status, referenceType, startDate, endDate } = req.query;
        const where = { tenantId };
        if (status && status !== "all")
            where.status = String(status);
        if (referenceType && referenceType !== "all")
            where.referenceType = String(referenceType);
        if (startDate || endDate) {
            where.entryDate = {};
            if (startDate)
                where.entryDate.gte = new Date(String(startDate));
            if (endDate)
                where.entryDate.lte = new Date(String(endDate));
        }
        if (pagination.search) {
            where.OR = [
                { entryNumber: { contains: pagination.search } },
                { description: { contains: pagination.search } },
                { reference: { contains: pagination.search } },
            ];
        }
        const sortField = ["entryDate", "entryNumber", "totalAmount", "createdAt"].includes(pagination.sortField)
            ? pagination.sortField
            : "entryDate";
        const [total, entries] = await Promise.all([
            prisma_1.prisma.journalEntry.count({ where }),
            prisma_1.prisma.journalEntry.findMany({
                where,
                orderBy: { [sortField]: pagination.sortType },
                include: {
                    items: {
                        include: { account: true },
                    },
                },
                ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
            }),
        ]);
        if (pagination.isPaginated) {
            return res.json((0, pagination_1.formatPaginatedResponse)(entries, total, pagination));
        }
        res.setHeader("X-Total-Count", String(total));
        return res.json({ success: true, data: entries });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || "Failed to fetch journal entries" });
    }
});
exports.accountingRouter.post("/journal-entries", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { entryDate, reference, referenceType, description, items } = req.body;
        if (!description || !Array.isArray(items) || items.length < 2) {
            return res.status(400).json({ error: "At least 2 line items are required for a double entry" });
        }
        let totalDebit = 0;
        let totalCredit = 0;
        for (const item of items) {
            totalDebit += Number(item.debit || 0);
            totalCredit += Number(item.credit || 0);
        }
        if (Math.abs(totalDebit - totalCredit) > 0.01) {
            return res.status(400).json({
                error: `Journal entry must be balanced. Total Debits (₹${totalDebit.toFixed(2)}) must equal Total Credits (₹${totalCredit.toFixed(2)}).`,
            });
        }
        const count = await prisma_1.prisma.journalEntry.count({ where: { tenantId } });
        const entryNumber = `JE-${new Date().getFullYear()}-${String(count + 1).padStart(5, "0")}`;
        const journalEntry = await prisma_1.prisma.$transaction(async (tx) => {
            await (0, fiscal_period_service_1.assertOpenPeriodForPosting)(tx, tenantId, entryDate ? new Date(entryDate) : new Date());
            const entry = await tx.journalEntry.create({
                data: {
                    tenantId,
                    entryNumber,
                    entryDate: entryDate ? new Date(entryDate) : new Date(),
                    reference: reference || null,
                    referenceType: referenceType || "manual",
                    description,
                    totalAmount: totalDebit,
                    status: "posted",
                },
            });
            for (const item of items) {
                const d = Number(item.debit || 0);
                const c = Number(item.credit || 0);
                const type = d > 0 ? "debit" : "credit";
                // Resolve accountId — accept either a direct UUID or an accountCode string
                let resolvedAccountId = item.accountId;
                if (!resolvedAccountId && item.accountCode) {
                    const found = await tx.chartOfAccount.findFirst({
                        where: { tenantId, accountCode: item.accountCode },
                    });
                    if (!found) {
                        throw new Error(`Account with code '${item.accountCode}' not found for tenant ${tenantId}`);
                    }
                    resolvedAccountId = found.id;
                }
                if (!resolvedAccountId) {
                    throw new Error("Each journal item must supply either accountId or accountCode");
                }
                await tx.journalItem.create({
                    data: {
                        journalEntryId: entry.id,
                        accountId: resolvedAccountId,
                        type,
                        debit: d,
                        credit: c,
                        notes: item.notes || null,
                    },
                });
                // Update Account Balance in Database
                const acc = await tx.chartOfAccount.findUnique({ where: { id: resolvedAccountId } });
                if (acc) {
                    let delta = 0;
                    if (acc.accountType === "asset" || acc.accountType === "expense") {
                        delta = d - c;
                    }
                    else {
                        delta = c - d;
                    }
                    await tx.chartOfAccount.update({
                        where: { id: resolvedAccountId },
                        data: { balance: { increment: delta } },
                    });
                }
            }
            return entry;
        });
        return res.status(201).json({ success: true, data: journalEntry });
    }
    catch (error) {
        if (error instanceof fiscal_period_service_1.PeriodPostingError)
            return res.status(400).json({ error: error.message, code: error.code });
        return res.status(500).json({ error: error.message || "Failed to create journal entry" });
    }
});
// POST /api/accounting/journal-entries/:id/void (Contra-Journal Voiding / GAAP & IFRS Compliance)
exports.accountingRouter.post("/journal-entries/:id/void", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { reason } = req.body;
        const original = await prisma_1.prisma.journalEntry.findFirst({
            where: { id, tenantId },
            include: { items: { include: { account: true } } },
        });
        if (!original) {
            return res.status(404).json({ error: "Journal entry not found" });
        }
        if (original.status === "voided") {
            return res.status(400).json({ error: "Journal entry is already voided" });
        }
        if (original.referenceType === "contra_reversal") {
            return res.status(400).json({ error: "Cannot void a contra reversal entry" });
        }
        const year = new Date().getFullYear();
        const count = await prisma_1.prisma.journalEntry.count({ where: { tenantId } });
        const contraNumber = `JE-${year}-REV-${String(count + 1).padStart(4, "0")}`;
        const contraEntry = await prisma_1.prisma.$transaction(async (tx) => {
            await (0, fiscal_period_service_1.assertOpenPeriodForPosting)(tx, tenantId, new Date());
            // Mark original as voided
            await tx.journalEntry.update({
                where: { id: original.id },
                data: { status: "voided" },
            });
            // Create paired Contra-Journal entry with inverted debits & credits
            const contra = await tx.journalEntry.create({
                data: {
                    tenantId,
                    entryNumber: contraNumber,
                    entryDate: new Date(),
                    reference: original.id,
                    referenceType: "contra_reversal",
                    description: `Contra Reversal of ${original.entryNumber}: ${reason || original.description}`,
                    totalAmount: original.totalAmount,
                    status: "posted",
                },
            });
            for (const item of original.items) {
                // Invert: original debit becomes credit, original credit becomes debit
                const newDebit = Number(item.credit || 0);
                const newCredit = Number(item.debit || 0);
                const newType = newDebit > 0 ? "debit" : "credit";
                await tx.journalItem.create({
                    data: {
                        journalEntryId: contra.id,
                        accountId: item.accountId,
                        type: newType,
                        debit: newDebit,
                        credit: newCredit,
                        notes: `Contra reversal for ${original.entryNumber}`,
                    },
                });
                // Reverse account balance symmetrically
                const acc = await tx.chartOfAccount.findUnique({ where: { id: item.accountId } });
                if (acc) {
                    const delta = (acc.accountType === "asset" || acc.accountType === "expense")
                        ? newDebit - newCredit
                        : newCredit - newDebit;
                    await tx.chartOfAccount.update({
                        where: { id: item.accountId },
                        data: { balance: { increment: delta } },
                    });
                }
            }
            return contra;
        });
        return res.status(200).json({
            success: true,
            message: `Journal ${original.entryNumber} voided successfully via Contra Entry ${contraEntry.entryNumber}`,
            data: contraEntry,
        });
    }
    catch (err) {
        if (err instanceof fiscal_period_service_1.PeriodPostingError) {
            return res.status(422).json({ error: err.message, code: "PERIOD_CLOSED" });
        }
        console.error("Contra void error:", err);
        return res.status(500).json({ error: err.message || "Failed to void journal entry" });
    }
});
// POST /api/accounting/transfers - Internal Bank & Cash Transfer
exports.accountingRouter.post("/transfers", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { fromAccount, toAccount, amount, reference, notes } = req.body;
        const transferAmt = parseFloat(amount);
        if (isNaN(transferAmt) || transferAmt <= 0) {
            return res.status(400).json({ error: "Transfer amount must be greater than zero" });
        }
        if (!fromAccount || !toAccount) {
            return res.status(400).json({ error: "Source and destination accounts are required" });
        }
        if (fromAccount === toAccount) {
            return res.status(400).json({ error: "Cannot transfer to the same account" });
        }
        const [sourceAcc, destAcc] = await Promise.all([
            prisma_1.prisma.chartOfAccount.findFirst({
                where: { tenantId, OR: [{ id: fromAccount }, { accountCode: fromAccount }] },
            }),
            prisma_1.prisma.chartOfAccount.findFirst({
                where: { tenantId, OR: [{ id: toAccount }, { accountCode: toAccount }] },
            }),
        ]);
        if (!sourceAcc || !destAcc) {
            return res.status(404).json({ error: "One or both accounts not found" });
        }
        const count = await prisma_1.prisma.journalEntry.count({ where: { tenantId } });
        const entryNumber = `TRF-${new Date().getFullYear()}-${String(count + 1).padStart(5, "0")}`;
        const journalEntry = await prisma_1.prisma.$transaction(async (tx) => {
            await (0, fiscal_period_service_1.assertOpenPeriodForPosting)(tx, tenantId, new Date());
            const entry = await tx.journalEntry.create({
                data: {
                    tenantId,
                    entryNumber,
                    entryDate: new Date(),
                    reference: reference || `TRF-${Date.now().toString().slice(-6)}`,
                    referenceType: "bank_transfer",
                    description: notes || `Internal Transfer from ${sourceAcc.accountName} to ${destAcc.accountName}`,
                    totalAmount: transferAmt,
                    status: "posted",
                },
            });
            // Debit Destination Account
            await tx.journalItem.create({
                data: {
                    journalEntryId: entry.id,
                    accountId: destAcc.id,
                    type: "debit",
                    debit: transferAmt,
                    credit: 0,
                    notes: notes || `Transfer received from ${sourceAcc.accountName}`,
                },
            });
            // Credit Source Account
            await tx.journalItem.create({
                data: {
                    journalEntryId: entry.id,
                    accountId: sourceAcc.id,
                    type: "credit",
                    debit: 0,
                    credit: transferAmt,
                    notes: notes || `Transfer sent to ${destAcc.accountName}`,
                },
            });
            // Update balances
            const destDelta = (destAcc.accountType === "asset" || destAcc.accountType === "expense") ? transferAmt : -transferAmt;
            const srcDelta = (sourceAcc.accountType === "asset" || sourceAcc.accountType === "expense") ? -transferAmt : transferAmt;
            await tx.chartOfAccount.update({
                where: { id: destAcc.id },
                data: { balance: { increment: destDelta } },
            });
            await tx.chartOfAccount.update({
                where: { id: sourceAcc.id },
                data: { balance: { increment: srcDelta } },
            });
            return entry;
        });
        return res.status(201).json({ success: true, data: journalEntry });
    }
    catch (error) {
        console.error("Internal transfer error:", error);
        return res.status(500).json({ error: error.message || "Failed to process internal transfer" });
    }
});
// -------------------------------------------------------------
// 4. FINANCIAL STATEMENTS (BALANCE SHEET, P&L, GENERAL LEDGER)
// -------------------------------------------------------------
exports.accountingRouter.get("/reports/financial-statements", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        await ensureSeedAccounts(tenantId);
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /reports/financial-statements (chartOfAccount) export/statutory accuracy
        const accounts = await prisma_1.prisma.chartOfAccount.findMany({
            where: { tenantId },
            orderBy: { accountCode: "asc" },
        });
        const assets = accounts.filter((a) => a.accountType === "asset");
        const liabilities = accounts.filter((a) => a.accountType === "liability");
        const equity = accounts.filter((a) => a.accountType === "equity");
        const revenue = accounts.filter((a) => a.accountType === "revenue");
        const expenses = accounts.filter((a) => a.accountType === "expense");
        const totalAssets = assets.reduce((sum, a) => sum + Number(a.balance), 0);
        const totalLiabilities = liabilities.reduce((sum, a) => sum + Number(a.balance), 0);
        const totalEquity = equity.reduce((sum, a) => sum + Number(a.balance), 0);
        const totalRevenue = revenue.reduce((sum, a) => sum + Number(a.balance), 0);
        const totalExpenses = expenses.reduce((sum, a) => sum + Number(a.balance), 0);
        const netProfit = totalRevenue - totalExpenses;
        const balancedTotalLiabEquity = totalLiabilities + totalEquity + netProfit;
        return res.json({
            success: true,
            data: {
                balanceSheet: {
                    assets,
                    liabilities,
                    equity,
                    totalAssets,
                    totalLiabilities,
                    totalEquity,
                    netProfit,
                    balancedTotalLiabEquity,
                    isBalanced: Math.abs(totalAssets - balancedTotalLiabEquity) < 0.01,
                },
                profitAndLoss: {
                    revenue,
                    expenses,
                    totalRevenue,
                    totalExpenses,
                    netProfit,
                    profitMarginPct: totalRevenue > 0 ? ((netProfit / totalRevenue) * 100).toFixed(1) : "0",
                },
            },
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || "Failed to generate financial statements" });
    }
});
// -------------------------------------------------------------
// 5. AGING & TAX REPORTS (REAL QUERIES)
// -------------------------------------------------------------
exports.accountingRouter.get("/reports/aging", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const now = new Date();
        // 1. Calculate Accounts Receivable Invoice Aging
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /reports/aging (sale) export/statutory accuracy
        const sales = await prisma_1.prisma.sale.findMany({
            where: {
                tenantId,
                paymentStatus: { in: ["unpaid", "partial"] },
            },
            include: {
                customer: { select: { id: true, name: true } },
            },
            orderBy: { date: "asc" },
        });
        const customerAgingMap = new Map();
        for (const s of sales) {
            const remaining = Math.max(0, Number(s.total) - Number(s.paidAmount));
            if (remaining <= 0)
                continue;
            const custId = s.customerId || "walk-in";
            const custName = s.customer?.name || s.customerName || "Walk-in Customer";
            if (!customerAgingMap.has(custId)) {
                customerAgingMap.set(custId, {
                    customer: custName,
                    customerId: custId,
                    current: 0,
                    days30: 0,
                    days60: 0,
                    days90: 0,
                    days90Plus: 0,
                    total: 0,
                });
            }
            const entry = customerAgingMap.get(custId);
            const refDate = s.dueDate || s.date;
            const diffMs = now.getTime() - new Date(refDate).getTime();
            const overdueDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
            if (overdueDays <= 0) {
                entry.current += remaining;
            }
            else if (overdueDays <= 30) {
                entry.days30 += remaining;
            }
            else if (overdueDays <= 60) {
                entry.days60 += remaining;
            }
            else if (overdueDays <= 90) {
                entry.days90 += remaining;
            }
            else {
                entry.days90Plus += remaining;
            }
            entry.total += remaining;
        }
        const invoiceAging = Array.from(customerAgingMap.values()).map((row) => ({
            ...row,
            current: Math.round(row.current * 100) / 100,
            days30: Math.round(row.days30 * 100) / 100,
            days60: Math.round(row.days60 * 100) / 100,
            days90: Math.round(row.days90 * 100) / 100,
            days90Plus: Math.round(row.days90Plus * 100) / 100,
            total: Math.round(row.total * 100) / 100,
        }));
        // 2. Calculate Accounts Payable Vendor Bill Aging
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /reports/aging (purchase) export/statutory accuracy
        const purchases = await prisma_1.prisma.purchase.findMany({
            where: {
                tenantId,
                paymentStatus: { in: ["unpaid", "partial"] },
                status: { not: "cancelled" },
            },
            include: {
                supplier: { select: { id: true, name: true } },
            },
            orderBy: { date: "asc" },
        });
        const supplierAgingMap = new Map();
        for (const p of purchases) {
            const remaining = Math.max(0, Number(p.total) - Number(p.paidAmount));
            if (remaining <= 0)
                continue;
            const suppId = p.supplierId || "general-vendor";
            const suppName = p.supplier?.name || "General Supplier";
            if (!supplierAgingMap.has(suppId)) {
                supplierAgingMap.set(suppId, {
                    supplier: suppName,
                    supplierId: suppId,
                    current: 0,
                    days30: 0,
                    days60: 0,
                    days90: 0,
                    days90Plus: 0,
                    total: 0,
                });
            }
            const entry = supplierAgingMap.get(suppId);
            const refDate = p.date;
            const diffMs = now.getTime() - new Date(refDate).getTime();
            const overdueDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
            if (overdueDays <= 0) {
                entry.current += remaining;
            }
            else if (overdueDays <= 30) {
                entry.days30 += remaining;
            }
            else if (overdueDays <= 60) {
                entry.days60 += remaining;
            }
            else if (overdueDays <= 90) {
                entry.days90 += remaining;
            }
            else {
                entry.days90Plus += remaining;
            }
            entry.total += remaining;
        }
        const billAging = Array.from(supplierAgingMap.values()).map((row) => ({
            ...row,
            current: Math.round(row.current * 100) / 100,
            days30: Math.round(row.days30 * 100) / 100,
            days60: Math.round(row.days60 * 100) / 100,
            days90: Math.round(row.days90 * 100) / 100,
            days90Plus: Math.round(row.days90Plus * 100) / 100,
            total: Math.round(row.total * 100) / 100,
        }));
        // 3. Real GST Tax Reconciliation
        const [gstPayableAccount, gstInputAccount] = await Promise.all([
            prisma_1.prisma.chartOfAccount.findFirst({ where: { tenantId, accountCode: "2020" } }),
            prisma_1.prisma.chartOfAccount.findFirst({ where: { tenantId, accountCode: "1040" } }),
        ]);
        const salesGstCollected = Number(gstPayableAccount?.balance || 0);
        const purchaseGstPaid = Number(gstInputAccount?.balance || 0);
        const netGstPayable = salesGstCollected - purchaseGstPaid;
        return res.json({
            success: true,
            data: {
                invoiceAging,
                billAging,
                taxSummary: {
                    salesGstCollected: Math.max(0, salesGstCollected),
                    purchaseGstPaid: Math.max(0, purchaseGstPaid),
                    netGstPayable,
                },
            },
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || "Failed to calculate aging reports" });
    }
});
// -------------------------------------------------------------
// 6. TRIAL BALANCE REPORT
// -------------------------------------------------------------
exports.accountingRouter.get("/reports/trial-balance", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        await ensureSeedAccounts(tenantId);
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /reports/trial-balance (chartOfAccount) export/statutory accuracy
        const accounts = await prisma_1.prisma.chartOfAccount.findMany({
            where: { tenantId },
            orderBy: { accountCode: "asc" },
        });
        let totalDebits = 0;
        let totalCredits = 0;
        const trialBalanceRows = accounts.map((acc) => {
            const bal = Number(acc.balance || 0);
            let debit = 0;
            let credit = 0;
            // Normal balance: Assets & Expenses are Debits; Liabilities, Equity, Revenue are Credits
            if (acc.accountType === "asset" || acc.accountType === "expense") {
                if (bal >= 0)
                    debit = bal;
                else
                    credit = Math.abs(bal);
            }
            else {
                if (bal >= 0)
                    credit = bal;
                else
                    debit = Math.abs(bal);
            }
            totalDebits += debit;
            totalCredits += credit;
            return {
                id: acc.id,
                accountCode: acc.accountCode,
                accountName: acc.accountName,
                accountType: acc.accountType,
                category: acc.category,
                debit,
                credit,
            };
        });
        const difference = Math.abs(totalDebits - totalCredits);
        const isBalanced = difference < 0.01;
        return res.json({
            success: true,
            data: {
                asOfDate: new Date().toISOString().split("T")[0],
                totalDebits,
                totalCredits,
                difference,
                isBalanced,
                accounts: trialBalanceRows,
            },
        });
    }
    catch (error) {
        console.error("Trial Balance error:", error);
        return res.status(500).json({ error: error.message || "Failed to generate trial balance" });
    }
});
// -------------------------------------------------------------
// 6.1 COMPARATIVE PROFIT & LOSS (CURRENT VS PREVIOUS PERIOD)
// -------------------------------------------------------------
exports.accountingRouter.get("/reports/comparative-pnl", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        await ensureSeedAccounts(tenantId);
        const now = new Date();
        const defaultCurrentStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const defaultCurrentEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        const defaultPrevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const defaultPrevEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
        const curStart = req.query.currentStart ? new Date(String(req.query.currentStart)) : defaultCurrentStart;
        const curEnd = req.query.currentEnd ? new Date(String(req.query.currentEnd)) : defaultCurrentEnd;
        const prevStart = req.query.previousStart ? new Date(String(req.query.previousStart)) : defaultPrevStart;
        const prevEnd = req.query.previousEnd ? new Date(String(req.query.previousEnd)) : defaultPrevEnd;
        const [currentItems, prevItems] = await Promise.all([
            // @bounded-exception: export-report-statutory — Complete dataset required for GET /reports/comparative-pnl (journalItem) export/statutory accuracy
            prisma_1.prisma.journalItem.findMany({
                where: {
                    journalEntry: {
                        tenantId,
                        status: "posted",
                        entryDate: { gte: curStart, lte: curEnd },
                    },
                    account: {
                        accountType: { in: ["revenue", "expense"] },
                    },
                },
                include: { account: true },
            }),
            // @bounded-exception: export-report-statutory — Complete dataset required for GET /reports/comparative-pnl (journalItem) export/statutory accuracy
            prisma_1.prisma.journalItem.findMany({
                where: {
                    journalEntry: {
                        tenantId,
                        status: "posted",
                        entryDate: { gte: prevStart, lte: prevEnd },
                    },
                    account: {
                        accountType: { in: ["revenue", "expense"] },
                    },
                },
                include: { account: true },
            }),
        ]);
        let currentRevenue = 0;
        let currentExpense = 0;
        let prevRevenue = 0;
        let prevExpense = 0;
        for (const item of currentItems) {
            const d = Number(item.debit || 0);
            const c = Number(item.credit || 0);
            if (item.account.accountType === "revenue") {
                currentRevenue += (c - d);
            }
            else {
                currentExpense += (d - c);
            }
        }
        for (const item of prevItems) {
            const d = Number(item.debit || 0);
            const c = Number(item.credit || 0);
            if (item.account.accountType === "revenue") {
                prevRevenue += (c - d);
            }
            else {
                prevExpense += (d - c);
            }
        }
        const currentNetIncome = currentRevenue - currentExpense;
        const prevNetIncome = prevRevenue - prevExpense;
        const revenueVariance = currentRevenue - prevRevenue;
        const revenueVariancePct = prevRevenue !== 0 ? Math.round((revenueVariance / Math.abs(prevRevenue)) * 1000) / 10 : 0;
        const expenseVariance = currentExpense - prevExpense;
        const expenseVariancePct = prevExpense !== 0 ? Math.round((expenseVariance / Math.abs(prevExpense)) * 1000) / 10 : 0;
        const netIncomeVariance = currentNetIncome - prevNetIncome;
        const netIncomeVariancePct = prevNetIncome !== 0 ? Math.round((netIncomeVariance / Math.abs(prevNetIncome)) * 1000) / 10 : 0;
        return res.json({
            success: true,
            data: {
                periods: {
                    current: { start: curStart.toISOString(), end: curEnd.toISOString() },
                    previous: { start: prevStart.toISOString(), end: prevEnd.toISOString() },
                },
                revenue: {
                    current: currentRevenue,
                    previous: prevRevenue,
                    variance: revenueVariance,
                    variancePct: revenueVariancePct,
                },
                expense: {
                    current: currentExpense,
                    previous: prevExpense,
                    variance: expenseVariance,
                    variancePct: expenseVariancePct,
                },
                netIncome: {
                    current: currentNetIncome,
                    previous: prevNetIncome,
                    variance: netIncomeVariance,
                    variancePct: netIncomeVariancePct,
                },
            },
        });
    }
    catch (error) {
        console.error("Comparative P&L error:", error);
        return res.status(500).json({ error: error.message || "Failed to generate comparative P&L" });
    }
});
// -------------------------------------------------------------
// 7. GENERAL LEDGER ACCOUNT REGISTER
// -------------------------------------------------------------
exports.accountingRouter.get("/reports/ledger/:accountId", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { accountId } = req.params;
        const account = await prisma_1.prisma.chartOfAccount.findFirst({
            where: {
                tenantId,
                OR: [{ id: accountId }, { accountCode: accountId }],
            },
        });
        if (!account) {
            return res.status(404).json({ error: "Chart of account not found" });
        }
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /reports/ledger/:accountId (journalItem) export/statutory accuracy
        const journalItems = await prisma_1.prisma.journalItem.findMany({
            where: {
                accountId: account.id,
                journalEntry: { tenantId },
            },
            include: {
                journalEntry: {
                    include: {
                        items: {
                            include: { account: true },
                        },
                    },
                },
            },
            orderBy: { journalEntry: { entryDate: "asc" } },
        });
        let runningBalance = 0;
        let totalDebit = 0;
        let totalCredit = 0;
        const transactions = journalItems.map((item) => {
            const d = Number(item.debit || 0);
            const c = Number(item.credit || 0);
            totalDebit += d;
            totalCredit += c;
            if (account.accountType === "asset" || account.accountType === "expense") {
                runningBalance += (d - c);
            }
            else {
                runningBalance += (c - d);
            }
            // Identify counter-accounts
            const counterAccounts = item.journalEntry.items
                .filter((i) => i.accountId !== account.id)
                .map((i) => i.account.accountName)
                .join(", ") || "General Ledger";
            return {
                id: item.id,
                journalEntryId: item.journalEntryId,
                entryNumber: item.journalEntry.entryNumber,
                entryDate: item.journalEntry.entryDate.toISOString().split("T")[0],
                reference: item.journalEntry.reference,
                referenceType: item.journalEntry.referenceType,
                description: item.journalEntry.description || item.notes || account.accountName,
                counterAccount: counterAccounts,
                debit: d,
                credit: c,
                runningBalance,
            };
        });
        return res.json({
            success: true,
            data: {
                account: {
                    id: account.id,
                    accountCode: account.accountCode,
                    accountName: account.accountName,
                    accountType: account.accountType,
                    category: account.category,
                    currentBalance: Number(account.balance),
                },
                summary: {
                    totalDebit,
                    totalCredit,
                    closingBalance: runningBalance,
                    transactionCount: transactions.length,
                },
                transactions,
            },
        });
    }
    catch (error) {
        console.error("Ledger Statement error:", error);
        return res.status(500).json({ error: error.message || "Failed to load account ledger" });
    }
});
// -------------------------------------------------------------
// 8. INVENTORY VALUATION REPORT (WAC / FIFO RECONCILIATION)
// -------------------------------------------------------------
exports.accountingRouter.get("/reports/inventory-valuation", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        // 1. Fetch products with warehouses and purchase history
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /reports/inventory-valuation (product) export/statutory accuracy
        const products = await prisma_1.prisma.product.findMany({
            where: { tenantId, isActive: true },
            include: {
                category: true,
                unit: true,
                warehouseStocks: {
                    include: { warehouse: true },
                },
                purchaseDetails: {
                    select: { cost: true, quantity: true },
                    orderBy: { createdAt: "desc" },
                    take: 20,
                },
            },
            orderBy: { name: "asc" },
        });
        // 2. Fetch GL Account #1040 (Merchandise Inventory)
        const inventoryGlAccount = await prisma_1.prisma.chartOfAccount.findFirst({
            where: { tenantId, accountCode: "1040" },
        });
        let totalStockUnits = 0;
        let totalAssetValuation = 0;
        let totalSalesValuation = 0;
        const valuationRows = products.map((prod) => {
            // Total On-hand Stock across all warehouses
            const onHandQty = prod.warehouseStocks.reduce((sum, ws) => sum + Number(ws.quantity), 0);
            totalStockUnits += onHandQty;
            // Weighted Average Purchase Cost (WAC) from actual PurchaseDetail records
            let weightedCost = Number(prod.purchasePrice || 0);
            if (prod.purchaseDetails && prod.purchaseDetails.length > 0) {
                const totalCostSum = prod.purchaseDetails.reduce((sum, pd) => sum + (Number(pd.cost) * Number(pd.quantity)), 0);
                const totalQtySum = prod.purchaseDetails.reduce((sum, pd) => sum + Number(pd.quantity), 0);
                if (totalQtySum > 0) {
                    weightedCost = totalCostSum / totalQtySum;
                }
            }
            const salePrice = Number(prod.salePrice || 0);
            const itemAssetValue = onHandQty * weightedCost;
            const itemSalesValue = onHandQty * salePrice;
            totalAssetValuation += itemAssetValue;
            totalSalesValuation += itemSalesValue;
            const isLowStock = onHandQty <= prod.lowStockThreshold;
            // Warehouse stock allocation breakdown
            const warehouseBreakdown = prod.warehouseStocks.map((ws) => ({
                warehouseId: ws.warehouseId,
                warehouseName: ws.warehouse.name,
                quantity: Number(ws.quantity),
                assetValue: Number(ws.quantity) * weightedCost,
            }));
            return {
                id: prod.id,
                sku: prod.sku,
                name: prod.name,
                category: prod.category?.name || "General",
                unit: prod.unit?.name || "Pcs",
                onHandQuantity: onHandQty,
                weightedAverageCost: weightedCost,
                salePrice,
                assetValuation: itemAssetValue,
                salesValuation: itemSalesValue,
                potentialMargin: itemSalesValue > 0 ? ((itemSalesValue - itemAssetValue) / itemSalesValue) * 100 : 0,
                isLowStock,
                lowStockThreshold: prod.lowStockThreshold,
                warehouseBreakdown,
            };
        });
        const glInventoryBalance = Number(inventoryGlAccount?.balance || 0);
        const discrepancy = totalAssetValuation - glInventoryBalance;
        const isReconciled = Math.abs(discrepancy) < 1.0;
        return res.json({
            success: true,
            data: {
                asOfDate: new Date().toISOString().split("T")[0],
                valuationMethod: "Weighted Average Cost (WAC)",
                totalStockUnits,
                totalAssetValuation,
                totalSalesValuation,
                unrealizedGrossProfit: Math.max(0, totalSalesValuation - totalAssetValuation),
                glInventoryAccount: {
                    accountCode: inventoryGlAccount?.accountCode || "1040",
                    accountName: inventoryGlAccount?.accountName || "Merchandise Inventory",
                    balance: glInventoryBalance,
                },
                discrepancy,
                isReconciled,
                products: valuationRows,
            },
        });
    }
    catch (error) {
        console.error("Inventory Valuation error:", error);
        return res.status(500).json({ error: error.message || "Failed to generate inventory valuation" });
    }
});
// -------------------------------------------------------------
// GENERAL LEDGER CONNECTORS: QUICKBOOKS & XERO
// -------------------------------------------------------------
// GET /api/accounting/export/quickbooks - Export Sales Journal to QuickBooks Online format
exports.accountingRouter.get("/export/quickbooks", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const sales = await prisma_1.prisma.sale.findMany({
            where: { tenantId },
            include: { customer: true, details: { include: { product: true } } },
            orderBy: { createdAt: "desc" },
            take: 100,
        });
        const qboJournalEntries = sales.map((sale) => ({
            DocNumber: sale.invoiceNo,
            TxnDate: sale.createdAt.toISOString().split("T")[0],
            PrivateNote: `Stocky POS Sale ${sale.invoiceNo} - Customer: ${sale.customer?.name || "Walk-in"}`,
            Line: [
                {
                    Description: "Cash / Payment Receipt",
                    Amount: Number(sale.total),
                    DetailType: "JournalEntryLineDetail",
                    JournalEntryLineDetail: {
                        PostingType: "Debit",
                        AccountRef: { value: "1020", name: "Primary Operating Bank Account" },
                    },
                },
                {
                    Description: "Product Sales Income",
                    Amount: Number(sale.subtotal),
                    DetailType: "JournalEntryLineDetail",
                    JournalEntryLineDetail: {
                        PostingType: "Credit",
                        AccountRef: { value: "4010", name: "Product Sales Revenue" },
                    },
                },
                {
                    Description: "Sales Tax / GST Liability",
                    Amount: Number(sale.totalTax),
                    DetailType: "JournalEntryLineDetail",
                    JournalEntryLineDetail: {
                        PostingType: "Credit",
                        AccountRef: { value: "2020", name: "GST / Sales Tax Payable" },
                    },
                },
            ],
        }));
        return res.json({
            success: true,
            provider: "QuickBooks Online",
            version: "v3 Accounting API",
            recordsCount: qboJournalEntries.length,
            data: qboJournalEntries,
        });
    }
    catch (err) {
        return res.status(500).json({ error: "QuickBooks export failed: " + err.message });
    }
});
// GET /api/accounting/export/xero - Export Sales to Xero ACCREC Invoices format
exports.accountingRouter.get("/export/xero", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const sales = await prisma_1.prisma.sale.findMany({
            where: { tenantId },
            include: { customer: true, details: { include: { product: true } } },
            orderBy: { createdAt: "desc" },
            take: 100,
        });
        const xeroInvoices = sales.map((sale) => ({
            Type: "ACCREC",
            Contact: { Name: sale.customer?.name || "Cash Customer" },
            InvoiceNumber: sale.invoiceNo,
            Date: sale.createdAt.toISOString().split("T")[0],
            DueDate: sale.createdAt.toISOString().split("T")[0],
            Status: "AUTHORISED",
            LineAmountTypes: "Exclusive",
            LineItems: sale.details.map((d) => ({
                Description: d.product?.name || "Product Item",
                Quantity: d.quantity,
                UnitAmount: Number(d.price),
                AccountCode: "4010",
                TaxType: "OUTPUT",
                TaxAmount: Number(d.taxAmount),
            })),
            Total: Number(sale.total),
        }));
        return res.json({
            success: true,
            provider: "Xero Accounting",
            type: "ACCREC Sales Invoices",
            recordsCount: xeroInvoices.length,
            data: xeroInvoices,
        });
    }
    catch (err) {
        return res.status(500).json({ error: "Xero export failed: " + err.message });
    }
});
// -------------------------------------------------------------
// 5. TALLY PRIME LEDGER & XML/CSV IMPORTER
// -------------------------------------------------------------
/**
 * POST /api/accounting/tally/preview
 * Parse uploaded Tally XML or CSV file and return structured preview rows
 */
exports.accountingRouter.post("/tally/preview", auth_1.requireAuth, (0, entitlements_1.requireEntitlement)("tally-importer"), async (req, res) => {
    try {
        const { fileContent, fileName = "tally_export.xml" } = req.body;
        if (!fileContent || typeof fileContent !== "string") {
            return res.status(400).json({ error: "fileContent is required as string" });
        }
        const rows = [];
        const isXml = fileName.endsWith(".xml") || fileContent.trim().startsWith("<");
        if (isXml) {
            // Parse Tally XML Vouchers & Ledgers
            const voucherMatches = fileContent.match(/<VOUCHER[\s\S]*?<\/VOUCHER>/gi) || [];
            if (voucherMatches.length > 0) {
                for (const vStr of voucherMatches) {
                    const dateMatch = vStr.match(/<DATE>([\s\S]*?)<\/DATE>/i);
                    const typeMatch = vStr.match(/<VOUCHERTYPENAME>([\s\S]*?)<\/VOUCHERTYPENAME>/i);
                    const partyMatch = vStr.match(/<PARTYLEDGERNAME>([\s\S]*?)<\/PARTYLEDGERNAME>/i);
                    const narrationMatch = vStr.match(/<NARRATION>([\s\S]*?)<\/NARRATION>/i);
                    const ledgerEntries = vStr.match(/<ALLLEDGERENTRIES\.LIST[\s\S]*?<\/ALLLEDGERENTRIES\.LIST>/gi) || [];
                    let debitAmt = "";
                    let creditAmt = "";
                    let ledgerName = partyMatch ? partyMatch[1].trim() : "General Ledger";
                    for (const entry of ledgerEntries) {
                        const lName = entry.match(/<LEDGERNAME>([\s\S]*?)<\/LEDGERNAME>/i);
                        const amtMatch = entry.match(/<AMOUNT>([\s\S]*?)<\/AMOUNT>/i);
                        if (lName)
                            ledgerName = lName[1].trim();
                        if (amtMatch) {
                            const num = parseFloat(amtMatch[1].trim());
                            if (!isNaN(num)) {
                                if (num < 0)
                                    creditAmt = String(Math.abs(num));
                                else
                                    debitAmt = String(num);
                            }
                        }
                    }
                    rows.push({
                        ledger: ledgerName,
                        date: dateMatch ? dateMatch[1].trim() : new Date().toISOString().split("T")[0],
                        type: typeMatch ? typeMatch[1].trim() : "Journal",
                        debit: debitAmt,
                        credit: creditAmt,
                        narration: narrationMatch ? narrationMatch[1].trim() : `Imported from Tally: ${ledgerName}`,
                    });
                }
            }
            else {
                // Parse <LEDGER> tags
                const ledgerMatches = fileContent.match(/<LEDGER[\s\S]*?<\/LEDGER>/gi) || [];
                for (const lStr of ledgerMatches) {
                    const nameMatch = lStr.match(/NAME="([^"]+)"/i) || lStr.match(/<NAME>([\s\S]*?)<\/NAME>/i);
                    const parentMatch = lStr.match(/<PARENT>([\s\S]*?)<\/PARENT>/i);
                    const openingMatch = lStr.match(/<OPENINGBALANCE>([\s\S]*?)<\/OPENINGBALANCE>/i);
                    const lName = nameMatch ? nameMatch[1].trim() : "Tally Ledger";
                    const opBal = openingMatch ? parseFloat(openingMatch[1].trim()) : 0;
                    rows.push({
                        ledger: lName,
                        date: new Date().toISOString().split("T")[0],
                        type: parentMatch ? parentMatch[1].trim() : "Opening Balance",
                        debit: opBal > 0 ? String(opBal) : "",
                        credit: opBal < 0 ? String(Math.abs(opBal)) : "",
                        narration: `Tally Master Ledger (${parentMatch ? parentMatch[1].trim() : "General"})`,
                    });
                }
            }
        }
        else {
            // Parse CSV format
            const lines = fileContent.split(/\r?\n/).filter((l) => l.trim().length > 0);
            if (lines.length > 1) {
                const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/["']/g, ""));
                for (let i = 1; i < lines.length; i++) {
                    const cols = lines[i].split(",").map((c) => c.trim().replace(/^["']|["']$/g, ""));
                    if (cols.length < 2)
                        continue;
                    const ledger = cols[0] || `Account ${i}`;
                    const date = cols[1] || new Date().toISOString().split("T")[0];
                    const type = cols[2] || "Journal";
                    const debit = cols[3] || "";
                    const credit = cols[4] || "";
                    const narration = cols[5] || cols[cols.length - 1] || "CSV imported transaction";
                    rows.push({ ledger, date, type, debit, credit, narration });
                }
            }
        }
        // Validate rows parsed from file
        if (rows.length === 0) {
            return res.status(400).json({
                error: "No valid Tally voucher or ledger transactions found in uploaded file. Please provide valid XML or CSV data.",
            });
        }
        return res.json({
            success: true,
            fileName,
            totalRows: rows.length,
            rows,
            preview: rows.slice(0, 10),
        });
    }
    catch (err) {
        console.error("POST /api/accounting/tally/preview error:", err);
        return res.status(500).json({ error: err.message || "Failed to parse Tally file" });
    }
});
/**
 * POST /api/accounting/tally/import
 * Commit parsed Tally transactions into real MySQL ChartOfAccount & JournalEntry records
 */
exports.accountingRouter.post("/tally/import", auth_1.requireAuth, (0, entitlements_1.requireEntitlement)("tally-importer"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { fileName = "tally_import.xml", rows = [], fieldMap = {} } = req.body;
        if (!Array.isArray(rows) || rows.length === 0) {
            return res.status(400).json({ error: "No rows provided for import" });
        }
        await ensureSeedAccounts(tenantId);
        // Primary operating bank for balancing offset
        const bankAccount = await prisma_1.prisma.chartOfAccount.findFirst({
            where: { tenantId, accountCode: "1020" },
        }) || await prisma_1.prisma.chartOfAccount.findFirst({ where: { tenantId } });
        let importedCount = 0;
        let createdAccountsCount = 0;
        let skippedDuplicatesCount = 0;
        const accountCache = new Map();
        for (const row of rows) {
            const ledgerName = (row.ledger || row.Account || "General Ledger").trim();
            const debitNum = parseFloat(row.debit || 0) || 0;
            const creditNum = parseFloat(row.credit || 0) || 0;
            const txnAmount = Math.max(debitNum, creditNum);
            if (txnAmount <= 0)
                continue;
            // Deterministic reference for idempotency and duplicate prevention
            const cleanDate = row.date || new Date().toISOString().split("T")[0];
            const deterministicRef = row.voucherNumber
                ? `TL-VCH-${row.voucherNumber}`
                : `TL-IMP-${cleanDate}-${ledgerName.replace(/[^a-zA-Z0-9]/g, "")}-${txnAmount}`;
            const existingJe = await prisma_1.prisma.journalEntry.findFirst({
                where: { tenantId, reference: deterministicRef },
            });
            if (existingJe) {
                skippedDuplicatesCount++;
                continue;
            }
            // 1. Find or create Chart of Account
            let account = accountCache.get(ledgerName);
            if (!account) {
                account = await prisma_1.prisma.chartOfAccount.findFirst({
                    where: { tenantId, accountName: ledgerName },
                });
                if (!account) {
                    const countAcc = await prisma_1.prisma.chartOfAccount.count({ where: { tenantId } });
                    const code = `TL-${String(1000 + countAcc)}`;
                    const isExpense = /expense|rent|salary|utility|tax/i.test(ledgerName);
                    const isRevenue = /sale|income|revenue/i.test(ledgerName);
                    const isLiability = /payable|creditor|duty|tax/i.test(ledgerName);
                    account = await prisma_1.prisma.chartOfAccount.create({
                        data: {
                            tenantId,
                            accountCode: code,
                            accountName: ledgerName,
                            accountType: isExpense ? "expense" : isRevenue ? "revenue" : isLiability ? "liability" : "asset",
                            category: isExpense ? "indirect_expense" : isRevenue ? "direct_income" : "current_asset",
                            isSystem: false,
                            balance: 0,
                        },
                    });
                    createdAccountsCount++;
                }
                accountCache.set(ledgerName, account);
            }
            // 2. Create balanced double-entry Journal Entry in MySQL
            const countJE = await prisma_1.prisma.journalEntry.count({ where: { tenantId } });
            const entryNumber = `TL-JE-${new Date().getFullYear()}-${String(countJE + 1).padStart(5, "0")}`;
            const entryDate = row.date ? new Date(row.date) : new Date();
            await prisma_1.prisma.$transaction(async (tx) => {
                await (0, fiscal_period_service_1.assertOpenPeriodForPosting)(tx, tenantId, isNaN(entryDate.getTime()) ? new Date() : entryDate);
                const je = await tx.journalEntry.create({
                    data: {
                        tenantId,
                        entryNumber,
                        entryDate: isNaN(entryDate.getTime()) ? new Date() : entryDate,
                        reference: deterministicRef,
                        referenceType: "tally_import",
                        description: row.narration || `Imported Tally voucher (${row.type || "Journal"}): ${ledgerName}`,
                        totalAmount: txnAmount,
                        status: "posted",
                    },
                });
                if (debitNum > 0) {
                    // Debit target account, credit bank
                    await tx.journalItem.create({
                        data: {
                            journalEntryId: je.id,
                            accountId: account.id,
                            type: "debit",
                            debit: debitNum,
                            credit: 0,
                            notes: row.narration || `Tally Debit: ${ledgerName}`,
                        },
                    });
                    if (bankAccount) {
                        await tx.journalItem.create({
                            data: {
                                journalEntryId: je.id,
                                accountId: bankAccount.id,
                                type: "credit",
                                debit: 0,
                                credit: debitNum,
                                notes: `Tally Offset: ${ledgerName}`,
                            },
                        });
                        await tx.chartOfAccount.update({
                            where: { id: bankAccount.id },
                            data: { balance: { decrement: debitNum } },
                        });
                    }
                    await tx.chartOfAccount.update({
                        where: { id: account.id },
                        data: { balance: { increment: debitNum } },
                    });
                }
                else {
                    // Credit target account, debit bank
                    await tx.journalItem.create({
                        data: {
                            journalEntryId: je.id,
                            accountId: account.id,
                            type: "credit",
                            debit: 0,
                            credit: creditNum,
                            notes: row.narration || `Tally Credit: ${ledgerName}`,
                        },
                    });
                    if (bankAccount) {
                        await tx.journalItem.create({
                            data: {
                                journalEntryId: je.id,
                                accountId: bankAccount.id,
                                type: "debit",
                                debit: creditNum,
                                credit: 0,
                                notes: `Tally Offset: ${ledgerName}`,
                            },
                        });
                        await tx.chartOfAccount.update({
                            where: { id: bankAccount.id },
                            data: { balance: { increment: creditNum } },
                        });
                    }
                    await tx.chartOfAccount.update({
                        where: { id: account.id },
                        data: { balance: { increment: creditNum } },
                    });
                }
            });
            importedCount++;
        }
        return res.status(201).json({
            success: true,
            fileName,
            totalRows: rows.length,
            importedRows: importedCount,
            createdAccounts: createdAccountsCount,
            errors: rows.length - importedCount,
            message: `Successfully ingested ${importedCount} Tally transactions and created ${createdAccountsCount} new ledger accounts in MySQL!`,
        });
    }
    catch (err) {
        console.error("POST /api/accounting/tally/import error:", err);
        return res.status(500).json({ error: err.message || "Failed to commit Tally import" });
    }
});
// -------------------------------------------------------------
// 6. AUTOMATED BANK STATEMENT OCR & RECONCILIATION ENGINE
// -------------------------------------------------------------
/**
 * POST /api/accounting/reconcile
 * Matches incoming bank feed/statement entries against ledger JournalItems.
 */
exports.accountingRouter.post("/reconcile", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { accountId, transactions = [], autoPostUnmatched = false, suspenseAccountId, } = req.body;
        // Validate account
        let targetAccount = null;
        if (accountId) {
            targetAccount = await prisma_1.prisma.chartOfAccount.findFirst({
                where: { id: accountId, tenantId },
            });
        }
        if (!targetAccount) {
            // Default to Primary Operating Bank Account (code 1020)
            targetAccount = await prisma_1.prisma.chartOfAccount.findFirst({
                where: { tenantId, accountCode: "1020" },
            });
            if (!targetAccount) {
                targetAccount = await prisma_1.prisma.chartOfAccount.findFirst({
                    where: { tenantId, accountType: "asset" },
                });
            }
        }
        if (!targetAccount) {
            return res.status(400).json({ error: "No valid bank or cash asset account found for reconciliation." });
        }
        // Fetch existing posted journal items for this account
        const existingItems = await prisma_1.prisma.journalItem.findMany({
            where: {
                accountId: targetAccount.id,
                journalEntry: { tenantId, status: "posted" },
            },
            include: {
                journalEntry: {
                    select: { id: true, entryNumber: true, entryDate: true, reference: true, description: true },
                },
            },
            take: 500,
            orderBy: { createdAt: "desc" },
        });
        const reconciledLines = [];
        let matchedCount = 0;
        let potentialMatchCount = 0;
        let unmatchedCount = 0;
        let totalDeposits = 0;
        let totalWithdrawals = 0;
        for (let i = 0; i < transactions.length; i++) {
            const tx = transactions[i];
            const amount = Math.abs(Number(tx.amount || 0));
            const isDeposit = (tx.type || "").toLowerCase() === "credit" || Number(tx.amount || 0) > 0;
            const ref = (tx.referenceNo || tx.reference || "").trim().toLowerCase();
            const desc = (tx.description || "").trim().toLowerCase();
            if (isDeposit)
                totalDeposits += amount;
            else
                totalWithdrawals += amount;
            // Exact Match Strategy: Check reference number or exact amount and direction
            const exactMatch = existingItems.find((item) => {
                const itemAmt = isDeposit ? Number(item.debit) : Number(item.credit);
                const itemRef = (item.journalEntry?.reference || "").toLowerCase();
                const amtMatches = Math.abs(itemAmt - amount) < 0.01;
                const refMatches = ref && itemRef.includes(ref);
                return amtMatches && (refMatches || (!ref && amtMatches));
            });
            if (exactMatch) {
                matchedCount++;
                reconciledLines.push({
                    lineId: `line-${i + 1}`,
                    statementDate: tx.date || new Date().toISOString(),
                    description: tx.description,
                    amount,
                    type: isDeposit ? "credit" : "debit",
                    referenceNo: tx.referenceNo || null,
                    status: "MATCHED",
                    matchConfidence: 0.98,
                    matchedJournalItem: {
                        id: exactMatch.id,
                        entryNumber: exactMatch.journalEntry.entryNumber,
                        date: exactMatch.journalEntry.entryDate,
                        description: exactMatch.journalEntry.description,
                    },
                });
                continue;
            }
            // Potential Match: Check amount match without matching reference
            const potentialMatch = existingItems.find((item) => {
                const itemAmt = isDeposit ? Number(item.debit) : Number(item.credit);
                return Math.abs(itemAmt - amount) < 0.01;
            });
            if (potentialMatch) {
                potentialMatchCount++;
                reconciledLines.push({
                    lineId: `line-${i + 1}`,
                    statementDate: tx.date || new Date().toISOString(),
                    description: tx.description,
                    amount,
                    type: isDeposit ? "credit" : "debit",
                    referenceNo: tx.referenceNo || null,
                    status: "POTENTIAL_MATCH",
                    matchConfidence: 0.75,
                    matchedJournalItem: {
                        id: potentialMatch.id,
                        entryNumber: potentialMatch.journalEntry.entryNumber,
                        date: potentialMatch.journalEntry.entryDate,
                    },
                });
                continue;
            }
            // Unmatched row
            unmatchedCount++;
            let autoPostedEntry = null;
            // If requested, auto-post an adjusting entry to suspense / miscellaneous
            if (autoPostUnmatched) {
                try {
                    const entryCount = await prisma_1.prisma.journalEntry.count({ where: { tenantId } });
                    const entryNumber = `RECON-${Date.now().toString().slice(-4)}-${entryCount + 1}`;
                    // Find or fallback to suspense account
                    let offsetAccount = suspenseAccountId
                        ? await prisma_1.prisma.chartOfAccount.findUnique({ where: { id: suspenseAccountId } })
                        : null;
                    if (!offsetAccount) {
                        offsetAccount = await prisma_1.prisma.chartOfAccount.findFirst({
                            where: {
                                tenantId,
                                accountType: isDeposit ? "revenue" : "expense",
                            },
                        });
                    }
                    if (offsetAccount) {
                        autoPostedEntry = await prisma_1.prisma.$transaction(async (ptx) => {
                            await (0, fiscal_period_service_1.assertOpenPeriodForPosting)(ptx, tenantId, tx.date ? new Date(tx.date) : new Date());
                            const createdEntry = await ptx.journalEntry.create({
                                data: {
                                    tenantId,
                                    entryNumber,
                                    entryDate: tx.date ? new Date(tx.date) : new Date(),
                                    reference: tx.referenceNo || `BANK-RECON-${Date.now()}`,
                                    referenceType: "bank_reconcile",
                                    description: `Auto-Reconciliation: ${tx.description || "Unmatched bank transaction"}`,
                                    totalAmount: amount,
                                    status: "posted",
                                    items: {
                                        create: [
                                            {
                                                accountId: targetAccount.id,
                                                type: isDeposit ? "debit" : "credit",
                                                debit: isDeposit ? amount : 0,
                                                credit: isDeposit ? 0 : amount,
                                                notes: `Reconciled ${targetAccount.accountName}`,
                                            },
                                            {
                                                accountId: offsetAccount.id,
                                                type: isDeposit ? "credit" : "debit",
                                                debit: isDeposit ? 0 : amount,
                                                credit: isDeposit ? amount : 0,
                                                notes: `Offset against ${offsetAccount.accountName}`,
                                            },
                                        ],
                                    },
                                },
                            });
                            // Adjust bank balance
                            await ptx.chartOfAccount.update({
                                where: { id: targetAccount.id },
                                data: {
                                    balance: {
                                        increment: isDeposit ? amount : -amount,
                                    },
                                },
                            });
                            return createdEntry;
                        });
                    }
                }
                catch (autoErr) {
                    console.warn("Failed to auto-post reconciliation entry:", autoErr);
                }
            }
            reconciledLines.push({
                lineId: `line-${i + 1}`,
                statementDate: tx.date || new Date().toISOString(),
                description: tx.description,
                amount,
                type: isDeposit ? "credit" : "debit",
                referenceNo: tx.referenceNo || null,
                status: "UNMATCHED",
                matchConfidence: 0.0,
                autoPosted: Boolean(autoPostedEntry),
                autoPostedEntryNumber: autoPostedEntry?.entryNumber,
            });
        }
        return res.json({
            success: true,
            account: {
                id: targetAccount.id,
                name: targetAccount.accountName,
                code: targetAccount.accountCode,
                currentBalance: Number(targetAccount.balance),
            },
            summary: {
                totalLines: transactions.length,
                matchedCount,
                potentialMatchCount,
                unmatchedCount,
                matchRatePct: transactions.length > 0 ? Math.round((matchedCount / transactions.length) * 100) : 100,
                totalDeposits,
                totalWithdrawals,
                netFlow: totalDeposits - totalWithdrawals,
            },
            lines: reconciledLines,
            message: `Reconciliation audit processed: ${matchedCount} matched, ${potentialMatchCount} potential, ${unmatchedCount} unmatched.`,
        });
    }
    catch (err) {
        console.error("POST /api/accounting/reconcile error:", err);
        return res.status(500).json({ error: err.message || "Failed to process bank statement reconciliation" });
    }
});
/**
 * POST /api/accounting/bank-reconciliation/match
 * POST /api/accounting/bank-statement/reconcile
 * Algorithmic Bank Statement Multi-Tier Reconciliation Engine (FN-039)
 */
const handleBankReconcileMatch = async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required" });
        const { statementRows, csvText, bankAccountId, startDate, endDate, autoMatchThreshold } = req.body;
        let rows = statementRows;
        if (!rows && csvText) {
            rows = bank_reconciliation_service_1.BankReconciliationService.parseBankCsv(csvText);
        }
        if (!rows || !Array.isArray(rows) || rows.length === 0) {
            return res.status(400).json({ error: "statementRows array or csvText is required" });
        }
        const report = await bank_reconciliation_service_1.BankReconciliationService.reconcile({
            tenantId,
            bankAccountId,
            startDate,
            endDate,
            statementRows: rows,
            autoMatchThreshold: autoMatchThreshold || 75,
        });
        return res.json({
            success: true,
            report,
        });
    }
    catch (err) {
        console.error("POST /api/accounting/bank-reconciliation/match error:", err);
        return res.status(500).json({ error: err.message || "Failed to run bank reconciliation match" });
    }
};
exports.accountingRouter.post("/bank-reconciliation/match", handleBankReconcileMatch);
exports.accountingRouter.post("/bank-statement/reconcile", handleBankReconcileMatch);
// -------------------------------------------------------------
// 11. DOUBLE-ENTRY RUNNING-BALANCE LEDGER SUMMARY, PETTY CASH
//     IMPREST FUND & ASSET BORROW / RENT (Phase 3.2)
// -------------------------------------------------------------
function handleFinanceExtensionError(res, err, fallbackMessage) {
    if (err instanceof finance_extensions_service_1.FinanceExtensionError) {
        return res.status(err.statusCode).json({
            success: false,
            error: err.message,
            code: err.code,
            ...(err.details ? { details: err.details } : {}),
        });
    }
    const message = err instanceof Error ? err.message : fallbackMessage;
    return res.status(500).json({ success: false, error: message || fallbackMessage });
}
/**
 * GET /api/accounting/ledger-summary
 * Queryable by accountId, startDate, endDate, limit.
 * Returns exact Decimal.js chronological running-balance rows + reconciliation telemetry.
 */
exports.accountingRouter.get("/ledger-summary", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const accountId = typeof req.query.accountId === "string" && req.query.accountId.trim()
            ? req.query.accountId.trim()
            : undefined;
        const startDate = typeof req.query.startDate === "string" && req.query.startDate.trim()
            ? req.query.startDate.trim()
            : undefined;
        const endDate = typeof req.query.endDate === "string" && req.query.endDate.trim()
            ? req.query.endDate.trim()
            : undefined;
        const limit = typeof req.query.limit === "string" && req.query.limit.trim()
            ? Number(req.query.limit.trim())
            : undefined;
        const summary = await finance_extensions_service_1.FinanceExtensionsService.getTenantLedgerSummary(tenantId, {
            accountId,
            startDate,
            endDate,
            limit,
        });
        return res.json({ success: true, data: summary });
    }
    catch (err) {
        return handleFinanceExtensionError(res, err, "Failed to compute running-balance ledger summary");
    }
});
/**
 * GET /api/accounting/petty-cash/funds
 */
exports.accountingRouter.get("/petty-cash/funds", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const funds = await finance_extensions_service_1.FinanceExtensionsService.listPettyCashFunds(tenantId);
        const summary = finance_extensions_service_1.FinanceExtensionsService.summarizePettyCashFunds(funds);
        return res.json({ success: true, data: funds, summary });
    }
    catch (err) {
        return handleFinanceExtensionError(res, err, "Failed to list petty cash funds");
    }
});
/**
 * POST /api/accounting/petty-cash/funds
 */
exports.accountingRouter.post("/petty-cash/funds", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const fund = await finance_extensions_service_1.FinanceExtensionsService.createPettyCashFund(tenantId, {
            name: req.body?.name,
            custodianEmployeeId: req.body?.custodianEmployeeId,
            custodianName: req.body?.custodianName,
            imprestLimit: req.body?.imprestLimit,
            replenishmentThreshold: req.body?.replenishmentThreshold,
            currency: req.body?.currency,
            branchName: req.body?.branchName,
        }, req.user?.userId);
        return res.status(201).json({ success: true, data: fund });
    }
    catch (err) {
        return handleFinanceExtensionError(res, err, "Failed to create petty cash fund");
    }
});
/**
 * POST /api/accounting/petty-cash/funds/:fundId/vouchers
 */
exports.accountingRouter.post("/petty-cash/funds/:fundId/vouchers", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const result = await finance_extensions_service_1.FinanceExtensionsService.recordPettyCashVoucher(tenantId, req.params.fundId, {
            amount: req.body?.amount,
            category: req.body?.category,
            description: req.body?.description,
            receiptRef: req.body?.receiptRef,
            voucherDate: req.body?.voucherDate,
            paidTo: req.body?.paidTo,
        }, req.user?.userId);
        return res.status(201).json({ success: true, data: result });
    }
    catch (err) {
        return handleFinanceExtensionError(res, err, "Failed to record petty cash voucher");
    }
});
/**
 * POST /api/accounting/petty-cash/funds/:fundId/replenish
 */
exports.accountingRouter.post("/petty-cash/funds/:fundId/replenish", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const result = await finance_extensions_service_1.FinanceExtensionsService.replenishPettyCashFund(tenantId, req.params.fundId, {
            amount: req.body?.amount,
            reference: req.body?.reference,
            notes: req.body?.notes,
        }, req.user?.userId);
        return res.json({ success: true, data: result });
    }
    catch (err) {
        return handleFinanceExtensionError(res, err, "Failed to replenish petty cash fund");
    }
});
/**
 * GET /api/accounting/asset-rentals
 */
exports.accountingRouter.get("/asset-rentals", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const rawStatus = typeof req.query.status === "string" ? req.query.status.trim() : undefined;
        const status = rawStatus === "checked_out" || rawStatus === "returned" ? rawStatus : undefined;
        const rawBorrowerType = typeof req.query.borrowerType === "string" ? req.query.borrowerType.trim() : undefined;
        const borrowerType = rawBorrowerType === "employee" || rawBorrowerType === "customer" ? rawBorrowerType : undefined;
        const rentals = await finance_extensions_service_1.FinanceExtensionsService.listAssetRentals(tenantId, {
            status,
            assetId: typeof req.query.assetId === "string" ? req.query.assetId.trim() || undefined : undefined,
            borrowerId: typeof req.query.borrowerId === "string" ? req.query.borrowerId.trim() || undefined : undefined,
            borrowerType,
        });
        const summary = finance_extensions_service_1.FinanceExtensionsService.summarizeAssetRentals(rentals);
        return res.json({ success: true, data: rentals, summary });
    }
    catch (err) {
        return handleFinanceExtensionError(res, err, "Failed to list asset rentals");
    }
});
/**
 * POST /api/accounting/asset-rentals/checkout
 */
exports.accountingRouter.post("/asset-rentals/checkout", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const rental = await finance_extensions_service_1.FinanceExtensionsService.checkoutAsset(tenantId, {
            assetId: req.body?.assetId,
            assetName: req.body?.assetName,
            borrowerType: req.body?.borrowerType,
            borrowerId: req.body?.borrowerId,
            borrowerName: req.body?.borrowerName,
            dueDate: req.body?.dueDate,
            checkedOutAt: req.body?.checkedOutAt,
            dailyRate: req.body?.dailyRate,
            depositAmount: req.body?.depositAmount,
            notes: req.body?.notes,
        }, req.user?.userId);
        return res.status(201).json({ success: true, data: rental });
    }
    catch (err) {
        return handleFinanceExtensionError(res, err, "Failed to checkout asset");
    }
});
/**
 * POST /api/accounting/asset-rentals/:rentalId/return
 */
exports.accountingRouter.post("/asset-rentals/:rentalId/return", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const rental = await finance_extensions_service_1.FinanceExtensionsService.returnAsset(tenantId, req.params.rentalId, {
            returnedAt: req.body?.returnedAt,
            condition: req.body?.condition,
            damageFee: req.body?.damageFee,
            notes: req.body?.notes,
        }, req.user?.userId);
        return res.json({ success: true, data: rental });
    }
    catch (err) {
        return handleFinanceExtensionError(res, err, "Failed to process asset return");
    }
});
// =============================================================================
// RETAIL ACCOUNTING UPGRADE: 1-Click Retail CoA, Opening Balances, Audit Log & POS Mappings
// =============================================================================
/**
 * POST /api/accounting/install-retail-coa
 * Admin-only 1-click Retail Chart of Accounts installer (idempotent upsert by accountCode)
 */
exports.accountingRouter.post("/install-retail-coa", auth_1.requireAuth, (0, auth_1.requirePermission)("finance.accounts.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const retailAccounts = [
            { accountCode: "1000", name: "Cash in Tills & Registers", accountType: "asset", subType: "cash", normalSide: "debit" },
            { accountCode: "1010", name: "Main Operating Bank Account", accountType: "asset", subType: "bank", normalSide: "debit" },
            { accountCode: "1020", name: "Card & UPI Settlement Clearing", accountType: "asset", subType: "bank", normalSide: "debit" },
            { accountCode: "1100", name: "Accounts Receivable (Customers)", accountType: "asset", subType: "receivable", normalSide: "debit" },
            { accountCode: "1200", name: "Merchandise Inventory Asset", accountType: "asset", subType: "inventory", normalSide: "debit" },
            { accountCode: "2000", name: "Accounts Payable (Suppliers)", accountType: "liability", subType: "payable", normalSide: "credit" },
            { accountCode: "2100", name: "Sales Tax / GST Payable", accountType: "liability", subType: "tax", normalSide: "credit" },
            { accountCode: "2200", name: "Gift Cards Liability (Unearned)", accountType: "liability", subType: "other", normalSide: "credit" },
            { accountCode: "3000", name: "Owner's Equity", accountType: "equity", subType: "equity", normalSide: "credit" },
            { accountCode: "3100", name: "Opening Balance Equity", accountType: "equity", subType: "equity", normalSide: "credit" },
            { accountCode: "4000", name: "POS & Retail Sales Revenue", accountType: "revenue", subType: "sales", normalSide: "credit" },
            { accountCode: "4010", name: "Online Orders Sales Revenue", accountType: "revenue", subType: "sales", normalSide: "credit" },
            { accountCode: "4100", name: "Sales Returns & Discounts", accountType: "revenue", subType: "contra_sales", normalSide: "debit" },
            { accountCode: "5000", name: "Cost of Goods Sold (COGS)", accountType: "expense", subType: "cogs", normalSide: "debit" },
            { accountCode: "5100", name: "Inventory Shrinkage & Write-Offs", accountType: "expense", subType: "operating", normalSide: "debit" },
            { accountCode: "5200", name: "Cash Drawer Over / Short", accountType: "expense", subType: "operating", normalSide: "debit" },
            { accountCode: "6000", name: "Store Payroll & Wages Expense", accountType: "expense", subType: "payroll", normalSide: "debit" },
            { accountCode: "6100", name: "Store Rent & Utilities", accountType: "expense", subType: "operating", normalSide: "debit" },
        ];
        let createdCount = 0;
        for (const acc of retailAccounts) {
            const exists = await prisma_1.prisma.chartOfAccount.findFirst({
                where: { tenantId, accountCode: acc.accountCode },
            });
            if (!exists) {
                await prisma_1.prisma.chartOfAccount.create({
                    data: {
                        tenantId,
                        accountCode: acc.accountCode,
                        accountName: acc.name,
                        accountType: acc.accountType,
                        category: acc.subType,
                        description: `Retail standard ${acc.subType} account`,
                        isSystem: true,
                        status: "active",
                    },
                });
                createdCount++;
            }
        }
        return res.json({
            success: true,
            createdCount,
            totalStandardAccounts: retailAccounts.length,
            message: createdCount > 0 ? `Installed ${createdCount} standard retail accounts.` : "All standard retail accounts are already installed.",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to install retail chart of accounts" });
    }
});
/**
 * GET & POST /api/accounting/opening-balances
 * Balances opening account balances automatically against Opening Balance Equity (3100)
 */
exports.accountingRouter.get("/opening-balances", auth_1.requireAuth, (0, auth_1.requirePermission)("finance.accounts.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const entries = await prisma_1.prisma.journalEntry.findMany({
            where: { tenantId, referenceType: "OPENING_BALANCE" },
            include: { items: { include: { account: true } } },
            orderBy: { entryDate: "desc" },
            take: 20,
        });
        return res.json({ success: true, data: entries });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load opening balances" });
    }
});
exports.accountingRouter.post("/opening-balances", auth_1.requireAuth, (0, auth_1.requirePermission)("finance.accounts.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { date, lines, notes } = req.body;
        const rawLines = Array.isArray(lines) ? lines : [];
        if (rawLines.length === 0)
            return res.status(400).json({ error: "At least one opening balance line is required." });
        let equityAcc = await prisma_1.prisma.chartOfAccount.findFirst({
            where: { tenantId, OR: [{ accountCode: "3100" }, { accountName: { contains: "Opening Balance Equity", mode: "insensitive" } }] },
        });
        if (!equityAcc) {
            equityAcc = await prisma_1.prisma.chartOfAccount.create({
                data: { tenantId, accountCode: "3100", accountName: "Opening Balance Equity", accountType: "equity", category: "equity", isSystem: true, status: "active" },
            });
        }
        let totalDebit = 0;
        let totalCredit = 0;
        const journalItems = [];
        for (const l of rawLines) {
            const d = Math.max(0, Number(l.debit || 0));
            const c = Math.max(0, Number(l.credit || 0));
            if (d === 0 && c === 0)
                continue;
            totalDebit += d;
            totalCredit += c;
            journalItems.push({ accountId: l.accountId, type: d > 0 ? "debit" : "credit", debit: d, credit: c, notes: notes || "Opening Balance" });
        }
        const diff = Math.round((totalDebit - totalCredit) * 100) / 100;
        if (Math.abs(diff) > 0.001) {
            journalItems.push({
                accountId: equityAcc.id,
                type: diff < 0 ? "debit" : "credit",
                debit: diff < 0 ? Math.abs(diff) : 0,
                credit: diff > 0 ? diff : 0,
                notes: "Auto-offset to Opening Balance Equity",
            });
        }
        const count = await prisma_1.prisma.journalEntry.count({ where: { tenantId } });
        const balancedTotal = Math.max(totalDebit, totalCredit);
        const entry = await prisma_1.prisma.journalEntry.create({
            data: {
                tenantId,
                entryNumber: `OB-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`,
                entryDate: date ? new Date(date) : new Date(),
                description: notes || "Opening Balances Entry",
                referenceType: "OPENING_BALANCE",
                totalAmount: balancedTotal,
                status: "posted",
                items: { create: journalItems },
            },
            include: { items: { include: { account: true } } },
        });
        return res.status(201).json({ success: true, data: entry });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to post opening balances" });
    }
});
/**
 * GET /api/accounting/audit-log
 * Immutable accounting postings, reversals & period governance audit trail
 */
exports.accountingRouter.get("/audit-log", auth_1.requireAuth, (0, auth_1.requirePermission)("finance.accounts.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const [journals, postings] = await Promise.all([
            prisma_1.prisma.journalEntry.findMany({
                where: { tenantId },
                orderBy: { createdAt: "desc" },
                take: 100,
                select: { id: true, entryNumber: true, entryDate: true, description: true, status: true, referenceType: true, createdAt: true },
            }),
            prisma_1.prisma.accountingPostingLog
                .findMany({
                where: { tenantId },
                orderBy: { createdAt: "desc" },
                take: 100,
            })
                .catch(() => []),
        ]);
        const combined = [
            ...journals.map((j) => ({
                id: `je-${j.id}`,
                timestamp: j.createdAt.toISOString(),
                category: j.status === "reversed" ? "correction" : "posting",
                action: `Journal ${j.status.toUpperCase()}`,
                reference: j.entryNumber,
                details: j.description,
            })),
            ...postings.map((p) => ({
                id: `post-${p.id}`,
                timestamp: new Date(p.createdAt).toISOString(),
                category: p.status === "FAILED" ? "correction" : "posting",
                action: `${p.sourceType || "AUTO"} (${p.status})`,
                reference: p.sourceId || p.id,
                details: p.errorMessage || `Auto-posted to ledger`,
            })),
        ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        return res.json({ success: true, count: combined.length, data: combined });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch accounting audit log" });
    }
});
/**
 * GET & PUT /api/accounting/pos-mappings
 * Payment Method x Store -> GL Account mapping matrix for Financial Posting Bridge
 */
exports.accountingRouter.get("/pos-mappings", auth_1.requireAuth, (0, auth_1.requirePermission)("finance.accounts.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const [mappings, accounts, stores] = await Promise.all([
            prisma_1.prisma.posAccountMapping
                .findMany({
                where: { tenantId },
                include: { account: { select: { id: true, accountCode: true, accountName: true } }, store: { select: { id: true, name: true, code: true } } },
                take: (0, pagination_1.resolveSafeTake)(req),
            })
                .catch(() => []),
            prisma_1.prisma.chartOfAccount.findMany({
                where: { tenantId, status: "active" },
                select: { id: true, accountCode: true, accountName: true, accountType: true },
                orderBy: { accountCode: "asc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            prisma_1.prisma.store
                .findMany({ where: { tenantId, isActive: true }, select: { id: true, name: true, code: true }, take: (0, pagination_1.resolveSafeTake)(req) })
                .catch(() => []),
        ]);
        const methods = ["Cash", "Card", "UPI", "Bank Transfer", "GiftCard"];
        const expectedSlots = Math.max(1, stores.length) * methods.length;
        const gapsCount = Math.max(0, expectedSlots - mappings.length);
        return res.json({ success: true, mappings, accounts, stores, methods, gapsCount });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load account mappings" });
    }
});
exports.accountingRouter.put("/pos-mappings", auth_1.requireAuth, (0, auth_1.requirePermission)("finance.accounts.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { storeId, paymentMethod, accountId } = req.body;
        if (!paymentMethod || !accountId)
            return res.status(400).json({ error: "paymentMethod and accountId are required" });
        const existing = await prisma_1.prisma.posAccountMapping.findFirst({
            where: { tenantId, storeId: storeId || null, paymentMethod: String(paymentMethod) },
        });
        const saved = existing
            ? await prisma_1.prisma.posAccountMapping.update({ where: { id: existing.id }, data: { accountId } })
            : await prisma_1.prisma.posAccountMapping.create({
                data: { tenantId, storeId: storeId || null, paymentMethod: String(paymentMethod), accountId },
            });
        return res.json({ success: true, data: saved });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save account mapping" });
    }
});
exports.default = exports.accountingRouter;
