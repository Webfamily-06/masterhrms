"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import type { ProfileWithRoles } from "./session";
import {
  isSuperAdminUser,
  isWorkspaceAdminUser,
  isHrAdminUser,
  hasMappedManagementAccess,
  hasPermission,
  isModuleAllowed,
} from "./permissions";

export type WorkspaceProfileMode =
  | "tenant"
  | "hr"
  | "employee"
  | "manager"
  | "pos"
  | "crm"
  | "finance"
  | "payroll"
  | "recruiter"
  | "projects"
  | "support"
  | "procurement"
  | "analytics"
  | "custom";

export interface WorkspaceRoleOption {
  id: WorkspaceProfileMode;
  roleId?: string | null;
  roleName?: string | null;
  label: string;
  shortLabel: string;
  description: string;
  route: string;
  iconClass: string;
  sidebarProfile?: "tenant" | "hr" | "manager" | "employee" | "domain";
  allowedSectionKeys?: string[];
  allowedDashboards?: string[];
  isPrimary?: boolean;
  isEmployeeSelfService?: boolean;
}

const VALID_MODES = new Set<WorkspaceProfileMode>([
  "tenant",
  "hr",
  "employee",
  "manager",
  "pos",
  "crm",
  "finance",
  "payroll",
  "recruiter",
  "projects",
  "support",
  "procurement",
  "analytics",
  "custom",
]);

const STORAGE_KEY = "hrms_profile_mode";
const CHANGE_EVENT = "hrms-profile-mode-changed";

export function getStoredProfileMode(): WorkspaceProfileMode | null {
  if (typeof window === "undefined") return null;
  try {
    const val = localStorage.getItem(STORAGE_KEY) as WorkspaceProfileMode | null;
    return val && VALID_MODES.has(val) ? val : null;
  } catch {
    return null;
  }
}

export function setStoredProfileMode(mode: WorkspaceProfileMode): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: mode }));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function isCoreEnabledForProfile(
  profile: ProfileWithRoles | null | undefined,
  coreKey: string,
  legacyAliases: string[]
): boolean {
  if (!profile) return false;
  if (isSuperAdminUser(profile)) return true;
  const coreList: Array<{ key: string; effectiveEnabled: boolean }> =
    Array.isArray((profile as any).coreModules) ? (profile as any).coreModules : [];
  const found = coreList.find((m) => m.key === coreKey);
  if (found) return Boolean(found.effectiveEnabled);
  const enabled = profile.enabledModules || (profile as any)?.tenant?.enabledModules || [];
  if (coreKey === "hrms" && enabled.length === 0) return true;
  return enabled.includes(coreKey) || legacyAliases.some((a) => enabled.includes(a));
}

function hasAnyPermPrefix(profile: ProfileWithRoles | null | undefined, prefixes: string[]): boolean {
  const perms = (profile?.permissions || []).map((p) => String(p).toLowerCase());
  const denied = new Set(
    ((profile as any)?.deniedPermissions || []).map((p: string) => String(p).toLowerCase())
  );
  return perms.some(
    (p) => !denied.has(p) && prefixes.some((prefix) => p === prefix || p.startsWith(`${prefix}.`))
  );
}

/**
 * Dynamically computes the exact list of workspace role modes available to the
 * currently authenticated user based on their live roles, assigned WorkspaceRole,
 * reporting hierarchy, permissions, and active tenant core modules.
 *
 * Persona matrix:
 * - Tenant Admin: [Tenant Mode, Employee Mode]
 * - HR Admin / HR Manager: [HR Mode, (+ any extra assigned domain roles), Employee Mode]
 * - Plain Employee: [Employee Mode] (1 mode -> switcher hidden)
 * - Employee assigned Manager / POS / CRM / Finance / Payroll / Recruiter / Projects / Support / Custom Role:
 *   Dynamically surfaces every assigned role alongside Employee Mode!
 * - External Customer / Vendor portals or Platform Super Admin (non-impersonating): [] (no switcher)
 */
export function resolveAvailableWorkspaceModes(
  profile: ProfileWithRoles | null | undefined,
  options?: { isSuperImpersonating?: boolean; isAlumniMode?: boolean }
): WorkspaceRoleOption[] {
  if (!profile || !profile.tenant_id) return [];

  if (options?.isAlumniMode || profile.isAlumniMode) {
    return [];
  }

  // PRIMARY AUTHORITATIVE SOURCE (100% Backend Role-API driven):
  // When /api/auth/me or /api/v1/workspace/bootstrap returns `workspaceModes`
  // computed from Tenant Admin's configured WorkspaceRole + RolePermissions + Overrides,
  // consume it directly without hardcoded frontend role-name guessing.
  if (Array.isArray(profile.workspaceModes)) {
    return profile.workspaceModes
      .filter((m): m is WorkspaceRoleOption => Boolean(m && m.id && VALID_MODES.has(m.id as WorkspaceProfileMode)))
      .map((m) => ({
        id: m.id as WorkspaceProfileMode,
        roleId: m.roleId ?? null,
        roleName: m.roleName ?? null,
        label: m.label,
        shortLabel: m.shortLabel,
        description: m.description,
        route: m.route,
        iconClass: m.iconClass,
        sidebarProfile: m.sidebarProfile,
        allowedSectionKeys: Array.isArray(m.allowedSectionKeys) ? m.allowedSectionKeys : undefined,
        allowedDashboards: Array.isArray(m.allowedDashboards) ? m.allowedDashboards : undefined,
        isPrimary: Boolean(m.isPrimary),
        isEmployeeSelfService: Boolean(m.isEmployeeSelfService),
      }));
  }

  const userRoles = profile.roles || [];
  const normalizedRoles = userRoles.map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  const wsRoleRaw = String(profile.workspaceRole?.name || "").trim();
  const wsRoleNorm = wsRoleRaw.toLowerCase().replace(/[-_ ]/g, "");

  const isSuper = isSuperAdminUser(profile);
  const isSuperImpersonating = Boolean(options?.isSuperImpersonating || profile.isImpersonating);
  if (isSuper && !isSuperImpersonating) {
    return [];
  }

  const isTenantAdmin = isWorkspaceAdminUser(profile) || isSuperImpersonating;
  const isHrAdmin = !isTenantAdmin && isHrAdminUser(profile);
  const hasManagement = hasMappedManagementAccess(profile);

  const isClientOnly =
    (normalizedRoles.includes("client") || normalizedRoles.includes("customer")) &&
    !isTenantAdmin &&
    !isHrAdmin &&
    !hasManagement;
  const isVendorOnly =
    (normalizedRoles.includes("vendor") || normalizedRoles.includes("supplier")) &&
    !isTenantAdmin &&
    !isHrAdmin &&
    !hasManagement &&
    !isClientOnly;

  if (isClientOnly || isVendorOnly || options?.isAlumniMode) {
    return [];
  }

  const employeeOption: WorkspaceRoleOption = {
    id: "employee",
    label: "Employee Mode",
    shortLabel: "Employee",
    description: "Personal attendance, leave, payslips & self-service",
    route: "/me/dashboard",
    iconClass: "ph-user",
  };

  // 1. Tenant Admin switches cleanly between Tenant Mode and Employee Mode
  if (isTenantAdmin) {
    return [
      {
        id: "tenant",
        label: "Tenant Mode",
        shortLabel: "Tenant",
        description: "Full organization, users, billing & workspace modules",
        route: "/tenant/dashboard",
        iconClass: "ph-buildings",
      },
      employeeOption,
    ];
  }

  const modes: WorkspaceRoleOption[] = [];
  const addUnique = (option: WorkspaceRoleOption) => {
    if (!modes.some((m) => m.id === option.id)) {
      modes.push(option);
    }
  };

  // 2. HR Admin / HR Manager
  if (isHrAdmin) {
    addUnique({
      id: "hr",
      label: "HR Mode",
      shortLabel: "HR",
      description: "People operations, attendance, leave & payroll administration",
      route: "/hr/dashboard",
      iconClass: "ph-identification-badge",
    });
  }

  // 3. Dedicated Payroll Specialist (when not full HR)
  const isPayrollSpecialist =
    !isHrAdmin &&
    (normalizedRoles.some((r) => ["payroll", "payrolladmin", "payrollmanager", "financepayroll"].includes(r)) ||
      wsRoleNorm.includes("payroll"));
  if (isPayrollSpecialist && isCoreEnabledForProfile(profile, "hrms", ["hrm", "hrms"])) {
    addUnique({
      id: "payroll",
      label: "Payroll Mode",
      shortLabel: "Payroll",
      description: "Salary runs, statutory filings & disbursements",
      route: "/hr/payroll",
      iconClass: "ph-money",
    });
  }

  // 4. Dedicated Recruiter (when not full HR)
  const isRecruiterSpecialist =
    !isHrAdmin &&
    (normalizedRoles.some((r) => ["recruiter", "talentacquisition", "recruitmentmanager"].includes(r)) ||
      wsRoleNorm.includes("recruiter") ||
      wsRoleNorm.includes("talentacquisition"));
  if (isRecruiterSpecialist && isCoreEnabledForProfile(profile, "hrms", ["hrm", "hrms"])) {
    addUnique({
      id: "recruiter",
      label: "Recruiter Mode",
      shortLabel: "Recruiting",
      description: "Jobs, candidates, interviews & offers",
      route: "/hr/recruitment",
      iconClass: "ph-user-plus",
    });
  }

  // 5. Retail / POS / Store Manager / Cashier
  const posCoreEnabled = isCoreEnabledForProfile(profile, "commerce", ["pos", "product_pos", "inventory", "ecommerce"]);
  const isCashier =
    normalizedRoles.some((r) => ["cashier", "poscashier", "tilloperator"].includes(r)) ||
    wsRoleNorm.includes("cashier");
  const isStoreManager =
    normalizedRoles.some((r) => ["storemanager", "branchmanager", "retailmanager", "posmanager", "inventorymanager"].includes(r)) ||
    wsRoleNorm.includes("storemanager") ||
    wsRoleNorm.includes("retailmanager") ||
    wsRoleNorm.includes("posmanager") ||
    wsRoleNorm.includes("inventorymanager");
  const hasPosRole =
    posCoreEnabled &&
    (isCashier ||
      isStoreManager ||
      (isModuleAllowed("pos", profile) &&
        (hasPermission("pos.terminal.view", profile) ||
          hasPermission("pos.dashboard.view", profile) ||
          hasPermission("pos.sales.view", profile) ||
          hasPermission("inventory.dashboard.view", profile))));
  if (hasPosRole) {
    addUnique({
      id: "pos",
      label: isCashier && !isStoreManager ? "POS Cashier" : "POS & Retail",
      shortLabel: "POS",
      description: isCashier && !isStoreManager ? "Register, sales & till shifts" : "POS terminal, stores, sales & inventory",
      route: isCashier && !isStoreManager ? "/sales-dashboard" : "/pos-dashboard",
      iconClass: "ph-storefront",
    });
  }

  // 6. CRM / Sales
  const crmCoreEnabled = isCoreEnabledForProfile(profile, "crm", ["crm", "product_crm"]);
  const hasCrmRole =
    crmCoreEnabled &&
    (normalizedRoles.some((r) => ["crm", "crmmanager", "salesmanager", "salesrep", "accountexecutive"].includes(r)) ||
      wsRoleNorm.includes("crm") ||
      wsRoleNorm.includes("salesmanager") ||
      (isModuleAllowed("crm", profile) &&
        (hasPermission("crm.dashboard.view", profile) ||
          hasPermission("crm.leads.view", profile) ||
          hasPermission("crm.deals.view", profile))));
  if (hasCrmRole) {
    addUnique({
      id: "crm",
      label: "CRM Mode",
      shortLabel: "CRM",
      description: "Leads, deals pipeline, proposals & campaigns",
      route: "/crm-dashboard",
      iconClass: "ph-handshake",
    });
  }

  // 7. Finance / Accounting
  const financeCoreEnabled = isCoreEnabledForProfile(profile, "finance", ["accounting", "finance", "product_finance"]);
  const hasFinanceRole =
    financeCoreEnabled &&
    (normalizedRoles.some((r) => ["finance", "financemanager", "accountant", "accounting"].includes(r)) ||
      wsRoleNorm.includes("finance") ||
      wsRoleNorm.includes("accountant") ||
      (isModuleAllowed("finance", profile) &&
        (hasPermission("finance.dashboard.view", profile) ||
          hasPermission("finance.accounts.view", profile) ||
          hasPermission("finance.invoices.view", profile))));
  if (hasFinanceRole) {
    addUnique({
      id: "finance",
      label: "Finance Mode",
      shortLabel: "Finance",
      description: "Accounting, invoices, banking & budgets",
      route: "/finance-dashboard",
      iconClass: "ph-bank",
    });
  }

  // 8. Projects Management
  const projectsCoreEnabled = isCoreEnabledForProfile(profile, "projects", ["projects", "project", "product_projects"]);
  const hasProjectsRole =
    projectsCoreEnabled &&
    (normalizedRoles.some((r) => ["projectmanager", "pm", "deliverymanager"].includes(r)) ||
      wsRoleNorm.includes("projectmanager") ||
      (hasManagement &&
        isModuleAllowed("project", profile) &&
        (hasPermission("project.projects.manage", profile) ||
          hasPermission("project.dashboard.view", profile))));
  if (hasProjectsRole && !isHrAdmin) {
    addUnique({
      id: "projects",
      label: "Projects Mode",
      shortLabel: "Projects",
      description: "Project portfolios, milestones, workload & timesheets",
      route: "/project-dashboard",
      iconClass: "ph-kanban",
    });
  }

  // 9. Customer Support / Helpdesk
  const supportCoreEnabled = isCoreEnabledForProfile(profile, "support", ["support", "helpdesk"]);
  const hasSupportRole =
    supportCoreEnabled &&
    (normalizedRoles.some((r) => ["support", "supportagent", "helpdesk", "supportmanager"].includes(r)) ||
      wsRoleNorm.includes("support") ||
      wsRoleNorm.includes("helpdesk") ||
      (hasManagement &&
        isModuleAllowed("support", profile) &&
        (hasPermission("support.dashboard.view", profile) ||
          hasPermission("support.tickets.manage", profile))));
  if (hasSupportRole && !isHrAdmin) {
    addUnique({
      id: "support",
      label: "Support Mode",
      shortLabel: "Support",
      description: "Customer tickets, SLAs & knowledge base",
      route: "/support-dashboard",
      iconClass: "ph-lifebuoy",
    });
  }

  // 10. People Manager (Direct Reports, Manager Delegation, or Manager Role)
  const extProfile = profile as any;
  const isPeopleManager =
    !isHrAdmin &&
    (normalizedRoles.some((r) => ["manager", "teamlead", "departmenthead", "departmentmanager", "linemanager"].includes(r)) ||
      wsRoleNorm === "manager" ||
      wsRoleNorm.includes("teamlead") ||
      wsRoleNorm.includes("departmenthead") ||
      Boolean(extProfile?.hasDirectReports) ||
      Number(extProfile?.directReportsCount || 0) > 0 ||
      Boolean(extProfile?.hasManagerDelegation) ||
      hasAnyPermPrefix(profile, ["manager"]));
  if (isPeopleManager) {
    addUnique({
      id: "manager",
      label: "Manager Mode",
      shortLabel: "Manager",
      description: "Team approvals, direct reports, attendance & 1:1s",
      route: "/me/team",
      iconClass: "ph-users-four",
    });
  }

  // 11. Any other Custom Tenant WorkspaceRole with management permissions
  if (modes.length === 0 && hasManagement && wsRoleRaw && !["employee", "staff", "user"].includes(wsRoleNorm)) {
    const shortCustom = wsRoleRaw.length > 14 ? `${wsRoleRaw.slice(0, 13)}…` : wsRoleRaw;
    addUnique({
      id: "custom",
      label: wsRoleRaw,
      shortLabel: shortCustom,
      description: `${wsRoleRaw} workspace modules & dashboards`,
      route: profile.allowedDashboards?.[0] || "/hr/dashboard",
      iconClass: "ph-briefcase",
    });
  }

  // Every internal member always has Employee Self-Service mode
  addUnique(employeeOption);

  return modes;
}

/**
 * Infers which mode matches an explicit route prefix (if the user has that mode).
 */
export function inferModeFromPath(
  currentPath: string,
  availableModes: WorkspaceRoleOption[]
): WorkspaceProfileMode | null {
  if (!availableModes.length) return null;
  const has = (id: WorkspaceProfileMode) => availableModes.some((m) => m.id === id);

  if (currentPath === "/tenant" || currentPath.startsWith("/tenant/")) {
    if (has("tenant")) return "tenant";
  }

  if (currentPath === "/me/team" || currentPath.startsWith("/me/team/") || currentPath === "/manager-hub" || currentPath.startsWith("/manager-hub/")) {
    if (has("manager")) return "manager";
  }

  if (currentPath === "/me" || currentPath.startsWith("/me/")) {
    if (has("employee")) return "employee";
  }

  if (currentPath === "/hr/payroll" || currentPath.startsWith("/hr/payroll/") || currentPath === "/payroll-dashboard") {
    if (has("payroll")) return "payroll";
    if (has("hr")) return "hr";
    if (has("tenant")) return "tenant";
  }

  if (currentPath === "/hr/recruitment" || currentPath.startsWith("/hr/recruitment/") || currentPath === "/recruitment-dashboard") {
    if (has("recruiter")) return "recruiter";
    if (has("hr")) return "hr";
    if (has("tenant")) return "tenant";
  }

  if (currentPath === "/hr" || currentPath.startsWith("/hr/") || currentPath === "/hrm-dashboard") {
    if (has("hr")) return "hr";
    if (has("tenant")) return "tenant";
  }

  if (
    !has("tenant") &&
    has("pos") &&
    ["/pos", "/pos-dashboard", "/sales-dashboard", "/inventory-dashboard", "/products", "/purchases", "/store", "/transfers", "/adjustments", "/stock-takes", "/suppliers", "/promotions"].some(
      (p) => currentPath === p || currentPath.startsWith(`${p}/`)
    )
  ) {
    return "pos";
  }

  if (
    !has("tenant") &&
    has("crm") &&
    ["/crm", "/crm-dashboard", "/deals", "/deals-dashboard", "/leads", "/leads-dashboard", "/pipeline", "/proposals", "/campaigns", "/companies"].some(
      (p) => currentPath === p || currentPath.startsWith(`${p}/`)
    )
  ) {
    return "crm";
  }

  if (
    !has("tenant") &&
    has("finance") &&
    ["/finance-dashboard", "/accounting", "/budgets", "/taxes", "/currencies", "/recurring-invoices"].some(
      (p) => currentPath === p || currentPath.startsWith(`${p}/`)
    )
  ) {
    return "finance";
  }

  if (
    !has("tenant") &&
    has("projects") &&
    ["/project-dashboard", "/projects", "/milestones", "/timesheets", "/resource-allocation", "/project-analytics", "/project-report"].some(
      (p) => currentPath === p || currentPath.startsWith(`${p}/`)
    )
  ) {
    return "projects";
  }

  if (
    !has("tenant") &&
    has("support") &&
    ["/support-dashboard", "/tickets", "/knowledge-base", "/sla-management", "/ticket-reports"].some(
      (p) => currentPath === p || currentPath.startsWith(`${p}/`)
    )
  ) {
    return "support";
  }

  if (
    !has("tenant") &&
    has("procurement") &&
    ["/procurement-dashboard", "/purchases", "/suppliers", "/purchase-orders"].some(
      (p) => currentPath === p || currentPath.startsWith(`${p}/`)
    )
  ) {
    return "procurement";
  }

  if (
    !has("tenant") &&
    has("analytics") &&
    ["/analytics", "/smart-dashboard", "/smart-reports"].some(
      (p) => currentPath === p || currentPath.startsWith(`${p}/`)
    )
  ) {
    return "analytics";
  }

  // Dynamic match against any Role-API provided mode route (e.g. custom roles)
  const exactRouteMode = availableModes.find(
    (m) => m.route && (currentPath === m.route || currentPath.startsWith(`${m.route}/`))
  );
  if (exactRouteMode) {
    return exactRouteMode.id;
  }

  return null;
}

/**
 * Resolves the active UI profile mode based on route prefix first, then persisted
 * preference (if still valid for this user's current roles), then the user's primary mode.
 */
export function resolveEffectiveProfileMode(
  currentPath: string,
  storedMode: WorkspaceProfileMode | null,
  availableModes: WorkspaceRoleOption[]
): WorkspaceProfileMode {
  const defaultMode: WorkspaceProfileMode = availableModes[0]?.id || "employee";
  const pathMode = inferModeFromPath(currentPath, availableModes);
  if (pathMode) {
    return pathMode;
  }
  if (availableModes.length <= 1) {
    return defaultMode;
  }
  if (storedMode && availableModes.some((m) => m.id === storedMode)) {
    return storedMode;
  }
  return defaultMode;
}

/**
 * Reactive hook that keeps the active dynamic Workspace Role Mode synchronized
 * across Sidebar, Topbar, and Profile Dropdown components.
 */
export function useWorkspaceProfileMode(
  currentPath: string,
  profileOrCanSwitch: ProfileWithRoles | null | undefined | boolean,
  options?: { isSuperImpersonating?: boolean; isAlumniMode?: boolean } | WorkspaceProfileMode
): {
  profileMode: WorkspaceProfileMode;
  setProfileMode: (mode: WorkspaceProfileMode) => void;
  availableModes: WorkspaceRoleOption[];
  activeRoleOption: WorkspaceRoleOption | null;
  canSwitchMode: boolean;
} {
  const [storedMode, setStoredMode] = useState<WorkspaceProfileMode | null>(() => getStoredProfileMode());

  const availableModes = useMemo<WorkspaceRoleOption[]>(() => {
    // Backwards compatibility if any external caller still invokes legacy boolean signature
    if (typeof profileOrCanSwitch === "boolean") {
      if (!profileOrCanSwitch) return [];
      return [
        {
          id: "hr",
          label: "HR Mode",
          shortLabel: "HR",
          description: "HR management workspace",
          route: "/hr/dashboard",
          iconClass: "ph-identification-badge",
        },
        {
          id: "employee",
          label: "Employee Mode",
          shortLabel: "Employee",
          description: "Personal self-service workspace",
          route: "/me/dashboard",
          iconClass: "ph-user",
        },
      ];
    }
    const opts = typeof options === "object" && options !== null ? options : undefined;
    return resolveAvailableWorkspaceModes(profileOrCanSwitch, opts);
  }, [profileOrCanSwitch, options]);

  const canSwitchMode = availableModes.length > 1;

  useEffect(() => {
    const sync = () => setStoredMode(getStoredProfileMode());
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<WorkspaceProfileMode>).detail;
      if (detail && VALID_MODES.has(detail)) {
        setStoredMode(detail);
      } else {
        sync();
      }
    };
    window.addEventListener("storage", sync);
    window.addEventListener(CHANGE_EVENT, onCustom);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(CHANGE_EVENT, onCustom);
    };
  }, []);

  // Automatically align persisted preference when navigating into an explicit portal route
  useEffect(() => {
    if (!canSwitchMode) return;
    const inferred = inferModeFromPath(currentPath, availableModes);
    if (inferred && storedMode !== inferred) {
      setStoredProfileMode(inferred);
    }
  }, [currentPath, canSwitchMode, availableModes, storedMode]);

  const setProfileMode = useCallback((mode: WorkspaceProfileMode) => {
    setStoredProfileMode(mode);
    setStoredMode(mode);
  }, []);

  const profileMode = resolveEffectiveProfileMode(currentPath, storedMode, availableModes);
  const activeRoleOption =
    availableModes.find((m) => m.id === profileMode) || availableModes[0] || null;

  return {
    profileMode,
    setProfileMode,
    availableModes,
    activeRoleOption,
    canSwitchMode,
  };
}
