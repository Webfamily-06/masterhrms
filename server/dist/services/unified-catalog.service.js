"use strict";
/**
 * MASTERHRMS — Phase A3.2: Unified Commerce Catalog Service
 *
 * Provides authoritative normalization of:
 * 1. Base Plans (HRMS Platform: Starter, Growth, Sovereign, Custom Flex)
 * 2. Standalone Products (ERP Modules: POS, CRM, Finance)
 * 3. Add-Ons (Biometric Sync, Google Workspace, Asset Management, OKR Performance, etc.)
 *
 * Enforces:
 * - Stable identifiers and explicit product types
 * - Server-authoritative descriptions, features, and entitlements
 * - Separation of public catalog visibility from tenant purchase eligibility
 * - Zero client-side pricing overrides
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.UnifiedCatalogService = exports.CANONICAL_CATALOG_REGISTRY = void 0;
exports.findCanonicalProduct = findCanonicalProduct;
const prisma_1 = require("../prisma");
const commerce_pricing_config_1 = require("../config/commerce-pricing.config");
const core_modules_1 = require("../lib/core-modules");
exports.CANONICAL_CATALOG_REGISTRY = [
    // ─── Base Plans (HRMS) ────────────────────────────────────────────────────────
    {
        id: "plan_starter",
        slug: "starter",
        name: "Starter Cloud",
        productType: "BASE_PLAN",
        entitlementKey: "core_platform",
        targetEngine: "subscription",
        description: "Core HRMS essentials for emerging teams. Includes employee directory, attendance, leaves, and basic payroll.",
        category: "HRM",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        hasSeatBands: true,
        features: [
            "Up to 25 included employee profiles",
            "Biometric & web attendance tracking",
            "Standard statutory compliance (PF, ESI, PT)",
            "Employee self-service mobile portal",
            "Email support",
        ],
    },
    {
        id: "plan_growth",
        slug: "growth",
        name: "Growth Enterprise",
        productType: "BASE_PLAN",
        entitlementKey: "core_platform",
        targetEngine: "subscription",
        description: "Comprehensive workforce automation for growing organizations with advanced payroll and shift management.",
        category: "HRM",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        hasSeatBands: true,
        features: [
            "Up to 100 included employee profiles",
            "Automated multi-shift scheduling",
            "Advanced salary structures & flexi-benefits",
            "Workflow approvals & custom policies",
            "Priority business-hours support",
        ],
    },
    {
        id: "plan_sovereign",
        slug: "sovereign",
        name: "Enterprise Sovereign",
        productType: "BASE_PLAN",
        entitlementKey: "core_platform",
        targetEngine: "subscription",
        description: "Full-scale corporate governance, unlimited workforce capability, dedicated tenant domain, and SLA guarantees.",
        category: "HRM",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        hasSeatBands: true,
        features: [
            "Up to 500 included employee profiles",
            "Custom domain & white-label branding",
            "Full audit logs & statutory returns pack",
            "Dedicated account manager & 99.9% SLA",
            "24/7 dedicated support",
        ],
    },
    {
        id: "plan_custom_flex",
        slug: "custom-flex",
        name: "Custom Enterprise Flex",
        productType: "BASE_PLAN",
        entitlementKey: "core_platform",
        targetEngine: "subscription",
        description: "Tailored per-seat subscription for large enterprises with custom workforce sizes and flexible seat scaling.",
        category: "HRM",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        hasSeatBands: false,
        features: [
            "Custom per-user monthly billing",
            "Unlimited workforce scalability",
            "Enterprise SLA & custom contract terms",
        ],
    },
    // ─── Standalone Products (ERP Modules) ────────────────────────────────────────
    {
        id: "prod_pos",
        slug: "pos",
        name: "Point of Sale & Inventory Suite",
        productType: "STANDALONE_PRODUCT",
        entitlementKey: "product_pos",
        targetEngine: "module",
        description: "High-speed retail POS billing, barcode scanning, thermal printing, real-time inventory management, and multi-warehouse control.",
        category: "Retail",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        features: [
            "Offline-first POS checkout & receipt printing",
            "Real-time stock valuation (FIFO / Weighted Average)",
            "Multi-store & warehouse transfers",
            "QZ-Tray thermal hardware integration",
            "Customer ledger & store credit",
        ],
    },
    {
        id: "prod_crm",
        slug: "crm",
        name: "Sales CRM & Lead Pipeline",
        productType: "STANDALONE_PRODUCT",
        entitlementKey: "product_crm",
        targetEngine: "module",
        description: "Omnichannel customer relationship management, sales pipelines, lead scoring, deal tracking, and quote management.",
        category: "Sales",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        features: [
            "Visual Kanban deal pipelines",
            "Lead capture & automated stage tracking",
            "Quotation & commercial proposal generator",
            "Activity logging & customer communication timeline",
        ],
    },
    {
        id: "prod_finance",
        slug: "finance",
        name: "Financial Ledgers & Accounting",
        productType: "STANDALONE_PRODUCT",
        entitlementKey: "product_finance",
        targetEngine: "module",
        description: "Double-entry general ledger, chart of accounts, bank reconciliation, trial balance, and Indian GST return preparation.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        features: [
            "Double-entry bookkeeping & journal vouchers",
            "Real-time Trial Balance, P&L, and Balance Sheet",
            "Accounts receivable & payable tracking",
            "Indian GST summary and e-invoicing export",
        ],
    },
    // ─── Feature Add-Ons (Wave 1: Foundation & Trust) ─────────────────────────────
    {
        id: "addon_biometric_sync",
        slug: "biometric-sync",
        name: "Biometric Device Cloud Sync",
        productType: "ADDON_FEATURE",
        entitlementKey: "biometric-sync",
        targetEngine: "addon",
        description: "Direct real-time hardware synchronization with ZKTeco, Essl, and biometric push-data attendance terminals.",
        category: "Integrations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "integrated",
        targetParentId: "time-attendance",
        navigationLabel: "Biometric Hardware Sync",
        navigationIcon: "ph-fingerprint",
        navigationGroup: "HRM SUITE",
        navigationOrder: 10,
        navigationRoute: "/biometric-sync",
        features: [
            "Push-protocol & iClock ADMS support",
            "Automated attendance punch log reconciliation",
            "Real-time device health monitoring",
        ],
    },
    {
        id: "addon_google_workspace",
        slug: "google-workspace",
        name: "Google Workspace Directory & Calendar Sync",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "google-workspace",
        targetEngine: "addon",
        description: "Two-way synchronization for Google Workspace directory, Google Calendar leave events, and Single Sign-On.",
        category: "Integrations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "extension",
        navigationLabel: "Google Workspace",
        navigationIcon: "ph-google-logo",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 10,
        navigationRoute: "/google-workspace",
        features: [
            "Google Calendar out-of-office synchronization",
            "Workspace directory provisioning",
            "OAuth 2.0 single sign-on integration",
        ],
    },
    {
        id: "addon_asset_management",
        slug: "asset-management",
        name: "Enterprise Asset Management",
        productType: "ADDON_FEATURE",
        entitlementKey: "asset-management",
        targetEngine: "addon",
        description: "Track laptops, equipment, asset allocations, serial numbers, warranty expirations, and employee offboarding returns.",
        category: "Operations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "integrated",
        targetParentId: "operations-assets",
        navigationLabel: "Enterprise Asset Management",
        navigationIcon: "ph-cube",
        navigationGroup: "Operations",
        navigationOrder: 5,
        navigationRoute: "/assets",
        features: [
            "Asset custody & custodian sign-off",
            "Warranty tracking & maintenance scheduling",
            "Return checklist integration during offboarding",
        ],
    },
    {
        id: "addon_okr_performance",
        slug: "okr-performance",
        name: "Strategic OKRs & Goal Tracking",
        productType: "ADDON_FEATURE",
        entitlementKey: "okr-performance",
        targetEngine: "addon",
        description: "Company-wide Objective and Key Result (OKR) framework, 360-degree performance reviews, and KPI alignment.",
        category: "HRM",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "integrated",
        targetParentId: "hrm-performance",
        navigationLabel: "Strategic OKRs & Goals",
        navigationIcon: "ph-target",
        navigationGroup: "HRM SUITE",
        navigationOrder: 5,
        navigationRoute: "/okr",
        features: [
            "Quarterly & annual OKR cycle management",
            "Key result progress tracking with weightings",
            "Manager & self-review evaluation workflows",
        ],
    },
    {
        id: "addon_whatsapp_alerts",
        slug: "whatsapp-alerts",
        name: "WhatsApp Business Automations",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "whatsapp-alerts",
        targetEngine: "addon",
        description: "Instant WhatsApp delivery for payslips, leave approvals, attendance alerts, and critical HR notifications.",
        category: "Communications",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "extension",
        navigationLabel: "WhatsApp Alerts",
        navigationIcon: "ph-whatsapp-logo",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 11,
        navigationRoute: "/whatsapp-alerts",
        features: [
            "Automated PDF payslip dispatch",
            "Instant shift and leave status alerts",
        ],
    },
    {
        id: "addon_ai_ocr",
        slug: "ai-ocr",
        name: "Neural AI OCR Invoice Reader",
        productType: "ADDON_FEATURE",
        entitlementKey: "ai-ocr",
        targetEngine: "addon",
        description: "Automated receipt and vendor invoice data extraction using optical character recognition and neural parsing.",
        category: "AI",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "extension",
        navigationLabel: "AI Document OCR",
        navigationIcon: "ph-file-text",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 13,
        navigationRoute: "/ai-ocr",
        features: [
            "Automated invoice data extraction",
            "Vendor GSTIN and line-item reconciliation",
        ],
    },
    {
        id: "addon_tally_importer",
        slug: "tally-importer",
        name: "TallyPrime XML Data Bridge",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "tally-importer",
        targetEngine: "addon",
        description: "Seamless two-way XML export and import bridge for TallyPrime and Tally.ERP 9 financial records.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "integrated",
        targetParentId: "finance-accounting",
        navigationLabel: "TallyPrime XML Bridge",
        navigationIcon: "ph-arrows-left-right",
        navigationGroup: "Finance",
        navigationOrder: 10,
        navigationRoute: "/tally-importer",
        features: [
            "Tally XML journal and voucher generation",
            "Ledger masters two-way sync",
        ],
    },
    {
        id: "addon_multi_currency",
        slug: "multi-currency",
        name: "Multi-Currency Financials",
        productType: "ADDON_FEATURE",
        entitlementKey: "multi-currency",
        targetEngine: "addon",
        description: "International multi-currency transactions, daily forex rates, and unrealized exchange gain/loss calculations.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        features: [
            "Multi-currency invoices and bills",
            "Automated foreign exchange rate updates",
        ],
    },
    {
        id: "addon_time_tracker",
        slug: "time-tracker",
        name: "Employee Time & Workload Tracker",
        productType: "ADDON_FEATURE",
        entitlementKey: "time-tracker",
        targetEngine: "addon",
        description: "Granular project and task time tracking with timesheet approvals and billable rate calculations.",
        category: "Operations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        features: [
            "Project & activity timesheets",
            "Manager timesheet approval flows",
            "Billable hours reporting",
        ],
    },
    {
        id: "addon_recruitment_ats",
        slug: "recruitment-ats",
        name: "Recruitment ATS & Pipeline",
        productType: "ADDON_FEATURE",
        entitlementKey: "recruitment-ats",
        targetEngine: "addon",
        description: "End-to-end applicant tracking system, job opening publisher, candidate stages, and interview scorecards.",
        category: "HRM",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        features: [
            "Kanban candidate hiring pipeline",
            "Job requisition and career board",
            "Structured interview scorecards",
        ],
    },
    {
        id: "addon_support",
        slug: "support",
        name: "Internal Helpdesk & Ticket System",
        productType: "ADDON_FEATURE",
        entitlementKey: "support",
        targetEngine: "addon",
        description: "Internal employee ticketing, IT support queues, SLA policies, and issue resolution workflows.",
        category: "Operations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        features: [
            "Ticket triage with priority queues",
            "Automated response notifications",
            "Internal departmental SLA tracking",
        ],
    },
    {
        id: "addon_activity_logs",
        slug: "activity-logs",
        name: "Enterprise Audit & Activity Logs",
        productType: "ADDON_FEATURE",
        entitlementKey: "activity-logs",
        targetEngine: "addon",
        description: "Comprehensive immutable tenant audit trails, compliance tracking, and administrative event logs.",
        category: "Security",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        features: [
            "User sign-in and session audit history",
            "Privileged data mutation records",
            "Exportable CSV compliance logs",
        ],
    },
    {
        id: "addon_notice_board",
        slug: "notice-board",
        name: "Corporate Notice Board & Broadcasts",
        productType: "ADDON_FEATURE",
        entitlementKey: "notice-board",
        targetEngine: "addon",
        description: "Company-wide announcements, policy bulletin updates, and departmental communication broadcasts.",
        category: "Communication",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        features: [
            "Targeted departmental broadcasts",
            "Pin important executive memos",
            "Read receipts and acknowledgement tracking",
        ],
    },
    {
        id: "addon_documents",
        slug: "documents",
        name: "Workforce Document Management",
        productType: "ADDON_FEATURE",
        entitlementKey: "documents",
        targetEngine: "addon",
        description: "Centralized employee files, digital signatures, expiring document alerts, and policy handbooks.",
        category: "Operations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        features: [
            "Encrypted cloud document storage",
            "Passport and visa expiry notifications",
            "Employee contract repository",
        ],
    },
    {
        id: "addon_two_factor_auth",
        slug: "two-factor-auth",
        name: "Two-Factor Authentication (2FA)",
        productType: "ADDON_FEATURE",
        entitlementKey: "two-factor-auth",
        targetEngine: "addon",
        description: "Enforce multi-factor authentication (TOTP/SMS) for enhanced tenant and user account security.",
        category: "Security and Authentication",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "extension",
        navigationLabel: "Two-Factor Auth",
        navigationIcon: "ph-shield-check",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 4,
        navigationRoute: "/addons/two-factor-auth",
        features: [
            "Time-based One-Time Password (TOTP) verification",
            "Authenticator app support (Google/Microsoft Authenticator)",
            "Role-based multi-factor enforcement & backup codes",
        ],
    },
    {
        id: "addon_backup_restore",
        slug: "backup-restore",
        name: "Tenant Backup & Restore",
        productType: "ADDON_FEATURE",
        entitlementKey: "backup-restore",
        targetEngine: "addon",
        description: "Automated snapshot scheduling, manual database exports, and point-in-time workspace restore.",
        category: "Security and Authentication",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "extension",
        navigationLabel: "Backup & Restore",
        navigationIcon: "ph-database",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 5,
        navigationRoute: "/backup-restore",
        features: [
            "Automated tenant snapshot scheduling",
            "One-click encrypted backup archive download",
            "Point-in-time disaster recovery restore",
        ],
    },
    {
        id: "addon_internal_reminders",
        slug: "internal-reminders",
        name: "Internal Reminders & Follow-ups",
        productType: "ADDON_FEATURE",
        entitlementKey: "internal-reminders",
        targetEngine: "addon",
        description: "Automated internal employee alerts, probationary milestone alerts, task follow-ups, and calendar pings.",
        category: "Operations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "extension",
        navigationLabel: "Internal Reminders",
        navigationIcon: "ph-bell-ringing",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 3,
        navigationRoute: "/internal-reminders",
        features: [
            "Milestone and event follow-up notifications",
            "Recurring employee and manager reminders",
            "Multi-channel push and email dispatches",
        ],
    },
    {
        id: "addon_public_api",
        slug: "public-api",
        name: "Developer Public API & Webhooks",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "public-api",
        targetEngine: "addon",
        description: "RESTful public APIs, scoped API key provisioning, rate limiting, and secure external integrations.",
        category: "Mobility and Communication",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "extension",
        navigationLabel: "Public API Keys",
        navigationIcon: "ph-key",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 7,
        navigationRoute: "/public-api",
        features: [
            "Scoped read/write developer API tokens",
            "Granular permission policies and IP whitelisting",
            "Interactive Swagger/OpenAPI documentation",
        ],
    },
    {
        id: "addon_outbound_webhooks",
        slug: "outbound-webhooks",
        name: "Outbound Webhooks Gateway",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "outbound-webhooks",
        targetEngine: "addon",
        description: "Event-driven real-time webhook dispatches with HMAC signature verification, retries, and delivery logs.",
        category: "Integrations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "extension",
        navigationLabel: "Outbound Webhooks",
        navigationIcon: "ph-webhooks-logo",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 8,
        navigationRoute: "/outbound-webhooks",
        features: [
            "HMAC SHA-256 event signature validation",
            "Configurable retry logic with exponential backoff",
            "Complete delivery audit history and replay tools",
        ],
    },
    {
        id: "addon_sms_gateway",
        slug: "sms-gateway",
        name: "SMS Gateway Integration",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "sms-gateway",
        targetEngine: "addon",
        description: "Enterprise SMS provider integration for automated OTPs, employee notifications, and alert broadcasts.",
        category: "Integrations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "extension",
        navigationLabel: "SMS Gateway",
        navigationIcon: "ph-chats-circle",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 9,
        navigationRoute: "/sms-gateway",
        features: [
            "Multi-provider routing (Twilio, MSG91, Fast2SMS)",
            "Dynamic SMS templates with personalization tags",
            "Real-time delivery status tracking and fallback",
        ],
    },
    {
        id: "addon_custom_fields",
        slug: "custom-fields",
        name: "Enterprise Custom Fields",
        productType: "ADDON_FEATURE",
        entitlementKey: "custom-fields",
        targetEngine: "addon",
        description: "Dynamic custom entity fields across Employees, Invoices, Customers, and Assets with type validation.",
        category: "Operations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "extension",
        navigationLabel: "Custom Fields",
        navigationIcon: "ph-sliders-horizontal",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 16,
        navigationRoute: "/custom-fields",
        features: [
            "User-defined attributes across core entities",
            "Text, number, date, select, and file field types",
            "Dynamic form rendering with validation rules",
        ],
    },
    {
        id: "addon_training",
        slug: "training",
        name: "Employee Training & Certification",
        productType: "ADDON_FEATURE",
        entitlementKey: "training",
        targetEngine: "addon",
        description: "Corporate training programs, skill gap identification, certification tracking, and trainer scheduling.",
        category: "HRM",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        navigationMode: "integrated",
        targetParentId: "talent-learning",
        navigationLabel: "Training Programs",
        navigationIcon: "ph-certificate",
        navigationGroup: "HRM SUITE",
        navigationOrder: 3,
        navigationRoute: "/training",
        features: [
            "Training program authoring and enrollment",
            "Trainer assignment and venue scheduling",
            "Certification issuing and renewal alerts",
        ],
    },
    // ─── Feature Add-Ons (Wave 2: Growth & Integrations) ──────────────────────────
    {
        id: "addon_learning_lms",
        slug: "learning-lms",
        name: "Learning Management System (LMS)",
        productType: "ADDON_FEATURE",
        entitlementKey: "learning-lms",
        targetEngine: "addon",
        description: "Corporate course builder, compliance training programs, video modules, and certification issuing.",
        category: "HRM",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        features: [
            "Interactive course modules and quizzes",
            "Automated mandatory compliance certificates",
            "Employee learning progress dashboards",
        ],
    },
    {
        id: "addon_procurement",
        slug: "procurement",
        name: "Vendor Procurement & POs",
        productType: "ADDON_FEATURE",
        entitlementKey: "procurement",
        targetEngine: "addon",
        description: "Vendor quotation requests, purchase orders, 3-way matching, and goods receipt verification.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        features: [
            "Purchase order creation and approval hierarchy",
            "Vendor catalog management",
            "Goods receipt note (GRN) reconciliation",
        ],
    },
    {
        id: "addon_team_workload",
        slug: "team-workload",
        name: "Team Workload & Capacity Balancer",
        productType: "ADDON_FEATURE",
        entitlementKey: "team-workload",
        targetEngine: "addon",
        description: "Visual heatmaps of department workload, resource allocation, and project deadline feasibility.",
        category: "Operations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        features: [
            "Real-time bandwidth utilization heatmaps",
            "Cross-project resource reassignment",
            "Overwork and burnout risk warnings",
        ],
    },
    {
        id: "addon_smart_reports",
        slug: "smart-reports",
        name: "Executive Smart Reports & Analytics",
        productType: "ADDON_FEATURE",
        entitlementKey: "smart-reports",
        targetEngine: "addon",
        description: "Custom report builder with automated scheduling, drill-down financial metrics, and executive PDF summaries.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        navigationMode: "standalone",
        navigationLabel: "Smart Reports",
        navigationIcon: "ph-file-text",
        navigationGroup: "Finance",
        navigationOrder: 3,
        navigationRoute: "/smart-reports",
        navigationChildren: [
            { label: "Reports Catalogue", route: "/smart-reports", requiredAddonSlug: "smart-reports", order: 1 },
            { label: "Attendance Summary", route: "/smart-reports/attendance-summary", requiredAddonSlug: "smart-reports", order: 2 },
            { label: "Payroll Sheet", route: "/smart-reports/payroll-sheet", requiredAddonSlug: "smart-reports", order: 3 },
            { label: "Leave Utilization", route: "/smart-reports/leave-report", requiredAddonSlug: "smart-reports", order: 4 },
            { label: "Sales Invoices", route: "/smart-reports/sales-invoice", requiredAddonSlug: "smart-reports", order: 5 },
            { label: "Purchase Invoices", route: "/smart-reports/purchase-invoice", requiredAddonSlug: "smart-reports", order: 6 },
            { label: "Deal Pipeline", route: "/smart-reports/deal-pipeline", requiredAddonSlug: "smart-reports", order: 7 },
            { label: "Product Stock", route: "/smart-reports/product-stock", requiredAddonSlug: "smart-reports", order: 8 },
            { label: "Project Progress", route: "/smart-reports/project-progress", requiredAddonSlug: "smart-reports", order: 9 },
        ],
        features: [
            "Custom multi-dimensional report generator",
            "Scheduled email delivery for leadership",
            "Aggregated KPI trends and comparisons",
        ],
    },
    {
        id: "addon_smart_dashboard",
        slug: "smart-dashboard",
        name: "Custom BI Smart Dashboards",
        productType: "ADDON_FEATURE",
        entitlementKey: "smart-dashboard",
        targetEngine: "addon",
        description: "Interactive visual dashboards with configurable drag-and-drop widgets and real-time operational metrics.",
        category: "Operations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        navigationMode: "standalone_with_submenu",
        navigationLabel: "Smart Dashboard",
        navigationIcon: "ph-chart-pie",
        navigationGroup: "Operations",
        navigationOrder: 2,
        navigationRoute: "/smart-dashboard",
        navigationChildren: [
            { label: "Executive Overview", route: "/smart-dashboard", requiredAddonSlug: "smart-dashboard", order: 1 },
            { label: "Financial Analytics", route: "/smart-dashboard/financial", requiredAddonSlug: "smart-dashboard", order: 2 },
            { label: "Sales & Customer", route: "/smart-dashboard/sales", requiredAddonSlug: "smart-dashboard", order: 3 },
            { label: "Operational Analytics", route: "/smart-dashboard/operational", requiredAddonSlug: "smart-dashboard", order: 4 },
        ],
        features: [
            "Widget-based real-time telemetry",
            "Role-tailored KPI views",
            "Exportable presentation graphics",
        ],
    },
    {
        id: "addon_ai_business_advisor",
        slug: "ai-business-advisor",
        name: "AI Business Advisor",
        productType: "ADDON_FEATURE",
        entitlementKey: "ai-business-advisor",
        targetEngine: "addon",
        description: "Daily AI-driven executive business health checks across Accounting, HRM, CRM, Projects, POS, and Inventory.",
        category: "AI",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        navigationMode: "standalone",
        navigationLabel: "AI Business Advisor",
        navigationIcon: "ph-brain",
        navigationGroup: "AI",
        navigationOrder: 1,
        navigationRoute: "/ai-business-advisor",
        features: [
            "Daily automated business health scoring across 6 modules",
            "AI-generated Insights, Recommendations, and Alerts",
            "7-day trend tracking with on-demand Generate Now refresh",
        ],
    },
    {
        id: "addon_contracts",
        slug: "contracts",
        name: "Contract Lifecycle Management",
        productType: "ADDON_FEATURE",
        entitlementKey: "contracts",
        targetEngine: "addon",
        description: "Vendor, client, and employee legal contract repository with renewal alerts, audit trail, and approval stages.",
        category: "Operations",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        features: [
            "Digital contract authoring and version control",
            "Milestone-based renewal reminders",
            "Authorized signatory approval chains",
        ],
    },
    {
        id: "addon_budget_planner",
        slug: "budget-planner",
        name: "Departmental Budget Planner",
        productType: "ADDON_FEATURE",
        entitlementKey: "budget-planner",
        targetEngine: "addon",
        description: "Fiscal year departmental budget forecasting, variance analysis, and spend limits.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        features: [
            "Departmental budget envelope controls",
            "Actual vs. forecasted expense variance",
            "Fiscal year reallocation workflows",
        ],
    },
    {
        id: "addon_quickbooks",
        slug: "quickbooks",
        name: "QuickBooks Online Bridge",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "quickbooks",
        targetEngine: "addon",
        description: "Bi-directional sync of chart of accounts, invoices, expenses, and payroll journals with Intuit QuickBooks.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        features: [
            "Automated journal sync to QuickBooks Online",
            "Customer and vendor master reconciliation",
            "Payment receipt status synchronization",
        ],
    },
    {
        id: "addon_xero",
        slug: "xero",
        name: "Xero Cloud Accounting Sync",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "xero",
        targetEngine: "addon",
        description: "Direct bank feed and general ledger synchronizer with Xero global cloud accounting platform.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        features: [
            "Two-way invoice and bill mirroring",
            "Tax code mapping for international compliance",
            "Payroll expense journal dispatches",
        ],
    },
    {
        id: "addon_shopify_sync",
        slug: "shopify-sync",
        name: "Shopify E-Commerce Cloud Sync",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "shopify-sync",
        targetEngine: "addon",
        description: "Bi-directional catalog, order, and stock sync connecting Shopify e-commerce storefronts to POS inventory.",
        category: "E-Commerce",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        navigationMode: "standalone_with_submenu",
        navigationLabel: "Shopify Sync",
        navigationIcon: "ph-shopping-bag",
        navigationGroup: "E-Commerce",
        navigationOrder: 2,
        navigationRoute: "/shopify",
        requiredProductSlugs: ["shopify-sync"],
        features: [
            "Real-time order webhook ingestion",
            "Automatic POS inventory decrementing",
            "Customer profile synchronization",
        ],
    },
    {
        id: "addon_woocommerce_sync",
        slug: "woocommerce-sync",
        name: "WooCommerce Store Connector",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "woocommerce-sync",
        targetEngine: "addon",
        description: "Synchronize WordPress WooCommerce digital storefronts with centralized billing, stock, and orders.",
        category: "E-Commerce",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        navigationMode: "standalone_with_submenu",
        navigationLabel: "WooCommerce Sync",
        navigationIcon: "ph-shopping-cart",
        navigationGroup: "E-Commerce",
        navigationOrder: 1,
        navigationRoute: "/integrations",
        requiredProductSlugs: ["woocommerce-sync"],
        features: [
            "REST API product catalog publishing",
            "Two-way order and fulfillment sync",
            "Refund and stock balance reconciliation",
        ],
    },
    {
        id: "addon_woocommerce_hub",
        slug: "woocommerce-hub",
        name: "WooCommerce Integration Hub",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "woocommerce-hub",
        targetEngine: "addon",
        description: "Bi-directional synchronization for products, inventory, customers, and orders with your WooCommerce store.",
        category: "E-Commerce",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        navigationMode: "standalone_with_submenu",
        navigationLabel: "WooCommerce Sync",
        navigationIcon: "ph-shopping-cart",
        navigationGroup: "E-Commerce",
        navigationOrder: 1,
        navigationRoute: "/integrations",
        requiredProductSlugs: ["woocommerce-hub"],
        features: [
            "REST API product catalog publishing",
            "Two-way order and fulfillment sync",
            "Refund and stock balance reconciliation",
            "Automated webhook order ingestion",
        ],
    },
    {
        id: "addon_razorpay_gateway",
        slug: "razorpay-gateway",
        name: "Razorpay Merchant Payment Gateway",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "razorpay-gateway",
        targetEngine: "addon",
        description: "Native Indian payment checkout integration supporting UPI, Netbanking, Credit Cards, and Auto-Debit.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        navigationMode: "extension",
        navigationLabel: "Razorpay Gateway",
        navigationIcon: "ph-credit-card",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 12,
        navigationRoute: "/razorpay-gateway",
        features: [
            "Standard Checkout modal with instant capture",
            "Webhook payment verification with HMAC signatures",
            "Automatic invoice reconciliation upon receipt",
        ],
    },
    {
        id: "addon_suggestion_box",
        slug: "suggestion-box",
        name: "Employee Suggestion Box & Ideation",
        productType: "ADDON_FEATURE",
        entitlementKey: "suggestion-box",
        targetEngine: "addon",
        description: "Anonymous or attributed employee feedback, company innovation ideation, upvoting, and HR review workflows.",
        category: "HRM",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        navigationMode: "extension",
        navigationLabel: "Suggestion Box",
        navigationIcon: "ph-lightbulb",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 17,
        navigationRoute: "/forms",
        features: [
            "Employee idea submissions with anonymous toggle",
            "Peer upvoting and discussion comments",
            "Admin triage, review status cards, and feedback loops",
        ],
    },
    {
        id: "addon_ai_document",
        slug: "ai-document",
        name: "AI Document Template & Content Management",
        productType: "ADDON_FEATURE",
        entitlementKey: "ai-document",
        targetEngine: "addon",
        description: "Generative AI employment contract authoring, policy template generation, and smart document parsing.",
        category: "AI",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        navigationMode: "extension",
        navigationLabel: "AI Document Templates",
        navigationIcon: "ph-sparkles",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 19,
        navigationRoute: "/addons/ai-document/generate",
        features: [
            "AI-assisted contract and policy drafting",
            "Variable merge tags and document templates",
            "Version-controlled corporate repository",
        ],
    },
    {
        id: "addon_ai_assistant",
        slug: "ai-assistant",
        name: "Universal AI Assistant",
        productType: "ADDON_FEATURE",
        entitlementKey: "ai-assistant",
        targetEngine: "addon",
        description: "Company-wide conversational assistant for policy queries, employee self-service, and analytics questions.",
        category: "AI",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_2",
        navigationMode: "extension",
        navigationLabel: "AI Assistant",
        navigationIcon: "ph-robot",
        navigationGroup: "EXTENSIONS & ADD-ONS",
        navigationOrder: 20,
        navigationRoute: "/addons/ai-assistant/settings",
        features: [
            "Natural language HR policy Q&A",
            "Automated employee self-service responses",
            "Context-aware workspace insights",
        ],
    },
    {
        id: "prod_projects",
        slug: "projects",
        name: "Project Management",
        productType: "STANDALONE_PRODUCT",
        entitlementKey: "product_projects",
        targetEngine: "module",
        description: "Core Project Management Workspace with Kanban, Table & Timeline task views, threaded Discussions, Team Member permissions, Files, Notifications, and App Integrations.",
        category: "Operations",
        isPublic: false,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        navigationMode: "standalone_with_submenu",
        navigationLabel: "Projects",
        navigationIcon: "ph-kanban",
        navigationGroup: "PROJECTS",
        navigationOrder: 1,
        navigationRoute: "/projects",
        navigationChildren: [
            { label: "Projects Workspace", route: "/projects", requiredAddonSlug: "projects", order: 1 },
            { label: "Notification Settings", route: "/projects/settings/notifications", requiredAddonSlug: "projects", order: 2 },
        ],
        features: [
            "Kanban Board, Table View & Hourly Timeline Scheduler",
            "Threaded Project Discussions, Reactions & Member Access Control",
            "Granular Role-Based CRUD Permissions & Notification Preferences",
        ],
    },
    // ─── Feature Add-Ons (Wave 3: Strategy & Regional) ────────────────────────────
    {
        id: "addon_planning",
        slug: "planning",
        name: "Strategic Planning & Execution Engine",
        productType: "ADDON_FEATURE",
        entitlementKey: "planning",
        targetEngine: "addon",
        description: "Enterprise strategic challenge framing, multi-view project charters (list, grid, kanban, tree), and executive KPI dashboards.",
        category: "Strategy",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        navigationMode: "standalone_with_submenu",
        navigationLabel: "Planning",
        navigationIcon: "ph-target",
        navigationGroup: "STRATEGY",
        navigationOrder: 1,
        navigationRoute: "/addons/planning/dashboard",
        features: [
            "Strategic challenge tracking with category, status, and deadline validation",
            "Interactive multi-view project charters (List, Grid, Kanban, and Tree hierarchies)",
            "Real-time stakeholder ratings, threaded discussions, and milestone audit logs",
        ],
    },
    {
        id: "addon_swot",
        slug: "swot",
        name: "SWOT Analysis Matrix (Strategy Studio)",
        productType: "ADDON_FEATURE",
        entitlementKey: "swot",
        targetEngine: "addon",
        description: "Corporate Strengths, Weaknesses, Opportunities, and Threats strategic assessment studio with AI recommendations.",
        category: "Strategy",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        navigationMode: "standalone",
        navigationLabel: "Strategy Studio",
        navigationIcon: "ph-compass",
        navigationGroup: "STRATEGY",
        navigationOrder: 2,
        navigationRoute: "/strategy-studio",
        features: [
            "Interactive 4-quadrant strategic canvas",
            "Strategic initiative prioritization scoring",
            "Exportable executive presentation decks",
        ],
    },
    {
        id: "addon_pestel",
        slug: "pestel",
        name: "PESTEL Strategic Macro Analysis",
        productType: "ADDON_FEATURE",
        entitlementKey: "pestel",
        targetEngine: "addon",
        description: "Political, Economic, Social, Technological, Environmental, and Legal corporate environment analysis.",
        category: "Strategy",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        features: [
            "6-pillar environmental impact assessment",
            "Macro risk heatmapping and early alerts",
            "Strategic risk register integration",
        ],
    },
    {
        id: "addon_porters_five_forces",
        slug: "porters-five-forces",
        name: "Porter's Five Forces Framework",
        productType: "ADDON_FEATURE",
        entitlementKey: "porters-five-forces",
        targetEngine: "addon",
        description: "Industry competitiveness and market position modeling based on Michael Porter's 5 market forces.",
        category: "Strategy",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        features: [
            "Competitive rivalry and substitute threat scoring",
            "Supplier and buyer power dynamic indexes",
            "Barrier to entry defensibility rating",
        ],
    },
    {
        id: "addon_pest",
        slug: "pest",
        name: "PEST Business Environment Framework",
        productType: "ADDON_FEATURE",
        entitlementKey: "pest",
        targetEngine: "addon",
        description: "Streamlined 4-pillar Political, Economic, Social, and Technological business environment tracker.",
        category: "Strategy",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        features: [
            "Core external factor assessment",
            "Quarterly impact tracking and metrics",
            "Leadership decision summary reports",
        ],
    },
    {
        id: "addon_mckinsey_7s",
        slug: "mckinsey-7s",
        name: "McKinsey 7-S Organizational Alignment",
        productType: "ADDON_FEATURE",
        entitlementKey: "mckinsey-7s",
        targetEngine: "addon",
        description: "Organizational design assessment aligning Strategy, Structure, Systems, Shared Values, Style, Staff, and Skills.",
        category: "Strategy",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        features: [
            "Hard and soft element cohesion evaluation",
            "Change management alignment audits",
            "Post-merger organizational readiness scoring",
        ],
    },
    {
        id: "addon_business_model",
        slug: "business-model",
        name: "Business Model Canvas Modeler",
        productType: "ADDON_FEATURE",
        entitlementKey: "business-model",
        targetEngine: "addon",
        description: "Interactive 9-box Business Model Canvas for structuring value propositions, channels, and revenue streams.",
        category: "Strategy",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        features: [
            "Dynamic 9-building-block visual canvas",
            "Multiple scenario planning and comparison",
            "Cost structure vs revenue stream balance",
        ],
    },
    {
        id: "addon_business_plan",
        slug: "business-plan",
        name: "Enterprise Business Plan Builder",
        productType: "ADDON_FEATURE",
        entitlementKey: "business-plan",
        targetEngine: "addon",
        description: "Structured multi-chapter enterprise business planning with financial projections and executive summaries.",
        category: "Strategy",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        features: [
            "Standard investor-ready business plan sections",
            "Built-in 3-year cashflow projections",
            "Collaborative executive commenting",
        ],
    },
    {
        id: "addon_marketing_plan",
        slug: "marketing-plan",
        name: "Omnichannel Marketing Strategic Planner",
        productType: "ADDON_FEATURE",
        entitlementKey: "marketing-plan",
        targetEngine: "addon",
        description: "Marketing campaign roadmaps, target audience personas, acquisition channels, and CAC/LTV forecasting.",
        category: "Strategy",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        features: [
            "Buyer persona definitions and user journeys",
            "Quarterly campaign calendar and budget allocation",
            "Channel ROI and conversion projections",
        ],
    },
    {
        id: "addon_zatca",
        slug: "zatca",
        name: "ZATCA E-Invoicing Phase 2 (KSA)",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "zatca",
        targetEngine: "addon",
        description: "Saudi Zakat, Tax and Customs Authority compliant e-invoicing bridge with cryptographic stamps and QR codes.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        features: [
            "FATOORA XML generation with digital signature",
            "ZATCA clearance and reporting API integration",
            "B2B and B2C compliant invoice QR code rendering",
        ],
    },
    {
        id: "addon_einvoice_eu",
        slug: "einvoice-eu",
        name: "EU Peppol E-Invoicing Network",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "einvoice-eu",
        targetEngine: "addon",
        description: "European Pan-European Public Procurement On-Line (Peppol) BIS Billing 3.0 compliant XML invoice exchange.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        features: [
            "UBL 2.1 / Peppol BIS Billing 3.0 generation",
            "Certified Peppol Access Point transmission",
            "Cross-border EU VAT compliance validation",
        ],
    },
    {
        id: "addon_plaid",
        slug: "plaid",
        name: "Plaid Open Banking Bridge",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "plaid",
        targetEngine: "addon",
        description: "Automated real-time corporate bank feed imports and transaction reconciliation via Plaid Open Banking.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        features: [
            "Secure OAuth bank account linking",
            "Daily transaction sync to accounting ledgers",
            "Automated bank statement reconciliation",
        ],
    },
    {
        id: "addon_financial_goal",
        slug: "financial-goal",
        name: "Corporate Financial Targets & Goals",
        productType: "ADDON_FEATURE",
        entitlementKey: "financial-goal",
        targetEngine: "addon",
        description: "Revenue milestone tracking, EBITDA goals, operating margin thresholds, and alert triggers.",
        category: "Finance",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_3",
        features: [
            "Milestone-based financial target trackers",
            "Real-time attainment percentages",
            "Executive pacing forecasts",
        ],
    },
];
class UnifiedCatalogService {
    /**
     * Retrieves the full normalized unified catalog with configured prices and optional tenant eligibility.
     */
    static async getCatalog(options) {
        const config = (0, commerce_pricing_config_1.getCommercePricingConfig)();
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        // Optional tenant entitlement state
        let tenantSub = null;
        let tenantActiveModules = new Set();
        let tenantDisabledModules = new Set();
        let tenantActiveAddons = new Set();
        let tenantDisabledAddons = new Set();
        if (options?.tenantId) {
            try {
                const [sub, mods, addons] = await Promise.all([
                    db.tenantSubscription.findFirst({
                        where: { tenantId: options.tenantId, status: { in: ["active", "trialing"] } },
                        include: { plan: true },
                    }),
                    db.tenantModule.findMany({
                        where: { tenantId: options.tenantId },
                        select: { moduleKey: true, isEnabled: true },
                    }),
                    db.tenantAddon.findMany({
                        where: { tenantId: options.tenantId },
                        select: { addonSlug: true, status: true },
                    }),
                ]);
                tenantSub = sub;
                mods.forEach((m) => {
                    const key = m.moduleKey.toLowerCase();
                    if (m.isEnabled) {
                        tenantActiveModules.add(key);
                    }
                    else {
                        tenantDisabledModules.add(key);
                    }
                });
                addons.forEach((a) => {
                    const key = a.addonSlug.toLowerCase();
                    if (a.status === "active" || a.status === "trial") {
                        tenantActiveAddons.add(key);
                    }
                    else if (a.status === "disabled") {
                        tenantDisabledAddons.add(key);
                    }
                });
            }
            catch (err) {
                // Non-fatal, proceed without tenant state
            }
        }
        const planName = (tenantSub?.plan?.name || "").toLowerCase();
        const planSlug = (tenantSub?.plan?.slug || "").toLowerCase();
        const planFeatures = Array.isArray(tenantSub?.plan?.features) ? tenantSub.plan.features : [];
        const isSovereignOrGrowth = planName.includes("sovereign") ||
            planName.includes("growth") ||
            planSlug.includes("sovereign") ||
            planSlug.includes("growth") ||
            planFeatures.some((f) => typeof f === "string" &&
                (f.toLowerCase().includes("sovereign") ||
                    f.toLowerCase().includes("integration") ||
                    f.toLowerCase().includes("all add-on") ||
                    f.toLowerCase().includes("all-addon")));
        const rawIncluded = Array.isArray(tenantSub?.plan?.includedAddonIds) ? tenantSub.plan.includedAddonIds : [];
        const includedAddonIds = new Set(rawIncluded.map((s) => String(s).toLowerCase()));
        const SOVEREIGN_GROWTH_INCLUDED_ADDONS = new Set([
            "woocommerce-sync",
            "woocommerce-hub",
            "shopify-sync",
            "google-workspace",
            "google-workspace-integration",
            "tally-importer",
            "whatsapp-alerts",
            "razorpay-gateway",
            "biometric-sync",
            "okr-performance",
            "asset-management",
            "two-factor-auth",
            "backup-restore",
            "activity-logs",
            "internal-reminders",
            "public-api",
            "notice-board",
            "outbound-webhooks",
            "sms-gateway",
            "custom-fields",
            "smart-dashboard",
            "smart-reports",
            "ai-business-advisor",
            "projects",
            "swot",
            "pestel",
        ]);
        // Query active published dynamic price schedules (OD-1)
        const publishedSchedulesMap = new Map();
        try {
            const now = new Date();
            const schedules = await db.commercialPriceSchedule.findMany({
                where: {
                    status: "PUBLISHED",
                    effectiveFrom: { lte: now },
                    OR: [
                        { effectiveTo: null },
                        { effectiveTo: { gte: now } },
                    ],
                },
                orderBy: { version: "desc" },
            });
            for (const s of schedules) {
                if (!publishedSchedulesMap.has(s.productSlug)) {
                    publishedSchedulesMap.set(s.productSlug, s);
                }
            }
        }
        catch (err) {
            // Non-fatal, table may be unmigrated in edge environments
        }
        // Load CMS Addon marketing records to bridge persisted metadata (icon, tagline, screenshots, category)
        const addonMarketingMap = new Map();
        try {
            const dbAddons = await db.addon.findMany({
                where: { status: "active" },
            });
            for (const a of dbAddons) {
                addonMarketingMap.set(a.slug.toLowerCase(), a);
            }
        }
        catch {
            // Non-fatal, proceed with template defaults
        }
        // Merge canonical registry templates with any additional active DB addons (deduplicated by canonical slug)
        const combinedTemplates = [...exports.CANONICAL_CATALOG_REGISTRY];
        const registeredSlugs = new Set(exports.CANONICAL_CATALOG_REGISTRY.map((t) => t.slug.toLowerCase()));
        // Ignore draft aliases
        const DRAFT_ALIASES = new Set(["google-workspace-integration"]);
        for (const [slug, dbAddon] of addonMarketingMap.entries()) {
            if (!registeredSlugs.has(slug) && !DRAFT_ALIASES.has(slug) && dbAddon.status === "active") {
                combinedTemplates.push({
                    id: `addon_${slug.replace(/-/g, "_")}`,
                    slug: dbAddon.slug,
                    name: dbAddon.name,
                    productType: "ADDON_FEATURE",
                    entitlementKey: dbAddon.slug,
                    targetEngine: "addon",
                    description: dbAddon.description || `Enterprise ${dbAddon.name} integration.`,
                    category: dbAddon.category || "Integrations",
                    isPublic: true,
                    status: "ACTIVE",
                    version: dbAddon.version || "1.0.0",
                    features: Array.isArray(dbAddon.features) && dbAddon.features.length > 0
                        ? dbAddon.features
                        : ["Enterprise Grade Add-on", "Seamless MasterHRMS Integration", "Role-based Security"],
                });
            }
        }
        const result = [];
        for (const template of combinedTemplates) {
            // Filter by public status
            if (options?.isPublicOnly && !template.isPublic) {
                continue;
            }
            const marketing = addonMarketingMap.get(template.slug.toLowerCase());
            const resolvedCategory = marketing?.category || template.category;
            // Filter by category (reconciled against both marketing category and template category)
            if (options?.category && options.category.toLowerCase() !== "all") {
                const catTarget = options.category.toLowerCase();
                const matchesCat = resolvedCategory.toLowerCase() === catTarget ||
                    template.category.toLowerCase() === catTarget ||
                    (marketing?.category && marketing.category.toLowerCase() === catTarget);
                if (!matchesCat) {
                    continue;
                }
            }
            // Filter by productType
            if (options?.productType && template.productType.toLowerCase() !== options.productType.toLowerCase()) {
                continue;
            }
            // Resolve prices from dynamic published schedule if present, else fallback to config or marketing DB
            const dbSchedule = publishedSchedulesMap.get(template.slug);
            let priceConfig = dbSchedule
                ? {
                    monthly: Number(dbSchedule.amountMonthly),
                    annual: dbSchedule.amountAnnual ? Number(dbSchedule.amountAnnual) : null,
                    pricePerUser: null,
                    includedSeats: undefined,
                }
                : config.products[template.slug];
            if (!priceConfig && marketing) {
                const mMonthly = marketing.priceMonthly != null ? Number(marketing.priceMonthly) : null;
                const mYearly = marketing.priceYearly != null ? Number(marketing.priceYearly) : (mMonthly != null ? mMonthly * 10 : null);
                priceConfig = {
                    monthly: mMonthly,
                    annual: mYearly,
                    pricePerUser: null,
                };
            }
            const monthlyPrice = priceConfig?.monthly ?? null;
            const annualPrice = priceConfig?.annual ?? null;
            const perUserPrice = priceConfig?.pricePerUser ?? null;
            const prices = [];
            if (template.slug === "custom-flex") {
                if (perUserPrice !== null && perUserPrice >= 0) {
                    prices.push({
                        id: `price_${template.slug}_user_m`,
                        productId: template.id,
                        currency: config.tax.currency,
                        billingInterval: "1_month",
                        pricingModel: "PER_SEAT",
                        basePrice: perUserPrice,
                        taxIncluded: false,
                        isDefault: true,
                    });
                    prices.push({
                        id: `price_${template.slug}_user_y`,
                        productId: template.id,
                        currency: config.tax.currency,
                        billingInterval: "1_year",
                        pricingModel: "PER_SEAT",
                        basePrice: Math.round(perUserPrice * 12 * 0.8 * 100) / 100,
                        originalPrice: perUserPrice * 12,
                        taxIncluded: false,
                        isDefault: false,
                    });
                }
            }
            else {
                if (monthlyPrice !== null && monthlyPrice >= 0) {
                    prices.push({
                        id: `price_${template.slug}_1m`,
                        productId: template.id,
                        currency: config.tax.currency,
                        billingInterval: "1_month",
                        pricingModel: template.hasSeatBands ? "SEAT_BAND" : "FLAT",
                        basePrice: monthlyPrice,
                        taxIncluded: false,
                        isDefault: true,
                    });
                }
                if (annualPrice !== null && annualPrice >= 0) {
                    prices.push({
                        id: `price_${template.slug}_1y`,
                        productId: template.id,
                        currency: config.tax.currency,
                        billingInterval: "1_year",
                        pricingModel: template.hasSeatBands ? "SEAT_BAND" : "FLAT",
                        basePrice: annualPrice,
                        originalPrice: monthlyPrice !== null ? monthlyPrice * 12 : null,
                        taxIncluded: false,
                        isDefault: false,
                    });
                }
            }
            // Check tenant eligibility and compute normalized lifecycle fields
            const isFree = (monthlyPrice === 0 || monthlyPrice === null) &&
                (annualPrice === 0 || annualPrice === null) &&
                (perUserPrice === 0 || perUserPrice === null);
            let isPlanIncluded = false;
            let alreadyOwned = false;
            let isExplicitlyDisabled = false;
            let eligible = true;
            let reason = undefined;
            const isCoreProduct = template.productType === "BASE_PLAN" ||
                ["starter", "growth", "sovereign", "core_platform", "hrm", "hrms"].includes(template.slug.toLowerCase());
            if (options?.tenantId) {
                if (template.targetEngine === "subscription") {
                    if (tenantSub?.planId === template.slug) {
                        alreadyOwned = true;
                        eligible = false;
                        reason = "Currently active plan for this workspace";
                    }
                }
                else if (template.targetEngine === "module") {
                    const modKey = template.slug.toLowerCase();
                    const checkKeys = [modKey, `product_${modKey}`];
                    if (checkKeys.some((k) => tenantDisabledModules.has(k))) {
                        isExplicitlyDisabled = true;
                        alreadyOwned = true;
                        reason = "Module is currently disabled for this workspace";
                    }
                    else if (checkKeys.some((k) => tenantActiveModules.has(k))) {
                        alreadyOwned = true;
                        eligible = false;
                        reason = "Module is already activated for this workspace";
                    }
                }
                else if (template.targetEngine === "addon") {
                    const tSlug = template.slug.toLowerCase();
                    const checkSlugs = [
                        tSlug,
                        ...(tSlug.includes("google-workspace")
                            ? ["google-workspace", "google-workspace-integration"]
                            : []),
                        ...(tSlug.includes("tally") ? ["tally", "tally-importer"] : []),
                        ...(tSlug.includes("woocommerce") ? ["woocommerce", "woocommerce-sync", "woocommerce-hub"] : []),
                        ...(tSlug.includes("shopify") ? ["shopify", "shopify-sync"] : []),
                        ...(tSlug.includes("biometric") ? ["biometric", "biometric-sync"] : []),
                        ...(tSlug.includes("okr") ? ["okr", "okr-performance"] : []),
                        ...(tSlug.includes("asset") ? ["assets", "asset-management"] : []),
                        ...(tSlug.includes("smart-reports") ? ["smart-reports", "smart-reports-addon", "addon_smart_reports"] : []),
                        ...(tSlug.includes("smart-dashboard") ? ["smart-dashboard", "smart-dashboard-analytics", "addon_smart_dashboard"] : []),
                        ...(tSlug.includes("ai-business-advisor") || tSlug.includes("business-advisor") ? ["ai-business-advisor", "business-advisor"] : []),
                    ];
                    if (checkSlugs.some((s) => tenantDisabledAddons.has(s) || tenantDisabledModules.has(s))) {
                        isExplicitlyDisabled = true;
                        alreadyOwned = true;
                        reason = "Add-on is installed but disabled for this workspace";
                    }
                    else if (checkSlugs.some((s) => tenantActiveAddons.has(s) || tenantActiveModules.has(s))) {
                        alreadyOwned = true;
                        eligible = false;
                        reason = "Add-on is already active for this workspace";
                    }
                    if (checkSlugs.some((s) => includedAddonIds.has(s))) {
                        isPlanIncluded = true;
                    }
                    if (isSovereignOrGrowth && checkSlugs.some((s) => SOVEREIGN_GROWTH_INCLUDED_ADDONS.has(s))) {
                        isPlanIncluded = true;
                    }
                }
            }
            const isInstalled = alreadyOwned;
            const isEnabled = isInstalled && !isExplicitlyDisabled;
            const canDisable = isEnabled && !isCoreProduct;
            const canEnable = isInstalled && isExplicitlyDisabled && !isCoreProduct;
            const isEntitled = isEnabled;
            const lifecycleStatus = isExplicitlyDisabled
                ? "disabled"
                : isEnabled
                    ? "enabled"
                    : "available";
            const allowedAction = isExplicitlyDisabled
                ? "enable"
                : isEnabled
                    ? "open"
                    : isPlanIncluded || isFree
                        ? "install"
                        : "purchase";
            const eligibility = options?.tenantId
                ? {
                    eligible,
                    alreadyOwned,
                    reason,
                    isPlanIncluded,
                    isInstalled,
                    isEnabled,
                    canDisable,
                    canEnable,
                    isEntitled,
                    isFree,
                    lifecycleStatus,
                    allowedAction,
                }
                : undefined;
            const CANONICAL_DEFAULT_ICONS = {
                pos: "/addons-icons/Inventory.png",
                crm: "/addons-icons/ContactManagement.png",
                finance: "/addons-icons/DoubleEntryAccounting.png",
                "notice-board": "/addons-icons/NoticeBoard.png",
                "ai-ocr": "/addons-icons/AIDocument.png",
                "tally-importer": "/addons-icons/DoubleEntryAccounting.png",
                "multi-currency": "/addons-icons/FinancialGoal.png",
                contracts: "/addons-icons/ContractTemplate.png",
                "razorpay-gateway": "/Payment/razorpay.png",
                "business-plan": "/addons-icons/BusinessModelCanvas.png",
                "appraisal-cycles": "/addons-icons/PerformanceManagement.png",
                "compensation-planning": "/addons-icons/BudgetPlanner.png",
                "preboarding-bgv": "/addons-icons/RecruitmentATS.png",
                "smart-attendance": "/addons-icons/BiometricAttendance.png",
                "whatsapp-ess-bot": "/addons-icons/WhatsAppChat.png",
                "engagement-suite": "/addons-icons/Feedback.png",
                "benefits-admin": "/addons-icons/GoogleWallet.png",
                "posh-compliance": "/addons-icons/DigitalCertificate.png",
                "workforce-planning": "/addons-icons/Planning.png",
                "exit-intelligence": "/addons-icons/RequestManagement.png",
                "clra-management": "/addons-icons/Rotas.png",
                "succession-skills": "/addons-icons/RoadmapCentral.png",
                "earned-wage-access": "/addons-icons/PettyCash.png",
                "people-analytics-ai": "/addons-icons/SmartDashboardAnalytics.png",
                "vernacular-kiosk": "/addons-icons/InnovationCenter.png",
                "enterprise-integrations": "/addons-icons/APIModule.png",
                "plant-operations": "/addons-icons/Assets.png",
            };
            const BROKEN_LEGACY_ICONS = new Set([
                "/addons-icons/TallyPrime.png",
                "/addons-icons/MultiCurrencyFinancials.png",
                "/addons-icons/Razorpay.png",
                "/addons-icons/NeuralAIOCR.png",
                "/addons-icons/ContractLifecycle.png",
                "/addons-icons/EnterpriseBusinessPlan.png",
                "/addons-icons/Performance.png",
                "/addons-icons/Payroll.png",
                "/addons-icons/Onboarding.png",
                "/addons-icons/Attendance.png",
                "/addons-icons/WhatsApp.png",
                "/addons-icons/Engagement.png",
                "/addons-icons/Benefits.png",
                "/addons-icons/Compliance.png",
                "/addons-icons/Workforce.png",
                "/addons-icons/Offboarding.png",
                "/addons-icons/Factory.png",
                "/addons-icons/Succession.png",
                "/addons-icons/Analytics.png",
                "/addons-icons/Vernacular.png",
                "/addons-icons/Integrations.png",
            ]);
            let rawIcon = marketing?.icon || undefined;
            if (rawIcon && !rawIcon.startsWith("/") && !rawIcon.startsWith("http") && !rawIcon.startsWith("data:")) {
                if (/\.(png|svg|jpg|jpeg|webp)$/i.test(rawIcon)) {
                    rawIcon = `/addons-icons/${rawIcon}`;
                }
            }
            if (!rawIcon || BROKEN_LEGACY_ICONS.has(rawIcon)) {
                rawIcon = CANONICAL_DEFAULT_ICONS[template.slug.toLowerCase()] || rawIcon;
            }
            let image = undefined;
            if (rawIcon &&
                (rawIcon.startsWith("/addons-icons/") ||
                    rawIcon.startsWith("/Payment/") ||
                    rawIcon.startsWith("/Integration/") ||
                    rawIcon.startsWith("/images/") ||
                    rawIcon.startsWith("/uploads/") ||
                    rawIcon.startsWith("http://") ||
                    rawIcon.startsWith("https://") ||
                    rawIcon.startsWith("data:"))) {
                image = rawIcon;
            }
            result.push({
                id: template.id,
                slug: template.slug,
                name: marketing?.name || template.name,
                productType: template.productType,
                entitlementKey: template.entitlementKey,
                targetEngine: template.targetEngine,
                description: marketing?.description || template.description,
                tagline: marketing?.tagline || undefined,
                longDescription: marketing?.longDescription || undefined,
                developer: marketing?.developer || undefined,
                category: resolvedCategory,
                isPublic: template.isPublic,
                status: template.status,
                version: marketing?.version || template.version,
                features: Array.isArray(marketing?.features) && marketing.features.length > 0
                    ? marketing.features
                    : template.features,
                icon: rawIcon || undefined,
                image,
                screenshots: Array.isArray(marketing?.screenshots) ? marketing.screenshots : undefined,
                prices,
                seatBands: template.hasSeatBands ? config.seatBands : undefined,
                requiredProductSlugs: template.requiredProductSlugs,
                navigationMode: template.navigationMode,
                navigationLabel: template.navigationLabel,
                navigationIcon: template.navigationIcon,
                navigationGroup: template.navigationGroup,
                navigationOrder: template.navigationOrder,
                navigationRoute: template.navigationRoute,
                targetParentId: template.targetParentId,
                navigationChildren: template.navigationChildren,
                eligibility,
                wave: template.wave,
                layer: template.productType === "BASE_PLAN"
                    ? "base_plan"
                    : (0, core_modules_1.resolveCoreModuleKey)(template.slug)
                        ? "core_module"
                        : "addon",
                parentCoreModule: template.targetEngine === "addon"
                    ? (0, core_modules_1.getAddonParentCoreModule)(template.slug)
                    : null,
            });
        }
        const summary = {
            total: result.length,
            available: result.filter((p) => !p.eligibility?.alreadyOwned).length,
            installed: result.filter((p) => p.eligibility?.alreadyOwned).length,
            planIncluded: result.filter((p) => p.eligibility?.isPlanIncluded).length,
            free: result.filter((p) => p.eligibility?.isFree).length,
            paid: result.filter((p) => !p.eligibility?.isFree).length,
        };
        return {
            currency: config.tax.currency,
            totalProducts: result.length,
            summary,
            products: result,
        };
    }
    /**
     * Ensures that all canonical add-on entries are represented in the database Addon table.
     * Auto-provisions missing canonical records without modifying existing customized records.
     */
    static async ensureCanonicalAddonsInDb() {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const existingAddons = await db.addon.findMany({ select: { slug: true } });
        const existingSlugs = new Set(existingAddons.map((a) => a.slug));
        const config = (0, commerce_pricing_config_1.getCommercePricingConfig)();
        const toCreate = exports.CANONICAL_CATALOG_REGISTRY.filter((template) => template.targetEngine === "addon" && !existingSlugs.has(template.slug));
        if (toCreate.length > 0) {
            await db.addon.createMany({
                data: toCreate.map((template) => ({
                    slug: template.slug,
                    name: template.name,
                    description: template.description,
                    category: template.category,
                    version: template.version,
                    status: "active",
                    priceMonthly: config.products[template.slug]?.monthly ?? 0,
                    features: template.features,
                })),
                skipDuplicates: true,
            });
        }
        // Synchronize category for E-Commerce add-ons in case of existing rows
        try {
            await db.addon.updateMany({
                where: {
                    slug: { in: ["shopify-sync", "woocommerce-sync", "woocommerce-hub"] },
                },
                data: {
                    category: "E-Commerce",
                    status: "active",
                },
            });
        }
        catch {
            // Non-fatal if table unmigrated
        }
    }
    /**
     * Finds a product definition by slug or ID.
     */
    static async getProductBySlug(slugOrId, options) {
        const catalog = await this.getCatalog({ tenantId: options?.tenantId });
        const match = catalog.products.find((p) => p.slug.toLowerCase() === slugOrId.toLowerCase() || p.id.toLowerCase() === slugOrId.toLowerCase());
        return match || null;
    }
}
exports.UnifiedCatalogService = UnifiedCatalogService;
/**
 * Resolves a product by slug or id against the canonical product registry.
 */
function findCanonicalProduct(slugOrId) {
    if (!slugOrId)
        return undefined;
    const target = slugOrId.trim().toLowerCase();
    return exports.CANONICAL_CATALOG_REGISTRY.find((p) => p.slug.toLowerCase() === target || p.id.toLowerCase() === target);
}
