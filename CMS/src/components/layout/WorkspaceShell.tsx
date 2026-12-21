'use client';
import { Link, useNavigate, useRouterState } from "@/src/lib/router-compat";
import { useEffect, useRef, useState } from "react";
import { DreamsSidebar } from "@/components/dreams-sidebar";
import { useSession, useCurrentProfile } from "@/lib/session";
import { RealtimeNotificationDrawer } from "@/components/realtime-notification-drawer";
import { RetailHeaderTools } from "@/components/layout/retail-header-tools";
import { ThemeToggle, applyWorkspaceTheme } from "@/components/theme-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { AICopilotWidget } from "@/components/ai-copilot-widget";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Loader2, Home, User, ShieldCheck, Settings, CreditCard, LogOut, Globe,
  Sparkles, Users, Clock, CalendarCheck, Wallet, Briefcase, GraduationCap, HelpCircle,
  Receipt, FileText, FolderLock, Layers, FileSpreadsheet, Workflow, BarChart3,
  ShoppingCart, Landmark, Kanban, MessageSquare, Package, Store, Compass,
  Fingerprint, ScanLine, HardDrive, Target, ArrowRightLeft, Truck, Building2, SlidersHorizontal,
  CalendarDays, Trophy, ShieldAlert, Timer, TrendingUp, UserCheck, UserX, PiggyBank, Percent, GitBranch, Coins, RefreshCw, Award, Gift, Phone, Repeat, Megaphone,
  Bell, History, Database, Code, Webhook, Lightbulb, Bot, Mail,
  CornerDownLeft, Zap, UploadCloud, Sun, Moon, Monitor, Maximize2, LayoutGrid
} from "lucide-react";
import { paydeskApi, type GlobalSearchResponse } from "@/lib/paydesk-api";
import { formatCurrency } from "@/components/payroll-ui";
import { api, clearToken, setToken, getAuthToken } from "@/lib/api";
import { extractRolesFromToken } from "@/lib/auth-navigation";
import {
  resolveTenantSubdomainOrigin,
  isTenantSubdomainReachable,
  isTenantWorkspaceHost,
  resolvePlatformRootOrigin,
} from "@/lib/platform-domain";
import { toast } from "sonner";
import { WorkspaceUnavailableView } from "@/components/workspace-unavailable-view";
import { useAppConfig } from "@/lib/useAppConfig";
import { useTenantBranding } from "@/lib/useTenantBranding";
import { AccessDenied } from "@/components/access-denied";
import { isSuperAdminUser, isSharedRoute, isPlatformOnlyRoute, isWorkspaceAdminUser, isHrAdminUser, isModuleAllowed, hasPermission, hasMappedManagementAccess } from "@/lib/permissions";
import {
  CUSTOMER_ALLOWED_PREFIXES,
  VENDOR_ALLOWED_PREFIXES,
  CUSTOMER_SEARCH_ENTRIES,
  VENDOR_SEARCH_ENTRIES,
} from "@/nav/partner-sidebars";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SuspendedAccountView } from "@/components/subscription/suspended-account-view";
import { ExpiredSubscriptionView } from "@/components/subscription/expired-subscription-view";
import { SubscriptionWarningPopup } from "@/components/subscription/subscription-warning-popup";
import { SubscriptionFooterBar } from "@/components/subscription/subscription-footer-bar";
import { ProductNotSubscribed } from "@/components/product-not-subscribed";
import { AddonNotInstalled } from "@/components/addon-not-installed";
import { CoreModuleLockedView } from "@/components/core-module-guard";
import { type ResolvedCoreModuleState } from "@/lib/core-modules";
import { useNavigationResolver, resolveRouteAddonRequirement } from "@/lib/navigation-resolver";
import { CommonAppRouteGuard } from "@/components/navigation/common-apps-navigation";
import { PlatformBroadcastBanner } from "@/components/layout/PlatformBroadcastBanner";
import { CommonFlowHost } from "@/common-flows/CommonFlowHost";
import { useWorkspaceProfileMode, type WorkspaceProfileMode } from "@/lib/profile-mode";

const CRM_ROUTE_PREFIXES = [
  "/crm",
  "/crm-dashboard",
  "/deals-dashboard",
  "/leads-dashboard",
  "/contacts",
  "/companies",
  "/proposals",
  "/pipeline",
  "/campaigns",
];

const POS_ROUTE_PREFIXES = [
  "/pos",
  "/pos-dashboard",
  "/inventory-dashboard",
  "/products",
  "/purchases",
  "/transfers",
  "/adjustments",
  "/suppliers",
  "/store",
  "/returns",
];

const FINANCE_ROUTE_PREFIXES = [
  "/accounting",
  "/finance-dashboard",
  "/invoices",
  "/recurring-invoices",
  "/budgets",
  "/taxes",
  "/currencies",
];

const HRMS_ADMIN_ROUTE_PREFIXES = [
  "/hr",
  "/hrm-dashboard",
  "/payroll-dashboard",
  "/recruitment-dashboard",
  "/learning-analytics",
  "/asset-dashboard",
  "/it-admin-dashboard",
  "/biometric",
  "/biometric-sync",
];

const PROJECTS_ROUTE_PREFIXES = [
  "/projects",
  "/projects/portfolio",
  "/projects/workload",
  "/projects/capacity",
  "/projects/templates",
  "/addons/projects",
  "/me/projects",
  "/customer/projects",
  "/tasks",
  "/task-board",
  "/project",
  "/project-dashboard",
  "/project-report",
  "/timesheets",
  "/milestones",
  "/resource-allocation",
  "/project-analytics",
];

const SUPPORT_ROUTE_PREFIXES = [
  "/support-dashboard",
  "/help-desk-dashboard",
  "/tickets",
  "/knowledge-base",
  "/sla-management",
  "/support",
  "/helpdesk",
  "/me/support",
];

function isPathMatchingPrefixes(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

const EMPLOYEE_SELF_SERVICE_SEARCH_ITEMS = [
  { title: "My Dashboard", url: "/me/dashboard", group: "Overview", icon: Home },
  { title: "My Calendar", url: "/me/calendar", group: "Overview", icon: CalendarDays },
  { title: "My Todo List", url: "/me/todo", group: "Overview", icon: Kanban },
  { title: "My Task Timeline", url: "/me/todo/gantt", group: "Overview", icon: BarChart3 },
  { title: "My Projects", url: "/me/projects", group: "Overview", icon: Kanban },
  { title: "My Project Tasks", url: "/me/projects?tab=tasks", group: "Overview", icon: Kanban },
  { title: "My Notes", url: "/me/notes", group: "Overview", icon: FileText },
  { title: "Mail Inbox", url: "/email", group: "Overview", icon: Mail },
  { title: "Email Accounts", url: "/settings/email-accounts", group: "My Files & Account", icon: Settings },
  { title: "Team Chat", url: "/me/chat", group: "Overview", icon: MessageSquare },
  { title: "My Reminders", url: "/me/notifications/reminders", group: "Overview", icon: Bell },
  { title: "My Notifications", url: "/me/notifications", group: "Overview", icon: Bell },
  { title: "My Feedback & Suggestions", url: "/me/feedback", group: "Overview", icon: MessageSquare },
  { title: "My Profile Requests", url: "/me/profile/change-requests", group: "Overview", icon: UserCheck },
  { title: "Colleague Directory", url: "/me/employees", group: "My Work & Time", icon: Users },
  { title: "Organization Chart", url: "/me/organization/structure", group: "My Work & Time", icon: Building2 },
  { title: "Company Holidays", url: "/me/organization/holidays", group: "My Work & Time", icon: CalendarDays },
  { title: "Company Announcements", url: "/me/organization/announcements", group: "My Work & Time", icon: Megaphone },
  { title: "My Selfie & Field Punch", url: "/me/attendance/smart", group: "My Work & Time", icon: Fingerprint },
  { title: "My Attendance", url: "/me/attendance/records", group: "My Work & Time", icon: Clock },
  { title: "My Daily Report", url: "/me/attendance/daily-report", group: "My Work & Time", icon: FileText },
  { title: "My Timesheet", url: "/me/attendance/timesheet", group: "My Work & Time", icon: Clock },
  { title: "My Regularizations", url: "/me/attendance/regularizations", group: "My Work & Time", icon: Clock },
  { title: "My WFH Requests", url: "/me/attendance/wfh", group: "My Work & Time", icon: Home },
  { title: "My Shift", url: "/me/attendance/shifts", group: "My Work & Time", icon: Layers },
  { title: "My Shift Swaps", url: "/me/attendance/shift-swaps", group: "My Work & Time", icon: ArrowRightLeft },
  { title: "Attendance Policy", url: "/me/attendance/policies", group: "My Work & Time", icon: FileText },
  { title: "My Leave", url: "/me/leave/applications", group: "My Work & Time", icon: CalendarCheck },
  { title: "My Leave Balance", url: "/me/leave/balance", group: "My Work & Time", icon: CalendarCheck },
  { title: "Team Leave Calendar", url: "/me/leave/team-calendar", group: "My Work & Time", icon: CalendarDays },
  { title: "My Comp-Off & Encashment", url: "/me/leave/encashment-compoff", group: "My Work & Time", icon: Coins },
  { title: "Leave Policy", url: "/me/leave/policies", group: "My Work & Time", icon: ShieldCheck },
  { title: "Internal Job Openings", url: "/me/recruitment/job-postings", group: "My Career & Growth", icon: Briefcase },
  { title: "My Interviews", url: "/me/recruitment/interviews", group: "My Career & Growth", icon: MessageSquare },
  { title: "My Onboarding", url: "/me/recruitment/onboarding", group: "My Career & Growth", icon: UserCheck },
  { title: "My Assessments", url: "/me/recruitment/assessments", group: "My Career & Growth", icon: FileSpreadsheet },
  { title: "My Career & Referrals", url: "/me/recruitment/career", group: "My Career & Growth", icon: Sparkles },
  { title: "My Awards", url: "/me/awards", group: "My Career & Growth", icon: Trophy },
  { title: "My Promotions", url: "/me/lifecycle/promotions", group: "My Career & Growth", icon: TrendingUp },
  { title: "My Transfers", url: "/me/lifecycle/transfers", group: "My Career & Growth", icon: ArrowRightLeft },
  { title: "My Warnings & Notices", url: "/me/lifecycle/warnings", group: "My Career & Growth", icon: ShieldAlert },
  { title: "My Resignation", url: "/me/lifecycle/resignation", group: "My Career & Growth", icon: LogOut },
  { title: "My Business Trips", url: "/me/lifecycle/trips", group: "My Career & Growth", icon: Globe },
  { title: "My Grievances & Complaints", url: "/me/lifecycle/complaints", group: "My Career & Growth", icon: MessageSquare },
  { title: "My Appraisals & 360°", url: "/me/performance/appraisals", group: "My Career & Growth", icon: Award },
  { title: "My Performance Reviews", url: "/me/performance/reviews", group: "My Career & Growth", icon: Target },
  { title: "My Goals & OKRs", url: "/me/performance/goals", group: "My Career & Growth", icon: Target },
  { title: "My Trainings", url: "/me/training/trainings", group: "My Career & Growth", icon: GraduationCap },
  { title: "My Training Sessions", url: "/me/training/sessions", group: "My Career & Growth", icon: GraduationCap },
  { title: "Training Catalog", url: "/me/training/programs", group: "My Career & Growth", icon: GraduationCap },
  { title: "My Certifications", url: "/me/training/certifications", group: "My Career & Growth", icon: Award },
  { title: "My Payslips", url: "/me/payroll/payslips", group: "My Pay & Assets", icon: Receipt },
  { title: "My Salary Structure", url: "/me/payroll/salary", group: "My Pay & Assets", icon: Wallet },
  { title: "My Salary Revisions", url: "/me/payroll/revisions", group: "My Pay & Assets", icon: TrendingUp },
  { title: "My Claims & Loans", url: "/me/payroll/reimbursements-loans", group: "My Pay & Assets", icon: Wallet },
  { title: "My Tax Declarations", url: "/me/payroll/tax", group: "My Pay & Assets", icon: Percent },
  { title: "My Form 16 & Statutory", url: "/me/payroll/statutory-forms", group: "My Pay & Assets", icon: FileText },
  { title: "My Assigned Assets", url: "/me/assets", group: "My Pay & Assets", icon: HardDrive },
  { title: "My Asset Requests", url: "/me/assets/requests", group: "My Pay & Assets", icon: Package },
  { title: "My Meetings", url: "/me/meetings", group: "My Communication & Docs", icon: CalendarDays },
  { title: "My Action Items", url: "/me/meetings/action-items", group: "My Communication & Docs", icon: Kanban },
  { title: "My Video Meetings", url: "/me/zoom-meetings", group: "My Communication & Docs", icon: Phone },
  { title: "My Documents Vault", url: "/me/documents", group: "My Communication & Docs", icon: FolderLock },
  { title: "My Letter Requests", url: "/me/documents/requests", group: "My Communication & Docs", icon: FileText },
  { title: "My Contracts", url: "/me/documents/contracts", group: "My Communication & Docs", icon: FileText },
  { title: "My Policy Acknowledgements", url: "/me/documents/acknowledgements", group: "My Communication & Docs", icon: ShieldCheck },
  { title: "My Support Tickets", url: "/me/helpdesk", group: "My Communication & Docs", icon: HelpCircle },
  { title: "WhatsApp HR Assistant", url: "/me/whatsapp-assistant", group: "My Communication & Docs", icon: MessageSquare },
  { title: "Social Wall & Kudos", url: "/me/engagement", group: "My Career & Growth", icon: Sparkles },
  { title: "My Benefits & ESOPs", url: "/me/benefits", group: "My Pay & Assets", icon: ShieldCheck },
  { title: "Safe Workplace (POSH)", url: "/me/posh", group: "My Communication & Docs", icon: ShieldAlert },
  { title: "My Skills & Career", url: "/me/career-skills", group: "My Career & Growth", icon: Award },
  { title: "My Earned Wage Access", url: "/me/payroll/ewa", group: "My Pay & Assets", icon: Wallet },
  { title: "My Files", url: "/me/files", group: "My Files & Account", icon: FolderLock },
  { title: "My Profile & Account", url: "/me/account", group: "My Files & Account", icon: User },
  { title: "My Profile, Password & 2FA", url: "/profile", group: "Account", icon: User },
  { title: "My Preferences", url: "/me/settings", group: "My Files & Account", icon: Settings },
];

const ALL_SEARCH_ITEMS = [
  { title: "HRM Dashboard", url: "/hrm-dashboard", group: "ERP Core", icon: Home },
  { title: "Deals Dashboard", url: "/deals-dashboard", group: "ERP Core", icon: Compass },
  { title: "Leads Dashboard", url: "/leads-dashboard", group: "ERP Core", icon: Users },
  { title: "Payroll Dashboard", url: "/hr/payroll/dashboard", group: "ERP Core", icon: Wallet },
  { title: "Recruitment Dashboard", url: "/hr/recruitment/dashboard", group: "ERP Core", icon: Briefcase },
  { title: "Help Desk Dashboard", url: "/help-desk-dashboard", group: "ERP Core", icon: HelpCircle },
  { title: "Asset Dashboard", url: "/asset-dashboard", group: "ERP Core", icon: HardDrive },
  { title: "IT Admin Dashboard", url: "/it-admin-dashboard", group: "ERP Core", icon: SlidersHorizontal },
  { title: "Learning Analytics", url: "/learning-analytics", group: "ERP Core", icon: GraduationCap },
  { title: "AI Attendance Insights", url: "/ai-attendance-insights", group: "AI Center", icon: Sparkles },
  { title: "AI Payroll Forecast", url: "/ai-payroll-forecast", group: "AI Center", icon: Sparkles },
  { title: "AI Hiring Forecast", url: "/ai-hiring-forecast", group: "AI Center", icon: Sparkles },
  { title: "AI Team Performance Insights", url: "/ai-team-performance-insights", group: "AI Center", icon: Sparkles },
  { title: "AI Settings & Configuration", url: "/ai-configuration", group: "AI Center", icon: Settings },
  { title: "POS Dashboard", url: "/pos-dashboard", group: "ERP Core", icon: ShoppingCart },
  { title: "Inventory Dashboard", url: "/inventory-dashboard", group: "ERP Core", icon: Package },
  { title: "Sales CRM Dashboard", url: "/crm-dashboard", group: "ERP Core", icon: Compass },
  { title: "Finance Dashboard", url: "/finance-dashboard", group: "ERP Core", icon: Landmark },
  { title: "Project Dashboard", url: "/project-dashboard", group: "ERP Core", icon: Kanban },
  { title: "Analytics Overview", url: "/analytics", group: "ERP Core", icon: BarChart3 },
  { title: "Point of Sale (POS Terminal)", url: "/pos", group: "ERP Core", icon: ShoppingCart },
  { title: "Online Storefront Catalog", url: "/store", group: "ERP Core", icon: Store },
  { title: "Client Invoice Portal (B2B)", url: "/invoices", group: "Sales & Finance", icon: Receipt },
  { title: "WooCommerce Sync", url: "/integrations", group: "E-Commerce", icon: ShoppingCart },
  { title: "Shopify Sync", url: "/shopify", group: "E-Commerce", icon: Store },
  { title: "Products & Catalog", url: "/products", group: "ERP Core", icon: Package },
  { title: "Stock Transfers & In-Transit", url: "/transfers", group: "ERP Core", icon: ArrowRightLeft },
  { title: "Stock Adjustments & Audits", url: "/adjustments", group: "ERP Core", icon: SlidersHorizontal },
  { title: "Purchase Orders & Inward", url: "/purchases", group: "ERP Core", icon: Truck },
  { title: "Supplier Master Directory", url: "/suppliers", group: "ERP Core", icon: Building2 },
  { title: "Accounting & Ledgers", url: "/accounting", group: "Sales & Finance", icon: Landmark },
  { title: "Budgets & Financial Plans", url: "/budgets", group: "Sales & Finance", icon: PiggyBank },
  { title: "Tax Rates & GST Slabs", url: "/taxes", group: "Sales & Finance", icon: Percent },
  { title: "Currencies & FX Exchange", url: "/currencies", group: "Sales & Finance", icon: Coins },
  { title: "Clients Directory", url: "/clients", group: "Sales & Finance", icon: Users },
  { title: "CRM Companies & Accounts", url: "/companies", group: "Sales & Finance", icon: Building2 },
  { title: "Sales Pipelines", url: "/pipeline", group: "Sales & Finance", icon: GitBranch },
  { title: "Projects & Tasks", url: "/projects", group: "Platform", icon: Kanban },
  { title: "Sales CRM Pipeline", url: "/crm", group: "Sales & Finance", icon: Compass },
  { title: "Invoices & Billing", url: "/invoices", group: "Sales & Finance", icon: Receipt },
  { title: "Recurring Invoices", url: "/recurring-invoices", group: "Sales & Finance", icon: Repeat },
  { title: "Proposals & Quotes", url: "/proposals", group: "Sales & Finance", icon: FileText },
  { title: "Expense Claims", url: "/expenses", group: "Sales & Finance", icon: Wallet },
  { title: "Mail Inbox", url: "/email", group: "Collaboration", icon: Mail },
  { title: "Email Accounts", url: "/settings/email-accounts", group: "Collaboration", icon: Settings },
  { title: "Team Chat", url: "/hr/chat", group: "Collaboration", icon: MessageSquare },
  { title: "Call History", url: "/call-history", group: "Collaboration", icon: Phone },
  { title: "AI Document OCR", url: "/ai-ocr", group: "Collaboration", icon: ScanLine },
  { title: "AI Copywriter", url: "/ai-writer", group: "Collaboration", icon: Sparkles },
  { title: "HRM Hub & Overview", url: "/hr/dashboard", group: "HRM Suite", icon: Users },
  { title: "Workspace Settings", url: "/tenant/settings", group: "Platform", icon: Settings },
  { title: "HRM Setup (NOC, Experience & Joining Letters)", url: "/tenant/hrm-setup", group: "Platform", icon: FileText },
  { title: "Mail Templates", url: "/tenant/mail-templates", group: "Platform", icon: Mail },
  { title: "Roles & Permissions", url: "/tenant/roles", group: "Platform", icon: ShieldAlert },
  { title: "HR Administration Settings", url: "/hr/settings", group: "HRM Suite", icon: Settings },
  { title: "Company Calendar", url: "/hr/calendar", group: "HRM Suite", icon: CalendarDays },
  { title: "Personal Settings & Theme", url: "/me/settings", group: "Platform", icon: Settings },
  { title: "Employee Directory", url: "/hr/employees", group: "HRM Suite", icon: Users },
  { title: "Attendance & Clock", url: "/hr/attendance", group: "HRM Suite", icon: Clock },
  { title: "Employee Attendance Matrix", url: "/hr/attendance/records", group: "HRM Suite", icon: CalendarDays },
  { title: "Daily Attendance Report", url: "/hr/attendance/timesheets", group: "HRM Suite", icon: FileText },
  { title: "Leave Management", url: "/hr/leave/applications", group: "HRM Suite", icon: CalendarCheck },
  { title: "Shift Rostering", url: "/hr/attendance/shifts", group: "HRM Suite", icon: Layers },
  { title: "Shift Swap Requests", url: "/hr/attendance/shifts", group: "HRM Suite", icon: ArrowRightLeft },
  { title: "Overtime Requests", url: "/hr/attendance/records", group: "HRM Suite", icon: Timer },
  { title: "Work From Home (WFH)", url: "/hr/attendance/regularizations", group: "HRM Suite", icon: Home },
  { title: "Promotions & Transfers", url: "/hr/lifecycle/promotions", group: "HRM Suite", icon: TrendingUp },
  { title: "Probation Management", url: "/hr/employees", group: "HRM Suite", icon: UserCheck },
  { title: "Provident Fund Administration", url: "/hr/payroll/components", group: "HRM Suite", icon: Landmark },
  { title: "Personal Tasks Board", url: "/tasks", group: "Platform", icon: Kanban },
  { title: "Global Task Board", url: "/task-board", group: "Platform", icon: Kanban },
  { title: "Payroll Runs", url: "/hr/payroll/runs", group: "HRM Suite", icon: Wallet },
  { title: "Payroll Command Hub", url: "/hr/payroll/command-hub", group: "HRM Suite", icon: Wallet },
  { title: "Payroll Approvals", url: "/hr/payroll/approvals", group: "HRM Suite", icon: ShieldCheck },
  { title: "Bulk Disbursements", url: "/hr/payroll/disbursements", group: "HRM Suite", icon: Landmark },
  { title: "Variable Inputs", url: "/hr/payroll/variable-inputs", group: "HRM Suite", icon: UploadCloud },
  { title: "What-If Payroll Simulator", url: "/hr/payroll/simulator", group: "HRM Suite", icon: TrendingUp },
  { title: "Accounting GL Mapping", url: "/hr/payroll/accounting-sync", group: "Sales & Finance", icon: FileSpreadsheet },
  { title: "Payroll Payslips", url: "/hr/payroll/payslips", group: "HRM Suite", icon: Receipt },
  { title: "Salary Structures", url: "/hr/payroll/structures", group: "HRM Suite", icon: Layers },
  { title: "Company Setup & Readiness", url: "/tenant/onboarding", group: "Platform", icon: Building2 },
  { title: "Compensation & Increment Planning", url: "/hr/payroll/compensation", group: "HRM Suite", icon: TrendingUp },
  { title: "Appraisal Cycles & 9-Box", url: "/hr/performance/appraisals", group: "HRM Suite", icon: Award },
  { title: "Continuous Feedback Hub", url: "/hr/performance/feedback", group: "HRM Suite", icon: MessageSquare },
  { title: "Recruitment (ATS)", url: "/hr/recruitment/job-postings", group: "HRM Suite", icon: Briefcase },
  { title: "Pre-boarding & India KYC/BGV", url: "/hr/recruitment/preboarding", group: "HRM Suite", icon: UserCheck },
  { title: "Smart Attendance & Selfie", url: "/hr/attendance/smart", group: "HRM Suite", icon: Fingerprint },
  { title: "Shop-Floor Kiosk Mode", url: "/hr/attendance/kiosk", group: "HRM Suite", icon: ShieldCheck },
  { title: "WhatsApp Self-Service Bot", url: "/hr/communications/whatsapp-bot", group: "HRM Suite", icon: MessageSquare },
  { title: "Employee Engagement Suite (eNPS & Kudos)", url: "/hr/engagement", group: "HRM Suite", icon: Sparkles },
  { title: "Benefits Administration (GMC/NPS/ESOP)", url: "/hr/benefits", group: "HRM Suite", icon: ShieldCheck },
  { title: "POSH / ICC & Statutory Calendar", url: "/hr/compliance/posh-calendar", group: "HRM Suite", icon: ShieldAlert },
  { title: "Exit 2.0, Buyout & Alumni", url: "/hr/lifecycle/exit-intelligence", group: "HRM Suite", icon: LogOut },
  { title: "Contract Labour (CLRA) Management", url: "/hr/compliance/clra", group: "HRM Suite", icon: Building2 },
  { title: "Succession Planning & Skills Matrix", url: "/hr/talent/succession-skills", group: "HRM Suite", icon: Award },
  { title: "Earned Wage Access (EWA)", url: "/hr/payroll/ewa", group: "HRM Suite", icon: Wallet },
  { title: "People Analytics & AI Copilot", url: "/hr/analytics/people-ai", group: "AI Center", icon: Sparkles },
  { title: "Enterprise Integrations Hub (Bank/Tally/SSO)", url: "/hr/integrations/enterprise", group: "Extensions", icon: Layers },
  { title: "Plant Operations (Gate, Canteen & PPE)", url: "/hr/plant-operations", group: "HRM Suite", icon: Building2 },
  { title: "Campus Hiring", url: "/hr/recruitment/candidates", group: "HRM Suite", icon: GraduationCap },
  { title: "Employee Referrals", url: "/hr/recruitment/referrals", group: "HRM Suite", icon: Gift },
  { title: "Training & LMS", url: "/hr/training/employee-trainings", group: "HRM Suite", icon: GraduationCap },
  { title: "Certification Tracking", url: "/hr/training/programs", group: "HRM Suite", icon: Award },
  { title: "Helpdesk & Tickets", url: "/me/helpdesk", group: "HRM Suite", icon: HelpCircle },
  { title: "Document Vault", url: "/hr/documents", group: "HRM Suite", icon: FolderLock },
  { title: "OKR & Goals", url: "/hr/performance/goals", group: "HRM Suite", icon: Target },
  { title: "Asset Management", url: "/hr/assets", group: "HRM Suite", icon: HardDrive },
  { title: "Offboarding & Exit", url: "/hr/lifecycle/resignations", group: "HRM Suite", icon: LogOut },
  { title: "Notice Period Tracker", url: "/hr/lifecycle/resignations", group: "HRM Suite", icon: LogOut },
  { title: "Resignations", url: "/hr/lifecycle/resignations", group: "HRM Suite", icon: UserX },
  { title: "Terminations", url: "/hr/lifecycle/terminations", group: "HRM Suite", icon: ShieldAlert },
  { title: "Awards & Recognitions", url: "/hr/lifecycle/awards", group: "HRM Suite", icon: Trophy },
  { title: "Disciplinary Warnings", url: "/hr/lifecycle/warnings", group: "HRM Suite", icon: ShieldAlert },
  { title: "Biometric Hardware", url: "/hr/attendance/records", group: "HRM Suite", icon: Fingerprint },
  { title: "Biometric Device Agent", url: "/hr/attendance/records", group: "HRM Suite", icon: Fingerprint },
  { title: "Form Builder", url: "/forms", group: "HRM Suite", icon: FileSpreadsheet },
  { title: "Automation Rules", url: "/workflows", group: "HRM Suite", icon: Workflow },
  { title: "People Analytics", url: "/analytics", group: "HRM Suite", icon: BarChart3 },
  { title: "Add-ons", url: "/tenant/addon", group: "Extensions", icon: Store },
  { title: "WooCommerce Sync Hub", url: "/integrations", group: "E-Commerce", icon: Sparkles },
  { title: "Google Workspace", url: "/google-workspace", group: "Extensions", icon: Sparkles },
  { title: "Tally Prime Importer", url: "/tally-importer", group: "Finance", icon: Layers },
  { title: "WhatsApp Alerts", url: "/whatsapp-alerts", group: "Extensions", icon: MessageSquare },
  { title: "Razorpay Gateway", url: "/razorpay-gateway", group: "Extensions", icon: CreditCard },
  { title: "Strategy Studio (SWOT/PESTEL)", url: "/strategy-studio", group: "Strategy", icon: Target },
  { title: "AI Invoice OCR Reader", url: "/ai-ocr", group: "Extensions", icon: ScanLine },
  { title: "Company Notice Board", url: "/notice-board", group: "HRM Suite", icon: Megaphone },
  { title: "Internal Reminders", url: "/internal-reminders", group: "Extensions", icon: Bell },
  { title: "Two-Factor Authentication (Profile)", url: "/profile", group: "Platform", icon: ShieldCheck },
  { title: "Backup & Restore", url: "/backup-restore", group: "Platform", icon: Database },
  { title: "Activity Logs", url: "/activity-logs", group: "Platform", icon: History },
  { title: "Public REST API", url: "/public-api", group: "Extensions", icon: Code },
  { title: "Outbound Webhooks", url: "/addons/webhook/endpoints", group: "Extensions", icon: Webhook },
  { title: "AI Assistant", url: "/addons/ai-assistant/settings", group: "Extensions", icon: Bot },
  { title: "AI Document Studio", url: "/addons/ai-document/generate", group: "Extensions", icon: Sparkles },
  { title: "Planning Dashboard", url: "/addons/planning/dashboard", group: "Strategy", icon: Target },
  { title: "Strategic Challenges", url: "/addons/planning/challenges", group: "Strategy", icon: Target },
  { title: "Initiative Charters", url: "/addons/planning/charters", group: "Strategy", icon: FileText },
  { title: "Charters Kanban", url: "/addons/planning/charters/kanban", group: "Strategy", icon: Kanban },
  { title: "Suggestion Box", url: "/suggestion-box", group: "Extensions", icon: Lightbulb },
  { title: "SMS Gateway Integration", url: "/sms-gateway", group: "Extensions", icon: MessageSquare },
  { title: "Workspace Settings", url: "/settings", group: "Platform", icon: Settings },
  { title: "Invoice & Receipt Templates", url: "/settings/invoice-templates", group: "Sales & Finance", icon: Receipt },
  { title: "Primary Custom Domain", url: "/settings/custom-domain", group: "Platform", icon: Globe },
  { title: "Custom Fields", url: "/custom-fields", group: "Platform", icon: SlidersHorizontal },
  { title: "Marketing Campaigns", url: "/campaigns", group: "CRM & Growth", icon: Megaphone },
  { title: "Users & Roles", url: "/users", group: "Platform", icon: Users },
  { title: "Subscription & Plan", url: "/subscription", group: "Platform", icon: CreditCard },
  { title: "Tenant Administration", url: "/tenant/dashboard", group: "Platform", icon: Building2 },
  { title: "Tenant Users & Access", url: "/tenant/users", group: "Platform", icon: Users },
  { title: "Tenant Roles & Permissions", url: "/tenant/roles", group: "Platform", icon: ShieldCheck },
  { title: "Tenant Invoices & Billing", url: "/tenant/billing", group: "Platform", icon: Receipt },
  { title: "Tenant Custom Domains", url: "/tenant/domain", group: "Platform", icon: Globe },
  { title: "Tenant Integrations Hub", url: "/tenant/integrations", group: "Platform", icon: Sparkles },
  { title: "Tenant Data & Backups", url: "/tenant/data", group: "Platform", icon: Database },
  { title: "Storage Administration", url: "/tenant/files/storage", group: "Platform", icon: HardDrive },
  { title: "Tenant Security Audit Logs", url: "/tenant/audit-logs", group: "Platform", icon: History },
  { title: "Tenant Priority Support", url: "/tenant/support", group: "Platform", icon: HelpCircle },
  { title: "Ban IP Address", url: "/ban-ip-address", group: "Platform", icon: ShieldAlert },
  { title: "Clear Cache & Maintenance", url: "/clear-cache", group: "Platform", icon: RefreshCw },
  { title: "Cronjob Management", url: "/cronjob", group: "Platform", icon: Clock },
  { title: "Super Admin Console", url: "/super", group: "Platform", icon: ShieldCheck },
];

type GlobalSearchCategory = "all" | "people" | "payslips" | "runs" | "actions" | "pages";

const EMPTY_GLOBAL_SEARCH: GlobalSearchResponse = {
  query: "",
  counts: { all: 0, people: 0, payslips: 0, runs: 0, actions: 0 },
  totals: { employees: 0, payslips: 0 },
  people: [],
  payslips: [],
  runs: [],
  actions: [],
};

const PAYDESK_ADMIN_QUICK_ACTIONS = [
  { id: "act-run-payroll", label: "Run Monthly Payroll", subtitle: "Start or resume this month's pay cycle", href: "/hr/payroll/runs", category: "payroll", icon: Wallet },
  { id: "act-variable-inputs", label: "Upload Variable Inputs", subtitle: "Import bonuses, overtime & LOP adjustments", href: "/hr/payroll/variable-inputs", category: "payroll", icon: UploadCloud },
  { id: "act-review-approvals", label: "Review Approvals", subtitle: "Sign off pending payroll & finance runs", href: "/hr/payroll/approvals", category: "approvals", icon: ShieldCheck },
  { id: "act-add-employee", label: "Add Employee", subtitle: "Create employee profile & compensation record", href: "/hr/employees", category: "people", icon: UserCheck },
  { id: "act-export-bank", label: "Export Bank Files", subtitle: "Generate corporate bank payout files", href: "/hr/payroll/disbursements", category: "payroll", icon: Landmark },
  { id: "act-what-if", label: "What-If Simulator", subtitle: "Model merit raises, hires & statutory impact", href: "/hr/payroll/simulator", category: "payroll", icon: TrendingUp },
  { id: "act-gl-sync", label: "Accounting GL Sync", subtitle: "Preview & post payroll journal vouchers", href: "/hr/payroll/accounting-sync", category: "finance", icon: FileSpreadsheet },
];

const PAYDESK_EMPLOYEE_QUICK_ACTIONS = [
  { id: "emp-payslips", label: "View My Payslips", subtitle: "Download monthly salary slips & YTD summary", href: "/me/payroll/payslips", category: "payroll", icon: Receipt },
  { id: "emp-tax", label: "Submit Tax Declarations", subtitle: "Select tax regime & upload investment proofs", href: "/me/payroll/tax", category: "payroll", icon: Percent },
  { id: "emp-leave", label: "Apply for Leave", subtitle: "Request time off & check balances", href: "/me/leave/applications", category: "leave", icon: CalendarCheck },
  { id: "emp-punch", label: "Smart Attendance Punch", subtitle: "Clock in or review daily attendance", href: "/me/attendance/smart", category: "attendance", icon: Fingerprint },
];

function getInitials(name: string): string {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getStatusBadgeVariant(status?: string | null): "success" | "warning" | "destructive" | "info" | "soft" {
  const s = String(status || "").toLowerCase();
  if (["paid", "completed", "approved", "disbursed", "settled", "published"].includes(s)) return "success";
  if (["pending", "in_review", "pending_approval", "processing", "draft"].includes(s)) return "warning";
  if (["failed", "rejected", "cancelled", "on_hold"].includes(s)) return "destructive";
  if (["locked", "scheduled"].includes(s)) return "info";
  return "soft";
}

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const { data: profile, isLoading, error: profileError, refetch: reloadProfile } = useCurrentProfile();
  const { loading } = useSession();
  const { branding, isDark } = useTenantBranding();
  const { appConfig } = useAppConfig();
  const navigate = useNavigate();
  const path = useRouterState({ select: (r) => r.location.pathname });

  const activeToken = typeof window !== "undefined" ? getAuthToken() : "";
  const tokenClaims = extractRolesFromToken(activeToken);
  const isSuperImpersonating = Boolean(
    profile?.isImpersonating ||
      tokenClaims.isImpersonating ||
      (typeof window !== "undefined" && localStorage.getItem("hrms_impersonation_active") === "true")
  );
  const isTenantImpersonating =
    typeof window !== "undefined" &&
    localStorage.getItem("hrms_tenant_impersonation_active") === "true" &&
    Boolean(localStorage.getItem("hrms_tenant_admin_backup_token"));
  const anyImpersonating = isSuperImpersonating || isTenantImpersonating;

  const userRoles = profile?.roles || [];
  const isSuperAdmin = isSuperAdminUser(profile);
  const isWorkspaceAdmin = isWorkspaceAdminUser(profile);
  const isHrAdmin = isHrAdminUser(profile);
  const normalizedUserRoles = userRoles.map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  const isTenantAdmin = isWorkspaceAdmin || normalizedUserRoles.some((r) => ["admin", "tenantadmin", "workspaceadmin", "organizationadmin", "owner"].includes(r));
  const hasManagementAccess = hasMappedManagementAccess(profile);
  const isAdminOrSuper = isSuperAdmin || isWorkspaceAdmin || isHrAdmin || userRoles.some((r) =>
    ["admin", "super_admin", "tenant_admin", "hr_admin", "hr_manager", "hr"].includes(r)
  );
  const isManager = userRoles.includes("manager");
  const isRecruiter = normalizedUserRoles.some((r) => ["recruiter", "talentacquisition", "recruitmentmanager"].includes(r));
  const isPayrollRole = normalizedUserRoles.some((r) => ["payroll", "payrolladmin", "payrollmanager", "financepayroll"].includes(r));
  const isClientOnly =
    (normalizedUserRoles.includes("client") || normalizedUserRoles.includes("customer")) &&
    !isAdminOrSuper &&
    !hasManagementAccess;
  const isVendorOnly =
    (normalizedUserRoles.includes("vendor") || normalizedUserRoles.includes("supplier")) &&
    !isAdminOrSuper &&
    !hasManagementAccess &&
    !isClientOnly;
  const isEmployeeOnly =
    !isClientOnly &&
    !isVendorOnly &&
    (userRoles.includes("employee") || isManager) &&
    !isAdminOrSuper &&
    !isRecruiter &&
    !isPayrollRole &&
    !hasManagementAccess;

  const wsRoleLower = String(profile?.workspaceRole?.name || "").toLowerCase().trim();
  const isCashierRole =
    wsRoleLower === "cashier" ||
    wsRoleLower.includes("cashier") ||
    normalizedUserRoles.includes("cashier");
  const isStoreManagerRole =
    wsRoleLower === "store manager" ||
    wsRoleLower.includes("store manager") ||
    normalizedUserRoles.includes("storemanager");

  // Only true HR / Tenant Admin / Recruiter / Payroll roles get the Employee ⇄ HR Mode switcher.
  // Non-HR workspace roles (e.g. Cashier, Store Manager, Inventory/Sales/Finance Manager) must NOT see "HR Mode".
  const canSwitchProfileMode = Boolean(
    profile?.tenant_id &&
      !isClientOnly &&
      !isVendorOnly &&
      (!isSuperAdmin || isSuperImpersonating) &&
      (isHrAdmin || isTenantAdmin || isRecruiter || isPayrollRole)
  );
  const { profileMode, setProfileMode } = useWorkspaceProfileMode(path, canSwitchProfileMode, "hr");
  const isEmployeeViewMode = isEmployeeOnly || (canSwitchProfileMode && profileMode === "employee");

  type ExtendedWorkspaceProfile = NonNullable<typeof profile> & {
    tenant?: { enabledModules?: string[]; isOnboarded?: boolean };
    coreModules?: ResolvedCoreModuleState[];
    hasDirectReports?: boolean;
    directReportsCount?: number;
    hasManagerDelegation?: boolean;
  };
  const extProfile = profile as ExtendedWorkspaceProfile | null | undefined;

  function handleSwitchProfileMode(mode: WorkspaceProfileMode) {
    if (!canSwitchProfileMode) return;
    setProfileMode(mode);
    if (mode === "employee") {
      toast.success("Switched to Employee Profile Mode");
      navigate({ to: "/me/dashboard" });
    } else {
      toast.success("Switched to HR Profile Mode");
      navigate({ to: "/hr/dashboard" });
    }
  }

  const enabledModules = profile?.enabledModules || extProfile?.tenant?.enabledModules || [];
  const coreModulesList: ResolvedCoreModuleState[] = extProfile?.coreModules || [];
  const coreModuleMap = new Map<string, ResolvedCoreModuleState>(
    coreModulesList.map((m) => [m.key, m])
  );

  const isCoreActive = (coreKey: string, legacyAliases: string[]) => {
    if (isSuperAdmin) return true;
    const state = coreModuleMap.get(coreKey);
    if (state) return Boolean(state.effectiveEnabled);
    if (coreKey === "hrms" && enabledModules.length === 0) return true;
    return enabledModules.includes(coreKey) || legacyAliases.some((a) => enabledModules.includes(a));
  };

  const isPosEntitled = isCoreActive("commerce", ["pos", "product_pos", "inventory", "ecommerce"]);
  const canAccessPos = isPosEntitled && (isModuleAllowed("pos", profile) || hasPermission("pos.terminal.view", profile) || hasPermission("pos.dashboard.view", profile));

  const isFinanceEntitled = isCoreActive("finance", ["accounting", "finance", "product_finance"]);

  const isCrmEntitled = isCoreActive("crm", ["crm", "product_crm"]);

  const isHrmsEntitled = isCoreActive("hrms", ["hrm", "hrms", "product_hrms"]);

  const isProjectsEntitled = isCoreActive("projects", ["projects", "project", "product_projects"]);
  const isSupportEntitled = isCoreActive("support", ["support", "helpdesk"]);

  const isCrmRoute = isPathMatchingPrefixes(path, CRM_ROUTE_PREFIXES);
  const isPosRoute = isPathMatchingPrefixes(path, POS_ROUTE_PREFIXES);
  const isFinanceRoute = isPathMatchingPrefixes(path, FINANCE_ROUTE_PREFIXES);
  const isHrmsAdminRoute = isPathMatchingPrefixes(path, HRMS_ADMIN_ROUTE_PREFIXES);
  const isProjectsRoute = isPathMatchingPrefixes(path, PROJECTS_ROUTE_PREFIXES);
  const isSupportRoute = isPathMatchingPrefixes(path, SUPPORT_ROUTE_PREFIXES);

  const { isEntitled, isLoading: isEntitlementsLoading, filterSearchItems } = useNavigationResolver();
  const routeAddonRequirement = resolveRouteAddonRequirement(path);
  const isIntegrationConfigRoute = isPathMatchingPrefixes(path, [
    "/integrations",
    "/shopify",
    "/google-workspace",
    "/tally-importer",
    "/whatsapp-alerts",
    "/razorpay-gateway",
  ]);
  const isTenantAdminOnlyRoute = isPathMatchingPrefixes(path, [
    "/tenant/calendar",
    "/tenant/roles",
    "/tenant/users",
    "/tenant/settings",
    "/tenant/billing",
    "/tenant/subscription",
    "/tenant/plan",
    "/tenant/domain",
    "/tenant/domains",
    "/tenant/modules",
    "/tenant/audit-logs",
    "/tenant/activity-logs",
    "/tenant/backups",
    "/tenant/security",
    "/tenant/sso",
    "/tenant/api-keys",
    "/tenant/addon",
    "/tenant/mail-templates",
    "/tenant/dashboard",
  ]);
  const isTenantAdminAuthorized =
    isTenantAdmin ||
    isSuperAdmin ||
    (path.startsWith("/tenant/roles") && hasPermission("tenant.roles.view", profile));

  const homeRoute = isSuperAdmin
    ? "/super"
    : isEmployeeViewMode
      ? "/me/dashboard"
      : isTenantAdmin
        ? "/tenant/dashboard"
        : isClientOnly
          ? "/customer/dashboard"
          : isVendorOnly
            ? "/vendor/dashboard"
            : isCashierRole
              ? "/sales-dashboard"
              : isStoreManagerRole
                ? "/pos-dashboard"
                : isRecruiter && !isHrAdmin && !isTenantAdmin && !hasManagementAccess
                  ? "/hr/recruitment/dashboard"
                  : isPayrollRole && !isHrAdmin && !isTenantAdmin && !hasManagementAccess
                    ? "/hr/payroll/dashboard"
                    : hasPermission("tenant.dashboard.view", profile)
                      ? "/tenant/dashboard"
                      : isHrAdmin
                        ? "/hr/dashboard"
                        : isPosEntitled && hasPermission("pos.dashboard.view", profile)
                          ? "/pos-dashboard"
                          : isCrmEntitled && hasPermission("crm.dashboard.view", profile)
                            ? "/crm-dashboard"
                            : isFinanceEntitled && hasPermission("finance.dashboard.view", profile)
                              ? "/finance-dashboard"
                              : isHrmsEntitled
                                ? (hasManagementAccess ? "/hr/dashboard" : "/hrm-dashboard")
                                : "/me/dashboard";
  const isPlatformOrShared = isPlatformOnlyRoute(path) || isSharedRoute(path);

  const { data: subscription, isLoading: isSubLoading, refetch: reloadSubscription } = useQuery({
    queryKey: ["workspace-subscription-shell", profile?.tenant_id],
    queryFn: () => api.get("/workspace/subscription"),
    enabled: !!profile?.tenant_id && !isSuperAdmin,
    staleTime: 5000,
    refetchOnMount: true,
  });

  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const syncNow = () => setNowMs(Date.now());
    const raf = window.requestAnimationFrame(syncNow);
    const id = window.setInterval(syncNow, 60_000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(id);
    };
  }, []);

  const isSuspended =
    !isSuperAdmin && !isSuperImpersonating && !!profile?.tenant_id && subscription?.status === "suspended";
  const isExpired =
    !isSuperAdmin &&
    !isSuperImpersonating &&
    !!profile?.tenant_id &&
    (subscription?.status === "expired" ||
      subscription?.isExpired === true ||
      (!!subscription?.expiresAt && nowMs !== null && new Date(subscription.expiresAt).getTime() < nowMs));

  // REM-013 (DEFECT-005 / API-003): Back off maintenance polling from 15s -> 120s and pause in background tabs
  const { data: maintenanceStatus } = useQuery({
    queryKey: ["platform-maintenance-guard"],
    queryFn: () => api.get("/system/maintenance-status"),
    staleTime: 60000,
    refetchInterval: 120000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });

  const isMaintenanceActive =
    !isSuperAdmin &&
    !isSuperImpersonating &&
    (maintenanceStatus?.active === true || maintenanceStatus?.status === "active");

  const EMPLOYEE_ALLOWED_PREFIXES = [
    "/me",
    "/leave",
    "/work-from-home",
    "/awards",
    "/helpdesk",
    "/chat",
    "/todo",
    "/calendar",
    "/email",
    "/settings/email-accounts",
    "/apps",
    "/profile",
    "/manager-hub",
    "/daily-report",
    "/settings",
    "/clear-cache",
    "/offline",
    "/ui-",
    "/form-",
    "/tables-",
    "/chart-",
    "/data-tables",
  ];

  const CLIENT_ALLOWED_PREFIXES = [
    "/client-dashboard",
    "/invoices",
    "/projects",
    "/task-board",
    "/helpdesk",
    "/chat",
    "/portal",
    "/profile",
    "/clear-cache",
    "/offline",
  ];

  useEffect(() => {
    if (!loading && !isLoading && !getAuthToken()) {
      window.location.href = "/login";
      return;
    }
    const isOnboardingRoute = path === "/onboarding" || path.startsWith("/onboarding/");
    if (!loading && !isLoading && profile && !profile.tenant_id) {
      if (isSuperAdmin) {
        if (!isPlatformOrShared && (path === "/hrm-dashboard" || path === "/dashboard" || path === "/")) {
          navigate({ to: "/super" });
        }
      } else if (!isOnboardingRoute) {
        navigate({ to: "/onboarding" });
      }
      return;
    }

    // Enforce initial workspace onboarding on first sign-in for newly provisioned Tenant / HR Admins
    if (
      !loading &&
      !isLoading &&
      profile &&
      !isSuperAdmin &&
      !isSuperImpersonating &&
      !isEmployeeOnly &&
      (isTenantAdmin || isHrAdmin) &&
      profile.tenant_id &&
      extProfile?.tenant?.isOnboarded === false &&
      !isOnboardingRoute
    ) {
      navigate({ to: "/onboarding" });
      return;
    }

    // Role-based Deep Link Enforcement
    if (!loading && !isLoading && profile) {
      const hasManagerPortalAccess = Boolean(
        isManager ||
          normalizedUserRoles.includes("manager") ||
          String(profile?.workspaceRole?.name || "").toLowerCase().includes("manager") ||
          extProfile?.hasDirectReports ||
          (extProfile?.directReportsCount ?? 0) > 0 ||
          extProfile?.hasManagerDelegation ||
          (profile?.permissions || []).some(
            (p) => p.startsWith("manager.") || p === "approvals.manage" || p === "manager.delegation"
          )
      );
      if (isEmployeeOnly) {
        const isAllowed =
          EMPLOYEE_ALLOWED_PREFIXES.some(
            (p) => path === p || path.startsWith(p + "/") || (p.endsWith("-") && path.startsWith(p))
          ) ||
          (hasManagerPortalAccess && (path === "/timesheets" || path.startsWith("/timesheets/")));
        if (!isAllowed) {
          navigate({ to: "/me/dashboard" });
          return;
        }
      }
      if (isClientOnly) {
        const isAllowed = CUSTOMER_ALLOWED_PREFIXES.some(
          (p) => path === p || path.startsWith(p + "/")
        );
        if (!isAllowed) {
          navigate({ to: "/customer/dashboard" });
          return;
        }
      }
      if (isVendorOnly) {
        const isAllowed = VENDOR_ALLOWED_PREFIXES.some(
          (p) => path === p || path.startsWith(p + "/")
        );
        if (!isAllowed) {
          navigate({ to: "/vendor/dashboard" });
          return;
        }
      }
    }
  }, [loading, isLoading, profile, isSuperAdmin, isPlatformOrShared, isEmployeeOnly, isClientOnly, isVendorOnly, path, navigate]);

  // Sidebar collapse state with localStorage persistence
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("master_hrms_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });

  // Full View Dashboard mode state (hides sidebar completely for true full-width screen)
  const [fullView, setFullView] = useState<boolean>(() => {
    try {
      return localStorage.getItem("master_hrms_full_view") === "true";
    } catch {
      return false;
    }
  });

  // Browser native fullscreen state
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => {
    return typeof document !== "undefined" && !!document.fullscreenElement;
  });

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const toggleBrowserFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => { });
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => { });
      }
    }
  };

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState<GlobalSearchCategory>("all");
  const [leavingImpersonation, setLeavingImpersonation] = useState(false);
  const deriveRecentPageTitle = (routePath: string): string => {
    const knownMatch =
      ALL_SEARCH_ITEMS.find((i) => i.url === routePath) ||
      EMPLOYEE_SELF_SERVICE_SEARCH_ITEMS.find((i) => i.url === routePath);
    return (
      knownMatch?.title ||
      routePath
        .replace(/^\/+/, "")
        .split("/")
        .filter(Boolean)
        .slice(-2)
        .map((seg: string) => seg.replace(/-/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()))
        .join(" · ") ||
      "Workspace Home"
    );
  };

  const [recentPages, setRecentPages] = useState<Array<{ url: string; title: string }>>(() => {
    if (typeof window === "undefined") return [];
    let existing: Array<{ url: string; title: string }> = [];
    try {
      const raw = localStorage.getItem("master_hrms_recent_pages");
      const parsed = raw ? JSON.parse(raw) : [];
      existing = Array.isArray(parsed) ? parsed.slice(0, 6) : [];
    } catch {
      existing = [];
    }
    if (path && path !== "/login" && path !== "/signup") {
      const title = deriveRecentPageTitle(path);
      return [{ url: path, title }, ...existing.filter((p) => p.url !== path)].slice(0, 6);
    }
    return existing;
  });

  // Adjust route-derived state during render (avoids cascading setState calls inside effects)
  const [trackedPath, setTrackedPath] = useState<string>(path);
  if (path !== trackedPath) {
    setTrackedPath(path);
    setMobileOpen(false);
    if (path && path !== "/login" && path !== "/signup") {
      const derivedTitle = deriveRecentPageTitle(path);
      setRecentPages((prev) =>
        [{ url: path, title: derivedTitle }, ...prev.filter((p) => p.url !== path)].slice(0, 6)
      );
    }
  }

  // Persist recently visited workspace pages for instant ⌘K resume
  useEffect(() => {
    if (typeof window === "undefined" || recentPages.length === 0) return;
    try {
      localStorage.setItem("master_hrms_recent_pages", JSON.stringify(recentPages));
    } catch {
      // storage unavailable
    }
  }, [recentPages]);

  // Debounce global search query (220ms) for live Paydesk search API
  useEffect(() => {
    if (!searchOpen) return;
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery, searchOpen]);

  const canQueryLiveGlobalSearch = Boolean(
    searchOpen && profile?.tenant_id && !isClientOnly && !isVendorOnly
  );

  const { data: liveSearchData = EMPTY_GLOBAL_SEARCH, isFetching: isLiveSearchFetching } =
    useQuery<GlobalSearchResponse>({
      queryKey: ["paydesk-global-search", debouncedSearchQuery, searchCategory],
      queryFn: async () => {
        try {
          const apiCategory = searchCategory === "pages" ? "all" : searchCategory;
          const res = await paydeskApi.globalSearch(debouncedSearchQuery, apiCategory);
          return res || EMPTY_GLOBAL_SEARCH;
        } catch {
          return EMPTY_GLOBAL_SEARCH;
        }
      },
      enabled: canQueryLiveGlobalSearch,
      staleTime: 15_000,
      placeholderData: (prev) => prev,
    });

  const { data: liveRetailSearch } = useQuery<{
    products: Array<{ id: string; name: string; sku: string; price: number; url: string }>;
    sales: Array<{ id: string; invoiceNo: string; customerName: string; total: number; paymentStatus: string; url: string }>;
    customers: Array<{ id: string; name: string; email?: string; phone?: string; url: string }>;
  }>({
    queryKey: ["retail-global-search", debouncedSearchQuery],
    queryFn: async () => {
      try {
        return await api.get(`/sales/global-search?q=${encodeURIComponent(debouncedSearchQuery)}`);
      } catch {
        return { products: [], sales: [], customers: [] };
      }
    },
    enabled: canQueryLiveGlobalSearch && debouncedSearchQuery.length >= 2,
    staleTime: 15_000,
  });

  // Synchronize full-view, mini-sidebar classes on document.body immediately without clobbering brand data-layout
  useEffect(() => {
    if (fullView) {
      document.body.classList.add("full-view", "full-width");
      document.body.classList.remove("mini-sidebar", "expand-menu");
    } else {
      document.body.classList.remove("full-view", "full-width");
      if (collapsed) {
        document.body.classList.add("mini-sidebar");
      } else {
        document.body.classList.remove("mini-sidebar", "expand-menu");
      }
    }
    try {
      localStorage.setItem("master_hrms_full_view", String(fullView));
      localStorage.setItem("master_hrms_sidebar_collapsed", String(collapsed));
    } catch { }
  }, [fullView, collapsed]);

  // Synchronize mobile slide-nav on document.body and html
  useEffect(() => {
    if (mobileOpen) {
      document.body.classList.add("slide-nav");
      document.documentElement.classList.add("menu-opened");
      document.body.style.overflow = "hidden";
    } else {
      document.body.classList.remove("slide-nav");
      document.documentElement.classList.remove("menu-opened");
      document.body.style.overflow = "";
    }
  }, [mobileOpen]);

  // Global keyboard shortcut: ⌘K for search, ⌘B for sidebar toggle, Escape for mobile drawer dismissal
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
      if ((e.key === "b" || e.key === "B") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setFullView((v) => !v);
      }
      if (e.key === "Escape" && mobileOpen) {
        e.preventDefault();
        setMobileOpen(false);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [mobileOpen]);

  // Auto-dismiss mobile drawer on viewport resize to desktop (>= 1024px)
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const impersonationBannerRef = useRef<HTMLDivElement>(null);
  const isChatRoute = /^\/(hr\/chat|me\/chat|tenant\/chat|vendor\/chat|customer\/messenger|chat)(\/|$)/.test(path);

  useEffect(() => {
    if (isChatRoute && typeof window !== "undefined") {
      window.scrollTo(0, 0);
    }
  }, [isChatRoute, path]);

  // Keep localStorage impersonation metadata synced when JWT/profile confirms active Super Admin impersonation
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (profile?.isImpersonating || tokenClaims.isImpersonating) {
      localStorage.setItem("hrms_impersonation_active", "true");
      if (profile?.tenant?.name) {
        localStorage.setItem("hrms_impersonated_tenant_name", profile.tenant.name);
      }
      if (profile?.tenant?.slug) {
        localStorage.setItem("hrms_impersonated_tenant_slug", profile.tenant.slug);
      }
    }
  }, [profile?.isImpersonating, profile?.tenant?.name, profile?.tenant?.slug, tokenClaims.isImpersonating]);

  useEffect(() => {
    if (!anyImpersonating || !impersonationBannerRef.current) {
      document.documentElement.style.removeProperty("--impersonation-banner-height");
      return;
    }

    const updateHeight = () => {
      if (impersonationBannerRef.current) {
        const height = impersonationBannerRef.current.offsetHeight;
        document.documentElement.style.setProperty("--impersonation-banner-height", `${height}px`);
      }
    };

    updateHeight();

    const ro = new ResizeObserver(updateHeight);
    ro.observe(impersonationBannerRef.current);

    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty("--impersonation-banner-height");
    };
  }, [anyImpersonating, Boolean(profile)]);

  // Enforce tenant subdomain routing ONLY for normal tenant users — NEVER bounce Super Admin or
  // Super Admin impersonation sessions off the platform origin onto a foreign tenant login host.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!profile || !profile.tenant?.slug) return;
    if (isSuperAdminUser(profile) || isSuperImpersonating) return;

    const targetOrigin = resolveTenantSubdomainOrigin({
      tenantSlug: profile.tenant.slug,
    });
    if (!targetOrigin) return;

    let cancelled = false;
    isTenantSubdomainReachable(targetOrigin).then((reachable) => {
      if (cancelled || !reachable) return;
      const token = getAuthToken();
      const fullPath = `${window.location.pathname}${window.location.search}`;
      if (token) {
        window.location.href = `${targetOrigin}/auth?token=${encodeURIComponent(token)}&redirect=${encodeURIComponent(fullPath)}`;
      } else {
        window.location.href = `${targetOrigin}${fullPath}`;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [profile, isSuperImpersonating]);

  function clearSuperImpersonationStorage() {
    if (typeof window === "undefined") return;
    localStorage.removeItem("hrms_impersonation_active");
    localStorage.removeItem("hrms_impersonated_tenant_name");
    localStorage.removeItem("hrms_impersonated_tenant_slug");
    localStorage.removeItem("hrms_super_admin_backup_token");
    localStorage.removeItem("hrms_super_admin_return_origin");
    localStorage.removeItem("hrms_super_admin_return_path");
  }

  async function handleLeaveImpersonation() {
    setLeavingImpersonation(true);
    const savedReturnOrigin =
      typeof window !== "undefined" ? localStorage.getItem("hrms_super_admin_return_origin") : null;
    const savedReturnPath =
      (typeof window !== "undefined" ? localStorage.getItem("hrms_super_admin_return_path") : null) ||
      "/super/tenants";
    const safeReturnPath = savedReturnPath.startsWith("/super") ? savedReturnPath : "/super/tenants";

    const navigateBackToSuper = () => {
      qc.clear();
      if (typeof window !== "undefined" && isTenantWorkspaceHost()) {
        const rootOrigin = savedReturnOrigin || resolvePlatformRootOrigin();
        window.location.href = `${rootOrigin}${safeReturnPath}`;
      } else {
        window.location.href = safeReturnPath;
      }
    };

    try {
      const res = await api.post("/super/leave-impersonation");
      const restoredToken = res?.token || res?.data?.token || localStorage.getItem("hrms_super_admin_backup_token");
      if (restoredToken) {
        setToken(restoredToken);
      }
      clearSuperImpersonationStorage();
      toast.success("Returned to Super Admin Panel.");
      navigateBackToSuper();
    } catch (e: unknown) {
      const backup = localStorage.getItem("hrms_super_admin_backup_token");
      if (backup) {
        setToken(backup);
        clearSuperImpersonationStorage();
        toast.success("Returned to Super Admin Panel.");
        navigateBackToSuper();
      } else {
        toast.error(e instanceof Error ? e.message : "Failed to return to Super Admin Panel.");
      }
    } finally {
      setLeavingImpersonation(false);
    }
  }

  async function handleSignOut() {
    try { await api.post("/auth/logout"); } catch { }
    clearToken();
    clearSuperImpersonationStorage();
    localStorage.removeItem("auth_token");
    localStorage.removeItem("hrms_auth_token");
    sessionStorage.removeItem("auth_token");
    sessionStorage.removeItem("hrms_auth_token");
    navigate({ to: "/auth" });
  }

  if (profileError) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        {isSuperImpersonating && (
          <div className="bg-amber-600 dark:bg-amber-700 text-white px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-semibold shadow-md">
            <span className="flex items-center gap-2">
              <i className="ph-bold ph-shield-check text-sm" />
              Super Admin Impersonation Active — Unable to load tenant profile.
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[11px] font-bold px-3 bg-white text-amber-800 hover:bg-slate-100 border-none cursor-pointer gap-1.5"
              onClick={handleLeaveImpersonation}
              disabled={leavingImpersonation}
            >
              {leavingImpersonation ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <i className="ph-bold ph-arrow-u-up-left text-xs" />
              )}
              Back to Super Admin Panel
            </Button>
          </div>
        )}
        <div className="flex-1">
          <WorkspaceUnavailableView
            error={profileError}
            onRetry={() => reloadProfile()}
            onSignOut={handleSignOut}
          />
        </div>
      </div>
    );
  }

  if (loading || isLoading || !profile) {
    return (
      <div className="min-h-screen grid place-items-center bg-background" suppressHydrationWarning>
        <div className="flex flex-col items-center gap-3" suppressHydrationWarning>
          <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center" suppressHydrationWarning>
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (!profile.tenant_id && !profile.roles?.includes("super_admin")) {
    if (path === "/onboarding" || path.startsWith("/onboarding/")) {
      return <div className="min-h-screen w-full bg-background">{children}</div>;
    }
    return (
      <div className="min-h-screen grid place-items-center bg-background p-6">
        <div className="flex flex-col items-center gap-3 text-center max-w-sm">
          <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
          <h2 className="text-base font-bold">Workspace Configuration Required</h2>
          <p className="text-xs text-muted-foreground">
            Please complete the organization onboarding setup to activate your dashboard.
          </p>
          <Button asChild size="sm" className="mt-2 text-xs font-bold">
            <Link to="/onboarding">Complete Setup Wizard</Link>
          </Button>
        </div>
      </div>
    );
  }

  // 0. Maintenance Mode Guard: Restrict tenant application access during active maintenance
  if (isMaintenanceActive) {
    navigate({ to: "/maintenance" });
    return null;
  }

  // 1. Suspension Guard: Lock full workspace if tenant account is suspended
  if (isSuspended) {
    return (
      <SuspendedAccountView
        companyName={profile.tenant?.name || branding.name || "Workspace"}
        tenantId={profile.tenant_id ?? undefined}
        planName={subscription?.planName}
        suspensionReason={subscription?.suspensionReason}
        onSignOut={handleSignOut}
        onRefresh={() => reloadSubscription()}
      />
    );
  }

  // 2. Expiration Guard: Lock full workspace if subscription has expired (except /subscription renewal page)
  if (isExpired && path !== "/subscription") {
    return (
      <ExpiredSubscriptionView
        companyName={profile.tenant?.name || branding.name || "Workspace"}
        tenantId={profile.tenant_id ?? undefined}
        planName={subscription?.planName}
        expiryDate={subscription?.expiresAt}
        renewalUrl="/subscription"
        onSignOut={handleSignOut}
        onRefresh={() => reloadSubscription()}
      />
    );
  }

  const initials = (profile?.full_name || profile?.email || "U")
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const roleLabel = (profile.roles?.[0] || "member").replace(/_/g, " ");

  const isImpersonating = isSuperImpersonating;
  const impersonatedUserName =
    (typeof window !== "undefined" ? localStorage.getItem("hrms_tenant_impersonated_user_name") : null) ||
    profile?.full_name ||
    "User";
  const impersonatedUserEmail =
    (typeof window !== "undefined" ? localStorage.getItem("hrms_tenant_impersonated_user_email") : null) ||
    profile?.email ||
    "";
  const impersonatedTenantName =
    profile?.tenant?.name ||
    (typeof window !== "undefined" ? localStorage.getItem("hrms_impersonated_tenant_name") : null) ||
    "Workspace";
  const impersonatedTenantSlug =
    profile?.tenant?.slug ||
    (typeof window !== "undefined" ? localStorage.getItem("hrms_impersonated_tenant_slug") : null) ||
    "";

  function handleReturnToTenantPortal() {
    const backup = localStorage.getItem("hrms_tenant_admin_backup_token");
    if (!backup) {
      toast.error("Tenant Admin return session not found. Please sign in again.");
      return;
    }
    setToken(backup);
    localStorage.setItem("auth_token", backup);
    localStorage.setItem("token", backup);
    localStorage.setItem("master_hrms_token", backup);
    localStorage.removeItem("hrms_tenant_impersonation_active");
    localStorage.removeItem("hrms_tenant_admin_backup_token");
    localStorage.removeItem("hrms_tenant_impersonated_user_name");
    localStorage.removeItem("hrms_tenant_impersonated_user_email");
    toast.success("Returned to Tenant Portal.");
    window.location.href = "/tenant/users";
  }

  return (
    <div
      className={cn(
        "main-wrapper min-h-screen w-full relative bg-background",
        mobileOpen && "slide-nav",
        !fullView && collapsed && "mini-sidebar",
        fullView && "full-view full-width",
        anyImpersonating && "has-impersonation-banner"
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      {/* Super Admin Impersonation Banner */}
      {isImpersonating && (
        <div
          ref={impersonationBannerRef}
          className="impersonation-top-banner bg-amber-600 dark:bg-amber-700 text-white px-3 sm:px-4 py-2 flex items-center justify-between gap-3 text-xs font-semibold shadow-md"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="size-2 rounded-full bg-white animate-pulse shrink-0" />
            <i className="ph-bold ph-shield-check text-sm shrink-0" />
            <span className="leading-snug truncate">
              Super Admin Mode: Viewing{" "}
              <strong className="underline underline-offset-2">{impersonatedTenantName}</strong>
              {impersonatedTenantSlug ? ` (${impersonatedTenantSlug})` : ""} — Actions affect this tenant&apos;s live workspace.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] font-bold px-3 py-0 bg-white text-amber-800 hover:bg-slate-100 border-none shadow-xs shrink-0 cursor-pointer gap-1.5"
            onClick={handleLeaveImpersonation}
            disabled={leavingImpersonation}
          >
            {leavingImpersonation ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <i className="ph-bold ph-arrow-u-up-left text-xs" />
            )}
            Back to Super Admin Panel
          </Button>
        </div>
      )}

      {/* Tenant Admin Login-As-User Exit Banner */}
      {!isImpersonating && isTenantImpersonating && (
        <div
          ref={impersonationBannerRef}
          className="impersonation-top-banner bg-primary text-primary-foreground px-3 sm:px-4 py-2 flex items-center justify-between gap-3 text-xs font-semibold shadow-md"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="size-2 rounded-full bg-white animate-pulse shrink-0" />
            <span className="leading-snug truncate">
              Logged in as <strong>{impersonatedUserName}</strong>
              {impersonatedUserEmail ? ` (${impersonatedUserEmail})` : ""} — Viewing user portal as Tenant Admin.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] font-bold px-3 py-0 bg-white text-slate-900 hover:bg-slate-100 border-none shadow-xs shrink-0 cursor-pointer gap-1.5"
            onClick={handleReturnToTenantPortal}
          >
            <i className="ph-bold ph-arrow-u-up-left text-xs" />
            Back to Tenant Portal
          </Button>
        </div>
      )}

      {/* Master HRMS Sidenav */}
      <DreamsSidebar
        profile={profile}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        fullView={fullView}
        onToggleFullView={() => setFullView((v) => !v)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      {/* Topbar Header */}
      <header className="navbar-header flex items-center max-lg:w-full h-16 border-b border-border/50 bg-card/95 backdrop-blur-md transition-colors">
        <div className="topbar-menu flex items-center justify-between w-full gap-2 px-1 sm:px-2 flex-nowrap">
          {/* Left section: mobile hamburger + mobile brand logo + desktop collapse toggle + workspace */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Mobile Sidenav Hamburger Button */}
            <button
              type="button"
              id="mobile_btn"
              className="mobile-btn lg:hidden flex items-center justify-center size-9 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs cursor-pointer transition-colors"
              onClick={() => setMobileOpen((m) => !m)}
              aria-label="Toggle Navigation Menu"
            >
              <i className="ph-duotone ph-list text-xl"></i>
            </button>

            {/* Mobile Brand Logo (Visible only on mobile / tablet < 992px) */}
            <Link to={homeRoute} className="logo lg:hidden flex items-center gap-1.5 shrink-0">
              <img
                src={branding.activeLogo || (isDark ? (branding.logoDark || "/white-logo.webp") : (branding.logoUrl || "/logo.webp"))}
                alt={branding.name || "Master Platform"}
                className="h-7 max-h-7 w-auto object-contain"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = isDark ? "/white-logo.webp" : "/logo.webp";
                }}
                loading="lazy"
              />
            </Link>

            {/* Single Desktop Full Sidebar / Mini Sidebar Toggle Button */}
            <button
              type="button"
              id="toggle_btn2"
              onClick={() => {
                const currentLayout =
                  typeof document !== "undefined"
                    ? document.documentElement.getAttribute("data-layout")
                    : null;
                const isCurrentlyCollapsed =
                  fullView || collapsed || currentLayout === "mini" || currentLayout === "hidden";

                if (isCurrentlyCollapsed) {
                  setFullView(false);
                  setCollapsed(false);
                  if (typeof document !== "undefined") {
                    document.documentElement.setAttribute("data-layout", "full-width");
                    document.body.classList.remove("mini-sidebar", "expand-menu");
                  }
                } else {
                  setFullView(false);
                  setCollapsed(true);
                  if (typeof document !== "undefined") {
                    document.documentElement.setAttribute("data-layout", "mini");
                    document.body.classList.add("mini-sidebar");
                    document.body.classList.remove("expand-menu");
                  }
                }
              }}
              className={cn(
                "sidenav-toggle-btn topbar-link shrink-0 size-8.5 text-[18px] hidden lg:flex items-center justify-center rounded-xl border transition-all cursor-pointer shadow-2xs",
                collapsed
                  ? "bg-primary/10 border-primary/20 text-primary hover:bg-primary/20"
                  : "bg-card border-border/70 hover:bg-muted/70 text-foreground"
              )}
              aria-label="Toggle Sidebar Mini Rail"
              title={collapsed ? "Expand Sidebar to Full Width (252px)" : "Collapse Sidebar to Mini Rail (76px)"}
            >
              <i className={cn("ph-duotone", collapsed ? "ph-arrow-line-right" : "ph-arrow-line-left")}></i>
            </button>

            {/* Active Company / Workspace Brand Logo & Selector (Desktop >= 1024px) */}
            {isWorkspaceAdmin ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <div className="header-item hidden lg:flex relative company-dropdown me-auto cursor-pointer">
                    <div className="bg-card border border-border/70 rounded-xl py-1 px-3 flex items-center justify-between gap-2.5 shadow-2xs hover:border-primary/40 hover:bg-muted/40 transition-colors">
                      <img
                        src={branding.activeLogo || (isDark ? (branding.logoDark || "/white-logo.webp") : (branding.logoUrl || "/logo.webp"))}
                        alt={branding.name || "Workspace"}
                        className="h-6 max-h-6 w-auto object-contain"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = isDark ? "/white-logo.webp" : "/logo.webp";
                        }}
                        loading="lazy"
                      />
                      <i className="ph-duotone ph-caret-down text-xs text-muted-foreground"></i>
                    </div>
                  </div>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-60 p-2 rounded-xl border border-border/70 shadow-md font-sans" align="start">
                  <DropdownMenuLabel className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider px-2 py-1">
                    Active Workspace
                  </DropdownMenuLabel>
                  <DropdownMenuItem className="flex items-center gap-2 p-2 rounded-lg font-medium text-xs">
                    <img
                      src={branding.activeLogo || (isDark ? (branding.logoDark || "/white-logo.webp") : (branding.logoUrl || "/logo.webp"))}
                      alt="Tenant"
                      className="h-5 max-h-5 w-auto object-contain"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = isDark ? "/white-logo.webp" : "/logo.webp";
                      }}
                      loading="lazy"
                    />
                    <span className="truncate text-muted-foreground text-[11px]">{profile.tenant?.name || branding.name || "Workspace"}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/settings" className="flex items-center gap-2 p-2 cursor-pointer text-xs rounded-lg hover:bg-muted/60 transition-colors">
                      <Settings className="size-3.5 text-muted-foreground" />
                      <span>Workspace Settings</span>
                    </Link>
                  </DropdownMenuItem>
                  {isImpersonating && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={handleLeaveImpersonation}
                        disabled={leavingImpersonation}
                        className="flex items-center gap-2 p-2 cursor-pointer text-xs font-semibold rounded-lg text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 transition-colors"
                      >
                        <i className="ph-bold ph-arrow-u-up-left text-sm" />
                        <span>Back to Super Admin Panel</span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="header-item hidden lg:flex relative me-auto">
                <div className="bg-card border border-border/70 rounded-xl py-1 px-3 flex items-center gap-2 shadow-2xs">
                  <img
                    src={branding.activeLogo || (isDark ? (branding.logoDark || "/white-logo.webp") : (branding.logoUrl || "/logo.webp"))}
                    alt={branding.name || "Workspace"}
                    className="h-6 max-h-6 w-auto object-contain"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = isDark ? "/white-logo.webp" : "/logo.webp";
                    }}
                    loading="lazy"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right section items */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
            {/* Global Store Switcher & 9-Action Add New Popover */}
            {canAccessPos && <RetailHeaderTools />}

            {/* Quick POS Terminal Button (Role & Module Gated - Desktop >= 1024px) */}
            {canAccessPos && (
              <Link
                to="/pos"
                className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-2xs transition-colors shrink-0"
                title="Open POS Terminal"
              >
                <i className="ph-duotone ph-shopping-cart text-sm"></i>
                <span>POS Register</span>
              </Link>
            )}

            {/* Customer Display New Window Launch (Role & Module Gated) */}
            {canAccessPos && (
              <a
                href="/customer-display"
                target="_blank"
                rel="noopener noreferrer"
                className="header-item topbar-link hidden xl:flex items-center justify-center size-8.5 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs transition-colors"
                title="Open Dual Customer Display in New Window"
              >
                <i className="ph-duotone ph-monitor text-base"></i>
              </a>
            )}

            {/* Profile Mode Switcher (HR ⇄ Employee) for Dual-Role HR/Admin Users */}
            {canSwitchProfileMode && (
              <div
                className="header-item hidden md:inline-flex items-center rounded-xl border border-border/70 bg-muted/40 p-0.5 shadow-2xs"
                role="group"
                aria-label="Profile Mode Switch"
              >
                <button
                  type="button"
                  onClick={() => handleSwitchProfileMode("employee")}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer",
                    profileMode === "employee"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  title="Switch as Employee (/me/dashboard)"
                >
                  <User className="size-3.5" />
                  <span>Employee</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchProfileMode("hr")}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer",
                    profileMode === "hr"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  title="Switch as HR (/hr/dashboard)"
                >
                  <Building2 className="size-3.5" />
                  <span>HR Mode</span>
                </button>
              </div>
            )}

            {/* Global Search Trigger Button */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="header-item flex items-center gap-2 px-3 py-1.5 h-8.5 rounded-xl border border-border/70 bg-muted/40 hover:bg-muted/70 text-muted-foreground hover:text-foreground text-xs transition-colors shadow-2xs cursor-pointer"
              aria-label="Global Search"
            >
              <i className="ph-duotone ph-magnifying-glass text-sm"></i>
              <span className="hidden md:inline font-medium">Search...</span>
              <kbd className="hidden sm:inline-flex pointer-events-none h-4.5 items-center gap-0.5 rounded-md border border-border/60 bg-background px-1.5 font-mono text-[9px] font-semibold text-muted-foreground shadow-2xs">⌘K</kbd>
            </button>

            {/* Realtime Notification Drawer */}
            <div className="header-item">
              <RealtimeNotificationDrawer />
            </div>

            {/* Chat Quick Link */}
            <div className="header-item hidden sm:flex">
              <Link
                to={isEmployeeViewMode ? "/me/chat" : isAdminOrSuper ? "/hr/chat" : "/me/chat"}
                className="topbar-link flex items-center justify-center size-8.5 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs transition-colors"
                title="Team Chat"
              >
                <i className="ph-duotone ph-chats-circle text-base"></i>
              </Link>
            </div>

            {/* Full View Canvas Toggle (Hide / Show Sidebar) */}
            <div className="header-item hidden lg:flex">
              <button
                type="button"
                id="btn_full_view"
                onClick={() => setFullView((v) => !v)}
                className={cn(
                  "topbar-link flex items-center justify-center size-8.5 rounded-xl border transition-all cursor-pointer shadow-2xs",
                  fullView
                    ? "bg-primary text-white border-primary hover:bg-primary/90"
                    : "bg-card border-border/70 hover:bg-muted/70 text-foreground"
                )}
                title={fullView ? "Exit Full View (Show Sidebar) (⌘B)" : "Full View Canvas (Hide Sidebar) (⌘B)"}
                aria-label="Toggle Full View Canvas"
              >
                <i className={cn("text-base ph-duotone", fullView ? "ph-sidebar-simple" : "ph-arrows-out-line-horizontal")}></i>
              </button>
            </div>

            {/* Native Fullscreen / Full View Screen Toggle */}
            <div className="header-item hidden lg:flex">
              <button
                type="button"
                id="btn_fullscreen"
                onClick={toggleBrowserFullscreen}
                className="topbar-link flex items-center justify-center size-8.5 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs cursor-pointer transition-colors"
                title={isFullscreen ? "Exit Fullscreen (Esc)" : "Full View Screen (Fullscreen)"}
                aria-label="Toggle Fullscreen"
              >
                <i className={cn("text-base ph-duotone", isFullscreen ? "ph-arrows-in" : "ph-arrows-out")}></i>
              </button>
            </div>

            {/* Light / Dark Mode Toggle */}
            <div className="header-item">
              <ThemeToggle />
            </div>

            {/* User Profile Dropdown */}
            <div className="profile-dropdown">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex items-center justify-center rounded-full ring-2 ring-primary/20 hover:ring-primary/40 transition-all p-0.5 cursor-pointer"
                    aria-label="User Profile"
                  >
                    <Avatar className="size-8">
                      <AvatarImage src={profile.avatar_url || "/favicon.webp"} alt={profile.full_name || "User"} />
                      <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">{initials}</AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-64 p-3 rounded-2xl border border-border/70 shadow-lg font-sans" align="end" forceMount>
                  <DropdownMenuLabel className="p-1">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-10 ring-2 ring-primary/20">
                        <AvatarImage src={profile.avatar_url || "/favicon.webp"} alt={profile.full_name || "User"} />
                        <AvatarFallback className="bg-primary/10 text-primary text-sm font-bold">{initials}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <p className="text-sm font-bold leading-tight truncate text-foreground">{profile.full_name || "User"}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{profile.email}</p>
                        <div className="flex items-center gap-1 pt-0.5">
                          <Badge variant="outline" className="text-[9px] capitalize font-bold py-0 h-4 px-1.5 bg-primary/5 text-primary border-primary/20">
                            {roleLabel}
                          </Badge>
                          <Badge variant="secondary" className="text-[9px] py-0 h-4 px-1.5 truncate max-w-[90px]">
                            {profile.tenant?.name || branding.name || "Workspace"}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="my-2" />

                  {/* Profile Mode Switch (Switch as Employee / Switch as HR) */}
                  {canSwitchProfileMode && (
                    <div className="mb-2 rounded-xl border border-border/70 bg-muted/30 p-2 space-y-1.5">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          Profile Mode
                        </span>
                        <Badge variant="soft" className="text-[9px] py-0 h-4 px-1.5">
                          {profileMode === "employee" ? "Employee View" : "HR View"}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSwitchProfileMode("employee")}
                          className={cn(
                            "flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer",
                            profileMode === "employee"
                              ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                              : "bg-card text-foreground border-border/70 hover:bg-muted"
                          )}
                        >
                          <User className="size-3.5" />
                          <span>Switch as Employee</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSwitchProfileMode("hr")}
                          className={cn(
                            "flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer",
                            profileMode === "hr"
                              ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                              : "bg-card text-foreground border-border/70 hover:bg-muted"
                          )}
                        >
                          <Building2 className="size-3.5" />
                          <span>Switch as HR</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 2FA Security Status Indicator */}
                  <div className="px-2.5 py-1.5 rounded-xl bg-muted/40 border border-border/60 text-[11px] flex items-center justify-between mb-1">
                    <span className="font-semibold text-muted-foreground flex items-center gap-1.5">
                      <ShieldCheck className="size-3.5 text-primary" />
                      2FA Status
                    </span>
                    {profile.twoFactorEnabled ? (
                      <Link to="/me/profile">
                        <Badge variant="outline" className="text-[10px] font-bold py-0 h-4 px-1.5 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 cursor-pointer">
                          ● Enabled
                        </Badge>
                      </Link>
                    ) : (
                      <Link to="/me/profile">
                        <Badge variant="outline" className="text-[10px] font-bold py-0 h-4 px-1.5 border-amber-500/40 text-amber-600 bg-amber-500/10 hover:bg-amber-500/20 cursor-pointer">
                          ○ Setup Required
                        </Badge>
                      </Link>
                    )}
                  </div>

                  <DropdownMenuItem asChild>
                    <Link
                      to="/me/profile"
                      className="flex items-center gap-2.5 cursor-pointer py-1.5 text-xs font-medium rounded-lg hover:bg-muted/60 transition-colors"
                    >
                      <User className="size-3.5 text-muted-foreground" />
                      <span>Profile Settings</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/me/profile" className="flex items-center gap-2.5 cursor-pointer py-1.5 text-xs font-medium rounded-lg hover:bg-muted/60 transition-colors">
                      <ShieldCheck className="size-3.5 text-emerald-500" />
                      <span>Security &amp; 2FA</span>
                    </Link>
                  </DropdownMenuItem>

                  {/* Administration Options - Workspace Admins Only */}
                  {isWorkspaceAdmin && (
                    <>
                      <DropdownMenuItem asChild>
                        <Link to="/tenant/settings" className="flex items-center gap-2.5 cursor-pointer py-1.5 text-xs font-medium rounded-lg hover:bg-muted/60 transition-colors">
                          <Settings className="size-3.5 text-muted-foreground" />
                          <span>Workspace Settings</span>
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to="/subscription" className="flex items-center gap-2.5 cursor-pointer py-1.5 text-xs font-medium rounded-lg hover:bg-muted/60 transition-colors">
                          <CreditCard className="size-3.5 text-muted-foreground" />
                          <span>Subscription & Plan</span>
                        </Link>
                      </DropdownMenuItem>
                    </>
                  )}

                  {isImpersonating && (
                    <>
                      <DropdownMenuSeparator className="my-1" />
                      <DropdownMenuItem
                        onClick={handleLeaveImpersonation}
                        disabled={leavingImpersonation}
                        className="flex items-center gap-2.5 cursor-pointer py-2 text-amber-700 dark:text-amber-400 font-semibold rounded-lg hover:bg-amber-500/10 transition-colors"
                      >
                        <i className="ph-bold ph-arrow-u-up-left text-sm" />
                        <span>Back to Super Admin Panel</span>
                      </DropdownMenuItem>
                    </>
                  )}

                  {!isImpersonating && profile.roles?.includes("super_admin") && (
                    <>
                      <DropdownMenuSeparator className="my-1" />
                      <DropdownMenuItem asChild>
                        <Link to="/super" className="flex items-center gap-2.5 cursor-pointer py-2 text-purple-600 dark:text-purple-400 font-semibold rounded-lg hover:bg-muted/60 transition-colors">
                          <ShieldCheck className="size-4" />
                          <span>Super Admin Console</span>
                        </Link>
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator className="my-2" />
                  <DropdownMenuItem onClick={handleSignOut} className="flex items-center gap-2.5 cursor-pointer text-destructive focus:text-destructive py-2 rounded-lg hover:bg-destructive/10 transition-colors">
                    <LogOut className="size-4" />
                    <span>Log out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      {/* Main Page Wrapper */}
      <div className={cn("page-wrapper flex flex-col justify-between bg-background", isChatRoute && "chat-page-wrapper")}>
        <main id="main-content" tabIndex={-1} className={cn("content min-w-0 flex-1 bg-background outline-none", isChatRoute && "chat-page-content")}>
          {!isChatRoute && <CommonFlowHost />}
          {!isChatRoute && <PlatformBroadcastBanner />}
          {isSuperAdmin && !profile?.tenant_id && !isPlatformOrShared ? (
            <AccessDenied
              moduleName="Tenant Workspace"
              message="Platform Super Administrators are restricted from accessing tenant-only workspaces. Please switch to the Platform Super Admin Console or sign in with authorized tenant credentials."
            />
          ) : isIntegrationConfigRoute && !isAdminOrSuper ? (
            <AccessDenied
              moduleName="Integration Management"
              message="Your current user role does not have administrative permissions to configure workspace connectors."
            />
          ) : isTenantAdminOnlyRoute && !isTenantAdminAuthorized ? (
            <AccessDenied
              moduleName="Workspace Administration"
              message="Only Workspace Owners and authorized Tenant Administrators can access workspace administration controls."
            />
          ) : routeAddonRequirement && !isEntitlementsLoading && !isEntitled(routeAddonRequirement.addonSlug) ? (
            <AddonNotInstalled
              addonName={routeAddonRequirement.addonName}
              addonSlug={routeAddonRequirement.addonSlug}
              category={routeAddonRequirement.category}
              description={`Your workspace does not have active access to ${routeAddonRequirement.addonName}. It may be disabled by the Platform Super Admin or require installation from the Add-ons Marketplace.`}
            />
          ) : isCrmRoute && !isCrmEntitled ? (
            <CoreModuleLockedView moduleKey="crm" state={coreModuleMap.get("crm")} />
          ) : isPosRoute && !isPosEntitled ? (
            <CoreModuleLockedView moduleKey="commerce" state={coreModuleMap.get("commerce")} />
          ) : isFinanceRoute && !isFinanceEntitled ? (
            <CoreModuleLockedView moduleKey="finance" state={coreModuleMap.get("finance")} />
          ) : isProjectsRoute && !isProjectsEntitled ? (
            <CoreModuleLockedView moduleKey="projects" state={coreModuleMap.get("projects")} />
          ) : isSupportRoute && !isSupportEntitled ? (
            <CoreModuleLockedView moduleKey="support" state={coreModuleMap.get("support")} />
          ) : isHrmsAdminRoute && !isHrmsEntitled ? (
            <CoreModuleLockedView moduleKey="hrms" state={coreModuleMap.get("hrms")} />
          ) : (
            <CommonAppRouteGuard
              pathname={path}
              context={{
                portal:
                  isTenantAdmin || isSuperAdmin
                    ? "tenant"
                    : isHrAdmin || isRecruiter || isPayrollRole
                      ? "hr"
                      : isManager
                        ? "manager"
                        : "me",
                tenantId: profile?.tenant_id || null,
                isWorkspaceAdmin: isTenantAdmin || isSuperAdmin,
                isHrAdmin,
                isManager,
                permissions: profile?.permissions || [],
                deniedPermissions: profile?.deniedPermissions || [],
                isAddonActive: (slug: string) => isSuperAdmin || isEntitled(slug),
              }}
            >
              {children}
            </CommonAppRouteGuard>
          )}
        </main>
        {!isChatRoute && (
          <footer className="mt-auto py-3 px-6 border-t border-border-color/60 text-xs text-muted-foreground flex flex-col sm:flex-row items-center justify-between gap-2" data-testid="workspace-footer">
            <span data-testid="workspace-footer-text">
              {branding.footerText && !branding.footerText.includes("Apex HRMS") && !branding.footerText.includes("Persisted Forever")
                ? branding.footerText
                : (appConfig.footerText && !appConfig.footerText.includes("Apex HRMS") && !appConfig.footerText.includes("Persisted Forever")
                  ? appConfig.footerText
                  : `© ${new Date().getFullYear()} Webfamily Tech Solutions. All rights reserved.`)}
            </span>
            <span>{branding.name || appConfig.appName}</span>
          </footer>
        )}
      </div>

      {/* Mobile Sidebar Overlay */}
      <div
        className={cn("sidebar-overlay cursor-pointer", mobileOpen && "opened")}
        onClick={() => setMobileOpen(false)}
      />

      {/* ⌘K Global Search Dialog (Paydesk Live Global Search + Strictly RBAC-Scoped 9-Tier Fuzzy Pages) */}
      <CommandDialog
        open={searchOpen}
        onOpenChange={(open) => {
          setSearchOpen(open);
          if (!open) {
            setSearchQuery("");
            setDebouncedSearchQuery("");
            setSearchCategory("all");
          }
        }}
        commandProps={{ shouldFilter: false }}
      >
        <CommandInput
          value={searchQuery}
          onValueChange={setSearchQuery}
          placeholder={
            isEmployeeOnly
              ? "Search payslips, attendance, leaves, quick actions, pages..."
              : isClientOnly || isVendorOnly
                ? "Search portal pages and tools..."
                : "Search people, payslips, pay runs, quick actions, or pages..."
          }
        />
        {(() => {
          const SUPER_ONLY_URLS = ["/super", "/ban-ip-address", "/clear-cache", "/cronjob"];
          const sourceList = isEmployeeViewMode
            ? EMPLOYEE_SELF_SERVICE_SEARCH_ITEMS
            : isClientOnly
              ? CUSTOMER_SEARCH_ENTRIES.map((e) => ({ ...e, icon: Home }))
              : isVendorOnly
                ? VENDOR_SEARCH_ENTRIES.map((e) => ({ ...e, icon: Home }))
                : [...EMPLOYEE_SELF_SERVICE_SEARCH_ITEMS, ...filterSearchItems(ALL_SEARCH_ITEMS)];

          const seenUrls = new Set<string>();
          const roleScopedItems = sourceList.filter((i) => {
            if (seenUrls.has(i.url)) return false;

            // Never expose Super Admin pages to non-Super-Admin users
            if (!isSuperAdmin && (i.url.startsWith("/super") || SUPER_ONLY_URLS.includes(i.url))) {
              return false;
            }

            // Never expose Tenant Admin or Integration Config pages to non-Tenant-Admin users
            if (
              !isTenantAdmin &&
              !isSuperAdmin &&
              (i.url.startsWith("/tenant/") ||
                ["/integrations", "/shopify", "/google-workspace", "/tally-importer", "/whatsapp-alerts", "/razorpay-gateway", "/subscription", "/backup-restore", "/activity-logs", "/public-api", "/ai-configuration", "/ai-settings"].some(
                  (p) => i.url === p || i.url.startsWith(p + "/")
                ))
            ) {
              return false;
            }

            // HR-only admins (without Tenant/Super Admin) should not see Tenant infrastructure, billing, or add-on routes
            if (
              isHrAdmin &&
              !isTenantAdmin &&
              !isSuperAdmin &&
              (i.url.startsWith("/tenant/") ||
                i.url.startsWith("/addons/") ||
                i.url.startsWith("/smart-reports") ||
                i.url.startsWith("/smart-dashboard") ||
                i.url.startsWith("/hr/attendance/smart") ||
                i.url.startsWith("/hr/attendance/kiosk") ||
                i.url.startsWith("/hr/recruitment/preboarding") ||
                i.url.startsWith("/hr/lifecycle/exit-intelligence") ||
                i.url.startsWith("/hr/performance/appraisals") ||
                i.url.startsWith("/hr/performance/feedback") ||
                i.url.startsWith("/hr/talent/succession-skills") ||
                i.url.startsWith("/hr/payroll/compensation") ||
                i.url.startsWith("/hr/payroll/ewa") ||
                i.url.startsWith("/hr/benefits") ||
                i.url.startsWith("/hr/compliance/posh-calendar") ||
                i.url.startsWith("/hr/compliance/clra") ||
                i.url.startsWith("/hr/communications/whatsapp-bot") ||
                i.url.startsWith("/hr/engagement") ||
                i.url.startsWith("/hr/analytics/people-ai") ||
                i.url.startsWith("/hr/integrations/enterprise") ||
                i.url.startsWith("/hr/plant-operations") ||
                [
                  "/users",
                  "/subscription",
                  "/backup-restore",
                  "/settings/custom-domain",
                  "/strategy-studio",
                  "/ai-business-advisor",
                  "/okr",
                  "/biometric-sync",
                  "/custom-fields",
                  "/apps/integrations/all-apps",
                  "/marketplace",
                  "/tally-importer",
                  "/currencies",
                ].includes(i.url))
            ) {
              return false;
            }

            seenUrls.add(i.url);
            return true;
          });

          const q = searchQuery.trim().toLowerCase();
          const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

          const scoreItem = (item: (typeof roleScopedItems)[number]): number => {
            const title = item.title.toLowerCase();
            const url = item.url.toLowerCase();
            const urlClean = url.replace(/^\/+/, "");
            const group = item.group.toLowerCase();
            const titleWords = title.split(/[\s/&_-]+/).filter(Boolean);
            const urlSegments = urlClean.split(/[/_-]+/).filter(Boolean);

            if (title === q || url === q || urlClean === q) return 1000;
            if (title.startsWith(q)) return 850 + Math.max(0, 50 - (title.length - q.length));
            if (titleWords.includes(q) || urlSegments.includes(q)) return 700 + Math.max(0, 40 - title.length);
            if (titleWords.some((w) => w.startsWith(q)) || urlSegments.some((s) => s.startsWith(q))) {
              return 550 + Math.max(0, 30 - title.length);
            }
            if (title.includes(q)) return 400 + Math.max(0, 20 - title.indexOf(q));
            if (url.includes(q)) return 300;
            if (tokens.length > 1) {
              const haystack = `${title} ${url} ${group}`;
              if (tokens.every((t) => haystack.includes(t))) return 220;
            }
            if (group.includes(q)) return 150;
            if (q.length >= 2) {
              let qi = 0;
              for (let i = 0; i < title.length && qi < q.length; i++) {
                if (title[i] === q[qi]) qi++;
              }
              if (qi === q.length) return 60;
            }
            return 0;
          };

          const rankedPages = q
            ? roleScopedItems
                .map((item) => ({ item, score: scoreItem(item) }))
                .filter((entry) => entry.score > 0)
                .sort((a, b) => {
                  if (b.score !== a.score) return b.score - a.score;
                  if (a.item.title.length !== b.item.title.length) {
                    return a.item.title.length - b.item.title.length;
                  }
                  return a.item.title.localeCompare(b.item.title);
                })
            : [];

          // Live Paydesk entities (safely scoped by role)
          const peopleResults = !isClientOnly && !isVendorOnly ? liveSearchData.people || [] : [];
          const payslipResults = !isClientOnly && !isVendorOnly ? liveSearchData.payslips || [] : [];
          const runResults = !isEmployeeOnly && !isClientOnly && !isVendorOnly ? liveSearchData.runs || [] : [];

          // Merge live backend actions with canonical RBAC-scoped Paydesk shortcuts
          const baseQuickActions = isEmployeeOnly
            ? PAYDESK_EMPLOYEE_QUICK_ACTIONS
            : isClientOnly || isVendorOnly
              ? []
              : PAYDESK_ADMIN_QUICK_ACTIONS;

          const liveActions = (!isClientOnly && !isVendorOnly ? liveSearchData.actions || [] : []).filter((a) =>
            isEmployeeOnly ? a.href.startsWith("/me") || a.href.startsWith("/profile") : true
          );

          const seenActionHrefs = new Set<string>();
          const combinedActions = [
            ...liveActions.map((a) => ({
              id: a.id,
              label: a.label,
              subtitle: a.subtitle,
              href: a.href,
              category: a.category,
              icon: Zap,
            })),
            ...baseQuickActions,
          ].filter((a) => {
            const key = `${a.href}::${a.label.toLowerCase()}`;
            if (seenActionHrefs.has(key)) return false;
            seenActionHrefs.add(key);
            if (!q) return true;
            const hay = `${a.label} ${a.subtitle} ${a.category} ${a.href}`.toLowerCase();
            return tokens.every((t) => hay.includes(t));
          });

          const pageCount = q ? rankedPages.length : roleScopedItems.length;
          const peopleCount = peopleResults.length || liveSearchData.counts?.people || 0;
          const payslipCount = payslipResults.length || liveSearchData.counts?.payslips || 0;
          const runCount = isEmployeeOnly ? 0 : runResults.length || liveSearchData.counts?.runs || 0;
          const actionCount = combinedActions.length;
          const allCount = peopleCount + payslipCount + runCount + actionCount + pageCount;

          const categoryTabs: Array<{ key: GlobalSearchCategory; label: string; count: number }> =
            isClientOnly || isVendorOnly
              ? [
                  { key: "all", label: "All", count: pageCount },
                  { key: "pages", label: "Pages", count: pageCount },
                ]
              : [
                  { key: "all", label: "All", count: allCount },
                  { key: "people", label: "People", count: peopleCount },
                  { key: "payslips", label: "Payslips", count: payslipCount },
                  { key: "runs", label: "Pay runs", count: runCount },
                  { key: "actions", label: "Actions", count: actionCount },
                  { key: "pages", label: "Pages", count: pageCount },
                ];

          const closeAndGo = (href: string) => {
            setSearchOpen(false);
            setSearchQuery("");
            setDebouncedSearchQuery("");
            setSearchCategory("all");
            navigate({ to: href });
          };

          const closeAndRun = (fn: () => void) => {
            setSearchOpen(false);
            setSearchQuery("");
            setDebouncedSearchQuery("");
            setSearchCategory("all");
            fn();
          };

          const systemCommands = [
            {
              id: "sys-theme-dark",
              label: "Switch to Dark Mode",
              subtitle: "Instant View Transition circular reveal",
              keywords: "dark mode theme night appearance color scheme",
              icon: Moon,
              badge: "Theme",
              run: () => applyWorkspaceTheme("dark"),
            },
            {
              id: "sys-theme-light",
              label: "Switch to Light Mode",
              subtitle: "Instant View Transition circular reveal",
              keywords: "light mode theme day appearance color scheme",
              icon: Sun,
              badge: "Theme",
              run: () => applyWorkspaceTheme("light"),
            },
            {
              id: "sys-theme-system",
              label: "Follow System Theme",
              subtitle: "Match your operating system appearance automatically",
              keywords: "system auto theme os appearance",
              icon: Monitor,
              badge: "Theme",
              run: () => applyWorkspaceTheme("system"),
            },
            {
              id: "sys-fullwidth",
              label: fullView ? "Show Workspace Sidebar" : "Toggle Full-Width Workspace",
              subtitle: "Expand or collapse sidebar rail (⌘B)",
              keywords: "full width sidebar collapse layout expand",
              icon: Maximize2,
              badge: "Layout",
              run: () => setFullView((v) => !v),
            },
            ...(!isEmployeeOnly && !isClientOnly && !isVendorOnly
              ? [
                  {
                    id: "sys-board-recruitment",
                    label: "Open Recruitment Drag & Drop Board",
                    subtitle: "Move candidates smoothly across hiring stages",
                    keywords: "kanban drag drop board recruitment pipeline candidates",
                    icon: Kanban,
                    badge: "Board",
                    run: () => navigate({ to: "/hr/recruitment/pipeline" }),
                  },
                  {
                    id: "sys-board-tasks",
                    label: "Open Task Kanban Board",
                    subtitle: "Drag & drop tasks across sprint columns",
                    keywords: "kanban drag drop board tasks sprint project",
                    icon: LayoutGrid,
                    badge: "Board",
                    run: () => navigate({ to: "/projects?tab=tasks&view=kanban" }),
                  },
                ]
              : []),
          ].filter((cmd) => {
            if (!q) return true;
            const hay = `${cmd.label} ${cmd.subtitle} ${cmd.keywords} ${cmd.badge}`.toLowerCase();
            return tokens.every((t) => hay.includes(t));
          });

          const visibleRecentPages = !q
            ? recentPages
                .filter((rp) => rp.url !== path && roleScopedItems.some((item) => item.url === rp.url))
                .slice(0, 4)
            : [];

          const showSystemCommands =
            (searchCategory === "all" || searchCategory === "actions") && systemCommands.length > 0;
          const showPeople = (searchCategory === "all" || searchCategory === "people") && peopleResults.length > 0;
          const showPayslips = (searchCategory === "all" || searchCategory === "payslips") && payslipResults.length > 0;
          const showRuns = (searchCategory === "all" || searchCategory === "runs") && runResults.length > 0;
          const showActions = (searchCategory === "all" || searchCategory === "actions") && combinedActions.length > 0;
          const showPages = searchCategory === "all" || searchCategory === "pages";

          const exactPageMatches = rankedPages.filter((r) => r.score >= 850);
          const relevantPageMatches = rankedPages.filter((r) => r.score < 850);

          // Fix employee-only empty-query group filter mismatch + preserve all unique groups
          const preferredGroups = isEmployeeOnly
            ? [
                "Overview",
                "My Pay & Assets",
                "My Work & Time",
                "My Career & Growth",
                "My Communication & Docs",
                "My Files & Account",
                "Account",
              ]
            : isClientOnly
              ? [
                  "Customer Portal",
                  "Sales & Revenue",
                  "Project Management",
                  "Accounting & Finance",
                  "Support & Communication",
                  "Account",
                ]
              : isVendorOnly
                ? [
                    "Vendor Portal",
                    "Purchase & Inventory",
                    "Accounting & Finance",
                    "Support & Communication",
                    "Account",
                  ]
                : [
                    "HRM Suite",
                    "ERP Core",
                    "Sales & Finance",
                    "Overview",
                    "My Pay & Assets",
                    "My Work & Time",
                    "AI Center",
                    "Collaboration",
                    "Extensions",
                    "Platform",
                  ];

          const allUniqueGroups = Array.from(new Set(roleScopedItems.map((i) => i.group)));
          const orderedGroups = [
            ...preferredGroups,
            ...allUniqueGroups.filter((g) => !preferredGroups.includes(g)),
          ];

          const hasPageResults = showPages && (q ? rankedPages.length > 0 : roleScopedItems.length > 0);
          const hasAnyVisibleResults =
            showSystemCommands || showPeople || showPayslips || showRuns || showActions || hasPageResults;

          const renderPageRow = (item: (typeof roleScopedItems)[number], badgeLabel?: string) => (
            <CommandItem
              key={item.url}
              value={`page-${item.title} ${item.url} ${item.group}`}
              onSelect={() => closeAndGo(item.url)}
              className="flex items-center justify-between gap-2 cursor-pointer py-2 px-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <item.icon className="size-4 text-muted-foreground shrink-0" />
                <span className="font-medium text-sm truncate">{item.title}</span>
                {badgeLabel && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-primary/10 text-primary shrink-0">
                    {badgeLabel}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] text-muted-foreground/70 hidden sm:inline">{item.url}</span>
                <CornerDownLeft className="size-3 text-muted-foreground/60" />
              </div>
            </CommandItem>
          );

          const totalPeopleIndex = liveSearchData.totals?.employees ?? 0;
          const totalPayslipsIndex = liveSearchData.totals?.payslips ?? 0;

          return (
            <>
              {/* Category Filter Chips with live match counts */}
              <div className="flex items-center gap-1.5 px-3 py-2 border-b border-border/70 bg-muted/25 overflow-x-auto no-scrollbar">
                {categoryTabs.map((tab) => {
                  const isActive = searchCategory === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setSearchCategory(tab.key)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? "border-primary/40 bg-primary text-primary-foreground shadow-2xs"
                          : "border-border/70 bg-background text-muted-foreground hover:text-foreground hover:bg-muted/60"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold tabular-nums ${
                          isActive
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {tab.count > 99 ? "99+" : tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <CommandList className="max-h-[410px]">
                {liveRetailSearch && (liveRetailSearch.products?.length > 0 || liveRetailSearch.sales?.length > 0 || liveRetailSearch.customers?.length > 0) && (
                  <CommandGroup heading="Retail Products, Receipts & Customers">
                    {liveRetailSearch.products?.map((p) => (
                      <CommandItem
                        key={`ret-prod-${p.id}`}
                        value={`product-${p.name} ${p.sku}`}
                        onSelect={() => closeAndGo(p.url)}
                        className="flex items-center justify-between gap-2 cursor-pointer py-2 px-3"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600">SKU</span>
                          <span className="font-medium text-sm truncate">{p.name}</span>
                          <span className="text-[11px] font-mono text-muted-foreground">{p.sku}</span>
                        </div>
                        <span className="text-xs font-mono font-bold">{p.price}</span>
                      </CommandItem>
                    ))}
                    {liveRetailSearch.sales?.map((s) => (
                      <CommandItem
                        key={`ret-sale-${s.id}`}
                        value={`sale-${s.invoiceNo} ${s.customerName}`}
                        onSelect={() => closeAndGo(s.url)}
                        className="flex items-center justify-between gap-2 cursor-pointer py-2 px-3"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600">Sale</span>
                          <span className="font-mono font-bold text-xs">{s.invoiceNo}</span>
                          <span className="text-xs text-muted-foreground truncate">{s.customerName}</span>
                        </div>
                        <span className="text-xs font-mono font-bold">{s.total}</span>
                      </CommandItem>
                    ))}
                    {liveRetailSearch.customers?.map((c) => (
                      <CommandItem
                        key={`ret-cust-${c.id}`}
                        value={`customer-${c.name} ${c.phone || ""}`}
                        onSelect={() => closeAndGo(c.url)}
                        className="flex items-center justify-between gap-2 cursor-pointer py-2 px-3"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-600">Customer</span>
                          <span className="font-medium text-sm truncate">{c.name}</span>
                        </div>
                        <span className="text-[11px] text-muted-foreground">{c.phone || c.email || ""}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
                {isLiveSearchFetching && q && !showPeople && !showPayslips && !showRuns && (
                  <div className="space-y-2 p-3" aria-busy="true" aria-label="Loading live search results">
                    <div className="flex items-center gap-2.5 px-1">
                      <Skeleton className="size-7 rounded-full" />
                      <div className="flex-1 space-y-1.5">
                        <Skeleton className="h-3 w-36" />
                        <Skeleton className="h-2.5 w-24" />
                      </div>
                      <Skeleton className="h-5 w-14 rounded-md" />
                    </div>
                    <div className="flex items-center gap-2.5 px-1">
                      <Skeleton className="size-7 rounded-lg" />
                      <div className="flex-1 space-y-1.5">
                        <Skeleton className="h-3 w-44" />
                        <Skeleton className="h-2.5 w-28" />
                      </div>
                      <Skeleton className="h-5 w-16 rounded-md" />
                    </div>
                  </div>
                )}
                {!hasAnyVisibleResults ? (
                  <CommandEmpty>
                    {isLiveSearchFetching
                      ? "Searching workspace records..."
                      : searchQuery.trim()
                        ? `No matching ${searchCategory === "all" ? "results" : searchCategory} found for "${searchQuery}".`
                        : `Type to search ${searchCategory === "all" ? "people, payslips, pay runs, or pages" : searchCategory}...`}
                  </CommandEmpty>
                ) : (
                  <>
                    {/* RECENTLY VISITED */}
                    {visibleRecentPages.length > 0 && (searchCategory === "all" || searchCategory === "pages") && (
                      <CommandGroup heading="RECENTLY VISITED">
                        {visibleRecentPages.map((rp) => (
                          <CommandItem
                            key={`recent-${rp.url}`}
                            value={`recent-${rp.title}-${rp.url}`}
                            onSelect={() => closeAndGo(rp.url)}
                            className="flex items-center justify-between gap-2 cursor-pointer py-2 px-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <History className="size-3.5 text-primary shrink-0" />
                              <span className="font-medium text-sm truncate">{rp.title}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[10px] text-muted-foreground/70 hidden sm:inline">{rp.url}</span>
                              <CornerDownLeft className="size-3 text-muted-foreground/60" />
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}

                    {/* SYSTEM & APPEARANCE COMMANDS (Theme Switch, Layout & Drag-and-Drop Boards) */}
                    {showSystemCommands && (
                      <CommandGroup heading="SYSTEM & APPEARANCE">
                        {systemCommands.map((cmd) => {
                          const CmdIcon = cmd.icon;
                          return (
                            <CommandItem
                              key={cmd.id}
                              data-testid={cmd.id}
                              value={`system-${cmd.label} ${cmd.keywords}`}
                              onSelect={() => closeAndRun(cmd.run)}
                              className="flex items-center justify-between gap-2.5 cursor-pointer py-2 px-3"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                  <CmdIcon className="size-3.5" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-foreground truncate">{cmd.label}</p>
                                  <p className="text-[11px] text-muted-foreground truncate">{cmd.subtitle}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <Badge variant="soft" className="text-[9px] uppercase">
                                  {cmd.badge}
                                </Badge>
                                <CornerDownLeft className="size-3.5 text-muted-foreground/70" />
                              </div>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    )}
                    {/* PEOPLE */}
                    {showPeople && (
                      <CommandGroup heading="PEOPLE">
                        {peopleResults.map((person) => {
                          const metaLine = [person.role, person.department, person.code]
                            .filter(Boolean)
                            .join(" · ");
                          return (
                            <CommandItem
                              key={`person-${person.id}`}
                              value={`person-${person.id}-${person.name}`}
                              onSelect={() => closeAndGo(person.href || `/hr/employees/${person.id}`)}
                              className="flex items-center justify-between gap-2.5 cursor-pointer py-2 px-3"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[11px] font-bold">
                                  {getInitials(person.name)}
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-foreground truncate">{person.name}</p>
                                  {metaLine && (
                                    <p className="text-[11px] text-muted-foreground truncate">{metaLine}</p>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {person.salary !== null && person.salary !== undefined && (
                                  <span className="rounded-md border border-border/75 bg-muted/50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
                                    {formatCurrency(person.salary)}
                                  </span>
                                )}
                                <CornerDownLeft className="size-3.5 text-muted-foreground/70" />
                              </div>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    )}

                    {/* PAYSLIPS */}
                    {showPayslips && (
                      <CommandGroup heading="PAYSLIPS">
                        {payslipResults.map((slip) => (
                          <CommandItem
                            key={`payslip-${slip.id}`}
                            value={`payslip-${slip.id}-${slip.employeeName}-${slip.periodLabel}`}
                            onSelect={() =>
                              closeAndGo(
                                slip.href ||
                                  (isEmployeeOnly ? "/me/payroll/payslips" : "/hr/payroll/payslips")
                              )
                            }
                            className="flex items-center justify-between gap-2.5 cursor-pointer py-2 px-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                <Receipt className="size-3.5" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">
                                  {slip.employeeName}
                                </p>
                                <p className="text-[11px] text-muted-foreground truncate">
                                  {slip.periodLabel}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs font-semibold tabular-nums text-foreground">
                                {formatCurrency(slip.netSalary)}
                              </span>
                              <Badge variant={getStatusBadgeVariant(slip.status)} className="text-[10px] capitalize">
                                {String(slip.status || "issued").replace(/_/g, " ")}
                              </Badge>
                              <CornerDownLeft className="size-3.5 text-muted-foreground/70" />
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}

                    {/* PAY RUNS */}
                    {showRuns && (
                      <CommandGroup heading="PAY RUNS">
                        {runResults.map((run) => (
                          <CommandItem
                            key={`run-${run.id}`}
                            value={`run-${run.id}-${run.title}-${run.periodLabel}`}
                            onSelect={() => closeAndGo(run.href || `/hr/payroll/runs/${run.id}`)}
                            className="flex items-center justify-between gap-2.5 cursor-pointer py-2 px-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <Wallet className="size-3.5" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{run.title}</p>
                                <p className="text-[11px] text-muted-foreground truncate tabular-nums">
                                  {run.periodLabel} · {run.employeeCount} people
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs font-semibold tabular-nums text-foreground">
                                {formatCurrency(run.totalNet)}
                              </span>
                              <Badge variant={getStatusBadgeVariant(run.status)} className="text-[10px] capitalize">
                                {String(run.status || "draft").replace(/_/g, " ")}
                              </Badge>
                              <CornerDownLeft className="size-3.5 text-muted-foreground/70" />
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}

                    {/* QUICK ACTIONS */}
                    {showActions && (
                      <CommandGroup heading="QUICK ACTIONS">
                        {combinedActions.slice(0, searchCategory === "actions" ? 12 : 5).map((act) => {
                          const ActionIcon = act.icon;
                          return (
                            <CommandItem
                              key={`action-${act.id}-${act.href}`}
                              value={`action-${act.label} ${act.subtitle} ${act.href}`}
                              onSelect={() => closeAndGo(act.href)}
                              className="flex items-center justify-between gap-2.5 cursor-pointer py-2 px-3"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                  <ActionIcon className="size-3.5" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-foreground truncate">{act.label}</p>
                                  {act.subtitle && (
                                    <p className="text-[11px] text-muted-foreground truncate">{act.subtitle}</p>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <Badge variant="soft" className="text-[9px] uppercase">
                                  Action
                                </Badge>
                                <CornerDownLeft className="size-3.5 text-muted-foreground/70" />
                              </div>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    )}

                    {/* PAGES & MODULES (9-Tier Exact-Match-First Fuzzy Search or Grouped Defaults) */}
                    {showPages && (
                      q ? (
                        <>
                          {exactPageMatches.length > 0 && (
                            <CommandGroup heading="PAGES & MODULES · TOP MATCHES">
                              {exactPageMatches.map((entry) =>
                                renderPageRow(entry.item, entry.score >= 1000 ? "Exact" : "Top Match")
                              )}
                            </CommandGroup>
                          )}
                          {relevantPageMatches.length > 0 && (
                            <CommandGroup
                              heading={
                                exactPageMatches.length > 0
                                  ? "PAGES & MODULES · RELEVANT"
                                  : "PAGES & MODULES"
                              }
                            >
                              {relevantPageMatches.map((entry) => renderPageRow(entry.item))}
                            </CommandGroup>
                          )}
                        </>
                      ) : (
                        orderedGroups.map((group) => {
                          const items = roleScopedItems.filter((i) => i.group === group);
                          if (!items.length) return null;
                          return (
                            <CommandGroup key={group} heading={group}>
                              {items.map((item) => renderPageRow(item))}
                            </CommandGroup>
                          );
                        })
                      )
                    )}
                  </>
                )}
              </CommandList>

              {/* Paydesk Keyboard Legend & Live Index Status Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/75 bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-border/80 bg-background px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                      ↑↓
                    </kbd>
                    Move
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-border/80 bg-background px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                      ↵
                    </kbd>
                    Open
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-border/80 bg-background px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                      ⌘K
                    </kbd>
                    Toggle
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-border/80 bg-background px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                      Esc
                    </kbd>
                    Close
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 text-[11px] tabular-nums">
                  {isLiveSearchFetching ? (
                    <>
                      <Loader2 className="size-3 animate-spin text-primary" />
                      <span>Searching live index...</span>
                    </>
                  ) : !isClientOnly && !isVendorOnly && (totalPeopleIndex > 0 || totalPayslipsIndex > 0) ? (
                    <span>
                      Searching {totalPeopleIndex.toLocaleString("en-IN")} people,{" "}
                      {totalPayslipsIndex.toLocaleString("en-IN")} payslips
                    </span>
                  ) : (
                    <span>Searching {roleScopedItems.length} pages &amp; actions</span>
                  )}
                </div>
              </div>
            </>
          );
        })()}
      </CommandDialog>

      {/* Expiry Warning Popup (Dismissible with threshold persistence) */}
      {!isSuperAdmin && profile?.tenant_id && subscription?.expiresAt && !isExpired && !isSuspended && (
        <SubscriptionWarningPopup
          tenantId={profile.tenant_id}
          planName={subscription.planName}
          expiresAt={subscription.expiresAt}
          renewalUrl="/subscription"
        />
      )}

      {/* Persistent Footer-side Warning Bar */}
      {!isSuperAdmin && profile?.tenant_id && subscription?.expiresAt && !isExpired && !isSuspended && (
        <SubscriptionFooterBar
          planName={subscription.planName}
          expiresAt={subscription.expiresAt}
          renewalUrl="/subscription"
        />
      )}

      {/* AI Copilot Widget */}
      {!isChatRoute && <AICopilotWidget />}
    </div>
  );
}

