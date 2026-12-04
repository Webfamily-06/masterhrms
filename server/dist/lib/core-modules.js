"use strict";
/**
 * Canonical 6 Core Application Modules & Layer-2 Add-on Parent Mapping.
 *
 * Layer 1 (Core Application Modules):
 *   1. hrms     — HRMS & Payroll
 *   2. crm      — CRM & Leads
 *   3. projects — Project Management
 *   4. commerce — E-Commerce & POS (includes POS, Inventory & Procurement)
 *   5. finance  — Account & Finance
 *   6. support  — Support & Helpdesk
 *
 * All other marketplace items (biometric sync, WhatsApp bot, WooCommerce/Shopify,
 * Tally importer, AI OCR, Jira/ClickUp/GitHub connectors, etc.) are Layer 2 Add-ons
 * that attach to and sharpen these Core Modules.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ADDON_PARENT_CORE_MODULE_MAP = exports.CORE_MODULE_KEY_SET = exports.CORE_MODULES = void 0;
exports.resolveCoreModuleKey = resolveCoreModuleKey;
exports.getCoreModuleDefinition = getCoreModuleDefinition;
exports.getAddonParentCoreModule = getAddonParentCoreModule;
exports.CORE_MODULES = [
    {
        key: "hrms",
        order: 1,
        name: "HRMS & Payroll",
        shortName: "HRMS",
        description: "Complete workforce directory, attendance, shifts, leave workflows, recruitment ATS, statutory payroll & compliance.",
        primaryRoute: "/hr/dashboard",
        legacyRoutes: ["/hrm-dashboard", "/employees", "/attendance", "/leave", "/payroll"],
        employeeRoute: "/me/dashboard",
        icon: "Users",
        erpModuleKeys: ["hrm"],
        aliases: ["hrm", "hrms", "product_hrms", "core_platform", "core-platform"],
        defaultMode: "default_enabled",
        defaultMonthlyPrice: 0,
        defaultAnnualPrice: 0,
        highlights: [
            "Employee Master & Org Chart",
            "Attendance, Shifts & Leave Engine",
            "Statutory Payroll, PF, ESI & TDS",
            "Recruitment ATS & Onboarding",
        ],
    },
    {
        key: "crm",
        order: 2,
        name: "CRM & Leads",
        shortName: "CRM",
        description: "Lead capture pipelines, deal Kanban, contacts & accounts directory, campaigns, quotations & customer feedback.",
        primaryRoute: "/crm-dashboard",
        legacyRoutes: ["/leads", "/deals", "/contacts", "/companies", "/pipeline", "/campaigns", "/crm"],
        icon: "Compass",
        erpModuleKeys: ["crm"],
        aliases: ["crm", "product_crm", "leads", "sales-crm"],
        defaultMode: "default_enabled",
        defaultMonthlyPrice: 1499,
        defaultAnnualPrice: 14990,
        highlights: [
            "Lead Capture & Assignment Pipelines",
            "Visual Deal Stage Kanban",
            "Contacts, Companies & Campaigns",
            "Quotations & Proposal Tracking",
        ],
    },
    {
        key: "projects",
        order: 3,
        name: "Project Management",
        shortName: "Projects",
        description: "Unified Project Workspace with Kanban, Table & Timeline task tracking, threaded Discussions, Team Access, Files & Notifications.",
        primaryRoute: "/projects",
        legacyRoutes: ["/addons/projects", "/tasks", "/task-board", "/project-dashboard"],
        employeeRoute: "/me/projects",
        icon: "Kanban",
        erpModuleKeys: ["project"],
        aliases: ["projects", "project", "product_projects", "project-management", "project-workspace"],
        defaultMode: "default_enabled",
        defaultMonthlyPrice: 1299,
        defaultAnnualPrice: 12990,
        highlights: [
            "Kanban, Table & Gantt Timeline Views",
            "Threaded Team Discussions & @Mentions",
            "Granular Project Member Access Control",
            "Project Files, Milestones & Notifications",
        ],
    },
    {
        key: "commerce",
        order: 4,
        name: "E-Commerce & POS",
        shortName: "E-Commerce & POS",
        description: "Point-of-Sale checkout terminals, multi-warehouse inventory, product catalog, sales orders, procurement & omnichannel retail.",
        primaryRoute: "/pos-dashboard",
        legacyRoutes: [
            "/pos",
            "/pos-orders",
            "/inventory-dashboard",
            "/sales-dashboard",
            "/procurement-dashboard",
            "/products",
            "/ecommerce",
        ],
        icon: "ShoppingCart",
        erpModuleKeys: ["pos", "inventory", "procurement"],
        aliases: [
            "commerce",
            "pos",
            "ecommerce",
            "e-commerce",
            "inventory",
            "procurement",
            "purchases",
            "sales",
            "product_pos",
            "product_inventory",
            "product_purchases",
            "product_sales",
        ],
        defaultMode: "default_enabled",
        defaultMonthlyPrice: 1999,
        defaultAnnualPrice: 19990,
        highlights: [
            "High-Speed Retail POS Terminal",
            "Multi-Warehouse Inventory & Transfers",
            "Sales Orders, Quotations & Returns",
            "Vendor Procurement & Purchase Orders",
        ],
    },
    {
        key: "finance",
        order: 5,
        name: "Account & Finance",
        shortName: "Finance",
        description: "Double-entry general ledger, invoicing, expense claims, bank reconciliation, P&L statements, cashflow & tax summaries.",
        primaryRoute: "/finance-dashboard",
        legacyRoutes: ["/accounts", "/transactions", "/invoices", "/expenses", "/bank-accounts", "/profit-loss", "/tax-summary"],
        icon: "Landmark",
        erpModuleKeys: ["finance"],
        aliases: ["finance", "accounting", "product_finance", "product_accounting"],
        defaultMode: "default_enabled",
        defaultMonthlyPrice: 1799,
        defaultAnnualPrice: 17990,
        highlights: [
            "Chart of Accounts & General Ledger",
            "Billing Invoices, Receipts & Expenses",
            "Bank Reconciliation & Cashflow",
            "Profit & Loss & Balance Sheet Reports",
        ],
    },
    {
        key: "support",
        order: 6,
        name: "Support & Helpdesk",
        shortName: "Support",
        description: "Customer and internal support ticketing, SLA policy timers, agent queues, escalation workflows & searchable knowledge base.",
        primaryRoute: "/support-dashboard",
        legacyRoutes: ["/tickets", "/knowledge-base", "/sla-management", "/support", "/helpdesk", "/help-desk-dashboard"],
        employeeRoute: "/me/support",
        icon: "HelpCircle",
        erpModuleKeys: ["support"],
        aliases: ["support", "helpdesk", "tickets"],
        defaultMode: "default_enabled",
        defaultMonthlyPrice: 999,
        defaultAnnualPrice: 9990,
        highlights: [
            "Omnichannel Support Ticket Queues",
            "SLA Breach Tracking & Escalations",
            "Self-Service Knowledge Base",
            "Customer & Employee Issue Resolution",
        ],
    },
];
exports.CORE_MODULE_KEY_SET = new Set(exports.CORE_MODULES.map((m) => m.key));
const ALIAS_TO_CORE_MAP = new Map();
for (const mod of exports.CORE_MODULES) {
    ALIAS_TO_CORE_MAP.set(mod.key, mod.key);
    for (const alias of mod.aliases) {
        ALIAS_TO_CORE_MAP.set(alias.toLowerCase(), mod.key);
    }
    for (const erpKey of mod.erpModuleKeys) {
        ALIAS_TO_CORE_MAP.set(erpKey.toLowerCase(), mod.key);
    }
}
/**
 * Resolves any legacy module key, catalog slug, or permission prefix to its canonical CoreModuleKey.
 */
function resolveCoreModuleKey(rawKey) {
    if (!rawKey)
        return null;
    const cleaned = String(rawKey).trim().toLowerCase();
    if (!cleaned)
        return null;
    return ALIAS_TO_CORE_MAP.get(cleaned) || null;
}
function getCoreModuleDefinition(rawKey) {
    const key = resolveCoreModuleKey(rawKey);
    if (!key)
        return null;
    return exports.CORE_MODULES.find((m) => m.key === key) || null;
}
/**
 * Maps Layer-2 Enhancer Add-on slugs to the Core Module they sharpen.
 * Cross-cutting workspace utilities (2FA, backups, activity logs, webhooks, public API)
 * omit a parent core module (`null`) so they stay usable regardless of individual module toggles.
 */
exports.ADDON_PARENT_CORE_MODULE_MAP = {
    // 1. Sharpeners for HRMS & Payroll
    "biometric-sync": "hrms",
    "smart-attendance": "hrms",
    "preboarding-bgv": "hrms",
    "appraisal-cycles": "hrms",
    "compensation-planning": "hrms",
    "whatsapp-ess-bot": "hrms",
    "engagement-suite": "hrms",
    "benefits-admin": "hrms",
    "posh-compliance": "hrms",
    "workforce-planning": "hrms",
    "exit-intelligence": "hrms",
    "clra-management": "hrms",
    "succession-skills": "hrms",
    "earned-wage-access": "hrms",
    "people-analytics-ai": "hrms",
    "vernacular-kiosk": "hrms",
    "plant-operations": "hrms",
    "okr-performance": "hrms",
    "learning-lms": "hrms",
    training: "hrms",
    contracts: "hrms",
    // 2. Sharpeners for CRM & Leads
    "google-leads": "crm",
    "whatsapp-alerts": "crm",
    "sms-gateway": "crm",
    "twilio-sms": "crm",
    // 3. Sharpeners for Project Management
    "team-workload": "projects",
    planning: "projects",
    swot: "projects",
    pestel: "projects",
    "porters-five-forces": "projects",
    pest: "projects",
    "mckinsey-7s": "projects",
    "business-model": "projects",
    "business-plan": "projects",
    "marketing-plan": "projects",
    // 4. Sharpeners for E-Commerce & POS
    "woocommerce-sync": "commerce",
    "woocommerce-hub": "commerce",
    "shopify-sync": "commerce",
    "razorpay-gateway": "commerce",
    // 5. Sharpeners for Account & Finance
    "tally-importer": "finance",
    "multi-currency": "finance",
    "ai-ocr": "finance",
    zatca: "finance",
    "einvoice-eu": "finance",
    quickbooks: "finance",
    xero: "finance",
    plaid: "finance",
    "budget-planner": "finance",
    "financial-goal": "finance",
    // 6. Sharpeners for Support & Helpdesk
    "ai-assistant": "support",
    // Cross-cutting Workspace Utilities (null = no parent lock)
    "two-factor-auth": null,
    "backup-restore": null,
    "activity-logs": null,
    "outbound-webhooks": null,
    webhook: null,
    "public-api": null,
    "custom-fields": null,
    "smart-dashboard": null,
    "smart-reports": null,
    "ai-business-advisor": null,
    "ai-document": null,
    "notice-board": null,
    "internal-reminders": null,
    documents: null,
    "google-workspace-integration": null,
    "google-workspace": null,
};
function getAddonParentCoreModule(slug) {
    if (!slug)
        return null;
    const cleaned = String(slug).trim().toLowerCase();
    return exports.ADDON_PARENT_CORE_MODULE_MAP[cleaned] ?? null;
}
