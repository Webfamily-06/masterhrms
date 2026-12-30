import { Router, Response, NextFunction } from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import multer from "multer";
import { prisma as proxiedPrisma, rawPrisma } from "../prisma";
import { requireAuth, requirePermission, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireCoreModule } from "../middleware/entitlements";
import { validateWorkspaceUploadBuffer } from "../services/storage/file-validator";
import { NotificationService } from "../services/notification.service";
import { EntityChatBridgeService } from "../services/ecosystem/entity-chat-bridge.service";
import { CalendarSyncService } from "../services/ecosystem/calendar-sync.service";
import { EcosystemDispatchService } from "../services/ecosystem/ecosystem-dispatch.service";
import { ProjectAutomationService } from "../services/ecosystem/project-automation.service";
import { AuditService } from "../services/audit.service";
import {
  PROJECT_INTEGRATION_CATALOG,
  ProjectConnectorError,
  ProjectConnectorsService,
  SsrfGuardError,
} from "../services/project-connectors.service";
import { VideoConferenceOrchestrator } from "../services/video-conferencing/conferencing-orchestrator.service";
import { ConferencingRbacService } from "../services/video-conferencing/conferencing-rbac.service";
import { VideoConferenceError } from "../services/video-conferencing/types";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import {
  buildProjectActivityFeed,
  computeProjectHealthMetrics,
} from "../lib/project-health-helpers";
import {
  buildDailyDigestPayload,
  draftAiProjectPlan,
  parseVoiceCaptureToDiffs,
} from "../lib/ai-teammate-helpers";

const db = proxiedPrisma as any;

export const projectsWorkspaceRouter = Router();

projectsWorkspaceRouter.use(requireAuth, resolveTenantContext, requireCoreModule("projects"));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

export const DEFAULT_TASK_STATES = [
  { key: "todo", label: "To Do", color: "#64748b", hidden: false, order: 0 },
  { key: "in_progress", label: "In Progress", color: "#f59e0b", hidden: false, order: 1 },
  { key: "done", label: "Done", color: "#10b981", hidden: false, order: 2 },
];

export const DEFAULT_TAGS_CATALOG = [
  { id: "tag-wireframe", label: "Wireframe", color: "#0284c7" },
  { id: "tag-graphics", label: "Graphics", color: "#f97316" },
  { id: "tag-marketing", label: "Marketing Copy", color: "#db2777" },
  { id: "tag-ux", label: "UX Design", color: "#65a30d" },
  { id: "tag-ui", label: "UI Design", color: "#7c3aed" },
];

export const DEFAULT_INTEGRATION_CATALOG = [...PROJECT_INTEGRATION_CATALOG];

export function isAdminUser(req: AuthRequest): boolean {
  const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  const wsRole = String(req.user?.workspaceRole || "").toLowerCase().replace(/[-_ ]/g, "");
  const projectScope = String((req.user as any)?.permissionScopes?.projects || "").toLowerCase();
  return (
    roles.some((r) =>
      [
        "superadmin",
        "admin",
        "workspaceadmin",
        "tenantadmin",
        "organizationadmin",
        "owner",
        "hradmin",
        "hrmanager",
        "hradministrator",
        "projectadmin",
        "projectmanager",
      ].includes(r)
    ) ||
    [
      "workspaceadmin",
      "superadministrator",
      "tenantadmin",
      "hradmin",
      "hrmanager",
      "hradministrator",
      "projectadmin",
      "projectmanager",
    ].includes(wsRole) ||
    projectScope === "tenant" ||
    Boolean(req.user?.isImpersonating && req.user?.roles?.includes("super_admin"))
  );
}

export function hasSuperAdminRole(roles: any): boolean {
  if (!Array.isArray(roles)) return false;
  return roles.some((r: any) => {
    const val = String(typeof r === "string" ? r : r?.role || "").toLowerCase().replace(/[-_ ]/g, "");
    return val === "superadmin" || val === "superadministrator";
  });
}

export interface OrgProjectUser {
  userId: string | null;
  employeeId: string | null;
  name: string;
  email: string;
  avatarUrl: string | null;
  position: string | null;
  department: string | null;
}

async function getOrganizationUsers(tenantId: string): Promise<OrgProjectUser[]> {
  if (!tenantId) return [];
  const [employees, profiles] = await Promise.all([
    db.employee.findMany({
      where: { tenantId, status: { not: "terminated" } },
      select: {
        id: true,
        userId: true,
        firstName: true,
        lastName: true,
        email: true,
        position: true,
        department: { select: { name: true } },
        user: {
          select: {
            id: true,
            email: true,
            roles: { select: { role: true } },
            profile: { select: { fullName: true, avatarUrl: true } },
          },
        },
      },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      take: 250,
    }),
    db.profile.findMany({
      where: { tenantId },
      select: {
        userId: true,
        fullName: true,
        email: true,
        avatarUrl: true,
        user: {
          select: {
            id: true,
            email: true,
            roles: { select: { role: true } },
          },
        },
      },
      take: 250,
    }),
  ]);

  const byEmail = new Map<string, OrgProjectUser>();
  const superAdminEmails = new Set<string>();
  const superAdminUserIds = new Set<string>();

  for (const p of profiles) {
    const roles = p?.user?.roles || [];
    const email = String(p?.user?.email || p?.email || "").trim().toLowerCase();
    const uid = String(p?.userId || p?.user?.id || "").trim();
    if (hasSuperAdminRole(roles)) {
      if (email) superAdminEmails.add(email);
      if (uid) superAdminUserIds.add(uid);
      continue;
    }
    if (!email) continue;
    byEmail.set(email, {
      userId: uid || null,
      employeeId: null,
      name: String(p?.fullName || email.split("@")[0] || "Member").trim(),
      email,
      avatarUrl: p?.avatarUrl || null,
      position: null,
      department: null,
    });
  }

  for (const e of employees) {
    const roles = e?.user?.roles || [];
    const email = String(e?.email || e?.user?.email || "").trim().toLowerCase();
    const uid = String(e?.userId || e?.user?.id || "").trim();
    if (hasSuperAdminRole(roles) || (email && superAdminEmails.has(email)) || (uid && superAdminUserIds.has(uid))) {
      if (email) byEmail.delete(email);
      continue;
    }
    if (!email) continue;
    const empFullName = [e.firstName, e.lastName].filter(Boolean).join(" ").trim();
    const prev = byEmail.get(email);
    byEmail.set(email, {
      userId: uid || prev?.userId || null,
      employeeId: e.id || null,
      name: empFullName || e?.user?.profile?.fullName || prev?.name || email.split("@")[0],
      email,
      avatarUrl: e?.user?.profile?.avatarUrl || prev?.avatarUrl || null,
      position: e.position || prev?.position || null,
      department: e?.department?.name || prev?.department || null,
    });
  }

  return Array.from(byEmail.values()).sort((a, b) => a.name.localeCompare(b.name));
}

async function validateAndNormalizeOrgPeople(
  tenantId: string,
  people: any[]
): Promise<{ valid: boolean; error?: string; people: Array<{ userId?: string | null; employeeId?: string | null; name: string; email: string; avatarUrl: string | null }> }> {
  if (!Array.isArray(people) || people.length === 0) {
    return { valid: true, people: [] };
  }
  const orgUsers = await getOrganizationUsers(tenantId);
  const byEmail = new Map(orgUsers.map((u) => [u.email.toLowerCase(), u]));
  const byUserId = new Map(orgUsers.filter((u) => u.userId).map((u) => [u.userId as string, u]));
  const byName = new Map(orgUsers.map((u) => [u.name.toLowerCase(), u]));
  const normalized: Array<{ userId?: string | null; employeeId?: string | null; name: string; email: string; avatarUrl: string | null }> = [];
  const seen = new Set<string>();

  for (const raw of people) {
    if (!raw) continue;
    const rawEmail = String(raw.email || "").trim().toLowerCase();
    const rawUid = String(raw.userId || "").trim();
    const rawName = String(raw.name || "").trim();
    const rawNameNorm = rawName.toLowerCase().replace(/[-_ ]/g, "");

    if (rawNameNorm === "superadmin" || rawNameNorm === "superadministrator") {
      return {
        valid: false,
        error: "Super Admin users cannot be assigned inside an organization project.",
        people: [],
      };
    }

    const matched =
      (rawEmail ? byEmail.get(rawEmail) : undefined) ||
      (rawUid ? byUserId.get(rawUid) : undefined) ||
      (!rawUid && !rawEmail && rawName ? byName.get(rawName.toLowerCase()) : undefined);

    if (!matched) {
      // Reject ANY explicit external-org or super_admin identity
      if (rawUid || rawEmail) {
        return {
          valid: false,
          error: "Only active users & employees from your own organization (excluding Super Admin) can be assigned.",
          people: [],
        };
      }
      // Preserve unlinked legacy display-only stubs (e.g., seeded name without email) cleanly
      if (rawName) {
        const legacyKey = `legacy:${rawName.toLowerCase()}`;
        if (!seen.has(legacyKey)) {
          seen.add(legacyKey);
          normalized.push({
            userId: null,
            employeeId: null,
            name: rawName,
            email: "",
            avatarUrl: raw.avatarUrl || null,
          });
        }
      }
      continue;
    }

    const dedupeKey = matched.email || matched.userId || matched.name;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    normalized.push({
      userId: matched.userId,
      employeeId: matched.employeeId,
      name: matched.name,
      email: matched.email,
      avatarUrl: matched.avatarUrl,
    });
  }
  return { valid: true, people: normalized };
}

export function personMatchesTaskList(list: any, userId?: string | null, email?: string | null): boolean {
  if (!Array.isArray(list)) return false;
  const uid = String(userId || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  return list.some((item: any) => {
    if (!item) return false;
    if (uid && item.userId && String(item.userId) === uid) return true;
    if (cleanEmail && item.email && String(item.email).toLowerCase() === cleanEmail) return true;
    return false;
  });
}

async function syncTaskPeopleToProjectMembers(
  tenantId: string,
  projectId: string,
  assignees: any[],
  viewers: any[]
) {
  const ops: Array<{ person: any; accessLevel: "can_edit" | "can_view" }> = [];
  for (const a of assignees || []) {
    if (a?.email) ops.push({ person: a, accessLevel: "can_edit" });
  }
  for (const v of viewers || []) {
    if (v?.email && !(assignees || []).some((a: any) => String(a?.email || "").toLowerCase() === String(v.email).toLowerCase())) {
      ops.push({ person: v, accessLevel: "can_view" });
    }
  }
  for (const { person, accessLevel } of ops) {
    const cleanEmail = String(person.email || "").trim().toLowerCase();
    if (!cleanEmail) continue;
    try {
      const existing = await db.projectMember.findUnique({
        where: { projectId_email: { projectId, email: cleanEmail } },
      });
      if (!existing) {
        await db.projectMember.create({
          data: {
            tenantId,
            projectId,
            userId: person.userId || null,
            email: cleanEmail,
            name: person.name || cleanEmail.split("@")[0],
            avatarUrl: person.avatarUrl || null,
            accessLevel,
            inviteStatus: "active",
            lastActiveAt: new Date(),
          },
        });
      } else if (accessLevel === "can_edit" && existing.accessLevel !== "can_edit") {
        await db.projectMember.update({
          where: { id: existing.id },
          data: {
            accessLevel: "can_edit",
            userId: existing.userId || person.userId || null,
            avatarUrl: existing.avatarUrl || person.avatarUrl || null,
          },
        });
      }
    } catch {}
  }
}

export async function resolveProjectAccess(req: AuthRequest, projectId: string) {
  const tenantId = req.user!.tenantId!;
  const project = await db.project.findFirst({
    where: { id: projectId, tenantId },
    include: {
      members: true,
      tasks: { select: { id: true, assignees: true, viewers: true, assignedTo: true } },
    },
  });
  if (!project) return { project: null, accessLevel: "none" as const };
  if (isAdminUser(req)) {
    return { project, accessLevel: "can_edit" as const };
  }
  const userId = req.user?.userId || req.user?.id;
  const email = String(req.user?.email || "").toLowerCase();
  if (userId && project.ownerId && String(project.ownerId) === String(userId)) {
    return { project, accessLevel: "can_edit" as const };
  }
  const membership = (project.members || []).find(
    (m: any) => (userId && m.userId === userId) || (email && String(m.email || "").toLowerCase() === email)
  );
  if (membership && membership.accessLevel !== "no_access") {
    return {
      project,
      accessLevel: (membership.accessLevel || "can_view") as "can_edit" | "can_view",
    };
  }
  const isTaskAssignee = (project.tasks || []).some((t: any) => personMatchesTaskList(t.assignees, userId, email));
  if (isTaskAssignee) {
    return { project, accessLevel: "can_edit" as const };
  }
  const isTaskViewer = (project.tasks || []).some((t: any) => personMatchesTaskList(t.viewers, userId, email));
  if (isTaskViewer) {
    return { project, accessLevel: "can_view" as const };
  }
  if (membership && membership.accessLevel === "no_access") {
    return { project, accessLevel: "no_access" as const };
  }
  // When members.length === 0, only Admin/HR (handled above) receive implicit can_edit;
  // standard employees require explicit membership, ownership, or task assignment.
  return {
    project,
    accessLevel: "no_access" as const,
  };
}

function requireProjectPerm(permissionCode: string, requireEditOnProject = false) {
  const permMiddleware = requirePermission(permissionCode);
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    permMiddleware(req, res, async (err?: any) => {
      if (err) return next(err);
      const projectId = req.params?.id;
      if (!projectId) return next();
      try {
        const { project, accessLevel } = await resolveProjectAccess(req, projectId);
        if (!project) {
          return res.status(404).json({ error: "Project not found in this workspace." });
        }
        if (accessLevel === "no_access") {
          return res.status(403).json({
            error: "Forbidden: You do not have access to this project.",
            code: "PROJECT_NO_ACCESS",
          });
        }
        if (requireEditOnProject && accessLevel === "can_view") {
          return res.status(403).json({
            error: "Forbidden: Your project access is read-only (Can View).",
            code: "PROJECT_READ_ONLY",
          });
        }
        (req as any).projectRecord = project;
        (req as any).projectAccessLevel = accessLevel;
        return next();
      } catch (checkErr: any) {
        return res.status(500).json({ error: checkErr?.message || "Project access check failed" });
      }
    });
  };
}

async function createNotification(
  tenantId: string,
  projectId: string,
  type: string,
  title: string,
  message: string,
  targetUserIds?: string[] | string | null,
  tab: string = "tasks"
) {
  try {
    // 1. Legacy project notification log (for historical audit completeness)
    const primaryTarget = Array.isArray(targetUserIds) ? targetUserIds[0] || null : targetUserIds || null;
    await db.projectNotification.create({
      data: {
        tenantId,
        projectId,
        userId: primaryTarget,
        type,
        title,
        message,
        isUnread: true,
      },
    }).catch(() => {});

    // 2. Migrate to Default System Notifications (NotificationService) scoped to tenantId & excluding Super Admin
    const orgUsers = await getOrganizationUsers(tenantId);
    const allowedUserIds = new Set(orgUsers.filter((u) => u.userId).map((u) => String(u.userId)));

    let recipients: string[] = [];
    if (Array.isArray(targetUserIds) && targetUserIds.length > 0) {
      recipients = targetUserIds.map(String).filter((id) => allowedUserIds.has(id));
    } else if (typeof targetUserIds === "string" && targetUserIds && allowedUserIds.has(targetUserIds)) {
      recipients = [targetUserIds];
    } else {
      // @bounded-exception: internal-service-helper — Internal FN createNotification (projectMember) requires complete scoped set for transactional/business integrity
      const members = await db.projectMember.findMany({
        where: { tenantId, projectId, accessLevel: { not: "no_access" } },
        select: { userId: true },
      });
      recipients = members
        .map((m: any) => String(m.userId || ""))
        .filter((uid: string) => uid && allowedUserIds.has(uid));
    }

    const uniqueRecipients = Array.from(new Set(recipients));
    const prefRows =
      uniqueRecipients.length > 0 && db.projectNotificationPreference?.findMany
        // @bounded-exception: internal-service-helper — Internal FN createNotification (projectNotificationPreference) requires complete scoped set for transactional/business integrity
        ? await db.projectNotificationPreference
            .findMany({
              where: { tenantId, userId: { in: uniqueRecipients } },
            })
            .catch(() => [])
        : [];
    const prefByUser = new Map<string, any>(prefRows.map((p: any) => [String(p.userId), p]));
    const modeField =
      type === "task_assigned"
        ? "assignedMode"
        : type === "overdue"
          ? "overdueMode"
          : type === "comment"
            ? "replyMode"
            : type === "mention"
              ? "mentionedMode"
              : null;

    const inAppUserIds: string[] = [];
    const emailUserIds: string[] = [];
    for (const uid of uniqueRecipients) {
      const pref = prefByUser.get(uid);
      const mode = String((modeField && pref?.[modeField]) || (type === "task_assigned" || type === "overdue" ? "all" : "in_app")).toLowerCase();
      if (mode === "none" || mode === "mute") continue;
      inAppUserIds.push(uid);
      if (mode === "all" || mode === "email" || mode === "email_and_in_app") {
        emailUserIds.push(uid);
      }
    }

    const actionUrl = `/projects?project=${projectId}&tab=${tab}`;
    const emailTemplateId =
      type === "overdue"
        ? "project-deadline-reminder"
        : type === "completed"
          ? "project-milestone-completed"
          : "project-task-assigned";
    const whatsappEventKey =
      type === "overdue"
        ? "project.deadline_reminder"
        : type === "completed"
          ? "project.milestone_completed"
          : "project.task_assigned";

    if (inAppUserIds.length > 0) {
      await EcosystemDispatchService.dispatch({
        tenantId,
        userIds: inAppUserIds,
        eventKey: `project.${type}`,
        title,
        message,
        module: "PROJECTS",
        actionUrl,
        entityTitle: title,
        emailTemplateId,
        whatsappEventKey,
        enableEmail: emailUserIds.length > 0 && (type === "task_assigned" || type === "overdue"),
        enableWhatsApp: type === "task_assigned" || type === "overdue",
        metadata: { projectId, eventType: type },
      }).catch(() => {});
    } else if (uniqueRecipients.length === 0) {
      await NotificationService.createNotification({
        tenantId,
        title,
        message,
        type: "PROJECTS",
        actionUrl,
        metadata: { projectId, eventType: type },
      }).catch(() => {});
    }
  } catch {}
}

function formatProjectSummary(p: any) {
  const tasks = Array.isArray(p.tasks) ? p.tasks : [];
  const doneCount = tasks.filter((t: any) => String(t.status || "").toLowerCase() === "done").length;
  const computedProgress =
    tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : Number(p.progress || 0);

  return {
    id: p.id,
    name: p.name,
    description: p.description || "",
    status: p.status,
    priority: p.priority,
    color: p.color || "#0d6efd",
    section: p.section || "all",
    isFavorite: Boolean(p.isFavorite),
    isArchived: Boolean(p.isArchived),
    isDeleted: Boolean(p.isDeleted),
    clientName: p.clientName || "",
    budget: Number(p.budget || 0),
    hourlyRate: Number(p.hourlyRate || 0),
    healthStatus: p.healthStatus || "on_track",
    healthSummary: p.healthSummary || "",
    isTemplate: Boolean(p.isTemplate),
    progress: computedProgress,
    startDate: p.startDate ? p.startDate.toISOString().slice(0, 10) : "",
    dueDate: p.dueDate ? p.dueDate.toISOString().slice(0, 10) : "",
    taskStates: Array.isArray(p.taskStates) && p.taskStates.length > 0 ? p.taskStates : DEFAULT_TASK_STATES,
    tagsCatalog: Array.isArray(p.tagsCatalog) && p.tagsCatalog.length > 0 ? p.tagsCatalog : DEFAULT_TAGS_CATALOG,
    shareToken: p.shareToken || null,
    chatGroupId: p.chatGroupId || null,
    chatThreadId: p.chatGroupId ? `group_${p.chatGroupId}` : null,
    members: Array.isArray(p.members)
      ? p.members.map((m: any) => ({
          id: m.id,
          userId: m.userId,
          name: m.name,
          email: m.email,
          avatarUrl: m.avatarUrl,
          accessLevel: m.accessLevel,
          inviteStatus: m.inviteStatus,
          lastActiveAt: m.lastActiveAt ? m.lastActiveAt.toISOString() : m.createdAt?.toISOString(),
          createdAt: m.createdAt?.toISOString(),
        }))
      : [],
    taskCount: tasks.length,
    doneCount,
    createdAt: p.createdAt?.toISOString?.() || new Date().toISOString(),
    updatedAt: p.updatedAt?.toISOString?.() || new Date().toISOString(),
  };
}

function formatTask(t: any) {
  const subtasks = Array.isArray(t.subtasks) ? t.subtasks : [];
  const doneSubs = subtasks.filter((s: any) => Boolean(s?.done)).length;
  const derivedProgress =
    subtasks.length > 0 ? Math.round((doneSubs / subtasks.length) * 100) : Number(t.progress ?? (t.status === "done" ? 100 : 0));

  const assignees = Array.isArray(t.assignees)
    ? t.assignees
    : t.assignedTo
      ? [{ name: t.assignedTo, email: "", avatarUrl: null }]
      : [];

  return {
    id: t.id,
    projectId: t.projectId,
    taskKey: t.taskKey || `PRJ-${String(t.id).slice(0, 4).toUpperCase()}`,
    title: t.title,
    description: t.description || "",
    status: t.status || "todo",
    priority: t.priority || "medium",
    assignee: t.assignedTo || assignees[0]?.name || "Unassigned",
    assignees,
    viewers: Array.isArray(t.viewers) ? t.viewers : [],
    tags: Array.isArray(t.tags) ? t.tags : [],
    subtasks,
    parentTaskId: t.parentTaskId || null,
    sprintId: t.sprintId || null,
    storyPoints: Number(t.storyPoints || 0),
    blockedByTaskIds: Array.isArray(t.blockedByTaskIds) ? t.blockedByTaskIds : [],
    estimatedHours: Number(t.estimatedHours || 0),
    billable: t.billable !== false,
    recurrenceRule: t.recurrenceRule || null,
    customFields: t.customFields || null,
    attachments: Array.isArray(t.attachments) ? t.attachments : [],
    progress: derivedProgress,
    coverUrl: t.coverUrl || null,
    createdBy: t.createdBy || "Workspace User",
    comments: Array.isArray(t.comments) ? t.comments : [],
    activities: Array.isArray(t.activities) ? t.activities : [],
    isFavorite: Boolean(t.isFavorite),
    dueDate: t.dueDate ? t.dueDate.toISOString() : "",
    scheduledStart: t.scheduledStart ? t.scheduledStart.toISOString() : "",
    scheduledEnd: t.scheduledEnd ? t.scheduledEnd.toISOString() : "",
    closedAt: t.closedAt ? t.closedAt.toISOString() : "",
    createdAt: t.createdAt?.toISOString?.() || new Date().toISOString(),
    updatedAt: t.updatedAt?.toISOString?.() || new Date().toISOString(),
  };
}

// ============================================================================
// 1. WORKSPACE DIRECTORY & SETTINGS
// ============================================================================

projectsWorkspaceRouter.get(
  "/workspace",
  requirePermission("project.dashboard.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const search = String(req.query.search || "").trim().toLowerCase();
      const isAdmin = isAdminUser(req);
      const userId = req.user?.userId || req.user?.id;
      const email = String(req.user?.email || "").toLowerCase();

      const allRaw = await db.project.findMany({
        where: { tenantId, isTemplate: false },
        include: {
          tasks: { select: { id: true, status: true, assignees: true, viewers: true, assignedTo: true } },
          members: true,
        },
        orderBy: [{ updatedAt: "desc" }],
        take: resolveSafeTake(req),
        skip: resolveSafeSkip(req, resolveSafeTake(req)),
      });

      const visible = allRaw.filter((p: any) => {
        if (!isAdmin) {
          const members = Array.isArray(p.members) ? p.members : [];
          const tasks = Array.isArray(p.tasks) ? p.tasks : [];
          const isOwner = Boolean(userId && p.ownerId && String(p.ownerId) === String(userId));
          const hasTaskAssignment = tasks.some(
            (t: any) =>
              personMatchesTaskList(t.assignees, userId, email) ||
              personMatchesTaskList(t.viewers, userId, email) ||
              Boolean(userId && t.assignedTo && String(t.assignedTo) === String(userId)) ||
              Boolean(email && t.assignedTo && String(t.assignedTo).toLowerCase() === email)
          );
          if (members.length > 0) {
            const match = members.find(
              (m: any) =>
                (userId && m.userId === userId) ||
                (email && String(m.email || "").toLowerCase() === email)
            );
            if (!isOwner && !hasTaskAssignment && (!match || match.accessLevel === "no_access")) {
              return false;
            }
            if (!isOwner && match?.accessLevel === "no_access" && !hasTaskAssignment) {
              return false;
            }
          } else if (!isOwner && !hasTaskAssignment) {
            return false;
          }
        }
        if (search && !String(p.name || "").toLowerCase().includes(search)) {
          return false;
        }
        return true;
      });

      const formatted = visible.map(formatProjectSummary);
      const activeList = formatted.filter((p: any) => !p.isArchived && !p.isDeleted);

      return res.json({
        favorites: activeList.filter((p: any) => p.isFavorite),
        allProjects: activeList.filter((p: any) => p.section !== "company_stuff"),
        companyStuff: activeList.filter((p: any) => p.section === "company_stuff"),
        archivedProjects: formatted.filter((p: any) => p.isArchived && !p.isDeleted),
        deletedProjects: formatted.filter((p: any) => p.isDeleted),
        lastUpdatedAt:
          formatted[0]?.updatedAt || new Date().toISOString(),
      });
    } catch (err: any) {
      console.error("GET /projects/workspace error:", err);
      return res.status(500).json({ error: err.message || "Failed to load projects workspace" });
    }
  }
);

// ============================================================================
// 1B. AI VOICE TEAMMATE, DIFF REVIEW, DAILY DIGEST & 4-WEEK PLANNER (WAVE FS-6)
// ============================================================================

projectsWorkspaceRouter.post(
  "/ai/capture-diff",
  requirePermission("project.dashboard.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const transcript = String(req.body?.transcript || "").trim();
      const projectId = req.body?.projectId ? String(req.body.projectId).trim() : null;

      if (projectId) {
        const proj = await db.project.findFirst({
          where: { id: projectId, tenantId },
          select: { id: true },
        });
        if (!proj) return res.status(404).json({ error: "Project not found in workspace" });
      }

      const existingTasks = await db.projectTask.findMany({
        where: {
          tenantId,
          ...(projectId ? { projectId } : {}),
        },
        select: { id: true, title: true, status: true, dueDate: true },
        orderBy: { updatedAt: "desc" },
        take: 80,
      });

      const parsed = parseVoiceCaptureToDiffs({
        transcript,
        existingTasks,
      });

      if (!parsed.ok) {
        return res.status(400).json({
          success: false,
          error: parsed.error || "Capture is too short to extract updates.",
          providerMode: parsed.providerMode,
        });
      }

      return res.json({
        success: true,
        ...parsed,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to parse voice capture" });
    }
  }
);

projectsWorkspaceRouter.post(
  "/ai/apply-diffs",
  requirePermission("project.tasks.create"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const diffs = Array.isArray(req.body?.diffs) ? req.body.diffs : [];
      if (diffs.length === 0) {
        return res.status(400).json({ error: "At least one approved diff is required." });
      }
      if (diffs.length > 25) {
        return res.status(400).json({ error: "Cannot apply more than 25 diffs in a single batch." });
      }

      let targetProjectId = req.body?.projectId ? String(req.body.projectId).trim() : "";
      if (targetProjectId) {
        const found = await db.project.findFirst({
          where: { id: targetProjectId, tenantId, isDeleted: false },
          select: { id: true },
        });
        if (!found) return res.status(404).json({ error: "Target project not found in workspace." });
      } else {
        const fallback = await db.project.findFirst({
          where: { tenantId, isTemplate: false, isDeleted: false, isArchived: false },
          orderBy: { updatedAt: "desc" },
          select: { id: true },
        });
        if (!fallback) {
          return res.status(400).json({
            error: "Create an active project first before applying AI task diffs.",
          });
        }
        targetProjectId = fallback.id;
      }

      const actorId = String(req.user?.userId || req.user?.id || "");
      const actorEmail = req.user?.email || null;
      const actorName = String(
        (req.user as any)?.profile?.fullName || (req.user as any)?.name || actorEmail || "AI Teammate"
      );

      const createdTaskIds: string[] = [];
      const updatedTaskIds: string[] = [];
      const createdRiskIds: string[] = [];

      for (const raw of diffs) {
        const kind = String(raw?.kind || "").toLowerCase();
        const title = String(raw?.title || "").trim().slice(0, 240);
        if (!title && kind !== "update_status" && kind !== "move_deadline") continue;

        if (kind === "create_task") {
          const priorityRaw = String(raw?.proposedPriority || "medium").toLowerCase();
          const priority = ["low", "medium", "high", "critical"].includes(priorityRaw)
            ? priorityRaw
            : "medium";
          const parsedDue =
            raw?.proposedDueDate && !Number.isNaN(new Date(raw.proposedDueDate).getTime())
              ? new Date(raw.proposedDueDate)
              : null;

          const created = await db.projectTask.create({
            data: {
              tenantId,
              projectId: targetProjectId,
              title,
              description: raw?.summary ? String(raw.summary).slice(0, 1000) : null,
              status: "todo",
              priority,
              assignedTo: raw?.assignedTo ? String(raw.assignedTo).slice(0, 140) : actorName,
              assignees: [],
              viewers: [],
              tags: ["ai-capture"],
              subtasks: [],
              attachments: [],
              progress: 0,
              createdBy: actorName,
              comments: [],
              activities: [
                {
                  id: `act-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  actor: actorName,
                  action: "created task via AI Voice Teammate",
                  createdAt: new Date().toISOString(),
                },
              ],
              dueDate: parsedDue,
            },
          });
          createdTaskIds.push(created.id);
        } else if (kind === "update_status" && raw?.targetTaskId) {
          const targetId = String(raw.targetTaskId).trim();
          const nextStatusRaw = String(raw?.proposedStatus || "in_progress").toLowerCase();
          const nextStatus = ["todo", "in_progress", "done", "blocked"].includes(nextStatusRaw)
            ? nextStatusRaw
            : "in_progress";
          const updated = await db.projectTask.updateMany({
            where: { id: targetId, tenantId },
            data: {
              status: nextStatus,
              ...(nextStatus === "done" ? { progress: 100, closedAt: new Date() } : {}),
            },
          });
          if (updated.count > 0) updatedTaskIds.push(targetId);
        } else if (kind === "move_deadline" && raw?.targetTaskId && raw?.proposedDueDate) {
          const targetId = String(raw.targetTaskId).trim();
          const nextDue = new Date(raw.proposedDueDate);
          if (!Number.isNaN(nextDue.getTime())) {
            const updated = await db.projectTask.updateMany({
              where: { id: targetId, tenantId },
              data: { dueDate: nextDue },
            });
            if (updated.count > 0) updatedTaskIds.push(targetId);
          }
        } else if (kind === "log_risk") {
          const sevRaw = String(raw?.severity || "medium").toLowerCase();
          const severity = ["low", "medium", "high", "critical"].includes(sevRaw) ? sevRaw : "medium";
          const risk = await db.projectRisk.create({
            data: {
              tenantId,
              projectId: targetProjectId,
              type: "risk",
              title: title || "Captured project blocker",
              description: raw?.summary ? String(raw.summary).slice(0, 1000) : null,
              severity,
              probability: "medium",
              status: "open",
              ownerName: actorName,
              mitigation: raw?.conflictHint ? String(raw.conflictHint).slice(0, 500) : null,
              createdBy: actorId || null,
            },
          });
          createdRiskIds.push(risk.id);
        }
      }

      const appliedCount = createdTaskIds.length + updatedTaskIds.length + createdRiskIds.length;
      await AuditService.logMutation({
        tenantId,
        actorId: actorId || null,
        actorEmail,
        action: "AI_CAPTURE_DIFFS_APPLIED",
        entityType: "project",
        entityId: targetProjectId,
        metadata: {
          appliedCount,
          createdTaskIds,
          updatedTaskIds,
          createdRiskIds,
        },
      }).catch(() => {});

      return res.status(201).json({
        success: true,
        projectId: targetProjectId,
        appliedCount,
        createdTaskIds,
        updatedTaskIds,
        createdRiskIds,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to apply AI capture diffs" });
    }
  }
);

projectsWorkspaceRouter.get(
  "/ai/daily-digest",
  requirePermission("project.dashboard.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const [projects, tasks, risks] = await Promise.all([
        db.project.findMany({
          where: { tenantId, isTemplate: false, isDeleted: false },
          select: { id: true, name: true, isArchived: true, isDeleted: true },
          orderBy: { updatedAt: "desc" },
          take: 50,
        }),
        db.projectTask.findMany({
          where: { tenantId },
          select: { id: true, projectId: true, title: true, status: true, dueDate: true, updatedAt: true },
          orderBy: { updatedAt: "desc" },
          take: 150,
        }),
        db.projectRisk.findMany({
          where: { tenantId },
          select: {
            id: true,
            projectId: true,
            title: true,
            severity: true,
            type: true,
            ownerName: true,
            status: true,
            dueDate: true,
          },
          orderBy: { updatedAt: "desc" },
          take: 80,
        }),
      ]);

      const digest = buildDailyDigestPayload({ projects, tasks, risks });
      return res.json({
        success: true,
        providerMode: "deterministic_parser",
        ...digest,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to build daily digest" });
    }
  }
);

projectsWorkspaceRouter.post(
  "/ai/draft-plan",
  requirePermission("project.projects.create"),
  async (req: AuthRequest, res: Response) => {
    try {
      const draft = draftAiProjectPlan({
        goal: String(req.body?.goal || ""),
        template: req.body?.template ? String(req.body.template) : undefined,
        startDate: req.body?.startDate ? String(req.body.startDate) : undefined,
        teamSize: req.body?.teamSize !== undefined ? Number(req.body.teamSize) : undefined,
      });

      if (!draft.ok || !draft.plan) {
        return res.status(400).json({
          success: false,
          error: draft.error || "Unable to draft project plan.",
          providerMode: "deterministic_parser",
        });
      }

      return res.json({
        success: true,
        providerMode: "deterministic_parser",
        plan: draft.plan,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to draft AI project plan" });
    }
  }
);

projectsWorkspaceRouter.post(
  "/",
  requirePermission("project.projects.create"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const body = req.body || {};
      const name = String(body.name || "").trim();
      if (!name) return res.status(400).json({ error: "Project name is required" });

      const creatorEmail = String(req.user?.email || "owner@workspace.local").trim().toLowerCase();
      const creatorName = String((req.user as any)?.profile?.fullName || (req.user as any)?.name || creatorEmail);
      const creatorId = req.user?.userId || req.user?.id || null;

      const project = await db.project.create({
        data: {
          tenantId,
          name,
          description: body.description ? String(body.description) : null,
          status: body.status || "in_progress",
          priority: body.priority || "medium",
          color: body.color || "#0d6efd",
          section: body.section === "company_stuff" ? "company_stuff" : "all",
          isFavorite: Boolean(body.isFavorite),
          clientName: body.clientName ? String(body.clientName) : null,
          customerId: body.customerId ? String(body.customerId) : null,
          departmentId: body.departmentId ? String(body.departmentId) : null,
          ownerId: creatorId ? String(creatorId) : null,
          currency: body.currency ? String(body.currency).slice(0, 10) : "INR",
          budget: body.budget ? Number(body.budget) || 0 : 0,
          startDate: body.startDate ? new Date(body.startDate) : null,
          dueDate: body.dueDate ? new Date(body.dueDate) : null,
          taskStates: DEFAULT_TASK_STATES,
          tagsCatalog: DEFAULT_TAGS_CATALOG,
          shareToken: crypto.randomBytes(12).toString("hex"),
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
        include: { tasks: true, members: true },
      });

      const chatRes = await EntityChatBridgeService.ensureEntityChatGroup({
        tenantId,
        category: "project",
        sourceEntityId: project.id,
        name: project.name,
        description: project.description,
        ownerUserId: creatorId ? String(creatorId) : undefined,
        memberUserIds: creatorId ? [String(creatorId)] : [],
      }).catch(() => null);
      if (chatRes?.group?.id) {
        (project as any).chatGroupId = chatRes.group.id;
      }

      if (project.dueDate) {
        await CalendarSyncService.upsertLinkedCalendarEvent({
          tenantId,
          userId: creatorId ? String(creatorId) : null,
          sourceModule: "project_deadline",
          sourceId: project.id,
          sourceUrl: `/projects?project=${project.id}&tab=overview`,
          title: `Project Deadline: ${project.name}`,
          description: project.description || `Delivery deadline for ${project.name}`,
          startDate: project.dueDate,
          dueDate: project.dueDate,
          category: "projects",
        }).catch(() => {});
      }

      await AuditService.record({
        tenantId,
        actorId: creatorId ? String(creatorId) : null,
        action: "project.created",
        entityType: "Project",
        entityId: project.id,
        newValues: { name: project.name, budget: Number(project.budget || 0), currency: (project as any).currency || "INR" },
      }).catch(() => {});

      return res.status(201).json(formatProjectSummary(project));
    } catch (err: any) {
      console.error("POST /projects error:", err);
      return res.status(500).json({ error: err.message || "Failed to create project" });
    }
  }
);

projectsWorkspaceRouter.get(
  "/notifications/preferences",
  requirePermission("project.notifications.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const userId = String(req.user?.userId || req.user?.id || "");
      let pref = await db.projectNotificationPreference.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (!pref) {
        pref = {
          mentionedMode: "in_app",
          replyMode: "in_app",
          assignedMode: "in_app",
          overdueMode: "in_app",
          dailySummaryMode: "none",
          weeklySummaryMode: "none",
          monthlySummaryMode: "none",
        };
      }
      return res.json(pref);
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to fetch notification preferences" });
    }
  }
);

projectsWorkspaceRouter.put(
  "/notifications/preferences",
  requirePermission("project.notifications.manage"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const userId = String(req.user?.userId || req.user?.id || "");
      const valid = new Set(["none", "in_app", "email"]);
      const pick = (val: any, fallback: string) => (valid.has(String(val)) ? String(val) : fallback);
      const b = req.body || {};

      const updated = await db.projectNotificationPreference.upsert({
        where: { tenantId_userId: { tenantId, userId } },
        create: {
          tenantId,
          userId,
          mentionedMode: pick(b.mentionedMode, "in_app"),
          replyMode: pick(b.replyMode, "in_app"),
          assignedMode: pick(b.assignedMode, "in_app"),
          overdueMode: pick(b.overdueMode, "in_app"),
          dailySummaryMode: pick(b.dailySummaryMode, "none"),
          weeklySummaryMode: pick(b.weeklySummaryMode, "none"),
          monthlySummaryMode: pick(b.monthlySummaryMode, "none"),
        },
        update: {
          ...(b.mentionedMode !== undefined ? { mentionedMode: pick(b.mentionedMode, "none") } : {}),
          ...(b.replyMode !== undefined ? { replyMode: pick(b.replyMode, "none") } : {}),
          ...(b.assignedMode !== undefined ? { assignedMode: pick(b.assignedMode, "none") } : {}),
          ...(b.overdueMode !== undefined ? { overdueMode: pick(b.overdueMode, "none") } : {}),
          ...(b.dailySummaryMode !== undefined ? { dailySummaryMode: pick(b.dailySummaryMode, "none") } : {}),
          ...(b.weeklySummaryMode !== undefined ? { weeklySummaryMode: pick(b.weeklySummaryMode, "none") } : {}),
          ...(b.monthlySummaryMode !== undefined ? { monthlySummaryMode: pick(b.monthlySummaryMode, "none") } : {}),
        },
      });
      return res.json(updated);
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to save preferences" });
    }
  }
);

// ============================================================================
// 2. PROJECT DETAIL, META, ARCHIVE & DELETE
// ============================================================================

projectsWorkspaceRouter.get(
  "/:id/workspace-detail",
  requireProjectPerm("project.projects.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id } = req.params;
      const project = await db.project.findFirst({
        where: { id, tenantId },
        include: {
          tasks: { orderBy: { createdAt: "desc" } },
          members: { orderBy: { createdAt: "asc" } },
          milestones: { orderBy: { dueDate: "asc" } },
          risks: { orderBy: { createdAt: "desc" } },
        },
      });
      if (!project) return res.status(404).json({ error: "Project not found" });

      if (!project.shareToken) {
        const shareToken = crypto.randomBytes(12).toString("hex");
        await db.project.update({ where: { id: project.id }, data: { shareToken } }).catch(() => {});
        project.shareToken = shareToken;
      }

      const orgUsers = await getOrganizationUsers(tenantId);
      const allowedEmails = new Set(orgUsers.map((u) => u.email.toLowerCase()));
      const filteredProject = {
        ...project,
        members: (project.members || []).filter(
          (m: any) => !m.email || allowedEmails.has(String(m.email).toLowerCase()) || String(m.inviteStatus) === "pending"
        ),
      };

      const health = computeProjectHealthMetrics({
        tasks: project.tasks || [],
        milestones: project.milestones || [],
        risks: project.risks || [],
        members: filteredProject.members || [],
      });

      return res.json({
        project: formatProjectSummary(filteredProject),
        tasks: (project.tasks || []).map(formatTask),
        milestones: project.milestones || [],
        risks: project.risks || [],
        health,
        myAccessLevel: (req as any).projectAccessLevel || "can_edit",
        orgUsers,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to fetch workspace detail" });
    }
  }
);

// GET /api/projects/:id/health - Deterministic real-data Project Health Score, 7-bar sparkline & workload hints
projectsWorkspaceRouter.get(
  "/:id/health",
  requireProjectPerm("project.projects.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id } = req.params;
      const project = await db.project.findFirst({
        where: { id, tenantId },
        include: {
          tasks: true,
          milestones: true,
          risks: true,
          members: true,
        },
      });
      if (!project) return res.status(404).json({ error: "Project not found" });

      const health = computeProjectHealthMetrics({
        tasks: project.tasks || [],
        milestones: project.milestones || [],
        risks: project.risks || [],
        members: project.members || [],
      });

      return res.json({
        success: true,
        projectId: project.id,
        ...health,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to compute project health" });
    }
  }
);

// GET /api/projects/:id/activity - Date-grouped Project Activity feed with optional ?person= filter
projectsWorkspaceRouter.get(
  "/:id/activity",
  requireProjectPerm("project.projects.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id } = req.params;
      const person = typeof req.query.person === "string" ? req.query.person : undefined;

      const project = await db.project.findFirst({
        where: { id, tenantId },
        include: {
          tasks: { orderBy: { updatedAt: "desc" }, take: 80 },
          discussions: { orderBy: { createdAt: "desc" }, take: 50 },
          milestones: { orderBy: { updatedAt: "desc" }, take: 30 },
          risks: { orderBy: { updatedAt: "desc" }, take: 30 },
        },
      });
      if (!project) return res.status(404).json({ error: "Project not found" });

      const feed = buildProjectActivityFeed({
        tasks: project.tasks || [],
        discussions: project.discussions || [],
        milestones: project.milestones || [],
        risks: project.risks || [],
        personFilter: person,
      });

      return res.json({
        success: true,
        projectId: project.id,
        ...feed,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to fetch project activity" });
    }
  }
);

// POST /api/projects/:id/risks/:riskId/triage - Reassign, Move Deadline, Nudge Owner, Dismiss, or Blocked Reason
projectsWorkspaceRouter.post(
  "/:id/risks/:riskId/triage",
  requireProjectPerm("project.projects.edit", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, riskId } = req.params;
      const action = String(req.body?.action || "").toLowerCase().trim();
      const allowedActions = ["reassign", "move_deadline", "nudge", "dismiss", "blocked_reason"];
      if (!allowedActions.includes(action)) {
        return res.status(400).json({
          error: `Unsupported triage action. Expected one of: ${allowedActions.join(", ")}`,
        });
      }

      const existing = await db.projectRisk.findFirst({
        where: { id: riskId, projectId, tenantId },
      });
      if (!existing) {
        return res.status(404).json({ error: "Project risk not found" });
      }

      const actorId = String(req.user?.userId || req.user?.id || "");
      const actorEmail = req.user?.email || null;
      const actorName = String(
        (req.user as any)?.profile?.fullName || (req.user as any)?.name || actorEmail || "Manager"
      );
      const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
      const prevMitigation = existing.mitigation ? `${existing.mitigation}\n` : "";

      const updateData: Record<string, any> = {};

      if (action === "reassign") {
        const ownerName = String(req.body?.ownerName || "").trim();
        if (!ownerName) {
          return res.status(400).json({ error: "New owner name is required to reassign risk." });
        }
        updateData.ownerName = ownerName.slice(0, 150);
        if (req.body?.ownerId) updateData.ownerId = String(req.body.ownerId).slice(0, 36);
        updateData.mitigation = `${prevMitigation}[${stamp}] Reassigned to ${ownerName} by ${actorName}.`;
      } else if (action === "move_deadline") {
        const rawDate = String(req.body?.dueDate || "").trim();
        const nextDue = new Date(rawDate);
        if (!rawDate || Number.isNaN(nextDue.getTime())) {
          return res.status(400).json({ error: "A valid ISO dueDate is required to move deadline." });
        }
        updateData.dueDate = nextDue;
        const note = req.body?.reason ? ` (${String(req.body.reason).trim().slice(0, 200)})` : "";
        updateData.mitigation = `${prevMitigation}[${stamp}] Due date moved to ${nextDue.toISOString().slice(0, 10)} by ${actorName}${note}.`;
      } else if (action === "nudge") {
        const nudgeMessage =
          String(req.body?.message || "").trim().slice(0, 400) ||
          `Please share a status update on risk "${existing.title}".`;
        updateData.mitigation = `${prevMitigation}[${stamp}] Nudge sent to ${existing.ownerName || "Owner"}: ${nudgeMessage}`;
        await NotificationService.createNotification({
          tenantId,
          title: `Risk Check-in: ${existing.title}`,
          message: nudgeMessage,
          type: "PROJECTS",
          actionUrl: `/projects?project=${encodeURIComponent(projectId)}&tab=risks`,
          metadata: { projectId, riskId, eventType: "RISK_NUDGE", actorName },
        }).catch(() => {});
      } else if (action === "dismiss") {
        const reason = String(req.body?.reason || "Resolved / accepted by owner").trim().slice(0, 300);
        updateData.status = "mitigated";
        updateData.mitigation = `${prevMitigation}[${stamp}] Dismissed/mitigated by ${actorName}: ${reason}`;
      } else if (action === "blocked_reason") {
        const reason = String(req.body?.reason || "").trim();
        if (reason.length < 3) {
          return res.status(400).json({ error: "Please provide a brief blocked reason (at least 3 characters)." });
        }
        updateData.status = "open";
        updateData.severity = "high";
        updateData.mitigation = `${prevMitigation}[${stamp}] [BLOCKED] ${reason.slice(0, 400)} (logged by ${actorName})`;
      }

      const updated = await db.projectRisk.update({
        where: { id: existing.id },
        data: updateData,
      });

      await AuditService.logMutation({
        tenantId,
        actorId: actorId || null,
        actorEmail,
        action: `PROJECT_RISK_TRIAGE_${action.toUpperCase()}`,
        entityType: "project_risk",
        entityId: existing.id,
        oldState: {
          status: existing.status,
          severity: existing.severity,
          ownerName: existing.ownerName,
          dueDate: existing.dueDate,
        },
        newState: {
          status: updated.status,
          severity: updated.severity,
          ownerName: updated.ownerName,
          dueDate: updated.dueDate,
        },
      }).catch(() => {});

      return res.json({
        success: true,
        action,
        risk: updated,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to triage project risk" });
    }
  }
);

projectsWorkspaceRouter.patch(
  "/:id/meta",
  requireProjectPerm("project.projects.edit", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id } = req.params;
      const b = req.body || {};

      const data: any = {};
      if (b.name !== undefined && String(b.name).trim()) data.name = String(b.name).trim();
      if (b.description !== undefined) data.description = b.description;
      if (b.color !== undefined) data.color = String(b.color);
      if (b.section !== undefined) data.section = b.section === "company_stuff" ? "company_stuff" : "all";
      if (b.isFavorite !== undefined) data.isFavorite = Boolean(b.isFavorite);
      if (b.isArchived !== undefined) data.isArchived = Boolean(b.isArchived);
      if (b.isDeleted !== undefined) data.isDeleted = Boolean(b.isDeleted);
      if (b.taskStates !== undefined) data.taskStates = b.taskStates;
      if (b.tagsCatalog !== undefined) data.tagsCatalog = b.tagsCatalog;
      if (b.regenerateShareToken) data.shareToken = crypto.randomBytes(12).toString("hex");
      if (b.clientName !== undefined) data.clientName = b.clientName;
      if (b.status !== undefined) data.status = b.status;
      if (b.dueDate !== undefined) data.dueDate = b.dueDate ? new Date(b.dueDate) : null;
      if (b.startDate !== undefined) data.startDate = b.startDate ? new Date(b.startDate) : null;

      const updated = await db.project.update({
        where: { id },
        data,
        include: { tasks: true, members: true },
      });

      if (b.name !== undefined || b.description !== undefined || b.isArchived !== undefined) {
        await EntityChatBridgeService.updateEntityChatMetadata({
          tenantId,
          category: "project",
          sourceEntityId: id,
          name: b.name !== undefined ? updated.name : undefined,
          description: b.description !== undefined ? updated.description : undefined,
          isArchived: b.isArchived !== undefined ? updated.isArchived : undefined,
        }).catch(() => {});
      }

      const participantUserIds = (updated.members || []).map((m: any) => String(m.userId || "")).filter(Boolean);
      if (updated.isDeleted || updated.isArchived || updated.status === "cancelled") {
        await CalendarSyncService.deleteLinkedCalendarEvent({
          tenantId,
          expectedSourceTenantId: updated.tenantId,
          sourceModule: "project_deadline",
          sourceId: id,
        }).catch((err: any) => console.warn("[ProjectsWorkspace] Meta cleanup failed:", err?.message || err));
      } else if (
        b.dueDate !== undefined ||
        b.name !== undefined ||
        b.description !== undefined ||
        b.isArchived !== undefined ||
        b.isDeleted !== undefined ||
        b.status !== undefined
      ) {
        await CalendarSyncService.upsertLinkedCalendarEvent({
          tenantId,
          expectedSourceTenantId: updated.tenantId,
          userId: req.user?.userId || req.user?.id || null,
          sourceModule: "project_deadline",
          sourceId: id,
          sourceUrl: `/projects?project=${id}&tab=overview`,
          title: `Project Deadline: ${updated.name}`,
          description: updated.description || `Project target deadline`,
          startDate: updated.dueDate,
          dueDate: updated.dueDate,
          category: "projects",
          participantUserIds,
        }).catch((err: any) => console.warn("[ProjectsWorkspace] Meta calendar sync failed:", err?.message || err));
      }

      return res.json(formatProjectSummary(updated));
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to update project metadata" });
    }
  }
);

projectsWorkspaceRouter.delete(
  "/:id/permanent",
  requireProjectPerm("project.projects.delete", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id } = req.params;
      const [childTasks, childMilestones, childSprints] = await Promise.all([
        // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /:id/permanent (projectTask) requires complete scoped set for transactional/business integrity
        db.projectTask.findMany({ where: { tenantId, projectId: id }, select: { id: true } }),
        // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /:id/permanent (projectMilestone) requires complete scoped set for transactional/business integrity
        db.projectMilestone.findMany({ where: { tenantId, projectId: id }, select: { id: true } }),
        // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /:id/permanent (projectSprint) requires complete scoped set for transactional/business integrity
        db.projectSprint?.findMany?.({ where: { tenantId, projectId: id }, select: { id: true } }) || [],
      ]);

      const result = await db.project.deleteMany({ where: { id, tenantId } });
      if (result.count === 0) return res.status(404).json({ error: "Project not found" });
      await AuditService.record({
        tenantId,
        actorId: req.user?.userId || null,
        action: "project.deleted",
        entityType: "Project",
        entityId: id,
      }).catch(() => {});
      await CalendarSyncService.deleteLinkedCalendarEventsBatch({
        tenantId,
        clauses: [
          { sourceModule: "project_deadline", sourceIds: [id] },
          { sourceModule: "project_task", sourceIds: (childTasks || []).map((t: any) => t.id) },
          { sourceModule: "project_milestone", sourceIds: (childMilestones || []).map((m: any) => m.id) },
          { sourceModule: "project_sprint", sourceIds: (childSprints || []).map((s: any) => s.id) },
        ],
      }).catch((err: any) => console.warn("[ProjectsWorkspace] Permanent delete calendar cleanup failed:", err?.message || err));
      await EntityChatBridgeService.updateEntityChatMetadata({
        tenantId,
        category: "project",
        sourceEntityId: id,
        isArchived: true,
      }).catch(() => {});
      return res.json({ success: true, message: "Project permanently deleted" });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to delete project" });
    }
  }
);

// ============================================================================
// 3. ENRICHED TASKS (KANBAN, TABLE, TIMELINE, DRAWER)
// ============================================================================

projectsWorkspaceRouter.get(
  "/:id/tasks",
  requireProjectPerm("project.tasks.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId } = req.params;
      const { status, priority, tag, assignee, search, sortBy } = req.query;

      const where: any = { tenantId, projectId };
      if (status && status !== "all") where.status = String(status);
      if (priority && priority !== "all") where.priority = String(priority);
      if (search) {
        where.OR = [
          { title: { contains: String(search), mode: "insensitive" } },
          { description: { contains: String(search), mode: "insensitive" } },
          { taskKey: { contains: String(search), mode: "insensitive" } },
        ];
      }

      const rows = await db.projectTask.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: resolveSafeTake(req),
        skip: resolveSafeSkip(req, resolveSafeTake(req)),
      });

      let tasks = rows.map(formatTask);
      if (tag && tag !== "all") {
        const tagLower = String(tag).toLowerCase();
        tasks = tasks.filter((t: any) =>
          (t.tags || []).some((tg: any) => String(tg?.label || tg).toLowerCase() === tagLower)
        );
      }
      if (assignee && assignee !== "all") {
        const asLower = String(assignee).toLowerCase();
        tasks = tasks.filter(
          (t: any) =>
            String(t.assignee || "").toLowerCase().includes(asLower) ||
            (t.assignees || []).some((a: any) => String(a?.name || "").toLowerCase().includes(asLower))
        );
      }

      if (sortBy === "name") tasks.sort((a: any, b: any) => a.title.localeCompare(b.title));
      else if (sortBy === "priority") {
        const rank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
        tasks.sort((a: any, b: any) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9));
      } else if (sortBy === "dueDate") {
        tasks.sort((a: any, b: any) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
      } else if (sortBy === "assignee") {
        tasks.sort((a: any, b: any) => a.assignee.localeCompare(b.assignee));
      }

      return res.json({ tasks });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to load tasks" });
    }
  }
);

projectsWorkspaceRouter.post(
  "/:id/tasks",
  requireProjectPerm("project.tasks.create", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId } = req.params;
      const b = req.body || {};
      const title = String(b.title || "").trim();
      if (!title) return res.status(400).json({ error: "Task title is required" });

      const count = await db.projectTask.count({ where: { projectId, tenantId } });
      const taskKey = b.taskKey || `A-${198 + count}`;
      const creatorName = String((req.user as any)?.profile?.fullName || req.user?.email || "Workspace User");

      const subtasks = Array.isArray(b.subtasks) ? b.subtasks : [];
      const doneCount = subtasks.filter((s: any) => s?.done).length;
      const progress = subtasks.length > 0 ? Math.round((doneCount / subtasks.length) * 100) : Number(b.progress || 0);

      let rawAssignees = Array.isArray(b.assignees) ? b.assignees : [];
      if (rawAssignees.length === 0 && (b.assigneeId || b.employeeId)) {
        rawAssignees = [
          {
            userId: b.assigneeId ? String(b.assigneeId) : undefined,
            employeeId: b.employeeId ? String(b.employeeId) : undefined,
            name: b.assignee ? String(b.assignee) : undefined,
          },
        ];
      }
      const rawViewers = Array.isArray(b.viewers) ? b.viewers : [];
      const checkAssignees = await validateAndNormalizeOrgPeople(tenantId, rawAssignees);
      if (!checkAssignees.valid) {
        return res.status(403).json({ error: checkAssignees.error });
      }
      const checkViewers = await validateAndNormalizeOrgPeople(tenantId, rawViewers);
      if (!checkViewers.valid) {
        return res.status(403).json({ error: checkViewers.error });
      }

      const assignees = checkAssignees.people;
      const viewers = checkViewers.people;
      const primaryAssignee = assignees[0]?.name || (assignees.length === 0 ? null : b.assignee || null);

      const activityInit = [
        {
          id: `act-${Date.now()}`,
          actor: creatorName,
          action: "created this task",
          createdAt: new Date().toISOString(),
        },
      ];

      const task = await db.projectTask.create({
        data: {
          tenantId,
          projectId,
          taskKey,
          title,
          description: b.description || null,
          status: b.status || "todo",
          priority: b.priority || "medium",
          assignedTo: primaryAssignee,
          assignees,
          viewers,
          tags: Array.isArray(b.tags) ? b.tags : [],
          subtasks,
          parentTaskId: b.parentTaskId || null,
          sprintId: b.sprintId || null,
          milestoneId: b.milestoneId || null,
          position: b.position !== undefined ? Number(b.position || 0) : 0,
          storyPoints: b.storyPoints !== undefined ? Number(b.storyPoints || 0) : 0,
          blockedByTaskIds: Array.isArray(b.blockedByTaskIds) ? b.blockedByTaskIds : [],
          estimatedHours: b.estimatedHours !== undefined ? Number(b.estimatedHours || 0) : 0,
          billable: b.billable !== undefined ? Boolean(b.billable) : true,
          recurrenceRule: b.recurrenceRule || null,
          customFields: b.customFields || null,
          attachments: Array.isArray(b.attachments) ? b.attachments : [],
          progress,
          coverUrl: b.coverUrl || null,
          createdBy: b.createdBy || creatorName,
          comments: [],
          activities: activityInit,
          isFavorite: Boolean(b.isFavorite),
          dueDate: b.dueDate ? new Date(b.dueDate) : null,
          scheduledStart: b.scheduledStart ? new Date(b.scheduledStart) : null,
          scheduledEnd: b.scheduledEnd ? new Date(b.scheduledEnd) : null,
        },
      });

      await syncTaskPeopleToProjectMembers(tenantId, projectId, assignees, viewers);
      const notifyUserIds = [
        ...assignees.map((a) => a.userId).filter(Boolean),
        ...viewers.map((v) => v.userId).filter(Boolean),
      ] as string[];
      if (notifyUserIds.length > 0) {
        await EntityChatBridgeService.syncEntityChatMembers({
          tenantId,
          category: "project",
          sourceEntityId: projectId,
          memberUserIds: notifyUserIds,
          addOnly: true,
        }).catch(() => {});
      }
      if (task.dueDate || task.scheduledEnd || task.scheduledStart) {
        await CalendarSyncService.upsertLinkedCalendarEvent({
          tenantId,
          userId: req.user?.userId || req.user?.id || notifyUserIds[0] || null,
          sourceModule: "project_task",
          sourceId: task.id,
          sourceUrl: `/projects?project=${projectId}&tab=tasks`,
          title: `Task Due: ${task.title}`,
          description: task.description || `Project task ${task.taskKey || ""}`,
          startDate: task.scheduledStart || task.dueDate,
          dueDate: task.dueDate || task.scheduledEnd,
          endDate: task.scheduledEnd || task.dueDate,
          category: "projects",
          participantUserIds: notifyUserIds,
        }).catch(() => {});
      }
      await db.project.update({ where: { id: projectId }, data: { updatedAt: new Date() } }).catch(() => {});

      if (primaryAssignee || notifyUserIds.length > 0) {
        await createNotification(
          tenantId,
          projectId,
          "task_assigned",
          "Task Assigned",
          `${creatorName} assigned task "${title}"${primaryAssignee ? ` to ${primaryAssignee}` : ""}.`,
          notifyUserIds,
          "tasks"
        );
      }

      await ProjectAutomationService.evaluateAndRun({
        tenantId,
        projectId,
        triggerEvent: "task.created",
        task,
        actorName: creatorName,
      }).catch(() => {});

      return res.status(201).json(formatTask(task));
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to create task" });
    }
  }
);

projectsWorkspaceRouter.put(
  "/:id/tasks/:taskId",
  requireProjectPerm("project.tasks.edit", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, taskId } = req.params;
      const b = req.body || {};

      const existing = await db.projectTask.findFirst({ where: { id: taskId, projectId, tenantId } });
      if (!existing) return res.status(404).json({ error: "Task not found" });

      const actorName = String((req.user as any)?.profile?.fullName || req.user?.email || "Team Member");
      const activities = Array.isArray(existing.activities) ? [...existing.activities] : [];

      const data: any = {};
      if (b.title !== undefined) data.title = String(b.title).trim();
      if (b.description !== undefined) data.description = b.description;
      if (b.priority !== undefined) {
        data.priority = b.priority;
        if (b.priority !== existing.priority) {
          activities.unshift({ id: `act-${Date.now()}-p`, actor: actorName, action: `changed priority to ${b.priority}`, createdAt: new Date().toISOString() });
        }
      }
      if (b.status !== undefined) {
        if (b.status === "done" && existing.status !== "done" && !b.forceComplete) {
          const effectiveBlockers =
            b.blockedByTaskIds !== undefined ? b.blockedByTaskIds : existing.blockedByTaskIds;
          const unfinished = await ProjectAutomationService.getUnfinishedBlockers(
            tenantId,
            projectId,
            effectiveBlockers
          );
          if (unfinished.length > 0) {
            return res.status(409).json({
              error: `Blocked by ${unfinished.length} unfinished dependency task(s): ${unfinished.map((u) => u.taskKey).join(", ")}`,
              blockers: unfinished,
            });
          }
        }
        data.status = b.status;
        if (b.status === "done" && existing.status !== "done") {
          data.closedAt = new Date();
          data.progress = 100;
          await createNotification(tenantId, projectId, "completed", "Task Completed", `Task "${existing.title}" has been completed.`);
        }
        if (b.status !== existing.status) {
          activities.unshift({ id: `act-${Date.now()}-s`, actor: actorName, action: `moved status to ${b.status}`, createdAt: new Date().toISOString() });
        }
      }
      let syncedAssignees: any[] | undefined;
      let syncedViewers: any[] | undefined;
      if (b.assignees !== undefined) {
        const checkAssignees = await validateAndNormalizeOrgPeople(tenantId, b.assignees);
        if (!checkAssignees.valid) {
          return res.status(403).json({ error: checkAssignees.error });
        }
        syncedAssignees = checkAssignees.people;
        data.assignees = syncedAssignees;
        data.assignedTo = syncedAssignees[0]?.name || null;
      } else if (b.assignee !== undefined) {
        data.assignedTo = b.assignee;
      }
      if (b.viewers !== undefined) {
        const checkViewers = await validateAndNormalizeOrgPeople(tenantId, b.viewers);
        if (!checkViewers.valid) {
          return res.status(403).json({ error: checkViewers.error });
        }
        syncedViewers = checkViewers.people;
        data.viewers = syncedViewers;
      }
      if (b.tags !== undefined) data.tags = b.tags;
      if (b.subtasks !== undefined) {
        data.subtasks = b.subtasks;
        const doneCount = b.subtasks.filter((s: any) => s?.done).length;
        if (b.subtasks.length > 0) {
          data.progress = Math.round((doneCount / b.subtasks.length) * 100);
        }
      }
      if (b.progress !== undefined && b.subtasks === undefined) data.progress = Number(b.progress);
      if (b.parentTaskId !== undefined) data.parentTaskId = b.parentTaskId || null;
      if (b.sprintId !== undefined) data.sprintId = b.sprintId || null;
      if (b.milestoneId !== undefined) data.milestoneId = b.milestoneId || null;
      if (b.position !== undefined) data.position = Number(b.position || 0);
      if (b.storyPoints !== undefined) data.storyPoints = Number(b.storyPoints || 0);
      if (b.recurrenceRule !== undefined) data.recurrenceRule = b.recurrenceRule || null;
      if (b.customFields !== undefined) data.customFields = b.customFields || null;
      if (b.attachments !== undefined) data.attachments = Array.isArray(b.attachments) ? b.attachments : [];
      if (b.blockedByTaskIds !== undefined) {
        const proposed = Array.isArray(b.blockedByTaskIds) ? b.blockedByTaskIds.map(String).filter(Boolean) : [];
        const cycle = await ProjectAutomationService.hasDependencyCycle(tenantId, projectId, taskId, proposed);
        if (cycle) {
          return res.status(400).json({ error: "Circular dependency detected between tasks." });
        }
        data.blockedByTaskIds = proposed;
      }
      if (b.estimatedHours !== undefined) data.estimatedHours = Number(b.estimatedHours || 0);
      if (b.billable !== undefined) data.billable = Boolean(b.billable);
      if (b.coverUrl !== undefined) data.coverUrl = b.coverUrl;
      if (b.isFavorite !== undefined) data.isFavorite = Boolean(b.isFavorite);
      if (b.dueDate !== undefined) data.dueDate = b.dueDate ? new Date(b.dueDate) : null;
      if (b.scheduledStart !== undefined) data.scheduledStart = b.scheduledStart ? new Date(b.scheduledStart) : null;
      if (b.scheduledEnd !== undefined) data.scheduledEnd = b.scheduledEnd ? new Date(b.scheduledEnd) : null;

      if (b.newComment && String(b.newComment).trim()) {
        const comments = Array.isArray(existing.comments) ? [...existing.comments] : [];
        comments.push({
          id: `cmt-${Date.now()}`,
          author: actorName,
          content: String(b.newComment).trim(),
          createdAt: new Date().toISOString(),
        });
        data.comments = comments;
        activities.unshift({ id: `act-${Date.now()}-c`, actor: actorName, action: "commented on this task", createdAt: new Date().toISOString() });
        await createNotification(tenantId, projectId, "comment", "New Comment on Task", `${actorName} commented on "${existing.title}".`);
      }

      data.activities = activities.slice(0, 50);

      const updated = await db.projectTask.update({ where: { id: taskId }, data });
      const finalAssignees = syncedAssignees || (Array.isArray(updated.assignees) ? updated.assignees : []);
      const finalViewers = syncedViewers || (Array.isArray(updated.viewers) ? updated.viewers : []);
      await syncTaskPeopleToProjectMembers(
        tenantId,
        projectId,
        finalAssignees,
        finalViewers
      );
      const participantUserIds = [...finalAssignees, ...finalViewers]
        .map((p: any) => String(p?.userId || ""))
        .filter(Boolean);
      if (participantUserIds.length > 0) {
        await EntityChatBridgeService.syncEntityChatMembers({
          tenantId,
          category: "project",
          sourceEntityId: projectId,
          memberUserIds: participantUserIds,
          addOnly: true,
        }).catch(() => {});
      }
      if (b.dueDate !== undefined || b.scheduledStart !== undefined || b.scheduledEnd !== undefined || b.title !== undefined || b.assignees !== undefined) {
        await CalendarSyncService.upsertLinkedCalendarEvent({
          tenantId,
          userId: req.user?.userId || req.user?.id || participantUserIds[0] || null,
          sourceModule: "project_task",
          sourceId: updated.id,
          sourceUrl: `/projects?project=${projectId}&tab=tasks`,
          title: `Task Due: ${updated.title}`,
          description: updated.description || `Project task ${updated.taskKey || ""}`,
          startDate: updated.scheduledStart || updated.dueDate,
          dueDate: updated.dueDate || updated.scheduledEnd,
          endDate: updated.scheduledEnd || updated.dueDate,
          category: "projects",
          participantUserIds,
        }).catch(() => {});
      }
      if (syncedAssignees && syncedAssignees.length > 0) {
        const existingEmails = new Set(
          (Array.isArray(existing.assignees) ? existing.assignees : []).map((a: any) =>
            String(a?.email || "").toLowerCase()
          )
        );
        const newlyAssigned = syncedAssignees.filter(
          (a) => a.email && !existingEmails.has(a.email.toLowerCase())
        );
        const newIds = newlyAssigned.map((a) => a.userId).filter(Boolean) as string[];
        if (newlyAssigned.length > 0) {
          await createNotification(
            tenantId,
            projectId,
            "task_assigned",
            "Task Assigned",
            `${actorName} assigned you to task "${existing.title}".`,
            newIds,
            "tasks"
          );
        }
      }

      if (b.status === "done" && existing.status !== "done" && updated.recurrenceRule) {
        await ProjectAutomationService.generateNextRecurringTask(tenantId, updated).catch(() => {});
      }

      if (b.status && b.status !== existing.status) {
        await ProjectAutomationService.evaluateAndRun({
          tenantId,
          projectId,
          triggerEvent: "task.status_changed",
          task: updated,
          previousStatus: existing.status,
          actorName,
        }).catch(() => {});
      }

      if (
        Array.isArray(updated.subtasks) &&
        updated.subtasks.length > 0 &&
        updated.subtasks.every((s: any) => Boolean(s?.done))
      ) {
        await ProjectAutomationService.evaluateAndRun({
          tenantId,
          projectId,
          triggerEvent: "task.subtasks_completed",
          task: updated,
          actorName,
        }).catch(() => {});
      }
      await db.project.update({ where: { id: projectId }, data: { updatedAt: new Date() } }).catch(() => {});

      return res.json(formatTask(updated));
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to update task" });
    }
  }
);

projectsWorkspaceRouter.delete(
  "/:id/tasks/:taskId",
  requireProjectPerm("project.tasks.delete", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, taskId } = req.params;
      const result = await db.projectTask.deleteMany({ where: { id: taskId, projectId, tenantId } });
      if (result.count === 0) return res.status(404).json({ error: "Task not found" });

      // Remove dangling blocker references from sibling tasks in the same project
      // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /:id/tasks/:taskId (projectTask) requires complete scoped set for transactional/business integrity
      const remaining = await db.projectTask.findMany({
        where: { tenantId, projectId },
        select: { id: true, blockedByTaskIds: true },
      }).catch(() => []);
      for (const rem of remaining) {
        if (Array.isArray(rem.blockedByTaskIds) && rem.blockedByTaskIds.some((bid: any) => String(bid) === taskId)) {
          await db.projectTask.update({
            where: { id: rem.id },
            data: { blockedByTaskIds: rem.blockedByTaskIds.filter((bid: any) => String(bid) !== taskId) },
          }).catch(() => {});
        }
      }

      await AuditService.record({
        tenantId,
        actorId: req.user?.userId || null,
        action: "project.task_deleted",
        entityType: "ProjectTask",
        entityId: taskId,
        newValues: { projectId },
      }).catch(() => {});

      await CalendarSyncService.deleteLinkedCalendarEvent({
        tenantId,
        sourceModule: "project_task",
        sourceId: taskId,
      }).catch(() => {});
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to delete task" });
    }
  }
);

// ============================================================================
// 4. DISCUSSIONS & NESTED THREADS
// ============================================================================

projectsWorkspaceRouter.get(
  "/:id/discussions",
  requireProjectPerm("project.discussions.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId } = req.params;
      const search = String(req.query.search || "").trim().toLowerCase();
      const proj = (req as any).projectRecord || (await db.project.findFirst({
        where: { id: projectId, tenantId },
        include: { members: true },
      }));
      const memberUserIds = Array.isArray(proj?.members)
        ? proj.members.map((m: any) => String(m.userId || "")).filter(Boolean)
        : [];
      const currentUid = String(req.user?.userId || req.user?.id || "");
      if (currentUid && !memberUserIds.includes(currentUid)) memberUserIds.push(currentUid);

      const chatData = await EntityChatBridgeService.getEntityChatMessages({
        tenantId,
        category: "project",
        sourceEntityId: projectId,
        entityName: proj?.name || "Project Team",
        entityDescription: proj?.description || null,
        memberUserIds,
        ownerUserId: currentUid || memberUserIds[0] || null,
      });

      const allMsgs = (chatData.messages || []).filter((m: any) => !m.isSystemEvent);
      const parents = allMsgs.filter((m: any) => !m.replyToId);
      const repliesByParent = new Map<string, any[]>();
      for (const m of allMsgs) {
        if (m.replyToId) {
          if (!repliesByParent.has(m.replyToId)) repliesByParent.set(m.replyToId, []);
          repliesByParent.get(m.replyToId)!.push({
            id: m.id,
            parentId: m.replyToId,
            authorId: m.senderId,
            authorName: m.senderName,
            authorAvatar: m.senderAvatar,
            content: m.content,
            reactions: m.reactions || {},
            createdAt: m.createdAt,
          });
        }
      }

      const threads = parents
        .map((parent: any) => {
          const replies = repliesByParent.get(parent.id) || [];
          return {
            id: parent.id,
            projectId,
            parentId: null,
            authorId: parent.senderId,
            authorName: parent.senderName,
            authorAvatar: parent.senderAvatar,
            content: parent.content,
            reactions: parent.reactions || {},
            createdAt: parent.createdAt,
            replyCount: replies.length,
            lastReplyAt: replies[replies.length - 1]?.createdAt || null,
            replies,
          };
        })
        .filter((t: any) => {
          if (!search) return true;
          return (
            String(t.content || "").toLowerCase().includes(search) ||
            String(t.authorName || "").toLowerCase().includes(search) ||
            (t.replies || []).some((r: any) => String(r.content || "").toLowerCase().includes(search))
          );
        });

      return res.json({
        chatGroupId: chatData.groupId,
        threadId: chatData.threadId,
        threads: threads.reverse(),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to load discussions" });
    }
  }
);

projectsWorkspaceRouter.post(
  "/:id/discussions",
  requireProjectPerm("project.discussions.create", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId } = req.params;
      const { content, parentId } = req.body || {};
      if (!content || !String(content).trim()) {
        return res.status(400).json({ error: "Discussion message is required" });
      }
      const authorId = String(req.user?.userId || req.user?.id || "");
      const authorName = String((req.user as any)?.profile?.fullName || req.user?.email || "Team Member");
      const authorAvatar = (req.user as any)?.profile?.avatarUrl || null;

      const { message, groupId, threadId } = await EntityChatBridgeService.postEntityChatMessage({
        tenantId,
        category: "project",
        sourceEntityId: projectId,
        senderUserId: authorId,
        senderName: authorName,
        senderAvatar: authorAvatar,
        content: String(content).trim(),
        replyToId: parentId || null,
      });

      await createNotification(
        tenantId,
        projectId,
        "comment",
        parentId ? "New Reply in Project Chat" : "New Project Group Message",
        `${authorName}: "${String(content).trim().slice(0, 90)}"`,
        undefined,
        "discussions"
      );

      return res.status(201).json({
        id: message.id,
        projectId,
        parentId: message.replyToId || null,
        authorId: message.senderId,
        authorName: message.senderName,
        authorAvatar: message.senderAvatar,
        content: message.content,
        reactions: message.reactions || {},
        createdAt: message.createdAt,
        chatGroupId: groupId,
        threadId,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to post discussion" });
    }
  }
);

projectsWorkspaceRouter.post(
  "/:id/discussions/:did/react",
  requireProjectPerm("project.discussions.create"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, did } = req.params;
      const { emoji } = req.body || {};
      if (!emoji) return res.status(400).json({ error: "Reaction key required" });

      const userId = String(req.user?.userId || req.user?.id || req.user?.email || "user");
      const chatMsg = await db.chatMessage.findFirst({ where: { id: did, tenantId } });
      if (chatMsg) {
        const reactions: Record<string, string[]> = { ...((chatMsg.reactions as any) || {}) };
        const current = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
        if (current.includes(userId)) {
          reactions[emoji] = current.filter((u) => u !== userId);
          if (reactions[emoji].length === 0) delete reactions[emoji];
        } else {
          reactions[emoji] = [...current, userId];
        }
        const updated = await db.chatMessage.update({
          where: { id: chatMsg.id },
          data: { reactions },
        });
        return res.json(updated);
      }

      const post = await db.projectDiscussion.findFirst({ where: { id: did, projectId, tenantId } });
      if (!post) return res.status(404).json({ error: "Discussion message not found" });

      const reactions: Record<string, string[]> = { ...(post.reactions || {}) };
      const current = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
      if (current.includes(userId)) {
        reactions[emoji] = current.filter((u) => u !== userId);
        if (reactions[emoji].length === 0) delete reactions[emoji];
      } else {
        reactions[emoji] = [...current, userId];
      }

      const updated = await db.projectDiscussion.update({
        where: { id: post.id },
        data: { reactions },
      });
      return res.json(updated);
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to react" });
    }
  }
);

projectsWorkspaceRouter.delete(
  "/:id/discussions/:did",
  requireProjectPerm("project.discussions.delete", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, did } = req.params;
      await db.chatMessage
        .updateMany({
          where: { id: did, tenantId },
          data: { isDeletedForEveryone: true },
        })
        .catch(() => {});
      await db.projectDiscussion.deleteMany({ where: { parentId: did, projectId, tenantId } });
      await db.projectDiscussion.deleteMany({ where: { id: did, projectId, tenantId } });
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to delete discussion" });
    }
  }
);

// ============================================================================
// 5. TEAM MEMBERS & INVITE FLOW
// ============================================================================

projectsWorkspaceRouter.get(
  "/:id/available-users",
  requireProjectPerm("project.members.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const q = String(req.query.q || "").trim().toLowerCase();
      const orgUsers = await getOrganizationUsers(tenantId);
      const users = orgUsers.filter((u) => {
        if (!u.email) return false;
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          String(u.position || "").toLowerCase().includes(q)
        );
      });
      return res.json({ users });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to list workspace users" });
    }
  }
);

projectsWorkspaceRouter.get(
  "/:id/members",
  requireProjectPerm("project.members.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId } = req.params;
      const search = String(req.query.search || "").trim().toLowerCase();
      const [rows, orgUsers] = await Promise.all([
        db.projectMember.findMany({
          where: { tenantId, projectId },
          orderBy: { createdAt: "asc" },
          take: resolveSafeTake(req),
        }),
        getOrganizationUsers(tenantId),
      ]);
      const orgByEmail = new Map(orgUsers.map((u) => [u.email.toLowerCase(), u]));
      const superUsers = await db.user.findMany({
        where: { roles: { some: { role: "super_admin" } } },
        select: { email: true, id: true },
        take: resolveSafeTake(req),
      });
      const superEmails = new Set(superUsers.map((u: any) => String(u.email || "").toLowerCase()));
      const safeRows = rows
        .filter((m: any) => !superEmails.has(String(m.email || "").toLowerCase()))
        .map((m: any) => {
          const org = orgByEmail.get(String(m.email || "").toLowerCase());
          return org
            ? { ...m, name: m.name || org.name, avatarUrl: m.avatarUrl || org.avatarUrl }
            : m;
        });
      const members = search
        ? safeRows.filter(
            (m: any) =>
              String(m.name || "").toLowerCase().includes(search) ||
              String(m.email || "").toLowerCase().includes(search)
          )
        : safeRows;
      return res.json({
        members,
        pendingCount: safeRows.filter((m: any) => m.inviteStatus === "pending").length,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to fetch members" });
    }
  }
);

projectsWorkspaceRouter.post(
  "/:id/members/invite",
  requireProjectPerm("project.members.manage", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId } = req.params;
      const { email, name, userId, accessLevel = "can_edit" } = req.body || {};
      const cleanEmail = String(email || "").trim().toLowerCase();
      if (!cleanEmail) return res.status(400).json({ error: "Email address is required" });

      // Strictly check that user belongs to THIS organization (or is not a foreign-tenant / super_admin user)
      const orgUsers = await getOrganizationUsers(tenantId);
      const matchedOrgUser = orgUsers.find(
        (u) => u.email.toLowerCase() === cleanEmail || (userId && u.userId === userId)
      );
      if (!matchedOrgUser) {
        const globalUser = await db.user.findUnique({
          where: { email: cleanEmail },
          include: { roles: { select: { role: true } }, profile: { select: { tenantId: true } }, employees: { select: { tenantId: true } } },
        }).catch(() => null);
        if (globalUser && hasSuperAdminRole(globalUser.roles)) {
          return res.status(403).json({ error: "Super Admin users cannot be invited or assigned inside an organization project." });
        }
        return res.status(403).json({
          error: "Only active users or employees within your organization can be added to this project.",
        });
      }

      const resolvedName = String(name || "").trim() || matchedOrgUser.name || cleanEmail.split("@")[0];
      const validAccess = ["can_edit", "can_view", "no_access"].includes(accessLevel) ? accessLevel : "can_edit";

      const member = await db.projectMember.upsert({
        where: { projectId_email: { projectId, email: cleanEmail } },
        create: {
          tenantId,
          projectId,
          userId: matchedOrgUser.userId || null,
          email: cleanEmail,
          name: resolvedName,
          avatarUrl: matchedOrgUser.avatarUrl || null,
          accessLevel: validAccess,
          inviteStatus: matchedOrgUser.userId ? "active" : "pending",
          lastActiveAt: matchedOrgUser.userId ? new Date() : null,
        },
        update: {
          accessLevel: validAccess,
          name: resolvedName,
          avatarUrl: matchedOrgUser.avatarUrl || null,
          ...(matchedOrgUser.userId ? { userId: matchedOrgUser.userId, inviteStatus: "active" } : {}),
        },
      });

      if (matchedOrgUser.userId) {
        await EntityChatBridgeService.syncEntityChatMembers({
          tenantId,
          category: "project",
          sourceEntityId: projectId,
          memberUserIds: [matchedOrgUser.userId],
          addOnly: true,
        }).catch(() => {});
        await createNotification(
          tenantId,
          projectId,
          "member_invited",
          "Added to Project",
          `You have been granted ${validAccess === "can_edit" ? "Can Edit" : "Can View"} access to this project.`,
          [matchedOrgUser.userId],
          "members"
        );
      }

      return res.status(201).json(member);
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to invite member" });
    }
  }
);

projectsWorkspaceRouter.patch(
  "/:id/members/:mid",
  requireProjectPerm("project.members.edit", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, mid } = req.params;
      const { accessLevel, inviteStatus } = req.body || {};
      const data: any = {};
      if (accessLevel && ["can_edit", "can_view", "no_access"].includes(accessLevel)) {
        data.accessLevel = accessLevel;
      }
      if (inviteStatus && ["active", "pending"].includes(inviteStatus)) {
        data.inviteStatus = inviteStatus;
      }
      const updated = await db.projectMember.updateMany({
        where: { id: mid, projectId, tenantId },
        data,
      });
      if (updated.count === 0) return res.status(404).json({ error: "Member not found" });
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to update member access" });
    }
  }
);

projectsWorkspaceRouter.delete(
  "/:id/members/:mid",
  requireProjectPerm("project.members.delete", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, mid } = req.params;
      await db.projectMember.deleteMany({ where: { id: mid, projectId, tenantId } });
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to remove member" });
    }
  }
);

// ============================================================================
// 6. NOTIFICATIONS FEED
// ============================================================================

projectsWorkspaceRouter.get(
  "/:id/notifications",
  requireProjectPerm("project.notifications.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId } = req.params;
      const rows = await db.projectNotification.findMany({
        where: { tenantId, projectId },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      return res.json({ notifications: rows });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to fetch project notifications" });
    }
  }
);

projectsWorkspaceRouter.patch(
  "/:id/notifications/:nid",
  requireProjectPerm("project.notifications.edit"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, nid } = req.params;
      await db.projectNotification.updateMany({
        where: { id: nid, projectId, tenantId },
        data: { isUnread: Boolean(req.body?.isUnread) },
      });
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to update notification" });
    }
  }
);

projectsWorkspaceRouter.delete(
  "/:id/notifications/:nid",
  requireProjectPerm("project.notifications.delete"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, nid } = req.params;
      await db.projectNotification.deleteMany({ where: { id: nid, projectId, tenantId } });
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to delete notification" });
    }
  }
);

// ============================================================================
// 7. FILES (LIST, UPLOAD, RENAME, DUPLICATE, DELETE)
// ============================================================================

projectsWorkspaceRouter.get(
  "/:id/files",
  requireProjectPerm("project.files.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId } = req.params;
      const records = await db.projectFileRecord.findMany({
        where: { tenantId, projectId },
        orderBy: { updatedAt: "desc" },
        take: resolveSafeTake(req),
        skip: resolveSafeSkip(req, resolveSafeTake(req)),
      });
      return res.json({ files: records });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to list project files" });
    }
  }
);

projectsWorkspaceRouter.post(
  "/:id/files/upload",
  requireProjectPerm("project.files.create", true),
  upload.single("file"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId } = req.params;
      const f = (req as any).file as Express.Multer.File | undefined;
      const bodyName = req.body?.name ? String(req.body.name).trim() : "";

      if (!f && !bodyName) {
        return res.status(400).json({ error: "A file or file name is required" });
      }

      const fileName = f?.originalname || bodyName;
      const ext = path.extname(fileName).replace(".", "").toLowerCase() || "file";
      let publicUrl = req.body?.url || "";

      if (f) {
        const validation = validateWorkspaceUploadBuffer(f.buffer, fileName, f.mimetype, 25 * 1024 * 1024);
        if (!validation.isValid) {
          return res.status(400).json({ error: validation.error || "Invalid file upload", code: "INVALID_UPLOAD" });
        }
        const safeName = `${Date.now()}-${path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        try {
          const { StorageProviderFactory } = await import("../services/storage/storage-provider.factory");
          const provider = StorageProviderFactory.getProvider();
          const storageKey = `projects/${tenantId}/${projectId}/${safeName}`;
          if (typeof provider.uploadBuffer === "function") {
            const uploaded = await provider.uploadBuffer(
              storageKey,
              f.buffer,
              f.mimetype || "application/octet-stream"
            );
            if (!uploaded) throw new Error("Storage provider uploadBuffer returned false");
            publicUrl = await provider.getSignedDownloadUrl(storageKey, safeName, 86400).catch(() => `/uploads/${storageKey}`);
          } else {
            throw new Error("Storage provider does not support direct buffer upload");
          }
        } catch {
          const { getUploadsRoot } = await import("../services/media/media.service");
          const uploadsRoot = getUploadsRoot();
          const relDir = path.join("projects", tenantId, projectId);
          const targetDir = path.join(uploadsRoot, relDir);
          fs.mkdirSync(targetDir, { recursive: true });
          fs.writeFileSync(path.join(targetDir, safeName), f.buffer);
          publicUrl = `/uploads/projects/${tenantId}/${projectId}/${safeName}`;
        }
      } else {
        publicUrl = publicUrl || `#`;
      }

      const uploadedBy = String((req.user as any)?.profile?.fullName || req.user?.email || "Team Member");
      const rec = await db.projectFileRecord.create({
        data: {
          tenantId,
          projectId,
          name: fileName,
          extension: ext,
          mimeType: f?.mimetype || "application/octet-stream",
          sizeBytes: f?.size || Number(req.body?.sizeBytes || 0),
          url: publicUrl,
          uploadedBy,
        },
      });
      if (f) {
        const storageKey = `projects/${tenantId}/${projectId}/${path.basename(publicUrl || fileName)}`;
        await db.storedDocument
          .create({
            data: {
              tenantId,
              storageKey,
              originalName: fileName,
              mimeType: f.mimetype || "application/octet-stream",
              sizeBytes: f.size || 0,
              sha256Hash: crypto.createHash("sha256").update(f.buffer).digest("hex"),
              isEncrypted: false,
              entityType: "project",
              entityId: projectId,
              uploadedById: req.user?.userId || req.user?.id || null,
            },
          })
          .catch(() => {});
      }
      return res.status(201).json(rec);
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to upload project file" });
    }
  }
);

projectsWorkspaceRouter.patch(
  "/:id/files/:fid",
  requireProjectPerm("project.files.edit", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, fid } = req.params;
      const name = String(req.body?.name || "").trim();
      if (!name) return res.status(400).json({ error: "New file name is required" });

      const ext = path.extname(name).replace(".", "").toLowerCase();
      const updated = await db.projectFileRecord.updateMany({
        where: { id: fid, projectId, tenantId },
        data: {
          name,
          ...(ext ? { extension: ext } : {}),
        },
      });
      if (updated.count === 0) return res.status(404).json({ error: "File not found" });
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to rename file" });
    }
  }
);

projectsWorkspaceRouter.post(
  "/:id/files/:fid/duplicate",
  requireProjectPerm("project.files.create", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, fid } = req.params;
      const src = await db.projectFileRecord.findFirst({ where: { id: fid, projectId, tenantId } });
      if (!src) return res.status(404).json({ error: "File not found" });

      const ext = src.extension ? `.${src.extension}` : "";
      const base = ext && src.name.endsWith(ext) ? src.name.slice(0, -ext.length) : src.name;
      const copy = await db.projectFileRecord.create({
        data: {
          tenantId,
          projectId,
          name: `${base} (Copy)${ext}`,
          extension: src.extension,
          mimeType: src.mimeType,
          sizeBytes: src.sizeBytes,
          url: src.url,
          uploadedBy: String((req.user as any)?.profile?.fullName || req.user?.email || src.uploadedBy || "Team Member"),
        },
      });
      return res.status(201).json(copy);
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to duplicate file" });
    }
  }
);

projectsWorkspaceRouter.delete(
  "/:id/files/:fid",
  requireProjectPerm("project.files.delete", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, fid } = req.params;
      await db.projectFileRecord.deleteMany({ where: { id: fid, projectId, tenantId } });
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to delete file" });
    }
  }
);

// ============================================================================
// 8. PROJECT INTEGRATIONS & OAUTH SCOPE CONSENT
// ============================================================================

projectsWorkspaceRouter.get(
  "/:id/integrations",
  requireProjectPerm("project.integrations.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId } = req.params;
      const saved = await db.projectIntegrationConnection.findMany({
        where: { tenantId, projectId },
        take: resolveSafeTake(req),
        skip: resolveSafeSkip(req, resolveSafeTake(req)),
      });
      const integrations = await ProjectConnectorsService.listMaskedConnectorConfigs(
        tenantId,
        projectId,
        saved
      );
      return res.json({ integrations });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to load integrations" });
    }
  }
);

projectsWorkspaceRouter.put(
  "/:id/integrations/:providerKey",
  requireProjectPerm("project.integrations.manage", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, providerKey } = req.params;
      const def = DEFAULT_INTEGRATION_CATALOG.find((d) => d.providerKey === providerKey);
      if (!def) return res.status(404).json({ error: "Integration provider not found" });

      const body = req.body || {};
      const isEnabled = Boolean(body.isEnabled);
      const scopes = Array.isArray(body.scopes)
        ? body.scopes
        : ["contact", "timeline_events", "basic_auth"];
      const connectedBy = String((req.user as any)?.profile?.fullName || req.user?.email || "Admin");

      // Validate optional custom baseUrl via SSRF guard and encrypt optional secrets in Vault
      const maskedConfig = await ProjectConnectorsService.saveConnectorConfig({
        tenantId,
        projectId,
        providerKey,
        isEnabled,
        scopes,
        baseUrl: body.baseUrl,
        apiToken: body.apiToken,
        webhookSecret: body.webhookSecret,
        workspaceKey: body.workspaceKey,
        actor: connectedBy,
      });

      const rec = await db.projectIntegrationConnection.upsert({
        where: { projectId_providerKey: { projectId, providerKey } },
        create: {
          tenantId,
          projectId,
          providerKey,
          category: def.category,
          isEnabled,
          scopes,
          connectedBy: isEnabled ? connectedBy : null,
          connectedAt: isEnabled ? new Date() : null,
        },
        update: {
          isEnabled,
          scopes,
          connectedBy: isEnabled ? connectedBy : null,
          connectedAt: isEnabled ? new Date() : null,
        },
      });
      return res.json({
        ...rec,
        ...maskedConfig,
        id: rec.id,
      });
    } catch (err: any) {
      if (err instanceof SsrfGuardError || err instanceof ProjectConnectorError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return res.status(500).json({ error: err.message || "Failed to update integration" });
    }
  }
);

projectsWorkspaceRouter.post(
  "/:id/integrations/:providerKey/sync",
  requireProjectPerm("project.integrations.manage", true),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.tenantId!;
      const { id: projectId, providerKey } = req.params;
      const def = DEFAULT_INTEGRATION_CATALOG.find((d) => d.providerKey === providerKey);
      if (!def) return res.status(404).json({ error: "Integration provider not found" });

      const [dbConn, vaultConfig] = await Promise.all([
        db.projectIntegrationConnection.findUnique({
          where: { projectId_providerKey: { projectId, providerKey } },
        }),
        ProjectConnectorsService.getMaskedConnectorConfig(tenantId, projectId, providerKey),
      ]);

      const isEnabled = dbConn ? Boolean(dbConn.isEnabled) : Boolean(vaultConfig.isEnabled);
      if (!isEnabled) {
        return res.status(400).json({
          error: `${def.name} integration must be connected before syncing tasks.`,
          code: "CONNECTOR_DISABLED",
        });
      }

      // @bounded-exception: mutation-batch-or-cascade — Internal POST /:id/integrations/:providerKey/sync (projectTask) requires complete scoped set for transactional/business integrity
      const existingTasks = await db.projectTask.findMany({
        where: { tenantId, projectId },
        select: { id: true, taskKey: true, customFields: true, activities: true },
      });

      const existingExternalKeys = new Map<string, string>();
      const existingMetaById = new Map<string, { customFields: any; activities: any[] }>();
      for (const task of existingTasks || []) {
        const cf = (task.customFields && typeof task.customFields === "object" ? task.customFields : {}) as Record<
          string,
          any
        >;
        const extKey = String(cf.externalKey || cf.externalTaskKey || "").trim();
        if (extKey) {
          existingExternalKeys.set(extKey, task.id);
        }
        existingMetaById.set(task.id, {
          customFields: cf,
          activities: Array.isArray(task.activities) ? task.activities : [],
        });
      }

      const incomingItems = Array.isArray(req.body?.items) ? req.body.items : [];
      const syncResult = await ProjectConnectorsService.syncExternalTasks({
        tenantId,
        projectId,
        providerKey,
        items: incomingItems,
        existingExternalKeys,
      });

      const actorName = String(
        (req.user as any)?.profile?.fullName || req.user?.email || `${def.name} Sync`
      );
      const persistedTasks: any[] = [];

      for (const item of syncResult.createdTasks) {
        const created = await db.projectTask.create({
          data: {
            tenantId,
            projectId,
            taskKey: item.taskKey,
            title: item.title,
            description: item.description || null,
            status: item.status,
            priority: item.priority,
            assignedTo: item.assigneeName,
            assignees: [],
            viewers: [],
            tags: item.tags,
            subtasks: [],
            attachments: [],
            progress: item.status === "done" ? 100 : 0,
            createdBy: actorName,
            comments: [],
            activities: [
              {
                id: `act-sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                actor: actorName,
                action: `synced task from ${def.name} (${item.externalKey})`,
                createdAt: syncResult.lastSyncedAt,
              },
            ],
            dueDate: item.dueDate ? new Date(item.dueDate) : null,
            closedAt: item.status === "done" ? new Date() : null,
            customFields: {
              externalKey: item.externalKey,
              externalProvider: item.providerKey,
              externalId: item.externalId,
              externalUrl: item.externalUrl,
              rawStatus: item.rawStatus,
              lastSyncedAt: syncResult.lastSyncedAt,
              ...item.sourceMetadata,
            },
          },
        });
        persistedTasks.push(formatTask(created));
      }

      for (const item of syncResult.updatedTasks) {
        if (!item.existingTaskId) continue;
        const prevMeta = existingMetaById.get(item.existingTaskId);
        const prevActivities = Array.isArray(prevMeta?.activities) ? [...prevMeta!.activities] : [];
        prevActivities.unshift({
          id: `act-sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          actor: actorName,
          action: `updated task from ${def.name} sync (${item.externalKey})`,
          createdAt: syncResult.lastSyncedAt,
        });

        const updated = await db.projectTask.update({
          where: { id: item.existingTaskId },
          data: {
            title: item.title,
            description: item.description || null,
            status: item.status,
            priority: item.priority,
            tags: item.tags,
            dueDate: item.dueDate ? new Date(item.dueDate) : null,
            ...(item.status === "done" ? { progress: 100, closedAt: new Date() } : {}),
            activities: prevActivities.slice(0, 50),
            customFields: {
              ...(prevMeta?.customFields || {}),
              externalKey: item.externalKey,
              externalProvider: item.providerKey,
              externalId: item.externalId,
              externalUrl: item.externalUrl,
              rawStatus: item.rawStatus,
              lastSyncedAt: syncResult.lastSyncedAt,
              ...item.sourceMetadata,
            },
          },
        });
        persistedTasks.push(formatTask(updated));
      }

      if (syncResult.created > 0 || syncResult.updated > 0) {
        await db.project.update({ where: { id: projectId }, data: { updatedAt: new Date() } }).catch(() => {});
      }

      return res.json({
        providerKey: syncResult.providerKey,
        syncedCount: syncResult.syncedCount,
        created: syncResult.created,
        updated: syncResult.updated,
        skipped: syncResult.skipped,
        lastSyncedAt: syncResult.lastSyncedAt,
        tasks: persistedTasks,
      });
    } catch (err: any) {
      if (err instanceof SsrfGuardError || err instanceof ProjectConnectorError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return res.status(500).json({ error: err.message || "Failed to sync external tasks" });
    }
  }
);

// =========================================================================
// PROJECT VIDEO CONFERENCING MEETINGS (Kickoff, Sprint Planning, Reviews, Client Calls)
// =========================================================================

projectsWorkspaceRouter.get(
  ["/:projectId/meetings", "/projects/:projectId/meetings"],
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const projectId = String(req.params.projectId);
      const project = await db.project.findFirst({ where: { id: projectId, tenantId }, select: { id: true } });
      if (!project) return res.status(404).json({ error: "Project not found in workspace." });

      const actor = ConferencingRbacService.extractActor(req);
      const meetings = await VideoConferenceOrchestrator.listMeetings(actor, {
        sourceModule: "projects",
        projectId,
      });
      return res.json({ success: true, data: meetings });
    } catch (err: any) {
      if (err instanceof VideoConferenceError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code, providerId: err.providerId });
      }
      return res.status(500).json({ error: err.message || "Failed to list project meetings." });
    }
  },
);

projectsWorkspaceRouter.post(
  ["/:projectId/meetings", "/projects/:projectId/meetings"],
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const projectId = String(req.params.projectId);
      const project = await db.project.findFirst({
        where: { id: projectId, tenantId },
        select: { id: true, name: true },
      });
      if (!project) return res.status(404).json({ error: "Project not found in workspace." });

      const actor = ConferencingRbacService.extractActor(req);
      const meetingType = String(req.body?.meetingType || "sprint_sync").trim();
      const created = await VideoConferenceOrchestrator.scheduleMeeting(actor, {
        title: String(req.body?.title || `${project.name} — ${meetingType.replace(/_/g, " ")}`),
        description: req.body?.description,
        mode: req.body?.mode || (req.body?.providerId ? "online" : "in_person"),
        providerId: req.body?.providerId,
        startIso: req.body?.startIso,
        durationMinutes: Number(req.body?.durationMinutes) || 45,
        timezone: req.body?.timezone || "UTC",
        sourceModule: "projects",
        sourceRecordId: projectId,
        sourceSubType: meetingType,
        projectId,
        hostEmail: req.body?.hostEmail,
        internalEmployeeIds: req.body?.internalEmployeeIds || [],
        internalUserIds: req.body?.internalUserIds || [],
        externalAttendees: req.body?.externalAttendees || [],
        options: req.body?.options,
        idempotencyKey: req.body?.idempotencyKey,
        additionalModulePermissions: ["projects.manage", "projects.edit", "project.manage"],
      });

      return res.status(201).json({ success: true, data: created });
    } catch (err: any) {
      if (err instanceof VideoConferenceError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code, providerId: err.providerId });
      }
      return res.status(500).json({ error: err.message || "Failed to schedule project meeting." });
    }
  },
);
