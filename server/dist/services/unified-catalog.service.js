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
exports.UNIFIED_ENTERPRISE_SUITES = exports.UNIFIED_SUITE_DOMAINS = exports.UnifiedCatalogService = exports.CANONICAL_CATALOG_REGISTRY = void 0;
exports.getUnifiedSuiteConnectorSettingKey = getUnifiedSuiteConnectorSettingKey;
exports.getUnifiedSuiteByExactSlug = getUnifiedSuiteByExactSlug;
exports.findUnifiedSuite = findUnifiedSuite;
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
        id: "addon_outlook_mail",
        slug: "outlook-mail",
        name: "Outlook Mail",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "outlook-mail",
        targetEngine: "addon",
        description: "1-click Microsoft 365 and Outlook.com OAuth 2.0 mailbox sync inside MasterHRMS.",
        category: "Communication & Customization",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        icon: "/addons-icons/outlook.png",
        features: [
            "1-Click Microsoft OAuth 2.0 External Verification",
            "Microsoft Graph Inbox & Folder Sync",
            "AES-256-GCM Encrypted Token Storage",
        ],
    },
    {
        id: "addon_zoho_mail",
        slug: "zoho-mail",
        name: "Zoho Mail",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "zoho-mail",
        targetEngine: "addon",
        description: "1-click Zoho Workplace (.com / .in / .eu / .com.au) OAuth 2.0 mailbox sync inside MasterHRMS.",
        category: "Communication & Customization",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        icon: "/addons-icons/Zoho Mail Logo - Colored - zonalogo.com.svg",
        features: [
            "1-Click Zoho OAuth 2.0 External Verification",
            "Multi-Region Support (.com, .in, .eu, .com.au)",
            "AES-256-GCM Encrypted Token Storage",
        ],
    },
    {
        id: "addon_godaddy_mail",
        slug: "godaddy-mail",
        name: "GoDaddy Mail",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "godaddy-mail",
        targetEngine: "addon",
        description: "Connect GoDaddy Workspace Email (secureserver.net) and GoDaddy Microsoft 365 mailboxes.",
        category: "Communication & Customization",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        icon: "/addons-icons/GoDaddy.svg",
        features: [
            "GoDaddy Workspace & M365 Compatible",
            "Pre-configured SSL/TLS IMAP & SMTP",
            "Per-User Encrypted Credential Isolation",
        ],
    },
    {
        id: "addon_hostinger_mail",
        slug: "hostinger-mail",
        name: "Hostinger Mail",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "hostinger-mail",
        targetEngine: "addon",
        description: "Sync custom domain business inboxes hosted on Hostinger directly inside MasterHRMS.",
        category: "Communication & Customization",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        icon: "/addons-icons/Hostinger.svg",
        features: [
            "Pre-configured Hostinger IMAP & SMTP",
            "Encrypted App Credential Vault",
            "Multi-Tenant User Isolation",
        ],
    },
    {
        id: "addon_titan_mail",
        slug: "titan-mail",
        name: "Titan Mail",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "titan-mail",
        targetEngine: "addon",
        description: "Synchronize Titan Professional Business Email accounts inside MasterHRMS.",
        category: "Communication & Customization",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        icon: "/addons-icons/TITAN-MAIL.svg",
        features: [
            "Dedicated Titan Email Server Routing",
            "Encrypted Credential Protection",
            "Full Inbox & Sent Sync",
        ],
    },
    {
        id: "addon_yahoo_mail",
        slug: "yahoo-mail",
        name: "Yahoo Mail",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "yahoo-mail",
        targetEngine: "addon",
        description: "Connect Yahoo Personal & Business mailboxes with 1-click OAuth or App Password.",
        category: "Communication & Customization",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        icon: "/addons-icons/Yahoo Logo.svg",
        features: [
            "1-Click Yahoo OAuth Support",
            "Encrypted IMAP & SMTP Sync",
            "Multi-tenant User Isolation",
        ],
    },
    {
        id: "addon_icloud_mail",
        slug: "icloud-mail",
        name: "iCloud Mail",
        productType: "ADDON_INTEGRATION",
        entitlementKey: "icloud-mail",
        targetEngine: "addon",
        description: "Connect Apple @icloud.com and @me.com mailboxes via App-Specific Passwords.",
        category: "Communication & Customization",
        isPublic: true,
        status: "ACTIVE",
        version: "1.0.0",
        wave: "WAVE_1",
        icon: "/addons-icons/ICloud.svg",
        features: [
            "Apple App-Specific Password Support",
            "Pre-configured iCloud IMAP & STARTTLS SMTP",
            "Tenant & User Data Isolation",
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
        let tenantSuperAdminDisabledAddons = new Set();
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
                        select: { addonSlug: true, status: true, superAdminOverride: true },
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
                    if (a.superAdminOverride === "force_disabled") {
                        tenantSuperAdminDisabledAddons.add(key);
                        tenantDisabledAddons.add(key);
                    }
                    else if (a.superAdminOverride === "force_enabled" || a.status === "active" || a.status === "trial") {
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
        // Load CMS Addon marketing records to bridge persisted metadata AND platform availability status
        const addonMarketingMap = new Map();
        const platformDisabledAddonSlugs = new Set();
        try {
            const dbAddons = await db.addon.findMany({});
            for (const a of dbAddons) {
                const slugKey = a.slug.toLowerCase();
                if (String(a.status || "").toLowerCase() === "active") {
                    addonMarketingMap.set(slugKey, a);
                }
                else {
                    platformDisabledAddonSlugs.add(slugKey);
                }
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
            if (platformDisabledAddonSlugs.has(template.slug.toLowerCase())) {
                continue;
            }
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
                    if (checkSlugs.some((s) => tenantSuperAdminDisabledAddons.has(s))) {
                        isExplicitlyDisabled = true;
                        alreadyOwned = true;
                        eligible = false;
                        reason = "Disabled for this organization by Platform Super Admin";
                    }
                    else if (checkSlugs.some((s) => tenantDisabledAddons.has(s) || tenantDisabledModules.has(s))) {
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
            const isSuperAdminLocked = options?.tenantId &&
                template.targetEngine === "addon" &&
                tenantSuperAdminDisabledAddons.has(template.slug.toLowerCase());
            const isInstalled = alreadyOwned;
            const isEnabled = isInstalled && !isExplicitlyDisabled;
            const canDisable = isEnabled && !isCoreProduct;
            const canEnable = isInstalled && isExplicitlyDisabled && !isCoreProduct && !isSuperAdminLocked;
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
                "exit-intelligence": "/addons-icons/RequestManagement.png",
                "clra-management": "/addons-icons/Rotas.png",
                "succession-skills": "/addons-icons/RoadmapCentral.png",
                "earned-wage-access": "/addons-icons/PettyCash.png",
                "people-analytics-ai": "/addons-icons/SmartDashboardAnalytics.png",
                "enterprise-integrations": "/addons-icons/APIModule.png",
                "plant-operations": "/addons-icons/Assets.png",
                "email-box": "/addons-icons/Gmail.png",
                "outlook-mail": "/addons-icons/outlook.png",
                "zoho-mail": "/addons-icons/Zoho Mail Logo - Colored - zonalogo.com.svg",
                "godaddy-mail": "/addons-icons/GoDaddy.svg",
                "hostinger-mail": "/addons-icons/Hostinger.svg",
                "titan-mail": "/addons-icons/TITAN-MAIL.svg",
                "yahoo-mail": "/addons-icons/Yahoo Logo.svg",
                "icloud-mail": "/addons-icons/ICloud.svg",
                "google-calendar": "/addons-icons/GoogleCalendar.svg",
                "twilio-sms": "/addons-icons/Twilio Icon.svg",
                hubspot: "/addons-icons/hubspot.svg",
                salesforce: "/addons-icons/salesforce.svg",
                n8n: "/addons-icons/n8n.svg",
                "google-analytics": "/addons-icons/google_analytics.svg",
                onedrive: "/addons-icons/microsoft_onedrive.svg",
            };
            const BROKEN_LEGACY_ICONS = new Set([
                "/addons-icons/GoogleCalendar.png",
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
                    icon: template.icon || "/addons-icons/OutlookMail.png",
                    version: template.version,
                    status: "active",
                    priceMonthly: config.products[template.slug]?.monthly ?? 0,
                    features: template.features,
                })),
                skipDuplicates: true,
            });
        }
        // Ensure Paid Mail Add-ons previously seeded with legacy 'available' status are marked 'active' (without overriding Super Admin 'disabled'/'inactive')
        try {
            await db.addon.updateMany({
                where: {
                    slug: {
                        in: [
                            "email-box",
                            "outlook-mail",
                            "zoho-mail",
                            "godaddy-mail",
                            "hostinger-mail",
                            "titan-mail",
                            "yahoo-mail",
                            "icloud-mail",
                        ],
                    },
                    status: "available",
                },
                data: {
                    status: "active",
                    category: "Communication & Customization",
                },
            });
            await Promise.all([
                db.addon.updateMany({
                    where: { slug: "google-calendar", icon: "/addons-icons/GoogleCalendar.png" },
                    data: { icon: "/addons-icons/GoogleCalendar.svg" },
                }),
                db.addon.updateMany({
                    where: { slug: "zoho-mail", icon: "/addons-icons/OutlookMail.png" },
                    data: { icon: "/addons-icons/Zoho Mail Logo - Colored - zonalogo.com.svg" },
                }),
                db.addon.updateMany({
                    where: { slug: "godaddy-mail", icon: "/addons-icons/OutlookMail.png" },
                    data: { icon: "/addons-icons/GoDaddy.svg" },
                }),
                db.addon.updateMany({
                    where: { slug: "hostinger-mail", icon: "/addons-icons/OutlookMail.png" },
                    data: { icon: "/addons-icons/Hostinger.svg" },
                }),
                db.addon.updateMany({
                    where: {
                        slug: "outlook-mail",
                        icon: { in: ["/addons-icons/OutlookMail.png", "/addons-icons/microsoft_outlook.svg"] },
                    },
                    data: { icon: "/addons-icons/outlook.png" },
                }),
                db.addon.updateMany({
                    where: {
                        slug: "titan-mail",
                        icon: { in: ["/addons-icons/OutlookMail.png", "/addons-icons/TitanMail.svg"] },
                    },
                    data: { icon: "/addons-icons/TITAN-MAIL.svg" },
                }),
                db.addon.updateMany({
                    where: {
                        slug: "yahoo-mail",
                        icon: { in: ["/addons-icons/OutlookMail.png", "/addons-icons/YahooMail.svg"] },
                    },
                    data: { icon: "/addons-icons/Yahoo Logo.svg" },
                }),
                db.addon.updateMany({
                    where: {
                        slug: "icloud-mail",
                        icon: { in: ["/addons-icons/OutlookMail.png", "/addons-icons/iCloudMail.svg"] },
                    },
                    data: { icon: "/addons-icons/ICloud.svg" },
                }),
                db.addon.updateMany({
                    where: { slug: "email-box", icon: "/addons-icons/OutlookMail.png" },
                    data: { icon: "/addons-icons/Gmail.png" },
                }),
            ]);
        }
        catch {
            // Non-fatal if table unmigrated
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
    /**
     * Computes all 18 Unified Enterprise Platform Suites with live tenant entitlement state,
     * backward-compatible legacy slug resolution, and per-suite connector toggles.
     */
    static async getUnifiedSuitesForTenant(tenantId) {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const now = new Date();
        let tenantSub = null;
        const tenantActiveModules = new Set();
        const tenantDisabledModules = new Set();
        const tenantActiveAddons = new Set();
        const tenantDisabledAddons = new Set();
        const savedConnectorOverrides = new Map();
        if (tenantId) {
            try {
                const [sub, mods, addons, connectorSettings] = await Promise.all([
                    db.tenantSubscription?.findFirst
                        ? db.tenantSubscription.findFirst({
                            where: { tenantId, status: { in: ["active", "trial", "trialing"] } },
                            include: { plan: true },
                        })
                        : Promise.resolve(null),
                    db.tenantModule?.findMany
                        ? db.tenantModule.findMany({
                            where: { tenantId },
                            select: { moduleKey: true, isEnabled: true },
                        })
                        : Promise.resolve([]),
                    db.tenantAddon?.findMany
                        ? db.tenantAddon.findMany({
                            where: { tenantId },
                            select: { addonSlug: true, status: true, trialEndsAt: true, renewsAt: true },
                        })
                        : Promise.resolve([]),
                    db.setting?.findMany
                        ? db.setting
                            .findMany({
                            where: {
                                scope: "TENANT",
                                scopeId: tenantId,
                                group: "suite_connectors",
                            },
                            select: { key: true, valueJson: true },
                        })
                            .catch(() => [])
                        : Promise.resolve([]),
                ]);
                tenantSub = sub;
                (mods || []).forEach((m) => {
                    const key = String(m.moduleKey || "").trim().toLowerCase();
                    if (!key)
                        return;
                    if (m.isEnabled) {
                        tenantActiveModules.add(key);
                    }
                    else {
                        tenantDisabledModules.add(key);
                    }
                });
                (addons || []).forEach((a) => {
                    const key = String(a.addonSlug || "").trim().toLowerCase();
                    if (!key)
                        return;
                    const isTrialExpired = a.status === "trial" && a.trialEndsAt && now > new Date(a.trialEndsAt);
                    if (!isTrialExpired && (a.status === "active" || a.status === "trial")) {
                        tenantActiveAddons.add(key);
                    }
                    else if (a.status === "disabled") {
                        tenantDisabledAddons.add(key);
                    }
                });
                (connectorSettings || []).forEach((row) => {
                    if (row?.key && row.valueJson && typeof row.valueJson === "object" && !Array.isArray(row.valueJson)) {
                        const cleaned = {};
                        for (const [k, v] of Object.entries(row.valueJson)) {
                            if (typeof v === "boolean") {
                                cleaned[k] = v;
                            }
                        }
                        savedConnectorOverrides.set(String(row.key), cleaned);
                    }
                });
            }
            catch {
                // Non-fatal fallback: return canonical suite definitions with safe defaults
            }
        }
        const planName = String(tenantSub?.plan?.name || "").toLowerCase();
        const planSlug = String(tenantSub?.plan?.slug || "").toLowerCase();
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
        const rawIncluded = Array.isArray(tenantSub?.plan?.includedAddonIds)
            ? tenantSub.plan.includedAddonIds
            : [];
        const includedAddonIds = new Set(rawIncluded.map((s) => String(s).trim().toLowerCase()));
        const SOVEREIGN_GROWTH_INCLUDED = new Set([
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
            "learning-lms",
            "procurement",
            "contracts",
            "budget-planner",
        ]);
        const FREE_SYSTEM_SLUGS = new Set([
            "two-factor-auth",
            "backup-restore",
            "internal-reminders",
            "public-api",
            "outbound-webhooks",
            "notice-board",
        ]);
        const suites = exports.UNIFIED_ENTERPRISE_SUITES.map((suite) => {
            const candidateSlugs = Array.from(new Set([suite.slug.toLowerCase(), ...suite.consolidatedSlugs.map((s) => s.toLowerCase())]));
            const matchedActiveSlugs = candidateSlugs.filter((s) => tenantActiveAddons.has(s) || tenantActiveModules.has(s));
            const matchedDisabledSlugs = candidateSlugs.filter((s) => !matchedActiveSlugs.includes(s) &&
                (tenantDisabledAddons.has(s) || tenantDisabledModules.has(s)));
            const isCoreIncluded = Boolean(suite.isCoreIncluded);
            const isEnabled = isCoreIncluded || matchedActiveSlugs.length > 0;
            const isDisabled = !isEnabled && matchedDisabledSlugs.length > 0;
            const isInstalled = isEnabled || isDisabled;
            const isPlanIncluded = isCoreIncluded ||
                candidateSlugs.some((s) => includedAddonIds.has(s)) ||
                (isSovereignOrGrowth && candidateSlugs.some((s) => SOVEREIGN_GROWTH_INCLUDED.has(s)));
            const isFree = isCoreIncluded || candidateSlugs.some((s) => FREE_SYSTEM_SLUGS.has(s));
            const settingKey = getUnifiedSuiteConnectorSettingKey(suite.slug);
            const overrides = savedConnectorOverrides.get(settingKey) || {};
            const connectors = suite.connectors.map((connector) => {
                let enabled = connector.defaultEnabled;
                const legacy = connector.legacySlug?.toLowerCase();
                if (typeof overrides[connector.key] === "boolean") {
                    enabled = overrides[connector.key];
                }
                else if (legacy && (tenantActiveAddons.has(legacy) || tenantActiveModules.has(legacy))) {
                    enabled = true;
                }
                else if (legacy && (tenantDisabledAddons.has(legacy) || tenantDisabledModules.has(legacy))) {
                    enabled = false;
                }
                return {
                    ...connector,
                    readiness: connector.readiness || suite.readiness,
                    enabled,
                };
            });
            const activeConnectorsCount = connectors.filter((c) => c.enabled).length;
            const lifecycleStatus = isEnabled
                ? "enabled"
                : isDisabled
                    ? "disabled"
                    : suite.readiness === "planned"
                        ? "planned"
                        : "available";
            const allowedAction = suite.readiness === "planned" && !isEnabled
                ? "planned"
                : isDisabled
                    ? "enable"
                    : isEnabled
                        ? "open"
                        : isPlanIncluded || isFree
                            ? "install"
                            : "purchase";
            return {
                ...suite,
                isCoreIncluded,
                isInstalled,
                isEnabled,
                isDisabled,
                isPlanIncluded,
                isFree,
                canDisable: isEnabled && !isCoreIncluded,
                canConfigureConnectors: isEnabled,
                lifecycleStatus,
                allowedAction,
                matchedActiveSlugs,
                connectors,
                activeConnectorsCount,
                totalConnectorsCount: connectors.length,
            };
        });
        const summary = {
            totalSuites: suites.length,
            activeSuites: suites.filter((s) => s.isEnabled).length,
            disabledSuites: suites.filter((s) => s.isDisabled).length,
            availableSuites: suites.filter((s) => !s.isInstalled && s.readiness === "live").length,
            liveSuites: suites.filter((s) => s.readiness === "live").length,
            plannedSuites: suites.filter((s) => s.readiness === "planned").length,
            totalConsolidatedCapabilities: suites.reduce((acc, s) => acc + s.consolidatedWorkdoCount, 0),
            totalConnectors: suites.reduce((acc, s) => acc + s.totalConnectorsCount, 0),
            activeConnectors: suites
                .filter((s) => s.isEnabled)
                .reduce((acc, s) => acc + s.activeConnectorsCount, 0),
        };
        return {
            tenantId,
            domains: exports.UNIFIED_SUITE_DOMAINS,
            summary,
            suites,
        };
    }
    /**
     * Resolves a single Unified Enterprise Suite with live tenant entitlement state.
     */
    static async getUnifiedSuiteForTenant(tenantId, suiteSlugOrId) {
        const matched = findUnifiedSuite(suiteSlugOrId);
        if (!matched)
            return null;
        const response = await this.getUnifiedSuitesForTenant(tenantId);
        return response.suites.find((s) => s.suiteId === matched.suiteId) || null;
    }
}
exports.UnifiedCatalogService = UnifiedCatalogService;
exports.UNIFIED_SUITE_DOMAINS = [
    "Platform & AI",
    "People & HR",
    "Finance & Payments",
    "Operations & Projects",
    "Comms & Security",
    "Industry Verticals",
];
exports.UNIFIED_ENTERPRISE_SUITES = [
    {
        suiteId: "suite_01_platform_foundation",
        slug: "platform-foundation-hub",
        name: "Platform Foundation & Marketplace Hub",
        domain: "Platform & AI",
        phase: 1,
        readiness: "live",
        tagline: "Core multi-tenant shell, managed async scheduler, and AES-256-GCM credential vault.",
        description: "Authoritative multi-tenant foundation unifying the Enterprise Catalog, server-enforced entitlements, dynamic role-based navigation shell, DB-backed async job scheduler, SSRF egress guard, and encrypted credential vault.",
        icon: "ph-squares-four",
        isCoreIncluded: true,
        installableSlug: "core_platform",
        primaryRoute: "/cronjob",
        consolidatedWorkdoCount: 5,
        consolidatedSlugs: [
            "platform-foundation-hub",
            "core_platform",
            "core-platform",
            "hrm",
            "hrms",
            "managed-scheduler",
            "credential-vault",
            "marketplace",
            "starter",
            "growth",
            "sovereign",
            "custom-flex",
        ],
        connectors: [
            {
                key: "unified-catalog",
                name: "Unified Enterprise Catalog",
                description: "Consolidated 18-suite marketplace and backward-compatible alias entitlement resolver.",
                category: "Platform",
                icon: "ph-storefront",
                defaultEnabled: true,
                readiness: "live",
            },
            {
                key: "managed-scheduler",
                name: "Managed Async Job Scheduler",
                description: "DB-backed recurring job runner with retry policies, dead-letter tracking, and /cronjob telemetry.",
                category: "Automation",
                icon: "ph-clock-clockwise",
                defaultEnabled: true,
                readiness: "live",
            },
            {
                key: "encrypted-credential-vault",
                name: "AES-256-GCM Credential Vault",
                description: "Tenant-scoped encryption at rest with masked reads and zero plaintext credential exports.",
                category: "Security",
                icon: "ph-vault",
                defaultEnabled: true,
                readiness: "live",
            },
            {
                key: "ssrf-egress-guard",
                name: "SSRF Outbound Egress Guard",
                description: "DNS-resolved outbound IP filtering blocking RFC-1918, loopback, and cloud metadata endpoints.",
                category: "Security",
                icon: "ph-shield-warning",
                defaultEnabled: true,
                readiness: "live",
            },
            {
                key: "dynamic-rbac-shell",
                name: "Dynamic Role-Based Workspace Shell",
                description: "Fail-closed navigation and route guards driven strictly by server entitlements and RBAC policies.",
                category: "Platform",
                icon: "ph-sidebar",
                defaultEnabled: true,
                readiness: "live",
            },
        ],
    },
    {
        suiteId: "suite_02_ai_studio",
        slug: "unified-ai-studio",
        name: "Unified Tenant AI Studio",
        domain: "Platform & AI",
        phase: 1,
        readiness: "live",
        tagline: "Executive Advisor, Universal Assistant, Document Writer, OCR, and Image generation behind one PII-safe gateway.",
        description: "Consolidates AI Business Advisor, Universal AI Assistant, AI Document Writer, Neural OCR, and AI Image generation under a single tenant-governed AI Gateway with encrypted BYOK credentials, PII redaction, and token budgets.",
        icon: "ph-sparkle",
        installableSlug: "ai-business-advisor",
        primaryRoute: "/ai-business-advisor",
        consolidatedWorkdoCount: 4,
        consolidatedSlugs: [
            "unified-ai-studio",
            "ai-studio",
            "ai-business-advisor",
            "business-advisor",
            "ai-advisor",
            "ai-assistant",
            "ai-bot",
            "ai-document",
            "ai-docs",
            "ai-template",
            "ai-image",
            "ai-ocr",
            "ocr",
            "ai-invoice-ocr",
            "ai-configuration",
            "people-analytics-ai",
            "people-analytics",
            "hr-copilot",
        ],
        connectors: [
            {
                key: "ai-business-advisor",
                name: "AI Business Advisor",
                description: "Automated executive health scoring across Accounting, HRM, CRM, Projects, POS, and Inventory.",
                category: "Intelligence",
                icon: "ph-brain",
                defaultEnabled: true,
                legacySlug: "ai-business-advisor",
                readiness: "live",
            },
            {
                key: "ai-assistant",
                name: "Universal AI Assistant",
                description: "Conversational copilot for HR policies, employee self-service, and workspace queries.",
                category: "Copilot",
                icon: "ph-robot",
                defaultEnabled: true,
                legacySlug: "ai-assistant",
                readiness: "live",
            },
            {
                key: "ai-document",
                name: "AI Document & Policy Studio",
                description: "Generative contract drafting, HR policy authoring, and merge-tag templates.",
                category: "Content",
                icon: "ph-file-text",
                defaultEnabled: true,
                legacySlug: "ai-document",
                readiness: "live",
            },
            {
                key: "ai-ocr",
                name: "Neural Invoice & Receipt OCR",
                description: "Automated optical character recognition for vendor invoices, receipts, and GSTIN extraction.",
                category: "Extraction",
                icon: "ph-scan",
                defaultEnabled: true,
                legacySlug: "ai-ocr",
                readiness: "live",
            },
            {
                key: "ai-image",
                name: "AI Visual & Banner Studio",
                description: "On-demand corporate visuals, campaign artwork, and employer branding image generation.",
                category: "Creative",
                icon: "ph-image",
                defaultEnabled: false,
                legacySlug: "ai-image",
                readiness: "live",
            },
            {
                key: "pii-redaction-guard",
                name: "PII Redaction & Token Quota Guard",
                description: "Automatic masking of Aadhaar, PAN, SSN, emails, and phone numbers prior to outbound LLM calls.",
                category: "Governance",
                icon: "ph-shield-check",
                defaultEnabled: true,
                readiness: "live",
            },
        ],
    },
    {
        suiteId: "suite_03_talent_acquisition",
        slug: "talent-acquisition-suite",
        name: "Talent Acquisition & Onboarding Suite",
        domain: "People & HR",
        phase: 2,
        readiness: "live",
        tagline: "End-to-end ATS, Career Portal, Resume Builder, Pre-boarding KYC/BGV, and Headcount Planning.",
        description: "Unifies Recruitment ATS, Career Job Search, Resume Builder, Pre-boarding KYC/BGV verification, and Workforce Headcount Planning directly on Master HRMS Employee records.",
        icon: "ph-user-plus",
        installableSlug: "recruitment-ats",
        primaryRoute: "/recruitment",
        consolidatedWorkdoCount: 3,
        consolidatedSlugs: [
            "talent-acquisition-suite",
            "recruitment-ats",
            "recruitment",
            "ats",
            "job-search",
            "resume-builder",
            "preboarding-bgv",
            "preboarding",
            "candidate-kyc",
            "bgv",
            "exit-intelligence",
            "exit-2",
            "alumni",
        ],
        connectors: [
            {
                key: "recruitment-ats",
                name: "Recruitment ATS & Career Portal",
                description: "Kanban hiring pipeline, interview scorecards, offer management, and public career board.",
                category: "Hiring",
                icon: "ph-users-three",
                defaultEnabled: true,
                legacySlug: "recruitment-ats",
                readiness: "live",
            },
            {
                key: "job-search",
                name: "Internal Mobility & Job Search",
                description: "Internal employee job postings, referral tracking, and candidate application status portal.",
                category: "Hiring",
                icon: "ph-magnifying-glass",
                defaultEnabled: true,
                legacySlug: "job-search",
                readiness: "live",
            },
            {
                key: "resume-builder",
                name: "Resume Parser & Profile Builder",
                description: "Structured CV ingestion, skill extraction, and standardized candidate summary sheets.",
                category: "Hiring",
                icon: "ph-read-cv-logo",
                defaultEnabled: false,
                legacySlug: "resume-builder",
                readiness: "planned",
            },
            {
                key: "preboarding-bgv",
                name: "Pre-boarding, India KYC & BGV",
                description: "Offer-to-day-1 checklists, Aadhaar/PAN verification, and background check orchestration.",
                category: "Onboarding",
                icon: "ph-identification-card",
                defaultEnabled: true,
                legacySlug: "preboarding-bgv",
                readiness: "live",
            },
        ],
    },
    {
        suiteId: "suite_04_performance_okr",
        slug: "performance-okr-suite",
        name: "Performance, OKR & Gamification Suite",
        domain: "People & HR",
        phase: 2,
        readiness: "live",
        tagline: "Strategic OKRs, 360-degree appraisals, 9-box talent grids, XP gamification, and succession.",
        description: "Consolidates Performance Reviews, Gamified Performance Indicators, OKR Cycles, Engagement Pulse/Kudos, and Succession Skills Matrix into a single talent optimization hub.",
        icon: "ph-target",
        installableSlug: "okr-performance",
        primaryRoute: "/okr",
        consolidatedWorkdoCount: 3,
        consolidatedSlugs: [
            "performance-okr-suite",
            "okr-performance",
            "okr",
            "performance_okr",
            "performance",
            "performance-indicator",
            "appraisal-cycles",
            "appraisals",
            "performance-appraisals",
            "360-appraisals",
            "engagement-suite",
            "engagement",
            "enps",
            "peer-kudos",
            "succession-skills",
            "succession",
            "skills-matrix",
        ],
        connectors: [
            {
                key: "okr-performance",
                name: "Strategic OKRs & Key Results",
                description: "Quarterly and annual objective alignment with weighted key result attainment tracking.",
                category: "Goals",
                icon: "ph-target",
                defaultEnabled: true,
                legacySlug: "okr-performance",
                readiness: "live",
            },
            {
                key: "appraisal-cycles",
                name: "360 Appraisal Cycles & 9-Box Grid",
                description: "Self, peer, and manager evaluations with bell-curve calibration and promotion readiness.",
                category: "Reviews",
                icon: "ph-medal",
                defaultEnabled: true,
                legacySlug: "appraisal-cycles",
                readiness: "live",
            },
            {
                key: "performance-gamification",
                name: "Performance Indicators, XP & Points",
                description: "Gamified KPI leaderboards, milestone XP awards, and behavioral indicator scorecards.",
                category: "Gamification",
                icon: "ph-trophy",
                defaultEnabled: false,
                legacySlug: "performance-indicator",
                readiness: "planned",
            },
            {
                key: "engagement-kudos",
                name: "Employee Engagement, eNPS & Kudos",
                description: "Pulse surveys, peer recognition badges, and internal appreciation feeds.",
                category: "Culture",
                icon: "ph-heart-half",
                defaultEnabled: false,
                legacySlug: "engagement-suite",
                readiness: "live",
            },
            {
                key: "succession-skills",
                name: "Succession Planning & Skills Matrix",
                description: "Critical role bench-strength mapping, competency gaps, and career path progression.",
                category: "Talent",
                icon: "ph-crown",
                defaultEnabled: false,
                legacySlug: "succession-skills",
                readiness: "live",
            },
        ],
    },
    {
        suiteId: "suite_05_workforce_time",
        slug: "workforce-time-biometric-suite",
        name: "Workforce Time, Biometric & Rotas Suite",
        domain: "People & HR",
        phase: 2,
        readiness: "live",
        tagline: "Biometric ADMS/ZKTeco sync, smart selfie kiosks, shift rotas, timesheets, and workload balancing.",
        description: "Unifies Biometric Attendance terminals, Smart Selfie/Field Attendance, Multi-Shift Rotas, Time Tracker, Timesheets, Team Workload heatmaps, and Plant/CLRA workforce controls.",
        icon: "ph-fingerprint",
        installableSlug: "biometric-sync",
        primaryRoute: "/biometric-sync",
        consolidatedWorkdoCount: 5,
        consolidatedSlugs: [
            "workforce-time-biometric-suite",
            "biometric-sync",
            "biometric",
            "biometrics",
            "biometric-attendance",
            "rotas",
            "time-tracker",
            "timesheet",
            "timesheets",
            "team-workload",
            "workload",
            "smart-attendance",
            "selfie-attendance",
            "kiosk-attendance",
            "field-attendance",
            "clra-management",
            "clra",
            "plant-operations",
            "plant-ops",
        ],
        connectors: [
            {
                key: "biometric-sync",
                name: "Biometric Hardware & ADMS Sync",
                description: "Push-protocol and ZKTeco/eSSL terminal bridge with automated attendance punch reconciliation.",
                category: "Hardware",
                icon: "ph-fingerprint",
                defaultEnabled: true,
                legacySlug: "biometric-sync",
                readiness: "live",
            },
            {
                key: "smart-attendance",
                name: "Smart Selfie, Face Match & Kiosk",
                description: "Geo-fenced mobile check-ins, shared tablet kiosks, and field-force visit validation.",
                category: "Attendance",
                icon: "ph-scan-smiley",
                defaultEnabled: true,
                legacySlug: "smart-attendance",
                readiness: "live",
            },
            {
                key: "rotas-scheduling",
                name: "Multi-Shift Rotas & Swap Requests",
                description: "Visual shift roster builder, open-shift bidding, overtime rules, and fatigue checks.",
                category: "Scheduling",
                icon: "ph-calendar-check",
                defaultEnabled: true,
                legacySlug: "rotas",
                readiness: "live",
            },
            {
                key: "time-tracker",
                name: "Time Tracker & Billable Timesheets",
                description: "Project task timers, weekly timesheet approvals, and billable hour exports.",
                category: "Time",
                icon: "ph-timer",
                defaultEnabled: true,
                legacySlug: "time-tracker",
                readiness: "live",
            },
            {
                key: "team-workload",
                name: "Team Workload & Capacity Balancer",
                description: "Real-time utilization heatmaps, overload warnings, and cross-project capacity planning.",
                category: "Capacity",
                icon: "ph-users-three",
                defaultEnabled: false,
                legacySlug: "team-workload",
                readiness: "live",
            },
        ],
    },
    {
        suiteId: "suite_06_corporate_lms",
        slug: "corporate-learning-lms-suite",
        name: "Corporate Learning & LMS Suite",
        domain: "People & HR",
        phase: 2,
        readiness: "live",
        tagline: "Training programs, self-paced LMS courses, compliance exams, and digital certificates.",
        description: "Consolidates Employee Training, Corporate LMS course authoring, proctored Exams, and verifiable Digital Certificates into a unified workforce upskilling suite.",
        icon: "ph-graduation-cap",
        installableSlug: "learning-lms",
        primaryRoute: "/training",
        consolidatedWorkdoCount: 4,
        consolidatedSlugs: [
            "corporate-learning-lms-suite",
            "learning-lms",
            "lms",
            "training",
            "certifications",
            "employee-training",
            "exam",
            "digital-certificate",
        ],
        connectors: [
            {
                key: "training-programs",
                name: "Instructor-Led Training Programs",
                description: "Session scheduling, trainer management, attendance rosters, and mandatory compliance assignments.",
                category: "Training",
                icon: "ph-chalkboard-teacher",
                defaultEnabled: true,
                legacySlug: "training",
                readiness: "live",
            },
            {
                key: "learning-lms",
                name: "Self-Paced LMS Course Builder",
                description: "Modular video/document curricula, SCORM-style lessons, and employee progress dashboards.",
                category: "LMS",
                icon: "ph-graduation-cap",
                defaultEnabled: true,
                legacySlug: "learning-lms",
                readiness: "live",
            },
            {
                key: "assessments-exam",
                name: "Quizzes & Compliance Exams",
                description: "Timed assessments, question banks, pass thresholds, and automated retake policies.",
                category: "Assessment",
                icon: "ph-exam",
                defaultEnabled: false,
                legacySlug: "exam",
                readiness: "planned",
            },
            {
                key: "digital-certificates",
                name: "Verifiable Digital Certificates",
                description: "Branded completion certificates with QR verification and expiry renewal reminders.",
                category: "Credentials",
                icon: "ph-certificate",
                defaultEnabled: true,
                legacySlug: "digital-certificate",
                readiness: "live",
            },
        ],
    },
    {
        suiteId: "suite_07_strategy_studio",
        slug: "executive-strategy-studio",
        name: "Executive Strategy Studio",
        domain: "People & HR",
        phase: 2,
        readiness: "live",
        tagline: "All 9 strategic planning frameworks (SWOT, PESTEL, Porter's, McKinsey 7-S, BMC, Charters) unified.",
        description: "Replaces 9 fragmented planning SKUs with a single Executive Strategy Studio combining Strategic Planning Charters, SWOT, PESTEL, PEST, Porter's Five Forces, McKinsey 7-S, Business Model Canvas, Business Plan, and Marketing Plan.",
        icon: "ph-compass",
        installableSlug: "swot",
        primaryRoute: "/strategy-studio",
        consolidatedWorkdoCount: 9,
        consolidatedSlugs: [
            "executive-strategy-studio",
            "strategy-studio",
            "strategy",
            "planning",
            "strategic-planning",
            "strategy-planning",
            "charters",
            "business-plan",
            "marketing-plan",
            "business-model",
            "swot",
            "mckinsey-7s",
            "pestel",
            "pest",
            "porters-five-forces",
        ],
        connectors: [
            {
                key: "planning-charters",
                name: "Strategic Challenges & Charters",
                description: "Multi-view initiative charters (List, Grid, Kanban, Tree) with stakeholder KPI scoring.",
                category: "Execution",
                icon: "ph-scroll",
                defaultEnabled: true,
                legacySlug: "planning",
                readiness: "live",
            },
            {
                key: "swot-matrix",
                name: "SWOT Strategic Canvas",
                description: "4-quadrant Strengths, Weaknesses, Opportunities, and Threats prioritization studio.",
                category: "Framework",
                icon: "ph-squares-four",
                defaultEnabled: true,
                legacySlug: "swot",
                readiness: "live",
            },
            {
                key: "pestel-pest",
                name: "PESTEL & PEST Macro Analysis",
                description: "Macro-environmental risk heatmaps spanning Political, Economic, Social, Tech, Eco, and Legal.",
                category: "Framework",
                icon: "ph-globe-hemisphere-west",
                defaultEnabled: true,
                legacySlug: "pestel",
                readiness: "live",
            },
            {
                key: "porters-five-forces",
                name: "Porter's Five Forces",
                description: "Competitive rivalry, supplier/buyer leverage, substitute threat, and barrier scoring.",
                category: "Framework",
                icon: "ph-pentagon",
                defaultEnabled: false,
                legacySlug: "porters-five-forces",
                readiness: "live",
            },
            {
                key: "mckinsey-7s",
                name: "McKinsey 7-S Alignment",
                description: "Organizational cohesion evaluation across Strategy, Structure, Systems, Shared Values, Style, Staff, and Skills.",
                category: "Framework",
                icon: "ph-intersect",
                defaultEnabled: false,
                legacySlug: "mckinsey-7s",
                readiness: "live",
            },
            {
                key: "business-model-canvas",
                name: "Business Model Canvas & Plans",
                description: "9-block Business Model Canvas, multi-chapter Business Plan, and Marketing Plan roadmaps.",
                category: "Modeling",
                icon: "ph-presentation-chart",
                defaultEnabled: true,
                legacySlug: "business-model",
                readiness: "live",
            },
        ],
    },
    {
        suiteId: "suite_08_accounting_tax",
        slug: "double-entry-accounting-suite",
        name: "Double Entry Accounting & Tax Suite",
        domain: "Finance & Payments",
        phase: 3,
        readiness: "live",
        tagline: "General Ledger, Budgets, Assets, ZATCA/EU E-Invoicing, Tally/QuickBooks/Xero, and Smart BI.",
        description: "Unifies Double Entry Accounting, Budget Planner, Financial Goals, Petty Cash, Enterprise Assets, regional E-Invoicing (ZATCA Phase 2, EU Peppol), Open Banking/Ledger Bridges (Plaid, TallyPrime, QuickBooks, Xero, Sage), and Executive Smart Reports & Dashboards.",
        icon: "ph-bank",
        installableSlug: "budget-planner",
        primaryRoute: "/accounting",
        consolidatedWorkdoCount: 14,
        consolidatedSlugs: [
            "double-entry-accounting-suite",
            "finance",
            "product_finance",
            "accounting",
            "product_accounting",
            "double-entry",
            "budget-planner",
            "budgeting",
            "financial-goal",
            "financial-targets",
            "petty-cash",
            "asset-management",
            "assets",
            "asset_management",
            "asset-borrow-rent",
            "zatca",
            "zatca-einvoice",
            "einvoice-eu",
            "peppol",
            "plaid",
            "open-banking",
            "quickbooks",
            "quickbooks-online",
            "xero",
            "xero-sync",
            "sage",
            "tally-importer",
            "tally",
            "tally-prime",
            "multi-currency",
            "forex",
            "smart-reports",
            "smart-dashboard",
            "compensation-planning",
            "benefits-admin",
            "posh-compliance",
            "earned-wage-access",
        ],
        connectors: [
            {
                key: "double-entry-ledger",
                name: "Double Entry Ledger & Financial Statements",
                description: "Chart of Accounts, Journal Entries, Trial Balance, P&L, Balance Sheet, and Petty Cash.",
                category: "Accounting",
                icon: "ph-books",
                defaultEnabled: true,
                legacySlug: "finance",
                readiness: "live",
            },
            {
                key: "budget-planner",
                name: "Budget Planner & Financial Goals",
                description: "Departmental budget envelopes, variance alerts, and multi-currency forex revaluation.",
                category: "FP&A",
                icon: "ph-piggy-bank",
                defaultEnabled: true,
                legacySlug: "budget-planner",
                readiness: "live",
            },
            {
                key: "asset-management",
                name: "Enterprise Asset Management & Custody",
                description: "Hardware/equipment lifecycle, custody sign-off, borrow/rent schedules, and depreciation.",
                category: "Assets",
                icon: "ph-cube",
                defaultEnabled: true,
                legacySlug: "asset-management",
                readiness: "live",
            },
            {
                key: "zatca-einvoice",
                name: "ZATCA Phase-2 E-Invoicing (KSA)",
                description: "FATOORA UBL XML generation, cryptographic stamps, QR codes, and clearance APIs.",
                category: "Tax",
                icon: "ph-seal-check",
                defaultEnabled: false,
                legacySlug: "zatca",
                readiness: "live",
            },
            {
                key: "einvoice-eu-peppol",
                name: "EU Peppol BIS 3.0 E-Invoicing",
                description: "Cross-border EU VAT e-invoicing compliant with Peppol Access Point XML standards.",
                category: "Tax",
                icon: "ph-globe",
                defaultEnabled: false,
                legacySlug: "einvoice-eu",
                readiness: "live",
            },
            {
                key: "tally-prime-bridge",
                name: "TallyPrime XML Data Bridge",
                description: "Two-way XML voucher, ledger master, and payroll journal synchronization with TallyPrime.",
                category: "Bridge",
                icon: "ph-arrows-left-right",
                defaultEnabled: true,
                legacySlug: "tally-importer",
                readiness: "live",
            },
            {
                key: "quickbooks-xero-sage",
                name: "QuickBooks, Xero & Sage Sync",
                description: "Bi-directional invoice, bill, and general ledger mirroring for global accounting ERPs.",
                category: "Bridge",
                icon: "ph-cloud-arrow-up",
                defaultEnabled: false,
                legacySlug: "quickbooks",
                readiness: "live",
            },
            {
                key: "plaid-open-banking",
                name: "Plaid Open Banking Bank Feeds",
                description: "OAuth corporate bank feeds and automated ledger statement reconciliation.",
                category: "Banking",
                icon: "ph-bank",
                defaultEnabled: false,
                legacySlug: "plaid",
                readiness: "live",
            },
            {
                key: "smart-reports-bi",
                name: "Smart Reports & Executive BI Dashboards",
                description: "Customizable multi-dimensional BI dashboards and scheduled executive PDF reports.",
                category: "Analytics",
                icon: "ph-chart-pie",
                defaultEnabled: true,
                legacySlug: "smart-reports",
                readiness: "live",
            },
        ],
    },
    {
        suiteId: "suite_09_commercial_commerce",
        slug: "commercial-sales-commerce-suite",
        name: "Commercial Sales, Contracts & Commerce Suite",
        domain: "Finance & Payments",
        phase: 3,
        readiness: "live",
        tagline: "CRM Pipelines, Contracts, Quotations, Procurement, POS Inventory, WooCommerce, and Shopify.",
        description: "Unifies Sales CRM, Commissions, Quotations, Contracts & Retainers, Recurring Invoices, Procurement & Inventory, POS, WooCommerce/Shopify Sync, vCard, Mailchimp, and Lead Connectors.",
        icon: "ph-shopping-bag",
        installableSlug: "woocommerce-sync",
        primaryRoute: "/crm",
        consolidatedWorkdoCount: 20,
        consolidatedSlugs: [
            "commercial-sales-commerce-suite",
            "crm",
            "product_crm",
            "sales",
            "sales-crm",
            "sales-agent",
            "commission",
            "quotation",
            "contracts",
            "contract-management",
            "contract-template",
            "retainer",
            "recurring-invoice",
            "pos",
            "product_pos",
            "commerce",
            "inventory",
            "procurement",
            "purchase-orders",
            "purchases",
            "ecommerce",
            "e-commerce",
            "woocommerce",
            "woocommerce-sync",
            "woocommerce-hub",
            "shopify",
            "shopify-sync",
            "vcard",
            "facilities",
            "restaurant-menu",
            "newsletter",
            "feedback",
            "mailchimp",
            "google-leads",
            "salesforce",
        ],
        connectors: [
            {
                key: "sales-crm-pipeline",
                name: "Sales CRM, Deals & Commissions",
                description: "Visual Kanban deal pipelines, quotations, sales agent territories, and commission payouts.",
                category: "CRM",
                icon: "ph-funnel",
                defaultEnabled: true,
                legacySlug: "crm",
                readiness: "live",
            },
            {
                key: "contracts-lifecycle",
                name: "Contracts, Templates & Retainers",
                description: "Contract authoring, digital signatory workflows, renewal alerts, and recurring retainers.",
                category: "Legal",
                icon: "ph-file-lock",
                defaultEnabled: true,
                legacySlug: "contracts",
                readiness: "live",
            },
            {
                key: "procurement-inventory",
                name: "Procurement POs, GRN & Inventory",
                description: "Vendor RFQs, purchase orders, 3-way matching, warehouse transfers, and retail POS.",
                category: "Supply Chain",
                icon: "ph-shopping-cart",
                defaultEnabled: true,
                legacySlug: "procurement",
                readiness: "live",
            },
            {
                key: "woocommerce-sync",
                name: "WooCommerce Storefront Connector",
                description: "HMAC-verified webhook ingestion for products, inventory levels, customers, and orders.",
                category: "E-Commerce",
                icon: "ph-storefront",
                defaultEnabled: true,
                legacySlug: "woocommerce-sync",
                readiness: "live",
            },
            {
                key: "shopify-sync",
                name: "Shopify Cloud Sync",
                description: "Real-time bidirectional Shopify catalog, fulfillment, and POS inventory reconciliation.",
                category: "E-Commerce",
                icon: "ph-bag",
                defaultEnabled: false,
                legacySlug: "shopify-sync",
                readiness: "live",
            },
            {
                key: "mailchimp-leads",
                name: "Mailchimp, Newsletters & Lead Capture",
                description: "Campaign audience sync, Google Leads discovery, customer feedback, and Salesforce sync.",
                category: "Growth",
                icon: "ph-megaphone",
                defaultEnabled: false,
                legacySlug: "mailchimp",
                readiness: "planned",
            },
        ],
    },
    {
        suiteId: "suite_10_payment_orchestrator",
        slug: "unified-payment-orchestrator",
        name: "Unified Payment & Disbursement Orchestrator",
        domain: "Finance & Payments",
        phase: 3,
        readiness: "live",
        tagline: "All 60 regional payment gateways & payroll disbursement rails behind one PCI-safe adapter registry.",
        description: "Consolidates 60 global and regional WorkDo payment gateway SKUs (India, MENA/GCC, Africa, SEA, Europe/NA, LATAM, Crypto) plus Payroll Bank H2H Disbursement into one HMAC-verified, SSRF-safe payment orchestration suite.",
        icon: "ph-credit-card",
        installableSlug: "razorpay-gateway",
        primaryRoute: "/razorpay-gateway",
        consolidatedWorkdoCount: 60,
        consolidatedSlugs: [
            "unified-payment-orchestrator",
            "payment-orchestrator",
            "razorpay-gateway",
            "razorpay",
            "razorpay_gateway",
            "stripe",
            "paypal",
            "paystack",
            "flutterwave",
            "mollie",
            "mercadopago",
            "tap-payments",
            "myfatoorah",
            "paytabs",
            "hyperpay",
            "cashfree",
            "phonepe",
            "paytm",
            "ccavenue",
            "easebuzz",
            "instamojo",
            "xendit",
            "midtrans",
            "toyyibpay",
            "senangpay",
            "momo",
            "mpesa",
            "btcpay",
            "coinpayments",
            "powertranz",
            "uddoktapay",
            "bank-h2h",
            "enterprise-integrations",
        ],
        connectors: [
            {
                key: "razorpay",
                name: "Razorpay (India UPI, Cards & Auto-Debit)",
                description: "Native Razorpay checkout, HMAC-SHA256 webhook verification, and automated invoice settlement.",
                category: "India",
                icon: "ph-credit-card",
                defaultEnabled: true,
                legacySlug: "razorpay-gateway",
                readiness: "live",
            },
            {
                key: "stripe",
                name: "Stripe Global Checkout & Billing",
                description: "Multi-currency global cards, SEPA/ACH, payment intents, and subscription webhooks.",
                category: "Global",
                icon: "ph-globe-simple",
                defaultEnabled: true,
                legacySlug: "stripe",
                readiness: "live",
            },
            {
                key: "paypal",
                name: "PayPal Commerce & Payouts",
                description: "Server-verified PayPal order capture, multi-currency checkout, and vendor payouts.",
                category: "Global",
                icon: "ph-wallet",
                defaultEnabled: false,
                legacySlug: "paypal",
                readiness: "live",
            },
            {
                key: "india-domestic-rails",
                name: "India Domestic Gateways",
                description: "Adapter pack for Cashfree, PhonePe, Paytm, CCAvenue, Easebuzz, and Instamojo.",
                category: "India",
                icon: "ph-currency-inr",
                defaultEnabled: false,
                legacySlug: "cashfree",
                readiness: "planned",
            },
            {
                key: "mena-gcc-rails",
                name: "MENA & GCC Payment Rails",
                description: "Adapter pack for Tap Payments, MyFatoorah, PayTabs, HyperPay, and Mada/Sadad.",
                category: "MENA/GCC",
                icon: "ph-buildings",
                defaultEnabled: false,
                legacySlug: "tap-payments",
                readiness: "planned",
            },
            {
                key: "africa-rails",
                name: "Africa Mobile Money & Cards",
                description: "Adapter pack for Paystack, Flutterwave, M-Pesa, and MTN MoMo disbursements.",
                category: "Africa",
                icon: "ph-device-mobile-camera",
                defaultEnabled: false,
                legacySlug: "paystack",
                readiness: "planned",
            },
            {
                key: "sea-eu-latam-rails",
                name: "SEA, EU & LATAM Gateways",
                description: "Adapter pack for Mollie, Xendit, Midtrans, ToyyibPay, MercadoPago, and SSRF-safe custom rails.",
                category: "International",
                icon: "ph-airplane-tilt",
                defaultEnabled: false,
                legacySlug: "mollie",
                readiness: "planned",
            },
            {
                key: "bank-h2h-disbursement",
                name: "Payroll Bank H2H & Payout Rails",
                description: "Automated salary disbursement files, NEFT/IMPS/RTGS batches, and reconciliation.",
                category: "Disbursements",
                icon: "ph-arrows-out-line-horizontal",
                defaultEnabled: false,
                legacySlug: "enterprise-integrations",
                readiness: "live",
            },
        ],
    },
    {
        suiteId: "suite_11_workflow_automation",
        slug: "workflow-automation-dag-suite",
        name: "Workflow Automation & Event DAG Studio",
        domain: "Operations & Projects",
        phase: 4,
        readiness: "live",
        tagline: "Visual DAG workflows, HMAC webhooks, iPaaS bridges, Custom Fields, Forms, Requests, and Public API.",
        description: "Unifies Workflow Automation, Outbound Webhooks, Zapier/n8n/Make/Pabbly iPaaS connectors, Custom Fields, Form Builder, Request Approvals, E-Signatures, Internal Reminders, Notice Board, Suggestion Box, and Scoped Public API Keys.",
        icon: "ph-git-branch",
        installableSlug: "outbound-webhooks",
        primaryRoute: "/workflows",
        consolidatedWorkdoCount: 19,
        consolidatedSlugs: [
            "workflow-automation-dag-suite",
            "workflow-automation",
            "workflows",
            "outbound-webhooks",
            "webhook",
            "webhooks",
            "zapier",
            "n8n",
            "pabbly-connect",
            "make",
            "custom-fields",
            "custom_fields",
            "form-builder",
            "forms",
            "request-management",
            "workflow-requests",
            "requests",
            "side-menu-builder",
            "signature",
            "internal-reminders",
            "reminders",
            "custom-alert",
            "notice-board",
            "notices",
            "suggestion-box",
            "suggestions",
            "notes",
            "roadmap-central",
            "warranty",
            "public-api",
            "api-keys",
        ],
        connectors: [
            {
                key: "outbound-webhooks",
                name: "HMAC Outbound Webhooks Gateway",
                description: "SSRF-validated event delivery with HMAC-SHA256 signatures, exponential retry, and replay logs.",
                category: "Events",
                icon: "ph-webhooks-logo",
                defaultEnabled: true,
                legacySlug: "outbound-webhooks",
                readiness: "live",
            },
            {
                key: "ipaas-bridges",
                name: "Zapier, n8n, Make & Pabbly Connect",
                description: "Pre-built trigger/action recipes bridging HRMS and ERP events to external automation clouds.",
                category: "iPaaS",
                icon: "ph-plugs-connected",
                defaultEnabled: false,
                legacySlug: "zapier",
                readiness: "planned",
            },
            {
                key: "custom-fields-forms",
                name: "Custom Fields & Dynamic Form Builder",
                description: "Schema-validated custom attributes across Employees, Invoices, Assets, and intake forms.",
                category: "Customization",
                icon: "ph-sliders-horizontal",
                defaultEnabled: true,
                legacySlug: "custom-fields",
                readiness: "live",
            },
            {
                key: "request-approvals",
                name: "Multi-Stage Requests & E-Signatures",
                description: "Configurable approval matrices, request queues, and tamper-evident digital signatures.",
                category: "Approvals",
                icon: "ph-git-pull-request",
                defaultEnabled: true,
                legacySlug: "request-management",
                readiness: "live",
            },
            {
                key: "reminders-notices",
                name: "Reminders, Notice Board & Suggestion Box",
                description: "Scheduled milestone pings, executive broadcasts, read receipts, and employee ideation.",
                category: "Workspace",
                icon: "ph-megaphone",
                defaultEnabled: true,
                legacySlug: "notice-board",
                readiness: "live",
            },
            {
                key: "developer-public-api",
                name: "Developer Public API & Scoped Tokens",
                description: "Granular read/write API keys with rate limits, IP allowlisting, and audit trails.",
                category: "Developer",
                icon: "ph-key",
                defaultEnabled: true,
                legacySlug: "public-api",
                readiness: "live",
            },
        ],
    },
    {
        suiteId: "suite_12_projects_workspace",
        slug: "projects-workspace-suite",
        name: "Projects Workspace Suite",
        domain: "Operations & Projects",
        phase: 4,
        readiness: "live",
        tagline: "7-Tab Projects Workspace with Kanban, Timeline, Templates, Portfolio Budgets, and Jira/Asana/Trello sync.",
        description: "Full-featured Projects Workspace with Kanban, Table, and Timeline views, threaded discussions, RBAC member controls, reusable project templates, portfolio budgeting, and external issue-tracker connectors.",
        icon: "ph-kanban",
        installableSlug: "projects",
        primaryRoute: "/projects",
        consolidatedWorkdoCount: 6,
        consolidatedSlugs: [
            "projects-workspace-suite",
            "projects",
            "project",
            "product_projects",
            "project-workspace",
            "project-management",
            "project-template",
            "jira",
            "asana",
            "trello",
            "microsoft-todo",
        ],
        connectors: [
            {
                key: "projects-core-workspace",
                name: "7-Tab Projects Workspace",
                description: "Kanban, Table, and Timeline task boards, discussions, files, and member RBAC policies.",
                category: "Workspace",
                icon: "ph-kanban",
                defaultEnabled: true,
                legacySlug: "projects",
                readiness: "live",
            },
            {
                key: "project-templates",
                name: "Project Templates & Automations",
                description: "One-click blueprint cloning for recurring client engagements and milestone rules.",
                category: "Templates",
                icon: "ph-copy",
                defaultEnabled: true,
                legacySlug: "project-template",
                readiness: "live",
            },
            {
                key: "jira-sync",
                name: "Atlassian Jira Connector",
                description: "Two-way sprint, epic, and issue status synchronization with Jira Cloud.",
                category: "Connectors",
                icon: "ph-arrows-clockwise",
                defaultEnabled: false,
                legacySlug: "jira",
                readiness: "planned",
            },
            {
                key: "asana-trello-sync",
                name: "Asana, Trello & Microsoft To Do",
                description: "External task board synchronization into unified employee workload and timesheets.",
                category: "Connectors",
                icon: "ph-check-square-offset",
                defaultEnabled: false,
                legacySlug: "asana",
                readiness: "planned",
            },
        ],
    },
    {
        suiteId: "suite_13_calendar_bookings",
        slug: "calendar-bookings-conferencing-suite",
        name: "Calendar, Bookings & Conferencing Suite",
        domain: "Operations & Projects",
        phase: 4,
        readiness: "live",
        tagline: "Unified Calendar, Google/Outlook sync, Bookings, Meeting Hub, and Zoom/Meet/Jitsi video bridges.",
        description: "Consolidates Enterprise Calendar, Google & Outlook 2-way Calendar Sync, Appointments & Room Bookings, Meeting Hub, and abstract Video Conferencing providers (Zoom, Google Meet, Jitsi, Zoho Meeting, Livestorm, Whereby).",
        icon: "ph-video-camera",
        installableSlug: "meeting-hub",
        primaryRoute: "/calendar",
        consolidatedWorkdoCount: 12,
        consolidatedSlugs: [
            "calendar-bookings-conferencing-suite",
            "calendar",
            "google-calendar",
            "outlook-calendar",
            "appointment",
            "bookings",
            "meeting-hub",
            "meetings",
            "zoom",
            "google-meet",
            "jitsi",
            "zoho-meeting",
            "livestorm",
            "whereby",
        ],
        connectors: [
            {
                key: "unified-calendar",
                name: "Enterprise Calendar & Leave Overlay",
                description: "Shared team schedules, holidays, shift overlays, and milestone timelines.",
                category: "Calendar",
                icon: "ph-calendar",
                defaultEnabled: true,
                legacySlug: "calendar",
                readiness: "live",
            },
            {
                key: "google-outlook-cal-sync",
                name: "Google Calendar & Outlook 2-Way Sync",
                description: "OAuth bidirectional synchronization of interviews, leaves, and meetings.",
                category: "Sync",
                icon: "ph-arrows-clockwise",
                defaultEnabled: false,
                legacySlug: "google-calendar",
                readiness: "planned",
            },
            {
                key: "meeting-hub",
                name: "Meeting Hub & Appointment Bookings",
                description: "Structured agendas, minutes, action items, and external booking links.",
                category: "Meetings",
                icon: "ph-calendar-plus",
                defaultEnabled: true,
                legacySlug: "meeting-hub",
                readiness: "live",
            },
            {
                key: "zoom-meet-jitsi",
                name: "Zoom, Google Meet, Jitsi & Whereby",
                description: "Pluggable video conferencing links generated automatically per meeting or interview.",
                category: "Video",
                icon: "ph-video-camera",
                defaultEnabled: false,
                legacySlug: "zoom",
                readiness: "planned",
            },
        ],
    },
    {
        suiteId: "suite_14_omnichannel_messaging",
        slug: "omnichannel-messaging-helpdesk-suite",
        name: "Omnichannel Messaging, Inbox & Helpdesk Suite",
        domain: "Comms & Security",
        phase: 5,
        readiness: "live",
        tagline: "Unified SMS Broker (9+ carriers), WhatsApp ESS/Alerts, Chat Ops, Email Box, and Helpdesk Tickets.",
        description: "Consolidates 43+ WorkDo messaging, alert, and support add-ons: 9+ SMS Gateways, WhatsApp Business/ESS Bot, Telegram/Slack/Discord/Rocket.Chat/Zulip alerts, IMAP/Outlook Mail Box, Call Hub, CSP-sanitized Live Chat, and Internal Helpdesk / Zendesk.",
        icon: "ph-chat-circle-dots",
        installableSlug: "whatsapp-alerts",
        primaryRoute: "/support",
        consolidatedWorkdoCount: 43,
        consolidatedSlugs: [
            "omnichannel-messaging-helpdesk-suite",
            "sms-gateway",
            "sms",
            "bulk-sms",
            "twilio",
            "twilio-sms",
            "vonage",
            "plivo",
            "msg91",
            "fast2sms",
            "clicksend",
            "sinch",
            "telesign",
            "zita",
            "africas-talking",
            "whatsapp-alerts",
            "whatsapp",
            "whatsapp_alerts",
            "whatsapp-ess-bot",
            "whatsapp-bot",
            "whatsapp-ess",
            "whatsapp-chat",
            "telegram",
            "slack",
            "discord",
            "rocketchat",
            "zulip",
            "social-media",
            "email-box",
            "outlook-mail",
            "zoho-mail",
            "godaddy-mail",
            "hostinger-mail",
            "titan-mail",
            "yahoo-mail",
            "icloud-mail",
            "call-hub",
            "tawk-to",
            "wizzchat",
            "support",
            "helpdesk",
            "tickets",
            "zendesk",
            "hubspot",
            "pipedrive",
            "whmcs",
            "indiamart",
            "sendinblue",
        ],
        connectors: [
            {
                key: "sms-broker",
                name: "Multi-Carrier SMS Broker",
                description: "Single routing layer across Twilio, MSG91, Fast2SMS, Vonage, Plivo, Sinch, ClickSend, and Africa's Talking.",
                category: "SMS",
                icon: "ph-chats-circle",
                defaultEnabled: true,
                legacySlug: "sms-gateway",
                readiness: "live",
            },
            {
                key: "whatsapp-business",
                name: "WhatsApp Business Alerts & ESS Bot",
                description: "Automated PDF payslips, leave approvals, and conversational employee self-service on WhatsApp.",
                category: "Messaging",
                icon: "ph-whatsapp-logo",
                defaultEnabled: true,
                legacySlug: "whatsapp-alerts",
                readiness: "live",
            },
            {
                key: "team-chat-alerts",
                name: "Slack, Telegram, Discord & Rocket.Chat",
                description: "Event-driven workspace notifications and approval cards delivered to team chat channels.",
                category: "ChatOps",
                icon: "ph-paper-plane-tilt",
                defaultEnabled: false,
                legacySlug: "slack",
                readiness: "planned",
            },
            {
                key: "unified-email-callhub",
                name: "Unified Email Box & Call Hub",
                description: "Shared IMAP/SMTP/Outlook inbox threading alongside outbound/inbound call logs.",
                category: "Inbox",
                icon: "ph-envelope-simple",
                defaultEnabled: true,
                legacySlug: "email-box",
                readiness: "live",
            },
            {
                key: "helpdesk-tickets",
                name: "Internal Helpdesk, SLA & Zendesk Sync",
                description: "Priority ticket queues, departmental SLA policies, and external helpdesk mirroring.",
                category: "Helpdesk",
                icon: "ph-lifebuoy",
                defaultEnabled: true,
                legacySlug: "support",
                readiness: "live",
            },
            {
                key: "sanitized-live-chat",
                name: "XSS-Safe Live Chat Embeds",
                description: "Allowlist-sanitized Tawk.to and WizzChat widget configuration with zero raw script injection.",
                category: "Support",
                icon: "ph-chat-centered-text",
                defaultEnabled: false,
                legacySlug: "tawk-to",
                readiness: "planned",
            },
        ],
    },
    {
        suiteId: "suite_15_content_storage",
        slug: "content-knowledge-storage-suite",
        name: "Content, Knowledge & Cloud Storage Suite",
        domain: "Comms & Security",
        phase: 5,
        readiness: "live",
        tagline: "Document Vault, Templates, Internal KB, Video Hub, BPM Diagrams, and Google/OneDrive/Dropbox/Box.",
        description: "Consolidates 22 content, knowledge, and cloud storage add-ons: Workforce Documents, Document Templates, File Sharing, Internal Knowledge Base, Video Hub, BPM Diagrams, and OAuth Cloud Drives (Google Drive/Docs/Sheets/Slides, OneDrive, Dropbox, Box).",
        icon: "ph-folders",
        installableSlug: "documents",
        primaryRoute: "/documents",
        consolidatedWorkdoCount: 22,
        consolidatedSlugs: [
            "content-knowledge-storage-suite",
            "documents",
            "docs",
            "file-storage",
            "document-template",
            "file-sharing",
            "knowledge-base",
            "kb",
            "spreadsheet",
            "video-hub",
            "innovation-center",
            "portfolio",
            "diagram",
            "bpm",
            "google-forms",
            "google-wallet",
            "google-analytics",
            "google-workspace",
            "google-workspace-integration",
            "google_workspace",
            "google-drive",
            "onedrive",
            "dropbox",
            "box",
            "google-docs",
            "google-sheets",
            "google-slides",
            "onenote",
        ],
        connectors: [
            {
                key: "workforce-documents",
                name: "Workforce Document Vault & Expiry Alerts",
                description: "Centralized encrypted employee contracts, policies, and visa/passport expiry notifications.",
                category: "Documents",
                icon: "ph-folder-simple",
                defaultEnabled: true,
                legacySlug: "documents",
                readiness: "live",
            },
            {
                key: "google-workspace-drive",
                name: "Google Workspace & Drive Suite",
                description: "Directory provisioning, Google Drive/Docs/Sheets/Slides attachment vault, and Calendar sync.",
                category: "Cloud Storage",
                icon: "ph-google-logo",
                defaultEnabled: true,
                legacySlug: "google-workspace",
                readiness: "live",
            },
            {
                key: "onedrive-dropbox-box",
                name: "OneDrive, Dropbox & Box OAuth Vault",
                description: "Multi-cloud file connector using encrypted tenant OAuth tokens and retention policies.",
                category: "Cloud Storage",
                icon: "ph-cloud",
                defaultEnabled: false,
                legacySlug: "onedrive",
                readiness: "planned",
            },
            {
                key: "knowledge-video-hub",
                name: "Knowledge Base, Video Hub & BPM Diagrams",
                description: "Internal SOP wiki, company video library, innovation center, and process mapping studio.",
                category: "Knowledge",
                icon: "ph-book-open",
                defaultEnabled: false,
                legacySlug: "knowledge-base",
                readiness: "planned",
            },
        ],
    },
    {
        suiteId: "suite_16_security_sso_backup",
        slug: "zero-trust-security-sso-suite",
        name: "Zero-Trust Security, SSO & Backup Suite",
        domain: "Comms & Security",
        phase: 1,
        readiness: "live",
        tagline: "Encrypted Private Backups, TOTP 2FA, Append-Only Activity Logs, Turnstile, and 9 OAuth SSO Providers.",
        description: "Unifies AES-256-GCM Encrypted Tenant Backups with short-lived presigned S3/R2 restore, TOTP Two-Factor Authentication, immutable Activity Audit Logs, Turnstile bot protection, and all 9 OIDC/OAuth Sign-In providers.",
        icon: "ph-shield-check",
        installableSlug: "backup-restore",
        primaryRoute: "/backup-restore",
        consolidatedWorkdoCount: 13,
        consolidatedSlugs: [
            "zero-trust-security-sso-suite",
            "backup-restore",
            "backup",
            "restore",
            "activity-logs",
            "activity_logs",
            "audit-logs",
            "two-factor-auth",
            "2fa",
            "two_factor",
            "google-auth",
            "captcha",
            "turnstile",
            "sso-scim",
            "oauth-google",
            "oauth-microsoft",
            "oauth-outlook",
            "oauth-linkedin",
            "oauth-facebook",
            "oauth-twitter",
            "oauth-github",
            "oauth-slack",
            "oauth-bitbucket",
        ],
        connectors: [
            {
                key: "encrypted-backup-restore",
                name: "Encrypted Private Backup & Restore",
                description: "AES-256-GCM tenant snapshots stored outside public web roots with presigned download URLs.",
                category: "Resilience",
                icon: "ph-database",
                defaultEnabled: true,
                legacySlug: "backup-restore",
                readiness: "live",
            },
            {
                key: "two-factor-totp",
                name: "TOTP Two-Factor Authentication (2FA)",
                description: "Authenticator app enforcement, recovery codes, and role-based MFA compliance.",
                category: "Identity",
                icon: "ph-shield-check",
                defaultEnabled: true,
                legacySlug: "two-factor-auth",
                readiness: "live",
            },
            {
                key: "immutable-activity-logs",
                name: "Immutable Audit & Activity Logs",
                description: "Append-only security trail for sign-ins, privileged mutations, and exportable compliance CSVs.",
                category: "Compliance",
                icon: "ph-list-checks",
                defaultEnabled: true,
                legacySlug: "activity-logs",
                readiness: "live",
            },
            {
                key: "sso-oauth-hub",
                name: "Zero-Trust OAuth/OIDC SSO Hub (9 Providers)",
                description: "Federated sign-in via Google, Microsoft, Outlook, GitHub, LinkedIn, Slack, Bitbucket, X, and Meta.",
                category: "SSO",
                icon: "ph-lock-key",
                defaultEnabled: false,
                legacySlug: "sso-scim",
                readiness: "planned",
            },
            {
                key: "bot-turnstile-guard",
                name: "Cloudflare Turnstile & Bot Protection",
                description: "Privacy-first anti-bot verification for login, career portal, and public booking forms.",
                category: "Defense",
                icon: "ph-fingerprint-simple",
                defaultEnabled: false,
                legacySlug: "turnstile",
                readiness: "planned",
            },
        ],
    },
    {
        suiteId: "suite_17_mobile_superapp",
        slug: "unified-mobile-superapp",
        name: "Unified Mobile Super-App",
        domain: "Operations & Projects",
        phase: 6,
        readiness: "planned",
        tagline: "Single Expo React Native super-app unifying Attendance, Projects, Sales, Leads, Tickets, and ESS.",
        description: "Consolidates all 5 fragmented WorkDo mobile apps (Attendance, Projects, Sales, Leads, Support Tickets) plus Employee Self-Service, Payslips, and Workflow Approvals into one dynamic RBAC-driven Expo mobile super-app.",
        icon: "ph-device-mobile",
        installableSlug: "unified-mobile-superapp",
        primaryRoute: "/tenant/modules",
        consolidatedWorkdoCount: 5,
        consolidatedSlugs: [
            "unified-mobile-superapp",
            "mobile-app",
            "attendance-app",
            "project-management-app",
            "sales-app",
            "lead-management-app",
            "support-ticket-app",
        ],
        connectors: [
            {
                key: "mobile-attendance-ess",
                name: "Geo/Biometric Attendance & ESS",
                description: "Mobile check-in, leave applications, payslip downloads, and approval push notifications.",
                category: "Workforce",
                icon: "ph-map-pin",
                defaultEnabled: true,
                readiness: "planned",
            },
            {
                key: "mobile-projects-tasks",
                name: "Mobile Projects & Task Boards",
                description: "Pocket Kanban updates, task comments, and mobile time logging.",
                category: "Projects",
                icon: "ph-kanban",
                defaultEnabled: true,
                readiness: "planned",
            },
            {
                key: "mobile-sales-leads",
                name: "Field Sales CRM & Lead Capture",
                description: "On-site customer check-ins, lead capture, and instant mobile quotations.",
                category: "Sales",
                icon: "ph-briefcase",
                defaultEnabled: false,
                readiness: "planned",
            },
            {
                key: "mobile-support-tickets",
                name: "Mobile Helpdesk & Ticket Triage",
                description: "Real-time SLA alerts and rapid ticket resolution from mobile devices.",
                category: "Support",
                icon: "ph-lifebuoy",
                defaultEnabled: false,
                readiness: "planned",
            },
        ],
    },
    {
        suiteId: "suite_18_industrial_verticals",
        slug: "enterprise-industrial-verticals",
        name: "Enterprise Industrial Verticals + Vertical Pack Engine",
        domain: "Industry Verticals",
        phase: 7,
        readiness: "live",
        tagline: "9 Tier-1 Industry Verticals (Healthcare, School, Hotel, Property, Spa, Fleet, Logistics, Construction, Legal) + Composable Builder.",
        description: "Delivers 9 dedicated Tier-1 Industrial Vertical Packs anchored directly on Master HRMS Employee, Shift, Payroll, Booking, Inventory, and Accounting engines—plus a declarative Composable Vertical Pack Builder covering 75+ specialized industries.",
        icon: "ph-buildings",
        installableSlug: "enterprise-industrial-verticals",
        primaryRoute: "/verticals/pack-builder",
        consolidatedWorkdoCount: 93,
        consolidatedSlugs: [
            "enterprise-industrial-verticals",
            "vertical-pack-engine",
            "pack-builder",
            "healthcare-hospital",
            "healthcare",
            "hospital",
            "pharmacy",
            "education-school",
            "education",
            "school",
            "hospitality-hotel",
            "hospitality",
            "hotel",
            "real-estate-property",
            "property",
            "beauty-spa-wellness",
            "beauty-spa",
            "fleet-garage",
            "fleet-ops",
            "fleet",
            "logistics-courier",
            "courier",
            "construction",
            "legal-practice",
            "legal",
        ],
        connectors: [
            {
                key: "vertical-healthcare",
                name: "Healthcare & Hospital Pack",
                description: "Hospital OPD/IPD, Pharmacy, Pathology Lab, Radiology, and Blood Bank tied to HRMS rosters (/verticals/healthcare).",
                category: "Tier-1 Vertical",
                icon: "ph-first-aid-kit",
                defaultEnabled: true,
                legacySlug: "healthcare-hospital",
                route: "/verticals/healthcare",
                readiness: "live",
            },
            {
                key: "vertical-education",
                name: "Education & School Pack",
                description: "Student admissions, timetables, exams, scholarships, and library management (/verticals/education).",
                category: "Tier-1 Vertical",
                icon: "ph-student",
                defaultEnabled: true,
                legacySlug: "education-school",
                route: "/verticals/education",
                readiness: "live",
            },
            {
                key: "vertical-hospitality-property",
                name: "Hospitality, Property & Coworking Pack",
                description: "Hotel room reservations, lease agreements, tenant maintenance, and coworking desks (/verticals/hospitality).",
                category: "Tier-1 Vertical",
                icon: "ph-bed",
                defaultEnabled: true,
                legacySlug: "hospitality-hotel",
                route: "/verticals/hospitality",
                readiness: "live",
            },
            {
                key: "vertical-beauty-wellness",
                name: "Beauty Spa & Wellness Pack",
                description: "Therapist shift booking, service menus, memberships, and gift cards (/verticals/hospitality).",
                category: "Tier-1 Vertical",
                icon: "ph-flower-lotus",
                defaultEnabled: true,
                legacySlug: "beauty-spa-wellness",
                route: "/verticals/hospitality",
                readiness: "live",
            },
            {
                key: "vertical-fleet-logistics",
                name: "Fleet, Garage & Logistics Pack",
                description: "Vehicle maintenance logs, driver assignments, courier waybills, and freight tracking (/verticals/fleet-ops).",
                category: "Tier-1 Vertical",
                icon: "ph-truck",
                defaultEnabled: true,
                legacySlug: "fleet-garage",
                route: "/verticals/fleet-ops",
                readiness: "live",
            },
            {
                key: "vertical-construction-legal",
                name: "Construction & Legal Practice Pack",
                description: "Site BOQs, subcontractor compliance, legal case dockets, and billable time ledgers (/verticals/fleet-ops).",
                category: "Tier-1 Vertical",
                icon: "ph-scales",
                defaultEnabled: true,
                legacySlug: "construction",
                route: "/verticals/fleet-ops",
                readiness: "live",
            },
            {
                key: "composable-pack-builder",
                name: "Composable Vertical Pack Builder",
                description: "Declarative custom entities, state machines, and QR booking templates for 75+ long-tail verticals (/verticals/pack-builder).",
                category: "Meta Engine",
                icon: "ph-puzzle-piece",
                defaultEnabled: true,
                legacySlug: "vertical-pack-engine",
                route: "/verticals/pack-builder",
                readiness: "live",
            },
        ],
    },
];
/**
 * Returns the canonical Setting key used to persist per-suite connector toggles for a tenant.
 */
function getUnifiedSuiteConnectorSettingKey(suiteSlug) {
    return `suite_connectors_${suiteSlug.trim().toLowerCase()}`;
}
/**
 * Resolves a Unified Enterprise Suite by exact suite slug or suiteId.
 */
function getUnifiedSuiteByExactSlug(slugOrId) {
    if (!slugOrId)
        return undefined;
    const target = slugOrId.trim().toLowerCase();
    return exports.UNIFIED_ENTERPRISE_SUITES.find((s) => s.slug.toLowerCase() === target || s.suiteId.toLowerCase() === target);
}
/**
 * Resolves a Unified Enterprise Suite by suiteId, canonical suite slug, OR any consolidated legacy slug.
 */
function findUnifiedSuite(slugOrId) {
    if (!slugOrId)
        return undefined;
    const target = slugOrId.trim().toLowerCase();
    return exports.UNIFIED_ENTERPRISE_SUITES.find((s) => s.slug.toLowerCase() === target ||
        s.suiteId.toLowerCase() === target ||
        s.consolidatedSlugs.some((c) => c.toLowerCase() === target));
}
/**
 * Resolves a product by slug or id against the canonical product registry.
 */
function findCanonicalProduct(slugOrId) {
    if (!slugOrId)
        return undefined;
    const target = slugOrId.trim().toLowerCase();
    return exports.CANONICAL_CATALOG_REGISTRY.find((p) => p.slug.toLowerCase() === target || p.id.toLowerCase() === target);
}
