import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, requirePermission, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { resolveTenantId } from "../lib/tenant";
import { parsePaginationParams, formatPaginatedResponse, resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { InventoryMovementService } from "../services/inventory-movement.service";
import { STOCK_MOVEMENT_TYPES } from "../services/inventory-movement.types";
import { requireWithinLimit } from "../middleware/limits";
import { requireCoreModule } from "../middleware/entitlements";
import { AuditService } from "../services/audit.service";
import { OutboxService } from "../services/outbox.service";
import { resolveStoreScope, StoreScopedRequest } from "../middleware/store-scope.middleware";
import { canViewInventoryCosts, redactProductCostFields, safeRetailQuery } from "../lib/retail-schema-guard";

export const productsRouter = Router();

// Enforce Request-Scoped Tenant Context, Store Scoping and Product POS Entitlement on all product catalog & inventory endpoints
productsRouter.use(requireAuth, resolveTenantContext, requireCoreModule("commerce"), resolveStoreScope);

// Helper to ensure default warehouse exists
async function ensureDefaultWarehouse(tenantId: string) {
  let wh = await prisma.warehouse.findFirst({
    where: { tenantId, isDefault: true },
  });
  if (!wh) {
    wh = await prisma.warehouse.create({
      data: {
        tenantId,
        name: "Main Central Warehouse",
        location: "Hub Terminal A",
        isDefault: true,
      },
    });
  }
  return wh;
}

// GET /api/products/summary - 6 KPI Strip for Products & Manage Stock (redacts stockValueAtCost for Cashiers)
productsRouter.get("/summary", requirePermission("inventory.products.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const warehouseId =
      (req.query.warehouseId && req.query.warehouseId !== "all" ? String(req.query.warehouseId) : null) ||
      req.storeScope?.activeWarehouseId ||
      null;

    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (product) totals
    const products = await prisma.product.findMany({
      where: { tenantId, isActive: true },
      include: {
        warehouseStocks: warehouseId ? { where: { warehouseId } } : true,
      },
    });

    let inStockCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let missingImageCount = 0;
    let unitsOnHand = 0;
    let stockValueAtCost = 0;

    for (const p of products) {
      const qty = p.warehouseStocks.reduce((s, ws) => s + Number(ws.quantity || 0), 0);
      unitsOnHand += qty;
      stockValueAtCost += qty * Number(p.purchasePrice || 0);
      if (qty <= 0) outOfStockCount++;
      else {
        inStockCount++;
        if (qty <= (p.lowStockThreshold || 5)) lowStockCount++;
      }
      if (!p.image || p.image.includes("no-image")) missingImageCount++;
    }

    const canSeeCosts = canViewInventoryCosts(req);
    return res.json({
      totalProducts: products.length,
      inStockCount,
      unitsOnHand: Math.round(unitsOnHand * 1000) / 1000,
      avgUnitsPerProduct: products.length > 0 ? Math.round(unitsOnHand / products.length) : 0,
      lowStockCount,
      outOfStockCount,
      missingImageCount,
      canViewCosts: canSeeCosts,
      ...(canSeeCosts ? { stockValueAtCost: Math.round(stockValueAtCost * 100) / 100 } : {}),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load product summary" });
  }
});

// POST /api/products/bulk-delete | /bulk-price | /bulk-status | /bulk-featured
productsRouter.post("/bulk-delete", requirePermission("inventory.products.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const ids: string[] = Array.isArray(req.body.ids) ? req.body.ids.map(String).filter(Boolean) : [];
    if (ids.length === 0) return res.status(400).json({ error: "ids array is required" });
    const updated = await prisma.product.updateMany({ where: { tenantId, id: { in: ids } }, data: { isActive: false } });
    return res.json({ success: true, affected: updated.count });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Bulk delete failed" });
  }
});

productsRouter.post("/bulk-price", requirePermission("inventory.products.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const ids: string[] = Array.isArray(req.body.ids) ? req.body.ids.map(String).filter(Boolean) : [];
    const mode = String(req.body.mode || "fixed"); // "fixed" | "percent_increase" | "percent_decrease"
    const value = Number(req.body.value || 0);
    if (ids.length === 0) return res.status(400).json({ error: "ids array is required" });

    // @bounded-exception: mutation-batch-or-cascade — Internal POST /bulk-price (product) requires complete scoped set for transactional/business integrity
    const rows = await prisma.product.findMany({ where: { tenantId, id: { in: ids } }, select: { id: true, salePrice: true } });
    await prisma.$transaction(
      rows.map((r) => {
        const cur = Number(r.salePrice || 0);
        const nextPrice =
          mode === "percent_increase"
            ? Math.round(cur * (1 + value / 100) * 100) / 100
            : mode === "percent_decrease"
            ? Math.max(0, Math.round(cur * (1 - value / 100) * 100) / 100)
            : Math.max(0, value);
        return prisma.product.update({ where: { id: r.id }, data: { salePrice: nextPrice } });
      })
    );
    return res.json({ success: true, affected: rows.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Bulk price update failed" });
  }
});

productsRouter.post("/bulk-status", requirePermission("inventory.products.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const ids: string[] = Array.isArray(req.body.ids) ? req.body.ids.map(String).filter(Boolean) : [];
    const isActive = Boolean(req.body.isActive);
    if (ids.length === 0) return res.status(400).json({ error: "ids array is required" });
    const updated = await prisma.product.updateMany({ where: { tenantId, id: { in: ids } }, data: { isActive } });
    return res.json({ success: true, affected: updated.count });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Bulk status update failed" });
  }
});

productsRouter.post("/bulk-featured", requirePermission("inventory.products.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const ids: string[] = Array.isArray(req.body.ids) ? req.body.ids.map(String).filter(Boolean) : [];
    const isFeatured = Boolean(req.body.isFeatured);
    if (ids.length === 0) return res.status(400).json({ error: "ids array is required" });
    for (const productId of ids) {
      await safeRetailQuery(
        () =>
          (prisma as any).productRetailMeta.upsert({
            where: { productId },
            update: { isFeatured },
            create: { tenantId, productId, isFeatured },
          }),
        null
      );
    }
    return res.json({ success: true, affected: ids.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Bulk featured update failed" });
  }
});

// GET /api/products/stock-history - Product-level Stock Ledger (`Opening / In / Sold / Adjusted Out / Closing`)
productsRouter.get("/stock-history", requirePermission("inventory.stock.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { warehouseId, categoryId, productId, startDate, endDate } = req.query;
    const targetWh =
      (warehouseId && warehouseId !== "all" ? String(warehouseId) : null) ||
      req.storeScope?.activeWarehouseId ||
      null;

    const prodWhere: any = { tenantId, isActive: true };
    if (categoryId && categoryId !== "all") prodWhere.categoryId = String(categoryId);
    if (productId && productId !== "all") prodWhere.id = String(productId);

    const movWhere: any = { tenantId };
    if (targetWh) movWhere.warehouseId = targetWh;
    if (productId && productId !== "all") movWhere.productId = String(productId);
    if (startDate || endDate) {
      movWhere.createdAt = {};
      if (startDate) movWhere.createdAt.gte = new Date(String(startDate));
      if (endDate) movWhere.createdAt.lte = new Date(String(endDate));
    }

    const [products, movements] = await Promise.all([
      prisma.product.findMany({
        where: prodWhere,
        include: {
          category: { select: { name: true } },
          warehouseStocks: targetWh ? { where: { warehouseId: targetWh } } : true,
        },
        take: 300,
      }),
      prisma.stockMovement.findMany({
        where: movWhere,
        include: { warehouse: { select: { name: true } }, product: { select: { name: true, sku: true } } },
        orderBy: { createdAt: "desc" },
        take: 1000,
      }),
    ]);

    const movByProd = new Map<string, any[]>();
    for (const m of movements) {
      const arr = movByProd.get(m.productId) || [];
      arr.push(m);
      movByProd.set(m.productId, arr);
    }

    const ledger = products.map((p) => {
      const closing = p.warehouseStocks.reduce((s, ws) => s + Number(ws.quantity || 0), 0);
      const list = movByProd.get(p.id) || [];
      let stockIn = 0;
      let sold = 0;
      let adjustedOut = 0;

      for (const m of list) {
        const q = Number(m.quantity || 0);
        const mt = String(m.movementType || "").toUpperCase();
        if (q > 0 || mt.includes("IN") || mt.includes("PURCHASE") || mt.includes("OPENING")) {
          stockIn += Math.abs(q);
        } else if (mt.includes("SALE")) {
          sold += Math.abs(q);
        } else {
          adjustedOut += Math.abs(q);
        }
      }
      const opening = Math.max(0, Math.round((closing - stockIn + sold + adjustedOut) * 1000) / 1000);
      return {
        productId: p.id,
        productName: p.name,
        sku: p.sku,
        categoryName: p.category?.name || "General",
        opening,
        stockIn: Math.round(stockIn * 1000) / 1000,
        sold: Math.round(sold * 1000) / 1000,
        adjustedOut: Math.round(adjustedOut * 1000) / 1000,
        closing: Math.round(closing * 1000) / 1000,
      };
    });

    return res.json({
      ledger,
      movements: movements.slice(0, 200).map((m) => ({
        id: m.id,
        productId: m.productId,
        productName: m.product?.name || "Product",
        sku: m.product?.sku || "",
        warehouseName: m.warehouse?.name || "Warehouse",
        movementType: m.movementType,
        quantity: Number(m.quantity),
        beforeQuantity: Number(m.beforeQuantity),
        afterQuantity: Number(m.afterQuantity),
        referenceType: m.referenceType,
        notes: m.notes || "",
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load stock history" });
  }
});

// Variant Attributes CRUD (`/api/products/variant-attributes`)
productsRouter.get("/variant-attributes", requirePermission("inventory.categories.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const attrs = await safeRetailQuery(
      () =>
        (prisma as any).variantAttribute.findMany({
          where: { tenantId },
          include: { options: { orderBy: { sortOrder: "asc" } } },
          orderBy: { name: "asc" },
          take: resolveSafeTake(req),
          skip: resolveSafeSkip(req, resolveSafeTake(req)),
        }),
      [] as any[]
    );
    return res.json(attrs);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load variant attributes" });
  }
});

productsRouter.post("/variant-attributes", requirePermission("inventory.categories.create"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, values, isActive } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: "Attribute name is required" });
    const opts: string[] = Array.isArray(values)
      ? values.map((v: any) => String(v).trim()).filter(Boolean)
      : String(values || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

    const created = await (prisma as any).variantAttribute.create({
      data: {
        tenantId,
        name: String(name).trim(),
        isActive: isActive !== false,
        options: { create: opts.map((v, idx) => ({ value: v, sortOrder: idx })) },
      },
      include: { options: true },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    if (err.code === "P2002") return res.status(409).json({ error: "Attribute name already exists." });
    return res.status(500).json({ error: err.message || "Failed to create attribute" });
  }
});

productsRouter.put("/variant-attributes/:id", requirePermission("inventory.categories.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const { name, values, isActive } = req.body;
    const existing = await (prisma as any).variantAttribute.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Attribute not found" });

    await prisma.$transaction(async (tx: any) => {
      await tx.variantAttribute.update({
        where: { id },
        data: {
          ...(name !== undefined ? { name: String(name).trim() } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
        },
      });
      if (values !== undefined) {
        const opts: string[] = Array.isArray(values)
          ? values.map((v: any) => String(v).trim()).filter(Boolean)
          : String(values || "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean);
        await tx.variantOption.deleteMany({ where: { attributeId: id } });
        if (opts.length > 0) {
          await tx.variantOption.createMany({
            data: opts.map((v, idx) => ({ attributeId: id, value: v, sortOrder: idx })),
            skipDuplicates: true,
          });
        }
      }
    });
    const fresh = await (prisma as any).variantAttribute.findFirst({ where: { id, tenantId }, include: { options: true } });
    return res.json(fresh);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update attribute" });
  }
});

productsRouter.delete("/variant-attributes/:id", requirePermission("inventory.categories.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const deleted = await (prisma as any).variantAttribute.deleteMany({ where: { id: req.params.id, tenantId } });
    if (deleted.count === 0) return res.status(404).json({ error: "Attribute not found" });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete attribute" });
  }
});

// Product Warranties CRUD (`/api/products/warranties`)
productsRouter.get("/warranties", requirePermission("inventory.categories.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const list = await safeRetailQuery(
      () =>
        (prisma as any).productWarranty.findMany({
          where: { tenantId },
          include: { _count: { select: { productMetas: true } } },
          orderBy: { createdAt: "desc" },
          take: resolveSafeTake(req),
          skip: resolveSafeSkip(req, resolveSafeTake(req)),
        }),
      [] as any[]
    );
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load warranties" });
  }
});

productsRouter.post("/warranties", requirePermission("inventory.categories.create"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, durationValue, durationUnit, description, isActive } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: "Warranty name is required" });
    const created = await (prisma as any).productWarranty.create({
      data: {
        tenantId,
        name: String(name).trim(),
        durationValue: Math.max(1, Number(durationValue || 12)),
        durationUnit: ["days", "months", "years"].includes(durationUnit) ? durationUnit : "months",
        description: description || null,
        isActive: isActive !== false,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create warranty" });
  }
});

productsRouter.put("/warranties/:id", requirePermission("inventory.categories.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, durationValue, durationUnit, description, isActive } = req.body;
    const updated = await (prisma as any).productWarranty.updateMany({
      where: { id: req.params.id, tenantId },
      data: {
        ...(name !== undefined ? { name: String(name).trim() } : {}),
        ...(durationValue !== undefined ? { durationValue: Math.max(1, Number(durationValue)) } : {}),
        ...(durationUnit !== undefined ? { durationUnit } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
      },
    });
    if (updated.count === 0) return res.status(404).json({ error: "Warranty not found" });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update warranty" });
  }
});

productsRouter.delete("/warranties/:id", requirePermission("inventory.categories.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const deleted = await (prisma as any).productWarranty.deleteMany({ where: { id: req.params.id, tenantId } });
    if (deleted.count === 0) return res.status(404).json({ error: "Warranty not found" });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete warranty" });
  }
});

// POST /api/products/stock/set - Inline Set exact quantity from Manage Stock Command Center
productsRouter.post("/stock/set", requirePermission("inventory.stock.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { productId, warehouseId, quantity, reason } = req.body;
    if (!productId || quantity === undefined) return res.status(400).json({ error: "productId and quantity are required" });
    let whId = warehouseId || req.storeScope?.activeWarehouseId;
    if (!whId) whId = (await ensureDefaultWarehouse(tenantId)).id;

    const current = await prisma.productWarehouse.findUnique({
      where: { productId_warehouseId: { productId, warehouseId: whId } },
    });
    const beforeQty = Number(current?.quantity || 0);
    const targetQty = Math.max(0, Number(quantity));
    const delta = Math.round((targetQty - beforeQty) * 1000) / 1000;

    if (delta > 0) {
      await InventoryMovementService.increaseStock({
        tenantId,
        productId,
        warehouseId: whId,
        quantity: delta,
        movementType: STOCK_MOVEMENT_TYPES.ADJUSTMENT_IN,
        referenceType: "SET_QUANTITY",
        createdById: req.user?.userId,
        notes: reason || `Inline set stock from ${beforeQty} to ${targetQty}`,
      });
    } else if (delta < 0) {
      await InventoryMovementService.decreaseStock({
        tenantId,
        productId,
        warehouseId: whId,
        quantity: Math.abs(delta),
        movementType: STOCK_MOVEMENT_TYPES.ADJUSTMENT_OUT,
        referenceType: "SET_QUANTITY",
        createdById: req.user?.userId,
        notes: reason || `Inline set stock from ${beforeQty} to ${targetQty}`,
      });
    }

    return res.json({ success: true, productId, warehouseId: whId, beforeQty, afterQty: targetQty });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to set stock quantity" });
  }
});

// GET /api/products - List all products for tenant (Stocky Rule 0: Universal Query Contract + Cashier Cost Redaction)
productsRouter.get("/", requirePermission("inventory.products.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pagination = parsePaginationParams(req, "createdAt", 50);
    const { categoryId, brandId, warehouseId, type } = req.query;

    const where: any = { tenantId, isActive: true };

    if (pagination.search) {
      where.OR = [
        { name: { contains: pagination.search } },
        { sku: { contains: pagination.search } },
        { barcode: { contains: pagination.search } },
      ];
    }

    if (categoryId && categoryId !== "all") where.categoryId = String(categoryId);
    if (brandId && brandId !== "all") where.brandId = String(brandId);
    if (type && type !== "all") where.type = String(type);
    if (warehouseId && warehouseId !== "all") {
      where.warehouseStocks = { some: { warehouseId: String(warehouseId) } };
    }

    const sortField = ["name", "createdAt", "updatedAt", "salePrice"].includes(pagination.sortField)
      ? pagination.sortField
      : "createdAt";

    const [total, products] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        include: {
          category: true,
          brand: true,
          unit: true,
          taxRate: true,
          warehouseStocks: {
            include: {
              warehouse: true,
            },
          },
        },
        orderBy: { [sortField]: pagination.sortType },
        ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
      }),
    ]);

    const canSeeCosts = canViewInventoryCosts(req);
    const prodIds = products.map((p) => p.id);
    const [retailMetas, variantRows] = prodIds.length
      ? await Promise.all([
          safeRetailQuery(
            () =>
              // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for productRetailMeta in GET / is bounded by parent ID set
              (prisma as any).productRetailMeta.findMany({
                where: { tenantId, productId: { in: prodIds } },
                include: { warranty: { select: { id: true, name: true, durationValue: true, durationUnit: true } } },
              }),
            [] as any[]
          ),
          safeRetailQuery(
            () =>
              // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for productVariant in GET / is bounded by parent ID set
              (prisma as any).productVariant.findMany({
                where: { tenantId, productId: { in: prodIds }, isActive: true },
                include: { stocks: true },
              }),
            [] as any[]
          ),
        ])
      : [[], []];
    const metaByProd = new Map<string, any>(retailMetas.map((m: any) => [m.productId, m]));
    const variantsByProd = new Map<string, any[]>();
    for (const v of variantRows) {
      const list = variantsByProd.get(v.productId) || [];
      list.push(redactProductCostFields({ ...v, salePrice: Number(v.salePrice), purchasePrice: Number(v.purchasePrice) }, canSeeCosts));
      variantsByProd.set(v.productId, list);
    }

    const formatted = products.map((p) => {
      const totalStock = p.warehouseStocks.reduce((sum, ws) => sum + Number(ws.quantity), 0);
      const meta = metaByProd.get(p.id);
      const baseDto = {
        id: p.id,
        name: p.name,
        type: p.type,
        sku: p.sku,
        barcode: p.barcode || p.sku,
        hsn_sac: p.hsnSac,
        categoryId: p.categoryId,
        categoryName: p.category ? p.category.name : "General",
        categoryColor: p.category ? p.category.color : "#3b82f6",
        category: p.category ? p.category.name : "General",
        brandId: p.brandId,
        brandName: p.brand ? p.brand.name : "",
        taxRate: p.taxRate ? Number(p.taxRate.rate) : 18,
        taxName: p.taxRate ? p.taxRate.name : "GST 18%",
        gst_rate: p.taxRate ? Number(p.taxRate.rate) : 18,
        salePrice: Number(p.salePrice),
        purchasePrice: Number(p.purchasePrice),
        price: Number(p.salePrice),
        mrp: meta?.mrp !== undefined && meta?.mrp !== null ? Number(meta.mrp) : null,
        trackingMode: meta?.trackingMode || "none",
        warrantyId: meta?.warrantyId || null,
        warrantyName: meta?.warranty?.name || null,
        shippingCharge: Number(meta?.shippingCharge || 0),
        isFeatured: Boolean(meta?.isFeatured),
        manufacturedAt: meta?.manufacturedAt ? new Date(meta.manufacturedAt).toISOString() : null,
        expiresAt: meta?.expiresAt ? new Date(meta.expiresAt).toISOString() : null,
        variants: variantsByProd.get(p.id) || [],
        unit: p.unit ? p.unit.name : "Pcs",
        quantity: totalStock,
        stock: totalStock,
        low_stock_threshold: p.lowStockThreshold,
        lowStockThreshold: p.lowStockThreshold,
        warehouseStocks: p.warehouseStocks.map((ws) => ({
          warehouseId: ws.warehouseId,
          warehouseName: ws.warehouse.name,
          quantity: Number(ws.quantity),
        })),
        image: p.image || "/images/no-image.png",
        shortDescription: p.shortDescription || "",
        description: p.description || "",
        isActive: p.isActive,
        createdAt: p.createdAt.toISOString(),
      };
      return redactProductCostFields(baseDto, canSeeCosts);
    });

    if (pagination.isPaginated) {
      return res.json(formatPaginatedResponse(formatted, total, pagination));
    }

    res.setHeader("X-Total-Count", String(total));
    return res.json(formatted);
  } catch (err: any) {
    console.error("Products GET error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch products" });
  }
});

// POST /api/products - Create a new product
productsRouter.post("/", requirePermission("inventory.products.create"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const body = req.body;

    if (!body.name || !body.name.trim()) {
      return res.status(400).json({ error: "Product name is required" });
    }

    const defaultWh = await ensureDefaultWarehouse(tenantId);
    const sku = body.sku ? body.sku.trim() : "SKU-" + Date.now().toString().slice(-6);

    let categoryId = body.categoryId || null;
    if (!categoryId && body.categoryName) {
      const cat = await prisma.productCategory.findFirst({
        where: { tenantId, name: body.categoryName },
      });
      categoryId = cat
        ? cat.id
        : (await prisma.productCategory.create({ data: { tenantId, name: body.categoryName } })).id;
    }

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          tenantId,
          name: body.name.trim(),
          type: body.type || "Product",
          sku,
          barcode: body.barcode || sku,
          hsnSac: body.hsn_sac || body.hsnSac || "8471",
          categoryId,
          brandId: body.brandId || null,
          unitId: body.unitId || null,
          taxRateId: body.taxRateId || null,
          salePrice: Number(body.salePrice || body.price || 0),
          purchasePrice: Number(body.purchasePrice || 0),
          lowStockThreshold: Number(body.low_stock_threshold || body.lowStockThreshold || 5),
          shortDescription: body.shortDescription || "",
          description: body.description || "",
          image: body.image && body.image.trim() ? body.image.trim() : "/images/no-image.png",
        },
      });

      const initialQty = Number(body.quantity || body.stock || 0);
      if (initialQty > 0) {
        await InventoryMovementService.increaseStock({
          tenantId,
          productId: product.id,
          warehouseId: body.warehouseId || defaultWh.id,
          quantity: initialQty,
          movementType: STOCK_MOVEMENT_TYPES.OPENING_STOCK,
          referenceType: "PRODUCT",
          referenceId: product.id,
          createdById: (req.user as any)?.userId || (req.user as any)?.id,
          notes: "Initial opening stock upon product creation",
          tx,
        });
      } else {
        await tx.productWarehouse.create({
          data: {
            productId: product.id,
            warehouseId: body.warehouseId || defaultWh.id,
            quantity: 0,
          },
        });
      }

      return product;
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "pos.product.created",
      entityType: "Product",
      entityId: result.id,
      newState: { name: result.name, sku: result.sku, salePrice: Number(result.salePrice) },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "pos.product.created",
      entityType: "product",
      entityId: result.id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { name: result.name, sku: result.sku, salePrice: Number(result.salePrice) },
    }).catch(() => {});

    return res.status(201).json(result);
  } catch (err: any) {
    console.error("Products POST error:", err);
    return res.status(500).json({ error: err.message || "Failed to create product" });
  }
});

// PUT /api/products/:id - Update product (metadata, pricing, tax, category - stock updates cannot be overwritten directly)
productsRouter.put("/:id", requirePermission("inventory.products.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const body = req.body;

    const existing = await prisma.product.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: "Product not found" });
    }

    const updated = await prisma.product.update({
      where: { id },
      data: {
        name: body.name !== undefined ? body.name : existing.name,
        type: body.type !== undefined ? body.type : existing.type,
        sku: body.sku !== undefined ? body.sku : existing.sku,
        barcode: body.barcode !== undefined ? body.barcode : existing.barcode,
        hsnSac: body.hsn_sac !== undefined ? body.hsn_sac : existing.hsnSac,
        categoryId: body.categoryId !== undefined ? body.categoryId : existing.categoryId,
        salePrice: body.salePrice !== undefined ? Number(body.salePrice) : existing.salePrice,
        purchasePrice: body.purchasePrice !== undefined ? Number(body.purchasePrice) : existing.purchasePrice,
        lowStockThreshold: body.low_stock_threshold !== undefined ? Number(body.low_stock_threshold) : existing.lowStockThreshold,
        description: body.description !== undefined ? body.description : existing.description,
        image: body.image !== undefined ? body.image : existing.image,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "pos.product.updated",
      entityType: "Product",
      entityId: id,
      oldState: { name: existing.name, salePrice: Number(existing.salePrice), sku: existing.sku },
      newState: { name: updated.name, salePrice: Number(updated.salePrice), sku: updated.sku },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "pos.product.updated",
      entityType: "product",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { name: updated.name, sku: updated.sku, salePrice: Number(updated.salePrice) },
    }).catch(() => {});

    return res.json(updated);
  } catch (err: any) {
    console.error("Products PUT error:", err);
    return res.status(500).json({ error: err.message || "Failed to update product" });
  }
});

// DELETE /api/products/:id - Soft delete
productsRouter.delete("/:id", requirePermission("inventory.products.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const existing = await prisma.product.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: "Product not found" });
    }

    await prisma.product.updateMany({
      where: { id, tenantId },
      data: { isActive: false },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "pos.product.deleted",
      entityType: "Product",
      entityId: id,
      oldState: { name: existing.name, sku: existing.sku },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "pos.product.deleted",
      entityType: "product",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { name: existing.name, sku: existing.sku },
    }).catch(() => {});

    return res.json({ success: true, message: "Product deleted" });
  } catch (err: any) {
    console.error("Products DELETE error:", err);
    return res.status(500).json({ error: err.message || "Failed to delete product" });
  }
});

// GET /api/products/categories - Categories list (enriched with subcategory hierarchy from ProductCategoryMeta)
productsRouter.get("/categories", requirePermission("inventory.categories.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    let categories = await prisma.productCategory.findMany({
      where: { tenantId },
      include: { _count: { select: { products: true } } },
      orderBy: { name: "asc" },
      take: resolveSafeTake(req),
    });

    if (categories.length === 0) {
      const defaults = [
        { name: "Electronics & Hardware", color: "#3b82f6" },
        { name: "Software Licenses", color: "#8b5cf6" },
        { name: "Professional Services", color: "#10b981" },
        { name: "Spare Parts & Accessories", color: "#f59e0b" },
      ];
      for (const d of defaults) {
        await prisma.productCategory.create({ data: { tenantId, name: d.name, color: d.color } });
      }
      categories = await prisma.productCategory.findMany({
        where: { tenantId },
        include: { _count: { select: { products: true } } },
        orderBy: { name: "asc" },
        take: resolveSafeTake(req),
      });
    }

    const metas = await safeRetailQuery(
      () => (prisma as any).productCategoryMeta.findMany({ where: { tenantId } , take: resolveSafeTake(req) }),
      [] as any[]
    );
    const metaByCat = new Map<string, any>(metas.map((m: any) => [m.categoryId, m]));
    const nameById = new Map<string, string>(categories.map((c) => [c.id, c.name]));

    const enriched = categories.map((c) => {
      const m = metaByCat.get(c.id);
      const parentId = m?.parentId || null;
      return {
        ...c,
        parentId,
        parentName: parentId ? nameById.get(parentId) || null : null,
        slug: m?.slug || c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        isActive: m ? Boolean(m.isActive) : true,
        productsCount: c._count?.products || 0,
      };
    });

    return res.json(enriched);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/products/warehouses - Warehouses list
productsRouter.get("/warehouses", requirePermission("inventory.warehouses.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureDefaultWarehouse(tenantId);
    const warehouses = await prisma.warehouse.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });
    return res.json(warehouses);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/products/brands - Brands list
productsRouter.get("/brands", requirePermission("inventory.categories.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    let brands = await prisma.brand.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
      take: resolveSafeTake(req),
    });

    if (brands.length === 0) {
      const defaults = [
        { name: "Apple", description: "Consumer Electronics & Tech", image: "/images/no-image.png" },
        { name: "Dell", description: "Enterprise Workstations & Servers", image: "/images/no-image.png" },
        { name: "HP", description: "Laptops, Desktops, & Printers", image: "/images/no-image.png" },
        { name: "Logitech", description: "Peripherals & Video Collaboration", image: "/images/no-image.png" },
        { name: "ZKTeco", description: "Biometric Hardware & Security", image: "/images/no-image.png" },
      ];
      for (const d of defaults) {
        await prisma.brand.create({
          data: { tenantId, name: d.name, description: d.description, image: d.image },
        });
      }
      brands = await prisma.brand.findMany({ where: { tenantId }, orderBy: { name: "asc" } , take: resolveSafeTake(req) });
    }

    return res.json(
      brands.map((b) => ({
        id: b.id,
        name: b.name,
        description: b.description || "",
        image: b.image || "/images/no-image.png",
      }))
    );
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/products/brands - Create brand
productsRouter.post("/brands", requirePermission("inventory.categories.create"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, description, image } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Brand name is required" });
    }

    const brand = await prisma.brand.create({
      data: {
        tenantId,
        name: name.trim(),
        description: description || null,
        image: image && image.trim() ? image.trim() : "/images/no-image.png",
      },
    });

    return res.status(201).json(brand);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// PUT /api/products/brands/:id - Update brand
productsRouter.put("/brands/:id", requirePermission("inventory.categories.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const { name, description, image } = req.body;

    const brand = await prisma.brand.updateMany({
      where: { id, tenantId },
      data: {
        name,
        description,
        image: image && image.trim() ? image.trim() : "/images/no-image.png",
      },
    });

    return res.json({ success: true, brand });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/products/brands/:id - Delete brand
productsRouter.delete("/brands/:id", requirePermission("inventory.categories.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    await prisma.brand.deleteMany({
      where: { id, tenantId },
    });

    return res.json({ success: true, message: "Brand deleted" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/products/categories - Create category or subcategory
productsRouter.post("/categories", requirePermission("inventory.categories.create"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, color, description, parentId, slug, isActive } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: "Category name is required" });

    const cat = await prisma.productCategory.create({
      data: {
        tenantId,
        name: name.trim(),
        color: color || "#3b82f6",
        description: description || null,
      },
    });
    const cleanSlug =
      slug ||
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    await safeRetailQuery(
      () =>
        (prisma as any).productCategoryMeta.upsert({
          where: { categoryId: cat.id },
          update: { parentId: parentId || null, slug: cleanSlug, isActive: isActive !== false },
          create: { tenantId, categoryId: cat.id, parentId: parentId || null, slug: cleanSlug, isActive: isActive !== false },
        }),
      null
    );
    return res.status(201).json({ ...cat, parentId: parentId || null, slug: cleanSlug, isActive: isActive !== false });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/products/categories/:id - Delete category
productsRouter.delete("/categories/:id", requirePermission("inventory.categories.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const existing = await prisma.productCategory.findFirst({
      where: { id, tenantId },
      include: { products: { select: { id: true } } },
    });
    if (!existing) {
      return res.status(404).json({ error: "Category not found" });
    }

    if (existing.products && existing.products.length > 0) {
      return res.status(400).json({
        error: `Cannot delete category with ${existing.products.length} associated products. Reassign or delete products first.`,
      });
    }

    await prisma.productCategory.delete({ where: { id } });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "pos.category.deleted",
      entityType: "ProductCategory",
      entityId: id,
      oldState: { name: existing.name },
    }).catch(() => {});

    return res.json({ success: true, message: "Category deleted" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// PUT /api/products/categories/:id - Update category
productsRouter.put("/categories/:id", requirePermission("inventory.categories.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const { name, color, description, parentId, slug, isActive } = req.body;

    const existing = await prisma.productCategory.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Category not found" });

    const updated = await prisma.productCategory.update({
      where: { id },
      data: {
        ...(name && { name: name.trim() }),
        ...(color && { color }),
        ...(description !== undefined && { description }),
      },
    });

    if (parentId !== undefined || slug !== undefined || isActive !== undefined) {
      await safeRetailQuery(
        () =>
          (prisma as any).productCategoryMeta.upsert({
            where: { categoryId: id },
            update: {
              ...(parentId !== undefined ? { parentId: parentId || null } : {}),
              ...(slug !== undefined ? { slug } : {}),
              ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
            },
            create: {
              tenantId,
              categoryId: id,
              parentId: parentId || null,
              slug: slug || updated.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
              isActive: isActive !== false,
            },
          }),
        null
      );
    }

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "pos.category.updated",
      entityType: "ProductCategory",
      entityId: id,
      oldState: { name: existing.name },
      newState: { name: updated.name },
    }).catch(() => {});

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/products/taxes - List taxes
productsRouter.get("/taxes", requirePermission("inventory.products.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    let taxes = await prisma.taxRate.findMany({
      where: { tenantId },
      orderBy: { rate: "asc" },
      take: resolveSafeTake(req),
    });
    if (taxes.length === 0) {
      const defaults = [
        { name: "Zero Tax (0%)", rate: 0 },
        { name: "GST 5% (Essentials)", rate: 5 },
        { name: "GST 12% (Apparel/Hardware)", rate: 12 },
        { name: "GST 18% (Standard Rate)", rate: 18, isDefault: true },
      ];
      for (const d of defaults) {
        await prisma.taxRate.create({
          data: { tenantId, name: d.name, rate: d.rate, isDefault: !!d.isDefault },
        });
      }
      taxes = await prisma.taxRate.findMany({ where: { tenantId }, orderBy: { rate: "asc" } , take: resolveSafeTake(req) });
    }
    return res.json(taxes.map(t => ({ id: t.id, name: t.name, rate: Number(t.rate), isDefault: t.isDefault })));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/products/taxes - Create tax
productsRouter.post("/taxes", requirePermission("inventory.categories.create"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, rate } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: "Tax name is required" });
    const tax = await prisma.taxRate.create({
      data: {
        tenantId,
        name: name.trim(),
        rate: Number(rate) || 0,
      },
    });
    return res.status(201).json({ id: tax.id, name: tax.name, rate: Number(tax.rate) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/products/taxes/:id - Delete tax
productsRouter.delete("/taxes/:id", requirePermission("inventory.categories.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    await prisma.taxRate.deleteMany({ where: { id, tenantId } });
    return res.json({ success: true, message: "Tax rate deleted" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// PUT /api/products/taxes/:id - Update tax
productsRouter.put("/taxes/:id", requirePermission("inventory.categories.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const { name, rate, isDefault } = req.body;

    const existing = await prisma.taxRate.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Tax rate not found" });

    if (isDefault) {
      await prisma.taxRate.updateMany({
        where: { tenantId, id: { not: id } },
        data: { isDefault: false },
      });
    }

    const updated = await prisma.taxRate.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(rate !== undefined ? { rate: Number(rate) || 0 } : {}),
        ...(isDefault !== undefined ? { isDefault: Boolean(isDefault) } : {}),
      },
    });

    return res.json({ id: updated.id, name: updated.name, rate: Number(updated.rate), isDefault: updated.isDefault });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/products/units - List units
productsRouter.get("/units", requirePermission("inventory.categories.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    let units = await prisma.unit.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
      take: resolveSafeTake(req),
    });
    if (units.length === 0) {
      const defaults = ["Piece (Pcs)", "Pair (Pr)", "Kilogram (Kg)", "Box (Bx)", "Meter (Mtr)", "Hours (Hr)", "Month (Mo)"];
      for (const d of defaults) {
        await prisma.unit.create({ data: { tenantId, name: d } });
      }
      units = await prisma.unit.findMany({ where: { tenantId }, orderBy: { name: "asc" } , take: resolveSafeTake(req) });
    }
    return res.json(units.map(u => ({ id: u.id, name: u.name, shortName: u.shortName })));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/products/units - Create unit
productsRouter.post("/units", requirePermission("inventory.categories.create"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, shortName } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: "Unit name is required" });
    const unit = await prisma.unit.create({
      data: {
        tenantId,
        name: name.trim(),
        shortName: shortName || null,
      },
    });
    return res.status(201).json(unit);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/products/units/:id - Delete unit
productsRouter.delete("/units/:id", requirePermission("inventory.categories.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const existing = await prisma.unit.findFirst({
      where: { id, tenantId },
      include: { products: { select: { id: true } } },
    });
    if (!existing) {
      return res.status(404).json({ error: "Unit not found" });
    }

    if (existing.products && existing.products.length > 0) {
      return res.status(400).json({
        error: `Cannot delete unit with ${existing.products.length} associated products. Reassign or delete products first.`,
      });
    }

    await prisma.unit.delete({ where: { id } });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "pos.unit.deleted",
      entityType: "Unit",
      entityId: id,
      oldState: { name: existing.name },
    }).catch(() => {});

    return res.json({ success: true, message: "Unit deleted" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// PUT /api/products/units/:id - Update unit
productsRouter.put("/units/:id", requirePermission("inventory.categories.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const { name, shortName } = req.body;

    const existing = await prisma.unit.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Unit not found" });

    const updated = await prisma.unit.update({
      where: { id },
      data: {
        ...(name && { name: name.trim() }),
        ...(shortName !== undefined && { shortName: shortName || null }),
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "pos.unit.updated",
      entityType: "Unit",
      entityId: id,
      oldState: { name: existing.name },
      newState: { name: updated.name },
    }).catch(() => {});

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/products/warehouses - Create warehouse
productsRouter.post("/warehouses", requirePermission("inventory.warehouses.create"), requireWithinLimit("warehouses"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, location, city, phone, email } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: "Warehouse name is required" });
    const wh = await prisma.warehouse.create({
      data: {
        tenantId,
        name: name.trim(),
        location: location || null,
        city: city || null,
        phone: phone || null,
        email: email || null,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "pos.warehouse.created",
      entityType: "Warehouse",
      entityId: wh.id,
      newState: { name: wh.name, location: wh.location },
    }).catch(() => {});

    return res.status(201).json(wh);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/products/warehouses/:id - Get single warehouse
productsRouter.get("/warehouses/:id", requirePermission("inventory.warehouses.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const wh = await prisma.warehouse.findFirst({
      where: { id, tenantId },
      include: {
        stocks: {
          include: { product: true },
        },
      },
    });

    if (!wh) {
      return res.status(404).json({ error: "Warehouse not found" });
    }

    return res.json(wh);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// PUT /api/products/warehouses/:id - Update warehouse
productsRouter.put("/warehouses/:id", requirePermission("inventory.warehouses.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const { name, location, city, phone, email, isDefault } = req.body;

    const existing = await prisma.warehouse.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: "Warehouse not found" });
    }

    if (isDefault) {
      await prisma.warehouse.updateMany({
        where: { tenantId, id: { not: id } },
        data: { isDefault: false },
      });
    }

    const updated = await prisma.warehouse.update({
      where: { id },
      data: {
        ...(name && { name: name.trim() }),
        ...(location !== undefined && { location: location || null }),
        ...(city !== undefined && { city: city || null }),
        ...(phone !== undefined && { phone: phone || null }),
        ...(email !== undefined && { email: email || null }),
        ...(isDefault !== undefined && { isDefault: Boolean(isDefault) }),
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "pos.warehouse.updated",
      entityType: "Warehouse",
      entityId: id,
      oldState: { name: existing.name },
      newState: { name: updated.name },
    }).catch(() => {});

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/products/warehouses/:id - Delete warehouse
productsRouter.delete("/warehouses/:id", requirePermission("inventory.warehouses.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const existing = await prisma.warehouse.findFirst({
      where: { id, tenantId },
      include: {
        stocks: true,
      },
    });

    if (!existing) {
      return res.status(404).json({ error: "Warehouse not found" });
    }

    if (existing.isDefault) {
      return res.status(400).json({ error: "Cannot delete the default warehouse" });
    }

    const totalStock = existing.stocks.reduce((sum, s) => sum + Number(s.quantity), 0);
    if (totalStock > 0) {
      return res.status(400).json({
        error: `Cannot delete warehouse with positive stock inventory (${totalStock} units). Transfer or adjust stock first.`,
      });
    }

    await prisma.warehouse.delete({ where: { id } });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "pos.warehouse.deleted",
      entityType: "Warehouse",
      entityId: id,
      oldState: { name: existing.name },
    }).catch(() => {});

    return res.json({ success: true, message: "Warehouse deleted successfully" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/products/stock/add - Add stock to warehouse
productsRouter.post("/stock/add", requirePermission("inventory.stock.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { productId, warehouseId, quantity } = req.body;
    if (!productId || !warehouseId) return res.status(400).json({ error: "productId and warehouseId are required" });

    const movementResult = await InventoryMovementService.increaseStock({
      tenantId,
      productId,
      warehouseId,
      quantity,
      movementType: STOCK_MOVEMENT_TYPES.OPENING_STOCK,
      referenceType: "MANUAL_ADD",
      createdById: (req.user as any)?.userId || (req.user as any)?.id,
      notes: "Manual stock addition via products API",
    });

    const whStock = await prisma.productWarehouse.findUnique({
      where: { productId_warehouseId: { productId, warehouseId } },
    });

    return res.json({ success: true, stock: whStock, movement: movementResult });
  } catch (err: any) {
    if (err.name === "InventoryDomainError" || err.statusCode) {
      return res.status(err.statusCode || 400).json({ error: err.message, code: err.code });
    }
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/products/:id/movements - Paginated stock movement ledger for a product
productsRouter.get("/:id/movements", requirePermission("inventory.stock.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const product = await prisma.product.findFirst({ where: { id, tenantId } });
    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }

    const pagination = parsePaginationParams(req, "createdAt", 30);
    const warehouseId = req.query.warehouseId as string | undefined;

    const where: any = { tenantId, productId: id };
    if (warehouseId && warehouseId !== "all") {
      where.warehouseId = warehouseId;
    }

    const [total, movements] = await Promise.all([
      prisma.stockMovement.count({ where }),
      prisma.stockMovement.findMany({
        where,
        include: {
          warehouse: { select: { id: true, name: true, location: true } },
        },
        orderBy: { createdAt: "desc" },
        ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
      }),
    ]);

    if (pagination.isPaginated) {
      return res.json(formatPaginatedResponse(movements, total, pagination));
    }

    return res.json({ data: movements, total });
  } catch (err: any) {
    console.error("GET /api/products/:id/movements error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch stock movements" });
  }
});

// GET /api/products/:id/variants - List product variants
productsRouter.get("/:id/variants", requirePermission("inventory.products.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const canSeeCosts = canViewInventoryCosts(req);
    const rows = await safeRetailQuery(
      () =>
        (prisma as any).productVariant.findMany({
          where: { tenantId, productId: req.params.id },
          include: { stocks: true },
          orderBy: { createdAt: "asc" },
          take: resolveSafeTake(req),
          skip: resolveSafeSkip(req, resolveSafeTake(req)),
        }),
      [] as any[]
    );
    return res.json(rows.map((v: any) => redactProductCostFields({ ...v, salePrice: Number(v.salePrice), purchasePrice: Number(v.purchasePrice) }, canSeeCosts)));
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load variants" });
  }
});

productsRouter.post("/:id/variants", requirePermission("inventory.products.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, sku, barcode, optionValues, salePrice, purchasePrice, quantity, warehouseId } = req.body;
    if (!name || !sku) return res.status(400).json({ error: "Variant name and sku are required" });

    const created = await (prisma as any).productVariant.create({
      data: {
        tenantId,
        productId: req.params.id,
        name: String(name).trim(),
        sku: String(sku).trim(),
        barcode: barcode || null,
        optionValues: optionValues || {},
        salePrice: Number(salePrice || 0),
        purchasePrice: Number(purchasePrice || 0),
        ...(quantity !== undefined && Number(quantity) >= 0 && warehouseId
          ? { stocks: { create: { warehouseId: String(warehouseId), quantity: Number(quantity) } } }
          : {}),
      },
      include: { stocks: true },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    if (err.code === "P2002") return res.status(409).json({ error: "Variant SKU already exists." });
    return res.status(500).json({ error: err.message || "Failed to create variant" });
  }
});

productsRouter.delete("/:id/variants/:variantId", requirePermission("inventory.products.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    await (prisma as any).productVariant.deleteMany({ where: { id: req.params.variantId, productId: req.params.id, tenantId } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete variant" });
  }
});

// GET /api/products/:id - Single product details (with Cashier Cost Redaction)
productsRouter.get("/:id", requirePermission("inventory.products.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const p = await prisma.product.findFirst({
      where: { id, tenantId },
      include: {
        category: true,
        brand: true,
        unit: true,
        taxRate: true,
        warehouseStocks: {
          include: {
            warehouse: true,
          },
        },
      },
    });

    if (!p) {
      return res.status(404).json({ error: "Product not found" });
    }

    const totalStock = p.warehouseStocks.reduce((sum, ws) => sum + Number(ws.quantity), 0);
    const canSeeCosts = canViewInventoryCosts(req);

    return res.json(
      redactProductCostFields(
        {
          id: p.id,
          name: p.name,
          type: p.type,
          sku: p.sku,
          barcode: p.barcode || p.sku,
          hsn_sac: p.hsnSac,
          categoryId: p.categoryId,
          categoryName: p.category ? p.category.name : "General",
          categoryColor: p.category ? p.category.color : "#3b82f6",
          category: p.category ? p.category.name : "General",
          taxRate: p.taxRate ? Number(p.taxRate.rate) : 18,
          taxName: p.taxRate ? p.taxRate.name : "GST 18%",
          gst_rate: p.taxRate ? Number(p.taxRate.rate) : 18,
          salePrice: Number(p.salePrice),
          purchasePrice: Number(p.purchasePrice),
          price: Number(p.salePrice),
          unit: p.unit ? p.unit.name : "Pcs",
          quantity: totalStock,
          stock: totalStock,
          low_stock_threshold: p.lowStockThreshold,
          warehouseStocks: p.warehouseStocks.map((ws) => ({
            warehouseId: ws.warehouseId,
            warehouseName: ws.warehouse.name,
            quantity: Number(ws.quantity),
          })),
          image: p.image || "/images/no-image.png",
          shortDescription: p.shortDescription || "",
          description: p.description || "",
          createdAt: p.createdAt.toISOString(),
          updatedAt: p.updatedAt.toISOString(),
          isActive: p.isActive,
        },
        canSeeCosts
      )
    );
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch product" });
  }
});

