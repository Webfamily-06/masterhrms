import { useMemo } from "react";
import { useCurrentProfile, ProfileWithRoles } from "./session";
import { ERP_MODULES } from "./erp-modules";

const RESOURCE_ALIAS_GROUPS: string[][] = [
  ["dashboard", "hrm"],
  ["attendance", "attendances", "timesheets", "attendance-regularizations", "overtimes"],
  ["shifts", "shift-swaps", "attendance-policies"],
  ["biometric", "biometric-devices"],
  ["leave", "leave-applications", "leave-types", "leave-balance", "leave-policies", "leave-encashment"],
  ["payroll", "payrolls", "payslip", "set-salary", "allowances", "allowance-types", "deductions", "deduction-types", "loans", "loan-types"],
  ["documents", "hrm-documents", "document-categories", "contracts", "acknowledgments", "employee-document-types"],
  ["recruitment", "job-postings", "candidates", "interviews", "offers", "preboarding", "referrals"],
  ["onboarding", "candidate-onboarding"],
  ["performance", "appraisals", "goals", "reviews", "feedback", "pip", "succession-skills"],
  ["training", "training-programs", "training-sessions", "certifications"],
  ["assets", "asset-types", "asset-depreciation", "asset-requests"],
  ["meetings", "events", "event-types", "meeting-rooms", "action-items"],
  ["settings", "hr-settings", "company-policies"],
  ["reports", "analytics"],
];

const RESOURCE_ALIAS_LOOKUP = new Map<string, Set<string>>();
for (const group of RESOURCE_ALIAS_GROUPS) {
  const set = new Set(group);
  for (const item of group) {
    RESOURCE_ALIAS_LOOKUP.set(item, set);
  }
}

const VIEW_EQUIVALENT_ACTIONS = new Set([
  "view",
  "view_all",
  "view_own",
  "view_calendar",
  "manage",
  "manage_all",
  "manage_own",
  "manage_status",
  "manage_response",
  "create",
  "edit",
  "delete",
  "approve",
  "run",
  "pay",
  "download",
  "export",
  "verify",
  "clock_in",
  "clock_out",
]);

const MANAGE_EQUIVALENT_ACTIONS = new Set(["manage", "manage_all"]);

export function matchesPermissionCode(
  requiredCode: string,
  grantedCodes: readonly string[] = []
): boolean {
  const req = String(requiredCode || "").toLowerCase().trim();
  if (!req) return true;

  const granted = grantedCodes.map((c) => String(c || "").toLowerCase().trim()).filter(Boolean);
  if (granted.length === 0) return false;

  if (granted.includes(req) || granted.includes("*") || granted.includes("admin")) {
    return true;
  }

  const [reqMod, reqRes, reqAct] = req.split(".");
  if (!reqMod) return false;

  if (granted.includes(`${reqMod}.*`) || granted.includes(`${reqMod}.manage`) || granted.includes(reqMod)) {
    return true;
  }

  if (!reqRes) return false;

  const equivalentResources = RESOURCE_ALIAS_LOOKUP.get(reqRes) || new Set([reqRes]);
  const isViewReq = reqAct === "view" || reqAct === "view_all" || reqAct === "view_own";
  const isManageReq = reqAct === "manage";
  const isApproveReq = reqAct === "approve" || reqAct === "manage_status";

  for (const g of granted) {
    const [gMod, gRes, gAct] = g.split(".");
    if (gMod !== reqMod) continue;
    if (!gRes || gRes === "*") return true;

    const exactResMatch = gRes === reqRes;
    const aliasResMatch = equivalentResources.has(gRes);
    if (!exactResMatch && !aliasResMatch) continue;

    if (!reqAct || gAct === reqAct || gAct === "*") return true;

    if (reqRes === "dashboard" && gRes === "dashboard" && (gAct === "manage" || gAct === "view")) {
      return true;
    }

    if (isViewReq && gAct && VIEW_EQUIVALENT_ACTIONS.has(gAct)) {
      return true;
    }
    if (isManageReq && exactResMatch && gAct && MANAGE_EQUIVALENT_ACTIONS.has(gAct)) {
      return true;
    }
    if (isApproveReq && gAct && (gAct === "approve" || gAct === "manage_status" || MANAGE_EQUIVALENT_ACTIONS.has(gAct))) {
      return true;
    }
    if (exactResMatch && gAct && MANAGE_EQUIVALENT_ACTIONS.has(gAct)) {
      return true;
    }
  }

  return false;
}

export function isSuperAdminUser(profile: ProfileWithRoles | null | undefined): boolean {
  if (!profile) return false;
  return Boolean(profile.roles?.includes("super_admin")) || profile.workspaceRole?.name === "Super Administrator";
}

export function isWorkspaceAdminUser(profile: ProfileWithRoles | null | undefined): boolean {
  if (!profile) return false;
  const roles = (profile.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  const roleName = String(profile.workspaceRole?.name || "").toLowerCase().replace(/[-_ ]/g, "");
  if (
    roles.some((r) => ["admin", "workspaceadmin", "tenantadmin", "organizationadmin", "owner"].includes(r))
  ) {
    return true;
  }
  return (
    roleName.includes("workspaceadmin") ||
    roleName.includes("tenantadmin") ||
    roleName.includes("organizationadmin") ||
    roleName === "admin" ||
    roleName.includes("owner")
  );
}

export function isHrAdminUser(profile: ProfileWithRoles | null | undefined): boolean {
  if (!profile) return false;
  const roles = (profile.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  const roleName = String(profile.workspaceRole?.name || "").toLowerCase().replace(/[-_ ]/g, "");
  return Boolean(
    roles.some((r) => ["hradmin", "hr", "hrmanager", "hradministrator", "hrexecutive", "humanresources"].includes(r)) ||
      roleName === "hr" ||
      roleName.includes("hrmanager") ||
      roleName.includes("hradmin") ||
      roleName.includes("humanresources") ||
      roleName.includes("peopleops")
  );
}

/**
 * Returns true if the user carries a Tenant-configured management/specialist custom role
 * (i.e. NOT the default self-service Employee or Client role) and holds functional workspace permissions.
 */
export function hasMappedManagementAccess(profile: ProfileWithRoles | null | undefined): boolean {
  if (!profile) return false;
  if (isSuperAdminUser(profile) || isWorkspaceAdminUser(profile) || isHrAdminUser(profile)) {
    return true;
  }

  const normalizedRoleName = String(profile.workspaceRole?.name || "")
    .toLowerCase()
    .replace(/[-_ ]/g, "");
  if (normalizedRoleName === "employee" || normalizedRoleName === "client") {
    return false;
  }

  const perms = profile.permissions || [];
  if (Boolean(profile.workspaceRole?.id) && normalizedRoleName && perms.length > 0) {
    return perms.some((p) => {
      const mod = p.split(".")[0]?.toLowerCase();
      return ["hrm", "tenant", "crm", "pos", "promotions", "inventory", "finance", "project", "support", "procurement", "analytics", "recruitment", "payroll", "assets"].includes(mod);
    });
  }

  return (profile.allowedDashboards || []).length > 0;
}

export function hasPermission(
  code: string,
  profile: ProfileWithRoles | null | undefined
): boolean {
  if (!profile) return false;
  if (isSuperAdminUser(profile)) return true;

  // Explicit user-level DENY always takes precedence over roles and grants
  const denied = Array.isArray((profile as any)?.deniedPermissions)
    ? ((profile as any).deniedPermissions as string[])
    : [];
  if (denied.length > 0 && matchesPermissionCode(code, denied)) {
    return false;
  }

  if (isWorkspaceAdminUser(profile)) return true;

  // Check if parent module is disabled in workspace (skip platform-wide general/tenant/analytics buckets)
  const moduleKey = code.split(".")[0]?.toLowerCase();
  const alwaysActiveModuleBuckets = new Set(["tenant", "general", "analytics", "core", "system"]);
  if (moduleKey && !alwaysActiveModuleBuckets.has(moduleKey) && profile.enabledModules && profile.enabledModules.length > 0) {
    const isModEnabled =
      profile.enabledModules.includes(moduleKey) ||
      (moduleKey === "hrm" && (profile.enabledModules.includes("hrms") || profile.enabledModules.includes("hrm"))) ||
      (moduleKey === "crm" && profile.enabledModules.includes("product_crm")) ||
      (moduleKey === "pos" && (profile.enabledModules.includes("pos") || profile.enabledModules.includes("product_pos") || profile.enabledModules.includes("commerce"))) ||
      (moduleKey === "promotions" && (profile.enabledModules.includes("pos") || profile.enabledModules.includes("product_pos") || profile.enabledModules.includes("commerce") || profile.enabledModules.includes("promotions"))) ||
      (moduleKey === "inventory" && (profile.enabledModules.includes("inventory") || profile.enabledModules.includes("product_inventory") || profile.enabledModules.includes("stock"))) ||
      (moduleKey === "finance" && (profile.enabledModules.includes("accounting") || profile.enabledModules.includes("finance") || profile.enabledModules.includes("product_finance"))) ||
      (moduleKey === "project" && (profile.enabledModules.includes("projects") || profile.enabledModules.includes("project")));
    if (!isModEnabled) {
      return false;
    }
  }

  const perms = profile.permissions || [];
  if (matchesPermissionCode(code, perms)) {
    return true;
  }

  // Fallback for legacy HR users whose WorkspaceRole has no granular permissions synced yet
  if (isHrAdminUser(profile) && perms.length === 0) {
    const hrPrefixes = [
      "hrm", "employee", "attendance", "leave", "payroll", "recruitment",
      "department", "designation", "shift", "holiday", "award", "warning",
      "termination", "resignation", "promotion", "overtime", "provident",
      "wfh", "document", "notice", "suggestion", "training", "performance",
      "onboarding", "offboarding", "biometric", "assets", "benefits", "compliance",
      "engagement", "approvals", "reports",
    ];
    if (hrPrefixes.some((prefix) => code.startsWith(prefix) || code.includes(prefix))) {
      return true;
    }
  }

  return false;
}

export function hasAnyPermission(
  codes: string[],
  profile: ProfileWithRoles | null | undefined
): boolean {
  if (!profile) return false;
  if (isSuperAdminUser(profile) || isWorkspaceAdminUser(profile)) return true;
  return codes.some((code) => hasPermission(code, profile));
}

export function hasAllPermissions(
  codes: string[],
  profile: ProfileWithRoles | null | undefined
): boolean {
  if (!profile) return false;
  if (isSuperAdminUser(profile) || isWorkspaceAdminUser(profile)) return true;
  return codes.every((code) => hasPermission(code, profile));
}

export function isModuleAllowed(
  moduleKey: string,
  profile: ProfileWithRoles | null | undefined
): boolean {
  if (!profile) return false;
  if (isSuperAdminUser(profile)) return true;

  const mod = ERP_MODULES.find((m) => m.key === moduleKey);
  if (!mod) return false;

  // Check workspace entitlement (supporting product aliases)
  if (profile.enabledModules && profile.enabledModules.length > 0) {
    const isEnabled =
      profile.enabledModules.includes(moduleKey) ||
      (moduleKey === "hrm" && (profile.enabledModules.includes("hrms") || profile.enabledModules.includes("hrm"))) ||
      (moduleKey === "crm" && profile.enabledModules.includes("product_crm")) ||
      (moduleKey === "pos" &&
        (profile.enabledModules.includes("pos") || profile.enabledModules.includes("product_pos") || profile.enabledModules.includes("commerce"))) ||
      (moduleKey === "promotions" &&
        (profile.enabledModules.includes("promotions") || profile.enabledModules.includes("pos") || profile.enabledModules.includes("product_pos") || profile.enabledModules.includes("commerce"))) ||
      (moduleKey === "inventory" &&
        (profile.enabledModules.includes("inventory") || profile.enabledModules.includes("product_inventory") || profile.enabledModules.includes("stock") || profile.enabledModules.includes("commerce"))) ||
      (moduleKey === "procurement" &&
        (profile.enabledModules.includes("procurement") || profile.enabledModules.includes("inventory") || profile.enabledModules.includes("commerce"))) ||
      ((moduleKey === "accounting" || moduleKey === "finance") &&
        (profile.enabledModules.includes("accounting") || profile.enabledModules.includes("finance") || profile.enabledModules.includes("product_finance"))) ||
      ((moduleKey === "project" || moduleKey === "projects") &&
        (profile.enabledModules.includes("projects") || profile.enabledModules.includes("project")));
    if (!isEnabled) {
      return false;
    }
  }

  // Check role permission
  if (isWorkspaceAdminUser(profile)) return true;
  const perms = profile.permissions || [];
  if (isHrAdminUser(profile) && moduleKey === "hrm" && perms.length === 0) return true;
  if (matchesPermissionCode(mod.permission, perms)) return true;
  if (moduleKey === "hrm" && perms.some((p) => p.startsWith("hrm."))) return true;
  return false;
}

/**
 * Platform-only routes: Strictly restricted to Platform Super Admin
 */
export const PLATFORM_ONLY_ROUTES = ["/cronjob"];

export function isPlatformOnlyRoute(pathname: string): boolean {
  if (pathname.startsWith("/super")) return true;
  return PLATFORM_ONLY_ROUTES.some((r) => pathname === r || pathname.startsWith(r + "/"));
}

/**
 * Explicitly approved shared routes: Normal routes authorized for Platform Super Admin
 * as well as authorized tenant roles.
 */
export const EXPLICIT_SHARED_ROUTES = [
  "/profile",
  "/clear-cache",
  "/system-states",
  "/ai-configuration",
  "/ai-settings",
  "/ai-writer",
  "/ai",
  "/tenant/addon",
  "/tenant/addons",
];

export function isSharedRoute(pathname: string): boolean {
  return EXPLICIT_SHARED_ROUTES.some((r) => pathname === r || pathname.startsWith(r + "/"));
}

/**
 * usePermissions - Central React hook for permission checks in components and pages
 */
export function usePermissions() {
  const { data: profile, isLoading } = useCurrentProfile();

  const isSuperAdmin = useMemo(() => isSuperAdminUser(profile), [profile]);
  const isWorkspaceAdmin = useMemo(() => isWorkspaceAdminUser(profile), [profile]);
  const isHrAdmin = useMemo(() => isHrAdminUser(profile), [profile]);
  const hasManagementAccess = useMemo(() => hasMappedManagementAccess(profile), [profile]);

  const permissions = useMemo(() => profile?.permissions || [], [profile]);
  const enabledModules = useMemo(() => profile?.enabledModules || [], [profile]);
  const allowedDashboards = useMemo(() => profile?.allowedDashboards || [], [profile]);

  const allowedModules = useMemo(() => {
    if (isLoading || !profile) return [];
    return ERP_MODULES.filter((m) => isModuleAllowed(m.key, profile));
  }, [profile, isLoading]);

  return {
    profile,
    loading: isLoading,
    workspaceRole: profile?.workspaceRole || null,
    isSuperAdmin,
    isWorkspaceAdmin,
    isHrAdmin,
    hasManagementAccess,
    permissions,
    enabledModules,
    allowedDashboards,
    allowedModules,
    can: (code: string) => hasPermission(code, profile),
    hasPermission: (code: string) => hasPermission(code, profile),
    canAny: (...codes: string[]) => hasAnyPermission(codes, profile),
    canAll: (...codes: string[]) => hasAllPermissions(codes, profile),
    canAccessModule: (key: string) => isModuleAllowed(key, profile),
  };
}
