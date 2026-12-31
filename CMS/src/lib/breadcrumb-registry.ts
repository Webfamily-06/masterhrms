/**
 * MASTERHRMS — Authoritative Breadcrumb Registry & Route Hierarchy Engine
 * 
 * Provides consistent, accessible breadcrumb paths across all application portals:
 * - Flat ERP/HRM Workspace routes (_app)
 * - HR Operations Portal (/hr/*)
 * - Employee Self-Service Portal (/me/*)
 * - Super Admin Portal (/super/*)
 * - Tenant Administration Portal (/tenant/*)
 */

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

/**
 * Human-readable title formatter for path segments (e.g., "candidate-onboarding" -> "Candidate Onboarding")
 */
export function formatSegmentLabel(segment: string): string {
  if (!segment) return "";
  const specialCases: Record<string, string> = {
    hr: "HRM",
    me: "Employee Portal",
    sa: "Super Admin",
    super: "Super Admin",
    crm: "CRM",
    pos: "POS",
    ats: "ATS",
    lms: "LMS",
    kpi: "KPI",
    okr: "OKR",
    api: "API",
    sms: "SMS",
    dlt: "DLT",
    ocr: "AI OCR",
    wac: "WAC",
    sso: "SSO",
    "2fa": "Two-Factor Auth",
    gst: "GST",
    einvoice: "E-Invoice",
    zatca: "ZATCA",
    peppol: "PEPPOL",
    po: "Purchase Orders",
    rfq: "Request for Quotes",
  };

  const lower = segment.toLowerCase();
  if (specialCases[lower]) return specialCases[lower];

  return segment
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Authoritative static breadcrumbs for top-level and flat _app routes
 */
export const ROUTE_BREADCRUMBS: Record<string, BreadcrumbItem[]> = {
  // Dashboards & Overviews
  "/": [{ label: "Dashboard" }],
  "/dashboard": [{ label: "Dashboard" }],
  "/hrm-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Admin Dashboard" }],
  "/crm-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "CRM", href: "/crm-dashboard" }, { label: "CRM Dashboard" }],
  "/deals-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "CRM", href: "/crm-dashboard" }, { label: "Deals Dashboard" }],
  "/leads-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "CRM", href: "/crm-dashboard" }, { label: "Leads Dashboard" }],
  "/sales-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Sales & CRM", href: "/crm-dashboard" }, { label: "Sales Analytics" }],
  "/finance-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/finance-dashboard" }, { label: "Finance Dashboard" }],
  "/pos-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "POS & Retail", href: "/pos-dashboard" }, { label: "POS Dashboard" }],
  "/inventory-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Inventory", href: "/inventory-dashboard" }, { label: "Inventory Dashboard" }],
  "/procurement-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Inventory", href: "/inventory-dashboard" }, { label: "Procurement Dashboard" }],
  "/payroll-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Payroll", href: "/hr/payroll/dashboard" }, { label: "Payroll Dashboard" }],
  "/hr/payroll/dashboard": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Payroll", href: "/hr/payroll/runs" }, { label: "Payroll Dashboard" }],
  "/recruitment-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Recruitment", href: "/hr/recruitment/dashboard" }, { label: "Recruitment Dashboard" }],
  "/hr/recruitment/dashboard": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Recruitment", href: "/hr/recruitment/job-postings" }, { label: "Recruitment Dashboard" }],
  "/project-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Projects", href: "/projects" }, { label: "Project Dashboard" }],
  "/asset-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "IT & Assets", href: "/assets" }, { label: "Asset Dashboard" }],
  "/it-admin-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "IT & Assets", href: "/assets" }, { label: "IT Admin Dashboard" }],
  "/learning-analytics": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Training", href: "/training" }, { label: "Learning Analytics" }],
  "/support-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Support", href: "/support" }, { label: "Support Dashboard" }],
  "/help-desk-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Help Desk", href: "/helpdesk" }, { label: "Help Desk Dashboard" }],
  "/client-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Client Portal" }],
  "/analytics": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Analytics Overview" }],

  // Finance & Accounting
  "/accounting": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/finance-dashboard" }, { label: "Advanced Accounting & Ledger" }],
  "/invoices": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/finance-dashboard" }, { label: "Sales Invoices & Billing" }],
  "/invoice/create": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/finance-dashboard" }, { label: "Invoices", href: "/invoices" }, { label: "Create Invoice" }],
  "/recurring-invoices": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/finance-dashboard" }, { label: "Recurring Invoices" }],
  "/budgets": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/finance-dashboard" }, { label: "Budgets & Expenses" }],
  "/taxes": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/finance-dashboard" }, { label: "Tax Rates & Rules" }],
  "/currencies": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/finance-dashboard" }, { label: "Multi-Currency Rates" }],
  "/expenses": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/finance-dashboard" }, { label: "Expense Claims" }],
  "/expenses-report": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/finance-dashboard" }, { label: "Expense Reports" }],
  "/payment-report": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/finance-dashboard" }, { label: "Payment Reports" }],
  "/invoice-report": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/finance-dashboard" }, { label: "Invoice Reports" }],

  // Point of Sale & Inventory
  "/pos": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "POS & Retail", href: "/pos-dashboard" }, { label: "Point of Sale Register" }],
  "/products": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Inventory", href: "/inventory-dashboard" }, { label: "Products & Services" }],
  "/purchases": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Inventory", href: "/inventory-dashboard" }, { label: "Purchases & Orders" }],
  "/transfers": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Inventory", href: "/inventory-dashboard" }, { label: "Stock Transfers" }],
  "/adjustments": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Inventory", href: "/inventory-dashboard" }, { label: "Stock Adjustments" }],
  "/suppliers": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Inventory", href: "/inventory-dashboard" }, { label: "Suppliers & Vendors" }],
  "/returns": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Inventory", href: "/inventory-dashboard" }, { label: "Sales & Purchase Returns" }],

  // CRM & Sales
  "/crm": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "CRM & Sales", href: "/crm-dashboard" }, { label: "Sales Hub" }],
  "/contacts": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "CRM & Sales", href: "/crm-dashboard" }, { label: "Contacts Directory" }],
  "/companies": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "CRM & Sales", href: "/crm-dashboard" }, { label: "Corporate Accounts" }],
  "/clients": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "CRM & Sales", href: "/crm-dashboard" }, { label: "Clients Directory" }],
  "/pipeline": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "CRM & Sales", href: "/crm-dashboard" }, { label: "Sales Pipeline" }],
  "/proposals": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "CRM & Sales", href: "/crm-dashboard" }, { label: "Proposals & Quotes" }],
  "/campaigns": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "CRM & Sales", href: "/crm-dashboard" }, { label: "Marketing Campaigns" }],

  // Projects & Tasks
  "/projects": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Projects", href: "/project-dashboard" }, { label: "Projects Directory" }],
  "/tasks": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Projects", href: "/projects" }, { label: "Tasks List" }],
  "/task-board": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Projects", href: "/projects" }, { label: "Task Board" }],
  "/project-report": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Projects", href: "/projects" }, { label: "Project Reports" }],

  // HRM & Workforce
  "/hrm": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite" }],
  "/employees": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Employee Directory" }],
  "/employee-details": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Employees", href: "/employees" }, { label: "Employee Profile" }],
  "/manager-hub": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Manager Hub & Approvals" }],
  "/attendance": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Attendance & Timesheets" }],
  "/attendance-employee": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Employee Attendance" }],
  "/shifts": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Shifts & Scheduling" }],
  "/shift-swap-requests": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Shift Swap Requests" }],
  "/overtime": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Overtime Requests" }],
  "/holidays": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Holiday Calendar" }],
  "/timesheets": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Timesheets" }],
  "/payroll": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Payroll Processing" }],
  "/hr/payroll/compensation": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Payroll", href: "/hr/payroll/dashboard" }, { label: "Compensation Planning" }],
  "/hr/payroll/settings": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Payroll", href: "/hr/payroll" }, { label: "Statutory & Payroll Settings" }],
  "/payslip-report": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Payroll", href: "/payroll" }, { label: "Payslip Reports" }],
  "/employee-payslips": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Employee Payslips" }],
  "/provident-fund": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Provident Fund" }],
  "/recruitment": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Recruitment & ATS" }],
  "/campus-hiring": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Campus Hiring" }],
  "/referrals": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Employee Referrals" }],
  "/leave": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Leave Management" }],
  "/leave-report": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Leave Reports" }],
  "/work-from-home": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Work From Home" }],
  "/departments": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Departments" }],
  "/designations": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Designations" }],
  "/promotions": [{ label: "Dashboard", href: "/pos-dashboard" }, { label: "POS & Retail", href: "/pos" }, { label: "Promotions & Coupons" }],
  "/resignation": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Resignations" }],
  "/termination": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Terminations" }],
  "/employee-transfers": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Employee Transfers" }],
  "/warnings": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Disciplinary Warnings" }],
  "/awards": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Awards & Recognitions" }],
  "/probation": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Probation Tracking" }],
  "/notice-period-tracker": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Notice Period Tracker" }],
  "/offboarding": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Offboarding Workflow" }],
  "/training": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Training Academy & LMS" }],
  "/performance-indicator": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Performance Indicators" }],
  "/performance-appraisal": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Appraisals" }],
  "/performance-review": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Performance Reviews" }],
  "/hr/performance/appraisals": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Performance", href: "/hr/performance/reviews" }, { label: "Appraisal Cycles & 9-Box" }],
  "/hr/performance/feedback": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Performance", href: "/hr/performance/reviews" }, { label: "Continuous Feedback" }],
  "/me/performance/appraisals": [{ label: "Employee Portal", href: "/me/dashboard" }, { label: "Performance", href: "/me/performance/reviews" }, { label: "My Appraisals & 360°" }],
  "/hr/recruitment/preboarding": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Recruitment", href: "/hr/recruitment/dashboard" }, { label: "Pre-boarding & KYC/BGV" }],
  "/hr/attendance/smart": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Attendance", href: "/hr/attendance/records" }, { label: "Smart Attendance & Selfie" }],
  "/hr/attendance/kiosk": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Attendance", href: "/hr/attendance/smart" }, { label: "Shop-Floor Kiosk Mode" }],
  "/me/attendance/smart": [{ label: "Employee Portal", href: "/me/dashboard" }, { label: "Attendance", href: "/me/attendance/records" }, { label: "Smart Selfie & Field Punch" }],
  "/hr/communications/whatsapp-bot": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Communications", href: "/hr/meetings" }, { label: "WhatsApp ESS Bot" }],
  "/me/whatsapp-assistant": [{ label: "Employee Portal", href: "/me/dashboard" }, { label: "WhatsApp HR Assistant" }],
  "/hr/engagement": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Engagement Suite" }],
  "/me/engagement": [{ label: "Employee Portal", href: "/me/dashboard" }, { label: "Engagement & Peer Kudos" }],
  "/hr/benefits": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Payroll", href: "/hr/payroll/dashboard" }, { label: "Benefits, NPS & ESOP" }],
  "/me/benefits": [{ label: "Employee Portal", href: "/me/dashboard" }, { label: "My Benefits & ESOPs" }],
  "/hr/compliance/posh-calendar": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Compliance", href: "/hr/payroll/forms" }, { label: "POSH & Statutory Calendar" }],
  "/me/posh": [{ label: "Employee Portal", href: "/me/dashboard" }, { label: "POSH Safe Workplace" }],
  "/hr/lifecycle/exit-intelligence": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Lifecycle", href: "/hr/lifecycle/exits" }, { label: "Exit 2.0 & Alumni" }],
  "/hr/compliance/clra": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Compliance", href: "/hr/payroll/forms" }, { label: "Contract Labour (CLRA)" }],
  "/hr/talent/succession-skills": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Performance", href: "/hr/performance/reviews" }, { label: "Succession & Skills Matrix" }],
  "/me/career-skills": [{ label: "Employee Portal", href: "/me/dashboard" }, { label: "Performance", href: "/me/performance/reviews" }, { label: "My Skills & Career" }],
  "/hr/payroll/ewa": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Payroll", href: "/hr/payroll/dashboard" }, { label: "Earned Wage Access (EWA)" }],
  "/hr/analytics/people-ai": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Analytics", href: "/hr/reports/headcount" }, { label: "People Analytics & AI Copilot" }],
  "/hr/integrations/enterprise": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Add-ons & Integrations", href: "/tenant/addon" }, { label: "Enterprise Integrations Hub" }],
  "/hr/plant-operations": [{ label: "Dashboard", href: "/hr/dashboard" }, { label: "Operations", href: "/hr/attendance/records" }, { label: "Plant Operations" }],
  "/okr": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "HRM Suite", href: "/hr/dashboard" }, { label: "Objectives & Key Results" }],

  // Extensions & Add-ons
  "/marketplace": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Extensions", href: "/tenant/addon" }, { label: "Add-ons Marketplace" }],
  "/tenant/addon": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Workspace", href: "/tenant/dashboard" }, { label: "Add-ons Marketplace" }],
  "/tenant/addons": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Workspace", href: "/tenant/dashboard" }, { label: "Add-ons Marketplace" }],

  // E-Commerce Standalone Module
  "/integrations": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "E-Commerce", href: "/integrations" }, { label: "WooCommerce Sync" }],
  "/shopify": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "E-Commerce", href: "/shopify" }, { label: "Shopify Sync" }],
  "/google-workspace": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Extensions", href: "/marketplace" }, { label: "Google Workspace" }],
  "/tally-importer": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Finance", href: "/accounting" }, { label: "TallyPrime XML Bridge" }],
  "/whatsapp-alerts": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Extensions", href: "/marketplace" }, { label: "WhatsApp Business Alerts" }],
  "/razorpay-gateway": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Extensions", href: "/marketplace" }, { label: "Razorpay Gateway" }],
  "/biometric": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Time & Attendance", href: "/attendance" }, { label: "Biometric Hardware Sync" }],
  "/biometric-sync": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Time & Attendance", href: "/attendance" }, { label: "Biometric Hardware Sync" }],
  "/strategy-studio": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Strategy", href: "/strategy-studio" }, { label: "Strategy Studio" }],
  "/sms-gateway": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Extensions", href: "/marketplace" }, { label: "SMS Gateway" }],

  // AI Center
  "/ai": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "AI Center", href: "/ai" }, { label: "AI Hub & Copilot" }],
  "/ai-attendance-insights": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "AI Center", href: "/ai" }, { label: "Attendance Insights" }],
  "/ai-payroll-forecast": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "AI Center", href: "/ai" }, { label: "Payroll Forecast" }],
  "/ai-hiring-forecast": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "AI Center", href: "/ai" }, { label: "Hiring Forecast" }],
  "/ai-team-performance-insights": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "AI Center", href: "/ai" }, { label: "Team Performance" }],
  "/ai-configuration": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "AI Center", href: "/ai" }, { label: "AI Configuration" }],
  // Smart Dashboard Analytics Pages
  "/smart-dashboard": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Dashboard Analytics" }],
  "/smart-dashboard/financial": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Dashboard", href: "/smart-dashboard" }, { label: "Financial Analytics" }],
  "/smart-dashboard/sales": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Dashboard", href: "/smart-dashboard" }, { label: "Sales & Customer Analytics" }],
  "/smart-dashboard/operational": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Dashboard", href: "/smart-dashboard" }, { label: "Operational Analytics" }],

  // Smart Reports Catalogue & Independent Pages
  "/smart-reports": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Reports" }],
  "/smart-reports/attendance-summary": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Reports", href: "/smart-reports" }, { label: "Attendance Summary Report" }],
  "/smart-reports/payroll-sheet": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Reports", href: "/smart-reports" }, { label: "Payroll Sheet Report" }],
  "/smart-reports/leave-report": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Reports", href: "/smart-reports" }, { label: "Leave Utilization Report" }],
  "/smart-reports/sales-invoice": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Reports", href: "/smart-reports" }, { label: "Sales Invoice Summary Report" }],
  "/smart-reports/purchase-invoice": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Reports", href: "/smart-reports" }, { label: "Purchase Invoice Summary Report" }],
  "/smart-reports/deal-pipeline": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Reports", href: "/smart-reports" }, { label: "Deal Pipeline Report" }],
  "/smart-reports/product-stock": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Reports", href: "/smart-reports" }, { label: "Product Stock Inventory Report" }],
  "/smart-reports/project-progress": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Smart Reports", href: "/smart-reports" }, { label: "Project Progress Report" }],

  // AI Business Advisor
  "/ai-business-advisor": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "AI Center", href: "/ai" }, { label: "AI Business Advisor" }],
  "/ai-settings": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "AI Center", href: "/ai" }, { label: "AI Settings" }],
  "/ai-writer": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "AI Center", href: "/ai" }, { label: "AI Content Generation Studio" }],
  "/ai-ocr": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "AI Center", href: "/ai" }, { label: "AI Invoice OCR Reader" }],

  // Settings & System
  "/settings": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Workspace Settings" }],
  "/settings/custom-domain": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Custom Domain" }],
  "/settings/invoice-templates": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Invoice & Receipt Templates" }],
  "/custom-fields": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Custom Fields" }],
  "/users": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Users & Roles" }],
  "/subscription": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Plan & Subscription" }],
  "/backup-restore": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Backup & Restore" }],
  "/activity-logs": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Activity Logs" }],
  "/internal-reminders": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Internal Reminders" }],
  "/public-api": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Developer Public API" }],
  "/notice-board": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Workforce", href: "/hrm-dashboard" }, { label: "Notice Board" }],
  "/outbound-webhooks": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Outbound Webhooks" }],
  "/ban-ip-address": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Ban IP Address" }],
  "/clear-cache": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "System Cache & Maintenance" }],
  "/cronjob": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Cronjob Management" }],
  "/docs": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Documentation Portal" }],
  "/developer": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Settings", href: "/settings" }, { label: "Developer API Console" }],
  "/assets": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "IT & Hardware", href: "/asset-dashboard" }, { label: "Asset Management" }],
  "/forms": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Compliance", href: "/hrm-dashboard" }, { label: "Statutory Forms" }],
  "/workflows": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Automation", href: "/workflows" }, { label: "Workflows Engine" }],
  "/workspace": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Workspace Overview" }],
  "/profile": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "User Profile" }],
  "/documents": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Document Vault" }],
  "/chat": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Collaboration", href: "/chat" }, { label: "Chat" }],
  "/calendar": [{ label: "Apps", href: "/calendar" }, { label: "Workspace Calendar" }],
  "/hr/calendar": [{ label: "Home", href: "/hr/dashboard" }, { label: "Apps", href: "/hr/calendar" }, { label: "Workspace Calendar" }],
  "/apps/calendar": [{ label: "Home", href: "/hr/dashboard" }, { label: "Applications", href: "/apps/calendar" }, { label: "Workspace Calendar" }],
  "/notes": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Collaboration", href: "/notes" }, { label: "Personal Notes" }],
  "/todo": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Collaboration", href: "/todo" }, { label: "To-Do List" }],
  "/email": [{ label: "Home", href: "/me/dashboard" }, { label: "Apps", href: "/email" }, { label: "Mail Inbox" }],
  "/settings/email-accounts": [{ label: "Home", href: "/me/dashboard" }, { label: "Mail", href: "/email" }, { label: "Email Accounts" }],
  "/media": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Collaboration", href: "/media" }, { label: "Media Library" }],
  "/helpdesk": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Support", href: "/helpdesk" }, { label: "Help Desk" }],
  "/support": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Support", href: "/support" }, { label: "Platform Support" }],
  "/call-history": [{ label: "Dashboard", href: "/hrm-dashboard" }, { label: "Call History" }],

  // Super Admin Console Direct Routes (Canonical 100% coverage)
  "/super": [{ label: "Super Admin", href: "/super" }, { label: "Console Overview" }],
  "/super/analytics": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Platform Analytics & Telemetry" }],
  "/super/tenants": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Tenant Workspaces" }],
  "/super/modules": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Core Modules" }],
  "/super/tenant-usage-metrics": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Tenant Usage Metrics" }],
  "/super/plans": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Subscription Plans" }],
  "/super/transactions": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Purchase Transactions" }],
  "/super/coupons": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Discount Coupons" }],
  "/super/referrals": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Referral Program" }],
  "/super/users": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Platform Users" }],
  "/super/roles": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Roles & RBAC Matrix" }],
  "/super/compliance": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Statutory Compliance & Rules" }],
  "/super/profile": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "My Profile & Security" }],
  "/super/cms": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Pages Manager" }],
  "/super/cms/new": [{ label: "Home", href: "/super" }, { label: "Pages Manager", href: "/super/cms" }, { label: "Create Page" }],
  "/super/blogs": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Blog Studio" }],
  "/super/blogs/new": [{ label: "Home", href: "/super" }, { label: "Blog Studio", href: "/super/blogs" }, { label: "Create Blog" }],
  "/super/blogs/categories": [{ label: "Home", href: "/super" }, { label: "Blog Studio", href: "/super/blogs" }, { label: "Blog Categories" }],
  "/super/blogs/tags": [{ label: "Home", href: "/super" }, { label: "Blog Studio", href: "/super/blogs" }, { label: "Blog Tags" }],
  "/super/enquiries": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Contact & Demo Enquiries" }],
  "/super/case-studies": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Customer Case Studies" }],
  "/super/files": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Media & File Manager" }],
  "/super/files/storage": [{ label: "Home", href: "/super" }, { label: "Media & Files", href: "/super/files" }, { label: "Storage & R2 Buckets" }],
  "/super/marketplace": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Addons Marketplace" }],
  "/super/integrations": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "App Integrations" }],
  "/super/domains": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Custom Domains" }],
  "/super/domains/documentation": [{ label: "Home", href: "/super" }, { label: "Custom Domains", href: "/super/domains" }, { label: "Domain Documentation" }],
  "/super/support": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Support Ticket Desk" }],
  "/super/agents": [{ label: "Home", href: "/super" }, { label: "Support Desk", href: "/super/support" }, { label: "Support Agents" }],
  "/super/sla-policies": [{ label: "Home", href: "/super" }, { label: "Support Desk", href: "/super/support" }, { label: "SLA Policies" }],
  "/super/escalation-rules": [{ label: "Home", href: "/super" }, { label: "Support Desk", href: "/super/support" }, { label: "Escalation Rules" }],
  "/super/email-templates": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "System Email Templates" }],
  "/super/whatsapp-templates": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "WhatsApp Templates Studio" }],
  "/super/notifications": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Broadcast Alerts" }],
  "/super/bug-reports": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Bug Reports" }],
  "/super/settings": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Platform Settings" }],
  "/super/app-versions": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "App Versions & Store" }],
  "/super/audit-logs": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Audit Logs" }],
  "/super/languages": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Localization & Languages" }],
  "/super/backup": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Database Backup & Disaster Recovery" }],
  "/super/developer": [{ label: "Home", href: "/super" }, { label: "Super Admin", href: "/super" }, { label: "Developer Portal & API Docs" }],

  // Tenant Portal Direct Routes
  "/tenant": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Administration" }],
  "/tenant/dashboard": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "Command Center" }],
  "/tenant/billing": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "Billing & Invoices" }],
  "/tenant/company-profile": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "Company Profile" }],
  "/tenant/data": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "Data Management & Export" }],
  "/tenant/domain": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "Custom Domain & DNS" }],
  "/tenant/integrations": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "Connected Integrations" }],
  "/tenant/whatsapp-onboarding": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "WhatsApp Business Onboarding" }],
  "/tenant/roles": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "Roles & Permissions" }],
  "/tenant/settings": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "General Workspace Settings" }],
  "/tenant/hrm-setup": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "HRM Setup" }],
  "/tenant/mail-templates": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "Mail Templates" }],
  "/tenant/subscription": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "Active Subscription Plan" }],
  "/tenant/support": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "Support & Help Desk" }],
  "/tenant/users": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "Tenant Workspace Users" }],
  "/tenant/audit-logs": [{ label: "Home", href: "/tenant/dashboard" }, { label: "Tenant Management", href: "/tenant/dashboard" }, { label: "Audit Logs & Compliance Ledger" }],

  // Employee Self-Service Portal Direct Routes (Employee Perspective)
  "/me": [{ label: "Home", href: "/me/dashboard" }, { label: "My Dashboard" }],
  "/me/dashboard": [{ label: "Home", href: "/me/dashboard" }, { label: "My Dashboard" }],
  "/me/calendar": [{ label: "Home", href: "/me/dashboard" }, { label: "My Calendar" }],
  "/me/todo": [{ label: "Home", href: "/me/dashboard" }, { label: "My Tasks & Todo" }, { label: "My Todo List" }],
  "/me/todo/gantt": [{ label: "Home", href: "/me/dashboard" }, { label: "My Tasks & Todo", href: "/me/todo" }, { label: "My Task Timeline" }],
  "/me/employees": [{ label: "Home", href: "/me/dashboard" }, { label: "Colleague Directory" }],
  "/me/organization/holidays": [{ label: "Home", href: "/me/dashboard" }, { label: "Company Holidays" }],
  "/me/organization/announcements": [{ label: "Home", href: "/me/dashboard" }, { label: "Company Announcements" }],
  "/me/organization/structure": [{ label: "Home", href: "/me/dashboard" }, { label: "Organization Chart" }],
  "/me/attendance": [{ label: "Home", href: "/me/dashboard" }, { label: "My Attendance" }],
  "/me/attendance/records": [{ label: "Home", href: "/me/dashboard" }, { label: "My Attendance", href: "/me/attendance" }, { label: "My Attendance Records" }],
  "/me/attendance/daily-report": [{ label: "Home", href: "/me/dashboard" }, { label: "My Attendance", href: "/me/attendance" }, { label: "My Daily Report" }],
  "/me/attendance/timesheet": [{ label: "Home", href: "/me/dashboard" }, { label: "My Attendance", href: "/me/attendance" }, { label: "My Timesheet" }],
  "/me/attendance/regularizations": [{ label: "Home", href: "/me/dashboard" }, { label: "My Attendance", href: "/me/attendance" }, { label: "My Regularizations" }],
  "/me/attendance/wfh": [{ label: "Home", href: "/me/dashboard" }, { label: "My Attendance", href: "/me/attendance" }, { label: "My WFH Requests" }],
  "/me/attendance/shifts": [{ label: "Home", href: "/me/dashboard" }, { label: "My Attendance", href: "/me/attendance" }, { label: "My Shift" }],
  "/me/attendance/shift-swaps": [{ label: "Home", href: "/me/dashboard" }, { label: "My Attendance", href: "/me/attendance" }, { label: "My Shift Swaps" }],
  "/me/attendance/policies": [{ label: "Home", href: "/me/dashboard" }, { label: "My Attendance", href: "/me/attendance" }, { label: "Attendance Policy" }],
  "/me/leave": [{ label: "Home", href: "/me/dashboard" }, { label: "My Leave" }],
  "/me/leave/applications": [{ label: "Home", href: "/me/dashboard" }, { label: "My Leave", href: "/me/leave" }, { label: "My Leave Applications" }],
  "/me/leave/balance": [{ label: "Home", href: "/me/dashboard" }, { label: "My Leave", href: "/me/leave" }, { label: "My Leave Balance" }],
  "/me/leave/team-calendar": [{ label: "Home", href: "/me/dashboard" }, { label: "My Leave", href: "/me/leave" }, { label: "Team Leave Calendar" }],
  "/me/leave/encashment-compoff": [{ label: "Home", href: "/me/dashboard" }, { label: "My Leave", href: "/me/leave" }, { label: "My Comp-Off & Encashment" }],
  "/me/leave/policies": [{ label: "Home", href: "/me/dashboard" }, { label: "My Leave", href: "/me/leave" }, { label: "Leave Policy" }],
  "/me/payroll/payslips": [{ label: "Home", href: "/me/dashboard" }, { label: "My Pay & Tax" }, { label: "My Payslips" }],
  "/me/payroll/salary": [{ label: "Home", href: "/me/dashboard" }, { label: "My Pay & Tax" }, { label: "My Salary Structure" }],
  "/me/payroll/revisions": [{ label: "Home", href: "/me/dashboard" }, { label: "My Pay & Tax" }, { label: "My Salary Revisions" }],
  "/me/payroll/reimbursements-loans": [{ label: "Home", href: "/me/dashboard" }, { label: "My Pay & Tax" }, { label: "My Claims & Loans" }],
  "/me/payroll/tax": [{ label: "Home", href: "/me/dashboard" }, { label: "My Pay & Tax" }, { label: "My Tax Declarations" }],
  "/me/payroll/statutory-forms": [{ label: "Home", href: "/me/dashboard" }, { label: "My Pay & Tax" }, { label: "My Form 16 & Statutory" }],
  "/me/payroll/ewa": [{ label: "Home", href: "/me/dashboard" }, { label: "My Pay & Tax" }, { label: "My Earned Wage Access" }],
  "/me/performance/reviews": [{ label: "Home", href: "/me/dashboard" }, { label: "My Performance", href: "/me/performance" }, { label: "My Performance Reviews" }],
  "/me/performance/goals": [{ label: "Home", href: "/me/dashboard" }, { label: "My Performance", href: "/me/performance" }, { label: "My Goals & OKRs" }],
  "/me/training/trainings": [{ label: "Home", href: "/me/dashboard" }, { label: "My Learning & Training", href: "/me/training" }, { label: "My Trainings" }],
  "/me/training/sessions": [{ label: "Home", href: "/me/dashboard" }, { label: "My Learning & Training", href: "/me/training" }, { label: "My Training Sessions" }],
  "/me/training/certifications": [{ label: "Home", href: "/me/dashboard" }, { label: "My Learning & Training", href: "/me/training" }, { label: "My Certifications" }],
  "/me/assets": [{ label: "Home", href: "/me/dashboard" }, { label: "My Assets" }, { label: "My Assigned Assets" }],
  "/me/assets/requests": [{ label: "Home", href: "/me/dashboard" }, { label: "My Assets", href: "/me/assets" }, { label: "My Asset Requests" }],
  "/me/documents": [{ label: "Home", href: "/me/dashboard" }, { label: "My Documents" }, { label: "My Documents Vault" }],
  "/me/documents/requests": [{ label: "Home", href: "/me/dashboard" }, { label: "My Documents", href: "/me/documents" }, { label: "My Letter Requests" }],
  "/me/documents/contracts": [{ label: "Home", href: "/me/dashboard" }, { label: "My Documents", href: "/me/documents" }, { label: "My Contracts" }],
  "/me/documents/acknowledgements": [{ label: "Home", href: "/me/dashboard" }, { label: "My Documents", href: "/me/documents" }, { label: "My Policy Acknowledgements" }],
  "/me/meetings": [{ label: "Home", href: "/me/dashboard" }, { label: "My Meetings" }],
  "/me/meetings/action-items": [{ label: "Home", href: "/me/dashboard" }, { label: "My Meetings", href: "/me/meetings" }, { label: "My Action Items" }],
  "/me/files": [{ label: "Home", href: "/me/dashboard" }, { label: "My Files" }],
  "/me/settings": [{ label: "Home", href: "/me/dashboard" }, { label: "My Preferences" }],
};

/**
 * Intelligent breadcrumb generator that resolves exact matches, hierarchical prefixes,
 * and dynamic parameters for all portals and routes.
 */
export function getBreadcrumbsForRoute(pathname: string): BreadcrumbItem[] {
  if (!pathname || pathname === "/") {
    return [{ label: "Dashboard" }];
  }

  // Normalize path
  const cleanPath = pathname.split("?")[0].replace(/\/+$/, "") || "/";

  // 1. Direct match in dictionary
  if (ROUTE_BREADCRUMBS[cleanPath]) {
    return ROUTE_BREADCRUMBS[cleanPath];
  }

  // 2. HR Management Portal (/hr/*)
  if (cleanPath.startsWith("/hr/")) {
    const subSegments = cleanPath.replace("/hr/", "").split("/").filter(Boolean);
    const breadcrumbs: BreadcrumbItem[] = [
      { label: "Home", href: "/hr/dashboard" },
      { label: "HRM Suite", href: "/hr/dashboard" },
    ];

    let currentHref = "/hr";
    subSegments.forEach((seg, idx) => {
      currentHref += `/${seg}`;
      const isLast = idx === subSegments.length - 1;
      breadcrumbs.push({
        label: formatSegmentLabel(seg),
        href: isLast ? undefined : currentHref,
      });
    });
    return breadcrumbs;
  }

  // 3. Employee Self-Service Portal (/me/*)
  if (cleanPath.startsWith("/me/")) {
    const subSegments = cleanPath.replace("/me/", "").split("/").filter(Boolean);
    const breadcrumbs: BreadcrumbItem[] = [
      { label: "Home", href: "/me/dashboard" },
      { label: "Employee Portal", href: "/me/dashboard" },
    ];

    let currentHref = "/me";
    subSegments.forEach((seg, idx) => {
      currentHref += `/${seg}`;
      const isLast = idx === subSegments.length - 1;
      breadcrumbs.push({
        label: formatSegmentLabel(seg),
        href: isLast ? undefined : currentHref,
      });
    });
    return breadcrumbs;
  }

  // 4. Super Admin Console (/super/*)
  if (cleanPath.startsWith("/super/")) {
    const subSegments = cleanPath.replace("/super/", "").split("/").filter(Boolean);
    const breadcrumbs: BreadcrumbItem[] = [
      { label: "Home", href: "/super" },
      { label: "Super Admin", href: "/super" },
    ];

    let currentHref = "/super";
    subSegments.forEach((seg, idx) => {
      currentHref += `/${seg}`;
      const isLast = idx === subSegments.length - 1;
      breadcrumbs.push({
        label: formatSegmentLabel(seg),
        href: isLast ? undefined : currentHref,
      });
    });
    return breadcrumbs;
  }

  // 5. Tenant Administration (/tenant/*)
  if (cleanPath.startsWith("/tenant/")) {
    const subSegments = cleanPath.replace("/tenant/", "").split("/").filter(Boolean);
    const breadcrumbs: BreadcrumbItem[] = [
      { label: "Home", href: "/tenant/dashboard" },
      { label: "Tenant Management", href: "/tenant/dashboard" },
    ];

    let currentHref = "/tenant";
    subSegments.forEach((seg, idx) => {
      currentHref += `/${seg}`;
      const isLast = idx === subSegments.length - 1;
      breadcrumbs.push({
        label: formatSegmentLabel(seg),
        href: isLast ? undefined : currentHref,
      });
    });
    return breadcrumbs;
  }

  // 6. Generic Fallback: Split root segments
  const segments = cleanPath.split("/").filter(Boolean);
  const breadcrumbs: BreadcrumbItem[] = [{ label: "Dashboard", href: "/hrm-dashboard" }];

  let currentHref = "";
  segments.forEach((seg, idx) => {
    currentHref += `/${seg}`;
    const isLast = idx === segments.length - 1;
    breadcrumbs.push({
      label: formatSegmentLabel(seg),
      href: isLast ? undefined : currentHref,
    });
  });

  return breadcrumbs;
}
