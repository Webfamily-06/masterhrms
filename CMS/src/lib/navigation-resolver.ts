import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile, ProfileWithRoles } from "@/lib/session";
import type { NavigationItem } from "./navigation-registry";

/**
 * Standard normalized alias dictionary for add-ons and core product suites.
 * Ensures consistent entitlement resolution regardless of slug conventions.
 */
export const ADDON_ALIASES: Record<string, string[]> = {
  "woocommerce-sync": ["woocommerce", "woocommerce-sync", "woocommerce_sync", "woocommerce-hub", "woocommerce_hub"],
  "woocommerce-hub": ["woocommerce-hub", "woocommerce_hub", "woocommerce", "woocommerce-sync", "woocommerce_sync"],
  "shopify-sync": ["shopify", "shopify-sync", "shopify_sync"],
  "google-workspace-integration": ["google-workspace", "google-workspace-integration", "google_workspace"],
  "tally-importer": ["tally", "tally-importer", "tally_importer", "tally-prime"],
  "whatsapp-alerts": ["whatsapp", "whatsapp-alerts", "whatsapp_alerts"],
  "razorpay-gateway": ["razorpay", "razorpay-gateway", "razorpay_gateway"],
  "biometric-sync": ["biometric", "biometric-sync", "biometrics"],
  "okr-performance": ["okr", "okr-performance", "performance_okr"],
  "appraisal-cycles": ["appraisal-cycles", "appraisals", "performance-appraisals", "360-appraisals"],
  "compensation-planning": ["compensation-planning", "compensation", "increment-cycles", "merit-matrix"],
  "preboarding-bgv": ["preboarding-bgv", "preboarding", "candidate-kyc", "bgv"],
  "smart-attendance": ["smart-attendance", "selfie-attendance", "kiosk-attendance", "field-attendance"],
  "whatsapp-ess-bot": ["whatsapp-ess-bot", "whatsapp-bot", "whatsapp-ess"],
  "engagement-suite": ["engagement-suite", "engagement", "enps", "peer-kudos"],
  "benefits-admin": ["benefits-admin", "benefits", "insurance-gmc", "esop"],
  "posh-compliance": ["posh-compliance", "posh", "icc", "statutory-calendar"],
  "workforce-planning": ["workforce-planning", "positions", "headcount-budget", "manpower-requisition"],
  "exit-intelligence": ["exit-intelligence", "exit-2", "alumni", "notice-buyout"],
  "clra-management": ["clra-management", "clra", "contract-labour"],
  "succession-skills": ["succession-skills", "succession", "skills-matrix", "career-pathing"],
  "earned-wage-access": ["earned-wage-access", "ewa", "salary-advance", "earned-wages"],
  "people-analytics-ai": ["people-analytics-ai", "people-analytics", "flight-risk", "hr-copilot"],
  "vernacular-kiosk": ["vernacular-kiosk", "vernacular", "worker-mode", "regional-languages"],
  "enterprise-integrations": ["enterprise-integrations", "bank-h2h", "tally-payroll", "sso-scim"],
  "plant-operations": ["plant-operations", "plant-ops", "canteen", "visitor-gate", "ppe-uniform"],
  "asset-management": ["assets", "asset-management", "asset_management"],
  "swot": ["swot", "strategy-studio", "strategy"],
  "pestel": ["pestel", "strategy-studio", "strategy"],
  "porters-five-forces": ["porters-five-forces", "strategy-studio", "strategy"],
  "pest": ["pest", "strategy-studio", "strategy"],
  "mckinsey-7s": ["mckinsey-7s", "strategy-studio", "strategy"],
  "business-model": ["business-model", "strategy-studio", "strategy"],
  "business-plan": ["business-plan", "strategy-studio", "strategy"],
  "marketing-plan": ["marketing-plan", "strategy-studio", "strategy"],
  "ai-ocr": ["ai-ocr", "ocr", "ai-invoice-ocr"],
  "learning-lms": ["learning-lms", "lms", "training"],
  "procurement": ["procurement", "purchase-orders"],
  "team-workload": ["team-workload", "workload"],
  "smart-reports": ["smart-reports", "executive-reports", "custom-reports"],
  "smart-dashboard": ["smart-dashboard", "custom-dashboard", "bi-dashboard"],
  "ai-business-advisor": ["ai-business-advisor", "business-advisor", "advisor", "ai-advisor"],
  "contracts": ["contracts", "contract-management"],
  "budget-planner": ["budget-planner", "budgeting"],
  "zatca": ["zatca", "zatca-einvoice"],
  "einvoice-eu": ["einvoice-eu", "peppol"],
  "two-factor-auth": ["two-factor-auth", "2fa", "two_factor"],
  "backup-restore": ["backup-restore", "backup", "restore"],
  "activity-logs": ["activity-logs", "activity_logs", "audit-logs"],
  "internal-reminders": ["internal-reminders", "reminders"],
  "public-api": ["public-api", "api-keys"],
  "notice-board": ["notice-board", "notices"],
  "outbound-webhooks": ["outbound-webhooks", "webhooks", "webhook"],
  "webhook": ["webhook", "outbound-webhooks", "webhooks"],
  "sms-gateway": ["sms-gateway", "sms", "twilio-sms", "twilio"],
  "twilio-sms": ["twilio-sms", "sms-gateway", "sms", "twilio"],
  "crm": ["crm", "product_crm", "leads", "sales-crm"],
  "pos": ["pos", "product_pos", "commerce", "ecommerce", "inventory", "procurement", "purchases", "sales"],
  "commerce": ["commerce", "pos", "ecommerce", "e-commerce", "inventory", "procurement", "purchases", "sales", "product_pos", "product_inventory"],
  "inventory": ["inventory", "product_inventory", "stock", "commerce", "pos"],
  "projects": ["projects", "project", "product_projects", "project-management", "project-workspace"],
  "purchases": ["purchases", "procurement", "purchase-orders", "purchase", "product_purchases"],
  "sales": ["sales", "invoicing", "product_sales"],
  "finance": ["finance", "product_finance", "accounting", "product_accounting"],
  "hrms": ["hrm", "hrms", "product_hrms", "core_platform", "core-platform"],
  "suggestion-box": ["suggestion-box", "suggestions"],
  "custom-fields": ["custom-fields", "custom_fields"],
  "ai-document": ["ai-document", "ai-docs", "ai-template"],
  "ai-assistant": ["ai-assistant", "ai-bot"],
  "training": ["training", "certifications", "employee-training"],
  "support": ["support", "helpdesk", "tickets"],
  "documents": ["documents", "docs", "file-storage"],
  "quickbooks": ["quickbooks", "quickbooks-online"],
  "xero": ["xero", "xero-sync"],
  "plaid": ["plaid", "open-banking"],
  "planning": ["planning", "planning-strategy", "strategy-planning", "strategy"],
  "financial-goal": ["financial-goal", "financial-targets"],
};

/**
 * Route-to-Addon/Module map for direct route guards & search item protection
 */
export const ROUTE_ENTITLEMENT_MAP: Record<string, string> = {
  "/integrations": "woocommerce-sync",
  "/shopify": "shopify-sync",
  "/google-workspace": "google-workspace-integration",
  "/tally-importer": "tally-importer",
  "/whatsapp-alerts": "whatsapp-alerts",
  "/razorpay-gateway": "razorpay-gateway",
  "/biometric": "biometric-sync",
  "/biometric-sync": "biometric-sync",
  "/strategy-studio": "swot",
  "/swot": "swot",
  "/pestel": "pestel",
  "/learning-lms": "learning-lms",
  "/procurement": "procurement",
  "/contracts": "contracts",
  "/hr/documents/contracts": "contracts",
  "/hr/performance/appraisals": "appraisal-cycles",
  "/hr/performance/feedback": "appraisal-cycles",
  "/me/performance/appraisals": "appraisal-cycles",
  "/hr/payroll/compensation": "compensation-planning",
  "/me/payroll/revisions": "compensation-planning",
  "/hr/recruitment/preboarding": "preboarding-bgv",
  "/hr/attendance/smart": "smart-attendance",
  "/hr/attendance/kiosk": "smart-attendance",
  "/me/attendance/smart": "smart-attendance",
  "/hr/communications/whatsapp-bot": "whatsapp-ess-bot",
  "/me/whatsapp-assistant": "whatsapp-ess-bot",
  "/hr/engagement": "engagement-suite",
  "/me/engagement": "engagement-suite",
  "/hr/benefits": "benefits-admin",
  "/me/benefits": "benefits-admin",
  "/hr/compliance/posh-calendar": "posh-compliance",
  "/me/posh": "posh-compliance",
  "/hr/workforce-planning": "workforce-planning",
  "/hr/lifecycle/exit-intelligence": "exit-intelligence",
  "/hr/compliance/clra": "clra-management",
  "/hr/talent/succession-skills": "succession-skills",
  "/me/career-skills": "succession-skills",
  "/hr/payroll/ewa": "earned-wage-access",
  "/me/payroll/ewa": "earned-wage-access",
  "/hr/analytics/people-ai": "people-analytics-ai",
  "/me/vernacular": "vernacular-kiosk",
  "/hr/integrations/enterprise": "enterprise-integrations",
  "/hr/plant-operations": "plant-operations",
  "/smart-reports": "smart-reports",
  "/smart-reports/attendance-summary": "smart-reports",
  "/smart-reports/payroll-sheet": "smart-reports",
  "/smart-reports/leave-report": "smart-reports",
  "/smart-reports/sales-invoice": "smart-reports",
  "/smart-reports/purchase-invoice": "smart-reports",
  "/smart-reports/deal-pipeline": "smart-reports",
  "/smart-reports/product-stock": "smart-reports",
  "/smart-reports/project-progress": "smart-reports",
  "/smart-dashboard": "smart-dashboard",
  "/smart-dashboard/financial": "smart-dashboard",
  "/smart-dashboard/sales": "smart-dashboard",
  "/smart-dashboard/operational": "smart-dashboard",
  "/ai-business-advisor": "ai-business-advisor",
  "/budget-planner": "budget-planner",
  "/zatca": "zatca",
  "/einvoice-eu": "einvoice-eu",
  "/ai-ocr": "ai-ocr",
  "/two-factor-auth": "two-factor-auth",
  "/backup-restore": "backup-restore",
  "/activity-logs": "activity-logs",
  "/internal-reminders": "internal-reminders",
  "/public-api": "public-api",
  "/notice-board": "notice-board",
  "/outbound-webhooks": "outbound-webhooks",
  "/addons/webhook/endpoints": "outbound-webhooks",
  "/addons/webhook/events": "outbound-webhooks",
  "/addons/webhook/settings": "outbound-webhooks",
  "/addons/planning/dashboard": "planning",
  "/addons/planning/challenges": "planning",
  "/addons/planning/charters": "planning",
  "/addons/planning/charters/kanban": "planning",
  "/addons/projects": "projects",
  "/addons/projects/settings/notifications": "projects",
  "/projects/settings/notifications": "projects",
  "/me/projects": "projects",
  "/me/projects/settings/notifications": "projects",
  "/projects": "projects",
  "/tasks": "projects",
  "/task-board": "projects",
  "/addons/ai-assistant/usage": "ai-assistant",
  "/addons/ai-document/generate": "ai-document",
  "/sms-gateway": "sms-gateway",
  "/custom-fields": "custom-fields",
  "/documents": "documents",
  "/support": "support",
  "/training": "training",
  "/ai-writer": "ai-document",
  "/ai": "ai-assistant",
};

export interface EntitlementResolverContext {
  tenantId: string | null;
  isSuperAdmin: boolean;
  isWorkspaceAdmin: boolean;
  roles: string[];
  permissions: string[];
  enabledModules: string[];
  activeAddons: string[];
  serverEntitlements: Record<string, any>;
  isLoading: boolean;
  isError: boolean;
}

/**
 * Pure evaluation function for checking entitlement of a key.
 * Enforces fail-closed semantics: if loading or in error, unverified protected modules return false.
 */
export function checkEntitlementByKey(
  rawKey: string,
  context: EntitlementResolverContext
): boolean {
  if (context.isSuperAdmin) {
    return true;
  }

  // Fail-closed while loading or on error
  if (context.isLoading || context.isError || !context.tenantId) {
    return false;
  }

  const key = rawKey.trim().toLowerCase();

  // Core HRMS platform modules remain always available to tenants regardless of add-ons
  const CORE_PLATFORM_KEYS = new Set([
    "core",
    "overview",
    "settings",
    "platform",
    "core_platform",
    "hrm",
    "hrms",
  ]);
  if (CORE_PLATFORM_KEYS.has(key)) {
    return true;
  }

  // Find all candidate slugs/aliases for this key
  const candidates = new Set<string>([key]);
  for (const [canonical, aliases] of Object.entries(ADDON_ALIASES)) {
    if (canonical === key || aliases.includes(key)) {
      candidates.add(canonical);
      aliases.forEach((a) => candidates.add(a));
    }
  }

  // 1. Authoritative check against serverEntitlements if present
  for (const c of candidates) {
    const ent = context.serverEntitlements[c];
    if (ent !== undefined) {
      if (
        ent.isActive === false ||
        ent.isEnabled === false ||
        ent.isInstalled === false ||
        ent.status === "disabled" ||
        ent.status === "available_in_plan" ||
        ent.status === "not_installed" ||
        ent.status === "expired" ||
        ent.status === "revoked"
      ) {
        return false;
      }
      if (ent.isActive === true && ent.isEnabled !== false && ent.isInstalled !== false) {
        return true;
      }
    }
  }

  // 2. Check enabledModules from /api/auth/me
  for (const c of candidates) {
    if (context.enabledModules.includes(c)) {
      return true;
    }
  }

  // 3. Check activeAddons from /api/auth/me
  if (context.activeAddons.includes("*")) {
    return true;
  }
  for (const c of candidates) {
    if (context.activeAddons.includes(c)) {
      return true;
    }
  }

  return false;
}

/**
 * Pure evaluation function combining Entitlement, RBAC Permissions, and Roles.
 * Formula: Visible = valid tenant entitlement AND required role permission AND route availability
 */
export function isAccessPermitted(
  rule: {
    moduleKey?: string;
    permission?: string;
    roles?: string[];
    route?: string;
  },
  context: EntitlementResolverContext
): boolean {
  if (context.isSuperAdmin) {
    return true;
  }

  // 1. Route-based entitlement check if applicable
  if (rule.route) {
    for (const [routePrefix, requiredAddon] of Object.entries(ROUTE_ENTITLEMENT_MAP)) {
      if (rule.route === routePrefix || rule.route.startsWith(routePrefix + "/")) {
        if (!checkEntitlementByKey(requiredAddon, context)) {
          return false;
        }
      }
    }
  }

  // 2. Module/Addon Entitlement Check
  if (rule.moduleKey) {
    const isCore = ["core", "overview", "settings", "platform"].includes(rule.moduleKey);
    if (!isCore) {
      if (!checkEntitlementByKey(rule.moduleKey, context)) {
        return false;
      }
    }
  }

  // 3. Role Restriction Check
  if (rule.roles && rule.roles.length > 0) {
    const hasRole = rule.roles.some((r) => context.roles.includes(r));
    if (!hasRole && !context.isWorkspaceAdmin) {
      return false;
    }
  }

  // 4. Permission Restriction Check
  if (rule.permission) {
    const hasPerm = context.permissions.includes(rule.permission);
    if (!hasPerm && !context.isWorkspaceAdmin) {
      return false;
    }
  }

  return true;
}

/**
 * Unified, typed entitlement-aware navigation hook.
 * Shared across DreamsSidebar, PortalSidebar, Command Palette, and Route Guards.
 */
export function useNavigationResolver() {
  const { data: profile, isLoading: isProfileLoading, error: profileError } = useCurrentProfile();
  const tenantId = profile?.tenant_id || null;

  const isSuperAdmin = Boolean(
    profile?.roles?.includes("super_admin") ||
    profile?.roles?.includes("platform_admin")
  );

  const isWorkspaceAdmin = Boolean(
    profile?.roles?.includes("admin") ||
    profile?.roles?.includes("tenant_admin") ||
    profile?.roles?.includes("hr_admin") ||
    profile?.roles?.includes("hr") ||
    profile?.roles?.includes("hr-admin") ||
    profile?.workspaceRole?.name === "Workspace Admin" ||
    profile?.workspaceRole?.name === "HR Admin" ||
    profile?.workspaceRole?.name === "Admin"
  );

  // Tenant-scoped entitlement query: cache key explicitly includes tenantId to prevent leakage across workspaces
  const {
    data: serverEntitlements = {},
    isLoading: isEntitlementsLoading,
    isError: isEntitlementsError,
    refetch: refetchEntitlements,
  } = useQuery({
    queryKey: ["tenant-addon-entitlements", tenantId],
    queryFn: async () => {
      if (!tenantId) return {};
      try {
        const res = await api.get("/addons/entitlements");
        return res?.entitlements || {};
      } catch {
        return {};
      }
    },
    enabled: !!tenantId,
    staleTime: 60 * 1000,
  });

  const resolverContext = useMemo<EntitlementResolverContext>(() => {
    return {
      tenantId,
      isSuperAdmin,
      isWorkspaceAdmin,
      roles: profile?.roles || [],
      permissions: profile?.permissions || [],
      enabledModules: (profile?.enabledModules || []).map((m) => m.toLowerCase()),
      activeAddons: (profile?.activeAddons || []).map((a) => a.toLowerCase()),
      serverEntitlements,
      isLoading: isProfileLoading || (isEntitlementsLoading && !isSuperAdmin),
      isError: !!profileError || (isEntitlementsError && !isSuperAdmin),
    };
  }, [
    tenantId,
    isSuperAdmin,
    isWorkspaceAdmin,
    profile,
    isProfileLoading,
    profileError,
    serverEntitlements,
    isEntitlementsLoading,
    isEntitlementsError,
  ]);

  const isEntitled = useMemo(
    () => (key: string) => checkEntitlementByKey(key, resolverContext),
    [resolverContext]
  );

  const canAccess = useMemo(
    () =>
      (rule: { moduleKey?: string; permission?: string; roles?: string[]; route?: string }) =>
        isAccessPermitted(rule, resolverContext),
    [resolverContext]
  );

  /**
   * Filter navigation items recursively based on entitlement & permissions
   */
  const filterNavigation = useMemo(
    () =>
      (items: NavigationItem[]): NavigationItem[] => {
        return items
          .filter((item) =>
            canAccess({
              moduleKey: item.moduleKey || item.module,
              permission: item.permission,
              roles: item.roles,
              route: item.route,
            })
          )
          .map((item) => {
            if (!item.children || item.children.length === 0) {
              return item;
            }
            return {
              ...item,
              children: filterNavigation(item.children),
            };
          });
      },
    [canAccess]
  );

  /**
   * Filter command search items using entitlement rules
   */
  const filterSearchItems = useMemo(
    () =>
      <T extends { url: string; group?: string }>(items: T[]): T[] => {
        return items.filter((item) => {
          // Check route entitlement mapping
          for (const [routePrefix, addonKey] of Object.entries(ROUTE_ENTITLEMENT_MAP)) {
            if (item.url === routePrefix || item.url.startsWith(routePrefix + "/")) {
              if (!isEntitled(addonKey)) {
                return false;
              }
            }
          }

          // If group is Extensions, ensure it has a valid entitlement
          if (item.group === "Extensions" && item.url !== "/tenant/addon" && item.url !== "/tenant/addons" && item.url !== "/marketplace") {
            const mappedAddon = ROUTE_ENTITLEMENT_MAP[item.url];
            if (mappedAddon && !isEntitled(mappedAddon)) {
              return false;
            }
          }

          return true;
        });
      },
    [isEntitled]
  );

  return {
    isEntitled,
    hasEntitlement: isEntitled,
    canAccess,
    filterNavigation,
    filterSearchItems,
    context: resolverContext,
    isLoading: resolverContext.isLoading,
    isSuperAdmin,
    isWorkspaceAdmin,
    tenantId,
    refetchEntitlements,
  };
}
