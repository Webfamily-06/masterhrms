'use client';

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { renderProductivityLogo } from "@/components/integrations/productivity-oauth-settings";

interface PlatformVendorState {
  vendor: "google" | "onenote";
  enabled: boolean;
  configured: boolean;
  ready: boolean;
  clientId: string;
  hasClientSecret: boolean;
  clientSecretMasked: string;
  callbackBaseUrl: string;
  effectiveBaseUrl: string;
  azureTenantId?: string;
  callbackUrls: Array<{ id: string; label: string; url: string }>;
  updatedAt?: string | null;
}

interface VendorDraft {
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  callbackBaseUrl: string;
  azureTenantId: string;
}

export function PlatformProductivityOAuthPanel() {
  const queryClient = useQueryClient();
  const [showGoogleSecret, setShowGoogleSecret] = useState(false);
  const [showOneNoteSecret, setShowOneNoteSecret] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const [googleDraft, setGoogleDraft] = useState<VendorDraft>({
    enabled: false,
    clientId: "",
    clientSecret: "",
    callbackBaseUrl: "",
    azureTenantId: "common",
  });
  const [oneNoteDraft, setOneNoteDraft] = useState<VendorDraft>({
    enabled: false,
    clientId: "",
    clientSecret: "",
    callbackBaseUrl: "",
    azureTenantId: "common",
  });

  const { data, isLoading, refetch } = useQuery<{
    defaultCallbackBaseUrl: string;
    googleCloud?: {
      projectId: string;
      hasApiKey: boolean;
      apiKeyUid: string;
      enabledApis: string[];
      serviceAccountEmail: string;
      consoleCredentialsUrl: string;
    } | null;
    platform: { google: PlatformVendorState; onenote: PlatformVendorState };
  }>({
    queryKey: ["super-platform-productivity-oauth"],
    queryFn: async () => {
      const res: any = await api.get("/integrations/productivity/platform");
      const unwrapped = res?.data || res || {};
      return {
        defaultCallbackBaseUrl: unwrapped.defaultCallbackBaseUrl || "https://masterhrms.com",
        googleCloud: unwrapped.googleCloud || null,
        platform: unwrapped.platform,
      };
    },
    staleTime: 20_000,
  });

  useEffect(() => {
    const g = data?.platform?.google;
    if (g) {
      setGoogleDraft({
        enabled: Boolean(g.enabled),
        clientId: g.clientId || "",
        clientSecret: g.hasClientSecret ? g.clientSecretMasked || "••••••••••••••••" : "",
        callbackBaseUrl: g.callbackBaseUrl || "",
        azureTenantId: "common",
      });
    }
    const o = data?.platform?.onenote;
    if (o) {
      setOneNoteDraft({
        enabled: Boolean(o.enabled),
        clientId: o.clientId || "",
        clientSecret: o.hasClientSecret ? o.clientSecretMasked || "••••••••••••••••" : "",
        callbackBaseUrl: o.callbackBaseUrl || "",
        azureTenantId: o.azureTenantId || "common",
      });
    }
  }, [data]);

  const saveVendorMutation = useMutation({
    mutationFn: async ({ vendor, draft }: { vendor: "google" | "onenote"; draft: VendorDraft }) => {
      const payload: Record<string, any> = {
        enabled: draft.enabled,
        clientId: draft.clientId.trim(),
        clientSecret: draft.clientSecret.trim(),
        callbackBaseUrl: draft.callbackBaseUrl.trim(),
      };
      if (vendor === "onenote") {
        payload.azureTenantId = draft.azureTenantId.trim() || "common";
      }
      const res: any = await api.put(`/integrations/productivity/platform/${vendor}`, payload);
      return res?.data || res || {};
    },
    onSuccess: (res, vars) => {
      toast.success(
        res?.message ||
          `${vars.vendor === "google" ? "Google Productivity Suite" : "Microsoft OneNote"} platform app saved.`,
      );
      queryClient.invalidateQueries({ queryKey: ["super-platform-productivity-oauth"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save platform OAuth app settings.");
    },
  });

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedUrl(text);
      toast.success("Redirect URI copied to clipboard.");
      setTimeout(() => setCopiedUrl((c) => (c === text ? null : c)), 1800);
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  const gRemote = data?.platform?.google;
  const oRemote = data?.platform?.onenote;
  const gCloud = data?.googleCloud;
  const fallbackOrigin =
    data?.defaultCallbackBaseUrl && !data.defaultCallbackBaseUrl.includes("localhost")
      ? data.defaultCallbackBaseUrl
      : "https://masterhrms.com";

  const googleBase = (googleDraft.callbackBaseUrl.trim() || fallbackOrigin).replace(/\/+$/, "");
  const oneNoteBase = (oneNoteDraft.callbackBaseUrl.trim() || fallbackOrigin).replace(/\/+$/, "");

  const googleCallbacks = [
    { id: "google-slides", label: "Google Slides", url: `${googleBase}/google-slides/oauth/callback` },
    { id: "google-sheets", label: "Google Sheets", url: `${googleBase}/google-sheets/oauth/callback` },
    { id: "google-form", label: "Google Form", url: `${googleBase}/google-form/oauth/callback` },
    { id: "google-docs", label: "Google Docs", url: `${googleBase}/google-docs/oauth/callback` },
    { id: "google-meet", label: "Google Meet", url: `${googleBase}/google-meet/oauth/callback` },
    { id: "google-calendar", label: "Google Calendar", url: `${googleBase}/google-calendar/oauth/callback` },
  ];
  const microsoftCallbacks = [
    { id: "onenote", label: "OneNote", url: `${oneNoteBase}/auth/onenote/callback` },
    { id: "outlook-calendar", label: "Outlook Calendar", url: `${oneNoteBase}/outlook-calendar/callback` },
  ];

  return (
    <div className="space-y-4 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-foreground">
              Tenant One-Click Productivity OAuth Apps
            </h2>
            <Badge variant="soft" className="text-[10px]">
              Embedded-Style Central Config
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Configure your central Google Cloud and Microsoft Azure apps once here so every Tenant can click &ldquo;One-Click Connect&rdquo; for Google Slides, Sheets, Forms, Docs, and OneNote without creating their own developer apps.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isLoading}
          className="h-8 text-xs gap-1.5"
        >
          <i className={cn("ph ph-arrows-clockwise", isLoading && "animate-spin")} aria-hidden="true" />
          Refresh Status
        </Button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Card 1: Google Productivity Suite Platform App */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <div className="px-5 py-4 border-b border-border/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-10 rounded-xl border border-blue-500/25 bg-blue-500/10 flex items-center justify-center shrink-0">
                <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.39v3.09A12 12 0 0 0 12 24Z" />
                  <path fill="#FBBC05" d="M5.39 14.32A7.21 7.21 0 0 1 5.01 12c0-.81.14-1.59.38-2.32V6.59H1.39A12 12 0 0 0 0 12c0 1.94.46 3.77 1.39 5.41l4-3.09Z" />
                  <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.59l4 3.09A7.15 7.15 0 0 1 12 4.75Z" />
                </svg>
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-foreground truncate">
                  Google Productivity &amp; Meetings App
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Powers 1-Click Connect for Slides, Sheets, Forms, Docs, Meet &amp; Calendar
                </p>
              </div>
            </div>
            <Badge
              variant={gRemote?.ready ? "success" : gRemote?.configured ? "info" : "warning"}
              className="text-[10px] shrink-0"
            >
              {gRemote?.ready ? "Ready for Tenants" : gRemote?.configured ? "Saved (Disabled)" : "Setup Needed"}
            </Badge>
          </div>

          <CardContent className="p-5 space-y-4">
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-foreground">Enable One-Click Google Connect</p>
                <p className="text-[11px] text-muted-foreground">
                  Exposes Tab 1 (One-Click Connect) to all tenant workspaces.
                </p>
              </div>
              <Switch
                checked={googleDraft.enabled}
                onCheckedChange={(v) => setGoogleDraft((d) => ({ ...d, enabled: v }))}
                aria-label="Enable One-Click Google Productivity Connect"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Google OAuth Client ID *</Label>
                <Input
                  value={googleDraft.clientId}
                  onChange={(e) => setGoogleDraft((d) => ({ ...d, clientId: e.target.value }))}
                  placeholder="123456-xxxx.apps.googleusercontent.com"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Client Secret *</Label>
                  <span className="text-[10px] text-emerald-600 font-medium">AES-256</span>
                </div>
                <div className="relative">
                  <Input
                    type={showGoogleSecret ? "text" : "password"}
                    value={googleDraft.clientSecret}
                    onFocus={() => {
                      if (/^[•*]+$/.test(googleDraft.clientSecret.trim())) {
                        setGoogleDraft((d) => ({ ...d, clientSecret: "" }));
                      }
                    }}
                    onChange={(e) => setGoogleDraft((d) => ({ ...d, clientSecret: e.target.value }))}
                    placeholder={gRemote?.hasClientSecret ? "Saved (enter new to replace)" : "GOCSPX-..."}
                    className="h-9 text-xs pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGoogleSecret((v) => !v)}
                    className="absolute inset-y-0 right-0 px-2.5 flex items-center text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="Toggle Google secret visibility"
                  >
                    <i className={cn(showGoogleSecret ? "ph ph-eye-slash" : "ph ph-eye", "text-base")} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold">Platform Callback Base URL (Production Domain)</Label>
                <button
                  type="button"
                  onClick={() => setGoogleDraft((d) => ({ ...d, callbackBaseUrl: "https://masterhrms.com" }))}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  Use https://masterhrms.com
                </button>
              </div>
              <Input
                value={googleDraft.callbackBaseUrl}
                onChange={(e) => setGoogleDraft((d) => ({ ...d, callbackBaseUrl: e.target.value }))}
                placeholder="https://masterhrms.com"
                className="h-9 text-xs font-mono"
              />
              <p className="text-[11px] text-muted-foreground">
                Used as the single canonical production callback host for all tenant subdomains so you only register these 6 URIs once in Google Cloud Console.
              </p>
            </div>

            {gCloud ? (
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                  <i className="ph-fill ph-check-circle text-sm" aria-hidden="true" />
                  <span>
                    Project <strong className="font-mono">{gCloud.projectId}</strong> • {gCloud.enabledApis?.length || 9} APIs Enabled •{" "}
                    {gCloud.hasApiKey ? "Production API Key Encrypted" : "API Key Pending"}
                  </span>
                </div>
                <Badge variant="success" className="text-[10px]">
                  Production Ready
                </Badge>
              </div>
            ) : null}

            {/* 6 Copyable Authorised Redirect URIs */}
            <div className="rounded-lg border border-sky-500/25 bg-sky-500/5 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  Add these 6 Authorised redirect URIs in Google Cloud Console:
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText(googleCallbacks.map((cb) => cb.url).join("\n"))}
                    className="text-[11px] font-semibold text-foreground/80 hover:text-primary inline-flex items-center gap-1"
                  >
                    <i className="ph ph-copy" aria-hidden="true" /> Copy All 6
                  </button>
                  <span className="text-border">|</span>
                  <a
                    href={
                      gCloud?.consoleCredentialsUrl ||
                      "https://console.cloud.google.com/apis/credentials?project=device-streaming-0088b1c6"
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
                  >
                    Console <i className="ph ph-arrow-square-out" aria-hidden="true" />
                  </a>
                </div>
              </div>
              <div className="space-y-1.5">
                {googleCallbacks.map((cb) => (
                  <div key={cb.id} className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold text-muted-foreground w-24 shrink-0">
                      {cb.label}
                    </span>
                    <code className="text-[11px] bg-background border border-border/70 rounded px-2 py-1 truncate flex-1 font-mono text-foreground">
                      {cb.url}
                    </code>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copyText(cb.url)}
                      className="h-7 px-2 text-[11px] shrink-0"
                    >
                      <i
                        className={cn(copiedUrl === cb.url ? "ph-fill ph-check text-emerald-600" : "ph ph-copy")}
                        aria-hidden="true"
                      />
                    </Button>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground pt-1">
                Enable <strong>Slides, Sheets, Forms, Docs, and Google Calendar APIs</strong> in this same Google Cloud project.
              </p>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="button"
                size="sm"
                disabled={saveVendorMutation.isPending}
                onClick={() => saveVendorMutation.mutate({ vendor: "google", draft: googleDraft })}
                className="h-9 px-4 text-xs bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
              >
                {saveVendorMutation.isPending && saveVendorMutation.variables?.vendor === "google" ? (
                  <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
                ) : (
                  <i className="ph ph-floppy-disk" aria-hidden="true" />
                )}
                Save Google Platform App
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Microsoft OneNote Platform App */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <div className="px-5 py-4 border-b border-border/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-10 rounded-xl border border-purple-500/25 bg-purple-500/10 flex items-center justify-center shrink-0">
                {renderProductivityLogo("onenote", 22)}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-foreground truncate">
                  Microsoft 365 Platform App (OneNote &amp; Outlook)
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Powers 1-Click Connect for OneNote &amp; Outlook Calendar via Azure AD
                </p>
              </div>
            </div>
            <Badge
              variant={oRemote?.ready ? "success" : oRemote?.configured ? "info" : "warning"}
              className="text-[10px] shrink-0"
            >
              {oRemote?.ready ? "Ready for Tenants" : oRemote?.configured ? "Saved (Disabled)" : "Setup Needed"}
            </Badge>
          </div>

          <CardContent className="p-5 space-y-4">
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-foreground">Enable One-Click OneNote Connect</p>
                <p className="text-[11px] text-muted-foreground">
                  Exposes Tab 1 (One-Click Connect) for OneNote across all tenant workspaces.
                </p>
              </div>
              <Switch
                checked={oneNoteDraft.enabled}
                onCheckedChange={(v) => setOneNoteDraft((d) => ({ ...d, enabled: v }))}
                aria-label="Enable One-Click OneNote Connect"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Application (Client) ID *</Label>
                <Input
                  value={oneNoteDraft.clientId}
                  onChange={(e) => setOneNoteDraft((d) => ({ ...d, clientId: e.target.value }))}
                  placeholder="Azure App Registration Client ID"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Client Secret *</Label>
                  <span className="text-[10px] text-emerald-600 font-medium">AES-256</span>
                </div>
                <div className="relative">
                  <Input
                    type={showOneNoteSecret ? "text" : "password"}
                    value={oneNoteDraft.clientSecret}
                    onFocus={() => {
                      if (/^[•*]+$/.test(oneNoteDraft.clientSecret.trim())) {
                        setOneNoteDraft((d) => ({ ...d, clientSecret: "" }));
                      }
                    }}
                    onChange={(e) => setOneNoteDraft((d) => ({ ...d, clientSecret: e.target.value }))}
                    placeholder={oRemote?.hasClientSecret ? "Saved (enter new to replace)" : "Azure Client Secret Value"}
                    className="h-9 text-xs pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOneNoteSecret((v) => !v)}
                    className="absolute inset-y-0 right-0 px-2.5 flex items-center text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="Toggle OneNote secret visibility"
                  >
                    <i className={cn(showOneNoteSecret ? "ph ph-eye-slash" : "ph ph-eye", "text-base")} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Azure Tenant Authority</Label>
                <Input
                  value={oneNoteDraft.azureTenantId}
                  onChange={(e) => setOneNoteDraft((d) => ({ ...d, azureTenantId: e.target.value }))}
                  placeholder="common"
                  className="h-9 text-xs font-mono"
                />
                <p className="text-[11px] text-muted-foreground">
                  Keep <code>common</code> for multi-tenant &amp; personal Microsoft accounts.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Platform Callback Base URL</Label>
                <Input
                  value={oneNoteDraft.callbackBaseUrl}
                  onChange={(e) => setOneNoteDraft((d) => ({ ...d, callbackBaseUrl: e.target.value }))}
                  placeholder={fallbackOrigin}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="rounded-lg border border-sky-500/25 bg-sky-500/5 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  Add these 2 Redirect URIs in Azure Portal → App registrations:
                </p>
                <a
                  href="https://portal.azure.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1 shrink-0"
                >
                  Azure Portal <i className="ph ph-arrow-square-out" aria-hidden="true" />
                </a>
              </div>
              <div className="space-y-1.5">
                {microsoftCallbacks.map((cb) => (
                  <div key={cb.id} className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold text-muted-foreground w-24 shrink-0">
                      {cb.label}
                    </span>
                    <code className="text-[11px] bg-background border border-border/70 rounded px-2 py-1 truncate flex-1 font-mono text-foreground">
                      {cb.url}
                    </code>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copyText(cb.url)}
                      className="h-7 px-2 text-[11px] shrink-0"
                    >
                      <i
                        className={cn(copiedUrl === cb.url ? "ph-fill ph-check text-emerald-600" : "ph ph-copy")}
                        aria-hidden="true"
                      />
                    </Button>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Grant delegated Microsoft Graph permissions: <strong>Notes.ReadWrite</strong>, <strong>Calendars.ReadWrite</strong>, <strong>User.Read</strong>, and <strong>offline_access</strong>.
              </p>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="button"
                size="sm"
                disabled={saveVendorMutation.isPending}
                onClick={() => saveVendorMutation.mutate({ vendor: "onenote", draft: oneNoteDraft })}
                className="h-9 px-4 text-xs bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
              >
                {saveVendorMutation.isPending && saveVendorMutation.variables?.vendor === "onenote" ? (
                  <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
                ) : (
                  <i className="ph ph-floppy-disk" aria-hidden="true" />
                )}
                Save OneNote Platform App
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default PlatformProductivityOAuthPanel;
