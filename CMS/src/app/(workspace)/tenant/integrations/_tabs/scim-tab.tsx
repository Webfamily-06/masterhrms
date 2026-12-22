"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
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
import {
  KeyRound,
  Copy,
  RefreshCw,
  Trash2,
  Save,
  ShieldCheck,
  Send,
  CheckCircle2,
  AlertTriangle,
  Globe,
  Activity,
  Lock,
} from "lucide-react";

type ProviderId = "google_workspace" | "microsoft_365" | "slack" | "github";

interface WebhookFormItem {
  provider: ProviderId;
  label: string;
  description: string;
  enabled: boolean;
  url: string;
  secretInput: string;
  hasSecret: boolean;
  secretMasked: string | null;
  events: string[];
}

interface DeliveryLogItem {
  id: string;
  provider: ProviderId;
  event: string;
  url: string;
  mode: "dry_run" | "live";
  status: "dry_run_ok" | "success" | "failed" | "blocked";
  httpStatus: number | null;
  signatureHeader: string;
  durationMs: number;
  error: string | null;
  responseSnippet: string | null;
  createdAt: string;
}

const ALL_PROVISIONING_EVENTS = [
  "scim.user.provisioned",
  "scim.user.deprovisioned",
  "scim.user.updated",
  "supergroup.membership.changed",
];

export default function ScimProvisioningTab() {
  const queryClient = useQueryClient();
  const [origin, setOrigin] = useState("");
  const [oneTimeToken, setOneTimeToken] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [autoCreateUsers, setAutoCreateUsers] = useState(true);
  const [deprovisionAction, setDeprovisionAction] = useState<"inactive" | "terminated">("inactive");
  const [webhooks, setWebhooks] = useState<WebhookFormItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [lastDryRun, setLastDryRun] = useState<{
    provider: string;
    signatureHeader: string;
    timestampHeader: string;
    url: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const {
    data: configRes,
    isLoading,
    refetch: refetchConfig,
  } = useQuery<{ data: any }>({
    queryKey: ["supergroups-scim-config"],
    queryFn: () => api.get("/v1/supergroups/scim/config"),
    staleTime: 15_000,
  });

  const cfg = configRes?.data;
  const deliveries: DeliveryLogItem[] = cfg?.recentDeliveries ?? [];

  useEffect(() => {
    if (!cfg) return;
    setEnabled(Boolean(cfg.enabled));
    setAutoCreateUsers(Boolean(cfg.autoCreateUsers ?? true));
    setDeprovisionAction(cfg.deprovisionAction === "terminated" ? "terminated" : "inactive");
    if (Array.isArray(cfg.webhooks)) {
      setWebhooks(
        cfg.webhooks.map((w: any) => ({
          provider: w.provider,
          label: w.label,
          description: w.description,
          enabled: Boolean(w.enabled),
          url: w.url || "",
          secretInput: "",
          hasSecret: Boolean(w.hasSecret),
          secretMasked: w.secretMasked || null,
          events: Array.isArray(w.events) ? w.events : ALL_PROVISIONING_EVENTS,
        }))
      );
    }
    setDirty(false);
  }, [cfg]);

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied to clipboard.`);
    } catch {
      toast.error("Unable to access clipboard.");
    }
  };

  const rotateTokenMutation = useMutation({
    mutationFn: () => api.post("/v1/supergroups/scim/token/rotate"),
    onSuccess: (res: any) => {
      const token = res?.data?.token;
      if (token) setOneTimeToken(token);
      toast.success("New SCIM 2.0 Bearer Token generated. Copy it now!");
      queryClient.invalidateQueries({ queryKey: ["supergroups-scim-config"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to rotate SCIM token.");
    },
  });

  const revokeTokenMutation = useMutation({
    mutationFn: () => api.delete("/v1/supergroups/scim/token"),
    onSuccess: () => {
      setOneTimeToken(null);
      toast.success("SCIM 2.0 Bearer Token revoked.");
      queryClient.invalidateQueries({ queryKey: ["supergroups-scim-config"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to revoke SCIM token.");
    },
  });

  const saveConfigMutation = useMutation({
    mutationFn: () =>
      api.put("/v1/supergroups/scim/config", {
        enabled,
        autoCreateUsers,
        deprovisionAction,
        webhooks: webhooks.map((w) => ({
          provider: w.provider,
          enabled: w.enabled,
          url: w.url.trim(),
          ...(w.secretInput.trim() ? { secret: w.secretInput.trim() } : {}),
          events: w.events,
        })),
      }),
    onSuccess: () => {
      toast.success("SCIM 2.0 & Outbound SaaS Provisioning configuration saved.");
      setDirty(false);
      queryClient.invalidateQueries({ queryKey: ["supergroups-scim-config"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save SCIM configuration.");
    },
  });

  const testWebhookMutation = useMutation({
    mutationFn: (w: WebhookFormItem) =>
      api.post(`/v1/supergroups/scim/webhooks/${w.provider}/test`, {
        dryRun: true,
        url: w.url.trim(),
        event: "scim.user.provisioned",
      }),
    onSuccess: (res: any, w) => {
      const headers = res?.data?.signedHeaders || {};
      setLastDryRun({
        provider: w.label,
        signatureHeader: headers["X-MasterHRMS-Signature"] || "",
        timestampHeader: headers["X-MasterHRMS-Timestamp"] || "",
        url: w.url.trim(),
      });
      toast.success(`Dry-run signed & SSRF-verified for ${w.label}.`);
      queryClient.invalidateQueries({ queryKey: ["supergroups-scim-config"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Webhook dry-run blocked or failed.");
      queryClient.invalidateQueries({ queryKey: ["supergroups-scim-config"] });
    },
  });

  const updateWebhook = (provider: ProviderId, patch: Partial<WebhookFormItem>) => {
    setWebhooks((prev) => prev.map((w) => (w.provider === provider ? { ...w, ...patch } : w)));
    setDirty(true);
  };

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border/70 bg-card p-8 text-center text-xs text-muted-foreground">
        Loading SCIM 2.0 &amp; Outbound SaaS Provisioning configuration...
      </div>
    );
  }

  const baseUrl = `${origin}/api/scim/v2`;
  const endpointRows = [
    { label: "SCIM 2.0 Base URL", url: baseUrl, method: "BASE" },
    { label: "Service Provider Config", url: `${baseUrl}/ServiceProviderConfig`, method: "GET" },
    { label: "Users Provisioning", url: `${baseUrl}/Users`, method: "GET/POST/PATCH/DEL" },
    { label: "Dynamic Supergroups", url: `${baseUrl}/Groups`, method: "GET" },
  ];

  return (
    <div className="space-y-6">
      {/* Card 1: SCIM 2.0 Identity Provider & One-Time Bearer Token */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              SCIM 2.0 Inbound Identity Provisioning (RFC 7643 / 7644)
            </CardTitle>
            <CardDescription className="text-xs">
              Connect Okta, Microsoft Entra ID, Google Workspace, or JumpCloud to sync employees, deactivate leavers, and expose live Dynamic Supergroups.
            </CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={!dirty || saveConfigMutation.isPending}
            onClick={() => saveConfigMutation.mutate()}
            className="text-xs gap-1.5"
          >
            <Save className="h-3.5 w-3.5" />
            {saveConfigMutation.isPending ? "Saving..." : "Save SCIM Settings"}
          </Button>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* One-Time Plaintext Token Alert Banner */}
          {oneTimeToken && (
            <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Copy Your New SCIM 2.0 Bearer Token Now (Shown Once Only)
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs h-7"
                  onClick={() => setOneTimeToken(null)}
                >
                  Dismiss
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                MasterHRMS persists only the SHA-256 cryptographic hash. If you lose this token, rotate it to generate a new one.
              </p>
              <div className="flex items-center gap-2">
                <Input readOnly value={oneTimeToken} className="font-mono text-xs bg-background" />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => copyText(oneTimeToken, "SCIM Bearer Token")}
                  className="text-xs gap-1.5 shrink-0"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy Token
                </Button>
              </div>
            </div>
          )}

          {/* SCIM Endpoint URLs + Bearer Token Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-xl border border-border/70 bg-muted/15 p-3.5 space-y-2.5">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-primary" /> RFC 7644 Endpoint URLs
              </div>
              <div className="space-y-2">
                {endpointRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold">{row.label}</span>
                        <Badge variant="secondary" className="text-[9px] font-mono">
                          {row.method}
                        </Badge>
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground truncate">
                        {row.url}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => copyText(row.url, row.label)}
                      aria-label={`Copy ${row.label}`}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-border/70 bg-muted/15 p-3.5 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-primary" /> Bearer Token &amp; Lifecycle
                </div>
                <Badge variant={cfg?.hasToken && enabled ? "default" : "secondary"} className="text-[10px]">
                  {cfg?.hasToken && enabled ? "Active" : cfg?.hasToken ? "Paused" : "No Token"}
                </Badge>
              </div>

              <div className="rounded-lg border border-border/70 bg-background p-3 space-y-2">
                <div className="text-[11px] text-muted-foreground">Active Bearer Token (Hashed at Rest)</div>
                <div className="font-mono text-xs font-semibold">
                  {cfg?.tokenMasked || "Not generated yet"}
                </div>
                {cfg?.tokenCreatedAt && (
                  <div className="text-[10px] text-muted-foreground">
                    Generated {new Date(cfg.tokenCreatedAt).toLocaleString()}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    disabled={rotateTokenMutation.isPending}
                    onClick={() => rotateTokenMutation.mutate()}
                    className="text-xs gap-1.5"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {cfg?.hasToken ? "Rotate Token" : "Generate Token"}
                  </Button>
                  {cfg?.hasToken && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={revokeTokenMutation.isPending}
                      onClick={() => revokeTokenMutation.mutate()}
                      className="text-xs gap-1 text-destructive border-destructive/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Revoke
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium">Enable SCIM 2.0 Endpoints</span>
                  <Switch
                    checked={enabled}
                    onCheckedChange={(v) => {
                      setEnabled(v);
                      setDirty(true);
                    }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium">Allow Auto-Create Employees</span>
                  <Switch
                    checked={autoCreateUsers}
                    onCheckedChange={(v) => {
                      setAutoCreateUsers(v);
                      setDirty(true);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold">
                    Deprovisioning Status (on `active: false` / DELETE)
                  </Label>
                  <Select
                    value={deprovisionAction}
                    onValueChange={(v: "inactive" | "terminated") => {
                      setDeprovisionAction(v);
                      setDirty(true);
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="inactive">Safe Suspend (`inactive` + revoke sessions)</SelectItem>
                      <SelectItem value="terminated">Terminate (`terminated` + revoke sessions)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Card 2: Outbound SaaS Provisioning Webhooks */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Outbound SaaS Provisioning Webhooks (HMAC-SHA256 &amp; SSRF-Protected)
            </CardTitle>
            <CardDescription className="text-xs">
              Push signed lifecycle events (`X-MasterHRMS-Signature: sha256=...`) to Google Workspace, Microsoft 365, Slack &amp; GitHub connectors. Private &amp; loopback IPs are strictly blocked.
            </CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={!dirty || saveConfigMutation.isPending}
            onClick={() => saveConfigMutation.mutate()}
            className="text-xs gap-1.5"
          >
            <Save className="h-3.5 w-3.5" /> Save Webhooks
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          {lastDryRun && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Dry-Run Verified: {lastDryRun.provider}
              </div>
              <div className="font-mono text-[11px] break-all text-muted-foreground">
                X-MasterHRMS-Signature: {lastDryRun.signatureHeader}
              </div>
              <div className="font-mono text-[11px] text-muted-foreground">
                X-MasterHRMS-Timestamp: {lastDryRun.timestampHeader} · URL: {lastDryRun.url}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {webhooks.map((w) => (
              <div
                key={w.provider}
                className="rounded-xl border border-border/80 bg-background p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold">{w.label}</h4>
                      <Badge variant={w.enabled ? "default" : "secondary"} className="text-[10px]">
                        {w.enabled ? "Enabled" : "Off"}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{w.description}</p>
                  </div>
                  <Switch
                    checked={w.enabled}
                    onCheckedChange={(val) => updateWebhook(w.provider, { enabled: val })}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold">HTTPS Webhook URL (Public Only)</Label>
                  <Input
                    type="url"
                    value={w.url}
                    onChange={(e) => updateWebhook(w.provider, { url: e.target.value })}
                    placeholder={`https://hooks.example.com/${w.provider}/provision`}
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold">
                    HMAC-SHA256 Signing Secret{" "}
                    {w.secretMasked ? (
                      <span className="font-mono text-muted-foreground">({w.secretMasked})</span>
                    ) : (
                      <span className="text-muted-foreground">(auto-generated if blank)</span>
                    )}
                  </Label>
                  <Input
                    type="password"
                    value={w.secretInput}
                    onChange={(e) => updateWebhook(w.provider, { secretInput: e.target.value })}
                    placeholder={w.hasSecret ? "Leave blank to keep existing secret" : "Optional custom secret (min 12 chars)"}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-1">
                    {ALL_PROVISIONING_EVENTS.map((ev) => {
                      const active = w.events.includes(ev);
                      return (
                        <button
                          key={ev}
                          type="button"
                          onClick={() =>
                            updateWebhook(w.provider, {
                              events: active
                                ? w.events.filter((e) => e !== ev)
                                : [...w.events, ev],
                            })
                          }
                          className={`rounded px-1.5 py-0.5 text-[10px] border cursor-pointer ${
                            active
                              ? "bg-primary/10 text-primary border-primary/30 font-semibold"
                              : "bg-muted/30 text-muted-foreground border-border"
                          }`}
                        >
                          {ev.replace(/^scim\.|^supergroup\./, "")}
                        </button>
                      );
                    })}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!w.url.trim() || testWebhookMutation.isPending}
                    onClick={() => testWebhookMutation.mutate(w)}
                    className="text-xs h-7 gap-1"
                  >
                    <Send className="h-3 w-3" /> Dry-Run Test
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Card 3: Delivery Logs */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              Provisioning Webhook Delivery Log
            </CardTitle>
            <CardDescription className="text-xs">
              Auditable trail of dry-run checks, live signed dispatches, and SSRF-blocked attempts.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetchConfig()}
            className="text-xs gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Logs
          </Button>
        </CardHeader>
        <CardContent>
          {deliveries.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              No outbound provisioning deliveries recorded yet. Run a Dry-Run Test above to verify signing &amp; SSRF protection.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border/70">
              <table className="w-full text-xs">
                <thead className="bg-muted/40 text-left text-[11px] text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Timestamp</th>
                    <th className="px-3 py-2 font-semibold">Provider</th>
                    <th className="px-3 py-2 font-semibold">Event</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Signature / Detail</th>
                    <th className="px-3 py-2 font-semibold text-right">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {deliveries.map((d) => (
                    <tr key={d.id} className="hover:bg-muted/20">
                      <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                        {new Date(d.createdAt).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 font-semibold">{d.provider}</td>
                      <td className="px-3 py-2 font-mono text-[11px]">{d.event}</td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={
                            d.status === "success" || d.status === "dry_run_ok"
                              ? "default"
                              : "destructive"
                          }
                          className="text-[10px]"
                        >
                          {d.status === "dry_run_ok"
                            ? "Dry-Run OK"
                            : d.status === "blocked"
                            ? "SSRF Blocked"
                            : `${d.status} ${d.httpStatus ?? ""}`}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 font-mono text-[10px] max-w-xs truncate text-muted-foreground">
                        {d.error || d.signatureHeader || d.responseSnippet || "—"}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap text-muted-foreground">
                        {d.durationMs} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
