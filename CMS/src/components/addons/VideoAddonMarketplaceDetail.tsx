'use client';

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { resolveConferencingReadinessDisplay } from "@/lib/calendar-wave6-helpers";
import { formatSystemAmount } from "@/lib/currency";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CheckCircle2,
  XCircle,
  Lock,
  ExternalLink,
  RefreshCw,
  PlugZap,
  Unplug,
  ShieldCheck,
  Users,
  Plus,
  Trash2,
  Loader2,
  Sparkles,
} from "lucide-react";

const SLUG_TO_PROVIDER: Record<string, string> = {
  zoom: "zoom",
  "zoom-meeting": "zoom",
  "google-meet": "google-meet",
  zoho: "zoho-meeting",
  "zoho-meeting": "zoho-meeting",
  "microsoft-teams": "microsoft-teams",
};

export function isVideoConferencingAddonSlug(slug: string): boolean {
  return Boolean(SLUG_TO_PROVIDER[String(slug || "").toLowerCase()]);
}

export function VideoAddonMarketplaceDetail({ slug }: { slug: string }) {
  const queryClient = useQueryClient();
  const providerId = SLUG_TO_PROVIDER[slug.toLowerCase()] || slug;

  const [newHostEmail, setNewHostEmail] = useState("");
  const [newHostName, setNewHostName] = useState("");

  const { data: provider, isLoading } = useQuery({
    queryKey: ["vc-provider-detail", providerId],
    queryFn: async () => {
      const res: any = await api.get(`/video-conferencing/providers/${providerId}`);
      return res?.data || res;
    },
  });

  const { data: marketplace } = useQuery({
    queryKey: ["vc-marketplace-overview"],
    queryFn: async () => {
      const res: any = await api.get("/video-conferencing/marketplace");
      return res?.data || res;
    },
  });

  const oauthConnectMutation = useMutation({
    mutationFn: async () => {
      const res: any = await api.post(
        `/integrations/productivity/meetings/${provider?.oauthId || providerId}/oauth/start`,
        { origin: window.location.origin },
      );
      const authUrl = res?.authUrl || res?.data?.authUrl;
      if (!authUrl) throw new Error(res?.error || "OAuth URL was not returned by server.");
      window.open(authUrl, "_blank", "noopener,noreferrer");
      return authUrl;
    },
    onSuccess: () => {
      toast.info("OAuth authorization opened in a new tab. Refresh after completing sign-in.");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to start OAuth flow");
    },
  });

  const healthCheckMutation = useMutation({
    mutationFn: async () => api.post(`/video-conferencing/providers/${providerId}/health-check`, {}),
    onSuccess: (res: any) => {
      const d = res?.data || res;
      if (d?.healthy) toast.success(d.message || "Provider connection verified.");
      else toast.error(d?.message || "Provider health check failed.");
      queryClient.invalidateQueries({ queryKey: ["vc-provider-detail", providerId] });
      queryClient.invalidateQueries({ queryKey: ["vc-marketplace-overview"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Health check failed");
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => api.post(`/video-conferencing/providers/${providerId}/disconnect`, {}),
    onSuccess: () => {
      toast.success("Provider disconnected cleanly.");
      queryClient.invalidateQueries({ queryKey: ["vc-provider-detail", providerId] });
      queryClient.invalidateQueries({ queryKey: ["vc-marketplace-overview"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Disconnect failed");
    },
  });

  const addHostMutation = useMutation({
    mutationFn: async () => {
      return api.post(`/video-conferencing/providers/${providerId}/hosts`, {
        email: newHostEmail.trim(),
        displayName: newHostName.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Delegate host added.");
      setNewHostEmail("");
      setNewHostName("");
      queryClient.invalidateQueries({ queryKey: ["vc-provider-detail", providerId] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to add host");
    },
  });

  const removeHostMutation = useMutation({
    mutationFn: async (hostId: string) => {
      return api.delete(`/video-conferencing/providers/${providerId}/hosts/${hostId}`);
    },
    onSuccess: () => {
      toast.success("Host removed.");
      queryClient.invalidateQueries({ queryKey: ["vc-provider-detail", providerId] });
    },
  });

  if (isLoading || !provider) {
    return (
      <div className="p-8 flex items-center justify-center gap-2 text-base text-muted-foreground">
        <Loader2 className="size-5 animate-spin" /> Loading add-on details...
      </div>
    );
  }

  const entitled = Boolean(provider.entitlement?.entitled);
  const connected = Boolean(provider.connection?.connected);
  const readinessDisplay = resolveConferencingReadinessDisplay({
    readiness: provider.readiness || provider.connection?.readiness,
    isSimulated: provider.isSimulated ?? provider.connection?.isSimulated,
    oauthConnected: connected,
    configured: connected,
    enabled: Boolean(provider.readyToSchedule),
  });
  const hosts = provider.connection?.hosts || [];
  const cap = provider.capabilities || {};
  const moduleRoutes = marketplace?.moduleRoutes || provider.supportedModules || [];
  const futureProviders = marketplace?.futureProviders || [];

  const capRows: Array<{ label: string; supported: boolean }> = [
    { label: "Live Room Creation", supported: Boolean(cap.supportsCreate) },
    { label: "Reschedule Sync", supported: Boolean(cap.supportsUpdate) },
    { label: "Cancel Sync", supported: Boolean(cap.supportsCancel) },
    { label: "External Guest Invites + ICS", supported: Boolean(cap.supportsExternalAttendees) },
    { label: "Passcode Protection", supported: Boolean(cap.supportsPasscode) },
    { label: "Waiting Room / Lobby", supported: Boolean(cap.supportsWaitingRoom) },
    { label: "Cloud Recording Option", supported: Boolean(cap.supportsAutoRecording) },
    { label: "Inbound Webhooks", supported: Boolean(cap.supportsWebhook) },
  ];

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title={provider.name}
        description={provider.tagline}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" className="h-11" asChild>
              <Link href="/tenant/addon">Back to Marketplace</Link>
            </Button>
            {!entitled ? (
              <Button className="h-11" asChild>
                <Link href={`/tenant/addon?addon=${provider.addonSlug}` as any}>
                  Purchase / Activate Add-on
                </Link>
              </Button>
            ) : (
              <Button
                className="h-11"
                disabled={oauthConnectMutation.isPending}
                onClick={() => oauthConnectMutation.mutate()}
              >
                <PlugZap className="size-4 mr-2" />
                {connected ? "Reconnect OAuth Account" : `Connect ${provider.name}`}
              </Button>
            )}
          </div>
        }
      />

      {/* Separated 4-Dimension Status Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="border border-border bg-card">
          <CardContent className="p-4 space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              1. Add-on Entitlement
            </p>
            <div className="flex items-center gap-2">
              {entitled ? (
                <Badge variant="success" className="gap-1">
                  <CheckCircle2 className="size-3.5" />
                  {provider.entitlement?.subscriptionStatus === "trial" ? "Trial Active" : "Purchased & Active"}
                </Badge>
              ) : (
                <Badge variant="outline" className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300">
                  <Lock className="size-3.5" />
                  Not Purchased
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {entitled
                ? `${formatSystemAmount(Number(provider.entitlement?.monthlyPrice || 49), { showDecimals: false })}/mo plan active`
                : provider.entitlement?.reason || "Purchase in Add-on Marketplace"}
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border bg-card">
          <CardContent className="p-4 space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              2. OAuth Connection
            </p>
            <div className="flex items-center gap-2">
              {connected ? (
                <Badge variant={provider.connection?.healthStatus === "healthy" ? "success" : "destructive"}>
                  {provider.connection?.healthStatus === "healthy" ? "Connected" : "Needs Reconnect"}
                </Badge>
              ) : (
                <Badge variant="secondary">Not Connected</Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground truncate">
              {provider.connection?.connectedAccountEmail || "No OAuth host linked yet"}
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border bg-card">
          <CardContent className="p-4 space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              3. Your User Access
            </p>
            <div className="flex items-center gap-2">
              {provider.permissions?.canCreate ? (
                <Badge variant="success">Can Schedule</Badge>
              ) : (
                <Badge variant="destructive">Permission Restricted</Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Managed via Tenant Roles & Permission Overrides
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border bg-card">
          <CardContent className="p-4 space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              4. Overall Readiness
            </p>
            <Badge
              variant={
                readinessDisplay.state === "live"
                  ? "success"
                  : readinessDisplay.state === "needs_reconnect"
                    ? "destructive"
                    : "warning"
              }
            >
              {readinessDisplay.label}
            </Badge>
            <p className="text-xs text-muted-foreground">{provider.vendor}</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Details & Connection Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 border border-border bg-card">
          <CardHeader>
            <CardTitle className="text-lg">Where You Can Use {provider.name}</CardTitle>
            <CardDescription>
              Direct deep links into active MasterHRMS business modules powered by the central conferencing engine.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {moduleRoutes.map((mod: any) => (
              <Link
                key={mod.route}
                href={mod.route}
                className="rounded-xl border border-border p-4 hover:border-primary/50 hover:bg-muted/30 transition-colors flex items-start justify-between gap-3 min-h-[44px]"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">{mod.label}</p>
                  {mod.description && <p className="text-xs text-muted-foreground">{mod.description}</p>}
                </div>
                <ExternalLink className="size-4 text-muted-foreground shrink-0 mt-0.5" />
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card className="border border-border bg-card">
          <CardHeader>
            <CardTitle className="text-lg">Connection & Controls</CardTitle>
            <CardDescription>{provider.oauthStrategyNote}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-11 justify-start"
                disabled={healthCheckMutation.isPending || !connected}
                onClick={() => healthCheckMutation.mutate()}
              >
                <RefreshCw className="size-4 mr-2" />
                {healthCheckMutation.isPending ? "Verifying..." : "Verify Connection Health"}
              </Button>
              {connected && provider.permissions?.canManageProvider && (
                <Button
                  type="button"
                  variant="destructive"
                  className="h-11 justify-start"
                  disabled={disconnectMutation.isPending}
                  onClick={() => disconnectMutation.mutate()}
                >
                  <Unplug className="size-4 mr-2" />
                  Disconnect Provider Account
                </Button>
              )}
              <Button type="button" variant="outline" className="h-11 justify-start" asChild>
                <Link href="/tenant/roles">
                  <ShieldCheck className="size-4 mr-2" />
                  Configure Role & User Permissions
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Capabilities + Host Management */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border border-border bg-card">
          <CardHeader>
            <CardTitle className="text-lg">Provider Capabilities</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {capRows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2.5 text-sm"
              >
                <span className="text-foreground">{row.label}</span>
                {row.supported ? (
                  <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="size-4 text-muted-foreground shrink-0" />
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border border-border bg-card">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Users className="size-5 text-primary" />
              Host Account Directory
            </CardTitle>
            <CardDescription>
              Delegate host emails selectable when recruiters or managers schedule meetings.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 space-y-1">
                <Label htmlFor="host-email" className="sr-only">Host Email</Label>
                <Input
                  id="host-email"
                  type="email"
                  value={newHostEmail}
                  onChange={(e) => setNewHostEmail(e.target.value)}
                  placeholder="host@company.com"
                  className="h-11 text-base"
                />
              </div>
              <div className="sm:w-40 space-y-1">
                <Label htmlFor="host-name" className="sr-only">Display Name</Label>
                <Input
                  id="host-name"
                  value={newHostName}
                  onChange={(e) => setNewHostName(e.target.value)}
                  placeholder="Display name"
                  className="h-11 text-base"
                />
              </div>
              <Button
                type="button"
                className="h-11 shrink-0"
                disabled={addHostMutation.isPending || !newHostEmail.trim()}
                onClick={() => addHostMutation.mutate()}
              >
                <Plus className="size-4 mr-1.5" /> Add
              </Button>
            </div>

            {hosts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No host accounts linked yet.</p>
            ) : (
              <div className="space-y-2">
                {hosts.map((h: any) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate">{h.email}</p>
                      <p className="text-xs text-muted-foreground">{h.accountLabel || "Host"}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {h.isDefault && <Badge variant="secondary">Primary</Badge>}
                      {!String(h.id).startsWith("primary:") && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="min-h-[44px]"
                          onClick={() => removeHostMutation.mutate(h.id)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Future Ready Architecture Preview */}
      {futureProviders.length > 0 && (
        <Card className="border border-border bg-card">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Sparkles className="size-5 text-primary" />
              Upcoming Video Conferencing Integrations
            </CardTitle>
            <CardDescription>
              Architected via our pluggable Provider Registry so additional video platforms plug into Recruitment, HR Meetings, Projects, CRM, and Helpdesk without module rewrites.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {futureProviders.map((fp: any) => (
              <div key={fp.id} className="rounded-xl border border-border/80 bg-background p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-foreground">{fp.name}</span>
                  <Badge variant="outline">Coming Soon</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{fp.tagline}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
