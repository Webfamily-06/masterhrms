"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ERP_MODULES = void 0;
exports.getAllPermissionDefinitions = getAllPermissionDefinitions;
exports.ERP_MODULES = [
    {
        key: "hrm",
        name: "HRM",
        route: "/hrm-dashboard",
        permission: "hrm.dashboard.view",
        description: "Human Resource Management, Employees, Attendance, Leaves & Payroll",
        iconName: "Users",
        resources: [
            { resource: "employees", label: "Employees", actions: ["view", "create", "edit", "delete", "export"] },
            { resource: "sensitive", label: "Sensitive & Financial Records", actions: ["view", "edit"] },
            { resource: "documents", label: "Employee Documents", actions: ["view", "create", "edit", "delete", "verify"] },
            { resource: "attendance", label: "Attendance", actions: ["view", "create", "edit", "delete", "export", "approve"] },
            { resource: "leave", label: "Leave Requests", actions: ["view", "create", "edit", "delete", "export", "approve"] },
            { resource: "payroll", label: "Payroll", actions: ["view", "create", "edit", "delete", "export", "approve"] },
        ],
    },
    {
        key: "pos",
        name: "POS",
        route: "/pos-dashboard",
        permission: "pos.dashboard.view",
        description: "Point of Sale terminal, checkout sessions and daily register sales",
        iconName: "ShoppingCart",
        resources: [
            { resource: "terminal", label: "POS Terminal", actions: ["view", "create", "manage"] },
            { resource: "sales", label: "POS Sales", actions: ["view", "create", "edit", "delete", "export"] },
            { resource: "receipts", label: "Receipts & Invoices", actions: ["view", "create", "export"] },
            { resource: "shifts", label: "Register Shifts & History", actions: ["view", "create", "manage"] },
            { resource: "terminals", label: "Checkout Terminals", actions: ["view", "create", "edit", "delete", "manage"] },
            { resource: "approvals", label: "Manager POS Overrides", actions: ["view", "override", "manage"] },
        ],
    },
    {
        key: "inventory",
        name: "Inventory",
        route: "/inventory-dashboard",
        permission: "inventory.dashboard.view",
        description: "Product catalog, stock adjustments, warehouses & barcode tracking",
        iconName: "Package",
        resources: [
            { resource: "products", label: "Products Catalog", actions: ["view", "create", "edit", "delete", "export"] },
            { resource: "stock", label: "Stock Levels & Transfer", actions: ["view", "create", "edit", "delete", "export", "approve"] },
            { resource: "batches", label: "Batches & Expiry", actions: ["view", "create", "edit", "delete", "export"] },
            { resource: "stock_takes", label: "Stock Reconciliation", actions: ["view", "create", "edit", "delete", "approve"] },
            { resource: "costs", label: "Inventory Cost & Valuation", actions: ["view"] },
            { resource: "categories", label: "Categories, Brands & Attributes", actions: ["view", "create", "edit", "delete"] },
            { resource: "warehouses", label: "Stores & Warehouses", actions: ["view", "create", "edit", "delete", "manage"] },
        ],
    },
    {
        key: "promotions",
        name: "Promotions",
        route: "/promotions",
        permission: "promotions.discounts.view",
        description: "Retail discount plans, automatic promotions, coupons & stored-value gift cards",
        iconName: "Percent",
        resources: [
            { resource: "plans", label: "Discount Plans", actions: ["view", "create", "edit", "delete", "export"] },
            { resource: "discounts", label: "Automatic & Plan Discounts", actions: ["view", "create", "edit", "delete", "export"] },
            { resource: "coupons", label: "Retail Coupons", actions: ["view", "create", "edit", "delete", "export"] },
            { resource: "gift_cards", label: "Gift Cards", actions: ["view", "create", "edit", "delete", "export", "reveal_code"] },
        ],
    },
    {
        key: "crm",
        name: "Sales CRM",
        route: "/crm-dashboard",
        permission: "crm.dashboard.view",
        description: "Lead pipelines, customer accounts, deals & quotation approvals",
        iconName: "Compass",
        resources: [
            { resource: "leads", label: "Leads", actions: ["view", "create", "edit", "delete", "export"] },
            { resource: "customers", label: "Customers", actions: ["view", "create", "edit", "delete", "export"] },
            { resource: "quotations", label: "Quotations & Proposals", actions: ["view", "create", "edit", "delete", "export", "approve"] },
            { resource: "deals", label: "Deals Pipeline", actions: ["view", "create", "edit", "delete"] },
        ],
    },
    {
        key: "finance",
        name: "Finance",
        route: "/finance-dashboard",
        permission: "finance.dashboard.view",
        description: "Invoicing, accounts receivable/payable, expense claims & bank ledgers",
        iconName: "Landmark",
        resources: [
            { resource: "invoices", label: "Invoices & Billing", actions: ["view", "create", "edit", "delete", "export", "approve"] },
            { resource: "expenses", label: "Expense Claims", actions: ["view", "create", "edit", "delete", "export", "approve"] },
            { resource: "accounts", label: "General Ledger & Accounts", actions: ["view", "create", "edit", "delete", "manage"] },
        ],
    },
    {
        key: "project",
        name: "Projects",
        route: "/projects",
        permission: "project.dashboard.view",
        description: "Project Management Core Module: Kanban, Table & Timeline tasks, Discussions, Team Members, Files, Notifications & Integrations",
        iconName: "Kanban",
        resources: [
            { resource: "projects", label: "Project Directory & Workspace", actions: ["view", "create", "edit", "delete", "export", "manage"] },
            { resource: "tasks", label: "Tasks (Kanban, Table, Timeline & Subtasks)", actions: ["view", "create", "edit", "delete", "manage"] },
            { resource: "milestones", label: "Milestones & Deliverables", actions: ["view", "create", "edit", "delete"] },
            { resource: "discussions", label: "Project Discussions & Threads", actions: ["view", "create", "edit", "delete", "manage"] },
            { resource: "members", label: "Team Members & Invites", actions: ["view", "create", "edit", "delete", "manage"] },
            { resource: "files", label: "Project Files & Documents", actions: ["view", "create", "edit", "delete", "manage"] },
            { resource: "notifications", label: "Notifications & Preferences", actions: ["view", "edit", "delete", "manage"] },
            { resource: "integrations", label: "Project App Integrations", actions: ["view", "manage"] },
            { resource: "analytics", label: "Overview KPIs & Resource Analytics", actions: ["view", "export"] },
        ],
    },
    {
        key: "support",
        name: "Support",
        route: "/support-dashboard",
        permission: "support.dashboard.view",
        description: "Customer service ticketing, SLA resolution & knowledge base",
        iconName: "HelpCircle",
        resources: [
            { resource: "tickets", label: "Support Tickets", actions: ["view", "create", "edit", "delete", "export"] },
            { resource: "faq", label: "Knowledge Base", actions: ["view", "create", "edit", "delete"] },
        ],
    },
    {
        key: "procurement",
        name: "Procurement",
        route: "/procurement-dashboard",
        permission: "procurement.dashboard.view",
        description: "Supplier purchase orders, vendor evaluation & material requests",
        iconName: "FileSpreadsheet",
        resources: [
            { resource: "purchase_orders", label: "Purchase Orders", actions: ["view", "create", "edit", "delete", "export", "approve"] },
            { resource: "vendors", label: "Vendors & Suppliers", actions: ["view", "create", "edit", "delete", "export"] },
            { resource: "requests", label: "Purchase Requisitions", actions: ["view", "create", "edit", "delete", "approve"] },
        ],
    },
    {
        key: "analytics",
        name: "Analytics",
        route: "/analytics",
        permission: "analytics.dashboard.view",
        description: "Cross-module BI reporting, executive KPIs & business intelligence",
        iconName: "BarChart3",
        resources: [
            { resource: "reports", label: "Executive Reports", actions: ["view", "export"] },
            { resource: "metrics", label: "Business Metrics", actions: ["view", "manage"] },
        ],
    },
];
function getAllPermissionDefinitions() {
    const permissions = [];
    for (const mod of exports.ERP_MODULES) {
        // 1. Dashboard level permission
        permissions.push({
            code: mod.permission,
            module: mod.key,
            resource: "dashboard",
            action: "view",
            name: mod.name + " Dashboard View",
            description: "Allows user to access and view the " + mod.name + " dashboard in ERP Workspace",
        });
        // 2. Resource actions
        for (const res of mod.resources) {
            for (const act of res.actions) {
                const code = mod.key + "." + res.resource + "." + act;
                const actCapitalized = act.charAt(0).toUpperCase() + act.slice(1);
                permissions.push({
                    code,
                    module: mod.key,
                    resource: res.resource,
                    action: act,
                    name: actCapitalized + " " + res.label,
                    description: "Permission to " + act + " " + res.label.toLowerCase() + " in " + mod.name,
                });
            }
        }
    }
    // 3. Colon-formatted HR & Sensitive permissions for backwards compatibility
    const extraHrPerms = [
        { code: "hr:employee:sensitive:write", name: "Write Sensitive Employee Records", action: "write", resource: "sensitive", description: "Permission to modify employee banking, tax, and salary records" },
        { code: "hr:employee:sensitive:read", name: "Read Sensitive Employee Records", action: "read", resource: "sensitive", description: "Permission to view employee banking, tax, and salary records unmasked" },
        { code: "hr:sensitive:write", name: "Write Sensitive Data", action: "write", resource: "sensitive", description: "Permission to write sensitive workspace attributes" },
        { code: "hr:employees:read", name: "Read Employees", action: "read", resource: "employees", description: "Permission to read employee directory and records" },
        { code: "hr:employees:write", name: "Write Employees", action: "write", resource: "employees", description: "Permission to create or modify employee profiles" },
        { code: "hr:documents:delete", name: "Delete Employee Documents", action: "delete", resource: "documents", description: "Permission to delete employee documents from vault" },
        { code: "hr:documents:verify", name: "Verify Employee Documents", action: "verify", resource: "documents", description: "Permission to verify and certify employee documents" },
    ];
    for (const ep of extraHrPerms) {
        permissions.push({
            code: ep.code,
            module: "hrm",
            resource: ep.resource,
            action: ep.action,
            name: ep.name,
            description: ep.description,
        });
    }
    return permissions;
}
