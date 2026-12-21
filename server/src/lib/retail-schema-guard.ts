/**
 * Retail & POS v2 Schema Compatibility & Field-Level Security Helpers
 *
 * Ensures zero-downtime compatibility when new additive retail tables are queried
 * before `prisma migrate deploy` runs on a live environment, and enforces
 * server-side cost-price and gift-card masking for restricted roles (e.g. Cashier).
 */

import { Response, NextFunction } from "express";
import { AuthRequest, requirePermission } from "../middleware/auth";
import { isEffectivePermissionGranted } from "./permission-matcher";

/**
 * Enforces `requirePermission(permissionCode)` for all internal workspace users,
 * while preserving Customer/Vendor external portal read access when `allowedPartnerKind` is supplied.
 */
export function requireRetailPermission(
  permissionCode: string,
  allowedPartnerKind?: "customer" | "vendor"
) {
  const permMiddleware = requirePermission(permissionCode);
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (allowedPartnerKind && req.user) {
      const roles = (req.user.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
      const isPartner =
        allowedPartnerKind === "customer"
          ? roles.some((r) => r === "customer" || r === "client")
          : roles.some((r) => r === "vendor" || r === "supplier");
      if (isPartner && !isAdminRequest(req)) {
        return next();
      }
    }
    return permMiddleware(req, res, next);
  };
}

export function isMissingRetailTableError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || err?.meta?.code || "").toUpperCase();
  const msg = String(err.message || "").toLowerCase();
  return (
    code === "P2021" ||
    code === "P2022" ||
    code === "42P01" ||
    code === "42703" ||
    msg.includes("does not exist in the current database") ||
    (msg.includes("relation") && msg.includes("does not exist")) ||
    (err instanceof TypeError && msg.includes("cannot read properties of undefined"))
  );
}

/**
 * Safely runs a Prisma query against an additive retail table, returning `fallback`
 * if the migration table is not yet present in the connected database.
 */
export async function safeRetailQuery<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    if (isMissingRetailTableError(err)) {
      return fallback;
    }
    throw err;
  }
}

export function isAdminRequest(req: AuthRequest): boolean {
  const user = req.user;
  if (!user) return false;
  if (user.isSuperAdminImpersonating) return true;
  const roles = (user.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  const wsRole = String(user.workspaceRole || "").toLowerCase().replace(/[-_ ]/g, "");
  return (
    roles.some((r) => ["superadmin", "admin", "tenantadmin", "workspaceadmin", "owner"].includes(r)) ||
    ["workspaceadmin", "tenantadmin", "superadministrator", "admin", "owner"].includes(wsRole)
  );
}

export function hasUserPermission(req: AuthRequest, code: string): boolean {
  if (!req.user) return false;
  if (isAdminRequest(req)) {
    const denied = req.user.deniedPermissions || [];
    if (denied.length === 0) return true;
    return isEffectivePermissionGranted(code, ["*"], denied);
  }
  return isEffectivePermissionGranted(code, req.user.permissions || [], req.user.deniedPermissions || []);
}

export function canViewInventoryCosts(req: AuthRequest): boolean {
  return (
    hasUserPermission(req, "inventory.costs.view") ||
    hasUserPermission(req, "inventory.products.edit") ||
    hasUserPermission(req, "finance.accounts.view")
  );
}

export function canRevealGiftCardCode(req: AuthRequest): boolean {
  return (
    hasUserPermission(req, "promotions.gift_cards.reveal_code") ||
    hasUserPermission(req, "promotions.gift_cards.create") ||
    isAdminRequest(req)
  );
}

/**
 * Masks a gift card code (e.g. `GC-2026-D4E5F6` -> `••••E5F6`) for Cashier/restricted roles.
 */
export function maskGiftCardCode(code: string | null | undefined, reveal: boolean): string {
  const raw = String(code || "");
  if (!raw) return "";
  if (reveal) return raw;
  if (raw.length <= 4) return "••••";
  return `••••${raw.slice(-4)}`;
}

/**
 * Strips sensitive cost/margin fields from a product DTO when user lacks `inventory.costs.view`.
 */
export function redactProductCostFields<T extends Record<string, any>>(product: T, canSeeCosts: boolean): T {
  if (canSeeCosts || !product) return product;
  const copy: Record<string, any> = { ...product };
  delete copy.purchasePrice;
  delete copy.purchase_price;
  delete copy.costPrice;
  delete copy.cost_price;
  delete copy.cost;
  delete copy.stockValueAtCost;
  delete copy.margin;
  delete copy.marginPct;
  return copy as T;
}

/**
 * Strips purchase cost from batch DTOs for Cashiers.
 */
export function redactBatchCostFields<T extends Record<string, any>>(batch: T, canSeeCosts: boolean): T {
  if (canSeeCosts || !batch) return batch;
  const copy: Record<string, any> = { ...batch };
  delete copy.purchaseCost;
  delete copy.purchase_cost;
  return copy as T;
}
