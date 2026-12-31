/**
 * MASTERHRMS — Authoritative HR & Tenant-HRM Sidebar Navigation Manifest (Phase 2 Consolidated)
 *
 * Clean 2-level Hub Architecture (~38 links, down from 176):
 * 1. Overview
 * 2. Project & Team Delivery (Projects core module)
 * 3. Workforce Management (Employees, Org, Attendance + Setup + Kiosk, Leave + Setup, Field)
 * 4. Talent & Growth (Recruitment, Lifecycle, Performance, Training, Engagement)
 * 5. Payroll Management (4 Phase 1 Payroll Hubs)
 * 6. Benefits, Compliance & Assets (Benefits, Compliance, Plant Ops, Assets)
 * 7. Communication & Documents (Meetings, Documents, File Manager)
 * 8. Reports, Analytics & AI (HR Reports Hub, People Analytics & AI Hub)
 * 9. HR & System Settings (HR Settings Hub, Workflow Studio, My Profile)
 *
 * Note: Canonical Shared Apps (Chat, Calendar, Tasks & To-do, Mail) are injected
 * dynamically by CommonAppsNavigation directly after Section 1: Overview.
 */

export type HRMenuItem = {
  label: string;
  path?: string;
  icon?: string;
  children?: HRMenuItem[];
  permission?: string;
  addonSlug?: string;
  coreModule?: string;
  defaultTenantOnly?: boolean;
  /** Optional key used to skip items in Tenant Admin sidebar when Tenant Main already provides them */
  tenantSkip?: boolean;
};

export type HRRouteVisibility =
  | "sidebar_primary"
  | "sidebar_nested"
  | "nested_tab"
  | "detail_screen"
  | "action_dialog"
  | "redirect_alias";

export interface HRRouteInventoryItem {
  routePath: string;
  sourceFile: string;
  section: string;
  parentMenu?: string;
  permission?: string;
  addonSlug?: string;
  visibility: HRRouteVisibility;
  description: string;
}

import { matchesPermissionCode } from "@/lib/permissions";

export const hrSidebar: HRMenuItem[] = [
  // ─── 01. Overview (4) ───────────────────────────────────────────────────────
  {
    label: "Overview",
    icon: "ph-squares-four",
    children: [
      { label: "HR Dashboard", path: "/hr/dashboard", icon: "ph-squares-four", permission: "hrm.dashboard.view" },
      { label: "Approvals Center", path: "/hr/approvals", icon: "ph-check-circle", permission: "hrm.approvals.view" },
      { label: "HR Helpdesk", path: "/hr/helpdesk", icon: "ph-lifebuoy", permission: "hrm.dashboard.view" },
      { label: "Notifications", path: "/hr/notifications", icon: "ph-bell-ringing", permission: "hrm.dashboard.view", tenantSkip: true },
    ],
  },

  // ─── 02. Project & Team Delivery (5) ────────────────────────────────────────
  {
    label: "Project & Team Delivery",
    icon: "ph-kanban",
    coreModule: "projects",
    permission: "project.projects.view",
    tenantSkip: true,
    children: [
      { label: "Projects Workspace", path: "/projects", icon: "ph-kanban", coreModule: "projects", permission: "project.projects.view" },
      { label: "Team Workload", path: "/projects/workload", icon: "ph-users-three", coreModule: "projects", permission: "project.projects.view" },
      { label: "Milestones", path: "/milestones", icon: "ph-flag", coreModule: "projects", permission: "project.milestones.view" },
      { label: "Project Timesheets", path: "/timesheets", icon: "ph-clock-countdown", coreModule: "projects", permission: "project.projects.view" },
      { label: "Project Report", path: "/project-report", icon: "ph-chart-bar", coreModule: "projects", permission: "project.analytics.view" },
    ],
  },

  // ─── 03. Workforce Management (8) ───────────────────────────────────────────
  {
    label: "Workforce Management",
    icon: "ph-users-three",
    children: [
      { label: "Employee Directory", path: "/hr/employees", icon: "ph-users", permission: "hrm.employees.view" },
      { label: "Organization Hub", path: "/hr/organization", icon: "ph-buildings", permission: "hrm.departments.view" },
      { label: "Legal Entities & Positions", path: "/hr/organization?tab=entities", icon: "ph-identification-badge", permission: "hrm.departments.view" },
      { label: "Attendance Hub", path: "/hr/attendance", icon: "ph-clock", permission: "hrm.attendance.view" },
      { label: "Attendance Setup", path: "/hr/attendance/setup", icon: "ph-sliders-horizontal", permission: "hrm.attendance.manage" },
      { label: "Shop-Floor Kiosk", path: "/hr/attendance/kiosk", icon: "ph-device-tablet-camera", permission: "hrm.attendance.manage", addonSlug: "smart-attendance" },
      { label: "Leave Hub", path: "/hr/leave", icon: "ph-calendar-check", permission: "hrm.leave.view" },
      { label: "Leave Setup", path: "/hr/leave/setup", icon: "ph-gear-six", permission: "hrm.leave-policies.view" },
      { label: "Field Operations", path: "/hr/field", icon: "ph-map-pin-line", permission: "hrm.attendance.view" },
    ],
  },

  // ─── 04. Talent & Growth (5) ────────────────────────────────────────────────
  {
    label: "Talent & Growth",
    icon: "ph-trend-up",
    children: [
      { label: "Recruitment (ATS)", path: "/hr/recruitment", icon: "ph-briefcase", permission: "hrm.recruitment.view" },
      { label: "Employee Lifecycle", path: "/hr/lifecycle", icon: "ph-git-branch", permission: "hrm.employees.view" },
      { label: "Exit & Offboarding", path: "/hr/lifecycle?tab=exits", icon: "ph-sign-out", permission: "hrm.employees.view" },
      { label: "Performance & OKRs", path: "/hr/performance", icon: "ph-chart-line-up", permission: "hrm.performance.view" },
      { label: "Training & LMS", path: "/hr/training", icon: "ph-graduation-cap", permission: "hrm.training.view" },
      { label: "Engagement & Awards", path: "/hr/engagement", icon: "ph-trophy", permission: "hrm.awards.view" },
    ],
  },

  // ─── 05. Payroll Management (4) ─────────────────────────────────────────────
  {
    label: "Payroll Management",
    icon: "ph-money",
    permission: "hrm.payroll.view",
    children: [
      { label: "Run Payroll", path: "/hr/payroll", icon: "ph-play-circle", permission: "hrm.payroll.view" },
      { label: "People Pay", path: "/hr/payroll/people", icon: "ph-users-three", permission: "hrm.payroll.view" },
      { label: "Expenses & Claims", path: "/expenses", icon: "ph-receipt", permission: "hrm.payroll.view" },
      { label: "Compliance & Tax", path: "/hr/payroll/compliance", icon: "ph-shield-check", permission: "hrm.payroll.view" },
      { label: "Payroll Settings", path: "/hr/payroll/settings", icon: "ph-gear", permission: "hrm.payrolls.manage" },
    ],
  },

  // ─── 06. Benefits, Compliance & Assets (4) ──────────────────────────────────
  {
    label: "Benefits, Compliance & Assets",
    icon: "ph-shield-check",
    children: [
      { label: "Benefits & Insurance", path: "/hr/benefits", icon: "ph-shield-plus", permission: "hrm.benefits.view", addonSlug: "benefits-admin" },
      { label: "POSH & CLRA Compliance", path: "/hr/compliance", icon: "ph-scales", permission: "hrm.compliance.view" },
      { label: "Plant Operations", path: "/hr/plant-operations", icon: "ph-factory", permission: "hrm.plant-operations.view", addonSlug: "plant-operations" },
      { label: "Assets Management", path: "/hr/assets", icon: "ph-laptop", permission: "hrm.assets.view" },
    ],
  },

  // ─── 06. Communication & Documents (3) ──────────────────────────────────────
  {
    label: "Communication & Documents",
    icon: "ph-chat-teardrop-text",
    children: [
      { label: "Meetings & Video", path: "/hr/meetings", icon: "ph-video-camera", permission: "hrm.meetings.view" },
      { label: "Documents & Contracts", path: "/hr/documents", icon: "ph-file-text", permission: "hrm.hrm-documents.view" },
      { label: "File Manager", path: "/hr/files", icon: "ph-folders", permission: "hrm.hrm-documents.view" },
    ],
  },

  // ─── 07. Reports, Analytics & AI (2) ────────────────────────────────────────
  {
    label: "Reports, Analytics & AI",
    icon: "ph-chart-bar",
    permission: "hrm.reports.view",
    children: [
      { label: "HR Reports", path: "/hr/reports", icon: "ph-file-chart", permission: "hrm.reports.view" },
      { label: "People Analytics & AI", path: "/hr/analytics", icon: "ph-sparkle", permission: "hrm.analytics.view" },
    ],
  },

  // ─── 08. HR & System Settings (3) ───────────────────────────────────────────
  {
    label: "HR & System Settings",
    icon: "ph-gear",
    children: [
      { label: "HR Settings Hub", path: "/hr/settings", icon: "ph-sliders", permission: "hrm.hr-settings.view" },
      { label: "Workflow Studio", path: "/workflows", icon: "ph-flow-arrow", permission: "hrm.hr-settings.view" },
      { label: "My Profile", path: "/hr/profile", icon: "ph-user-circle", permission: "hrm.dashboard.view", tenantSkip: true },
    ],
  },
];

export const HR_ROUTE_ALIASES: Record<string, string> = {
  "/hr": "/hr/dashboard",
  "/hr/media": "/hr/files",
  "/hr/requests/profile-changes": "/hr/approvals",
  "/hr/lifecycle/awards": "/hr/engagement?tab=awards",
  "/hr/awards": "/hr/engagement?tab=awards",
  "/hr/organization/structure": "/hr/organization?tab=branches",
  "/hr/organization/tree": "/hr/organization?tab=branches",
  "/hr/organization/branches": "/hr/organization?tab=branches",
  "/hr/organization/departments": "/hr/organization?tab=departments",
  "/hr/organization/designations": "/hr/organization?tab=designations",
  "/hr/organization/manager-changes": "/hr/organization?tab=grades",
  "/hr/organization/holidays": "/hr/organization?tab=holidays",
  "/hr/organization/announcements": "/hr/organization?tab=announcements",
  "/hr/organization/suggestions": "/hr/organization?tab=announcements",
  "/hr/organization/certificate-templates": "/hr/organization?tab=certificates",
  "/hr/organization/certificate-branding": "/hr/organization?tab=certificates",
  "/hr/organization/award-types": "/hr/engagement?tab=awards",
  "/hr/organization/document-types": "/hr/documents?tab=templates",
  "/hr/organization/career-page-seo": "/hr/recruitment?tab=setup",
  "/hr/attendance/records": "/hr/attendance?tab=records",
  "/hr/attendance/live": "/hr/attendance?tab=live",
  "/hr/attendance/smart": "/hr/attendance?tab=live",
  "/hr/attendance/matrix": "/hr/attendance?tab=matrix",
  "/hr/attendance/regularizations": "/hr/attendance?tab=regularizations",
  "/hr/attendance/wfh": "/hr/attendance?tab=wfh-overtime",
  "/hr/attendance/overtime": "/hr/attendance?tab=wfh-overtime",
  "/hr/attendance/shift-swaps": "/hr/attendance?tab=wfh-overtime",
  "/hr/attendance/daily-reports": "/hr/attendance?tab=daily-reports",
  "/hr/attendance/timesheets": "/hr/attendance?tab=timesheets",
  "/hr/attendance/timesheet": "/hr/attendance?tab=timesheets",
  "/hr/attendance/shifts": "/hr/attendance/setup?tab=shifts",
  "/hr/attendance/policies": "/hr/attendance/setup?tab=policies",
  "/hr/attendance/devices": "/hr/attendance/setup?tab=devices",
  "/hr/attendance/verification": "/hr/attendance/setup?tab=verification",
  "/hr/leave/applications": "/hr/leave?tab=applications",
  "/hr/leave/balances": "/hr/leave?tab=balances",
  "/hr/leave/calendar": "/hr/leave?tab=calendar",
  "/hr/leave/encashment-compoff": "/hr/leave?tab=encashment-compoff",
  "/hr/leave/types": "/hr/leave/setup?tab=types",
  "/hr/leave/policies": "/hr/leave/setup?tab=policies",
  "/hr/recruitment/career": "/hr/recruitment?tab=setup",
  "/hr/recruitment/dashboard": "/hr/recruitment?tab=jobs",
  "/hr/recruitment/locations": "/hr/recruitment?tab=setup",
  "/hr/recruitment/rounds": "/hr/recruitment?tab=setup",
  "/hr/payroll/salaries": "/hr/payroll/people?tab=salaries",
  "/hr/payroll/employee-salaries": "/hr/payroll/people?tab=salaries",
  "/hr/payroll/command-hub": "/hr/payroll",
  "/hr/payroll/dashboard": "/hr/payroll",
  "/hr/payroll/runs": "/hr/payroll?tab=history",
  "/hr/payroll/approvals": "/hr/payroll?tab=approvals",
  "/hr/payroll/disbursements": "/hr/payroll?tab=disbursements",
  "/hr/payroll/setup": "/hr/payroll/settings?tab=statutory",
  "/hr/payroll/filings": "/hr/payroll/compliance?tab=filings",
  "/hr/payroll/tax": "/hr/payroll/compliance?tab=tax-yearend",
  "/hr/training/trainings": "/hr/training?tab=enrollments",
  "/hr/documents/document-templates": "/hr/documents?tab=templates",
  "/hr/assets/depreciations": "/hr/assets?tab=maintenance-disposal",
  "/hr/documents/employee": "/hr/documents?tab=contracts",
  "/hr/documents/requests": "/hr/documents?tab=letters",
  "/hr/employees/exits": "/hr/lifecycle?tab=exits",
  "/hr/employees/onboarding": "/hr/recruitment?tab=onboarding",
  "/hr/employees/transfers": "/hr/lifecycle?tab=transfers-promotions",
  "/hr/settings/hr-policies": "/hr/settings?tab=policies",
  "/hr/settings/reminders": "/hr/settings?tab=reminders",
  "/hr/integrations/enterprise": "/hr/settings?tab=integrations",
  "/hr/communications/whatsapp-bot": "/hr/settings?tab=integrations",
  "/hrm-dashboard": "/hr/dashboard",
};

/**
 * Filter HR Sidebar strictly according to user permissions, active core modules & add-ons.
 */
export function filterHRSidebar(
  items: HRMenuItem[],
  context: {
    isWorkspaceAdmin?: boolean;
    isSuperAdmin?: boolean;
    isHrAdmin?: boolean;
    permissions?: string[];
    deniedPermissions?: string[];
    activeAddonSlugs?: string[];
    isAddonActive?: (slug: string) => boolean;
    isCoreModuleActive?: (coreKey: string) => boolean;
    tenantSlug?: string | null;
    tenantId?: string | null;
    /** When true (Tenant Admin Sidebar embed), skips items covered by Tenant Main (Chat/Todo/Calendar/Notifications/Profile) */
    forTenantPanel?: boolean;
  }
): HRMenuItem[] {
  const {
    isWorkspaceAdmin = false,
    isSuperAdmin = false,
    isHrAdmin = false,
    permissions = [],
    deniedPermissions = [],
    activeAddonSlugs = [],
    isAddonActive,
    isCoreModuleActive,
    forTenantPanel = false,
  } = context;

  function hasMappedHrPermission(requiredPerm: string): boolean {
    if (isSuperAdmin) return true;
    // Explicit user-level DENY always overrides admin/role grants
    if (deniedPermissions.length > 0 && matchesPermissionCode(requiredPerm, deniedPermissions)) {
      return false;
    }
    if (isWorkspaceAdmin) return true;
    if (matchesPermissionCode(requiredPerm, permissions)) return true;

    // Legacy fallback ONLY when HR role has no granular DB permissions synced yet
    if (isHrAdmin && permissions.length === 0) {
      const hrPrefixes = [
        "hrm",
        "employee",
        "attendance",
        "leave",
        "payroll",
        "recruitment",
        "assets",
        "analytics",
        "benefits",
        "compliance",
        "engagement",
      ];
      return hrPrefixes.some((p) => requiredPerm.startsWith(p) || requiredPerm.includes(p));
    }
    return false;
  }

  function isItemAllowed(item: HRMenuItem): boolean {
    if (forTenantPanel && item.tenantSkip) {
      return false;
    }

    if (item.coreModule && isCoreModuleActive && !isCoreModuleActive(item.coreModule)) {
      return false;
    }

    if (item.addonSlug) {
      if (isAddonActive) {
        if (!isAddonActive(item.addonSlug)) return false;
      } else if (activeAddonSlugs.length > 0) {
        if (!activeAddonSlugs.includes(item.addonSlug)) return false;
      } else if (!isSuperAdmin && !isWorkspaceAdmin) {
        return false;
      }
    }

    if (item.permission) {
      return hasMappedHrPermission(item.permission);
    }

    return true;
  }

  function processGroup(item: HRMenuItem): HRMenuItem | null {
    if (forTenantPanel && item.tenantSkip) return null;
    if (item.coreModule && isCoreModuleActive && !isCoreModuleActive(item.coreModule)) {
      return null;
    }

    if (item.children && item.children.length > 0) {
      const allowedChildren = item.children
        .map(processGroup)
        .filter((child): child is HRMenuItem => child !== null);

      if (allowedChildren.length === 0 && !item.path) {
        return null;
      }
      // For container groups without direct route, allow if ANY child is permitted even if parent convenience perm wasn't checked
      if (allowedChildren.length > 0 && !item.path) {
        return { ...item, children: allowedChildren };
      }
      if (!isItemAllowed(item)) return null;
      return { ...item, children: allowedChildren };
    }

    if (!isItemAllowed(item)) return null;
    return item;
  }

  return items
    .map(processGroup)
    .filter((item): item is HRMenuItem => item !== null);
}
