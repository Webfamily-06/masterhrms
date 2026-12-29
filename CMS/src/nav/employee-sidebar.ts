/**
 * MASTERHRMS — Authoritative Employee Self-Service Sidebar Navigation Manifest (Phase 2 Consolidated)
 *
 * Clean 2-level Hub Architecture (22 hubs, down from 112 DOM links):
 * - 100% `/me/*` scoped (ZERO HR admin or `/settings/*` leaks)
 * - Wires all 7 previously orphaned hubs (`/me/attendance`, `/me/leave`, `/me/payroll`,
 *   `/me/lifecycle`, `/me/performance`, `/me/recruitment`, `/me/training`)
 * - Enforces `hasDirectReports` / `hasManagerDelegation` gating on manager-only items (`/me/team`)
 * - Canonical Shared Apps (Chat, Calendar, Tasks & To-do, Mail) are injected dynamically
 *   by CommonAppsNavigation directly after Section 1: Overview.
 */

export type EmployeeMenuItem = {
  label: string;
  path?: string;
  icon?: string;
  children?: EmployeeMenuItem[];
  permission?: string;
  anyPermissions?: string[];
  addonSlug?: string;
  coreModule?: string;
  badge?: string;
  /** Restricts item strictly to managers with direct reports or active manager delegation. */
  managerOnly?: boolean;
};

export interface EmployeeMenuSection {
  label: string;
  icon?: string;
  children: EmployeeMenuItem[];
}

export type EmployeeRouteVisibility =
  | "sidebar_primary"
  | "sidebar_nested"
  | "nested_tab"
  | "detail_screen"
  | "action_dialog";

export interface EmployeeRouteInventoryItem {
  routePath: string;
  sourceFile: string;
  section: string;
  parentMenu?: string;
  visibility: EmployeeRouteVisibility;
  description: string;
}

/**
 * Canonical Employee Self-Service Sidebar Sections — 100% `/me/*` scoped (22 flat 2-level hubs)
 */
export const employeeSidebar: EmployeeMenuSection[] = [
  // ─── 01. Overview (5 — 4 for ICs, 5 for Managers) ──────────────────────────
  {
    label: "Overview",
    icon: "ph-squares-four",
    children: [
      { label: "My Dashboard", path: "/me/dashboard", icon: "ph-squares-four" },
      { label: "My Approvals", path: "/me/approvals", icon: "ph-check-circle" },
      { label: "My Team", path: "/me/team", icon: "ph-users-four", managerOnly: true },
      {
        label: "My Projects",
        path: "/me/projects",
        icon: "ph-kanban",
        coreModule: "projects",
        anyPermissions: ["project.dashboard.view", "project.tasks.view", "project.projects.view"],
      },
      { label: "My Notes", path: "/me/notes", icon: "ph-note-pencil" },
    ],
  },

  // ─── 02. My Work & Time (4) ───────────────────────────────────────────────
  {
    label: "My Work & Time",
    icon: "ph-clock",
    children: [
      { label: "Company & Holidays", path: "/me/organization", icon: "ph-buildings" },
      { label: "Colleague Directory", path: "/me/employees", icon: "ph-users" },
      { label: "My Attendance", path: "/me/attendance", icon: "ph-clock" },
      { label: "My Leave", path: "/me/leave", icon: "ph-calendar-blank" },
    ],
  },

  // ─── 03. My Career & Growth (4) ───────────────────────────────────────────
  {
    label: "My Career & Growth",
    icon: "ph-trend-up",
    children: [
      { label: "My Performance", path: "/me/performance", icon: "ph-target" },
      { label: "My Learning & Training", path: "/me/training", icon: "ph-graduation-cap" },
      { label: "Careers & Referrals", path: "/me/recruitment", icon: "ph-briefcase" },
      { label: "My Career Lifecycle", path: "/me/lifecycle", icon: "ph-git-branch" },
    ],
  },

  // ─── 04. My Pay & Assets (3) ──────────────────────────────────────────────
  {
    label: "My Pay & Assets",
    icon: "ph-receipt",
    children: [
      { label: "My Pay, Tax & Benefits", path: "/me/payroll", icon: "ph-receipt" },
      { label: "My Expenses & Claims", path: "/me/payroll?tab=reimbursements", icon: "ph-wallet" },
      { label: "My Assets", path: "/me/assets", icon: "ph-laptop" },
    ],
  },

  // ─── 05. Communication & Docs (4) ─────────────────────────────────────────
  {
    label: "Communication & Docs",
    icon: "ph-chats-circle",
    children: [
      { label: "My Meetings", path: "/me/meetings", icon: "ph-video-camera" },
      { label: "My Documents", path: "/me/documents", icon: "ph-folder" },
      { label: "Social Wall & Feedback", path: "/me/engagement", icon: "ph-hands-clapping" },
      { label: "HR Helpdesk & Support", path: "/me/helpdesk", icon: "ph-lifebuoy" },
    ],
  },

  // ─── 06. My Files & Account (3) ───────────────────────────────────────────
  {
    label: "My Files & Account",
    icon: "ph-folder-open",
    children: [
      { label: "My Files", path: "/me/files", icon: "ph-folder-open" },
      { label: "My Notifications", path: "/me/notifications", icon: "ph-bell" },
      { label: "My Profile & Security", path: "/me/profile", icon: "ph-identification-card" },
    ],
  },
];

/**
 * Filter context for Employee Sidebar
 */
export interface EmployeeSidebarFilterContext {
  isInterviewer?: boolean;
  hasAssessments?: boolean;
  hasDirectReports?: boolean;
  hasManagerDelegation?: boolean;
  permissions?: string[];
  isAddonActive?: (slug: string) => boolean;
  isCoreModuleActive?: (coreKey: string) => boolean;
}

/**
 * Filter Employee Sidebar according to user context — enforcing `hasDirectReports` gating
 * on manager-only items so individual contributors never see irrelevant manager hubs.
 */
export function filterEmployeeSidebar(
  sections: EmployeeMenuSection[],
  context: EmployeeSidebarFilterContext = {}
): EmployeeMenuSection[] {
  const {
    hasDirectReports = false,
    hasManagerDelegation = false,
    permissions = [],
    isAddonActive,
    isCoreModuleActive,
  } = context;

  function hasPermCode(code: string): boolean {
    if (
      permissions.includes(code) ||
      permissions.includes("*") ||
      permissions.includes("hrm.*") ||
      permissions.includes("admin")
    ) {
      return true;
    }
    const mod = code.split(".")[0];
    if (mod && (permissions.includes(`${mod}.*`) || permissions.includes(`${mod}.manage`))) {
      return true;
    }
    return false;
  }

  function isItemAllowed(item: EmployeeMenuItem): boolean {
    if (item.managerOnly && !hasDirectReports && !hasManagerDelegation) {
      return false;
    }

    if (item.coreModule && isCoreModuleActive && !isCoreModuleActive(item.coreModule)) {
      return false;
    }

    if (item.addonSlug && isAddonActive && !isAddonActive(item.addonSlug)) {
      return false;
    }

    if (item.anyPermissions && item.anyPermissions.length > 0) {
      return item.anyPermissions.some((code) => hasPermCode(code));
    }

    if (item.permission) {
      // Relax legacy project.dashboard.view gate so employees with project.tasks.view also qualify
      if (item.permission === "project.dashboard.view") {
        return (
          hasPermCode("project.dashboard.view") ||
          hasPermCode("project.tasks.view") ||
          hasPermCode("project.projects.view")
        );
      }
      return hasPermCode(item.permission);
    }

    return true;
  }

  function processItem(item: EmployeeMenuItem): EmployeeMenuItem | null {
    if (!isItemAllowed(item)) return null;

    if (item.children && item.children.length > 0) {
      const allowedChildren = item.children
        .map(processItem)
        .filter((c): c is EmployeeMenuItem => c !== null);

      if (allowedChildren.length === 0 && !item.path) {
        return null;
      }
      return { ...item, children: allowedChildren };
    }

    return item;
  }

  return sections
    .map((section) => {
      const allowedItems = section.children
        .map(processItem)
        .filter((c): c is EmployeeMenuItem => c !== null);

      if (allowedItems.length === 0) return null;
      return { ...section, children: allowedItems };
    })
    .filter((s): s is EmployeeMenuSection => s !== null);
}
