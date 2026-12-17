export type ProjectTabKey =
  | "overview"
  | "tasks"
  | "discussions"
  | "meetings"
  | "members"
  | "notifications"
  | "files"
  | "risks"
  | "integrations";

export type TasksViewMode = "kanban" | "table" | "timeline" | "calendar" | "sprints";
export type TimelineScale = "today" | "week" | "month" | "year";
export type NotificationMode = "none" | "in_app" | "email";
export type MemberAccessLevel = "can_edit" | "can_view" | "no_access";

export interface ProjectTaskState {
  key: string;
  label: string;
  color: string;
  hidden?: boolean;
  order: number;
}

export interface ProjectTagDef {
  id: string;
  label: string;
  color: string;
}

export interface ProjectOrgUser {
  userId?: string | null;
  employeeId?: string | null;
  name: string;
  email: string;
  avatarUrl?: string | null;
  position?: string | null;
  department?: string | null;
}

export interface ProjectMemberItem {
  id: string;
  userId?: string | null;
  name: string;
  email: string;
  avatarUrl?: string | null;
  accessLevel: MemberAccessLevel;
  inviteStatus: "active" | "pending";
  lastActiveAt?: string | null;
  createdAt?: string;
}

export interface WorkspaceProject {
  id: string;
  name: string;
  description: string;
  status: string;
  priority: string;
  color: string;
  section: "all" | "company_stuff";
  isFavorite: boolean;
  isArchived: boolean;
  isDeleted: boolean;
  clientName?: string;
  budget?: number;
  hourlyRate?: number;
  healthStatus?: "on_track" | "at_risk" | "off_track" | string;
  healthSummary?: string;
  isTemplate?: boolean;
  progress: number;
  startDate?: string;
  dueDate?: string;
  taskStates: ProjectTaskState[];
  tagsCatalog: ProjectTagDef[];
  shareToken?: string | null;
  chatGroupId?: string | null;
  chatThreadId?: string | null;
  members: ProjectMemberItem[];
  taskCount: number;
  doneCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSubtask {
  id: string;
  title: string;
  done: boolean;
}

export interface ProjectTaskPerson {
  userId?: string | null;
  name: string;
  email?: string;
  avatarUrl?: string | null;
}

export interface ProjectTaskComment {
  id: string;
  author: string;
  content: string;
  createdAt: string;
}

export interface ProjectTaskActivity {
  id: string;
  actor: string;
  action: string;
  createdAt: string;
}

export interface ProjectTaskItem {
  id: string;
  projectId: string;
  taskKey: string;
  title: string;
  description: string;
  status: string;
  priority: "low" | "medium" | "high" | "critical";
  assignee: string;
  assignees: ProjectTaskPerson[];
  viewers: ProjectTaskPerson[];
  tags: string[];
  subtasks: ProjectSubtask[];
  parentTaskId?: string | null;
  sprintId?: string | null;
  storyPoints?: number;
  blockedByTaskIds?: string[];
  estimatedHours?: number;
  billable?: boolean;
  recurrenceRule?: { frequency?: string; interval?: number; enabled?: boolean } | null;
  customFields?: Record<string, any> | null;
  attachments?: Array<{ id: string; name: string; url: string; sizeBytes?: number }>;
  progress: number;
  coverUrl?: string | null;
  createdBy: string;
  comments: ProjectTaskComment[];
  activities: ProjectTaskActivity[];
  isFavorite: boolean;
  dueDate: string;
  scheduledStart: string;
  scheduledEnd: string;
  closedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSprintItem {
  id: string;
  projectId: string;
  name: string;
  goal?: string | null;
  status: "planning" | "active" | "completed" | string;
  startDate?: string | null;
  endDate?: string | null;
  velocityTarget?: number;
  taskCount: number;
  doneCount: number;
  totalPoints: number;
  completedPoints: number;
  remainingPoints: number;
}

export interface ProjectDiscussionReply {
  id: string;
  projectId: string;
  parentId?: string | null;
  authorId?: string | null;
  authorName: string;
  authorAvatar?: string | null;
  content: string;
  reactions: Record<string, string[]>;
  createdAt: string;
}

export interface ProjectDiscussionThread extends ProjectDiscussionReply {
  replyCount: number;
  lastReplyAt?: string | null;
  replies: ProjectDiscussionReply[];
}

export interface ProjectNotificationItem {
  id: string;
  projectId: string;
  type: string;
  title: string;
  message: string;
  isUnread: boolean;
  createdAt: string;
}

export interface ProjectNotificationPrefs {
  mentionedMode: NotificationMode;
  replyMode: NotificationMode;
  assignedMode: NotificationMode;
  overdueMode: NotificationMode;
  dailySummaryMode: NotificationMode;
  weeklySummaryMode: NotificationMode;
  monthlySummaryMode: NotificationMode;
}

export interface ProjectFileItem {
  id: string;
  projectId: string;
  name: string;
  extension: string;
  mimeType?: string | null;
  sizeBytes: number;
  url: string;
  uploadedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectIntegrationItem {
  providerKey: string;
  name: string;
  domain: string;
  category: "management" | "communications";
  description: string;
  isEnabled: boolean;
  scopes: string[];
  baseUrl?: string | null;
  workspaceKey?: string | null;
  hasApiToken?: boolean;
  maskedToken?: string;
  hasWebhookSecret?: boolean;
  maskedWebhookSecret?: string;
  connectedAt?: string | null;
  connectedBy?: string | null;
  lastSyncedAt?: string | null;
  syncedCount?: number;
}

export const COLOR_PALETTE = [
  "#0d6efd",
  "#10b981",
  "#ef4444",
  "#334155",
  "#f97316",
  "#8b5cf6",
  "#0284c7",
];

export function getInitials(name?: string | null): string {
  const parts = String(name || "U").trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "U";
}

export function formatShortDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}
