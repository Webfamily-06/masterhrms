'use client';

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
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
import { api } from "@/lib/api";
import { applyWorkspaceTheme } from "@/components/theme-toggle";
import {
  CUSTOMER_SEARCH_ENTRIES,
  VENDOR_SEARCH_ENTRIES,
} from "@/nav/partner-sidebars";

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
  { title: "HRM Dashboard", url: "/hr/dashboard", group: "ERP Core", icon: Home },
  { title: "HR Helpdesk", url: "/hr/helpdesk", group: "HRM Suite", icon: HelpCircle },
  { title: "Workflow Studio", url: "/workflows", group: "HRM Suite", icon: Workflow },
  { title: "Run Payroll", url: "/hr/payroll", group: "HRM Suite", icon: Wallet },
  { title: "People Pay (Salaries, Claims, Contractors & Payslips)", url: "/hr/payroll/people", group: "HRM Suite", icon: Users },
  { title: "Compliance & Tax (Filings, Registers & TDS)", url: "/hr/payroll/compliance", group: "HRM Suite", icon: ShieldCheck },
  { title: "Payroll Settings (Structures, Statutory & Banking)", url: "/hr/payroll/settings", group: "HRM Suite", icon: Settings },
  { title: "Deals Dashboard", url: "/deals-dashboard", group: "ERP Core", icon: Compass },
  { title: "Leads Dashboard", url: "/leads-dashboard", group: "ERP Core", icon: Users },
  { title: "Recruitment Dashboard", url: "/hr/recruitment/dashboard", group: "ERP Core", icon: Briefcase },
  { title: "Help Desk Dashboard", url: "/help-desk-dashboard", group: "ERP Core", icon: HelpCircle },
  { title: "Asset Dashboard", url: "/asset-dashboard", group: "ERP Core", icon: HardDrive },
  { title: "IT Admin Dashboard", url: "/it-admin-dashboard", group: "ERP Core", icon: SlidersHorizontal },
  { title: "Learning Analytics", url: "/learning-analytics", group: "ERP Core", icon: GraduationCap },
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
  { title: "Overtime Requests", url: "/hr/attendance/records", group: "HRM Suite", icon: Timer },
  { title: "Work From Home (WFH)", url: "/hr/attendance/regularizations", group: "HRM Suite", icon: Home },
  { title: "Promotions & Transfers", url: "/hr/lifecycle/promotions", group: "HRM Suite", icon: TrendingUp },
  { title: "Payroll Approvals", url: "/hr/payroll?tab=approvals", group: "HRM Suite", icon: ShieldCheck },
  { title: "Bulk Disbursements", url: "/hr/payroll?tab=disbursements", group: "HRM Suite", icon: Landmark },
  { title: "Payroll History & Runs", url: "/hr/payroll?tab=history", group: "HRM Suite", icon: Wallet },
  { title: "What-If Payroll Simulator", url: "/hr/payroll?tab=simulator", group: "HRM Suite", icon: TrendingUp },
  { title: "Accounting GL Mapping", url: "/hr/payroll/settings?tab=gl-payslip", group: "Sales & Finance", icon: FileSpreadsheet },
  { title: "Payroll Payslips", url: "/hr/payroll/people?tab=payslips-billing", group: "HRM Suite", icon: Receipt },
  { title: "Salary Structures", url: "/hr/payroll/settings?tab=structures", group: "HRM Suite", icon: Layers },
  { title: "Company Setup & Readiness", url: "/tenant/onboarding", group: "Platform", icon: Building2 },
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
  { title: "People Analytics & AI Copilot", url: "/hr/analytics/people-ai", group: "AI Center", icon: Sparkles },
  { title: "Enterprise Integrations Hub (Bank/Tally/SSO)", url: "/hr/integrations/enterprise", group: "Extensions", icon: Layers },
  { title: "Plant Operations (Gate, Canteen & PPE)", url: "/hr/plant-operations", group: "HRM Suite", icon: Building2 },
  { title: "Campus Hiring", url: "/hr/recruitment/candidates", group: "HRM Suite", icon: GraduationCap },
  { title: "Employee Referrals", url: "/hr/recruitment/referrals", group: "HRM Suite", icon: Gift },
  { title: "Training & LMS", url: "/hr/training/employee-trainings", group: "HRM Suite", icon: GraduationCap },
  { title: "Certification Tracking", url: "/hr/training/programs", group: "HRM Suite", icon: Award },
  { title: "Document Vault", url: "/hr/documents", group: "HRM Suite", icon: FolderLock },
  { title: "OKR & Goals", url: "/hr/performance/goals", group: "HRM Suite", icon: Target },
  { title: "Asset Management", url: "/hr/assets", group: "HRM Suite", icon: HardDrive },
  { title: "Resignations", url: "/hr/lifecycle/resignations", group: "HRM Suite", icon: UserX },
  { title: "Terminations", url: "/hr/lifecycle/terminations", group: "HRM Suite", icon: ShieldAlert },
  { title: "Awards & Recognitions", url: "/hr/awards", group: "HRM Suite", icon: Trophy },
  { title: "Disciplinary Warnings", url: "/hr/lifecycle/warnings", group: "HRM Suite", icon: ShieldAlert },
  { title: "Form Builder", url: "/forms", group: "HRM Suite", icon: FileSpreadsheet },
  { title: "Add-ons", url: "/tenant/addon", group: "Extensions", icon: Store },
  { title: "Google Workspace", url: "/google-workspace", group: "Extensions", icon: Sparkles },
  { title: "Tally Prime Importer", url: "/tally-importer", group: "Finance", icon: Layers },
  { title: "WhatsApp Alerts", url: "/whatsapp-alerts", group: "Extensions", icon: MessageSquare },
  { title: "Razorpay Gateway", url: "/razorpay-gateway", group: "Extensions", icon: CreditCard },
  { title: "Strategy Studio (SWOT/PESTEL)", url: "/strategy-studio", group: "Strategy", icon: Target },
  { title: "Company Notice Board", url: "/notice-board", group: "HRM Suite", icon: Megaphone },
  { title: "Internal Reminders", url: "/internal-reminders", group: "Extensions", icon: Bell },
  { title: "Two-Factor Authentication (Profile)", url: "/profile", group: "Platform", icon: ShieldCheck },
  { title: "Backup & Restore", url: "/backup-restore", group: "Platform", icon: Database },
  { title: "Activity Logs", url: "/activity-logs", group: "Platform", icon: History },
  { title: "Public REST API", url: "/public-api", group: "Extensions", icon: Code },
  { title: "Outbound Webhooks", url: "/addons/webhook/endpoints", group: "Extensions", icon: Webhook },
  { title: "AI Assistant", url: "/addons/ai-assistant/settings", group: "Extensions", icon: Bot },
  { title: "AI Document Studio", url: "/addons/ai-document/generate", group: "Extensions", icon: Sparkles },
  { title: "Suggestion Box", url: "/suggestion-box", group: "Extensions", icon: Lightbulb },
  { title: "SMS Gateway Integration", url: "/sms-gateway", group: "Extensions", icon: MessageSquare },
  { title: "Invoice & Receipt Templates", url: "/settings/invoice-templates", group: "Sales & Finance", icon: Receipt },
  { title: "Primary Custom Domain", url: "/settings/custom-domain", group: "Platform", icon: Globe },
  { title: "Custom Fields", url: "/custom-fields", group: "Platform", icon: SlidersHorizontal },
  { title: "Marketing Campaigns", url: "/campaigns", group: "CRM & Growth", icon: Megaphone },
  { title: "Subscription & Plan", url: "/subscription", group: "Platform", icon: CreditCard },
  { title: "Tenant Administration", url: "/tenant/dashboard", group: "Platform", icon: Building2 },
  { title: "Tenant Users & Access", url: "/tenant/users", group: "Platform", icon: Users },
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
  { id: "act-run-payroll", label: "Run Monthly Payroll", subtitle: "Start or resume this month's 3-step pay wizard", href: "/hr/payroll", category: "payroll", icon: Wallet },
  { id: "act-variable-inputs", label: "Upload Variable Inputs", subtitle: "Import bonuses, overtime & LOP adjustments", href: "/hr/payroll?step=1", category: "payroll", icon: UploadCloud },
  { id: "act-review-approvals", label: "Review Approvals", subtitle: "Sign off pending payroll & finance runs", href: "/hr/payroll?tab=approvals", category: "approvals", icon: ShieldCheck },
  { id: "act-add-employee", label: "Add Employee", subtitle: "Create employee profile & compensation record", href: "/hr/employees", category: "people", icon: UserCheck },
  { id: "act-export-bank", label: "Export Bank Files", subtitle: "Generate corporate bank payout files", href: "/hr/payroll?tab=disbursements", category: "payroll", icon: Landmark },
  { id: "act-hr-helpdesk", label: "Open HR Helpdesk", subtitle: "Resolve employee HR & payroll support tickets", href: "/hr/helpdesk", category: "helpdesk", icon: HelpCircle },
  { id: "act-workflows", label: "Workflow Studio", subtitle: "Build HR automation & approval rules", href: "/workflows", category: "automation", icon: Workflow },
  { id: "act-gl-sync", label: "Accounting GL Sync", subtitle: "Preview & post payroll journal vouchers", href: "/hr/payroll/settings?tab=gl-payslip", category: "finance", icon: FileSpreadsheet },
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

export interface WorkspaceCommandDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  path: string;
  tenantId?: string | null;
  isSuperAdmin: boolean;
  isTenantAdmin: boolean;
  isHrAdmin: boolean;
  isEmployeeOnly: boolean;
  isEmployeeViewMode: boolean;
  isClientOnly: boolean;
  isVendorOnly: boolean;
  fullView: boolean;
  onToggleFullView: () => void;
  recentPages: Array<{ url: string; title: string }>;
  filterSearchItems: <T extends { url: string }>(items: T[]) => T[];
  onNavigate: (href: string) => void;
}

export function WorkspaceCommandDialog({
  open,
  onOpenChange,
  path,
  tenantId,
  isSuperAdmin,
  isTenantAdmin,
  isHrAdmin,
  isEmployeeOnly,
  isEmployeeViewMode,
  isClientOnly,
  isVendorOnly,
  fullView,
  onToggleFullView,
  recentPages,
  filterSearchItems,
  onNavigate,
}: WorkspaceCommandDialogProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState<GlobalSearchCategory>("all");

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery, open]);

  const canQueryLiveGlobalSearch = Boolean(open && tenantId && !isClientOnly && !isVendorOnly);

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

    if (!isSuperAdmin && (i.url.startsWith("/super") || SUPER_ONLY_URLS.includes(i.url))) {
      return false;
    }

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

    if (
      isHrAdmin &&
      !isTenantAdmin &&
      !isSuperAdmin &&
      (i.url.startsWith("/tenant/") ||
        i.url.startsWith("/addons/") ||
        i.url.startsWith("/smart-reports") ||
        i.url.startsWith("/smart-dashboard") ||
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

  const peopleResults = !isClientOnly && !isVendorOnly ? liveSearchData.people || [] : [];
  const payslipResults = !isClientOnly && !isVendorOnly ? liveSearchData.payslips || [] : [];
  const runResults = !isEmployeeOnly && !isClientOnly && !isVendorOnly ? liveSearchData.runs || [] : [];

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
    onOpenChange(false);
    setSearchQuery("");
    setDebouncedSearchQuery("");
    setSearchCategory("all");
    onNavigate(href);
  };

  const closeAndRun = (fn: () => void) => {
    onOpenChange(false);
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
      run: onToggleFullView,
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
            run: () => onNavigate("/hr/recruitment/pipeline"),
          },
          {
            id: "sys-board-tasks",
            label: "Open Task Kanban Board",
            subtitle: "Drag & drop tasks across sprint columns",
            keywords: "kanban drag drop board tasks sprint project",
            icon: LayoutGrid,
            badge: "Board",
            run: () => onNavigate("/projects?tab=tasks&view=kanban"),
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
    <CommandDialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (!nextOpen) {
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

            {showPayslips && (
              <CommandGroup heading="PAYSLIPS">
                {payslipResults.map((slip) => (
                  <CommandItem
                    key={`payslip-${slip.id}`}
                    value={`payslip-${slip.id}-${slip.employeeName}-${slip.periodLabel}`}
                    onSelect={() =>
                      closeAndGo(
                        slip.href ||
                          (isEmployeeOnly ? "/me/payroll/payslips" : "/hr/payroll/people?tab=payslips-billing")
                      )
                    }
                    className="flex items-center justify-between gap-2.5 cursor-pointer py-2 px-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        <Receipt className="size-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{slip.employeeName}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{slip.periodLabel}</p>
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

            {showPages &&
              (q ? (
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
              ))}
          </>
        )}
      </CommandList>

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
    </CommandDialog>
  );
}
