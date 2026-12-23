"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, clearToken, getAuthToken, hasActiveAuthSession } from "@/lib/api";
import { SESSION_USER_QUERY_KEY } from "@/lib/session";
import { resolveBrandingContext } from "@/lib/branding-context";
import { workspaceSubscriptionQueryKey } from "@/hooks/use-workspace-subscription";
import { DEFAULT_BRANDING, type TenantBranding } from "@/lib/useTenantBranding";

export interface SlimBootstrapEntitlement {
  slug: string;
  enabled: boolean;
  status: string;
  planTier: string | null;
}

export interface WorkspaceBootstrapPayload {
  user: any;
  workspace: Record<string, any> | null;
  appConfig: Record<string, any> | null;
  entitlements: SlimBootstrapEntitlement[];
  subscription: Record<string, any> | null;
  publicSettings: Record<string, any> | null;
}

export function workspaceBootstrapQueryKey(
  tokenKey?: string | null,
  host?: string,
  context?: string
) {
  return [
    "workspace-bootstrap",
    tokenKey ? tokenKey.slice(-16) : "anon",
    host || "default",
    context || "TENANT_APP",
  ] as const;
}

function buildEntitlementMap(entitlements: SlimBootstrapEntitlement[] | undefined): Record<string, any> {
  const map: Record<string, any> = {};
  if (!Array.isArray(entitlements)) return map;
  for (const item of entitlements) {
    if (!item?.slug) continue;
    const status = String(item.status || "inactive");
    const isInstalled =
      status !== "available_in_plan" &&
      status !== "not_installed" &&
      status !== "platform_disabled";
    const isActive = Boolean(item.enabled) && (status === "active" || status === "trial");
    const record = {
      addonSlug: item.slug,
      status,
      plan: item.planTier,
      planTier: item.planTier,
      isInstalled,
      isEnabled: Boolean(item.enabled),
      isActive,
      platformDisabled: status === "platform_disabled",
      superAdminDisabled: status === "super_admin_disabled",
    };
    map[item.slug] = record;
    const lower = item.slug.toLowerCase();
    if (lower !== item.slug) {
      map[lower] = record;
    }
  }
  return map;
}

function buildTenantBrandingFromBootstrap(
  workspace: Record<string, any> | null,
  host: string,
  pathname: string
): TenantBranding | null {
  if (!workspace) return null;
  if (workspace.resolved) {
    const resContext = resolveBrandingContext({
      host,
      pathname,
      tenantId: workspace.id || workspace.tenantId,
    });
    const isWhiteLabeled = resContext.scope === "TENANT";
    return {
      ...DEFAULT_BRANDING,
      resolved: true,
      id: workspace.id || workspace.tenantId,
      name: isWhiteLabeled ? workspace.name || DEFAULT_BRANDING.name : DEFAULT_BRANDING.name,
      slug: workspace.slug || DEFAULT_BRANDING.slug,
      logoUrl: isWhiteLabeled ? workspace.logoUrl || DEFAULT_BRANDING.logoUrl : DEFAULT_BRANDING.logoUrl,
      logoDark: isWhiteLabeled
        ? workspace.logoDark || workspace.logoUrl || DEFAULT_BRANDING.logoDark
        : DEFAULT_BRANDING.logoDark,
      faviconUrl: isWhiteLabeled
        ? workspace.faviconUrl || DEFAULT_BRANDING.faviconUrl
        : DEFAULT_BRANDING.faviconUrl,
      primaryColor: isWhiteLabeled
        ? workspace.primaryColor || DEFAULT_BRANDING.primaryColor
        : DEFAULT_BRANDING.primaryColor,
      footerText: isWhiteLabeled
        ? workspace.footerText &&
          !String(workspace.footerText).includes("Apex HRMS") &&
          !String(workspace.footerText).includes("Persisted Forever")
          ? workspace.footerText
          : DEFAULT_BRANDING.footerText
        : DEFAULT_BRANDING.footerText,
      timezone: workspace.timezone || "Asia/Kolkata",
      currency: workspace.currency || DEFAULT_BRANDING.currency,
      currencySymbol: workspace.currencySymbol || DEFAULT_BRANDING.currencySymbol,
      baseDomain: workspace.baseDomain,
      workspaceUrl: workspace.workspaceUrl,
      isWhiteLabeled,
    };
  }
  if (workspace.isRoot) {
    return {
      ...DEFAULT_BRANDING,
      isRoot: true,
      baseDomain: workspace.baseDomain,
      rootUrl: workspace.rootUrl,
    };
  }
  if (workspace.isSuper) {
    return {
      ...DEFAULT_BRANDING,
      isSuper: true,
      baseDomain: workspace.baseDomain,
      superAdminUrl: workspace.superAdminUrl,
    };
  }
  return null;
}

/**
 * Fetches GET /api/v1/workspace/bootstrap once (staleTime: 60s) and seeds
 * TanStack Query caches (`current-session-user`, `workspace-subscription-shell`,
 * `workspace-subscription`, `app-config`, `tenant-addon-entitlements`,
 * `addons-entitlements`, `workspace-system-settings-public`, `tenant-branding`)
 * so existing workspace hooks benefit automatically with zero breaking changes.
 */
export function useWorkspaceBootstrap(options?: { enabled?: boolean; forceCheck?: boolean }) {
  const queryClient = useQueryClient();
  const nextPathname = usePathname();
  const [token, setTokenState] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return getAuthToken() || null;
  });
  const [hasSession, setHasSession] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return hasActiveAuthSession();
  });

  useEffect(() => {
    const syncToken = () => {
      setTokenState(getAuthToken() || null);
      setHasSession(hasActiveAuthSession());
    };
    window.addEventListener("storage", syncToken);
    window.addEventListener("auth-token-changed", syncToken);
    return () => {
      window.removeEventListener("storage", syncToken);
      window.removeEventListener("auth-token-changed", syncToken);
    };
  }, []);

  const currentPath = nextPathname || (typeof window !== "undefined" ? window.location.pathname : "/");
  const host = typeof window !== "undefined" ? window.location.host : "";
  const predicted = resolveBrandingContext({ host, pathname: currentPath });
  const isEnabled = (options?.enabled ?? true) && Boolean(options?.forceCheck || hasSession || token);

  return useQuery<WorkspaceBootstrapPayload | null>({
    queryKey: workspaceBootstrapQueryKey(token || (hasSession ? "cookie" : null), host, predicted.context),
    enabled: isEnabled,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => {
      try {
        const res = await api.get<WorkspaceBootstrapPayload>(
          `/v1/workspace/bootstrap?pathname=${encodeURIComponent(currentPath)}`
        );
        if (!res) return null;

        const tenantId: string | null =
          res.user?.tenant_id ?? res.user?.tenantId ?? res.workspace?.tenantId ?? res.workspace?.id ?? null;

        // 1. Seed session / auth-me cache (matches SESSION_USER_QUERY_KEY used by useSession & useCurrentProfile)
        if (res.user) {
          queryClient.setQueryData(SESSION_USER_QUERY_KEY, res.user);
        }

        // 2. Seed subscription caches
        if (res.subscription !== undefined && tenantId) {
          queryClient.setQueryData(workspaceSubscriptionQueryKey(tenantId), res.subscription);
          queryClient.setQueryData(["workspace-subscription", tenantId], res.subscription);
        }

        // 3. Seed app-config cache (matches useAppConfig queryKey exactly)
        if (res.appConfig) {
          const tokenSuffix = token ? token.slice(-16) : hasSession ? "cookie" : "public";
          queryClient.setQueryData(
            ["app-config", host, predicted.context, tokenSuffix],
            res.appConfig
          );
          if (res.appConfig.context && res.appConfig.context !== predicted.context) {
            queryClient.setQueryData(
              ["app-config", host, res.appConfig.context, tokenSuffix],
              res.appConfig
            );
          }
        }

        // 4. Seed slimmed entitlements caches (both navigation-resolver key & generic alias)
        if (Array.isArray(res.entitlements) && tenantId) {
          const entMap = buildEntitlementMap(res.entitlements);
          queryClient.setQueryData(["tenant-addon-entitlements", tenantId], entMap);
          queryClient.setQueryData(["addons-entitlements", tenantId], {
            entitlements: entMap,
            slim: res.entitlements,
          });
        }

        // 5. Seed public workspace settings cache (matches WorkspaceSettingsProvider queryKey)
        if (res.publicSettings) {
          queryClient.setQueryData(["workspace-system-settings-public"], res.publicSettings);
        }

        // 6. Seed tenant branding cache (matches useTenantBranding queryKey)
        const branding = buildTenantBrandingFromBootstrap(res.workspace, host, currentPath);
        if (branding) {
          queryClient.setQueryData(["tenant-branding", host, Boolean(token || hasSession)], branding);
        }

        return res;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          clearToken();
          setTokenState(null);
        }
        // Non-fatal: existing individual hooks remain as graceful fallback
        return null;
      }
    },
  });
}
