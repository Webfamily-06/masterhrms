import type { TenantNavSection } from "./tenant-sidebar";

/**
 * Vendor Login — Exact Accessed Pages & Sidebar Hierarchy.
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
        path: "/vendor-dashboard",
      },
      {
        key: "vd_support_dashboard",
        label: "Support Dashboard",
        icon: "ph-headset",
        path: "/support-dashboard",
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
          { key: "vp_purchase_invoice", label: "Purchase Invoice", path: "/purchases" },
          { key: "vp_purchase_returns", label: "Purchase Returns", path: "/purchase-return" },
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
          { key: "va_vendor_payments", label: "Vendor Payments", path: "/expenses-report" },
          { key: "va_debit_notes", label: "Debit Notes", path: "/returns?tab=debit-notes" },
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
        path: "/tickets",
      },
      {
        key: "vs_chat",
        label: "Chat",
        icon: "ph-chat-circle-dots",
        path: "/chat",
      },
      {
        key: "vs_file_manager",
        label: "File Manager",
        icon: "ph-folder-open",
        path: "/me/files",
      },
    ],
  },
];

/**
 * Customer Login — Exact Accessed Pages & Sidebar Hierarchy.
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
        path: "/client-dashboard",
      },
      {
        key: "cd_crm_dashboard",
        label: "CRM Dashboard",
        icon: "ph-users-three",
        path: "/crm-dashboard",
      },
      {
        key: "cd_support_dashboard",
        label: "Support Dashboard",
        icon: "ph-headset",
        path: "/support-dashboard",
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
        path: "/proposals",
      },
      {
        key: "cs_sales_invoices",
        label: "Sales Invoices",
        icon: "ph-receipt",
        children: [
          { key: "cs_sales_invoice", label: "Sales Invoice", path: "/invoices" },
          {
            key: "cs_sales_invoice_returns",
            label: "Sales Invoice Returns",
            path: "/returns?tab=sales-returns",
          },
        ],
      },
      {
        key: "cs_quotation",
        label: "Quotation",
        icon: "ph-quotes",
        path: "/sales-quotes",
      },
      {
        key: "cs_contract",
        label: "Contract",
        icon: "ph-file-signature",
        path: "/hr/documents/contracts",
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
        path: "/projects",
      },
      {
        key: "cp_zoom_meeting",
        label: "Zoom Meeting",
        icon: "ph-video-camera",
        path: "/hr/zoom-meetings",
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
            path: "/payment-report",
          },
          { key: "ca_credit_notes", label: "Credit Notes", path: "/credit-notes" },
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
        path: "/tickets",
      },
      {
        key: "csc_messenger",
        label: "Messenger",
        icon: "ph-chat-circle-dots",
        path: "/chat",
      },
    ],
  },
];

/** Strict route allowlist enforced by WorkspaceShell for Vendor sessions. */
export const VENDOR_ALLOWED_PREFIXES: string[] = [
  "/vendor-dashboard",
  "/support-dashboard",
  "/purchases",
  "/purchase-return",
  "/expenses-report",
  "/returns",
  "/tickets",
  "/chat",
  "/me/files",
  "/profile",
  "/portal",
  "/offline",
];

/** Strict route allowlist enforced by WorkspaceShell for Customer sessions. */
export const CUSTOMER_ALLOWED_PREFIXES: string[] = [
  "/client-dashboard",
  "/crm-dashboard",
  "/support-dashboard",
  "/proposals",
  "/invoices",
  "/invoice",
  "/returns",
  "/sales-quotes",
  "/hr/documents/contracts",
  "/projects",
  "/project",
  "/hr/zoom-meetings",
  "/payment-report",
  "/credit-notes",
  "/tickets",
  "/chat",
  "/profile",
  "/portal",
  "/offline",
];

export const VENDOR_SEARCH_ENTRIES = [
  { title: "Account Dashboard", url: "/vendor-dashboard", group: "Vendor Portal" },
  { title: "Support Dashboard", url: "/support-dashboard", group: "Vendor Portal" },
  { title: "Purchase Invoice", url: "/purchases", group: "Purchase & Inventory" },
  { title: "Purchase Returns", url: "/purchase-return", group: "Purchase & Inventory" },
  { title: "Vendor Payments", url: "/expenses-report", group: "Accounting & Finance" },
  { title: "Debit Notes", url: "/returns?tab=debit-notes", group: "Accounting & Finance" },
  { title: "Support Ticket", url: "/tickets", group: "Support & Communication" },
  { title: "Chat", url: "/chat", group: "Support & Communication" },
  { title: "File Manager", url: "/me/files", group: "Support & Communication" },
  { title: "My Profile & 2FA", url: "/profile", group: "Account" },
];

export const CUSTOMER_SEARCH_ENTRIES = [
  { title: "Account Dashboard", url: "/client-dashboard", group: "Customer Portal" },
  { title: "CRM Dashboard", url: "/crm-dashboard", group: "Customer Portal" },
  { title: "Support Dashboard", url: "/support-dashboard", group: "Customer Portal" },
  { title: "Proposal", url: "/proposals", group: "Sales & Revenue" },
  { title: "Sales Invoice", url: "/invoices", group: "Sales & Revenue" },
  { title: "Sales Invoice Returns", url: "/returns?tab=sales-returns", group: "Sales & Revenue" },
  { title: "Quotation", url: "/sales-quotes", group: "Sales & Revenue" },
  { title: "Contract", url: "/hr/documents/contracts", group: "Sales & Revenue" },
  { title: "Project", url: "/projects", group: "Project Management" },
  { title: "Zoom Meeting", url: "/hr/zoom-meetings", group: "Project Management" },
  { title: "Customer Payments (My Payments)", url: "/payment-report", group: "Accounting & Finance" },
  { title: "Credit Notes", url: "/credit-notes", group: "Accounting & Finance" },
  { title: "Tickets", url: "/tickets", group: "Support & Communication" },
  { title: "Messenger", url: "/chat", group: "Support & Communication" },
  { title: "My Profile & 2FA", url: "/profile", group: "Account" },
];
