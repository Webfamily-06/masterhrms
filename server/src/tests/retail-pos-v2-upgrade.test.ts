import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  isMissingRetailTableError,
  safeRetailQuery,
  canViewInventoryCosts,
  canRevealGiftCardCode,
  maskGiftCardCode,
  redactProductCostFields,
  redactBatchCostFields,
} from "../lib/retail-schema-guard";
import { applyWarehouseScopeToWhere, type StoreScopedRequest } from "../middleware/store-scope.middleware";
import { RETAIL_REPORT_CATALOGUE, RETAIL_REPORT_IDS } from "../services/retail-reports.service";
import { checkReportAuthorization } from "../routes/smart-reports.routes";
import {
  DIRECT_TENANT_MODELS,
  CHILD_DEPENDENT_MODELS,
  validateTenantModelClassifications,
} from "../config/tenant-models.config";
import { PromotionPricingService } from "../services/promotion-pricing.service";
import { rawPrisma } from "../prisma";
import { runWithTenantContext } from "../context/tenant-context";

describe("Retail & POS v2 Enterprise Upgrade — Security, RBAC, Isolation & Pricing", () => {
  describe("1. Tenant Isolation Registry & Schema Compatibility", () => {
    it("classifies all 27 additive retail Prisma models cleanly without errors", () => {
      expect(() => validateTenantModelClassifications()).not.toThrow();

      const expectedDirect = [
        "Store",
        "UserStoreAccess",
        "StoreRegisterLink",
        "ShiftRetailMeta",
        "SaleRetailMeta",
        "ProductWarranty",
        "ProductRetailMeta",
        "ProductCategoryMeta",
        "StockTransferLineProgress",
        "ProductBatch",
        "StockTake",
        "VariantAttribute",
        "ProductVariant",
        "DiscountPlan",
        "CustomerDiscountPlan",
        "RetailPromotion",
        "RetailCoupon",
        "RetailCouponRedemption",
        "GiftCard",
        "GiftCardTransaction",
        "SalesQuotation",
        "PosApprovalOverride",
        "UserPosPin",
        "PosAccountMapping",
      ];
      for (const m of expectedDirect) {
        expect(DIRECT_TENANT_MODELS.has(m)).toBe(true);
      }

      const expectedChild = ["StockTakeLine", "VariantOption", "ProductVariantStock", "SalesQuotationDetail"];
      for (const m of expectedChild) {
        expect(CHILD_DEPENDENT_MODELS.has(m)).toBe(true);
      }
    });

    it("detects missing unmigrated retail tables (P2021 / P2022 / 42P01) and degrades safely", async () => {
      expect(isMissingRetailTableError({ code: "P2021", message: "Table does not exist" })).toBe(true);
      expect(isMissingRetailTableError({ code: "P2022", message: "Column does not exist" })).toBe(true);
      expect(isMissingRetailTableError({ code: "42P01", message: "relation does not exist" })).toBe(true);
      expect(isMissingRetailTableError({ code: "P2002", message: "Unique constraint failed" })).toBe(false);

      const fallbackRes = await safeRetailQuery(async () => {
        const err: any = new Error("The table `public.stores` does not exist in the current database.");
        err.code = "P2021";
        throw err;
      }, ["SAFE_FALLBACK"]);
      expect(fallbackRes).toEqual(["SAFE_FALLBACK"]);

      await expect(
        safeRetailQuery(async () => {
          const err: any = new Error("Unique violation");
          err.code = "P2002";
          throw err;
        }, [])
      ).rejects.toThrow("Unique violation");
    });
  });

  describe("2. Role-Based Cost Masking & Gift Card Redaction (Cashier vs Store Manager vs Admin)", () => {
    const cashierReq = {
      user: {
        userId: "u-cashier",
        tenantId: "t-1",
        roles: ["cashier"],
        workspaceRole: "Cashier",
        permissions: ["pos.terminal.view", "pos.sales.create", "inventory.products.view", "promotions.gift_cards.view"],
        deniedPermissions: [],
      },
    } as unknown as StoreScopedRequest;

    const managerReq = {
      user: {
        userId: "u-mgr",
        tenantId: "t-1",
        roles: ["store_manager"],
        workspaceRole: "Store Manager",
        permissions: [
          "pos.sales.create",
          "inventory.products.edit",
          "inventory.costs.view",
          "promotions.gift_cards.create",
          "promotions.gift_cards.reveal_code",
        ],
        deniedPermissions: [],
      },
    } as unknown as StoreScopedRequest;

    const adminReq = {
      user: {
        userId: "u-admin",
        tenantId: "t-1",
        roles: ["admin"],
        workspaceRole: "Workspace Admin",
        permissions: ["*"],
        deniedPermissions: [],
      },
    } as unknown as StoreScopedRequest;

    it("strips purchasePrice, cost, and stockValueAtCost for Cashier while retaining for Manager & Admin", () => {
      expect(canViewInventoryCosts(cashierReq)).toBe(false);
      expect(canViewInventoryCosts(managerReq)).toBe(true);
      expect(canViewInventoryCosts(adminReq)).toBe(true);

      const product = {
        id: "p1",
        name: "Espresso Beans",
        salePrice: 500,
        purchasePrice: 280,
        cost: 280,
        stockValueAtCost: 14000,
      };
      const masked = redactProductCostFields(product, canViewInventoryCosts(cashierReq));
      expect(masked.salePrice).toBe(500);
      expect(masked.purchasePrice).toBeUndefined();
      expect(masked.cost).toBeUndefined();
      expect(masked.stockValueAtCost).toBeUndefined();

      const full = redactProductCostFields(product, canViewInventoryCosts(managerReq));
      expect(full.purchasePrice).toBe(280);

      const batch = { id: "b1", batchNumber: "LOT-01", purchaseCost: 120, sellingPrice: 220 };
      expect(redactBatchCostFields(batch, false).purchaseCost).toBeUndefined();
      expect(redactBatchCostFields(batch, true).purchaseCost).toBe(120);
    });

    it("masks gift card codes (`••••XXXX`) for Cashier and reveals for Manager & Admin", () => {
      expect(canRevealGiftCardCode(cashierReq)).toBe(false);
      expect(canRevealGiftCardCode(managerReq)).toBe(true);
      expect(canRevealGiftCardCode(adminReq)).toBe(true);

      expect(maskGiftCardCode("GC-2026-A1B2C3", false)).toBe("••••B2C3");
      expect(maskGiftCardCode("GC-2026-A1B2C3", true)).toBe("GC-2026-A1B2C3");
      expect(maskGiftCardCode("1234", false)).toBe("••••");
    });
  });

  describe("3. Multi-Store / Warehouse Scope Isolation", () => {
    it("blocks requests targeting an unassigned warehouse for store-scoped users", () => {
      const req = {
        storeScope: {
          allowedStoreIds: ["store-a"],
          allowedWarehouseIds: ["wh-a"],
          activeStoreId: "store-a",
          activeWarehouseId: "wh-a",
          isGlobalStoreAccess: false,
        },
      } as unknown as StoreScopedRequest;

      const whereDenied: any = { tenantId: "t-1" };
      const r1 = applyWarehouseScopeToWhere(whereDenied, req, "wh-other");
      expect(r1.forbidden).toBe(true);

      const whereOk: any = { tenantId: "t-1" };
      const r2 = applyWarehouseScopeToWhere(whereOk, req, "wh-a");
      expect(r2.forbidden).toBeFalsy();
      expect(whereOk.warehouseId).toBe("wh-a");

      const whereImplicit: any = { tenantId: "t-1" };
      const r3 = applyWarehouseScopeToWhere(whereImplicit, req, null);
      expect(r3.forbidden).toBeFalsy();
      expect(whereImplicit.warehouseId).toBe("wh-a");
    });
  });

  describe("4. 14 Retail Reports Registration & RBAC Matrix", () => {
    it("registers all 14 retail reports and restricts Cashier to sales-returns & receivables-aging only", () => {
      expect(RETAIL_REPORT_CATALOGUE.length).toBe(14);
      expect(RETAIL_REPORT_IDS.size).toBe(14);

      expect(checkReportAuthorization("sales-returns", ["cashier"])).toBe(true);
      expect(checkReportAuthorization("receivables-aging", ["cashier"])).toBe(true);

      expect(checkReportAuthorization("best-sellers", ["cashier"])).toBe(false);
      expect(checkReportAuthorization("sales-by-cashier", ["cashier"])).toBe(false);
      expect(checkReportAuthorization("stock-valuation-dead-stock", ["cashier"])).toBe(false);
      expect(checkReportAuthorization("payroll-sheet", ["cashier"])).toBe(false);

      for (const report of RETAIL_REPORT_CATALOGUE) {
        expect(checkReportAuthorization(report.id, ["store_manager"])).toBe(true);
        expect(checkReportAuthorization(report.id, ["workspace_admin"])).toBe(true);
      }
    });
  });

  describe("5. PromotionPricingService Live Cart Evaluation", () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it("computes auto-promotion, retail coupon, tax, shipping, gift card, and stock shortage cleanly", async () => {
      vi.spyOn(rawPrisma.product, "findMany").mockResolvedValue([
        {
          id: "prod-1",
          name: "Coffee Mug",
          sku: "MUG-01",
          type: "product",
          categoryId: "cat-1",
          salePrice: 200,
          taxRate: { rate: 10 },
          warehouseStocks: [{ quantity: 3 }],
        } as any,
      ]);

      (rawPrisma as any).retailPromotion = {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "promo-1",
            name: "10% Storewide",
            mode: "automatic",
            discountType: "percentage",
            discountValue: 10,
            appliesTo: "all",
            targetIds: [],
            daysOfWeek: [],
            minQuantity: 1,
            isActive: true,
          },
        ]),
      };
      (rawPrisma as any).customerDiscountPlan = { findMany: vi.fn().mockResolvedValue([]) };
      (rawPrisma as any).retailCoupon = {
        findFirst: vi.fn().mockResolvedValue({
          id: "cpn-1",
          code: "FLAT50",
          name: "Flat 50 Off",
          discountType: "fixed",
          discountValue: 50,
          minPurchaseAmt: 100,
          maxUses: 100,
          usedCount: 2,
          isActive: true,
        }),
      };
      (rawPrisma as any).giftCard = {
        findFirst: vi.fn().mockResolvedValue({
          id: "gc-1",
          code: "GC-TEST-9999",
          currentBalance: 100,
          status: "active",
        }),
      };

      const res = await runWithTenantContext({ tenantId: "t-1", userId: "u-1", isSuperAdmin: false, db: rawPrisma as any } as any, () =>
        PromotionPricingService.evaluateCart({
          tenantId: "t-1",
          warehouseId: "wh-1",
          items: [{ productId: "prod-1", quantity: 5 }], // exceeds available stock 3
          couponCode: "FLAT50",
          giftCardCode: "GC-TEST-9999",
          shippingAmt: 20,
          roundOffEnabled: true,
        })
      );

      expect(res.valid).toBe(false);
      expect(res.stockIssues).toHaveLength(1);
      expect(res.stockIssues[0]).toMatchObject({ productId: "prod-1", requested: 5, available: 3 });
      expect(res.subtotal).toBe(1000);
      expect(res.autoPromotionDiscount).toBe(100);
      expect(res.couponDiscount).toBe(50);
      expect(res.totalDiscount).toBe(150);
      expect(res.taxAmount).toBe(85); // 10% on (1000 - 150) = 85
      expect(res.shippingAmt).toBe(20);
      expect(res.grandTotal).toBe(955); // 850 + 85 + 20
      expect(res.giftCardApplied).toBe(100);
      expect(res.amountDue).toBe(855);
    });
  });
});
