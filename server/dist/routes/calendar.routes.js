"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SYSTEM_CATEGORIES = exports.calendarRouter = void 0;
const client_1 = require("@prisma/client");
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const security_hardening_middleware_1 = require("../middleware/security-hardening.middleware");
const calendar_auth_1 = require("../lib/calendar-auth");
const calendar_reminder_scheduler_1 = require("../services/calendar-reminder.scheduler");
const notification_service_1 = require("../services/notification.service");
const pusher_service_1 = require("../services/pusher.service");
const calendar_recurrence_service_1 = require("../services/calendar-recurrence.service");
const calendar_conflict_service_1 = require("../services/calendar-conflict.service");
const calendar_audit_service_1 = require("../services/calendar-audit.service");
const calendar_export_service_1 = require("../services/calendar-export.service");
const calendar_timezone_1 = require("../lib/calendar-timezone");
const calendar_feed_helpers_1 = require("../lib/calendar-feed-helpers");
const booking_conferencing_service_1 = require("../services/booking-conferencing.service");
const ics_import_service_1 = require("../services/calendar/ics-import.service");
const external_calendar_sync_service_1 = require("../services/calendar/external-calendar-sync.service");
const todos_routes_1 = require("./todos.routes");
const pagination_1 = require("../lib/pagination");
exports.calendarRouter = (0, express_1.Router)();
const icsMemoryUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: {
        fileSize: ics_import_service_1.MAX_ICS_BYTES,
        files: 1,
    },
});
function maybeParseIcsMultipart(req, res, next) {
    const contentType = String(req.headers["content-type"] || "").toLowerCase();
    if (!contentType.includes("multipart/form-data")) {
        return next();
    }
    return icsMemoryUpload.any()(req, res, (err) => {
        if (!err)
            return next();
        if (err?.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({
                success: false,
                code: "ICS_PAYLOAD_TOO_LARGE",
                error: "ICS file exceeds the maximum allowed size of 2 MB.",
            });
        }
        return res.status(400).json({
            success: false,
            code: "INVALID_ICS_UPLOAD",
            error: err?.message || "Failed to parse uploaded .ics file.",
        });
    });
}
function handleExternalCalendarSyncError(res, error, fallbackMessage) {
    if (error instanceof external_calendar_sync_service_1.ExternalCalendarSyncError) {
        return res.status(error.statusCode).json({
            success: false,
            error: error.message,
            code: error.code,
            ...(error.provider ? { provider: error.provider } : {}),
            ...(error.details ? { details: error.details } : {}),
        });
    }
    console.error(fallbackMessage, error);
    return res.status(500).json({
        success: false,
        code: "EXTERNAL_SYNC_ERROR",
        error: error?.message || fallbackMessage,
    });
}
const publicBookingReadLimiter = (0, security_hardening_middleware_1.createRateLimiter)({
    windowMs: 60 * 1000,
    max: 60,
    prefix: "calendar_public_booking_read",
    message: "Too many booking availability requests. Please try again in a minute.",
});
const publicBookingWriteLimiter = (0, security_hardening_middleware_1.createRateLimiter)({
    windowMs: 60 * 1000,
    max: 15,
    prefix: "calendar_public_booking_write",
    message: "Too many booking requests from this address. Please wait a minute before retrying.",
});
const CALENDAR_ADMIN_PERMISSIONS = [
    "hrm.events.manage",
    "hrm.events.manage_all",
    "hrm.event-types.manage",
    "hrm.meetings.manage",
    "hrm.calendar.manage",
];
async function assertActivePublicTenant(req, res, next) {
    try {
        const tenantId = String(req.params?.tenantId || "").trim();
        if (!tenantId || tenantId.length > 64) {
            return res.status(400).json({ success: false, error: "Invalid workspace identifier", code: "INVALID_TENANT" });
        }
        const db = (prisma_1.rawPrisma || prisma_1.prisma);
        const tenant = await db.tenant.findUnique({
            where: { id: tenantId },
            select: {
                id: true,
                name: true,
                logoUrl: true,
                subscription: {
                    select: { status: true },
                },
            },
        });
        const effectiveStatus = String(tenant?.subscription?.status ?? tenant?.status ?? "").toLowerCase();
        if (!tenant || effectiveStatus === "suspended") {
            return res.status(404).json({ success: false, error: "Booking workspace not found", code: "TENANT_NOT_FOUND" });
        }
        req.publicTenantIdentity = {
            name: typeof tenant.name === "string" && tenant.name.trim() ? tenant.name.trim() : undefined,
            logoUrl: typeof tenant.logoUrl === "string" && tenant.logoUrl.trim() ? tenant.logoUrl.trim() : undefined,
        };
        return next();
    }
    catch (err) {
        return handleBookingConferencingError(res, err, "Failed to validate booking workspace");
    }
}
function parseOccurrenceReference(rawId) {
    if (!rawId.startsWith("rec-")) {
        return { isVirtual: false, valid: true, masterId: rawId };
    }
    const match = /^rec-(.+)-(\d{10,16})$/.exec(rawId);
    if (!match) {
        return { isVirtual: true, valid: false };
    }
    const masterId = match[1];
    const ts = Number.parseInt(match[2], 10);
    const derivedOccurrenceDate = new Date(ts);
    if (!masterId || Number.isNaN(ts) || Number.isNaN(derivedOccurrenceDate.getTime())) {
        return { isVirtual: true, valid: false };
    }
    return { isVirtual: true, valid: true, masterId, derivedOccurrenceDate };
}
function isOccurrenceInSeries(existing, targetDate) {
    if (!existing?.recurrenceRule)
        return false;
    const ts = targetDate.getTime();
    const windowStart = new Date(ts - 86400000);
    const windowEnd = new Date(ts + 86400000);
    const expanded = calendar_recurrence_service_1.CalendarRecurrenceService.expandSeries(existing, windowStart, windowEnd, [], {
        maxCountOverride: 1000,
    });
    return expanded.some((occ) => new Date(occ.originalStartTime || occ.startDate).getTime() === ts);
}
function handleBookingConferencingError(res, error, fallbackMessage) {
    if (error instanceof booking_conferencing_service_1.BookingConferencingError) {
        return res.status(error.statusCode).json({
            success: false,
            error: error.message,
            code: error.code,
            ...(error.details ? { details: error.details } : {}),
        });
    }
    if ((0, booking_conferencing_service_1.isPrismaUniqueConstraintError)(error)) {
        const target = String(error?.meta?.target || error?.message || "").toLowerCase();
        const isSlugConflict = target.includes("slug");
        return res.status(409).json({
            success: false,
            error: isSlugConflict
                ? "A booking type with this slug already exists in this workspace."
                : "This time slot has already been booked. Please select another available slot.",
            code: isSlugConflict ? "DUPLICATE_SLUG" : "SLOT_ALREADY_BOOKED",
        });
    }
    if (error instanceof booking_conferencing_service_1.SsrfGuardError) {
        return res.status(error.statusCode).json({
            success: false,
            error: error.message,
            code: error.code,
        });
    }
    console.error(fallbackMessage, error);
    return res.status(500).json({
        success: false,
        error: error?.message || fallbackMessage,
    });
}
// ==========================================
// PUBLIC APPOINTMENT BOOKING PAGES (Unauthenticated — Mounted BEFORE requireAuth)
// ==========================================
// GET /api/calendar/public/bookings/:tenantId/:slug - Public booking page metadata (zero internal PII/secrets)
exports.calendarRouter.get("/public/bookings/:tenantId/:slug", publicBookingReadLimiter, assertActivePublicTenant, async (req, res) => {
    try {
        const { tenantId, slug } = req.params;
        const data = await booking_conferencing_service_1.BookingConferencingService.getPublicBookingType(tenantId, slug);
        const identity = req.publicTenantIdentity;
        return res.json({
            success: true,
            data: {
                ...data,
                ...(identity?.name ? { workspaceName: identity.name } : {}),
                ...(identity?.logoUrl ? { workspaceLogoUrl: identity.logoUrl } : {}),
            },
        });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to fetch public booking page");
    }
});
// GET /api/calendar/public/bookings/:tenantId/:slug/slots?date=YYYY-MM-DD - Compute open booking slots
exports.calendarRouter.get("/public/bookings/:tenantId/:slug/slots", publicBookingReadLimiter, assertActivePublicTenant, async (req, res) => {
    try {
        const { tenantId, slug } = req.params;
        const date = typeof req.query.date === "string" ? req.query.date.trim() : "";
        const data = await booking_conferencing_service_1.BookingConferencingService.computeAvailableSlots(tenantId, slug, date, {
            publicOnly: true,
        });
        return res.json({ success: true, data });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to compute available booking slots");
    }
});
// POST /api/calendar/public/bookings/:tenantId/:slug/book - Book appointment slot (201 or 409 conflict)
exports.calendarRouter.post("/public/bookings/:tenantId/:slug/book", publicBookingWriteLimiter, assertActivePublicTenant, async (req, res) => {
    try {
        const { tenantId, slug } = req.params;
        const body = req.body || {};
        const data = await booking_conferencing_service_1.BookingConferencingService.bookAppointment(tenantId, slug, {
            dateYmd: body.dateYmd ?? body.date,
            startTime: body.startTime,
            inviteeName: body.inviteeName,
            inviteeEmail: body.inviteeEmail,
            notes: body.notes,
        }, { publicOnly: true });
        return res.status(201).json({ success: true, data });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to book appointment");
    }
});
// POST /api/calendar/public/bookings/:tenantId/cancel/:cancelToken - Cancel appointment via opaque cancelToken
exports.calendarRouter.post("/public/bookings/:tenantId/cancel/:cancelToken", publicBookingWriteLimiter, assertActivePublicTenant, async (req, res) => {
    try {
        const { tenantId, cancelToken } = req.params;
        const reason = typeof req.body?.reason === "string" ? req.body.reason : undefined;
        const data = await booking_conferencing_service_1.BookingConferencingService.cancelAppointment(tenantId, cancelToken, reason, {
            tokenOnly: true,
        });
        return res.json({ success: true, data });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to cancel appointment");
    }
});
const REMINDER_PROCESS_ADMIN_GUARD = (0, calendar_auth_1.requireCalendarAdmin)({
    permissions: ["hrm.hr-settings.manage", "hrm.events.manage", "hrm.calendar.manage"],
    allowHrAdmin: true,
    allowInternalCron: true,
    deniedMessage: "Access Denied: Only Administrators or trusted internal cron jobs can trigger reminder processing.",
});
// Internal Cron / Admin due-reminder sweep mounted BEFORE requireAuth so Vercel/external cron secrets are never blocked by user auth
exports.calendarRouter.all("/reminders/process-due", security_hardening_middleware_1.sensitiveEndpointLimiter, async (req, res) => {
    if (req.method !== "POST") {
        return res.status(405).json({
            error: "Method Not Allowed: Use POST to trigger due reminder processing.",
            code: "METHOD_NOT_ALLOWED",
        });
    }
    const contentLength = Number(req.headers["content-length"] || "0");
    const contentType = String(req.headers["content-type"] || "").toLowerCase();
    const hasBodyObj = req.body && typeof req.body === "object" && Object.keys(req.body).length > 0;
    if ((contentLength > 0 || hasBodyObj) && contentType && !contentType.includes("application/json")) {
        return res.status(415).json({
            error: "Unsupported Media Type: Expected application/json payload.",
            code: "UNSUPPORTED_MEDIA_TYPE",
        });
    }
    const cronEval = (0, calendar_auth_1.evaluateInternalCronAuth)(req);
    if (cronEval.isCronAttempt && !cronEval.authenticated) {
        return res.status(401).json({
            error: cronEval.reason || "Unauthorized internal cron credentials.",
            code: "INVALID_CRON_SECRET",
        });
    }
    if (cronEval.authenticated) {
        try {
            const rawTargetTenant = req.body?.tenantId ?? req.query?.tenantId;
            let scopedTenantId = undefined;
            if (rawTargetTenant !== undefined && rawTargetTenant !== null && String(rawTargetTenant).trim() !== "") {
                const candidate = String(rawTargetTenant).trim();
                if (!/^[a-zA-Z0-9._:-]{1,64}$/.test(candidate)) {
                    return res.status(400).json({
                        error: "Invalid tenantId parameter.",
                        code: "INVALID_TENANT_ID",
                    });
                }
                scopedTenantId = candidate;
            }
            const tick = await calendar_reminder_scheduler_1.CalendarReminderScheduler.runScheduledTick(scopedTenantId);
            return res.json({
                success: true,
                data: {
                    ...tick.events,
                    todoReminders: tick.todos,
                    health: calendar_reminder_scheduler_1.CalendarReminderScheduler.getHealthState(),
                },
            });
        }
        catch (error) {
            console.error("Error processing scheduled reminder tick:", error?.message || error);
            return res.status(500).json({ error: error.message || "Failed to process due reminders" });
        }
    }
    // Standard authenticated Workspace/HR Administrator trigger path (scoped strictly to caller's tenant)
    return (0, auth_1.requireAuth)(req, res, () => (0, tenant_context_middleware_1.resolveTenantContext)(req, res, () => REMINDER_PROCESS_ADMIN_GUARD(req, res, async () => {
        try {
            const tenantId = req.user.tenantId;
            const tick = await calendar_reminder_scheduler_1.CalendarReminderScheduler.runScheduledTick(tenantId);
            return res.json({
                success: true,
                data: {
                    ...tick.events,
                    todoReminders: tick.todos,
                    health: calendar_reminder_scheduler_1.CalendarReminderScheduler.getHealthState(),
                },
            });
        }
        catch (error) {
            console.error("Error processing due reminders:", error?.message || error);
            return res.status(500).json({ error: error.message || "Failed to process due reminders" });
        }
    })));
});
// Pre-auth OAuth browser redirect callbacks for External Calendar Sync (authenticated via signed JWT state + tenant entitlement verified inside handler)
for (const oauthProvider of ["google", "outlook"]) {
    const path = oauthProvider === "google" ? "/google-sync/callback" : "/outlook-sync/callback";
    exports.calendarRouter.get(path, async (req, res) => {
        try {
            const errorParam = typeof req.query.error === "string" ? req.query.error.trim() : "";
            if (errorParam) {
                return res.status(400).json({
                    success: false,
                    code: "OAUTH_PROVIDER_DENIED",
                    provider: oauthProvider,
                    error: typeof req.query.error_description === "string" && req.query.error_description.trim()
                        ? req.query.error_description.trim()
                        : errorParam,
                });
            }
            const code = typeof req.query.code === "string" ? req.query.code.trim() : "";
            const state = typeof req.query.state === "string" ? req.query.state.trim() : "";
            const result = await external_calendar_sync_service_1.ExternalCalendarSyncService.handleOAuthCallback({
                provider: oauthProvider,
                code,
                state,
                verifyEntitlement: true,
            });
            const accept = String(req.headers.accept || "").toLowerCase();
            const wantsRedirect = req.query.mode === "redirect" ||
                (accept.includes("text/html") && !accept.includes("application/json"));
            if (wantsRedirect) {
                const safePath = (0, external_calendar_sync_service_1.sanitizeSafeReturnPath)(result.returnPath);
                const redirectUrl = new URL(safePath, "https://internal.masterhrms.local");
                redirectUrl.searchParams.set("calendarConnected", oauthProvider);
                if (result.accountEmail) {
                    redirectUrl.searchParams.set("email", result.accountEmail);
                }
                return res.redirect(`${redirectUrl.pathname}${redirectUrl.search}`);
            }
            return res.json({ success: true, data: result });
        }
        catch (error) {
            return handleExternalCalendarSyncError(res, error, `Failed to complete ${oauthProvider} calendar OAuth callback`);
        }
    });
}
exports.calendarRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
// System default categories
exports.SYSTEM_CATEGORIES = [
    { id: "meeting", name: "Meetings", color: "#3b82f6", badgeClass: "bg-blue-500/15 text-blue-700 border-blue-500/30", isSystem: true },
    { id: "training", name: "Training", color: "#8b5cf6", badgeClass: "bg-purple-500/15 text-purple-700 border-purple-500/30", isSystem: true },
    { id: "leave", name: "Leave & Time Off", color: "#f59e0b", badgeClass: "bg-amber-500/15 text-amber-700 border-amber-500/30", isSystem: true },
    { id: "holiday", name: "Holidays", color: "#10b981", badgeClass: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30", isSystem: true },
    { id: "birthday", name: "Birthdays", color: "#f43f5e", badgeClass: "bg-rose-500/15 text-rose-700 border-rose-500/30", isSystem: true },
    { id: "anniversary", name: "Work Anniversaries", color: "#14b8a6", badgeClass: "bg-teal-500/15 text-teal-700 border-teal-500/30", isSystem: true },
    { id: "interview", name: "Candidate Interviews", color: "#06b6d4", badgeClass: "bg-cyan-500/15 text-cyan-700 border-cyan-500/30", isSystem: true },
    { id: "onboarding", name: "Candidate Onboarding", color: "#d946ef", badgeClass: "bg-fuchsia-500/15 text-fuchsia-700 border-fuchsia-500/30", isSystem: true },
    { id: "event", name: "General Events", color: "#6366f1", badgeClass: "bg-indigo-500/15 text-indigo-700 border-indigo-500/30", isSystem: true },
    { id: "todo", name: "Todo & Tasks", color: "#0ea5e9", badgeClass: "bg-sky-500/15 text-sky-700 border-sky-500/30", isSystem: true },
];
// Helper to get custom tenant categories from Setting
async function getTenantCustomCategories(tenantId) {
    try {
        const setting = await prisma_1.prisma.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "calendar",
                key: "categories",
            },
        });
        if (setting?.valueJson && Array.isArray(setting.valueJson)) {
            return setting.valueJson;
        }
    }
    catch (err) {
        console.warn(`[calendar.routes] Failed to load tenant custom categories:`, err.message);
    }
    return [];
}
// Helper to save custom tenant categories
async function saveTenantCustomCategories(tenantId, categories, updatedBy) {
    const existing = await prisma_1.prisma.setting.findFirst({
        where: {
            scope: "TENANT",
            scopeId: tenantId,
            group: "calendar",
            key: "categories",
        },
    });
    if (existing) {
        return await prisma_1.prisma.setting.update({
            where: { id: existing.id },
            data: {
                valueJson: categories,
                updatedBy: updatedBy || null,
                updatedAt: new Date(),
            },
        });
    }
    else {
        return await prisma_1.prisma.setting.create({
            data: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "calendar",
                key: "categories",
                valueJson: categories,
                valueType: "JSON",
                isSecret: false,
                updatedBy: updatedBy || null,
            },
        });
    }
}
// ==========================================
// CATEGORY MANAGEMENT ENDPOINTS (Phase 3)
// ==========================================
// GET /api/calendar/categories - List available categories (system + custom tenant)
exports.calendarRouter.get("/categories", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const custom = await getTenantCustomCategories(tenantId);
        const all = [...exports.SYSTEM_CATEGORIES, ...custom];
        return res.json({ success: true, data: all });
    }
    catch (error) {
        console.error("Error fetching categories:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch categories" });
    }
});
// POST /api/calendar/categories - Create custom category (Admin / HR Admin / Event Manager only)
exports.calendarRouter.post("/categories", (0, calendar_auth_1.requireCalendarAdmin)({
    permissions: CALENDAR_ADMIN_PERMISSIONS,
    allowHrAdmin: true,
    deniedMessage: "Access Denied: Calendar or Event management permission is required to create categories.",
}), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { name, color, description } = req.body;
        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({ error: "Category name is required" });
        }
        if (color !== undefined && (typeof color !== "string" || !/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color.trim()))) {
            return res.status(400).json({ error: "Category color must be a valid hex code (e.g., #6366f1).", code: "INVALID_COLOR" });
        }
        const trimmedName = name.trim();
        const custom = await getTenantCustomCategories(tenantId);
        // Prevent duplicates against system or custom categories
        const existsInSystem = exports.SYSTEM_CATEGORIES.some(c => c.name.toLowerCase() === trimmedName.toLowerCase());
        const existsInCustom = custom.some(c => c.name.toLowerCase() === trimmedName.toLowerCase());
        if (existsInSystem || existsInCustom) {
            return res.status(400).json({ error: `A category named '${trimmedName}' already exists.` });
        }
        const id = `custom-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
        const newCategory = {
            id,
            name: trimmedName,
            color: typeof color === "string" ? color.trim() : "#6366f1",
            description: typeof description === "string" ? description.trim() : "",
            badgeClass: "bg-primary/15 text-primary border-primary/30",
            isSystem: false,
            createdById: userId,
            createdAt: new Date().toISOString(),
        };
        custom.push(newCategory);
        await saveTenantCustomCategories(tenantId, custom, userId);
        return res.status(201).json({ success: true, data: newCategory });
    }
    catch (error) {
        console.error("Error creating category:", error);
        return res.status(500).json({ error: error.message || "Failed to create category" });
    }
});
// PUT /api/calendar/categories/:id - Update custom category (Admin / HR Admin / Event Manager only)
exports.calendarRouter.put("/categories/:id", (0, calendar_auth_1.requireCalendarAdmin)({
    permissions: CALENDAR_ADMIN_PERMISSIONS,
    allowHrAdmin: true,
    deniedMessage: "Access Denied: Calendar or Event management permission is required to update categories.",
}), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { id } = req.params;
        const { name, color, description } = req.body;
        if (exports.SYSTEM_CATEGORIES.some(c => c.id === id)) {
            return res.status(403).json({ error: "System default categories cannot be modified." });
        }
        const custom = await getTenantCustomCategories(tenantId);
        const index = custom.findIndex(c => c.id === id);
        if (index === -1) {
            return res.status(404).json({ error: "Category not found." });
        }
        if (color !== undefined && (typeof color !== "string" || !/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color.trim()))) {
            return res.status(400).json({ error: "Category color must be a valid hex code (e.g., #6366f1).", code: "INVALID_COLOR" });
        }
        if (name !== undefined && (typeof name !== "string" || !name.trim())) {
            return res.status(400).json({ error: "Category name must be a non-empty string." });
        }
        if (typeof name === "string") {
            const trimmedName = name.trim();
            const duplicate = exports.SYSTEM_CATEGORIES.some(c => c.name.toLowerCase() === trimmedName.toLowerCase()) ||
                custom.some(c => c.id !== id && c.name.toLowerCase() === trimmedName.toLowerCase());
            if (duplicate) {
                return res.status(400).json({ error: `Category name '${trimmedName}' is already taken.` });
            }
            custom[index].name = trimmedName;
        }
        if (typeof color === "string")
            custom[index].color = color.trim();
        if (typeof description === "string")
            custom[index].description = description.trim();
        custom[index].updatedAt = new Date().toISOString();
        await saveTenantCustomCategories(tenantId, custom, userId);
        return res.json({ success: true, data: custom[index] });
    }
    catch (error) {
        console.error("Error updating category:", error);
        return res.status(500).json({ error: error.message || "Failed to update category" });
    }
});
// DELETE /api/calendar/categories/:id - Delete custom category (Admin / HR Admin / Event Manager only)
exports.calendarRouter.delete("/categories/:id", (0, calendar_auth_1.requireCalendarAdmin)({
    permissions: CALENDAR_ADMIN_PERMISSIONS,
    allowHrAdmin: true,
    deniedMessage: "Access Denied: Calendar or Event management permission is required to delete categories.",
}), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { id } = req.params;
        if (exports.SYSTEM_CATEGORIES.some(c => c.id === id)) {
            return res.status(403).json({ error: "System default categories cannot be deleted." });
        }
        const custom = await getTenantCustomCategories(tenantId);
        const filtered = custom.filter(c => c.id !== id);
        if (filtered.length === custom.length) {
            return res.status(404).json({ error: "Category not found." });
        }
        await saveTenantCustomCategories(tenantId, filtered, userId);
        return res.json({ success: true, message: "Category deleted successfully" });
    }
    catch (error) {
        console.error("Error deleting category:", error);
        return res.status(500).json({ error: error.message || "Failed to delete category" });
    }
});
// ==========================================
// ELIGIBLE RECIPIENTS ENDPOINT (Phase 1 & 4)
// ==========================================
// GET /api/calendar/eligible-recipients - Searchable organization members for event sharing
exports.calendarRouter.get("/eligible-recipients", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const currentUserId = req.user.userId || req.user.id;
        const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
        const users = await prisma_1.prisma.user.findMany({
            where: {
                id: { not: currentUserId },
                profile: {
                    tenantId,
                },
                ...(query ? {
                    OR: [
                        { email: { contains: query, mode: "insensitive" } },
                        { profile: { fullName: { contains: query, mode: "insensitive" } } },
                        {
                            employees: {
                                some: {
                                    tenantId,
                                    status: "active",
                                    OR: [
                                        { firstName: { contains: query, mode: "insensitive" } },
                                        { lastName: { contains: query, mode: "insensitive" } },
                                        { email: { contains: query, mode: "insensitive" } },
                                    ],
                                },
                            },
                        },
                    ],
                } : {}),
            },
            select: {
                id: true,
                email: true,
                profile: {
                    select: {
                        fullName: true,
                        avatarUrl: true,
                    },
                },
                employees: {
                    where: { tenantId, status: "active" },
                    select: {
                        firstName: true,
                        lastName: true,
                        position: true,
                        department: {
                            select: { name: true },
                        },
                    },
                    take: 1,
                },
            },
            take: 50,
            orderBy: { createdAt: "asc" },
        });
        const emailsMissingEmp = users.filter(u => u.employees.length === 0).map(u => u.email);
        let extraEmployees = {};
        if (emailsMissingEmp.length > 0) {
            const emps = await prisma_1.prisma.employee.findMany({
                where: {
                    tenantId,
                    status: "active",
                    OR: emailsMissingEmp.map((emailStr) => ({
                        email: { equals: emailStr, mode: "insensitive" },
                    })),
                },
                select: {
                    email: true,
                    firstName: true,
                    lastName: true,
                    position: true,
                    department: { select: { name: true } },
                },
                take: (0, pagination_1.resolveSafeTake)(req),
                skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
            });
            for (const e of emps) {
                extraEmployees[e.email.toLowerCase()] = {
                    name: `${e.firstName} ${e.lastName}`.trim(),
                    department: e.department?.name,
                    position: e.position || undefined,
                };
            }
        }
        const members = users.map(u => {
            const emp = u.employees?.[0];
            const fallbackEmp = extraEmployees[u.email.toLowerCase()];
            const name = u.profile?.fullName || (emp ? `${emp.firstName} ${emp.lastName}`.trim() : fallbackEmp?.name || u.email.split("@")[0]);
            const department = emp?.department?.name || fallbackEmp?.department || emp?.position || fallbackEmp?.position || undefined;
            return {
                id: u.id,
                name,
                email: u.email,
                department,
                avatarUrl: u.profile?.avatarUrl || undefined,
            };
        });
        return res.json({ success: true, data: members });
    }
    catch (error) {
        console.error("Error fetching eligible recipients:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch eligible recipients" });
    }
});
// ==========================================
// EVENT CRUD & MULTI-MEMBER SHARING (Phase 4 & 5)
// ==========================================
// GET /api/calendar/events - List events (personal + shared/team/organization + search + recurring)
exports.calendarRouter.get("/events", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { startDate, endDate, category, visibility, status, search, organizerId, attendeeId, roomId } = req.query;
        // Wave 1: Validate date window upfront + resolve actor, tenant timezone & caller employee in parallel (M-P1-25)
        let windowStart;
        let windowEnd;
        try {
            const validated = (0, calendar_feed_helpers_1.validateCalendarDateWindow)(startDate, endDate);
            windowStart = validated.windowStart;
            windowEnd = validated.windowEnd;
        }
        catch (valErr) {
            if (valErr instanceof calendar_feed_helpers_1.CalendarFeedValidationError) {
                return res.status(valErr.statusCode).json({ error: valErr.message, code: valErr.code });
            }
            throw valErr;
        }
        const [actor, tenantTimezone, actorEmployee] = await Promise.all([
            (0, calendar_auth_1.resolveCalendarActor)(req),
            (0, calendar_feed_helpers_1.resolveTenantTimezone)(prisma_1.prisma, tenantId),
            prisma_1.prisma.employee.findFirst({
                where: { tenantId, userId },
                select: { id: true, departmentId: true, managerId: true, branchId: true },
            }),
        ]);
        if (actor.isExplicitlyDenied("hrm.events.view")) {
            return res.status(403).json({
                error: "Forbidden: Viewing calendar events is explicitly denied for your account.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const hasOrgTeamBroadAccess = actor.isAdminOrHrAdmin ||
            actor.hasAnyPermission(["hrm.events.manage_all", "hrm.events.view_calendar", "hrm.events.manage"]);
        // Skip team hierarchy traversal when caller already has broad org/team visibility
        const { teamUserIds } = hasOrgTeamBroadAccess
            ? { teamUserIds: new Set([userId]) }
            : await (0, calendar_auth_1.resolveTeamMemberUserIds)(tenantId, userId, actor.roles);
        const visibilityOrFilters = [
            { userId },
            { visibility: "organization" },
            { category: { in: ["organization", "company", "all-hands", "holiday"] } },
            { shares: { some: { recipientId: userId } } },
            { description: { contains: `[SharedWith:${userId}]` } },
        ];
        if (hasOrgTeamBroadAccess) {
            visibilityOrFilters.push({ visibility: { not: "private" } });
        }
        else if (teamUserIds.size > 0) {
            visibilityOrFilters.push({
                AND: [{ visibility: "team" }, { userId: { in: Array.from(teamUserIds) } }],
            });
        }
        const whereClause = {
            tenantId,
            OR: visibilityOrFilters,
        };
        if (category && category !== "all") {
            whereClause.category = String(category);
        }
        if (visibility && typeof visibility === "string" && ["private", "team", "organization"].includes(visibility)) {
            whereClause.visibility = visibility;
        }
        if (status && status !== "all") {
            whereClause.status = String(status);
        }
        if (organizerId) {
            whereClause.userId = String(organizerId);
        }
        if (attendeeId) {
            whereClause.shares = { some: { recipientId: String(attendeeId) } };
        }
        if (roomId) {
            whereClause.roomId = String(roomId);
        }
        // Advanced search across title, description, and location
        if (search && typeof search === "string" && search.trim()) {
            const q = search.trim();
            whereClause.AND = [
                ...(whereClause.AND || []),
                {
                    OR: [
                        { title: { contains: q, mode: "insensitive" } },
                        { description: { contains: q, mode: "insensitive" } },
                        { location: { contains: q, mode: "insensitive" } },
                    ],
                },
            ];
        }
        const baseWhereWithoutWindow = { ...whereClause };
        if (windowStart && windowEnd) {
            // Proper calendar overlap: event starts on or before windowEnd and ends on or after windowStart
            whereClause.startDate = { lte: windowEnd };
            whereClause.endDate = { gte: windowStart };
        }
        else if (windowStart) {
            whereClause.endDate = { gte: windowStart };
        }
        else if (windowEnd) {
            whereClause.startDate = { lte: windowEnd };
        }
        const eventInclude = {
            user: {
                select: {
                    id: true,
                    email: true,
                    profile: {
                        select: {
                            fullName: true,
                            avatarUrl: true,
                        },
                    },
                },
            },
            room: {
                select: { id: true, name: true, location: true, capacity: true },
            },
            shares: true,
            reminders: true,
        };
        const categoryLower = category ? String(category).trim().toLowerCase() : "all";
        const isHRUser = actor.isAdminOrHrAdmin ||
            actor.hasAnyPermission(["hrm.events.manage_all", "hrm.events.view_calendar", "hrm.calendar.manage"]);
        const shouldProjectTodos = !category || categoryLower === "all" || categoryLower === "todo" || categoryLower === "task" || categoryLower === "todos";
        const shouldProjectLeaves = !category || categoryLower === "all" || categoryLower === "leave";
        const shouldProjectHolidays = Boolean(tenantId) &&
            (!category || categoryLower === "all" || categoryLower === "holiday" || categoryLower === "holidays");
        // Wave 2: Execute calendar events, prior recurring masters, todos, leaves & holidays ALL in parallel!
        const [inWindowEvents, priorMastersRaw, projectedTodos, projectedLeaves, projectedHolidays] = await Promise.all([
            prisma_1.prisma.calendarEvent.findMany({
                where: whereClause,
                include: eventInclude,
                orderBy: { startDate: "asc" },
                take: windowStart || windowEnd ? 1000 : 500,
            }),
            windowStart && windowEnd
                ? prisma_1.prisma.calendarEvent.findMany({
                    where: {
                        ...baseWhereWithoutWindow,
                        recurringSeriesId: null,
                        recurrenceRule: { not: null },
                        status: status && status !== "all" ? String(status) : { not: "cancelled" },
                        startDate: { lte: windowEnd },
                        AND: [
                            ...(baseWhereWithoutWindow.AND || []),
                            {
                                OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: windowStart } }],
                            },
                        ],
                    },
                    include: eventInclude,
                    orderBy: { startDate: "asc" },
                    take: 250,
                })
                : Promise.resolve([]),
            shouldProjectTodos
                ? (() => {
                    const currentEmpId = actorEmployee?.id;
                    const todoWhere = { tenantId };
                    if (windowStart && windowEnd) {
                        todoWhere.OR = [
                            { dueDate: { gte: windowStart, lte: windowEnd } },
                            { dueDate: null },
                        ];
                    }
                    const participantFilters = [
                        { userId },
                        { description: { contains: `[Assignee:${userId}]` } },
                        { description: { contains: `"id":"${userId}"` } },
                    ];
                    if (currentEmpId) {
                        participantFilters.push({ description: { contains: `[Assignee:${currentEmpId}]` } }, { description: { contains: `"id":"${currentEmpId}"` } });
                    }
                    todoWhere.AND = [{ OR: participantFilters }];
                    return prisma_1.prisma.workspaceTodo
                        .findMany({
                        where: todoWhere,
                        select: {
                            id: true,
                            tenantId: true,
                            userId: true,
                            title: true,
                            description: true,
                            completed: true,
                            priority: true,
                            dueDate: true,
                            createdAt: true,
                            updatedAt: true,
                            user: {
                                select: {
                                    id: true,
                                    email: true,
                                    profile: { select: { fullName: true, avatarUrl: true } },
                                },
                            },
                        },
                        take: 200,
                    })
                        .catch((todoErr) => {
                        console.warn("Failed to project todos in /api/calendar/events:", todoErr);
                        return [];
                    });
                })()
                : Promise.resolve([]),
            shouldProjectLeaves
                ? (() => {
                    const leaveWhere = { tenantId, status: "approved" };
                    if (windowStart && windowEnd) {
                        leaveWhere.startDate = { lte: windowEnd };
                        leaveWhere.endDate = { gte: windowStart };
                    }
                    if (!isHRUser) {
                        if (actorEmployee) {
                            leaveWhere.OR = [
                                { employeeId: actorEmployee.id },
                                ...(actorEmployee.departmentId ? [{ employee: { departmentId: actorEmployee.departmentId } }] : []),
                            ];
                        }
                        else {
                            leaveWhere.employee = { userId };
                        }
                    }
                    return prisma_1.prisma.leaveRequest
                        .findMany({
                        where: leaveWhere,
                        select: {
                            id: true,
                            tenantId: true,
                            employeeId: true,
                            startDate: true,
                            endDate: true,
                            days: true,
                            reason: true,
                            createdAt: true,
                            updatedAt: true,
                            employee: {
                                select: {
                                    id: true,
                                    firstName: true,
                                    lastName: true,
                                    employeeCode: true,
                                    userId: true,
                                    department: { select: { name: true } },
                                },
                            },
                            leaveType: { select: { id: true, name: true, color: true, isPaid: true } },
                        },
                        orderBy: { startDate: "asc" },
                        take: 300,
                    })
                        .catch((leaveErr) => {
                        console.warn("Failed to project leaves in /api/calendar/events:", leaveErr);
                        return [];
                    });
                })()
                : Promise.resolve([]),
            shouldProjectHolidays
                ? (() => {
                    const holidayWhere = { tenantId, status: "active" };
                    if (windowStart || windowEnd) {
                        holidayWhere.date = {};
                        if (windowStart) {
                            holidayWhere.date.gte = new Date(Date.UTC(windowStart.getUTCFullYear(), windowStart.getUTCMonth(), windowStart.getUTCDate() - 1));
                        }
                        if (windowEnd) {
                            holidayWhere.date.lte = new Date(Date.UTC(windowEnd.getUTCFullYear(), windowEnd.getUTCMonth(), windowEnd.getUTCDate() + 1));
                        }
                    }
                    return prisma_1.prisma.holiday
                        .findMany({
                        where: holidayWhere,
                        select: {
                            id: true,
                            tenantId: true,
                            name: true,
                            date: true,
                            type: true,
                            description: true,
                            branchIds: true,
                            createdAt: true,
                            updatedAt: true,
                        },
                        orderBy: { date: "asc" },
                        take: 200,
                    })
                        .catch((holidayErr) => {
                        console.warn("Failed to project holidays in /api/calendar/events:", holidayErr);
                        return [];
                    });
                })()
                : Promise.resolve([]),
        ]);
        const events = [...inWindowEvents];
        const seenEventIds = new Set(events.map((e) => e.id));
        if (windowStart && windowEnd) {
            for (const m of priorMastersRaw || []) {
                if (!m?.id || seenEventIds.has(m.id))
                    continue;
                if (!m.recurrenceRule || m.recurringSeriesId)
                    continue;
                if (m.recurrenceUntil && new Date(m.recurrenceUntil).getTime() < windowStart.getTime())
                    continue;
                if (new Date(m.startDate).getTime() > windowEnd.getTime())
                    continue;
                seenEventIds.add(m.id);
                events.push(m);
            }
        }
        const accessible = events.filter((ev) => {
            const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(ev.description);
            return (0, calendar_auth_1.canUserAccessCalendarEvent)({
                event: ev,
                metaShares: meta.shares,
                actor,
                teamMemberUserIds: teamUserIds,
            });
        });
        // Fetch recurring series exceptions before recipient enrichment so exception shares also get display metadata
        const recurringSeries = windowStart && windowEnd
            ? accessible.filter((e) => e.recurrenceRule && !e.recurringSeriesId)
            : [];
        const seriesIds = recurringSeries.map((s) => s.id);
        const exceptions = windowStart && windowEnd && seriesIds.length > 0
            // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for calendarEvent in GET /events is bounded by parent ID set
            ? await prisma_1.prisma.calendarEvent.findMany({
                where: {
                    tenantId,
                    recurringSeriesId: { in: seriesIds },
                },
                include: {
                    user: eventInclude.user,
                    room: eventInclude.room,
                    shares: true,
                    reminders: true,
                },
            })
            : [];
        // Stage B1-D: Single batched tenant-scoped recipient lookup across all events + exceptions (0 N+1 queries)
        const allRecipientIds = [];
        for (const ev of [...accessible, ...exceptions]) {
            const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(ev.description);
            for (const s of ev.shares || []) {
                if (s?.recipientId)
                    allRecipientIds.push(s.recipientId);
            }
            for (const s of meta.shares || []) {
                if (s?.recipientId)
                    allRecipientIds.push(s.recipientId);
            }
        }
        const recipientProfileMap = allRecipientIds.length > 0
            ? await (0, calendar_feed_helpers_1.batchLoadTenantRecipientProfiles)(prisma_1.prisma, tenantId, allRecipientIds)
            : new Map();
        const normalizeRawEventToDto = (ev) => {
            const isOwner = ev.userId === userId;
            const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(ev.description);
            const rawShares = ev.shares && ev.shares.length > 0
                ? ev.shares.map((s) => ({
                    id: s.id,
                    eventId: s.eventId,
                    recipientId: s.recipientId,
                    permission: s.permission,
                    rsvpStatus: (s.rsvpStatus || "pending"),
                    sharedBy: s.sharedBy,
                    respondedAt: s.respondedAt ? new Date(s.respondedAt).toISOString() : null,
                    createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : null,
                }))
                : meta.shares.map((s) => ({
                    recipientId: s.recipientId,
                    permission: s.permission,
                    rsvpStatus: (s.rsvpStatus || "pending"),
                    sharedBy: s.sharedBy,
                    respondedAt: s.respondedAt || null,
                    createdAt: s.createdAt || null,
                }));
            const shares = (0, calendar_feed_helpers_1.attachRecipientProfilesToShares)(rawShares, recipientProfileMap);
            const reminders = ev.reminders && ev.reminders.length > 0
                ? ev.reminders.map((r) => ({
                    id: r.id,
                    minutesBefore: r.minutesBefore,
                    channel: r.channel,
                    status: r.status,
                    dispatchedAt: r.dispatchedAt ? new Date(r.dispatchedAt).toISOString() : null,
                    customScheduledAt: r.customScheduledAt ? new Date(r.customScheduledAt).toISOString() : null,
                    customLabel: r.customLabel || null,
                }))
                : meta.reminders;
            const userShare = shares.find((s) => s.recipientId === userId);
            const effectiveTz = (0, calendar_timezone_1.resolveEffectiveTimezone)(ev.timezone, tenantTimezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
            return {
                id: ev.id,
                masterEventId: ev.recurringSeriesId || ev.id,
                tenantId: ev.tenantId,
                userId: ev.userId,
                title: ev.title,
                description: meta.cleanDescription,
                startDate: new Date(ev.startDate).toISOString(),
                endDate: new Date(ev.endDate).toISOString(),
                allDay: Boolean(ev.allDay),
                category: ev.category,
                location: ev.location || "",
                meetingLink: ev.meetingLink || null,
                status: ev.status || "confirmed",
                visibility: ev.visibility || "team",
                timezone: effectiveTz,
                tenantTimezone,
                recurrenceRule: ev.recurrenceRule || null,
                recurringSeriesId: ev.recurringSeriesId || null,
                originalStartTime: ev.originalStartTime ? new Date(ev.originalStartTime).toISOString() : null,
                isRecurringInstance: Boolean(ev.recurringSeriesId),
                roomId: ev.roomId || null,
                room: ev.room || null,
                sourceModule: ev.sourceModule || null,
                sourceId: ev.sourceId || null,
                sourceDomain: ev.sourceModule === "project_deadline" || ev.sourceModule === "project_task" || ev.sourceModule === "project_milestone" || ev.sourceModule === "project_sprint"
                    ? "projects"
                    : ev.sourceModule === "crm_deal"
                        ? "crm"
                        : ev.sourceModule === "helpdesk_ticket"
                            ? "helpdesk"
                            : ev.sourceModule === "hrms_leave"
                                ? "leave"
                                : "calendar",
                linkTo: ev.sourceUrl || undefined,
                cancelledAt: ev.cancelledAt ? new Date(ev.cancelledAt).toISOString() : null,
                cancelledById: ev.cancelledById || null,
                createdAt: ev.createdAt ? new Date(ev.createdAt).toISOString() : new Date().toISOString(),
                updatedAt: ev.updatedAt ? new Date(ev.updatedAt).toISOString() : new Date().toISOString(),
                shares,
                reminders,
                isShared: !isOwner,
                userPermission: (isOwner ? "owner" : userShare?.permission || "view"),
                userRsvp: (isOwner ? "accepted" : userShare?.rsvpStatus || "pending"),
                organizerName: ev.user?.profile?.fullName || ev.user?.email || "Organizer",
                organizerEmail: ev.user?.email || null,
                organizerAvatarUrl: ev.user?.profile?.avatarUrl || null,
            };
        };
        const formatted = accessible.map(normalizeRawEventToDto);
        const formattedById = new Map(formatted.map((f) => [f.id, f]));
        // Stage B1-E: Expand recurring series within window while preserving organizer/shares/RSVP metadata
        if (windowStart && windowEnd && recurringSeries.length > 0) {
            for (const series of recurringSeries) {
                const seriesExceptions = exceptions.filter((ex) => ex.recurringSeriesId === series.id);
                const expanded = calendar_recurrence_service_1.CalendarRecurrenceService.expandSeries({
                    ...series,
                    timezone: (0, calendar_timezone_1.resolveEffectiveTimezone)(series.timezone, tenantTimezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE),
                }, windowStart, windowEnd, seriesExceptions);
                const baseFormatted = formattedById.get(series.id) || normalizeRawEventToDto(series);
                const rootIndex = formatted.findIndex((f) => f.id === series.id);
                if (rootIndex !== -1) {
                    formatted.splice(rootIndex, 1);
                }
                const matchedExMap = new Map(seriesExceptions.map((ex) => [ex.id, ex]));
                for (const occ of expanded) {
                    const existingOccIdx = formatted.findIndex((f) => f.id === occ.id);
                    const rawOccFormatted = existingOccIdx !== -1 ? formatted.splice(existingOccIdx, 1)[0] : undefined;
                    const excEntity = matchedExMap.get(occ.id);
                    const excFormatted = excEntity ? normalizeRawEventToDto(excEntity) : undefined;
                    const baseItem = rawOccFormatted || excFormatted || baseFormatted;
                    const enrichedOccShares = occ.shares && occ.shares.length > 0
                        ? (0, calendar_feed_helpers_1.attachRecipientProfilesToShares)(occ.shares, recipientProfileMap)
                        : baseItem.shares || [];
                    formatted.push({
                        ...baseItem,
                        id: occ.id,
                        masterEventId: series.id,
                        title: occ.title,
                        description: occ.description !== undefined
                            ? occ.description
                            : baseItem.description ?? "",
                        startDate: occ.startDate,
                        endDate: occ.endDate,
                        allDay: occ.allDay,
                        location: occ.location !== undefined ? occ.location : baseItem.location,
                        meetingLink: occ.meetingLink !== undefined ? occ.meetingLink : baseItem.meetingLink,
                        timezone: (0, calendar_timezone_1.resolveEffectiveTimezone)(occ.timezone, baseItem.timezone || tenantTimezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE),
                        tenantTimezone,
                        status: occ.status,
                        shares: enrichedOccShares,
                        reminders: occ.reminders && occ.reminders.length > 0 ? occ.reminders : baseItem.reminders || [],
                        originalStartTime: occ.originalStartTime,
                        recurringSeriesId: occ.recurringSeriesId,
                        isRecurringInstance: true,
                    });
                }
            }
        }
        // Project pre-fetched Todos & Tasks into Calendar (strictly personal / explicitly assigned)
        if (shouldProjectTodos && projectedTodos.length > 0) {
            try {
                const currentEmpId = actorEmployee?.id;
                for (const t of projectedTodos) {
                    const meta = (0, todos_routes_1.parseTodoMeta)(t.description);
                    if (meta.isTrash) {
                        continue;
                    }
                    const isCreator = t.userId === userId;
                    const isPrimaryAssignee = meta.assignee?.id === userId ||
                        (currentEmpId && meta.assignee?.id === currentEmpId);
                    const isMultiAssignee = Array.isArray(meta.assignees) && meta.assignees.some((a) => a.id === userId || (currentEmpId && a.id === currentEmpId));
                    if (!isCreator && !isPrimaryAssignee && !isMultiAssignee) {
                        continue;
                    }
                    let taskStartDate = null;
                    let taskEndDate = null;
                    if (meta.startDate) {
                        const parsedStart = new Date(meta.startDate);
                        if (!isNaN(parsedStart.getTime())) {
                            taskStartDate = parsedStart;
                        }
                    }
                    if (t.dueDate) {
                        const parsedDue = new Date(t.dueDate);
                        if (!isNaN(parsedDue.getTime())) {
                            taskEndDate = parsedDue;
                        }
                    }
                    if (!taskStartDate && !taskEndDate) {
                        continue;
                    }
                    if (!taskStartDate && taskEndDate) {
                        taskStartDate = taskEndDate;
                    }
                    if (taskStartDate && !taskEndDate) {
                        taskEndDate = taskStartDate;
                    }
                    if (taskStartDate.getTime() > taskEndDate.getTime()) {
                        continue;
                    }
                    if (windowStart && taskEndDate.getTime() < windowStart.getTime()) {
                        continue;
                    }
                    if (windowEnd && taskStartDate.getTime() > windowEnd.getTime()) {
                        continue;
                    }
                    const assigneeName = meta.assignee?.name || undefined;
                    const status = t.completed ? "completed" : "pending";
                    const isHrPortalUser = actor.isAdminOrHrAdmin ||
                        actor.roles.includes("hr") ||
                        actor.roles.includes("hr_manager");
                    const linkTo = isHrPortalUser ? `/hr/todo?taskId=${t.id}` : `/me/todo?taskId=${t.id}`;
                    formatted.push({
                        id: `todo-${t.id}`,
                        tenantId: t.tenantId,
                        userId: t.userId,
                        title: `Task: ${t.title}`,
                        description: meta.cleanDescription || "",
                        startDate: taskStartDate.toISOString(),
                        endDate: taskEndDate.toISOString(),
                        allDay: true,
                        category: "todo",
                        color: "bg-sky-600 text-white",
                        location: "",
                        meetingLink: null,
                        status,
                        visibility: "team",
                        timezone: tenantTimezone,
                        tenantTimezone,
                        recurrenceRule: null,
                        recurringSeriesId: null,
                        originalStartTime: null,
                        roomId: null,
                        room: null,
                        cancelledAt: null,
                        cancelledById: null,
                        createdAt: t.createdAt.toISOString(),
                        updatedAt: t.updatedAt.toISOString(),
                        shares: [],
                        reminders: [],
                        isShared: t.userId !== userId,
                        userPermission: "view",
                        userRsvp: "accepted",
                        organizerName: t.user?.profile?.fullName || t.user?.email || "Assigner",
                        sourceDomain: "todo",
                        sourceId: t.id,
                        linkTo,
                        priority: t.priority,
                        progress: meta.progress || (t.completed ? 100 : 0),
                        completed: t.completed,
                        employeeName: assigneeName,
                    });
                }
            }
            catch (todoErr) {
                console.warn("Failed to project todos in /api/calendar/events:", todoErr);
            }
        }
        // Stage B1-B: Project pre-fetched Approved Leaves into Calendar with canonical hrms_leave deduplication
        if (shouldProjectLeaves && projectedLeaves.length > 0) {
            try {
                const isHR = isHRUser;
                const currentEmp = actorEmployee;
                const leaves = projectedLeaves;
                const projectedLeaveIds = new Set(leaves.map((l) => l.id));
                for (let i = formatted.length - 1; i >= 0; i--) {
                    const item = formatted[i];
                    if (item?.sourceModule === "hrms_leave" &&
                        item?.sourceId &&
                        projectedLeaveIds.has(String(item.sourceId))) {
                        formatted.splice(i, 1);
                    }
                }
                for (const l of leaves) {
                    const empName = `${l.employee.firstName} ${l.employee.lastName}`.trim();
                    const leaveTypeName = l.leaveType?.name || "Leave";
                    const isOwn = currentEmp ? l.employeeId === currentEmp.id : l.employee.userId === userId;
                    const lStart = new Date(l.startDate);
                    const lEnd = new Date(l.endDate);
                    lEnd.setUTCHours(23, 59, 59, 999);
                    formatted.push({
                        id: `leave-${l.id}`,
                        masterEventId: null,
                        tenantId: l.tenantId,
                        userId: l.employee.userId || userId,
                        title: isHR ? `${empName} - ${leaveTypeName}` : (isOwn ? `My Leave: ${leaveTypeName}` : `${empName} (On Leave)`),
                        description: isHR || isOwn ? (l.reason || `Approved ${leaveTypeName}`) : `On leave (${leaveTypeName})`,
                        startDate: lStart.toISOString(),
                        endDate: lEnd.toISOString(),
                        allDay: true,
                        category: "leave",
                        color: l.leaveType?.color || "#f59e0b",
                        location: "",
                        meetingLink: null,
                        status: "confirmed",
                        visibility: "team",
                        timezone: tenantTimezone,
                        tenantTimezone,
                        recurrenceRule: null,
                        recurringSeriesId: null,
                        originalStartTime: null,
                        roomId: null,
                        room: null,
                        cancelledAt: null,
                        cancelledById: null,
                        createdAt: l.createdAt.toISOString(),
                        updatedAt: l.updatedAt.toISOString(),
                        shares: [],
                        reminders: [],
                        isShared: !isOwn,
                        userPermission: isOwn ? "owner" : "view",
                        userRsvp: "accepted",
                        organizerName: empName,
                        sourceDomain: "leave",
                        sourceModule: "hrms_leave",
                        sourceId: l.id,
                        linkTo: isHR ? `/hr/leave/applications` : `/me/leave/applications`,
                        employeeName: empName,
                        leaveTypeName,
                        isPaid: l.leaveType?.isPaid ?? true,
                        days: Number(l.days),
                    });
                }
            }
            catch (leaveErr) {
                console.warn("Failed to project leaves in /api/calendar/events:", leaveErr);
            }
        }
        // Stage B1-C: Project pre-fetched active tenant Holidays honoring category, branchIds, and tenant timezone window
        if (shouldProjectHolidays && projectedHolidays.length > 0) {
            try {
                const winStartKey = windowStart ? (0, calendar_timezone_1.formatDateKeyInTimeZone)(windowStart, tenantTimezone) : null;
                const winEndKey = windowEnd ? (0, calendar_timezone_1.formatDateKeyInTimeZone)(windowEnd, tenantTimezone) : null;
                for (const h of projectedHolidays) {
                    if (!(0, calendar_feed_helpers_1.holidayAppliesToBranch)(h.branchIds, actorEmployee?.branchId, isHRUser)) {
                        continue;
                    }
                    const hDate = new Date(h.date);
                    const hKey = (0, calendar_timezone_1.formatDateKeyUtc)(hDate);
                    if (winStartKey && hKey < winStartKey)
                        continue;
                    if (winEndKey && hKey > winEndKey)
                        continue;
                    const hStart = new Date(Date.UTC(hDate.getUTCFullYear(), hDate.getUTCMonth(), hDate.getUTCDate(), 0, 0, 0, 0));
                    const hEnd = new Date(Date.UTC(hDate.getUTCFullYear(), hDate.getUTCMonth(), hDate.getUTCDate(), 23, 59, 59, 999));
                    formatted.push({
                        id: `holiday-${h.id}`,
                        masterEventId: null,
                        tenantId: h.tenantId,
                        title: h.name,
                        description: h.description || `${h.type || "Public Holiday"}`,
                        startDate: hStart.toISOString(),
                        endDate: hEnd.toISOString(),
                        allDay: true,
                        category: "holiday",
                        color: "#10b981",
                        location: h.type || "Company Holiday",
                        meetingLink: null,
                        status: "confirmed",
                        visibility: "organization",
                        timezone: tenantTimezone,
                        tenantTimezone,
                        recurrenceRule: null,
                        recurringSeriesId: null,
                        originalStartTime: null,
                        roomId: null,
                        room: null,
                        cancelledAt: null,
                        cancelledById: null,
                        createdAt: h.createdAt ? new Date(h.createdAt).toISOString() : hStart.toISOString(),
                        updatedAt: h.updatedAt ? new Date(h.updatedAt).toISOString() : hStart.toISOString(),
                        shares: [],
                        reminders: [],
                        isShared: false,
                        userPermission: "view",
                        userRsvp: "accepted",
                        organizerName: "Organization",
                        sourceDomain: "holiday",
                        sourceId: h.id,
                        linkTo: isHRUser ? "/hr/organization/holidays" : "/me/organization/holidays",
                    });
                }
            }
            catch (holidayErr) {
                console.warn("Failed to project holidays in /api/calendar/events:", holidayErr);
            }
        }
        formatted.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
        return res.json({ success: true, data: formatted });
    }
    catch (error) {
        console.error("Error fetching calendar events:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch calendar events" });
    }
});
// B2: GET /api/calendar/events/:id - Secure single-event lookup (normal, recurring master, virtual rec-* occurrence, synced module event)
exports.calendarRouter.get("/events/:id", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const rawId = String(req.params.id || "").trim();
        const actor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        if (actor.isExplicitlyDenied("hrm.events.view")) {
            return res.status(403).json({
                error: "Forbidden: Viewing calendar events is explicitly denied for your account.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const occParsed = parseOccurrenceReference(rawId);
        if (!occParsed.valid) {
            return res.status(400).json({
                error: "Invalid recurring occurrence identifier.",
                code: "INVALID_OCCURRENCE_ID",
            });
        }
        if (!occParsed.isVirtual && !/^[a-zA-Z0-9._:-]{3,128}$/.test(occParsed.masterId)) {
            return res.status(400).json({
                error: "Invalid event identifier format.",
                code: "INVALID_EVENT_ID",
            });
        }
        const eventSelectInclude = {
            user: {
                select: {
                    id: true,
                    email: true,
                    profile: {
                        select: {
                            fullName: true,
                            avatarUrl: true,
                        },
                    },
                },
            },
            room: {
                select: { id: true, name: true, location: true, capacity: true },
            },
            shares: true,
            reminders: true,
        };
        const [tenantTimezone, { teamUserIds }, masterEvent] = await Promise.all([
            (0, calendar_feed_helpers_1.resolveTenantTimezone)(prisma_1.prisma, tenantId),
            (0, calendar_auth_1.resolveTeamMemberUserIds)(tenantId, userId, actor.roles),
            prisma_1.prisma.calendarEvent.findFirst({
                where: { id: occParsed.masterId, tenantId },
                include: eventSelectInclude,
            }),
        ]);
        if (!masterEvent) {
            return res.status(404).json({ error: "Event not found", code: "EVENT_NOT_FOUND" });
        }
        const masterMeta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(masterEvent.description);
        const allowed = (0, calendar_auth_1.canUserAccessCalendarEvent)({
            event: masterEvent,
            metaShares: masterMeta.shares,
            actor,
            teamMemberUserIds: teamUserIds,
        });
        if (!allowed) {
            return res.status(403).json({
                error: "Access Denied: You do not have permission to view this calendar event.",
                code: "CALENDAR_ACCESS_DENIED",
            });
        }
        let targetEntity = masterEvent;
        let virtualOccurrence = null;
        if (occParsed.isVirtual && occParsed.derivedOccurrenceDate) {
            if (!masterEvent.recurrenceRule || !isOccurrenceInSeries(masterEvent, occParsed.derivedOccurrenceDate)) {
                return res.status(400).json({
                    error: "Occurrence does not belong to this recurring series.",
                    code: "INVALID_OCCURRENCE_REFERENCE",
                });
            }
            const exceptionRow = await prisma_1.prisma.calendarEvent.findFirst({
                where: {
                    tenantId,
                    recurringSeriesId: masterEvent.id,
                    originalStartTime: occParsed.derivedOccurrenceDate,
                },
                include: eventSelectInclude,
            });
            if (exceptionRow) {
                const excMeta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(exceptionRow.description);
                const excAllowed = (0, calendar_auth_1.canUserAccessCalendarEvent)({
                    event: exceptionRow,
                    metaShares: excMeta.shares,
                    actor,
                    teamMemberUserIds: teamUserIds,
                });
                if (!excAllowed) {
                    return res.status(403).json({
                        error: "Access Denied: You do not have permission to view this calendar occurrence.",
                        code: "CALENDAR_ACCESS_DENIED",
                    });
                }
                targetEntity = exceptionRow;
            }
            else {
                const durMs = Math.max(0, new Date(masterEvent.endDate).getTime() - new Date(masterEvent.startDate).getTime());
                virtualOccurrence = {
                    id: rawId,
                    startDate: occParsed.derivedOccurrenceDate,
                    endDate: new Date(occParsed.derivedOccurrenceDate.getTime() + durMs),
                    originalStartTime: occParsed.derivedOccurrenceDate,
                    recurringSeriesId: masterEvent.id,
                    isRecurringInstance: true,
                };
            }
        }
        const targetMeta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(targetEntity.description);
        const rawShares = targetEntity.shares && targetEntity.shares.length > 0
            ? targetEntity.shares.map((s) => ({
                id: s.id,
                eventId: s.eventId,
                recipientId: s.recipientId,
                permission: s.permission,
                rsvpStatus: (s.rsvpStatus || "pending"),
                sharedBy: s.sharedBy,
                respondedAt: s.respondedAt ? new Date(s.respondedAt).toISOString() : null,
                createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : null,
            }))
            : targetMeta.shares;
        const recipientProfileMap = await (0, calendar_feed_helpers_1.batchLoadTenantRecipientProfiles)(prisma_1.prisma, tenantId, rawShares.map((s) => s.recipientId));
        const enrichedShares = (0, calendar_feed_helpers_1.attachRecipientProfilesToShares)(rawShares, recipientProfileMap);
        const reminders = targetEntity.reminders && targetEntity.reminders.length > 0
            ? targetEntity.reminders.map((r) => ({
                id: r.id,
                minutesBefore: r.minutesBefore,
                channel: r.channel,
                status: r.status,
                dispatchedAt: r.dispatchedAt ? new Date(r.dispatchedAt).toISOString() : null,
                customScheduledAt: r.customScheduledAt ? new Date(r.customScheduledAt).toISOString() : null,
                customLabel: r.customLabel || null,
            }))
            : targetMeta.reminders;
        const isOwner = targetEntity.userId === userId;
        const userShare = enrichedShares.find((s) => s.recipientId === userId);
        const effectiveTz = (0, calendar_timezone_1.resolveEffectiveTimezone)(targetEntity.timezone, tenantTimezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
        const startDt = virtualOccurrence?.startDate || new Date(targetEntity.startDate);
        const endDt = virtualOccurrence?.endDate || new Date(targetEntity.endDate);
        return res.json({
            success: true,
            data: {
                id: virtualOccurrence?.id || targetEntity.id,
                masterEventId: targetEntity.recurringSeriesId || targetEntity.id,
                tenantId: targetEntity.tenantId,
                userId: targetEntity.userId,
                title: targetEntity.title,
                description: targetMeta.cleanDescription,
                startDate: startDt.toISOString(),
                endDate: endDt.toISOString(),
                allDay: Boolean(targetEntity.allDay),
                category: targetEntity.category,
                location: targetEntity.location || "",
                meetingLink: targetEntity.meetingLink || null,
                status: targetEntity.status || "confirmed",
                visibility: targetEntity.visibility || "team",
                timezone: effectiveTz,
                tenantTimezone,
                recurrenceRule: targetEntity.recurrenceRule || null,
                recurringSeriesId: virtualOccurrence?.recurringSeriesId || targetEntity.recurringSeriesId || null,
                originalStartTime: virtualOccurrence?.originalStartTime
                    ? virtualOccurrence.originalStartTime.toISOString()
                    : targetEntity.originalStartTime
                        ? new Date(targetEntity.originalStartTime).toISOString()
                        : null,
                isRecurringInstance: Boolean(virtualOccurrence || targetEntity.recurringSeriesId),
                roomId: targetEntity.roomId || null,
                room: targetEntity.room || null,
                sourceModule: targetEntity.sourceModule || null,
                sourceId: targetEntity.sourceId || null,
                sourceUrl: targetEntity.sourceUrl || null,
                cancelledAt: targetEntity.cancelledAt ? new Date(targetEntity.cancelledAt).toISOString() : null,
                cancelledById: targetEntity.cancelledById || null,
                createdAt: targetEntity.createdAt ? new Date(targetEntity.createdAt).toISOString() : new Date().toISOString(),
                updatedAt: targetEntity.updatedAt ? new Date(targetEntity.updatedAt).toISOString() : new Date().toISOString(),
                shares: enrichedShares,
                reminders,
                isShared: !isOwner,
                userPermission: isOwner ? "owner" : userShare?.permission || "view",
                userRsvp: isOwner ? "accepted" : userShare?.rsvpStatus || "pending",
                organizerName: targetEntity.user?.profile?.fullName || targetEntity.user?.email || "Organizer",
                organizerEmail: targetEntity.user?.email || null,
                organizerAvatarUrl: targetEntity.user?.profile?.avatarUrl || null,
            },
        });
    }
    catch (error) {
        console.error("Error fetching single calendar event:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch calendar event" });
    }
});
// POST /api/calendar/events - Create new event (multi-member sharing + configurable reminders + relational persistence)
exports.calendarRouter.post("/events", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const actor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        if (actor.isExplicitlyDenied("hrm.events.create")) {
            return res.status(403).json({
                error: "Forbidden: Creating calendar events is explicitly denied for your account.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const { title, description, startDate, endDate, allDay, category, location, meetingLink, status, visibility, timezone, sharedWith, reminders, recurrenceRule, recurrenceEndType, recurrenceCount, recurrenceUntil, roomId, ignoreConflicts, sourceModule, sourceId, sourceUrl, } = req.body;
        if (typeof title !== "string" || !title.trim()) {
            return res.status(400).json({ error: "Event title is required and must be a non-empty string", code: "INVALID_TITLE" });
        }
        if (!startDate) {
            return res.status(400).json({ error: "Start date is required" });
        }
        const eventStartDate = new Date(startDate);
        if (isNaN(eventStartDate.getTime())) {
            return res.status(400).json({ error: "Invalid start date format", code: "INVALID_DATE" });
        }
        // 0a. Authoritative date validation: event date cannot be before today in the application/tenant timezone
        const now = new Date();
        const todayDateStr = now.toISOString().split("T")[0];
        const eventDateStr = eventStartDate.toISOString().split("T")[0];
        const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const eventStartMs = eventStartDate.getTime();
        if (eventStartMs < startOfTodayMs && eventDateStr < todayDateStr) {
            return res.status(400).json({
                error: "Event date cannot be scheduled before today.",
                code: "EVENT_DATE_IN_PAST",
            });
        }
        // 0b. Start Time & End Time Validation (allDay events enforce endDate >= startDate; timed require endDate > startDate)
        if (endDate) {
            const eventEndDate = new Date(endDate);
            if (isNaN(eventEndDate.getTime())) {
                return res.status(400).json({ error: "Invalid end date format", code: "INVALID_DATE" });
            }
            if (allDay ? eventEndDate.getTime() < eventStartMs : eventEndDate.getTime() <= eventStartMs) {
                return res.status(400).json({
                    error: allDay ? "End date must be on or after start date." : "End time must be later than start time.",
                    code: "INVALID_TIME_RANGE",
                });
            }
        }
        // 0b-2. Validate timezone, recurrenceUntil & recurrenceRule when supplied
        if (timezone !== undefined && (typeof timezone !== "string" || !(0, calendar_timezone_1.isValidIanaTimezone)(timezone))) {
            return res.status(400).json({ error: "Invalid IANA timezone identifier.", code: "INVALID_TIMEZONE" });
        }
        if (recurrenceUntil !== undefined && recurrenceUntil !== null && recurrenceUntil !== "") {
            const rUntil = new Date(recurrenceUntil);
            if (isNaN(rUntil.getTime())) {
                return res.status(400).json({ error: "Invalid recurrenceUntil date format.", code: "INVALID_DATE" });
            }
        }
        if (recurrenceRule !== undefined && recurrenceRule !== null && String(recurrenceRule).trim() !== "") {
            if (!calendar_recurrence_service_1.CalendarRecurrenceService.parseRule(String(recurrenceRule).trim())) {
                return res.status(400).json({ error: "Invalid recurrenceRule syntax.", code: "INVALID_RECURRENCE_RULE" });
            }
        }
        // 0c. Validate Category is Database-Backed / Known System Category
        const selectedCategory = category ? String(category).trim() : "Meetings";
        const tenantCategories = await getTenantCustomCategories(tenantId);
        const validCatNames = [
            ...exports.SYSTEM_CATEGORIES.map((c) => c.name.toLowerCase()),
            ...exports.SYSTEM_CATEGORIES.map((c) => c.id.toLowerCase()),
            ...tenantCategories.map((c) => c.name.toLowerCase()),
            ...tenantCategories.map((c) => c.id.toLowerCase()),
            "organization",
            "company",
            "team",
            "personal",
            "general",
            "leave",
            "holiday",
            "birthday",
            "meeting",
            "meetings",
            "training",
        ];
        if (selectedCategory && !validCatNames.includes(selectedCategory.toLowerCase())) {
            return res.status(400).json({
                error: `Category '${selectedCategory}' is not recognized or does not belong to your organization.`,
                code: "INVALID_CATEGORY",
            });
        }
        // Resolve tenant authoritative timezone (canonical default UTC fallback if unconfigured)
        const tenantRecord = await prisma_1.prisma.tenant.findUnique({
            where: { id: tenantId },
            select: { timezone: true },
        });
        const effectiveTimezone = (0, calendar_timezone_1.resolveEffectiveTimezone)(typeof timezone === "string" ? timezone.trim() : undefined, tenantRecord?.timezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
        const effectiveVisibility = ["private", "team", "organization"].includes(visibility)
            ? visibility
            : (category === "organization" ? "organization" : "team");
        const effectiveStatus = ["confirmed", "tentative", "cancelled"].includes(status) ? status : "confirmed";
        // 1. Process Multi-Member Sharing (canonical User.id resolution, reject "all" & cross-tenant IDs)
        const shares = [];
        const rawShares = Array.isArray(sharedWith) ? sharedWith : (Array.isArray(req.body.shares) ? req.body.shares : null);
        if (Array.isArray(rawShares) && rawShares.length > 0) {
            let canonicalShares;
            try {
                canonicalShares = await (0, calendar_feed_helpers_1.resolveCanonicalShareRecipients)(prisma_1.prisma, tenantId, rawShares);
            }
            catch (shareErr) {
                if (shareErr instanceof calendar_feed_helpers_1.CalendarFeedValidationError) {
                    return res.status(shareErr.statusCode).json({ error: shareErr.message, code: shareErr.code });
                }
                throw shareErr;
            }
            const nowIsoStr = new Date().toISOString();
            for (const s of canonicalShares) {
                shares.push({
                    recipientId: s.recipientId,
                    permission: s.permission,
                    rsvpStatus: "pending",
                    sharedBy: userId,
                    createdAt: nowIsoStr,
                });
            }
        }
        // 2. Process Reminders
        const validatedReminders = [];
        if (Array.isArray(reminders)) {
            const seenSignatures = new Set();
            for (const rem of reminders) {
                if (!rem)
                    continue;
                const channel = ["email", "in_app", "both"].includes(rem.channel) ? rem.channel : "both";
                let customScheduledAt = null;
                let minutes = typeof rem?.minutesBefore === "number" ? rem.minutesBefore : parseInt(rem?.minutesBefore, 10);
                if (rem.customScheduledAt) {
                    const customDate = new Date(rem.customScheduledAt);
                    if (isNaN(customDate.getTime())) {
                        return res.status(400).json({
                            error: "Invalid custom reminder date/time.",
                            code: "INVALID_REMINDER_TIME",
                        });
                    }
                    if (customDate.getTime() > eventStartMs) {
                        return res.status(400).json({
                            error: "Custom reminder cannot be scheduled after the event start time.",
                            code: "REMINDER_AFTER_EVENT_START",
                        });
                    }
                    // Reject past custom reminder if more than 1 minute in the past
                    if (customDate.getTime() < Date.now() - 60000) {
                        return res.status(400).json({
                            error: "Custom reminder cannot be scheduled in the past.",
                            code: "REMINDER_IN_PAST",
                        });
                    }
                    customScheduledAt = customDate.toISOString();
                    minutes = Math.max(0, Math.round((eventStartMs - customDate.getTime()) / 60000));
                }
                else {
                    if (isNaN(minutes) || minutes < 0) {
                        continue;
                    }
                }
                const signature = `${customScheduledAt || minutes}:${channel}`;
                if (seenSignatures.has(signature)) {
                    continue; // Deduplicate identical reminder
                }
                seenSignatures.add(signature);
                validatedReminders.push({
                    id: rem.id || `rem-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                    minutesBefore: minutes,
                    channel,
                    status: "pending",
                    customScheduledAt,
                    customLabel: rem.customLabel || null,
                });
            }
        }
        const cleanDesc = description ? description.trim() : "";
        const finalDesc = (0, calendar_reminder_scheduler_1.serializeCalendarMetadata)(cleanDesc, shares, validatedReminders);
        // 2a. Validate Room Tenant Scope
        if (roomId) {
            const room = await prisma_1.prisma.meetingRoom.findFirst({
                where: { id: String(roomId).trim(), tenantId },
            });
            if (!room) {
                return res.status(400).json({
                    error: "Selected meeting room does not exist or does not belong to your organization.",
                    code: "INVALID_ROOM",
                });
            }
        }
        // 2b. Conflict Detection for Attendees and Rooms
        const targetEnd = endDate ? new Date(endDate) : new Date(eventStartMs + 3600000);
        const attendeeIds = shares.map((s) => s.recipientId);
        const conflictCheck = await calendar_conflict_service_1.CalendarConflictService.checkConflicts({
            tenantId,
            callerUserId: userId,
            startDate: eventStartDate,
            endDate: targetEnd,
            attendeeIds,
            roomId: roomId || undefined,
        });
        const isAuthorizedToOverride = actor.isAdminOrHrAdmin ||
            actor.roles.includes("manager") ||
            actor.hasAnyPermission(["hrm.events.manage", "hrm.events.manage_all"]);
        if (conflictCheck.hasConflict) {
            if (ignoreConflicts) {
                if (!isAuthorizedToOverride) {
                    return res.status(403).json({
                        error: "Access Denied: Only administrators and managers are authorized to override scheduling conflicts.",
                        code: "CONFLICT_OVERRIDE_FORBIDDEN",
                    });
                }
            }
            else {
                return res.status(409).json({
                    error: "Scheduling conflict detected for attendee or meeting room.",
                    code: "SCHEDULING_CONFLICT",
                    conflicts: conflictCheck,
                });
            }
        }
        // 3. Atomically write Event, Relational Shares, and Relational Reminders with Advisory Lock
        const event = await prisma_1.prisma.$transaction(async (tx) => {
            if (roomId) {
                // Advisory transaction-level lock to prevent concurrent double-booking
                await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(hashtext($1))", `calendar_room_${tenantId}_${roomId}`);
                // Re-check room conflict inside locked transaction
                const conflictingEvent = await tx.calendarEvent.findFirst({
                    where: {
                        tenantId,
                        roomId: String(roomId).trim(),
                        status: { not: "cancelled" },
                        startDate: { lt: targetEnd },
                        endDate: { gt: eventStartDate },
                    },
                    select: { id: true, title: true, startDate: true, endDate: true },
                });
                const conflictingMeeting = await tx.meeting.findFirst({
                    where: {
                        tenantId,
                        roomId: String(roomId).trim(),
                        status: { not: "cancelled" },
                        startTime: { lt: targetEnd },
                        endTime: { gt: eventStartDate },
                    },
                    select: { id: true, title: true, startTime: true, endTime: true },
                });
                if (conflictingEvent || conflictingMeeting) {
                    if (!ignoreConflicts || !isAuthorizedToOverride) {
                        const conflictErr = new Error("Scheduling conflict detected for meeting room.");
                        conflictErr.code = "SCHEDULING_CONFLICT";
                        conflictErr.status = 409;
                        conflictErr.conflicts = {
                            hasConflict: true,
                            hasConflicts: true,
                            attendeeConflicts: [],
                            roomConflict: {
                                roomId,
                                roomName: "Meeting Room",
                                conflictingTitle: conflictingEvent?.title || conflictingMeeting?.title || "Busy",
                                startDate: (conflictingEvent?.startDate || conflictingMeeting?.startTime).toISOString(),
                                endDate: (conflictingEvent?.endDate || conflictingMeeting?.endTime).toISOString(),
                            },
                        };
                        throw conflictErr;
                    }
                }
            }
            const created = await tx.calendarEvent.create({
                data: {
                    tenantId,
                    userId,
                    title: title.trim(),
                    description: finalDesc || null,
                    startDate: new Date(startDate),
                    endDate: endDate ? new Date(endDate) : new Date(startDate),
                    allDay: Boolean(allDay),
                    category: category ? String(category).trim() : (effectiveVisibility === "organization" ? "organization" : "team"),
                    location: location ? location.trim() : null,
                    meetingLink: meetingLink ? String(meetingLink).trim() : null,
                    status: effectiveStatus,
                    visibility: effectiveVisibility,
                    timezone: effectiveTimezone,
                    recurrenceRule: recurrenceRule ? String(recurrenceRule).trim() : null,
                    recurrenceEndType: recurrenceEndType ? String(recurrenceEndType).trim() : null,
                    recurrenceCount: typeof recurrenceCount === "number" ? recurrenceCount : null,
                    recurrenceUntil: recurrenceUntil ? new Date(recurrenceUntil) : null,
                    roomId: roomId ? String(roomId).trim() : null,
                    sourceModule: sourceModule ? String(sourceModule).trim().slice(0, 80) : null,
                    sourceId: sourceId ? String(sourceId).trim().slice(0, 120) : null,
                    sourceUrl: sourceUrl ? String(sourceUrl).trim().slice(0, 500) : null,
                },
            });
            if (shares.length > 0) {
                await tx.calendarEventShare.createMany({
                    data: shares.map((s) => ({
                        eventId: created.id,
                        recipientId: s.recipientId,
                        permission: s.permission,
                        rsvpStatus: "pending",
                        sharedBy: userId,
                    })),
                });
            }
            if (validatedReminders.length > 0) {
                await tx.calendarEventReminder.createMany({
                    data: validatedReminders.map((r) => ({
                        id: r.id,
                        eventId: created.id,
                        minutesBefore: r.minutesBefore,
                        channel: r.channel,
                        status: r.status,
                        customScheduledAt: r.customScheduledAt ? new Date(r.customScheduledAt) : null,
                        customLabel: r.customLabel || null,
                    })),
                });
            }
            return created;
        });
        // 3b. Record Audit Log for Event Creation
        await calendar_audit_service_1.CalendarAuditService.record({
            tenantId,
            actorId: userId,
            actorEmail: req.user?.email,
            action: "EVENT_CREATE",
            entityId: event.id,
            afterJson: {
                id: event.id,
                title: event.title,
                startDate: event.startDate,
                endDate: event.endDate,
                recurrenceRule: event.recurrenceRule,
                roomId: event.roomId,
                visibility: event.visibility,
                status: event.status,
                conflictOverride: Boolean(ignoreConflicts && conflictCheck.hasConflict),
                overriddenConflicts: ignoreConflicts && conflictCheck.hasConflict ? conflictCheck : undefined,
            },
            ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip,
            userAgent: req.headers["user-agent"],
        });
        // 4. Dispatch in-app notifications and Pusher alerts to invited recipients
        const creatorName = req.user?.email?.split("@")[0] || "A colleague";
        for (const s of shares) {
            try {
                await notification_service_1.NotificationService.createNotification({
                    tenantId,
                    userId: s.recipientId,
                    title: `New Calendar Invitation: ${event.title}`,
                    message: `${creatorName} invited you to an event (${s.permission === "edit" ? "Can Edit" : "View Only"}).`,
                    type: "CALENDAR_INVITE",
                    actionUrl: `/calendar?eventId=${event.id}`,
                    metadata: {
                        eventId: event.id,
                        permission: s.permission,
                    },
                });
                await pusher_service_1.PusherService.triggerUserEvent(tenantId, s.recipientId, "calendar:event-shared", {
                    eventId: event.id,
                    title: event.title,
                    permission: s.permission,
                    organizer: creatorName,
                    startDate: event.startDate.toISOString(),
                });
            }
            catch (notifyErr) {
                console.warn(`[calendar.routes] Notification error for recipient ${s.recipientId}:`, notifyErr.message);
            }
        }
        return res.status(201).json({
            success: true,
            data: {
                ...event,
                description: cleanDesc || null,
                shares,
                reminders: validatedReminders,
            },
        });
    }
    catch (error) {
        if (error.status === 409 || error.code === "SCHEDULING_CONFLICT") {
            return res.status(409).json({
                error: error.message || "Scheduling conflict detected for attendee or meeting room.",
                code: "SCHEDULING_CONFLICT",
                conflicts: error.conflicts,
            });
        }
        console.error("Error creating calendar event:", error);
        return res.status(500).json({ error: error.message || "Failed to create calendar event" });
    }
});
// PUT /api/calendar/events/:id - Update event (with per-recipient permissions, recurrence scopes, conflict detection & audit logging)
exports.calendarRouter.put("/events/:id", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { id } = req.params;
        const { title, description, startDate, endDate, allDay, category, location, meetingLink, status, visibility, timezone, sharedWith, reminders, recurrenceRule, recurrenceEndType, recurrenceCount, recurrenceUntil, roomId, ignoreConflicts, recurrenceScope, occurrenceDate, } = req.body;
        const occParsed = parseOccurrenceReference(id);
        if (!occParsed.valid) {
            return res.status(400).json({
                error: "Invalid recurring occurrence identifier.",
                code: "INVALID_OCCURRENCE_ID",
            });
        }
        const masterId = occParsed.masterId;
        const derivedOccurrenceDate = occParsed.isVirtual ? occParsed.derivedOccurrenceDate : undefined;
        const existing = await prisma_1.prisma.calendarEvent.findFirst({
            where: { id: masterId, tenantId },
            include: {
                shares: true,
                reminders: true,
            },
        });
        if (!existing) {
            return res.status(404).json({ error: "Event not found" });
        }
        if (occParsed.isVirtual && derivedOccurrenceDate) {
            if (!existing.recurrenceRule || !isOccurrenceInSeries(existing, derivedOccurrenceDate)) {
                return res.status(400).json({
                    error: "Occurrence does not belong to this recurring series.",
                    code: "INVALID_OCCURRENCE_REFERENCE",
                });
            }
        }
        const actor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(existing.description);
        const mutAuth = (0, calendar_auth_1.canUserMutateCalendarEvent)({
            actor,
            event: existing,
            metaShares: meta.shares,
            action: "edit",
        });
        if (!mutAuth.allowed) {
            return res.status(403).json({
                error: mutAuth.reason || "Access Denied: You do not have permission to edit this calendar event.",
                code: mutAuth.code || "CALENDAR_MUTATION_FORBIDDEN",
            });
        }
        const isOwner = existing.userId === userId;
        const isAdminEditor = actor.isAdminOrHrAdmin || actor.hasAnyPermission(["hrm.events.manage", "hrm.events.manage_all"]);
        if (title !== undefined && (typeof title !== "string" || !title.trim())) {
            return res.status(400).json({ error: "Event title must be a non-empty string.", code: "INVALID_TITLE" });
        }
        if (timezone !== undefined && (typeof timezone !== "string" || !(0, calendar_timezone_1.isValidIanaTimezone)(timezone))) {
            return res.status(400).json({ error: "Invalid IANA timezone identifier.", code: "INVALID_TIMEZONE" });
        }
        if (recurrenceUntil !== undefined && recurrenceUntil !== null && recurrenceUntil !== "") {
            const rUntil = new Date(recurrenceUntil);
            if (isNaN(rUntil.getTime())) {
                return res.status(400).json({ error: "Invalid recurrenceUntil date format.", code: "INVALID_DATE" });
            }
        }
        if (recurrenceRule !== undefined && recurrenceRule !== null && String(recurrenceRule).trim() !== "") {
            if (!calendar_recurrence_service_1.CalendarRecurrenceService.parseRule(String(recurrenceRule).trim())) {
                return res.status(400).json({ error: "Invalid recurrenceRule syntax.", code: "INVALID_RECURRENCE_RULE" });
            }
        }
        // 0a. Time Range Validation
        const targetStartDate = startDate !== undefined ? new Date(startDate) : existing.startDate;
        const targetEndDate = endDate !== undefined ? new Date(endDate) : existing.endDate;
        const isAllDay = allDay !== undefined ? Boolean(allDay) : existing.allDay;
        if (startDate !== undefined && isNaN(targetStartDate.getTime())) {
            return res.status(400).json({ error: "Invalid start date format", code: "INVALID_DATE" });
        }
        if (endDate !== undefined && isNaN(targetEndDate.getTime())) {
            return res.status(400).json({ error: "Invalid end date format", code: "INVALID_DATE" });
        }
        if (targetStartDate &&
            targetEndDate &&
            (isAllDay ? targetEndDate.getTime() < targetStartDate.getTime() : targetEndDate.getTime() <= targetStartDate.getTime())) {
            return res.status(400).json({
                error: isAllDay ? "End date must be on or after start date." : "End time must be later than start time.",
                code: "INVALID_TIME_RANGE",
            });
        }
        const effectiveScope = recurrenceScope || (id.startsWith("rec-") ? "this_occurrence" : undefined);
        const effectiveOccurrenceDate = occurrenceDate ? new Date(occurrenceDate) : derivedOccurrenceDate;
        // 0b. Historical vs New Date Preservation (check occurrence date when editing this_occurrence)
        if (startDate !== undefined) {
            const now = new Date();
            const todayDateStr = now.toISOString().split("T")[0];
            const targetDateStr = targetStartDate.toISOString().split("T")[0];
            const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
            const historicalRef = effectiveScope === "this_occurrence" && effectiveOccurrenceDate
                ? effectiveOccurrenceDate
                : existing.startDate;
            const wasHistorical = historicalRef.getTime() < startOfTodayMs;
            if (!wasHistorical && targetStartDate.getTime() < startOfTodayMs && targetDateStr < todayDateStr) {
                return res.status(400).json({
                    error: "Event date cannot be moved to before today.",
                    code: "EVENT_DATE_IN_PAST",
                });
            }
        }
        // 0c. Validate Category
        if (category !== undefined) {
            const tenantCategories = await getTenantCustomCategories(tenantId);
            const validCatNames = [
                ...exports.SYSTEM_CATEGORIES.map((c) => c.name.toLowerCase()),
                ...exports.SYSTEM_CATEGORIES.map((c) => c.id.toLowerCase()),
                ...tenantCategories.map((c) => c.name.toLowerCase()),
                ...tenantCategories.map((c) => c.id.toLowerCase()),
                "organization",
                "company",
                "team",
                "personal",
                "general",
                "leave",
                "holiday",
                "birthday",
                "anniversary",
                "interview",
                "onboarding",
                "meeting",
                "meetings",
                "training",
            ];
            if (!validCatNames.includes(String(category).toLowerCase())) {
                return res.status(400).json({
                    error: `Category '${category}' is not recognized or does not belong to your organization.`,
                    code: "INVALID_CATEGORY",
                });
            }
        }
        // Process updated shares if provided and caller is owner/admin
        let newShares = existing.shares.length > 0
            ? existing.shares.map((s) => ({
                recipientId: s.recipientId,
                permission: s.permission,
                rsvpStatus: s.rsvpStatus,
                sharedBy: s.sharedBy,
                createdAt: s.createdAt.toISOString(),
                respondedAt: s.respondedAt ? s.respondedAt.toISOString() : null,
            }))
            : meta.shares;
        const oldRecipientIds = new Set(newShares.map((s) => s.recipientId));
        const addedRecipients = [];
        const revokedRecipientIds = [];
        let updatedRecipientIds = new Set();
        const rawShares = Array.isArray(sharedWith) ? sharedWith : (Array.isArray(req.body.shares) ? req.body.shares : null);
        if (Array.isArray(rawShares) && (isOwner || isAdminEditor)) {
            const existingShareMap = new Map(newShares.map((s) => [s.recipientId, s]));
            let canonicalShares;
            try {
                canonicalShares = await (0, calendar_feed_helpers_1.resolveCanonicalShareRecipients)(prisma_1.prisma, tenantId, rawShares);
            }
            catch (shareErr) {
                if (shareErr instanceof calendar_feed_helpers_1.CalendarFeedValidationError) {
                    return res.status(shareErr.statusCode).json({ error: shareErr.message, code: shareErr.code });
                }
                throw shareErr;
            }
            newShares = [];
            updatedRecipientIds = new Set();
            for (const cs of canonicalShares) {
                const prevShare = existingShareMap.get(cs.recipientId);
                const shareObj = {
                    recipientId: cs.recipientId,
                    permission: cs.permission,
                    rsvpStatus: prevShare?.rsvpStatus || "pending",
                    sharedBy: prevShare?.sharedBy || userId,
                    createdAt: prevShare?.createdAt || new Date().toISOString(),
                    respondedAt: prevShare?.respondedAt || null,
                };
                newShares.push(shareObj);
                updatedRecipientIds.add(cs.recipientId);
                if (!oldRecipientIds.has(cs.recipientId)) {
                    addedRecipients.push(shareObj);
                }
            }
            for (const oldId of oldRecipientIds) {
                if (!updatedRecipientIds.has(oldId)) {
                    revokedRecipientIds.push(oldId);
                }
            }
        }
        else {
            updatedRecipientIds = new Set(newShares.map((s) => s.recipientId));
        }
        const startDateChanged = Math.abs(existing.startDate.getTime() - targetStartDate.getTime()) > 1000;
        const becomingCancelled = status === "cancelled" && existing.status !== "cancelled";
        // Process updated reminders if provided (or re-arm relative reminders when startDate changed / cancel on cancellation)
        let newReminders = existing.reminders.length > 0
            ? existing.reminders.map((r) => {
                const isAbsolute = Boolean(r.customScheduledAt);
                const shouldRearmRelative = !becomingCancelled && startDateChanged && !isAbsolute;
                const nextStatus = becomingCancelled && ["pending", "retryable_failure", "processing"].includes(r.status)
                    ? "failed"
                    : shouldRearmRelative
                        ? "pending"
                        : r.status;
                return {
                    id: r.id,
                    minutesBefore: r.minutesBefore,
                    channel: r.channel,
                    status: nextStatus,
                    dispatchedAt: shouldRearmRelative ? null : r.dispatchedAt ? r.dispatchedAt.toISOString() : null,
                    customScheduledAt: r.customScheduledAt ? r.customScheduledAt.toISOString() : null,
                    customLabel: r.customLabel || null,
                };
            })
            : meta.reminders.map((r) => {
                const isAbsolute = Boolean(r.customScheduledAt);
                const shouldRearmRelative = !becomingCancelled && startDateChanged && !isAbsolute;
                const nextStatus = becomingCancelled && ["pending", "retryable_failure", "processing"].includes(r.status)
                    ? "failed"
                    : shouldRearmRelative
                        ? "pending"
                        : r.status;
                return {
                    ...r,
                    status: nextStatus,
                    dispatchedAt: shouldRearmRelative ? null : r.dispatchedAt || null,
                };
            });
        if (Array.isArray(reminders)) {
            newReminders = [];
            const seenSignatures = new Set();
            const eventStartMs = new Date(startDate !== undefined ? startDate : existing.startDate).getTime();
            for (const rem of reminders) {
                if (!rem)
                    continue;
                const channel = ["email", "in_app", "both"].includes(rem.channel) ? rem.channel : "both";
                let customScheduledAt = null;
                let minutes = typeof rem?.minutesBefore === "number" ? rem.minutesBefore : parseInt(rem?.minutesBefore, 10);
                if (rem.customScheduledAt) {
                    const customDate = new Date(rem.customScheduledAt);
                    if (isNaN(customDate.getTime())) {
                        return res.status(400).json({
                            error: "Invalid custom reminder date/time.",
                            code: "INVALID_REMINDER_TIME",
                        });
                    }
                    if (customDate.getTime() > eventStartMs) {
                        return res.status(400).json({
                            error: "Custom reminder cannot be scheduled after the event start time.",
                            code: "REMINDER_AFTER_EVENT_START",
                        });
                    }
                    const prevRem = (existing.reminders.length > 0 ? existing.reminders : meta.reminders).find((r) => r.id === rem.id);
                    const isPrevUnchanged = prevRem && prevRem.customScheduledAt === customDate.toISOString();
                    if (!isPrevUnchanged && customDate.getTime() < Date.now() - 60000) {
                        return res.status(400).json({
                            error: "Custom reminder cannot be scheduled in the past.",
                            code: "REMINDER_IN_PAST",
                        });
                    }
                    customScheduledAt = customDate.toISOString();
                    minutes = Math.max(0, Math.round((eventStartMs - customDate.getTime()) / 60000));
                }
                else {
                    if (isNaN(minutes) || minutes < 0) {
                        continue;
                    }
                }
                const signature = `${customScheduledAt || minutes}:${channel}`;
                if (seenSignatures.has(signature)) {
                    continue;
                }
                seenSignatures.add(signature);
                const existingRem = (existing.reminders.length > 0 ? existing.reminders : meta.reminders).find((r) => r.id === rem.id);
                const existingCustomStr = existingRem?.customScheduledAt
                    ? existingRem.customScheduledAt instanceof Date
                        ? existingRem.customScheduledAt.toISOString()
                        : existingRem.customScheduledAt
                    : null;
                // Re-arm relative reminders (!customScheduledAt) automatically if startDate moved
                const isUnchanged = existingRem &&
                    existingRem.minutesBefore === minutes &&
                    existingRem.channel === channel &&
                    existingCustomStr === customScheduledAt &&
                    (!startDateChanged || Boolean(customScheduledAt)) &&
                    !becomingCancelled;
                newReminders.push({
                    id: rem.id || `rem-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                    minutesBefore: minutes,
                    channel,
                    status: becomingCancelled
                        ? "failed"
                        : isUnchanged
                            ? existingRem.status
                            : "pending",
                    dispatchedAt: isUnchanged
                        ? existingRem.dispatchedAt instanceof Date
                            ? existingRem.dispatchedAt.toISOString()
                            : existingRem.dispatchedAt
                        : null,
                    customScheduledAt,
                    customLabel: rem.customLabel || null,
                });
            }
        }
        const cleanDesc = description !== undefined ? (description ? String(description).trim() : "") : meta.cleanDescription;
        const finalDesc = (0, calendar_reminder_scheduler_1.serializeCalendarMetadata)(cleanDesc, newShares, newReminders);
        const targetRoomId = roomId !== undefined ? (roomId ? String(roomId).trim() : null) : existing.roomId;
        const isAuthorizedToOverride = actor.isAdminOrHrAdmin ||
            actor.roles.includes("manager") ||
            actor.hasAnyPermission(["hrm.events.manage", "hrm.events.manage_all"]);
        if (targetRoomId) {
            const room = await prisma_1.prisma.meetingRoom.findFirst({
                where: { id: targetRoomId, tenantId },
            });
            if (!room) {
                return res.status(400).json({
                    error: "Selected meeting room does not exist or does not belong to your organization.",
                    code: "INVALID_ROOM",
                });
            }
        }
        const assertTxRoomAvailable = async (tx, excludeIds) => {
            if (!targetRoomId)
                return;
            await tx.$executeRawUnsafe?.("SELECT pg_advisory_xact_lock(hashtext($1))", `calendar_room_${tenantId}_${targetRoomId}`);
            const conflictingEvent = await tx.calendarEvent.findFirst({
                where: {
                    tenantId,
                    roomId: targetRoomId,
                    status: { notIn: ["cancelled", "deleted"] },
                    id: excludeIds.length === 1 ? { not: excludeIds[0] } : { notIn: excludeIds },
                    startDate: { lt: targetEndDate },
                    endDate: { gt: targetStartDate },
                },
                select: { id: true, title: true, startDate: true, endDate: true },
            });
            const conflictingMeeting = await tx.meeting.findFirst({
                where: {
                    tenantId,
                    roomId: targetRoomId,
                    status: { not: "cancelled" },
                    startTime: { lt: targetEndDate },
                    endTime: { gt: targetStartDate },
                },
                select: { id: true, title: true, startTime: true, endTime: true },
            });
            if (conflictingEvent || conflictingMeeting) {
                if (!ignoreConflicts || !isAuthorizedToOverride) {
                    const err = new Error("Scheduling conflict detected for meeting room.");
                    err.code = "SCHEDULING_CONFLICT";
                    err.status = 409;
                    err.conflicts = {
                        hasConflict: true,
                        hasConflicts: true,
                        attendeeConflicts: [],
                        roomConflict: {
                            roomId: targetRoomId,
                            roomName: "Meeting Room",
                            conflictingTitle: conflictingEvent?.title || conflictingMeeting?.title || "Busy",
                            startDate: (conflictingEvent?.startDate || conflictingMeeting?.startTime).toISOString(),
                            endDate: (conflictingEvent?.endDate || conflictingMeeting?.endTime).toISOString(),
                        },
                    };
                    throw err;
                }
            }
        };
        // Handle "this_occurrence" edit scope for recurring events with TX room lock + DB share/reminder persistence
        if (effectiveScope === "this_occurrence" && (effectiveOccurrenceDate || existing.originalStartTime || existing.startDate)) {
            const origDate = effectiveOccurrenceDate || existing.originalStartTime || existing.startDate;
            const occConflict = await calendar_conflict_service_1.CalendarConflictService.checkConflicts({
                tenantId,
                callerUserId: userId,
                startDate: targetStartDate,
                endDate: targetEndDate,
                attendeeIds: Array.from(updatedRecipientIds),
                roomId: targetRoomId || undefined,
                excludeEventId: existing.id,
            });
            if (occConflict.hasConflict) {
                if (ignoreConflicts) {
                    if (!isAuthorizedToOverride) {
                        return res.status(403).json({
                            error: "Access Denied: Only administrators and managers are authorized to override scheduling conflicts.",
                            code: "CONFLICT_OVERRIDE_FORBIDDEN",
                        });
                    }
                }
                else {
                    return res.status(409).json({
                        error: "Scheduling conflict detected for attendee or meeting room on this occurrence.",
                        code: "SCHEDULING_CONFLICT",
                        conflicts: occConflict,
                    });
                }
            }
            const existingException = await prisma_1.prisma.calendarEvent.findFirst({
                where: {
                    tenantId,
                    recurringSeriesId: existing.id,
                    originalStartTime: origDate,
                },
            });
            const exceptionEvent = await prisma_1.prisma.$transaction(async (tx) => {
                await assertTxRoomAvailable(tx, existingException ? [existing.id, existingException.id] : [existing.id]);
                let savedExc;
                if (existingException) {
                    savedExc = await tx.calendarEvent.update({
                        where: { id: existingException.id },
                        data: {
                            title: title !== undefined ? title.trim() : existingException.title,
                            description: finalDesc || null,
                            startDate: targetStartDate,
                            endDate: targetEndDate,
                            allDay: isAllDay,
                            category: category !== undefined ? category : existingException.category,
                            location: location !== undefined ? (location ? location.trim() : null) : existingException.location,
                            meetingLink: meetingLink !== undefined ? (meetingLink ? String(meetingLink).trim() : null) : existingException.meetingLink,
                            status: status !== undefined ? status : existingException.status,
                            visibility: visibility !== undefined ? visibility : existingException.visibility,
                            timezone: timezone !== undefined ? String(timezone).trim() : existingException.timezone,
                            roomId: targetRoomId,
                        },
                    });
                }
                else {
                    savedExc = await tx.calendarEvent.create({
                        data: {
                            tenantId,
                            userId: existing.userId,
                            title: title !== undefined ? title.trim() : existing.title,
                            description: finalDesc || null,
                            startDate: targetStartDate,
                            endDate: targetEndDate,
                            allDay: isAllDay,
                            category: category !== undefined ? category : existing.category,
                            location: location !== undefined ? (location ? location.trim() : null) : existing.location,
                            meetingLink: meetingLink !== undefined ? (meetingLink ? String(meetingLink).trim() : null) : existing.meetingLink,
                            status: status !== undefined ? status : existing.status,
                            visibility: visibility !== undefined ? visibility : existing.visibility,
                            timezone: timezone !== undefined ? String(timezone).trim() : existing.timezone,
                            recurringSeriesId: existing.id,
                            originalStartTime: origDate,
                            roomId: targetRoomId,
                        },
                    });
                }
                if (typeof tx.calendarEventShare?.deleteMany === "function") {
                    await tx.calendarEventShare.deleteMany({ where: { eventId: savedExc.id } });
                    if (newShares.length > 0) {
                        await tx.calendarEventShare.createMany({
                            data: newShares.map((s) => ({
                                eventId: savedExc.id,
                                recipientId: s.recipientId,
                                permission: s.permission,
                                rsvpStatus: s.rsvpStatus || "pending",
                                sharedBy: s.sharedBy || userId,
                            })),
                        });
                    }
                }
                if (typeof tx.calendarEventReminder?.deleteMany === "function") {
                    await tx.calendarEventReminder.deleteMany({ where: { eventId: savedExc.id } });
                    if (newReminders.length > 0 && savedExc.status !== "cancelled") {
                        await tx.calendarEventReminder.createMany({
                            data: newReminders.map((r) => ({
                                id: `${r.id}-${Date.now().toString(36).slice(-4)}`,
                                eventId: savedExc.id,
                                minutesBefore: r.minutesBefore,
                                channel: r.channel,
                                status: "pending",
                                customScheduledAt: r.customScheduledAt ? new Date(r.customScheduledAt) : null,
                                customLabel: r.customLabel || null,
                            })),
                        });
                    }
                }
                return savedExc;
            });
            await calendar_audit_service_1.CalendarAuditService.record({
                tenantId,
                actorId: userId,
                actorEmail: req.user?.email,
                action: "OCCURRENCE_EXCEPTION",
                entityId: exceptionEvent.id,
                beforeJson: { seriesId: existing.id, originalStartTime: origDate.toISOString() },
                afterJson: {
                    id: exceptionEvent.id,
                    seriesId: existing.id,
                    title: exceptionEvent.title,
                    startDate: exceptionEvent.startDate,
                    endDate: exceptionEvent.endDate,
                    roomId: exceptionEvent.roomId,
                },
                ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip,
                userAgent: req.headers["user-agent"],
            });
            return res.json({
                success: true,
                data: {
                    ...exceptionEvent,
                    shares: newShares,
                    reminders: newReminders,
                    isRecurringInstance: true,
                    originalStartTime: origDate.toISOString(),
                    recurringSeriesId: existing.id,
                },
            });
        }
        // Handle "this_and_following" split edit scope for recurring events
        if (effectiveScope === "this_and_following" &&
            existing.recurrenceRule &&
            (effectiveOccurrenceDate || existing.originalStartTime || existing.startDate)) {
            const splitPoint = effectiveOccurrenceDate || existing.originalStartTime || existing.startDate;
            if (splitPoint.getTime() > existing.startDate.getTime()) {
                const previousSeriesUntil = new Date(splitPoint.getTime() - 1000);
                const existingParsedRule = calendar_recurrence_service_1.CalendarRecurrenceService.parseRule(existing.recurrenceRule);
                const nextRule = recurrenceRule !== undefined
                    ? recurrenceRule
                        ? String(recurrenceRule).trim()
                        : null
                    : existing.recurrenceRule;
                const splitConflict = await calendar_conflict_service_1.CalendarConflictService.checkConflicts({
                    tenantId,
                    callerUserId: userId,
                    startDate: targetStartDate,
                    endDate: targetEndDate,
                    attendeeIds: Array.from(updatedRecipientIds),
                    roomId: targetRoomId || undefined,
                    excludeEventId: existing.id,
                });
                if (splitConflict.hasConflict && !(ignoreConflicts && isAuthorizedToOverride)) {
                    return res.status(ignoreConflicts ? 403 : 409).json({
                        error: ignoreConflicts
                            ? "Access Denied: Only administrators and managers are authorized to override scheduling conflicts."
                            : "Scheduling conflict detected for attendee or meeting room.",
                        code: ignoreConflicts ? "CONFLICT_OVERRIDE_FORBIDDEN" : "SCHEDULING_CONFLICT",
                        ...(ignoreConflicts ? {} : { conflicts: splitConflict }),
                    });
                }
                const newSeriesEvent = await prisma_1.prisma.$transaction(async (tx) => {
                    await assertTxRoomAvailable(tx, [existing.id]);
                    const truncatedRule = existingParsedRule
                        ? calendar_recurrence_service_1.CalendarRecurrenceService.buildRule({
                            frequency: existingParsedRule.frequency,
                            interval: existingParsedRule.interval,
                            byDays: existingParsedRule.byDays,
                            until: previousSeriesUntil,
                        })
                        : existing.recurrenceRule;
                    await tx.calendarEvent.update({
                        where: { id: existing.id },
                        data: {
                            recurrenceUntil: previousSeriesUntil,
                            recurrenceEndType: "until",
                            recurrenceRule: truncatedRule,
                        },
                    });
                    const createdNext = await tx.calendarEvent.create({
                        data: {
                            tenantId,
                            userId: existing.userId,
                            title: title !== undefined ? title.trim() : existing.title,
                            description: finalDesc || null,
                            startDate: targetStartDate,
                            endDate: targetEndDate,
                            allDay: isAllDay,
                            category: category !== undefined ? category : existing.category,
                            location: location !== undefined ? (location ? location.trim() : null) : existing.location,
                            meetingLink: meetingLink !== undefined ? (meetingLink ? String(meetingLink).trim() : null) : existing.meetingLink,
                            status: status !== undefined ? status : existing.status,
                            visibility: visibility !== undefined ? visibility : existing.visibility,
                            timezone: timezone !== undefined ? String(timezone).trim() : existing.timezone,
                            recurrenceRule: nextRule,
                            recurrenceEndType: recurrenceEndType !== undefined ? recurrenceEndType : existing.recurrenceEndType,
                            recurrenceCount: recurrenceCount !== undefined ? recurrenceCount : existing.recurrenceCount,
                            recurrenceUntil: recurrenceUntil !== undefined ? (recurrenceUntil ? new Date(recurrenceUntil) : null) : existing.recurrenceUntil,
                            roomId: targetRoomId,
                        },
                    });
                    // Migrate future exceptions (>= splitPoint) to the new series so they are never orphaned
                    if (typeof tx.calendarEvent.updateMany === "function") {
                        await tx.calendarEvent.updateMany({
                            where: {
                                tenantId,
                                recurringSeriesId: existing.id,
                                originalStartTime: { gte: splitPoint },
                            },
                            data: {
                                recurringSeriesId: createdNext.id,
                            },
                        });
                    }
                    if (newShares.length > 0) {
                        await tx.calendarEventShare.createMany({
                            data: newShares.map((s) => ({
                                eventId: createdNext.id,
                                recipientId: s.recipientId,
                                permission: s.permission,
                                rsvpStatus: s.rsvpStatus || "pending",
                                sharedBy: s.sharedBy || userId,
                            })),
                        });
                    }
                    if (newReminders.length > 0) {
                        await tx.calendarEventReminder.createMany({
                            data: newReminders.map((r) => ({
                                eventId: createdNext.id,
                                minutesBefore: r.minutesBefore,
                                channel: r.channel,
                                status: "pending",
                                customScheduledAt: r.customScheduledAt ? new Date(r.customScheduledAt) : null,
                                customLabel: r.customLabel || null,
                            })),
                        });
                    }
                    return createdNext;
                });
                await calendar_audit_service_1.CalendarAuditService.record({
                    tenantId,
                    actorId: userId,
                    actorEmail: req.user?.email,
                    action: "RECURRENCE_SERIES_UPDATE",
                    entityId: newSeriesEvent.id,
                    beforeJson: { previousSeriesId: existing.id, splitAt: splitPoint.toISOString() },
                    afterJson: { id: newSeriesEvent.id, startDate: newSeriesEvent.startDate },
                    ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip,
                    userAgent: req.headers["user-agent"],
                });
                return res.json({
                    success: true,
                    data: {
                        ...newSeriesEvent,
                        description: cleanDesc,
                        shares: newShares,
                        reminders: newReminders,
                    },
                });
            }
        }
        // Conflict detection for entire event or series
        const conflictCheck = await calendar_conflict_service_1.CalendarConflictService.checkConflicts({
            tenantId,
            callerUserId: userId,
            startDate: targetStartDate,
            endDate: targetEndDate,
            attendeeIds: Array.from(updatedRecipientIds),
            roomId: targetRoomId || undefined,
            excludeEventId: existing.id,
        });
        if (conflictCheck.hasConflict) {
            if (ignoreConflicts) {
                if (!isAuthorizedToOverride) {
                    return res.status(403).json({
                        error: "Access Denied: Only administrators and managers are authorized to override scheduling conflicts.",
                        code: "CONFLICT_OVERRIDE_FORBIDDEN",
                    });
                }
            }
            else {
                return res.status(409).json({
                    error: "Scheduling conflict detected for attendee or meeting room.",
                    code: "SCHEDULING_CONFLICT",
                    conflicts: conflictCheck,
                });
            }
        }
        const updateData = {
            description: finalDesc || null,
        };
        if (title !== undefined)
            updateData.title = title.trim();
        if (startDate !== undefined)
            updateData.startDate = new Date(startDate);
        if (endDate !== undefined)
            updateData.endDate = new Date(endDate);
        if (allDay !== undefined)
            updateData.allDay = Boolean(allDay);
        if (category !== undefined)
            updateData.category = category;
        if (location !== undefined)
            updateData.location = location ? location.trim() : null;
        if (meetingLink !== undefined)
            updateData.meetingLink = meetingLink ? String(meetingLink).trim() : null;
        if (status !== undefined && ["confirmed", "tentative", "cancelled"].includes(status))
            updateData.status = status;
        if (visibility !== undefined && ["private", "team", "organization"].includes(visibility))
            updateData.visibility = visibility;
        if (timezone !== undefined)
            updateData.timezone = String(timezone).trim();
        if (recurrenceRule !== undefined)
            updateData.recurrenceRule = recurrenceRule ? String(recurrenceRule).trim() : null;
        if (recurrenceEndType !== undefined)
            updateData.recurrenceEndType = recurrenceEndType ? String(recurrenceEndType).trim() : null;
        if (recurrenceCount !== undefined)
            updateData.recurrenceCount = typeof recurrenceCount === "number" ? recurrenceCount : null;
        if (recurrenceUntil !== undefined)
            updateData.recurrenceUntil = recurrenceUntil ? new Date(recurrenceUntil) : null;
        if (roomId !== undefined)
            updateData.roomId = targetRoomId;
        // Execute atomic update for Event + Relational Shares + Relational Reminders with Advisory Lock
        const updated = await prisma_1.prisma.$transaction(async (tx) => {
            if (targetRoomId) {
                await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(hashtext($1))", `calendar_room_${tenantId}_${targetRoomId}`);
                // Re-check room conflict inside locked transaction
                const conflictingEvent = await tx.calendarEvent.findFirst({
                    where: {
                        tenantId,
                        roomId: targetRoomId,
                        status: { not: "cancelled" },
                        id: { not: existing.id },
                        startDate: { lt: targetEndDate },
                        endDate: { gt: targetStartDate },
                    },
                    select: { id: true, title: true, startDate: true, endDate: true },
                });
                const conflictingMeeting = await tx.meeting.findFirst({
                    where: {
                        tenantId,
                        roomId: targetRoomId,
                        status: { not: "cancelled" },
                        startTime: { lt: targetEndDate },
                        endTime: { gt: targetStartDate },
                    },
                    select: { id: true, title: true, startTime: true, endTime: true },
                });
                if (conflictingEvent || conflictingMeeting) {
                    if (!ignoreConflicts || !isAuthorizedToOverride) {
                        const err = new Error("Scheduling conflict detected for meeting room.");
                        err.code = "SCHEDULING_CONFLICT";
                        err.status = 409;
                        err.conflicts = {
                            hasConflict: true,
                            hasConflicts: true,
                            attendeeConflicts: [],
                            roomConflict: {
                                roomId: targetRoomId,
                                roomName: "Meeting Room",
                                conflictingTitle: conflictingEvent?.title || conflictingMeeting?.title || "Busy",
                                startDate: (conflictingEvent?.startDate || conflictingMeeting?.startTime).toISOString(),
                                endDate: (conflictingEvent?.endDate || conflictingMeeting?.endTime).toISOString(),
                            },
                        };
                        throw err;
                    }
                }
            }
            const ev = await tx.calendarEvent.update({
                where: { id: existing.id },
                data: updateData,
            });
            // Update relational shares if sharedWith/shares was supplied by owner/admin
            if (Array.isArray(rawShares) && (isOwner || isAdminEditor)) {
                await tx.calendarEventShare.deleteMany({
                    where: {
                        eventId: existing.id,
                        recipientId: { notIn: Array.from(updatedRecipientIds) },
                    },
                });
                for (const s of newShares) {
                    await tx.calendarEventShare.upsert({
                        where: {
                            eventId_recipientId: { eventId: existing.id, recipientId: s.recipientId },
                        },
                        update: {
                            permission: s.permission,
                        },
                        create: {
                            eventId: existing.id,
                            recipientId: s.recipientId,
                            permission: s.permission,
                            rsvpStatus: s.rsvpStatus || "pending",
                            sharedBy: userId,
                        },
                    });
                }
            }
            // Update relational reminders if supplied, re-arm relative reminders on reschedule, or cancel on event cancellation
            if (becomingCancelled) {
                await tx.calendarEventReminder.updateMany({
                    where: {
                        eventId: existing.id,
                        status: { in: ["pending", "retryable_failure", "processing"] },
                    },
                    data: {
                        status: "failed",
                        nextRetryAt: null,
                        lastError: "Event cancelled",
                    },
                });
            }
            else if (Array.isArray(reminders)) {
                await tx.calendarEventReminder.deleteMany({
                    where: { eventId: existing.id },
                });
                if (newReminders.length > 0) {
                    await tx.calendarEventReminder.createMany({
                        data: newReminders.map((r) => ({
                            id: r.id,
                            eventId: existing.id,
                            minutesBefore: r.minutesBefore,
                            channel: r.channel,
                            status: r.status,
                            dispatchedAt: r.dispatchedAt ? new Date(r.dispatchedAt) : null,
                            customScheduledAt: r.customScheduledAt ? new Date(r.customScheduledAt) : null,
                            customLabel: r.customLabel || null,
                        })),
                    });
                }
            }
            else if (startDateChanged && typeof tx.calendarEventReminder?.updateMany === "function") {
                await tx.calendarEventReminder.updateMany({
                    where: {
                        eventId: existing.id,
                        customScheduledAt: null,
                    },
                    data: {
                        status: "pending",
                        dispatchedAt: null,
                        retryCount: 0,
                        nextRetryAt: null,
                        lastError: null,
                        channelStatus: client_1.Prisma.JsonNull,
                    },
                });
            }
            return ev;
        });
        // Record audit log for Event or Series Update
        await calendar_audit_service_1.CalendarAuditService.record({
            tenantId,
            actorId: userId,
            actorEmail: req.user?.email,
            action: existing.recurrenceRule ? "RECURRENCE_SERIES_UPDATE" : "EVENT_UPDATE",
            entityId: updated.id,
            beforeJson: {
                title: existing.title,
                startDate: existing.startDate,
                endDate: existing.endDate,
                status: existing.status,
                roomId: existing.roomId,
                recurrenceRule: existing.recurrenceRule,
            },
            afterJson: {
                title: updated.title,
                startDate: updated.startDate,
                endDate: updated.endDate,
                status: updated.status,
                roomId: updated.roomId,
                recurrenceRule: updated.recurrenceRule,
                conflictOverride: Boolean(ignoreConflicts && conflictCheck.hasConflict),
                overriddenConflicts: ignoreConflicts && conflictCheck.hasConflict ? conflictCheck : undefined,
            },
            ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip,
            userAgent: req.headers["user-agent"],
        });
        // Notify added recipients
        for (const s of addedRecipients) {
            await notification_service_1.NotificationService.createNotification({
                tenantId,
                userId: s.recipientId,
                title: `Calendar Event Shared: ${updated.title}`,
                message: `You were granted ${s.permission === "edit" ? "Edit" : "View"} access to "${updated.title}".`,
                type: "CALENDAR_INVITE",
                actionUrl: `/calendar?eventId=${existing.id}`,
                metadata: { eventId: existing.id, permission: s.permission },
            });
            await pusher_service_1.PusherService.triggerUserEvent(tenantId, s.recipientId, "calendar:event-shared", {
                eventId: existing.id,
                title: updated.title,
                permission: s.permission,
            });
        }
        // Notify revoked recipients
        for (const rId of revokedRecipientIds) {
            await notification_service_1.NotificationService.createNotification({
                tenantId,
                userId: rId,
                title: `Calendar Access Revoked: ${updated.title}`,
                message: `Your access to "${updated.title}" has been revoked.`,
                type: "CALENDAR_REVOKE",
                actionUrl: `/calendar`,
                metadata: { eventId: existing.id },
            });
            await pusher_service_1.PusherService.triggerUserEvent(tenantId, rId, "calendar:event-revoked", {
                eventId: existing.id,
                title: updated.title,
            });
        }
        // Notify remaining shared members of update
        for (const s of newShares) {
            if (!addedRecipients.some((a) => a.recipientId === s.recipientId)) {
                await pusher_service_1.PusherService.triggerUserEvent(tenantId, s.recipientId, "calendar:event-updated", {
                    eventId: existing.id,
                    title: updated.title,
                });
            }
        }
        return res.json({
            success: true,
            data: {
                ...updated,
                description: cleanDesc,
                shares: newShares,
                reminders: newReminders,
            },
        });
    }
    catch (error) {
        if (error.status === 409 || error.code === "SCHEDULING_CONFLICT") {
            return res.status(409).json({
                error: error.message || "Scheduling conflict detected for attendee or meeting room.",
                code: "SCHEDULING_CONFLICT",
                conflicts: error.conflicts,
            });
        }
        console.error("Error updating calendar event:", error);
        return res.status(500).json({ error: error.message || "Failed to update calendar event" });
    }
});
// POST /api/calendar/events/:id/cancel - Soft cancellation with retained historical state & recurrence scope
exports.calendarRouter.post("/events/:id/cancel", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { id } = req.params;
        const { recurrenceScope, occurrenceDate, reason, note } = req.body || {};
        const cancelReasonText = typeof reason === "string" ? reason.trim() : "";
        const cancelNoteText = typeof note === "string" ? note.trim() : "";
        const cancelOccParsed = parseOccurrenceReference(id);
        if (!cancelOccParsed.valid) {
            return res.status(400).json({
                error: "Invalid recurring occurrence identifier.",
                code: "INVALID_OCCURRENCE_ID",
            });
        }
        const masterId = cancelOccParsed.masterId;
        const derivedOccurrenceDate = cancelOccParsed.isVirtual ? cancelOccParsed.derivedOccurrenceDate : undefined;
        const existing = await prisma_1.prisma.calendarEvent.findFirst({
            where: { id: masterId, tenantId },
            include: {
                shares: true,
                user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
            },
        });
        if (!existing) {
            return res.status(404).json({ error: "Event not found" });
        }
        if (cancelOccParsed.isVirtual && derivedOccurrenceDate) {
            if (!existing.recurrenceRule || !isOccurrenceInSeries(existing, derivedOccurrenceDate)) {
                return res.status(400).json({
                    error: "Occurrence does not belong to this recurring series.",
                    code: "INVALID_OCCURRENCE_REFERENCE",
                });
            }
        }
        const cancelActor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        const cancelMeta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(existing.description);
        const cancelAuth = (0, calendar_auth_1.canUserMutateCalendarEvent)({
            actor: cancelActor,
            event: existing,
            metaShares: cancelMeta.shares,
            action: "cancel",
        });
        if (!cancelAuth.allowed) {
            return res.status(403).json({
                error: cancelAuth.reason || "Access Denied: Only event organizer or administrator can cancel this event.",
                code: cancelAuth.code || "CALENDAR_MUTATION_FORBIDDEN",
            });
        }
        const isOwner = existing.userId === userId;
        const effectiveScope = recurrenceScope || (id.startsWith("rec-") ? "this_occurrence" : undefined);
        const effectiveOccurrenceDate = occurrenceDate ? new Date(occurrenceDate) : derivedOccurrenceDate;
        // Handle single occurrence cancellation in a recurring series
        if (effectiveScope === "this_occurrence" && (effectiveOccurrenceDate || existing.originalStartTime || existing.startDate)) {
            const origDate = effectiveOccurrenceDate || existing.originalStartTime || existing.startDate;
            const existingException = await prisma_1.prisma.calendarEvent.findFirst({
                where: {
                    tenantId,
                    recurringSeriesId: existing.id,
                    originalStartTime: origDate,
                },
            });
            const cancelledException = await prisma_1.prisma.$transaction(async (tx) => {
                let excRec;
                if (existingException) {
                    excRec = await tx.calendarEvent.update({
                        where: { id: existingException.id },
                        data: {
                            status: "cancelled",
                            cancelledAt: new Date(),
                            cancelledById: userId,
                        },
                    });
                }
                else {
                    const occDurationMs = existing.endDate.getTime() - existing.startDate.getTime();
                    excRec = await tx.calendarEvent.create({
                        data: {
                            tenantId,
                            userId: existing.userId,
                            title: existing.title,
                            description: existing.description,
                            startDate: origDate,
                            endDate: new Date(origDate.getTime() + (occDurationMs > 0 ? occDurationMs : 3600000)),
                            allDay: existing.allDay,
                            category: existing.category,
                            location: existing.location,
                            meetingLink: existing.meetingLink,
                            status: "cancelled",
                            visibility: existing.visibility,
                            timezone: existing.timezone,
                            recurringSeriesId: existing.id,
                            originalStartTime: origDate,
                            cancelledAt: new Date(),
                            cancelledById: userId,
                        },
                    });
                }
                // Invalidate reminders belonging specifically to this cancelled occurrence without altering unrelated occurrences
                await tx.calendarEventReminder?.updateMany?.({
                    where: {
                        eventId: excRec.id,
                        status: { in: ["pending", "retryable_failure", "processing"] },
                    },
                    data: {
                        status: "failed",
                        nextRetryAt: null,
                        lastError: "Occurrence cancelled",
                    },
                });
                return excRec;
            });
            await calendar_audit_service_1.CalendarAuditService.record({
                tenantId,
                actorId: userId,
                actorEmail: req.user?.email,
                action: "OCCURRENCE_CANCEL",
                entityId: cancelledException.id,
                beforeJson: { seriesId: existing.id, originalStartTime: origDate.toISOString(), status: "confirmed" },
                afterJson: {
                    seriesId: existing.id,
                    originalStartTime: origDate.toISOString(),
                    status: "cancelled",
                    ...(cancelReasonText ? { reason: cancelReasonText } : {}),
                    ...(cancelNoteText ? { note: cancelNoteText } : {}),
                },
                ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip,
                userAgent: req.headers["user-agent"],
            });
            const occActorName = req.user?.email?.split("@")[0] || "Organizer";
            const occRecipients = new Set();
            existing.shares.forEach((s) => occRecipients.add(s.recipientId));
            cancelMeta.shares.forEach((s) => occRecipients.add(s.recipientId));
            if (!isOwner)
                occRecipients.add(existing.userId);
            for (const rId of occRecipients) {
                try {
                    await notification_service_1.NotificationService.createNotification({
                        tenantId,
                        userId: rId,
                        title: `Occurrence Cancelled: ${existing.title}`,
                        message: `An occurrence of "${existing.title}" on ${origDate.toISOString().split("T")[0]} was cancelled by ${occActorName}.`,
                        type: "CALENDAR_CANCEL",
                        actionUrl: `/calendar?eventId=${existing.id}`,
                        metadata: { eventId: cancelledException.id, seriesId: existing.id, cancelledById: userId },
                    });
                    await pusher_service_1.PusherService.triggerUserEvent(tenantId, rId, "calendar:event-cancelled", {
                        eventId: cancelledException.id,
                        seriesId: existing.id,
                        title: existing.title,
                        cancelledBy: occActorName,
                    });
                }
                catch { }
            }
            return res.json({
                success: true,
                message: "Occurrence cancelled successfully",
                data: cancelledException,
                cancelReason: cancelReasonText || null,
                cancelNote: cancelNoteText || null,
            });
        }
        if (existing.status === "cancelled") {
            return res.status(400).json({ error: "Event is already cancelled." });
        }
        const cancelDescriptionSuffix = cancelReasonText
            ? `\n\n[Cancelled: ${cancelReasonText}${cancelNoteText ? ` — ${cancelNoteText}` : ""}]`
            : "";
        const cancelledEvent = await prisma_1.prisma.$transaction(async (tx) => {
            const updated = await tx.calendarEvent.update({
                where: { id: existing.id },
                data: {
                    status: "cancelled",
                    cancelledAt: new Date(),
                    cancelledById: userId,
                    ...(cancelDescriptionSuffix
                        ? { description: `${existing.description || ""}${cancelDescriptionSuffix}`.trim() }
                        : {}),
                },
            });
            // Invalidate pending/retryable/processing reminders so scheduler does not dispatch alerts for cancelled event
            await tx.calendarEventReminder.updateMany({
                where: {
                    eventId: existing.id,
                    status: { in: ["pending", "retryable_failure", "processing"] },
                },
                data: {
                    status: "failed",
                    nextRetryAt: null,
                    lastError: "Event cancelled",
                },
            });
            return updated;
        });
        // Record audit log for entire event/series cancellation
        await calendar_audit_service_1.CalendarAuditService.record({
            tenantId,
            actorId: userId,
            actorEmail: req.user?.email,
            action: "EVENT_CANCEL",
            entityId: cancelledEvent.id,
            beforeJson: { status: existing.status },
            afterJson: { status: "cancelled", cancelledAt: cancelledEvent.cancelledAt },
            ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip,
            userAgent: req.headers["user-agent"],
        });
        // Notify all participants of event cancellation
        const actorName = req.user?.email?.split("@")[0] || "Organizer";
        const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(existing.description);
        const recipientIds = new Set();
        existing.shares.forEach((s) => recipientIds.add(s.recipientId));
        meta.shares.forEach((s) => recipientIds.add(s.recipientId));
        if (!isOwner) {
            recipientIds.add(existing.userId);
        }
        for (const rId of recipientIds) {
            try {
                await notification_service_1.NotificationService.createNotification({
                    tenantId,
                    userId: rId,
                    title: `Calendar Event Cancelled: ${existing.title}`,
                    message: `The event "${existing.title}" has been cancelled by ${actorName}.`,
                    type: "CALENDAR_CANCEL",
                    actionUrl: `/calendar?eventId=${existing.id}`,
                    metadata: { eventId: id, cancelledById: userId },
                });
                await pusher_service_1.PusherService.triggerUserEvent(tenantId, rId, "calendar:event-cancelled", {
                    eventId: id,
                    title: existing.title,
                    cancelledBy: actorName,
                });
            }
            catch (err) {
                console.warn(`[calendar.routes] Cancel notification error:`, err.message);
            }
        }
        return res.json({
            success: true,
            message: "Event cancelled successfully",
            data: cancelledEvent,
        });
    }
    catch (error) {
        console.error("Error cancelling calendar event:", error);
        return res.status(500).json({ error: error.message || "Failed to cancel calendar event" });
    }
});
// POST /api/calendar/events/:id/rsvp - Attendee RSVP response (Phase D)
exports.calendarRouter.post("/events/:id/rsvp", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { id } = req.params;
        const { rsvpStatus } = req.body;
        const validStatuses = ["pending", "accepted", "declined", "tentative"];
        if (!rsvpStatus || !validStatuses.includes(rsvpStatus)) {
            return res.status(400).json({
                error: `Invalid rsvpStatus. Must be one of: ${validStatuses.join(", ")}`,
                code: "INVALID_RSVP_STATUS",
            });
        }
        const occParsed = parseOccurrenceReference(id);
        if (!occParsed.valid) {
            return res.status(400).json({ error: "Invalid event identifier.", code: "INVALID_OCCURRENCE_ID" });
        }
        const masterId = occParsed.masterId;
        let event = await prisma_1.prisma.calendarEvent.findFirst({
            where: { id: masterId, tenantId },
            include: {
                shares: true,
                user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
            },
        });
        if (!event) {
            return res.status(404).json({ error: "Event not found" });
        }
        let targetEventId = event.id;
        const derivedOccDate = occParsed.isVirtual ? occParsed.derivedOccurrenceDate : undefined;
        if (occParsed.isVirtual && derivedOccDate) {
            if (!event.recurrenceRule || !isOccurrenceInSeries(event, derivedOccDate)) {
                return res.status(400).json({
                    error: "Occurrence does not belong to this recurring series.",
                    code: "INVALID_OCCURRENCE_REFERENCE",
                });
            }
            // Target occurrence exception if materialized, or materialize occurrence row cleanly so RSVP does not mutate other occurrences
            const existingOccExc = await prisma_1.prisma.calendarEvent.findFirst({
                where: { tenantId, recurringSeriesId: event.id, originalStartTime: derivedOccDate },
                include: {
                    shares: true,
                    user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
                },
            });
            if (existingOccExc) {
                event = existingOccExc;
                targetEventId = existingOccExc.id;
            }
            else {
                const metaMaster = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(event.description);
                const invitedInMaster = event.shares.some((s) => s.recipientId === userId) ||
                    metaMaster.shares.some((s) => s.recipientId === userId);
                if (event.userId !== userId && invitedInMaster && event.status !== "cancelled") {
                    const occDurMs = Math.max(3600000, new Date(event.endDate).getTime() - new Date(event.startDate).getTime());
                    const materializedExc = await prisma_1.prisma.$transaction(async (tx) => {
                        const createdExc = await tx.calendarEvent.create({
                            data: {
                                tenantId,
                                userId: event.userId,
                                title: event.title,
                                description: event.description,
                                startDate: derivedOccDate,
                                endDate: new Date(derivedOccDate.getTime() + occDurMs),
                                allDay: event.allDay,
                                category: event.category,
                                location: event.location,
                                meetingLink: event.meetingLink,
                                status: event.status,
                                visibility: event.visibility,
                                timezone: event.timezone,
                                recurringSeriesId: event.id,
                                originalStartTime: derivedOccDate,
                                roomId: event.roomId,
                            },
                        });
                        const shareSeed = event.shares.length > 0
                            ? event.shares.map((s) => ({
                                eventId: createdExc.id,
                                recipientId: s.recipientId,
                                permission: s.permission,
                                rsvpStatus: s.rsvpStatus || "pending",
                                sharedBy: s.sharedBy || event.userId,
                            }))
                            : metaMaster.shares.map((s) => ({
                                eventId: createdExc.id,
                                recipientId: s.recipientId,
                                permission: s.permission,
                                rsvpStatus: s.rsvpStatus || "pending",
                                sharedBy: s.sharedBy || event.userId,
                            }));
                        if (shareSeed.length > 0) {
                            await tx.calendarEventShare.createMany({ data: shareSeed });
                        }
                        return await tx.calendarEvent.findFirst({
                            where: { id: createdExc.id },
                            include: {
                                shares: true,
                                user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
                            },
                        });
                    });
                    if (materializedExc) {
                        event = materializedExc;
                        targetEventId = materializedExc.id;
                    }
                }
            }
        }
        if (event.status === "cancelled") {
            return res.status(400).json({ error: "Cannot RSVP to a cancelled event." });
        }
        if (event.userId === userId) {
            return res.status(400).json({
                error: "Event organizer is automatically confirmed and cannot submit an attendee RSVP.",
            });
        }
        // Verify caller is an invited attendee
        const relationalShare = event.shares.find((s) => s.recipientId === userId);
        const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(event.description);
        const metaShare = meta.shares.find((s) => s.recipientId === userId);
        if (!relationalShare && !metaShare) {
            return res.status(403).json({
                error: "Access Denied: You are not an invited attendee for this event.",
                code: "NOT_AN_ATTENDEE",
            });
        }
        const updatedShare = await prisma_1.prisma.$transaction(async (tx) => {
            const share = await tx.calendarEventShare.upsert({
                where: {
                    eventId_recipientId: { eventId: targetEventId, recipientId: userId },
                },
                update: {
                    rsvpStatus,
                    respondedAt: new Date(),
                },
                create: {
                    eventId: targetEventId,
                    recipientId: userId,
                    permission: metaShare?.permission || "view",
                    rsvpStatus,
                    sharedBy: event.userId,
                    respondedAt: new Date(),
                },
            });
            // Also update description metadata if legacy block exists
            if (event.description && event.description.includes("<!--META:")) {
                const parsed = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(event.description);
                const sIndex = parsed.shares.findIndex((s) => s.recipientId === userId);
                if (sIndex >= 0) {
                    parsed.shares[sIndex].rsvpStatus = rsvpStatus;
                    parsed.shares[sIndex].respondedAt = new Date().toISOString();
                }
                else {
                    parsed.shares.push({
                        recipientId: userId,
                        permission: "view",
                        rsvpStatus,
                        sharedBy: event.userId,
                        createdAt: new Date().toISOString(),
                        respondedAt: new Date().toISOString(),
                    });
                }
                const updatedDesc = (0, calendar_reminder_scheduler_1.serializeCalendarMetadata)(parsed.cleanDescription, parsed.shares, parsed.reminders);
                await tx.calendarEvent.update({
                    where: { id: targetEventId },
                    data: { description: updatedDesc },
                });
            }
            return share;
        });
        // Notify event organizer of attendee RSVP
        const respondentName = req.user?.email?.split("@")[0] || "An attendee";
        try {
            await notification_service_1.NotificationService.createNotification({
                tenantId,
                userId: event.userId,
                title: `Calendar RSVP: ${event.title}`,
                message: `${respondentName} responded "${rsvpStatus}" to "${event.title}".`,
                type: "CALENDAR_RSVP",
                actionUrl: `/calendar?eventId=${targetEventId}`,
                metadata: {
                    eventId: targetEventId,
                    attendeeId: userId,
                    rsvpStatus,
                },
            });
            await pusher_service_1.PusherService.triggerUserEvent(tenantId, event.userId, "calendar:rsvp-updated", {
                eventId: targetEventId,
                recipientId: userId,
                rsvpStatus,
                attendeeName: respondentName,
            });
        }
        catch (notifErr) {
            console.warn(`[calendar.routes] RSVP notification error:`, notifErr.message);
        }
        // Record audit log for RSVP update
        await calendar_audit_service_1.CalendarAuditService.record({
            tenantId,
            actorId: userId,
            actorEmail: req.user?.email,
            action: "RSVP_UPDATE",
            entityId: event.id,
            beforeJson: { attendeeId: userId, rsvpStatus: relationalShare?.rsvpStatus || "pending" },
            afterJson: { attendeeId: userId, rsvpStatus },
            ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip,
            userAgent: req.headers["user-agent"],
        });
        return res.json({
            success: true,
            message: `RSVP updated to ${rsvpStatus}`,
            data: updatedShare,
        });
    }
    catch (error) {
        console.error("Error submitting RSVP:", error);
        return res.status(500).json({ error: error.message || "Failed to submit RSVP" });
    }
});
// DELETE /api/calendar/events/:id - Delete event with recurrenceScope handling (Owner or Admin only)
exports.calendarRouter.delete("/events/:id", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { id } = req.params;
        const rawScope = (typeof req.query?.recurrenceScope === "string" ? req.query.recurrenceScope : undefined) ||
            (typeof req.body?.recurrenceScope === "string" ? req.body.recurrenceScope : undefined);
        const rawOccDate = (typeof req.query?.occurrenceDate === "string" ? req.query.occurrenceDate : undefined) ||
            (typeof req.body?.occurrenceDate === "string" ? req.body.occurrenceDate : undefined);
        const occParsed = parseOccurrenceReference(id);
        if (!occParsed.valid) {
            return res.status(400).json({ error: "Invalid event identifier.", code: "INVALID_OCCURRENCE_ID" });
        }
        const targetEventId = occParsed.masterId;
        const existing = await prisma_1.prisma.calendarEvent.findFirst({
            where: { id: targetEventId, tenantId },
            include: { shares: true },
        });
        if (!existing) {
            return res.status(404).json({ error: "Event not found" });
        }
        if (occParsed.isVirtual && occParsed.derivedOccurrenceDate) {
            if (!existing.recurrenceRule || !isOccurrenceInSeries(existing, occParsed.derivedOccurrenceDate)) {
                return res.status(400).json({
                    error: "Occurrence does not belong to this recurring series.",
                    code: "INVALID_OCCURRENCE_REFERENCE",
                });
            }
        }
        const delActor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(existing.description);
        const delAuth = (0, calendar_auth_1.canUserMutateCalendarEvent)({
            actor: delActor,
            event: existing,
            metaShares: meta.shares,
            action: "delete",
        });
        if (!delAuth.allowed) {
            return res.status(403).json({
                error: delAuth.reason || "Access Denied: You do not have permission to delete this calendar event.",
                code: delAuth.code || "CALENDAR_MUTATION_FORBIDDEN",
            });
        }
        const effectiveScope = rawScope && ["this_occurrence", "this_and_following", "entire_series"].includes(rawScope)
            ? rawScope
            : occParsed.isVirtual && existing.recurrenceRule
                ? "this_occurrence"
                : "entire_series";
        const resolvedOccDate = rawOccDate
            ? new Date(rawOccDate)
            : occParsed.isVirtual
                ? occParsed.derivedOccurrenceDate
                : existing.originalStartTime || undefined;
        if (effectiveScope === "this_occurrence" && existing.recurrenceRule && (resolvedOccDate || existing.startDate)) {
            const origDate = resolvedOccDate && !isNaN(resolvedOccDate.getTime()) ? resolvedOccDate : existing.startDate;
            await prisma_1.prisma.$transaction(async (tx) => {
                const existingExc = await tx.calendarEvent.findFirst({
                    where: { tenantId, recurringSeriesId: existing.id, originalStartTime: origDate },
                });
                if (existingExc) {
                    await tx.calendarEvent.update({
                        where: { id: existingExc.id },
                        data: {
                            status: "deleted",
                            description: `${existingExc.description || ""}\n<!--EXDATE:deleted-->`.trim(),
                            cancelledAt: new Date(),
                            cancelledById: userId,
                        },
                    });
                    await tx.calendarEventReminder?.updateMany?.({
                        where: { eventId: existingExc.id, status: { in: ["pending", "retryable_failure", "processing"] } },
                        data: { status: "failed", nextRetryAt: null, lastError: "Occurrence deleted" },
                    });
                }
                else {
                    const durMs = Math.max(3600000, new Date(existing.endDate).getTime() - new Date(existing.startDate).getTime());
                    await tx.calendarEvent.create({
                        data: {
                            tenantId,
                            userId: existing.userId,
                            title: existing.title,
                            description: `${existing.description || ""}\n<!--EXDATE:deleted-->`.trim(),
                            startDate: origDate,
                            endDate: new Date(origDate.getTime() + durMs),
                            allDay: existing.allDay,
                            category: existing.category,
                            location: existing.location,
                            meetingLink: existing.meetingLink,
                            status: "deleted",
                            visibility: existing.visibility,
                            timezone: existing.timezone,
                            recurringSeriesId: existing.id,
                            originalStartTime: origDate,
                            cancelledAt: new Date(),
                            cancelledById: userId,
                        },
                    });
                }
            });
            await calendar_audit_service_1.CalendarAuditService.record({
                tenantId,
                actorId: userId,
                actorEmail: req.user?.email,
                action: "OCCURRENCE_DELETE",
                entityId: existing.id,
                beforeJson: { seriesId: existing.id, originalStartTime: origDate.toISOString() },
                afterJson: { deletedScope: "this_occurrence" },
                ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip,
                userAgent: req.headers["user-agent"],
            });
            return res.json({ success: true, message: "Occurrence removed successfully", deletedScope: "this_occurrence" });
        }
        if (effectiveScope === "this_and_following" &&
            existing.recurrenceRule &&
            resolvedOccDate &&
            !isNaN(resolvedOccDate.getTime()) &&
            resolvedOccDate.getTime() > existing.startDate.getTime()) {
            const previousSeriesUntil = new Date(resolvedOccDate.getTime() - 1000);
            const parsedRule = calendar_recurrence_service_1.CalendarRecurrenceService.parseRule(existing.recurrenceRule);
            const truncatedRule = parsedRule
                ? calendar_recurrence_service_1.CalendarRecurrenceService.buildRule({
                    frequency: parsedRule.frequency,
                    interval: parsedRule.interval,
                    byDays: parsedRule.byDays,
                    until: previousSeriesUntil,
                })
                : existing.recurrenceRule;
            await prisma_1.prisma.$transaction(async (tx) => {
                await tx.calendarEvent.update({
                    where: { id: existing.id },
                    data: {
                        recurrenceUntil: previousSeriesUntil,
                        recurrenceEndType: "until",
                        recurrenceRule: truncatedRule,
                    },
                });
                await tx.calendarEvent.deleteMany?.({
                    where: {
                        tenantId,
                        recurringSeriesId: existing.id,
                        originalStartTime: { gte: resolvedOccDate },
                    },
                });
            });
            await calendar_audit_service_1.CalendarAuditService.record({
                tenantId,
                actorId: userId,
                actorEmail: req.user?.email,
                action: "RECURRENCE_SERIES_TRUNCATE",
                entityId: existing.id,
                beforeJson: { recurrenceUntil: existing.recurrenceUntil },
                afterJson: { recurrenceUntil: previousSeriesUntil, splitAt: resolvedOccDate.toISOString() },
                ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip,
                userAgent: req.headers["user-agent"],
            });
            return res.json({ success: true, message: "Future occurrences removed successfully", deletedScope: "this_and_following" });
        }
        // entire_series or single non-recurring event: delete child exceptions inside TX (compensating missing onDelete: Cascade on recurringSeriesId)
        await prisma_1.prisma.$transaction(async (tx) => {
            if (existing.recurrenceRule && !existing.recurringSeriesId) {
                await tx.calendarEvent.deleteMany?.({
                    where: {
                        tenantId,
                        recurringSeriesId: existing.id,
                        id: { not: existing.id },
                    },
                });
            }
            await tx.calendarEvent.delete({
                where: { id: existing.id },
            });
        });
        await calendar_audit_service_1.CalendarAuditService.record({
            tenantId,
            actorId: userId,
            actorEmail: req.user?.email,
            action: "EVENT_DELETE",
            entityId: existing.id,
            beforeJson: {
                id: existing.id,
                title: existing.title,
                startDate: existing.startDate,
                endDate: existing.endDate,
                recurrenceRule: existing.recurrenceRule,
                roomId: existing.roomId,
            },
            afterJson: null,
            ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip,
            userAgent: req.headers["user-agent"],
        });
        const recipientIds = new Set();
        existing.shares.forEach((s) => recipientIds.add(s.recipientId));
        meta.shares.forEach((s) => recipientIds.add(s.recipientId));
        for (const rId of recipientIds) {
            try {
                await notification_service_1.NotificationService.createNotification({
                    tenantId,
                    userId: rId,
                    title: `Calendar Event Deleted: ${existing.title}`,
                    message: `The event "${existing.title}" has been permanently removed from the calendar.`,
                    type: "CALENDAR_CANCEL",
                    actionUrl: `/calendar`,
                    metadata: { eventId: id },
                });
                await pusher_service_1.PusherService.triggerUserEvent(tenantId, rId, "calendar:event-deleted", {
                    eventId: id,
                    title: existing.title,
                });
            }
            catch (err) {
                console.warn(`[calendar.routes] Delete notification error:`, err.message);
            }
        }
        return res.json({ success: true, message: "Event deleted successfully", deletedScope: "entire_series" });
    }
    catch (error) {
        console.error("Error deleting calendar event:", error);
        return res.status(500).json({ error: error.message || "Failed to delete calendar event" });
    }
});
// POST /api/calendar/events/:id/share - Add/update recipient share
exports.calendarRouter.post("/events/:id/share", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { id } = req.params;
        const { recipientId, permission = "view" } = req.body;
        if (!recipientId || !recipientId.trim()) {
            return res.status(400).json({ error: "recipientId is required" });
        }
        const occParsed = parseOccurrenceReference(id);
        if (!occParsed.valid) {
            return res.status(400).json({ error: "Invalid event identifier.", code: "INVALID_OCCURRENCE_ID" });
        }
        const targetEventId = occParsed.masterId;
        const event = await prisma_1.prisma.calendarEvent.findFirst({
            where: { id: targetEventId, tenantId },
            include: { shares: true },
        });
        if (!event) {
            return res.status(404).json({ error: "Calendar event not found" });
        }
        const shareActor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(event.description);
        const shareAuth = (0, calendar_auth_1.canUserMutateCalendarEvent)({
            actor: shareActor,
            event,
            metaShares: meta.shares,
            action: "share",
        });
        if (!shareAuth.allowed) {
            return res.status(403).json({
                error: shareAuth.reason || "Access Denied: Only event organizer or administrator can share this event.",
                code: shareAuth.code || "CALENDAR_MUTATION_FORBIDDEN",
            });
        }
        // Tenant boundary & canonical User.id resolution (supports User.id or Employee.id, rejects "all" & cross-tenant IDs)
        let canonicalList;
        try {
            canonicalList = await (0, calendar_feed_helpers_1.resolveCanonicalShareRecipients)(prisma_1.prisma, tenantId, [
                { recipientId, permission },
            ]);
        }
        catch (shareErr) {
            if (shareErr instanceof calendar_feed_helpers_1.CalendarFeedValidationError) {
                return res.status(shareErr.statusCode).json({ error: shareErr.message, code: shareErr.code });
            }
            throw shareErr;
        }
        const canonicalRecipientId = canonicalList[0]?.recipientId;
        if (!canonicalRecipientId) {
            return res.status(400).json({ error: "recipientId is required" });
        }
        const perm = canonicalList[0].permission;
        const existingIndex = meta.shares.findIndex((s) => s.recipientId === canonicalRecipientId);
        if (existingIndex >= 0) {
            meta.shares[existingIndex].permission = perm;
        }
        else {
            meta.shares.push({
                recipientId: canonicalRecipientId,
                permission: perm,
                rsvpStatus: "pending",
                sharedBy: userId,
                createdAt: new Date().toISOString(),
            });
        }
        const newDescription = (0, calendar_reminder_scheduler_1.serializeCalendarMetadata)(meta.cleanDescription, meta);
        await prisma_1.prisma.$transaction(async (tx) => {
            await tx.calendarEventShare.upsert({
                where: {
                    eventId_recipientId: { eventId: event.id, recipientId: canonicalRecipientId },
                },
                update: {
                    permission: perm,
                },
                create: {
                    eventId: event.id,
                    recipientId: canonicalRecipientId,
                    permission: perm,
                    rsvpStatus: "pending",
                    sharedBy: userId,
                },
            });
            await tx.calendarEvent.update({
                where: { id: event.id },
                data: { description: newDescription },
            });
        });
        await calendar_audit_service_1.CalendarAuditService.record({
            tenantId,
            actorId: userId,
            actorEmail: req.user?.email,
            action: "SHARE_ADD",
            entityId: event.id,
            afterJson: { recipientId: canonicalRecipientId, permission: perm },
            ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip,
            userAgent: req.headers["user-agent"],
        });
        try {
            await notification_service_1.NotificationService.createNotification({
                tenantId,
                userId: canonicalRecipientId,
                title: `Calendar Event Shared: ${event.title}`,
                message: `You were granted ${perm === "edit" ? "Edit" : "View"} access to "${event.title}".`,
                type: "CALENDAR_SHARE",
                actionUrl: `/calendar?eventId=${event.id}`,
                metadata: { eventId: event.id, permission: perm },
            });
            await pusher_service_1.PusherService.triggerUserEvent(tenantId, canonicalRecipientId, "calendar:event-shared", {
                eventId: event.id,
                title: event.title,
                permission: perm,
            });
        }
        catch (notifErr) {
            console.warn(`[calendar.routes] Share notification error:`, notifErr.message);
        }
        return res.json({ success: true, message: "Event shared successfully", shares: meta.shares });
    }
    catch (error) {
        console.error("Error sharing calendar event:", error);
        return res.status(500).json({ error: error.message || "Failed to share calendar event" });
    }
});
// DELETE /api/calendar/events/:id/share/:recipientId - Revoke recipient access
exports.calendarRouter.delete("/events/:id/share/:recipientId", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { id, recipientId } = req.params;
        const occParsed = parseOccurrenceReference(id);
        if (!occParsed.valid) {
            return res.status(400).json({ error: "Invalid event identifier.", code: "INVALID_OCCURRENCE_ID" });
        }
        const targetEventId = occParsed.masterId;
        const event = await prisma_1.prisma.calendarEvent.findFirst({
            where: { id: targetEventId, tenantId },
            include: { shares: true },
        });
        if (!event) {
            return res.status(404).json({ error: "Calendar event not found" });
        }
        const revokeActor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(event.description);
        const revokeAuth = (0, calendar_auth_1.canUserMutateCalendarEvent)({
            actor: revokeActor,
            event,
            metaShares: meta.shares,
            action: "share",
        });
        if (!revokeAuth.allowed) {
            return res.status(403).json({
                error: revokeAuth.reason || "Access Denied: Only event organizer or administrator can revoke sharing.",
                code: revokeAuth.code || "CALENDAR_MUTATION_FORBIDDEN",
            });
        }
        meta.shares = meta.shares.filter((s) => s.recipientId !== recipientId);
        const newDescription = (0, calendar_reminder_scheduler_1.serializeCalendarMetadata)(meta.cleanDescription, meta);
        await prisma_1.prisma.$transaction(async (tx) => {
            await tx.calendarEventShare.deleteMany({
                where: { eventId: event.id, recipientId },
            });
            await tx.calendarEvent.update({
                where: { id: event.id },
                data: { description: newDescription },
            });
        });
        // Record audit log for share revocation
        await calendar_audit_service_1.CalendarAuditService.record({
            tenantId,
            actorId: userId,
            actorEmail: req.user?.email,
            action: "SHARE_REVOKE",
            entityId: event.id,
            beforeJson: { recipientId },
            ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip,
            userAgent: req.headers["user-agent"],
        });
        try {
            await pusher_service_1.PusherService.triggerUserEvent(tenantId, recipientId, "calendar:event-unshared", {
                eventId: id,
                title: event.title,
            });
        }
        catch (notifErr) {
            console.warn(`[calendar.routes] Revoke share notification error:`, notifErr.message);
        }
        return res.json({ success: true, message: "Share revoked successfully", shares: meta.shares });
    }
    catch (error) {
        console.error("Error revoking calendar share:", error);
        return res.status(500).json({ error: error.message || "Failed to revoke calendar share" });
    }
});
// ==========================================
// PHASE 3 EXTENSIONS: ROOMS, CONFLICTS, RECURRENCE PREVIEW, AUDIT LOGS, ICS EXPORT
// ==========================================
// GET /api/calendar/rooms - Active meeting rooms for booking and conflict check
exports.calendarRouter.get("/rooms", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        let rooms = await prisma_1.prisma.meetingRoom.findMany({
            where: { tenantId, isActive: true },
            orderBy: { name: "asc" },
            take: (0, pagination_1.resolveSafeTake)(req),
        });
        if (rooms.length === 0) {
            // Seed initial default rooms if none exist
            const defaults = [
                { name: "Executive Boardroom", capacity: 20, location: "Floor 4, West Wing", amenities: "Video Conferencing, 4K Display, Whiteboard, Polycom" },
                { name: "Conference Room Alpha", capacity: 12, location: "Floor 3, East Wing", amenities: "Smart TV, Web camera, Conference Phone" },
                { name: "Focus & Huddle Room 1", capacity: 4, location: "Floor 2, Pod B", amenities: "Display Screen, Whiteboard" },
            ];
            for (const d of defaults) {
                try {
                    await prisma_1.prisma.meetingRoom.create({
                        data: {
                            tenantId,
                            name: d.name,
                            capacity: d.capacity,
                            location: d.location,
                            amenities: d.amenities,
                            isActive: true,
                        },
                    });
                }
                catch (seedErr) {
                    if (seedErr?.code !== "P2002")
                        throw seedErr;
                }
            }
            rooms = await prisma_1.prisma.meetingRoom.findMany({
                where: { tenantId, isActive: true },
                orderBy: { name: "asc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            });
        }
        return res.json({ success: true, data: rooms });
    }
    catch (error) {
        console.error("Error fetching meeting rooms:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch meeting rooms" });
    }
});
// POST /api/calendar/check-conflicts - Validate attendee and room availability
exports.calendarRouter.post("/check-conflicts", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { startDate, endDate, attendeeIds, roomId, excludeEventId } = req.body;
        if (!startDate || !endDate) {
            return res.status(400).json({ error: "startDate and endDate are required" });
        }
        const conflicts = await calendar_conflict_service_1.CalendarConflictService.checkConflicts({
            tenantId,
            callerUserId: userId,
            startDate: new Date(startDate),
            endDate: new Date(endDate),
            attendeeIds: Array.isArray(attendeeIds) ? attendeeIds : [],
            roomId: roomId || undefined,
            excludeEventId: excludeEventId || undefined,
        });
        return res.json({ success: true, data: conflicts });
    }
    catch (error) {
        if (error instanceof calendar_conflict_service_1.CalendarConflictValidationError) {
            return res.status(error.statusCode).json({ error: error.message, code: error.code });
        }
        console.error("Error checking calendar conflicts:", error);
        return res.status(500).json({ error: error.message || "Failed to check calendar conflicts" });
    }
});
// POST /api/calendar/recurrence/preview - Preview occurrence dates for recurrence rules
exports.calendarRouter.post("/recurrence/preview", async (req, res) => {
    try {
        const { startDate, recurrenceRule, rule, recurrenceEndType, recurrenceCount, recurrenceUntil, count, maxOccurrences, timezone } = req.body;
        const effectiveRule = recurrenceRule || rule;
        if (!startDate || !effectiveRule) {
            return res.status(400).json({ error: "startDate and recurrenceRule are required" });
        }
        const parsedStart = new Date(startDate);
        if (isNaN(parsedStart.getTime())) {
            return res.status(400).json({ error: "Invalid startDate format.", code: "INVALID_DATE" });
        }
        if (recurrenceUntil !== undefined && recurrenceUntil !== null && recurrenceUntil !== "") {
            const parsedUntil = new Date(recurrenceUntil);
            if (isNaN(parsedUntil.getTime())) {
                return res.status(400).json({ error: "Invalid recurrenceUntil date format.", code: "INVALID_DATE" });
            }
        }
        if (timezone !== undefined && (typeof timezone !== "string" || !(0, calendar_timezone_1.isValidIanaTimezone)(timezone))) {
            return res.status(400).json({ error: "Invalid IANA timezone identifier.", code: "INVALID_TIMEZONE" });
        }
        if (!calendar_recurrence_service_1.CalendarRecurrenceService.parseRule(String(effectiveRule))) {
            return res.status(400).json({ error: "Invalid recurrenceRule syntax.", code: "INVALID_RECURRENCE_RULE" });
        }
        let previewTz = typeof timezone === "string" && timezone.trim() ? timezone.trim() : undefined;
        if (!previewTz && req.user?.tenantId) {
            try {
                const tenantRec = await prisma_1.prisma.tenant?.findUnique?.({
                    where: { id: req.user.tenantId },
                    select: { timezone: true },
                });
                previewTz = tenantRec?.timezone;
            }
            catch { }
        }
        const occurrences = calendar_recurrence_service_1.CalendarRecurrenceService.previewOccurrences({
            startDate: parsedStart,
            recurrenceRule: String(effectiveRule),
            recurrenceEndType: recurrenceEndType || undefined,
            recurrenceCount: recurrenceCount ? Number(recurrenceCount) : undefined,
            recurrenceUntil: recurrenceUntil ? new Date(recurrenceUntil) : undefined,
            count: maxOccurrences ? Number(maxOccurrences) : (count ? Number(count) : 20),
            timezone: (0, calendar_timezone_1.resolveEffectiveTimezone)(previewTz, undefined, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE),
        });
        return res.json({ success: true, data: { occurrences, count: occurrences.length } });
    }
    catch (error) {
        console.error("Error previewing recurrence:", error);
        return res.status(500).json({ error: error.message || "Failed to preview recurrence" });
    }
});
// GET /api/calendar/events/:id/audit-logs - Retrieve audit trail for an event
exports.calendarRouter.get("/events/:id/audit-logs", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { id } = req.params;
        const occParsed = parseOccurrenceReference(id);
        if (!occParsed.valid) {
            return res.status(400).json({ error: "Invalid event identifier.", code: "INVALID_OCCURRENCE_ID" });
        }
        const masterId = occParsed.masterId;
        const event = await prisma_1.prisma.calendarEvent.findFirst({
            where: { id: masterId, tenantId },
            include: { shares: true },
        });
        if (!event) {
            return res.status(404).json({ error: "Event not found" });
        }
        const auditActor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(event.description);
        const auditAuth = (0, calendar_auth_1.canUserMutateCalendarEvent)({
            actor: auditActor,
            event,
            metaShares: meta.shares,
            action: "audit",
        });
        if (!auditAuth.allowed) {
            return res.status(403).json({
                error: auditAuth.reason || "Access Denied: Only event organizer or administrator can inspect audit history.",
                code: auditAuth.code || "CALENDAR_MUTATION_FORBIDDEN",
            });
        }
        const auditLogs = await calendar_audit_service_1.CalendarAuditService.getEventAuditLogs(tenantId, masterId);
        return res.json({ success: true, data: auditLogs });
    }
    catch (error) {
        console.error("Error fetching event audit logs:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch event audit logs" });
    }
});
class CalendarExportAccessError extends Error {
    statusCode;
    code;
    constructor(message, statusCode, code) {
        super(message);
        this.name = "CalendarExportAccessError";
        this.statusCode = statusCode;
        this.code = code;
    }
}
async function collectAuthorizedExportEvents(req) {
    const tenantId = req.user.tenantId;
    const userId = req.user.userId || req.user.id;
    const { startDate, endDate, category } = req.query;
    const actor = await (0, calendar_auth_1.resolveCalendarActor)(req);
    if (actor.isExplicitlyDenied("hrm.events.view")) {
        throw new CalendarExportAccessError("Forbidden: Viewing and exporting calendar events is explicitly denied for your account.", 403, "RBAC_EXPLICIT_DENY");
    }
    let windowStart;
    let windowEnd;
    if (startDate || endDate) {
        const validated = (0, calendar_feed_helpers_1.validateCalendarDateWindow)(startDate, endDate);
        windowStart = validated.windowStart || new Date(Date.now() - 30 * 86400000);
        windowEnd = validated.windowEnd || new Date(Date.now() + 180 * 86400000);
    }
    else {
        windowStart = new Date(Date.now() - 30 * 86400000);
        windowEnd = new Date(Date.now() + 180 * 86400000);
    }
    const { teamUserIds } = await (0, calendar_auth_1.resolveTeamMemberUserIds)(tenantId, userId, actor.roles);
    const hasOrgTeamBroadAccess = actor.isAdminOrHrAdmin ||
        actor.hasAnyPermission(["hrm.events.manage_all", "hrm.events.view_calendar", "hrm.events.manage"]);
    const visibilityOrFilters = [
        { userId },
        { visibility: "organization" },
        { category: { in: ["organization", "company", "all-hands", "holiday"] } },
        { shares: { some: { recipientId: userId } } },
        { description: { contains: `[SharedWith:${userId}]` } },
    ];
    if (hasOrgTeamBroadAccess) {
        visibilityOrFilters.push({ visibility: { not: "private" } });
    }
    else if (teamUserIds.size > 0) {
        visibilityOrFilters.push({
            AND: [{ visibility: "team" }, { userId: { in: Array.from(teamUserIds) } }],
        });
    }
    const baseWhereWithoutWindow = {
        tenantId,
        status: { not: "cancelled" },
        OR: visibilityOrFilters,
    };
    if (category && category !== "all") {
        baseWhereWithoutWindow.category = String(category);
    }
    const whereClause = {
        ...baseWhereWithoutWindow,
        startDate: { lte: windowEnd },
        endDate: { gte: windowStart },
    };
    const eventInclude = {
        shares: true,
        user: { select: { email: true, profile: { select: { fullName: true } } } },
        room: { select: { name: true, location: true } },
    };
    const inWindowEvents = await prisma_1.prisma.calendarEvent.findMany({
        where: whereClause,
        include: eventInclude,
        orderBy: { startDate: "asc" },
        take: 1000,
    });
    const combinedEvents = [...inWindowEvents];
    const seenIds = new Set(combinedEvents.map((e) => e.id));
    // Include recurring masters starting before windowStart whose series overlaps windowStart..windowEnd
    const priorMasters = await prisma_1.prisma.calendarEvent.findMany({
        where: {
            ...baseWhereWithoutWindow,
            recurringSeriesId: null,
            recurrenceRule: { not: null },
            startDate: { lte: windowEnd },
            ...(combinedEvents.length > 0 ? { id: { notIn: Array.from(seenIds) } } : {}),
            AND: [
                {
                    OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: windowStart } }],
                },
            ],
        },
        include: eventInclude,
        orderBy: { startDate: "asc" },
        take: 250,
    });
    for (const m of priorMasters || []) {
        if (!m?.id || seenIds.has(m.id))
            continue;
        if (!m.recurrenceRule || m.recurringSeriesId)
            continue;
        if (m.recurrenceUntil && new Date(m.recurrenceUntil).getTime() < windowStart.getTime())
            continue;
        if (new Date(m.startDate).getTime() > windowEnd.getTime())
            continue;
        seenIds.add(m.id);
        combinedEvents.push(m);
    }
    const exportEvents = [];
    for (const ev of combinedEvents) {
        const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(ev.description);
        if (!(0, calendar_auth_1.canUserAccessCalendarEvent)({
            event: ev,
            metaShares: meta.shares,
            actor,
            teamMemberUserIds: teamUserIds,
        })) {
            continue;
        }
        exportEvents.push({
            ...ev,
            organizerName: ev.user?.profile?.fullName || ev.user?.email || undefined,
            organizerEmail: ev.user?.email || undefined,
        });
    }
    const canExportTodos = (!category || category === "all" || category === "todo" || category === "task") &&
        !actor.isExplicitlyDenied("hrm.todo.view");
    if (canExportTodos) {
        try {
            const emp = await prisma_1.prisma.employee.findFirst({
                where: { tenantId, userId },
                select: { id: true },
            });
            const currentEmpId = emp?.id;
            // Strict per-user privacy: Admins/HR never receive colleagues' personal WorkspaceTodos
            const participantFilters = [
                { userId },
                { description: { contains: `[Assignee:${userId}]` } },
                { description: { contains: `<!--TODO_META:` } },
            ];
            if (currentEmpId) {
                participantFilters.push({ description: { contains: `[Assignee:${currentEmpId}]` } });
            }
            const todos = await prisma_1.prisma.workspaceTodo.findMany({
                where: {
                    tenantId,
                    OR: participantFilters,
                },
                include: {
                    user: { select: { email: true, profile: { select: { fullName: true } } } },
                },
                take: 250,
            });
            for (const t of todos) {
                const meta = (0, todos_routes_1.parseTodoMeta)(t.description);
                if (meta.isTrash || meta.isArchived || meta.status === "cancelled") {
                    continue;
                }
                const isOwner = String(t.userId) === String(userId);
                const allAssignees = [
                    ...(Array.isArray(meta.assignees) ? meta.assignees : []),
                    ...(meta.assignee ? [meta.assignee] : []),
                ];
                const isAssigned = allAssignees.some((a) => {
                    const aId = String(a?.id || "").trim();
                    const aUserId = String(a?.userId || "").trim();
                    const aEmpId = String(a?.employeeId || "").trim();
                    if (aId === userId || aUserId === userId)
                        return true;
                    if (currentEmpId && (aId === currentEmpId || aEmpId === currentEmpId))
                        return true;
                    return false;
                });
                if (!isOwner && !isAssigned) {
                    continue;
                }
                let taskStartDate = meta.startDate ? new Date(meta.startDate) : null;
                let taskEndDate = t.dueDate ? new Date(t.dueDate) : null;
                if (taskStartDate && isNaN(taskStartDate.getTime()))
                    taskStartDate = null;
                if (taskEndDate && isNaN(taskEndDate.getTime()))
                    taskEndDate = null;
                if (!taskStartDate && !taskEndDate)
                    continue;
                if (!taskStartDate && taskEndDate)
                    taskStartDate = taskEndDate;
                if (taskStartDate && !taskEndDate)
                    taskEndDate = taskStartDate;
                if (taskStartDate.getTime() > taskEndDate.getTime())
                    continue;
                if (taskEndDate.getTime() < windowStart.getTime() || taskStartDate.getTime() > windowEnd.getTime())
                    continue;
                exportEvents.push({
                    id: `todo-${t.id}`,
                    title: `Task: ${t.title}`,
                    description: meta.cleanDescription || undefined,
                    startDate: taskStartDate,
                    endDate: taskEndDate,
                    allDay: true,
                    visibility: "private",
                    organizerName: t.user?.profile?.fullName || t.user?.email || "Assigner",
                    organizerEmail: t.user?.email,
                });
            }
        }
        catch { }
    }
    let tenantTimezone = calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE;
    try {
        const tenantRec = await prisma_1.prisma.tenant?.findUnique?.({
            where: { id: tenantId },
            select: { timezone: true },
        });
        tenantTimezone = (0, calendar_timezone_1.resolveEffectiveTimezone)(tenantRec?.timezone, undefined, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
    }
    catch { }
    return { tenantId, tenantTimezone, exportEvents };
}
// GET /api/calendar/export/ics - Export authorized calendar events to RFC 5545 .ics
exports.calendarRouter.get("/export/ics", async (req, res) => {
    try {
        const { tenantId, tenantTimezone, exportEvents } = await collectAuthorizedExportEvents(req);
        const icsContent = calendar_export_service_1.CalendarExportService.generateIcs(exportEvents, {
            calendarName: "MasterHRMS Calendar",
            tenantId,
            timezone: tenantTimezone,
        });
        res.setHeader("Content-Type", "text/calendar; charset=utf-8");
        res.setHeader("Content-Disposition", 'attachment; filename="masterhrms-calendar.ics"');
        return res.send(icsContent);
    }
    catch (error) {
        if (error instanceof CalendarExportAccessError || error instanceof calendar_feed_helpers_1.CalendarFeedValidationError) {
            return res.status(error.statusCode).json({ error: error.message, code: error.code });
        }
        console.error("Error exporting calendar ics:", error);
        return res.status(500).json({ error: error.message || "Failed to export calendar" });
    }
});
// GET /api/calendar/export/google-csv - Export authorized calendar events in Google Calendar CSV import format
exports.calendarRouter.get("/export/google-csv", async (req, res) => {
    try {
        const { tenantTimezone, exportEvents } = await collectAuthorizedExportEvents(req);
        const csvContent = calendar_export_service_1.CalendarExportService.generateGoogleCsv(exportEvents, {
            timezone: tenantTimezone,
        });
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", 'attachment; filename="masterhrms-google-calendar.csv"');
        return res.send(csvContent);
    }
    catch (error) {
        if (error instanceof CalendarExportAccessError || error instanceof calendar_feed_helpers_1.CalendarFeedValidationError) {
            return res.status(error.statusCode).json({ error: error.message, code: error.code });
        }
        console.error("Error exporting Google Calendar CSV:", error);
        return res.status(500).json({ error: error.message || "Failed to export Google Calendar CSV" });
    }
});
// GET /api/calendar/events/:id/export/ics - Export single event to RFC 5545 .ics
exports.calendarRouter.get("/events/:id/export/ics", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const { id } = req.params;
        const actor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        if (actor.isExplicitlyDenied("hrm.events.view")) {
            return res.status(403).json({
                error: "Forbidden: Exporting calendar events is explicitly denied for your account.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const { teamUserIds } = await (0, calendar_auth_1.resolveTeamMemberUserIds)(tenantId, userId, actor.roles);
        const occParsed = parseOccurrenceReference(id);
        if (!occParsed.valid) {
            return res.status(400).json({ error: "Invalid event identifier.", code: "INVALID_OCCURRENCE_ID" });
        }
        const event = await prisma_1.prisma.calendarEvent.findFirst({
            where: {
                id: occParsed.masterId,
                tenantId,
            },
            include: {
                shares: true,
                user: { select: { email: true, profile: { select: { fullName: true } } } },
                room: { select: { name: true, location: true } },
            },
        });
        if (!event) {
            return res.status(404).json({ error: "Event not found or access denied" });
        }
        const exportMeta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(event.description);
        if (!(0, calendar_auth_1.canUserAccessCalendarEvent)({
            event,
            metaShares: exportMeta.shares,
            actor,
            teamMemberUserIds: teamUserIds,
        })) {
            return res.status(404).json({ error: "Event not found or access denied" });
        }
        let tenantTimezone = calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE;
        try {
            const tenantRec = await prisma_1.prisma.tenant?.findUnique?.({
                where: { id: tenantId },
                select: { timezone: true },
            });
            tenantTimezone = (0, calendar_timezone_1.resolveEffectiveTimezone)(tenantRec?.timezone, undefined, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
        }
        catch { }
        const icsContent = calendar_export_service_1.CalendarExportService.generateIcs([event], {
            calendarName: event.title,
            tenantId,
            timezone: (0, calendar_timezone_1.resolveEffectiveTimezone)(event.timezone, tenantTimezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE),
        });
        res.setHeader("Content-Type", "text/calendar; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="event-${event.id}.ics"`);
        return res.send(icsContent);
    }
    catch (error) {
        console.error("Error exporting single event ics:", error);
        return res.status(500).json({ error: error.message || "Failed to export event" });
    }
});
// Internal & Admin /reminders/process-due handler is mounted pre-auth above requireAuth so external cron invocations are never rejected before secret verification.
// ==========================================
// BULK .ICS CALENDAR IMPORT (CAL-DEF-005 — Built-in Free Calendar Feature on ALL Plans)
// ==========================================
// POST /api/calendar/import/ics - Import RFC 5545 .ics via JSON { icsContent, category?, defaultTimezone?, visibility?, dryRun? } or multipart/form-data file upload
exports.calendarRouter.post("/import/ics", maybeParseIcsMultipart, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const actor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        if (actor.isExplicitlyDenied("hrm.events.create")) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Importing calendar events is explicitly denied for your account.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const files = Array.isArray(req.files)
            ? req.files
            : req.file
                ? [req.file]
                : [];
        const uploadedFile = files.find((f) => f.fieldname === "file" || f.fieldname === "icsFile") || files[0];
        const body = req.body || {};
        const icsContent = uploadedFile
            ? uploadedFile.buffer.toString("utf8")
            : typeof body.icsContent === "string"
                ? body.icsContent
                : typeof body.ics === "string"
                    ? body.ics
                    : "";
        const dryRun = body.dryRun === true ||
            body.dryRun === "true" ||
            String(req.query.dryRun || "").toLowerCase() === "true";
        const result = await ics_import_service_1.IcsImportService.importIcsEvents({
            tenantId,
            userId,
            icsContent,
            category: typeof body.category === "string" ? body.category : undefined,
            defaultTimezone: typeof body.defaultTimezone === "string" ? body.defaultTimezone : undefined,
            visibility: body.visibility === "private" ||
                body.visibility === "team" ||
                body.visibility === "organization"
                ? body.visibility
                : undefined,
            dryRun,
        });
        return res.status(dryRun ? 200 : 201).json({
            success: true,
            ...result,
            data: result,
        });
    }
    catch (error) {
        if (error instanceof ics_import_service_1.IcsImportError) {
            return res.status(error.statusCode).json({
                success: false,
                code: error.code,
                error: error.message,
                ...(error.details ? { details: error.details } : {}),
            });
        }
        console.error("Error importing .ics calendar:", error);
        return res.status(500).json({
            success: false,
            code: "ICS_IMPORT_FAILED",
            error: error?.message || "Failed to import .ics calendar",
        });
    }
});
// ==========================================
// TWO-WAY EXTERNAL CALENDAR SYNC (Wave 6.1 — Google Calendar v3, Outlook Graph, Apple iCloud CalDAV)
// ==========================================
// GET /api/calendar/external-sync/providers - Unified real status for all 3 external providers
exports.calendarRouter.get("/external-sync/providers", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const actor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        if (actor.isExplicitlyDenied("hrm.events.view")) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Viewing calendar sync status is explicitly denied for your account.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const providers = await external_calendar_sync_service_1.ExternalCalendarSyncService.getAllProvidersStatus({
            tenantId,
            userId,
            isSuperAdmin: actor.isSuperAdmin,
        });
        return res.json({ success: true, data: providers, providers });
    }
    catch (error) {
        return handleExternalCalendarSyncError(res, error, "Failed to fetch external calendar providers status");
    }
});
// Helper to mount Google & Outlook OAuth sync route sets identically with strict add-on entitlement gating
function mountOAuthCalendarSyncRoutes(params) {
    const { provider, prefix, entitlement } = params;
    exports.calendarRouter.get(`${prefix}/status`, (0, entitlements_1.requireEntitlement)(entitlement), async (req, res) => {
        try {
            const tenantId = req.user.tenantId;
            const userId = req.user.userId || req.user.id;
            const status = await external_calendar_sync_service_1.ExternalCalendarSyncService.getProviderStatus({
                tenantId,
                userId,
                provider,
                entitledOverride: true,
            });
            return res.json({
                success: true,
                implemented: true,
                ...status,
                lastSyncedAt: status.lastSyncAt,
                data: status,
            });
        }
        catch (error) {
            return handleExternalCalendarSyncError(res, error, `Failed to read ${provider} calendar sync status`);
        }
    });
    exports.calendarRouter.post(`${prefix}/connect`, (0, entitlements_1.requireEntitlement)(entitlement), async (req, res) => {
        try {
            const tenantId = req.user.tenantId;
            const userId = req.user.userId || req.user.id;
            const actor = await (0, calendar_auth_1.resolveCalendarActor)(req);
            if (actor.isExplicitlyDenied("hrm.events.create")) {
                return res.status(403).json({
                    success: false,
                    error: "Forbidden: Calendar sync connection is explicitly denied for your account.",
                    code: "RBAC_EXPLICIT_DENY",
                });
            }
            const data = await external_calendar_sync_service_1.ExternalCalendarSyncService.createOAuthConnectUrl({
                tenantId,
                userId,
                provider,
                redirectUri: typeof req.body?.redirectUri === "string" ? req.body.redirectUri : undefined,
                returnPath: typeof req.body?.returnPath === "string" ? req.body.returnPath : undefined,
                req,
            });
            return res.json({ success: true, data });
        }
        catch (error) {
            return handleExternalCalendarSyncError(res, error, `Failed to initiate ${provider} calendar OAuth connection`);
        }
    });
    exports.calendarRouter.post(`${prefix}/callback`, (0, entitlements_1.requireEntitlement)(entitlement), async (req, res) => {
        try {
            const tenantId = req.user.tenantId;
            const userId = req.user.userId || req.user.id;
            const code = typeof req.body?.code === "string" ? req.body.code : "";
            const state = typeof req.body?.state === "string" ? req.body.state : "";
            const data = await external_calendar_sync_service_1.ExternalCalendarSyncService.handleOAuthCallback({
                provider,
                code,
                state,
                expectedTenantId: tenantId,
                expectedUserId: userId,
                verifyEntitlement: false, // Already enforced by requireEntitlement middleware
            });
            return res.json({ success: true, data });
        }
        catch (error) {
            return handleExternalCalendarSyncError(res, error, `Failed to complete ${provider} calendar OAuth callback`);
        }
    });
    exports.calendarRouter.post(prefix, (0, entitlements_1.requireEntitlement)(entitlement), async (req, res) => {
        try {
            const tenantId = req.user.tenantId;
            const userId = req.user.userId || req.user.id;
            const actor = await (0, calendar_auth_1.resolveCalendarActor)(req);
            if (actor.isExplicitlyDenied("hrm.events.create")) {
                return res.status(403).json({
                    success: false,
                    error: "Forbidden: Calendar sync is explicitly denied for your account.",
                    code: "RBAC_EXPLICIT_DENY",
                });
            }
            const rawStrategy = String(req.body?.conflictStrategy || "newest_wins").trim();
            const conflictStrategy = rawStrategy === "remote_wins" || rawStrategy === "local_wins"
                ? rawStrategy
                : "newest_wins";
            const result = await external_calendar_sync_service_1.ExternalCalendarSyncService.syncProvider({
                tenantId,
                userId,
                provider,
                conflictStrategy,
            });
            return res.json({
                success: true,
                implemented: true,
                ...result,
                data: result,
            });
        }
        catch (error) {
            return handleExternalCalendarSyncError(res, error, `Failed to synchronize ${provider} calendar`);
        }
    });
    exports.calendarRouter.post(`${prefix}/disconnect`, (0, entitlements_1.requireEntitlement)(entitlement), async (req, res) => {
        try {
            const tenantId = req.user.tenantId;
            const userId = req.user.userId || req.user.id;
            const data = await external_calendar_sync_service_1.ExternalCalendarSyncService.disconnectProvider({
                tenantId,
                userId,
                provider,
            });
            return res.json({ success: true, data });
        }
        catch (error) {
            return handleExternalCalendarSyncError(res, error, `Failed to disconnect ${provider} calendar`);
        }
    });
}
mountOAuthCalendarSyncRoutes({
    provider: "google",
    prefix: "/google-sync",
    entitlement: "google-calendar",
});
mountOAuthCalendarSyncRoutes({
    provider: "outlook",
    prefix: "/outlook-sync",
    entitlement: "outlook-calendar",
});
// iOS / Apple iCloud CalDAV sync endpoints (gated strictly on 'ios-calendar' add-on)
exports.calendarRouter.get("/ios-sync/status", (0, entitlements_1.requireEntitlement)("ios-calendar"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const status = await external_calendar_sync_service_1.ExternalCalendarSyncService.getProviderStatus({
            tenantId,
            userId,
            provider: "ios",
            entitledOverride: true,
        });
        return res.json({
            success: true,
            implemented: true,
            ...status,
            lastSyncedAt: status.lastSyncAt,
            data: status,
        });
    }
    catch (error) {
        return handleExternalCalendarSyncError(res, error, "Failed to read iOS CalDAV sync status");
    }
});
exports.calendarRouter.post("/ios-sync/connect", (0, entitlements_1.requireEntitlement)("ios-calendar"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const actor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        if (actor.isExplicitlyDenied("hrm.events.create")) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Calendar sync connection is explicitly denied for your account.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const data = await external_calendar_sync_service_1.ExternalCalendarSyncService.connectIosCaldav({
            tenantId,
            userId,
            appleId: String(req.body?.appleId || req.body?.email || ""),
            appSpecificPassword: String(req.body?.appSpecificPassword || req.body?.password || ""),
            caldavUrl: typeof req.body?.caldavUrl === "string" ? req.body.caldavUrl : undefined,
        });
        return res.json({ success: true, data });
    }
    catch (error) {
        return handleExternalCalendarSyncError(res, error, "Failed to connect iOS CalDAV account");
    }
});
exports.calendarRouter.post("/ios-sync", (0, entitlements_1.requireEntitlement)("ios-calendar"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const actor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        if (actor.isExplicitlyDenied("hrm.events.create")) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Calendar sync is explicitly denied for your account.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const rawStrategy = String(req.body?.conflictStrategy || "newest_wins").trim();
        const conflictStrategy = rawStrategy === "remote_wins" || rawStrategy === "local_wins"
            ? rawStrategy
            : "newest_wins";
        const result = await external_calendar_sync_service_1.ExternalCalendarSyncService.syncProvider({
            tenantId,
            userId,
            provider: "ios",
            conflictStrategy,
        });
        return res.json({
            success: true,
            implemented: true,
            ...result,
            data: result,
        });
    }
    catch (error) {
        return handleExternalCalendarSyncError(res, error, "Failed to synchronize iOS CalDAV calendar");
    }
});
exports.calendarRouter.post("/ios-sync/disconnect", (0, entitlements_1.requireEntitlement)("ios-calendar"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.userId || req.user.id;
        const data = await external_calendar_sync_service_1.ExternalCalendarSyncService.disconnectProvider({
            tenantId,
            userId,
            provider: "ios",
        });
        return res.json({ success: true, data });
    }
    catch (error) {
        return handleExternalCalendarSyncError(res, error, "Failed to disconnect iOS CalDAV account");
    }
});
// ==========================================
// AUTHENTICATED APPOINTMENT BOOKING TYPES & APPOINTMENTS (Included in All Plans — Admin/HR/Booking Manager RBAC)
// ==========================================
const BOOKING_ADMIN_GUARD = (0, calendar_auth_1.requireCalendarAdmin)({
    permissions: CALENDAR_ADMIN_PERMISSIONS,
    allowHrAdmin: true,
    deniedMessage: "Access Denied: Administrative or Booking management permissions are required.",
});
const CONFERENCING_CONFIG_GUARD = (0, calendar_auth_1.requireCalendarAdmin)({
    permissions: ["hrm.hr-settings.manage", "hrm.meetings.manage", "hrm.calendar.manage"],
    allowHrAdmin: false,
    deniedMessage: "Access Denied: Workspace Administrator permissions are required to view or modify conferencing credentials.",
});
// GET /api/calendar/bookings/types - List tenant booking types
exports.calendarRouter.get("/bookings/types", BOOKING_ADMIN_GUARD, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const activeOnly = req.query.activeOnly === "true";
        const data = await booking_conferencing_service_1.BookingConferencingService.listBookingTypes(tenantId, { activeOnly });
        return res.json({ success: true, data });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to list booking types");
    }
});
// POST /api/calendar/bookings/types - Create booking type
exports.calendarRouter.post("/bookings/types", BOOKING_ADMIN_GUARD, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const actorId = req.user.userId || req.user.id || null;
        const { id: _ignoredId, ...payload } = req.body || {};
        const data = await booking_conferencing_service_1.BookingConferencingService.saveBookingType(tenantId, payload, actorId);
        return res.status(201).json({ success: true, data });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to create booking type");
    }
});
// PUT /api/calendar/bookings/types/:id - Update booking type
exports.calendarRouter.put("/bookings/types/:id", BOOKING_ADMIN_GUARD, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const actorId = req.user.userId || req.user.id || null;
        const data = await booking_conferencing_service_1.BookingConferencingService.saveBookingType(tenantId, { ...(req.body || {}), id: req.params.id }, actorId);
        return res.json({ success: true, data });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to update booking type");
    }
});
// DELETE /api/calendar/bookings/types/:id - Delete booking type
exports.calendarRouter.delete("/bookings/types/:id", BOOKING_ADMIN_GUARD, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const actorId = req.user.userId || req.user.id || null;
        const data = await booking_conferencing_service_1.BookingConferencingService.deleteBookingType(tenantId, req.params.id, actorId);
        return res.json({ success: true, data });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to delete booking type");
    }
});
// GET /api/calendar/bookings/appointments - List tenant booked appointments
exports.calendarRouter.get("/bookings/appointments", BOOKING_ADMIN_GUARD, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const status = typeof req.query.status === "string" ? req.query.status : undefined;
        const dateYmd = typeof req.query.date === "string" ? req.query.date : typeof req.query.dateYmd === "string" ? req.query.dateYmd : undefined;
        const bookingTypeId = typeof req.query.bookingTypeId === "string" ? req.query.bookingTypeId : undefined;
        const bookingTypeSlug = typeof req.query.slug === "string" ? req.query.slug : undefined;
        const data = await booking_conferencing_service_1.BookingConferencingService.listBookings(tenantId, {
            status,
            dateYmd,
            bookingTypeId,
            bookingTypeSlug,
        });
        return res.json({ success: true, data });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to list booking appointments");
    }
});
// POST /api/calendar/bookings/appointments/:id/cancel - Cancel tenant appointment by ID (frees slot)
exports.calendarRouter.post("/bookings/appointments/:id/cancel", BOOKING_ADMIN_GUARD, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const actorId = req.user.userId || req.user.id || null;
        const reason = typeof req.body?.reason === "string" ? req.body.reason : undefined;
        const data = await booking_conferencing_service_1.BookingConferencingService.cancelAppointment(tenantId, req.params.id, reason, {
            actor: actorId,
        });
        return res.json({ success: true, data });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to cancel booking appointment");
    }
});
// ==========================================
// AUTHENTICATED 6-PROVIDER VIDEO CONFERENCING HUB (Included in All Plans — Secrets Protected by Admin RBAC)
// ==========================================
// GET /api/calendar/conferencing/providers - List all 6 WorkDo video providers with masked secrets
exports.calendarRouter.get("/conferencing/providers", CONFERENCING_CONFIG_GUARD, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const data = await booking_conferencing_service_1.BookingConferencingService.listProviders(tenantId);
        return res.json({ success: true, data });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to list video conferencing providers");
    }
});
// PUT /api/calendar/conferencing/providers/:providerId - Configure provider with Vault encryption & SSRF check
exports.calendarRouter.put("/conferencing/providers/:providerId", CONFERENCING_CONFIG_GUARD, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const actorId = req.user.userId || req.user.id || null;
        const data = await booking_conferencing_service_1.BookingConferencingService.saveProviderConfig(tenantId, req.params.providerId, req.body || {}, actorId);
        return res.json({ success: true, data });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to save video conferencing provider config");
    }
});
const CONFERENCING_ROOM_GUARD = (0, calendar_auth_1.requireCalendarAdmin)({
    permissions: CALENDAR_ADMIN_PERMISSIONS,
    allowHrAdmin: true,
    deniedMessage: "Forbidden: Administrative, Meeting, or Calendar management permissions are required to provision video rooms.",
});
// POST /api/calendar/conferencing/rooms - Provision instant meeting room + RFC-5545 .ics (Admin / Authorized Meeting Managers only)
exports.calendarRouter.post("/conferencing/rooms", CONFERENCING_ROOM_GUARD, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const actor = await (0, calendar_auth_1.resolveCalendarActor)(req);
        if (actor.isExplicitlyDenied("hrm.events.create")) {
            return res.status(403).json({
                error: "Forbidden: Event creation is explicitly denied for your account.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const data = await booking_conferencing_service_1.BookingConferencingService.provisionMeetingRoom(tenantId, req.body || {});
        return res.status(201).json({ success: true, data });
    }
    catch (error) {
        return handleBookingConferencingError(res, error, "Failed to provision video meeting room");
    }
});
