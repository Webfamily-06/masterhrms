/**
 * Stock Reconciliation / Physical Shelf Count Routes (`/api/stock-takes`)
 *
 * Workflow: `counting` -> `in_review` -> `posted` (atomically creates `StockAdjustment`
 * + `StockMovement` entries via `InventoryMovementService` for all non-zero variances).
 */

import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, requirePermission } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireCoreModule } from "../middleware/entitlements";
import { resolveTenantId } from "../lib/tenant";
import { resolveStoreScope, applyWarehouseScopeToWhere, StoreScopedRequest } from "../middleware/store-scope.middleware";
import { safeRetailQuery } from "../lib/retail-schema-guard";
import { InventoryMovementService } from "../services/inventory-movement.service";
import { STOCK_MOVEMENT_TYPES } from "../services/inventory-movement.types";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const stockTakesRouter = Router();

stockTakesRouter.use(requireAuth, resolveTenantContext, requireCoreModule("commerce"), resolveStoreScope);

// GET /api/stock-takes/status-counts
stockTakesRouter.get("/status-counts", requirePermission("inventory.stock_takes.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const where: any = { tenantId };
    applyWarehouseScopeToWhere(where, req, req.query.warehouseId ? String(req.query.warehouseId) : null);

    const rows = await safeRetailQuery(
      () => (prisma as any).stockTake.findMany({ where, select: { status: true } , take: resolveSafeTake(req), skip: resolveSafeSkip(req, resolveSafeTake(req)) }),
      [] as Array<{ status: string }>
    );

    const counts = { total: rows.length, counting: 0, inReview: 0, posted: 0, cancelled: 0 };
    for (const r of rows) {
      if (r.status === "counting") counts.counting++;
      else if (r.status === "in_review") counts.inReview++;
      else if (r.status === "posted") counts.posted++;
      else if (r.status === "cancelled") counts.cancelled++;
    }
    return res.json(counts);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load stock take counts" });
  }
});

// GET /api/stock-takes - List physical shelf counts
stockTakesRouter.get("/", requirePermission("inventory.stock_takes.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const where: any = { tenantId };
    if (req.query.status && req.query.status !== "all") where.status = String(req.query.status);
    const scopeCheck = applyWarehouseScopeToWhere(where, req, req.query.warehouseId ? String(req.query.warehouseId) : null);
    if (scopeCheck.forbidden) return res.status(403).json({ error: "Forbidden warehouse scope" });

    const list = await safeRetailQuery(
      () =>
        (prisma as any).stockTake.findMany({
          where,
          include: {
            warehouse: { select: { id: true, name: true } },
            store: { select: { id: true, name: true, code: true } },
            lines: {
              include: {
                product: { select: { id: true, name: true, sku: true } },
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: resolveSafeTake(req),
          skip: resolveSafeSkip(req, resolveSafeTake(req)),
        }),
      [] as any[]
    );

    const formatted = list.map((st: any) => {
      const totalLines = st.lines?.length || 0;
      const varianceLines = (st.lines || []).filter((l: any) => Number(l.varianceQty) !== 0).length;
      const netVariance = (st.lines || []).reduce((acc: number, l: any) => acc + Number(l.varianceQty || 0), 0);
      return {
        ...st,
        warehouseName: st.warehouse?.name || "Warehouse",
        storeName: st.store?.name || st.warehouse?.name || "Store",
        totalLines,
        varianceLines,
        netVariance,
      };
    });

    return res.json(formatted);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list stock takes" });
  }
});

// POST /api/stock-takes - Start a new stock take seeded with live system quantities
stockTakesRouter.post("/", requirePermission("inventory.stock_takes.create"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { warehouseId, storeId, notes, productIds } = req.body;
    let resolvedWh = warehouseId || req.storeScope?.activeWarehouseId;
    if (!resolvedWh) {
      const wh = await prisma.warehouse.findFirst({ where: { tenantId, isDefault: true } });
      resolvedWh = wh?.id || (await prisma.warehouse.findFirst({ where: { tenantId } }))?.id;
    }
    if (!resolvedWh) return res.status(400).json({ error: "Warehouse is required to start a stock take." });

    const products = await prisma.product.findMany({
      where: {
        tenantId,
        isActive: true,
        ...(Array.isArray(productIds) && productIds.length > 0 ? { id: { in: productIds } } : {}),
      },
      include: {
        warehouseStocks: { where: { warehouseId: resolvedWh } },
      },
      take: 500,
    });

    const count = await safeRetailQuery(() => (prisma as any).stockTake.count({ where: { tenantId } }), 0);
    const referenceNo = `STAK-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}-${Math.floor(100 + Math.random() * 900)}`;

    const created = await (prisma as any).stockTake.create({
      data: {
        tenantId,
        referenceNo,
        warehouseId: resolvedWh,
        storeId: storeId || req.storeScope?.activeStoreId || null,
        status: "counting",
        notes: notes || "",
        createdById: req.user?.userId || null,
        lines: {
          create: products
            .filter((p) => String(p.type || "").toLowerCase() !== "service")
            .map((p) => {
              const sysQty = p.warehouseStocks.reduce((s, ws) => s + Number(ws.quantity), 0);
              return {
                productId: p.id,
                systemQty: sysQty,
                countedQty: sysQty,
                varianceQty: 0,
              };
            }),
        },
      },
      include: {
        warehouse: true,
        lines: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
    });

    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to start stock take" });
  }
});

// PUT /api/stock-takes/:id/counts - Save physical counted quantities & recompute variances
stockTakesRouter.put("/:id/counts", requirePermission("inventory.stock_takes.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const { lines, notes } = req.body;

    const st = await (prisma as any).stockTake.findFirst({ where: { id, tenantId }, include: { lines: true } });
    if (!st) return res.status(404).json({ error: "Stock take not found" });
    if (st.status === "posted" || st.status === "cancelled") {
      return res.status(400).json({ error: `Cannot edit a ${st.status} stock take.` });
    }

    const lineMap = new Map<string, any>(st.lines.map((l: any) => [l.id, l]));
    await prisma.$transaction(async (tx: any) => {
      if (notes !== undefined) {
        await tx.stockTake.update({ where: { id }, data: { notes } });
      }
      if (Array.isArray(lines)) {
        for (const item of lines) {
          const existing = lineMap.get(item.id);
          if (!existing) continue;
          const counted = Number(item.countedQty ?? existing.countedQty);
          const variance = Math.round((counted - Number(existing.systemQty)) * 1000) / 1000;
          await tx.stockTakeLine.update({
            where: { id: existing.id },
            data: { countedQty: counted, varianceQty: variance, notes: item.notes ?? existing.notes },
          });
        }
      }
    });

    const refreshed = await (prisma as any).stockTake.findFirst({
      where: { id, tenantId },
      include: { warehouse: true, lines: { include: { product: { select: { id: true, name: true, sku: true } } } } },
    });
    return res.json(refreshed);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to save stock counts" });
  }
});

// POST /api/stock-takes/:id/submit-review - Transition Counting -> In Review
stockTakesRouter.post("/:id/submit-review", requirePermission("inventory.stock_takes.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const updated = await (prisma as any).stockTake.updateMany({
      where: { id, tenantId, status: "counting" },
      data: { status: "in_review" },
    });
    if (updated.count === 0) return res.status(400).json({ error: "Only stock takes in 'counting' status can be submitted for review." });
    return res.json({ success: true, status: "in_review" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to submit for review" });
  }
});

// POST /api/stock-takes/:id/post - Approve & post variances cleanly as StockAdjustment + StockMovements
stockTakesRouter.post("/:id/post", requirePermission("inventory.stock_takes.approve"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const actorId = req.user?.userId || (req.user as any)?.id;

    const st = await (prisma as any).stockTake.findFirst({
      where: { id, tenantId },
      include: { lines: true },
    });
    if (!st) return res.status(404).json({ error: "Stock take not found" });
    if (st.status === "posted") return res.status(409).json({ error: "Stock take is already posted." });
    if (st.status === "cancelled") return res.status(400).json({ error: "Cannot post a cancelled stock take." });

    const varianceLines = (st.lines || []).filter((l: any) => Number(l.varianceQty) !== 0);

    const result = await prisma.$transaction(async (tx: any) => {
      let createdAdjustmentId: string | null = null;

      if (varianceLines.length > 0) {
        const netSum = varianceLines.reduce((acc: number, l: any) => acc + Number(l.varianceQty), 0);
        const adj = await tx.stockAdjustment.create({
          data: {
            tenantId,
            warehouseId: st.warehouseId,
            type: netSum >= 0 ? "addition" : "subtraction",
            reason: `Stock Reconciliation ${st.referenceNo}`,
            date: new Date(),
            details: {
              create: varianceLines.map((l: any) => ({
                productId: l.productId,
                quantity: Math.abs(Number(l.varianceQty)),
              })),
            },
          },
        });
        createdAdjustmentId = adj.id;

        for (const l of varianceLines) {
          const v = Number(l.varianceQty);
          if (v > 0) {
            await InventoryMovementService.increaseStock({
              tenantId,
              productId: l.productId,
              warehouseId: st.warehouseId,
              quantity: v,
              movementType: STOCK_MOVEMENT_TYPES.ADJUSTMENT_IN,
              referenceType: "STOCK_TAKE",
              referenceId: st.id,
              createdById: actorId,
              notes: `Stock take surplus (${st.referenceNo})`,
              tx,
            });
          } else if (v < 0) {
            await InventoryMovementService.decreaseStock({
              tenantId,
              productId: l.productId,
              warehouseId: st.warehouseId,
              quantity: Math.abs(v),
              movementType: STOCK_MOVEMENT_TYPES.ADJUSTMENT_OUT,
              referenceType: "STOCK_TAKE",
              referenceId: st.id,
              createdById: actorId,
              notes: `Stock take shrinkage (${st.referenceNo})`,
              tx,
            });
          }
        }
      }

      const posted = await tx.stockTake.update({
        where: { id: st.id },
        data: {
          status: "posted",
          postedById: actorId || null,
          postedAt: new Date(),
          adjustmentId: createdAdjustmentId,
        },
      });
      return { posted, adjustmentId: createdAdjustmentId, varianceCount: varianceLines.length };
    });

    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to post stock take" });
  }
});
