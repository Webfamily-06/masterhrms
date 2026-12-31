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
  ["meetings", "events", "event-types", "meeting-rooms", "action-items", "calendar", "calendars"],
  ["todo", "todos", "tasks", "collaboration"],
  ["settings", "hr-settings", "company-policies"],
  ["reports", "analytics"],
];

export const DEPRECATED_PERMISSION_ALIASES: Readonly<Record<string, string>> = {
  "hr:employee:sensitive:read": "hrm.employees.view_sensitive",
  "hr:employee:sensitive:write": "hrm.employees.edit_sensitive",
  "hr:sensitive:write": "hrm.employees.edit_sensitive",
  "hr:employees:read": "hrm.employees.view",
  "hr:employees:write": "hrm.employees.edit",
  "hr:documents:verify": "hrm.documents.verify",
  "hr:documents:delete": "hrm.documents.delete",
  "documents:verify": "hrm.documents.verify",
  "documents:delete": "hrm.documents.delete",
  "hr:payroll:approve": "hrm.payroll.approve",
  "hr:payroll:run": "hrm.payroll.run",
  "hr:statutory:manage": "hrm.payroll.manage_statutory",
  "hrm.sensitive.view": "hrm.employees.view_sensitive",
  "hrm.sensitive.edit": "hrm.employees.edit_sensitive",
  "meetings.view": "hrm.meetings.view",
  "meetings.create": "hrm.meetings.create",
  "meetings.edit": "hrm.meetings.edit",
  "meetings.delete": "hrm.meetings.delete",
  "meetings.manage": "hrm.meetings.manage",
  "meetings.cancel": "hrm.meetings.cancel",
  "meetings.manage_rooms": "hrm.meetings.manage_rooms",
  "meetings.manage_attendees": "hrm.meetings.manage_attendees",
};

export function normalizeCanonicalPermissionCode(rawCode: string): string {
  const clean = String(rawCode || "").trim().toLowerCase();
  if (!clean) return "";
  if (DEPRECATED_PERMISSION_ALIASES[clean]) {
    return DEPRECATED_PERMISSION_ALIASES[clean];
  }
  if (clean.includes(":")) {
    const colonParts = clean.split(":").filter(Boolean);
    if (colonParts.length >= 3) {
      const modulePrefix = colonParts[0] === "hr" ? "hrm" : colonParts[0];
      return `${modulePrefix}.${colonParts[1]}.${colonParts.slice(2).join("_")}`;
    }
  }
  const dotParts = clean.split(".");
  if (dotParts.length === 2 && dotParts[0] === "meetings") {
    return `hrm.meetings.${dotParts[1]}`;
  }
  return clean;
}

function normalizePermissionParts(code: string): Array<[string, string, string]> {
  const clean = String(code || "").toLowerCase().trim();
  if (!clean) return [];
  const parts = clean.split(".");
  if (parts.length === 2 && parts[0] === "meetings") {
    return [
      ["meetings", "meetings", parts[1]],
      ["hrm", "meetings", parts[1]],
    ];
  }
  if (parts.length === 3 && parts[0] === "hrm" && parts[1] === "meetings") {
    return [
      ["hrm", "meetings", parts[2]],
      ["meetings", "meetings", parts[2]],
    ];
  }
  return [[parts[0] || "", parts[1] || "", parts[2] || ""]];
}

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
  const req = normalizeCanonicalPermissionCode(requiredCode);
  if (!req) return true;

  const granted = Array.from(
    new Set(
      grantedCodes
        .flatMap((c) => {
          const raw = String(c || "").toLowerCase().trim();
          const norm = normalizeCanonicalPermissionCode(raw);
          return norm && norm !== raw ? [raw, norm] : raw ? [raw] : [];
        })
        .filter(Boolean)
    )
  );
  if (granted.length === 0) return false;

  if (granted.includes(req) || granted.includes("*") || granted.includes("admin")) {
    return true;
  }

  const reqVariants = normalizePermissionParts(req);
  if (reqVariants.length === 0) return false;

  for (const [reqMod, reqRes, reqAct] of reqVariants) {
    if (!reqMod) continue;

    if (
      granted.includes(`${reqMod}.*`) ||
      granted.includes(`${reqMod}.manage`) ||
      granted.includes(`${reqMod}.manage_all`) ||
      granted.includes(reqMod)
    ) {
      return true;
    }

    if (!reqRes) continue;

    const equivalentResources = RESOURCE_ALIAS_LOOKUP.get(reqRes) || new Set([reqRes]);
    const isViewReq = reqAct === "view" || reqAct === "view_all" || reqAct === "view_own";
    const isManageReq = reqAct === "manage" || reqAct === "manage_all";
    const isApproveReq = reqAct === "approve" || reqAct === "manage_status";

    for (const g of granted) {
      for (const [gMod, gRes, gAct] of normalizePermissionParts(g)) {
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
    }
  }

  return false;
}

export function isSuperAdminUser(profile: ProfileWithRoles | null | undefined): boolean {
  if (!profile) return false;
  // P2-SA01-003: Strictly check authoritative platform super_admin role — never trust mutable workspaceRole display names.
  return Boolean(profile.roles?.includes("super_admin"));
}

export function isWorkspaceAdminUser(profile: ProfileWithRoles | null | undefined): boolean {
  if (!profile) return false;
  const roles = (profile.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  const roleName = String(profile.workspaceRole?.name || "").toLowerCase().replace(/[-_ ]/g, "");
  if (
    roles.some((r) =>
      [
        "admin",
        "administrator",
        "workspaceadmin",
        "tenantadmin",
        "organizationadmin",
        "companyadmin",
        "owner",
      ].includes(r)
    )
  ) {
    return true;
  }
  return (
    roleName.includes("workspaceadmin") ||
    roleName.includes("tenantadmin") ||
    roleName.includes("organizationadmin") ||
    roleName.includes("companyadmin") ||
    roleName === "admin" ||
    roleName === "administrator" ||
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
  if (isSuperAdminUser(profile)) return true;
  // Delegate to hasPermission so explicit user-level DENY overrides are ALWAYS honored (even for Workspace Admins)
  return codes.some((code) => hasPermission(code, profile));
}

export function hasAllPermissions(
  codes: string[],
  profile: ProfileWithRoles | null | undefined
): boolean {
  if (!profile) return false;
  if (isSuperAdminUser(profile)) return true;
  // Delegate to hasPermission so explicit user-level DENY overrides are ALWAYS honored (even for Workspace Admins)
  return codes.every((code) => hasPermission(code, profile));
}

export const DELEGATED_TENANT_ADMIN_PERMISSIONS = [
  "tenant.users.view",
  "tenant.roles.view",
  "tenant.dashboard.view",
  "tenant.billing.manage",
  "tenant.settings.manage",
  "tenant.audit-logs.view",
  "tenant.integrations.manage",
  "tenant.support.manage",
] as const;

/**
 * Resolves delegated RBAC permission(s) governing each `/tenant/*` administration hub
 * and sensitive tenant operations (`/ban-ip-address`, `/backup-restore`).
 */
export function resolveTenantHubRequiredPermissions(pathname: string): string[] | null {
  const clean = String(pathname || "").split("?")[0].replace(/\/+$/, "") || "/";
  if (clean === "/tenant/users" || clean.startsWith("/tenant/users/")) {
    return ["tenant.users.view"];
  }
  if (clean === "/tenant/roles" || clean.startsWith("/tenant/roles/")) {
    return ["tenant.roles.view"];
  }
  if (clean === "/tenant/dashboard" || clean.startsWith("/tenant/dashboard/")) {
    return ["tenant.dashboard.view"];
  }
  if (
    clean === "/tenant/billing" ||
    clean.startsWith("/tenant/billing/") ||
    clean === "/tenant/subscription" ||
    clean.startsWith("/tenant/subscription/") ||
    clean === "/tenant/plan" ||
    clean.startsWith("/tenant/plan/") ||
    clean === "/tenant/modules" ||
    clean.startsWith("/tenant/modules/") ||
    clean === "/tenant/addon" ||
    clean.startsWith("/tenant/addon/") ||
    clean === "/tenant/addons" ||
    clean.startsWith("/tenant/addons/")
  ) {
    return ["tenant.billing.manage"];
  }
  if (
    clean === "/tenant/settings" ||
    clean.startsWith("/tenant/settings/") ||
    clean === "/tenant/domain" ||
    clean.startsWith("/tenant/domain/") ||
    clean === "/tenant/domains" ||
    clean.startsWith("/tenant/domains/") ||
    clean === "/tenant/communications" ||
    clean.startsWith("/tenant/communications/") ||
    clean === "/tenant/mail-templates" ||
    clean.startsWith("/tenant/mail-templates/") ||
    clean === "/tenant/mail-settings" ||
    clean.startsWith("/tenant/mail-settings/") ||
    clean === "/tenant/hrm-setup" ||
    clean.startsWith("/tenant/hrm-setup/") ||
    clean === "/tenant/data" ||
    clean.startsWith("/tenant/data/") ||
    clean === "/tenant/files" ||
    clean.startsWith("/tenant/files/") ||
    clean === "/tenant/security" ||
    clean.startsWith("/tenant/security/") ||
    clean === "/tenant/sso" ||
    clean.startsWith("/tenant/sso/") ||
    clean === "/tenant/api-keys" ||
    clean.startsWith("/tenant/api-keys/") ||
    clean === "/tenant/backups" ||
    clean.startsWith("/tenant/backups/") ||
    clean === "/backup-restore" ||
    clean.startsWith("/backup-restore/") ||
    clean === "/ban-ip-address" ||
    clean.startsWith("/ban-ip-address/") ||
    clean === "/tenant/onboarding" ||
    clean.startsWith("/tenant/onboarding/") ||
    clean === "/onboarding" ||
    clean.startsWith("/onboarding/") ||
    clean === "/tenant/calendar" ||
    clean.startsWith("/tenant/calendar/")
  ) {
    return ["tenant.settings.manage"];
  }
  if (
    clean === "/tenant/audit-logs" ||
    clean.startsWith("/tenant/audit-logs/") ||
    clean === "/tenant/activity-logs" ||
    clean.startsWith("/tenant/activity-logs/")
  ) {
    return ["tenant.audit-logs.view"];
  }
  if (
    clean === "/tenant/integrations" ||
    clean.startsWith("/tenant/integrations/") ||
    clean === "/tenant/whatsapp-onboarding" ||
    clean.startsWith("/tenant/whatsapp-onboarding/") ||
    clean === "/tenant/biometric-sync" ||
    clean.startsWith("/tenant/biometric-sync/")
  ) {
    return ["tenant.integrations.manage"];
  }
  if (clean === "/tenant/support" || clean.startsWith("/tenant/support/")) {
    return ["tenant.support.manage"];
  }
  return null;
}

export function hasAnyDelegatedTenantAdminPermission(
  profile: ProfileWithRoles | null | undefined
): boolean {
  if (!profile) return false;
  return DELEGATED_TENANT_ADMIN_PERMISSIONS.some((perm) => hasPermission(perm, profile));
}

/**
 * Authorizes access to `/tenant/*` administration hubs (plus `/ban-ip-address`, `/backup-restore`)
 * for Platform Super Admins, Workspace/Company Admins (respecting explicit DENY overrides),
 * and delegated RBAC admins holding the specific hub's permission while blocking regular employees.
 */
export function canAccessTenantAdminRoute(
  pathname: string,
  profile: ProfileWithRoles | null | undefined
): boolean {
  if (!profile) return false;
  if (isSuperAdminUser(profile)) return true;

  const requiredPerms = resolveTenantHubRequiredPermissions(pathname);
  if (requiredPerms && requiredPerms.length > 0) {
    return hasAnyPermission(requiredPerms, profile);
  }
  return isWorkspaceAdminUser(profile);
}

/**
 * Resolves required permission codes for `/hr/*` and HRMS admin dashboard routes.
 * Used by WorkspaceShell to enforce route-level RBAC for non-ESS custom roles and explicit DENY overrides.
 */
export function resolveHrRouteRequiredPermissions(pathname: string): string[] | null {
  const clean = String(pathname || "").split("?")[0].replace(/\/+$/, "") || "/";

  // Common apps under /hr/* are governed by CommonAppRouteGuard
  if (
    clean === "/hr/chat" ||
    clean.startsWith("/hr/chat/") ||
    clean === "/hr/calendar" ||
    clean.startsWith("/hr/calendar/") ||
    clean === "/hr/todo" ||
    clean.startsWith("/hr/todo/")
  ) {
    return null;
  }

  if (clean === "/payroll-dashboard" || clean === "/hr/payroll" || clean.startsWith("/hr/payroll/")) {
    return ["hrm.payroll.view", "hrm.payrolls.view", "hrm.payroll.manage", "hrm.payrolls.manage"];
  }
  if (clean === "/hr/settings" || clean.startsWith("/hr/settings/")) {
    return ["hrm.hr-settings.view", "hrm.settings.view", "hrm.hr-settings.manage", "hrm.settings.manage"];
  }
  if (clean === "/recruitment-dashboard" || clean === "/hr/recruitment" || clean.startsWith("/hr/recruitment/")) {
    return ["hrm.recruitment.view", "hrm.recruitment.manage", "hrm.candidates.manage"];
  }
  if (clean === "/hr/employees" || clean.startsWith("/hr/employees/") || clean === "/hr/lifecycle" || clean.startsWith("/hr/lifecycle/")) {
    return ["hrm.employees.view", "hrm.employees.manage"];
  }
  if (clean === "/hr/organization" || clean.startsWith("/hr/organization/")) {
    return ["hrm.departments.view", "hrm.organization.manage", "hrm.employees.view"];
  }
  if (
    clean === "/hr/attendance" ||
    clean.startsWith("/hr/attendance/") ||
    clean === "/hr/field" ||
    clean.startsWith("/hr/field/") ||
    clean === "/biometric" ||
    clean.startsWith("/biometric/") ||
    clean === "/biometric-sync" ||
    clean.startsWith("/biometric-sync/")
  ) {
    return ["hrm.attendance.view", "hrm.attendances.view", "hrm.attendance.manage"];
  }
  if (clean === "/hr/leave" || clean.startsWith("/hr/leave/")) {
    return ["hrm.leave.view", "hrm.leaves.view", "hrm.leave-applications.view", "hrm.leave.manage"];
  }
  if (clean === "/hr/performance" || clean.startsWith("/hr/performance/")) {
    return ["hrm.performance.view", "hrm.performance.manage"];
  }
  if (clean === "/learning-analytics" || clean === "/hr/training" || clean.startsWith("/hr/training/")) {
    return ["hrm.training.view", "hrm.training.manage"];
  }
  if (clean === "/asset-dashboard" || clean === "/hr/assets" || clean.startsWith("/hr/assets/")) {
    return ["hrm.assets.view", "hrm.assets.manage"];
  }
  if (
    clean === "/hr/documents" ||
    clean.startsWith("/hr/documents/") ||
    clean === "/hr/files" ||
    clean.startsWith("/hr/files/") ||
    clean === "/hr/media" ||
    clean.startsWith("/hr/media/")
  ) {
    return ["hrm.hrm-documents.view", "hrm.documents.view", "hrm.documents.manage"];
  }
  if (clean === "/hr/meetings" || clean.startsWith("/hr/meetings/")) {
    return ["hrm.meetings.view", "meetings.view", "hrm.meetings.manage"];
  }
  if (clean === "/hr/benefits" || clean.startsWith("/hr/benefits/")) {
    return ["hrm.benefits.view", "hrm.payroll.view"];
  }
  if (clean === "/hr/compliance" || clean.startsWith("/hr/compliance/")) {
    return ["hrm.compliance.view", "hrm.hr-settings.view"];
  }
  if (clean === "/hr/plant-operations" || clean.startsWith("/hr/plant-operations/")) {
    return ["hrm.plant-operations.view", "hrm.employees.view"];
  }
  if (clean === "/hr/engagement" || clean.startsWith("/hr/engagement/")) {
    return ["hrm.awards.view", "hrm.engagement.view", "hrm.employees.view"];
  }
  if (
    clean === "/hr/reports" ||
    clean.startsWith("/hr/reports/") ||
    clean === "/hr/analytics" ||
    clean.startsWith("/hr/analytics/")
  ) {
    return ["hrm.reports.view", "hrm.analytics.view"];
  }
  if (clean === "/hr/approvals" || clean.startsWith("/hr/approvals/")) {
    return ["hrm.approvals.view", "hrm.approvals.manage", "hrm.leave.approve", "hrm.attendance.approve", "hrm.payroll.approve"];
  }
  if (clean === "/hr" || clean.startsWith("/hr/") || clean === "/hrm-dashboard" || clean === "/it-admin-dashboard") {
    return ["hrm.dashboard.view"];
  }
  return null;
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

  // Check explicit user-level DENY before role/admin grants
  const denied = Array.isArray((profile as any)?.deniedPermissions)
    ? ((profile as any).deniedPermissions as string[])
    : [];
  if (denied.length > 0 && matchesPermissionCode(mod.permission, denied)) {
    return false;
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
