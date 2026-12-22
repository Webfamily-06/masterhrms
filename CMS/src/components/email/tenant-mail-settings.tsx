"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type SenderRef = { kind: "platform" | "account" | "shared"; accountId?: string; mailboxId?: string };

interface TenantSettings {
  defaultSender?: SenderRef;
  fromDisplayName?: string;
  replyTo?: string;
  signatureHtml?: string;
  dailyQuota?: number;
}

interface SharedMailbox {
  id: string;
  accountId: string;
  email: string;
  displayName?: string;
  provider?: string;
  authorizedUserIds?: string[];
  authorizedRoles?: string[];
  enabled?: boolean;
}

interface ConnectedAccount {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  provider: string;
  status: string;
  tokenExpiresAt?: string | null;
  lastSyncedAt?: string | null;
}

interface DeliveryRow {
  id: string;
  status: string;
  classification: string;
  sourceModule: string;
  senderEmail?: string | null;
  senderSource?: string | null;
  to: string[];
  subject: string;
  provider?: string | null;
  error?: string | null;
  retryCount: number;
  createdAt?: string | null;
  fallbackApplied?: boolean;
}

interface TenantMailPayload {
  settings: TenantSettings;
  moduleRouting: Record<string, SenderRef>;
  sharedMailboxes: SharedMailbox[];
  modules: string[];
  tenantUsers?: Array<{ userId: string; fullName: string; email?: string | null }>;
  defaultMail: { available: boolean; configured: boolean; provider: string; fromEmail: string; fromName: string };
  mailAddon: { entitled: boolean; unlockedBy?: string | null; activeAddons: string[]; universalAddonSlug?: string };
  connectedAccounts: ConnectedAccount[];
}

type TabKey = "overview" | "default" | "routing" | "shared" | "logs" | "security";

const TABS: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
  { key: "overview", label: "Connected Accounts", icon: <Mail className="size-3.5" /> },
  { key: "default", label: "Default Sender", icon: <Send className="size-3.5" /> },
  { key: "routing", label: "Module Routing", icon: <Clock className="size-3.5" /> },
  { key: "shared", label: "Shared Mailboxes", icon: <Users className="size-3.5" /> },
  { key: "logs", label: "Delivery Logs", icon: <RefreshCw className="size-3.5" /> },
  { key: "security", label: "Security & Permissions", icon: <ShieldCheck className="size-3.5" /> },
];

const MODULE_LABELS: Record<string, string> = {
  finance: "Finance (Quotations, Invoices, Receipts)",
  crm: "CRM (Leads, Deals, Follow-ups)",
  recruitment: "Recruitment (Interviews, Offers)",
  hr: "HR (Leave, Announcements, Documents)",
  projects: "Projects (Kickoff, Milestones)",
  helpdesk: "Helpdesk (Tickets & Replies)",
  procurement: "Procurement (Purchase Orders)",
  training: "Training & LMS",
  performance: "Performance",
  calendar: "Calendar Invitations",
  payroll: "Payroll & Payslips",
  attendance: "Attendance Alerts",
  general: "General Communication",
};

function senderRefToId(ref?: SenderRef | null): string {
  if (!ref) return "platform";
  if (ref.kind === "platform") return "platform";
  if (ref.kind === "account" && ref.accountId) return `account:${ref.accountId}`;
  if (ref.kind === "shared" && ref.mailboxId) return `shared:${ref.mailboxId}`;
  return "platform";
}

function idToSenderRef(id: string): SenderRef {
  if (id.startsWith("account:")) return { kind: "account", accountId: id.slice("account:".length) };
  if (id.startsWith("shared:")) return { kind: "shared", mailboxId: id.slice("shared:".length) };
  return { kind: "platform" };
}

function formatDate(value?: string | null): string {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

const selectClass =
  "min-h-[44px] w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

export function TenantMailSettings() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabKey>("overview");

  const { data, isLoading, isError, error, refetch } = useQuery<TenantMailPayload>({
    queryKey: ["tenant-mail-settings"],
    queryFn: async () => api.get("/mail/tenant-settings"),
    retry: 1,
  });

  // ── Default sender form state ──
  const [defaultSenderId, setDefaultSenderId] = useState<string>("platform");
  const [fromDisplayName, setFromDisplayName] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [signatureHtml, setSignatureHtml] = useState("");
  const [dailyQuota, setDailyQuota] = useState("500");

  // ── Module routing form state ──
  const [routingDraft, setRoutingDraft] = useState<Record<string, string>>({});

  // ── Shared mailbox form state ──
  const [sharedDraft, setSharedDraft] = useState<SharedMailbox[]>([]);
  const [newSharedAccountId, setNewSharedAccountId] = useState("");
  const [newSharedName, setNewSharedName] = useState("");
  const [newSharedUsers, setNewSharedUsers] = useState("");
  const [newSharedRoles, setNewSharedRoles] = useState("");

  // ── Delivery logs filter ──
  const [logStatus, setLogStatus] = useState("");

  useEffect(() => {
    if (!data) return;
    setDefaultSenderId(senderRefToId(data.settings?.defaultSender));
    setFromDisplayName(data.settings?.fromDisplayName || "");
    setReplyTo(data.settings?.replyTo || "");
    setSignatureHtml(data.settings?.signatureHtml || "");
    setDailyQuota(String(data.settings?.dailyQuota || 500));
    const nextRouting: Record<string, string> = {};
    for (const mod of data.modules || []) {
      nextRouting[mod] = data.moduleRouting?.[mod] ? senderRefToId(data.moduleRouting[mod]) : "";
    }
    setRoutingDraft(nextRouting);
    setSharedDraft(Array.isArray(data.sharedMailboxes) ? data.sharedMailboxes : []);
  }, [data]);

  const senderOptions = useMemo(() => {
    const opts: Array<{ id: string; label: string; status?: string }> = [
      { id: "platform", label: `MasterHRMS Default Mail — ${data?.defaultMail?.fromEmail || "platform sender"}`, status: data?.defaultMail?.configured ? "connected" : "not_configured" },
    ];
    for (const acc of data?.connectedAccounts || []) {
      opts.push({
        id: `account:${acc.id}`,
        label: `${acc.displayName || acc.email} — ${acc.email} (${acc.provider})`,
        status: acc.status,
      });
    }
    for (const mb of data?.sharedMailboxes || []) {
      opts.push({
        id: `shared:${mb.id}`,
        label: `Shared: ${mb.displayName || mb.email} — ${mb.email}`,
      });
    }
    return opts;
  }, [data]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["tenant-mail-settings"] });

  const saveSettingsMutation = useMutation({
    mutationFn: async (payload: TenantSettings) => api.put("/mail/tenant-settings", { settings: payload }),
    onSuccess: () => {
      toast.success("Tenant mail settings saved.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save tenant mail settings."),
  });

  const saveRoutingMutation = useMutation({
    mutationFn: async (routing: Record<string, SenderRef>) => api.put("/mail/module-routing", { moduleRouting: routing }),
    onSuccess: () => {
      toast.success("Module mail routing saved.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save module routing."),
  });

  const saveSharedMutation = useMutation({
    mutationFn: async (mailboxes: SharedMailbox[]) => api.put("/mail/shared-mailboxes", { sharedMailboxes: mailboxes }),
    onSuccess: () => {
      toast.success("Shared mailboxes saved.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save shared mailboxes."),
  });

  const { data: deliveryData, isLoading: deliveriesLoading, refetch: refetchDeliveries } = useQuery<{
    deliveries: DeliveryRow[];
    total: number;
    scope: string;
  }>({
    queryKey: ["tenant-mail-deliveries", logStatus],
    queryFn: async () => api.get("/mail/deliveries", { params: { limit: 50, status: logStatus || undefined } }),
    enabled: activeTab === "logs",
    retry: 1,
  });

  const retryMutation = useMutation({
    mutationFn: async (deliveryId: string) => api.post(`/mail/deliveries/${deliveryId}/retry`, {}),
    onSuccess: () => {
      toast.success("Delivery retried successfully.");
      qc.invalidateQueries({ queryKey: ["tenant-mail-deliveries"] });
    },
    onError: (err: any) => toast.error(err?.message || "Retry failed."),
  });

  const handleSaveDefault = () => {
    const payload: TenantSettings = {
      defaultSender: idToSenderRef(defaultSenderId),
      fromDisplayName: fromDisplayName.trim() || undefined,
      replyTo: replyTo.trim() || undefined,
      signatureHtml: signatureHtml.trim() || undefined,
      dailyQuota: Number(dailyQuota) > 0 ? Number(dailyQuota) : undefined,
    };
    saveSettingsMutation.mutate(payload);
  };

  const handleSaveRouting = () => {
    const routing: Record<string, SenderRef> = {};
    for (const [mod, id] of Object.entries(routingDraft)) {
      if (id) routing[mod] = idToSenderRef(id);
    }
    saveRoutingMutation.mutate(routing);
  };

  const handleAddShared = () => {
    const acc = (data?.connectedAccounts || []).find((a) => a.id === newSharedAccountId);
    if (!acc) {
      toast.error("Select a connected account to back this shared mailbox.");
      return;
    }
    const id = `mb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const userIds = newSharedUsers.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
    const roles = newSharedRoles.split(/[,;\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    setSharedDraft((prev) => [
      ...prev,
      {
        id,
        accountId: acc.id,
        email: acc.email,
        displayName: newSharedName.trim() || acc.displayName || acc.email,
        provider: acc.provider,
        authorizedUserIds: userIds,
        authorizedRoles: roles,
        enabled: true,
      },
    ]);
    setNewSharedAccountId("");
    setNewSharedName("");
    setNewSharedUsers("");
    setNewSharedRoles("");
    toast.info("Added to the draft list. Click 'Save Shared Mailboxes' to persist.");
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-muted-foreground gap-2">
        <Loader2 className="size-4 animate-spin" /> Loading tenant mail settings...
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card>
        <CardContent className="py-10 text-center space-y-3">
          <AlertTriangle className="size-6 mx-auto text-amber-500" />
          <p className="text-sm font-medium">Unable to load tenant mail settings</p>
          <p className="text-xs text-muted-foreground">{(error as any)?.message || "You may need workspace administrator permission."}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
        </CardContent>
      </Card>
    );
  }

  const platformConfigured = data.defaultMail?.configured;
  const addons = data.mailAddon?.activeAddons || [];

  return (
    <div className="space-y-5">
      {/* Status strip */}
      <div className="grid gap-3 md:grid-cols-3">
        <Card className="border-emerald-200/60 dark:border-emerald-900/40">
          <CardContent className="p-4 flex items-start gap-3">
            <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
              <Mail className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">MasterHRMS Default Mail</p>
              <p className="text-[11px] text-muted-foreground mt-0.5 break-words">
                Always available without a mail add-on. Sender: {data.defaultMail?.fromEmail || "—"}
              </p>
              <Badge variant={platformConfigured ? "secondary" : "outline"} className="mt-1.5 text-[10px]">
                {platformConfigured ? "Platform gateway configured" : "Platform gateway not configured"}
              </Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-start gap-3">
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <ShieldCheck className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">External Mail Add-ons</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Optional add-ons unlock external mailbox connections (Gmail, Outlook, Zoho, SMTP, IMAP, POP3).
              </p>
              <div className="flex flex-wrap gap-1 mt-1.5">
                {addons.length > 0 ? (
                  addons.map((slug) => (
                    <Badge key={slug} variant="secondary" className="text-[10px]">{slug}</Badge>
                  ))
                ) : (
                  <Badge variant="outline" className="text-[10px]">No mail add-on active</Badge>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-start gap-3">
            <div className="rounded-lg bg-blue-500/10 p-2 text-blue-600 dark:text-blue-400">
              <Users className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">Workspace Connections</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {data.connectedAccounts?.length || 0} connected mailbox account(s) · {data.sharedMailboxes?.length || 0} shared mailbox definition(s)
              </p>
              <div className="flex flex-wrap gap-2 mt-1.5">
                <Link href="/settings/email-accounts" className="text-[11px] text-primary hover:underline inline-flex items-center gap-1">
                  Manage my mailboxes <ExternalLink className="size-3" />
                </Link>
                <Link href="/tenant/mail-templates" className="text-[11px] text-primary hover:underline inline-flex items-center gap-1">
                  Email templates <ExternalLink className="size-3" />
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
              activeTab === tab.key
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Connected Accounts ── */}
      {activeTab === "overview" && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Connected Accounts</CardTitle>
            <CardDescription className="text-xs">
              Mailbox connections owned by workspace users. Connection health is independent of add-on purchase and user authorization.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {(data.connectedAccounts || []).length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                No external mailbox accounts connected yet. Users can connect Gmail, Outlook, Zoho, SMTP or IMAP mailboxes after a mail add-on is activated.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-muted-foreground border-b border-border">
                      <th className="py-2 pr-3 font-medium">Mailbox</th>
                      <th className="py-2 pr-3 font-medium">Provider</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium">Token expiry</th>
                      <th className="py-2 font-medium">Last sync</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.connectedAccounts || []).map((acc) => (
                      <tr key={acc.id} className="border-b border-border/60 last:border-0">
                        <td className="py-2 pr-3">
                          <p className="font-medium text-foreground">{acc.displayName || acc.email}</p>
                          <p className="text-[11px] text-muted-foreground">{acc.email}</p>
                        </td>
                        <td className="py-2 pr-3 capitalize">{acc.provider}</td>
                        <td className="py-2 pr-3">
                          <Badge
                            variant={acc.status === "CONNECTED" ? "secondary" : "outline"}
                            className="text-[10px]"
                          >
                            {String(acc.status || "").replace(/_/g, " ").toLowerCase()}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {acc.tokenExpiresAt ? formatDate(acc.tokenExpiresAt) : "—"}
                        </td>
                        <td className="py-2 text-muted-foreground">
                          {acc.lastSyncedAt ? formatDate(acc.lastSyncedAt) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Default Sender ── */}
      {activeTab === "default" && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Default Sender &amp; Branding</CardTitle>
            <CardDescription className="text-xs">
              The general tenant default sender. If unset or unavailable, business mail falls back to MasterHRMS Default Mail.
              The From address for Default Mail is always the verified platform sender; only the display name, Reply-To and signature are tenant-configured.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tenant-default-sender" className="text-xs">Tenant Default Sender</Label>
                <select
                  id="tenant-default-sender"
                  name="defaultSenderId"
                  className={selectClass}
                  value={defaultSenderId}
                  onChange={(e) => setDefaultSenderId(e.target.value)}
                >
                  {senderOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tenant-from-display-name" className="text-xs">Approved Business Display Name</Label>
                <Input
                  id="tenant-from-display-name"
                  name="fromDisplayName"
                  className="min-h-[44px] text-base"
                  value={fromDisplayName}
                  onChange={(e) => setFromDisplayName(e.target.value)}
                  placeholder="e.g. Acme Corp Business Desk"
                  maxLength={120}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tenant-reply-to" className="text-xs">Configured Reply-To</Label>
                <Input
                  id="tenant-reply-to"
                  name="replyTo"
                  className="min-h-[44px] text-base"
                  type="email"
                  value={replyTo}
                  onChange={(e) => setReplyTo(e.target.value)}
                  placeholder="billing@yourcompany.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tenant-daily-quota" className="text-xs">Daily Send Quota</Label>
                <Input
                  id="tenant-daily-quota"
                  name="dailyQuota"
                  className="min-h-[44px] text-base"
                  type="number"
                  min={1}
                  max={100000}
                  value={dailyQuota}
                  onChange={(e) => setDailyQuota(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tenant-signature-html" className="text-xs">Tenant Email Signature (HTML)</Label>
              <Textarea
                id="tenant-signature-html"
                name="signatureHtml"
                className="text-base"
                rows={4}
                value={signatureHtml}
                onChange={(e) => setSignatureHtml(e.target.value)}
                placeholder="<p>Acme Corp · support@yourcompany.com</p>"
              />
              <p className="text-[10px] text-muted-foreground">
                Appended to outbound business email only. Transactional mail never includes this signature.
              </p>
            </div>
            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={handleSaveDefault}
                disabled={saveSettingsMutation.isPending}
                className="gap-1.5"
              >
                {saveSettingsMutation.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                Save Default Sender
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Module Routing ── */}
      {activeTab === "routing" && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Module Mail Routing</CardTitle>
            <CardDescription className="text-xs">
              Resolve sender order: explicit sender in the composer → user preference → module default (here) → tenant default → platform default mail.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              {(data.modules || []).map((mod) => {
                const modSelectId = `module-route-${mod}`;
                return (
                <div key={mod} className="space-y-1.5">
                  <Label htmlFor={modSelectId} className="text-xs capitalize block">{MODULE_LABELS[mod] || mod}</Label>
                  <select
                    id={modSelectId}
                    name={`moduleRouting_${mod}`}
                    className={selectClass}
                    value={routingDraft[mod] || ""}
                    onChange={(e) => setRoutingDraft((prev) => ({ ...prev, [mod]: e.target.value }))}
                  >
                    <option value="">Use tenant default sender</option>
                    {senderOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                );
              })}
            </div>
            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={handleSaveRouting}
                disabled={saveRoutingMutation.isPending}
                className="gap-1.5"
              >
                {saveRoutingMutation.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                Save Module Routing
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Shared Mailboxes ── */}
      {activeTab === "shared" && (
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Shared Mailboxes</CardTitle>
              <CardDescription className="text-xs">
                Shared mailboxes reuse an existing connected account without creating duplicate employee accounts.
                Access is explicit: list authorized user IDs and/or role keys (e.g. accounts, sales, support, hr_admin).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {sharedDraft.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">No shared mailboxes configured.</p>
              ) : (
                <div className="space-y-2">
                  {sharedDraft.map((mb) => (
                    <div key={mb.id} className="rounded-lg border border-border p-3 flex items-start justify-between gap-3">
                      <div className="min-w-0 text-xs">
                        <p className="font-medium text-foreground">{mb.displayName || mb.email} <span className="text-muted-foreground font-normal">· {mb.email}</span></p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Account: {mb.accountId}
                          {mb.provider ? ` · ${mb.provider}` : ""}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Users: {mb.authorizedUserIds && mb.authorizedUserIds.length > 0 ? mb.authorizedUserIds.join(", ") : "none"} ·
                          Roles: {mb.authorizedRoles && mb.authorizedRoles.length > 0 ? mb.authorizedRoles.join(", ") : "none"}
                        </p>
                      </div>
                      <Button aria-label="Remove shared mailbox"
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-destructive"
                        onClick={() => setSharedDraft((prev) => prev.filter((item) => item.id !== mb.id))}
                        title="Remove shared mailbox"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-lg border border-dashed border-border p-3 space-y-3">
                <p className="text-xs font-medium text-foreground">Add Shared Mailbox</p>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="shared-account-select" className="text-xs">Connected Account</Label>
                    <select
                      id="shared-account-select"
                      name="newSharedAccountId"
                      className={selectClass}
                      value={newSharedAccountId}
                      onChange={(e) => setNewSharedAccountId(e.target.value)}
                    >
                      <option value="">Select connected account...</option>
                      {(data.connectedAccounts || []).map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.email} ({acc.provider})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="shared-display-name" className="text-xs">Display Name</Label>
                    <Input
                      id="shared-display-name"
                      name="newSharedName"
                      className="min-h-[44px] text-base"
                      value={newSharedName}
                      onChange={(e) => setNewSharedName(e.target.value)}
                      placeholder="Display name (e.g. Sales Team)"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="shared-authorized-users" className="text-xs">Authorized Tenant Users</Label>
                    <Input
                      id="shared-authorized-users"
                      name="newSharedUsers"
                      className="min-h-[44px] text-base"
                      value={newSharedUsers}
                      onChange={(e) => setNewSharedUsers(e.target.value)}
                      placeholder="Authorized user IDs (comma separated)"
                    />
                    {Array.isArray(data.tenantUsers) && data.tenantUsers.length > 0 && (
                      <select
                        id="shared-user-quick-pick"
                        aria-label="Quick add tenant user to shared mailbox"
                        className="mt-1 min-h-[44px] w-full rounded-md border border-input bg-background px-3 py-1.5 text-base text-foreground"
                        value=""
                        onChange={(e) => {
                          const uid = e.target.value;
                          if (!uid) return;
                          const existing = newSharedUsers.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
                          if (!existing.includes(uid)) {
                            setNewSharedUsers([...existing, uid].join(", "));
                          }
                        }}
                      >
                        <option value="">+ Add workspace member...</option>
                        {data.tenantUsers.map((u) => (
                          <option key={u.userId} value={u.userId}>
                            {u.fullName}{u.email ? ` (${u.email})` : ""}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="shared-authorized-roles" className="text-xs">Authorized Roles</Label>
                    <Input
                      id="shared-authorized-roles"
                      name="newSharedRoles"
                      className="min-h-[44px] text-base"
                      value={newSharedRoles}
                      onChange={(e) => setNewSharedRoles(e.target.value)}
                      placeholder="Authorized roles (e.g. tenant_admin, sales_manager)"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button type="button" size="sm" variant="outline" onClick={handleAddShared} className="min-h-[44px] gap-1.5">
                    <Plus className="size-3.5" /> Add to list
                  </Button>
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  size="sm"
                  onClick={() => saveSharedMutation.mutate(sharedDraft)}
                  disabled={saveSharedMutation.isPending}
                  className="gap-1.5"
                >
                  {saveSharedMutation.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                  Save Shared Mailboxes
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── Delivery Logs ── */}
      {activeTab === "logs" && (
        <Card>
          <CardHeader className="pb-3 flex-row items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm">Delivery Logs</CardTitle>
              <CardDescription className="text-xs">
                Every outbound business email records the actual sender used, provider, status, retries and failure reason.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="mail-log-status-filter" className="sr-only">Delivery status filter</Label>
              <select
                id="mail-log-status-filter"
                name="logStatus"
                className="min-h-[44px] rounded-md border border-input bg-background px-3 text-base"
                value={logStatus}
                onChange={(e) => setLogStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                <option value="SENT">SENT</option>
                <option value="FAILED">FAILED</option>
              </select>
              <Button type="button" size="sm" variant="outline" onClick={() => refetchDeliveries()} className="gap-1.5 min-h-[44px]">
                <RefreshCw className="size-3.5" /> Refresh
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {deliveriesLoading ? (
              <div className="flex items-center justify-center py-10 text-xs text-muted-foreground gap-2">
                <Loader2 className="size-4 animate-spin" /> Loading delivery logs...
              </div>
            ) : (deliveryData?.deliveries || []).length === 0 ? (
              <p className="text-xs text-muted-foreground py-8 text-center">No delivery records found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-muted-foreground border-b border-border">
                      <th className="py-2 pr-3 font-medium">Recipient</th>
                      <th className="py-2 pr-3 font-medium">Subject</th>
                      <th className="py-2 pr-3 font-medium">Module</th>
                      <th className="py-2 pr-3 font-medium">Sender</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium">Created</th>
                      <th className="py-2 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(deliveryData?.deliveries || []).map((d) => (
                      <tr key={d.id} className="border-b border-border/60 last:border-0 align-top">
                        <td className="py-2 pr-3 max-w-[160px] truncate" title={(d.to || []).join(", ")}>{(d.to || []).join(", ") || "—"}</td>
                        <td className="py-2 pr-3 max-w-[200px] truncate" title={d.subject}>{d.subject || "—"}</td>
                        <td className="py-2 pr-3 capitalize">{d.sourceModule || "general"}</td>
                        <td className="py-2 pr-3">
                          <span className="block max-w-[180px] truncate" title={d.senderEmail || ""}>{d.senderEmail || "—"}</span>
                          <span className="text-[10px] text-muted-foreground">{d.senderSource || ""}</span>
                        </td>
                        <td className="py-2 pr-3">
                          <Badge variant={d.status === "SENT" ? "secondary" : "outline"} className="text-[10px]">
                            {d.status}
                          </Badge>
                          {d.retryCount > 0 && <span className="block text-[10px] text-muted-foreground mt-0.5">retries: {d.retryCount}</span>}
                          {d.error && <span className="block text-[10px] text-red-600 dark:text-red-400 max-w-[160px] truncate" title={d.error}>{d.error}</span>}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground whitespace-nowrap">{formatDate(d.createdAt)}</td>
                        <td className="py-2">
                          {d.status === "FAILED" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="min-h-11 text-xs"
                              disabled={retryMutation.isPending}
                              onClick={() => retryMutation.mutate(d.id)}
                            >
                              Retry
                            </Button>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Security & Permissions ── */}
      {activeTab === "security" && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Security &amp; Permissions</CardTitle>
            <CardDescription className="text-xs">
              Mail administration actions are governed by RBAC with explicit DENY precedence. Tenant isolation is enforced at the data layer.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid gap-2 md:grid-cols-2">
              <div className="rounded-lg border border-border p-3">
                <p className="font-medium text-foreground mb-1">Manage connections &amp; shared mailboxes</p>
                <p className="text-muted-foreground">Requires <code className="text-[11px]">tenant.settings.manage</code> / <code className="text-[11px]">tenant.integrations.manage</code> / <code className="text-[11px]">mail.manage</code> or an administrator role.</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="font-medium text-foreground mb-1">Set default sender &amp; module routing</p>
                <p className="text-muted-foreground">Validated against connected accounts in this workspace and active mail add-on entitlement.</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="font-medium text-foreground mb-1">View delivery logs</p>
                <p className="text-muted-foreground">Administrators see the tenant-wide log; other users see only their own deliveries.</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="font-medium text-foreground mb-1">Retry failed messages</p>
                <p className="text-muted-foreground">Requires mail send permission and re-validates sender authorization and entitlement on every attempt.</p>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <p className="font-medium text-foreground mb-1">Sender safeguards</p>
              <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                <li>Sender ids supplied by the frontend are never trusted — every send re-resolves the caller's authorized senders.</li>
                <li>Transactional mail (password reset, OTP, verification, security alerts) always uses the platform transactional service and cannot be overridden.</li>
                <li>Default Mail never impersonates a tenant domain or an unverified tenant address as the From address.</li>
                <li>Selecting a disconnected/unauthorized mailbox fails closed or falls back with an explicit warning recorded on the delivery.</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
