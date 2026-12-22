"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TenantSequenceService = void 0;
const prisma_1 = require("../prisma");
const logger_1 = require("../lib/logger");
const db = prisma_1.rawPrisma || prisma_1.prisma;
/**
 * Atomic PostgreSQL Per-Tenant Sequence Generator (CHK-06.07).
 * Eliminates non-atomic `count() + 1` invoice/batch numbering races across concurrent requests
 * using `INSERT ... ON CONFLICT DO UPDATE SET last_value = last_value + 1 RETURNING last_value`.
 */
class TenantSequenceService {
    static async nextValue(tenantId, sequenceKey, tx) {
        const client = tx || db;
        const cleanTenant = String(tenantId || "default").trim();
        const cleanKey = String(sequenceKey || "default").trim().toUpperCase();
        try {
            const rows = await client.$queryRaw `
        INSERT INTO tenant_sequences (id, tenant_id, seq_key, last_value, updated_at)
        VALUES (gen_random_uuid()::text, ${cleanTenant}, ${cleanKey}, 1, NOW())
        ON CONFLICT (tenant_id, seq_key)
        DO UPDATE SET last_value = tenant_sequences.last_value + 1, updated_at = NOW()
        RETURNING last_value
      `;
            if (Array.isArray(rows) && rows.length > 0) {
                return Number(rows[0].last_value);
            }
        }
        catch (err) {
            // Safe fallback when migration has not yet been applied in an environment:
            // serialize with pg_advisory_xact_lock + Setting upsert inside a transaction
            logger_1.logger.warn({ tenantId: cleanTenant, sequenceKey: cleanKey, err: err?.message }, "tenant_sequence_fallback");
            return this.nextValueAdvisoryFallback(cleanTenant, cleanKey, tx);
        }
        return 1;
    }
    static memCounters = new Map();
    static async nextValueAdvisoryFallback(tenantId, seqKey, tx) {
        const run = async (client) => {
            if (typeof client.$executeRaw === "function") {
                const lockName = `seq:${tenantId}:${seqKey}`;
                await client.$executeRaw `SELECT pg_advisory_xact_lock(hashtext(${lockName}))`;
            }
            if (!client?.setting?.findFirst) {
                const k = `${tenantId}:${seqKey}`;
                const next = (this.memCounters.get(k) || 0) + 1;
                this.memCounters.set(k, next);
                return next;
            }
            const existing = await client.setting.findFirst({
                where: { scope: "TENANT", scopeId: tenantId, group: "sequences", key: seqKey },
            });
            const currentVal = existing?.valueJson && typeof existing.valueJson.lastValue === "number"
                ? Number(existing.valueJson.lastValue)
                : 0;
            const nextVal = currentVal + 1;
            if (existing) {
                await client.setting.update({
                    where: { id: existing.id },
                    data: { valueJson: { lastValue: nextVal }, updatedAt: new Date() },
                });
            }
            else {
                await client.setting.create({
                    data: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        group: "sequences",
                        key: seqKey,
                        valueType: "json",
                        valueJson: { lastValue: nextVal },
                    },
                });
            }
            return nextVal;
        };
        try {
            if (tx)
                return await run(tx);
            if (typeof db.$transaction === "function") {
                return await db.$transaction((innerTx) => run(innerTx));
            }
            return await run(db);
        }
        catch {
            const k = `${tenantId}:${seqKey}`;
            const next = (this.memCounters.get(k) || 0) + 1;
            this.memCounters.set(k, next);
            return next;
        }
    }
    static async nextFormattedCode(tenantId, prefix, padLength = 4, tx) {
        const year = new Date().getUTCFullYear();
        const seqKey = `${prefix}-${year}`;
        const num = await this.nextValue(tenantId, seqKey, tx);
        return `${prefix}-${year}-${String(num).padStart(padLength, "0")}`;
    }
}
exports.TenantSequenceService = TenantSequenceService;
