import { rawPrisma, prisma as proxiedPrisma } from "../../prisma";
import { AuditService } from "../../services/audit.service";
import { OutboxService } from "../../services/outbox.service";
import { getTenantContext } from "../../context/tenant-context";
const db = proxiedPrisma;

export interface CreateNoticeInput {
  title: string;
  summary?: string;
  content: string;
  category?: string; // company_news, policy_update, event, celebration, urgent_alert, holiday
  priority?: string; // low | normal | high | urgent | INFO | WARNING | URGENT | CRITICAL
  targetType?: "all_company" | "department" | "specific_roles";
  targetDepartmentId?: string | null;
  targetDepartment?: string | null;
  isPinned?: boolean;
  publishDate?: Date;
  expiryDate?: Date;
  authorName?: string;
  authorId?: string;
  attachmentUrl?: string;
  acknowledgementRequired?: boolean;
  requiresAcknowledgement?: boolean;
}

export interface NoticeFilterOptions {
  category?: string;
  priority?: string;
  departmentId?: string;
  search?: string;
  role?: string;
  limit?: number;
  page?: number;
  viewerUserId?: string;
  viewerEmployeeId?: string;
}

export function normalizeNoticePriority(raw?: string | null): "low" | "normal" | "high" | "urgent" {
  const p = String(raw || "").trim().toLowerCase();
  if (p === "urgent" || p === "critical") return "urgent";
  if (p === "high" || p === "warning") return "high";
  if (p === "low") return "low";
  return "normal";
}

function toUiPriorityLabel(priority?: string | null): "INFO" | "WARNING" | "URGENT" {
  const p = normalizeNoticePriority(priority);
  if (p === "urgent") return "URGENT";
  if (p === "high") return "WARNING";
  return "INFO";
}

function formatNoticeForClient(notice: any, viewerEmployeeId?: string | null) {
  const acks = Array.isArray(notice?.acknowledgements) ? notice.acknowledgements : [];
  const ackCount = acks.length;
  const acknowledgedByMe = Boolean(
    viewerEmployeeId && acks.some((a: any) => a.employeeId === viewerEmployeeId)
  );
  const reqAck = Boolean(notice?.acknowledgementRequired);
  const targetDepartmentName =
    notice?.targetDepartment && typeof notice.targetDepartment === "object"
      ? notice.targetDepartment.name || null
      : null;

  return {
    ...notice,
    priority: normalizeNoticePriority(notice?.priority),
    priorityLevel: toUiPriorityLabel(notice?.priority),
    acknowledgementRequired: reqAck,
    requiresAcknowledgement: reqAck,
    acknowledgementsCount: ackCount,
    acknowledgedByMe,
    targetDepartmentName,
  };
}

async function resolveSafeTargetDepartmentId(
  tenantId: string,
  rawDepartment?: string | null
): Promise<string | null> {
  if (!rawDepartment || typeof rawDepartment !== "string") return null;
  const trimmed = rawDepartment.trim();
  if (!trimmed || trimmed.toLowerCase() === "all") return null;
  try {
    const dept = await db.department.findFirst({
      where: {
        tenantId,
        OR: [{ id: trimmed }, { name: { equals: trimmed, mode: "insensitive" } }],
      },
      select: { id: true },
    });
    return dept?.id || null;
  } catch {
    return null;
  }
}

async function resolveViewerEmployeeId(
  tenantId: string,
  explicitEmployeeId?: string,
  explicitUserId?: string
): Promise<string | null> {
  if (explicitEmployeeId) return explicitEmployeeId;
  const userId = explicitUserId || getTenantContext()?.userId;
  if (!userId) return null;
  try {
    const emp = await db.employee.findFirst({
      where: { tenantId, userId },
      select: { id: true },
    });
    return emp?.id || null;
  } catch {
    return null;
  }
}

export class NoticeBoardService {
  /**
   * Create a new announcement/notice.
   */
  static async createNotice(
    tenantId: string,
    authorUserId: string,
    input: CreateNoticeInput
  ) {
    if (!input.title || input.title.trim().length === 0) {
      throw new Error("Notice title is required");
    }
    if (!input.content || input.content.trim().length === 0) {
      throw new Error("Notice content is required");
    }

    const rawDept = input.targetDepartmentId ?? input.targetDepartment ?? null;
    const resolvedDeptId = await resolveSafeTargetDepartmentId(tenantId, rawDept);
    const ackRequired = Boolean(input.acknowledgementRequired ?? input.requiresAcknowledgement);
    const normalizedPriority = normalizeNoticePriority(input.priority);

    const notice = await db.announcement.create({
      data: {
        tenantId,
        title: input.title.trim(),
        summary: input.summary ? input.summary.trim() : null,
        content: input.content.trim(),
        category: input.category || "company_news",
        priority: normalizedPriority,
        targetType: resolvedDeptId ? "department" : input.targetType || "all_company",
        targetDepartmentId: resolvedDeptId,
        isPinned: Boolean(input.isPinned),
        publishDate: input.publishDate || new Date(),
        expiryDate: input.expiryDate || null,
        authorName: input.authorName || "Management / HR",
        authorId: input.authorId || null,
        attachmentUrl: input.attachmentUrl || null,
        acknowledgementRequired: ackRequired,
      },
      include: {
        targetDepartment: true,
        acknowledgements: true,
      },
    });

    // Record audit log
    await AuditService.logMutation({
      tenantId,
      actorId: authorUserId,
      action: "notice-board.notice.created",
      entityType: "Announcement",
      entityId: notice.id,
      newState: {
        noticeId: notice.id,
        title: notice.title,
        priority: notice.priority,
        targetType: notice.targetType,
        acknowledgementRequired: notice.acknowledgementRequired,
      },
    }).catch(() => {});

    // Record outbox event
    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "notice-board.notice.created",
      entityType: "Announcement",
      entityId: notice.id,
      actorId: authorUserId,
      payload: {
        noticeId: notice.id,
        title: notice.title,
        priority: notice.priority,
        targetType: notice.targetType,
      },
    }).catch(() => {});

    return formatNoticeForClient(notice, null);
  }

  /**
   * Query notices for a tenant with audience, category, bounded take & acknowledgement metadata.
   */
  static async listNotices(
    tenantId: string,
    filters: NoticeFilterOptions = {}
  ) {
    const where: any = { tenantId };

    if (filters.category && filters.category !== "all") {
      where.category = filters.category;
    }
    if (filters.priority && filters.priority !== "all") {
      where.priority = normalizeNoticePriority(filters.priority);
    }
    if (filters.departmentId && filters.departmentId !== "all") {
      where.OR = [
        { targetType: "all_company" },
        { targetDepartmentId: filters.departmentId },
      ];
    }
    if (filters.search) {
      const q = filters.search.trim();
      where.AND = [
        {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { summary: { contains: q, mode: "insensitive" } },
            { content: { contains: q, mode: "insensitive" } },
          ],
        },
      ];
    }

    const boundedTake = Math.min(200, Math.max(1, Number(filters.limit) || 100));
    const pageNum = Math.max(1, Number(filters.page) || 1);
    const skip = (pageNum - 1) * boundedTake;

    const [notices, viewerEmpId] = await Promise.all([
      db.announcement.findMany({
        where,
        include: {
          targetDepartment: true,
          acknowledgements: {
            include: {
              employee: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  employeeCode: true,
                },
              },
            },
          },
        },
        orderBy: [{ isPinned: "desc" }, { publishDate: "desc" }],
        take: boundedTake,
        skip,
      }),
      resolveViewerEmployeeId(tenantId, filters.viewerEmployeeId, filters.viewerUserId),
    ]);

    return notices.map((n: any) => formatNoticeForClient(n, viewerEmpId));
  }

  /**
   * Update an existing notice/announcement.
   */
  static async updateNotice(
    tenantId: string,
    noticeId: string,
    actorUserId: string,
    input: Partial<CreateNoticeInput> & { targetDepartment?: string | null; requiresAcknowledgement?: boolean }
  ) {
    const existing = await db.announcement.findFirst({
      where: { id: noticeId, tenantId },
    });
    if (!existing) {
      throw new Error("Notice not found");
    }

    const normalizedPriority =
      typeof input.priority === "string" && input.priority.trim()
        ? normalizeNoticePriority(input.priority)
        : existing.priority;

    const hasDeptUpdate = input.targetDepartmentId !== undefined || input.targetDepartment !== undefined;
    const resolvedDeptId = hasDeptUpdate
      ? await resolveSafeTargetDepartmentId(tenantId, input.targetDepartmentId ?? input.targetDepartment ?? null)
      : undefined;

    const updated = await db.announcement.update({
      where: { id: existing.id },
      data: {
        ...(typeof input.title === "string" && input.title.trim() ? { title: input.title.trim() } : {}),
        ...(typeof input.content === "string" && input.content.trim() ? { content: input.content.trim() } : {}),
        ...(input.summary !== undefined ? { summary: input.summary ? input.summary.trim() : null } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        priority: normalizedPriority,
        ...(hasDeptUpdate
          ? {
              targetDepartmentId: resolvedDeptId ?? null,
              targetType: resolvedDeptId ? "department" : "all_company",
            }
          : {}),
        ...(input.isPinned !== undefined ? { isPinned: Boolean(input.isPinned) } : {}),
        ...(input.acknowledgementRequired !== undefined
          ? { acknowledgementRequired: Boolean(input.acknowledgementRequired) }
          : input.requiresAcknowledgement !== undefined
          ? { acknowledgementRequired: Boolean(input.requiresAcknowledgement) }
          : {}),
      },
      include: {
        targetDepartment: true,
        acknowledgements: true,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: actorUserId,
      action: "notice-board.notice.updated",
      entityType: "Announcement",
      entityId: updated.id,
      newState: { title: updated.title, priority: updated.priority, category: updated.category },
    }).catch(() => {});

    const viewerEmpId = await resolveViewerEmployeeId(tenantId, undefined, actorUserId);
    return formatNoticeForClient(updated, viewerEmpId);
  }

  /**
   * Get single notice by ID and tenantId.
   */
  static async getNotice(tenantId: string, noticeId: string) {
    const notice = await db.announcement.findFirst({
      where: { id: noticeId, tenantId },
      include: {
        targetDepartment: true,
        acknowledgements: {
          include: {
            employee: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                employeeCode: true,
              },
            },
          },
        },
      },
    });

    if (!notice) {
      throw new Error("Notice not found");
    }

    const viewerEmpId = await resolveViewerEmployeeId(tenantId);
    return formatNoticeForClient(notice, viewerEmpId);
  }

  /**
   * Record employee acknowledgement for a notice.
   */
  static async acknowledgeNotice(
    tenantId: string,
    noticeId: string,
    employeeId: string,
    comments?: string
  ) {
    // 1. Verify notice exists and belongs to tenant
    const notice = await db.announcement.findFirst({
      where: { id: noticeId, tenantId },
    });
    if (!notice) {
      throw new Error("Notice not found in this workspace");
    }

    // 2. Verify employee exists and belongs to tenant
    const employee = await db.employee.findFirst({
      where: { id: employeeId, tenantId },
    });
    if (!employee) {
      throw new Error("Employee not found in this workspace");
    }

    // 3. Upsert acknowledgement (prevents duplicates)
    const ack = await db.announcementAcknowledgement.upsert({
      where: {
        announcementId_employeeId: {
          announcementId: noticeId,
          employeeId,
        },
      },
      create: {
        announcementId: noticeId,
        employeeId,
        tenantId,
        comments: comments || "Acknowledged and agreed.",
        acknowledgedAt: new Date(),
      },
      update: {
        comments: comments || "Acknowledged and agreed.",
        acknowledgedAt: new Date(),
      },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
          },
        },
      },
    });

    // Record outbox event
    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "notice-board.notice.acknowledged",
      entityType: "Announcement",
      entityId: noticeId,
      actorId: employeeId,
      payload: {
        noticeId,
        employeeId,
        acknowledgedAt: ack.acknowledgedAt,
      },
    }).catch(() => {});

    return ack;
  }

  /**
   * Delete a notice.
   */
  static async deleteNotice(tenantId: string, noticeId: string, userId: string) {
    const notice = await db.announcement.findFirst({
      where: { id: noticeId, tenantId },
    });
    if (!notice) {
      throw new Error("Notice not found");
    }

    await db.announcement.delete({ where: { id: noticeId } });

    await AuditService.logMutation({
      tenantId,
      actorId: userId,
      action: "notice-board.notice.deleted",
      entityType: "Announcement",
      entityId: noticeId,
      newState: { noticeId, title: notice.title },
    }).catch(() => {});

    return true;
  }

  /**
   * Get compliance and visibility statistics for the notice board.
   */
  static async getNoticeStats(tenantId: string) {
    const all = await db.announcement.findMany({
      where: { tenantId },
      include: { acknowledgements: true },
    });

    const totalActiveEmployees = await db.employee.count({
      where: { tenantId, status: "active" },
    });

    const totalNotices = all.length;
    const pinnedCount = all.filter((n) => n.isPinned).length;
    const urgentCount = all.filter((n) => n.priority === "urgent" || n.priority === "high").length;
    const policyCount = all.filter((n) => n.acknowledgementRequired).length;

    let totalRequired = 0;
    let totalCompleted = 0;
    all.forEach((n) => {
      if (n.acknowledgementRequired) {
        totalRequired += totalActiveEmployees;
        totalCompleted += n.acknowledgements.length;
      }
    });

    const complianceRate = totalRequired > 0 ? Math.round((totalCompleted / totalRequired) * 100) : 100;

    return {
      totalNotices,
      pinnedCount,
      urgentCount,
      policyCount,
      totalActiveEmployees,
      complianceRate,
    };
  }
}
