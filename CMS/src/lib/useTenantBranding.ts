import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, hasActiveAuthSession } from "./api";
import { useThemeMode, isDarkModeActive } from "./theme";

export { useThemeMode, isDarkModeActive };

export interface TenantBranding {
  resolved: boolean;
  notFound?: boolean;
  isRoot?: boolean;
  isSuper?: boolean;
  id?: string;
  name: string;
  slug: string;
  logoUrl: string;
  logoDark?: string;
  activeLogo?: string;
  faviconUrl: string;
  primaryColor: string;
  footerText?: string;
  timezone: string;
  currency?: string;
  currencySymbol?: string;
  isWhiteLabeled: boolean;
  baseDomain?: string;
  workspaceUrl?: string;
  rootUrl?: string;
  superAdminUrl?: string;
  subscription?: {
    planName: string;
    status: string;
  };
}

export const DEFAULT_BRANDING: TenantBranding = {
  resolved: false,
  name: "Master HRMS",
  slug: "default",
  logoUrl: "/logo.webp",
  logoDark: "/white-logo.webp",
  activeLogo: "/white-logo.webp",
  faviconUrl: "/favicon.webp",
  primaryColor: "#2563EB",
  footerText: `© ${new Date().getFullYear()} Webfamily Tech Solutions. All rights reserved.`,
  timezone: "Asia/Kolkata",
  currency: "INR",
  currencySymbol: "₹",
  isWhiteLabeled: false,
};

import { resolveBrandingContext } from "./branding-context";
import { applyThemeVariables } from "./useAppConfig";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";

export function useTenantBranding() {
  const { isDark } = useThemeMode();
  const ws = useWorkspaceSettings();
  const hasAuthToken = typeof window !== "undefined" && hasActiveAuthSession();
  const currentPath = typeof window !== "undefined" ? window.location.pathname : "/";
  const currentHost = typeof window !== "undefined" ? window.location.host : "";

  // REM-013 (DEFECT-005 / API-001): Scope branding cache by host + auth state (not currentPath) to eliminate redundant fetches on every route navigation
  const { data: rawBranding = DEFAULT_BRANDING, isLoading } = useQuery<TenantBranding>({
    queryKey: ["tenant-branding", currentHost, hasAuthToken],
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      try {
        // First check current host resolution via GET /api/public/workspace
        try {
          const hostRes = await api.get("/public/workspace");
          if (hostRes) {
            if (hostRes.resolved) {
              const resContext = resolveBrandingContext({
                host: currentHost,
                pathname: currentPath,
                tenantId: hostRes.id,
              });
              const isWhiteLabeled = resContext.scope === "TENANT";

              return {
                ...DEFAULT_BRANDING,
                resolved: true,
                id: hostRes.id,
                name: isWhiteLabeled ? (hostRes.name || DEFAULT_BRANDING.name) : DEFAULT_BRANDING.name,
                slug: hostRes.slug,
                logoUrl: isWhiteLabeled ? (hostRes.logoUrl || DEFAULT_BRANDING.logoUrl) : DEFAULT_BRANDING.logoUrl,
                logoDark: isWhiteLabeled ? (hostRes.logoDark || hostRes.logoUrl || DEFAULT_BRANDING.logoDark) : DEFAULT_BRANDING.logoDark,
                faviconUrl: isWhiteLabeled ? (hostRes.faviconUrl || DEFAULT_BRANDING.faviconUrl) : DEFAULT_BRANDING.faviconUrl,
                primaryColor: isWhiteLabeled ? (hostRes.primaryColor || DEFAULT_BRANDING.primaryColor) : DEFAULT_BRANDING.primaryColor,
                footerText: isWhiteLabeled
                  ? ((hostRes.footerText && !hostRes.footerText.includes("Apex HRMS") && !hostRes.footerText.includes("Persisted Forever"))
                      ? hostRes.footerText
                      : DEFAULT_BRANDING.footerText)
                  : DEFAULT_BRANDING.footerText,
                timezone: hostRes.timezone || "Asia/Kolkata",
                currency: hostRes.currency || DEFAULT_BRANDING.currency,
                currencySymbol: hostRes.currencySymbol || DEFAULT_BRANDING.currencySymbol,
                baseDomain: hostRes.baseDomain,
                workspaceUrl: hostRes.workspaceUrl,
                isWhiteLabeled,
              };
            }
            if (hostRes.isRoot) {
              return {
                ...DEFAULT_BRANDING,
                isRoot: true,
                baseDomain: hostRes.baseDomain,
                rootUrl: hostRes.rootUrl,
              };
            }
            if (hostRes.isSuper) {
              return {
                ...DEFAULT_BRANDING,
                isSuper: true,
                baseDomain: hostRes.baseDomain,
                superAdminUrl: hostRes.superAdminUrl,
              };
            }
          }
        } catch (err: any) {
          if (err.status === 404 || err.code === "WORKSPACE_NOT_FOUND" || err.message?.includes("Workspace not found")) {
            return {
              ...DEFAULT_BRANDING,
              notFound: true,
              slug: err.slug || window.location.hostname.split(".")[0],
            };
          }
        }

        // Fallback for authenticated settings
        if (hasAuthToken) {
          const res = await api.get("/workspace/settings");
          if (res && (res.tenant || res.brand)) {
            const tenant = res.tenant || {};
            const brand = res.brand || {};
            return {
              resolved: true,
              id: tenant.id,
              name: brand.titleText || tenant.name || DEFAULT_BRANDING.name,
              slug: tenant.slug || "default",
              logoUrl: brand.logoLight || brand.logoDark || tenant.logoUrl || DEFAULT_BRANDING.logoUrl,
              logoDark: brand.logoDark || brand.logoLight || tenant.logoUrl || DEFAULT_BRANDING.logoDark,
              faviconUrl: brand.favicon || tenant.faviconUrl || tenant.logoUrl || DEFAULT_BRANDING.faviconUrl,
              primaryColor: brand.themeColor ? (brand.themeColor.startsWith("#") ? brand.themeColor : "#FF6B00") : (tenant.primaryColor || "#FF6B00"),
              timezone: tenant.timezone || "Asia/Kolkata",
              currency: brand.currency || "INR",
              currencySymbol: brand.currencySymbol || "₹",
              isWhiteLabeled: true,
            };
          }
        }

        // Load platform app-config for platform branding fallback
        try {
          const appConfig = await api.get("/v1/public/app-config");
          if (appConfig) {
            return {
              ...DEFAULT_BRANDING,
              name: appConfig.appName || DEFAULT_BRANDING.name,
              logoUrl: appConfig.logoLightUrl || DEFAULT_BRANDING.logoUrl,
              logoDark: appConfig.logoDarkUrl || DEFAULT_BRANDING.logoDark,
              faviconUrl: appConfig.faviconUrl || DEFAULT_BRANDING.faviconUrl,
              primaryColor: appConfig.primaryColor || DEFAULT_BRANDING.primaryColor,
              currency: appConfig.locale?.defaultCurrency || DEFAULT_BRANDING.currency,
              currencySymbol: appConfig.locale?.currencySymbol || DEFAULT_BRANDING.currencySymbol,
            };
          }
        } catch {}

        return DEFAULT_BRANDING;
      } catch {
        return DEFAULT_BRANDING;
      }
    },
  });

  const hasLoadedWsBrand = hasAuthToken && Boolean(ws?.tenant);
  const wsBrand = hasLoadedWsBrand ? ws?.brand : null;
  const resolvedLightLogo = wsBrand?.logoDark || rawBranding.logoUrl || DEFAULT_BRANDING.logoUrl;
  const resolvedDarkLogo = wsBrand?.logoLight || wsBrand?.logoDark || rawBranding.logoDark || DEFAULT_BRANDING.logoDark;
  const resolvedFavicon = wsBrand?.favicon || rawBranding.faviconUrl || DEFAULT_BRANDING.faviconUrl;
  const resolvedTitle = wsBrand?.titleText || wsBrand?.companyName || rawBranding.name || DEFAULT_BRANDING.name;
  const resolvedFooter = wsBrand?.footerText || rawBranding.footerText || DEFAULT_BRANDING.footerText;
  const resolvedPrimary = wsBrand?.themeColor || rawBranding.primaryColor || DEFAULT_BRANDING.primaryColor;

  const branding: TenantBranding = {
    ...rawBranding,
    name: resolvedTitle,
    logoUrl: resolvedLightLogo,
    logoDark: resolvedDarkLogo,
    faviconUrl: resolvedFavicon,
    footerText: resolvedFooter,
    primaryColor: resolvedPrimary,
    activeLogo: isDark ? resolvedDarkLogo : resolvedLightLogo,
    isWhiteLabeled: Boolean(wsBrand?.titleText || wsBrand?.logoDark || rawBranding.isWhiteLabeled),
  };

  // Dynamically apply Favicon, Title, and Brand Colors
  useEffect(() => {
    if (typeof document === "undefined") return;

    if (branding.notFound) {
      document.title = "Workspace Not Found — Master HRMS";
      return;
    }

    if (branding.name) {
      document.title = branding.name;
    }

    if (branding.faviconUrl) {
      const links = document.querySelectorAll<HTMLLinkElement>("link[rel*='icon']");
      if (links.length > 0) {
        links.forEach((l) => {
          l.href = branding.faviconUrl;
        });
      } else {
        const link = document.createElement("link");
        link.rel = "shortcut icon";
        link.href = branding.faviconUrl;
        document.head.appendChild(link);
      }
    }

    if (branding.primaryColor) {
      applyThemeVariables(branding.primaryColor, {
        respectPersonalOverride: false,
        isWorkspaceColor: true,
      });
    }
  }, [branding.notFound, branding.name, branding.faviconUrl, branding.primaryColor]);

  return { branding, isDark, isLoading };
}
