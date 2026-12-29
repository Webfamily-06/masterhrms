import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, requirePermission, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { InventoryMovementService } from "../services/inventory-movement.service";
import { STOCK_MOVEMENT_TYPES } from "../services/inventory-movement.types";
import { InsufficientStockError, InvalidQuantityError } from "../services/inventory-movement.errors";
import { autoPostStockAdjustmentToLedger } from "../services/ledger-posting.service";
import { broadcastToTenant } from "../socket";
import { resolveTenantId } from "../lib/tenant";

import { parsePaginationParams, formatPaginatedResponse } from "../lib/pagination";
import { requireCoreModule } from "../middleware/entitlements";
import { resolveStoreScope, StoreScopedRequest } from "../middleware/store-scope.middleware";
import { canViewInventoryCosts, redactProductCostFields } from "../lib/retail-schema-guard";

export const adjustmentsRouter = Router();

// Enforce Request-Scoped Tenant Context, Store Scoping and Product POS Entitlement on all stock adjustment endpoints
adjustmentsRouter.use(requireAuth, resolveTenantContext, requireCoreModule("commerce"), resolveStoreScope);

/**
 * GET /api/adjustments
 * List physical stock adjustments for the tenant with aggregated metrics (Stocky Rule 0)
 */
adjustmentsRouter.get("/", requirePermission("inventory.stock.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pagination = parsePaginationParams(req, "createdAt", 25);
    const { warehouseId, type } = req.query;
    const where: any = { tenantId };

    if (warehouseId && warehouseId !== "all") {
      where.warehouseId = String(warehouseId);
    }
    if (type && type !== "all") {
      where.type = String(type);
    }
    if (pagination.search) {
      where.OR = [
        { reason: { contains: pagination.search } },
        { warehouse: { name: { contains: pagination.search } } },
        { details: { some: { product: { name: { contains: pagination.search } } } } },
      ];
    }

    const sortField = ["createdAt", "updatedAt", "type"].includes(pagination.sortField)
      ? pagination.sortField
      : "createdAt";

    const [total, adjustments] = await Promise.all([
      prisma.stockAdjustment.count({ where }),
      prisma.stockAdjustment.findMany({
        where,
        include: {
          warehouse: true,
          details: {
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  sku: true,
                  purchasePrice: true,
                  salePrice: true,
                  unit: true,
                },
              },
            },
          },
        },
        orderBy: { [sortField]: pagination.sortType },
        ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
      }),
    ]);

    // Compute summary metrics
    let totalAdditionsCount = 0;
    let totalSubtractionsCount = 0;
    let totalAddedUnits = 0;
    let totalSubtractedUnits = 0;
    let totalValuationImpact = 0;

    for (const adj of adjustments) {
      const isAdd = adj.type.toLowerCase() === "addition";
      if (isAdd) {
        totalAdditionsCount++;
      } else {
        totalSubtractionsCount++;
      }

      for (const d of adj.details) {
        const qty = Number(d.quantity || 0);
        const price = Number(d.product?.purchasePrice || 0);
        if (isAdd) {
          totalAddedUnits += qty;
        } else {
          totalSubtractedUnits += qty;
        }
        totalValuationImpact += qty * price;
      }
    }

    const canSeeCosts = canViewInventoryCosts(req);
    const sanitizedAdjustments = adjustments.map((adj) => ({
      ...adj,
      details: adj.details.map((d) => ({
        ...d,
        product: d.product ? redactProductCostFields(d.product as any, canSeeCosts) : d.product,
      })),
    }));

    const metrics: any = {
      totalCount: total,
      totalAdditionsCount,
      totalSubtractionsCount,
      totalAddedUnits,
      totalSubtractedUnits,
      netUnitsAdjusted: totalAddedUnits - totalSubtractedUnits,
      ...(canSeeCosts ? { totalValuationImpact } : {}),
    };

    if (pagination.isPaginated) {
      const envelope = formatPaginatedResponse(sanitizedAdjustments, total, pagination);
      return res.json({ ...envelope, metrics });
    }

    res.setHeader("X-Total-Count", String(total));
    return res.json({
      data: sanitizedAdjustments,
      metrics,
    });
  } catch (err: any) {
    console.error("GET /api/adjustments error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch stock adjustments" });
  }
});

/**
 * GET /api/adjustments/:id
 * Retrieve single physical adjustment details
 */
adjustmentsRouter.get("/:id", requirePermission("inventory.stock.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const adjustment = await prisma.stockAdjustment.findFirst({
      where: { id: req.params.id, tenantId },
      include: {
        warehouse: true,
        details: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!adjustment) {
      return res.status(404).json({ error: "Stock adjustment record not found" });
    }

    return res.json({ data: adjustment });
  } catch (err: any) {
    console.error("GET /api/adjustments/:id error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch adjustment details" });
  }
});

/**
 * POST /api/adjustments
 * Record a new physical stock adjustment or physical inventory audit reconciliation
 */
adjustmentsRouter.post("/", requirePermission("inventory.stock.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { warehouseId, type, reason, details, counts, mode } = req.body;

    if (!warehouseId) {
      return res.status(400).json({ error: "Target warehouse is required" });
    }

    // Verify warehouse exists
    const warehouse = await prisma.warehouse.findFirst({
      where: { id: warehouseId, tenantId },
    });
    if (!warehouse) {
      return res.status(404).json({ error: "Selected warehouse does not exist or unauthorized" });
    }

    // Physical count audit reconciliation mode
    if (mode === "reconcile" || (counts && Array.isArray(counts))) {
      if (!counts || counts.length === 0) {
        return res.status(400).json({ error: "Physical counts list is required for reconciliation" });
      }

      const adjustment = await InventoryMovementService.reconcilePhysicalStock({
        tenantId,
        warehouseId,
        reason,
        counts,
      });

      if (adjustment) {
        // Auto-post to GL
        let totalValuation = 0;
        for (const d of adjustment.details) {
          const product = await prisma.product.findUnique({
            where: { id: d.productId },
            select: { purchasePrice: true },
          });
          totalValuation += Number(d.quantity) * Number(product?.purchasePrice || 0);
        }

        await autoPostStockAdjustmentToLedger({
          tenantId,
          adjustmentId: adjustment.id,
          warehouseName: warehouse.name,
          type: adjustment.type as "addition" | "subtraction",
          totalValue: Math.round(totalValuation * 100) / 100,
          reason: adjustment.reason || "Physical Audit Reconciliation",
        });

        broadcastToTenant(tenantId, "stock:adjusted", {
          adjustmentId: adjustment.id,
          warehouseId,
          type: adjustment.type,
        });
      }

      return res.status(200).json({
        data: adjustment,
        message: adjustment
          ? `Physical stock audit reconciliation recorded and ledger posted successfully`
          : "Stock counts already match system records. No adjustments needed.",
      });
    }

    if (!type || !["addition", "subtraction"].includes(type)) {
      return res.status(400).json({ error: 'Adjustment type must be either "addition" or "subtraction"' });
    }
    if (!details || !Array.isArray(details) || details.length === 0) {
      return res.status(400).json({ error: "At least one product item line is required for adjustment" });
    }

    // Execute atomic balance movements
    const adjustment = await InventoryMovementService.recordAdjustment({
      tenantId,
      warehouseId,
      type,
      reason,
      details: details.map((d: any) => ({
        productId: d.productId,
        quantity: d.quantity !== undefined ? d.quantity : 1,
      })),
    });

    // Calculate valuation for double-entry GL auto-posting
    let totalValuation = 0;
    const productIds = details.map((d: any) => d.productId);
    // @bounded-exception: mutation-batch-or-cascade — Internal POST / (product) requires complete scoped set for transactional/business integrity
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, purchasePrice: true },
    });
    const priceMap = new Map<string, number>();
    products.forEach((p) => priceMap.set(p.id, Number(p.purchasePrice || 0)));

    for (const d of details) {
      const qty = Number(d.quantity || 1);
      const cost = priceMap.get(d.productId) || 0;
      totalValuation += qty * cost;
    }

    // Auto-post to General Ledger
    await autoPostStockAdjustmentToLedger({
      tenantId,
      adjustmentId: adjustment.id,
      warehouseName: warehouse.name,
      type,
      totalValue: Math.round(totalValuation * 100) / 100,
      reason,
    });

    // Real-time broadcast
    broadcastToTenant(tenantId, "stock:adjusted", {
      adjustmentId: adjustment.id,
      warehouseId,
      type,
    });

    return res.status(201).json({
      data: adjustment,
      message: `Stock adjustment (${type.toUpperCase()}) recorded and ledger posted successfully`,
    });
  } catch (err: any) {
    console.error("POST /api/adjustments error:", err);
    if (err instanceof InsufficientStockError || err.code === "INSUFFICIENT_STOCK" || err.message?.includes("Insufficient stock")) {
      return res.status(409).json({ error: err.message, code: "INSUFFICIENT_STOCK" });
    }
    if (err instanceof InvalidQuantityError || err.code === "INVALID_QUANTITY") {
      return res.status(400).json({ error: err.message, code: "INVALID_QUANTITY" });
    }
    return res.status(400).json({ error: err.message || "Failed to record stock adjustment" });
  }
});

/**
 * DELETE /api/adjustments/:id
 * Safely reverses stock movements before removing an adjustment record (Admin / Store Manager only)
 */
adjustmentsRouter.delete("/:id", requirePermission("inventory.stock.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const adj = await prisma.stockAdjustment.findFirst({
      where: { id: req.params.id, tenantId },
      include: { details: true },
    });
    if (!adj) return res.status(404).json({ error: "Stock adjustment not found" });

    const isAddition = adj.type.toLowerCase() === "addition";
    const actorId = req.user?.userId || undefined;

    await prisma.$transaction(async (tx: any) => {
      for (const d of adj.details) {
        const qty = Number(d.quantity || 0);
        if (qty <= 0) continue;
        if (isAddition) {
          await InventoryMovementService.decreaseStock({
            tenantId,
            productId: d.productId,
            warehouseId: adj.warehouseId,
            quantity: qty,
            movementType: STOCK_MOVEMENT_TYPES.ADJUSTMENT_OUT,
            referenceType: "ADJUSTMENT_REVERSAL",
            referenceId: adj.id,
            createdById: actorId,
            notes: `Reversed deleted addition adjustment (${adj.reason || adj.id})`,
            tx,
          });
        } else {
          await InventoryMovementService.increaseStock({
            tenantId,
            productId: d.productId,
            warehouseId: adj.warehouseId,
            quantity: qty,
            movementType: STOCK_MOVEMENT_TYPES.ADJUSTMENT_IN,
            referenceType: "ADJUSTMENT_REVERSAL",
            referenceId: adj.id,
            createdById: actorId,
            notes: `Reversed deleted subtraction adjustment (${adj.reason || adj.id})`,
            tx,
          });
        }
      }
      await tx.stockAdjustment.delete({ where: { id: adj.id } });
    });

    broadcastToTenant(tenantId, "stock:adjusted", { adjustmentId: adj.id, reversed: true });
    return res.json({ success: true, message: "Stock adjustment deleted and inventory impact reversed." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to reverse stock adjustment" });
  }
});
