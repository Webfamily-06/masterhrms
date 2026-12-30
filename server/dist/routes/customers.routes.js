"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.customersRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_1 = require("../lib/tenant");
const pagination_1 = require("../lib/pagination");
const retail_schema_guard_1 = require("../lib/retail-schema-guard");
const partner_portal_auth_service_1 = require("../services/partner-portal-auth.service");
function canManagePartnerPortal(req) {
    const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
    return roles.some((r) => ["superadmin", "admin", "tenantadmin", "workspaceadmin", "organizationadmin", "owner", "hradmin", "hrmanager", "manager"].includes(r));
}
exports.customersRouter = (0, express_1.Router)();
// Enforce Request-Scoped Tenant Context on all customer endpoints
exports.customersRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("crm"));
/**
 * GET /api/customers
 * List customers with AR metrics (Stocky Rule 0: Universal Query Contract)
 */
exports.customersRouter.get("/", (0, retail_schema_guard_1.requireRetailPermission)("crm.customers.view", "customer"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const pagination = (0, pagination_1.parsePaginationParams)(req, "name", 50);
        const where = { tenantId };
        const searchQuery = pagination.search || (typeof req.query.search === "string" ? req.query.search.trim() : "");
        if (searchQuery) {
            where.OR = [
                { name: { contains: searchQuery } },
                { email: { contains: searchQuery } },
                { phone: { contains: searchQuery } },
                { gstin: { contains: searchQuery } },
                { city: { contains: searchQuery } },
            ];
        }
        const sortField = ["name", "email", "phone", "city", "createdAt", "updatedAt"].includes(pagination.sortField)
            ? pagination.sortField
            : "name";
        const [total, customers] = await Promise.all([
            prisma_1.prisma.customer.count({ where }),
            prisma_1.prisma.customer.findMany({
                where,
                include: {
                    _count: { select: { sales: true } },
                    sales: {
                        select: { total: true, paidAmount: true, paymentStatus: true },
                    },
                },
                orderBy: { [sortField]: pagination.sortType },
                ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
            }),
        ]);
        const formatted = customers.map((c) => {
            const activeSales = c.sales;
            const totalInvoiced = activeSales.reduce((sum, s) => sum + Number(s.total || 0), 0);
            const totalPaid = activeSales.reduce((sum, s) => sum + Number(s.paidAmount || 0), 0);
            const outstandingReceivable = Math.max(0, totalInvoiced - totalPaid);
            return {
                id: c.id,
                name: c.name,
                email: c.email || "",
                phone: c.phone || "",
                gstin: c.gstin || "",
                address: c.address || "",
                city: c.city || "",
                state: c.state || "",
                country: c.country || "India",
                postalCode: c.postalCode || "",
                creditLimit: c.creditLimit ? Number(c.creditLimit) : null,
                notes: c.notes || "",
                ordersCount: c._count?.sales || 0,
                totalInvoiced,
                totalPaid,
                outstandingReceivable,
                hasOutstandingBalance: outstandingReceivable > 0,
                portalUserId: c.portalUserId || null,
                portalApprovalStatus: c.portalApprovalStatus || "pending",
                portalLoginEnabled: Boolean(c.portalLoginEnabled),
                portalApprovedAt: c.portalApprovedAt ? c.portalApprovedAt.toISOString() : null,
                createdAt: c.createdAt.toISOString(),
                updatedAt: c.updatedAt.toISOString(),
            };
        });
        if (pagination.isPaginated) {
            return res.json((0, pagination_1.formatPaginatedResponse)(formatted, total, pagination));
        }
        res.setHeader("X-Total-Count", String(total));
        return res.json(formatted);
    }
    catch (err) {
        console.error("Customers GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch customers" });
    }
});
/**
 * GET /api/customers/ar-summary
 * Tenant-wide Accounts Receivable (AR) executive metrics
 */
exports.customersRouter.get("/ar-summary", (0, retail_schema_guard_1.requireRetailPermission)("crm.customers.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /ar-summary (sale) totals
        const sales = await prisma_1.prisma.sale.findMany({
            where: { tenantId },
            select: { total: true, paidAmount: true, paymentStatus: true, customerId: true },
        });
        const totalInvoiced = sales.reduce((s, sale) => s + Number(sale.total || 0), 0);
        const totalCollected = sales.reduce((s, sale) => s + Number(sale.paidAmount || 0), 0);
        const outstandingReceivable = Math.max(0, totalInvoiced - totalCollected);
        const unpaidInvoicesCount = sales.filter((s) => s.paymentStatus !== "paid").length;
        const debtorsWithOpenAR = new Set(sales.filter((s) => s.paymentStatus !== "paid" && s.customerId).map((s) => s.customerId)).size;
        return res.json({
            data: {
                totalInvoiced,
                totalCollected,
                outstandingReceivable,
                unpaidInvoicesCount,
                debtorsWithOpenAR,
            },
        });
    }
    catch (err) {
        console.error("GET /api/customers/ar-summary error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch AR summary" });
    }
});
/**
 * GET /api/customers/:id
 * Get single customer with sales history and AR metrics
 */
exports.customersRouter.get("/:id", (0, retail_schema_guard_1.requireRetailPermission)("crm.customers.view", "customer"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const customer = await prisma_1.prisma.customer.findFirst({
            where: { id, tenantId },
            include: {
                sales: {
                    include: {
                        warehouse: { select: { name: true } },
                        _count: { select: { details: true } },
                        payments: { orderBy: { paidAt: "asc" } },
                    },
                    orderBy: { createdAt: "desc" },
                    take: 20,
                },
            },
        });
        if (!customer) {
            return res.status(404).json({ error: "Customer not found" });
        }
        const totalInvoiced = customer.sales.reduce((s, sale) => s + Number(sale.total || 0), 0);
        const totalPaid = customer.sales.reduce((s, sale) => s + Number(sale.paidAmount || 0), 0);
        const outstandingReceivable = Math.max(0, totalInvoiced - totalPaid);
        return res.json({
            data: {
                id: customer.id,
                name: customer.name,
                email: customer.email,
                phone: customer.phone,
                gstin: customer.gstin,
                address: customer.address,
                city: customer.city,
                state: customer.state,
                country: customer.country,
                postalCode: customer.postalCode,
                creditLimit: customer.creditLimit ? Number(customer.creditLimit) : null,
                notes: customer.notes,
                totalInvoiced,
                totalPaid,
                outstandingReceivable,
                hasOutstandingBalance: outstandingReceivable > 0,
                salesCount: customer.sales.length,
                recentSales: customer.sales.map((s) => ({
                    id: s.id,
                    invoiceNo: s.invoiceNo,
                    type: s.type,
                    date: s.date.toISOString(),
                    total: Number(s.total),
                    paidAmount: Number(s.paidAmount),
                    remainingBalance: Math.max(0, Number(s.total) - Number(s.paidAmount)),
                    paymentStatus: s.paymentStatus,
                    paymentMethod: s.paymentMethod,
                    warehouseName: s.warehouse?.name || "Main Warehouse",
                    itemsCount: s._count?.details || 0,
                    paymentsCount: s.payments?.length || 0,
                })),
                createdAt: customer.createdAt.toISOString(),
                updatedAt: customer.updatedAt.toISOString(),
            },
        });
    }
    catch (err) {
        console.error("GET /api/customers/:id error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch customer" });
    }
});
/**
 * GET /api/customers/:id/payments
 * Get complete payment history stream for a single customer across all sales
 */
exports.customersRouter.get("/:id/payments", (0, retail_schema_guard_1.requireRetailPermission)("crm.customers.view", "customer"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const customer = await prisma_1.prisma.customer.findFirst({
            where: { id, tenantId },
            select: { id: true, name: true },
        });
        if (!customer) {
            return res.status(404).json({ error: "Customer not found" });
        }
        const sales = await prisma_1.prisma.sale.findMany({
            where: { customerId: id, tenantId },
            select: { id: true, invoiceNo: true },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const saleIds = sales.map((s) => s.id);
        const saleMap = new Map(sales.map((s) => [s.id, s.invoiceNo]));
        // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for salePayment in GET /:id/payments is bounded by parent ID set
        const payments = await prisma_1.prisma.salePayment.findMany({
            where: { saleId: { in: saleIds } },
            orderBy: { paidAt: "desc" },
        });
        return res.json({
            data: payments.map((p) => ({
                id: p.id,
                saleId: p.saleId,
                invoiceNo: saleMap.get(p.saleId) || "—",
                amount: Number(p.amount),
                method: p.method,
                referenceNo: p.referenceNo,
                notes: p.notes || "",
                paidAt: p.paidAt.toISOString(),
            })),
        });
    }
    catch (err) {
        console.error("GET /api/customers/:id/payments error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch customer payments" });
    }
});
// POST /api/customers - Create a customer
exports.customersRouter.post("/", (0, auth_1.requirePermission)("crm.customers.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const body = req.body;
        if (!body.name || !body.name.trim()) {
            return res.status(400).json({ error: "Customer name is required" });
        }
        const customer = await prisma_1.prisma.customer.create({
            data: {
                tenantId,
                name: body.name.trim(),
                email: body.email ? String(body.email).trim().toLowerCase() : null,
                phone: body.phone || null,
                gstin: body.gstin || null,
                address: body.address || null,
                city: body.city || null,
                state: body.state || null,
                country: body.country || "India",
                postalCode: body.postalCode || null,
                creditLimit: body.creditLimit ? Number(body.creditLimit) : null,
                notes: body.notes || null,
            },
        });
        let portalAccess = null;
        if (body.approvePortalLogin && canManagePartnerPortal(req) && customer.email) {
            portalAccess = await (0, partner_portal_auth_service_1.approveAndProvisionPartnerLogin)({
                tenantId,
                kind: "customer",
                recordId: customer.id,
                password: body.portalPassword,
                approvedByUserId: req.user.userId,
            });
        }
        return res.status(201).json({
            ...customer,
            portalApprovalStatus: portalAccess?.portalApprovalStatus || customer.portalApprovalStatus,
            portalLoginEnabled: portalAccess?.portalLoginEnabled ?? customer.portalLoginEnabled,
            portalUserId: portalAccess?.userId || customer.portalUserId,
            ...(portalAccess ? { portalAccess } : {}),
        });
    }
    catch (err) {
        console.error("Customers POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to create customer" });
    }
});
// PUT /api/customers/:id - Update customer
exports.customersRouter.put("/:id", (0, auth_1.requirePermission)("crm.customers.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const body = req.body;
        const existing = await prisma_1.prisma.customer.findFirst({ where: { id, tenantId } });
        if (!existing) {
            return res.status(404).json({ error: "Customer not found" });
        }
        const updated = await prisma_1.prisma.customer.update({
            where: { id },
            data: {
                name: body.name !== undefined ? body.name.trim() : existing.name,
                email: body.email !== undefined ? body.email : existing.email,
                phone: body.phone !== undefined ? body.phone : existing.phone,
                gstin: body.gstin !== undefined ? body.gstin : existing.gstin,
                address: body.address !== undefined ? body.address : existing.address,
                city: body.city !== undefined ? body.city : existing.city,
                state: body.state !== undefined ? body.state : existing.state,
                country: body.country !== undefined ? body.country : existing.country,
                postalCode: body.postalCode !== undefined ? body.postalCode : existing.postalCode,
                creditLimit: body.creditLimit !== undefined ? Number(body.creditLimit) : existing.creditLimit,
                notes: body.notes !== undefined ? body.notes : existing.notes,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        console.error("Customers PUT error:", err);
        return res.status(500).json({ error: err.message || "Failed to update customer" });
    }
});
// DELETE /api/customers/:id - Delete customer
exports.customersRouter.delete("/:id", (0, auth_1.requirePermission)("crm.customers.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        await prisma_1.prisma.customer.deleteMany({
            where: { id, tenantId },
        });
        return res.json({ success: true, message: "Customer deleted successfully" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete customer" });
    }
});
/**
 * POST /api/customers/:id/portal-access
 * Tenant Admin approves & enables (or suspends/revokes) workspace login for a Customer.
 * Body: { action: "approve" | "revoke" | "suspend", password?: string }
 */
exports.customersRouter.post("/:id/portal-access", (0, auth_1.requirePermission)("crm.customers.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        if (!canManagePartnerPortal(req)) {
            return res.status(403).json({ error: "Only workspace administrators can manage customer portal login access." });
        }
        const { id } = req.params;
        const action = String(req.body?.action || "approve").toLowerCase();
        if (action === "approve" || action === "enable" || action === "reset_password") {
            const result = await (0, partner_portal_auth_service_1.approveAndProvisionPartnerLogin)({
                tenantId,
                kind: "customer",
                recordId: id,
                password: req.body?.password,
                approvedByUserId: req.user.userId,
            });
            return res.json({
                success: true,
                message: result.accountCreated
                    ? "Customer approved and workspace login account created."
                    : "Customer portal login approved and activated.",
                data: result,
            });
        }
        if (action === "suspend" || action === "revoke" || action === "disable") {
            const result = await (0, partner_portal_auth_service_1.revokePartnerPortalLogin)({
                tenantId,
                kind: "customer",
                recordId: id,
                status: action === "revoke" ? "pending" : "suspended",
            });
            return res.json({
                success: true,
                message: "Customer portal login access disabled.",
                data: result,
            });
        }
        return res.status(400).json({ error: "Invalid action. Use 'approve', 'reset_password', 'suspend', or 'revoke'." });
    }
    catch (err) {
        console.error("POST /api/customers/:id/portal-access error:", err);
        return res.status(err.status || 500).json({ error: err.message || "Failed to update customer portal access" });
    }
});
