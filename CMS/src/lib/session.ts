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

export type ProfileWithRoles = {
  id: string;
  tenant_id: string | null;
  tenantId?: string | null;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  tenant: { id: string; name: string; slug: string; timezone?: string } | null;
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
  twoFactorEnabled?: boolean;
  isImpersonating?: boolean;
  impersonatorEmail?: string | null;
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
    window.addEventListener("storage", syncAuth);
    window.addEventListener("auth-token-changed", syncAuth);
    return () => {
      window.removeEventListener("storage", syncAuth);
      window.removeEventListener("auth-token-changed", syncAuth);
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
        ? { id: resolvedTenant.id, name: resolvedTenant.name, slug: resolvedTenant.slug, timezone: (resolvedTenant as any).timezone || "Asia/Kolkata" }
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
      twoFactorEnabled: Boolean(rawUser.twoFactorEnabled),
      isImpersonating: Boolean(rawUser.isImpersonating),
      impersonatorEmail: rawUser.impersonatorEmail ?? null,
    };
  }, [rawUser]);

  const effectiveLoading = isLoading || (Boolean(options?.required) && isPending && fetchStatus !== "idle");

  return { data, isLoading: effectiveLoading, error: query.error, refetch: query.refetch };
}

export function hasRole(profile: ProfileWithRoles | null | undefined, role: string) {
  return !!profile?.roles?.includes(role);
}
