import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { isHrOrAdminUser } from "../middleware/hr-rbac.middleware";
import { AuditService } from "../services/audit.service";
import { OutboxService } from "../services/outbox.service";

export const helpdeskRouter = Router();
helpdeskRouter.use(requireAuth, resolveTenantContext);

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

// PUT /api/helpdesk/tickets/:id (Edit ticket details)
helpdeskRouter.put("/tickets/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    const { subject, category, priority, description, assignedAgent } = req.body;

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
    }

    const updated = await prisma.helpdeskTicket.update({
      where: { id },
      data: {
        ...(subject && { subject }),
        ...(category && { category }),
        ...(priority && { priority }),
        ...(description && { description }),
        ...(isAdmin && assignedAgent && { assignedAgent }),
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

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update ticket." });
  }
});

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
