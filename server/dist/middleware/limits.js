"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.counters = void 0;
exports.bytesToStorageMb = bytesToStorageMb;
exports.syncTenantStorageUsage = syncTenantStorageUsage;
exports.getActivePlan = getActivePlan;
exports.requireWithinLimit = requireWithinLimit;
const prisma_1 = require("../prisma");
const BYTES_PER_MB = 1024 * 1024;
function bytesToStorageMb(bytes) {
    if (bytes == null)
        return 0;
    const num = typeof bytes === "bigint" ? Number(bytes) : Number(bytes);
    if (!Number.isFinite(num) || num <= 0)
        return 0;
    return Math.round((num / BYTES_PER_MB) * 100) / 100;
}
/**
 * Recomputes authoritative tenant storage usage from live MediaFile records & tenant StorageUsage,
 * persists it into TenantUsage (`storageBytes`, `storageMb`, `fileCount`), and returns the MB value.
 */
async function syncTenantStorageUsage(tenantId) {
    const db = (prisma_1.rawPrisma || prisma_1.prisma);
    let mediaBytes = 0n;
    let mediaFileCount = 0;
    if (typeof db?.mediaFile?.aggregate === "function") {
        try {
            const agg = await db.mediaFile.aggregate({
                where: {
                    tenantId,
                    isFolder: false,
                    deletedAt: null,
                    status: { notIn: ["DELETED", "PURGED"] },
                },
                _sum: { fileSize: true },
                _count: { id: true },
            });
            const rawSum = agg?._sum?.fileSize ?? 0;
            mediaBytes = BigInt(Math.max(0, Math.trunc(Number(rawSum) || 0)));
            mediaFileCount = Number(agg?._count?.id ?? 0);
        }
        catch {
            // Graceful fallback for unit mocks without mediaFile.aggregate
        }
    }
    let storageUsageBytes = 0n;
    let storageUsageFileCount = 0;
    if (typeof db?.storageUsage?.findFirst === "function") {
        try {
            const su = await db.storageUsage.findFirst({
                where: { tenantId, userId: null },
                select: { usedBytes: true, reservedBytes: true, fileCount: true },
            });
            if (su) {
                const used = BigInt(su.usedBytes ?? 0);
                const reserved = BigInt(su.reservedBytes ?? 0);
                storageUsageBytes = (used > 0n ? used : 0n) + (reserved > 0n ? reserved : 0n);
                storageUsageFileCount = Number(su.fileCount ?? 0);
            }
        }
        catch {
            // Graceful fallback for unit mocks
        }
    }
    const storageBytes = mediaBytes >= storageUsageBytes ? mediaBytes : storageUsageBytes;
    const fileCount = Math.max(mediaFileCount, storageUsageFileCount);
    const storageMb = bytesToStorageMb(storageBytes);
    if (typeof db?.tenantUsage?.upsert === "function") {
        try {
            await db.tenantUsage.upsert({
                where: { tenantId },
                create: {
                    tenantId,
                    storageBytes,
                    storageMb,
                    fileCount,
                    measuredAt: new Date(),
                },
                update: {
                    storageBytes,
                    storageMb,
                    fileCount,
                    measuredAt: new Date(),
                },
            });
        }
        catch {
            // Non-fatal if tenant_usages table is not migrated yet or tenant FK is mocked
        }
    }
    return { storageBytes, storageMb, fileCount };
}
exports.counters = {
    seats: async (t) => {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        return db.employee.count({
            where: {
                tenantId: t,
                status: { not: "terminated" },
            },
        });
    },
    warehouses: async (t) => {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        return db.warehouse.count({
            where: { tenantId: t },
        });
    },
    storage: async (t) => {
        const db = (prisma_1.rawPrisma || prisma_1.prisma);
        // 1. Read cached/materialized TenantUsage row when available
        let tenantUsageRow = null;
        if (typeof db?.tenantUsage?.findUnique === "function") {
            try {
                tenantUsageRow = await db.tenantUsage.findUnique({
                    where: { tenantId: t },
                    select: { storageMb: true, storageBytes: true, fileCount: true },
                });
            }
            catch {
                // Fallback cleanly if tenant_usages table or mock delegate is absent
            }
        }
        // 2. Compute live byte sum from MediaFile and/or StorageUsage (handles both uploads and deletions)
        let liveBytes = 0n;
        let liveFileCount = 0;
        let hasLiveMeasurement = false;
        if (typeof db?.mediaFile?.aggregate === "function") {
            try {
                const agg = await db.mediaFile.aggregate({
                    where: {
                        tenantId: t,
                        isFolder: false,
                        deletedAt: null,
                        status: { notIn: ["DELETED", "PURGED"] },
                    },
                    _sum: { fileSize: true },
                    _count: { id: true },
                });
                hasLiveMeasurement = true;
                const rawSum = agg?._sum?.fileSize ?? 0;
                const parsed = BigInt(Math.max(0, Math.trunc(Number(rawSum) || 0)));
                if (parsed > liveBytes)
                    liveBytes = parsed;
                liveFileCount = Math.max(liveFileCount, Number(agg?._count?.id ?? 0));
            }
            catch {
                // Graceful fallback for minimal unit mocks
            }
        }
        if (typeof db?.storageUsage?.findFirst === "function") {
            try {
                const su = await db.storageUsage.findFirst({
                    where: { tenantId: t, userId: null },
                    select: { usedBytes: true, reservedBytes: true, fileCount: true },
                });
                if (su) {
                    hasLiveMeasurement = true;
                    const suTotal = (BigInt(su.usedBytes ?? 0) > 0n ? BigInt(su.usedBytes ?? 0) : 0n) +
                        (BigInt(su.reservedBytes ?? 0) > 0n ? BigInt(su.reservedBytes ?? 0) : 0n);
                    if (suTotal > liveBytes)
                        liveBytes = suTotal;
                    liveFileCount = Math.max(liveFileCount, Number(su.fileCount ?? 0));
                }
            }
            catch {
                // Graceful fallback for minimal unit mocks
            }
        }
        const liveMb = bytesToStorageMb(liveBytes);
        if (tenantUsageRow) {
            const recordedBytes = BigInt(tenantUsageRow.storageBytes ?? 0);
            const recordedMb = typeof tenantUsageRow.storageMb === "number" && Number.isFinite(tenantUsageRow.storageMb) && tenantUsageRow.storageMb >= 0
                ? tenantUsageRow.storageMb
                : bytesToStorageMb(recordedBytes);
            if (hasLiveMeasurement) {
                if (liveBytes !== recordedBytes || liveMb !== recordedMb) {
                    if (typeof db?.tenantUsage?.upsert === "function") {
                        await db.tenantUsage
                            .upsert({
                            where: { tenantId: t },
                            create: {
                                tenantId: t,
                                storageBytes: liveBytes,
                                storageMb: liveMb,
                                fileCount: liveFileCount,
                                measuredAt: new Date(),
                            },
                            update: {
                                storageBytes: liveBytes,
                                storageMb: liveMb,
                                fileCount: liveFileCount,
                                measuredAt: new Date(),
                            },
                        })
                            .catch(() => { });
                    }
                }
                return liveMb;
            }
            return recordedMb;
        }
        if (liveBytes > 0n && typeof db?.tenantUsage?.upsert === "function") {
            await db.tenantUsage
                .upsert({
                where: { tenantId: t },
                create: {
                    tenantId: t,
                    storageBytes: liveBytes,
                    storageMb: liveMb,
                    fileCount: liveFileCount,
                    measuredAt: new Date(),
                },
                update: {
                    storageBytes: liveBytes,
                    storageMb: liveMb,
                    fileCount: liveFileCount,
                    measuredAt: new Date(),
                },
            })
                .catch(() => { });
        }
        return liveMb;
    },
};
async function getActivePlan(tenantId) {
    const db = prisma_1.rawPrisma || prisma_1.prisma;
    const sub = await db.tenantSubscription.findFirst({
        where: { tenantId },
        include: { plan: true },
        orderBy: { createdAt: "desc" },
    });
    const planFeatures = (sub?.plan?.features && typeof sub.plan.features === "object") ? sub.plan.features : {};
    return {
        maxEmployees: sub?.maxEmployees ?? sub?.plan?.maxEmployees ?? null,
        maxWarehouses: sub?.maxWarehouses ?? planFeatures?.maxWarehouses ?? null,
        storageMb: planFeatures?.storageMb ?? null,
    };
}
function requireWithinLimit(key) {
    return async (req, res, next) => {
        try {
            // Super admin or impersonation bypass
            if (req.user?.roles?.includes("super_admin") || req.user?.isImpersonating) {
                return next();
            }
            const tenantId = req.user?.tenantId || req.tenantId || req.tenantContext?.tenantId;
            if (!tenantId) {
                return next();
            }
            const plan = await getActivePlan(tenantId);
            const limitMap = {
                seats: plan.maxEmployees,
                warehouses: plan.maxWarehouses,
                storage: plan.storageMb,
            };
            const max = limitMap[key];
            if (max == null || max < 0) {
                // Unlimited
                return next();
            }
            const counterFn = exports.counters[key];
            const used = await counterFn(tenantId);
            if (used >= max) {
                return res.status(409).json({
                    error: `Your plan allows ${max} ${key}. Upgrade to add more.`,
                    code: "PLAN_LIMIT_REACHED",
                    limit: key,
                    used,
                    max,
                });
            }
            next();
        }
        catch (err) {
            console.error(`[requireWithinLimit:${key}] error:`, err?.message || err);
            if (process.env.NODE_ENV === "production") {
                return res.status(503).json({
                    error: "Unable to verify plan quota right now. Please try again shortly.",
                    code: "QUOTA_CHECK_UNAVAILABLE",
                    limit: key,
                });
            }
            return next();
        }
    };
}
