"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InternalRemindersService = exports.ReminderAccessError = void 0;
exports.invalidateInternalRemindersCache = invalidateInternalRemindersCache;
const prisma_1 = require("../../prisma");
const audit_service_1 = require("../../services/audit.service");
const outbox_service_1 = require("../../services/outbox.service");
class ReminderAccessError extends Error {
    statusCode;
    code;
    constructor(message, statusCode = 403, code = "REMINDER_FORBIDDEN") {
        super(message);
        this.name = "ReminderAccessError";
        this.statusCode = statusCode;
        this.code = code;
    }
}
exports.ReminderAccessError = ReminderAccessError;
const REMINDER_ADMIN_ROLES = new Set([
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "admin",
    "company_admin",
    "owner",
    "hr_admin",
    "hr_manager",
    "hr",
]);
const REMINDER_SELECT = {
    id: true,
    tenantId: true,
    userId: true,
    title: true,
    description: true,
    priority: true,
    dueDate: true,
    completed: true,
    createdAt: true,
    updatedAt: true,
};
const REMINDERS_CACHE_TTL_MS = 15_000;
const REMINDERS_CACHE_MAX_ENTRIES = 300;
const remindersListCache = new Map();
function invalidateInternalRemindersCache(tenantId) {
    if (!tenantId) {
        const count = remindersListCache.size;
        remindersListCache.clear();
        return count;
    }
    let removed = 0;
    for (const [key, entry] of remindersListCache.entries()) {
        if (entry.tenantId === tenantId) {
            remindersListCache.delete(key);
            removed++;
        }
    }
    return removed;
}
class InternalRemindersService {
    static getDb() {
        return prisma_1.rawPrisma || prisma_1.prisma;
    }
    /**
     * Helper to format entity metadata tag
     */
    static formatTag(entityType = "GENERAL") {
        return `reminder:${entityType.trim().toLowerCase()}`;
    }
    /**
     * Embeds entity link and reminderType metadata inside structured description
     */
    static encodeDescription(description, entityType = "GENERAL", entityId, reminderType = "MANUAL") {
        const header = `[ENTITY_LINK:type=${entityType};id=${entityId || ""};reminderType=${reminderType}]`;
        const userNotes = description ? description.trim() : "";
        return `${header}\n${userNotes}`.trim();
    }
    /**
     * Decodes entity link and reminderType metadata from structured description
     */
    static decodeDescription(rawDescription) {
        if (!rawDescription) {
            return { notes: "", entityType: "GENERAL" };
        }
        const match = rawDescription.match(/^\[ENTITY_LINK:type=([^;]+);id=([^;]*);reminderType=([^\]]+)\]\n?([\s\S]*)$/);
        if (match) {
            return {
                entityType: match[1],
                entityId: match[2] || undefined,
                reminderType: match[3],
                notes: match[4] || "",
            };
        }
        return {
            notes: rawDescription,
            entityType: "GENERAL",
        };
    }
    /**
     * Formats a WorkspaceTodo into a public InternalReminderRecord
     */
    static toReminderRecord(todo) {
        const meta = this.decodeDescription(todo.description);
        return {
            id: todo.id,
            tenantId: todo.tenantId,
            userId: todo.userId,
            title: todo.title,
            notes: meta.notes,
            entityType: meta.entityType,
            entityId: meta.entityId,
            reminderType: meta.reminderType,
            priority: todo.priority || "medium",
            dueDate: todo.dueDate,
            completed: todo.completed,
            createdAt: todo.createdAt,
            updatedAt: todo.updatedAt,
        };
    }
    /**
     * Creates a persistent contextual reminder with strict duplicate prevention.
     */
    static async createReminder(tenantId, userId, params, actorContext) {
        const db = this.getDb();
        const title = (params.title || "").trim();
        if (!title) {
            throw new Error("Reminder title is required.");
        }
        const entityType = (params.entityType || "GENERAL").toUpperCase();
        const tag = this.formatTag(entityType);
        const reminderType = params.reminderType || "MANUAL";
        const dueDate = new Date(params.dueDate);
        if (isNaN(dueDate.getTime())) {
            throw new Error("Invalid reminder due date.");
        }
        // ── DUPLICATE PREVENTION CHECK ──
        // If an incomplete reminder already exists for the same tenant, entityType, entityId, and reminderType,
        // do not create a duplicate; return the existing reminder instead.
        if (params.entityId) {
            const searchMarker = `[ENTITY_LINK:type=${entityType};id=${params.entityId};reminderType=${reminderType}]`;
            const existing = await db.workspaceTodo.findFirst({
                where: {
                    tenantId,
                    completed: false,
                    tag,
                    description: { contains: searchMarker },
                },
            });
            if (existing) {
                return {
                    reminder: this.toReminderRecord(existing),
                    duplicatePrevented: true,
                };
            }
        }
        const encodedDescription = this.encodeDescription(params.description, entityType, params.entityId, reminderType);
        const created = await db.workspaceTodo.create({
            data: {
                tenantId,
                userId,
                title,
                description: encodedDescription,
                priority: params.priority || "medium",
                tag,
                dueDate,
                completed: false,
            },
            select: REMINDER_SELECT,
        });
        invalidateInternalRemindersCache(tenantId);
        const record = this.toReminderRecord(created);
        await Promise.all([
            audit_service_1.AuditService.logMutation({
                tenantId,
                actorId: userId,
                action: "reminder.created",
                entityType: "Reminder",
                entityId: created.id,
                ipAddress: actorContext?.ipAddress,
                userAgent: actorContext?.userAgent,
                metadata: {
                    title,
                    entityType,
                    entityId: params.entityId,
                    reminderType,
                    dueDate: dueDate.toISOString(),
                },
            }).catch(() => { }),
            outbox_service_1.OutboxService.createOutboxEvent({
                tenantId,
                eventType: "reminder.created",
                entityType: "Reminder",
                entityId: created.id,
                actorId: userId,
                payload: {
                    reminderId: created.id,
                    title,
                    entityType,
                    dueDate: dueDate.toISOString(),
                },
            }).catch(() => { }),
        ]);
        return { reminder: record, duplicatePrevented: false };
    }
    /**
     * Lists reminders for current tenant workspace with lean projection, pagination cap & short-TTL cache.
     */
    static async listReminders(tenantId, userId, filters = {}) {
        const takeLimit = Math.min(500, Math.max(1, Number(filters.limit) || 200));
        const pageNum = Math.max(1, Number(filters.page) || 1);
        const skip = (pageNum - 1) * takeLimit;
        const cacheKey = `${tenantId}::${filters.mine ? userId || "" : "all"}::${JSON.stringify({
            entityType: filters.entityType || null,
            completed: filters.completed ?? null,
            priority: filters.priority || null,
            overdue: filters.overdue ?? null,
            search: filters.search || null,
            takeLimit,
            skip,
        })}`;
        const now = Date.now();
        const cached = remindersListCache.get(cacheKey);
        if (cached && cached.expiresAt > now) {
            return cached.data;
        }
        const db = this.getDb();
        const where = {
            tenantId,
            tag: { startsWith: "reminder:" },
        };
        if (filters.mine && userId) {
            where.userId = userId;
        }
        if (filters.entityType && filters.entityType !== "ALL") {
            where.tag = this.formatTag(filters.entityType);
        }
        if (filters.completed !== undefined) {
            where.completed = Boolean(filters.completed);
        }
        if (filters.priority) {
            where.priority = filters.priority;
        }
        if (filters.overdue) {
            where.completed = false;
            where.dueDate = { lt: new Date() };
        }
        if (filters.search) {
            where.OR = [
                { title: { contains: filters.search, mode: "insensitive" } },
                { description: { contains: filters.search, mode: "insensitive" } },
            ];
        }
        const todos = await db.workspaceTodo.findMany({
            where,
            select: REMINDER_SELECT,
            orderBy: [{ completed: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
            take: takeLimit,
            skip,
        });
        const records = todos.map((t) => this.toReminderRecord(t));
        if (remindersListCache.size >= REMINDERS_CACHE_MAX_ENTRIES) {
            const oldestKey = remindersListCache.keys().next().value;
            if (oldestKey !== undefined)
                remindersListCache.delete(oldestKey);
        }
        remindersListCache.set(cacheKey, {
            tenantId,
            data: records,
            expiresAt: now + REMINDERS_CACHE_TTL_MS,
        });
        return records;
    }
    /**
     * Marks a reminder completed.
     */
    static async completeReminder(tenantId, reminderId, userId, actorContext) {
        const db = this.getDb();
        const existing = await db.workspaceTodo.findFirst({
            where: { id: reminderId, tenantId, tag: { startsWith: "reminder:" } },
            select: { id: true },
        });
        if (!existing) {
            throw new Error("Reminder not found.");
        }
        const updated = await db.workspaceTodo.update({
            where: { id: reminderId },
            data: { completed: true },
            select: REMINDER_SELECT,
        });
        invalidateInternalRemindersCache(tenantId);
        await Promise.all([
            audit_service_1.AuditService.logMutation({
                tenantId,
                actorId: userId,
                action: "reminder.completed",
                entityType: "Reminder",
                entityId: reminderId,
                ipAddress: actorContext?.ipAddress,
                userAgent: actorContext?.userAgent,
            }).catch(() => { }),
            outbox_service_1.OutboxService.createOutboxEvent({
                tenantId,
                eventType: "reminder.completed",
                entityType: "Reminder",
                entityId: reminderId,
                actorId: userId,
                payload: { reminderId, completedAt: new Date().toISOString() },
            }).catch(() => { }),
        ]);
        return this.toReminderRecord(updated);
    }
    /**
     * Safely deletes a reminder with strict tenant, tag (`reminder:*`) & owner/admin RBAC checks (M-P1-28).
     */
    static async deleteReminder(tenantId, reminderId, userId, actorContext) {
        const db = this.getDb();
        const existing = await db.workspaceTodo.findFirst({
            where: { id: reminderId, tenantId, tag: { startsWith: "reminder:" } },
            select: { id: true, userId: true, title: true, tag: true },
        });
        if (!existing) {
            return false;
        }
        if (actorContext?.roles && userId) {
            const isAdmin = actorContext.roles.some((r) => REMINDER_ADMIN_ROLES.has(String(r || "").toLowerCase().trim()));
            if (!isAdmin && existing.userId !== userId) {
                throw new ReminderAccessError("Forbidden: You can only delete your own reminders unless you have HR/Admin privileges.", 403, "REMINDER_DELETE_FORBIDDEN");
            }
        }
        await db.workspaceTodo.delete({
            where: { id: reminderId },
        });
        invalidateInternalRemindersCache(tenantId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: userId,
            action: "reminder.deleted",
            entityType: "Reminder",
            entityId: reminderId,
            ipAddress: actorContext?.ipAddress,
            userAgent: actorContext?.userAgent,
            metadata: { title: existing.title, tag: existing.tag },
        }).catch(() => { });
        return true;
    }
    /**
     * Contextual Sync: Scans invoices with upcoming due dates and idempotently provisions reminders (zero N+1 duplicate checks).
     */
    static async syncInvoiceDueReminders(tenantId, userId, leadDays = 7) {
        const db = this.getDb();
        const now = new Date();
        const thresholdDate = new Date(now.getTime() + leadDays * 24 * 60 * 60 * 1000);
        const invoiceTag = this.formatTag("INVOICE");
        const [upcomingSales, existingInvoiceReminders] = await Promise.all([
            db.sale.findMany({
                where: {
                    tenantId,
                    paymentStatus: { in: ["unpaid", "partial", "pending"] },
                    dueDate: {
                        lte: thresholdDate,
                    },
                },
                select: { id: true, invoiceNo: true, total: true, dueDate: true },
                take: 200,
            }),
            db.workspaceTodo.findMany({
                where: {
                    tenantId,
                    completed: false,
                    tag: invoiceTag,
                },
                select: { description: true },
                take: 500,
            }),
        ]);
        const existingEntityIds = new Set();
        for (const r of existingInvoiceReminders) {
            const meta = this.decodeDescription(r.description);
            if (meta.entityType === "INVOICE" && meta.reminderType === "PAYMENT_DUE" && meta.entityId) {
                existingEntityIds.add(meta.entityId);
            }
        }
        let syncedCount = 0;
        let duplicatesPrevented = 0;
        for (const inv of upcomingSales) {
            if (!inv.dueDate)
                continue;
            if (existingEntityIds.has(inv.id)) {
                duplicatesPrevented++;
                continue;
            }
            const result = await this.createReminder(tenantId, userId, {
                title: `Invoice #${inv.invoiceNo} payment due`,
                description: `Payment of ₹${inv.total} due on ${inv.dueDate.toISOString().slice(0, 10)}.`,
                dueDate: inv.dueDate,
                priority: inv.dueDate < now ? "urgent" : "high",
                entityType: "INVOICE",
                entityId: inv.id,
                reminderType: "PAYMENT_DUE",
            });
            if (result.duplicatePrevented) {
                duplicatesPrevented++;
            }
            else {
                syncedCount++;
                existingEntityIds.add(inv.id);
            }
        }
        return { syncedCount, duplicatesPrevented };
    }
}
exports.InternalRemindersService = InternalRemindersService;
