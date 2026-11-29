/**
 * MASTERHRMS — Authoritative HR Sidebar Navigation & Route Reconciliation Manifest
 * 
 * Strict alignment with:
 * 1. 7 Core Sections (Overview, Workspace Management, Talent & Growth, Finance & Assets, Communications & Content, Reports & Analytics, Add-ons & Integrations)
 * 2. TanStack Router route tree verification across 118+ /hr/* routes + report routes
 * 3. Backend RBAC permission validation & Tenant add-on entitlement gating
 * 4. Exhaustive route inventory, visibility classifications, and alias resolution
 */

export type HRMenuItem = {
  label: string;
  path?: string;
  icon?: string;
  children?: HRMenuItem[];
  permission?: string;
  addonSlug?: string;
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

import { HR_TODO_NAV_GROUP } from "./todo-navigation";
import { HR_CHAT_NAV_GROUP } from "./chat-navigation";

/**
 * 01 - 07 Canonical HR Sidebar Hierarchy
 */
export const hrSidebar: HRMenuItem[] = [
  // ─── 01. Overview ─────────────────────────────────────────────────────────
  {
    label: "Overview",
    icon: "layout-dashboard",
    permission: "hrm.dashboard.view",
    children: [
      { label: "Dashboard", path: "/hr/dashboard", icon: "ph-squares-four", permission: "hrm.dashboard.view" },
      { label: "Calendar", path: "/hr/calendar", icon: "ph-calendar", permission: "hrm.dashboard.view" },
      {
        label: "Approval",
        icon: "ph-check-circle",
        children: [
          { label: "Approvals", path: "/hr/approvals", permission: "hrm.manage" },
          { label: "Profile Change Requests", path: "/hr/requests/profile-changes", permission: "hrm.employees.view" },
        ],
      },
      { label: "Notifications", path: "/hr/notifications", icon: "ph-bell", permission: "hrm.dashboard.view" },
      { label: "Reminders & Alerts", path: "/hr/settings/reminders", icon: "ph-alarm", permission: "hrm.dashboard.view" },
    ],
  },

  // ─── Applications (Classic-to-SaaS Parity) ─────────────────────────────────
  {
    label: "Applications",
    icon: "grid-four",
    permission: "hrm.dashboard.view",
    children: [
      HR_CHAT_NAV_GROUP,
      {
        label: "Scrumboard",
        icon: "ph-kanban",
        children: [
          { label: "Projects Board", path: "/apps/taskboard/projects-board", permission: "hrm.dashboard.view" },
          { label: "Kanban Board", path: "/apps/taskboard/kanban-board", permission: "hrm.dashboard.view" },
          { label: "Pipeline", path: "/apps/taskboard/pipeline", permission: "hrm.dashboard.view" },
        ],
      },
      {
        label: "File Manager",
        path: "/apps/file-manager/list-view",
        icon: "ph-folder-open",
        permission: "hrm.dashboard.view",
      },
      HR_TODO_NAV_GROUP,
      { label: "Notes & Scratchpad", path: "/apps/notes", icon: "ph-note-pencil", permission: "hrm.dashboard.view" },
      { label: "All Apps Catalog", path: "/apps/integrations/all-apps", icon: "ph-storefront", permission: "hrm.dashboard.view" },
    ],
  },

  // ─── 02. Workspace Management ─────────────────────────────────────────────
  {
    label: "Workspace Management",
    icon: "users",
    children: [
      {
        label: "Employees",
        path: "/hr/employees",
        icon: "ph-users",
        permission: "hrm.employees.view",
      },
      {
        label: "Organization Tree",
        path: "/hr/organization/tree",
        icon: "ph-git-fork",
        permission: "hrm.employees.view",
      },
      {
        label: "Organization Structure",
        icon: "ph-tree-structure",
        permission: "hrm.employees.view",
        children: [
          { label: "Branches", path: "/hr/organization/branches", permission: "hrm.employees.view" },
          { label: "Departments", path: "/hr/organization/departments", permission: "hrm.employees.view" },
          { label: "Designations", path: "/hr/organization/designations", permission: "hrm.employees.view" },
          { label: "Holiday", path: "/hr/organization/holidays", permission: "hrm.attendance.view" },
          { label: "Announcements", path: "/hr/organization/announcements", permission: "hrm.dashboard.view" },
          { label: "Award Types", path: "/hr/organization/award-types", permission: "hrm.employees.view" },
          { label: "Document Types", path: "/hr/organization/document-types", permission: "hrm.employees.view" },
          { label: "Career Page SEO", path: "/hr/organization/career-page-seo", permission: "hrm.employees.view" },
        ],
      },
      {
        label: "Attendance",
        icon: "ph-clock",
        permission: "hrm.attendance.view",
        children: [
          { label: "Smart Attendance & Selfie", path: "/hr/attendance/smart", permission: "hrm.attendance.view", addonSlug: "smart-attendance" },
          { label: "Shop-Floor Kiosk Mode", path: "/hr/attendance/kiosk", permission: "hrm.attendance.view", addonSlug: "smart-attendance" },
          { label: "Attendance Records", path: "/hr/attendance/records", permission: "hrm.attendance.view" },
          { label: "Timesheet", path: "/hr/attendance/timesheets", permission: "hrm.attendance.view" },
          { label: "Attendance Regularizations", path: "/hr/attendance/regularizations", permission: "hrm.attendance.view" },
          { label: "Shifts", path: "/hr/attendance/shifts", permission: "hrm.attendance.view" },
          { label: "Attendance Policies", path: "/hr/attendance/policies", permission: "hrm.attendance.view" },
        ],
      },
      {
        label: "Leave Management",
        icon: "ph-calendar-blank",
        permission: "hrm.leave.view",
        children: [
          { label: "Leave Applications", path: "/hr/leave/applications", permission: "hrm.leave.view" },
          { label: "Leave Balances", path: "/hr/leave/balances", permission: "hrm.leave.view" },
          { label: "Leave Types", path: "/hr/leave/types", permission: "hrm.leave.view" },
          { label: "Leave Policies", path: "/hr/leave/policies", permission: "hrm.leave.view" },
        ],
      },
    ],
  },

  // ─── 03. Talent & Growth ──────────────────────────────────────────────────
  {
    label: "Talent & Growth",
    icon: "briefcase-business",
    children: [
      {
        label: "Recruitment",
        icon: "ph-user-plus",
        permission: "hrm.recruitment.view",
        children: [
          { label: "Recruitment Dashboard", path: "/hr/recruitment/dashboard", permission: "hrm.recruitment.view" },
          { label: "Workforce Planning", path: "/hr/workforce-planning", permission: "hrm.recruitment.view", addonSlug: "workforce-planning" },
          { label: "Job Postings", path: "/hr/recruitment/job-postings", permission: "hrm.recruitment.view" },
          { label: "Candidates", path: "/hr/recruitment/candidates", permission: "hrm.recruitment.view" },
          { label: "Interviews", path: "/hr/recruitment/interviews", permission: "hrm.recruitment.view" },
          { label: "Offers", path: "/hr/recruitment/offers", permission: "hrm.recruitment.view" },
          { label: "Pre-boarding & KYC/BGV", path: "/hr/recruitment/preboarding", permission: "hrm.recruitment.view", addonSlug: "preboarding-bgv" },
          { label: "Candidate Onboarding", path: "/hr/recruitment/candidate-onboarding", permission: "hrm.recruitment.view" },
          { label: "Candidate Assessments", path: "/hr/recruitment/assessments", permission: "hrm.recruitment.view" },
          { label: "Onboarding Checklists", path: "/hr/recruitment/onboarding-checklists", permission: "hrm.recruitment.view" },
          { label: "Checklist Items", path: "/hr/recruitment/check-items", permission: "hrm.recruitment.view" },
          { label: "Career", path: "/hr/recruitment/career", permission: "hrm.recruitment.view" },
          { label: "Job Categories", path: "/hr/recruitment/job-categories", permission: "hrm.recruitment.view" },
          { label: "Job Types", path: "/hr/recruitment/job-types", permission: "hrm.recruitment.view" },
          { label: "Job Locations", path: "/hr/recruitment/job-locations", permission: "hrm.recruitment.view" },
          { label: "Candidate Sources", path: "/hr/recruitment/candidate-sources", permission: "hrm.recruitment.view" },
          { label: "Interview Types", path: "/hr/recruitment/interview-types", permission: "hrm.recruitment.view" },
          { label: "Interview Rounds", path: "/hr/recruitment/interview-rounds", permission: "hrm.recruitment.view" },
          { label: "Offer Templates", path: "/hr/recruitment/offer-templates", permission: "hrm.recruitment.view" },
        ],
      },
      {
        label: "Employee Lifecycle",
        icon: "ph-arrows-clockwise",
        permission: "hrm.employees.view",
        children: [
          { label: "Awards", path: "/hr/awards", permission: "hrm.employees.view" },
          { label: "Promotions", path: "/hr/lifecycle/promotions", permission: "hrm.employees.view" },
          { label: "Transfers", path: "/hr/lifecycle/transfers", permission: "hrm.employees.view" },
          { label: "Warnings", path: "/hr/lifecycle/warnings", permission: "hrm.employees.view" },
          { label: "Resignations", path: "/hr/lifecycle/resignations", permission: "hrm.employees.view" },
          { label: "Exit 2.0 & Alumni", path: "/hr/lifecycle/exit-intelligence", permission: "hrm.employees.view", addonSlug: "exit-intelligence" },
          { label: "Terminations", path: "/hr/lifecycle/terminations", permission: "hrm.employees.view" },
          { label: "Trips", path: "/hr/lifecycle/trips", permission: "hrm.employees.view" },
          { label: "Complaints", path: "/hr/lifecycle/complaints", permission: "hrm.employees.view" },
        ],
      },
      {
        label: "Performance Management",
        icon: "ph-trend-up",
        permission: "hrm.performance.view",
        children: [
          { label: "Appraisal Cycles", path: "/hr/performance/appraisals", permission: "hrm.performance.view", addonSlug: "appraisal-cycles" },
          { label: "Continuous Feedback", path: "/hr/performance/feedback", permission: "hrm.performance.view", addonSlug: "appraisal-cycles" },
          { label: "Succession & Skills", path: "/hr/talent/succession-skills", permission: "hrm.performance.view", addonSlug: "succession-skills" },
          { label: "Employee Reviews", path: "/hr/performance/reviews", permission: "hrm.performance.view" },
          { label: "Employee Goals", path: "/hr/performance/goals", permission: "hrm.performance.view" },
          { label: "Review Cycles", path: "/hr/performance/cycles", permission: "hrm.performance.view" },
          { label: "Indicators", path: "/hr/performance/indicators", permission: "hrm.performance.view" },
          { label: "Goal Types", path: "/hr/performance/goal-types", permission: "hrm.performance.view" },
          { label: "Indicator Categories", path: "/hr/performance/indicator-categories", permission: "hrm.performance.view" },
        ],
      },
      {
        label: "Training & Development",
        icon: "ph-graduation-cap",
        permission: "hrm.training.view",
        children: [
          { label: "Employee Trainings", path: "/hr/training/employee-trainings", permission: "hrm.training.view" },
          { label: "Training Sessions", path: "/hr/training/sessions", permission: "hrm.training.view" },
          { label: "Training Programs", path: "/hr/training/programs", permission: "hrm.training.view" },
          { label: "Training Types", path: "/hr/training/types", permission: "hrm.training.view" },
        ],
      },
    ],
  },

  // ─── 04. Finance & Assets ─────────────────────────────────────────────────
  {
    label: "Finance & Assets",
    icon: "wallet",
    children: [
      {
        label: "Payroll Management",
        icon: "ph-receipt",
        permission: "hrm.payroll.view",
        children: [
          { label: "Payroll Dashboard", path: "/hr/payroll/dashboard", permission: "hrm.payroll.view" },
          { label: "Compensation Planning", path: "/hr/payroll/compensation", permission: "hrm.payroll.view", addonSlug: "compensation-planning" },
          { label: "Earned Wage Access (EWA)", path: "/hr/payroll/ewa", permission: "hrm.payroll.view", addonSlug: "earned-wage-access" },
          { label: "Benefits, NPS & ESOP", path: "/hr/benefits", permission: "hrm.payroll.view", addonSlug: "benefits-admin" },
          { label: "Salary Components", path: "/hr/payroll/components", permission: "hrm.payroll.view" },
          { label: "Employee Salaries", path: "/hr/payroll/employee-salaries", permission: "hrm.payroll.view" },
          { label: "Reimbursements & Loans", path: "/hr/payroll/reimbursements-loans", permission: "hrm.payroll.view" },
          { label: "Tax Declarations", path: "/hr/payroll/tax", permission: "hrm.payroll.view" },
          { label: "Payroll Runs", path: "/hr/payroll/runs", permission: "hrm.payroll.view" },
          { label: "Payslips", path: "/hr/payroll/payslips", permission: "hrm.payroll.view" },
          { label: "Client Billing & Invoices", path: "/hr/payroll/billing", permission: "hrm.payroll.view" },
          { label: "Statutory Registers", path: "/hr/payroll/statutory-registers", permission: "hrm.payroll.view" },
          { label: "Statutory Forms", path: "/hr/payroll/forms", permission: "hrm.payroll.view" },
          { label: "POSH & Statutory Calendar", path: "/hr/compliance/posh-calendar", permission: "hrm.payroll.view", addonSlug: "posh-compliance" },
          { label: "Contract Labour (CLRA)", path: "/hr/compliance/clra", permission: "hrm.payroll.view", addonSlug: "clra-management" },
        ],
      },
      {
        label: "Assets Management",
        icon: "ph-hard-drive",
        permission: "assets.dashboard.view",
        children: [
          { label: "Dashboard", path: "/asset-dashboard", permission: "assets.dashboard.view" },
          { label: "Assets", path: "/hr/assets", permission: "assets.dashboard.view" },
          { label: "Depreciation", path: "/hr/assets/depreciation", permission: "assets.dashboard.view" },
          { label: "Asset Types", path: "/hr/assets/types", permission: "assets.dashboard.view" },
        ],
      },
    ],
  },

  // ─── 05. Communications & Contents ────────────────────────────────────────
  {
    label: "Communications & Contents",
    icon: "messages-square",
    children: [
      {
        label: "Meeting",
        icon: "ph-video-camera",
        permission: "hrm.dashboard.view",
        children: [
          { label: "Meetings", path: "/hr/meetings", permission: "hrm.dashboard.view" },
          { label: "Action Items", path: "/hr/meetings/action-items", permission: "hrm.dashboard.view" },
          { label: "Meeting Types", path: "/hr/meetings/types", permission: "hrm.dashboard.view" },
          { label: "Meeting Rooms", path: "/hr/meetings/rooms", permission: "hrm.dashboard.view" },
        ],
      },
      {
        label: "Zoom Meeting",
        path: "/hr/zoom-meetings",
        icon: "ph-video",
        permission: "hrm.dashboard.view",
      },
      {
        label: "WhatsApp ESS Bot",
        path: "/hr/communications/whatsapp-bot",
        icon: "ph-whatsapp-logo",
        addonSlug: "whatsapp-ess-bot",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Engagement Suite",
        path: "/hr/engagement",
        icon: "ph-heart-half",
        addonSlug: "engagement-suite",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Document & Contracts",
        icon: "ph-file-text",
        permission: "hrm.dashboard.view",
        children: [
          { label: "HR Documents", path: "/hr/documents", permission: "hrm.dashboard.view" },
          { label: "Employee Contracts", path: "/hr/documents/contracts", permission: "hrm.dashboard.view" },
          { label: "Acknowledgments", path: "/hr/documents/acknowledgements", permission: "hrm.dashboard.view" },
          { label: "Contract Templates", path: "/hr/documents/contract-templates", permission: "hrm.dashboard.view" },
          { label: "Document Templates", path: "/hr/documents/templates", permission: "hrm.dashboard.view" },
          { label: "Contract Types", path: "/hr/documents/contract-types", permission: "hrm.dashboard.view" },
          { label: "Document Categories", path: "/hr/documents/categories", permission: "hrm.dashboard.view" },
        ],
      },
    ],
  },

  // ─── 06. Reports & Analytics ──────────────────────────────────────────────
  {
    label: "Reports & Analytics",
    icon: "chart-no-axes-combined",
    permission: "analytics.dashboard.view",
    children: [
      { label: "People Analytics & AI", path: "/hr/analytics/people-ai", icon: "ph-sparkle", permission: "analytics.reports.view", addonSlug: "people-analytics-ai" },
      { label: "Headcount", path: "/hr/reports/headcount", icon: "ph-chart-bar", permission: "analytics.reports.view" },
      { label: "Attrition", path: "/hr/reports/attrition", icon: "ph-user-minus", permission: "analytics.reports.view" },
      { label: "Attendance", path: "/hr/reports/attendance", icon: "ph-clock", permission: "analytics.reports.view" },
      { label: "Leave", path: "/hr/reports/leave", icon: "ph-calendar-blank", permission: "analytics.reports.view" },
      { label: "Payroll", path: "/hr/reports/payroll", icon: "ph-receipt", permission: "analytics.reports.view" },
      { label: "Recruitment", path: "/hr/reports/recruitment", icon: "ph-user-plus", permission: "analytics.reports.view" },
      { label: "Performance", path: "/hr/reports/performance", icon: "ph-trend-up", permission: "analytics.reports.view" },
      { label: "Training", path: "/hr/reports/training", icon: "ph-graduation-cap", permission: "analytics.reports.view" },
      { label: "Statutory", path: "/hr/reports/statutory", icon: "ph-shield-check", permission: "analytics.reports.view" },
      { label: "Custom Reports", path: "/hr/reports/custom", icon: "ph-file-magnifying-glass", permission: "analytics.reports.view" },
    ],
  },

  // ─── 07. Add-ons & Integrations ───────────────────────────────────────────
  {
    label: "Add-ons & Integrations",
    icon: "puzzle",
    children: [
      {
        label: "App Marketplace",
        path: "/tenant/addon",
        icon: "ph-storefront",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Installed Add-ons",
        path: "/subscription",
        icon: "ph-puzzle-piece",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Strategy Studio",
        path: "/strategy-studio",
        icon: "ph-compass",
        addonSlug: "swot",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Smart Reports",
        path: "/smart-reports",
        icon: "ph-file-text",
        addonSlug: "smart-reports",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Strategic Planning",
        path: "/addons/planning/dashboard",
        icon: "ph-target",
        addonSlug: "planning",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Challenges",
        path: "/addons/planning/challenges",
        icon: "ph-lightning",
        addonSlug: "planning",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Initiative Charters",
        path: "/addons/planning/charters",
        icon: "ph-scroll",
        addonSlug: "planning",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Planning Kanban",
        path: "/addons/planning/charters/kanban",
        icon: "ph-kanban",
        addonSlug: "planning",
        permission: "hrm.dashboard.view",
      },
      {
        label: "OKRs",
        path: "/okr",
        icon: "ph-compass",
        addonSlug: "okr-performance",
        permission: "hrm.performance.view",
      },
      {
        label: "Appraisal Cycles",
        path: "/hr/performance/appraisals",
        icon: "ph-medal",
        addonSlug: "appraisal-cycles",
        permission: "hrm.performance.view",
      },
      {
        label: "Compensation Planning",
        path: "/hr/payroll/compensation",
        icon: "ph-trend-up",
        addonSlug: "compensation-planning",
        permission: "hrm.payroll.view",
      },
      {
        label: "Pre-boarding & KYC/BGV",
        path: "/hr/recruitment/preboarding",
        icon: "ph-identification-card",
        addonSlug: "preboarding-bgv",
        permission: "hrm.recruitment.view",
      },
      {
        label: "Smart Attendance & Kiosk",
        path: "/hr/attendance/smart",
        icon: "ph-scan-smiley",
        addonSlug: "smart-attendance",
        permission: "hrm.attendance.view",
      },
      {
        label: "WhatsApp ESS Bot",
        path: "/hr/communications/whatsapp-bot",
        icon: "ph-whatsapp-logo",
        addonSlug: "whatsapp-ess-bot",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Engagement Suite",
        path: "/hr/engagement",
        icon: "ph-heart-half",
        addonSlug: "engagement-suite",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Benefits & ESOP",
        path: "/hr/benefits",
        icon: "ph-shield-plus",
        addonSlug: "benefits-admin",
        permission: "hrm.payroll.view",
      },
      {
        label: "POSH & Compliance Calendar",
        path: "/hr/compliance/posh-calendar",
        icon: "ph-scales",
        addonSlug: "posh-compliance",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Workforce Planning",
        path: "/hr/workforce-planning",
        icon: "ph-users-four",
        addonSlug: "workforce-planning",
        permission: "hrm.recruitment.view",
      },
      {
        label: "Exit 2.0 & Alumni",
        path: "/hr/lifecycle/exit-intelligence",
        icon: "ph-arrows-counter-clockwise",
        addonSlug: "exit-intelligence",
        permission: "hrm.employees.view",
      },
      {
        label: "Contract Labour (CLRA)",
        path: "/hr/compliance/clra",
        icon: "ph-hard-hat",
        addonSlug: "clra-management",
        permission: "hrm.employees.view",
      },
      {
        label: "Succession & Skills",
        path: "/hr/talent/succession-skills",
        icon: "ph-crown",
        addonSlug: "succession-skills",
        permission: "hrm.performance.view",
      },
      {
        label: "Earned Wage Access (EWA)",
        path: "/hr/payroll/ewa",
        icon: "ph-lightning",
        addonSlug: "earned-wage-access",
        permission: "hrm.payroll.view",
      },
      {
        label: "People Analytics & AI",
        path: "/hr/analytics/people-ai",
        icon: "ph-sparkle",
        addonSlug: "people-analytics-ai",
        permission: "analytics.reports.view",
      },
      {
        label: "Enterprise Integrations",
        path: "/hr/integrations/enterprise",
        icon: "ph-plugs-connected",
        addonSlug: "enterprise-integrations",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Plant Operations",
        path: "/hr/plant-operations",
        icon: "ph-factory",
        addonSlug: "plant-operations",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Learning Analytics",
        path: "/learning-analytics",
        icon: "ph-chart-pie-slice",
        addonSlug: "learning-lms",
        permission: "hrm.training.view",
      },
      {
        label: "Biometric Sync",
        path: "/biometric-sync",
        icon: "ph-fingerprint",
        addonSlug: "biometric-sync",
        permission: "hrm.attendance.view",
      },
      {
        label: "Notice Board",
        path: "/notice-board",
        icon: "ph-megaphone",
        addonSlug: "notice-board",
        permission: "hrm.dashboard.view",
      },
      {
        label: "AI Assistant Usage",
        path: "/addons/ai-assistant/usage",
        icon: "ph-robot",
        addonSlug: "ai-assistant",
        permission: "hrm.dashboard.view",
      },
      {
        label: "AI Document Generator",
        path: "/addons/ai-document/generate",
        icon: "ph-file-arrow-up",
        addonSlug: "ai-document",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Webhook Endpoints",
        path: "/addons/webhook/endpoints",
        icon: "ph-webhooks-logo",
        addonSlug: "webhook",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Suggestion Box",
        path: "/suggestion-box",
        icon: "ph-lightbulb",
        addonSlug: "suggestion-box",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Call History",
        path: "/call-history",
        icon: "ph-phone-call",
        addonSlug: "twilio-sms",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Custom Fields",
        path: "/custom-fields",
        icon: "ph-sliders-horizontal",
        addonSlug: "custom-fields",
        permission: "hrm.dashboard.view",
      },
      {
        label: "SMS Gateway",
        path: "/sms-gateway",
        icon: "ph-chats-circle",
        addonSlug: "sms-gateway",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Support Tickets",
        path: "/support",
        icon: "ph-lifebuoy",
        addonSlug: "support",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Contracts Management",
        path: "/hr/documents/contracts",
        icon: "ph-file-lock",
        addonSlug: "contracts",
        permission: "hrm.dashboard.view",
      },
    ],
  },

  // ─── 08. Settings & System ───────────────────────────────────────────────
  {
    label: "Settings & System",
    icon: "gear",
    permission: "hrm.dashboard.view",
    children: [
      {
        label: "General Settings",
        path: "/hr/settings",
        icon: "ph-gear",
        permission: "hrm.dashboard.view",
      },
      {
        label: "Settings",
        icon: "ph-sliders-horizontal",
        permission: "hrm.dashboard.view",
        children: [
          { label: "Settings Quick Hub", path: "/hr/settings?tab=overview", permission: "hrm.dashboard.view" },
          { label: "Workspace Branding", path: "/hr/settings?tab=workspace-branding", permission: "hrm.dashboard.view" },
          { label: "Company Profile", path: "/hr/settings?tab=company-profile", permission: "hrm.dashboard.view" },
          { label: "Custom Domain", path: "/settings/custom-domain", permission: "hrm.dashboard.view" },
          { label: "Dynamic Custom Fields", path: "/custom-fields", permission: "hrm.dashboard.view" },
          { label: "Users & Roles", path: "/users", permission: "hrm.dashboard.view" },
          { label: "Email Accounts", path: "/settings/email-accounts", permission: "hrm.dashboard.view" },
          { label: "Subscription & Billing", path: "/subscription", permission: "hrm.dashboard.view" },
        ],
      },
    ],
  },

  // ─── 09. Additional HR Tools (Secondary Pages) ───────────────────────────
  {
    label: "Additional HR Tools",
    icon: "ph-dots-three-circle",
    permission: "hrm.dashboard.view",
    children: [
      { label: "Manager Changes", path: "/hr/organization/manager-changes", permission: "hrm.employees.view" },
      { label: "Certificate Branding", path: "/hr/organization/certificate-branding", permission: "hrm.employees.view" },
      { label: "Certificate Templates", path: "/hr/organization/certificate-templates", permission: "hrm.employees.view" },
      { label: "Suggestion Box", path: "/hr/organization/suggestions", permission: "hrm.dashboard.view" },
      { label: "Daily Reports", path: "/hr/attendance/daily-reports", permission: "hrm.attendance.view" },
      { label: "Shift Swaps", path: "/hr/attendance/shift-swaps", permission: "hrm.attendance.view" },
      { label: "Work From Home", path: "/hr/attendance/wfh", permission: "hrm.attendance.view" },
      { label: "Overtime", path: "/hr/attendance/overtime", permission: "hrm.attendance.view" },
      { label: "Live Attendance", path: "/hr/attendance/live", permission: "hrm.attendance.view" },
      { label: "Device Sync", path: "/hr/attendance/devices", permission: "hrm.attendance.view" },
      { label: "Leave Encashment & Comp-Off", path: "/hr/leave/encashment-compoff", permission: "hrm.leave.view" },
      { label: "Pipeline", path: "/hr/recruitment/pipeline", permission: "hrm.recruitment.view" },
      { label: "Campus Hiring", path: "/hr/recruitment/campus", permission: "hrm.recruitment.view" },
      { label: "Employee Referrals", path: "/hr/recruitment/referrals", permission: "hrm.recruitment.view" },
      { label: "Notice Period", path: "/hr/lifecycle/notice-period", permission: "hrm.employees.view" },
      { label: "Probation", path: "/hr/lifecycle/probation", permission: "hrm.employees.view" },
      { label: "Exit Management", path: "/hr/lifecycle/exits", permission: "hrm.employees.view" },
      { label: "Performance PIP", path: "/hr/performance/pip", permission: "hrm.performance.view" },
      { label: "Certifications", path: "/hr/training/certifications", permission: "hrm.training.view" },
      { label: "Training Catalog", path: "/hr/training/trainings", permission: "hrm.training.view" },
      { label: "Command Hub", path: "/hr/payroll/command-hub", permission: "hrm.payroll.view" },
      { label: "Salary Structures", path: "/hr/payroll/salaries", permission: "hrm.payroll.view" },
      { label: "Maintenance & Requests", path: "/hr/assets/requests-maintenance", permission: "assets.dashboard.view" },
      { label: "Compliance & Expiry", path: "/hr/documents/compliance", permission: "hrm.dashboard.view" },
      { label: "Letters & Requests", path: "/hr/documents/letters", permission: "hrm.dashboard.view" },
      { label: "Mailbox", path: "/apps/email", permission: "hrm.dashboard.view" },
      { label: "Email Accounts", path: "/settings/email-accounts", permission: "hrm.dashboard.view" },
      { label: "My Profile", path: "/hr/profile", permission: "hrm.dashboard.view" },
      { label: "HR Settings", path: "/hr/settings", permission: "hrm.dashboard.view" },
    ],
  },
];

/**
 * Route Alias Reconciliation Map
 * Resolves documented aliases to actual TanStack router paths
 */
export const HR_ROUTE_ALIASES: Record<string, string> = {
  "/hr/recruitment/locations": "/hr/recruitment/job-locations",
  "/hr/recruitment/rounds": "/hr/recruitment/interview-rounds",
  "/hr/assets/depreciations": "/hr/assets/depreciation",
  "/hr/documents/employee": "/hr/documents/contracts",
  "/hr/documents/requests": "/hr/documents/letters",
};

/**
 * Normalizes any requested path against the reconciliation alias dictionary
 */
export function resolveReconciledHRPath(path: string): string {
  return HR_ROUTE_ALIASES[path] || path;
}

/**
 * Filters the HR sidebar based on session roles, permissions, and tenant add-on entitlements
 */
export function filterHRSidebar(
  items: HRMenuItem[],
  context: {
    isWorkspaceAdmin?: boolean;
    isSuperAdmin?: boolean;
    isHrAdmin?: boolean;
    permissions?: string[];
    activeAddonSlugs?: string[];
    isAddonActive?: (slug: string) => boolean;
  }
): HRMenuItem[] {
  const {
    isWorkspaceAdmin = false,
    isSuperAdmin = false,
    isHrAdmin = false,
    permissions = [],
    activeAddonSlugs = [],
    isAddonActive,
  } = context;

  // Preserve full items if Super Admin or Workspace Admin and no add-on filtering requested
  if ((isSuperAdmin || isWorkspaceAdmin) && !isAddonActive && activeAddonSlugs.length === 0) {
    return items;
  }

  function isItemAllowed(item: HRMenuItem): boolean {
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
      if (isSuperAdmin || isWorkspaceAdmin) {
        return true;
      }
      if (isHrAdmin) {
        const hrPrefixes = ["hrm", "employee", "attendance", "leave", "payroll", "recruitment", "assets", "analytics"];
        if (hrPrefixes.some((p) => item.permission!.startsWith(p) || item.permission!.includes(p))) {
          return true;
        }
      }
      if (
        permissions.includes(item.permission) ||
        permissions.includes("*") ||
        permissions.includes("hrm.*") ||
        permissions.includes("admin") ||
        (item.permission.startsWith("hrm.") && (permissions.includes("hrm.manage") || permissions.includes("hrm"))) ||
        (item.permission.startsWith("analytics.") && permissions.includes("analytics.manage")) ||
        (item.permission.startsWith("assets.") && permissions.includes("assets.manage"))
      ) {
        return true;
      }
      return false;
    }

    return true;
  }

  function processGroup(item: HRMenuItem): HRMenuItem | null {
    if (!isItemAllowed(item)) return null;

    if (item.children && item.children.length > 0) {
      const allowedChildren = item.children
        .map(processGroup)
        .filter((child): child is HRMenuItem => child !== null);

      if (allowedChildren.length === 0 && !item.path) {
        return null;
      }
      return { ...item, children: allowedChildren };
    }

    return item;
  }

  return items
    .map(processGroup)
    .filter((item): item is HRMenuItem => item !== null);
}
