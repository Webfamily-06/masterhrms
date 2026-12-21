/**
 * Retail Promotion, Discount Plan, Coupon & Gift Card Pricing Engine
 *
 * Completely decoupled from SaaS subscription `Coupon` models.
 * Evaluates automatic promotions, customer Discount Plan perks, retail coupon codes,
 * and gift-card balances with live DB price & stock verification for POS v2 checkout.
 */

import { prisma } from "../prisma";
import { safeRetailQuery } from "../lib/retail-schema-guard";

export interface CartEvaluationItemInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
  unitPrice?: number;
  taxRate?: number;
  discount?: number;
}

export interface CartEvaluationInput {
  tenantId: string;
  warehouseId?: string | null;
  customerId?: string | null;
  items: CartEvaluationItemInput[];
  couponCode?: string | null;
  giftCardCode?: string | null;
  giftCardId?: string | null;
  manualDiscountPct?: number;
  manualDiscountAmt?: number;
  orderTaxPct?: number;
  shippingAmt?: number;
  roundOffEnabled?: boolean;
  now?: Date;
}

export interface AppliedPromotionSummary {
  id: string;
  name: string;
  mode: string;
  discountType: string;
  discountValue: number;
  discountAmount: number;
}

export interface CartEvaluationResult {
  valid: boolean;
  stockIssues: Array<{
    productId: string;
    name: string;
    requested: number;
    available: number;
  }>;
  items: Array<{
    productId: string;
    name: string;
    sku: string;
    categoryId: string | null;
    quantity: number;
    unitPrice: number;
    taxRate: number;
    lineSubtotal: number;
    lineDiscount: number;
    lineTax: number;
    availableStock: number;
    isService: boolean;
  }>;
  subtotal: number;
  autoPromotionDiscount: number;
  appliedPromotions: AppliedPromotionSummary[];
  couponDiscount: number;
  appliedCoupon: { id: string; code: string; name: string; discountAmount: number } | null;
  couponError: string | null;
  manualDiscount: number;
  totalDiscount: number;
  taxAmount: number;
  shippingAmt: number;
  giftCardApplied: number;
  giftCard: { id: string; code: string; availableBalance: number } | null;
  giftCardError: string | null;
  roundOff: number;
  grandTotal: number;
  amountDue: number;
  checkedAt: string;
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export class PromotionPricingService {
  static async evaluateCart(input: CartEvaluationInput): Promise<CartEvaluationResult> {
    const now = input.now || new Date();
    const { tenantId, warehouseId, customerId } = input;
    const rawItems = Array.isArray(input.items) ? input.items : [];
    const productIds = Array.from(new Set(rawItems.map((i) => i.productId).filter(Boolean)));

    const products = productIds.length
      ? await prisma.product.findMany({
          where: { tenantId, id: { in: productIds } },
          include: {
            taxRate: true,
            warehouseStocks: warehouseId ? { where: { warehouseId } } : true,
          },
        })
      : [];

    const prodMap = new Map(products.map((p) => [p.id, p]));
    const stockIssues: CartEvaluationResult["stockIssues"] = [];

    const evaluatedItems: CartEvaluationResult["items"] = [];
    let subtotal = 0;

    for (const reqItem of rawItems) {
      const qty = Math.max(0, Number(reqItem.quantity || 0));
      if (qty <= 0) continue;
      const dbProd = prodMap.get(reqItem.productId);
      const isService = String(dbProd?.type || "").toLowerCase() === "service";
      const unitPrice = dbProd ? Number(dbProd.salePrice) : Number(reqItem.unitPrice || 0);
      const taxRate = dbProd?.taxRate
        ? Number(dbProd.taxRate.rate)
        : Number(reqItem.taxRate !== undefined ? reqItem.taxRate : 0);
      const availableStock = dbProd
        ? dbProd.warehouseStocks.reduce((acc, ws) => acc + Number(ws.quantity), 0)
        : 0;

      if (dbProd && !isService && availableStock < qty) {
        stockIssues.push({
          productId: dbProd.id,
          name: dbProd.name,
          requested: qty,
          available: availableStock,
        });
      }

      const lineSubtotal = round2(unitPrice * qty);
      subtotal = round2(subtotal + lineSubtotal);

      evaluatedItems.push({
        productId: reqItem.productId,
        name: dbProd?.name || "Item",
        sku: dbProd?.sku || "",
        categoryId: dbProd?.categoryId || null,
        quantity: qty,
        unitPrice,
        taxRate,
        lineSubtotal,
        lineDiscount: round2(Number(reqItem.discount || 0)),
        lineTax: 0,
        availableStock,
        isService,
      });
    }

    // 1. Evaluate Automatic & Customer Plan Promotions
    const activePromos = await safeRetailQuery(
      () =>
        (prisma as any).retailPromotion.findMany({
          where: { tenantId, isActive: true },
        }),
      [] as any[]
    );

    let customerPlanIds: string[] = [];
    if (customerId) {
      const memberships = await safeRetailQuery(
        () =>
          (prisma as any).customerDiscountPlan.findMany({
            where: { tenantId, customerId },
            select: { discountPlanId: true },
          }),
        [] as Array<{ discountPlanId: string }>
      );
      customerPlanIds = memberships.map((m) => m.discountPlanId);
    }

    const dayIndex = now.getDay(); // 0=Sun..6=Sat
    const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const todayName = dayNames[dayIndex];

    const appliedPromotions: AppliedPromotionSummary[] = [];
    let autoPromotionDiscount = 0;

    for (const promo of activePromos) {
      if (promo.startsAt && new Date(promo.startsAt) > now) continue;
      if (promo.endsAt && new Date(promo.endsAt) < now) continue;

      if (promo.mode === "plan") {
        if (!promo.discountPlanId || !customerPlanIds.includes(promo.discountPlanId)) continue;
      }

      if (Array.isArray(promo.daysOfWeek) && promo.daysOfWeek.length > 0) {
        const normalizedDays = promo.daysOfWeek.map((d: any) => String(d).toLowerCase().slice(0, 3));
        const dayMatch =
          normalizedDays.includes(todayName) ||
          promo.daysOfWeek.map(Number).includes(dayIndex);
        if (!dayMatch) continue;
      }

      const targetIds: string[] = Array.isArray(promo.targetIds) ? promo.targetIds.map(String) : [];
      const minQty = Math.max(1, Number(promo.minQuantity || 1));

      let eligibleBase = 0;
      let eligibleQty = 0;
      for (const item of evaluatedItems) {
        const matches =
          promo.appliesTo === "all" ||
          (promo.appliesTo === "category" && item.categoryId && targetIds.includes(item.categoryId)) ||
          (promo.appliesTo === "product" && targetIds.includes(item.productId));
        if (matches) {
          eligibleBase = round2(eligibleBase + item.lineSubtotal);
          eligibleQty += item.quantity;
        }
      }

      if (eligibleBase <= 0 || eligibleQty < minQty) continue;

      const discVal = Number(promo.discountValue || 0);
      const promoAmt =
        promo.discountType === "fixed"
          ? Math.min(eligibleBase, round2(discVal))
          : round2(eligibleBase * (discVal / 100));

      if (promoAmt > 0) {
        autoPromotionDiscount = round2(autoPromotionDiscount + promoAmt);
        appliedPromotions.push({
          id: promo.id,
          name: promo.name,
          mode: promo.mode,
          discountType: promo.discountType,
          discountValue: discVal,
          discountAmount: promoAmt,
        });
      }
    }

    autoPromotionDiscount = Math.min(subtotal, autoPromotionDiscount);

    // 2. Evaluate Retail Coupon (decoupled from SaaS Coupon)
    let couponDiscount = 0;
    let appliedCoupon: CartEvaluationResult["appliedCoupon"] = null;
    let couponError: string | null = null;

    if (input.couponCode && input.couponCode.trim()) {
      const normalizedCode = input.couponCode.trim().toUpperCase();
      const coupon = await safeRetailQuery(
        () =>
          (prisma as any).retailCoupon.findFirst({
            where: { tenantId, code: normalizedCode },
          }),
        null as any
      );
      if (!coupon) {
        couponError = `Coupon "${normalizedCode}" was not found.`;
      } else if (!coupon.isActive) {
        couponError = `Coupon "${normalizedCode}" is inactive.`;
      } else if (coupon.validFrom && new Date(coupon.validFrom) > now) {
        couponError = `Coupon "${normalizedCode}" is not active yet.`;
      } else if (coupon.validUntil && new Date(coupon.validUntil) < now) {
        couponError = `Coupon "${normalizedCode}" has expired.`;
      } else if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
        couponError = `Coupon "${normalizedCode}" has reached its redemption limit.`;
      } else if (coupon.minOrderAmount && subtotal < Number(coupon.minOrderAmount)) {
        couponError = `Minimum order of ${Number(coupon.minOrderAmount)} required for "${normalizedCode}".`;
      } else {
        const afterAuto = Math.max(0, round2(subtotal - autoPromotionDiscount));
        const rawDisc =
          coupon.discountType === "fixed"
            ? Number(coupon.discountValue)
            : round2(afterAuto * (Number(coupon.discountValue) / 100));
        const capped = coupon.maxDiscount ? Math.min(rawDisc, Number(coupon.maxDiscount)) : rawDisc;
        couponDiscount = Math.min(afterAuto, round2(capped));
        appliedCoupon = {
          id: coupon.id,
          code: coupon.code,
          name: coupon.name,
          discountAmount: couponDiscount,
        };
      }
    }

    // 3. Manual Discount (pct or fixed)
    const afterPromoAndCoupon = Math.max(0, round2(subtotal - autoPromotionDiscount - couponDiscount));
    const manualFromPct =
      input.manualDiscountPct && input.manualDiscountPct > 0
        ? round2(afterPromoAndCoupon * (Number(input.manualDiscountPct) / 100))
        : 0;
    const manualFromAmt = input.manualDiscountAmt && input.manualDiscountAmt > 0 ? round2(Number(input.manualDiscountAmt)) : 0;
    const manualDiscount = Math.min(afterPromoAndCoupon, round2(manualFromPct + manualFromAmt));

    const lineDiscountsTotal = round2(evaluatedItems.reduce((s, i) => s + i.lineDiscount, 0));
    const totalDiscount = Math.min(
      subtotal,
      round2(autoPromotionDiscount + couponDiscount + manualDiscount + lineDiscountsTotal)
    );
    const taxableBase = Math.max(0, round2(subtotal - totalDiscount));

    // 4. Tax Calculation (item-level + optional order-level override)
    let taxAmount = 0;
    if (input.orderTaxPct !== undefined && input.orderTaxPct !== null && Number(input.orderTaxPct) >= 0 && input.orderTaxPct > 0) {
      taxAmount = round2(taxableBase * (Number(input.orderTaxPct) / 100));
    } else if (subtotal > 0) {
      const discountRatio = taxableBase / subtotal;
      for (const item of evaluatedItems) {
        const itemTaxable = round2(item.lineSubtotal * discountRatio);
        item.lineTax = round2(itemTaxable * (item.taxRate / 100));
        taxAmount = round2(taxAmount + item.lineTax);
      }
    }

    const shippingAmt = round2(Math.max(0, Number(input.shippingAmt || 0)));
    const preRoundTotal = round2(taxableBase + taxAmount + shippingAmt);
    const roundOff = input.roundOffEnabled ? round2(Math.round(preRoundTotal) - preRoundTotal) : 0;
    const grandTotal = round2(preRoundTotal + roundOff);

    // 5. Gift Card Balance Check
    let giftCardApplied = 0;
    let giftCard: CartEvaluationResult["giftCard"] = null;
    let giftCardError: string | null = null;

    if (input.giftCardId || (input.giftCardCode && input.giftCardCode.trim())) {
      const gc = await safeRetailQuery(
        () =>
          (prisma as any).giftCard.findFirst({
            where: input.giftCardId
              ? { tenantId, id: input.giftCardId }
              : { tenantId, code: input.giftCardCode!.trim().toUpperCase() },
          }),
        null as any
      );
      if (!gc) {
        giftCardError = "Gift card not found.";
      } else if (gc.status !== "active") {
        giftCardError = `Gift card is ${gc.status}.`;
      } else if (gc.expiresAt && new Date(gc.expiresAt) < now) {
        giftCardError = "Gift card has expired.";
      } else if (Number(gc.currentBalance) <= 0) {
        giftCardError = "Gift card has zero remaining balance.";
      } else if (gc.customerId && customerId && gc.customerId !== customerId) {
        giftCardError = "This gift card is assigned to a different customer.";
      } else {
        const avail = round2(Number(gc.currentBalance));
        giftCardApplied = Math.min(grandTotal, avail);
        giftCard = { id: gc.id, code: gc.code, availableBalance: avail };
      }
    }

    const amountDue = round2(Math.max(0, grandTotal - giftCardApplied));

    return {
      valid: stockIssues.length === 0 && !couponError && !giftCardError,
      stockIssues,
      items: evaluatedItems,
      subtotal,
      autoPromotionDiscount,
      appliedPromotions,
      couponDiscount,
      appliedCoupon,
      couponError,
      manualDiscount,
      totalDiscount,
      taxAmount,
      shippingAmt,
      giftCardApplied,
      giftCard,
      giftCardError,
      roundOff,
      grandTotal,
      amountDue,
      checkedAt: now.toISOString(),
    };
  }
}
