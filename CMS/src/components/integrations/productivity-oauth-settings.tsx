'use client';

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { AnimatedFileUpload } from "@/components/file-upload";
import {
  INTEGRATION_GROUP_META,
  PRODUCTIVITY_PROVIDER_SPECS,
  renderProductivityLogo,
  type ConnectionMethodTab,
  type ProductivityProviderId,
  type ProductivityProviderState,
} from "./integration-provider-specs";

export {
  INTEGRATION_GROUP_META,
  PRODUCTIVITY_PROVIDER_SPECS,
  renderProductivityLogo,
  ALL_MANAGED_INTEGRATION_IDS,
  type ConnectionMethodTab,
  type ProductivityProviderId,
  type ProductivityProviderSpec,
  type ProductivityProviderState,
} from "./integration-provider-specs";

interface FormDraft {
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  email: string;
  calendarId: string;
  serviceAccountJson: string;
  azureTenantId: string;
  zohoRegion: string;
  accountId: string;
  environmentMode: "sandbox" | "live";
  defaultSalesAccount: string;
  defaultPurchaseAccount: string;
  storeUrl: string;
  consumerKey: string;
  consumerSecret: string;
  shopifyAuthMode: "client_credentials" | "access_token";
  accessToken: string;
  jiraUrl: string;
  jiraEmail: string;
  apiToken: string;
  salesforceLoginUrl: string;
}

const EMPTY_DRAFT: FormDraft = {
  enabled: false,
  clientId: "",
  clientSecret: "",
  email: "",
  calendarId: "",
  serviceAccountJson: "",
  azureTenantId: "common",
  zohoRegion: "com",
  accountId: "",
  environmentMode: "sandbox",
  defaultSalesAccount: "",
  defaultPurchaseAccount: "",
  storeUrl: "",
  consumerKey: "",
  consumerSecret: "",
  shopifyAuthMode: "client_credentials",
  accessToken: "",
  jiraUrl: "",
  jiraEmail: "",
  apiToken: "",
  salesforceLoginUrl: "https://login.salesforce.com",
};

function makeInitialDrafts(): Record<ProductivityProviderId, FormDraft> {
  const out = {} as Record<ProductivityProviderId, FormDraft>;
  for (const spec of PRODUCTIVITY_PROVIDER_SPECS) {
    out[spec.id] = { ...EMPTY_DRAFT };
  }
  return out;
}

function makeInitialMethodTabs(): Record<ProductivityProviderId, ConnectionMethodTab> {
  const out = {} as Record<ProductivityProviderId, ConnectionMethodTab>;
  for (const spec of PRODUCTIVITY_PROVIDER_SPECS) {
    out[spec.id] = spec.supportsPlatformOneClick ? "platform" : "manual";
  }
  return out;
}

interface ProductivityOAuthSettingsWorkbenchProps {
  selectedProvider?: ProductivityProviderId;
  onSelectProvider?: (provider: ProductivityProviderId) => void;
  onStatusChanged?: () => void;
}

export function ProductivityOAuthSettingsWorkbench({
  selectedProvider,
  onSelectProvider,
  onStatusChanged,
}: ProductivityOAuthSettingsWorkbenchProps) {
  const queryClient = useQueryClient();
  const [internalProvider, setInternalProvider] = useState<ProductivityProviderId>(
    selectedProvider || "google-slides",
  );
  const activeId = selectedProvider || internalProvider;
  const setActiveId = (next: ProductivityProviderId) => {
    setInternalProvider(next);
    onSelectProvider?.(next);
  };

  const [sidebarSearch, setSidebarSearch] = useState("");
  const [methodTabByProvider, setMethodTabByProvider] =
    useState<Record<ProductivityProviderId, ConnectionMethodTab>>(makeInitialMethodTabs);
  const [origin, setOrigin] = useState("https://www.masterhrms.com");
  const [drafts, setDrafts] =
    useState<Record<ProductivityProviderId, FormDraft>>(makeInitialDrafts);
  const [showSecretMap, setShowSecretMap] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const handledCallbackRef = useRef(false);
  const initializedTabsRef = useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const { data: integrationsMap = {}, isLoading, refetch } = useQuery<
    Record<string, ProductivityProviderState>
  >({
    queryKey: ["tenant-productivity-oauth"],
    queryFn: async () => {
      const res: any = await api.get("/integrations/productivity");
      const unwrapped = res?.data || res || {};
      return unwrapped.integrations || {};
    },
    staleTime: 20_000,
  });

  useEffect(() => {
    if (!integrationsMap || Object.keys(integrationsMap).length === 0) return;
    setDrafts((prev) => {
      const next = { ...prev };
      for (const spec of PRODUCTIVITY_PROVIDER_SPECS) {
        const r = integrationsMap[spec.id];
        if (r) {
          next[spec.id] = {
            ...EMPTY_DRAFT,
            enabled: Boolean(r.enabled),
            clientId: r.clientId || "",
            clientSecret: r.hasClientSecret ? r.clientSecretMasked || "••••••••••••••••" : "",
            email: r.email || "",
            calendarId: r.calendarId || "",
            serviceAccountJson: "",
            azureTenantId: r.azureTenantId || "common",
            zohoRegion: r.zohoRegion || "com",
            accountId: r.accountId || "",
            environmentMode: r.environmentMode === "live" ? "live" : "sandbox",
            defaultSalesAccount: r.defaultSalesAccount || "",
            defaultPurchaseAccount: r.defaultPurchaseAccount || "",
            storeUrl: r.storeUrl || "",
            consumerKey: r.consumerKey || "",
            consumerSecret: r.hasConsumerSecret ? r.consumerSecretMasked || "••••••••••••••••" : "",
            shopifyAuthMode: r.shopifyAuthMode === "access_token" ? "access_token" : "client_credentials",
            accessToken: r.hasAccessToken ? r.accessTokenMasked || "••••••••••••••••" : "",
            jiraUrl: r.jiraUrl || "",
            jiraEmail: r.jiraEmail || "",
            apiToken: r.hasApiToken ? r.apiTokenMasked || "••••••••••••••••" : "",
            salesforceLoginUrl: r.salesforceLoginUrl || "https://login.salesforce.com",
          };
        }
      }
      return next;
    });

    if (!initializedTabsRef.current) {
      initializedTabsRef.current = true;
      setMethodTabByProvider((prev) => {
        const next = { ...prev };
        for (const spec of PRODUCTIVITY_PROVIDER_SPECS) {
          if (!spec.supportsPlatformOneClick) {
            next[spec.id] = "manual";
            continue;
          }
          const r = integrationsMap[spec.id];
          if (r?.authenticated && r.connectionMode === "manual") {
            next[spec.id] = "manual";
          } else if (spec.id === "google-calendar" && r?.hasServiceAccountJson && !r?.platformAvailable) {
            next[spec.id] = "manual";
          } else {
            next[spec.id] = "platform";
          }
        }
        return next;
      });
    }
  }, [integrationsMap]);

  // Handle OAuth redirect callback params
  useEffect(() => {
    if (handledCallbackRef.current || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const providerParam = url.searchParams.get("productivity_oauth") as ProductivityProviderId | null;
    const oauthStatus = url.searchParams.get("oauth_status");
    const oauthError = url.searchParams.get("oauth_error");
    const oauthMode = url.searchParams.get("oauth_mode") as ConnectionMethodTab | null;

    if (!providerParam && !oauthError) return;
    handledCallbackRef.current = true;

    const matchedSpec = PRODUCTIVITY_PROVIDER_SPECS.find((s) => s.id === providerParam);
    if (matchedSpec) {
      setActiveId(matchedSpec.id);
      if (oauthMode === "platform" || oauthMode === "manual") {
        setMethodTabByProvider((prev) => ({ ...prev, [matchedSpec.id]: oauthMode }));
      }
    }

    if (oauthStatus === "connected" && matchedSpec) {
      toast.success(`${matchedSpec.shortName} authenticated successfully!`);
      queryClient.invalidateQueries({ queryKey: ["tenant-productivity-oauth"] });
      onStatusChanged?.();
    } else if (oauthError) {
      toast.error(oauthError);
      queryClient.invalidateQueries({ queryKey: ["tenant-productivity-oauth"] });
    }

    url.searchParams.delete("productivity_oauth");
    url.searchParams.delete("oauth_status");
    url.searchParams.delete("oauth_error");
    url.searchParams.delete("oauth_mode");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }, [queryClient, onStatusChanged]);

  const saveMutation = useMutation({
    mutationFn: async (providerId: ProductivityProviderId) => {
      const d = drafts[providerId];
      const payload: Record<string, any> = {
        enabled: d.enabled,
      };

      if (
        [
          "google-slides",
          "google-sheets",
          "onenote",
          "google-form",
          "google-docs",
          "google-meet",
          "google-calendar",
          "outlook-calendar",
          "microsoft-teams",
          "zoho-meeting",
          "zoom-meeting",
          "sage",
          "xero",
          "quickbooks",
          "salesforce",
          "shopify",
        ].includes(providerId)
      ) {
        payload.clientId = d.clientId.trim();
        payload.clientSecret = d.clientSecret.trim();
      }

      if (providerId === "onenote") payload.email = d.email.trim();
      if (providerId === "google-meet" || providerId === "google-calendar") {
        payload.calendarId = d.calendarId.trim();
      }
      if (providerId === "google-calendar" && d.serviceAccountJson.trim()) {
        payload.serviceAccountJson = d.serviceAccountJson.trim();
      }
      if (providerId === "outlook-calendar" || providerId === "microsoft-teams") {
        payload.azureTenantId = d.azureTenantId.trim() || "common";
      }
      if (providerId === "zoho-meeting") payload.zohoRegion = d.zohoRegion;
      if (providerId === "zoom-meeting") payload.accountId = d.accountId.trim();
      if (providerId === "xero" || providerId === "quickbooks") {
        payload.environmentMode = d.environmentMode;
      }
      if (providerId === "xero") {
        payload.defaultSalesAccount = d.defaultSalesAccount;
        payload.defaultPurchaseAccount = d.defaultPurchaseAccount;
      }
      if (providerId === "woocommerce") {
        payload.storeUrl = d.storeUrl.trim();
        payload.consumerKey = d.consumerKey.trim();
        payload.consumerSecret = d.consumerSecret.trim();
      }
      if (providerId === "shopify") {
        payload.storeUrl = d.storeUrl.trim();
        payload.shopifyAuthMode = d.shopifyAuthMode;
        if (d.shopifyAuthMode === "access_token") {
          payload.accessToken = d.accessToken.trim();
        }
      }
      if (providerId === "jira") {
        payload.jiraUrl = d.jiraUrl.trim();
        payload.jiraEmail = d.jiraEmail.trim();
        payload.apiToken = d.apiToken.trim();
      }
      if (providerId === "salesforce") {
        payload.salesforceLoginUrl = d.salesforceLoginUrl.trim() || "https://login.salesforce.com";
      }

      const res: any = await api.put(`/integrations/productivity/${providerId}`, payload);
      return res?.data || res || {};
    },
    onSuccess: (res, providerId) => {
      const spec = PRODUCTIVITY_PROVIDER_SPECS.find((s) => s.id === providerId);
      toast.success(res?.message || `${spec?.shortName || providerId} settings saved.`);
      queryClient.invalidateQueries({ queryKey: ["tenant-productivity-oauth"] });
      onStatusChanged?.();
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save integration settings.");
    },
  });

  const authenticateMutation = useMutation({
    mutationFn: async ({
      providerId,
      mode,
    }: {
      providerId: ProductivityProviderId;
      mode: ConnectionMethodTab;
    }) => {
      const d = drafts[providerId];
      const payload: Record<string, any> = {
        mode,
        returnOrigin: typeof window !== "undefined" ? window.location.origin : origin,
        returnPath: "/tenant/integrations",
      };
      if (providerId === "onenote" && d.email.trim()) payload.email = d.email.trim();
      const res: any = await api.post(`/integrations/productivity/${providerId}/oauth/start`, payload);
      return res?.data || res || {};
    },
    onSuccess: (res) => {
      if (res?.authUrl && typeof window !== "undefined") {
        window.location.href = res.authUrl;
      } else {
        toast.error("Unable to start OAuth authentication flow.");
      }
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to start OAuth authentication.");
    },
  });

  const verifyMutation = useMutation({
    mutationFn: async (providerId: ProductivityProviderId) => {
      const res: any = await api.post(`/integrations/productivity/${providerId}/verify`, {});
      return res?.data || res || {};
    },
    onSuccess: (res, providerId) => {
      const spec = PRODUCTIVITY_PROVIDER_SPECS.find((s) => s.id === providerId);
      toast.success(res?.message || `${spec?.shortName || providerId} verified successfully!`);
      queryClient.invalidateQueries({ queryKey: ["tenant-productivity-oauth"] });
      onStatusChanged?.();
    },
    onError: (err: any) => {
      toast.error(err?.message || "Verification failed.");
      queryClient.invalidateQueries({ queryKey: ["tenant-productivity-oauth"] });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async (providerId: ProductivityProviderId) => {
      const res: any = await api.post(`/integrations/productivity/${providerId}/disconnect`, {});
      return res?.data || res || {};
    },
    onSuccess: (res, providerId) => {
      const spec = PRODUCTIVITY_PROVIDER_SPECS.find((s) => s.id === providerId);
      toast.success(res?.message || `${spec?.shortName || providerId} disconnected.`);
      queryClient.invalidateQueries({ queryKey: ["tenant-productivity-oauth"] });
      onStatusChanged?.();
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to disconnect integration.");
    },
  });

  const activeSpec =
    PRODUCTIVITY_PROVIDER_SPECS.find((s) => s.id === activeId) || PRODUCTIVITY_PROVIDER_SPECS[0];
  const activeRemote: ProductivityProviderState | undefined = integrationsMap[activeSpec.id];
  const activeDraft = drafts[activeSpec.id] || EMPTY_DRAFT;
  const activeMethodTab: ConnectionMethodTab = activeSpec.supportsPlatformOneClick
    ? methodTabByProvider[activeSpec.id] || "platform"
    : "manual";
  const setActiveMethodTab = (mode: ConnectionMethodTab) =>
    setMethodTabByProvider((prev) => ({ ...prev, [activeSpec.id]: mode }));

  const redirectUri = activeSpec.callbackPath ? `${origin}${activeSpec.callbackPath}` : "";
  const isAuthenticated = Boolean(activeRemote?.authenticated);
  const isPlatformConnected = isAuthenticated && activeRemote?.connectionMode === "platform";
  const isManualConnected = isAuthenticated && activeRemote?.connectionMode === "manual";
  const isPlatformReady = Boolean(activeRemote?.platformAvailable);
  const canAuthenticateManual = Boolean(activeRemote?.canAuthenticateManual ?? activeRemote?.canAuthenticate);

  const updateDraft = (patch: Partial<FormDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [activeSpec.id]: {
        ...(prev[activeSpec.id] || EMPTY_DRAFT),
        ...patch,
      },
    }));
  };

  const copyText = async (text: string, label = "Redirect URI") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(text);
      toast.success(`${label} copied to clipboard.`);
      setTimeout(() => setCopiedId((curr) => (curr === text ? null : curr)), 2000);
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  const handleJsonFileUpload = async (file: File, onProgress: (fraction: number) => void) => {
    onProgress(0.3);
    const content = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read selected file."));
      reader.readAsText(file);
    });
    let parsed: any;
    try {
      parsed = JSON.parse(content);
    } catch {
      const msg = "Selected file is not valid JSON.";
      toast.error(msg);
      throw new Error(msg);
    }
    if (!parsed.client_email || !parsed.private_key) {
      const msg = "JSON file is missing client_email or private_key.";
      toast.error(msg);
      throw new Error(msg);
    }
    updateDraft({ serviceAccountJson: content });
    onProgress(1);
    toast.success(`Loaded Service Account JSON (${parsed.client_email}). Click Save Changes to encrypt and store.`);
    return { clientEmail: parsed.client_email };
  };

  const filteredSpecs = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return PRODUCTIVITY_PROVIDER_SPECS;
    return PRODUCTIVITY_PROVIDER_SPECS.filter(
      (s) =>
        s.shortName.toLowerCase().includes(q) ||
        s.groupLabel.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q),
    );
  }, [sidebarSearch]);

  const authenticatedCount = PRODUCTIVITY_PROVIDER_SPECS.filter(
    (s) => integrationsMap[s.id]?.authenticated,
  ).length;

  // Xero dynamic account dropdowns
  const xeroAccounts = activeRemote?.xeroAccounts || [];
  const xeroSalesAccounts = xeroAccounts.filter((a) =>
    ["REVENUE", "SALES", "OTHERINCOME"].includes(a.type.toUpperCase()),
  );
  const xeroPurchaseAccounts = xeroAccounts.filter((a) =>
    ["EXPENSE", "DIRECTCOSTS", "OVERHEADS", "CURRLIAB"].includes(a.type.toUpperCase()),
  );
  const salesDropdownOptions = xeroSalesAccounts.length > 0 ? xeroSalesAccounts : xeroAccounts;
  const purchaseDropdownOptions = xeroPurchaseAccounts.length > 0 ? xeroPurchaseAccounts : xeroAccounts;

  const isZoomS2sMode =
    activeSpec.id === "zoom-meeting" && Boolean(activeDraft.accountId.trim());

  const isVerifyOnlyProvider =
    isZoomS2sMode ||
    activeSpec.authMechanism === "s2s_oauth" ||
    activeSpec.authMechanism === "api_key" ||
    activeSpec.authMechanism === "shopify_dual" ||
    activeSpec.authMechanism === "api_token";

  const toggleSecretVis = (key: string) =>
    setShowSecretMap((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Navigation Sidebar — All 17 Add-on Integrations grouped cleanly */}
      <Card className="lg:col-span-4 xl:col-span-3 border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <div className="px-4 py-3.5 border-b border-border/70 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-foreground">Tenant Add-on Settings</h2>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {PRODUCTIVITY_PROVIDER_SPECS.length} OAuth &amp; API Integrations
              </p>
            </div>
            <Badge variant={authenticatedCount > 0 ? "success" : "soft"} className="text-[10px] px-2 py-0.5">
              {authenticatedCount}/{PRODUCTIVITY_PROVIDER_SPECS.length} Live
            </Badge>
          </div>
          <div className="relative">
            <i className="ph ph-magnifying-glass text-muted-foreground text-sm absolute left-2.5 top-2.5 pointer-events-none" aria-hidden="true" />
            <Input
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="Filter integrations..."
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>

        <div className="p-2 space-y-3 max-h-[680px] overflow-y-auto">
          {INTEGRATION_GROUP_META.map((grp) => {
            const items = filteredSpecs.filter((s) => s.group === grp.id);
            if (items.length === 0) return null;
            return (
              <div key={grp.id} className="space-y-1">
                <div className="px-2.5 pt-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  <i className={cn("ph", grp.icon, "text-xs")} aria-hidden="true" />
                  <span>{grp.label}</span>
                </div>
                {items.map((spec) => {
                  const state = integrationsMap[spec.id];
                  const isSelected = spec.id === activeSpec.id;
                  const authed = Boolean(state?.authenticated);
                  const enabled = Boolean(state?.enabled);

                  return (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => setActiveId(spec.id)}
                      className={cn(
                        "w-full text-left rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer",
                        isSelected
                          ? "bg-primary/10 text-primary border border-primary/25"
                          : "hover:bg-muted/60 text-foreground border border-transparent",
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={cn(
                            "size-7 rounded-lg border flex items-center justify-center shrink-0",
                            spec.iconBg,
                          )}
                        >
                          {renderProductivityLogo(spec.id, 16)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{spec.shortName}</p>
                          <p className="text-[10px] text-muted-foreground truncate">
                            {authed
                              ? state?.connectedAccountEmail || state?.connectedAccountName || "Connected"
                              : state?.platformAvailable && spec.supportsPlatformOneClick
                                ? "1-Click Ready"
                                : enabled
                                  ? "Enabled • Setup"
                                  : "Not Connected"}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "size-2 rounded-full shrink-0",
                          authed
                            ? "bg-emerald-500"
                            : state?.platformAvailable || state?.canAuthenticate
                              ? "bg-amber-500"
                              : "bg-slate-300 dark:bg-slate-600",
                        )}
                      />
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        <div className="px-4 py-2.5 border-t border-border/60 bg-muted/25 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>AES-256-GCM Vault</span>
          <button
            type="button"
            onClick={() => refetch()}
            className="text-primary hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <i className={cn("ph ph-arrows-clockwise", isLoading && "animate-spin")} aria-hidden="true" />
            Sync
          </button>
        </div>
      </Card>

      {/* Right Active Settings Card */}
      <Card className="lg:col-span-8 xl:col-span-9 border border-border/80 rounded-xl bg-card shadow-xs">
        {/* Card Header */}
        <div className="px-6 py-4 border-b border-border/70 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={cn(
                "size-11 rounded-xl border flex items-center justify-center shrink-0",
                activeSpec.iconBg,
              )}
            >
              {renderProductivityLogo(activeSpec.id, 24)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-foreground">{activeSpec.title}</h2>
                {isAuthenticated ? (
                  <Badge variant="success" className="text-[11px] gap-1">
                    <i className="ph-fill ph-check-circle" aria-hidden="true" />
                    Authenticated
                    {activeSpec.supportsPlatformOneClick
                      ? ` (${isPlatformConnected ? "One-Click" : "Manual"})`
                      : ""}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[11px] text-muted-foreground">
                    Not Authenticated
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">{activeSpec.subtitle}</p>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate(activeSpec.id)}
            className="h-9 px-4 text-xs bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 shrink-0"
          >
            {saveMutation.isPending ? (
              <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
            ) : (
              <i className="ph ph-floppy-disk" aria-hidden="true" />
            )}
            Save Changes
          </Button>
        </div>

        <CardContent className="p-6 space-y-6">
          {/* 2026 Modernization Callout (for Salesforce PKCE, Shopify Client Credentials, Zoom Granular Scopes, Zoho Multi-DC, Google Calendar) */}
          {activeSpec.modernizationNote && (
            <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-4 py-3 flex items-start gap-2.5 text-xs text-indigo-700 dark:text-indigo-300">
              <i className="ph-duotone ph-sparkle text-base shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                <span className="font-bold">2026 Verified Flow:</span> {activeSpec.modernizationNote}
              </p>
            </div>
          )}

          {/* Dual-Mode Switcher (ONLY for Google & Microsoft providers that have Super Admin Platform App support) */}
          {activeSpec.supportsPlatformOneClick && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1.5 rounded-xl border border-border/80 bg-muted/30">
              <button
                type="button"
                onClick={() => setActiveMethodTab("platform")}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-left transition-all border cursor-pointer",
                  activeMethodTab === "platform"
                    ? "bg-background border-emerald-500/40 shadow-xs text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-background/50",
                )}
              >
                <div
                  className={cn(
                    "size-9 rounded-lg flex items-center justify-center shrink-0",
                    activeMethodTab === "platform"
                      ? "bg-emerald-500/15 text-emerald-600"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <i className="ph-duotone ph-plugs-connected text-lg" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-xs font-bold leading-tight">One-Click Connect</p>
                    <Badge
                      variant={isPlatformConnected || isPlatformReady ? "success" : "warning"}
                      className="text-[9px] px-1.5 py-0 h-4"
                    >
                      {isPlatformConnected ? "Connected" : isPlatformReady ? "Ready" : "Admin Setup"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                    Uses Platform {activeSpec.platformVendorLabel} App (Zero Console Setup)
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveMethodTab("manual")}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-left transition-all border cursor-pointer",
                  activeMethodTab === "manual"
                    ? "bg-background border-primary/40 shadow-xs text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-background/50",
                )}
              >
                <div
                  className={cn(
                    "size-9 rounded-lg flex items-center justify-center shrink-0",
                    activeMethodTab === "manual"
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <i className="ph-duotone ph-key text-lg" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-xs font-bold leading-tight">
                      {activeSpec.id === "google-calendar" ? "Service Account JSON / Manual" : "Manual Config"}
                    </p>
                    {isManualConnected && (
                      <Badge variant="success" className="text-[9px] px-1.5 py-0 h-4">
                        Connected
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                    {activeSpec.id === "google-calendar"
                      ? "Google Calendar ID & Service Account JSON Key"
                      : "Your Own Client ID, Client Secret & Redirect URI"}
                  </p>
                </div>
              </button>
            </div>
          )}

          {/* Enable Integration Toggle (always present) */}
          <div className="rounded-xl border border-border/80 bg-muted/20 px-4 py-3.5 flex items-center justify-between gap-4">
            <div>
              <Label htmlFor={`enable-${activeSpec.id}`} className="text-sm font-semibold text-foreground cursor-pointer">
                {activeSpec.enableTitle}
              </Label>
              <p className="text-xs text-muted-foreground mt-0.5">{activeSpec.enableDescription}</p>
            </div>
            <Switch
              id={`enable-${activeSpec.id}`}
              checked={activeDraft.enabled}
              onCheckedChange={(checked) => updateDraft({ enabled: checked })}
              aria-label={activeSpec.enableTitle}
            />
          </div>

          {/* ═══ TAB 1: ONE-CLICK CONNECT (SUPER ADMIN CENTRAL APP) ═══ */}
          {activeSpec.supportsPlatformOneClick && activeMethodTab === "platform" ? (
            <div className="space-y-5">
              {isPlatformReady ? (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 flex items-start gap-3">
                  <i className="ph-duotone ph-sparkle text-xl text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-foreground">
                      Platform {activeSpec.platformVendorLabel} App is Active
                    </p>
                    <p className="text-muted-foreground leading-relaxed">
                      Your Super Admin has configured the central OAuth app. Connect your company {activeSpec.shortName} account in one click—no developer console setup required.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 text-xs">
                    <i className="ph-duotone ph-warning-circle text-xl text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="font-bold text-foreground">One-Click Connect Awaits Super Admin Configuration</p>
                      <p className="text-muted-foreground leading-relaxed">
                        Ask your Super Admin to configure the central {activeSpec.platformVendorLabel} App under{" "}
                        <strong>Super Admin → Platform Integrations</strong>, or switch to Manual Config to enter your own credentials.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveMethodTab("manual")}
                    className="h-8 text-xs shrink-0"
                  >
                    Switch to Manual Config
                  </Button>
                </div>
              )}

              {/* Optional Calendar ID for Google Meet / Google Calendar in One-Click mode */}
              {(activeSpec.id === "google-meet" || activeSpec.id === "google-calendar") && (
                <div className="space-y-1.5 max-w-md">
                  <Label className="text-xs font-semibold text-foreground">
                    {activeSpec.id === "google-calendar" ? "Google Calendar ID" : "Calendar ID (Optional)"}
                  </Label>
                  <Input
                    value={activeDraft.calendarId}
                    onChange={(e) => updateDraft({ calendarId: e.target.value })}
                    placeholder="primary (or calendar-id@group.calendar.google.com)"
                    className="h-9 text-xs"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Leave blank or enter <code>primary</code> to use your main calendar.
                  </p>
                </div>
              )}

              {activeSpec.hasEmailField && (
                <div className="space-y-1.5 max-w-md">
                  <Label className="text-xs font-semibold text-foreground">
                    Microsoft / OneNote Account Email (Optional)
                  </Label>
                  <Input
                    type="email"
                    value={activeDraft.email}
                    onChange={(e) => updateDraft({ email: e.target.value })}
                    placeholder="name@company.com"
                    className="h-9 text-xs"
                  />
                </div>
              )}

              {/* One-Click Auth Status */}
              <div
                className={cn(
                  "rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4",
                  isAuthenticated ? "border-emerald-500/30 bg-emerald-500/5" : "border-border/80 bg-background",
                )}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-foreground">Authentication Status</h3>
                    <Badge variant={isAuthenticated ? "success" : "warning"} className="text-[11px] gap-1">
                      <i className={cn("ph-fill", isAuthenticated ? "ph-check-circle" : "ph-warning-circle")} aria-hidden="true" />
                      {isAuthenticated ? "Authenticated" : "Not Authenticated"}
                    </Badge>
                  </div>
                  {isAuthenticated ? (
                    <p className="text-xs text-muted-foreground">
                      Connected via{" "}
                      <span className="font-semibold text-foreground">
                        {isPlatformConnected ? "One-Click Platform App" : "Manual Config"}
                      </span>{" "}
                      as{" "}
                      <span className="font-semibold text-foreground">
                        {activeRemote?.connectedAccountEmail || activeRemote?.connectedAccountName || "Authorized Account"}
                      </span>
                      {activeRemote?.authenticatedAt
                        ? ` • ${format(new Date(activeRemote.authenticatedAt), "dd MMM yyyy, hh:mm a")}`
                        : ""}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {isPlatformReady
                        ? `Click below to sign in and connect ${activeSpec.shortName}.`
                        : "Waiting for Super Admin to enable the central platform OAuth app."}
                    </p>
                  )}
                  {activeRemote?.lastError && !isAuthenticated && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5 pt-1">
                      <i className="ph-fill ph-x-circle shrink-0" aria-hidden="true" />
                      <span>{activeRemote.lastError}</span>
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {isAuthenticated ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!isPlatformReady || authenticateMutation.isPending}
                        onClick={() => authenticateMutation.mutate({ providerId: activeSpec.id, mode: "platform" })}
                        className="h-9 px-3.5 text-xs gap-1.5"
                      >
                        {authenticateMutation.isPending ? (
                          <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
                        ) : (
                          <i className="ph ph-arrows-clockwise" aria-hidden="true" />
                        )}
                        Reconnect
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={disconnectMutation.isPending}
                        onClick={() => disconnectMutation.mutate(activeSpec.id)}
                        className="h-9 px-3.5 text-xs text-rose-600 border-rose-500/30 hover:bg-rose-500/10 gap-1.5"
                      >
                        <i className="ph ph-plugs" aria-hidden="true" />
                        Disconnect
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      disabled={!isPlatformReady || authenticateMutation.isPending}
                      onClick={() => authenticateMutation.mutate({ providerId: activeSpec.id, mode: "platform" })}
                      className="h-9 px-4 text-xs bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
                    >
                      {authenticateMutation.isPending ? (
                        <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
                      ) : (
                        <i className="ph ph-plugs-connected" aria-hidden="true" />
                      )}
                      {activeSpec.oneClickButtonLabel || `Connect ${activeSpec.shortName}`}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* ═══ TAB 2: MANUAL / DIRECT API CONFIGURATION ═══ */
            <div className="space-y-6">
              {/* Redirect URI Callout (for all OAuth redirect providers except Google Calendar Service Account primary block) */}
              {redirectUri && activeSpec.id !== "google-calendar" && (
                <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-4 space-y-2.5">
                  <div className="flex items-start gap-2 text-xs text-sky-700 dark:text-sky-300">
                    <i className="ph-fill ph-info text-base shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="font-medium leading-relaxed">
                      <span className="font-bold">Note:</span> {activeSpec.redirectNote}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={redirectUri}
                      aria-label="Authorised redirect URI"
                      className="h-9 text-xs font-mono bg-background border-border/80 select-all"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copyText(redirectUri)}
                      className="h-9 px-3.5 text-xs gap-1.5 shrink-0"
                    >
                      <i
                        className={cn(copiedId === redirectUri ? "ph-fill ph-check text-emerald-600" : "ph ph-copy")}
                        aria-hidden="true"
                      />
                      {copiedId === redirectUri ? "Copied" : "Copy"}
                    </Button>
                  </div>
                </div>
              )}

              {/* ── PROVIDER-SPECIFIC FORMS ── */}

              {/* A. GOOGLE CALENDAR SERVICE ACCOUNT JSON FORM */}
              {activeSpec.id === "google-calendar" && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="gcal-id" className="text-xs font-semibold text-foreground">
                      Google Calendar ID <span className="text-rose-600">*</span>
                    </Label>
                    <Input
                      id="gcal-id"
                      value={activeDraft.calendarId}
                      onChange={(e) => updateDraft({ calendarId: e.target.value })}
                      placeholder="primary or your-calendar@group.calendar.google.com"
                      className="h-9 text-xs"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Find this in Google Calendar Settings → Integrate calendar → Calendar ID
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <Label htmlFor="gcal-json" className="text-xs font-semibold text-foreground">
                        Google Calendar JSON File <span className="text-rose-600">*</span>
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        To start the synchronization process, upload your Service Account JSON key file or paste its JSON content below.
                      </p>
                    </div>

                    <AnimatedFileUpload
                      variant="compact"
                      title="Service Account JSON Key"
                      subtitle="Drop or browse .json credentials · AES-256 encrypted on save"
                      badgeLabel="AES-256"
                      accept=".json,application/json"
                      multiple={false}
                      currentFileName={
                        activeRemote?.hasServiceAccountJson
                          ? activeRemote.serviceAccountEmail || "Stored service-account.json"
                          : null
                      }
                      onUploadFile={handleJsonFileUpload}
                      onRemoveFile={() => updateDraft({ serviceAccountJson: "" })}
                    />

                    {activeRemote?.hasServiceAccountJson && (
                      <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <i className="ph-fill ph-shield-check text-emerald-600 text-base shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            Encrypted JSON stored for{" "}
                            <strong className="font-mono">{activeRemote.serviceAccountEmail}</strong>
                          </span>
                        </div>
                        {activeRemote.serviceAccountEmail && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => copyText(activeRemote.serviceAccountEmail!, "Service Account Email")}
                            className="h-7 text-[11px] gap-1 shrink-0"
                          >
                            <i className="ph ph-copy" aria-hidden="true" /> Copy Share Email
                          </Button>
                        )}
                      </div>
                    )}

                    <textarea
                      id="gcal-json"
                      rows={5}
                      value={activeDraft.serviceAccountJson}
                      onChange={(e) => updateDraft({ serviceAccountJson: e.target.value })}
                      placeholder={
                        activeRemote?.hasServiceAccountJson
                          ? "Encrypted JSON key is stored safely. Paste a new JSON key here only if you want to replace it..."
                          : '{ "type": "service_account", "project_id": "...", "client_email": "...", "private_key": "-----BEGIN PRIVATE KEY-----..." }'
                      }
                      className="w-full rounded-lg border border-border/80 bg-background p-3 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                </div>
              )}

              {/* B. XERO / QUICKBOOKS ENVIRONMENT MODE (Sandbox | Live) */}
              {(activeSpec.id === "xero" || activeSpec.id === "quickbooks") && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-foreground">
                    {activeSpec.id === "xero" ? "Xero Mode" : "QuickBooks Mode"}
                  </Label>
                  <div className="grid grid-cols-2 gap-2 max-w-xs">
                    {(["sandbox", "live"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updateDraft({ environmentMode: m })}
                        className={cn(
                          "h-9 rounded-lg border text-xs font-semibold capitalize transition-colors cursor-pointer",
                          activeDraft.environmentMode === m
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border/80 bg-background text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Use sandbox credentials for development and testing, or Live for production accounting sync.
                  </p>
                </div>
              )}

              {/* C. STANDARD OAUTH / S2S / SALESFORCE CLIENT ID & CLIENT SECRET FIELDS */}
              {[
                "google-slides",
                "google-sheets",
                "onenote",
                "google-form",
                "google-docs",
                "google-meet",
                "outlook-calendar",
                "microsoft-teams",
                "zoho-meeting",
                "zoom-meeting",
                "sage",
                "xero",
                "quickbooks",
                "salesforce",
              ].includes(activeSpec.id) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor={`cid-${activeSpec.id}`} className="text-xs font-semibold text-foreground">
                      {activeSpec.clientIdLabel || "Client ID"} <span className="text-rose-600">*</span>
                    </Label>
                    <Input
                      id={`cid-${activeSpec.id}`}
                      value={activeDraft.clientId}
                      onChange={(e) => updateDraft({ clientId: e.target.value })}
                      placeholder={`Enter ${activeSpec.clientIdLabel || "Client ID"}`}
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor={`csec-${activeSpec.id}`} className="text-xs font-semibold text-foreground">
                        {activeSpec.clientSecretLabel || "Client Secret"} <span className="text-rose-600">*</span>
                      </Label>
                      <span className="text-[11px] text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 font-medium">
                        <i className="ph-fill ph-shield-check" aria-hidden="true" />
                        AES-256 Encrypted
                      </span>
                    </div>
                    <div className="relative">
                      <Input
                        id={`csec-${activeSpec.id}`}
                        type={showSecretMap[activeSpec.id] ? "text" : "password"}
                        value={activeDraft.clientSecret}
                        onFocus={() => {
                          if (/^[•*]+$/.test(activeDraft.clientSecret.trim())) {
                            updateDraft({ clientSecret: "" });
                          }
                        }}
                        onChange={(e) => updateDraft({ clientSecret: e.target.value })}
                        placeholder={
                          activeRemote?.hasClientSecret
                            ? "Saved (enter new secret to replace)"
                            : `Enter ${activeSpec.clientSecretLabel || "Client Secret"}`
                        }
                        className="h-9 text-xs pr-9"
                      />
                      <button
                        type="button"
                        onClick={() => toggleSecretVis(activeSpec.id)}
                        aria-label="Toggle secret visibility"
                        className="absolute inset-y-0 right-0 px-2.5 flex items-center text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <i
                          className={cn(showSecretMap[activeSpec.id] ? "ph ph-eye-slash" : "ph ph-eye", "text-base")}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>

                  {/* Extra Provider-Specific Fields */}
                  {activeSpec.id === "google-meet" && (
                    <div className="space-y-1.5 md:col-span-2">
                      <Label className="text-xs font-semibold text-foreground">Calendar ID</Label>
                      <Input
                        value={activeDraft.calendarId}
                        onChange={(e) => updateDraft({ calendarId: e.target.value })}
                        placeholder="primary (or calendar-id@group.calendar.google.com)"
                        className="h-9 text-xs"
                      />
                    </div>
                  )}

                  {activeSpec.id === "onenote" && (
                    <div className="space-y-1.5 md:col-span-2">
                      <Label className="text-xs font-semibold text-foreground">Email</Label>
                      <Input
                        type="email"
                        value={activeDraft.email}
                        onChange={(e) => updateDraft({ email: e.target.value })}
                        placeholder="name@company.com (Microsoft / OneNote account email)"
                        className="h-9 text-xs"
                      />
                    </div>
                  )}

                  {(activeSpec.id === "outlook-calendar" || activeSpec.id === "microsoft-teams") && (
                    <div className="space-y-1.5 md:col-span-2">
                      <Label className="text-xs font-semibold text-foreground">Tenant ID</Label>
                      <Input
                        value={activeDraft.azureTenantId}
                        onChange={(e) => updateDraft({ azureTenantId: e.target.value })}
                        placeholder="common"
                        className="h-9 text-xs font-mono"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Use &ldquo;common&rdquo; for multi-tenant or your specific Azure Directory (Tenant) ID
                      </p>
                    </div>
                  )}

                  {activeSpec.id === "zoho-meeting" && (
                    <div className="space-y-1.5 md:col-span-2">
                      <Label className="text-xs font-semibold text-foreground">Zoho Data Center Region</Label>
                      <Select
                        value={activeDraft.zohoRegion}
                        onValueChange={(v) => updateDraft({ zohoRegion: v })}
                      >
                        <SelectTrigger className="h-9 text-xs max-w-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="com" className="text-xs">United States (accounts.zoho.com)</SelectItem>
                          <SelectItem value="in" className="text-xs">India (accounts.zoho.in)</SelectItem>
                          <SelectItem value="eu" className="text-xs">Europe (accounts.zoho.eu)</SelectItem>
                          <SelectItem value="com.au" className="text-xs">Australia (accounts.zoho.com.au)</SelectItem>
                          <SelectItem value="jp" className="text-xs">Japan (accounts.zoho.jp)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {activeSpec.id === "zoom-meeting" && (
                    <div className="space-y-1.5 md:col-span-2">
                      <Label className="text-xs font-semibold text-foreground">
                        Account ID <span className="text-muted-foreground font-normal">(Optional — Server-to-Server OAuth only)</span>
                      </Label>
                      <Input
                        value={activeDraft.accountId}
                        onChange={(e) => updateDraft({ accountId: e.target.value })}
                        placeholder="Leave blank for standard Zoom OAuth Redirect flow, or enter S2S Account ID"
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                  )}

                  {activeSpec.id === "salesforce" && (
                    <div className="space-y-1.5 md:col-span-2">
                      <Label className="text-xs font-semibold text-foreground">
                        Salesforce Login / My Domain URL
                      </Label>
                      <Input
                        value={activeDraft.salesforceLoginUrl}
                        onChange={(e) => updateDraft({ salesforceLoginUrl: e.target.value })}
                        placeholder="https://login.salesforce.com (or https://yourcompany.my.salesforce.com)"
                        className="h-9 text-xs font-mono"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Use <code>https://login.salesforce.com</code> for production, <code>https://test.salesforce.com</code> for sandbox, or your org My Domain URL.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* D. XERO DEFAULT ACCOUNTS + SYNCHRONIZATION NOTICES */}
              {activeSpec.id === "xero" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-xs font-semibold text-foreground">Default Sales Account</Label>
                        {isAuthenticated && (
                          <button
                            type="button"
                            onClick={() => verifyMutation.mutate("xero")}
                            disabled={verifyMutation.isPending}
                            className="text-[11px] text-primary hover:underline cursor-pointer"
                          >
                            {verifyMutation.isPending ? "Refreshing..." : "Sync Accounts"}
                          </button>
                        )}
                      </div>
                      <Select
                        value={activeDraft.defaultSalesAccount || "__none__"}
                        onValueChange={(v) => updateDraft({ defaultSalesAccount: v === "__none__" ? "" : v })}
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue placeholder="No accounts found" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__" className="text-xs text-muted-foreground">
                            {salesDropdownOptions.length === 0 ? "No accounts found (Connect Xero first)" : "Select Sales Account"}
                          </SelectItem>
                          {salesDropdownOptions.map((a) => (
                            <SelectItem key={a.accountId} value={a.code} className="text-xs">
                              {a.code} — {a.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-[11px] text-muted-foreground">
                        Sales account used for recording invoice payments
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-foreground">Default Purchase Account</Label>
                      <Select
                        value={activeDraft.defaultPurchaseAccount || "__none__"}
                        onValueChange={(v) => updateDraft({ defaultPurchaseAccount: v === "__none__" ? "" : v })}
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue placeholder="No accounts found" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__" className="text-xs text-muted-foreground">
                            {purchaseDropdownOptions.length === 0 ? "No accounts found (Connect Xero first)" : "Select Purchase Account"}
                          </SelectItem>
                          {purchaseDropdownOptions.map((a) => (
                            <SelectItem key={a.accountId} value={a.code} className="text-xs">
                              {a.code} — {a.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-[11px] text-muted-foreground">
                        Purchase account used for recording bill payments
                      </p>
                    </div>
                  </div>

                  {/* Xero Important Synchronization Notices */}
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-2 text-xs">
                    <h4 className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                      <i className="ph-fill ph-warning text-base" aria-hidden="true" />
                      Important Synchronization Notices
                    </h4>
                    <ul className="space-y-1 text-muted-foreground list-disc list-inside">
                      <li>
                        <strong className="text-foreground">Tax Limitation:</strong> Xero only supports one tax per product. Only the first tax will be synchronized.
                      </li>
                      <li>
                        <strong className="text-foreground">Discount Limitation:</strong> Xero does not support Discount % on Purchase Invoices. Please avoid using percentage discounts for bills.
                      </li>
                    </ul>
                  </div>
                </div>
              )}

              {/* E. WOOCOMMERCE FORM */}
              {activeSpec.id === "woocommerce" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-xs font-semibold text-foreground">
                      Store URL <span className="text-rose-600">*</span>
                    </Label>
                    <Input
                      value={activeDraft.storeUrl}
                      onChange={(e) => updateDraft({ storeUrl: e.target.value })}
                      placeholder="https://store.yourcompany.com"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">
                      Consumer Key <span className="text-rose-600">*</span>
                    </Label>
                    <Input
                      value={activeDraft.consumerKey}
                      onChange={(e) => updateDraft({ consumerKey: e.target.value })}
                      placeholder="ck_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold text-foreground">
                        Consumer Secret <span className="text-rose-600">*</span>
                      </Label>
                      <span className="text-[11px] text-emerald-600 font-medium">AES-256 Encrypted</span>
                    </div>
                    <div className="relative">
                      <Input
                        type={showSecretMap["wc"] ? "text" : "password"}
                        value={activeDraft.consumerSecret}
                        onFocus={() => {
                          if (/^[•*]+$/.test(activeDraft.consumerSecret.trim())) {
                            updateDraft({ consumerSecret: "" });
                          }
                        }}
                        onChange={(e) => updateDraft({ consumerSecret: e.target.value })}
                        placeholder={activeRemote?.hasConsumerSecret ? "Saved (enter new to replace)" : "cs_..."}
                        className="h-9 text-xs pr-9 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => toggleSecretVis("wc")}
                        className="absolute inset-y-0 right-0 px-2.5 flex items-center text-muted-foreground hover:text-foreground cursor-pointer"
                        aria-label="Toggle Consumer Secret visibility"
                      >
                        <i className={cn(showSecretMap["wc"] ? "ph ph-eye-slash" : "ph ph-eye", "text-base")} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* F. SHOPIFY DUAL AUTH FORM (2026 Client Credentials OR Legacy Access Token) */}
              {activeSpec.id === "shopify" && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">Authentication Method</Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updateDraft({ shopifyAuthMode: "client_credentials" })}
                        className={cn(
                          "rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer",
                          activeDraft.shopifyAuthMode === "client_credentials"
                            ? "border-primary bg-primary/10 text-primary font-semibold"
                            : "border-border/80 bg-background text-muted-foreground hover:text-foreground",
                        )}
                      >
                        Dev Dashboard Client Credentials (2026 Recommended)
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDraft({ shopifyAuthMode: "access_token" })}
                        className={cn(
                          "rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer",
                          activeDraft.shopifyAuthMode === "access_token"
                            ? "border-primary bg-primary/10 text-primary font-semibold"
                            : "border-border/80 bg-background text-muted-foreground hover:text-foreground",
                        )}
                      >
                        Legacy Custom App Access Token (shpat_...)
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">
                      Store URL <span className="text-rose-600">*</span>
                    </Label>
                    <div className="flex items-center gap-2">
                      <Input
                        value={activeDraft.storeUrl}
                        onChange={(e) => updateDraft({ storeUrl: e.target.value })}
                        placeholder="your-store.myshopify.com"
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Enter your Shopify store subdomain (automatically appends <code>.myshopify.com</code> if omitted)
                    </p>
                  </div>

                  {activeDraft.shopifyAuthMode === "client_credentials" ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-foreground">
                          Client ID <span className="text-rose-600">*</span>
                        </Label>
                        <Input
                          value={activeDraft.clientId}
                          onChange={(e) => updateDraft({ clientId: e.target.value })}
                          placeholder="Shopify Dev Dashboard Client ID"
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs font-semibold text-foreground">
                            Client Secret <span className="text-rose-600">*</span>
                          </Label>
                          <span className="text-[11px] text-emerald-600 font-medium">AES-256 Encrypted</span>
                        </div>
                        <div className="relative">
                          <Input
                            type={showSecretMap["shopify-sec"] ? "text" : "password"}
                            value={activeDraft.clientSecret}
                            onFocus={() => {
                              if (/^[•*]+$/.test(activeDraft.clientSecret.trim())) {
                                updateDraft({ clientSecret: "" });
                              }
                            }}
                            onChange={(e) => updateDraft({ clientSecret: e.target.value })}
                            placeholder={activeRemote?.hasClientSecret ? "Saved (enter new to replace)" : "shpss_..."}
                            className="h-9 text-xs pr-9 font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => toggleSecretVis("shopify-sec")}
                            className="absolute inset-y-0 right-0 px-2.5 flex items-center text-muted-foreground hover:text-foreground cursor-pointer"
                            aria-label="Toggle Shopify secret visibility"
                          >
                            <i className={cn(showSecretMap["shopify-sec"] ? "ph ph-eye-slash" : "ph ph-eye", "text-base")} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold text-foreground">
                          Access Token <span className="text-rose-600">*</span>
                        </Label>
                        <span className="text-[11px] text-emerald-600 font-medium">AES-256 Encrypted</span>
                      </div>
                      <div className="relative">
                        <Input
                          type={showSecretMap["shopify-tok"] ? "text" : "password"}
                          value={activeDraft.accessToken}
                          onFocus={() => {
                            if (/^[•*]+$/.test(activeDraft.accessToken.trim())) {
                              updateDraft({ accessToken: "" });
                            }
                          }}
                          onChange={(e) => updateDraft({ accessToken: e.target.value })}
                          placeholder={activeRemote?.hasAccessToken ? "Saved (enter new to replace)" : "shpat_..."}
                          className="h-9 text-xs pr-9 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => toggleSecretVis("shopify-tok")}
                          className="absolute inset-y-0 right-0 px-2.5 flex items-center text-muted-foreground hover:text-foreground cursor-pointer"
                          aria-label="Toggle Shopify access token visibility"
                        >
                          <i className={cn(showSecretMap["shopify-tok"] ? "ph ph-eye-slash" : "ph ph-eye", "text-base")} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* G. JIRA FORM */}
              {activeSpec.id === "jira" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-xs font-semibold text-foreground">
                      Jira URL <span className="text-rose-600">*</span>
                    </Label>
                    <Input
                      value={activeDraft.jiraUrl}
                      onChange={(e) => updateDraft({ jiraUrl: e.target.value })}
                      placeholder="https://yourcompany.atlassian.net"
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">
                      Jira Email <span className="text-rose-600">*</span>
                    </Label>
                    <Input
                      type="email"
                      value={activeDraft.jiraEmail}
                      onChange={(e) => updateDraft({ jiraEmail: e.target.value })}
                      placeholder="user@company.com"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold text-foreground">
                        Jira API Token <span className="text-rose-600">*</span>
                      </Label>
                      <span className="text-[11px] text-emerald-600 font-medium">AES-256 Encrypted</span>
                    </div>
                    <div className="relative">
                      <Input
                        type={showSecretMap["jira-tok"] ? "text" : "password"}
                        value={activeDraft.apiToken}
                        onFocus={() => {
                          if (/^[•*]+$/.test(activeDraft.apiToken.trim())) {
                            updateDraft({ apiToken: "" });
                          }
                        }}
                        onChange={(e) => updateDraft({ apiToken: e.target.value })}
                        placeholder={activeRemote?.hasApiToken ? "Saved (enter new to replace)" : "ATATT3x..."}
                        className="h-9 text-xs pr-9 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => toggleSecretVis("jira-tok")}
                        className="absolute inset-y-0 right-0 px-2.5 flex items-center text-muted-foreground hover:text-foreground cursor-pointer"
                        aria-label="Toggle Jira token visibility"
                      >
                        <i className={cn(showSecretMap["jira-tok"] ? "ph ph-eye-slash" : "ph ph-eye", "text-base")} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Setup Instructions */}
              <div className="rounded-xl border border-border/80 bg-muted/25 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                    <i className="ph-duotone ph-list-numbers text-base text-primary" aria-hidden="true" />
                    {activeSpec.instructionsHeading || "Setup Instructions"}
                  </h3>
                  <a
                    href={activeSpec.consoleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <span>Open {activeSpec.consoleLabel}</span>
                    <i className="ph ph-arrow-square-out text-sm" aria-hidden="true" />
                  </a>
                </div>

                <ol className="space-y-1.5 text-xs text-muted-foreground list-decimal list-inside">
                  {activeSpec.instructions.map((step, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {step.prefix}
                      {step.linkText && step.linkUrl ? (
                        <a
                          href={step.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary font-semibold hover:underline"
                        >
                          {step.linkText}
                        </a>
                      ) : null}
                      {step.text}
                      {step.code ? (
                        <code className="ml-1 px-1.5 py-0.5 rounded bg-background border border-border/70 text-[11px] font-mono text-foreground">
                          {step.code}
                        </code>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>

              {/* Manual / Direct API Authentication Status Panel */}
              <div
                className={cn(
                  "rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4",
                  isManualConnected ? "border-emerald-500/30 bg-emerald-500/5" : "border-border/80 bg-background",
                )}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-foreground">Authentication Status</h3>
                    <Badge variant={isManualConnected ? "success" : "warning"} className="text-[11px] gap-1">
                      <i className={cn("ph-fill", isManualConnected ? "ph-check-circle" : "ph-warning-circle")} aria-hidden="true" />
                      {isManualConnected ? "Authenticated" : "Not Authenticated"}
                    </Badge>
                  </div>

                  {isManualConnected ? (
                    <p className="text-xs text-muted-foreground">
                      Connected as{" "}
                      <span className="font-semibold text-foreground">
                        {activeRemote?.connectedAccountName ||
                          activeRemote?.connectedAccountEmail ||
                          activeRemote?.xeroTenantName ||
                          (activeRemote?.realmId ? `Realm ${activeRemote.realmId}` : "Authorized Account")}
                      </span>
                      {activeRemote?.authenticatedAt
                        ? ` • Verified on ${format(new Date(activeRemote.authenticatedAt), "dd MMM yyyy, hh:mm a")}`
                        : ""}
                    </p>
                  ) : !canAuthenticateManual ? (
                    <p className="text-xs text-muted-foreground">
                      {activeSpec.id === "google-calendar"
                        ? "Save Google Calendar ID and Service Account JSON first"
                        : isVerifyOnlyProvider
                          ? "Save required credentials above first, then click Verify"
                          : "Save Client ID and Client Secret first"}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Credentials saved. Click below to{" "}
                      {isVerifyOnlyProvider || activeSpec.id === "google-calendar"
                        ? "verify your live connection"
                        : `authorize ${activeSpec.shortName}`}
                      .
                    </p>
                  )}

                  {activeRemote?.lastError && !isManualConnected && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5 pt-1">
                      <i className="ph-fill ph-x-circle shrink-0" aria-hidden="true" />
                      <span>{activeRemote.lastError}</span>
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {isManualConnected ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={authenticateMutation.isPending || verifyMutation.isPending}
                        onClick={() => {
                          if (isVerifyOnlyProvider || activeSpec.id === "google-calendar") {
                            verifyMutation.mutate(activeSpec.id);
                          } else {
                            authenticateMutation.mutate({ providerId: activeSpec.id, mode: "manual" });
                          }
                        }}
                        className="h-9 px-3.5 text-xs gap-1.5"
                      >
                        {authenticateMutation.isPending || verifyMutation.isPending ? (
                          <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
                        ) : (
                          <i className="ph ph-arrows-clockwise" aria-hidden="true" />
                        )}
                        {isVerifyOnlyProvider || activeSpec.id === "google-calendar" ? "Re-verify" : "Re-authenticate"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={disconnectMutation.isPending}
                        onClick={() => disconnectMutation.mutate(activeSpec.id)}
                        className="h-9 px-3.5 text-xs text-rose-600 border-rose-500/30 hover:bg-rose-500/10 gap-1.5"
                      >
                        <i className="ph ph-plugs" aria-hidden="true" />
                        Disconnect
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      disabled={!canAuthenticateManual || authenticateMutation.isPending || verifyMutation.isPending}
                      onClick={() => {
                        if (isVerifyOnlyProvider || activeSpec.id === "google-calendar") {
                          verifyMutation.mutate(activeSpec.id);
                        } else {
                          authenticateMutation.mutate({ providerId: activeSpec.id, mode: "manual" });
                        }
                      }}
                      className="h-9 px-4 text-xs bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
                    >
                      {authenticateMutation.isPending || verifyMutation.isPending ? (
                        <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
                      ) : (
                        <i className="ph ph-sign-in" aria-hidden="true" />
                      )}
                      {activeSpec.authButtonLabel}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default ProductivityOAuthSettingsWorkbench;
