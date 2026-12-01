'use client';

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";

export interface TenantAddonEntitlementRecord {
  id?: string;
  addonSlug?: string;
  status?: string;
  isInstalled?: boolean;
  isEnabled?: boolean;
  isActive?: boolean;
  isPlanIncluded?: boolean;
  isFree?: boolean;
}

export interface MarketplaceCatalogSummaryItem {
  id: string;
  slug: string;
  name: string;
  category?: string;
  icon?: string | null;
  image?: string | null;
  prices?: Array<{
    currency: string;
    billingInterval: string;
    basePrice: number;
    isDefault?: boolean;
  }>;
  eligibility?: {
    isInstalled?: boolean;
    alreadyOwned?: boolean;
    isEnabled?: boolean;
    isPlanIncluded?: boolean;
    isFree?: boolean;
    lifecycleStatus?: string;
    allowedAction?: string;
  };
}

export type IntegrationLockReason =
  | null
  | "not_purchased"
  | "disabled"
  | "available_in_plan"
  | "expired";

export interface ResolvedIntegrationEntitlement {
  /** True ONLY when this organization has installed AND activated the add-on. */
  isUnlocked: boolean;
  lockReason: IntegrationLockReason;
  matchedSlug: string;
  matchedProduct: MarketplaceCatalogSummaryItem | null;
  monthlyPrice: number | null;
  currency: string;
  isFreeOrIncluded: boolean;
  purchaseUrl: string;
}

/**
 * Authoritative hook for `/tenant/integrations` that:
 * 1. Fetches this organization's live `TenantAddon` entitlements (`GET /api/addons/entitlements`).
 * 2. Fetches live App Marketplace catalog metadata (`GET /api/commerce/catalog`) so icons,
 *    pricing, and purchase deep-links match `/tenant/addon` 1:1.
 * 3. Strictly splits integrations into Unlocked (installed & activated -> configurable)
 *    vs Locked (un-purchased / disabled / not activated -> redirects to App Marketplace).
 */
export function useTenantIntegrationEntitlements() {
  const { data: profile } = useCurrentProfile();
  const tenantId = profile?.tenant_id || profile?.tenantId || "";

  const entitlementsQuery = useQuery<Record<string, TenantAddonEntitlementRecord>>({
    queryKey: ["tenant-integrations-entitlements", tenantId || "current"],
    staleTime: 10_000,
    refetchOnWindowFocus: true,
    retry: 1,
    queryFn: async () => {
      const res: any = await api.get("/addons/entitlements");
      const unwrapped = res?.data || res || {};
      return unwrapped.entitlements || {};
    },
  });

  const catalogQuery = useQuery<{
    currency: string;
    products: MarketplaceCatalogSummaryItem[];
  }>({
    queryKey: ["tenant-integrations-marketplace-catalog", tenantId || "current"],
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
    queryFn: async () => {
      try {
        const qs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : "";
        const res: any = await api.get(`/commerce/catalog${qs}`);
        const payload = res?.data || res || {};
        return {
          currency: payload.currency || "INR",
          products: Array.isArray(payload.products) ? payload.products : [],
        };
      } catch {
        return { currency: "INR", products: [] };
      }
    },
  });

  const entitlements = entitlementsQuery.data || {};
  const catalogCurrency = catalogQuery.data?.currency || "INR";

  const catalogBySlug = useMemo(() => {
    const map = new Map<string, MarketplaceCatalogSummaryItem>();
    for (const product of catalogQuery.data?.products || []) {
      if (product?.slug) {
        map.set(product.slug.toLowerCase(), product);
      }
    }
    return map;
  }, [catalogQuery.data?.products]);

  const resolveIntegration = useCallback(
    (requiredAddonSlugs: string[], fallbackName: string): ResolvedIntegrationEntitlement => {
      const normalizedSlugs = requiredAddonSlugs.map((s) => s.toLowerCase());

      // Match live App Marketplace product (for exact icon, price, and purchase deep-link)
      let matchedProduct: MarketplaceCatalogSummaryItem | null = null;
      for (const slug of normalizedSlugs) {
        const p = catalogBySlug.get(slug);
        if (p) {
          matchedProduct = p;
          break;
        }
      }

      const primarySlug = matchedProduct?.slug || requiredAddonSlugs[0] || "";

      // Check strict activation state from GET /api/addons/entitlements
      let unlockedSlug: string | null = null;
      let matchedEnt: TenantAddonEntitlementRecord | null = null;

      for (const slug of normalizedSlugs) {
        const ent = entitlements[slug] || entitlements[requiredAddonSlugs[normalizedSlugs.indexOf(slug)]];
        if (!ent) continue;
        if (ent.isActive === true && ent.isEnabled !== false && ent.isInstalled !== false) {
          unlockedSlug = slug;
          matchedEnt = ent;
          break;
        }
        if (!matchedEnt) {
          matchedEnt = ent;
        }
      }

      const isUnlocked = Boolean(unlockedSlug);

      let lockReason: IntegrationLockReason = null;
      if (!isUnlocked) {
        const status = String(matchedEnt?.status || "").toLowerCase();
        if (status === "disabled" || (matchedEnt?.isInstalled === true && matchedEnt?.isEnabled === false)) {
          lockReason = "disabled";
        } else if (status === "expired") {
          lockReason = "expired";
        } else if (status === "available_in_plan" || matchedEnt?.isPlanIncluded === true) {
          lockReason = "available_in_plan";
        } else {
          lockReason = "not_purchased";
        }
      }

      // Resolve monthly price from App Marketplace catalog
      let monthlyPrice: number | null = null;
      if (matchedProduct?.prices && matchedProduct.prices.length > 0) {
        const monthly =
          matchedProduct.prices.find((p) => p.billingInterval === "1_month") ||
          matchedProduct.prices.find((p) => p.isDefault) ||
          matchedProduct.prices[0];
        if (monthly && typeof monthly.basePrice === "number") {
          monthlyPrice = monthly.basePrice;
        }
      }

      const isFreeOrIncluded =
        lockReason === "available_in_plan" ||
        Boolean(matchedEnt?.isFree) ||
        Boolean(matchedProduct?.eligibility?.isFree) ||
        Boolean(matchedProduct?.eligibility?.isPlanIncluded) ||
        monthlyPrice === 0;

      const purchaseParams = new URLSearchParams();
      if (primarySlug) purchaseParams.set("addon", primarySlug);
      purchaseParams.set("search", matchedProduct?.name || fallbackName);
      const purchaseUrl = `/tenant/addon?${purchaseParams.toString()}`;

      return {
        isUnlocked,
        lockReason,
        matchedSlug: unlockedSlug || primarySlug,
        matchedProduct,
        monthlyPrice,
        currency: matchedProduct?.prices?.[0]?.currency || catalogCurrency,
        isFreeOrIncluded,
        purchaseUrl,
      };
    },
    [entitlements, catalogBySlug, catalogCurrency]
  );

  const refetch = useCallback(() => {
    entitlementsQuery.refetch();
    catalogQuery.refetch();
  }, [entitlementsQuery, catalogQuery]);

  return {
    tenantId,
    entitlements,
    catalogBySlug,
    resolveIntegration,
    isLoading: entitlementsQuery.isLoading,
    isFetching: entitlementsQuery.isFetching || catalogQuery.isFetching,
    refetch,
  };
}
