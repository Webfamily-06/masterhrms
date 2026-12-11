import type { TenantNavSection } from "./tenant-sidebar";

/**
 * Vendor Login (/vendor/*) — Exact Accessed Pages & Sidebar Hierarchy.
 */
export const VENDOR_SIDEBAR_SECTIONS: TenantNavSection[] = [
  {
    key: "vendor_dashboard",
    title: "Dashboard",
    items: [
      {
        key: "vd_account_dashboard",
        label: "Account Dashboard",
        icon: "ph-squares-four",
        path: "/vendor/dashboard",
      },
      {
        key: "vd_support_dashboard",
        label: "Support Dashboard",
        icon: "ph-headset",
        path: "/vendor/support-dashboard",
      },
    ],
  },
  {
    key: "vendor_purchase_inventory",
    title: "Purchase & Inventory",
    items: [
      {
        key: "vp_purchase",
        label: "Purchase",
        icon: "ph-shopping-bag",
        children: [
          { key: "vp_purchase_invoice", label: "Purchase Invoice", path: "/vendor/purchases" },
          {
            key: "vp_purchase_returns",
            label: "Purchase Returns",
            path: "/vendor/purchase-returns",
          },
        ],
      },
    ],
  },
  {
    key: "vendor_accounting_finance",
    title: "Accounting & Finance",
    items: [
      {
        key: "va_accounting",
        label: "Accounting",
        icon: "ph-calculator",
        children: [
          { key: "va_vendor_payments", label: "Vendor Payments", path: "/vendor/payments" },
          {
            key: "va_debit_notes",
            label: "Debit Notes",
            path: "/vendor/debit-notes?tab=debit-notes",
          },
        ],
      },
    ],
  },
  {
    key: "vendor_support_comm",
    title: "Support & Communication",
    items: [
      {
        key: "vs_support_ticket",
        label: "Support Ticket",
        icon: "ph-lifebuoy",
        path: "/vendor/tickets",
      },
      {
        key: "vs_chat",
        label: "Chat",
        icon: "ph-chat-circle-dots",
        path: "/vendor/chat",
      },
      {
        key: "vs_file_manager",
        label: "File Manager",
        icon: "ph-folder-open",
        path: "/vendor/files",
      },
    ],
  },
];

/**
 * Customer Login (/customer/*) — Exact Accessed Pages & Sidebar Hierarchy.
 */
export const CUSTOMER_SIDEBAR_SECTIONS: TenantNavSection[] = [
  {
    key: "customer_dashboard",
    title: "Dashboard",
    items: [
      {
        key: "cd_account_dashboard",
        label: "Account Dashboard",
        icon: "ph-squares-four",
        path: "/customer/dashboard",
      },
      {
        key: "cd_crm_dashboard",
        label: "CRM Dashboard",
        icon: "ph-users-three",
        path: "/customer/crm-dashboard",
      },
      {
        key: "cd_support_dashboard",
        label: "Support Dashboard",
        icon: "ph-headset",
        path: "/customer/support-dashboard",
      },
    ],
  },
  {
    key: "customer_sales_revenue",
    title: "Sales & Revenue",
    items: [
      {
        key: "cs_proposal",
        label: "Proposal",
        icon: "ph-file-text",
        path: "/customer/proposals",
      },
      {
        key: "cs_sales_invoices",
        label: "Sales Invoices",
        icon: "ph-receipt",
        children: [
          { key: "cs_sales_invoice", label: "Sales Invoice", path: "/customer/invoices" },
          {
            key: "cs_sales_invoice_returns",
            label: "Sales Invoice Returns",
            path: "/customer/sales-returns?tab=sales-returns",
          },
        ],
      },
      {
        key: "cs_quotation",
        label: "Quotation",
        icon: "ph-quotes",
        path: "/customer/quotations",
      },
      {
        key: "cs_contract",
        label: "Contract",
        icon: "ph-file-signature",
        path: "/customer/contracts",
      },
    ],
  },
  {
    key: "customer_project_management",
    title: "Project Management",
    items: [
      {
        key: "cp_project",
        label: "Project",
        icon: "ph-kanban",
        path: "/customer/projects",
      },
      {
        key: "cp_zoom_meeting",
        label: "Zoom Meeting",
        icon: "ph-video-camera",
        path: "/customer/zoom-meetings",
      },
    ],
  },
  {
    key: "customer_accounting_finance",
    title: "Accounting & Finance",
    items: [
      {
        key: "ca_accounting",
        label: "Accounting",
        icon: "ph-calculator",
        children: [
          {
            key: "ca_customer_payments",
            label: "Customer Payments (My Payments)",
            path: "/customer/payments",
          },
          { key: "ca_credit_notes", label: "Credit Notes", path: "/customer/credit-notes" },
        ],
      },
    ],
  },
  {
    key: "customer_support_comm",
    title: "Support & Communication",
    items: [
      {
        key: "csc_tickets",
        label: "Tickets",
        icon: "ph-lifebuoy",
        path: "/customer/tickets",
      },
      {
        key: "csc_messenger",
        label: "Messenger",
        icon: "ph-chat-circle-dots",
        path: "/customer/messenger",
      },
    ],
  },
];

/** Strict route allowlist enforced by WorkspaceShell for Vendor sessions (/vendor/*). */
export const VENDOR_ALLOWED_PREFIXES: string[] = [
  "/vendor",
  "/profile",
  "/portal",
  "/offline",
];

/** Strict route allowlist enforced by WorkspaceShell for Customer sessions (/customer/*). */
export const CUSTOMER_ALLOWED_PREFIXES: string[] = [
  "/customer",
  "/invoice",
  "/invoices",
  "/project",
  "/projects",
  "/profile",
  "/portal",
  "/offline",
];

export const VENDOR_SEARCH_ENTRIES = [
  { title: "Account Dashboard", url: "/vendor/dashboard", group: "Vendor Portal" },
  { title: "Support Dashboard", url: "/vendor/support-dashboard", group: "Vendor Portal" },
  { title: "Purchase Invoice", url: "/vendor/purchases", group: "Purchase & Inventory" },
  { title: "Purchase Returns", url: "/vendor/purchase-returns", group: "Purchase & Inventory" },
  { title: "Vendor Payments", url: "/vendor/payments", group: "Accounting & Finance" },
  { title: "Debit Notes", url: "/vendor/debit-notes?tab=debit-notes", group: "Accounting & Finance" },
  { title: "Support Ticket", url: "/vendor/tickets", group: "Support & Communication" },
  { title: "Chat", url: "/vendor/chat", group: "Support & Communication" },
  { title: "File Manager", url: "/vendor/files", group: "Support & Communication" },
  { title: "My Profile & 2FA", url: "/profile", group: "Account" },
];

export const CUSTOMER_SEARCH_ENTRIES = [
  { title: "Account Dashboard", url: "/customer/dashboard", group: "Customer Portal" },
  { title: "CRM Dashboard", url: "/customer/crm-dashboard", group: "Customer Portal" },
  { title: "Support Dashboard", url: "/customer/support-dashboard", group: "Customer Portal" },
  { title: "Proposal", url: "/customer/proposals", group: "Sales & Revenue" },
  { title: "Sales Invoice", url: "/customer/invoices", group: "Sales & Revenue" },
  { title: "Sales Invoice Returns", url: "/customer/sales-returns?tab=sales-returns", group: "Sales & Revenue" },
  { title: "Quotation", url: "/customer/quotations", group: "Sales & Revenue" },
  { title: "Contract", url: "/customer/contracts", group: "Sales & Revenue" },
  { title: "Project", url: "/customer/projects", group: "Project Management" },
  { title: "Zoom Meeting", url: "/customer/zoom-meetings", group: "Project Management" },
  { title: "Customer Payments (My Payments)", url: "/customer/payments", group: "Accounting & Finance" },
  { title: "Credit Notes", url: "/customer/credit-notes", group: "Accounting & Finance" },
  { title: "Tickets", url: "/customer/tickets", group: "Support & Communication" },
  { title: "Messenger", url: "/customer/messenger", group: "Support & Communication" },
  { title: "My Profile & 2FA", url: "/profile", group: "Account" },
];
