"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CalendarSyncService = void 0;
const prisma_1 = require("../../prisma");
const tenant_context_1 = require("../../context/tenant-context");
const calendar_feed_helpers_1 = require("../../lib/calendar-feed-helpers");
function getSyncDb(tenantId) {
    const activeTenantId = (0, tenant_context_1.getTenantContext)()?.tenantId;
    if (activeTenantId && activeTenantId === tenantId) {
        return (0, tenant_context_1.getTenantDb)();
    }
    // Background/cross-module fallback when invoked outside ALS tenant context (explicit tenantId strictly required below)
    return (prisma_1.rawPrisma || prisma_1.prisma);
}
class CalendarSyncService {
    /**
     * Resolves an organizer userId strictly verified within `tenantId`.
     * Rejects cross-tenant organizer injection explicitly.
     */
    static async resolveOrganizerUserId(db, tenantId, preferredUserId) {
        const hasProfileQuery = typeof db.profile?.findFirst === "function";
        const hasEmpQuery = typeof db.employee?.findFirst === "function";
        if (preferredUserId && preferredUserId !== "system") {
            const cleanId = String(preferredUserId).trim();
            const belongs = hasProfileQuery
                ? await db.profile.findFirst({
                    where: { tenantId, userId: cleanId },
                    select: { userId: true },
                })
                : null;
            if (belongs?.userId)
                return belongs.userId;
            const emp = hasEmpQuery
                ? await db.employee.findFirst({
                    where: { tenantId, userId: cleanId },
                    select: { userId: true },
                })
                : null;
            if (emp?.userId)
                return emp.userId;
            // Detect cross-tenant organizer userId explicitly
            if (hasProfileQuery) {
                const crossTenantProf = await db.profile.findFirst({
                    where: { userId: cleanId },
                    select: { tenantId: true },
                });
                if (crossTenantProf && crossTenantProf.tenantId && crossTenantProf.tenantId !== tenantId) {
                    throw new Error("CROSS_TENANT_SYNC_FORBIDDEN: Organizer user belongs to a different tenant.");
                }
            }
            if (!hasProfileQuery && !hasEmpQuery) {
                return cleanId;
            }
        }
        if (hasProfileQuery) {
            const prof = await db.profile.findFirst({
                where: { tenantId },
                select: { userId: true },
            });
            if (prof?.userId)
                return prof.userId;
        }
        if (hasEmpQuery) {
            const emp = await db.employee.findFirst({
                where: { tenantId, userId: { not: null } },
                select: { userId: true },
            });
            if (emp?.userId)
                return emp.userId;
        }
        return null;
    }
    /**
     * Validates participant user IDs strictly belong to the active tenant to prevent cross-tenant sharing.
     */
    static async filterTenantParticipantIds(db, tenantId, rawIds, excludeUserId) {
        const uniqueCandidates = Array.from(new Set(rawIds
            .map((u) => String(u || "").trim())
            .filter((u) => u && u !== excludeUserId)));
        if (uniqueCandidates.length === 0)
            return [];
        if (!db.profile?.findMany && !db.employee?.findMany) {
            return uniqueCandidates;
        }
        const validIds = new Set();
        if (db.profile?.findMany) {
            const profiles = await db.profile.findMany({
                where: { tenantId, userId: { in: uniqueCandidates } },
                select: { userId: true },
            });
            for (const p of profiles || []) {
                if (p?.userId)
                    validIds.add(String(p.userId));
            }
        }
        if (db.employee?.findMany) {
            const emps = await db.employee.findMany({
                where: { tenantId, userId: { in: uniqueCandidates } },
                select: { userId: true },
            });
            for (const e of emps || []) {
                if (e?.userId)
                    validIds.add(String(e.userId));
            }
        }
        return uniqueCandidates.filter((id) => validIds.has(id));
    }
    /**
     * Idempotently creates or updates a linked CalendarEvent for a module record
     * (Project deadline, Task due date, Milestone, Sprint, CRM Deal closeDate, Helpdesk SLA, Leave dates).
     * Wraps parent event, default reminder, verified recipient shares, and stale-share pruning in a transaction.
     * If no dueDate/startDate is supplied, deletes any stale linked CalendarEvent cleanly.
     */
    static async upsertLinkedCalendarEvent(params) {
        const { tenantId, expectedSourceTenantId, sourceModule, sourceId, sourceUrl, title, description } = params;
        if (!tenantId || !sourceModule || !sourceId)
            return null;
        if (expectedSourceTenantId && expectedSourceTenantId !== tenantId) {
            throw new Error("CROSS_TENANT_SYNC_FORBIDDEN: Source record belongs to a different tenant.");
        }
        const db = getSyncDb(tenantId);
        const effectiveEndRaw = params.endDate || params.dueDate || params.startDate;
        if (!effectiveEndRaw) {
            await this.deleteLinkedCalendarEvent({ tenantId, sourceModule, sourceId });
            return null;
        }
        const endDt = new Date(effectiveEndRaw);
        if (isNaN(endDt.getTime()))
            return null;
        const startDt = params.startDate ? new Date(params.startDate) : new Date(endDt);
        if (isNaN(startDt.getTime()))
            return null;
        // Normalize all-day deadlines so startDate <= endDate cleanly
        const finalStart = startDt <= endDt ? startDt : endDt;
        const finalEnd = endDt >= finalStart ? endDt : finalStart;
        const organizerUserId = await this.resolveOrganizerUserId(db, tenantId, params.userId);
        if (!organizerUserId)
            return null;
        const [verifiedParticipantIds, tenantTimezone] = await Promise.all([
            this.filterTenantParticipantIds(db, tenantId, params.participantUserIds || [], organizerUserId),
            (0, calendar_feed_helpers_1.resolveTenantTimezone)(db, tenantId),
        ]);
        const runSyncWrite = async (tx) => {
            const existing = await tx.calendarEvent.findFirst({
                where: { tenantId, sourceModule, sourceId },
            });
            if (existing && existing.tenantId && existing.tenantId !== tenantId) {
                throw new Error("CROSS_TENANT_SYNC_FORBIDDEN: Existing calendar event tenant mismatch.");
            }
            let event;
            const triggerAt = new Date(finalStart.getTime() - 60 * 60 * 1000);
            const canScheduleTrigger = finalStart.getTime() > Date.now() && triggerAt.getTime() > Date.now();
            if (existing) {
                const startDateChanged = existing.startDate &&
                    Math.abs(new Date(existing.startDate).getTime() - finalStart.getTime()) > 1000;
                event = await tx.calendarEvent.update({
                    where: { id: existing.id },
                    data: {
                        title: String(title || existing.title).slice(0, 250),
                        description: description !== undefined ? description : existing.description,
                        startDate: finalStart,
                        endDate: finalEnd,
                        allDay: params.allDay !== undefined ? Boolean(params.allDay) : true,
                        category: params.category || sourceModule,
                        sourceUrl: sourceUrl || existing.sourceUrl,
                        timezone: tenantTimezone,
                        visibility: "team",
                        status: "confirmed",
                    },
                });
                // Stage C6: Re-arm or cancel stale linked reminder when source deadline moves
                if (startDateChanged && typeof tx.calendarEventReminder?.updateMany === "function") {
                    if (canScheduleTrigger) {
                        const rearmed = await tx.calendarEventReminder.updateMany({
                            where: { eventId: event.id },
                            data: {
                                status: "pending",
                                customScheduledAt: triggerAt,
                                dispatchedAt: null,
                                retryCount: 0,
                                nextRetryAt: null,
                                lastError: null,
                            },
                        });
                        if ((rearmed?.count || 0) === 0 && typeof tx.calendarEventReminder?.create === "function") {
                            await tx.calendarEventReminder.create({
                                data: {
                                    eventId: event.id,
                                    minutesBefore: 60,
                                    channel: "in_app",
                                    status: "pending",
                                    customScheduledAt: triggerAt,
                                    customLabel: "60 minutes before",
                                },
                            });
                        }
                    }
                    else {
                        await tx.calendarEventReminder.updateMany({
                            where: {
                                eventId: event.id,
                                status: { in: ["pending", "retryable_failure", "processing"] },
                            },
                            data: {
                                status: "failed",
                                nextRetryAt: null,
                                lastError: "Rescheduled past reminder window",
                            },
                        });
                    }
                }
            }
            else {
                event = await tx.calendarEvent.create({
                    data: {
                        tenantId,
                        userId: organizerUserId,
                        title: String(title).slice(0, 250),
                        description: description || null,
                        startDate: finalStart,
                        endDate: finalEnd,
                        allDay: params.allDay !== undefined ? Boolean(params.allDay) : true,
                        category: params.category || sourceModule,
                        sourceModule,
                        sourceId,
                        sourceUrl: sourceUrl || null,
                        timezone: tenantTimezone,
                        visibility: "team",
                        status: "confirmed",
                    },
                });
                // Create relational CalendarEventReminder using authoritative schema columns
                if (canScheduleTrigger) {
                    await tx.calendarEventReminder.create({
                        data: {
                            eventId: event.id,
                            minutesBefore: 60,
                            channel: "in_app",
                            status: "pending",
                            customScheduledAt: triggerAt,
                            customLabel: "60 minutes before",
                        },
                    });
                }
            }
            // Stage B4-A: Prune obsolete shares when participants are removed without touching valid RSVPs or unrelated events
            if (existing && typeof tx.calendarEventShare?.deleteMany === "function") {
                await tx.calendarEventShare.deleteMany({
                    where: {
                        eventId: event.id,
                        ...(verifiedParticipantIds.length > 0
                            ? { recipientId: { notIn: verifiedParticipantIds } }
                            : {}),
                    },
                });
            }
            if (verifiedParticipantIds.length > 0) {
                const shareRows = verifiedParticipantIds.map((recipientId) => ({
                    eventId: event.id,
                    recipientId,
                    permission: "view",
                    rsvpStatus: "accepted",
                    sharedBy: organizerUserId,
                }));
                if (tx.calendarEventShare?.createMany) {
                    await tx.calendarEventShare.createMany({
                        data: shareRows,
                        skipDuplicates: true,
                    });
                }
                else {
                    for (const row of shareRows) {
                        await tx.calendarEventShare.upsert({
                            where: {
                                eventId_recipientId: { eventId: row.eventId, recipientId: row.recipientId },
                            },
                            update: {},
                            create: row,
                        });
                    }
                }
            }
            return event;
        };
        try {
            const event = typeof db.$transaction === "function"
                ? await db.$transaction(async (tx) => runSyncWrite(tx))
                : await runSyncWrite(db);
            await (0, calendar_feed_helpers_1.emitCalendarRealtime)({
                tenantId,
                event: "calendar:synced",
                payload: {
                    eventId: event.id,
                    sourceModule,
                    sourceId,
                    action: "upsert",
                },
                targetUserIds: [organizerUserId, ...verifiedParticipantIds],
                broadcastTenant: true,
            });
            return event;
        }
        catch (err) {
            console.error("[CalendarSyncService] Failed to upsert linked calendar event", {
                tenantId,
                sourceModule,
                sourceId,
                error: err?.message || String(err),
            });
            throw err;
        }
    }
    /**
     * Removes any linked CalendarEvent when the source entity or deadline is cleared,
     * and emits a realtime deletion event.
     */
    static async deleteLinkedCalendarEvent(params) {
        if (!params.tenantId || !params.sourceModule || !params.sourceId)
            return;
        if (params.expectedSourceTenantId && params.expectedSourceTenantId !== params.tenantId) {
            throw new Error("CROSS_TENANT_SYNC_FORBIDDEN: Delete source tenant mismatch.");
        }
        const db = getSyncDb(params.tenantId);
        try {
            const existing = typeof db.calendarEvent?.findFirst === "function"
                ? await db.calendarEvent.findFirst({
                    where: {
                        tenantId: params.tenantId,
                        sourceModule: params.sourceModule,
                        sourceId: params.sourceId,
                    },
                    include: { shares: { select: { recipientId: true } } },
                })
                : null;
            await db.calendarEvent.deleteMany({
                where: {
                    tenantId: params.tenantId,
                    sourceModule: params.sourceModule,
                    sourceId: params.sourceId,
                },
            });
            const notifyUserIds = existing
                ? [existing.userId, ...(existing.shares || []).map((s) => s.recipientId)].filter(Boolean)
                : [];
            await (0, calendar_feed_helpers_1.emitCalendarRealtime)({
                tenantId: params.tenantId,
                event: "calendar:deleted",
                payload: {
                    eventId: existing?.id || null,
                    sourceModule: params.sourceModule,
                    sourceId: params.sourceId,
                    action: "delete",
                },
                targetUserIds: notifyUserIds,
                broadcastTenant: true,
            });
        }
        catch (err) {
            console.error("[CalendarSyncService] Failed to delete linked calendar event", {
                tenantId: params.tenantId,
                sourceModule: params.sourceModule,
                sourceId: params.sourceId,
                error: err?.message || String(err),
            });
            throw err;
        }
    }
    /**
     * Batched cleanup helper removing linked calendar projections for multiple source records
     * (e.g., permanent project deletion cascading tasks/milestones/sprints or bulk task delete).
     */
    static async deleteLinkedCalendarEventsBatch(params) {
        const validClauses = (params.clauses || [])
            .map((c) => ({
            sourceModule: c.sourceModule,
            sourceIds: Array.from(new Set((c.sourceIds || []).map((id) => String(id || "").trim()).filter(Boolean))),
        }))
            .filter((c) => c.sourceIds.length > 0);
        if (!params.tenantId || validClauses.length === 0)
            return 0;
        const db = getSyncDb(params.tenantId);
        try {
            const result = await db.calendarEvent.deleteMany({
                where: {
                    tenantId: params.tenantId,
                    OR: validClauses.map((c) => ({
                        sourceModule: c.sourceModule,
                        sourceId: { in: c.sourceIds },
                    })),
                },
            });
            await (0, calendar_feed_helpers_1.emitCalendarRealtime)({
                tenantId: params.tenantId,
                event: "calendar:deleted",
                payload: {
                    action: "batch_delete",
                    modules: validClauses.map((c) => c.sourceModule),
                    count: result?.count || 0,
                },
                broadcastTenant: true,
            });
            return Number(result?.count || 0);
        }
        catch (err) {
            console.error("[CalendarSyncService] Failed batch delete linked calendar events", {
                tenantId: params.tenantId,
                error: err?.message || String(err),
            });
            throw err;
        }
    }
}
exports.CalendarSyncService = CalendarSyncService;
