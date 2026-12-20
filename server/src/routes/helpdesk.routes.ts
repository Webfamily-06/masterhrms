import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireCoreModule } from "../middleware/entitlements";
import { isHrOrAdminUser } from "../middleware/hr-rbac.middleware";
import { resolveTenantId } from "../lib/tenant";
import { AuditService } from "../services/audit.service";
import { OutboxService } from "../services/outbox.service";
import { broadcastToTenant } from "../socket";
import { EcosystemDispatchService } from "../services/ecosystem/ecosystem-dispatch.service";
import { CalendarSyncService } from "../services/ecosystem/calendar-sync.service";
import { VideoConferenceOrchestrator } from "../services/video-conferencing/conferencing-orchestrator.service";
import { ConferencingRbacService } from "../services/video-conferencing/conferencing-rbac.service";
import { VideoConferenceError } from "../services/video-conferencing/types";
import { sendMail } from "../services/email/mail-delivery.service";
import { MailDeliveryError } from "../services/email/mail-hybrid.types";

export const helpdeskRouter = Router();
helpdeskRouter.use(requireAuth, resolveTenantContext, requireCoreModule("support"));

const HELPDESK_ADMIN_PERMS = ["hrm.helpdesk", "helpdesk.manage", "support.manage"];

function isHelpdeskAdmin(req: AuthRequest): boolean {
  return isHrOrAdminUser(req, HELPDESK_ADMIN_PERMS);
}

async function resolveHelpdeskEmployeeId(tenantId: string, req: AuthRequest): Promise<string | null> {
  const userId = req.user?.userId || (req.user as any)?.id;
  if (!userId) return null;
  const emp = await prisma.employee.findFirst({
    where: { tenantId, userId },
    select: { id: true },
  });
  return emp?.id || null;
}

// Standard default internal tickets for a new organization
const DEFAULT_INTERNAL_TICKETS = [
  {
    subject: "VPN credentials not connecting for remote work",
    category: "IT & Hardware",
    priority: "high",
    description: "I am unable to authenticate through the corporate WireGuard VPN gateway when working remotely.",
    assignedAgent: "IT Support Desk",
    slaHours: 12,
  },
  {
    subject: "Payroll salary slip tax deduction breakdown query",
    category: "Payroll & Salary",
    priority: "medium",
    description: "Requesting clarification on the professional tax and provident fund calculation in this month's payslip.",
    assignedAgent: "Finance & Accounts",
    slaHours: 24,
  },
  {
    subject: "Leave balance carry-forward policy inquiry",
    category: "Leave & Attendance",
    priority: "low",
    description: "How many days of privilege leave can be carried forward into the upcoming financial year?",
    assignedAgent: "People Operations (HR)",
    slaHours: 48,
  },
];
// GET /api/helpdesk/tickets (List tenant internal tickets)
helpdeskRouter.get("/tickets", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { category, priority, status, employeeId, search } = req.query;

    const where: any = { tenantId };
    if (!isHelpdeskAdmin(req)) {
      const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
      if (!callerEmpId) return res.json([]);
      where.employeeId = callerEmpId;
    } else if (employeeId && employeeId !== "all") {
      where.employeeId = String(employeeId);
    }
    if (category && category !== "all") {
      where.category = String(category);
    }
    if (priority && priority !== "all") {
      where.priority = String(priority);
    }
    if (status && status !== "all") {
      where.status = String(status);
    }
    if (search) {
      where.OR = [
        { ticketCode: { contains: String(search) } },
        { subject: { contains: String(search) } },
        { description: { contains: String(search) } },
        { assignedAgent: { contains: String(search) } },
        { employee: { firstName: { contains: String(search) } } },
        { employee: { lastName: { contains: String(search) } } },
      ];
    }

    const tickets = await prisma.helpdeskTicket.findMany({
      where,
      include: {
        employee: {
          include: { department: true },
        },
        comments: {
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return res.json(tickets);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list internal tickets." });
  }
});

// POST /api/helpdesk/tickets (Create internal ticket)
helpdeskRouter.post("/tickets", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { employeeId, subject, category, priority, description, assignedAgent } = req.body;
    const isAdmin = isHelpdeskAdmin(req);
    const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
    const targetEmployeeId = isAdmin ? String(employeeId || callerEmpId || "") : callerEmpId;

    if (!targetEmployeeId || !subject || !description) {
      return res.status(400).json({ error: "Employee, subject, and description are required." });
    }

    const empExists = await prisma.employee.findFirst({
      where: { id: targetEmployeeId, tenantId },
      select: { id: true },
    });
    if (!empExists) {
      return res.status(404).json({ error: "Employee not found in this workspace." });
    }

    const slaMap: Record<string, number> = {
      urgent: 4,
      high: 12,
      medium: 24,
      low: 48,
    };
    const pri = (priority || "medium").toLowerCase();
    const slaHours = slaMap[pri] || 24;

    const randomCode = Math.floor(1000 + Math.random() * 9000);
    const ticketCode = `TICK-${randomCode}`;

    const defaultAgentMap: Record<string, string> = {
      "IT & Hardware": "IT Support Desk",
      "Payroll & Salary": "Finance & Payroll Dept",
      "Leave & Attendance": "People Operations (HR)",
      "HR Policies": "People Operations (HR)",
      "Workplace & Facilities": "Admin & Facilities Team",
    };

    const agent = (isAdmin ? assignedAgent : undefined) || defaultAgentMap[category] || "Helpdesk Support Agent";

    const ticket = await prisma.helpdeskTicket.create({
      data: {
        tenantId,
        employeeId: targetEmployeeId,
        ticketCode,
        subject,
        category: category || "IT & Hardware",
        priority: pri,
        description,
        assignedAgent: agent,
        slaHours,
        status: "open",
      },
      include: {
        employee: { include: { department: true } },
        comments: true,
      },
    });

    // Initial system comment
    await prisma.helpdeskComment.create({
      data: {
        ticketId: ticket.id,
        authorName: "System Automation",
        message: `Ticket ${ticketCode} submitted. Assigned to ${agent}. SLA Target: ${slaHours}h.`,
        isStaff: true,
      },
    });

    const refreshed = await prisma.helpdeskTicket.findUnique({
      where: { id: ticket.id },
      include: {
        employee: { include: { department: true } },
        comments: { orderBy: { createdAt: "asc" } },
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "helpdesk.ticket.created",
      entityType: "HelpdeskTicket",
      entityId: ticket.id,
      newState: { ticketCode, subject: ticket.subject, priority: ticket.priority, category: ticket.category },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "helpdesk.ticket.created",
      entityType: "helpdesk_ticket",
      entityId: ticket.id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { ticketCode, subject: ticket.subject, priority: ticket.priority },
    }).catch(() => {});

    // Sync Helpdesk SLA target to Calendar Spine (fail-safe)
    const slaDue = new Date(Date.now() + slaHours * 60 * 60 * 1000);
    await CalendarSyncService.upsertLinkedCalendarEvent({
      tenantId,
      userId: (req.user as any)?.userId || (req.user as any)?.id,
      sourceModule: "helpdesk_ticket",
      sourceId: ticket.id,
      sourceUrl: "/helpdesk",
      title: `[SLA ${ticketCode}] ${ticket.subject}`,
      description: `Priority: ${pri.toUpperCase()} | Assigned: ${agent}`,
      dueDate: slaDue,
      allDay: false,
      category: "helpdesk",
      participantUserIds: ticket.employee?.userId ? [ticket.employee.userId] : [],
    }).catch(() => {});

    return res.status(201).json(refreshed);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create internal ticket." });
  }
});

// GET /api/helpdesk/tickets/:id (Ticket details + comments)
helpdeskRouter.get("/tickets/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const ticket = await prisma.helpdeskTicket.findUnique({
      where: { id },
      include: {
        employee: { include: { department: true } },
        comments: { orderBy: { createdAt: "asc" } },
      },
    });

    if (!ticket || ticket.tenantId !== tenantId) {
      return res.status(404).json({ error: "Ticket not found." });
    }

    if (!isHelpdeskAdmin(req)) {
      const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
      if (!callerEmpId || ticket.employeeId !== callerEmpId) {
        return res.status(403).json({ error: "Forbidden: You can only view your own tickets." });
      }
    }

    return res.json(ticket);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch ticket." });
  }
});

// PUT & PATCH /api/helpdesk/tickets/:id (Edit ticket details — supports both PUT and PATCH)
const handleUpdateHelpdeskTicket = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    const { subject, category, priority, description, assignedAgent, status, resolutionNotes } = req.body;

    const existing = await prisma.helpdeskTicket.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Ticket not found." });
    }

    const isAdmin = isHelpdeskAdmin(req);
    if (!isAdmin) {
      const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
      if (!callerEmpId || existing.employeeId !== callerEmpId) {
        return res.status(403).json({ error: "Forbidden: You can only edit your own tickets." });
      }
      if (status !== undefined && status !== existing.status) {
        return res.status(403).json({
          error: "Forbidden: HR or Helpdesk Admin privileges required to update ticket status.",
        });
      }
    }

    const updated = await prisma.helpdeskTicket.update({
      where: { id },
      data: {
        ...(subject && { subject }),
        ...(category && { category }),
        ...(priority && { priority }),
        ...(description && { description }),
        ...(isAdmin && assignedAgent !== undefined && { assignedAgent }),
        ...(isAdmin && status && { status }),
        ...(isAdmin && resolutionNotes !== undefined && { resolutionNotes }),
        ...(isAdmin && (status === "resolved" || status === "closed") ? { resolvedAt: new Date() } : {}),
      },
      include: {
        employee: { include: { department: true } },
        comments: { orderBy: { createdAt: "asc" } },
      },
    });

    await AuditService.logMutation({
      tenantId: existing.tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "helpdesk.ticket.updated",
      entityType: "HelpdeskTicket",
      entityId: id,
      oldState: { subject: existing.subject, priority: existing.priority },
      newState: { subject: updated.subject, priority: updated.priority },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId: existing.tenantId,
      eventType: "helpdesk.ticket.updated",
      entityType: "helpdesk_ticket",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { ticketCode: updated.ticketCode, subject: updated.subject },
    }).catch(() => {});

    if (
      updated.status !== "resolved" &&
      updated.status !== "closed" &&
      (subject !== undefined || priority !== undefined || description !== undefined)
    ) {
      const slaDue = new Date(
        new Date(updated.createdAt).getTime() + (updated.slaHours || 24) * 60 * 60 * 1000
      );
      await CalendarSyncService.upsertLinkedCalendarEvent({
        tenantId: existing.tenantId,
        expectedSourceTenantId: updated.tenantId,
        userId: (req.user as any)?.userId || (req.user as any)?.id || null,
        sourceModule: "helpdesk_ticket",
        sourceId: updated.id,
        sourceUrl: "/helpdesk",
        title: `[SLA ${updated.ticketCode}] ${updated.subject}`,
        description: `Priority: ${updated.priority} | Status: ${updated.status}`,
        startDate: slaDue,
        dueDate: slaDue,
        allDay: false,
        category: "helpdesk",
        participantUserIds: updated.employee?.userId ? [updated.employee.userId] : [],
      }).catch((syncErr: any) => {
        console.warn("[Helpdesk] Calendar sync failed on ticket update:", syncErr?.message || syncErr);
      });
    }

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update ticket." });
  }
};

helpdeskRouter.put("/tickets/:id", requireAuth, handleUpdateHelpdeskTicket);
helpdeskRouter.patch("/tickets/:id", requireAuth, handleUpdateHelpdeskTicket);

// POST /api/helpdesk/tickets/:id/comments (Add reply to ticket)
helpdeskRouter.post("/tickets/:id/comments", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { message, isStaff } = req.body;
    const authorName = req.user?.email || "Support Agent";

    if (!message || !message.trim()) {
      return res.status(400).json({ error: "Message text is required." });
    }

    const ticket = await prisma.helpdeskTicket.findUnique({ where: { id } });
    if (!ticket || ticket.tenantId !== tenantId) {
      return res.status(404).json({ error: "Ticket not found." });
    }

    const isAdmin = isHelpdeskAdmin(req);
    if (!isAdmin) {
      const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
      if (!callerEmpId || ticket.employeeId !== callerEmpId) {
        return res.status(403).json({ error: "Forbidden: You can only comment on your own tickets." });
      }
    }

    const comment = await prisma.helpdeskComment.create({
      data: {
        ticketId: id,
        authorName,
        message,
        isStaff: isAdmin ? Boolean(isStaff) : false,
      },
    });

    // Auto-update ticket status to in_progress if still open
    if (isAdmin && ticket.status === "open") {
      await prisma.helpdeskTicket.update({
        where: { id },
        data: { status: "in_progress" },
      });
    }

    return res.status(201).json(comment);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to add comment." });
  }
});

// PUT /api/helpdesk/tickets/:id/status (Update ticket status & resolution — HR/Support Admin only)
helpdeskRouter.put("/tickets/:id/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!isHelpdeskAdmin(req)) {
      return res.status(403).json({ error: "Forbidden: HR or Helpdesk Admin privileges required to update ticket status." });
    }
    const { id } = req.params;
    const { status, assignedAgent, resolutionNotes } = req.body;
    const tenantId = req.user?.tenantId;

    const existing = await prisma.helpdeskTicket.findUnique({ where: { id } });
    if (!existing || (tenantId && existing.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Ticket not found." });
    }

    const isResolved = status === "resolved" || status === "closed";
    const resolvedAt = isResolved ? new Date() : existing.resolvedAt;

    const updated = await prisma.helpdeskTicket.update({
      where: { id },
      data: {
        ...(status && { status }),
        ...(assignedAgent && { assignedAgent }),
        ...(resolutionNotes && { resolutionNotes }),
        ...(isResolved && { resolvedAt }),
      },
      include: {
        employee: { include: { department: true } },
        comments: { orderBy: { createdAt: "asc" } },
      },
    });

    if (resolutionNotes) {
      await prisma.helpdeskComment.create({
        data: {
          ticketId: id,
          authorName: req.user?.email || "Support Agent",
          message: `[Resolution Notes]: ${resolutionNotes}`,
          isStaff: true,
        },
      });
    }

    await AuditService.logMutation({
      tenantId: existing.tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "helpdesk.ticket.status_changed",
      entityType: "HelpdeskTicket",
      entityId: id,
      oldState: { status: existing.status },
      newState: { status: updated.status, resolutionNotes },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId: existing.tenantId,
      eventType: "helpdesk.ticket.status_changed",
      entityType: "helpdesk_ticket",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { ticketCode: updated.ticketCode, status: updated.status },
    }).catch(() => {});

    if (isResolved) {
      await CalendarSyncService.deleteLinkedCalendarEvent({
        tenantId: existing.tenantId,
        expectedSourceTenantId: existing.tenantId,
        sourceModule: "helpdesk_ticket",
        sourceId: id,
      }).catch((syncErr: any) => {
        console.warn("[Helpdesk] Calendar delete failed on ticket resolve:", syncErr?.message || syncErr);
      });
    } else {
      const slaDue = new Date(
        new Date(updated.createdAt).getTime() + (updated.slaHours || 24) * 60 * 60 * 1000
      );
      await CalendarSyncService.upsertLinkedCalendarEvent({
        tenantId: existing.tenantId,
        expectedSourceTenantId: updated.tenantId,
        userId: (req.user as any)?.userId || (req.user as any)?.id || null,
        sourceModule: "helpdesk_ticket",
        sourceId: updated.id,
        sourceUrl: "/helpdesk",
        title: `[SLA ${updated.ticketCode}] ${updated.subject}`,
        description: `Priority: ${updated.priority} | Status: ${updated.status}`,
        startDate: slaDue,
        dueDate: slaDue,
        allDay: false,
        category: "helpdesk",
        participantUserIds: updated.employee?.userId ? [updated.employee.userId] : [],
      }).catch((syncErr: any) => {
        console.warn("[Helpdesk] Calendar sync failed on ticket reopen:", syncErr?.message || syncErr);
      });
    }

    if (updated.employee?.userId) {
      await EcosystemDispatchService.dispatch({
        tenantId: existing.tenantId,
        userIds: [updated.employee.userId],
        eventKey: "helpdesk.ticket_updated",
        title: `Ticket ${updated.ticketCode}: ${updated.status}`,
        message: `Your support ticket "${updated.subject}" was updated to ${updated.status}.`,
        module: "helpdesk",
        actionUrl: "/helpdesk",
        priority: "normal",
        actorName: req.user?.email || "Support Agent",
        entityTitle: `${updated.ticketCode} - ${updated.subject}`,
        whatsappVariables: {
          ticketCode: updated.ticketCode,
          status: updated.status,
          subject: updated.subject,
        },
        metadata: { ticketId: id, ticketCode: updated.ticketCode, status: updated.status },
      }).catch(() => {});
    }

    return res.json({
      success: true,
      message: `Ticket status updated to ${status}!`,
      ticket: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update ticket status." });
  }
});

// DELETE /api/helpdesk/tickets/:id
helpdeskRouter.delete("/tickets/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!isHelpdeskAdmin(req)) {
      return res.status(403).json({ error: "Forbidden: HR or Helpdesk Admin privileges required to delete tickets." });
    }
    const { id } = req.params;
    const tenantId = req.user?.tenantId;

    const existing = await prisma.helpdeskTicket.findUnique({ where: { id } });
    if (!existing || (tenantId && existing.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Ticket not found." });
    }

    await prisma.helpdeskComment.deleteMany({ where: { ticketId: id } });
    await prisma.helpdeskTicket.delete({ where: { id } });

    await CalendarSyncService.deleteLinkedCalendarEvent({
      tenantId: existing.tenantId,
      expectedSourceTenantId: existing.tenantId,
      sourceModule: "helpdesk_ticket",
      sourceId: id,
    }).catch((syncErr: any) => {
      console.warn("[Helpdesk] Calendar delete failed on ticket deletion:", syncErr?.message || syncErr);
    });

    await AuditService.logMutation({
      tenantId: existing.tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "helpdesk.ticket.deleted",
      entityType: "HelpdeskTicket",
      entityId: id,
      oldState: { ticketCode: existing.ticketCode, subject: existing.subject },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId: existing.tenantId,
      eventType: "helpdesk.ticket.deleted",
      entityType: "helpdesk_ticket",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { ticketCode: existing.ticketCode },
    }).catch(() => {});

    return res.json({ success: true, message: "Ticket deleted." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete ticket." });
  }
});

// GET /api/helpdesk/summary (Internal helpdesk metrics)
helpdeskRouter.get("/summary/stats", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const statsWhere: any = { tenantId };
    if (!isHelpdeskAdmin(req)) {
      const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
      if (!callerEmpId) {
        return res.json({ totalTickets: 0, openCount: 0, inProgressCount: 0, resolvedCount: 0, slaCompliance: 100 });
      }
      statsWhere.employeeId = callerEmpId;
    }

    const allTickets = await prisma.helpdeskTicket.findMany({ where: statsWhere });

    const totalTickets = allTickets.length;
    const openCount = allTickets.filter((t) => t.status === "open").length;
    const inProgressCount = allTickets.filter((t) => t.status === "in_progress").length;
    const resolvedCount = allTickets.filter((t) => t.status === "resolved" || t.status === "closed").length;

    const slaCompliance = totalTickets > 0 ? Math.round((resolvedCount / totalTickets) * 100) : 100;

    return res.json({
      totalTickets,
      openCount,
      inProgressCount,
      resolvedCount,
      slaCompliance,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate helpdesk stats." });
  }
});

// POST /api/helpdesk/tickets/:id/escalate-to-project - Escalate Helpdesk Ticket into a Project Task
helpdeskRouter.post("/tickets/:id/escalate-to-project", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!isHelpdeskAdmin(req)) {
      return res.status(403).json({ error: "Forbidden: HR or Helpdesk Admin privileges required to escalate tickets." });
    }
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { id } = req.params;
    const requestedProjectId = req.body?.projectId ? String(req.body.projectId).trim() : null;

    const ticket = await prisma.helpdeskTicket.findFirst({
      where: { id, tenantId },
    });
    if (!ticket) {
      return res.status(404).json({ error: "Helpdesk ticket not found." });
    }

    const result = await prisma.$transaction(async (tx) => {
      let targetProject = requestedProjectId
        ? await tx.project.findFirst({ where: { id: requestedProjectId, tenantId } })
        : await tx.project.findFirst({ where: { tenantId, name: "Support Escalations" } });

      if (!targetProject) {
        const creatorId = req.user?.userId || (req.user as any)?.id || null;
        const creatorEmail = String(req.user?.email || "owner@workspace.local").trim().toLowerCase();
        const creatorName = String((req.user as any)?.profile?.fullName || (req.user as any)?.name || creatorEmail);
        targetProject = await tx.project.create({
          data: {
            tenantId,
            name: "Support Escalations",
            description: "Cross-module engineering escalations originating from Support & Helpdesk.",
            status: "active",
            priority: "high",
            ownerId: creatorId ? String(creatorId) : null,
            startDate: new Date(),
            members: {
              create: {
                tenantId,
                userId: creatorId ? String(creatorId) : null,
                email: creatorEmail,
                name: creatorName,
                accessLevel: "can_edit",
                inviteStatus: "active",
                lastActiveAt: new Date(),
              },
            },
          },
        });
      }

      const task = await tx.projectTask.create({
        data: {
          tenantId,
          projectId: targetProject.id,
          title: `[Ticket ${ticket.ticketCode}] ${ticket.subject}`,
          description: `${ticket.description || ""}\n\nEscalated from Helpdesk Ticket ${ticket.ticketCode} (${ticket.category}).`.trim(),
          status: "todo",
          priority: ticket.priority || "medium",
        },
      });

      const updatedTicket = ticket.status === "open"
        ? await tx.helpdeskTicket.update({
            where: { id: ticket.id },
            data: { status: "in_progress" },
          })
        : ticket;

      return { project: targetProject, task, ticket: updatedTicket };
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "helpdesk.ticket.escalated_to_project",
      entityType: "HelpdeskTicket",
      entityId: ticket.id,
      newState: { projectId: result.project.id, taskId: result.task.id, status: result.ticket.status },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "helpdesk.ticket.escalated",
      entityType: "helpdesk_ticket",
      entityId: ticket.id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { ticketCode: ticket.ticketCode, projectId: result.project.id, taskId: result.task.id },
    }).catch(() => {});

    broadcastToTenant(tenantId, "helpdesk:ticket:escalated", {
      ticketId: ticket.id,
      ticketCode: ticket.ticketCode,
      projectId: result.project.id,
      taskId: result.task.id,
    });

    return res.status(201).json({
      success: true,
      message: `Ticket ${ticket.ticketCode} escalated to Project "${result.project.name}".`,
      projectId: result.project.id,
      taskId: result.task.id,
      task: result.task,
      ticket: result.ticket,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to escalate helpdesk ticket." });
  }
});

const DEFAULT_SLA_POLICY_TIERS = [
  { key: "urgent", priority: "P1 - Critical / Urgent", responseHours: 1, resolutionHours: 4, targetCompliancePct: 99.5, active: true },
  { key: "high", priority: "P2 - High Severity", responseHours: 2, resolutionHours: 12, targetCompliancePct: 98.0, active: true },
  { key: "medium", priority: "P3 - Medium Operational", responseHours: 4, resolutionHours: 24, targetCompliancePct: 95.0, active: true },
  { key: "low", priority: "P4 - Low / Inquiries", responseHours: 12, resolutionHours: 48, targetCompliancePct: 90.0, active: true },
];

// GET /api/helpdesk/sla-policies (Persisted tenant SLA matrix + live compliance stats)
helpdeskRouter.get("/sla-policies", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const [setting, tickets] = await Promise.all([
      prisma.setting.findFirst({
        where: { scope: "TENANT", scopeId: tenantId, key: "helpdesk_sla_policies" },
      }),
      prisma.helpdeskTicket.findMany({
        where: { tenantId },
        select: { priority: true, status: true, slaHours: true, createdAt: true, resolvedAt: true },
      }),
    ]);

    const tiers = Array.isArray((setting?.valueJson as any)?.tiers)
      ? (setting!.valueJson as any).tiers
      : DEFAULT_SLA_POLICY_TIERS;

    const total = tickets.length;
    const resolved = tickets.filter((t) => t.status === "resolved" || t.status === "closed").length;
    const open = tickets.filter((t) => t.status === "open" || t.status === "in_progress").length;

    return res.json({
      success: true,
      tiers,
      liveStats: {
        totalTickets: total,
        openTickets: open,
        resolvedTickets: resolved,
        slaCompliancePct: total > 0 ? Math.round((resolved / total) * 100) : 100,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load SLA policies." });
  }
});

// PUT /api/helpdesk/sla-policies (Update & persist tenant SLA matrix)
helpdeskRouter.put("/sla-policies", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!isHelpdeskAdmin(req)) {
      return res.status(403).json({ error: "Forbidden: Helpdesk or HR Admin privileges required to update SLA policies." });
    }
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const tiers = Array.isArray(req.body?.tiers) ? req.body.tiers : null;
    if (!tiers || tiers.length === 0) {
      return res.status(400).json({ error: "At least one SLA policy tier is required." });
    }

    const sanitizedTiers = tiers.map((t: any) => ({
      key: String(t.key || "medium").toLowerCase(),
      priority: String(t.priority || "Standard").trim().slice(0, 80),
      responseHours: Math.max(1, Number(t.responseHours) || 4),
      resolutionHours: Math.max(1, Number(t.resolutionHours) || 24),
      targetCompliancePct: Math.min(100, Math.max(50, Number(t.targetCompliancePct) || 95)),
      active: t.active !== false,
    }));

    await prisma.setting.upsert({
      where: {
        scope_scopeId_key: {
          scope: "TENANT",
          scopeId: tenantId,
          key: "helpdesk_sla_policies",
        },
      },
      update: {
        valueJson: { tiers: sanitizedTiers },
        valueType: "json",
        updatedBy: (req.user as any)?.userId || (req.user as any)?.id || null,
      },
      create: {
        scope: "TENANT",
        scopeId: tenantId,
        group: "helpdesk",
        key: "helpdesk_sla_policies",
        valueJson: { tiers: sanitizedTiers },
        valueType: "json",
        updatedBy: (req.user as any)?.userId || (req.user as any)?.id || null,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "helpdesk.sla_policies.updated",
      entityType: "Setting",
      entityId: "helpdesk_sla_policies",
      newState: { tiers: sanitizedTiers },
    }).catch(() => {});

    return res.json({ success: true, tiers: sanitizedTiers, message: "SLA policies saved." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to save SLA policies." });
  }
});

// ==========================================
// HELPDESK TICKET SUPPORT VIDEO CALLS
// ==========================================

helpdeskRouter.get("/tickets/:id/meetings", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const ticketId = String(req.params.id);
    const ticket = await prisma.helpdeskTicket.findFirst({ where: { id: ticketId, tenantId }, select: { id: true } });
    if (!ticket) return res.status(404).json({ error: "Helpdesk ticket not found." });

    const actor = ConferencingRbacService.extractActor(req);
    const meetings = await VideoConferenceOrchestrator.listMeetings(actor, {
      sourceModule: "helpdesk",
      ticketId,
    });
    return res.json({ success: true, data: meetings });
  } catch (err: any) {
    if (err instanceof VideoConferenceError) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code, providerId: err.providerId });
    }
    return res.status(500).json({ error: err.message || "Failed to list support meetings." });
  }
});

helpdeskRouter.post("/tickets/:id/meetings", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const ticketId = String(req.params.id);
    const ticket = await prisma.helpdeskTicket.findFirst({
      where: { id: ticketId, tenantId },
      include: { employee: { select: { id: true, userId: true, email: true, firstName: true, lastName: true } } },
    });
    if (!ticket) return res.status(404).json({ error: "Helpdesk ticket not found." });

    const actor = ConferencingRbacService.extractActor(req);
    const created = await VideoConferenceOrchestrator.scheduleMeeting(actor, {
      title: String(req.body?.title || `Support Call [${ticket.ticketCode}]: ${ticket.subject}`),
      description: `Support call for ticket ${ticket.ticketCode}`,
      mode: req.body?.mode || (req.body?.providerId ? "online" : "in_person"),
      providerId: req.body?.providerId,
      startIso: req.body?.startIso,
      durationMinutes: Number(req.body?.durationMinutes) || 30,
      timezone: req.body?.timezone || "UTC",
      sourceModule: "helpdesk",
      sourceRecordId: ticket.id,
      sourceSubType: "support_troubleshooting",
      ticketId: ticket.id,
      hostEmail: req.body?.hostEmail,
      internalEmployeeIds: ticket.employeeId ? [ticket.employeeId] : [],
      internalUserIds: ticket.employee?.userId ? [ticket.employee.userId] : [],
      externalAttendees: req.body?.externalAttendees || [],
      options: req.body?.options,
      idempotencyKey: req.body?.idempotencyKey,
      additionalModulePermissions: ["helpdesk.manage", "support.manage", "hrm.helpdesk"],
    });

    return res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    if (err instanceof VideoConferenceError) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code, providerId: err.providerId });
    }
    return res.status(500).json({ error: err.message || "Failed to schedule support call." });
  }
});

// POST /api/helpdesk/tickets/:id/email-update - Email requester/stakeholder via Hybrid Mail
helpdeskRouter.post("/tickets/:id/email-update", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const ticketId = String(req.params.id);
    if (!isHelpdeskAdmin(req)) {
      return res.status(403).json({ error: "Forbidden: Helpdesk admin permission required to email ticket updates." });
    }
    const ticket = await prisma.helpdeskTicket.findFirst({
      where: { id: ticketId, tenantId },
      include: { employee: { select: { email: true, firstName: true, lastName: true } } },
    });
    if (!ticket) return res.status(404).json({ error: "Helpdesk ticket not found." });

    const { email, to, cc, subject, message, text, requestedSenderId, senderId } = req.body || {};
    const recipient = String(to || email || ticket.employee?.email || "").trim();
    if (!recipient || !recipient.includes("@")) {
      return res.status(400).json({ error: "A valid recipient email address is required.", code: "RECIPIENT_REQUIRED" });
    }

    const bodyText =
      String(message || text || "").trim() ||
      `Update on Ticket [${ticket.ticketCode}]: ${ticket.subject}\nStatus: ${ticket.status}`;
    const escaped = bodyText.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] || c)).replace(/\n/g, "<br/>");
    const mailResult = await sendMail({
      tenantId,
      userId: req.user?.userId || (req.user as any)?.id || null,
      actorEmail: req.user?.email || null,
      roles: req.user?.roles || [],
      isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
      sourceModule: "helpdesk",
      sourceResourceId: ticket.id,
      to: recipient,
      cc: cc || undefined,
      subject: String(subject || `[${ticket.ticketCode}] ${ticket.subject}`).trim(),
      html: `<div style="font-family:Inter,Arial,sans-serif;color:#0f172a;line-height:1.6;"><p>${escaped}</p></div>`,
      text: bodyText,
      requestedSenderId: (requestedSenderId || senderId || null) as string | null,
      classification: "business",
    });

    return res.json({
      success: true,
      sender: mailResult.sender,
      deliveryId: mailResult.deliveryId,
      fallbackApplied: mailResult.fallbackApplied,
      warning: mailResult.warning || null,
    });
  } catch (err: any) {
    if (err instanceof MailDeliveryError) {
      return res.status(err.status).json({ success: false, error: err.message, code: err.code });
    }
    return res.status(502).json({ success: false, error: err?.message || "Failed to send ticket email update." });
  }
});
