import { Router, Response, NextFunction } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth.js";
import { resolveTenantContext } from "../middleware/tenant-context.middleware.js";
import { isHrOrAdminUser } from "../middleware/hr-rbac.middleware.js";
import { resolveCalendarActor } from "../lib/calendar-auth.js";
import { CalendarService } from "../services/calendar.service.js";
import { TodoService, TodoAuthorizationError } from "../services/todo.service.js";
import { NotificationService } from "../services/notification.service.js";
import { CalendarAuditService } from "../services/calendar-audit.service.js";
import { CalendarFeedValidationError, resolveCanonicalShareRecipients, validateCalendarDateWindow } from "../lib/calendar-feed-helpers.js";
import { isValidIanaTimezone } from "../lib/calendar-timezone.js";
import { getTenantDb } from "../context/tenant-context.js";

export const hrCollaborationRouter = Router();

const HR_COLLAB_ROUTER_PERMISSIONS = [
  "hrm.events.view_calendar",
  "hrm.events.view",
  "hrm.events.manage",
  "hrm.events.manage_all",
  "hrm.calendar.view",
  "hrm.calendar.manage",
  "hrm.todo.view",
  "hrm.collaboration.view",
];

const HR_CALENDAR_VIEW_PERMISSIONS = [
  "hrm.events.view_calendar",
  "hrm.events.view",
  "hrm.events.manage",
  "hrm.events.manage_all",
  "hrm.calendar.view",
  "hrm.calendar.manage",
];

function parseVirtualRefForCollab(rawId: string): { valid: boolean; masterId: string; occurrenceDate?: Date } {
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

// DEFECT-041 + P0.1 + Stage B3: Enforce HR/Admin/Manager OR DB-backed custom role & explicit DENY override
hrCollaborationRouter.use(
  requireAuth,
  resolveTenantContext,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const actor = await resolveCalendarActor(req);
      if (actor.isExplicitlyDenied("hrm.events.view")) {
        return res.status(403).json({
          error: "Forbidden: Access to HR collaboration calendar is explicitly denied.",
          code: "RBAC_EXPLICIT_DENY",
        });
      }
      if (
        actor.isAdminOrHrAdmin ||
        actor.hasAnyPermission(HR_COLLAB_ROUTER_PERMISSIONS) ||
        isHrOrAdminUser(req, ["hrm.events", "hrm.calendar", "hrm.todo", "hrm.collaboration"])
      ) {
        (req as any).calendarActor = actor;
        return next();
      }
      return res.status(403).json({
        error: "Access denied: HR Administrator or Manager privileges are required for HR collaboration routes.",
        code: "HR_ROLE_REQUIRED",
      });
    } catch (err: any) {
      return res.status(403).json({ error: err?.message || "Access denied", code: "HR_ROLE_REQUIRED" });
    }
  }
);

async function resolveEmployee(req: AuthRequest) {
  const tenantId = req.user?.tenantId!;
  const user = req.user!;
  const userId = user.userId || (user as any).id;
  const db = getTenantDb();
  return await db.employee.findFirst({
    where: { tenantId, userId },
  });
}

// ==========================================
// 1. HR CALENDAR ENDPOINTS
// ==========================================

// GET /api/v1/hr/calendar/events
hrCollaborationRouter.get("/calendar/events", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const actor = (req as any).calendarActor || (await resolveCalendarActor(req));
    if (actor.isExplicitlyDenied("hrm.events.view")) {
      return res.status(403).json({
        error: "Forbidden: Access to calendar events is explicitly denied.",
        code: "RBAC_EXPLICIT_DENY",
      });
    }

    // Prevent overbroad hrm.todo.view escalation without actual calendar permissions
    const canViewHrCalendar =
      actor.isAdminOrHrAdmin || actor.hasAnyPermission(HR_CALENDAR_VIEW_PERMISSIONS);
    if (!canViewHrCalendar) {
      return res.status(403).json({
        error: "Access denied: Calendar view permission is required.",
        code: "CALENDAR_VIEW_FORBIDDEN",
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

    const category = req.query.category as string | undefined;
    const effectiveIsHR =
      actor.isAdminOrHrAdmin ||
      actor.hasAnyPermission(["hrm.events.manage_all", "hrm.events.view_calendar", "hrm.calendar.manage"]);

    const employee = !effectiveIsHR ? await resolveEmployee(req) : null;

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
      isHR: effectiveIsHR,
    });

    return res.json(events);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch calendar events" });
  }
});

// POST /api/v1/hr/calendar/events (Ad-hoc validated company/team event)
hrCollaborationRouter.post("/calendar/events", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required", code: "TENANT_CONTEXT_REQUIRED" });

    const actor = (req as any).calendarActor || (await resolveCalendarActor(req));
    if (actor.isExplicitlyDenied("hrm.events.create")) {
      return res.status(403).json({
        error: "Forbidden: Creating calendar events is explicitly denied.",
        code: "RBAC_EXPLICIT_DENY",
      });
    }
    const canCreate =
      actor.isAdminOrHrAdmin ||
      actor.hasAnyPermission(["hrm.events.create", "hrm.events.manage", "hrm.events.manage_all", "hrm.calendar.create", "hrm.calendar.manage"]);
    if (!canCreate) {
      return res.status(403).json({
        error: "Access denied: Event creation permission is required.",
        code: "CALENDAR_CREATE_FORBIDDEN",
      });
    }

    const { title, description, startDate, endDate, allDay, category, location, visibility, timezone, recipientIds } =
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

    let canonicalRecipientIds: string[] = [];
    if (Array.isArray(recipientIds) && recipientIds.length > 0) {
      const db = getTenantDb();
      try {
        const resolvedShares = await resolveCanonicalShareRecipients(db, tenantId, recipientIds);
        canonicalRecipientIds = resolvedShares.map((s) => s.recipientId);
      } catch (valErr: any) {
        if (valErr instanceof CalendarFeedValidationError) {
          return res.status(valErr.statusCode).json({ error: valErr.message, code: valErr.code });
        }
        throw valErr;
      }
    }

    const event = await CalendarService.createEvent(tenantId, actor.userId, {
      title: cleanTitle.slice(0, 250),
      description: typeof description === "string" ? description : undefined,
      startDate: parsedStart,
      endDate: parsedEnd,
      allDay: Boolean(allDay),
      category: typeof category === "string" && category.trim() ? category.trim() : "company",
      location: typeof location === "string" ? location.trim() : undefined,
      visibility: typeof visibility === "string" ? visibility : "team",
      timezone: typeof timezone === "string" ? timezone.trim() : undefined,
      recipientIds: canonicalRecipientIds,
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
    return res.status(500).json({ error: err.message || "Failed to create calendar event" });
  }
});

// DELETE /api/v1/hr/calendar/events/:id
hrCollaborationRouter.delete("/calendar/events/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required", code: "TENANT_CONTEXT_REQUIRED" });

    const actor = (req as any).calendarActor || (await resolveCalendarActor(req));
    if (actor.isExplicitlyDenied("hrm.events.delete")) {
      return res.status(403).json({
        error: "Forbidden: Deleting calendar events is explicitly denied.",
        code: "RBAC_EXPLICIT_DENY",
      });
    }

    const parsedRef = parseVirtualRefForCollab(req.params.id);
    if (!parsedRef.valid) {
      return res.status(400).json({ error: "Invalid event or occurrence identifier", code: "INVALID_EVENT_ID" });
    }

    const scopeParam =
      (typeof req.query?.recurrenceScope === "string" ? req.query.recurrenceScope : undefined) ||
      (typeof req.body?.recurrenceScope === "string" ? req.body.recurrenceScope : undefined);
    const occDateParam =
      (typeof req.query?.occurrenceDate === "string" ? req.query.occurrenceDate : undefined) ||
      (typeof req.body?.occurrenceDate === "string" ? req.body.occurrenceDate : undefined) ||
      parsedRef.occurrenceDate;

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
      beforeJson: { id: deleted.id, title: deleted.title, visibility: deleted.visibility },
    }).catch(() => {});

    return res.json({ success: true });
  } catch (err: any) {
    const status = err?.statusCode || 500;
    return res.status(status).json({ error: err.message || "Failed to delete calendar event", code: err?.code });
  }
});

// ==========================================
// 2. HR TODO / ACTION ITEMS ENDPOINTS
// ==========================================

// GET /api/v1/hr/todo/items
hrCollaborationRouter.get("/todo/items", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveEmployee(req);
    const statusFilter = (req.query.status as any) || "all";
    const items = await TodoService.getTodoItems(tenantId, {
      userId: req.user?.userId,
      employeeId: employee?.id,
      isHR: true,
      statusFilter,
    });

    return res.json(items);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch todo items" });
  }
});

// POST /api/v1/hr/todo/items (Create ad-hoc todo)
hrCollaborationRouter.post("/todo/items", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const userId = req.user?.userId!;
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
    return res.status(500).json({ error: err.message || "Failed to create todo item" });
  }
});

// PATCH /api/v1/hr/todo/items/status
hrCollaborationRouter.patch("/todo/items/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actor = (req as any).calendarActor || (await resolveCalendarActor(req));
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

// DELETE /api/v1/hr/todo/items/:id
hrCollaborationRouter.delete("/todo/items/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actor = (req as any).calendarActor || (await resolveCalendarActor(req));
    await TodoService.deletePersonalTodo(tenantId, req.params.id, actor.userId, actor);
    return res.json({ success: true });
  } catch (err: any) {
    if (err instanceof TodoAuthorizationError) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    return res.status(500).json({ error: err.message || "Failed to delete todo item" });
  }
});

// ==========================================
// 3. HR NOTIFICATIONS ENDPOINTS
// ==========================================

// GET /api/v1/hr/notifications
hrCollaborationRouter.get("/notifications", requireAuth, async (req: AuthRequest, res: Response) => {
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
    return res.status(500).json({ error: err.message || "Failed to fetch notifications" });
  }
});
