/**
 * Authoritative Tenant Sidebar Menu Structure & Order.
 *
 * Sections and items follow the exact user-specified order:
 *   1. Sales & Revenue
 *   2. Purchase & Inventory
 *   3. Project Management
 *   4. Accounting & Finance
 *   5. HRM
 *   6. Support & Communication
 *   7. System
 *
 * Any tenant page / dashboard / add-on / HR sub-module not listed here is rendered
 * under the "Undefined" section below these groups in `DreamsSidebar`.
 */

export interface TenantNavItem {
  key: string;
  label: string;
  icon?: string;
  path?: string;
  children?: TenantNavItem[];
  /** Optional module entitlement gate passed to `isModuleAllowed`. */
  moduleKey?: string;
  /** Optional core-module key (`crm`, `hrms`, `projects`, `support`, `sales`, `accounting`, `pos`, `inventory`, `purchase`). */
  coreKey?: string;
}

export interface TenantNavSection {
  key: string;
  title: string;
  items: TenantNavItem[];
}

export const TENANT_SIDEBAR_SECTIONS: TenantNavSection[] = [
  {
    key: "main",
    title: "Main",
    items: [
      {
        key: "dashboards",
        label: "Dashboards",
        icon: "ph-squares-four",
        children: [
          { key: "dash_tenant", label: "Workspace Dashboard", path: "/tenant/dashboard" },
          { key: "dash_me", label: "Employee Dashboard", path: "/me/dashboard" },
          { key: "dash_deals", label: "Deals Dashboard", path: "/deals-dashboard" },
          { key: "dash_hr", label: "HR Dashboard", path: "/hr/dashboard" },
          { key: "dash_payroll", label: "Payroll Dashboard", path: "/hr/payroll/dashboard" },
          { key: "dash_recruitment", label: "Recruitment Dashboard", path: "/hr/recruitment/dashboard" },
          { key: "dash_finance", label: "Finance Dashboard", path: "/finance-dashboard" },
          { key: "dash_asset", label: "Asset Dashboard", path: "/asset-dashboard" },
          { key: "dash_support", label: "Support Dashboard", path: "/support-dashboard" },
          { key: "dash_inventory", label: "Inventory Dashboard", path: "/inventory-dashboard" },
          { key: "dash_pos", label: "POS Dashboard", path: "/pos-dashboard" },
          { key: "dash_sales", label: "Sales Dashboard", path: "/sales-dashboard" },
          { key: "dash_procurement", label: "Procurement Dashboard", path: "/procurement-dashboard" },
          { key: "dash_crm", label: "CRM Dashboard", path: "/crm-dashboard" },
          { key: "dash_project", label: "Project Dashboard", path: "/project-dashboard" },
          { key: "dash_analytics", label: "Analytics Hub", path: "/analytics" },
        ],
      },
      {
        key: "apps",
        label: "Applications",
        icon: "ph-app-window",
        children: [
          { key: "app_chat", label: "Chat", path: "/chat" },
          { key: "app_email", label: "Email", path: "/email" },
          { key: "app_notes", label: "Notes", path: "/notes" },
          { key: "app_approvals", label: "Workflow Approvals", path: "/workflow-approvals" },
          { key: "app_documents", label: "Document Repository", path: "/documents" },
          { key: "app_todo", label: "To-Do & Tasks", path: "/hr/todo" },
        ],
      },
    ],
  },
  {
    key: "sales_revenue",
    title: "Sales & Revenue",
    items: [
      {
        key: "sr_proposal",
        label: "Proposal",
        icon: "ph-file-text",
        path: "/proposals",
      },
      {
        key: "sr_sales_invoice",
        label: "Sales Invoice",
        icon: "ph-receipt",
        children: [
          { key: "sr_sales_invoice_list", label: "Sales Invoice", path: "/invoices" },
          {
            key: "sr_sales_invoice_returns",
            label: "Sales Invoice Returns",
            path: "/returns?tab=sales-returns",
          },
        ],
      },
      {
        key: "sr_quotation",
        label: "Quotation",
        icon: "ph-quotes",
        path: "/sales-quotes",
      },
      {
        key: "sr_crm",
        label: "CRM",
        icon: "ph-users-three",
        children: [
          { key: "sr_crm_leads", label: "Leads", path: "/leads" },
          { key: "sr_crm_deals", label: "Deals", path: "/deals" },
          {
            key: "sr_crm_reports",
            label: "Reports",
            children: [
              { key: "sr_crm_lead_reports", label: "Lead Reports", path: "/leads-dashboard" },
              {
                key: "sr_crm_deal_reports",
                label: "Deal Reports",
                path: "/smart-reports/deal-pipeline",
              },
            ],
          },
          { key: "sr_crm_system_setup", label: "System Setup", path: "/pipeline" },
        ],
      },
      {
        key: "sr_contract",
        label: "Contract",
        icon: "ph-file-signature",
        children: [
          { key: "sr_contract_list", label: "Contracts", path: "/hr/documents/contracts" },
          {
            key: "sr_contract_types",
            label: "Contract Types",
            path: "/hr/documents/contract-types",
          },
        ],
      },
    ],
  },
  {
    key: "purchase_inventory",
    title: "Purchase & Inventory",
    items: [
      {
        key: "pi_purchase",
        label: "Purchase",
        icon: "ph-shopping-bag",
        children: [
          { key: "pi_purchase_invoice", label: "Purchase Invoice", path: "/purchases" },
          { key: "pi_purchase_returns", label: "Purchase Returns", path: "/purchase-return" },
          { key: "pi_warehouses", label: "Warehouses", path: "/warehouse" },
          { key: "pi_transfers", label: "Transfers", path: "/stock-transfer" },
        ],
      },
      {
        key: "pi_product_service",
        label: "Product & Service",
        icon: "ph-package",
        children: [
          { key: "pi_items", label: "Items", path: "/products?tab=items" },
          { key: "pi_system_setup", label: "System Setup", path: "/products?tab=categories" },
        ],
      },
      {
        key: "pi_pos",
        label: "POS",
        icon: "ph-desktop-tower",
        children: [
          { key: "pi_add_pos", label: "Add POS", path: "/pos?tab=pos" },
          { key: "pi_pos_orders", label: "POS Orders", path: "/pos-orders" },
          { key: "pi_print_barcode", label: "Print Barcode", path: "/barcode-print" },
          {
            key: "pi_pos_reports",
            label: "Reports",
            children: [
              {
                key: "pi_pos_sales_report",
                label: "Sales Report",
                path: "/smart-reports/sales-invoice",
              },
              {
                key: "pi_pos_product_report",
                label: "Product Report",
                path: "/smart-reports/product-stock",
              },
              {
                key: "pi_pos_customer_report",
                label: "Customer Report",
                path: "/sales-analytics",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    key: "project_management",
    title: "Project Management",
    items: [
      {
        key: "pm_project",
        label: "Project",
        icon: "ph-kanban",
        children: [
          { key: "pm_projects", label: "Projects", path: "/projects" },
          { key: "pm_project_report", label: "Project Report", path: "/project-report" },
          { key: "pm_system_setup", label: "System Setup", path: "/projects/templates" },
        ],
      },
      {
        key: "pm_form_builder",
        label: "Form Builder",
        icon: "ph-textbox",
        path: "/forms",
      },
      {
        key: "pm_calendar",
        label: "Calendar",
        icon: "ph-calendar-dots",
        path: "/calendar",
      },
      {
        key: "pm_zoom_meeting",
        label: "Zoom Meeting",
        icon: "ph-video-camera",
        path: "/hr/zoom-meetings",
      },
      {
        key: "pm_timesheet",
        label: "Timesheet",
        icon: "ph-clock-countdown",
        path: "/timesheets",
      },
    ],
  },
  {
    key: "accounting_finance",
    title: "Accounting & Finance",
    items: [
      {
        key: "af_accounting",
        label: "Accounting",
        icon: "ph-calculator",
        children: [
          { key: "af_customer", label: "Customer", path: "/customers" },
          { key: "af_vendor", label: "Vendor", path: "/vendors" },
          { key: "af_revenue", label: "Revenue", path: "/income-expense" },
          { key: "af_expense", label: "Expense", path: "/expenses" },
          {
            key: "af_banking",
            label: "Banking",
            children: [
              {
                key: "af_bank_accounts",
                label: "Bank Accounts",
                path: "/accounting?tab=banking",
              },
              {
                key: "af_bank_transactions",
                label: "Bank Transactions",
                path: "/transactions",
              },
              {
                key: "af_bank_transfers",
                label: "Bank Transfers",
                path: "/cashflow",
              },
            ],
          },
          { key: "af_customer_payments", label: "Customer Payments", path: "/payment-report" },
          { key: "af_vendor_payments", label: "Vendor Payments", path: "/expenses-report" },
          { key: "af_debit_notes", label: "Debit Notes", path: "/returns?tab=debit-notes" },
          { key: "af_credit_notes", label: "Credit Notes", path: "/credit-notes" },
          { key: "af_reports", label: "Reports", path: "/accounting?tab=aging" },
          {
            key: "af_chart_of_accounts",
            label: "Chart Of Accounts",
            path: "/accounting?tab=accounts",
          },
          { key: "af_system_setup", label: "System Setup", path: "/accounting?tab=periods" },
        ],
      },
      {
        key: "af_goal",
        label: "Goal",
        icon: "ph-target",
        children: [
          { key: "af_goals", label: "Goals", path: "/okr?tab=list" },
          { key: "af_milestone", label: "Milestone", path: "/milestones" },
          { key: "af_tracking", label: "Tracking", path: "/okr?tab=checkins" },
          { key: "af_contributions", label: "Contributions", path: "/okr?tab=tree" },
          { key: "af_category", label: "Category", path: "/hr/performance/goal-types" },
        ],
      },
      {
        key: "af_budget_planner",
        label: "Budget Planner",
        icon: "ph-chart-pie-slice",
        children: [
          { key: "af_budget", label: "Budget", path: "/budgets" },
          {
            key: "af_budget_monitoring",
            label: "Budget Monitoring",
            path: "/expenses?tab=budgets",
          },
          {
            key: "af_budget_allocations",
            label: "Budget Allocations",
            path: "/projects/portfolio",
          },
          {
            key: "af_budget_periods",
            label: "Budget Periods",
            path: "/accounting?tab=periods",
          },
        ],
      },
      {
        key: "af_double_entry",
        label: "Double Entry",
        icon: "ph-scales",
        children: [
          {
            key: "af_ledger_summary",
            label: "Ledger Summary",
            path: "/accounting?tab=ledger-summary",
          },
          {
            key: "af_trial_balance",
            label: "Trial Balance",
            path: "/accounting?tab=trial-balance",
          },
          {
            key: "af_balance_sheets",
            label: "Balance Sheets",
            path: "/accounting?tab=statements",
          },
          { key: "af_profit_loss", label: "Profit & Loss", path: "/profit-loss" },
          { key: "af_de_reports", label: "Reports", path: "/accounting?tab=journals" },
        ],
      },
    ],
  },
  {
    key: "hrm",
    title: "HRM",
    items: [
      { key: "hrm_main", label: "HRM", icon: "ph-users-four", path: "/hrm" },
      {
        key: "hrm_performance",
        label: "Performance",
        icon: "ph-chart-line-up",
        path: "/hr/performance",
      },
      {
        key: "hrm_training",
        label: "Training",
        icon: "ph-graduation-cap",
        path: "/hr/training",
      },
      {
        key: "hrm_recruitment",
        label: "Recruitment",
        icon: "ph-user-plus",
        path: "/hr/recruitment",
      },
    ],
  },
  {
    key: "support_communication",
    title: "Support & Communication",
    items: [
      {
        key: "sc_support_ticket",
        label: "Support Ticket",
        icon: "ph-lifebuoy",
        children: [
          { key: "sc_tickets", label: "Tickets", path: "/tickets" },
          { key: "sc_knowledge_base", label: "Knowledge Base", path: "/knowledge-base" },
          { key: "sc_faq", label: "FAQ", path: "/faq" },
          { key: "sc_contact", label: "Contact", path: "/contacts" },
          { key: "sc_system_setup", label: "System Setup", path: "/sla-management" },
        ],
      },
      {
        key: "sc_help_desk",
        label: "Help Desk",
        icon: "ph-headset",
        path: "/helpdesk",
      },
    ],
  },
  {
    key: "system",
    title: "System",
    items: [
      {
        key: "sys_user_management",
        label: "User Management",
        icon: "ph-users-three",
        children: [
          { key: "sys_roles", label: "Roles", path: "/tenant/roles" },
          { key: "sys_users", label: "Users", path: "/tenant/users" },
        ],
      },
      {
        key: "sys_file_manager",
        label: "File Manager",
        icon: "ph-folder-open",
        path: "/tenant/files",
      },
      {
        key: "sys_plan",
        label: "Plan",
        icon: "ph-crown",
        children: [
          {
            key: "sys_setup_subscription_plan",
            label: "Setup Subscription Plan",
            path: "/tenant/subscription",
          },
          {
            key: "sys_bank_transfer_request",
            label: "Bank Transfer Request",
            path: "/tenant/billing",
          },
          { key: "sys_orders", label: "Orders", path: "/tenant/addon" },
        ],
      },
      {
        key: "sys_settings",
        label: "Settings",
        icon: "ph-gear",
        path: "/tenant/settings",
      },
    ],
  },
];

/**
 * Extra tenant workspace pages not explicitly named in the 7 ordered sections above.
 * Shown cleanly grouped under the "Undefined" heading at the bottom of the tenant sidebar.
 */
export const TENANT_UNDEFINED_GROUPS: TenantNavItem[] = [
  {
    key: "undef_sales_inventory_extra",
    label: "Sales, Purchase & Inventory Extras",
    icon: "ph-storefront",
    children: [
      { key: "usi_sales_orders", label: "Sales Orders", path: "/sales-orders" },
      { key: "usi_delivery_notes", label: "Delivery Notes", path: "/delivery-notes" },
      { key: "usi_cash_sales", label: "Cash Sales", path: "/cash-sales" },
      { key: "usi_refunds", label: "Refunds", path: "/refunds" },
      { key: "usi_recurring_inv", label: "Recurring Invoices", path: "/recurring-invoices" },
      { key: "usi_purchase_orders", label: "Purchase Orders", path: "/purchase-orders" },
      { key: "usi_suppliers", label: "Suppliers", path: "/suppliers" },
      { key: "usi_proc_analytics", label: "Procurement Analytics", path: "/procurement-analytics" },
      { key: "usi_manage_stock", label: "Manage Stock", path: "/manage-stock" },
      { key: "usi_stock_adj", label: "Stock Adjustment", path: "/stock-adjustment" },
      { key: "usi_categories", label: "Categories", path: "/categories" },
      { key: "usi_brands", label: "Brands", path: "/brands" },
      { key: "usi_units", label: "Units", path: "/units" },
      { key: "usi_qr_print", label: "QR Code Print", path: "/qr-code-print" },
      { key: "usi_storefront", label: "Storefront Catalog", path: "/store" },
    ],
  },
  {
    key: "undef_crm_projects_extra",
    label: "CRM, Projects & Assets Extras",
    icon: "ph-briefcase",
    children: [
      { key: "ucp_crm_hub", label: "CRM Hub", path: "/crm" },
      { key: "ucp_companies", label: "Companies", path: "/companies" },
      { key: "ucp_campaigns", label: "Campaigns", path: "/campaigns" },
      { key: "ucp_feedback", label: "Customer Feedback", path: "/customer-feedback" },
      { key: "ucp_proj_workload", label: "Team Workload", path: "/projects/workload" },
      { key: "ucp_proj_analytics", label: "Project Analytics", path: "/project-analytics" },
      { key: "ucp_asset_register", label: "Asset Register", path: "/asset-register" },
      { key: "ucp_asset_alloc", label: "Asset Allocation", path: "/assignments" },
      { key: "ucp_asset_disposal", label: "Asset Disposal", path: "/disposal" },
      { key: "ucp_asset_analytics", label: "Asset Analytics", path: "/asset-analytics" },
    ],
  },
  {
    key: "undef_finance_extra",
    label: "Finance & Tax Extras",
    icon: "ph-currency-circle-dollar",
    children: [
      { key: "ufe_expense_cat", label: "Expense Categories", path: "/expense-category" },
      { key: "ufe_taxes", label: "Taxes", path: "/taxes" },
      { key: "ufe_tax_summary", label: "Tax Summary", path: "/tax-summary" },
      { key: "ufe_currencies", label: "Currencies", path: "/currencies" },
      { key: "ufe_smart_reports", label: "Smart Reports Hub", path: "/smart-reports" },
    ],
  },
  {
    key: "undef_ai_center",
    label: "AI Center",
    icon: "ph-sparkle",
    children: [
      { key: "uai_assistant", label: "AI Assistant", path: "/addons/ai-assistant/settings" },
      { key: "uai_people_ai", label: "People Analytics & AI", path: "/hr/analytics/people-ai" },
      { key: "uai_agents", label: "AI Agents & Governance", path: "/hr/ai-agents" },
      { key: "uai_advisor", label: "AI Business Advisor", path: "/ai-business-advisor" },
      { key: "uai_writer", label: "AI Writer", path: "/ai-writer" },
      { key: "uai_ocr", label: "AI OCR", path: "/ai-ocr" },
      { key: "uai_config", label: "AI Configuration", path: "/ai-configuration" },
      { key: "uai_settings", label: "AI API Credentials", path: "/ai-settings" },
    ],
  },
  {
    key: "undef_tenant_admin",
    label: "Workspace Control & System Extras",
    icon: "ph-sliders-horizontal",
    children: [
      { key: "uta_modules", label: "Core Modules", path: "/tenant/modules" },
      { key: "uta_domain", label: "Custom Domain", path: "/tenant/domain" },
      { key: "uta_integrations", label: "Integrations", path: "/tenant/integrations" },
      { key: "uta_whatsapp", label: "WhatsApp Onboarding", path: "/tenant/whatsapp-onboarding" },
      { key: "uta_biometric", label: "Biometric Cloud Sync", path: "/tenant/biometric-sync" },
      { key: "uta_data", label: "Data & Export", path: "/tenant/data" },
      { key: "uta_audit", label: "Tenant Audit Logs", path: "/tenant/audit-logs" },
      { key: "uta_onboarding", label: "Workspace Onboarding", path: "/tenant/onboarding" },
      { key: "uta_support", label: "Tenant Support", path: "/tenant/support" },
      { key: "uta_hrm_setup", label: "HRM Setup", path: "/tenant/hrm-setup" },
      { key: "uta_mail_tpl", label: "Mail Templates", path: "/tenant/mail-templates" },
      { key: "uta_sec_settings", label: "Security & System Settings", path: "/settings" },
      { key: "uta_activity", label: "Activity Logs", path: "/activity-logs" },
      { key: "uta_backup", label: "Backup & Restore", path: "/backup-restore" },
    ],
  },
];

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
