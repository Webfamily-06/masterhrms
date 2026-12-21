"use strict";
/**
 * Retail & POS v2 Schema Compatibility & Field-Level Security Helpers
 *
 * Ensures zero-downtime compatibility when new additive retail tables are queried
 * before `prisma migrate deploy` runs on a live environment, and enforces
 * server-side cost-price and gift-card masking for restricted roles (e.g. Cashier).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireRetailPermission = requireRetailPermission;
exports.isMissingRetailTableError = isMissingRetailTableError;
exports.safeRetailQuery = safeRetailQuery;
exports.isAdminRequest = isAdminRequest;
exports.hasUserPermission = hasUserPermission;
exports.canViewInventoryCosts = canViewInventoryCosts;
exports.canRevealGiftCardCode = canRevealGiftCardCode;
exports.maskGiftCardCode = maskGiftCardCode;
exports.redactProductCostFields = redactProductCostFields;
exports.redactBatchCostFields = redactBatchCostFields;
const auth_1 = require("../middleware/auth");
const permission_matcher_1 = require("./permission-matcher");
/**
 * Enforces `requirePermission(permissionCode)` for all internal workspace users,
 * while preserving Customer/Vendor external portal read access when `allowedPartnerKind` is supplied.
 */
function requireRetailPermission(permissionCode, allowedPartnerKind) {
    const permMiddleware = (0, auth_1.requirePermission)(permissionCode);
    return (req, res, next) => {
        if (allowedPartnerKind && req.user) {
            const roles = (req.user.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
            const isPartner = allowedPartnerKind === "customer"
                ? roles.some((r) => r === "customer" || r === "client")
                : roles.some((r) => r === "vendor" || r === "supplier");
            if (isPartner && !isAdminRequest(req)) {
                return next();
            }
        }
        return permMiddleware(req, res, next);
    };
}
function isMissingRetailTableError(err) {
    if (!err)
        return false;
    const code = String(err.code || err?.meta?.code || "").toUpperCase();
    const msg = String(err.message || "").toLowerCase();
    return (code === "P2021" ||
        code === "P2022" ||
        code === "42P01" ||
        code === "42703" ||
        msg.includes("does not exist in the current database") ||
        (msg.includes("relation") && msg.includes("does not exist")) ||
        (err instanceof TypeError && msg.includes("cannot read properties of undefined")));
}
/**
 * Safely runs a Prisma query against an additive retail table, returning `fallback`
 * if the migration table is not yet present in the connected database.
 */
async function safeRetailQuery(fn, fallback) {
    try {
        return await fn();
    }
    catch (err) {
        if (isMissingRetailTableError(err)) {
            return fallback;
        }
        throw err;
    }
}
function isAdminRequest(req) {
    const user = req.user;
    if (!user)
        return false;
    if (user.isSuperAdminImpersonating)
        return true;
    const roles = (user.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
    const wsRole = String(user.workspaceRole || "").toLowerCase().replace(/[-_ ]/g, "");
    return (roles.some((r) => ["superadmin", "admin", "tenantadmin", "workspaceadmin", "owner"].includes(r)) ||
        ["workspaceadmin", "tenantadmin", "superadministrator", "admin", "owner"].includes(wsRole));
}
function hasUserPermission(req, code) {
    if (!req.user)
        return false;
    if (isAdminRequest(req)) {
        const denied = req.user.deniedPermissions || [];
        if (denied.length === 0)
            return true;
        return (0, permission_matcher_1.isEffectivePermissionGranted)(code, ["*"], denied);
    }
    return (0, permission_matcher_1.isEffectivePermissionGranted)(code, req.user.permissions || [], req.user.deniedPermissions || []);
}
function canViewInventoryCosts(req) {
    return (hasUserPermission(req, "inventory.costs.view") ||
        hasUserPermission(req, "inventory.products.edit") ||
        hasUserPermission(req, "finance.accounts.view"));
}
function canRevealGiftCardCode(req) {
    return (hasUserPermission(req, "promotions.gift_cards.reveal_code") ||
        hasUserPermission(req, "promotions.gift_cards.create") ||
        isAdminRequest(req));
}
/**
 * Masks a gift card code (e.g. `GC-2026-D4E5F6` -> `••••E5F6`) for Cashier/restricted roles.
 */
function maskGiftCardCode(code, reveal) {
    const raw = String(code || "");
    if (!raw)
        return "";
    if (reveal)
        return raw;
    if (raw.length <= 4)
        return "••••";
    return `••••${raw.slice(-4)}`;
}
/**
 * Strips sensitive cost/margin fields from a product DTO when user lacks `inventory.costs.view`.
 */
function redactProductCostFields(product, canSeeCosts) {
    if (canSeeCosts || !product)
        return product;
    const copy = { ...product };
    delete copy.purchasePrice;
    delete copy.purchase_price;
    delete copy.costPrice;
    delete copy.cost_price;
    delete copy.cost;
    delete copy.stockValueAtCost;
    delete copy.margin;
    delete copy.marginPct;
    return copy;
}
/**
 * Strips purchase cost from batch DTOs for Cashiers.
 */
function redactBatchCostFields(batch, canSeeCosts) {
    if (canSeeCosts || !batch)
        return batch;
    const copy = { ...batch };
    delete copy.purchaseCost;
    delete copy.purchase_cost;
    return copy;
}
