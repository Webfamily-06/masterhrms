/**
 * Canonical 6 Core Application Modules & Layer-2 Add-on Parent Mapping (Frontend).
 * Mirrors server/src/lib/core-modules.ts for unified UI, sidebar, and route gating.
 */

export type CoreModuleKey = "hrms" | "crm" | "projects" | "commerce" | "finance" | "support";

export type CoreModuleDefaultMode = "default_enabled" | "plan_or_purchase";
export type SuperAdminModuleOverride = "inherit" | "force_enabled" | "force_disabled";
export type CoreModuleSource = "default" | "plan" | "purchased" | "super_admin";

export interface CoreModuleDefinition {
  key: CoreModuleKey;
  order: number;
  name: string;
  shortName: string;
  description: string;
  primaryRoute: string;
  legacyRoutes: string[];
  employeeRoute?: string;
  icon: string;
  phosphorIcon: string;
  erpModuleKeys: string[];
  aliases: string[];
  defaultMode: CoreModuleDefaultMode;
  defaultMonthlyPrice: number;
  defaultAnnualPrice: number;
  highlights: string[];
}

export interface ResolvedCoreModuleState {
  key: CoreModuleKey;
  order: number;
  name: string;
  shortName: string;
  description: string;
  primaryRoute: string;
  employeeRoute?: string;
  icon: string;
  phosphorIcon: string;
  globallyAvailable: boolean;
  defaultMode: CoreModuleDefaultMode;
  superAdminOverride: SuperAdminModuleOverride;
  entitled: boolean;
  isEnabled: boolean;
  effectiveEnabled: boolean;
  source: CoreModuleSource | "disabled_by_superadmin" | "disabled_by_tenant" | "locked_unpurchased";
  canToggle: boolean;
  canPurchase: boolean;
  monthlyPrice: number;
  annualPrice: number;
  currency: string;
  erpModuleKeys: string[];
  highlights: string[];
}

export const CORE_MODULES: CoreModuleDefinition[] = [
  {
    key: "hrms",
    order: 1,
    name: "HRMS & Payroll",
    shortName: "HRMS",
    description:
      "Complete workforce directory, attendance, shifts, leave workflows, recruitment ATS, statutory payroll & compliance.",
    primaryRoute: "/hr/dashboard",
    legacyRoutes: ["/hrm-dashboard", "/employees", "/attendance", "/leave", "/payroll"],
    employeeRoute: "/me/dashboard",
    icon: "Users",
    phosphorIcon: "ph-users-three",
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
    description:
      "Lead capture pipelines, deal Kanban, contacts & accounts directory, campaigns, quotations & customer feedback.",
    primaryRoute: "/crm-dashboard",
    legacyRoutes: ["/leads", "/deals", "/contacts", "/companies", "/pipeline", "/campaigns", "/crm"],
    icon: "Compass",
    phosphorIcon: "ph-funnel",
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
    description:
      "Unified Project Workspace with Kanban, Table & Timeline task tracking, threaded Discussions, Team Access, Files & Notifications.",
    primaryRoute: "/projects",
    legacyRoutes: ["/addons/projects", "/tasks", "/task-board", "/project-dashboard"],
    employeeRoute: "/me/projects",
    icon: "Kanban",
    phosphorIcon: "ph-kanban",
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
    description:
      "Point-of-Sale checkout terminals, multi-warehouse inventory, product catalog, sales orders, procurement & omnichannel retail.",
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
    phosphorIcon: "ph-shopping-cart",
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
    description:
      "Double-entry general ledger, invoicing, expense claims, bank reconciliation, P&L statements, cashflow & tax summaries.",
    primaryRoute: "/finance-dashboard",
    legacyRoutes: ["/accounts", "/transactions", "/invoices", "/expenses", "/bank-accounts", "/profit-loss", "/tax-summary"],
    icon: "Landmark",
    phosphorIcon: "ph-bank",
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
    description:
      "Customer and internal support ticketing, SLA policy timers, agent queues, escalation workflows & searchable knowledge base.",
    primaryRoute: "/support-dashboard",
    legacyRoutes: ["/tickets", "/knowledge-base", "/sla-management", "/support", "/helpdesk", "/help-desk-dashboard"],
    employeeRoute: "/me/support",
    icon: "HelpCircle",
    phosphorIcon: "ph-lifebuoy",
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

const ALIAS_TO_CORE_MAP = new Map<string, CoreModuleKey>();
for (const mod of CORE_MODULES) {
  ALIAS_TO_CORE_MAP.set(mod.key, mod.key);
  for (const alias of mod.aliases) {
    ALIAS_TO_CORE_MAP.set(alias.toLowerCase(), mod.key);
  }
  for (const erpKey of mod.erpModuleKeys) {
    ALIAS_TO_CORE_MAP.set(erpKey.toLowerCase(), mod.key);
  }
}

export function resolveCoreModuleKey(rawKey?: string | null): CoreModuleKey | null {
  if (!rawKey) return null;
  const cleaned = String(rawKey).trim().toLowerCase();
  if (!cleaned) return null;
  return ALIAS_TO_CORE_MAP.get(cleaned) || null;
}

export function getCoreModuleDefinition(rawKey?: string | null): CoreModuleDefinition | null {
  const key = resolveCoreModuleKey(rawKey);
  if (!key) return null;
  return CORE_MODULES.find((m) => m.key === key) || null;
}

export const ADDON_PARENT_CORE_MODULE_MAP: Record<string, CoreModuleKey | null> = {
  // HRMS & Payroll sharpeners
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
  "plant-operations": "hrms",
  "okr-performance": "hrms",
  "learning-lms": "hrms",
  training: "hrms",
  contracts: "hrms",

  // CRM & Leads sharpeners
  "google-leads": "crm",
  "whatsapp-alerts": "crm",
  "sms-gateway": "crm",
  "twilio-sms": "crm",

  // Project Management sharpeners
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

  // E-Commerce & POS sharpeners
  "woocommerce-sync": "commerce",
  "woocommerce-hub": "commerce",
  "shopify-sync": "commerce",
  "razorpay-gateway": "commerce",

  // Account & Finance sharpeners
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

  // Support & Helpdesk sharpeners
  "ai-assistant": "support",

  // Cross-cutting utilities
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

export function getAddonParentCoreModule(slug?: string | null): CoreModuleKey | null {
  if (!slug) return null;
  const cleaned = String(slug).trim().toLowerCase();
  return ADDON_PARENT_CORE_MODULE_MAP[cleaned] ?? null;
}

export const CORE_MODULE_ROUTE_PREFIXES: Array<{ prefix: string; moduleKey: CoreModuleKey }> = [
  // Projects
  { prefix: "/projects", moduleKey: "projects" },
  { prefix: "/projects/portfolio", moduleKey: "projects" },
  { prefix: "/projects/workload", moduleKey: "projects" },
  { prefix: "/projects/capacity", moduleKey: "projects" },
  { prefix: "/projects/templates", moduleKey: "projects" },
  { prefix: "/addons/projects", moduleKey: "projects" },
  { prefix: "/me/projects", moduleKey: "projects" },
  { prefix: "/customer/projects", moduleKey: "projects" },
  { prefix: "/tasks", moduleKey: "projects" },
  { prefix: "/task-board", moduleKey: "projects" },
  { prefix: "/project/", moduleKey: "projects" },
  { prefix: "/project-dashboard", moduleKey: "projects" },
  { prefix: "/project-report", moduleKey: "projects" },
  { prefix: "/project-analytics", moduleKey: "projects" },
  { prefix: "/milestones", moduleKey: "projects" },
  { prefix: "/resource-allocation", moduleKey: "projects" },
  { prefix: "/timesheets", moduleKey: "projects" },
  // CRM
  { prefix: "/crm-dashboard", moduleKey: "crm" },
  { prefix: "/leads", moduleKey: "crm" },
  { prefix: "/deals", moduleKey: "crm" },
  { prefix: "/contacts", moduleKey: "crm" },
  { prefix: "/customers", moduleKey: "crm" },
  { prefix: "/companies", moduleKey: "crm" },
  { prefix: "/pipeline", moduleKey: "crm" },
  { prefix: "/campaigns", moduleKey: "crm" },
  { prefix: "/quotations", moduleKey: "crm" },
  { prefix: "/customer-feedback", moduleKey: "crm" },
  { prefix: "/crm", moduleKey: "crm" },
  // E-Commerce & POS
  { prefix: "/pos-dashboard", moduleKey: "commerce" },
  { prefix: "/pos", moduleKey: "commerce" },
  { prefix: "/pos-orders", moduleKey: "commerce" },
  { prefix: "/inventory-dashboard", moduleKey: "commerce" },
  { prefix: "/sales-dashboard", moduleKey: "commerce" },
  { prefix: "/procurement-dashboard", moduleKey: "commerce" },
  { prefix: "/products", moduleKey: "commerce" },
  { prefix: "/suppliers", moduleKey: "commerce" },
  { prefix: "/returns", moduleKey: "commerce" },
  { prefix: "/manage-stock", moduleKey: "commerce" },
  { prefix: "/stock-adjustment", moduleKey: "commerce" },
  { prefix: "/stock-transfer", moduleKey: "commerce" },
  { prefix: "/orders", moduleKey: "commerce" },
  { prefix: "/purchases", moduleKey: "commerce" },
  { prefix: "/ecommerce", moduleKey: "commerce" },
  // Finance
  { prefix: "/finance-dashboard", moduleKey: "finance" },
  { prefix: "/accounting", moduleKey: "finance" },
  { prefix: "/accounts", moduleKey: "finance" },
  { prefix: "/transactions", moduleKey: "finance" },
  { prefix: "/invoices", moduleKey: "finance" },
  { prefix: "/expenses", moduleKey: "finance" },
  { prefix: "/budgets", moduleKey: "finance" },
  { prefix: "/financial-goals", moduleKey: "finance" },
  { prefix: "/bank-accounts", moduleKey: "finance" },
  { prefix: "/profit-loss", moduleKey: "finance" },
  { prefix: "/cashflow", moduleKey: "finance" },
  { prefix: "/tax-summary", moduleKey: "finance" },
  { prefix: "/balance-sheet", moduleKey: "finance" },
  // Support
  { prefix: "/support-dashboard", moduleKey: "support" },
  { prefix: "/help-desk-dashboard", moduleKey: "support" },
  { prefix: "/tickets", moduleKey: "support" },
  { prefix: "/knowledge-base", moduleKey: "support" },
  { prefix: "/sla-management", moduleKey: "support" },
  { prefix: "/support", moduleKey: "support" },
  { prefix: "/helpdesk", moduleKey: "support" },
  { prefix: "/me/support", moduleKey: "support" },
  // HRMS
  { prefix: "/hr/", moduleKey: "hrms" },
  { prefix: "/hrm-dashboard", moduleKey: "hrms" },
  { prefix: "/payroll-dashboard", moduleKey: "hrms" },
  { prefix: "/recruitment-dashboard", moduleKey: "hrms" },
  { prefix: "/employees", moduleKey: "hrms" },
  { prefix: "/attendance", moduleKey: "hrms" },
  { prefix: "/leave", moduleKey: "hrms" },
  { prefix: "/payroll", moduleKey: "hrms" },
  { prefix: "/recruitment", moduleKey: "hrms" },
];

export function resolveCoreModuleForRoute(pathname: string): CoreModuleKey | null {
  const clean = (pathname || "").split("?")[0].toLowerCase();
  for (const rule of CORE_MODULE_ROUTE_PREFIXES) {
    if (clean === rule.prefix || clean.startsWith(rule.prefix.endsWith("/") ? rule.prefix : `${rule.prefix}/`) || (rule.prefix.endsWith("/") && clean.startsWith(rule.prefix))) {
      return rule.moduleKey;
    }
  }
  return null;
}

/**
 * Checks whether a Core Application Module is enabled for the active user profile.
 * Super Admin is always entitled; otherwise checks `profile.coreModules` first,
 * falling back to `profile.enabledModules` (and aliases) and the module's defaultMode.
 */
export function isCoreModuleEnabled(
  profile: any,
  rawKey: CoreModuleKey | string
): boolean {
  if (!profile) return false;
  const roles: string[] = Array.isArray(profile.roles) ? profile.roles : [];
  if (
    roles.includes("super_admin") ||
    profile.workspaceRole?.name === "Super Administrator"
  ) {
    return true;
  }

  const key = resolveCoreModuleKey(rawKey);
  if (!key) return false;

  const coreModules: ResolvedCoreModuleState[] = Array.isArray(profile.coreModules)
    ? profile.coreModules
    : [];
  const state = coreModules.find((m) => m.key === key);
  if (state) {
    return Boolean(state.effectiveEnabled);
  }

  const enabledModules: string[] = Array.isArray(profile.enabledModules)
    ? profile.enabledModules
    : Array.isArray(profile.tenant?.enabledModules)
      ? profile.tenant.enabledModules
      : [];
  const def = getCoreModuleDefinition(key);
  if (enabledModules.length > 0) {
    const lowerSet = new Set(enabledModules.map((m) => String(m).toLowerCase()));
    if (lowerSet.has(key)) return true;
    if (def?.aliases.some((a) => lowerSet.has(a.toLowerCase()))) return true;
    if (def?.erpModuleKeys.some((k) => lowerSet.has(k.toLowerCase()))) return true;
    return false;
  }

  return def?.defaultMode === "default_enabled";
}
