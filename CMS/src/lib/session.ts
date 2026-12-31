import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, clearToken, getAuthToken, hasActiveAuthSession } from "./api";

export const SESSION_USER_QUERY_KEY = ["current-session-user"] as const;

export type SessionUser = {
  id: string;
  email: string;
};

export type WorkspaceRoleInfo = {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  isSystem?: boolean;
};

export type ApiWorkspaceRoleModeInfo = {
  id:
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
};

export type ProfileWithRoles = {
  id: string;
  tenant_id: string | null;
  tenantId?: string | null;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  tenant: { id: string; name: string; slug: string; timezone?: string; isOnboarded?: boolean } | null;
  roles: string[];
  workspaceRole: WorkspaceRoleInfo | null;
  permissions: string[];
  deniedPermissions?: string[];
  permissionScopes?: Record<string, string>;
  permissionVersion?: number;
  enabledModules: string[];
  coreModules?: any[];
  activeAddons?: string[];
  allowedDashboards: string[];
  defaultDashboardRoute?: string | null;
  workspaceModes?: ApiWorkspaceRoleModeInfo[];
  primaryModeId?: string | null;
  canSwitchModes?: boolean;
  hasDirectReports?: boolean;
  directReportsCount?: number;
  hasManagerDelegation?: boolean;
  isAlumniMode?: boolean;
  twoFactorEnabled?: boolean;
  isImpersonating?: boolean;
  impersonationType?: "super_admin" | "tenant_admin" | null;
  impersonatorEmail?: string | null;
  requiresOnboarding?: boolean;
  onboardingStatus?: string | null;
  onboardingRoute?: string | null;
  tourStatus?: string | null;
  tourCurrentStep?: number;
};

/**
 * Shared internal hook — fires ONE /auth/me request (authenticating via HttpOnly cookie
 * or in-memory Bearer token).
 * Both useSession() and useCurrentProfile() read from the exact same TanStack Query slot
 * (`SESSION_USER_QUERY_KEY`), which is also seeded by `useWorkspaceBootstrap()`.
 */
function useSessionQuery(options?: { required?: boolean }) {
  const queryClient = useQueryClient();
  const [token, setTokenState] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return getAuthToken() || null;
  });
  const [hasSession, setHasSession] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return hasActiveAuthSession();
  });

  // Keep session state in sync across logins, logouts, and browser tabs
  useEffect(() => {
    const syncAuth = () => {
      const nextToken = getAuthToken() || null;
      const nextActive = hasActiveAuthSession();
      setTokenState(nextToken);
      setHasSession(nextActive);
      if (!nextActive && !options?.required) {
        queryClient.removeQueries({ queryKey: SESSION_USER_QUERY_KEY });
      }
    };
    const onPermissionsUpdated = () => {
      queryClient.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["workspace-bootstrap"] });
    };
    window.addEventListener("storage", syncAuth);
    window.addEventListener("auth-token-changed", syncAuth);
    window.addEventListener("hrms:permissions-updated", onPermissionsUpdated);
    return () => {
      window.removeEventListener("storage", syncAuth);
      window.removeEventListener("auth-token-changed", syncAuth);
      window.removeEventListener("hrms:permissions-updated", onPermissionsUpdated);
    };
  }, [queryClient, options?.required]);

  const shouldQuery = Boolean(options?.required || hasSession || token);

  const query = useQuery({
    queryKey: SESSION_USER_QUERY_KEY,
    enabled: shouldQuery,
    retry: false,
    staleTime: 5 * 60 * 1000,  // Fresh for 5 min — no needless re-fetches on focus
    gcTime: 10 * 60 * 1000,    // Keep in memory 10 min after last subscriber unmounts
    queryFn: async () => {
      try {
        const res = await api.get("/auth/me");
        return res;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          clearToken();
          setTokenState(null);
          setHasSession(false);
        }
        throw error;
      }
    },
  });

  return { token, hasSession, setTokenState, query };
}

/**
 * useSession — provides user identity + auth loading state.
 * Reads from shared cache — does NOT trigger a second /auth/me call.
 */
export function useSession(options?: { required?: boolean }) {
  const { token, query } = useSessionQuery(options);
  const { data: rawUser, isLoading, isPending, fetchStatus } = query;

  const user: SessionUser | null = rawUser
    ? { id: rawUser.id, email: rawUser.email }
    : null;

  const loading = isLoading || (Boolean(options?.required) && isPending && fetchStatus !== "idle");

  return {
    session: rawUser ? { access_token: token || "cookie-session", user } : null,
    user,
    loading,
  };
}

/**
 * useCurrentProfile — returns full profile with roles and tenant.
 * Derives data from the same shared cache entry as useSession().
 * Zero extra network requests — profile is computed via useMemo from cached raw user data.
 */
export function useCurrentProfile(
  _user?: SessionUser | null | undefined,
  options?: { required?: boolean }
) {
  const { query } = useSessionQuery(options);
  const { data: rawUser, isLoading, isPending, fetchStatus } = query;

  const data = useMemo<ProfileWithRoles | null>(() => {
    if (!rawUser) return null;
    const p = rawUser.profile;
    const resolvedTenantId = rawUser.tenant_id ?? rawUser.tenantId ?? p?.tenantId ?? null;
    const resolvedTenant = rawUser.tenant ?? p?.tenant ?? null;
    return {
      id: rawUser.id,
      tenant_id: resolvedTenantId,
      tenantId: resolvedTenantId,
      full_name:
        p?.fullName ??
        (rawUser.email ? rawUser.email.split("@")[0] : "User"),
      email: rawUser.email,
      avatar_url: p?.avatarUrl ?? null,
      tenant: resolvedTenant
        ? {
            id: resolvedTenant.id,
            name: resolvedTenant.name,
            slug: resolvedTenant.slug,
            timezone: (resolvedTenant as any).timezone || "Asia/Kolkata",
            isOnboarded:
              typeof (resolvedTenant as any).isOnboarded === "boolean"
                ? (resolvedTenant as any).isOnboarded
                : undefined,
          }
        : null,
      roles: rawUser.roles ?? [],
      workspaceRole: rawUser.workspaceRole ?? null,
      permissions: rawUser.permissions ?? [],
      deniedPermissions: rawUser.deniedPermissions ?? [],
      permissionScopes: rawUser.permissionScopes ?? undefined,
      permissionVersion: rawUser.permissionVersion ?? undefined,
      enabledModules: rawUser.enabledModules ?? [],
      coreModules: rawUser.coreModules ?? [],
      activeAddons: rawUser.activeAddons ?? [],
      allowedDashboards: rawUser.allowedDashboards ?? [],
      defaultDashboardRoute: rawUser.defaultDashboardRoute ?? null,
      workspaceModes: Array.isArray(rawUser.workspaceModes) ? rawUser.workspaceModes : undefined,
      primaryModeId: rawUser.primaryModeId ?? null,
      canSwitchModes: typeof rawUser.canSwitchModes === "boolean" ? rawUser.canSwitchModes : undefined,
      hasDirectReports: Boolean(rawUser.hasDirectReports),
      directReportsCount: Number(rawUser.directReportsCount || 0),
      hasManagerDelegation: Boolean(rawUser.hasManagerDelegation),
      isAlumniMode: Boolean(rawUser.isAlumniMode),
      twoFactorEnabled: Boolean(rawUser.twoFactorEnabled),
      isImpersonating: Boolean(rawUser.isImpersonating),
      impersonationType: rawUser.impersonationType ?? null,
      impersonatorEmail: rawUser.impersonatorEmail ?? null,
      requiresOnboarding: Boolean(rawUser.requiresOnboarding),
      onboardingStatus: rawUser.onboardingStatus ?? null,
      onboardingRoute: rawUser.onboardingRoute ?? null,
      tourStatus: rawUser.tourStatus ?? null,
      tourCurrentStep: typeof rawUser.tourCurrentStep === "number" ? rawUser.tourCurrentStep : 0,
    };
  }, [rawUser]);

  const effectiveLoading = isLoading || (Boolean(options?.required) && isPending && fetchStatus !== "idle");

  return { data, isLoading: effectiveLoading, error: query.error, refetch: query.refetch };
}

export function hasRole(profile: ProfileWithRoles | null | undefined, role: string) {
  return !!profile?.roles?.includes(role);
}
