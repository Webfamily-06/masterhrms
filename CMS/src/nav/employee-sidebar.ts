/**
 * MASTERHRMS — Authoritative Employee Self-Service Sidebar Navigation Manifest
 *
 * All Employee Portal routes strictly resolve under `/me/*` and use an
 * Employee-first perspective ("My ..."):
 * 1. Overview
 * 2. My Work & Time
 * 3. My Career & Growth
 * 4. My Pay & Assets
 * 5. My Communication & Docs
 * 6. My Files & Account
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
 * Canonical Employee Self-Service Sidebar Sections — 100% `/me/*` scoped
 */
export const employeeSidebar: EmployeeMenuSection[] = [
  // ─── 01. Overview ───────────────────────────────────────────────────────
  {
    label: "Overview",
    icon: "ph-squares-four",
    children: [
      { label: "My Dashboard", path: "/me/dashboard", icon: "ph-squares-four" },
      { label: "My Approvals", path: "/me/approvals", icon: "ph-check-circle" },
      { label: "Team Manager Hub", path: "/me/team/hub", icon: "ph-users-four" },
      { label: "My Calendar", path: "/me/calendar", icon: "ph-calendar" },
      {
        label: "My Tasks & Todo",
        icon: "ph-check-square-offset",
        children: [
          { label: "My Todo List", path: "/me/todo", icon: "ph-check-square" },
          { label: "My Task Timeline", path: "/me/todo/gantt", icon: "ph-chart-bar-horizontal" },
        ],
      },
      {
        label: "My Projects",
        icon: "ph-kanban",
        coreModule: "projects",
        anyPermissions: ["project.dashboard.view", "project.tasks.view", "project.projects.view"],
        children: [
          {
            label: "All My Projects",
            path: "/me/projects",
            icon: "ph-kanban",
            coreModule: "projects",
            anyPermissions: ["project.dashboard.view", "project.tasks.view", "project.projects.view"],
          },
          {
            label: "My Project Tasks",
            path: "/me/projects?tab=tasks",
            icon: "ph-check-square-offset",
            coreModule: "projects",
            anyPermissions: ["project.tasks.view", "project.dashboard.view"],
          },
          {
            label: "Project Discussions",
            path: "/me/projects?tab=discussions",
            icon: "ph-chats-circle",
            coreModule: "projects",
            anyPermissions: ["project.discussions.view", "project.dashboard.view", "project.tasks.view"],
          },
          {
            label: "Project Team",
            path: "/me/projects?tab=members",
            icon: "ph-users-three",
            coreModule: "projects",
            anyPermissions: ["project.members.view", "project.dashboard.view", "project.tasks.view"],
          },
          {
            label: "Project Files",
            path: "/me/projects?tab=files",
            icon: "ph-files",
            coreModule: "projects",
            anyPermissions: ["project.files.view", "project.dashboard.view", "project.tasks.view"],
          },
        ],
      },
      { label: "My Notes", path: "/me/notes", icon: "ph-note-pencil" },
      { label: "Team Chat", path: "/me/chat", icon: "ph-chat-circle-dots" },
      { label: "My Reminders", path: "/me/notifications/reminders", icon: "ph-alarm" },
      { label: "My Notifications", path: "/me/notifications", icon: "ph-bell" },
      { label: "My Feedback & Suggestions", path: "/me/feedback", icon: "ph-chat-centered-text" },
      { label: "My Profile Requests", path: "/me/profile/change-requests", icon: "ph-user-switch" },
    ],
  },

  // ─── 02. My Work & Time ─────────────────────────────────────────────────
  {
    label: "My Work & Time",
    icon: "ph-users",
    children: [
      { label: "Colleague Directory", path: "/me/employees", icon: "ph-users" },
      {
        label: "Company & Holidays",
        icon: "ph-buildings",
        children: [
          { label: "Organization Chart", path: "/me/organization/structure", icon: "ph-tree-structure" },
          { label: "Company Holidays", path: "/me/organization/holidays", icon: "ph-calendar-star" },
          { label: "Company Announcements", path: "/me/organization/announcements", icon: "ph-megaphone" },
        ],
      },
      {
        label: "My Attendance",
        icon: "ph-clock",
        children: [
          { label: "My Selfie & Field Punch", path: "/me/attendance/smart", icon: "ph-scan-smiley", addonSlug: "smart-attendance" },
          { label: "My Attendance", path: "/me/attendance/records", icon: "ph-clock" },
          { label: "My Attendance Requests", path: "/me/attendance/requests", icon: "ph-clipboard-text" },
          { label: "My Daily Report", path: "/me/attendance/daily-report", icon: "ph-file-text" },
          { label: "My Timesheet", path: "/me/attendance/timesheet", icon: "ph-calendar-check" },
          { label: "My Regularizations", path: "/me/attendance/regularizations", icon: "ph-check-circle" },
          { label: "My WFH Requests", path: "/me/attendance/wfh", icon: "ph-house" },
          { label: "My Shift", path: "/me/attendance/shifts", icon: "ph-arrows-clockwise" },
          { label: "My Shift Swaps", path: "/me/attendance/shift-swaps", icon: "ph-swap" },
          { label: "Attendance Policy", path: "/me/attendance/policies", icon: "ph-file-text" },
        ],
      },
      {
        label: "My Leave",
        icon: "ph-calendar-blank",
        children: [
          { label: "My Leave", path: "/me/leave/applications", icon: "ph-calendar-blank" },
          { label: "My Leave Balance", path: "/me/leave/balance", icon: "ph-hourglass-high" },
          { label: "Team Leave Calendar", path: "/me/leave/team-calendar", icon: "ph-calendar-dots" },
          { label: "My Comp-Off & Encashment", path: "/me/leave/encashment-compoff", icon: "ph-coins" },
          { label: "Leave Policy", path: "/me/leave/policies", icon: "ph-shield-check" },
        ],
      },
    ],
  },

  // ─── 03. My Career & Growth ─────────────────────────────────────────────
  {
    label: "My Career & Growth",
    icon: "ph-trend-up",
    children: [
      {
        label: "Internal Careers & Referrals",
        icon: "ph-briefcase",
        children: [
          { label: "Internal Job Openings", path: "/me/recruitment/job-postings", icon: "ph-briefcase" },
          { label: "My Interviews", path: "/me/recruitment/interviews", icon: "ph-chats" },
          { label: "My Onboarding", path: "/me/recruitment/onboarding", icon: "ph-rocket" },
          { label: "My Assessments", path: "/me/recruitment/assessments", icon: "ph-exam" },
          { label: "My Career & Referrals", path: "/me/recruitment/career", icon: "ph-star" },
        ],
      },
      {
        label: "My Career Journey",
        icon: "ph-arrows-clockwise",
        children: [
          { label: "My Awards", path: "/me/awards", icon: "ph-trophy" },
          { label: "Lifecycle Awards", path: "/me/lifecycle/awards", icon: "ph-medal" },
          { label: "My Promotions", path: "/me/lifecycle/promotions", icon: "ph-trend-up" },
          { label: "My Transfers", path: "/me/lifecycle/transfers", icon: "ph-arrows-left-right" },
          { label: "My Warnings & Notices", path: "/me/lifecycle/warnings", icon: "ph-warning" },
          { label: "My Resignation", path: "/me/lifecycle/resignation", icon: "ph-door" },
          { label: "My Exit Clearance", path: "/me/lifecycle/exit", icon: "ph-sign-out" },
          { label: "My Business Trips", path: "/me/lifecycle/trips", icon: "ph-airplane" },
          { label: "My Grievances & Complaints", path: "/me/lifecycle/complaints", icon: "ph-chats-teardrop" },
        ],
      },
      {
        label: "My Performance",
        icon: "ph-target",
        children: [
          { label: "My Appraisals & 360°", path: "/me/performance/appraisals", icon: "ph-medal", addonSlug: "appraisal-cycles" },
          { label: "My Skills & Career", path: "/me/career-skills", icon: "ph-crown", addonSlug: "succession-skills" },
          { label: "Appraisal Cycles", path: "/me/performance/cycles", icon: "ph-arrows-clockwise" },
          { label: "Performance Rubrics", path: "/me/performance/indicators", icon: "ph-gauge" },
          { label: "My Performance Reviews", path: "/me/performance/reviews", icon: "ph-target" },
          { label: "My Goals & OKRs", path: "/me/performance/goals", icon: "ph-crosshair" },
        ],
      },
      {
        label: "My Learning & Training",
        icon: "ph-graduation-cap",
        children: [
          { label: "My Trainings", path: "/me/training/trainings", icon: "ph-graduation-cap" },
          { label: "My Training Sessions", path: "/me/training/sessions", icon: "ph-presentation" },
          { label: "Training Catalog", path: "/me/training/programs", icon: "ph-book-open" },
          { label: "My Certifications", path: "/me/training/certifications", icon: "ph-certificate" },
        ],
      },
    ],
  },

  // ─── 04. My Pay & Assets ────────────────────────────────────────────────
  {
    label: "My Pay & Assets",
    icon: "ph-receipt",
    children: [
      {
        label: "My Pay & Tax",
        icon: "ph-receipt",
        children: [
          { label: "My Payslips", path: "/me/payroll/payslips", icon: "ph-receipt" },
          { label: "My Salary Structure", path: "/me/payroll/salary", icon: "ph-currency-dollar" },
          { label: "My Salary Revisions", path: "/me/payroll/revisions", icon: "ph-trend-up", addonSlug: "compensation-planning" },
          { label: "My Claims & Loans", path: "/me/payroll/reimbursements-loans", icon: "ph-hand-coins" },
          { label: "My Tax Declarations", path: "/me/payroll/tax", icon: "ph-percent" },
          { label: "My Form 16 & Statutory", path: "/me/payroll/statutory-forms", icon: "ph-file-pdf" },
          { label: "My Earned Wage Access", path: "/me/payroll/ewa", icon: "ph-lightning", addonSlug: "earned-wage-access" },
          { label: "My Benefits & ESOPs", path: "/me/benefits", icon: "ph-shield-plus", addonSlug: "benefits-admin" },
        ],
      },
      {
        label: "My Assets",
        icon: "ph-laptop",
        children: [
          { label: "Assets Overview", path: "/me/assets/dashboard", icon: "ph-squares-four" },
          { label: "My Assigned Assets", path: "/me/assets", icon: "ph-desktop" },
          { label: "My Asset Requests", path: "/me/assets/requests", icon: "ph-package" },
          { label: "Equipment Catalog", path: "/me/assets/types", icon: "ph-tag" },
          { label: "Asset Valuation", path: "/me/assets/depreciations", icon: "ph-trend-down" },
        ],
      },
    ],
  },

  // ─── 05. My Communication & Docs ─────────────────────────────────────────
  {
    label: "My Communication & Docs",
    icon: "ph-video-camera",
    children: [
      {
        label: "My Meetings",
        icon: "ph-video-camera",
        children: [
          { label: "My Meetings", path: "/me/meetings", icon: "ph-video-camera" },
          { label: "Meeting Hub", path: "/meeting-hub", icon: "ph-broadcast" },
          { label: "My Action Items", path: "/me/meetings/action-items", icon: "ph-list-checks" },
        ],
      },
      { label: "My Video Meetings", path: "/me/zoom-meetings", icon: "ph-webcam" },
      {
        label: "My Documents",
        icon: "ph-folder",
        children: [
          { label: "My Documents Vault", path: "/me/documents", icon: "ph-folder" },
          { label: "My Letter Requests", path: "/me/documents/requests", icon: "ph-file-plus" },
          { label: "My Contracts", path: "/me/documents/contracts", icon: "ph-signature" },
          { label: "My Policy Acknowledgements", path: "/me/documents/acknowledgements", icon: "ph-seal-check" },
        ],
      },
      { label: "My Support Tickets", path: "/me/helpdesk", icon: "ph-lifebuoy" },
      { label: "WhatsApp HR Assistant", path: "/me/whatsapp-assistant", icon: "ph-whatsapp-logo", addonSlug: "whatsapp-ess-bot" },
      { label: "Social Wall & Kudos", path: "/me/engagement", icon: "ph-hands-clapping", addonSlug: "engagement-suite" },
      { label: "Safe Workplace (POSH)", path: "/me/posh", icon: "ph-scales", addonSlug: "posh-compliance" },
    ],
  },

  // ─── 06. My Files & Account ─────────────────────────────────────────────
  {
    label: "My Files & Account",
    icon: "ph-folder-open",
    children: [
      { label: "My Files", path: "/me/files", icon: "ph-folder-open" },
      { label: "My Profile Card", path: "/me/profile", icon: "ph-identification-card" },
      { label: "My Profile & Account", path: "/me/account", icon: "ph-user-circle" },
      { label: "Device & Browser Permissions", path: "/me/permissions", icon: "ph-shield-check" },
      { label: "Report a Bug", path: "/me/report-bug", icon: "ph-bug" },
      { label: "My Preferences", path: "/me/settings", icon: "ph-gear" },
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
 * Filter Employee Sidebar according to user context
 */
export function filterEmployeeSidebar(
  sections: EmployeeMenuSection[],
  context: EmployeeSidebarFilterContext = {}
): EmployeeMenuSection[] {
  const {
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
