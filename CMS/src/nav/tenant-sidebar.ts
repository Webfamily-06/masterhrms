/**
 * Authoritative Tenant Sidebar Menu Structure & Order (MasterHRMS Unified Architecture).
 *
 * Canonical domain ordering:
 *   1. Main (Dashboards & Applications)
 *   2. Sales & Revenue
 *   3. Purchase & Inventory
 *   4. Project Management
 *   5. Accounting & Finance
 *   6. HRM
 *   7. Support & Communication
 *   8. AI Center
 *   9. System & Administration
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
          { key: "dash_project", label: "Project Dashboard", path: "/project-dashboard", coreKey: "projects" },
          { key: "dash_analytics", label: "Analytics Hub", path: "/analytics" },
        ],
      },
      {
        key: "apps",
        label: "Applications",
        icon: "ph-app-window",
        children: [
          { key: "app_chat", label: "Chat", path: "/hr/chat" },
          { key: "app_email", label: "Email", path: "/email" },
          { key: "app_notes", label: "Notes", path: "/apps/notes" },
          { key: "app_workflows", label: "Workflow Studio", path: "/workflows" },
          { key: "app_workflow_actions", label: "Workflow Actions", path: "/workflow-actions" },
          { key: "app_approvals", label: "Workflow Approvals", path: "/workflow-approvals" },
          { key: "app_approval_levels", label: "Approval Hierarchy", path: "/workflow-approval-levels" },
          { key: "app_documents", label: "Document Repository", path: "/hr/documents" },
          { key: "app_esignature", label: "E-Signature & Approvals", path: "/esignature" },
          { key: "app_tenant_calendar", label: "Workspace Calendar", path: "/tenant/calendar" },
          { key: "app_todo", label: "To-Do & Tasks", path: "/tenant/todo" },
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
        label: "Sales & Billing",
        icon: "ph-receipt",
        children: [
          { key: "sr_sales_invoice_list", label: "Sales Invoices", path: "/invoices" },
          { key: "sr_invoice_report", label: "Invoice Reports", path: "/invoice-report" },
          { key: "sr_recurring_inv", label: "Recurring Invoices", path: "/recurring-invoices" },
          { key: "sr_sales_orders", label: "Sales Orders", path: "/sales-orders" },
          { key: "sr_delivery_notes", label: "Delivery Notes", path: "/delivery-notes" },
          { key: "sr_cash_sales", label: "Cash Sales", path: "/cash-sales" },
          { key: "sr_refunds", label: "Refunds", path: "/refunds" },
          {
            key: "sr_sales_invoice_returns",
            label: "Sales Returns",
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
          { key: "sr_crm_hub", label: "CRM Hub", path: "/crm" },
          { key: "sr_crm_companies", label: "Companies", path: "/companies" },
          { key: "sr_crm_leads", label: "Leads", path: "/leads" },
          { key: "sr_crm_deals", label: "Deals", path: "/deals" },
          { key: "sr_crm_campaigns", label: "Campaigns", path: "/campaigns" },
          { key: "sr_crm_feedback", label: "Customer Feedback", path: "/customer-feedback" },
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
          { key: "sr_crm_system_setup", label: "Pipelines & Setup", path: "/pipeline" },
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
          { key: "pi_purchase_invoice", label: "Purchase Invoices", path: "/purchases" },
          { key: "pi_purchase_orders", label: "Purchase Orders", path: "/purchase-orders" },
          { key: "pi_purchase_returns", label: "Purchase Returns", path: "/purchase-return" },
          { key: "pi_suppliers", label: "Suppliers & Vendors", path: "/suppliers" },
          { key: "pi_proc_analytics", label: "Procurement Analytics", path: "/procurement-analytics" },
        ],
      },
      {
        key: "pi_inventory",
        label: "Warehouse & Inventory",
        icon: "ph-warehouse",
        children: [
          { key: "pi_warehouses", label: "Warehouses", path: "/warehouse" },
          { key: "pi_manage_stock", label: "Manage Stock", path: "/manage-stock" },
          { key: "pi_stock_adj", label: "Stock Adjustments", path: "/adjustments" },
          { key: "pi_transfers", label: "Stock Transfers", path: "/transfers" },
          { key: "pi_categories", label: "Categories", path: "/categories" },
          { key: "pi_brands", label: "Brands", path: "/brands" },
          { key: "pi_units", label: "Units", path: "/units" },
          { key: "pi_qr_print", label: "QR Code Print", path: "/qr-code-print" },
        ],
      },
      {
        key: "pi_product_service",
        label: "Product & Service",
        icon: "ph-package",
        children: [
          { key: "pi_items", label: "Items", path: "/products?tab=items" },
          { key: "pi_system_setup", label: "System Setup", path: "/products?tab=categories" },
          { key: "pi_storefront", label: "Storefront Catalog", path: "/store" },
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
        coreKey: "projects",
        children: [
          { key: "pm_projects", label: "Projects", path: "/projects" },
          { key: "pm_proj_portfolio", label: "Project Portfolio", path: "/projects/portfolio" },
          { key: "pm_milestones", label: "Milestones", path: "/milestones" },
          { key: "pm_proj_workload", label: "Team Workload", path: "/projects/workload" },
          { key: "pm_proj_capacity", label: "Capacity Planning", path: "/projects/capacity" },
          { key: "pm_resource_alloc", label: "Resource Allocation", path: "/resource-allocation" },
          { key: "pm_proj_analytics", label: "Project Analytics", path: "/project-analytics" },
          { key: "pm_project_report", label: "Project Report", path: "/project-report" },
          {
            key: "pm_project_progress_report",
            label: "Project Progress Report",
            path: "/smart-reports/project-progress",
          },
          { key: "pm_system_setup", label: "Project Templates", path: "/projects/templates" },
        ],
      },
      {
        key: "pm_timesheet",
        label: "Timesheets",
        icon: "ph-clock-countdown",
        path: "/timesheets",
        coreKey: "projects",
      },
      {
        key: "pm_calendar",
        label: "Calendar",
        icon: "ph-calendar-dots",
        path: "/calendar",
      },
      {
        key: "pm_form_builder",
        label: "Form Builder",
        icon: "ph-textbox",
        path: "/forms",
      },
      {
        key: "pm_zoom_meeting",
        label: "Zoom Meeting",
        icon: "ph-video-camera",
        path: "/hr/zoom-meetings",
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
          { key: "af_customer", label: "Customers", path: "/customers" },
          { key: "af_vendor", label: "Suppliers & Vendors", path: "/suppliers" },
          { key: "af_revenue", label: "Revenue", path: "/income-expense" },
          { key: "af_expense", label: "Expenses", path: "/expenses" },
          { key: "af_expense_cat", label: "Expense Categories", path: "/expense-category" },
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
          { key: "af_taxes", label: "Taxes & GST", path: "/taxes" },
          { key: "af_tax_summary", label: "Tax Summary", path: "/tax-summary" },
          { key: "af_currencies", label: "Currencies", path: "/currencies" },
          { key: "af_reports", label: "Aging Reports", path: "/accounting?tab=aging" },
          { key: "af_smart_reports", label: "Smart Reports Hub", path: "/smart-reports" },
          {
            key: "af_chart_of_accounts",
            label: "Chart Of Accounts",
            path: "/accounting?tab=accounts",
          },
          { key: "af_system_setup", label: "Fiscal Periods", path: "/accounting?tab=periods" },
          { key: "af_sync_postings", label: "Posting History & Sync", path: "/accounting/sync-postings" },
        ],
      },
      {
        key: "af_goal",
        label: "Goal",
        icon: "ph-target",
        children: [
          { key: "af_goals", label: "Goals", path: "/okr?tab=list" },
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
          { key: "af_de_reports", label: "Journal Reports", path: "/accounting?tab=journals" },
        ],
      },
    ],
  },
  {
    key: "hrm",
    title: "HRM",
    items: [
      { key: "hrm_main", label: "HRM Hub", icon: "ph-users-four", path: "/hrm" },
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
        key: "hrm_learning_analytics",
        label: "Learning Analytics",
        icon: "ph-chart-line",
        path: "/learning-analytics",
      },
      {
        key: "hrm_recruitment",
        label: "Recruitment",
        icon: "ph-user-plus",
        path: "/hr/recruitment",
      },
      {
        key: "hrm_provident_fund",
        label: "Provident Fund",
        icon: "ph-bank",
        path: "/provident-fund",
      },
      {
        key: "hrm_assets_disposal",
        label: "Asset Disposal",
        icon: "ph-trash",
        path: "/disposal",
      },
      {
        key: "hrm_field_monitoring",
        label: "Field Monitoring & SOS",
        icon: "ph-map-pin-line",
        path: "/hr/field/monitoring",
      },
      {
        key: "hrm_field_sales_ops",
        label: "Field Tasks & Targets",
        icon: "ph-clipboard-text",
        path: "/hr/field/sales-ops",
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
          { key: "sc_ticket_reports", label: "Ticket Reports", path: "/ticket-reports" },
          { key: "sc_knowledge_base", label: "Knowledge Base", path: "/knowledge-base" },
          { key: "sc_faq", label: "FAQ", path: "/faq" },
          { key: "sc_contact", label: "Contact", path: "/contacts" },
          { key: "sc_system_setup", label: "SLA Setup", path: "/sla-management" },
        ],
      },
      {
        key: "sc_meeting_hub",
        label: "Meeting Hub",
        icon: "ph-video-conference",
        path: "/meeting-hub",
      },
      {
        key: "sc_call_history",
        label: "Call History",
        icon: "ph-phone-call",
        path: "/call-history",
      },
      {
        key: "sc_help_desk",
        label: "Help Desk",
        icon: "ph-headset",
        path: "/me/helpdesk",
      },
      {
        key: "sc_tenant_support",
        label: "Platform Support",
        icon: "ph-chat-teardrop-dots",
        path: "/tenant/support",
      },
    ],
  },
  {
    key: "ai_center",
    title: "AI Hub",
    items: [
      {
        key: "ai_suite",
        label: "AI Suite & Copilots",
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
    ],
  },
  {
    key: "system",
    title: "System & Administration",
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
        label: "Storage & File Manager",
        icon: "ph-folder-open",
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
        label: "Workspace & Integrations",
        icon: "ph-sliders-horizontal",
        children: [
          { key: "uta_modules", label: "Core Modules", path: "/tenant/modules" },
          { key: "uta_domain", label: "Custom Domain", path: "/tenant/domain" },
          { key: "uta_integrations", label: "Integrations", path: "/tenant/integrations" },
          { key: "uta_all_apps", label: "All Connected Apps", path: "/apps/integrations/all-apps" },
          { key: "uta_whatsapp", label: "WhatsApp Onboarding", path: "/tenant/whatsapp-onboarding" },
          { key: "uta_biometric", label: "Biometric Cloud Sync", path: "/tenant/biometric-sync" },
          { key: "uta_hrm_setup", label: "HRM Setup", path: "/tenant/hrm-setup" },
          { key: "uta_mail_tpl", label: "Mail Templates", path: "/tenant/mail-templates" },
          { key: "uta_inv_tpl", label: "Invoice Templates", path: "/settings/invoice-templates" },
          { key: "uta_email_acct", label: "Email Accounts", path: "/settings/email-accounts" },
          { key: "uta_onboarding", label: "Workspace Onboarding", path: "/tenant/onboarding" },
        ],
      },
      {
        key: "sys_plan",
        label: "Plan & Billing",
        icon: "ph-crown",
        children: [
          {
            key: "sys_setup_subscription_plan",
            label: "Subscription Plan",
            path: "/tenant/subscription",
          },
          {
            key: "sys_subscription_overview",
            label: "Subscription Overview",
            path: "/subscription",
          },
          {
            key: "sys_bank_transfer_request",
            label: "Billing & Transfers",
            path: "/tenant/billing",
          },
          { key: "sys_orders", label: "Add-on Marketplace", path: "/tenant/addon" },
        ],
      },
      {
        key: "sys_ops_security",
        label: "Security & Maintenance",
        icon: "ph-shield-check",
        children: [
          { key: "uta_data", label: "Data & Export", path: "/tenant/data" },
          { key: "uta_audit", label: "Tenant Audit Logs", path: "/tenant/audit-logs" },
          { key: "uta_activity", label: "Activity Logs", path: "/activity-logs" },
          { key: "uta_backup", label: "Backup & Restore", path: "/backup-restore" },
          { key: "uta_ban_ip", label: "IP Access & Bans", path: "/ban-ip-address" },
          { key: "uta_cronjob", label: "Scheduled Jobs", path: "/cronjob" },
          { key: "uta_clear_cache", label: "System Cache", path: "/clear-cache" },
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
