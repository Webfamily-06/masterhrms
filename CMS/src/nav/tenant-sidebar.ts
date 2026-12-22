/**
 * Authoritative Tenant Sidebar Menu Structure & Order (MasterHRMS Phase 2 Consolidated Architecture).
 *
 * Canonical 3-Tier Tenant Sidebar Hierarchy:
 *   SECTION 1: Dashboard (Workspace Dashboard `/tenant/dashboard` + Module Dashboards)
 *   SECTION 2: Apps (rendered dynamically by CommonAppsNavigation: Chat, Calendar, Tasks & To-do, Mail)
 *   SECTION 3: Business Modules
 *     1. Work Management (100% preserved)
 *     2. Sales & CRM (100% preserved — Retail/Cashier/CRM RBAC intact)
 *     3. Procurement & Inventory (100% preserved — POS/Store Manager/Cashier RBAC intact)
 *     4. Finance & Accounting (100% preserved — duplicates removed)
 *     5. HR & People (Consolidated Phase 2 HR Hubs + 4 Phase 1 Payroll Hubs)
 *     6. Customer Support (100% preserved)
 *     7. Communication & Collaboration (Consolidated HR Meetings)
 *     8. AI & Automation (100% preserved)
 *     9. Reports & Analytics (Smart Dashboard, Smart Reports, Consolidated HR Reports Hub)
 *    10. Workspace Administration (Consolidated to the 10 Canonical Tenant Hubs with `/tenant/dashboard`)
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
  // SECTION 1: DASHBOARD (Tenant Hub 1/10: /tenant/dashboard)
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
          { key: "dash_project", label: "Project Dashboard", path: "/project-dashboard", coreKey: "projects", permission: "project.dashboard.view" },
          { key: "dash_crm", label: "CRM Dashboard", path: "/crm-dashboard", coreKey: "crm", permission: "crm.dashboard.view" },
          { key: "dash_deals", label: "Deals Dashboard", path: "/deals-dashboard", coreKey: "crm", permission: "crm.deals.view" },
          { key: "dash_sales", label: "Sales Dashboard", path: "/sales-dashboard", coreKey: "commerce", anyPermissions: ["pos.dashboard.view", "pos.sales.view", "crm.dashboard.view"] },
          { key: "dash_pos", label: "POS Dashboard", path: "/pos-dashboard", coreKey: "commerce", permission: "pos.dashboard.view" },
          { key: "dash_inventory", label: "Inventory Dashboard", path: "/inventory-dashboard", coreKey: "commerce", permission: "inventory.dashboard.view" },
          { key: "dash_procurement", label: "Procurement Dashboard", path: "/procurement-dashboard", coreKey: "commerce", permission: "procurement.dashboard.view" },
          { key: "dash_finance", label: "Finance Dashboard", path: "/finance-dashboard", coreKey: "finance", permission: "finance.dashboard.view" },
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
          { key: "wm_proj_templates", label: "Project Templates", path: "/projects/templates", permission: "project.projects.manage", priority: 9 },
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
          { key: "sr_crm_system_setup", label: "Pipelines & Setup", path: "/pipeline", permission: "crm.deals.view", priority: 8 },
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
          { key: "sr_contract_list", label: "Contracts", path: "/hr/documents?tab=contracts", permission: "hrm.contracts.view" },
          { key: "sr_contract_types", label: "Contract Templates & Types", path: "/hr/documents?tab=templates", permission: "hrm.contracts.manage" },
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
          { key: "af_category", label: "Goal Categories", path: "/hr/performance?tab=cycles", permission: "hrm.performance.view" },
        ],
      },
    ],
  },

  {
    key: "hr_people",
    title: "HR & People",
    tier: "modules",
    items: [
      { key: "hrm_approvals", label: "Approvals Center", icon: "ph-check-circle", path: "/hr/approvals", coreKey: "hrms", permission: "hrm.approvals.view", priority: 1 },
      { key: "hrm_helpdesk", label: "HR Helpdesk", icon: "ph-lifebuoy", path: "/hr/helpdesk", coreKey: "hrms", permission: "hrm.dashboard.view", priority: 2 },
      { key: "hrm_employees", label: "Employee Directory", icon: "ph-users", path: "/hr/employees", coreKey: "hrms", permission: "hrm.employees.view", priority: 3 },
      { key: "hrm_org", label: "Organization Hub", icon: "ph-buildings", path: "/hr/organization", coreKey: "hrms", permission: "hrm.departments.view", priority: 4 },
      {
        key: "hrm_attendance",
        label: "Attendance",
        icon: "ph-clock",
        coreKey: "hrms",
        permission: "hrm.attendance.view",
        priority: 5,
        children: [
          { key: "hr_att_hub", label: "Attendance Hub", path: "/hr/attendance", permission: "hrm.attendance.view" },
          { key: "hr_att_setup", label: "Attendance Setup", path: "/hr/attendance/setup", permission: "hrm.attendance.manage" },
          { key: "hr_att_kiosk", label: "Shop-Floor Kiosk", path: "/hr/attendance/kiosk", permission: "hrm.attendance.manage", addonSlug: "smart-attendance" },
          { key: "hr_fld_hub", label: "Field Operations", path: "/hr/field", permission: "hrm.attendance.view" },
        ],
      },
      {
        key: "hrm_leave",
        label: "Leave Management",
        icon: "ph-calendar-check",
        coreKey: "hrms",
        permission: "hrm.leave.view",
        priority: 6,
        children: [
          { key: "hr_lv_hub", label: "Leave Hub", path: "/hr/leave", permission: "hrm.leave.view" },
          { key: "hr_lv_setup", label: "Leave Setup", path: "/hr/leave/setup", permission: "hrm.leave-policies.view" },
        ],
      },
      { key: "hrm_recruitment", label: "Recruitment (ATS)", icon: "ph-user-plus", path: "/hr/recruitment", coreKey: "hrms", permission: "hrm.recruitment.view", priority: 7 },
      { key: "hrm_lifecycle", label: "Employee Lifecycle", icon: "ph-git-branch", path: "/hr/lifecycle", coreKey: "hrms", permission: "hrm.employees.view", priority: 8 },
      { key: "hrm_performance", label: "Performance & OKRs", icon: "ph-chart-line-up", path: "/hr/performance", coreKey: "hrms", permission: "hrm.performance.view", priority: 9 },
      { key: "hrm_training", label: "Training & LMS", icon: "ph-graduation-cap", path: "/hr/training", coreKey: "hrms", permission: "hrm.training.view", priority: 10 },
      { key: "hrm_engagement", label: "Engagement & Awards", icon: "ph-trophy", path: "/hr/engagement", coreKey: "hrms", permission: "hrm.awards.view", priority: 11 },
      {
        key: "hrm_payroll",
        label: "Payroll Management",
        icon: "ph-money",
        coreKey: "hrms",
        permission: "hrm.payroll.view",
        priority: 12,
        children: [
          { key: "hr_pay_run", label: "Run Payroll", path: "/hr/payroll", permission: "hrm.payroll.view" },
          { key: "hr_pay_people", label: "People Pay", path: "/hr/payroll/people", permission: "hrm.payroll.view" },
          { key: "hr_pay_compliance", label: "Compliance & Tax", path: "/hr/payroll/compliance", permission: "hrm.payroll.view" },
          { key: "hr_pay_settings", label: "Payroll Settings", path: "/hr/payroll/settings", permission: "hrm.payrolls.manage" },
        ],
      },
      {
        key: "hrm_benefits_compliance",
        label: "Benefits & Compliance",
        icon: "ph-shield-check",
        coreKey: "hrms",
        permission: "hrm.benefits.view",
        priority: 13,
        children: [
          { key: "hr_ben_main", label: "Benefits, Insurance & ESOP", path: "/hr/benefits", permission: "hrm.benefits.view", addonSlug: "benefits-admin" },
          { key: "hr_comp_hub", label: "POSH & CLRA Compliance", path: "/hr/compliance", permission: "hrm.compliance.view" },
          { key: "hr_plant_ops", label: "Plant Operations", path: "/hr/plant-operations", permission: "hrm.plant-operations.view", addonSlug: "plant-operations" },
        ],
      },
      { key: "hrm_assets", label: "Assets Management", icon: "ph-laptop", path: "/hr/assets", coreKey: "hrms", permission: "hrm.assets.view", priority: 14 },
      {
        key: "hrm_documents",
        label: "HR Documents & Files",
        icon: "ph-file-text",
        coreKey: "hrms",
        permission: "hrm.hrm-documents.view",
        priority: 15,
        children: [
          { key: "hr_doc_vault", label: "Documents & Contracts Hub", path: "/hr/documents", permission: "hrm.hrm-documents.view" },
          { key: "hr_doc_files", label: "HR File Manager", path: "/hr/files", permission: "hrm.hrm-documents.view" },
        ],
      },
      { key: "hrm_settings", label: "HR Settings & Policies", icon: "ph-sliders", path: "/hr/settings", coreKey: "hrms", permission: "hrm.hr-settings.view", priority: 16 },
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
    ],
  },

  {
    key: "communication_collaboration",
    title: "Communication & Collaboration",
    tier: "modules",
    items: [
      { key: "cc_meetings", label: "Meetings & Video", icon: "ph-video-camera", path: "/hr/meetings", coreKey: "hrms", permission: "hrm.meetings.view", priority: 1 },
      { key: "cc_notes", label: "Notes", icon: "ph-note-pencil", path: "/apps/notes", priority: 2 },
      { key: "cc_call_history", label: "Call History", icon: "ph-phone-call", path: "/call-history", priority: 3 },
      { key: "cc_notice_board", label: "Notice Board", icon: "ph-megaphone", path: "/notice-board", addonSlug: "notice-board", permission: "hrm.announcements.view", priority: 4 },
      { key: "cc_suggestion_box", label: "Suggestion Box", icon: "ph-lightbulb", path: "/suggestion-box", addonSlug: "suggestion-box", permission: "hrm.suggestions.view", priority: 5 },
      { key: "cc_internal_reminders", label: "Internal Reminders", icon: "ph-bell-ringing", path: "/internal-reminders", addonSlug: "internal-reminders", permission: "hrm.dashboard.view", priority: 6 },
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
          { key: "uai_people_ai", label: "People Analytics & AI", path: "/hr/analytics?tab=people-ai", coreKey: "hrms", permission: "hrm.analytics.view", addonSlug: "people-analytics-ai" },
          { key: "uai_agents", label: "AI Agents & Governance", path: "/hr/analytics?tab=ai-agents", adminOnly: true },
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
        label: "HR Reports Hub",
        icon: "ph-chart-bar",
        path: "/hr/reports",
        coreKey: "hrms",
        permission: "hrm.reports.view",
        priority: 3,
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

  // ═══════════════════════════════════════════════════════════════════════════
  // WORKSPACE ADMINISTRATION — Consolidated to 9 Hubs (+ /tenant/dashboard = 10 Tenant Hubs)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: "workspace_administration",
    title: "Workspace Administration",
    tier: "modules",
    adminOnly: true,
    items: [
      { key: "sys_users", label: "Users & Access", icon: "ph-users-three", path: "/tenant/users", permission: "tenant.users.view", priority: 1 },
      { key: "sys_roles", label: "Roles & Permissions", icon: "ph-shield-star", path: "/tenant/roles", permission: "tenant.roles.view", priority: 2 },
      { key: "sys_billing", label: "Billing, Plan & Add-ons", icon: "ph-crown", path: "/tenant/billing", priority: 3 },
      { key: "sys_settings", label: "Workspace Settings", icon: "ph-gear", path: "/tenant/settings", priority: 4 },
      { key: "sys_communications", label: "Email & Communications", icon: "ph-envelope-simple", path: "/tenant/communications", priority: 5 },
      { key: "sys_integrations", label: "Integrations & Storage", icon: "ph-plugs-connected", path: "/tenant/integrations", priority: 6 },
      { key: "sys_audit_logs", label: "Audit & Login Logs", icon: "ph-shield-check", path: "/tenant/audit-logs", priority: 7 },
      { key: "sys_support", label: "Platform Support", icon: "ph-lifebuoy", path: "/tenant/support", priority: 8 },
      { key: "sys_onboarding", label: "Workspace Onboarding", icon: "ph-rocket-launch", path: "/tenant/onboarding", priority: 9 },
      {
        key: "sys_verticals",
        label: "Industrial Verticals",
        icon: "ph-buildings",
        addonSlug: "enterprise-industrial-verticals",
        priority: 10,
        children: [
          { key: "vert_builder", label: "Vertical Pack Builder", path: "/verticals/pack-builder", addonSlug: "vertical-pack-engine" },
          { key: "vert_health", label: "Healthcare & Hospital", path: "/verticals/healthcare", addonSlug: "healthcare-hospital" },
          { key: "vert_edu", label: "Education & School", path: "/verticals/education", addonSlug: "education-school" },
          { key: "vert_hosp", label: "Hospitality, Property & Spa", path: "/verticals/hospitality", addonSlug: "hospitality-hotel" },
          { key: "vert_fleet", label: "Fleet, Logistics, Site & Legal", path: "/verticals/fleet-ops", addonSlug: "fleet-garage" },
        ],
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
