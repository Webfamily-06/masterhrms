"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CalendarFeedValidationError = void 0;
exports.validateCalendarDateWindow = validateCalendarDateWindow;
exports.resolveTenantTimezone = resolveTenantTimezone;
exports.batchLoadTenantRecipientProfiles = batchLoadTenantRecipientProfiles;
exports.attachRecipientProfilesToShares = attachRecipientProfilesToShares;
exports.holidayAppliesToBranch = holidayAppliesToBranch;
exports.emitCalendarRealtime = emitCalendarRealtime;
exports.resolveCanonicalShareRecipients = resolveCanonicalShareRecipients;
const pusher_service_1 = require("../services/pusher.service");
const socket_1 = require("../socket");
const calendar_timezone_1 = require("./calendar-timezone");
class CalendarFeedValidationError extends Error {
    statusCode;
    code;
    constructor(code, message, statusCode = 400) {
        super(message);
        this.name = "CalendarFeedValidationError";
        this.code = code;
        this.statusCode = statusCode;
    }
}
exports.CalendarFeedValidationError = CalendarFeedValidationError;
/**
 * Validates optional startDate & endDate query strings with a strict 730-day ceiling
 * shared consistently across /api/calendar/events, /hr/calendar/events, and /me/calendar/events.
 */
function validateCalendarDateWindow(startRaw, endRaw) {
    const hasStart = startRaw !== undefined && startRaw !== null && String(startRaw).trim() !== "";
    const hasEnd = endRaw !== undefined && endRaw !== null && String(endRaw).trim() !== "";
    if (!hasStart && !hasEnd) {
        return {};
    }
    let windowStart;
    let windowEnd;
    if (hasStart) {
        windowStart = new Date(String(startRaw));
        if (isNaN(windowStart.getTime())) {
            throw new CalendarFeedValidationError("INVALID_DATE", "Invalid startDate format", 400);
        }
    }
    if (hasEnd) {
        windowEnd = new Date(String(endRaw));
        if (isNaN(windowEnd.getTime())) {
            throw new CalendarFeedValidationError("INVALID_DATE", "Invalid endDate format", 400);
        }
    }
    if (windowStart && windowEnd) {
        if (windowEnd.getTime() < windowStart.getTime()) {
            throw new CalendarFeedValidationError("INVALID_DATE_RANGE", "endDate must be greater than or equal to startDate", 400);
        }
        const diffDays = (windowEnd.getTime() - windowStart.getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays > 730) {
            throw new CalendarFeedValidationError("DATE_RANGE_TOO_LARGE", "Requested date window cannot exceed 730 days (2 years)", 400);
        }
    }
    return { windowStart, windowEnd };
}
/**
 * Resolves the tenant's configured IANA timezone safely, defaulting to UTC if absent/invalid.
 */
async function resolveTenantTimezone(db, tenantId) {
    if (!tenantId)
        return calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE;
    try {
        const tenantRec = await db?.tenant?.findUnique?.({
            where: { id: tenantId },
            select: { timezone: true },
        });
        return (0, calendar_timezone_1.resolveEffectiveTimezone)(tenantRec?.timezone, undefined, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
    }
    catch {
        return calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE;
    }
}
/**
 * Batches tenant-scoped lookup of recipient display metadata across all event shares
 * (zero N+1 queries, strict tenant boundary, safe display fallbacks when profile/user missing).
 */
async function batchLoadTenantRecipientProfiles(db, tenantId, recipientIds) {
    const result = new Map();
    const uniqueIds = Array.from(new Set(recipientIds.map((id) => String(id || "").trim()).filter(Boolean)));
    if (uniqueIds.length === 0)
        return result;
    try {
        if (typeof db?.user?.findMany === "function") {
            const users = await db.user.findMany({
                where: {
                    id: { in: uniqueIds },
                    profile: { tenantId },
                },
                select: {
                    id: true,
                    email: true,
                    profile: {
                        select: {
                            fullName: true,
                            avatarUrl: true,
                            tenantId: true,
                        },
                    },
                },
            });
            for (const u of users || []) {
                if (!u?.id)
                    continue;
                // Double-verify tenant match even on loose test mocks
                if (u.profile?.tenantId && u.profile.tenantId !== tenantId)
                    continue;
                const email = typeof u.email === "string" && u.email.trim() ? u.email.trim() : null;
                const fullName = typeof u.profile?.fullName === "string" && u.profile.fullName.trim()
                    ? u.profile.fullName.trim()
                    : null;
                const displayName = fullName || (email ? email.split("@")[0] : "Team Member");
                result.set(String(u.id), {
                    name: displayName,
                    email,
                    avatarUrl: typeof u.profile?.avatarUrl === "string" && u.profile.avatarUrl.trim()
                        ? u.profile.avatarUrl.trim()
                        : null,
                });
            }
        }
        // Optional fallback from tenant employees if user query lacked fullName or user mock omitted user.findMany
        const unresolved = uniqueIds.filter((id) => !result.has(id));
        if (unresolved.length > 0 && typeof db?.employee?.findMany === "function") {
            const emps = await db.employee.findMany({
                where: {
                    tenantId,
                    userId: { in: unresolved },
                },
                select: {
                    userId: true,
                    firstName: true,
                    lastName: true,
                    workEmail: true,
                    avatarUrl: true,
                },
            });
            for (const e of emps || []) {
                if (!e?.userId || result.has(String(e.userId)))
                    continue;
                const full = `${e.firstName || ""} ${e.lastName || ""}`.trim();
                const email = typeof e.workEmail === "string" && e.workEmail.trim() ? e.workEmail.trim() : null;
                result.set(String(e.userId), {
                    name: full || (email ? email.split("@")[0] : "Team Member"),
                    email,
                    avatarUrl: typeof e.avatarUrl === "string" && e.avatarUrl.trim() ? e.avatarUrl.trim() : null,
                });
            }
        }
    }
    catch (err) {
        console.warn("[CalendarFeedHelpers] Failed to batch-load recipient profiles:", err);
    }
    return result;
}
function attachRecipientProfilesToShares(shares, profileMap) {
    return (shares || []).map((s) => {
        const recipientId = String(s.recipientId || "");
        const info = profileMap.get(recipientId);
        return {
            ...(s.id ? { id: s.id } : {}),
            ...(s.eventId ? { eventId: s.eventId } : {}),
            recipientId,
            recipientName: info?.name || "Former Member",
            recipientEmail: info?.email ?? null,
            recipientAvatarUrl: info?.avatarUrl ?? null,
            permission: (s.permission === "edit" ? "edit" : "view"),
            rsvpStatus: (s.rsvpStatus || "pending"),
            ...(s.sharedBy !== undefined ? { sharedBy: s.sharedBy } : {}),
            respondedAt: s.respondedAt
                ? typeof s.respondedAt === "string"
                    ? s.respondedAt
                    : new Date(s.respondedAt).toISOString()
                : null,
            createdAt: s.createdAt
                ? typeof s.createdAt === "string"
                    ? s.createdAt
                    : new Date(s.createdAt).toISOString()
                : null,
        };
    });
}
/**
 * Checks whether a tenant holiday applies to a specific employee branch.
 */
function holidayAppliesToBranch(branchIds, employeeBranchId, isHR) {
    if (isHR)
        return true;
    if (!Array.isArray(branchIds) || branchIds.length === 0)
        return true;
    if (!employeeBranchId)
        return false;
    return branchIds.map(String).includes(String(employeeBranchId));
}
/**
 * Emits realtime Calendar events safely across both Socket.IO (tenant/user rooms)
 * and Pusher (user channels when enabled) without introducing duplicate delivery paths.
 */
async function emitCalendarRealtime(params) {
    const { tenantId, event, payload, targetUserIds = [], broadcastTenant = true } = params;
    const uniqueUsers = Array.from(new Set(targetUserIds.map((u) => String(u || "").trim()).filter(Boolean)));
    try {
        if (broadcastTenant) {
            (0, socket_1.broadcastToTenant)(tenantId, event, payload);
        }
        for (const uid of uniqueUsers) {
            (0, socket_1.broadcastToUser)(uid, event, payload);
            await pusher_service_1.PusherService.triggerUserEvent(tenantId, uid, event, payload).catch(() => { });
        }
    }
    catch (err) {
        console.warn(`[CalendarRealtime] Failed to emit ${event}:`, err);
    }
}
/**
 * Resolves share/recipient inputs into strictly validated canonical `User.id`s belonging to `tenantId`.
 * - Rejects ambiguous `"all"` literals (must specify explicit members or team/organization visibility).
 * - Batches `user` and `employee` lookups (0 N+1 queries) and maps `Employee.id` -> canonical `Employee.userId`.
 * - Rejects cross-tenant, inactive/unlinked, or non-existent recipients with `CalendarFeedValidationError(400)`.
 */
async function resolveCanonicalShareRecipients(db, tenantId, rawInputs) {
    if (!Array.isArray(rawInputs) || rawInputs.length === 0)
        return [];
    const parsed = [];
    for (const item of rawInputs) {
        const rawId = typeof item === "string"
            ? item.trim()
            : item && typeof item === "object" && typeof item.recipientId === "string"
                ? String(item.recipientId).trim()
                : item && typeof item === "object" && typeof item.userId === "string"
                    ? String(item.userId).trim()
                    : "";
        if (!rawId)
            continue;
        if (rawId.toLowerCase() === "all") {
            throw new CalendarFeedValidationError("INVALID_RECIPIENT", "Ambiguous recipient 'all' is not allowed. Select explicit organization members or use team/organization visibility.", 400);
        }
        const perm = item && typeof item === "object" && item.permission === "edit" ? "edit" : "view";
        parsed.push({ rawId, permission: perm });
    }
    if (parsed.length === 0)
        return [];
    const uniqueRawIds = Array.from(new Set(parsed.map((p) => p.rawId)));
    const validUserIdSet = new Set();
    const employeeIdToUserId = new Map();
    const [matchedUsers, matchedEmployees] = await Promise.all([
        typeof db?.user?.findMany === "function"
            ? db.user.findMany({
                where: { id: { in: uniqueRawIds }, profile: { tenantId } },
                select: { id: true, profile: { select: { tenantId: true } } },
            })
            : [],
        typeof db?.employee?.findMany === "function"
            ? db.employee.findMany({
                where: {
                    tenantId,
                    status: { notIn: ["terminated", "inactive"] },
                    OR: [{ id: { in: uniqueRawIds } }, { userId: { in: uniqueRawIds } }],
                },
                select: { id: true, tenantId: true, userId: true },
            })
            : [],
    ]);
    for (const u of matchedUsers || []) {
        if (!u?.id)
            continue;
        // Defensive check even for loose test mocks that ignore nested `profile: { tenantId }`
        if (u.profile?.tenantId && u.profile.tenantId !== tenantId)
            continue;
        validUserIdSet.add(String(u.id));
    }
    for (const emp of matchedEmployees || []) {
        if (emp?.tenantId && emp.tenantId !== tenantId)
            continue;
        if (emp?.id && emp?.userId) {
            employeeIdToUserId.set(String(emp.id), String(emp.userId));
            validUserIdSet.add(String(emp.userId));
        }
    }
    const deduped = new Map();
    for (const entry of parsed) {
        let canonicalUserId;
        if (validUserIdSet.has(entry.rawId)) {
            canonicalUserId = entry.rawId;
        }
        else if (employeeIdToUserId.has(entry.rawId)) {
            canonicalUserId = employeeIdToUserId.get(entry.rawId);
        }
        if (!canonicalUserId) {
            throw new CalendarFeedValidationError("CROSS_TENANT_SHARING_FORBIDDEN", `Recipient '${entry.rawId}' does not belong to your organization or has no linked user account.`, 400);
        }
        const prevPerm = deduped.get(canonicalUserId);
        deduped.set(canonicalUserId, prevPerm === "edit" || entry.permission === "edit" ? "edit" : "view");
    }
    return Array.from(deduped.entries()).map(([recipientId, permission]) => ({ recipientId, permission }));
}
