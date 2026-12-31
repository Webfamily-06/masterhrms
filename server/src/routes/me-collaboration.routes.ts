import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth.js";
import { resolveTenantContext } from "../middleware/tenant-context.middleware.js";
import { CalendarService } from "../services/calendar.service.js";
import { TodoService, TodoAuthorizationError } from "../services/todo.service.js";
import { NotificationService } from "../services/notification.service.js";
import { CalendarAuditService } from "../services/calendar-audit.service.js";
import { resolveCalendarActor } from "../lib/calendar-auth.js";
import { CalendarFeedValidationError, validateCalendarDateWindow } from "../lib/calendar-feed-helpers.js";
import { isValidIanaTimezone } from "../lib/calendar-timezone.js";
import { getTenantDb } from "../context/tenant-context.js";

export const meCollaborationRouter = Router();
meCollaborationRouter.use(requireAuth, resolveTenantContext);

function parseVirtualRefForMeCollab(rawId: string): { valid: boolean; masterId: string; occurrenceDate?: Date } {
  const clean = String(rawId || "").trim();
  if (!clean) return { valid: false, masterId: "" };
  if (clean.startsWith("rec-")) {
    const m = /^rec-(.+)-(\d{10,16})$/.exec(clean);
    if (!m || !m[1]) return { valid: false, masterId: "" };
    const ts = Number.parseInt(m[2], 10);
    const dt = new Date(ts);
    return {
      valid: !isNaN(dt.getTime()),
      masterId: m[1],
      occurrenceDate: !isNaN(dt.getTime()) ? dt : undefined,
    };
  }
  if (!/^[a-zA-Z0-9._:-]{3,128}$/.test(clean)) {
    return { valid: false, masterId: "" };
  }
  return { valid: true, masterId: clean };
}

async function resolveEmployee(req: AuthRequest) {
  const tenantId = req.user?.tenantId!;
  const user = req.user!;
  const userId = user.userId || (user as any).id;
  if (!tenantId || !userId) return null;
  const db = getTenantDb();
  return await db.employee.findFirst({
    where: {
      tenantId,
      userId,
      status: { notIn: ["terminated", "inactive"] },
    },
  });
}

// ==========================================
// 1. EMPLOYEE CALENDAR ENDPOINTS
// ==========================================

// GET /api/v1/me/calendar/events
meCollaborationRouter.get("/calendar/events", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required", code: "TENANT_CONTEXT_REQUIRED" });

    const actor = await resolveCalendarActor(req);
    if (actor.isExplicitlyDenied("hrm.events.view")) {
      return res.status(403).json({
        error: "Forbidden: Access to calendar events is explicitly denied.",
        code: "RBAC_EXPLICIT_DENY",
      });
    }

    let windowStart: Date | undefined;
    let windowEnd: Date | undefined;
    try {
      const validated = validateCalendarDateWindow(req.query.startDate, req.query.endDate);
      windowStart = validated.windowStart;
      windowEnd = validated.windowEnd;
    } catch (valErr: any) {
      if (valErr instanceof CalendarFeedValidationError) {
        return res.status(valErr.statusCode).json({ error: valErr.message, code: valErr.code });
      }
      throw valErr;
    }

    const employee = await resolveEmployee(req);
    const category = req.query.category as string | undefined;

    const events = await CalendarService.getEvents(tenantId, {
      userId: actor.userId,
      employeeId: employee?.id,
      roles: actor.roles,
      permissions: actor.effectiveGranted,
      deniedPermissions: actor.effectiveDenied,
      workspaceRole: actor.workspaceRole,
      startDate: windowStart,
      endDate: windowEnd,
      category,
      isHR: false, // Strict employee privacy filtering
    });

    return res.json(events);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch employee calendar events" });
  }
});

// POST /api/v1/me/calendar/events (Personal calendar event with validation & RBAC)
meCollaborationRouter.post("/calendar/events", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required", code: "TENANT_CONTEXT_REQUIRED" });

    const actor = await resolveCalendarActor(req);
    if (actor.isExplicitlyDenied("hrm.events.create")) {
      return res.status(403).json({
        error: "Forbidden: Creating calendar events is explicitly denied.",
        code: "RBAC_EXPLICIT_DENY",
      });
    }

    const { title, description, startDate, endDate, allDay, category, location, visibility, timezone } =
      req.body || {};

    const cleanTitle = typeof title === "string" ? title.trim() : "";
    if (!cleanTitle || !startDate || !endDate) {
      return res.status(400).json({ error: "Title, startDate, and endDate are required", code: "INVALID_INPUT" });
    }

    const parsedStart = new Date(startDate);
    const parsedEnd = new Date(endDate);
    if (isNaN(parsedStart.getTime()) || isNaN(parsedEnd.getTime())) {
      return res.status(400).json({ error: "Invalid startDate or endDate format", code: "INVALID_DATE" });
    }
    if (!allDay && parsedEnd.getTime() < parsedStart.getTime()) {
      return res.status(400).json({ error: "endDate must be on or after startDate", code: "INVALID_DATE_RANGE" });
    }
    if (timezone !== undefined && !isValidIanaTimezone(timezone)) {
      return res.status(400).json({ error: "Invalid IANA timezone identifier", code: "INVALID_TIMEZONE" });
    }

    // Employees creating on /me/calendar cannot escalate into org-wide broadcasts unless authorized
    const requestedVis = typeof visibility === "string" ? visibility.toLowerCase() : "private";
    const safeVisibility =
      requestedVis === "organization" && !actor.isAdminOrHrAdmin
        ? "team"
        : ["private", "team", "organization"].includes(requestedVis)
          ? requestedVis
          : "private";

    const event = await CalendarService.createEvent(tenantId, actor.userId, {
      title: cleanTitle.slice(0, 250),
      description: typeof description === "string" ? description : undefined,
      startDate: parsedStart,
      endDate: parsedEnd,
      allDay: Boolean(allDay),
      category: typeof category === "string" && category.trim() ? category.trim() : "personal",
      location: typeof location === "string" ? location.trim() : undefined,
      visibility: safeVisibility,
      timezone: typeof timezone === "string" ? timezone.trim() : undefined,
    });

    await CalendarAuditService.record({
      tenantId,
      actorId: actor.userId,
      actorEmail: req.user?.email,
      action: "EVENT_CREATE",
      entityId: event.id,
      afterJson: { id: event.id, title: event.title, visibility: event.visibility },
    }).catch(() => {});

    return res.status(201).json(event);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create personal calendar event" });
  }
});

// DELETE /api/v1/me/calendar/events/:id
meCollaborationRouter.delete("/calendar/events/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required", code: "TENANT_CONTEXT_REQUIRED" });

    const actor = await resolveCalendarActor(req);
    if (actor.isExplicitlyDenied("hrm.events.delete")) {
      return res.status(403).json({
        error: "Forbidden: Deleting calendar events is explicitly denied.",
        code: "RBAC_EXPLICIT_DENY",
      });
    }

    const parsedRef = parseVirtualRefForMeCollab(req.params.id);
    if (!parsedRef.valid) {
      return res.status(400).json({ error: "Invalid event identifier", code: "INVALID_EVENT_ID" });
    }

    const scopeParam =
      (typeof req.query?.recurrenceScope === "string" ? req.query.recurrenceScope : undefined) ||
      (typeof req.body?.recurrenceScope === "string" ? req.body.recurrenceScope : undefined);
    const occDateParam =
      (typeof req.query?.occurrenceDate === "string" ? req.query.occurrenceDate : undefined) ||
      (typeof req.body?.occurrenceDate === "string" ? req.body.occurrenceDate : undefined) ||
      parsedRef.occurrenceDate;

    // Employee route enforces strict ownership and recurrence scope rules
    const deleted = await CalendarService.deleteEvent(tenantId, parsedRef.masterId, actor.userId, actor, {
      recurrenceScope: scopeParam,
      occurrenceDate: occDateParam,
      rawId: req.params.id,
    });

    await CalendarAuditService.record({
      tenantId,
      actorId: actor.userId,
      actorEmail: req.user?.email,
      action: "EVENT_DELETE",
      entityId: parsedRef.masterId,
      beforeJson: { id: deleted.id, title: deleted.title },
    }).catch(() => {});

    return res.json({ success: true });
  } catch (err: any) {
    const status = err?.statusCode || 500;
    return res.status(status).json({ error: err.message || "Failed to delete calendar event", code: err?.code });
  }
});

// ==========================================
// 2. EMPLOYEE TODO / ACTION ITEMS ENDPOINTS
// ==========================================

// GET /api/v1/me/todo/items
meCollaborationRouter.get("/todo/items", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveEmployee(req);
    const statusFilter = (req.query.status as any) || "all";
    const items = await TodoService.getTodoItems(tenantId, {
      userId: req.user?.userId,
      employeeId: employee?.id,
      isHR: false, // Strict employee privacy filtering
      statusFilter,
    });

    return res.json(items);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch employee todo items" });
  }
});

// POST /api/v1/me/todo/items (Create personal todo)
meCollaborationRouter.post("/todo/items", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) {
      return res.status(403).json({ error: "Tenant and user context required.", code: "TENANT_CONTEXT_REQUIRED" });
    }
    const { title, description, priority, dueDate, tag } = req.body;

    if (!title) return res.status(400).json({ error: "Title is required" });

    const todo = await TodoService.createPersonalTodo(tenantId, userId, {
      title,
      description,
      priority,
      dueDate: dueDate ? new Date(dueDate) : undefined,
      tag,
    });

    return res.status(201).json(todo);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create personal todo" });
  }
});

// PATCH /api/v1/me/todo/items/status
meCollaborationRouter.patch("/todo/items/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actor = await resolveCalendarActor(req);
    const employee = await resolveEmployee(req);
    const { sourceDomain, sourceId, status, completed } = req.body;

    if (!sourceDomain || !sourceId) {
      return res.status(400).json({ error: "sourceDomain and sourceId required" });
    }

    const result = await TodoService.updateTaskStatus(tenantId, {
      sourceDomain,
      sourceId,
      status,
      completed,
      userId: actor.userId,
      employeeId: employee?.id,
      actor,
    });

    return res.json({ success: true, result });
  } catch (err: any) {
    if (err instanceof TodoAuthorizationError) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    return res.status(500).json({ error: err.message || "Failed to update todo status" });
  }
});

// DELETE /api/v1/me/todo/items/:id
meCollaborationRouter.delete("/todo/items/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actor = await resolveCalendarActor(req);
    await TodoService.deletePersonalTodo(tenantId, req.params.id, actor.userId, actor);
    return res.json({ success: true });
  } catch (err: any) {
    if (err instanceof TodoAuthorizationError) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    return res.status(500).json({ error: err.message || "Failed to delete personal todo" });
  }
});

// ==========================================
// 3. EMPLOYEE NOTIFICATIONS ENDPOINTS
// ==========================================

// GET /api/v1/me/notifications
meCollaborationRouter.get("/notifications", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const userId = req.user?.userId!;
    const unreadOnly = req.query.unread === "true";
    const limit = Math.min(Number(req.query.limit) || 30, 100);
    const offset = Number(req.query.offset) || 0;
    const moduleParam = req.query.module ? String(req.query.module) : undefined;

    const result = await NotificationService.getUserNotifications(tenantId, userId, {
      unreadOnly,
      limit,
      offset,
      module: moduleParam,
    });

    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch employee notifications" });
  }
});

// GET /api/v1/me/notifications/:id — tenant & user-isolated notification detail with optional markRead
meCollaborationRouter.get("/notifications/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const id = String(req.params.id || "").trim();
    if (!tenantId || !userId || !id) {
      return res.status(400).json({ error: "Invalid notification identifier." });
    }

    const db = getTenantDb();
    const notification = await db.notification.findFirst({
      where: { id, tenantId, userId },
    });
    if (!notification) {
      return res.status(404).json({ error: "Notification not found." });
    }

    let readAt = notification.readAt;
    if (String(req.query.markRead || "").toLowerCase() === "true" && !readAt) {
      readAt = new Date();
      await db.notification.updateMany({
        where: { id, tenantId, userId, readAt: null },
        data: { readAt },
      });
    }

    const meta =
      notification.metadataJson && typeof notification.metadataJson === "object"
        ? (notification.metadataJson as Record<string, unknown>)
        : null;
    const attachmentUrl =
      typeof meta?.attachmentUrl === "string"
        ? meta.attachmentUrl
        : typeof meta?.pdfUrl === "string"
          ? meta.pdfUrl
          : null;

    return res.json({
      success: true,
      data: {
        ...notification,
        readAt,
        read: Boolean(readAt),
        attachmentUrl,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch notification details" });
  }
});
