'use client';

import React, { useEffect, useState } from "react";
import { AnimatedFileUpload } from "@/components/file-upload";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { api } from "@/lib/api";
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
import {
  PRODUCTIVITY_PROVIDER_SPECS,
  type ConnectionMethodTab,
  type ProductivityProviderId,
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

function draftFromRemote(r?: ProductivityProviderState): FormDraft {
  if (!r) return { ...EMPTY_DRAFT };
  return {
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

export interface TenantAddonConfigFormProps {
  providerId: ProductivityProviderId;
  remoteState?: ProductivityProviderState;
  initialMethodTab?: ConnectionMethodTab;
  onSavedOrChanged: () => void;
  onClose?: () => void;
}

export function TenantAddonConfigForm({
  providerId,
  remoteState,
  initialMethodTab,
  onSavedOrChanged,
  onClose,
}: TenantAddonConfigFormProps) {
  const queryClient = useQueryClient();
  const spec =
    PRODUCTIVITY_PROVIDER_SPECS.find((s) => s.id === providerId) || PRODUCTIVITY_PROVIDER_SPECS[0];

  const [origin, setOrigin] = useState("https://www.masterhrms.com");
  const [draft, setDraft] = useState<FormDraft>(() => draftFromRemote(remoteState));
  const [methodTab, setMethodTab] = useState<ConnectionMethodTab>(() => {
    if (!spec.supportsPlatformOneClick) return "manual";
    if (initialMethodTab) return initialMethodTab;
    if (remoteState?.authenticated && remoteState.connectionMode === "manual") return "manual";
    if (spec.id === "google-calendar" && remoteState?.hasServiceAccountJson && !remoteState?.platformAvailable) {
      return "manual";
    }
    return "platform";
  });
  const [showSecretMap, setShowSecretMap] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    setDraft(draftFromRemote(remoteState));
  }, [providerId, remoteState?.updatedAt, remoteState?.authenticated, remoteState?.enabled]);

  useEffect(() => {
    if (!spec.supportsPlatformOneClick) {
      setMethodTab("manual");
      return;
    }
    if (initialMethodTab) {
      setMethodTab(initialMethodTab);
    } else if (remoteState?.authenticated && remoteState.connectionMode === "manual") {
      setMethodTab("manual");
    } else if (spec.id === "google-calendar" && remoteState?.hasServiceAccountJson && !remoteState?.platformAvailable) {
      setMethodTab("manual");
    } else {
      setMethodTab("platform");
    }
  }, [providerId, initialMethodTab, spec.supportsPlatformOneClick]);

  const updateDraft = (patch: Partial<FormDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const toggleSecretVis = (key: string) =>
    setShowSecretMap((prev) => ({ ...prev, [key]: !prev[key] }));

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
    toast.success(
      `Loaded Service Account JSON (${parsed.client_email}). Click Save Changes to encrypt and store.`
    );
    return { clientEmail: parsed.client_email };
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, any> = {
        enabled: draft.enabled,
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
          "zoho-meeting",
          "zoom-meeting",
          "sage",
          "xero",
          "quickbooks",
          "salesforce",
          "shopify",
        ].includes(providerId)
      ) {
        payload.clientId = draft.clientId.trim();
        payload.clientSecret = draft.clientSecret.trim();
      }

      if (providerId === "onenote") payload.email = draft.email.trim();
      if (providerId === "google-meet" || providerId === "google-calendar") {
        payload.calendarId = draft.calendarId.trim();
      }
      if (providerId === "google-calendar" && draft.serviceAccountJson.trim()) {
        payload.serviceAccountJson = draft.serviceAccountJson.trim();
      }
      if (providerId === "outlook-calendar" || providerId === "microsoft-teams") {
        payload.azureTenantId = draft.azureTenantId.trim() || "common";
      }
      if (providerId === "zoho-meeting") payload.zohoRegion = draft.zohoRegion;
      if (providerId === "zoom-meeting") payload.accountId = draft.accountId.trim();
      if (providerId === "xero" || providerId === "quickbooks") {
        payload.environmentMode = draft.environmentMode;
      }
      if (providerId === "xero") {
        payload.defaultSalesAccount = draft.defaultSalesAccount;
        payload.defaultPurchaseAccount = draft.defaultPurchaseAccount;
      }
      if (providerId === "woocommerce") {
        payload.storeUrl = draft.storeUrl.trim();
        payload.consumerKey = draft.consumerKey.trim();
        payload.consumerSecret = draft.consumerSecret.trim();
      }
      if (providerId === "shopify") {
        payload.storeUrl = draft.storeUrl.trim();
        payload.shopifyAuthMode = draft.shopifyAuthMode;
        if (draft.shopifyAuthMode === "access_token") {
          payload.accessToken = draft.accessToken.trim();
        }
      }
      if (providerId === "jira") {
        payload.jiraUrl = draft.jiraUrl.trim();
        payload.jiraEmail = draft.jiraEmail.trim();
        payload.apiToken = draft.apiToken.trim();
      }
      if (providerId === "salesforce") {
        payload.salesforceLoginUrl = draft.salesforceLoginUrl.trim() || "https://login.salesforce.com";
      }

      const res: any = await api.put(`/integrations/productivity/${providerId}`, payload);
      return res?.data || res || {};
    },
    onSuccess: (res) => {
      toast.success(res?.message || `${spec.shortName} settings saved.`);
      queryClient.invalidateQueries({ queryKey: ["tenant-productivity-oauth"] });
      onSavedOrChanged();
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save integration settings.");
    },
  });

  const authenticateMutation = useMutation({
    mutationFn: async (mode: ConnectionMethodTab) => {
      const payload: Record<string, any> = {
        mode,
        returnOrigin: typeof window !== "undefined" ? window.location.origin : origin,
        returnPath: "/tenant/integrations",
      };
      if (providerId === "onenote" && draft.email.trim()) payload.email = draft.email.trim();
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
    mutationFn: async () => {
      const res: any = await api.post(`/integrations/productivity/${providerId}/verify`, {});
      return res?.data || res || {};
    },
    onSuccess: (res) => {
      toast.success(res?.message || `${spec.shortName} verified successfully!`);
      queryClient.invalidateQueries({ queryKey: ["tenant-productivity-oauth"] });
      onSavedOrChanged();
    },
    onError: (err: any) => {
      toast.error(err?.message || "Verification failed.");
      queryClient.invalidateQueries({ queryKey: ["tenant-productivity-oauth"] });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const res: any = await api.post(`/integrations/productivity/${providerId}/disconnect`, {});
      return res?.data || res || {};
    },
    onSuccess: (res) => {
      toast.success(res?.message || `${spec.shortName} disconnected.`);
      queryClient.invalidateQueries({ queryKey: ["tenant-productivity-oauth"] });
      onSavedOrChanged();
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to disconnect integration.");
    },
  });

  const redirectUri = spec.callbackPath ? `${origin}${spec.callbackPath}` : "";
  const isAuthenticated = Boolean(remoteState?.authenticated);
  const isPlatformConnected = isAuthenticated && remoteState?.connectionMode === "platform";
  const isManualConnected = isAuthenticated && remoteState?.connectionMode === "manual";
  const isPlatformReady = Boolean(remoteState?.platformAvailable);
  const canAuthenticateManual = Boolean(remoteState?.canAuthenticateManual ?? remoteState?.canAuthenticate);

  const xeroAccounts = remoteState?.xeroAccounts || [];
  const xeroSalesAccounts = xeroAccounts.filter((a) =>
    ["REVENUE", "SALES", "OTHERINCOME"].includes(a.type.toUpperCase())
  );
  const xeroPurchaseAccounts = xeroAccounts.filter((a) =>
    ["EXPENSE", "DIRECTCOSTS", "OVERHEADS", "CURRLIAB"].includes(a.type.toUpperCase())
  );
  const salesDropdownOptions = xeroSalesAccounts.length > 0 ? xeroSalesAccounts : xeroAccounts;
  const purchaseDropdownOptions = xeroPurchaseAccounts.length > 0 ? xeroPurchaseAccounts : xeroAccounts;

  const isVerifyOnlyProvider =
    spec.authMechanism === "s2s_oauth" ||
    spec.authMechanism === "api_key" ||
    spec.authMechanism === "shopify_dual" ||
    spec.authMechanism === "api_token";

  return (
    <div className="space-y-5">
      {/* 2026 Modernization Callout */}
      {spec.modernizationNote && (
        <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-indigo-700 dark:text-indigo-300">
          <i className="ph-duotone ph-sparkle text-base shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            <span className="font-bold">2026 Verified Flow:</span> {spec.modernizationNote}
          </p>
        </div>
      )}

      {/* Dual-Mode Switcher (One-Click Platform App vs Manual Config — exact Super Admin style) */}
      {spec.supportsPlatformOneClick && (
        <div
          data-testid={`tenant-addon-mode-switcher-${spec.id}`}
          className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1.5 rounded-xl border border-border/80 bg-muted/30"
        >
          <button
            type="button"
            data-testid={`tenant-addon-mode-platform-${spec.id}`}
            onClick={() => setMethodTab("platform")}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-left transition-all border cursor-pointer",
              methodTab === "platform"
                ? "bg-background border-emerald-500/40 shadow-xs text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground hover:bg-background/50"
            )}
          >
            <div
              className={cn(
                "size-9 rounded-lg flex items-center justify-center shrink-0",
                methodTab === "platform"
                  ? "bg-emerald-500/15 text-emerald-600"
                  : "bg-muted text-muted-foreground"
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
                Platform {spec.platformVendorLabel} App (Zero Setup)
              </p>
            </div>
          </button>

          <button
            type="button"
            data-testid={`tenant-addon-mode-manual-${spec.id}`}
            onClick={() => setMethodTab("manual")}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-left transition-all border cursor-pointer",
              methodTab === "manual"
                ? "bg-background border-primary/40 shadow-xs text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground hover:bg-background/50"
            )}
          >
            <div
              className={cn(
                "size-9 rounded-lg flex items-center justify-center shrink-0",
                methodTab === "manual"
                  ? "bg-primary/10 text-primary"
                  : "bg-muted text-muted-foreground"
              )}
            >
              <i className="ph-duotone ph-key text-lg" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-bold leading-tight">
                  {spec.id === "google-calendar" ? "Service Account / Manual" : "Manual Config"}
                </p>
                {isManualConnected && (
                  <Badge variant="success" className="text-[9px] px-1.5 py-0 h-4">
                    Connected
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                {spec.id === "google-calendar"
                  ? "Calendar ID & Service Account JSON"
                  : "Own Client ID, Secret & Redirect URI"}
              </p>
            </div>
          </button>
        </div>
      )}

      {/* Enable Integration Toggle */}
      <div className="rounded-lg border border-border/80 bg-muted/20 px-3.5 py-2.5 flex items-center justify-between gap-4">
        <div>
          <Label htmlFor={`modal-enable-${spec.id}`} className="text-xs font-semibold text-foreground cursor-pointer">
            {spec.enableTitle}
          </Label>
          <p className="text-[11px] text-muted-foreground mt-0.5">{spec.enableDescription}</p>
        </div>
        <Switch
          id={`modal-enable-${spec.id}`}
          checked={draft.enabled}
          onCheckedChange={(checked) => updateDraft({ enabled: checked })}
          aria-label={spec.enableTitle}
        />
      </div>

      {/* TAB 1: ONE-CLICK CONNECT */}
      {spec.supportsPlatformOneClick && methodTab === "platform" ? (
        <div className="space-y-4">
          {isPlatformReady ? (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 flex items-start gap-3">
              <i className="ph-duotone ph-sparkle text-lg text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-foreground">
                  Platform {spec.platformVendorLabel} App is Active
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  Connect your company {spec.shortName} account in one click — no developer console setup required.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs">
                <i className="ph-duotone ph-warning-circle text-lg text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-bold text-foreground">One-Click Connect Awaits Super Admin Configuration</p>
                  <p className="text-muted-foreground leading-relaxed">
                    Super Admin can enable the central {spec.platformVendorLabel} App under{" "}
                    <strong>Super Admin → Platform Integrations</strong>, or switch to Manual Config to use your own credentials.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMethodTab("manual")}
                className="h-8 text-xs shrink-0"
              >
                Manual Config
              </Button>
            </div>
          )}

          {(spec.id === "google-meet" || spec.id === "google-calendar") && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">
                {spec.id === "google-calendar" ? "Google Calendar ID" : "Calendar ID (Optional)"}
              </Label>
              <Input
                value={draft.calendarId}
                onChange={(e) => updateDraft({ calendarId: e.target.value })}
                placeholder="primary (or calendar-id@group.calendar.google.com)"
                className="h-9 text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                Leave blank or enter <code>primary</code> to use your main calendar.
              </p>
            </div>
          )}

          {spec.hasEmailField && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">
                Microsoft / OneNote Account Email (Optional)
              </Label>
              <Input
                type="email"
                value={draft.email}
                onChange={(e) => updateDraft({ email: e.target.value })}
                placeholder="name@company.com"
                className="h-9 text-xs"
              />
            </div>
          )}

          {/* One-Click Auth Status */}
          <div
            className={cn(
              "rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3",
              isAuthenticated ? "border-emerald-500/30 bg-emerald-500/5" : "border-border/80 bg-background"
            )}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-xs font-bold text-foreground">Authentication Status</h4>
                <Badge variant={isAuthenticated ? "success" : "warning"} className="text-[10px] gap-1">
                  <i className={cn("ph-fill", isAuthenticated ? "ph-check-circle" : "ph-warning-circle")} aria-hidden="true" />
                  {isAuthenticated ? "Authenticated" : "Not Authenticated"}
                </Badge>
              </div>
              {isAuthenticated ? (
                <p className="text-[11px] text-muted-foreground">
                  Connected via{" "}
                  <span className="font-semibold text-foreground">
                    {isPlatformConnected ? "One-Click Platform App" : "Manual Config"}
                  </span>{" "}
                  as{" "}
                  <span className="font-semibold text-foreground">
                    {remoteState?.connectedAccountEmail || remoteState?.connectedAccountName || "Authorized Account"}
                  </span>
                  {remoteState?.authenticatedAt
                    ? ` • ${format(new Date(remoteState.authenticatedAt), "dd MMM yyyy, hh:mm a")}`
                    : ""}
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  {isPlatformReady
                    ? `Click below to sign in and connect ${spec.shortName}.`
                    : "Waiting for Super Admin to enable the central platform OAuth app."}
                </p>
              )}
              {remoteState?.lastError && !isAuthenticated && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1 pt-0.5">
                  <i className="ph-fill ph-x-circle shrink-0" aria-hidden="true" />
                  <span>{remoteState.lastError}</span>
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
                    onClick={() => authenticateMutation.mutate("platform")}
                    className="h-8 px-3 text-xs gap-1.5"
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
                    onClick={() => disconnectMutation.mutate()}
                    className="h-8 px-3 text-xs text-rose-600 border-rose-500/30 hover:bg-rose-500/10 gap-1.5"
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
                  onClick={() => authenticateMutation.mutate("platform")}
                  className="h-8 px-3.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
                >
                  {authenticateMutation.isPending ? (
                    <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
                  ) : (
                    <i className="ph ph-plugs-connected" aria-hidden="true" />
                  )}
                  {spec.oneClickButtonLabel || `Connect ${spec.shortName}`}
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* TAB 2: MANUAL / DIRECT API CONFIGURATION */
        <div className="space-y-4">
          {/* Redirect URI Callout */}
          {redirectUri && spec.id !== "google-calendar" && (
            <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3.5 space-y-2">
              <div className="flex items-start gap-2 text-xs text-sky-700 dark:text-sky-300">
                <i className="ph-fill ph-info text-base shrink-0 mt-0.5" aria-hidden="true" />
                <p className="font-medium leading-relaxed">
                  <span className="font-bold">Note:</span> {spec.redirectNote}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={redirectUri}
                  aria-label="Authorised redirect URI"
                  className="h-8 text-xs font-mono bg-background border-border/80 select-all"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => copyText(redirectUri)}
                  className="h-8 px-3 text-xs gap-1.5 shrink-0"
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

          {/* A. GOOGLE CALENDAR SERVICE ACCOUNT JSON FORM */}
          {spec.id === "google-calendar" && (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="modal-gcal-id" className="text-xs font-semibold text-foreground">
                  Google Calendar ID <span className="text-rose-600">*</span>
                </Label>
                <Input
                  id="modal-gcal-id"
                  value={draft.calendarId}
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
                  <Label htmlFor="modal-gcal-json" className="text-xs font-semibold text-foreground">
                    Google Calendar JSON File <span className="text-rose-600">*</span>
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Upload your Service Account JSON key file or paste its JSON content below.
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
                    remoteState?.hasServiceAccountJson
                      ? remoteState.serviceAccountEmail || "Stored service-account.json"
                      : null
                  }
                  onUploadFile={handleJsonFileUpload}
                  onRemoveFile={() => updateDraft({ serviceAccountJson: "" })}
                />

                {remoteState?.hasServiceAccountJson && (
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <i className="ph-fill ph-shield-check text-emerald-600 text-base shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        Encrypted JSON stored for{" "}
                        <strong className="font-mono">{remoteState.serviceAccountEmail}</strong>
                      </span>
                    </div>
                    {remoteState.serviceAccountEmail && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => copyText(remoteState.serviceAccountEmail!, "Service Account Email")}
                        className="h-7 text-[11px] gap-1 shrink-0"
                      >
                        <i className="ph ph-copy" aria-hidden="true" /> Copy Share Email
                      </Button>
                    )}
                  </div>
                )}

                <textarea
                  id="modal-gcal-json"
                  rows={4}
                  value={draft.serviceAccountJson}
                  onChange={(e) => updateDraft({ serviceAccountJson: e.target.value })}
                  placeholder={
                    remoteState?.hasServiceAccountJson
                      ? "Encrypted JSON key is stored safely. Paste a new JSON key here only if replacing..."
                      : '{ "type": "service_account", "project_id": "...", "client_email": "...", "private_key": "-----BEGIN PRIVATE KEY-----..." }'
                  }
                  className="w-full rounded-lg border border-border/80 bg-background p-2.5 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>
          )}

          {/* B. XERO / QUICKBOOKS ENVIRONMENT MODE */}
          {(spec.id === "xero" || spec.id === "quickbooks") && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">
                {spec.id === "xero" ? "Xero Mode" : "QuickBooks Mode"}
              </Label>
              <div className="grid grid-cols-2 gap-2 max-w-xs">
                {(["sandbox", "live"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateDraft({ environmentMode: m })}
                    className={cn(
                      "h-8 rounded-lg border text-xs font-semibold capitalize transition-colors cursor-pointer",
                      draft.environmentMode === m
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border/80 bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* C. CLIENT ID & CLIENT SECRET FIELDS */}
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
          ].includes(spec.id) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label htmlFor={`modal-cid-${spec.id}`} className="text-xs font-semibold text-foreground">
                  {spec.clientIdLabel || "Client ID"} <span className="text-rose-600">*</span>
                </Label>
                <Input
                  id={`modal-cid-${spec.id}`}
                  value={draft.clientId}
                  onChange={(e) => updateDraft({ clientId: e.target.value })}
                  placeholder={`Enter ${spec.clientIdLabel || "Client ID"}`}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={`modal-csec-${spec.id}`} className="text-xs font-semibold text-foreground">
                    {spec.clientSecretLabel || "Client Secret"} <span className="text-rose-600">*</span>
                  </Label>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 font-medium">
                    <i className="ph-fill ph-shield-check" aria-hidden="true" />
                    Encrypted
                  </span>
                </div>
                <div className="relative">
                  <Input
                    id={`modal-csec-${spec.id}`}
                    type={showSecretMap[spec.id] ? "text" : "password"}
                    value={draft.clientSecret}
                    onFocus={() => {
                      if (/^[•*]+$/.test(draft.clientSecret.trim())) {
                        updateDraft({ clientSecret: "" });
                      }
                    }}
                    onChange={(e) => updateDraft({ clientSecret: e.target.value })}
                    placeholder={
                      remoteState?.hasClientSecret
                        ? "Saved (enter new secret to replace)"
                        : `Enter ${spec.clientSecretLabel || "Client Secret"}`
                    }
                    className="h-9 text-xs pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => toggleSecretVis(spec.id)}
                    aria-label="Toggle secret visibility"
                    className="absolute inset-y-0 right-0 px-2.5 flex items-center text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <i
                      className={cn(showSecretMap[spec.id] ? "ph ph-eye-slash" : "ph ph-eye", "text-base")}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              {spec.id === "google-meet" && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-semibold text-foreground">Calendar ID</Label>
                  <Input
                    value={draft.calendarId}
                    onChange={(e) => updateDraft({ calendarId: e.target.value })}
                    placeholder="primary (or calendar-id@group.calendar.google.com)"
                    className="h-9 text-xs"
                  />
                </div>
              )}

              {spec.id === "onenote" && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-semibold text-foreground">Email</Label>
                  <Input
                    type="email"
                    value={draft.email}
                    onChange={(e) => updateDraft({ email: e.target.value })}
                    placeholder="name@company.com (Microsoft / OneNote account email)"
                    className="h-9 text-xs"
                  />
                </div>
              )}

              {(spec.id === "outlook-calendar" || spec.id === "microsoft-teams") && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-semibold text-foreground">Tenant ID</Label>
                  <Input
                    value={draft.azureTenantId}
                    onChange={(e) => updateDraft({ azureTenantId: e.target.value })}
                    placeholder="common"
                    className="h-9 text-xs font-mono"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Use &ldquo;common&rdquo; for multi-tenant or your specific Azure Directory (Tenant) ID
                  </p>
                </div>
              )}

              {spec.id === "zoho-meeting" && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-semibold text-foreground">Zoho Data Center Region</Label>
                  <Select value={draft.zohoRegion} onValueChange={(v) => updateDraft({ zohoRegion: v })}>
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

              {spec.id === "zoom-meeting" && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-semibold text-foreground">
                    Account ID <span className="text-rose-600">*</span>
                  </Label>
                  <Input
                    value={draft.accountId}
                    onChange={(e) => updateDraft({ accountId: e.target.value })}
                    placeholder="Zoom Server-to-Server OAuth Account ID"
                    className="h-9 text-xs font-mono"
                  />
                </div>
              )}

              {spec.id === "salesforce" && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-semibold text-foreground">
                    Salesforce Login / My Domain URL
                  </Label>
                  <Input
                    value={draft.salesforceLoginUrl}
                    onChange={(e) => updateDraft({ salesforceLoginUrl: e.target.value })}
                    placeholder="https://login.salesforce.com"
                    className="h-9 text-xs font-mono"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Use <code>https://login.salesforce.com</code>, <code>https://test.salesforce.com</code>, or your org My Domain URL.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* D. XERO DEFAULT ACCOUNTS + NOTICES */}
          {spec.id === "xero" && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs font-semibold text-foreground">Default Sales Account</Label>
                    {isAuthenticated && (
                      <button
                        type="button"
                        onClick={() => verifyMutation.mutate()}
                        disabled={verifyMutation.isPending}
                        className="text-[11px] text-primary hover:underline cursor-pointer"
                      >
                        {verifyMutation.isPending ? "Refreshing..." : "Sync Accounts"}
                      </button>
                    )}
                  </div>
                  <Select
                    value={draft.defaultSalesAccount || "__none__"}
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
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-foreground">Default Purchase Account</Label>
                  <Select
                    value={draft.defaultPurchaseAccount || "__none__"}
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
                </div>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 space-y-1.5 text-xs">
                <h4 className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <i className="ph-fill ph-warning text-base" aria-hidden="true" />
                  Important Synchronization Notices
                </h4>
                <ul className="space-y-1 text-[11px] text-muted-foreground list-disc list-inside">
                  <li>
                    <strong className="text-foreground">Tax Limitation:</strong> Xero only supports one tax per product.
                  </li>
                  <li>
                    <strong className="text-foreground">Discount Limitation:</strong> Xero does not support Discount % on Purchase Invoices.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* E. WOOCOMMERCE FORM */}
          {spec.id === "woocommerce" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-semibold text-foreground">
                  Store URL <span className="text-rose-600">*</span>
                </Label>
                <Input
                  value={draft.storeUrl}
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
                  value={draft.consumerKey}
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
                  <span className="text-[10px] text-emerald-600 font-medium">Encrypted</span>
                </div>
                <div className="relative">
                  <Input
                    type={showSecretMap["wc"] ? "text" : "password"}
                    value={draft.consumerSecret}
                    onFocus={() => {
                      if (/^[•*]+$/.test(draft.consumerSecret.trim())) {
                        updateDraft({ consumerSecret: "" });
                      }
                    }}
                    onChange={(e) => updateDraft({ consumerSecret: e.target.value })}
                    placeholder={remoteState?.hasConsumerSecret ? "Saved (enter new to replace)" : "cs_..."}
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

          {/* F. SHOPIFY DUAL AUTH FORM */}
          {spec.id === "shopify" && (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-foreground">Authentication Method</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateDraft({ shopifyAuthMode: "client_credentials" })}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer",
                      draft.shopifyAuthMode === "client_credentials"
                        ? "border-primary bg-primary/10 text-primary font-semibold"
                        : "border-border/80 bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Dev Dashboard Client Credentials (2026)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDraft({ shopifyAuthMode: "access_token" })}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer",
                      draft.shopifyAuthMode === "access_token"
                        ? "border-primary bg-primary/10 text-primary font-semibold"
                        : "border-border/80 bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Legacy Access Token (shpat_...)
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-foreground">
                  Store URL <span className="text-rose-600">*</span>
                </Label>
                <Input
                  value={draft.storeUrl}
                  onChange={(e) => updateDraft({ storeUrl: e.target.value })}
                  placeholder="your-store.myshopify.com"
                  className="h-9 text-xs font-mono"
                />
              </div>

              {draft.shopifyAuthMode === "client_credentials" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">
                      Client ID <span className="text-rose-600">*</span>
                    </Label>
                    <Input
                      value={draft.clientId}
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
                      <span className="text-[10px] text-emerald-600 font-medium">Encrypted</span>
                    </div>
                    <div className="relative">
                      <Input
                        type={showSecretMap["shopify-sec"] ? "text" : "password"}
                        value={draft.clientSecret}
                        onFocus={() => {
                          if (/^[•*]+$/.test(draft.clientSecret.trim())) {
                            updateDraft({ clientSecret: "" });
                          }
                        }}
                        onChange={(e) => updateDraft({ clientSecret: e.target.value })}
                        placeholder={remoteState?.hasClientSecret ? "Saved (enter new to replace)" : "shpss_..."}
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
                    <span className="text-[10px] text-emerald-600 font-medium">Encrypted</span>
                  </div>
                  <div className="relative">
                    <Input
                      type={showSecretMap["shopify-tok"] ? "text" : "password"}
                      value={draft.accessToken}
                      onFocus={() => {
                        if (/^[•*]+$/.test(draft.accessToken.trim())) {
                          updateDraft({ accessToken: "" });
                        }
                      }}
                      onChange={(e) => updateDraft({ accessToken: e.target.value })}
                      placeholder={remoteState?.hasAccessToken ? "Saved (enter new to replace)" : "shpat_..."}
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
          {spec.id === "jira" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-semibold text-foreground">
                  Jira URL <span className="text-rose-600">*</span>
                </Label>
                <Input
                  value={draft.jiraUrl}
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
                  value={draft.jiraEmail}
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
                  <span className="text-[10px] text-emerald-600 font-medium">Encrypted</span>
                </div>
                <div className="relative">
                  <Input
                    type={showSecretMap["jira-tok"] ? "text" : "password"}
                    value={draft.apiToken}
                    onFocus={() => {
                      if (/^[•*]+$/.test(draft.apiToken.trim())) {
                        updateDraft({ apiToken: "" });
                      }
                    }}
                    onChange={(e) => updateDraft({ apiToken: e.target.value })}
                    placeholder={remoteState?.hasApiToken ? "Saved (enter new to replace)" : "ATATT3x..."}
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
          <div className="rounded-xl border border-border/75 bg-muted/25 p-3.5 space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
              <i className="ph-duotone ph-list-numbers text-sm text-primary" aria-hidden="true" />
              {spec.instructionsHeading || "Setup Instructions"}
            </h4>
            <ol className="space-y-1.5 text-xs text-muted-foreground list-decimal list-inside">
              {spec.instructions.map((step, idx) => (
                <li key={idx} className="leading-relaxed">
                  {step.prefix || ""}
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
                    <code className="ml-1 px-1.5 py-0.5 rounded bg-background border border-border/70 text-[10px] font-mono text-foreground">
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
              "rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3",
              isManualConnected ? "border-emerald-500/30 bg-emerald-500/5" : "border-border/80 bg-background"
            )}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-xs font-bold text-foreground">Authentication Status</h4>
                <Badge variant={isManualConnected ? "success" : "warning"} className="text-[10px] gap-1">
                  <i className={cn("ph-fill", isManualConnected ? "ph-check-circle" : "ph-warning-circle")} aria-hidden="true" />
                  {isManualConnected ? "Authenticated" : "Not Authenticated"}
                </Badge>
              </div>

              {isManualConnected ? (
                <p className="text-[11px] text-muted-foreground">
                  Connected as{" "}
                  <span className="font-semibold text-foreground">
                    {remoteState?.connectedAccountName ||
                      remoteState?.connectedAccountEmail ||
                      remoteState?.xeroTenantName ||
                      (remoteState?.realmId ? `Realm ${remoteState.realmId}` : "Authorized Account")}
                  </span>
                  {remoteState?.authenticatedAt
                    ? ` • ${format(new Date(remoteState.authenticatedAt), "dd MMM yyyy, hh:mm a")}`
                    : ""}
                </p>
              ) : !canAuthenticateManual ? (
                <p className="text-[11px] text-muted-foreground">
                  {spec.id === "google-calendar"
                    ? "Save Google Calendar ID and Service Account JSON first"
                    : isVerifyOnlyProvider
                      ? "Save required credentials above first, then click Verify"
                      : "Save Client ID and Client Secret first"}
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  Credentials saved. Click below to{" "}
                  {isVerifyOnlyProvider || spec.id === "google-calendar"
                    ? "verify your live connection"
                    : `authorize ${spec.shortName}`}
                  .
                </p>
              )}

              {remoteState?.lastError && !isManualConnected && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1 pt-0.5">
                  <i className="ph-fill ph-x-circle shrink-0" aria-hidden="true" />
                  <span>{remoteState.lastError}</span>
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
                      if (isVerifyOnlyProvider || spec.id === "google-calendar") {
                        verifyMutation.mutate();
                      } else {
                        authenticateMutation.mutate("manual");
                      }
                    }}
                    className="h-8 px-3 text-xs gap-1.5"
                  >
                    {authenticateMutation.isPending || verifyMutation.isPending ? (
                      <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
                    ) : (
                      <i className="ph ph-arrows-clockwise" aria-hidden="true" />
                    )}
                    {isVerifyOnlyProvider || spec.id === "google-calendar" ? "Re-verify" : "Re-authenticate"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disconnectMutation.isPending}
                    onClick={() => disconnectMutation.mutate()}
                    className="h-8 px-3 text-xs text-rose-600 border-rose-500/30 hover:bg-rose-500/10 gap-1.5"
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
                    if (isVerifyOnlyProvider || spec.id === "google-calendar") {
                      verifyMutation.mutate();
                    } else {
                      authenticateMutation.mutate("manual");
                    }
                  }}
                  className="h-8 px-3.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
                >
                  {authenticateMutation.isPending || verifyMutation.isPending ? (
                    <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
                  ) : (
                    <i className="ph ph-sign-in" aria-hidden="true" />
                  )}
                  {spec.authButtonLabel}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Footer */}
      <div className="border-t border-border/60 pt-3 flex items-center justify-end gap-2">
        {onClose && (
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          data-testid={`tenant-addon-save-${spec.id}`}
          disabled={saveMutation.isPending}
          onClick={() => saveMutation.mutate()}
          className="gap-1.5"
        >
          {saveMutation.isPending ? (
            <i className="ph ph-spinner-gap animate-spin text-sm" aria-hidden="true" />
          ) : (
            <i className="ph ph-floppy-disk text-sm" aria-hidden="true" />
          )}
          <span>Save Changes</span>
        </Button>
      </div>
    </div>
  );
}
