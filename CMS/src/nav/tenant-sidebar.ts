/**
 * Authoritative Tenant Sidebar Menu Structure & Order (MasterHRMS Unified Architecture).
 *
 * Canonical 3-Tier Tenant Sidebar Hierarchy:
 *   SECTION 1: Dashboard
 *   SECTION 2: Apps (rendered dynamically by CommonAppsNavigation: Chat, Calendar, Tasks & To-do, Mail)
 *   SECTION 3: Business Modules
 *     1. Work Management
 *     2. Sales & CRM
 *     3. Procurement & Inventory
 *     4. Finance & Accounting
 *     5. HR & People
 *     6. Customer Support
 *     7. Communication & Collaboration
 *     8. AI & Automation
 *     9. Reports & Analytics
 *    10. Apps & Integrations
 *    11. Workspace Administration
 */

export interface TenantNavItem {
  key: string;
  label: string;
  icon?: string;
  path?: string;
  children?: TenantNavItem[];
  /** Optional module entitlement gate passed to `isModuleAllowed`. */
  moduleKey?: string;
  /** Optional core-module key (`hrms`, `crm`, `projects`, `commerce`, `finance`, `support`). */
  coreKey?: string;
  /** Optional add-on entitlement slug checked via central entitlement resolver. */
  addonSlug?: string;
  /** Optional RBAC permission code required to view this item. */
  permission?: string;
  /** Optional list of RBAC permission codes (any match grants visibility). */
  anyPermissions?: string[];
  /** Restricts item strictly to Workspace/Tenant Admin and Platform Super Admin. */
  adminOnly?: boolean;
  /** Restricts item strictly to Platform Super Admin. */
  superAdminOnly?: boolean;
  /** Optional numeric display priority (lower renders first). */
  priority?: number;
}

export interface TenantNavSection {
  key: string;
  title: string;
  /** Render placement: 'dashboard' (Section 1) or 'modules' (Section 3, after Common Apps). */
  tier?: "dashboard" | "modules";
  adminOnly?: boolean;
  superAdminOnly?: boolean;
  items: TenantNavItem[];
}

export const TENANT_SIDEBAR_SECTIONS: TenantNavSection[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 1: DASHBOARD
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: "dashboard",
    title: "Dashboard",
    tier: "dashboard",
    items: [
      {
        key: "dash_workspace",
        label: "Workspace Dashboard",
        icon: "ph-squares-four",
        path: "/tenant/dashboard",
        adminOnly: true,
        permission: "tenant.dashboard.view",
        priority: 1,
      },
      {
        key: "dashboards",
        label: "Module Dashboards",
        icon: "ph-gauge",
        priority: 2,
        children: [
          { key: "dash_me", label: "Employee Dashboard", path: "/me/dashboard" },
          { key: "dash_hr", label: "HR Dashboard", path: "/hr/dashboard", coreKey: "hrms", permission: "hrm.dashboard.view" },
          { key: "dash_payroll", label: "Payroll Dashboard", path: "/hr/payroll/dashboard", coreKey: "hrms", permission: "hrm.payroll.view" },
          { key: "dash_recruitment", label: "Recruitment Dashboard", path: "/hr/recruitment/dashboard", coreKey: "hrms", permission: "hrm.recruitment.view" },
          { key: "dash_project", label: "Project Dashboard", path: "/project-dashboard", coreKey: "projects", permission: "project.dashboard.view" },
          { key: "dash_crm", label: "CRM Dashboard", path: "/crm-dashboard", coreKey: "crm", permission: "crm.dashboard.view" },
          { key: "dash_deals", label: "Deals Dashboard", path: "/deals-dashboard", coreKey: "crm", permission: "crm.deals.view" },
          { key: "dash_sales", label: "Sales Dashboard", path: "/sales-dashboard", coreKey: "commerce", anyPermissions: ["pos.dashboard.view", "pos.sales.view", "crm.dashboard.view"] },
          { key: "dash_pos", label: "POS Dashboard", path: "/pos-dashboard", coreKey: "commerce", permission: "pos.dashboard.view" },
          { key: "dash_inventory", label: "Inventory Dashboard", path: "/inventory-dashboard", coreKey: "commerce", permission: "inventory.dashboard.view" },
          { key: "dash_procurement", label: "Procurement Dashboard", path: "/procurement-dashboard", coreKey: "commerce", permission: "procurement.dashboard.view" },
          { key: "dash_finance", label: "Finance Dashboard", path: "/finance-dashboard", coreKey: "finance", permission: "finance.dashboard.view" },
          { key: "dash_asset", label: "Asset Dashboard", path: "/asset-dashboard", coreKey: "hrms", permission: "hrm.assets.view" },
          { key: "dash_support", label: "Support Dashboard", path: "/support-dashboard", coreKey: "support", permission: "support.dashboard.view" },
          { key: "dash_analytics", label: "Analytics Hub", path: "/analytics", permission: "analytics.dashboard.view" },
        ],
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 3: BUSINESS MODULES (Section 2: APPS is injected dynamically above)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: "work_management",
    title: "Work Management",
    tier: "modules",
    items: [
      {
        key: "wm_projects",
        label: "Projects",
        icon: "ph-kanban",
        coreKey: "projects",
        priority: 1,
        children: [
          { key: "wm_proj_list", label: "Projects Workspace", path: "/projects", permission: "project.projects.view", priority: 1 },
          { key: "wm_proj_portfolio", label: "Project Portfolio", path: "/projects/portfolio", permission: "project.projects.view", priority: 2 },
          { key: "wm_milestones", label: "Milestones", path: "/milestones", permission: "project.milestones.view", priority: 3 },
          { key: "wm_proj_workload", label: "Team Workload", path: "/projects/workload", permission: "project.projects.view", priority: 4 },
          { key: "wm_proj_capacity", label: "Capacity Planning", path: "/projects/capacity", permission: "project.projects.view", priority: 5 },
          { key: "wm_resource_alloc", label: "Resource Allocation", path: "/resource-allocation", permission: "project.projects.view", priority: 6 },
          { key: "wm_proj_analytics", label: "Project Analytics", path: "/project-analytics", permission: "project.analytics.view", priority: 7 },
          { key: "wm_project_report", label: "Project Report", path: "/project-report", permission: "project.analytics.view", priority: 8 },
          { key: "wm_project_progress", label: "Project Progress Report", path: "/smart-reports/project-progress", addonSlug: "smart-reports", permission: "project.analytics.view", priority: 9 },
          { key: "wm_proj_templates", label: "Project Templates", path: "/projects/templates", permission: "project.projects.manage", priority: 10 },
        ],
      },
      {
        key: "wm_timesheets",
        label: "Timesheets",
        icon: "ph-clock-countdown",
        path: "/timesheets",
        coreKey: "projects",
        permission: "project.projects.view",
        priority: 2,
      },
      {
        key: "wm_planning_studio",
        label: "Planning Studio",
        icon: "ph-compass",
        coreKey: "projects",
        permission: "project.projects.view",
        addonSlug: "planning",
        priority: 3,
        children: [
          { key: "wm_plan_dash", label: "Planning Dashboard", path: "/addons/planning/dashboard", addonSlug: "planning", permission: "project.projects.view", priority: 1 },
          { key: "wm_plan_challenges", label: "Challenges", path: "/addons/planning/challenges", addonSlug: "planning", permission: "project.projects.view", priority: 2 },
          { key: "wm_plan_charters", label: "Initiative Charters", path: "/addons/planning/charters", addonSlug: "planning", permission: "project.projects.view", priority: 3 },
          { key: "wm_plan_kanban", label: "Planning Kanban", path: "/addons/planning/charters/kanban", addonSlug: "planning", permission: "project.projects.view", priority: 4 },
          { key: "wm_strategy_studio", label: "Strategy Frameworks", path: "/strategy-studio", addonSlug: "swot", permission: "project.projects.view", priority: 5 },
        ],
      },
      {
        key: "wm_okr",
        label: "Strategic OKRs & Goals",
        icon: "ph-target",
        path: "/okr",
        coreKey: "hrms",
        permission: "hrm.performance.view",
        addonSlug: "okr-performance",
        priority: 4,
      },
      {
        key: "wm_forms",
        label: "Form Builder",
        icon: "ph-textbox",
        path: "/forms",
        adminOnly: true,
        priority: 5,
      },
    ],
  },

  {
    key: "sales_crm",
    title: "Sales & CRM",
    tier: "modules",
    items: [
      {
        key: "sc_crm",
        label: "CRM",
        icon: "ph-users-three",
        coreKey: "crm",
        priority: 1,
        children: [
          { key: "sr_crm_hub", label: "CRM Hub", path: "/crm", permission: "crm.dashboard.view", priority: 1 },
          { key: "sr_crm_companies", label: "Companies", path: "/companies", permission: "crm.customers.view", priority: 2 },
          { key: "sr_crm_leads", label: "Leads", path: "/leads", permission: "crm.leads.view", priority: 3 },
          { key: "sr_crm_deals", label: "Deals", path: "/deals", permission: "crm.deals.view", priority: 4 },
          { key: "sr_crm_campaigns", label: "Campaigns", path: "/campaigns", permission: "crm.dashboard.view", priority: 5 },
          { key: "sr_crm_feedback", label: "Customer Feedback", path: "/customer-feedback", permission: "crm.dashboard.view", priority: 6 },
          { key: "sr_crm_lead_reports", label: "Lead Reports", path: "/leads-dashboard", permission: "crm.leads.view", priority: 7 },
          { key: "sr_crm_deal_reports", label: "Deal Pipeline Report", path: "/smart-reports/deal-pipeline", addonSlug: "smart-reports", permission: "crm.deals.view", priority: 8 },
          { key: "sr_crm_system_setup", label: "Pipelines & Setup", path: "/pipeline", permission: "crm.deals.view", priority: 9 },
        ],
      },
      {
        key: "sr_proposal",
        label: "Proposals",
        icon: "ph-file-text",
        path: "/proposals",
        coreKey: "crm",
        permission: "crm.quotations.view",
        priority: 2,
      },
      {
        key: "sr_quotation",
        label: "Quotations",
        icon: "ph-quotes",
        path: "/sales-quotes",
        coreKey: "commerce",
        permission: "crm.quotations.view",
        priority: 3,
      },
      {
        key: "sr_sales_invoice",
        label: "Sales & Billing",
        icon: "ph-receipt",
        coreKey: "commerce",
        priority: 4,
        children: [
          { key: "sr_customers", label: "Customers", path: "/customers", permission: "crm.customers.view" },
          { key: "sr_customer_payments", label: "Customer Payments & Statements", path: "/payment-report", anyPermissions: ["pos.sales.view", "finance.invoices.view"] },
          { key: "sr_sales_invoice_list", label: "Sales Invoices", path: "/invoices", permission: "finance.invoices.view" },
          { key: "sr_invoice_report", label: "Invoice Reports", path: "/invoice-report", permission: "finance.invoices.view" },
          { key: "sr_recurring_inv", label: "Recurring Invoices", path: "/recurring-invoices", permission: "finance.invoices.view" },
          { key: "sr_sales_orders", label: "Sales Orders", path: "/sales-orders", permission: "pos.sales.view" },
          { key: "sr_delivery_notes", label: "Delivery Notes", path: "/delivery-notes", permission: "pos.sales.view" },
          { key: "sr_cash_sales", label: "Cash Sales", path: "/cash-sales", permission: "pos.sales.view" },
          { key: "sr_refunds", label: "Refunds", path: "/refunds", permission: "pos.sales.edit" },
          { key: "sr_sales_invoice_returns", label: "Sales Returns", path: "/returns?tab=sales-returns", permission: "finance.invoices.view" },
        ],
      },
      {
        key: "sr_contract",
        label: "Contracts",
        icon: "ph-file-signature",
        priority: 5,
        children: [
          { key: "sr_contract_list", label: "Contracts", path: "/hr/documents/contracts", permission: "hrm.contracts.view" },
          { key: "sr_contract_types", label: "Contract Types", path: "/hr/documents/contract-types", permission: "hrm.contracts.manage" },
        ],
      },
      {
        key: "sr_ecommerce",
        label: "E-Commerce Channels",
        icon: "ph-shopping-bag",
        adminOnly: true,
        priority: 6,
        children: [
          { key: "sr_ecom_woo", label: "WooCommerce Sync", path: "/integrations", addonSlug: "woocommerce-sync", adminOnly: true },
          { key: "sr_ecom_shopify", label: "Shopify Sync", path: "/shopify", addonSlug: "shopify-sync", adminOnly: true },
        ],
      },
    ],
  },

  {
    key: "procurement_inventory",
    title: "Procurement & Inventory",
    tier: "modules",
    items: [
      {
        key: "pi_purchase",
        label: "Procurement & Purchase",
        icon: "ph-shopping-bag",
        coreKey: "commerce",
        priority: 1,
        children: [
          { key: "pi_purchase_invoice", label: "Purchase Invoices", path: "/purchases", permission: "procurement.purchase_orders.view" },
          { key: "pi_purchase_orders", label: "Purchase Orders", path: "/purchase-orders", permission: "procurement.purchase_orders.view" },
          { key: "pi_purchase_returns", label: "Purchase Returns", path: "/purchase-return", permission: "procurement.purchase_orders.view" },
          { key: "pi_suppliers", label: "Suppliers & Vendors", path: "/suppliers", permission: "procurement.vendors.view" },
          { key: "pi_proc_analytics", label: "Procurement Analytics", path: "/procurement-analytics", permission: "procurement.purchase_orders.view" },
        ],
      },
      {
        key: "pi_inventory",
        label: "Warehouse & Inventory",
        icon: "ph-warehouse",
        coreKey: "commerce",
        priority: 2,
        children: [
          { key: "pi_warehouses", label: "Stores & Warehouses", path: "/warehouse", permission: "inventory.warehouses.view" },
          { key: "pi_manage_stock", label: "Manage Stock", path: "/manage-stock", permission: "inventory.stock.view" },
          { key: "pi_low_stock", label: "Low & Out of Stock", path: "/manage-stock?tab=low-stock", permission: "inventory.stock.view" },
          { key: "pi_batches", label: "Batches & Expiry", path: "/manage-stock?tab=batches", permission: "inventory.batches.view" },
          { key: "pi_stock_takes", label: "Stock Reconciliation", path: "/manage-stock?tab=stock-takes", permission: "inventory.stock_takes.view" },
          { key: "pi_stock_adj", label: "Stock Adjustments", path: "/adjustments", permission: "inventory.stock.view" },
          { key: "pi_transfers", label: "Stock Transfers & In-Transit", path: "/transfers", permission: "inventory.stock.view" },
          { key: "pi_categories", label: "Categories & Subcategories", path: "/categories", permission: "inventory.categories.view" },
          { key: "pi_brands", label: "Brands", path: "/brands", permission: "inventory.categories.view" },
          { key: "pi_units", label: "Units", path: "/units", permission: "inventory.categories.view" },
          { key: "pi_qr_print", label: "QR Code Print", path: "/qr-code-print", permission: "inventory.products.view" },
        ],
      },
      {
        key: "pi_product_service",
        label: "Product & Service",
        icon: "ph-package",
        coreKey: "commerce",
        priority: 3,
        children: [
          { key: "pi_items", label: "Items", path: "/products?tab=items", permission: "inventory.products.view" },
          { key: "pi_system_setup", label: "Product Categories", path: "/products?tab=categories", permission: "inventory.categories.view" },
          { key: "pi_storefront", label: "Storefront Catalog", path: "/store", permission: "inventory.products.view" },
        ],
      },
      {
        key: "pi_pos",
        label: "Point of Sale (POS)",
        icon: "ph-desktop-tower",
        coreKey: "commerce",
        priority: 4,
        children: [
          { key: "pi_add_pos", label: "POS v2 Terminal", path: "/pos?tab=pos", permission: "pos.terminal.view" },
          { key: "pi_pos_orders", label: "POS Orders", path: "/pos-orders", permission: "pos.sales.view" },
          { key: "pi_shift_history", label: "Shift History & Variances", path: "/pos-orders?tab=shifts", permission: "pos.shifts.view" },
          { key: "pi_promotions", label: "Promotions, Coupons & Gift Cards", path: "/promotions", permission: "promotions.discounts.view" },
          { key: "pi_print_barcode", label: "Print Barcode", path: "/barcode-print", permission: "inventory.products.view" },
          { key: "pi_pos_sales_report", label: "Best Sellers & Retail Reports", path: "/smart-reports", permission: "pos.sales.view" },
          { key: "pi_pos_returns_report", label: "Sales Returns Report", path: "/smart-reports/sales-returns", permission: "pos.sales.view" },
          { key: "pi_pos_ar_aging", label: "Receivables Aging", path: "/smart-reports/receivables-aging", permission: "pos.sales.view" },
          { key: "pi_pos_customer_report", label: "Sales & Customer Analytics", path: "/sales-analytics", permission: "pos.sales.view" },
        ],
      },
    ],
  },

  {
    key: "finance_accounting",
    title: "Finance & Accounting",
    tier: "modules",
    items: [
      {
        key: "af_accounting",
        label: "Accounting",
        icon: "ph-calculator",
        coreKey: "finance",
        priority: 1,
        children: [
          { key: "af_customer", label: "Customers", path: "/customers", permission: "crm.customers.view" },
          { key: "af_vendor", label: "Suppliers & Vendors", path: "/suppliers", permission: "procurement.vendors.view" },
          { key: "af_revenue", label: "Revenue", path: "/income-expense", permission: "finance.accounts.view" },
          { key: "af_expense", label: "Expenses", path: "/expenses", permission: "finance.expenses.view" },
          { key: "af_expense_cat", label: "Expense Categories", path: "/expense-category", permission: "finance.expenses.view" },
          {
            key: "af_banking",
            label: "Banking",
            permission: "finance.accounts.view",
            children: [
              { key: "af_bank_accounts", label: "Bank Accounts", path: "/accounting?tab=banking", permission: "finance.accounts.view" },
              { key: "af_bank_transactions", label: "Bank Transactions", path: "/transactions", permission: "finance.accounts.view" },
              { key: "af_bank_transfers", label: "Bank Transfers", path: "/cashflow", permission: "finance.accounts.view" },
            ],
          },
          { key: "af_customer_payments", label: "Customer Payments", path: "/payment-report", anyPermissions: ["pos.sales.view", "finance.invoices.view"] },
          { key: "af_vendor_payments", label: "Vendor Payments", path: "/expenses-report", permission: "finance.expenses.view" },
          { key: "af_debit_notes", label: "Debit Notes", path: "/returns?tab=debit-notes", permission: "procurement.purchase_orders.view" },
          { key: "af_credit_notes", label: "Credit Notes", path: "/credit-notes", permission: "finance.invoices.view" },
          { key: "af_taxes", label: "Taxes & GST", path: "/taxes", permission: "finance.accounts.view" },
          { key: "af_tax_summary", label: "Tax Summary", path: "/tax-summary", permission: "finance.accounts.view" },
          { key: "af_currencies", label: "Currencies & FX", path: "/currencies", addonSlug: "multi-currency", permission: "finance.accounts.view" },
          { key: "af_tally", label: "TallyPrime XML Bridge", path: "/tally-importer", addonSlug: "tally-importer", adminOnly: true, permission: "finance.accounts.view" },
          { key: "af_reports", label: "Aging Reports", path: "/accounting?tab=aging", permission: "finance.accounts.view" },
          { key: "af_chart_of_accounts", label: "Chart Of Accounts", path: "/accounting?tab=accounts", permission: "finance.accounts.view" },
          { key: "af_system_setup", label: "Fiscal Periods", path: "/accounting?tab=periods", permission: "finance.accounts.view" },
          { key: "af_sync_postings", label: "Posting History & Sync", path: "/accounting/sync-postings", permission: "finance.accounts.view" },
        ],
      },
      {
        key: "af_budget_planner",
        label: "Budget Planner",
        icon: "ph-chart-pie-slice",
        coreKey: "finance",
        permission: "finance.accounts.view",
        priority: 2,
        children: [
          { key: "af_budget", label: "Budget", path: "/budgets", permission: "finance.accounts.view" },
          { key: "af_budget_monitoring", label: "Budget Monitoring", path: "/expenses?tab=budgets", permission: "finance.expenses.view" },
          { key: "af_budget_periods", label: "Budget Periods", path: "/accounting?tab=periods", permission: "finance.accounts.view" },
        ],
      },
      {
        key: "af_double_entry",
        label: "Double Entry",
        icon: "ph-scales",
        coreKey: "finance",
        permission: "finance.accounts.view",
        priority: 3,
        children: [
          { key: "af_ledger_summary", label: "Ledger Summary", path: "/accounting?tab=ledger-summary", permission: "finance.accounts.view" },
          { key: "af_trial_balance", label: "Trial Balance", path: "/accounting?tab=trial-balance", permission: "finance.accounts.view" },
          { key: "af_balance_sheets", label: "Balance Sheets", path: "/accounting?tab=statements", permission: "finance.accounts.view" },
          { key: "af_profit_loss", label: "Profit & Loss", path: "/profit-loss", permission: "finance.accounts.view" },
          { key: "af_de_reports", label: "Journal Reports", path: "/accounting?tab=journals", permission: "finance.accounts.view" },
        ],
      },
      {
        key: "af_goal",
        label: "Financial Goals",
        icon: "ph-target",
        coreKey: "finance",
        permission: "finance.accounts.view",
        priority: 4,
        children: [
          { key: "af_goals", label: "Goals", path: "/okr?tab=list", permission: "finance.accounts.view" },
          { key: "af_tracking", label: "Tracking", path: "/okr?tab=checkins", permission: "finance.accounts.view" },
          { key: "af_contributions", label: "Contributions", path: "/okr?tab=tree", permission: "finance.accounts.view" },
          { key: "af_category", label: "Category", path: "/hr/performance/goal-types", permission: "hrm.performance.view" },
        ],
      },
    ],
  },

  {
    key: "hr_people",
    title: "HR & People",
    tier: "modules",
    items: [
      { key: "hrm_main", label: "HRM Hub", icon: "ph-users-four", path: "/hrm", coreKey: "hrms", permission: "hrm.dashboard.view", priority: 1 },
      { key: "hrm_approvals", label: "Approvals Center", icon: "ph-check-circle", path: "/hr/approvals", coreKey: "hrms", permission: "hrm.approvals.view", priority: 2 },
      {
        key: "hrm_employees",
        label: "Employees",
        icon: "ph-users",
        coreKey: "hrms",
        permission: "hrm.employees.view",
        priority: 4,
        children: [
          { key: "hr_emp_dir", label: "Employee Directory", path: "/hr/employees", permission: "hrm.employees.view" },
        ],
      },
      {
        key: "hrm_org",
        label: "Organization Structure",
        icon: "ph-buildings",
        coreKey: "hrms",
        permission: "hrm.departments.view",
        priority: 5,
        children: [
          { key: "hr_org_root", label: "Organization Chart", path: "/hr/organization", permission: "hrm.departments.view" },
          { key: "hr_org_branches", label: "Branches", path: "/hr/organization/branches", permission: "hrm.branches.view" },
          { key: "hr_org_depts", label: "Departments", path: "/hr/organization/departments", permission: "hrm.departments.view" },
          { key: "hr_org_desig", label: "Designations", path: "/hr/organization/designations", permission: "hrm.designations.view" },
          { key: "hr_org_mgr", label: "Manager Changes", path: "/hr/organization/manager-changes", permission: "hrm.employees.edit" },
          { key: "hr_org_holidays", label: "Holidays", path: "/hr/organization/holidays", permission: "hrm.holidays.view" },
          { key: "hr_org_ann", label: "Announcements", path: "/hr/organization/announcements", permission: "hrm.announcements.view" },
          { key: "hr_org_sug", label: "Employee Suggestions", path: "/hr/organization/suggestions", permission: "hrm.suggestions.view" },
          { key: "hr_org_doctypes", label: "Document Types", path: "/hr/organization/document-types", permission: "hrm.employee-document-types.view" },
          { key: "hr_org_awtypes", label: "Award Types", path: "/hr/organization/award-types", permission: "hrm.award-types.view" },
          { key: "hr_org_certtpl", label: "Certificate Templates", path: "/hr/organization/certificate-templates", permission: "hrm.hrm-documents.view" },
          { key: "hr_org_certbrand", label: "Certificate Branding", path: "/hr/organization/certificate-branding", permission: "hrm.hrm-documents.manage" },
          { key: "hr_org_seo", label: "Career Page SEO", path: "/hr/organization/career-page-seo", permission: "hrm.recruitment.manage" },
        ],
      },
      {
        key: "hrm_attendance",
        label: "Attendance",
        icon: "ph-clock",
        coreKey: "hrms",
        permission: "hrm.attendance.view",
        priority: 6,
        children: [
          { key: "hr_att_hub", label: "Attendance Hub", path: "/hr/attendance", permission: "hrm.attendance.view" },
          { key: "hr_att_matrix", label: "Monthly Matrix & Web Check-in", path: "/hr/attendance/matrix", permission: "hrm.attendance.view" },
          { key: "hr_att_records", label: "Attendance Records", path: "/hr/attendance/records", permission: "hrm.attendance.view" },
          { key: "hr_att_live", label: "Live Attendance", path: "/hr/attendance/live", permission: "hrm.attendance.view" },
          { key: "hr_att_daily", label: "Daily Reports", path: "/hr/attendance/daily-reports", permission: "hrm.attendance.view" },
          { key: "hr_att_verif", label: "Verification Masters (Geo/IP/QR/Site)", path: "/hr/attendance/verification", permission: "hrm.attendance.manage" },
          { key: "hr_att_smart", label: "Smart Attendance & Selfie", path: "/hr/attendance/smart", permission: "hrm.attendance.view", addonSlug: "smart-attendance" },
          { key: "hr_att_kiosk", label: "Shop-Floor Kiosk Mode", path: "/hr/attendance/kiosk", permission: "hrm.attendance.manage", addonSlug: "smart-attendance" },
          { key: "hr_att_ts", label: "Timesheets", path: "/hr/attendance/timesheets", permission: "hrm.timesheets.view" },
          { key: "hr_att_reg", label: "Attendance Regularizations", path: "/hr/attendance/regularizations", permission: "hrm.attendance-regularizations.view" },
          { key: "hr_att_ot", label: "Overtime Requests", path: "/hr/attendance/overtime", permission: "hrm.overtimes.view" },
          { key: "hr_att_wfh", label: "Work From Home (WFH)", path: "/hr/attendance/wfh", permission: "hrm.attendance.view" },
          { key: "hr_att_shifts", label: "Shifts", path: "/hr/attendance/shifts", permission: "hrm.shifts.view" },
          { key: "hr_att_swaps", label: "Shift Swap Requests", path: "/hr/attendance/shift-swaps", permission: "hrm.shift-swaps.view" },
          { key: "hr_att_pol", label: "Attendance Policies", path: "/hr/attendance/policies", permission: "hrm.attendance-policies.view" },
          { key: "hr_att_dev", label: "Biometric Devices", path: "/hr/attendance/devices", permission: "hrm.biometric.view" },
        ],
      },
      {
        key: "hrm_leave",
        label: "Leave Management",
        icon: "ph-calendar-check",
        coreKey: "hrms",
        permission: "hrm.leave.view",
        priority: 7,
        children: [
          { key: "hr_lv_hub", label: "Leave Hub", path: "/hr/leave", permission: "hrm.leave.view" },
          { key: "hr_lv_apps", label: "Leave Applications", path: "/hr/leave/applications", permission: "hrm.leave-applications.view" },
          { key: "hr_lv_bal", label: "Leave Balances", path: "/hr/leave/balances", permission: "hrm.leave-balance.view" },
          { key: "hr_lv_types", label: "Leave Types", path: "/hr/leave/types", permission: "hrm.leave-types.view" },
          { key: "hr_lv_pol", label: "Leave Policies", path: "/hr/leave/policies", permission: "hrm.leave-policies.view" },
          { key: "hr_lv_enc", label: "Encashment & Comp-Off", path: "/hr/leave/encashment-compoff", permission: "hrm.leave-applications.manage_status" },
        ],
      },
      {
        key: "hrm_field_ops",
        label: "Field Operations",
        icon: "ph-map-pin-line",
        coreKey: "hrms",
        permission: "hrm.attendance.view",
        priority: 8,
        children: [
          { key: "hr_fld_mon", label: "Field Monitoring & SOS", path: "/hr/field/monitoring", permission: "hrm.attendance.view" },
          { key: "hr_fld_sales", label: "Field Tasks, Routes & Targets", path: "/hr/field/sales-ops", permission: "hrm.attendance.view" },
        ],
      },
      {
        key: "hrm_recruitment",
        label: "Recruitment (ATS)",
        icon: "ph-user-plus",
        coreKey: "hrms",
        permission: "hrm.recruitment.view",
        priority: 9,
        children: [
          { key: "hr_rec_hub", label: "Recruitment Overview", path: "/hr/recruitment", permission: "hrm.recruitment.view" },
          { key: "hr_rec_jobs", label: "Job Postings", path: "/hr/recruitment/job-postings", permission: "hrm.recruitment.view" },
          { key: "hr_rec_pipe", label: "Hiring Pipeline", path: "/hr/recruitment/pipeline", permission: "hrm.recruitment.view" },
          { key: "hr_rec_cand", label: "Candidates", path: "/hr/recruitment/candidates", permission: "hrm.recruitment.view" },
          { key: "hr_rec_int", label: "Interviews", path: "/hr/recruitment/interviews", permission: "hrm.recruitment.view" },
          { key: "hr_rec_ass", label: "Assessments", path: "/hr/recruitment/assessments", permission: "hrm.recruitment.view" },
          { key: "hr_rec_off", label: "Offer Letters", path: "/hr/recruitment/offers", permission: "hrm.recruitment.approve" },
          { key: "hr_rec_offtpl", label: "Offer Templates", path: "/hr/recruitment/offer-templates", permission: "hrm.recruitment.manage" },
          { key: "hr_rec_onb", label: "Onboarding", path: "/hr/recruitment/onboarding", permission: "hrm.onboarding.view" },
          { key: "hr_rec_conb", label: "Candidate Onboarding", path: "/hr/recruitment/candidate-onboarding", permission: "hrm.onboarding.view" },
          { key: "hr_rec_preb", label: "Pre-boarding & KYC", path: "/hr/recruitment/preboarding", permission: "hrm.onboarding.view", addonSlug: "preboarding-bgv" },
          { key: "hr_rec_chk", label: "Onboarding Checklists", path: "/hr/recruitment/onboarding-checklists", permission: "hrm.onboarding.manage" },
          { key: "hr_rec_chki", label: "Onboarding Check Items", path: "/hr/recruitment/check-items", permission: "hrm.onboarding.manage" },
          { key: "hr_rec_ref", label: "Employee Referrals", path: "/hr/recruitment/referrals", permission: "hrm.recruitment.view" },
          { key: "hr_rec_src", label: "Sourcing Campaigns", path: "/sourcing-campaigns", permission: "hrm.recruitment.view" },
          { key: "hr_rec_camp", label: "Campus Hiring", path: "/hr/recruitment/campus", permission: "hrm.recruitment.view" },
          { key: "hr_rec_jcat", label: "Job Categories", path: "/hr/recruitment/job-categories", permission: "hrm.recruitment.manage" },
          { key: "hr_rec_jtyp", label: "Job Types", path: "/hr/recruitment/job-types", permission: "hrm.recruitment.manage" },
          { key: "hr_rec_jloc", label: "Job Locations", path: "/hr/recruitment/job-locations", permission: "hrm.recruitment.manage" },
          { key: "hr_rec_csrc", label: "Candidate Sources", path: "/hr/recruitment/candidate-sources", permission: "hrm.recruitment.manage" },
          { key: "hr_rec_ityp", label: "Interview Types", path: "/hr/recruitment/interview-types", permission: "hrm.recruitment.manage" },
          { key: "hr_rec_irnd", label: "Interview Rounds", path: "/hr/recruitment/interview-rounds", permission: "hrm.recruitment.manage" },
          { key: "hr_rec_site", label: "Career Site", path: "/hr/recruitment/career-site", permission: "hrm.recruitment.manage" },
        ],
      },
      {
        key: "hrm_lifecycle",
        label: "Employee Lifecycle",
        icon: "ph-git-branch",
        coreKey: "hrms",
        permission: "hrm.employees.view",
        priority: 10,
        children: [
          { key: "hr_lc_hub", label: "Lifecycle Hub", path: "/hr/lifecycle", permission: "hrm.employees.view" },
          { key: "hr_lc_prob", label: "Probation Tracking", path: "/hr/lifecycle/probation", permission: "hrm.employees.view" },
          { key: "hr_lc_prom", label: "Promotions", path: "/hr/lifecycle/promotions", permission: "hrm.promotions.view" },
          { key: "hr_lc_trns", label: "Transfers", path: "/hr/lifecycle/transfers", permission: "hrm.employee-transfers.view" },
          { key: "hr_lc_trip", label: "Business Trips", path: "/hr/lifecycle/trips", permission: "hrm.trips.view" },
          { key: "hr_lc_warn", label: "Warnings", path: "/hr/lifecycle/warnings", permission: "hrm.warnings.view" },
          { key: "hr_lc_appl", label: "Disciplinary Appeals", path: "/hr/lifecycle/appeals", permission: "hrm.warnings.view" },
          { key: "hr_lc_comp", label: "Complaints", path: "/hr/lifecycle/complaints", permission: "hrm.complaints.view" },
          { key: "hr_lc_res", label: "Resignations", path: "/hr/lifecycle/resignations", permission: "hrm.resignations.view" },
          { key: "hr_lc_not", label: "Notice Period Tracker", path: "/hr/lifecycle/notice-period", permission: "hrm.resignations.view" },
          { key: "hr_lc_term", label: "Terminations", path: "/hr/lifecycle/terminations", permission: "hrm.terminations.view" },
          { key: "hr_lc_exit", label: "Exits & Clearance", path: "/hr/lifecycle/exits", permission: "hrm.terminations.view" },
          { key: "hr_lc_ex2", label: "Exit 2.0 & Alumni", path: "/hr/lifecycle/exit-intelligence", permission: "hrm.terminations.view", addonSlug: "exit-intelligence" },
        ],
      },
      {
        key: "hrm_performance",
        label: "Performance & OKRs",
        icon: "ph-chart-line-up",
        coreKey: "hrms",
        permission: "hrm.performance.view",
        priority: 11,
        children: [
          { key: "hr_pf_hub", label: "Performance Hub", path: "/hr/performance", permission: "hrm.performance.view" },
          { key: "hr_pf_goals", label: "OKRs & Goals", path: "/hr/performance/goals", permission: "hrm.performance.view" },
          { key: "hr_pf_ind", label: "Review Indicators", path: "/hr/performance/indicators", permission: "hrm.performance.manage" },
          { key: "hr_pf_icat", label: "Indicator Categories", path: "/hr/performance/indicator-categories", permission: "hrm.performance.manage" },
          { key: "hr_pf_cyc", label: "Review Cycles", path: "/hr/performance/cycles", permission: "hrm.performance.manage" },
          { key: "hr_pf_rev", label: "Employee Reviews", path: "/hr/performance/reviews", permission: "hrm.performance.view" },
          { key: "hr_pf_sch", label: "Schedule Reviews", path: "/hr/performance/reviews/schedule", permission: "hrm.performance.manage" },
          { key: "hr_pf_app", label: "Appraisal Cycles & 9-Box", path: "/hr/performance/appraisals", permission: "hrm.performance.view", addonSlug: "appraisal-cycles" },
          { key: "hr_pf_fdb", label: "Continuous Feedback", path: "/hr/performance/feedback", permission: "hrm.performance.view", addonSlug: "appraisal-cycles" },
          { key: "hr_pf_pip", label: "Performance Improvement (PIP)", path: "/hr/performance/pip", permission: "hrm.performance.manage" },
          { key: "hr_pf_succ", label: "Succession & Skills Matrix", path: "/hr/talent/succession-skills", permission: "hrm.performance.view", addonSlug: "succession-skills" },
        ],
      },
      {
        key: "hrm_training",
        label: "Training & LMS",
        icon: "ph-graduation-cap",
        coreKey: "hrms",
        permission: "hrm.training.view",
        priority: 12,
        children: [
          { key: "hr_tr_hub", label: "Training Overview", path: "/hr/training", permission: "hrm.training.view" },
          { key: "hr_tr_dash", label: "Training Dashboard", path: "/hr/training/employee-trainings/dashboard", permission: "hrm.training.view" },
          { key: "hr_tr_prog", label: "Training Programs", path: "/hr/training/programs", permission: "hrm.training.view" },
          { key: "hr_tr_typ", label: "Training Types", path: "/hr/training/types", permission: "hrm.training.manage" },
          { key: "hr_tr_ses", label: "Training Sessions", path: "/hr/training/sessions", permission: "hrm.training.view" },
          { key: "hr_tr_emp", label: "Employee Trainings", path: "/hr/training/employee-trainings", permission: "hrm.training.view" },
          { key: "hr_tr_cert", label: "Certifications", path: "/hr/training/certifications", permission: "hrm.training.view" },
        ],
      },
      {
        key: "hrm_engagement",
        label: "Engagement & Awards",
        icon: "ph-trophy",
        coreKey: "hrms",
        permission: "hrm.awards.view",
        priority: 13,
        children: [
          { key: "hr_eng_suite", label: "Engagement, eNPS & Kudos", path: "/hr/engagement", permission: "hrm.engagement.view", addonSlug: "engagement-suite" },
          { key: "hr_awards", label: "Awards Directory", path: "/hr/awards", permission: "hrm.awards.view" },
        ],
      },
      {
        key: "hrm_payroll",
        label: "Payroll Management",
        icon: "ph-money",
        coreKey: "hrms",
        permission: "hrm.payroll.view",
        priority: 14,
        children: [
          { key: "hr_pay_home", label: "Payroll Home", path: "/hr/payroll/dashboard", permission: "hrm.payroll.view" },
          { key: "hr_pay_hub", label: "Payroll Hub", path: "/hr/payroll", permission: "hrm.payroll.view" },
          { key: "hr_pay_cmd", label: "Payroll Command Hub", path: "/hr/payroll/command-hub", permission: "hrm.payroll.view" },
          { key: "hr_pay_cal", label: "Pay Calendar", path: "/hr/payroll/calendar", permission: "hrm.payroll.view" },
          { key: "hr_pay_auto", label: "Payroll Autopilot", path: "/hr/payroll/autopilot", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_var", label: "Variable Inputs", path: "/hr/payroll/variable-inputs", permission: "hrm.payrolls.view" },
          { key: "hr_pay_runs", label: "Payroll Runs", path: "/hr/payroll/runs", permission: "hrm.payrolls.view" },
          { key: "hr_pay_off", label: "Off-Cycle Runs", path: "/hr/payroll/off-cycle", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_sim", label: "What-If Simulator", path: "/hr/payroll/simulator", permission: "hrm.payrolls.view" },
          { key: "hr_pay_app", label: "Payroll Approvals", path: "/hr/payroll/approvals", permission: "hrm.payrolls.view" },
          { key: "hr_pay_disb", label: "Bulk Payments & Routing", path: "/hr/payroll/disbursements", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_cont", label: "Contractor Payments", path: "/hr/payroll/contractors", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_fnf", label: "Final Pay (F&F)", path: "/hr/payroll/final-pay", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_slips", label: "Payslips", path: "/hr/payroll/payslips", permission: "hrm.payslip.view" },
          { key: "hr_pay_stpl", label: "Payslip Template", path: "/hr/payroll/payslips/template", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_sins", label: "Payslip Delivery Insights", path: "/hr/payroll/payslips/insights", permission: "hrm.payslip.view" },
          { key: "hr_pay_emps", label: "Employee Salaries", path: "/hr/payroll/employee-salaries", permission: "hrm.set-salary.view" },
          { key: "hr_pay_str", label: "Salary Structures", path: "/hr/payroll/structures", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_comp", label: "Salary Components", path: "/hr/payroll/components", permission: "hrm.allowances.view" },
          { key: "hr_pay_shft", label: "Shift Allowance Rules", path: "/hr/payroll/components/shift-rules", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_incr", label: "Compensation & Increments", path: "/hr/payroll/compensation", permission: "hrm.payrolls.manage", addonSlug: "compensation-planning" },
          { key: "hr_pay_loan", label: "Reimbursements & Loans", path: "/hr/payroll/reimbursements-loans", permission: "hrm.loans.view" },
          { key: "hr_pay_ewa", label: "Earned Wage Access (EWA)", path: "/hr/payroll/ewa", permission: "hrm.payroll.view", addonSlug: "earned-wage-access" },
          { key: "hr_pay_tax", label: "Tax Declarations & TDS", path: "/hr/payroll/tax", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_yend", label: "Year-End Tax True-Up", path: "/hr/payroll/tax/year-end", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_stat", label: "Statutory Programs", path: "/hr/payroll/statutory-programs", permission: "hrm.payroll.view" },
          { key: "hr_pay_frm", label: "Statutory Forms", path: "/hr/payroll/forms", permission: "hrm.payroll.view" },
          { key: "hr_pay_reg", label: "Statutory Registers", path: "/hr/payroll/statutory-registers", permission: "hrm.payroll.view" },
          { key: "hr_pay_pf", label: "Provident Fund", path: "/provident-fund", permission: "hrm.payroll.view" },
          { key: "hr_pay_bank", label: "Bank Accounts & Top-Up", path: "/hr/payroll/bank-accounts", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_cost", label: "Cost Allocation", path: "/hr/payroll/cost-allocation", permission: "hrm.payroll.view" },
          { key: "hr_pay_gl", label: "Accounting & GL Sync", path: "/hr/payroll/accounting-sync", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_bill", label: "Payroll Billing", path: "/hr/payroll/billing", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_setup", label: "Payroll Setup", path: "/hr/payroll/setup", permission: "hrm.payrolls.manage" },
          { key: "hr_pay_set", label: "Payroll Settings", path: "/hr/payroll/settings", permission: "hrm.payrolls.manage" },
        ],
      },
      {
        key: "hrm_benefits_compliance",
        label: "Benefits & Compliance",
        icon: "ph-shield-check",
        coreKey: "hrms",
        permission: "hrm.benefits.view",
        priority: 15,
        children: [
          { key: "hr_ben_main", label: "Benefits, Insurance & ESOP", path: "/hr/benefits", permission: "hrm.benefits.view", addonSlug: "benefits-admin" },
          { key: "hr_comp_posh", label: "POSH & Statutory Calendar", path: "/hr/compliance/posh-calendar", permission: "hrm.compliance.view", addonSlug: "posh-compliance" },
          { key: "hr_comp_clra", label: "Contract Labour (CLRA)", path: "/hr/compliance/clra", permission: "hrm.compliance.view", addonSlug: "clra-management" },
          { key: "hr_plant_ops", label: "Plant Operations", path: "/hr/plant-operations", permission: "hrm.plant-operations.view", addonSlug: "plant-operations" },
        ],
      },
      {
        key: "hrm_assets",
        label: "Assets Management",
        icon: "ph-laptop",
        coreKey: "hrms",
        permission: "hrm.assets.view",
        priority: 16,
        children: [
          { key: "hr_ast_reg", label: "Assets Register", path: "/hr/assets", permission: "hrm.assets.view" },
          { key: "hr_ast_typ", label: "Asset Types", path: "/hr/assets/types", permission: "hrm.assets.manage" },
          { key: "hr_ast_dep", label: "Asset Depreciation", path: "/hr/assets/depreciation", permission: "hrm.assets.view" },
          { key: "hr_ast_mnt", label: "Requests & Maintenance", path: "/hr/assets/requests-maintenance", permission: "hrm.assets.approve" },
          { key: "hr_ast_disp", label: "Asset Disposal", path: "/disposal", permission: "hrm.assets.manage" },
        ],
      },
      {
        key: "hrm_documents",
        label: "HR Documents & Files",
        icon: "ph-file-text",
        coreKey: "hrms",
        permission: "hrm.hrm-documents.view",
        priority: 17,
        children: [
          { key: "hr_doc_vault", label: "HR Documents Vault", path: "/hr/documents", permission: "hrm.hrm-documents.view" },
          { key: "hr_doc_cat", label: "Document Categories", path: "/hr/documents/categories", permission: "hrm.hrm-documents.manage" },
          { key: "hr_doc_comp", label: "Document Compliance", path: "/hr/documents/compliance", permission: "hrm.hrm-documents.view" },
          { key: "hr_doc_ctpl", label: "Contract Templates", path: "/hr/documents/contract-templates", permission: "hrm.contracts.manage" },
          { key: "hr_doc_ltr", label: "HR Letters & Requests", path: "/hr/documents/letters", permission: "hrm.hrm-documents.view" },
          { key: "hr_doc_tpl", label: "Document Templates", path: "/hr/documents/templates", permission: "hrm.hrm-documents.manage" },
          { key: "hr_doc_ack", label: "Acknowledgements", path: "/hr/documents/acknowledgements", permission: "hrm.acknowledgments.view" },
          { key: "hr_doc_files", label: "HR File Manager", path: "/hr/files", permission: "hrm.hrm-documents.view" },
        ],
      },
      {
        key: "hrm_settings",
        label: "HR Settings & Policies",
        icon: "ph-sliders",
        coreKey: "hrms",
        permission: "hrm.hr-settings.view",
        priority: 18,
        children: [
          { key: "hr_set_hub", label: "HR Settings Hub", path: "/hr/settings", permission: "hrm.hr-settings.view" },
          { key: "hr_set_pol", label: "HR Policies", path: "/hr/settings/hr-policies", permission: "hrm.company-policies.view" },
          { key: "hr_set_rem", label: "Reminder Automation", path: "/hr/settings/reminders", permission: "hrm.hr-settings.manage" },
        ],
      },
    ],
  },

  {
    key: "customer_support",
    title: "Customer Support",
    tier: "modules",
    items: [
      {
        key: "sc_support_ticket",
        label: "Support Ticket",
        icon: "ph-lifebuoy",
        coreKey: "support",
        priority: 1,
        children: [
          { key: "sc_tickets", label: "Tickets", path: "/tickets", permission: "support.tickets.view" },
          { key: "sc_support_ext", label: "Helpdesk Queue", path: "/support", addonSlug: "support", permission: "support.tickets.view" },
          { key: "sc_ticket_reports", label: "Ticket Reports", path: "/ticket-reports", permission: "support.tickets.view" },
          { key: "sc_knowledge_base", label: "Knowledge Base", path: "/knowledge-base", permission: "support.faq.view" },
          { key: "sc_faq", label: "FAQ", path: "/faq", permission: "support.faq.view" },
          { key: "sc_contact", label: "Contact", path: "/contacts", permission: "support.tickets.view" },
          { key: "sc_system_setup", label: "SLA Setup", path: "/sla-management", permission: "support.tickets.manage" },
        ],
      },
      { key: "sc_help_desk", label: "Employee Help Desk", icon: "ph-headset", path: "/me/helpdesk", priority: 2 },
      { key: "sc_tenant_support", label: "Platform Support", icon: "ph-chat-teardrop-dots", path: "/tenant/support", adminOnly: true, priority: 3 },
    ],
  },

  {
    key: "communication_collaboration",
    title: "Communication & Collaboration",
    tier: "modules",
    items: [
      {
        key: "cc_meetings",
        label: "Meetings & Video",
        icon: "ph-video-camera",
        priority: 1,
        children: [
          { key: "cc_meeting_hub", label: "Meeting Hub", path: "/meeting-hub" },
          { key: "cc_hr_meetings", label: "HR Meetings", path: "/hr/meetings", permission: "hrm.meetings.view" },
          { key: "cc_action_items", label: "Action Items", path: "/hr/meetings/action-items", permission: "hrm.meetings.view" },
          { key: "cc_rooms", label: "Meeting Rooms", path: "/hr/meetings/rooms", permission: "hrm.meetings.view" },
          { key: "cc_types", label: "Meeting Types", path: "/hr/meetings/types", permission: "hrm.meetings.view" },
          { key: "cc_zoom", label: "Zoom Meetings", path: "/hr/zoom-meetings", permission: "hrm.meetings.view" },
        ],
      },
      { key: "cc_notes", label: "Notes", icon: "ph-note-pencil", path: "/apps/notes", priority: 2 },
      { key: "cc_call_history", label: "Call History", icon: "ph-phone-call", path: "/call-history", priority: 3 },
      { key: "cc_notice_board", label: "Notice Board", icon: "ph-megaphone", path: "/notice-board", addonSlug: "notice-board", permission: "hrm.announcements.view", priority: 4 },
      { key: "cc_suggestion_box", label: "Suggestion Box", icon: "ph-lightbulb", path: "/suggestion-box", addonSlug: "suggestion-box", permission: "hrm.suggestions.view", priority: 5 },
      { key: "cc_internal_reminders", label: "Internal Reminders", icon: "ph-bell-ringing", path: "/internal-reminders", addonSlug: "internal-reminders", permission: "hrm.dashboard.view", priority: 6 },
      { key: "cc_whatsapp_bot", label: "WhatsApp HR Bot", icon: "ph-whatsapp-logo", path: "/hr/communications/whatsapp-bot", coreKey: "hrms", permission: "hrm.communications.view", addonSlug: "whatsapp-ess-bot", priority: 7 },
    ],
  },

  {
    key: "ai_automation",
    title: "AI & Automation",
    tier: "modules",
    items: [
      {
        key: "ai_suite",
        label: "AI Suite & Copilots",
        icon: "ph-sparkle",
        priority: 1,
        children: [
          { key: "uai_assistant", label: "AI Assistant", path: "/addons/ai-assistant/settings", addonSlug: "ai-assistant", permission: "analytics.dashboard.view" },
          { key: "uai_usage", label: "AI Assistant Usage", path: "/addons/ai-assistant/usage", addonSlug: "ai-assistant", permission: "analytics.dashboard.view" },
          { key: "uai_doc_gen", label: "AI Document Studio", path: "/addons/ai-document/generate", addonSlug: "ai-document", permission: "analytics.dashboard.view" },
          { key: "uai_people_ai", label: "People Analytics & AI", path: "/hr/analytics/people-ai", coreKey: "hrms", permission: "hrm.analytics.view", addonSlug: "people-analytics-ai" },
          { key: "uai_agents", label: "AI Agents & Governance", path: "/hr/ai-agents", adminOnly: true },
          { key: "uai_advisor", label: "AI Business Advisor", path: "/ai-business-advisor", addonSlug: "ai-business-advisor", permission: "analytics.dashboard.view" },
          { key: "uai_writer", label: "AI Writer", path: "/ai-writer", addonSlug: "ai-document", permission: "analytics.dashboard.view" },
          { key: "uai_ocr", label: "AI OCR", path: "/ai-ocr", coreKey: "finance", permission: "finance.accounts.view", addonSlug: "ai-ocr" },
          { key: "uai_config", label: "AI Configuration", path: "/ai-configuration", adminOnly: true },
          { key: "uai_settings", label: "AI API Credentials", path: "/ai-settings", adminOnly: true },
        ],
      },
      {
        key: "auto_workflows",
        label: "Workflows & E-Signature",
        icon: "ph-flow-arrow",
        priority: 2,
        children: [
          { key: "app_workflows", label: "Workflow Studio", path: "/workflows", addonSlug: "workflows", adminOnly: true },
          { key: "app_workflow_actions", label: "Workflow Actions", path: "/workflow-actions", adminOnly: true },
          { key: "app_approvals", label: "Workflow Approvals", path: "/workflow-approvals", adminOnly: true },
          { key: "app_approval_levels", label: "Approval Hierarchy", path: "/workflow-approval-levels", adminOnly: true },
          { key: "app_workflow_requests", label: "Request Management", path: "/workflow-requests", addonSlug: "request-management" },
          { key: "app_esignature", label: "E-Signature Studio", path: "/esignature", addonSlug: "signature" },
        ],
      },
    ],
  },

  {
    key: "reports_analytics",
    title: "Reports & Analytics",
    tier: "modules",
    items: [
      {
        key: "ra_smart_dash",
        label: "Smart Dashboard",
        icon: "ph-chart-pie",
        addonSlug: "smart-dashboard",
        permission: "analytics.dashboard.view",
        priority: 1,
        children: [
          { key: "ra_sd_ov", label: "Executive Overview", path: "/smart-dashboard", addonSlug: "smart-dashboard", permission: "analytics.dashboard.view" },
          { key: "ra_sd_fin", label: "Financial Analytics", path: "/smart-dashboard/financial", addonSlug: "smart-dashboard", permission: "analytics.dashboard.view" },
          { key: "ra_sd_sal", label: "Sales & Customer", path: "/smart-dashboard/sales", addonSlug: "smart-dashboard", permission: "analytics.dashboard.view" },
          { key: "ra_sd_ops", label: "Operational Analytics", path: "/smart-dashboard/operational", addonSlug: "smart-dashboard", permission: "analytics.dashboard.view" },
        ],
      },
      {
        key: "ra_smart_reports",
        label: "Smart Reports",
        icon: "ph-presentation-chart",
        addonSlug: "smart-reports",
        priority: 2,
        children: [
          { key: "ra_sr_cat", label: "Reports Catalogue", path: "/smart-reports", addonSlug: "smart-reports" },
          { key: "ra_sr_att", label: "Attendance Summary", path: "/smart-reports/attendance-summary", addonSlug: "smart-reports" },
          { key: "ra_sr_pay", label: "Payroll Sheet", path: "/smart-reports/payroll-sheet", addonSlug: "smart-reports" },
          { key: "ra_sr_lv", label: "Leave Utilization", path: "/smart-reports/leave-report", addonSlug: "smart-reports" },
          { key: "ra_sr_sal", label: "Sales Invoices", path: "/smart-reports/sales-invoice", addonSlug: "smart-reports" },
          { key: "ra_sr_pur", label: "Purchase Invoices", path: "/smart-reports/purchase-invoice", addonSlug: "smart-reports" },
          { key: "ra_sr_deal", label: "Deal Pipeline", path: "/smart-reports/deal-pipeline", addonSlug: "smart-reports" },
          { key: "ra_sr_stk", label: "Product Stock", path: "/smart-reports/product-stock", addonSlug: "smart-reports" },
          { key: "ra_sr_prj", label: "Project Progress", path: "/smart-reports/project-progress", addonSlug: "smart-reports" },
        ],
      },
      {
        key: "ra_hr_reports",
        label: "HR Reports",
        icon: "ph-chart-bar",
        coreKey: "hrms",
        permission: "hrm.reports.view",
        priority: 3,
        children: [
          { key: "hr_rep_hc", label: "Headcount & Attrition", path: "/hr/reports/headcount", permission: "hrm.reports.view" },
          { key: "hr_rep_att", label: "Attrition Analysis", path: "/hr/reports/attrition", permission: "hrm.reports.view" },
          { key: "hr_rep_atd", label: "Attendance Report", path: "/hr/reports/attendance", permission: "hrm.reports.view" },
          { key: "hr_rep_lv", label: "Leave Report", path: "/hr/reports/leave", permission: "hrm.reports.view" },
          { key: "hr_rep_pay", label: "Payroll Report", path: "/hr/reports/payroll", permission: "hrm.reports.view" },
          { key: "hr_rep_prf", label: "Performance Report", path: "/hr/reports/performance", permission: "hrm.reports.view" },
          { key: "hr_rep_rec", label: "Recruitment Report", path: "/hr/reports/recruitment", permission: "hrm.reports.view" },
          { key: "hr_rep_trn", label: "Training & LMS Report", path: "/hr/reports/training", permission: "hrm.reports.view" },
          { key: "hr_rep_st", label: "Statutory Report", path: "/hr/reports/statutory", permission: "hrm.reports.view" },
          { key: "hr_rep_cst", label: "Custom Reports", path: "/hr/reports/custom", permission: "hrm.reports.view" },
        ],
      },
      {
        key: "ra_learning",
        label: "Learning Analytics",
        icon: "ph-chart-line",
        path: "/learning-analytics",
        coreKey: "hrms",
        permission: "hrm.training.view",
        priority: 4,
      },
    ],
  },

  {
    key: "apps_integrations",
    title: "Apps & Integrations",
    tier: "modules",
    adminOnly: true,
    items: [
      { key: "ai_marketplace", label: "Add-on Marketplace", icon: "ph-storefront", path: "/tenant/addon", priority: 1 },
      { key: "ai_all_apps", label: "All Connected Apps", icon: "ph-squares-four", path: "/apps/integrations/all-apps", priority: 2 },
      { key: "ai_integrations", label: "Tenant Integrations", icon: "ph-plugs-connected", path: "/tenant/integrations", priority: 3 },
      { key: "ai_enterprise", label: "Enterprise Integrations Hub", icon: "ph-buildings", path: "/hr/integrations/enterprise", addonSlug: "enterprise-integrations", priority: 4 },
      {
        key: "ai_connectors",
        label: "External Connectors",
        icon: "ph-webhooks-logo",
        priority: 5,
        children: [
          { key: "ai_google", label: "Google Workspace", path: "/google-workspace", addonSlug: "google-workspace-integration" },
          { key: "ai_wa_onb", label: "WhatsApp Onboarding", path: "/tenant/whatsapp-onboarding" },
          { key: "ai_wa_alrt", label: "WhatsApp Alerts", path: "/whatsapp-alerts", addonSlug: "whatsapp-alerts" },
          { key: "ai_sms", label: "SMS Gateway", path: "/sms-gateway", addonSlug: "sms-gateway" },
          { key: "ai_razorpay", label: "Razorpay Gateway", path: "/razorpay-gateway", addonSlug: "razorpay-gateway" },
          { key: "ai_webhooks", label: "Outbound Webhooks", path: "/addons/webhook/endpoints", addonSlug: "outbound-webhooks" },
          { key: "ai_pub_api", label: "Public API Keys", path: "/public-api", addonSlug: "public-api" },
          { key: "ai_bio", label: "Biometric Cloud Sync", path: "/tenant/biometric-sync", addonSlug: "biometric-sync" },
        ],
      },
    ],
  },

  {
    key: "workspace_administration",
    title: "Workspace Administration",
    tier: "modules",
    adminOnly: true,
    items: [
      {
        key: "sys_user_management",
        label: "User Management",
        icon: "ph-users-three",
        priority: 1,
        children: [
          { key: "sys_roles", label: "Roles & Permissions", path: "/tenant/roles", permission: "tenant.roles.view" },
          { key: "sys_users", label: "Users", path: "/tenant/users", permission: "tenant.users.view" },
        ],
      },
      {
        key: "sys_file_manager",
        label: "Storage & File Manager",
        icon: "ph-folder-open",
        priority: 2,
        children: [
          { key: "sys_files_home", label: "File Manager", path: "/tenant/files" },
          { key: "sys_files_storage", label: "Storage Vault & Quotas", path: "/tenant/files/storage" },
          { key: "sys_files_retention", label: "Storage Retention", path: "/tenant/files/storage/retention" },
          { key: "sys_files_security", label: "Security & DLP", path: "/tenant/files/security" },
          { key: "sys_files_connectors", label: "Cloud Connectors", path: "/tenant/files/connectors" },
          { key: "sys_files_webdav", label: "WebDAV Access", path: "/tenant/files/webdav" },
        ],
      },
      {
        key: "sys_workspace_config",
        label: "Workspace Setup & Templates",
        icon: "ph-sliders-horizontal",
        priority: 3,
        children: [
          { key: "uta_modules", label: "Core Modules", path: "/tenant/modules" },
          { key: "uta_domain", label: "Custom Domain", path: "/tenant/domain" },
          { key: "uta_custom_fields", label: "Dynamic Custom Fields", path: "/custom-fields", addonSlug: "custom-fields" },
          { key: "uta_hrm_setup", label: "HRM Setup", path: "/tenant/hrm-setup" },
          { key: "uta_mail_tpl", label: "Mail Templates", path: "/tenant/mail-templates" },
          { key: "uta_mail_settings", label: "Mail Settings", path: "/tenant/mail-settings" },
          { key: "uta_inv_tpl", label: "Invoice Templates", path: "/settings/invoice-templates" },
          { key: "uta_onboarding", label: "Workspace Onboarding", path: "/tenant/onboarding" },
        ],
      },
      {
        key: "sys_plan",
        label: "Plan & Billing",
        icon: "ph-crown",
        priority: 4,
        children: [
          { key: "sys_setup_subscription_plan", label: "Subscription Plan", path: "/tenant/subscription" },
          { key: "sys_subscription_overview", label: "Subscription Overview", path: "/subscription" },
          { key: "sys_bank_transfer_request", label: "Billing & Transfers", path: "/tenant/billing" },
        ],
      },
      {
        key: "sys_ops_security",
        label: "Security & Maintenance",
        icon: "ph-shield-check",
        priority: 5,
        children: [
          { key: "uta_data", label: "Data & Export", path: "/tenant/data" },
          { key: "uta_audit", label: "Tenant Audit Logs", path: "/tenant/audit-logs" },
          { key: "uta_activity", label: "Activity Logs", path: "/activity-logs", addonSlug: "activity-logs" },
          { key: "uta_backup", label: "Backup & Restore", path: "/backup-restore", addonSlug: "backup-restore" },
          { key: "uta_ban_ip", label: "IP Access & Bans", path: "/ban-ip-address", superAdminOnly: true },
          { key: "uta_cronjob", label: "Scheduled Jobs", path: "/cronjob", superAdminOnly: true },
          { key: "uta_clear_cache", label: "System Cache", path: "/clear-cache", superAdminOnly: true },
        ],
      },
      {
        key: "sys_verticals",
        label: "Industrial Verticals",
        icon: "ph-buildings",
        addonSlug: "enterprise-industrial-verticals",
        priority: 6,
        children: [
          { key: "vert_builder", label: "Vertical Pack Builder", path: "/verticals/pack-builder", addonSlug: "vertical-pack-engine" },
          { key: "vert_health", label: "Healthcare & Hospital", path: "/verticals/healthcare", addonSlug: "healthcare-hospital" },
          { key: "vert_edu", label: "Education & School", path: "/verticals/education", addonSlug: "education-school" },
          { key: "vert_hosp", label: "Hospitality, Property & Spa", path: "/verticals/hospitality", addonSlug: "hospitality-hotel" },
          { key: "vert_fleet", label: "Fleet, Logistics, Site & Legal", path: "/verticals/fleet-ops", addonSlug: "fleet-garage" },
        ],
      },
      {
        key: "sys_settings",
        label: "Workspace Settings",
        icon: "ph-gear",
        path: "/tenant/settings",
        priority: 7,
      },
    ],
  },
];

/**
 * Legacy export kept empty for backward compatibility — all items have been
 * reassigned into canonical MasterHRMS sections in `TENANT_SIDEBAR_SECTIONS`.
 */
export const TENANT_UNDEFINED_GROUPS: TenantNavItem[] = [];

/** Match helper that respects `?tab=...` when specified on a sidebar item. */
export function isTenantNavPathActive(
  itemPath: string | undefined,
  currentPathname: string,
  currentTab: string | null,
): boolean {
  if (!itemPath) return false;
  const [basePath, qs] = itemPath.split("?");
  if (qs) {
    const params = new URLSearchParams(qs);
    const targetTab = params.get("tab");
    if (targetTab) {
      return currentPathname === basePath && currentTab === targetTab;
    }
  }
  return currentPathname === basePath;
}

/** Recursively check if an item or any descendant is active for the current URL. */
export function isTenantNavTreeActive(
  item: TenantNavItem,
  currentPathname: string,
  currentTab: string | null,
): boolean {
  if (isTenantNavPathActive(item.path, currentPathname, currentTab)) return true;
  if (item.children) {
    return item.children.some((c) => isTenantNavTreeActive(c, currentPathname, currentTab));
  }
  return false;
}

/** Collect all submenu keys on the active path so parents and grandparents auto-expand. */
export function collectActiveTenantMenuKeys(
  items: TenantNavItem[],
  currentPathname: string,
  currentTab: string | null,
  acc: string[] = [],
): string[] {
  for (const item of items) {
    if (item.children && item.children.length > 0) {
      if (isTenantNavTreeActive(item, currentPathname, currentTab)) {
        acc.push(item.key);
        collectActiveTenantMenuKeys(item.children, currentPathname, currentTab, acc);
      }
    }
  }
  return acc;
}
