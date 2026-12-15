/**
 * MASTERHRMS — Global Application-Wide Add-on Navigation Architecture & Lifecycle Contract
 *
 * Provides authoritative navigation models separating:
 * 1. Layer A — Core Application Navigation: Native HRM, POS, CRM, Finance, Operations modules.
 * 2. Layer B — Extensions & Add-ons: App Marketplace discovery and settings-only utilities/connectors.
 * 3. Layer C — Installed Add-on Modules: Categorized across 4 explicit patterns:
 *    - Pattern 1: extension (Settings-only integrations/utilities)
 *    - Pattern 2: standalone (Single independent application module, e.g. Strategy Studio)
 *    - Pattern 3: standalone_with_submenu (Multi-channel suites with parent and submenus, e.g. E-Commerce)
 *    - Pattern 4: integrated (Add-ons operating within an existing parent core module, e.g. Biometric Sync)
 *
 * Enforces:
 * - Authoritative server/tenant entitlement gating (no client-side bypass).
 * - Complete metadata validation engine catching duplicates, invalid routes, and circular structures.
 * - Normalized alias resolution to canonical slugs.
 * - Strict isolation: Operational pages never leak into the Extensions discovery area.
 */

import { useMemo } from "react";
import { useNavigationResolver, ADDON_ALIASES } from "@/lib/navigation-resolver";
import { useRouterState } from "@/lib/router-compat";

export { ADDON_ALIASES };

/**
 * Authoritative mapping from the 18 Unified Enterprise Suite slugs to their consolidated legacy slugs.
 * Preserves 100% backward compatibility with ADDON_ALIASES and existing tenant entitlements.
 */
export const UNIFIED_SUITE_SLUG_MAP: Record<string, string[]> = {
  "platform-foundation-hub": ["platform-foundation-hub", "core_platform", "core-platform", "hrm", "hrms", "marketplace"],
  "unified-ai-studio": [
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
  ],
  "talent-acquisition-suite": [
    "talent-acquisition-suite",
    "recruitment-ats",
    "recruitment",
    "ats",
    "job-search",
    "resume-builder",
    "preboarding-bgv",
    "exit-intelligence",
  ],
  "performance-okr-suite": [
    "performance-okr-suite",
    "okr-performance",
    "okr",
    "performance",
    "performance-indicator",
    "appraisal-cycles",
    "engagement-suite",
    "succession-skills",
  ],
  "workforce-time-biometric-suite": [
    "workforce-time-biometric-suite",
    "biometric-sync",
    "biometric",
    "rotas",
    "time-tracker",
    "timesheets",
    "team-workload",
    "smart-attendance",
    "clra-management",
    "plant-operations",
  ],
  "corporate-learning-lms-suite": [
    "corporate-learning-lms-suite",
    "learning-lms",
    "lms",
    "training",
    "exam",
    "digital-certificate",
  ],
  "executive-strategy-studio": [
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
  "double-entry-accounting-suite": [
    "double-entry-accounting-suite",
    "finance",
    "accounting",
    "double-entry",
    "budget-planner",
    "financial-goal",
    "petty-cash",
    "asset-management",
    "assets",
    "zatca",
    "einvoice-eu",
    "plaid",
    "quickbooks",
    "xero",
    "sage",
    "tally-importer",
    "multi-currency",
    "smart-reports",
    "smart-dashboard",
    "compensation-planning",
    "benefits-admin",
    "posh-compliance",
    "earned-wage-access",
  ],
  "commercial-sales-commerce-suite": [
    "commercial-sales-commerce-suite",
    "crm",
    "sales",
    "contracts",
    "pos",
    "commerce",
    "ecommerce",
    "procurement",
    "woocommerce-sync",
    "woocommerce-hub",
    "shopify-sync",
    "mailchimp",
  ],
  "unified-payment-orchestrator": [
    "unified-payment-orchestrator",
    "payment-orchestrator",
    "razorpay-gateway",
    "razorpay",
    "stripe",
    "paypal",
    "enterprise-integrations",
  ],
  "workflow-automation-dag-suite": [
    "workflow-automation-dag-suite",
    "workflow-automation",
    "outbound-webhooks",
    "webhook",
    "custom-fields",
    "request-management",
    "internal-reminders",
    "notice-board",
    "suggestion-box",
    "public-api",
  ],
  "projects-workspace-suite": [
    "projects-workspace-suite",
    "projects",
    "project",
    "project-workspace",
    "project-management",
    "project-template",
    "jira",
    "asana",
    "trello",
  ],
  "calendar-bookings-conferencing-suite": [
    "calendar-bookings-conferencing-suite",
    "calendar",
    "meeting-hub",
    "meetings",
    "bookings",
    "zoom",
    "google-meet",
    "jitsi",
  ],
  "omnichannel-messaging-helpdesk-suite": [
    "omnichannel-messaging-helpdesk-suite",
    "sms-gateway",
    "sms",
    "twilio-sms",
    "whatsapp-alerts",
    "whatsapp-ess-bot",
    "support",
    "helpdesk",
    "zendesk",
  ],
  "content-knowledge-storage-suite": [
    "content-knowledge-storage-suite",
    "documents",
    "google-workspace",
    "google-workspace-integration",
    "knowledge-base",
    "onedrive",
    "dropbox",
    "box",
  ],
  "zero-trust-security-sso-suite": [
    "zero-trust-security-sso-suite",
    "backup-restore",
    "two-factor-auth",
    "2fa",
    "activity-logs",
    "sso-scim",
    "turnstile",
  ],
  "unified-mobile-superapp": [
    "unified-mobile-superapp",
    "mobile-app",
    "attendance-app",
    "project-management-app",
    "sales-app",
    "lead-management-app",
    "support-ticket-app",
  ],
  "enterprise-industrial-verticals": [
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
};

export type AddonNavigationMode =
  | "extension"
  | "standalone"
  | "standalone_with_submenu"
  | "integrated";

export interface AddonNavigationChild {
  id: string;
  label: string;
  route: string;
  requiredAddonKey: string;
  requiredAddonSlugs?: string[];
  matchPrefixes?: string[];
  order: number;
}

export interface MasterAddonNavDefinition {
  id: string;
  slug: string;
  aliases?: string[];
  name: string;
  category: string;
  navigationMode: AddonNavigationMode;
  navigationLabel: string;
  navigationIcon: string;
  navigationGroup: string;
  targetParentId?: string; // Required when navigationMode === "integrated"
  navigationOrder: number;
  route: string;
  requiredAddonSlugs: string[];
  adminOnly?: boolean;
  children?: AddonNavigationChild[];
}

export interface ResolvedStandaloneChild {
  id: string;
  label: string;
  route: string;
  isActive: boolean;
}

export interface ResolvedStandaloneModule {
  id: string;
  key: string;
  label: string;
  menuTitle: string;
  icon: string;
  navigationMode: AddonNavigationMode;
  routes: string[];
  activeRoute: boolean;
  children: ResolvedStandaloneChild[];
}

export interface ResolvedIntegratedAddon {
  id: string;
  slug: string;
  label: string;
  route: string;
  icon: string;
  isActive: boolean;
  order: number;
}

export interface ExtensionItemConfig {
  id: string;
  label: string;
  route: string;
  requiredAddonKey?: string;
  adminOnly?: boolean;
}

export interface ResolvedExtensionItem extends ExtensionItemConfig {
  isActive: boolean;
}

export interface NavigationValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Authoritative Application-Wide Add-on Navigation Registry (Master Catalog)
 */
export const MASTER_ADDON_REGISTRY: MasterAddonNavDefinition[] = [
  // ─── Pattern 3: Standalone With Submenu (E-Commerce Suite) ────────────────────
  {
    id: "module-ecommerce",
    slug: "ecommerce",
    aliases: ["ecommerce", "e-commerce", "woocommerce-sync", "woocommerce-hub", "shopify-sync"],
    name: "E-Commerce Cloud Suite",
    category: "E-Commerce",
    navigationMode: "standalone_with_submenu",
    navigationLabel: "E-Commerce",
    navigationIcon: "ph-shopping-bag",
    navigationGroup: "E-COMMERCE",
    navigationOrder: 1,
    route: "/integrations",
    requiredAddonSlugs: ["woocommerce-sync", "woocommerce-hub", "shopify-sync"],
    adminOnly: true,
    children: [
      {
        id: "ecommerce-woocommerce",
        label: "WooCommerce Sync",
        route: "/integrations",
        requiredAddonKey: "woocommerce-sync",
        order: 1,
      },
      {
        id: "ecommerce-shopify",
        label: "Shopify Sync",
        route: "/shopify",
        requiredAddonKey: "shopify-sync",
        order: 2,
      },
    ],
  },

  // ─── Pattern 3: Standalone With Submenu (Projects Workspace Add-on) ───────────
  {
    id: "module-projects-workspace",
    slug: "projects",
    aliases: ["projects", "project", "project-workspace", "project-management", "projects-workspace-suite"],
    name: "Projects",
    category: "Operations",
    navigationMode: "standalone_with_submenu",
    navigationLabel: "Projects",
    navigationIcon: "ph-kanban",
    navigationGroup: "PROJECTS",
    navigationOrder: 1,
    route: "/projects",
    requiredAddonSlugs: ["projects", "project-workspace", "projects-workspace-suite"],
    adminOnly: false,
    children: [
      { id: "projects-workspace-main", label: "Projects", route: "/projects", requiredAddonKey: "projects", matchPrefixes: ["/projects", "/addons/projects"], order: 1 },
      { id: "projects-tasks", label: "Tasks", route: "/projects?tab=tasks", requiredAddonKey: "projects", order: 2 },
      { id: "projects-discussions", label: "Discussions", route: "/projects?tab=discussions", requiredAddonKey: "projects", order: 3 },
      { id: "projects-members", label: "Team member", route: "/projects?tab=members", requiredAddonKey: "projects", order: 4 },
      { id: "projects-files", label: "Files", route: "/projects?tab=files", requiredAddonKey: "projects", order: 5 },
      { id: "projects-portfolio", label: "Portfolio & Budgets", route: "/projects/portfolio", requiredAddonKey: "projects", order: 6 },
      { id: "projects-workload", label: "Team Workload", route: "/projects/workload", requiredAddonKey: "projects", order: 7 },
      { id: "projects-templates", label: "Templates & Rules", route: "/projects/templates", requiredAddonKey: "projects", order: 8 },
      { id: "projects-timesheets", label: "Timesheets", route: "/timesheets", requiredAddonKey: "projects", order: 9 },
    ],
  },

  // ─── Pattern 3: Standalone With Submenu (Executive Strategy Studio Suite) ───────
  // Consolidates Planning, SWOT, PESTEL, PEST, Porter's 5 Forces, McKinsey 7-S, Business Model/Plan & Marketing Plan
  {
    id: "module-strategy-studio",
    slug: "strategy-studio",
    aliases: [
      "executive-strategy-studio",
      "strategy-studio",
      "strategy",
      "planning",
      "strategy-planning",
      "strategic-planning",
      "charters",
      "swot",
      "pestel",
      "pest",
      "porters-five-forces",
      "mckinsey-7s",
      "business-model",
      "business-plan",
      "marketing-plan",
    ],
    name: "Executive Strategy Studio",
    category: "Strategy",
    navigationMode: "standalone_with_submenu",
    navigationLabel: "Strategy Studio",
    navigationIcon: "ph-compass",
    navigationGroup: "STRATEGY",
    navigationOrder: 1,
    route: "/strategy-studio",
    requiredAddonSlugs: [
      "executive-strategy-studio",
      "strategy-studio",
      "planning",
      "swot",
      "pestel",
      "pest",
      "porters-five-forces",
      "mckinsey-7s",
      "business-model",
      "business-plan",
      "marketing-plan",
    ],
    adminOnly: false,
    children: [
      {
        id: "strategy-studio-frameworks",
        label: "Strategy Frameworks",
        route: "/strategy-studio",
        requiredAddonKey: "swot",
        requiredAddonSlugs: [
          "executive-strategy-studio",
          "strategy-studio",
          "planning",
          "swot",
          "pestel",
          "pest",
          "porters-five-forces",
          "mckinsey-7s",
          "business-model",
          "business-plan",
          "marketing-plan",
        ],
        matchPrefixes: ["/strategy-studio"],
        order: 1,
      },
      {
        id: "planning-dashboard",
        label: "Planning Dashboard",
        route: "/addons/planning/dashboard",
        requiredAddonKey: "planning",
        requiredAddonSlugs: ["executive-strategy-studio", "strategy-studio", "planning", "swot"],
        matchPrefixes: ["/addons/planning/dashboard"],
        order: 2,
      },
      {
        id: "planning-challenges",
        label: "Challenges",
        route: "/addons/planning/challenges",
        requiredAddonKey: "planning",
        requiredAddonSlugs: ["executive-strategy-studio", "strategy-studio", "planning", "swot"],
        matchPrefixes: ["/addons/planning/challenges"],
        order: 3,
      },
      {
        id: "planning-charters",
        label: "Charters",
        route: "/addons/planning/charters",
        requiredAddonKey: "planning",
        requiredAddonSlugs: ["executive-strategy-studio", "strategy-studio", "planning", "swot"],
        matchPrefixes: ["/addons/planning/charters"],
        order: 4,
      },
    ],
  },
  {
    id: "module-smart-dashboard",
    slug: "smart-dashboard",
    aliases: ["smart-dashboard", "custom-dashboard", "bi-dashboard", "double-entry-accounting-suite"],
    name: "Smart Dashboard Analytics",
    category: "Operations",
    navigationMode: "standalone_with_submenu",
    navigationLabel: "Smart Dashboard",
    navigationIcon: "ph-chart-pie",
    navigationGroup: "OPERATIONS",
    navigationOrder: 3,
    route: "/smart-dashboard",
    requiredAddonSlugs: ["smart-dashboard", "double-entry-accounting-suite"],
    adminOnly: false,
    children: [
      { id: "smart-dash-overview", label: "Executive Overview", route: "/smart-dashboard", requiredAddonKey: "smart-dashboard", order: 1 },
      { id: "smart-dash-financial", label: "Financial Analytics", route: "/smart-dashboard/financial", requiredAddonKey: "smart-dashboard", order: 2 },
      { id: "smart-dash-sales", label: "Sales & Customer", route: "/smart-dashboard/sales", requiredAddonKey: "smart-dashboard", order: 3 },
      { id: "smart-dash-operations", label: "Operational Analytics", route: "/smart-dashboard/operational", requiredAddonKey: "smart-dashboard", order: 4 },
    ],
  },
  {
    id: "module-smart-reports",
    slug: "smart-reports",
    aliases: ["smart-reports", "executive-reports", "custom-reports"],
    name: "Executive Smart Reports",
    category: "Finance",
    navigationMode: "standalone_with_submenu",
    navigationLabel: "Smart Reports",
    navigationIcon: "ph-file-text",
    navigationGroup: "FINANCE",
    navigationOrder: 4,
    route: "/smart-reports",
    requiredAddonSlugs: ["smart-reports", "double-entry-accounting-suite"],
    adminOnly: false,
    children: [
      { id: "smart-reports-catalogue", label: "Reports Catalogue", route: "/smart-reports", requiredAddonKey: "smart-reports", order: 1 },
      { id: "smart-reports-attendance", label: "Attendance Summary", route: "/smart-reports/attendance-summary", requiredAddonKey: "smart-reports", order: 2 },
      { id: "smart-reports-payroll", label: "Payroll Sheet", route: "/smart-reports/payroll-sheet", requiredAddonKey: "smart-reports", order: 3 },
      { id: "smart-reports-leave", label: "Leave Utilization", route: "/smart-reports/leave-report", requiredAddonKey: "smart-reports", order: 4 },
      { id: "smart-reports-sales", label: "Sales Invoices", route: "/smart-reports/sales-invoice", requiredAddonKey: "smart-reports", order: 5 },
      { id: "smart-reports-purchase", label: "Purchase Invoices", route: "/smart-reports/purchase-invoice", requiredAddonKey: "smart-reports", order: 6 },
      { id: "smart-reports-deals", label: "Deal Pipeline", route: "/smart-reports/deal-pipeline", requiredAddonKey: "smart-reports", order: 7 },
      { id: "smart-reports-stock", label: "Product Stock", route: "/smart-reports/product-stock", requiredAddonKey: "smart-reports", order: 8 },
      { id: "smart-reports-project", label: "Project Progress", route: "/smart-reports/project-progress", requiredAddonKey: "smart-reports", order: 9 },
    ],
  },
  // ─── Pattern 3: Standalone With Submenu (Unified Tenant AI Studio Suite) ──────
  // Consolidates AI Business Advisor, AI Assistant, AI Document, AI OCR, and AI Gateway Configuration
  {
    id: "module-ai-studio",
    slug: "unified-ai-studio",
    aliases: [
      "unified-ai-studio",
      "ai-studio",
      "ai-business-advisor",
      "business-advisor",
      "advisor",
      "ai-advisor",
      "ai-assistant",
      "ai-bot",
      "ai-document",
      "ai-docs",
      "ai-template",
      "ai-ocr",
      "ocr",
      "ai-invoice-ocr",
      "ai-configuration",
      "ai-image",
    ],
    name: "Unified Tenant AI Studio",
    category: "AI",
    navigationMode: "standalone_with_submenu",
    navigationLabel: "AI Studio",
    navigationIcon: "ph-sparkle",
    navigationGroup: "AI STUDIO",
    navigationOrder: 5,
    route: "/ai-business-advisor",
    requiredAddonSlugs: [
      "unified-ai-studio",
      "ai-studio",
      "ai-business-advisor",
      "ai-assistant",
      "ai-document",
      "ai-ocr",
      "ai-configuration",
    ],
    adminOnly: false,
    children: [
      {
        id: "ai-studio-advisor",
        label: "AI Business Advisor",
        route: "/ai-business-advisor",
        requiredAddonKey: "ai-business-advisor",
        requiredAddonSlugs: ["unified-ai-studio", "ai-studio", "ai-business-advisor"],
        matchPrefixes: ["/ai-business-advisor"],
        order: 1,
      },
      {
        id: "ai-studio-assistant",
        label: "AI Assistant",
        route: "/addons/ai-assistant/usage",
        requiredAddonKey: "ai-assistant",
        requiredAddonSlugs: ["unified-ai-studio", "ai-studio", "ai-assistant"],
        matchPrefixes: ["/ai-assistant", "/addons/ai-assistant", "/ai"],
        order: 2,
      },
      {
        id: "ai-studio-document",
        label: "AI Document Studio",
        route: "/addons/ai-document/generate",
        requiredAddonKey: "ai-document",
        requiredAddonSlugs: ["unified-ai-studio", "ai-studio", "ai-document"],
        matchPrefixes: ["/addons/ai-document", "/ai-writer"],
        order: 3,
      },
      {
        id: "ai-studio-ocr",
        label: "AI Document OCR",
        route: "/ai-ocr",
        requiredAddonKey: "ai-ocr",
        requiredAddonSlugs: ["unified-ai-studio", "ai-studio", "ai-ocr"],
        matchPrefixes: ["/ai-ocr"],
        order: 4,
      },
      {
        id: "ai-studio-configuration",
        label: "AI Gateway & Config",
        route: "/ai-configuration",
        requiredAddonKey: "ai-configuration",
        requiredAddonSlugs: [
          "unified-ai-studio",
          "ai-studio",
          "ai-business-advisor",
          "ai-assistant",
          "ai-document",
          "ai-ocr",
          "ai-configuration",
        ],
        matchPrefixes: ["/ai-configuration", "/ai-settings"],
        order: 5,
      },
    ],
  },

  // ─── Pattern 3: Standalone With Submenu (Enterprise Industrial Verticals Suite) ──
  // Consolidates Composable Vertical Pack Builder + Phase 7 Tier-1 Vertical Suites
  {
    id: "module-industrial-verticals",
    slug: "enterprise-industrial-verticals",
    aliases: [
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
    name: "Enterprise Industrial Verticals + Vertical Pack Engine",
    category: "Industry Verticals",
    navigationMode: "standalone_with_submenu",
    navigationLabel: "Industrial Verticals",
    navigationIcon: "ph-buildings",
    navigationGroup: "INDUSTRY VERTICALS",
    navigationOrder: 6,
    route: "/verticals/pack-builder",
    requiredAddonSlugs: [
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
    adminOnly: false,
    children: [
      {
        id: "verticals-pack-builder",
        label: "Vertical Pack Builder",
        route: "/verticals/pack-builder",
        requiredAddonKey: "vertical-pack-engine",
        requiredAddonSlugs: [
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
        matchPrefixes: ["/verticals/pack-builder"],
        order: 1,
      },
      {
        id: "verticals-healthcare",
        label: "Healthcare & Hospital",
        route: "/verticals/healthcare",
        requiredAddonKey: "healthcare-hospital",
        requiredAddonSlugs: [
          "enterprise-industrial-verticals",
          "vertical-pack-engine",
          "healthcare-hospital",
          "healthcare",
          "hospital",
          "pharmacy",
        ],
        matchPrefixes: ["/verticals/healthcare"],
        order: 2,
      },
      {
        id: "verticals-education",
        label: "Education & School",
        route: "/verticals/education",
        requiredAddonKey: "education-school",
        requiredAddonSlugs: [
          "enterprise-industrial-verticals",
          "vertical-pack-engine",
          "education-school",
          "education",
          "school",
        ],
        matchPrefixes: ["/verticals/education"],
        order: 3,
      },
      {
        id: "verticals-hospitality",
        label: "Hospitality, Property & Spa",
        route: "/verticals/hospitality",
        requiredAddonKey: "hospitality-hotel",
        requiredAddonSlugs: [
          "enterprise-industrial-verticals",
          "vertical-pack-engine",
          "hospitality-hotel",
          "hospitality",
          "hotel",
          "real-estate-property",
          "property",
          "beauty-spa-wellness",
          "beauty-spa",
        ],
        matchPrefixes: ["/verticals/hospitality"],
        order: 4,
      },
      {
        id: "verticals-fleet-ops",
        label: "Fleet, Logistics, Site & Legal",
        route: "/verticals/fleet-ops",
        requiredAddonKey: "fleet-garage",
        requiredAddonSlugs: [
          "enterprise-industrial-verticals",
          "vertical-pack-engine",
          "fleet-garage",
          "fleet-ops",
          "fleet",
          "logistics-courier",
          "courier",
          "construction",
          "legal-practice",
          "legal",
        ],
        matchPrefixes: ["/verticals/fleet-ops"],
        order: 5,
      },
    ],
  },

  // ─── Pattern 4: Integrated Modules (Belongs in Core Parent Menus) ─────────────
  {
    id: "integrated-biometric-sync",
    slug: "biometric-sync",
    aliases: ["biometric", "biometrics", "biometric-sync"],
    name: "Biometric Device Cloud Sync",
    category: "Integrations",
    navigationMode: "integrated",
    targetParentId: "time-attendance",
    navigationLabel: "Biometric Hardware Sync",
    navigationIcon: "ph-fingerprint",
    navigationGroup: "TENANT CONTROL",
    navigationOrder: 10,
    route: "/tenant/biometric-sync",
    requiredAddonSlugs: ["biometric-sync"],
    adminOnly: false,
  },
  {
    id: "integrated-tally-importer",
    slug: "tally-importer",
    aliases: ["tally", "tally-importer", "tally_importer", "tally-prime"],
    name: "TallyPrime XML Data Bridge",
    category: "Finance",
    navigationMode: "integrated",
    targetParentId: "finance-accounting",
    navigationLabel: "TallyPrime XML Bridge",
    navigationIcon: "ph-arrows-left-right",
    navigationGroup: "Finance",
    navigationOrder: 10,
    route: "/tally-importer",
    requiredAddonSlugs: ["tally-importer"],
    adminOnly: true,
  },
  {
    id: "integrated-okr-performance",
    slug: "okr-performance",
    aliases: ["okr", "okr-performance", "performance_okr"],
    name: "Strategic OKRs & Goal Tracking",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "hrm-performance",
    navigationLabel: "Strategic OKRs & Goals",
    navigationIcon: "ph-target",
    navigationGroup: "HRM SUITE",
    navigationOrder: 5,
    route: "/okr",
    requiredAddonSlugs: ["okr-performance"],
    adminOnly: false,
  },
  {
    id: "integrated-appraisal-cycles",
    slug: "appraisal-cycles",
    aliases: ["appraisal-cycles", "appraisals", "performance-appraisals"],
    name: "Enterprise Appraisal Cycle Engine",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "hrm-performance",
    navigationLabel: "Appraisal Cycles & 9-Box",
    navigationIcon: "ph-medal",
    navigationGroup: "HRM SUITE",
    navigationOrder: 6,
    route: "/hr/performance/appraisals",
    requiredAddonSlugs: ["appraisal-cycles"],
    adminOnly: false,
  },
  {
    id: "integrated-compensation-planning",
    slug: "compensation-planning",
    aliases: ["compensation-planning", "compensation", "increment-cycles"],
    name: "Enterprise Compensation & Increment Cycle",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "hrm-payroll",
    navigationLabel: "Compensation Planning",
    navigationIcon: "ph-trend-up",
    navigationGroup: "HRM SUITE",
    navigationOrder: 6,
    route: "/hr/payroll/compensation",
    requiredAddonSlugs: ["compensation-planning"],
    adminOnly: false,
  },
  {
    id: "integrated-preboarding-bgv",
    slug: "preboarding-bgv",
    aliases: ["preboarding-bgv", "preboarding", "candidate-kyc", "bgv"],
    name: "Pre-boarding, Candidate Portal & India KYC / BGV",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "hrm-recruitment",
    navigationLabel: "Pre-boarding & KYC/BGV",
    navigationIcon: "ph-identification-card",
    navigationGroup: "HRM SUITE",
    navigationOrder: 6,
    route: "/hr/recruitment/preboarding",
    requiredAddonSlugs: ["preboarding-bgv"],
    adminOnly: true,
  },
  {
    id: "integrated-smart-attendance",
    slug: "smart-attendance",
    aliases: ["smart-attendance", "selfie-attendance", "kiosk-attendance", "field-attendance"],
    name: "Smart Attendance (Selfie, Face Match, Field Force & Kiosk)",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "time-attendance",
    navigationLabel: "Smart Attendance & Kiosk",
    navigationIcon: "ph-scan-smiley",
    navigationGroup: "HRM SUITE",
    navigationOrder: 6,
    route: "/hr/attendance/smart",
    requiredAddonSlugs: ["smart-attendance"],
    adminOnly: false,
  },
  {
    id: "integrated-whatsapp-ess-bot",
    slug: "whatsapp-ess-bot",
    aliases: ["whatsapp-ess-bot", "whatsapp-bot", "whatsapp-ess"],
    name: "WhatsApp Self-Service Bot (ESS & Approvals)",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "hrm-communications",
    navigationLabel: "WhatsApp ESS Bot",
    navigationIcon: "ph-whatsapp-logo",
    navigationGroup: "HRM SUITE",
    navigationOrder: 6,
    route: "/hr/communications/whatsapp-bot",
    requiredAddonSlugs: ["whatsapp-ess-bot"],
    adminOnly: false,
  },
  {
    id: "integrated-engagement-suite",
    slug: "engagement-suite",
    aliases: ["engagement-suite", "engagement", "enps", "peer-kudos"],
    name: "Employee Engagement Suite (eNPS, Pulse, Social Wall & Kudos)",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "hrm-engagement",
    navigationLabel: "Engagement Suite",
    navigationIcon: "ph-heart-half",
    navigationGroup: "HRM SUITE",
    navigationOrder: 6,
    route: "/hr/engagement",
    requiredAddonSlugs: ["engagement-suite"],
    adminOnly: false,
  },
  {
    id: "integrated-benefits-admin",
    slug: "benefits-admin",
    aliases: ["benefits-admin", "benefits", "esop"],
    name: "Benefits Administration (GMC/GPA/GTL, NPS & ESOP)",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "hrm-payroll",
    navigationLabel: "Benefits, NPS & ESOP",
    navigationIcon: "ph-shield-plus",
    navigationGroup: "HRM SUITE",
    navigationOrder: 7,
    route: "/hr/benefits",
    requiredAddonSlugs: ["benefits-admin"],
    adminOnly: false,
  },
  {
    id: "integrated-posh-compliance",
    slug: "posh-compliance",
    aliases: ["posh-compliance", "posh", "statutory-calendar"],
    name: "POSH / ICC & Statutory Compliance Calendar",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "hrm-compliance",
    navigationLabel: "POSH & Statutory Calendar",
    navigationIcon: "ph-scales",
    navigationGroup: "HRM SUITE",
    navigationOrder: 7,
    route: "/hr/compliance/posh-calendar",
    requiredAddonSlugs: ["posh-compliance"],
    adminOnly: false,
  },
  {
    id: "integrated-exit-intelligence",
    slug: "exit-intelligence",
    aliases: ["exit-intelligence", "exit-2", "alumni"],
    name: "Exit 2.0 (Buyout, Exit Interviews & Alumni Network)",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "hrm-lifecycle",
    navigationLabel: "Exit 2.0 & Alumni",
    navigationIcon: "ph-arrows-counter-clockwise",
    navigationGroup: "HRM SUITE",
    navigationOrder: 7,
    route: "/hr/lifecycle/exit-intelligence",
    requiredAddonSlugs: ["exit-intelligence"],
    adminOnly: true,
  },
  {
    id: "integrated-clra-management",
    slug: "clra-management",
    aliases: ["clra-management", "clra", "contract-labour"],
    name: "Contract Labour (CLRA) Management",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "hrm-compliance",
    navigationLabel: "Contract Labour (CLRA)",
    navigationIcon: "ph-hard-hat",
    navigationGroup: "HRM SUITE",
    navigationOrder: 8,
    route: "/hr/compliance/clra",
    requiredAddonSlugs: ["clra-management"],
    adminOnly: true,
  },
  {
    id: "integrated-succession-skills",
    slug: "succession-skills",
    aliases: ["succession-skills", "succession", "skills-matrix"],
    name: "Succession Planning & Skills Matrix",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "hrm-performance",
    navigationLabel: "Succession & Skills",
    navigationIcon: "ph-crown",
    navigationGroup: "HRM SUITE",
    navigationOrder: 8,
    route: "/hr/talent/succession-skills",
    requiredAddonSlugs: ["succession-skills"],
    adminOnly: false,
  },
  {
    id: "integrated-earned-wage-access",
    slug: "earned-wage-access",
    aliases: ["earned-wage-access", "ewa", "earned-wages"],
    name: "Earned Wage Access (EWA)",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "hrm-payroll",
    navigationLabel: "Earned Wage Access (EWA)",
    navigationIcon: "ph-lightning",
    navigationGroup: "HRM SUITE",
    navigationOrder: 8,
    route: "/hr/payroll/ewa",
    requiredAddonSlugs: ["earned-wage-access"],
    adminOnly: false,
  },
  {
    id: "integrated-people-analytics-ai",
    slug: "people-analytics-ai",
    aliases: ["people-analytics-ai", "people-analytics", "flight-risk"],
    name: "People Analytics & Predictive AI Copilot",
    category: "AI",
    navigationMode: "integrated",
    targetParentId: "hrm-reports",
    navigationLabel: "People Analytics & AI",
    navigationIcon: "ph-sparkle",
    navigationGroup: "HRM SUITE",
    navigationOrder: 8,
    route: "/hr/analytics/people-ai",
    requiredAddonSlugs: ["people-analytics-ai"],
    adminOnly: false,
  },
  {
    id: "integrated-enterprise-integrations",
    slug: "enterprise-integrations",
    aliases: ["enterprise-integrations", "bank-h2h", "tally-payroll", "sso-scim"],
    name: "Enterprise Integrations Hub (Bank H2H, Tally, Zoho, SSO/SCIM)",
    category: "Integrations",
    navigationMode: "integrated",
    targetParentId: "hrm-payroll",
    navigationLabel: "Enterprise Integrations",
    navigationIcon: "ph-plugs-connected",
    navigationGroup: "HRM SUITE",
    navigationOrder: 9,
    route: "/hr/integrations/enterprise",
    requiredAddonSlugs: ["enterprise-integrations"],
    adminOnly: true,
  },
  {
    id: "integrated-plant-operations",
    slug: "plant-operations",
    aliases: ["plant-operations", "plant-ops", "canteen", "ppe-uniform"],
    name: "Plant Operations (Visitor Gate, Canteen Subsidy & PPE/Uniform)",
    category: "Operations",
    navigationMode: "integrated",
    targetParentId: "time-attendance",
    navigationLabel: "Plant Operations",
    navigationIcon: "ph-factory",
    navigationGroup: "HRM SUITE",
    navigationOrder: 9,
    route: "/hr/plant-operations",
    requiredAddonSlugs: ["plant-operations"],
    adminOnly: true,
  },
  {
    id: "integrated-asset-management",
    slug: "asset-management",
    aliases: ["assets", "asset-management", "asset_management"],
    name: "Enterprise Asset Management",
    category: "Operations",
    navigationMode: "integrated",
    targetParentId: "operations-assets",
    navigationLabel: "Enterprise Asset Management",
    navigationIcon: "ph-cube",
    navigationGroup: "Operations",
    navigationOrder: 5,
    route: "/hr/assets",
    requiredAddonSlugs: ["asset-management"],
    adminOnly: false,
  },
  {
    id: "integrated-time-tracker",
    slug: "time-tracker",
    aliases: ["time-tracker", "workload"],
    name: "Employee Time & Workload Tracker",
    category: "Operations",
    navigationMode: "integrated",
    targetParentId: "time-attendance",
    navigationLabel: "Time & Workload Tracker",
    navigationIcon: "ph-timer",
    navigationGroup: "HRM SUITE",
    navigationOrder: 11,
    route: "/hr/attendance",
    requiredAddonSlugs: ["time-tracker"],
    adminOnly: false,
  },
  {
    id: "integrated-recruitment-ats",
    slug: "recruitment-ats",
    aliases: ["recruitment-ats", "ats"],
    name: "Recruitment ATS & Pipeline",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "talent-recruitment",
    navigationLabel: "Recruitment ATS Pipeline",
    navigationIcon: "ph-user-plus",
    navigationGroup: "HRM SUITE",
    navigationOrder: 1,
    route: "/hr/recruitment",
    requiredAddonSlugs: ["recruitment-ats"],
    adminOnly: false,
  },
  {
    id: "integrated-learning-lms",
    slug: "learning-lms",
    aliases: ["learning-lms", "lms", "training"],
    name: "Learning Management System (LMS)",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "talent-learning",
    navigationLabel: "Learning Management (LMS)",
    navigationIcon: "ph-graduation-cap",
    navigationGroup: "HRM SUITE",
    navigationOrder: 1,
    route: "/training",
    requiredAddonSlugs: ["learning-lms"],
    adminOnly: false,
  },
  {
    id: "integrated-procurement",
    slug: "procurement",
    aliases: ["procurement", "purchase-orders"],
    name: "Vendor Procurement & POs",
    category: "Finance",
    navigationMode: "integrated",
    targetParentId: "finance-procurement",
    navigationLabel: "Vendor Procurement & POs",
    navigationIcon: "ph-shopping-cart",
    navigationGroup: "Finance",
    navigationOrder: 1,
    route: "/purchases",
    requiredAddonSlugs: ["procurement"],
    adminOnly: true,
  },
  {
    id: "integrated-budget-planner",
    slug: "budget-planner",
    aliases: ["budget-planner", "budgeting"],
    name: "Departmental Budget Planner",
    category: "Finance",
    navigationMode: "integrated",
    targetParentId: "finance-accounting",
    navigationLabel: "Budgets & Financial Plans",
    navigationIcon: "ph-piggy-bank",
    navigationGroup: "Finance",
    navigationOrder: 12,
    route: "/budgets",
    requiredAddonSlugs: ["budget-planner"],
    adminOnly: true,
  },
  {
    id: "integrated-multi-currency",
    slug: "multi-currency",
    aliases: ["multi-currency", "forex"],
    name: "Multi-Currency Financials",
    category: "Finance",
    navigationMode: "integrated",
    targetParentId: "finance-accounting",
    navigationLabel: "Currencies & FX",
    navigationIcon: "ph-coins",
    navigationGroup: "Finance",
    navigationOrder: 13,
    route: "/currencies",
    requiredAddonSlugs: ["multi-currency"],
    adminOnly: true,
  },

  // ─── Pattern 1: Extension-Only (Discovery & Settings Only) ────────────────────
  {
    id: "ext-marketplace",
    slug: "marketplace",
    name: "App Marketplace",
    category: "Extensions",
    navigationMode: "extension",
    navigationLabel: "App Marketplace",
    navigationIcon: "ph-storefront",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 1,
    route: "/apps/integrations/all-apps",
    requiredAddonSlugs: [],
    adminOnly: true,
  },
  {
    id: "ext-notice-board",
    slug: "notice-board",
    aliases: ["notice-board", "notices"],
    name: "Corporate Notice Board",
    category: "Communication",
    navigationMode: "extension",
    navigationLabel: "Notice Board",
    navigationIcon: "ph-megaphone",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 2,
    route: "/notice-board",
    requiredAddonSlugs: ["notice-board"],
  },
  {
    id: "ext-internal-reminders",
    slug: "internal-reminders",
    aliases: ["internal-reminders", "reminders"],
    name: "Internal Reminders",
    category: "Productivity",
    navigationMode: "extension",
    navigationLabel: "Internal Reminders",
    navigationIcon: "ph-bell-ringing",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 3,
    route: "/internal-reminders",
    requiredAddonSlugs: ["internal-reminders"],
  },
  {
    id: "ext-two-factor-auth",
    slug: "two-factor-auth",
    aliases: ["two-factor-auth", "2fa", "two_factor"],
    name: "Two-Factor Auth",
    category: "Security",
    navigationMode: "extension",
    navigationLabel: "Two-Factor Auth",
    navigationIcon: "ph-shield-check",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 4,
    route: "/profile",
    requiredAddonSlugs: ["two-factor-auth"],
  },
  {
    id: "ext-backup-restore",
    slug: "backup-restore",
    aliases: ["backup-restore", "backup", "restore"],
    name: "Backup & Restore",
    category: "Security",
    navigationMode: "extension",
    navigationLabel: "Backup & Restore",
    navigationIcon: "ph-database",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 5,
    route: "/backup-restore",
    requiredAddonSlugs: ["backup-restore"],
    adminOnly: true,
  },
  {
    id: "ext-activity-logs",
    slug: "activity-logs",
    aliases: ["activity-logs", "activity_logs", "audit-logs"],
    name: "Activity Logs",
    category: "Security",
    navigationMode: "extension",
    navigationLabel: "Activity Logs",
    navigationIcon: "ph-list-checks",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 6,
    route: "/activity-logs",
    requiredAddonSlugs: ["activity-logs"],
    adminOnly: true,
  },
  {
    id: "ext-public-api",
    slug: "public-api",
    aliases: ["public-api", "api-keys"],
    name: "Public API Keys",
    category: "Developer",
    navigationMode: "extension",
    navigationLabel: "Public API Keys",
    navigationIcon: "ph-key",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 7,
    route: "/public-api",
    requiredAddonSlugs: ["public-api"],
    adminOnly: true,
  },
  {
    id: "ext-outbound-webhooks",
    slug: "outbound-webhooks",
    aliases: ["outbound-webhooks", "webhooks", "webhook"],
    name: "Outbound Webhooks",
    category: "Developer",
    navigationMode: "extension",
    navigationLabel: "Outbound Webhooks",
    navigationIcon: "ph-webhooks-logo",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 8,
    route: "/addons/webhook/endpoints",
    requiredAddonSlugs: ["outbound-webhooks", "webhook"],
    adminOnly: true,
  },
  {
    id: "ext-sms-gateway",
    slug: "sms-gateway",
    aliases: ["sms-gateway", "sms"],
    name: "SMS Gateway",
    category: "Communication",
    navigationMode: "extension",
    navigationLabel: "SMS Gateway",
    navigationIcon: "ph-chats-circle",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 9,
    route: "/sms-gateway",
    requiredAddonSlugs: ["sms-gateway"],
    adminOnly: true,
  },
  {
    id: "ext-google-workspace",
    slug: "google-workspace",
    aliases: ["google-workspace", "google-workspace-integration", "google_workspace"],
    name: "Google Workspace",
    category: "Integrations",
    navigationMode: "extension",
    navigationLabel: "Google Workspace",
    navigationIcon: "ph-google-logo",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 10,
    route: "/google-workspace",
    requiredAddonSlugs: ["google-workspace-integration", "google-workspace"],
    adminOnly: true,
  },
  {
    id: "ext-whatsapp-alerts",
    slug: "whatsapp-alerts",
    aliases: ["whatsapp", "whatsapp-alerts", "whatsapp_alerts"],
    name: "WhatsApp Alerts",
    category: "Communications",
    navigationMode: "extension",
    navigationLabel: "WhatsApp Alerts",
    navigationIcon: "ph-whatsapp-logo",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 11,
    route: "/whatsapp-alerts",
    requiredAddonSlugs: ["whatsapp-alerts"],
    adminOnly: true,
  },
  {
    id: "ext-razorpay-gateway",
    slug: "razorpay-gateway",
    aliases: ["razorpay", "razorpay-gateway", "razorpay_gateway", "unified-payment-orchestrator"],
    name: "Razorpay Gateway",
    category: "Finance",
    navigationMode: "extension",
    navigationLabel: "Razorpay Gateway",
    navigationIcon: "ph-credit-card",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 12,
    route: "/razorpay-gateway",
    requiredAddonSlugs: ["razorpay-gateway", "unified-payment-orchestrator"],
    adminOnly: true,
  },
  {
    id: "ext-support",
    slug: "support",
    aliases: ["support", "helpdesk", "tickets", "omnichannel-messaging-helpdesk-suite"],
    name: "Internal Helpdesk & Ticket System",
    category: "Operations",
    navigationMode: "extension",
    navigationLabel: "Support Tickets",
    navigationIcon: "ph-lifebuoy",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 14,
    route: "/support",
    requiredAddonSlugs: ["support", "omnichannel-messaging-helpdesk-suite"],
    adminOnly: false,
  },
  {
    id: "ext-documents",
    slug: "documents",
    aliases: ["documents", "docs", "file-storage"],
    name: "Workforce Document Management",
    category: "Operations",
    navigationMode: "extension",
    navigationLabel: "Company Documents",
    navigationIcon: "ph-folder-simple",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 15,
    route: "/hr/documents",
    requiredAddonSlugs: ["documents"],
    adminOnly: false,
  },
  {
    id: "ext-custom-fields",
    slug: "custom-fields",
    aliases: ["custom-fields", "custom_fields"],
    name: "Enterprise Custom Fields",
    category: "Operations",
    navigationMode: "extension",
    navigationLabel: "Custom Fields",
    navigationIcon: "ph-sliders-horizontal",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 16,
    route: "/custom-fields",
    requiredAddonSlugs: ["custom-fields"],
    adminOnly: true,
  },
  {
    id: "ext-suggestion-box",
    slug: "suggestion-box",
    aliases: ["suggestion-box", "suggestions"],
    name: "Employee Suggestion Box",
    category: "Communication",
    navigationMode: "extension",
    navigationLabel: "Suggestion Box",
    navigationIcon: "ph-lightbulb",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 17,
    route: "/suggestion-box",
    requiredAddonSlugs: ["suggestion-box"],
    adminOnly: false,
  },
  {
    id: "ext-contracts",
    slug: "contracts",
    aliases: ["contracts", "contract-management", "commercial-sales-commerce-suite"],
    name: "Contract Lifecycle Management",
    category: "Operations",
    navigationMode: "extension",
    navigationLabel: "Contracts Management",
    navigationIcon: "ph-file-lock",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 18,
    route: "/hr/documents/contracts",
    requiredAddonSlugs: ["contracts", "commercial-sales-commerce-suite"],
    adminOnly: true,
  },
  {
    id: "ext-meeting-hub",
    slug: "meeting-hub",
    aliases: ["meeting-hub", "meetings", "calendar-bookings-conferencing-suite"],
    name: "Meeting Hub",
    category: "Communication",
    navigationMode: "extension",
    navigationLabel: "Meeting Hub",
    navigationIcon: "ph-video-camera",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 20.5,
    route: "/hr/meetings",
    requiredAddonSlugs: ["meeting-hub", "calendar-bookings-conferencing-suite"],
    adminOnly: false,
  },
  {
    id: "ext-request-management",
    slug: "request-management",
    aliases: ["request-management", "workflow-requests"],
    name: "Request Management",
    category: "Operations",
    navigationMode: "extension",
    navigationLabel: "Request Management",
    navigationIcon: "ph-git-pull-request",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 20.6,
    route: "/workflow-requests",
    requiredAddonSlugs: ["request-management"],
    adminOnly: false,
  },
  {
    id: "integrated-team-workload",
    slug: "team-workload",
    aliases: ["team-workload", "workload"],
    name: "Team Workload & Capacity Balancer",
    category: "Operations",
    navigationMode: "integrated",
    targetParentId: "time-attendance",
    navigationLabel: "Team Workload",
    navigationIcon: "ph-users-three",
    navigationGroup: "HRM SUITE",
    navigationOrder: 14,
    route: "/timesheets",
    requiredAddonSlugs: ["team-workload"],
    adminOnly: false,
  },
  {
    id: "integrated-training",
    slug: "training",
    aliases: ["training", "certifications"],
    name: "Employee Training & Certification",
    category: "HRM",
    navigationMode: "integrated",
    targetParentId: "talent-learning",
    navigationLabel: "Training Programs",
    navigationIcon: "ph-certificate",
    navigationGroup: "HRM SUITE",
    navigationOrder: 3,
    route: "/training",
    requiredAddonSlugs: ["training"],
    adminOnly: false,
  },
  {
    id: "ext-quickbooks",
    slug: "quickbooks",
    aliases: ["quickbooks", "quickbooks-online"],
    name: "QuickBooks Online Bridge",
    category: "Finance",
    navigationMode: "extension",
    navigationLabel: "QuickBooks Online",
    navigationIcon: "ph-arrows-left-right",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 21,
    route: "/integrations",
    requiredAddonSlugs: ["quickbooks"],
    adminOnly: true,
  },
  {
    id: "ext-xero",
    slug: "xero",
    aliases: ["xero", "xero-sync"],
    name: "Xero Cloud Accounting Sync",
    category: "Finance",
    navigationMode: "extension",
    navigationLabel: "Xero Accounting Sync",
    navigationIcon: "ph-arrows-left-right",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 22,
    route: "/integrations",
    requiredAddonSlugs: ["xero"],
    adminOnly: true,
  },
  {
    id: "ext-zatca",
    slug: "zatca",
    aliases: ["zatca", "zatca-einvoice"],
    name: "ZATCA E-Invoicing Phase 2",
    category: "Finance",
    navigationMode: "extension",
    navigationLabel: "ZATCA E-Invoicing",
    navigationIcon: "ph-shield-check",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 23,
    route: "/invoices",
    requiredAddonSlugs: ["zatca"],
    adminOnly: true,
  },
  {
    id: "ext-einvoice-eu",
    slug: "einvoice-eu",
    aliases: ["einvoice-eu", "peppol"],
    name: "EU Peppol E-Invoicing Network",
    category: "Finance",
    navigationMode: "extension",
    navigationLabel: "EU Peppol E-Invoicing",
    navigationIcon: "ph-globe",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 24,
    route: "/invoices",
    requiredAddonSlugs: ["einvoice-eu"],
    adminOnly: true,
  },
  {
    id: "ext-plaid",
    slug: "plaid",
    aliases: ["plaid", "open-banking"],
    name: "Plaid Open Banking Bridge",
    category: "Finance",
    navigationMode: "extension",
    navigationLabel: "Plaid Open Banking",
    navigationIcon: "ph-bank",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 25,
    route: "/accounting",
    requiredAddonSlugs: ["plaid"],
    adminOnly: true,
  },
  {
    id: "ext-outlook-mail",
    slug: "outlook-mail",
    aliases: ["outlook-mail"],
    name: "Outlook Mail",
    category: "Communication & Customization",
    navigationMode: "extension",
    navigationLabel: "Outlook Mail",
    navigationIcon: "ph-envelope-simple",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 26,
    route: "/email?provider=outlook",
    requiredAddonSlugs: ["outlook-mail"],
    adminOnly: false,
  },
  {
    id: "ext-zoho-mail",
    slug: "zoho-mail",
    aliases: ["zoho-mail"],
    name: "Zoho Mail",
    category: "Communication & Customization",
    navigationMode: "extension",
    navigationLabel: "Zoho Mail",
    navigationIcon: "ph-envelope-simple",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 27,
    route: "/email?provider=zoho",
    requiredAddonSlugs: ["zoho-mail"],
    adminOnly: false,
  },
  {
    id: "ext-godaddy-mail",
    slug: "godaddy-mail",
    aliases: ["godaddy-mail"],
    name: "GoDaddy Mail",
    category: "Communication & Customization",
    navigationMode: "extension",
    navigationLabel: "GoDaddy Mail",
    navigationIcon: "ph-envelope-simple",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 28,
    route: "/email?provider=godaddy",
    requiredAddonSlugs: ["godaddy-mail"],
    adminOnly: false,
  },
  {
    id: "ext-hostinger-mail",
    slug: "hostinger-mail",
    aliases: ["hostinger-mail"],
    name: "Hostinger Mail",
    category: "Communication & Customization",
    navigationMode: "extension",
    navigationLabel: "Hostinger Mail",
    navigationIcon: "ph-envelope-simple",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 29,
    route: "/email?provider=hostinger",
    requiredAddonSlugs: ["hostinger-mail"],
    adminOnly: false,
  },
  {
    id: "ext-titan-mail",
    slug: "titan-mail",
    aliases: ["titan-mail"],
    name: "Titan Mail",
    category: "Communication & Customization",
    navigationMode: "extension",
    navigationLabel: "Titan Mail",
    navigationIcon: "ph-envelope-simple",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 30,
    route: "/email?provider=titan",
    requiredAddonSlugs: ["titan-mail"],
    adminOnly: false,
  },
  {
    id: "ext-yahoo-mail",
    slug: "yahoo-mail",
    aliases: ["yahoo-mail"],
    name: "Yahoo Mail",
    category: "Communication & Customization",
    navigationMode: "extension",
    navigationLabel: "Yahoo Mail",
    navigationIcon: "ph-envelope-simple",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 31,
    route: "/email?provider=yahoo",
    requiredAddonSlugs: ["yahoo-mail"],
    adminOnly: false,
  },
  {
    id: "ext-icloud-mail",
    slug: "icloud-mail",
    aliases: ["icloud-mail"],
    name: "iCloud Mail",
    category: "Communication & Customization",
    navigationMode: "extension",
    navigationLabel: "iCloud Mail",
    navigationIcon: "ph-envelope-simple",
    navigationGroup: "EXTENSIONS & ADD-ONS",
    navigationOrder: 32,
    route: "/email?provider=icloud",
    requiredAddonSlugs: ["icloud-mail"],
    adminOnly: false,
  },
  {
    id: "integrated-financial-goal",
    slug: "financial-goal",
    aliases: ["financial-goal", "financial-targets"],
    name: "Corporate Financial Targets & Goals",
    category: "Finance",
    navigationMode: "integrated",
    targetParentId: "finance-accounting",
    navigationLabel: "Financial Goals",
    navigationIcon: "ph-trend-up",
    navigationGroup: "Finance",
    navigationOrder: 15,
    route: "/budgets",
    requiredAddonSlugs: ["financial-goal"],
    adminOnly: true,
  },
];

/**
 * Backwards compatibility exports for legacy test references
 */
export const STANDALONE_ADDON_MODULES = MASTER_ADDON_REGISTRY.filter(
  (m) => m.navigationMode === "standalone" || m.navigationMode === "standalone_with_submenu"
).map((m) => ({
  id: m.id,
  key: m.slug,
  label: m.navigationLabel,
  menuTitle: m.navigationGroup,
  icon: m.navigationIcon,
  navigationMode: m.navigationMode,
  routes: m.navigationMode === "standalone_with_submenu" && m.children ? m.children.map((c) => c.route) : [m.route],
  requiredAddonSlugs: m.requiredAddonSlugs,
  adminOnly: m.adminOnly,
  children: m.children || [],
}));

export const EXTENSION_ADDONS = MASTER_ADDON_REGISTRY.filter(
  (m) => m.navigationMode === "extension"
).map((m) => ({
  id: m.id,
  label: m.navigationLabel,
  route: m.route,
  requiredAddonKey: m.requiredAddonSlugs[0],
  adminOnly: m.adminOnly,
}));

/**
 * Validates the entire navigation registry to catch configuration errors,
 * route collisions, duplicate identifiers, and invalid parent/child links.
 */
export function validateNavigationRegistry(
  registry: MasterAddonNavDefinition[] = MASTER_ADDON_REGISTRY
): NavigationValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const seenIds = new Set<string>();
  const routeOwnership = new Map<string, string[]>();
  const defById = new Map<string, MasterAddonNavDefinition>(registry.map((d) => [d.id, d]));

  for (const def of registry) {
    // 1. Unique ID verification
    if (seenIds.has(def.id)) {
      errors.push(`Duplicate navigation ID detected: '${def.id}'`);
    }
    seenIds.add(def.id);

    // 2. Route formatting
    if (!def.route || !def.route.startsWith("/")) {
      errors.push(`Invalid route format for '${def.id}': route must start with '/' (found '${def.route}')`);
    }

    // 3. Mode-specific contract checks & circular parent reference detection
    if (def.navigationMode === "integrated") {
      if (!def.targetParentId || !def.targetParentId.trim()) {
        errors.push(`Integrated add-on '${def.id}' must specify a valid 'targetParentId'.`);
      } else {
        if (def.targetParentId === def.id || def.targetParentId === def.slug) {
          errors.push(`Circular parent reference detected for '${def.id}' -> '${def.targetParentId}'.`);
        } else {
          const visited = new Set<string>([def.id]);
          let cursor = defById.get(def.targetParentId);
          while (cursor) {
            if (visited.has(cursor.id)) {
              errors.push(`Circular parent chain detected involving '${def.id}' and '${cursor.id}'.`);
              break;
            }
            visited.add(cursor.id);
            cursor = cursor.targetParentId ? defById.get(cursor.targetParentId) : undefined;
          }
        }
      }
    }

    if (def.navigationMode === "standalone_with_submenu") {
      if (!def.children || def.children.length === 0) {
        errors.push(`Standalone submenu add-on '${def.id}' must provide at least one child item.`);
      } else {
        const seenChildIds = new Set<string>();
        for (const child of def.children) {
          if (seenChildIds.has(child.id)) {
            errors.push(`Duplicate child ID '${child.id}' inside parent '${def.id}'.`);
          }
          seenChildIds.add(child.id);

          if (!child.route || !child.route.startsWith("/")) {
            errors.push(`Invalid child route for '${child.id}': must start with '/'`);
          }
        }
      }
    }

    // 4. Conflicting route tracking (ignoring intentional shared landing pages between parent and primary child)
    if (def.navigationMode !== "integrated") {
      const existing = routeOwnership.get(def.route) || [];
      existing.push(def.id);
      routeOwnership.set(def.route, existing);
    }
  }

  // Check for route conflicts across different top-level definitions
  for (const [route, itemIds] of routeOwnership.entries()) {
    if (itemIds.length > 1) {
      warnings.push(`Shared route '${route}' used by multiple definitions: [${itemIds.join(", ")}]`);
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Resolves any raw slug or alias to its canonical catalog slug.
 */
export function resolveCanonicalSlug(slugOrAlias: string): string {
  const clean = slugOrAlias.trim().toLowerCase();
  for (const [canonical, aliases] of Object.entries(ADDON_ALIASES)) {
    if (canonical.toLowerCase() === clean || aliases.some((a) => a.toLowerCase() === clean)) {
      return canonical;
    }
  }
  for (const def of MASTER_ADDON_REGISTRY) {
    if (def.slug.toLowerCase() === clean || def.aliases?.some((a) => a.toLowerCase() === clean)) {
      return def.slug;
    }
  }
  return clean;
}

/**
 * Resolves any legacy add-on slug or alias to its grouped Unified Enterprise Suite slug.
 */
export function resolveUnifiedSuiteSlug(slugOrAlias: string): string | null {
  const clean = slugOrAlias.trim().toLowerCase();
  for (const [suiteSlug, legacySlugs] of Object.entries(UNIFIED_SUITE_SLUG_MAP)) {
    if (suiteSlug === clean || legacySlugs.some((s) => s.toLowerCase() === clean)) {
      return suiteSlug;
    }
  }
  return null;
}

/**
 * Pure evaluation function resolving standalone modules (Patterns 2 & 3)
 * for a given entitlement context.
 */
export function resolveStandaloneModules(
  isEntitled: (key: string) => boolean,
  isAdminOrSuper: boolean,
  currentPath: string,
  registry: MasterAddonNavDefinition[] = MASTER_ADDON_REGISTRY
): ResolvedStandaloneModule[] {
  const cleanCurrentPath = currentPath.split("?")[0];

  return registry
    .filter(
      (mod) =>
        mod.navigationMode === "standalone" || mod.navigationMode === "standalone_with_submenu"
    )
    .filter((mod) => {
      if (mod.adminOnly && !isAdminOrSuper) return false;
      return mod.requiredAddonSlugs.some((slug) => isEntitled(slug));
    })
    .map((mod) => {
      if (mod.navigationMode === "standalone_with_submenu" && mod.children) {
        // Pattern 3: Submenu resolution with deduplication & grouped suite entitlement check
        const seenRoutes = new Set<string>();
        const authorizedChildren: ResolvedStandaloneChild[] = [];

        const sortedChildren = [...mod.children].sort((a, b) => a.order - b.order);
        const modDirectlyEntitled = isEntitled(mod.slug);
        for (const child of sortedChildren) {
          if (seenRoutes.has(child.route)) continue;
          const childEntitled =
            modDirectlyEntitled ||
            isEntitled(child.requiredAddonKey) ||
            Boolean(child.requiredAddonSlugs?.some((slug) => isEntitled(slug)));

          if (childEntitled) {
            seenRoutes.add(child.route);
            const isChildActive =
              currentPath === child.route ||
              cleanCurrentPath === child.route ||
              Boolean(
                child.matchPrefixes?.some(
                  (prefix) =>
                    cleanCurrentPath === prefix || cleanCurrentPath.startsWith(`${prefix}/`)
                )
              );

            authorizedChildren.push({
              id: child.id,
              label: child.label,
              route: child.route,
              isActive: isChildActive,
            });
          }
        }

        const activeRoutes = authorizedChildren.map((c) => c.route);
        const activeRoute =
          authorizedChildren.some((c) => c.isActive) ||
          activeRoutes.includes(currentPath) ||
          activeRoutes.includes(cleanCurrentPath) ||
          cleanCurrentPath === mod.route ||
          cleanCurrentPath.startsWith(`${mod.route}/`);

        return {
          id: mod.id,
          key: mod.slug,
          label: mod.navigationLabel,
          menuTitle: mod.navigationGroup,
          icon: mod.navigationIcon,
          navigationMode: mod.navigationMode,
          routes: activeRoutes,
          activeRoute,
          children: authorizedChildren,
        };
      } else {
        // Pattern 2: Standalone single menu resolution
        const isActive =
          currentPath === mod.route ||
          cleanCurrentPath === mod.route ||
          cleanCurrentPath.startsWith(`${mod.route}/`);
        return {
          id: mod.id,
          key: mod.slug,
          label: mod.navigationLabel,
          menuTitle: mod.navigationGroup,
          icon: mod.navigationIcon,
          navigationMode: mod.navigationMode,
          routes: [mod.route],
          activeRoute: isActive,
          children: [],
        };
      }
    })
    .filter((mod) => mod.navigationMode === "standalone" || mod.children.length > 0);
}

/**
 * Pure evaluation function resolving integrated add-ons (Pattern 4)
 * that belong inside a specified core parent module (e.g. 'time-attendance', 'finance-accounting').
 */
export function resolveIntegratedAddons(
  isEntitled: (key: string) => boolean,
  isAdminOrSuper: boolean,
  targetParentId: string,
  currentPath: string,
  registry: MasterAddonNavDefinition[] = MASTER_ADDON_REGISTRY
): ResolvedIntegratedAddon[] {
  return registry
    .filter(
      (item) => item.navigationMode === "integrated" && item.targetParentId === targetParentId
    )
    .filter((item) => {
      if (item.adminOnly && !isAdminOrSuper) return false;
      return item.requiredAddonSlugs.some((slug) => isEntitled(slug));
    })
    .sort((a, b) => a.navigationOrder - b.navigationOrder)
    .map((item) => ({
      id: item.id,
      slug: item.slug,
      label: item.navigationLabel,
      route: item.route,
      icon: item.navigationIcon,
      isActive: currentPath === item.route,
      order: item.navigationOrder,
    }));
}

/**
 * Pure evaluation function resolving extension items (Pattern 1)
 * strictly limited to discovery and settings-only utilities.
 */
export function resolveExtensionItems(
  isEntitled: (key: string) => boolean,
  isAdminOrSuper: boolean,
  currentPath: string,
  registry: MasterAddonNavDefinition[] = MASTER_ADDON_REGISTRY
): ResolvedExtensionItem[] {
  const seenRoutes = new Set<string>();
  const items: ResolvedExtensionItem[] = [];

  const candidates = registry
    .filter((item) => item.navigationMode === "extension")
    .filter((item) => {
      if (item.adminOnly && !isAdminOrSuper) return false;
      if (item.requiredAddonSlugs.length === 0) return true; // e.g. marketplace for admins
      return item.requiredAddonSlugs.some((slug) => isEntitled(slug));
    })
    .sort((a, b) => a.navigationOrder - b.navigationOrder);

  for (const item of candidates) {
    if (seenRoutes.has(item.route)) continue;
    seenRoutes.add(item.route);
    items.push({
      id: item.id,
      label: item.navigationLabel,
      route: item.route,
      requiredAddonKey: item.requiredAddonSlugs[0],
      adminOnly: item.adminOnly,
      isActive: currentPath === item.route,
    });
  }

  return items;
}