"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.returnAsset = exports.checkoutAsset = exports.listAssetRentals = exports.replenishPettyCashFund = exports.recordPettyCashVoucher = exports.createPettyCashFund = exports.listPettyCashFunds = exports.getTenantLedgerSummary = exports.computeRunningLedgerSummary = exports.validateBalancedJournalLines = exports.FinanceExtensionsService = exports.InMemoryLedgerDataProvider = exports.PrismaLedgerDataProvider = exports.InMemoryFinanceExtensionsStore = exports.PrismaFinanceExtensionsStore = exports.FinanceExtensionError = void 0;
exports.isDebitNormalAccountType = isDebitNormalAccountType;
const crypto_1 = __importDefault(require("crypto"));
const decimal_js_1 = __importDefault(require("decimal.js"));
const prisma_1 = require("../prisma");
function getDb() {
    return prisma_1.rawPrisma || prisma_1.prisma;
}
const FINANCE_EXTENSIONS_SETTING_GROUP = "finance_extensions";
const PETTY_CASH_SETTING_KEY = "petty_cash_funds";
const ASSET_RENTALS_SETTING_KEY = "asset_rentals";
class FinanceExtensionError extends Error {
    statusCode;
    status;
    code;
    details;
    constructor(message, statusCode = 400, code = "FINANCE_EXTENSION_ERROR", details) {
        super(message);
        this.name = "FinanceExtensionError";
        this.statusCode = statusCode;
        this.status = statusCode;
        this.code = code;
        this.details = details;
        Object.setPrototypeOf(this, FinanceExtensionError.prototype);
    }
}
exports.FinanceExtensionError = FinanceExtensionError;
// ---------------------------------------------------------------------------
// Decimal.js & Date Helpers (Zero IEEE-754 Float Drift)
// ---------------------------------------------------------------------------
function assertTenantId(tenantId) {
    const normalized = typeof tenantId === "string" ? tenantId.trim() : "";
    if (!normalized) {
        throw new FinanceExtensionError("Valid tenantId is required.", 400, "TENANT_REQUIRED");
    }
    return normalized;
}
function assertNonEmptyString(value, fieldName, code = "INVALID_INPUT") {
    const normalized = typeof value === "string" ? value.trim() : "";
    if (!normalized) {
        throw new FinanceExtensionError(`${fieldName} is required.`, 400, code);
    }
    return normalized;
}
function toDecimal(value, fieldName) {
    if (value instanceof decimal_js_1.default) {
        if (!value.isFinite()) {
            throw new FinanceExtensionError(`${fieldName} must be a finite number.`, 400, "INVALID_NUMBER");
        }
        return value;
    }
    if (typeof value === "number") {
        if (!Number.isFinite(value)) {
            throw new FinanceExtensionError(`${fieldName} must be a finite number.`, 400, "INVALID_NUMBER");
        }
        return new decimal_js_1.default(value);
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) {
            throw new FinanceExtensionError(`${fieldName} must be a valid number.`, 400, "INVALID_NUMBER");
        }
        try {
            const dec = new decimal_js_1.default(trimmed);
            if (!dec.isFinite()) {
                throw new FinanceExtensionError(`${fieldName} must be a finite number.`, 400, "INVALID_NUMBER");
            }
            return dec;
        }
        catch (err) {
            if (err instanceof FinanceExtensionError)
                throw err;
            throw new FinanceExtensionError(`${fieldName} must be a valid number.`, 400, "INVALID_NUMBER");
        }
    }
    if (value && typeof value === "object" && typeof value.toString === "function") {
        const str = String(value).trim();
        if (str && str !== "[object Object]") {
            try {
                const dec = new decimal_js_1.default(str);
                if (dec.isFinite())
                    return dec;
            }
            catch {
                // fall through
            }
        }
    }
    throw new FinanceExtensionError(`${fieldName} must be a valid number.`, 400, "INVALID_NUMBER");
}
function roundMoney(value) {
    const rounded = value.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
    return rounded.isZero() ? 0 : rounded.toNumber();
}
function parseDateInput(value, fieldName, endOfDay = false) {
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) {
            throw new FinanceExtensionError(`Invalid ${fieldName}.`, 400, "INVALID_DATE");
        }
        return new Date(value.getTime());
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) {
            throw new FinanceExtensionError(`Invalid ${fieldName}.`, 400, "INVALID_DATE");
        }
        const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
        if (dateOnlyMatch) {
            const year = Number(dateOnlyMatch[1]);
            const month = Number(dateOnlyMatch[2]);
            const day = Number(dateOnlyMatch[3]);
            const d = endOfDay
                ? new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999))
                : new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
            if (Number.isNaN(d.getTime()) ||
                d.getUTCFullYear() !== year ||
                d.getUTCMonth() !== month - 1 ||
                d.getUTCDate() !== day) {
                throw new FinanceExtensionError(`Invalid ${fieldName}.`, 400, "INVALID_DATE");
            }
            return d;
        }
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) {
            throw new FinanceExtensionError(`Invalid ${fieldName}.`, 400, "INVALID_DATE");
        }
        return parsed;
    }
    throw new FinanceExtensionError(`Invalid ${fieldName}.`, 400, "INVALID_DATE");
}
function toUtcDayNumber(date) {
    return Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000);
}
function calculateOverdueDays(dueDate, comparisonDate) {
    const diffDays = toUtcDayNumber(comparisonDate) - toUtcDayNumber(dueDate);
    return diffDays > 0 ? diffDays : 0;
}
function isDebitNormalAccountType(accountType) {
    const normalized = String(accountType || "asset").trim().toLowerCase();
    return (normalized === "asset" ||
        normalized === "assets" ||
        normalized === "expense" ||
        normalized === "expenses" ||
        normalized === "cost_of_sales" ||
        normalized === "cogs");
}
function hydratePettyCashFund(tenantId, raw) {
    if (!raw || typeof raw !== "object" || !raw.id)
        return null;
    const imprestLimit = roundMoney(toDecimal(raw.imprestLimit ?? 0, "imprestLimit"));
    const currentBalance = roundMoney(toDecimal(raw.currentBalance ?? 0, "currentBalance"));
    const replenishmentThreshold = roundMoney(toDecimal(raw.replenishmentThreshold ?? 0, "replenishmentThreshold"));
    const limitDec = new decimal_js_1.default(imprestLimit);
    const balDec = new decimal_js_1.default(currentBalance);
    const threshDec = new decimal_js_1.default(replenishmentThreshold);
    const recommended = limitDec.minus(balDec);
    return {
        id: String(raw.id),
        tenantId: String(raw.tenantId || tenantId),
        name: String(raw.name || "Petty Cash Fund"),
        custodianEmployeeId: String(raw.custodianEmployeeId || ""),
        custodianName: raw.custodianName ? String(raw.custodianName) : null,
        imprestLimit,
        currentBalance,
        totalDisbursed: roundMoney(toDecimal(raw.totalDisbursed ?? 0, "totalDisbursed")),
        totalReplenished: roundMoney(toDecimal(raw.totalReplenished ?? 0, "totalReplenished")),
        replenishmentThreshold,
        needsReplenishment: balDec.lte(threshDec),
        recommendedReplenishmentAmount: recommended.gt(0) ? roundMoney(recommended) : 0,
        currency: String(raw.currency || "USD").toUpperCase(),
        branchName: raw.branchName ? String(raw.branchName) : null,
        status: raw.status === "frozen" || raw.status === "closed" ? raw.status : "active",
        vouchers: Array.isArray(raw.vouchers) ? raw.vouchers : [],
        replenishments: Array.isArray(raw.replenishments) ? raw.replenishments : [],
        createdAt: String(raw.createdAt || new Date().toISOString()),
        updatedAt: String(raw.updatedAt || new Date().toISOString()),
    };
}
function hydrateAssetRental(tenantId, raw) {
    if (!raw || typeof raw !== "object" || !raw.id)
        return null;
    const status = raw.status === "returned" ? "returned" : "checked_out";
    const overdueFee = roundMoney(toDecimal(raw.overdueFee ?? raw.lateFee ?? 0, "overdueFee"));
    return {
        id: String(raw.id),
        tenantId: String(raw.tenantId || tenantId),
        assetId: String(raw.assetId || ""),
        assetName: String(raw.assetName || ""),
        borrowerType: raw.borrowerType === "customer" ? "customer" : "employee",
        borrowerId: String(raw.borrowerId || ""),
        borrowerName: String(raw.borrowerName || ""),
        checkedOutAt: String(raw.checkedOutAt || raw.createdAt || new Date().toISOString()),
        dueDate: String(raw.dueDate || new Date().toISOString()),
        dailyRate: roundMoney(toDecimal(raw.dailyRate ?? 0, "dailyRate")),
        depositAmount: roundMoney(toDecimal(raw.depositAmount ?? 0, "depositAmount")),
        status,
        notes: raw.notes ? String(raw.notes) : null,
        checkedOutBy: raw.checkedOutBy ? String(raw.checkedOutBy) : null,
        returnedAt: raw.returnedAt ? String(raw.returnedAt) : null,
        returnedBy: raw.returnedBy ? String(raw.returnedBy) : null,
        condition: raw.condition === "good" || raw.condition === "damaged" || raw.condition === "lost"
            ? raw.condition
            : null,
        returnNotes: raw.returnNotes ? String(raw.returnNotes) : null,
        overdueDays: Number.isFinite(Number(raw.overdueDays)) ? Number(raw.overdueDays) : 0,
        overdueFee,
        lateFee: overdueFee,
        damageFee: roundMoney(toDecimal(raw.damageFee ?? 0, "damageFee")),
        totalCharges: roundMoney(toDecimal(raw.totalCharges ?? 0, "totalCharges")),
        depositRefund: raw.depositRefund === null || raw.depositRefund === undefined
            ? null
            : roundMoney(toDecimal(raw.depositRefund, "depositRefund")),
        balanceDue: roundMoney(toDecimal(raw.balanceDue ?? 0, "balanceDue")),
        createdAt: String(raw.createdAt || new Date().toISOString()),
        updatedAt: String(raw.updatedAt || new Date().toISOString()),
    };
}
class PrismaFinanceExtensionsStore {
    async loadList(tenantId, key, arrayField, hydrator) {
        const db = getDb();
        const setting = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: FINANCE_EXTENSIONS_SETTING_GROUP,
                key,
            },
        });
        const raw = setting?.valueJson;
        const rawList = Array.isArray(raw)
            ? raw
            : raw && typeof raw === "object" && Array.isArray(raw[arrayField])
                ? raw[arrayField]
                : [];
        return rawList
            .map((item) => hydrator(tenantId, item))
            .filter((item) => Boolean(item));
    }
    async saveList(tenantId, key, arrayField, items, actorId) {
        const db = getDb();
        const payload = {
            schemaVersion: 1,
            updatedAt: new Date().toISOString(),
            [arrayField]: items,
        };
        await db.setting.upsert({
            where: {
                scope_scopeId_key: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    key,
                },
            },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: FINANCE_EXTENSIONS_SETTING_GROUP,
                key,
                valueType: "json",
                valueJson: payload,
                isSecret: false,
                updatedBy: actorId || null,
            },
            update: {
                group: FINANCE_EXTENSIONS_SETTING_GROUP,
                valueJson: payload,
                updatedBy: actorId || null,
            },
        });
    }
    async loadPettyCashFunds(tenantId) {
        return this.loadList(tenantId, PETTY_CASH_SETTING_KEY, "funds", hydratePettyCashFund);
    }
    async savePettyCashFunds(tenantId, funds, actorId) {
        await this.saveList(tenantId, PETTY_CASH_SETTING_KEY, "funds", funds, actorId);
    }
    async loadAssetRentals(tenantId) {
        return this.loadList(tenantId, ASSET_RENTALS_SETTING_KEY, "rentals", hydrateAssetRental);
    }
    async saveAssetRentals(tenantId, rentals, actorId) {
        await this.saveList(tenantId, ASSET_RENTALS_SETTING_KEY, "rentals", rentals, actorId);
    }
}
exports.PrismaFinanceExtensionsStore = PrismaFinanceExtensionsStore;
class InMemoryFinanceExtensionsStore {
    pettyCashByTenant = new Map();
    rentalsByTenant = new Map();
    async loadPettyCashFunds(tenantId) {
        const raw = this.pettyCashByTenant.get(tenantId);
        if (!raw)
            return [];
        const parsed = JSON.parse(raw);
        return (Array.isArray(parsed) ? parsed : [])
            .map((item) => hydratePettyCashFund(tenantId, item))
            .filter((f) => Boolean(f));
    }
    async savePettyCashFunds(tenantId, funds) {
        this.pettyCashByTenant.set(tenantId, JSON.stringify(funds));
    }
    async loadAssetRentals(tenantId) {
        const raw = this.rentalsByTenant.get(tenantId);
        if (!raw)
            return [];
        const parsed = JSON.parse(raw);
        return (Array.isArray(parsed) ? parsed : [])
            .map((item) => hydrateAssetRental(tenantId, item))
            .filter((r) => Boolean(r));
    }
    async saveAssetRentals(tenantId, rentals) {
        this.rentalsByTenant.set(tenantId, JSON.stringify(rentals));
    }
}
exports.InMemoryFinanceExtensionsStore = InMemoryFinanceExtensionsStore;
class PrismaLedgerDataProvider {
    async findAccount(tenantId, accountIdOrCode) {
        const db = getDb();
        const account = await db.chartOfAccount.findFirst({
            where: {
                tenantId,
                OR: [{ id: accountIdOrCode }, { accountCode: accountIdOrCode }],
            },
        });
        if (!account)
            return null;
        return {
            id: account.id,
            accountCode: account.accountCode,
            accountName: account.accountName,
            accountType: account.accountType,
            category: account.category,
            currentBalance: roundMoney(toDecimal(account.balance ?? 0, "balance")),
        };
    }
    async findJournalItems(params) {
        const db = getDb();
        const entryDateFilter = {};
        if (params.startDate)
            entryDateFilter.gte = params.startDate;
        if (params.endDate)
            entryDateFilter.lte = params.endDate;
        if (params.beforeDate)
            entryDateFilter.lt = params.beforeDate;
        const items = await db.journalItem.findMany({
            where: {
                ...(params.accountId ? { accountId: params.accountId } : {}),
                journalEntry: {
                    tenantId: params.tenantId,
                    status: { not: "draft" },
                    ...(Object.keys(entryDateFilter).length > 0 ? { entryDate: entryDateFilter } : {}),
                },
            },
            include: {
                account: {
                    select: {
                        id: true,
                        accountCode: true,
                        accountName: true,
                        accountType: true,
                    },
                },
                journalEntry: {
                    select: {
                        id: true,
                        entryNumber: true,
                        entryDate: true,
                        reference: true,
                        referenceType: true,
                        description: true,
                        status: true,
                        createdAt: true,
                    },
                },
            },
            orderBy: [{ journalEntry: { entryDate: "asc" } }, { createdAt: "asc" }],
        });
        return items.map((item) => ({
            id: item.id,
            journalEntryId: item.journalEntryId,
            entryNumber: item.journalEntry.entryNumber,
            entryDate: item.journalEntry.entryDate,
            createdAt: item.createdAt,
            accountId: item.accountId,
            accountCode: item.account.accountCode,
            accountName: item.account.accountName,
            accountType: item.account.accountType,
            reference: item.journalEntry.reference,
            referenceType: item.journalEntry.referenceType,
            description: item.journalEntry.description,
            notes: item.notes,
            status: item.journalEntry.status,
            debit: item.debit.toString(),
            credit: item.credit.toString(),
        }));
    }
}
exports.PrismaLedgerDataProvider = PrismaLedgerDataProvider;
class InMemoryLedgerDataProvider {
    accounts;
    items;
    constructor(accounts = [], items = []) {
        this.accounts = [...accounts];
        this.items = [...items];
    }
    async findAccount(tenantId, accountIdOrCode) {
        const match = this.accounts.find((a) => a.tenantId === tenantId && (a.id === accountIdOrCode || a.accountCode === accountIdOrCode));
        if (!match)
            return null;
        const { tenantId: _tid, ...meta } = match;
        return { ...meta };
    }
    async findJournalItems(params) {
        return this.items
            .filter((item) => {
            if (item.tenantId !== params.tenantId)
                return false;
            if (String(item.status || "posted").toLowerCase() === "draft")
                return false;
            if (params.accountId && item.accountId !== params.accountId)
                return false;
            const ts = parseDateInput(item.entryDate, "entryDate").getTime();
            if (params.beforeDate && !(ts < params.beforeDate.getTime()))
                return false;
            if (params.startDate && ts < params.startDate.getTime())
                return false;
            if (params.endDate && ts > params.endDate.getTime())
                return false;
            return true;
        })
            .map(({ tenantId: _tid, ...row }) => ({ ...row }));
    }
}
exports.InMemoryLedgerDataProvider = InMemoryLedgerDataProvider;
// ---------------------------------------------------------------------------
// FinanceExtensionsService
// ---------------------------------------------------------------------------
class FinanceExtensionsService {
    static store = new PrismaFinanceExtensionsStore();
    static ledgerProvider = new PrismaLedgerDataProvider();
    static setStore(store) {
        this.store = store;
    }
    static resetStore() {
        this.store = new PrismaFinanceExtensionsStore();
    }
    static setLedgerProvider(provider) {
        this.ledgerProvider = provider;
    }
    static resetLedgerProvider() {
        this.ledgerProvider = new PrismaLedgerDataProvider();
    }
    // =========================================================================
    // 1. DOUBLE-ENTRY VALIDATOR & RUNNING-BALANCE LEDGER SUMMARY
    // =========================================================================
    /**
     * Validates a multi-line double-entry journal payload with exact Decimal.js precision.
     * Rejects negative amounts, dual-sided lines, zero-value lines, fewer than 2 lines,
     * and any imbalance where sum(debits) !== sum(credits).
     */
    static validateBalancedJournalLines(lines) {
        if (!Array.isArray(lines) || lines.length < 2) {
            throw new FinanceExtensionError("A double-entry journal requires at least two balanced lines.", 422, "INSUFFICIENT_JOURNAL_LINES");
        }
        let totalDebit = new decimal_js_1.default(0);
        let totalCredit = new decimal_js_1.default(0);
        const normalizedLines = [];
        for (let idx = 0; idx < lines.length; idx++) {
            const line = lines[idx];
            if (!line || typeof line !== "object") {
                throw new FinanceExtensionError(`Journal line #${idx + 1} is invalid.`, 400, "INVALID_JOURNAL_LINE");
            }
            const accountId = assertNonEmptyString(line.accountId, `lines[${idx}].accountId`, "MISSING_ACCOUNT_ID");
            const debit = toDecimal(line.debit ?? 0, `lines[${idx}].debit`);
            const credit = toDecimal(line.credit ?? 0, `lines[${idx}].credit`);
            if (debit.isNegative() || credit.isNegative()) {
                throw new FinanceExtensionError(`Journal line #${idx + 1} cannot contain negative debit or credit amounts.`, 422, "NEGATIVE_JOURNAL_AMOUNT", { lineIndex: idx, debit: debit.toString(), credit: credit.toString() });
            }
            if (debit.gt(0) && credit.gt(0)) {
                throw new FinanceExtensionError(`Journal line #${idx + 1} cannot have both positive debit and positive credit.`, 422, "DUAL_SIDED_JOURNAL_LINE", { lineIndex: idx });
            }
            if (debit.isZero() && credit.isZero()) {
                throw new FinanceExtensionError(`Journal line #${idx + 1} must have a positive debit or credit amount.`, 422, "ZERO_VALUE_JOURNAL_LINE", { lineIndex: idx });
            }
            totalDebit = totalDebit.plus(debit);
            totalCredit = totalCredit.plus(credit);
            normalizedLines.push({
                accountId,
                debit: roundMoney(debit),
                credit: roundMoney(credit),
                type: debit.gt(0) ? "debit" : "credit",
                ...(line.description || line.notes ? { description: String(line.description || line.notes).trim() } : {}),
            });
        }
        if (totalDebit.lte(0)) {
            throw new FinanceExtensionError("Journal entry total must be greater than zero.", 422, "EMPTY_JOURNAL_TOTAL");
        }
        if (!totalDebit.equals(totalCredit)) {
            const variance = totalDebit.minus(totalCredit);
            throw new FinanceExtensionError(`Unbalanced journal entry: total debits (${totalDebit.toFixed(2)}) do not equal total credits (${totalCredit.toFixed(2)}).`, 422, "UNBALANCED_JOURNAL", {
                totalDebit: roundMoney(totalDebit),
                totalCredit: roundMoney(totalCredit),
                variance: roundMoney(variance),
            });
        }
        return {
            balanced: true,
            lineCount: normalizedLines.length,
            totalDebit: roundMoney(totalDebit),
            totalCredit: roundMoney(totalCredit),
            difference: 0,
            normalizedLines,
        };
    }
    /**
     * Computes a chronological running-balance ledger summary using Decimal.js.
     * Respects debit-normal (asset/expense: +debit -credit) and credit-normal
     * (liability/equity/revenue: +credit -debit) accounting conventions.
     */
    static computeRunningLedgerSummary(entries, options = {}) {
        if (!Array.isArray(entries)) {
            throw new FinanceExtensionError("Ledger entries must be an array.", 400, "INVALID_LEDGER_ENTRIES");
        }
        const openingBalanceDec = toDecimal(options.openingBalance ?? 0, "openingBalance");
        const perAccountMode = Boolean(options.perAccountRunningBalance);
        const indexed = entries.map((entry, originalIndex) => {
            const entryDateObj = parseDateInput(entry.entryDate, `entries[${originalIndex}].entryDate`);
            const createdAtMs = entry.createdAt
                ? parseDateInput(entry.createdAt, `entries[${originalIndex}].createdAt`).getTime()
                : entryDateObj.getTime();
            return {
                entry,
                originalIndex,
                entryDateObj,
                entryDateMs: entryDateObj.getTime(),
                createdAtMs,
            };
        });
        indexed.sort((a, b) => {
            if (a.entryDateMs !== b.entryDateMs)
                return a.entryDateMs - b.entryDateMs;
            if (a.createdAtMs !== b.createdAtMs)
                return a.createdAtMs - b.createdAtMs;
            return a.originalIndex - b.originalIndex;
        });
        let running = openingBalanceDec;
        const perAccountRunning = new Map();
        if (options.openingBalancesByAccount) {
            for (const [accKey, bal] of Object.entries(options.openingBalancesByAccount)) {
                perAccountRunning.set(accKey, toDecimal(bal, `openingBalancesByAccount.${accKey}`));
            }
        }
        let totalDebit = new decimal_js_1.default(0);
        let totalCredit = new decimal_js_1.default(0);
        let reconciledCount = 0;
        let unreconciledCount = 0;
        const rows = indexed.map(({ entry, originalIndex, entryDateObj }) => {
            const debit = toDecimal(entry.debit ?? 0, `entries[${originalIndex}].debit`);
            const credit = toDecimal(entry.credit ?? 0, `entries[${originalIndex}].credit`);
            if (debit.isNegative() || credit.isNegative()) {
                throw new FinanceExtensionError(`Ledger entry #${originalIndex + 1} cannot have negative debit or credit.`, 422, "NEGATIVE_LEDGER_AMOUNT");
            }
            const resolvedAccountType = String(options.accountType || entry.accountType || "asset").trim().toLowerCase();
            const debitNormal = isDebitNormalAccountType(resolvedAccountType);
            const delta = debitNormal ? debit.minus(credit) : credit.minus(debit);
            totalDebit = totalDebit.plus(debit);
            totalCredit = totalCredit.plus(credit);
            let rowRunning;
            if (perAccountMode) {
                const key = entry.accountId || entry.accountCode || "__default__";
                const prev = perAccountRunning.get(key) ?? new decimal_js_1.default(0);
                rowRunning = prev.plus(delta);
                perAccountRunning.set(key, rowRunning);
            }
            else {
                running = running.plus(delta);
                rowRunning = running;
            }
            const statusLower = String(entry.status || "posted").trim().toLowerCase();
            const refTypeLower = String(entry.referenceType || "").trim().toLowerCase();
            const reconciled = typeof entry.reconciled === "boolean"
                ? entry.reconciled
                : statusLower === "reconciled" ||
                    refTypeLower === "bank_reconcile" ||
                    refTypeLower === "reconciliation";
            if (reconciled)
                reconciledCount += 1;
            else
                unreconciledCount += 1;
            return {
                id: entry.id || `row-${originalIndex + 1}`,
                journalEntryId: entry.journalEntryId || null,
                entryNumber: entry.entryNumber || null,
                entryDate: entryDateObj.toISOString().slice(0, 10),
                timestamp: entryDateObj.toISOString(),
                accountId: entry.accountId || null,
                accountCode: entry.accountCode || null,
                accountName: entry.accountName || null,
                accountType: resolvedAccountType,
                normalSide: debitNormal ? "debit" : "credit",
                reference: entry.reference ?? null,
                referenceType: entry.referenceType ?? null,
                description: String(entry.description || entry.notes || entry.accountName || "Journal Line"),
                debit: roundMoney(debit),
                credit: roundMoney(credit),
                delta: roundMoney(delta),
                runningBalance: roundMoney(rowRunning),
                status: String(entry.status || "posted"),
                reconciled,
            };
        });
        const closingBalanceDec = perAccountMode
            ? openingBalanceDec.plus(totalDebit).minus(totalCredit)
            : running;
        const netMovementDec = closingBalanceDec.minus(openingBalanceDec);
        const resolvedSummaryAccountType = options.accountType
            ? String(options.accountType).trim().toLowerCase()
            : null;
        return {
            accountType: resolvedSummaryAccountType,
            normalSide: perAccountMode
                ? "mixed"
                : isDebitNormalAccountType(resolvedSummaryAccountType)
                    ? "debit"
                    : "credit",
            openingBalance: roundMoney(openingBalanceDec),
            totalDebit: roundMoney(totalDebit),
            totalCredit: roundMoney(totalCredit),
            netMovement: roundMoney(netMovementDec),
            closingBalance: roundMoney(closingBalanceDec),
            balanced: totalDebit.equals(totalCredit),
            rowCount: rows.length,
            reconciledCount,
            unreconciledCount,
            rows,
        };
    }
    /**
     * Queries tenant-scoped Prisma ChartOfAccount & JournalItem records and computes
     * exact chronological running balances (carrying forward prior period opening balances
     * when startDate is specified).
     */
    static async getTenantLedgerSummary(tenantId, options = {}) {
        const scopedTenantId = assertTenantId(tenantId);
        const startDate = options.startDate ? parseDateInput(options.startDate, "startDate", false) : undefined;
        const endDate = options.endDate ? parseDateInput(options.endDate, "endDate", true) : undefined;
        if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
            throw new FinanceExtensionError("startDate must be on or before endDate.", 400, "INVALID_DATE_RANGE");
        }
        let limit = null;
        if (options.limit !== undefined && options.limit !== null) {
            const parsedLimit = Number(options.limit);
            if (!Number.isInteger(parsedLimit) || parsedLimit <= 0 || parsedLimit > 5000) {
                throw new FinanceExtensionError("limit must be an integer between 1 and 5000.", 400, "INVALID_LIMIT");
            }
            limit = parsedLimit;
        }
        let accountMeta = null;
        const accountIdFilter = options.accountId ? options.accountId.trim() : "";
        if (accountIdFilter) {
            accountMeta = await this.ledgerProvider.findAccount(scopedTenantId, accountIdFilter);
            if (!accountMeta) {
                throw new FinanceExtensionError(`Chart of account "${accountIdFilter}" not found for tenant.`, 404, "ACCOUNT_NOT_FOUND");
            }
        }
        // Carry forward opening balance from entries strictly before startDate
        let openingBalance = new decimal_js_1.default(0);
        const openingBalancesByAccount = {};
        if (startDate) {
            const priorItems = await this.ledgerProvider.findJournalItems({
                tenantId: scopedTenantId,
                accountId: accountMeta?.id,
                beforeDate: startDate,
            });
            for (const item of priorItems) {
                const debit = toDecimal(item.debit ?? 0, "debit");
                const credit = toDecimal(item.credit ?? 0, "credit");
                const accType = accountMeta?.accountType || item.accountType;
                const delta = isDebitNormalAccountType(accType) ? debit.minus(credit) : credit.minus(debit);
                if (accountMeta) {
                    openingBalance = openingBalance.plus(delta);
                }
                else {
                    const prev = openingBalancesByAccount[item.accountId] ?? new decimal_js_1.default(0);
                    openingBalancesByAccount[item.accountId] = prev.plus(delta);
                    openingBalance = openingBalance.plus(debit).minus(credit);
                }
            }
        }
        const periodItems = await this.ledgerProvider.findJournalItems({
            tenantId: scopedTenantId,
            accountId: accountMeta?.id,
            startDate,
            endDate,
        });
        const summary = this.computeRunningLedgerSummary(periodItems, {
            accountType: accountMeta?.accountType,
            openingBalance,
            perAccountRunningBalance: !accountMeta,
            openingBalancesByAccount: !accountMeta ? openingBalancesByAccount : undefined,
        });
        const totalRows = summary.rows.length;
        const truncated = limit !== null && totalRows > limit;
        const returnedRows = truncated ? summary.rows.slice(0, limit) : summary.rows;
        return {
            ...summary,
            rows: returnedRows,
            rowCount: returnedRows.length,
            totalRows,
            truncated,
            tenantId: scopedTenantId,
            account: accountMeta,
            filters: {
                accountId: accountMeta?.id ?? null,
                startDate: startDate ? startDate.toISOString().slice(0, 10) : null,
                endDate: endDate ? endDate.toISOString().slice(0, 10) : null,
                limit,
            },
        };
    }
    // =========================================================================
    // 2. PETTY CASH IMPREST FUND
    // =========================================================================
    static async listPettyCashFunds(tenantId) {
        const scopedTenantId = assertTenantId(tenantId);
        const funds = await this.store.loadPettyCashFunds(scopedTenantId);
        return funds.filter((f) => f.tenantId === scopedTenantId);
    }
    static summarizePettyCashFunds(funds) {
        let totalImprestLimit = new decimal_js_1.default(0);
        let totalCurrentBalance = new decimal_js_1.default(0);
        let totalDisbursed = new decimal_js_1.default(0);
        let fundsNeedingReplenishment = 0;
        for (const fund of funds) {
            totalImprestLimit = totalImprestLimit.plus(new decimal_js_1.default(fund.imprestLimit));
            totalCurrentBalance = totalCurrentBalance.plus(new decimal_js_1.default(fund.currentBalance));
            totalDisbursed = totalDisbursed.plus(new decimal_js_1.default(fund.totalDisbursed));
            if (fund.needsReplenishment)
                fundsNeedingReplenishment += 1;
        }
        return {
            totalFunds: funds.length,
            totalImprestLimit: roundMoney(totalImprestLimit),
            totalCurrentBalance: roundMoney(totalCurrentBalance),
            totalDisbursed: roundMoney(totalDisbursed),
            fundsNeedingReplenishment,
        };
    }
    static async createPettyCashFund(tenantId, input, actorId) {
        const scopedTenantId = assertTenantId(tenantId);
        const name = assertNonEmptyString(input?.name, "name", "MISSING_FUND_NAME");
        const custodianEmployeeId = assertNonEmptyString(input?.custodianEmployeeId, "custodianEmployeeId", "MISSING_CUSTODIAN");
        const imprestLimitDec = toDecimal(input?.imprestLimit, "imprestLimit");
        if (imprestLimitDec.lte(0)) {
            throw new FinanceExtensionError("imprestLimit must be greater than zero.", 422, "INVALID_IMPREST_LIMIT");
        }
        const thresholdDec = input?.replenishmentThreshold !== undefined && input?.replenishmentThreshold !== null
            ? toDecimal(input.replenishmentThreshold, "replenishmentThreshold")
            : imprestLimitDec.mul("0.20");
        if (thresholdDec.isNegative() || thresholdDec.gt(imprestLimitDec)) {
            throw new FinanceExtensionError("replenishmentThreshold must be between 0 and imprestLimit.", 422, "INVALID_REPLENISHMENT_THRESHOLD");
        }
        const currency = (input?.currency ? String(input.currency).trim().toUpperCase() : "USD") || "USD";
        const now = new Date().toISOString();
        const fund = {
            id: `pcf_${crypto_1.default.randomUUID()}`,
            tenantId: scopedTenantId,
            name,
            custodianEmployeeId,
            custodianName: input?.custodianName ? String(input.custodianName).trim() : null,
            imprestLimit: roundMoney(imprestLimitDec),
            currentBalance: roundMoney(imprestLimitDec),
            totalDisbursed: 0,
            totalReplenished: 0,
            replenishmentThreshold: roundMoney(thresholdDec),
            needsReplenishment: imprestLimitDec.lte(thresholdDec),
            recommendedReplenishmentAmount: 0,
            currency,
            branchName: input?.branchName ? String(input.branchName).trim() : null,
            status: "active",
            vouchers: [],
            replenishments: [],
            createdAt: now,
            updatedAt: now,
        };
        const existing = await this.listPettyCashFunds(scopedTenantId);
        const updated = [fund, ...existing];
        await this.store.savePettyCashFunds(scopedTenantId, updated, actorId);
        return fund;
    }
    static async recordPettyCashVoucher(tenantId, fundId, input, actorId) {
        const scopedTenantId = assertTenantId(tenantId);
        const targetFundId = assertNonEmptyString(fundId, "fundId", "MISSING_FUND_ID");
        const category = assertNonEmptyString(input?.category, "category", "MISSING_VOUCHER_CATEGORY");
        const description = assertNonEmptyString(input?.description, "description", "MISSING_VOUCHER_DESCRIPTION");
        const amountDec = toDecimal(input?.amount, "amount");
        if (amountDec.lte(0)) {
            throw new FinanceExtensionError("Petty cash voucher amount must be greater than zero.", 422, "INVALID_VOUCHER_AMOUNT");
        }
        const funds = await this.listPettyCashFunds(scopedTenantId);
        const fundIdx = funds.findIndex((f) => f.id === targetFundId && f.tenantId === scopedTenantId);
        if (fundIdx === -1) {
            throw new FinanceExtensionError("Petty cash fund not found.", 404, "PETTY_CASH_FUND_NOT_FOUND");
        }
        const fund = funds[fundIdx];
        if (fund.status !== "active") {
            throw new FinanceExtensionError(`Cannot post voucher to ${fund.status} petty cash fund.`, 422, "PETTY_CASH_FUND_INACTIVE");
        }
        const currentBalDec = new decimal_js_1.default(fund.currentBalance);
        if (amountDec.gt(currentBalDec)) {
            throw new FinanceExtensionError(`Petty cash overdraft blocked: voucher amount (${amountDec.toFixed(2)}) exceeds available balance (${currentBalDec.toFixed(2)}).`, 422, "PETTY_CASH_OVERDRAFT", {
                fundId: fund.id,
                requestedAmount: roundMoney(amountDec),
                availableBalance: roundMoney(currentBalDec),
                shortfall: roundMoney(amountDec.minus(currentBalDec)),
            });
        }
        const voucherDate = input.voucherDate
            ? parseDateInput(input.voucherDate, "voucherDate").toISOString().slice(0, 10)
            : new Date().toISOString().slice(0, 10);
        const nextBalanceDec = currentBalDec.minus(amountDec);
        const nextDisbursedDec = new decimal_js_1.default(fund.totalDisbursed).plus(amountDec);
        const limitDec = new decimal_js_1.default(fund.imprestLimit);
        const thresholdDec = new decimal_js_1.default(fund.replenishmentThreshold);
        const needsReplenishment = nextBalanceDec.lte(thresholdDec);
        const recommendedReplenishmentDec = limitDec.minus(nextBalanceDec);
        const now = new Date().toISOString();
        const voucher = {
            id: `pcv_${crypto_1.default.randomUUID()}`,
            voucherNumber: `PCV-${String(fund.vouchers.length + 1).padStart(4, "0")}`,
            amount: roundMoney(amountDec),
            category,
            description,
            receiptRef: input.receiptRef ? String(input.receiptRef).trim() : null,
            voucherDate,
            paidTo: input.paidTo ? String(input.paidTo).trim() : null,
            balanceBefore: roundMoney(currentBalDec),
            balanceAfter: roundMoney(nextBalanceDec),
            recordedBy: actorId || null,
            createdAt: now,
        };
        const updatedFund = {
            ...fund,
            currentBalance: roundMoney(nextBalanceDec),
            totalDisbursed: roundMoney(nextDisbursedDec),
            needsReplenishment,
            recommendedReplenishmentAmount: recommendedReplenishmentDec.gt(0)
                ? roundMoney(recommendedReplenishmentDec)
                : 0,
            vouchers: [voucher, ...fund.vouchers],
            updatedAt: now,
        };
        funds[fundIdx] = updatedFund;
        await this.store.savePettyCashFunds(scopedTenantId, funds, actorId);
        return {
            fund: updatedFund,
            voucher,
            remainingBalance: updatedFund.currentBalance,
            needsReplenishment: updatedFund.needsReplenishment,
        };
    }
    static async replenishPettyCashFund(tenantId, fundId, input, actorId) {
        const scopedTenantId = assertTenantId(tenantId);
        const targetFundId = assertNonEmptyString(fundId, "fundId", "MISSING_FUND_ID");
        const reference = assertNonEmptyString(input?.reference, "reference", "MISSING_REPLENISHMENT_REFERENCE");
        const funds = await this.listPettyCashFunds(scopedTenantId);
        const fundIdx = funds.findIndex((f) => f.id === targetFundId && f.tenantId === scopedTenantId);
        if (fundIdx === -1) {
            throw new FinanceExtensionError("Petty cash fund not found.", 404, "PETTY_CASH_FUND_NOT_FOUND");
        }
        const fund = funds[fundIdx];
        const currentBalDec = new decimal_js_1.default(fund.currentBalance);
        const limitDec = new decimal_js_1.default(fund.imprestLimit);
        const maxTopUpDec = limitDec.minus(currentBalDec);
        if (maxTopUpDec.lte(0)) {
            throw new FinanceExtensionError("Petty cash fund is already at its imprest limit.", 422, "FUND_ALREADY_AT_IMPREST_LIMIT", {
                fundId: fund.id,
                imprestLimit: fund.imprestLimit,
                currentBalance: fund.currentBalance,
            });
        }
        let topUpDec;
        if (input.amount !== undefined && input.amount !== null && String(input.amount).trim() !== "") {
            topUpDec = toDecimal(input.amount, "amount");
            if (topUpDec.lte(0)) {
                throw new FinanceExtensionError("Replenishment amount must be greater than zero.", 422, "INVALID_REPLENISHMENT_AMOUNT");
            }
            if (topUpDec.gt(maxTopUpDec)) {
                throw new FinanceExtensionError(`Replenishment amount (${topUpDec.toFixed(2)}) would exceed imprest limit (${limitDec.toFixed(2)}). Maximum allowed top-up is ${maxTopUpDec.toFixed(2)}.`, 422, "EXCEEDS_IMPREST_LIMIT", {
                    fundId: fund.id,
                    requestedAmount: roundMoney(topUpDec),
                    maxAllowedTopUp: roundMoney(maxTopUpDec),
                    imprestLimit: fund.imprestLimit,
                });
            }
        }
        else {
            topUpDec = maxTopUpDec;
        }
        const nextBalanceDec = currentBalDec.plus(topUpDec);
        const nextTotalReplenishedDec = new decimal_js_1.default(fund.totalReplenished).plus(topUpDec);
        const thresholdDec = new decimal_js_1.default(fund.replenishmentThreshold);
        const remainingGapDec = limitDec.minus(nextBalanceDec);
        const now = new Date().toISOString();
        const replenishment = {
            id: `pcr_${crypto_1.default.randomUUID()}`,
            amount: roundMoney(topUpDec),
            reference,
            notes: input.notes ? String(input.notes).trim() : null,
            balanceBefore: roundMoney(currentBalDec),
            balanceAfter: roundMoney(nextBalanceDec),
            replenishedBy: actorId || null,
            createdAt: now,
        };
        const updatedFund = {
            ...fund,
            currentBalance: roundMoney(nextBalanceDec),
            totalReplenished: roundMoney(nextTotalReplenishedDec),
            needsReplenishment: nextBalanceDec.lte(thresholdDec),
            recommendedReplenishmentAmount: remainingGapDec.gt(0) ? roundMoney(remainingGapDec) : 0,
            replenishments: [replenishment, ...fund.replenishments],
            updatedAt: now,
        };
        funds[fundIdx] = updatedFund;
        await this.store.savePettyCashFunds(scopedTenantId, funds, actorId);
        return {
            fund: updatedFund,
            replenishment,
            replenishedAmount: replenishment.amount,
            newBalance: updatedFund.currentBalance,
        };
    }
    // =========================================================================
    // 3. ASSET BORROW & RENT LIFECYCLE
    // =========================================================================
    static async listAssetRentals(tenantId, filters = {}) {
        const scopedTenantId = assertTenantId(tenantId);
        const rentals = await this.store.loadAssetRentals(scopedTenantId);
        const now = new Date();
        return rentals
            .filter((r) => {
            if (r.tenantId !== scopedTenantId)
                return false;
            if (filters.status && r.status !== filters.status)
                return false;
            if (filters.assetId && r.assetId !== filters.assetId.trim())
                return false;
            if (filters.borrowerId && r.borrowerId !== filters.borrowerId.trim())
                return false;
            if (filters.borrowerType && r.borrowerType !== filters.borrowerType)
                return false;
            return true;
        })
            .map((r) => {
            if (r.status === "checked_out") {
                const liveOverdueDays = calculateOverdueDays(parseDateInput(r.dueDate, "dueDate"), now);
                return {
                    ...r,
                    overdueDays: liveOverdueDays,
                    isOverdue: liveOverdueDays > 0,
                };
            }
            return {
                ...r,
                isOverdue: false,
            };
        })
            .sort((a, b) => new Date(b.checkedOutAt).getTime() - new Date(a.checkedOutAt).getTime());
    }
    static summarizeAssetRentals(rentals) {
        let activeCheckouts = 0;
        let returnedCount = 0;
        let overdueActiveCount = 0;
        let totalFeesCollected = new decimal_js_1.default(0);
        let totalDepositsHeld = new decimal_js_1.default(0);
        for (const r of rentals) {
            if (r.status === "checked_out") {
                activeCheckouts += 1;
                if (r.isOverdue)
                    overdueActiveCount += 1;
                totalDepositsHeld = totalDepositsHeld.plus(new decimal_js_1.default(r.depositAmount));
            }
            else {
                returnedCount += 1;
                totalFeesCollected = totalFeesCollected.plus(new decimal_js_1.default(r.totalCharges));
            }
        }
        return {
            totalRentals: rentals.length,
            activeCheckouts,
            returnedCount,
            overdueActiveCount,
            totalFeesCollected: roundMoney(totalFeesCollected),
            totalDepositsHeld: roundMoney(totalDepositsHeld),
        };
    }
    static async checkoutAsset(tenantId, input, actorId) {
        const scopedTenantId = assertTenantId(tenantId);
        const assetId = assertNonEmptyString(input?.assetId, "assetId", "MISSING_ASSET_ID");
        const assetName = assertNonEmptyString(input?.assetName, "assetName", "MISSING_ASSET_NAME");
        const borrowerId = assertNonEmptyString(input?.borrowerId, "borrowerId", "MISSING_BORROWER_ID");
        const borrowerName = assertNonEmptyString(input?.borrowerName, "borrowerName", "MISSING_BORROWER_NAME");
        const borrowerType = input?.borrowerType;
        if (borrowerType !== "employee" && borrowerType !== "customer") {
            throw new FinanceExtensionError('borrowerType must be either "employee" or "customer".', 400, "INVALID_BORROWER_TYPE");
        }
        const dueDateObj = parseDateInput(input?.dueDate, "dueDate");
        const checkedOutAtObj = input?.checkedOutAt
            ? parseDateInput(input.checkedOutAt, "checkedOutAt")
            : new Date();
        if (input?.checkedOutAt && toUtcDayNumber(dueDateObj) < toUtcDayNumber(checkedOutAtObj)) {
            throw new FinanceExtensionError("dueDate cannot be earlier than checkedOutAt.", 422, "INVALID_RENTAL_DATES");
        }
        const dailyRateDec = toDecimal(input?.dailyRate ?? 0, "dailyRate");
        if (dailyRateDec.isNegative()) {
            throw new FinanceExtensionError("dailyRate cannot be negative.", 422, "NEGATIVE_DAILY_RATE");
        }
        const depositDec = toDecimal(input?.depositAmount ?? 0, "depositAmount");
        if (depositDec.isNegative()) {
            throw new FinanceExtensionError("depositAmount cannot be negative.", 422, "NEGATIVE_DEPOSIT_AMOUNT");
        }
        const existing = await this.store.loadAssetRentals(scopedTenantId);
        const scopedExisting = existing.filter((r) => r.tenantId === scopedTenantId);
        const activeConflict = scopedExisting.find((r) => r.assetId === assetId && r.status === "checked_out");
        if (activeConflict) {
            throw new FinanceExtensionError(`Asset "${activeConflict.assetName}" (${activeConflict.assetId}) is already checked out to ${activeConflict.borrowerName}.`, 409, "ASSET_ALREADY_CHECKED_OUT", {
                assetId: activeConflict.assetId,
                activeRentalId: activeConflict.id,
                currentBorrowerId: activeConflict.borrowerId,
                currentBorrowerName: activeConflict.borrowerName,
                dueDate: activeConflict.dueDate,
            });
        }
        const now = new Date().toISOString();
        const rental = {
            id: `ar_${crypto_1.default.randomUUID()}`,
            tenantId: scopedTenantId,
            assetId,
            assetName,
            borrowerType,
            borrowerId,
            borrowerName,
            checkedOutAt: checkedOutAtObj.toISOString(),
            dueDate: dueDateObj.toISOString(),
            dailyRate: roundMoney(dailyRateDec),
            depositAmount: roundMoney(depositDec),
            status: "checked_out",
            notes: input.notes ? String(input.notes).trim() : null,
            checkedOutBy: actorId || null,
            returnedAt: null,
            returnedBy: null,
            condition: null,
            returnNotes: null,
            overdueDays: 0,
            overdueFee: 0,
            lateFee: 0,
            damageFee: 0,
            totalCharges: 0,
            depositRefund: null,
            balanceDue: 0,
            isOverdue: false,
            createdAt: now,
            updatedAt: now,
        };
        await this.store.saveAssetRentals(scopedTenantId, [rental, ...scopedExisting], actorId);
        return rental;
    }
    static async returnAsset(tenantId, rentalId, input, actorId) {
        const scopedTenantId = assertTenantId(tenantId);
        const targetRentalId = assertNonEmptyString(rentalId, "rentalId", "MISSING_RENTAL_ID");
        const condition = input?.condition;
        if (condition !== "good" && condition !== "damaged" && condition !== "lost") {
            throw new FinanceExtensionError('condition must be one of "good", "damaged", or "lost".', 400, "INVALID_RETURN_CONDITION");
        }
        const returnedAtObj = input?.returnedAt
            ? parseDateInput(input.returnedAt, "returnedAt")
            : new Date();
        const damageFeeDec = toDecimal(input?.damageFee ?? 0, "damageFee");
        if (damageFeeDec.isNegative()) {
            throw new FinanceExtensionError("damageFee cannot be negative.", 422, "NEGATIVE_DAMAGE_FEE");
        }
        const rentals = await this.store.loadAssetRentals(scopedTenantId);
        const scopedRentals = rentals.filter((r) => r.tenantId === scopedTenantId);
        const idx = scopedRentals.findIndex((r) => r.id === targetRentalId);
        if (idx === -1) {
            throw new FinanceExtensionError("Asset rental record not found.", 404, "ASSET_RENTAL_NOT_FOUND");
        }
        const rental = scopedRentals[idx];
        if (rental.status === "returned") {
            throw new FinanceExtensionError(`Asset rental ${rental.id} has already been returned.`, 409, "ASSET_ALREADY_RETURNED");
        }
        const dueDateObj = parseDateInput(rental.dueDate, "dueDate");
        const overdueDays = calculateOverdueDays(dueDateObj, returnedAtObj);
        const dailyRateDec = new decimal_js_1.default(rental.dailyRate);
        const depositDec = new decimal_js_1.default(rental.depositAmount);
        const overdueFeeDec = dailyRateDec.mul(overdueDays).toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const roundedDamageDec = damageFeeDec.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const totalChargesDec = overdueFeeDec.plus(roundedDamageDec).toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const netDepositDelta = depositDec.minus(totalChargesDec);
        const depositRefundDec = netDepositDelta.gt(0)
            ? netDepositDelta.toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP)
            : new decimal_js_1.default(0);
        const balanceDueDec = netDepositDelta.lt(0)
            ? netDepositDelta.abs().toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP)
            : new decimal_js_1.default(0);
        const overdueFee = roundMoney(overdueFeeDec);
        const now = new Date().toISOString();
        const updatedRental = {
            ...rental,
            status: "returned",
            returnedAt: returnedAtObj.toISOString(),
            returnedBy: actorId || null,
            condition,
            returnNotes: input.notes ? String(input.notes).trim() : null,
            overdueDays,
            overdueFee,
            lateFee: overdueFee,
            damageFee: roundMoney(roundedDamageDec),
            totalCharges: roundMoney(totalChargesDec),
            depositRefund: roundMoney(depositRefundDec),
            balanceDue: roundMoney(balanceDueDec),
            isOverdue: false,
            updatedAt: now,
        };
        scopedRentals[idx] = updatedRental;
        await this.store.saveAssetRentals(scopedTenantId, scopedRentals, actorId);
        return updatedRental;
    }
}
exports.FinanceExtensionsService = FinanceExtensionsService;
// Standalone named exports delegating to FinanceExtensionsService
exports.validateBalancedJournalLines = FinanceExtensionsService.validateBalancedJournalLines.bind(FinanceExtensionsService);
exports.computeRunningLedgerSummary = FinanceExtensionsService.computeRunningLedgerSummary.bind(FinanceExtensionsService);
exports.getTenantLedgerSummary = FinanceExtensionsService.getTenantLedgerSummary.bind(FinanceExtensionsService);
exports.listPettyCashFunds = FinanceExtensionsService.listPettyCashFunds.bind(FinanceExtensionsService);
exports.createPettyCashFund = FinanceExtensionsService.createPettyCashFund.bind(FinanceExtensionsService);
exports.recordPettyCashVoucher = FinanceExtensionsService.recordPettyCashVoucher.bind(FinanceExtensionsService);
exports.replenishPettyCashFund = FinanceExtensionsService.replenishPettyCashFund.bind(FinanceExtensionsService);
exports.listAssetRentals = FinanceExtensionsService.listAssetRentals.bind(FinanceExtensionsService);
exports.checkoutAsset = FinanceExtensionsService.checkoutAsset.bind(FinanceExtensionsService);
exports.returnAsset = FinanceExtensionsService.returnAsset.bind(FinanceExtensionsService);
