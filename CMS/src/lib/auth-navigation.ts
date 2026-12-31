/**
 * Role-Based Portal Redirection & Navigation Engine
 * Resolves the authenticated user's landing page based on verified server-side roles.
 */

export function extractRolesFromToken(token?: string | null): { roles: string[]; permissions?: string[]; isImpersonating?: boolean } {
  if (!token) return { roles: [], permissions: [] };
  try {
    const parts = token.split(".");
    if (parts.length < 2) return { roles: [], permissions: [] };
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    const payload = JSON.parse(jsonPayload);
    return {
      roles: Array.isArray(payload.roles) ? payload.roles : [],
      permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
      isImpersonating: Boolean(payload.isImpersonating),
    };
  } catch {
    return { roles: [], permissions: [] };
  }
}

export function isSafeRelativeUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  if (!url.startsWith("/") || url.startsWith("//") || url.startsWith("/\\")) {
    return false;
  }
  if (url.includes("\\") || url.includes("://")) {
    return false;
  }
  try {
    const parsed = new URL(url, "http://localhost");
    return parsed.origin === "http://localhost" && parsed.pathname.startsWith("/");
  } catch {
    return false;
  }
}

export function resolveDefaultRoute(
  roles: string[] = [],
  redirect?: string | null,
  options?: { isImpersonating?: boolean; workspaceRoleName?: string | null }
): string {
  const normalized = roles.map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  const wsRoleNorm = String(options?.workspaceRoleName || "").toLowerCase().replace(/[-_ ]/g, "");
  const allRoleTokens = wsRoleNorm ? [...normalized, wsRoleNorm] : normalized;
  const isSuperAdmin = roles.includes("super_admin") || normalized.includes("superadmin");
  const isTenantAdmin =
    isSuperAdmin ||
    allRoleTokens.some((r) =>
      ["admin", "tenantadmin", "workspaceadmin", "organizationadmin", "owner"].includes(r)
    );
  const isHrAdmin =
    isTenantAdmin ||
    allRoleTokens.some((r) => ["hradmin", "hr", "hrmanager", "hradministrator"].includes(r));
  const isStoreManager =
    !isTenantAdmin &&
    allRoleTokens.some((r) =>
      ["storemanager", "branchmanager", "retailmanager", "posmanager", "inventorymanager"].includes(r)
    );
  const isCashier =
    !isTenantAdmin &&
    !isStoreManager &&
    allRoleTokens.some((r) => ["cashier", "poscashier", "tilloperator"].includes(r));
  const isRecruiter = allRoleTokens.some((r) => ["recruiter", "talentacquisition", "recruitmentmanager"].includes(r));
  const isPayrollRole = allRoleTokens.some((r) => ["payroll", "payrolladmin", "payrollmanager", "financepayroll"].includes(r));
  const isPeopleManager =
    !isTenantAdmin &&
    !isHrAdmin &&
    !isStoreManager &&
    !isCashier &&
    allRoleTokens.some((r) => ["manager", "teamlead", "departmenthead", "linemanager"].includes(r));
  const isCustomerRole = !isTenantAdmin && !isHrAdmin && allRoleTokens.some((r) => ["customer", "client"].includes(r));
  const isVendorRole = !isTenantAdmin && !isHrAdmin && allRoleTokens.some((r) => ["vendor", "supplier"].includes(r));
  const hasCustomRole = normalized.some(
    (r) => !["employee", "staff", "manager", "client", "customer", "vendor", "supplier", "user"].includes(r)
  );
  const isEmployee = (normalized.includes("employee") || normalized.includes("staff") || roles.length === 0) && !hasCustomRole && !isCustomerRole && !isVendorRole;

  // Resolve authorized landing page based on role hierarchy
  const defaultLanding = isSuperAdmin
    ? "/super"
    : isTenantAdmin
    ? "/tenant/dashboard"
    : isCashier
    ? "/sales-dashboard"
    : isStoreManager
    ? "/pos-dashboard"
    : isCustomerRole
    ? "/customer/dashboard"
    : isVendorRole
    ? "/vendor/dashboard"
    : isHrAdmin || hasCustomRole
    ? "/hr/dashboard"
    : isRecruiter
    ? "/hr/recruitment/dashboard"
    : isPayrollRole
    ? "/hr/payroll/dashboard"
    : isPeopleManager
    ? "/me/team"
    : "/me/dashboard";

  // If super admin is impersonating a tenant, preserve requested workspace route or land on /tenant/dashboard
  const isImpersonating =
    options?.isImpersonating ??
    (typeof window !== "undefined" && localStorage.getItem("hrms_impersonation_active") === "true");

  if (isImpersonating) {
    if (
      redirect &&
      isSafeRelativeUrl(redirect) &&
      redirect !== "/" &&
      !redirect.startsWith("/auth") &&
      !redirect.startsWith("/login") &&
      !redirect.startsWith("/super")
    ) {
      return redirect;
    }
    return "/tenant/dashboard";
  }

  // Validate explicit intended redirect path
  if (
    redirect &&
    isSafeRelativeUrl(redirect) &&
    redirect !== "/" &&
    redirect !== "/auth" &&
    redirect !== "/login" &&
    redirect !== "/super06" &&
    redirect !== "/super-login" &&
    !redirect.startsWith("/auth")
  ) {
    // 1. Legacy Route Translation based on authorized role
    if (redirect === "/todo" || redirect === "/apps/todo/task-list") {
      return isEmployee && !isHrAdmin && !isTenantAdmin ? "/me/todo" : isHrAdmin && !isTenantAdmin ? "/hr/todo" : "/tenant/todo";
    }
    if (redirect === "/apps/todo/gantt") {
      return isEmployee && !isHrAdmin && !isTenantAdmin ? "/me/todo/gantt" : isHrAdmin && !isTenantAdmin ? "/hr/todo/gantt" : "/tenant/todo/gantt";
    }
    if (redirect === "/apps/calendar") {
      return isEmployee && !isHrAdmin && !isTenantAdmin ? "/me/calendar" : isHrAdmin && !isTenantAdmin ? "/hr/calendar" : "/tenant/calendar";
    }
    if (redirect === "/chat" || redirect === "/apps/chat" || redirect === "/apps/chat/chats") {
      return isEmployee && !isHrAdmin && !isTenantAdmin ? "/me/chat" : isHrAdmin && !isTenantAdmin ? "/hr/chat" : "/tenant/chat";
    }
    if (redirect === "/apps/chat/chat-groups") {
      return isEmployee && !isHrAdmin && !isTenantAdmin ? "/me/chat/groups" : isHrAdmin && !isTenantAdmin ? "/hr/chat/groups" : "/tenant/chat/groups";
    }
    if (redirect === "/apps/chat/chat-contact") {
      return isEmployee && !isHrAdmin && !isTenantAdmin ? "/me/chat/contacts" : isHrAdmin && !isTenantAdmin ? "/hr/chat/contacts" : "/tenant/chat/contacts";
    }

    // 2. Authorization validation for destination path
    if (redirect.startsWith("/super") && !isSuperAdmin) {
      return defaultLanding;
    }
    if (redirect.startsWith("/tenant") && !isTenantAdmin) {
      return defaultLanding;
    }
    if (
      (redirect.startsWith("/hr/recruitment") || redirect.startsWith("/recruitment-dashboard")) &&
      !isHrAdmin &&
      !isRecruiter &&
      !hasCustomRole
    ) {
      return defaultLanding;
    }
    if (
      (redirect.startsWith("/hr/payroll") || redirect.startsWith("/payroll-dashboard")) &&
      !isHrAdmin &&
      !isPayrollRole &&
      !hasCustomRole
    ) {
      return defaultLanding;
    }
    if (
      redirect.startsWith("/hr") &&
      !redirect.startsWith("/hr/recruitment") &&
      !redirect.startsWith("/hr/payroll") &&
      !isHrAdmin &&
      !hasCustomRole
    ) {
      return defaultLanding;
    }

    return redirect;
  }

  return defaultLanding;
}

export function resolveWorkspaceChatRoute(
  subpath: "" | "/groups" | "/contacts" = "",
  token?: string | null
): string | null {
  const effectiveToken = token || null;
  let roles = extractRolesFromToken(effectiveToken).roles;
  if (!roles.length && typeof window !== "undefined") {
    try {
      const raw = sessionStorage.getItem("hrms_user_meta") || localStorage.getItem("hrms_user");
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed?.roles)) roles = parsed.roles;
    } catch {}
  }
  const normalized = roles.map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  const isSuperAdmin = roles.includes("super_admin") || normalized.includes("superadmin");
  if (isSuperAdmin) {
    return null;
  }
  const isTenantAdmin = normalized.some((r) =>
    ["admin", "tenantadmin", "workspaceadmin", "organizationadmin", "owner"].includes(r)
  );
  const isHrAdmin = isTenantAdmin || normalized.some((r) => ["hradmin", "hr", "hrmanager", "manager"].includes(r));
  const isRecruiter = normalized.some((r) => ["recruiter", "talentacquisition", "recruitmentmanager"].includes(r));
  const isPayrollRole = normalized.some((r) => ["payroll", "payrolladmin", "payrollmanager", "financepayroll"].includes(r));
  const prefix = isTenantAdmin ? "/tenant/chat" : (isHrAdmin || isRecruiter || isPayrollRole) ? "/hr/chat" : "/me/chat";
  return `${prefix}${subpath}`;
}

