/**
 * MASTERHRMS — Authoritative HR & Tenant-HRM Sidebar Navigation Manifest
 *
 * Canonical domain ordering shared across BOTH the HR Panel and the Tenant Admin Panel:
 * 1. Overview
 * 2. Workforce Management (Employees, Organization Structure, Attendance, Leave Management)
 * 3. Talent & Growth (Recruitment, Employee Lifecycle, Performance & OKRs, Training & LMS, Engagement)
 * 4. Finance & Assets (Payroll Management, Benefits & Compliance, Assets Management)
 * 5. Communication & Documents (Meetings & Video, Documents & Contracts, Media & Files)
 * 6. Reports, Analytics & AI
 * 7. HR & System Settings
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
import { HR_TODO_NAV_GROUP } from "./todo-navigation";
import { HR_CHAT_NAV_GROUP } from "./chat-navigation";

export const hrSidebar: HRMenuItem[] = [
  // ─── 01. Overview ──────────────────────────────────────────────────────────
  {
    label: "Overview",
    icon: "ph-squares-four",
    children: [
      { label: "HR Dashboard", path: "/hr/dashboard", icon: "ph-squares-four", permission: "hrm.dashboard.view" },
      { label: "Approvals Center", path: "/hr/approvals", icon: "ph-check-circle", permission: "hrm.approvals.view" },
      { label: "Calendar", path: "/hr/calendar", icon: "ph-calendar-blank", permission: "hrm.events.view", tenantSkip: true },
      { ...(HR_TODO_NAV_GROUP as unknown as HRMenuItem), tenantSkip: true },
      { ...(HR_CHAT_NAV_GROUP as unknown as HRMenuItem), tenantSkip: true },
      { label: "Notifications", path: "/hr/notifications", icon: "ph-bell-ringing", permission: "hrm.dashboard.view", tenantSkip: true },
      { label: "Profile Change Requests", path: "/hr/requests/profile-changes", icon: "ph-user-switch", permission: "hrm.employees.edit" },
    ],
  },

  // ─── 02. Project & Team Delivery ───────────────────────────────────────────
  {
    label: "Project & Team Delivery",
    icon: "ph-kanban",
    coreModule: "projects",
    tenantSkip: true,
    children: [
      { label: "Projects Workspace", path: "/projects", icon: "ph-kanban", coreModule: "projects" },
      { label: "Team Workload", path: "/projects/workload", icon: "ph-users-three", coreModule: "projects" },
      { label: "Milestones", path: "/milestones", icon: "ph-flag", coreModule: "projects" },
      { label: "Project Timesheets", path: "/timesheets", icon: "ph-clock-countdown", coreModule: "projects" },
      { label: "Project Report", path: "/project-report", icon: "ph-chart-bar", coreModule: "projects" },
    ],
  },

  // ─── 03. Workforce Management ──────────────────────────────────────────────
  {
    label: "Workforce Management",
    icon: "ph-users-three",
    children: [
      {
        label: "Employees",
        icon: "ph-users",
        permission: "hrm.employees.view",
        children: [
          { label: "Employee Directory", path: "/hr/employees", permission: "hrm.employees.view" },
          { label: "Add Employee", path: "/hr/employees/new", permission: "hrm.employees.create" },
          { label: "Import Employees", path: "/hr/employees/import", permission: "hrm.employees.create" },
          { label: "Workforce Planning", path: "/hr/workforce-planning", permission: "hrm.workforce-planning.view", addonSlug: "workforce-planning" },
        ],
      },
      {
        label: "Organization Structure",
        icon: "ph-buildings",
        permission: "hrm.departments.view",
        children: [
          { label: "Organization Structure", path: "/hr/organization", permission: "hrm.departments.view" },
          { label: "Branches", path: "/hr/organization/branches", permission: "hrm.branches.view" },
          { label: "Departments", path: "/hr/organization/departments", permission: "hrm.departments.view" },
          { label: "Designations", path: "/hr/organization/designations", permission: "hrm.designations.view" },
          { label: "Manager Changes", path: "/hr/organization/manager-changes", permission: "hrm.employees.edit" },
          { label: "Holidays", path: "/hr/organization/holidays", permission: "hrm.holidays.view" },
          { label: "Announcements", path: "/hr/organization/announcements", permission: "hrm.announcements.view" },
          { label: "Employee Suggestions", path: "/hr/organization/suggestions", permission: "hrm.suggestions.view" },
          { label: "Document Types", path: "/hr/organization/document-types", permission: "hrm.employee-document-types.view" },
          { label: "Award Types", path: "/hr/organization/award-types", permission: "hrm.award-types.view" },
          { label: "Certificate Templates", path: "/hr/organization/certificate-templates", permission: "hrm.hrm-documents.view" },
          { label: "Certificate Branding", path: "/hr/organization/certificate-branding", permission: "hrm.hrm-documents.manage" },
          { label: "Career Page SEO", path: "/hr/organization/career-page-seo", permission: "hrm.recruitment.manage" },
        ],
      },
      {
        label: "Attendance",
        icon: "ph-clock",
        permission: "hrm.attendance.view",
        children: [
          { label: "Attendance Hub", path: "/hr/attendance", permission: "hrm.attendance.view" },
          { label: "Monthly Matrix & Web Check-in", path: "/hr/attendance/matrix", permission: "hrm.attendance.view" },
          { label: "Attendance Records", path: "/hr/attendance/records", permission: "hrm.attendance.view" },
          { label: "Live Attendance", path: "/hr/attendance/live", permission: "hrm.attendance.view" },
          { label: "Daily Reports", path: "/hr/attendance/daily-reports", permission: "hrm.attendance.view" },
          { label: "Verification Masters (Geo/IP/QR/Site)", path: "/hr/attendance/verification", permission: "hrm.attendance.manage" },
          { label: "Smart Attendance & Selfie", path: "/hr/attendance/smart", permission: "hrm.attendance.view", addonSlug: "smart-attendance" },
          { label: "Shop-Floor Kiosk Mode", path: "/hr/attendance/kiosk", permission: "hrm.attendance.manage", addonSlug: "smart-attendance" },
          { label: "Timesheets", path: "/hr/attendance/timesheets", permission: "hrm.timesheets.view" },
          { label: "Attendance Regularizations", path: "/hr/attendance/regularizations", permission: "hrm.attendance-regularizations.view" },
          { label: "Overtime Requests", path: "/hr/attendance/overtime", permission: "hrm.overtimes.view" },
          { label: "Work From Home (WFH)", path: "/hr/attendance/wfh", permission: "hrm.attendance.view" },
          { label: "Shifts", path: "/hr/attendance/shifts", permission: "hrm.shifts.view" },
          { label: "Shift Swap Requests", path: "/hr/attendance/shift-swaps", permission: "hrm.shift-swaps.view" },
          { label: "Attendance Policies", path: "/hr/attendance/policies", permission: "hrm.attendance-policies.view" },
          { label: "Biometric Devices", path: "/hr/attendance/devices", permission: "hrm.biometric.view" },
        ],
      },
      {
        label: "Leave Management",
        icon: "ph-calendar-check",
        permission: "hrm.leave.view",
        children: [
          { label: "Leave Hub", path: "/hr/leave", permission: "hrm.leave.view" },
          { label: "Leave Applications", path: "/hr/leave/applications", permission: "hrm.leave-applications.view" },
          { label: "Leave Balances", path: "/hr/leave/balances", permission: "hrm.leave-balance.view" },
          { label: "Leave Types", path: "/hr/leave/types", permission: "hrm.leave-types.view" },
          { label: "Leave Policies", path: "/hr/leave/policies", permission: "hrm.leave-policies.view" },
          { label: "Encashment & Comp-Off", path: "/hr/leave/encashment-compoff", permission: "hrm.leave-applications.manage_status" },
        ],
      },
      {
        label: "Field Operations",
        icon: "ph-map-pin-line",
        permission: "hrm.attendance.view",
        children: [
          { label: "Field Monitoring & SOS", path: "/hr/field/monitoring", permission: "hrm.attendance.view" },
          { label: "Field Tasks, Routes & Targets", path: "/hr/field/sales-ops", permission: "hrm.attendance.view" },
        ],
      },
    ],
  },

  // ─── 03. Talent & Growth ───────────────────────────────────────────────────
  {
    label: "Talent & Growth",
    icon: "ph-trend-up",
    children: [
      {
        label: "Recruitment (ATS)",
        icon: "ph-briefcase",
        permission: "hrm.recruitment.view",
        children: [
          { label: "Recruitment Overview", path: "/hr/recruitment", permission: "hrm.recruitment.view" },
          { label: "Job Postings", path: "/hr/recruitment/job-postings", permission: "hrm.recruitment.view" },
          { label: "Hiring Pipeline", path: "/hr/recruitment/pipeline", permission: "hrm.recruitment.view" },
          { label: "Candidates", path: "/hr/recruitment/candidates", permission: "hrm.recruitment.view" },
          { label: "Interviews", path: "/hr/recruitment/interviews", permission: "hrm.recruitment.view" },
          { label: "Assessments", path: "/hr/recruitment/assessments", permission: "hrm.recruitment.view" },
          { label: "Offer Letters", path: "/hr/recruitment/offers", permission: "hrm.recruitment.approve" },
          { label: "Offer Templates", path: "/hr/recruitment/offer-templates", permission: "hrm.recruitment.manage" },
          { label: "Onboarding", path: "/hr/recruitment/onboarding", permission: "hrm.onboarding.view" },
          { label: "Candidate Onboarding", path: "/hr/recruitment/candidate-onboarding", permission: "hrm.onboarding.view" },
          { label: "Pre-boarding & KYC", path: "/hr/recruitment/preboarding", permission: "hrm.onboarding.view", addonSlug: "preboarding-bgv" },
          { label: "Onboarding Checklists", path: "/hr/recruitment/onboarding-checklists", permission: "hrm.onboarding.manage" },
          { label: "Onboarding Check Items", path: "/hr/recruitment/check-items", permission: "hrm.onboarding.manage" },
          { label: "Employee Referrals", path: "/hr/recruitment/referrals", permission: "hrm.recruitment.view" },
          { label: "Sourcing Campaigns", path: "/sourcing-campaigns", permission: "hrm.recruitment.view" },
          { label: "Campus Hiring", path: "/hr/recruitment/campus", permission: "hrm.recruitment.view" },
          { label: "Job Categories", path: "/hr/recruitment/job-categories", permission: "hrm.recruitment.manage" },
          { label: "Job Types", path: "/hr/recruitment/job-types", permission: "hrm.recruitment.manage" },
          { label: "Job Locations", path: "/hr/recruitment/job-locations", permission: "hrm.recruitment.manage" },
          { label: "Candidate Sources", path: "/hr/recruitment/candidate-sources", permission: "hrm.recruitment.manage" },
          { label: "Interview Types", path: "/hr/recruitment/interview-types", permission: "hrm.recruitment.manage" },
          { label: "Interview Rounds", path: "/hr/recruitment/interview-rounds", permission: "hrm.recruitment.manage" },
          { label: "Career Site", path: "/hr/recruitment/career-site", permission: "hrm.recruitment.manage" },
        ],
      },
      {
        label: "Employee Lifecycle",
        icon: "ph-git-branch",
        permission: "hrm.employees.view",
        children: [
          { label: "Lifecycle Hub", path: "/hr/lifecycle", permission: "hrm.employees.view" },
          { label: "Probation Tracking", path: "/hr/lifecycle/probation", permission: "hrm.employees.view" },
          { label: "Promotions", path: "/hr/lifecycle/promotions", permission: "hrm.promotions.view" },
          { label: "Transfers", path: "/hr/lifecycle/transfers", permission: "hrm.employee-transfers.view" },
          { label: "Business Trips", path: "/hr/lifecycle/trips", permission: "hrm.trips.view" },
          { label: "Warnings", path: "/hr/lifecycle/warnings", permission: "hrm.warnings.view" },
          { label: "Disciplinary Appeals", path: "/hr/lifecycle/appeals", permission: "hrm.warnings.view" },
          { label: "Complaints", path: "/hr/lifecycle/complaints", permission: "hrm.complaints.view" },
          { label: "Resignations", path: "/hr/lifecycle/resignations", permission: "hrm.resignations.view" },
          { label: "Notice Period Tracker", path: "/hr/lifecycle/notice-period", permission: "hrm.resignations.view" },
          { label: "Terminations", path: "/hr/lifecycle/terminations", permission: "hrm.terminations.view" },
          { label: "Exits & Clearance", path: "/hr/lifecycle/exits", permission: "hrm.terminations.view" },
          { label: "Exit 2.0 & Alumni", path: "/hr/lifecycle/exit-intelligence", permission: "hrm.terminations.view", addonSlug: "exit-intelligence" },
        ],
      },
      {
        label: "Performance & OKRs",
        icon: "ph-chart-line-up",
        permission: "hrm.performance.view",
        children: [
          { label: "Performance Hub", path: "/hr/performance", permission: "hrm.performance.view" },
          { label: "OKRs & Goals", path: "/hr/performance/goals", permission: "hrm.performance.view" },
          { label: "Review Indicators", path: "/hr/performance/indicators", permission: "hrm.performance.manage" },
          { label: "Indicator Categories", path: "/hr/performance/indicator-categories", permission: "hrm.performance.manage" },
          { label: "Review Cycles", path: "/hr/performance/cycles", permission: "hrm.performance.manage" },
          { label: "Employee Reviews", path: "/hr/performance/reviews", permission: "hrm.performance.view" },
          { label: "Schedule Reviews", path: "/hr/performance/reviews/schedule", permission: "hrm.performance.manage" },
          { label: "Appraisal Cycles & 9-Box", path: "/hr/performance/appraisals", permission: "hrm.performance.view", addonSlug: "appraisal-cycles" },
          { label: "Continuous Feedback", path: "/hr/performance/feedback", permission: "hrm.performance.view", addonSlug: "appraisal-cycles" },
          { label: "Performance Improvement (PIP)", path: "/hr/performance/pip", permission: "hrm.performance.manage" },
          { label: "Succession & Skills Matrix", path: "/hr/talent/succession-skills", permission: "hrm.performance.view", addonSlug: "succession-skills" },
        ],
      },
      {
        label: "Training & LMS",
        icon: "ph-graduation-cap",
        permission: "hrm.training.view",
        children: [
          { label: "Training Overview", path: "/hr/training", permission: "hrm.training.view" },
          { label: "Training Dashboard", path: "/hr/training/employee-trainings/dashboard", permission: "hrm.training.view" },
          { label: "Training Programs", path: "/hr/training/programs", permission: "hrm.training.view" },
          { label: "Training Types", path: "/hr/training/types", permission: "hrm.training.manage" },
          { label: "Training Sessions", path: "/hr/training/sessions", permission: "hrm.training.view" },
          { label: "Employee Trainings", path: "/hr/training/employee-trainings", permission: "hrm.training.view" },
          { label: "Certifications", path: "/hr/training/certifications", permission: "hrm.training.view" },
        ],
      },
      {
        label: "Engagement & Awards",
        icon: "ph-trophy",
        permission: "hrm.awards.view",
        children: [
          { label: "Engagement, eNPS & Kudos", path: "/hr/engagement", permission: "hrm.engagement.view", addonSlug: "engagement-suite" },
          { label: "Awards Directory", path: "/hr/awards", permission: "hrm.awards.view" },
        ],
      },
    ],
  },

  // ─── 04. Finance & Assets ──────────────────────────────────────────────────
  {
    label: "Finance & Assets",
    icon: "ph-wallet",
    children: [
      {
        label: "Payroll Management",
        icon: "ph-money",
        permission: "hrm.payroll.view",
        children: [
          { label: "Payroll Home", path: "/hr/payroll/dashboard", icon: "ph-house", permission: "hrm.payroll.view" },
          { label: "Payroll Hub", path: "/hr/payroll", icon: "ph-squares-four", permission: "hrm.payroll.view" },
          { label: "Payroll Command Hub", path: "/hr/payroll/command-hub", icon: "ph-gauge", permission: "hrm.payroll.view" },
          { label: "Pay Calendar", path: "/hr/payroll/calendar", icon: "ph-calendar-dots", permission: "hrm.payroll.view" },
          { label: "Payroll Autopilot", path: "/hr/payroll/autopilot", icon: "ph-robot", permission: "hrm.payrolls.manage" },
          { label: "Variable Inputs", path: "/hr/payroll/variable-inputs", icon: "ph-sliders-horizontal", permission: "hrm.payrolls.view" },
          { label: "Payroll Runs", path: "/hr/payroll/runs", icon: "ph-play-circle", permission: "hrm.payrolls.view" },
          { label: "Off-Cycle Runs", path: "/hr/payroll/off-cycle", icon: "ph-gift", permission: "hrm.payrolls.manage" },
          { label: "What-If Simulator", path: "/hr/payroll/simulator", icon: "ph-flask", permission: "hrm.payrolls.view" },
          { label: "Payroll Approvals", path: "/hr/payroll/approvals", icon: "ph-stamp", permission: "hrm.payrolls.view" },
          { label: "Bulk Payments & Routing", path: "/hr/payroll/disbursements", icon: "ph-bank", permission: "hrm.payrolls.manage" },
          { label: "Contractor Payments", path: "/hr/payroll/contractors", icon: "ph-identification-badge", permission: "hrm.payrolls.manage" },
          { label: "Final Pay (F&F)", path: "/hr/payroll/final-pay", icon: "ph-sign-out", permission: "hrm.payrolls.manage" },
          { label: "Payslips", path: "/hr/payroll/payslips", icon: "ph-receipt", permission: "hrm.payslip.view" },
          { label: "Payslip Template", path: "/hr/payroll/payslips/template", icon: "ph-layout", permission: "hrm.payrolls.manage" },
          { label: "Payslip Delivery Insights", path: "/hr/payroll/payslips/insights", icon: "ph-paper-plane-tilt", permission: "hrm.payslip.view" },
          { label: "Employee Salaries", path: "/hr/payroll/employee-salaries", icon: "ph-users-three", permission: "hrm.set-salary.view" },
          { label: "Salary Structures", path: "/hr/payroll/structures", icon: "ph-stack", permission: "hrm.payrolls.manage" },
          { label: "Salary Components", path: "/hr/payroll/components", icon: "ph-puzzle-piece", permission: "hrm.allowances.view" },
          { label: "Shift Allowance Rules", path: "/hr/payroll/components/shift-rules", icon: "ph-moon-stars", permission: "hrm.payrolls.manage" },
          { label: "Compensation & Increments", path: "/hr/payroll/compensation", icon: "ph-trend-up", permission: "hrm.payrolls.manage", addonSlug: "compensation-planning" },
          { label: "Reimbursements & Loans", path: "/hr/payroll/reimbursements-loans", icon: "ph-hand-coins", permission: "hrm.loans.view" },
          { label: "Earned Wage Access (EWA)", path: "/hr/payroll/ewa", icon: "ph-lightning", permission: "hrm.payroll.view", addonSlug: "earned-wage-access" },
          { label: "Tax Declarations & TDS", path: "/hr/payroll/tax", icon: "ph-percent", permission: "hrm.payrolls.manage" },
          { label: "Year-End Tax True-Up", path: "/hr/payroll/tax/year-end", icon: "ph-calculator", permission: "hrm.payrolls.manage" },
          { label: "Statutory Programs", path: "/hr/payroll/statutory-programs", icon: "ph-shield-check", permission: "hrm.payroll.view" },
          { label: "Statutory Forms", path: "/hr/payroll/forms", icon: "ph-file-text", permission: "hrm.payroll.view" },
          { label: "Statutory Registers", path: "/hr/payroll/statutory-registers", icon: "ph-books", permission: "hrm.payroll.view" },
          { label: "Bank Accounts & Top-Up", path: "/hr/payroll/bank-accounts", icon: "ph-credit-card", permission: "hrm.payrolls.manage" },
          { label: "Cost Allocation", path: "/hr/payroll/cost-allocation", icon: "ph-chart-pie-slice", permission: "hrm.payroll.view" },
          { label: "Accounting & GL Sync", path: "/hr/payroll/accounting-sync", icon: "ph-arrows-left-right", permission: "hrm.payrolls.manage" },
          { label: "Payroll Billing", path: "/hr/payroll/billing", icon: "ph-invoice", permission: "hrm.payrolls.manage" },
          { label: "Payroll Setup", path: "/hr/payroll/setup", icon: "ph-wrench", permission: "hrm.payrolls.manage" },
          { label: "Payroll Settings", path: "/hr/payroll/settings", icon: "ph-gear", permission: "hrm.payrolls.manage" },
        ],
      },
      {
        label: "Benefits & Compliance",
        icon: "ph-shield-check",
        permission: "hrm.benefits.view",
        children: [
          { label: "Benefits, Insurance & ESOP", path: "/hr/benefits", permission: "hrm.benefits.view", addonSlug: "benefits-admin" },
          { label: "POSH & Statutory Calendar", path: "/hr/compliance/posh-calendar", permission: "hrm.compliance.view", addonSlug: "posh-compliance" },
          { label: "Contract Labour (CLRA)", path: "/hr/compliance/clra", permission: "hrm.compliance.view", addonSlug: "clra-management" },
          { label: "Plant Operations", path: "/hr/plant-operations", permission: "hrm.plant-operations.view", addonSlug: "plant-operations" },
        ],
      },
      {
        label: "Assets Management",
        icon: "ph-laptop",
        permission: "hrm.assets.view",
        children: [
          { label: "Assets Register", path: "/hr/assets", permission: "hrm.assets.view" },
          { label: "Asset Types", path: "/hr/assets/types", permission: "hrm.assets.manage" },
          { label: "Asset Depreciation", path: "/hr/assets/depreciation", permission: "hrm.assets.view" },
          { label: "Requests & Maintenance", path: "/hr/assets/requests-maintenance", permission: "hrm.assets.approve" },
        ],
      },
    ],
  },

  // ─── 05. Communication & Documents ─────────────────────────────────────────
  {
    label: "Communication & Documents",
    icon: "ph-chat-teardrop-text",
    children: [
      {
        label: "Meetings & Video",
        icon: "ph-video-camera",
        permission: "hrm.meetings.view",
        children: [
          { label: "Meetings", path: "/hr/meetings", permission: "hrm.meetings.view" },
          { label: "Action Items", path: "/hr/meetings/action-items", permission: "hrm.meetings.view" },
          { label: "Meeting Rooms", path: "/hr/meetings/rooms", permission: "hrm.meetings.manage" },
          { label: "Meeting Types", path: "/hr/meetings/types", permission: "hrm.meetings.manage" },
          { label: "Zoom Meetings", path: "/hr/zoom-meetings", permission: "hrm.meetings.view" },
        ],
      },
      {
        label: "Documents & Contracts",
        icon: "ph-file-text",
        permission: "hrm.hrm-documents.view",
        children: [
          { label: "HR Documents Vault", path: "/hr/documents", permission: "hrm.hrm-documents.view" },
          { label: "Document Categories", path: "/hr/documents/categories", permission: "hrm.hrm-documents.manage" },
          { label: "Document Compliance", path: "/hr/documents/compliance", permission: "hrm.hrm-documents.view" },
          { label: "Employee Contracts", path: "/hr/documents/contracts", permission: "hrm.contracts.view" },
          { label: "Contract Templates", path: "/hr/documents/contract-templates", permission: "hrm.contracts.manage" },
          { label: "HR Letters & Requests", path: "/hr/documents/letters", permission: "hrm.hrm-documents.view" },
          { label: "Document Templates", path: "/hr/documents/templates", permission: "hrm.hrm-documents.manage" },
          { label: "Acknowledgements", path: "/hr/documents/acknowledgements", permission: "hrm.acknowledgments.view" },
        ],
      },
      {
        label: "Files & HR Bot",
        icon: "ph-folders",
        permission: "hrm.hrm-documents.view",
        children: [
          { label: "File Manager", path: "/hr/files", permission: "hrm.hrm-documents.view" },
          { label: "WhatsApp HR Bot", path: "/hr/communications/whatsapp-bot", permission: "hrm.communications.view", addonSlug: "whatsapp-ess-bot" },
        ],
      },
    ],
  },

  // ─── 06. Reports, Analytics & AI ───────────────────────────────────────────
  {
    label: "Reports, Analytics & AI",
    icon: "ph-chart-bar",
    permission: "hrm.reports.view",
    children: [
      {
        label: "HR Reports",
        icon: "ph-file-chart",
        permission: "hrm.reports.view",
        children: [
          { label: "Headcount & Attrition Report", path: "/hr/reports/headcount", permission: "hrm.reports.view" },
          { label: "Attrition Analysis Report", path: "/hr/reports/attrition", permission: "hrm.reports.view" },
          { label: "Attendance Report", path: "/hr/reports/attendance", permission: "hrm.reports.view" },
          { label: "Leave Report", path: "/hr/reports/leave", permission: "hrm.reports.view" },
          { label: "Payroll Report", path: "/hr/reports/payroll", permission: "hrm.reports.view" },
          { label: "Performance Report", path: "/hr/reports/performance", permission: "hrm.reports.view" },
          { label: "Recruitment Report", path: "/hr/reports/recruitment", permission: "hrm.reports.view" },
          { label: "Training & LMS Report", path: "/hr/reports/training", permission: "hrm.reports.view" },
          { label: "Statutory Report", path: "/hr/reports/statutory", permission: "hrm.reports.view" },
          { label: "Custom Reports", path: "/hr/reports/custom", permission: "hrm.reports.view" },
        ],
      },
      { label: "People Analytics & AI Copilot", path: "/hr/analytics/people-ai", icon: "ph-sparkle", permission: "hrm.analytics.view", addonSlug: "people-analytics-ai" },
      { label: "AI Agent Governance & Undo", path: "/hr/ai-agents", icon: "ph-robot", permission: "hrm.analytics.view" },
    ],
  },

  // ─── 07. HR & System Settings ──────────────────────────────────────────────
  {
    label: "HR & System Settings",
    icon: "ph-gear",
    children: [
      { label: "HR Settings Hub", path: "/hr/settings", icon: "ph-sliders", permission: "hrm.hr-settings.view" },
      { label: "HR Policies", path: "/hr/settings/hr-policies", icon: "ph-scroll", permission: "hrm.company-policies.view" },
      { label: "Reminder Automation", path: "/hr/settings/reminders", icon: "ph-bell-simple", permission: "hrm.hr-settings.manage" },
      { label: "Enterprise Integrations Hub", path: "/hr/integrations/enterprise", icon: "ph-plugs-connected", permission: "hrm.hr-settings.manage", addonSlug: "enterprise-integrations" },
      { label: "My Profile", path: "/hr/profile", icon: "ph-user-circle", permission: "hrm.dashboard.view", tenantSkip: true },
    ],
  },
];

export const HR_ROUTE_ALIASES: Record<string, string> = {
  "/hr": "/hr/dashboard",
  "/hr/media": "/hr/files",
  "/hr/lifecycle/awards": "/hr/awards",
  "/hr/organization/structure": "/hr/organization",
  "/hr/organization/tree": "/hr/organization",
  "/hr/recruitment/career": "/hr/recruitment/career-site",
  "/hr/payroll/salaries": "/hr/payroll/employee-salaries",
  "/hr/leave/calendar": "/hr/calendar",
  "/hr/attendance/timesheet": "/hr/attendance/timesheets",
  "/hr/training/trainings": "/hr/training/employee-trainings",
  "/hr/documents/document-templates": "/hr/documents/templates",
  "/hr/assets/depreciations": "/hr/assets/depreciation",
  "/hr/documents/employee": "/hr/documents/contracts",
  "/hr/documents/requests": "/hr/documents/letters",
  "/hr/employees/exits": "/hr/lifecycle/terminations",
  "/hr/employees/onboarding": "/hr/recruitment/onboarding",
  "/hr/employees/transfers": "/hr/lifecycle/transfers",
  "/hr/recruitment/locations": "/hr/recruitment/job-locations",
  "/hr/recruitment/rounds": "/hr/recruitment/interview-rounds",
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
    activeAddonSlugs = [],
    isAddonActive,
    isCoreModuleActive,
    forTenantPanel = false,
  } = context;

  function hasMappedHrPermission(requiredPerm: string): boolean {
    if (isSuperAdmin || isWorkspaceAdmin) return true;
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
