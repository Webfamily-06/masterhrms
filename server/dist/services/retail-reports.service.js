"use strict";
/**
 * Retail & POS Analytics Reports Engine (13+ DreamsPOS Parity Reports)
 *
 * Registered cleanly inside the existing Smart Reports engine (`smart-reports.routes.ts`
 * & `/smart-reports/[reportId]`) with zero report-page duplication.
 *
 * Authorization model:
 *   - Core Retail Reports (`RETAIL_COMMERCE_REPORT_IDS`) are authorized under core `commerce`
 *     module + role/permission checks so front-counter Cashiers (`sales-returns`, `receivables-aging`)
 *     and Store Managers (all retail reports) never hit an add-on paywall.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.RetailReportsService = exports.RETAIL_REPORT_IDS = exports.RETAIL_REPORT_CATALOGUE = void 0;
const prisma_1 = require("../prisma");
const retail_schema_guard_1 = require("../lib/retail-schema-guard");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
exports.RETAIL_REPORT_CATALOGUE = [
    {
        id: "best-sellers",
        title: "Best Sellers Report",
        category: "Sales & POS",
        badge: "Retail",
        description: "Ranked top-selling products by net units sold after returns",
        route: "/smart-reports/best-sellers",
        icon: "trending-up",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "manager", "finance_manager"],
    },
    {
        id: "sales-by-payment-method",
        title: "Sales by Payment Method",
        category: "Sales & POS",
        badge: "Retail",
        description: "Tender comparison showing Sold vs Collected vs Due per payment method",
        route: "/smart-reports/sales-by-payment-method",
        icon: "wallet",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "finance_manager", "accountant", "manager"],
    },
    {
        id: "sales-by-cashier",
        title: "Sales by Cashier",
        category: "Staff & Operations",
        badge: "Retail",
        description: "Staff checkout performance ranked by total sales, orders, and average basket size",
        route: "/smart-reports/sales-by-cashier",
        icon: "users",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "manager"],
    },
    {
        id: "sales-by-store",
        title: "Sales by Store & Warehouse",
        category: "Business Analytics",
        badge: "Retail",
        description: "Side-by-side revenue, order volume, and collection performance across retail locations",
        route: "/smart-reports/sales-by-store",
        icon: "store",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "finance_manager", "manager"],
    },
    {
        id: "hourly-sales",
        title: "Hourly Sales Report",
        category: "Business Analytics",
        badge: "Retail",
        description: "Peak-hour order traffic and revenue distribution across 24 hours",
        route: "/smart-reports/hourly-sales",
        icon: "clock",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "manager"],
    },
    {
        id: "annual-sales-yoy",
        title: "Annual Sales Report (YoY)",
        category: "Business Analytics",
        badge: "Retail",
        description: "Month-by-month multi-year sales revenue comparison and YoY change",
        route: "/smart-reports/annual-sales-yoy",
        icon: "bar-chart",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "finance_manager", "manager"],
    },
    {
        id: "sales-returns",
        title: "Sales Returns Report",
        category: "Sales & POS",
        badge: "Cashier Allowed",
        description: "Most returned products, refund progress, and pending credit obligations",
        route: "/smart-reports/sales-returns",
        icon: "receipt",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "cashier", "finance_manager", "manager"],
    },
    {
        id: "receivables-aging",
        title: "Receivables Aging Report",
        category: "Customer Reports",
        badge: "Cashier Allowed",
        description: "Unpaid customer invoices bucketed by age (0–30d, 31–60d, 61–90d, Over 90d)",
        route: "/smart-reports/receivables-aging",
        icon: "receipt",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "sales_manager", "cashier", "finance_manager", "accountant", "manager"],
    },
    {
        id: "purchase-orders-report",
        title: "Purchase Orders Report",
        category: "Purchases & Suppliers",
        badge: "Retail",
        description: "Procurement status breakdown across Draft, Ordered, Received, and Cancelled POs",
        route: "/smart-reports/purchase-orders-report",
        icon: "shopping-bag",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "inventory_manager", "finance_manager", "manager"],
    },
    {
        id: "purchase-returns-report",
        title: "Purchase Returns Report",
        category: "Purchases & Suppliers",
        badge: "Retail",
        description: "Goods sent back to suppliers, refund credits owed, and settlement tracking",
        route: "/smart-reports/purchase-returns-report",
        icon: "shopping-bag",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "inventory_manager", "finance_manager", "manager"],
    },
    {
        id: "supplier-due-aging",
        title: "Supplier Due Aging Report",
        category: "Purchases & Suppliers",
        badge: "Retail",
        description: "Outstanding supplier payables offset by purchase-return credits and aging buckets",
        route: "/smart-reports/supplier-due-aging",
        icon: "shopping-bag",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "finance_manager", "accountant", "manager"],
    },
    {
        id: "stock-valuation-dead-stock",
        title: "Stock Valuation & 90d Dead Stock",
        category: "Inventory & Products",
        badge: "Retail",
        description: "Cost and retail inventory valuation with 90-day non-moving dead-stock identification",
        route: "/smart-reports/stock-valuation-dead-stock",
        icon: "package",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "inventory_manager", "finance_manager", "manager"],
    },
    {
        id: "stock-history-ledger",
        title: "Stock History & Sold Stock Ledger",
        category: "Inventory & Products",
        badge: "Retail",
        description: "Product-level Opening, Stock In, Sold (net), Adjusted Out, and Closing quantities",
        route: "/smart-reports/stock-history-ledger",
        icon: "package",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "inventory_manager", "manager"],
    },
    {
        id: "product-expiry-report",
        title: "Product Expiry & Low Stock Report",
        category: "Inventory & Products",
        badge: "Retail",
        description: "Expired batches, expiring-soon items (30d window), and SKUs below alert thresholds",
        route: "/smart-reports/product-expiry-report",
        icon: "package",
        roles: ["super_admin", "admin", "tenant_admin", "workspace_admin", "store_manager", "inventory_manager", "manager"],
    },
];
exports.RETAIL_REPORT_IDS = new Set(exports.RETAIL_REPORT_CATALOGUE.map((r) => r.id));
function parseDateRange(filters) {
    const period = String(filters?.period || "").toLowerCase();
    const now = new Date();
    if (filters?.startDate || filters?.endDate) {
        const range = {};
        if (filters.startDate)
            range.gte = new Date(String(filters.startDate));
        if (filters.endDate)
            range.lte = new Date(String(filters.endDate));
        return range;
    }
    if (period === "today") {
        const start = new Date(now);
        start.setHours(0, 0, 0, 0);
        return { gte: start };
    }
    if (period === "yesterday") {
        const start = new Date(now);
        start.setDate(start.getDate() - 1);
        start.setHours(0, 0, 0, 0);
        const end = new Date(start);
        end.setHours(23, 59, 59, 999);
        return { gte: start, lte: end };
    }
    if (period === "last_7_days" || period === "this_week") {
        return { gte: new Date(now.getTime() - 7 * 86400000) };
    }
    if (period === "this_month") {
        return { gte: new Date(now.getFullYear(), now.getMonth(), 1) };
    }
    if (period === "last_month") {
        return {
            gte: new Date(now.getFullYear(), now.getMonth() - 1, 1),
            lte: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999),
        };
    }
    return undefined;
}
function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
}
class RetailReportsService {
    static isRetailReport(reportId) {
        return exports.RETAIL_REPORT_IDS.has(reportId);
    }
    static getRetailReportRolesMap() {
        const out = {};
        for (const r of exports.RETAIL_REPORT_CATALOGUE) {
            out[r.id] = [...r.roles];
        }
        return out;
    }
    static async getRetailCatalogueCards(tenantId) {
        const [salesCount, returnsCount, purchasesCount, productsCount] = await Promise.all([
            prisma.sale.count({ where: { tenantId } }),
            prisma.salesReturn.count({ where: { tenantId } }),
            prisma.purchase.count({ where: { tenantId } }),
            prisma.product.count({ where: { tenantId, isActive: true } }),
        ]);
        return exports.RETAIL_REPORT_CATALOGUE.map((def) => {
            let count = salesCount;
            let stats = `${salesCount} Sales Analyzed`;
            if (def.id === "sales-returns") {
                count = returnsCount;
                stats = `${returnsCount} Sales Returns`;
            }
            else if (def.id.includes("purchase") || def.id.includes("supplier")) {
                count = purchasesCount;
                stats = `${purchasesCount} Purchase Records`;
            }
            else if (def.id.includes("stock") || def.id.includes("expiry")) {
                count = productsCount;
                stats = `${productsCount} Active Products`;
            }
            return {
                id: def.id,
                title: def.title,
                category: def.category,
                badge: def.badge,
                description: def.description,
                count,
                stats,
                route: def.route,
                icon: def.icon,
            };
        });
    }
    static async generateReport(reportId, tenantId, filters = {}) {
        const dateRange = parseDateRange(filters);
        const warehouseId = filters?.warehouseId && filters.warehouseId !== "all" ? String(filters.warehouseId) : undefined;
        const allowedWhs = Array.isArray(filters?.allowedWarehouseIds) && filters.allowedWarehouseIds.length > 0
            ? filters.allowedWarehouseIds
            : undefined;
        const whFilter = warehouseId ? warehouseId : allowedWhs ? { in: allowedWhs } : undefined;
        switch (reportId) {
            case "best-sellers": {
                const saleWhere = { tenantId, paymentStatus: { not: "cancelled" } };
                if (dateRange)
                    saleWhere.date = dateRange;
                if (whFilter)
                    saleWhere.warehouseId = whFilter;
                const [saleDetails, returnDetails] = await Promise.all([
                    prisma.saleDetail.findMany({
                        where: { sale: saleWhere },
                        include: { product: { include: { category: true, brand: true } } },
                    }),
                    prisma.salesReturnDetail.findMany({
                        where: { salesReturn: { tenantId, ...(dateRange ? { returnDate: dateRange } : {}), ...(whFilter ? { warehouseId: whFilter } : {}) } },
                    }),
                ]);
                const retQtyMap = new Map();
                const retValMap = new Map();
                for (const r of returnDetails) {
                    retQtyMap.set(r.productId, (retQtyMap.get(r.productId) || 0) + Number(r.quantity || 0));
                    retValMap.set(r.productId, (retValMap.get(r.productId) || 0) + Number(r.subtotal || 0));
                }
                const agg = new Map();
                for (const d of saleDetails) {
                    const cur = agg.get(d.productId) || {
                        productId: d.productId,
                        product: d.productName,
                        sku: d.sku || d.product?.sku || "",
                        category: d.product?.category?.name || "General",
                        brand: d.product?.brand?.name || "-",
                        grossQty: 0,
                        returnedQty: retQtyMap.get(d.productId) || 0,
                        grossRevenue: 0,
                        returnedValue: retValMap.get(d.productId) || 0,
                    };
                    cur.grossQty += Number(d.quantity || 0);
                    cur.grossRevenue += Number(d.subtotal || 0);
                    agg.set(d.productId, cur);
                }
                const records = Array.from(agg.values())
                    .map((r) => ({
                    product: r.product,
                    sku: r.sku,
                    category: r.category,
                    brand: r.brand,
                    grossQtySold: r.grossQty,
                    returnedQty: r.returnedQty,
                    netQtySold: Math.max(0, r.grossQty - r.returnedQty),
                    netRevenue: round2(Math.max(0, r.grossRevenue - r.returnedValue)),
                }))
                    .sort((a, b) => b.netQtySold - a.netQtySold);
                return {
                    metrics: {
                        skusSold: records.length,
                        totalNetUnits: records.reduce((s, r) => s + r.netQtySold, 0),
                        totalNetRevenue: round2(records.reduce((s, r) => s + r.netRevenue, 0)),
                        topProduct: records[0]?.product || "—",
                    },
                    records,
                };
            }
            case "sales-by-payment-method": {
                const where = { tenantId, paymentStatus: { not: "cancelled" } };
                if (dateRange)
                    where.date = dateRange;
                if (whFilter)
                    where.warehouseId = whFilter;
                const sales = await prisma.sale.findMany({ where, include: { payments: true } });
                const byMethod = new Map();
                for (const s of sales) {
                    const m = s.paymentMethod || "Cash";
                    const cur = byMethod.get(m) || { method: m, orders: 0, sold: 0, collected: 0, due: 0 };
                    cur.orders++;
                    cur.sold += Number(s.total || 0);
                    cur.collected += Number(s.paidAmount || 0);
                    cur.due += Math.max(0, Number(s.total || 0) - Number(s.paidAmount || 0));
                    byMethod.set(m, cur);
                }
                const records = Array.from(byMethod.values())
                    .map((r) => ({ ...r, sold: round2(r.sold), collected: round2(r.collected), due: round2(r.due) }))
                    .sort((a, b) => b.sold - a.sold);
                return {
                    metrics: {
                        methodsCount: records.length,
                        totalSold: round2(records.reduce((s, r) => s + r.sold, 0)),
                        totalCollected: round2(records.reduce((s, r) => s + r.collected, 0)),
                        totalDue: round2(records.reduce((s, r) => s + r.due, 0)),
                    },
                    records,
                };
            }
            case "sales-by-cashier": {
                const where = { tenantId, paymentStatus: { not: "cancelled" } };
                if (dateRange)
                    where.date = dateRange;
                if (whFilter)
                    where.warehouseId = whFilter;
                const sales = await prisma.sale.findMany({ where });
                const map = new Map();
                for (const s of sales) {
                    const name = s.cashierName || "System Cashier";
                    const cur = map.get(name) || { cashier: name, orders: 0, totalSales: 0, collected: 0, discounts: 0 };
                    cur.orders++;
                    cur.totalSales += Number(s.total || 0);
                    cur.collected += Number(s.paidAmount || 0);
                    cur.discounts += Number(s.discountAmt || 0);
                    map.set(name, cur);
                }
                const records = Array.from(map.values())
                    .map((r) => ({
                    cashier: r.cashier,
                    orders: r.orders,
                    totalSales: round2(r.totalSales),
                    collected: round2(r.collected),
                    discountsGiven: round2(r.discounts),
                    avgBasketSize: r.orders > 0 ? round2(r.totalSales / r.orders) : 0,
                }))
                    .sort((a, b) => b.totalSales - a.totalSales);
                return {
                    metrics: {
                        activeCashiers: records.length,
                        totalOrders: records.reduce((s, r) => s + r.orders, 0),
                        totalRevenue: round2(records.reduce((s, r) => s + r.totalSales, 0)),
                        topCashier: records[0]?.cashier || "—",
                    },
                    records,
                };
            }
            case "sales-by-store": {
                const where = { tenantId, paymentStatus: { not: "cancelled" } };
                if (dateRange)
                    where.date = dateRange;
                if (whFilter)
                    where.warehouseId = whFilter;
                const sales = await prisma.sale.findMany({ where, include: { warehouse: true } });
                const map = new Map();
                for (const s of sales) {
                    const label = s.warehouse?.name || "Main Store";
                    const cur = map.get(label) || { store: label, orders: 0, revenue: 0, collected: 0, due: 0, tax: 0 };
                    cur.orders++;
                    cur.revenue += Number(s.total || 0);
                    cur.collected += Number(s.paidAmount || 0);
                    cur.due += Math.max(0, Number(s.total || 0) - Number(s.paidAmount || 0));
                    cur.tax += Number(s.totalTax || 0);
                    map.set(label, cur);
                }
                const records = Array.from(map.values())
                    .map((r) => ({
                    store: r.store,
                    orders: r.orders,
                    revenue: round2(r.revenue),
                    collected: round2(r.collected),
                    due: round2(r.due),
                    taxCollected: round2(r.tax),
                }))
                    .sort((a, b) => b.revenue - a.revenue);
                return {
                    metrics: {
                        locations: records.length,
                        totalRevenue: round2(records.reduce((s, r) => s + r.revenue, 0)),
                        totalOrders: records.reduce((s, r) => s + r.orders, 0),
                        topLocation: records[0]?.store || "—",
                    },
                    records,
                };
            }
            case "hourly-sales": {
                const where = { tenantId, paymentStatus: { not: "cancelled" } };
                if (dateRange)
                    where.date = dateRange;
                if (whFilter)
                    where.warehouseId = whFilter;
                const sales = await prisma.sale.findMany({ where, select: { createdAt: true, total: true } });
                const buckets = Array.from({ length: 24 }, (_, hr) => ({
                    hour: `${String(hr).padStart(2, "0")}:00 – ${String((hr + 1) % 24).padStart(2, "0")}:00`,
                    orders: 0,
                    revenue: 0,
                }));
                for (const s of sales) {
                    const h = new Date(s.createdAt).getHours();
                    buckets[h].orders++;
                    buckets[h].revenue = round2(buckets[h].revenue + Number(s.total || 0));
                }
                const peak = [...buckets].sort((a, b) => b.revenue - a.revenue)[0];
                return {
                    metrics: {
                        totalOrders: sales.length,
                        totalRevenue: round2(buckets.reduce((s, b) => s + b.revenue, 0)),
                        peakHour: peak?.hour || "—",
                        peakRevenue: peak?.revenue || 0,
                    },
                    records: buckets.map((b) => ({
                        ...b,
                        avgTicket: b.orders > 0 ? round2(b.revenue / b.orders) : 0,
                    })),
                };
            }
            case "annual-sales-yoy": {
                const where = { tenantId, paymentStatus: { not: "cancelled" } };
                if (whFilter)
                    where.warehouseId = whFilter;
                const sales = await prisma.sale.findMany({ where, select: { date: true, total: true } });
                const curYear = new Date().getFullYear();
                const years = [curYear - 3, curYear - 2, curYear - 1, curYear];
                const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
                const table = months.map((m) => {
                    const row = { month: m };
                    for (const y of years)
                        row[String(y)] = 0;
                    return row;
                });
                for (const s of sales) {
                    const d = new Date(s.date);
                    const y = d.getFullYear();
                    const m = d.getMonth();
                    if (years.includes(y)) {
                        table[m][String(y)] = round2(table[m][String(y)] + Number(s.total || 0));
                    }
                }
                const records = table.map((row) => {
                    const prev = Number(row[String(curYear - 1)] || 0);
                    const curr = Number(row[String(curYear)] || 0);
                    const yoyPct = prev > 0 ? `${(((curr - prev) / prev) * 100).toFixed(1)}%` : curr > 0 ? "+100%" : "0.0%";
                    return { ...row, yoyChange: yoyPct };
                });
                const totalCurr = round2(records.reduce((s, r) => s + Number(r[String(curYear)] || 0), 0));
                const totalPrev = round2(records.reduce((s, r) => s + Number(r[String(curYear - 1)] || 0), 0));
                return {
                    metrics: {
                        currentYear: curYear,
                        currentYearSales: totalCurr,
                        previousYearSales: totalPrev,
                        yoyGrowthPct: totalPrev > 0 ? round2(((totalCurr - totalPrev) / totalPrev) * 100) : 0,
                    },
                    records,
                };
            }
            case "sales-returns": {
                const where = { tenantId };
                if (dateRange)
                    where.returnDate = dateRange;
                if (whFilter)
                    where.warehouseId = whFilter;
                const returns = await prisma.salesReturn.findMany({
                    where,
                    include: { customer: true, sale: true, details: true, creditNote: true },
                    orderBy: { returnDate: "desc" },
                    take: 300,
                });
                const totalVal = returns.reduce((s, r) => s + Number(r.totalAmount || 0), 0);
                const refundedCount = returns.filter((r) => ["approved", "completed", "refunded"].includes(r.status.toLowerCase())).length;
                return {
                    metrics: {
                        returnsCount: returns.length,
                        returnedValue: round2(totalVal),
                        refundedCount,
                        pendingCount: returns.length - refundedCount,
                    },
                    records: returns.map((r) => ({
                        returnNumber: r.returnNumber,
                        originalInvoice: r.sale?.invoiceNo || "—",
                        customer: r.customer?.name || r.sale?.customerName || "Walk-in Customer",
                        date: r.returnDate.toISOString().slice(0, 10),
                        itemsCount: r.details.length,
                        totalAmount: round2(Number(r.totalAmount)),
                        reason: r.reason || "—",
                        status: r.status,
                    })),
                };
            }
            case "receivables-aging": {
                const where = { tenantId, paymentStatus: { in: ["unpaid", "partial"] } };
                if (whFilter)
                    where.warehouseId = whFilter;
                const openSales = await prisma.sale.findMany({ where, include: { customer: true } });
                const now = Date.now();
                const byCustomer = new Map();
                for (const s of openSales) {
                    const due = Math.max(0, Number(s.total) - Number(s.paidAmount));
                    if (due <= 0.009)
                        continue;
                    const ageDays = Math.floor((now - new Date(s.date).getTime()) / 86400000);
                    const key = s.customerId || s.customerName || "Walk-in Customer";
                    const cur = byCustomer.get(key) || {
                        customer: s.customer?.name || s.customerName || "Walk-in Customer",
                        openSales: 0,
                        bucket0_30: 0,
                        bucket31_60: 0,
                        bucket61_90: 0,
                        bucket90Plus: 0,
                        outstanding: 0,
                        oldestDays: 0,
                    };
                    cur.openSales++;
                    cur.outstanding += due;
                    cur.oldestDays = Math.max(cur.oldestDays, ageDays);
                    if (ageDays <= 30)
                        cur.bucket0_30 += due;
                    else if (ageDays <= 60)
                        cur.bucket31_60 += due;
                    else if (ageDays <= 90)
                        cur.bucket61_90 += due;
                    else
                        cur.bucket90Plus += due;
                    byCustomer.set(key, cur);
                }
                const records = Array.from(byCustomer.values())
                    .map((r) => ({
                    customer: r.customer,
                    openSales: r.openSales,
                    days0To30: round2(r.bucket0_30),
                    days31To60: round2(r.bucket31_60),
                    days61To90: round2(r.bucket61_90),
                    over90Days: round2(r.bucket90Plus),
                    outstanding: round2(r.outstanding),
                    oldestDays: r.oldestDays,
                }))
                    .sort((a, b) => b.outstanding - a.outstanding);
                return {
                    metrics: {
                        customersOwing: records.length,
                        totalOutstanding: round2(records.reduce((s, r) => s + r.outstanding, 0)),
                        over90DaysTotal: round2(records.reduce((s, r) => s + r.over90Days, 0)),
                        openInvoices: records.reduce((s, r) => s + r.openSales, 0),
                    },
                    records,
                };
            }
            case "purchase-orders-report": {
                const where = { tenantId };
                if (dateRange)
                    where.date = dateRange;
                if (whFilter)
                    where.warehouseId = whFilter;
                const pos = await prisma.purchase.findMany({ where, include: { supplier: true, warehouse: true }, orderBy: { date: "desc" } });
                return {
                    metrics: {
                        totalOrders: pos.length,
                        totalValue: round2(pos.reduce((s, p) => s + Number(p.total || 0), 0)),
                        totalPaid: round2(pos.reduce((s, p) => s + Number(p.paidAmount || 0), 0)),
                        outstanding: round2(pos.reduce((s, p) => s + Math.max(0, Number(p.total) - Number(p.paidAmount)), 0)),
                    },
                    records: pos.map((p) => ({
                        reference: p.purchaseNo,
                        supplier: p.supplier?.name || "Supplier",
                        warehouse: p.warehouse?.name || "Main Warehouse",
                        date: p.date.toISOString().slice(0, 10),
                        status: p.status,
                        total: round2(Number(p.total)),
                        paid: round2(Number(p.paidAmount)),
                        owed: round2(Math.max(0, Number(p.total) - Number(p.paidAmount))),
                    })),
                };
            }
            case "purchase-returns-report": {
                const where = { tenantId };
                if (dateRange)
                    where.returnDate = dateRange;
                if (whFilter)
                    where.warehouseId = whFilter;
                const list = await prisma.purchaseReturn.findMany({
                    where,
                    include: { supplier: true, purchase: true, details: true },
                    orderBy: { returnDate: "desc" },
                });
                return {
                    metrics: {
                        returnsCount: list.length,
                        totalReturnedValue: round2(list.reduce((s, r) => s + Number(r.totalAmount || 0), 0)),
                        settledCount: list.filter((r) => ["completed", "approved", "refunded"].includes(r.status.toLowerCase())).length,
                    },
                    records: list.map((r) => ({
                        returnNumber: r.returnNumber,
                        purchaseNo: r.purchase?.purchaseNo || "—",
                        supplier: r.supplier?.name || "Supplier",
                        date: r.returnDate.toISOString().slice(0, 10),
                        units: r.details.reduce((s, d) => s + Number(d.quantity || 0), 0),
                        value: round2(Number(r.totalAmount)),
                        status: r.status,
                    })),
                };
            }
            case "supplier-due-aging": {
                const [purchases, returns] = await Promise.all([
                    prisma.purchase.findMany({
                        where: { tenantId, status: { not: "cancelled" }, ...(whFilter ? { warehouseId: whFilter } : {}) },
                        include: { supplier: true },
                    }),
                    prisma.purchaseReturn.findMany({ where: { tenantId } }),
                ]);
                const retBySupplier = new Map();
                for (const r of returns) {
                    if (r.supplierId)
                        retBySupplier.set(r.supplierId, (retBySupplier.get(r.supplierId) || 0) + Number(r.totalAmount || 0));
                }
                const now = Date.now();
                const bySup = new Map();
                for (const p of purchases) {
                    const key = p.supplierId || "unknown";
                    const cur = bySup.get(key) || {
                        supplier: p.supplier?.name || "Unassigned Supplier",
                        openPurchases: 0,
                        purchaseValue: 0,
                        paid: 0,
                        outstanding: 0,
                        returnCredit: p.supplierId ? retBySupplier.get(p.supplierId) || 0 : 0,
                        oldestDays: 0,
                    };
                    const due = Math.max(0, Number(p.total) - Number(p.paidAmount));
                    cur.purchaseValue += Number(p.total);
                    cur.paid += Number(p.paidAmount);
                    cur.outstanding += due;
                    if (due > 0.009) {
                        cur.openPurchases++;
                        cur.oldestDays = Math.max(cur.oldestDays, Math.floor((now - new Date(p.date).getTime()) / 86400000));
                    }
                    bySup.set(key, cur);
                }
                const records = Array.from(bySup.values())
                    .map((r) => ({
                    supplier: r.supplier,
                    openPurchases: r.openPurchases,
                    purchaseValue: round2(r.purchaseValue),
                    paid: round2(r.paid),
                    outstanding: round2(r.outstanding),
                    returnCredit: round2(r.returnCredit),
                    netOutstanding: round2(Math.max(0, r.outstanding - r.returnCredit)),
                    oldestDays: r.oldestDays,
                }))
                    .sort((a, b) => b.netOutstanding - a.netOutstanding);
                return {
                    metrics: {
                        suppliersWithPayables: records.filter((r) => r.netOutstanding > 0).length,
                        grossOutstanding: round2(records.reduce((s, r) => s + r.outstanding, 0)),
                        totalReturnCredits: round2(records.reduce((s, r) => s + r.returnCredit, 0)),
                        netOutstanding: round2(records.reduce((s, r) => s + r.netOutstanding, 0)),
                    },
                    records,
                };
            }
            case "stock-valuation-dead-stock": {
                const cutoff90 = new Date(Date.now() - 90 * 86400000);
                const [products, recentSales] = await Promise.all([
                    prisma.product.findMany({
                        where: { tenantId, isActive: true },
                        include: { warehouseStocks: whFilter ? { where: { warehouseId: whFilter } } : true },
                    }),
                    prisma.saleDetail.findMany({
                        where: { sale: { tenantId, date: { gte: cutoff90 }, paymentStatus: { not: "cancelled" } } },
                        select: { productId: true, quantity: true, createdAt: true },
                    }),
                ]);
                const sold90Map = new Map();
                for (const sd of recentSales) {
                    const cur = sold90Map.get(sd.productId);
                    if (!cur)
                        sold90Map.set(sd.productId, { qty: Number(sd.quantity), lastSold: sd.createdAt });
                    else {
                        cur.qty += Number(sd.quantity);
                        if (sd.createdAt > cur.lastSold)
                            cur.lastSold = sd.createdAt;
                    }
                }
                let totalCostVal = 0;
                let totalRetailVal = 0;
                let deadStockVal = 0;
                let deadStockCount = 0;
                const rawRecords = products.map((p) => {
                    const onHand = p.warehouseStocks.reduce((s, ws) => s + Number(ws.quantity || 0), 0);
                    const unitCost = Number(p.purchasePrice || 0);
                    const unitPrice = Number(p.salePrice || 0);
                    const costVal = round2(onHand * unitCost);
                    const retailVal = round2(onHand * unitPrice);
                    const salesInfo = sold90Map.get(p.id);
                    const sold90d = salesInfo?.qty || 0;
                    const isDeadStock = onHand > 0 && sold90d === 0;
                    totalCostVal += costVal;
                    totalRetailVal += retailVal;
                    if (isDeadStock) {
                        deadStockVal += costVal;
                        deadStockCount++;
                    }
                    return {
                        product: p.name,
                        sku: p.sku,
                        onHand,
                        unitCost,
                        stockValueAtCost: costVal,
                        retailValue: retailVal,
                        sold90d,
                        lastSold: salesInfo?.lastSold ? salesInfo.lastSold.toISOString().slice(0, 10) : "Not sold (90d)",
                        deadStockFlag: isDeadStock ? "DEAD STOCK" : "ACTIVE",
                    };
                });
                const records = rawRecords
                    .map((r) => ({
                    ...r,
                    sharePct: totalCostVal > 0 ? `${((r.stockValueAtCost / totalCostVal) * 100).toFixed(1)}%` : "0.0%",
                }))
                    .sort((a, b) => b.stockValueAtCost - a.stockValueAtCost);
                return {
                    metrics: {
                        totalCostValuation: round2(totalCostVal),
                        totalRetailValuation: round2(totalRetailVal),
                        deadStockValue90d: round2(deadStockVal),
                        deadStockProductsCount: deadStockCount,
                    },
                    records,
                };
            }
            case "stock-history-ledger": {
                const movWhere = { tenantId };
                if (whFilter)
                    movWhere.warehouseId = whFilter;
                if (dateRange)
                    movWhere.createdAt = dateRange;
                const [products, movements] = await Promise.all([
                    prisma.product.findMany({
                        where: { tenantId, isActive: true },
                        include: { category: true, warehouseStocks: whFilter ? { where: { warehouseId: whFilter } } : true },
                        take: 300,
                    }),
                    prisma.stockMovement.findMany({ where: movWhere, take: 2000 }),
                ]);
                const byProd = new Map();
                for (const m of movements) {
                    const arr = byProd.get(m.productId) || [];
                    arr.push(m);
                    byProd.set(m.productId, arr);
                }
                const records = products.map((p) => {
                    const closing = p.warehouseStocks.reduce((s, ws) => s + Number(ws.quantity || 0), 0);
                    const list = byProd.get(p.id) || [];
                    let stockIn = 0;
                    let sold = 0;
                    let adjustedOut = 0;
                    for (const m of list) {
                        const q = Number(m.quantity || 0);
                        const mt = String(m.movementType || "").toUpperCase();
                        if (q > 0 || mt.includes("IN") || mt.includes("PURCHASE") || mt.includes("OPENING"))
                            stockIn += Math.abs(q);
                        else if (mt.includes("SALE"))
                            sold += Math.abs(q);
                        else
                            adjustedOut += Math.abs(q);
                    }
                    const opening = Math.max(0, round2(closing - stockIn + sold + adjustedOut));
                    return {
                        product: p.name,
                        sku: p.sku,
                        category: p.category?.name || "General",
                        opening,
                        stockIn: round2(stockIn),
                        sold: round2(sold),
                        adjustedOut: round2(adjustedOut),
                        closing: round2(closing),
                    };
                });
                return {
                    metrics: {
                        trackedProducts: records.length,
                        totalIn: round2(records.reduce((s, r) => s + r.stockIn, 0)),
                        totalSold: round2(records.reduce((s, r) => s + r.sold, 0)),
                        totalClosingUnits: round2(records.reduce((s, r) => s + r.closing, 0)),
                    },
                    records,
                };
            }
            case "product-expiry-report": {
                const now = new Date();
                const soonCutoff = new Date(now.getTime() + 30 * 86400000);
                const [batches, products] = await Promise.all([
                    (0, retail_schema_guard_1.safeRetailQuery)(() => prisma.productBatch.findMany({
                        where: { tenantId, ...(whFilter ? { warehouseId: whFilter } : {}) },
                        include: { product: true, warehouse: true },
                        orderBy: { expiresAt: "asc" },
                    }), []),
                    prisma.product.findMany({
                        where: { tenantId, isActive: true },
                        include: { category: true, warehouseStocks: whFilter ? { where: { warehouseId: whFilter } } : true },
                    }),
                ]);
                const lowStockRows = products
                    .map((p) => {
                    const qty = p.warehouseStocks.reduce((s, ws) => s + Number(ws.quantity || 0), 0);
                    const threshold = p.lowStockThreshold || 5;
                    if (qty > threshold)
                        return null;
                    return {
                        type: qty <= 0 ? "OUT OF STOCK" : "LOW STOCK",
                        product: p.name,
                        sku: p.sku,
                        batchOrLocation: p.category?.name || "General",
                        expiresAt: "—",
                        onHand: qty,
                        alertLevel: threshold,
                        status: qty <= 0 ? "Out of Stock" : "Low Stock",
                    };
                })
                    .filter(Boolean);
                const batchRows = batches.map((b) => {
                    const exp = b.expiresAt ? new Date(b.expiresAt) : null;
                    const status = !exp ? "No Expiry" : exp < now ? "Expired" : exp <= soonCutoff ? "Expiring Soon" : "Valid";
                    return {
                        type: "BATCH",
                        product: b.product?.name || "Product",
                        sku: b.product?.sku || "",
                        batchOrLocation: `${b.batchNumber} (${b.warehouse?.name || "WH"})`,
                        expiresAt: exp ? exp.toISOString().slice(0, 10) : "—",
                        onHand: Number(b.quantity || 0),
                        alertLevel: 0,
                        status,
                    };
                });
                const records = [...batchRows, ...lowStockRows];
                return {
                    metrics: {
                        expiredBatches: batchRows.filter((r) => r.status === "Expired").length,
                        expiringSoonBatches: batchRows.filter((r) => r.status === "Expiring Soon").length,
                        outOfStockSkus: lowStockRows.filter((r) => r.status === "Out of Stock").length,
                        lowStockSkus: lowStockRows.filter((r) => r.status === "Low Stock").length,
                    },
                    records,
                };
            }
            default:
                return null;
        }
    }
}
exports.RetailReportsService = RetailReportsService;
