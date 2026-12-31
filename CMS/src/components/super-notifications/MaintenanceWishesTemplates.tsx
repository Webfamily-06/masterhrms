"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { EmptyState } from "@/components/system-states";
import { toast } from "sonner";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";
import {
  CATEGORY_OPTIONS,
  ChannelHealth,
  GlobalNotificationItem,
  NotificationTemplateItem,
  PRIORITY_OPTIONS,
  TEMPLATE_PLACEHOLDERS,
  TenantWishesItem,
  priorityBadgeVariant,
  statusBadgeVariant,
} from "./types";

// ═══════════════════════════════════════════════════════════════════════════
// 1. MAINTENANCE ANNOUNCEMENTS LIFECYCLE PANEL
// ═══════════════════════════════════════════════════════════════════════════

export function MaintenanceAnnouncementsPanel({
  items,
  onCreateMaintenance,
}: {
  items: GlobalNotificationItem[];
  onCreateMaintenance: () => void;
}) {
  const qc = useQueryClient();

  const lifecycleMut = useMutation({
    mutationFn: async (params: {
      id: string;
      lifecycleStatus: string;
      sendCompletionNotification?: boolean;
    }) => {
      return api.patch(`/super/notifications/${params.id}/maintenance-lifecycle`, {
        lifecycleStatus: params.lifecycleStatus,
        sendCompletionNotification: params.sendCompletionNotification,
      });
    },
    onSuccess: () => {
      toast.success("Maintenance lifecycle updated");
      qc.invalidateQueries({ queryKey: ["super-notif-list"] });
      qc.invalidateQueries({ queryKey: ["super-notif-overview"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to update maintenance lifecycle");
    },
  });

  const STAGES = [
    { key: "draft", label: "Draft" },
    { key: "scheduled", label: "Scheduled" },
    { key: "notification_sent", label: "Notified" },
    { key: "maintenance_active", label: "Active" },
    { key: "maintenance_completed", label: "Completed" },
    { key: "cancelled", label: "Cancelled" },
  ];

  return (
    <div className="space-y-5">
      <Alert variant="border-warning">
        <i className="ph-duotone ph-shield-check text-lg" />
        <AlertTitle>Announcement Only — Decoupled From Application Lockout</AlertTitle>
        <AlertDescription className="text-xs">
          Publishing or activating a Maintenance Announcement displays banners, popups, and push advisories to affected tenants without blocking workspace access. System-wide HTTP 503 Maintenance Lockout remains a separate permission-protected switch under System Settings (with mandatory Super Admin bypass).
        </AlertDescription>
      </Alert>

      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-foreground">Maintenance Announcements</h3>
          <p className="text-xs text-muted-foreground">
            Manage advance advisories, active maintenance banners, and post-maintenance completion notices.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={onCreateMaintenance}>
          <i className="ph-duotone ph-wrench mr-1.5" />
          New Maintenance Announcement
        </Button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          illustration="alerts"
          title="No maintenance announcements"
          description="Create a scheduled or emergency maintenance advisory to inform tenants ahead of upgrades."
          actionLabel="Create Maintenance Advisory"
          onAction={onCreateMaintenance}
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const maint = item.maintenanceJson;
            const currentStage = maint?.lifecycleStatus || "draft";
            return (
              <Card key={item.id} className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-foreground">{item.title}</span>
                        <Badge variant={priorityBadgeVariant(item.priority)}>{item.priority}</Badge>
                        <Badge variant={statusBadgeVariant(currentStage)}>
                          {currentStage.replace(/_/g, " ")}
                        </Badge>
                        {maint?.affectedApplication && (
                          <Badge variant="soft" className="text-[10px]">
                            App: {maint.affectedApplication.replace(/_/g, " ")}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{item.message}</p>
                      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground pt-1">
                        {maint?.startAt && (
                          <span>
                            <strong>Start:</strong> {new Date(maint.startAt).toLocaleString()}
                          </span>
                        )}
                        {maint?.expectedEndAt && (
                          <span>
                            <strong>Expected End:</strong> {new Date(maint.expectedEndAt).toLocaleString()}
                          </span>
                        )}
                        {maint?.affectedModules?.length ? (
                          <span>
                            <strong>Modules:</strong> {maint.affectedModules.join(", ")}
                          </span>
                        ) : null}
                        {maint?.supportContact && (
                          <span>
                            <strong>Support:</strong> {maint.supportContact}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {currentStage === "draft" || currentStage === "scheduled" ? (
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={lifecycleMut.isPending}
                          onClick={async () => {
                            if (await confirmAction(`Send advance maintenance notice for "${item.title}" to affected tenants?`)) {
                              lifecycleMut.mutate({ id: item.id, lifecycleStatus: "notification_sent" });
                            }
                          }}
                        >
                          Send Advance Notice
                        </Button>
                      ) : null}
                      {currentStage !== "maintenance_active" && currentStage !== "maintenance_completed" && currentStage !== "cancelled" && (
                        <Button
                          size="xs"
                          variant="warning"
                          disabled={lifecycleMut.isPending}
                          onClick={async () => {
                            if (await confirmAction(`Mark maintenance "${item.title}" as ACTIVE across tenants?`)) {
                              lifecycleMut.mutate({ id: item.id, lifecycleStatus: "maintenance_active" });
                            }
                          }}
                        >
                          Mark Active
                        </Button>
                      )}
                      {currentStage !== "maintenance_completed" && currentStage !== "cancelled" && (
                        <Button
                          size="xs"
                          variant="success"
                          disabled={lifecycleMut.isPending}
                          onClick={async () => {
                            if (await confirmAction(`Mark "${item.title}" COMPLETED and broadcast completion notification?`)) {
                              lifecycleMut.mutate({
                                id: item.id,
                                lifecycleStatus: "maintenance_completed",
                                sendCompletionNotification: true,
                              });
                            }
                          }}
                        >
                          Complete &amp; Notify
                        </Button>
                      )}
                      {currentStage !== "cancelled" && currentStage !== "maintenance_completed" && (
                        <Button
                          size="xs"
                          variant="destructive"
                          disabled={lifecycleMut.isPending}
                          onClick={async () => {
                            if (await confirmAction(`Cancel maintenance advisory "${item.title}"?`)) {
                              lifecycleMut.mutate({ id: item.id, lifecycleStatus: "cancelled" });
                            }
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Lifecycle Stage Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/60">
                    {STAGES.map((st) => (
                      <span
                        key={st.key}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          currentStage === st.key
                            ? "bg-primary text-white"
                            : "bg-muted/60 text-muted-foreground"
                        }`}
                      >
                        {st.label}
                      </span>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. WISHES & AUTOMATED GREETINGS PANEL (TENANT OPT-IN ISOLATION)
// ═══════════════════════════════════════════════════════════════════════════

export function WishesGreetingsPanel({
  settings,
  onLaunchFestivalBroadcast,
}: {
  settings: TenantWishesItem[];
  onLaunchFestivalBroadcast: () => void;
}) {
  const qc = useQueryClient();

  const saveMut = useMutation({
    mutationFn: async (item: TenantWishesItem) => {
      return api.put("/super/notifications/wishes/settings", {
        tenantId: item.tenantId,
        enabled: item.enabled,
        birthdayEnabled: item.birthdayEnabled,
        workAnniversaryEnabled: item.workAnniversaryEnabled,
        festivalEnabled: item.festivalEnabled,
        companyAnniversaryEnabled: item.companyAnniversaryEnabled,
        audienceScope: item.audienceScope,
        sendTimeUtc: item.sendTimeUtc,
        channelsJson: item.channelsJson,
      });
    },
    onSuccess: () => {
      toast.success("Tenant wishes configuration saved");
      qc.invalidateQueries({ queryKey: ["super-notif-wishes-settings"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save wishes setting");
    },
  });

  const runMut = useMutation({
    mutationFn: async (dryRun: boolean) => {
      const res = await api.post("/super/notifications/wishes/run", { dryRun });
      return (res as any)?.data || res;
    },
    onSuccess: (res, dryRun) => {
      toast.success(
        dryRun
          ? `Dry-run complete: ${res?.tenantsChecked || 0} opt-in tenant(s) checked, ${res?.wishesTriggered || 0} eligible wish(es) found.`
          : `Wishes engine executed: ${res?.wishesTriggered || 0} tenant-scoped wish(es) queued.`
      );
      qc.invalidateQueries({ queryKey: ["super-notif-wishes-settings"] });
      qc.invalidateQueries({ queryKey: ["super-notif-overview"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to execute wishes engine");
    },
  });

  return (
    <div className="space-y-5">
      <Alert variant="ghost-info">
        <i className="ph-duotone ph-lock-key text-lg" />
        <AlertTitle>Strict Tenant Isolation for Personal Wishes</AlertTitle>
        <AlertDescription className="text-xs">
          Personal employee Birthday and Work Anniversary greetings are strictly tenant-scoped and disabled by default until opted-in per tenant below. Global Festival greetings can be broadcast across tenants without ever exposing personal employee dates.
        </AlertDescription>
      </Alert>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">Tenant Wishes &amp; Automated Greetings</h3>
          <p className="text-xs text-muted-foreground">
            Enable or customize daily Birthday, Work Anniversary, and Festival greeting schedules per tenant.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={runMut.isPending} onClick={() => runMut.mutate(true)}>
            <i className="ph ph-magnifying-glass mr-1.5" />
            Dry-Run Today&apos;s Wishes
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={runMut.isPending}
            onClick={async () => {
              if (await confirmAction("Execute the live Wishes engine now and send real birthday/anniversary greetings to opted-in tenants?")) {
                runMut.mutate(false);
              }
            }}
          >
            <i className="ph ph-play mr-1.5" />
            Run Opt-In Engine Now
          </Button>
          <Button size="sm" variant="primary" onClick={onLaunchFestivalBroadcast}>
            <i className="ph-duotone ph-confetti mr-1.5" />
            Broadcast Global Festival Wishes
          </Button>
        </div>
      </div>

      {settings.length === 0 ? (
        <EmptyState
          illustration="appointments"
          title="No tenants found"
          description="Onboarded tenants will appear here for opt-in automated birthday and anniversary greeting configuration."
        />
      ) : (
        <div className="overflow-x-auto border border-border/80 rounded-lg bg-card">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border/80">
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Tenant</th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Opt-In Enabled</th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Birthdays</th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Work Anniv.</th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Audience Scope</th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Last Run</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {settings.map((s) => (
                <tr key={s.tenantId} className="hover:bg-muted/40 transition-colors">
                  <td className="p-3">
                    <div className="font-semibold text-foreground">{s.tenantName}</div>
                    <div className="text-[11px] text-muted-foreground">{s.tenantSlug}</div>
                  </td>
                  <td className="p-3">
                    <Switch
                      checked={s.enabled}
                      onCheckedChange={(v) => saveMut.mutate({ ...s, enabled: v })}
                    />
                  </td>
                  <td className="p-3">
                    <Switch
                      checked={s.birthdayEnabled}
                      disabled={!s.enabled}
                      onCheckedChange={(v) => saveMut.mutate({ ...s, birthdayEnabled: v })}
                    />
                  </td>
                  <td className="p-3">
                    <Switch
                      checked={s.workAnniversaryEnabled}
                      disabled={!s.enabled}
                      onCheckedChange={(v) => saveMut.mutate({ ...s, workAnniversaryEnabled: v })}
                    />
                  </td>
                  <td className="p-3">
                    <select
                      disabled={!s.enabled}
                      value={s.audienceScope}
                      onChange={(e) => saveMut.mutate({ ...s, audienceScope: e.target.value as any })}
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="recipient_only">Recipient Only</option>
                      <option value="department">Same Department</option>
                      <option value="tenant_all">All Tenant Members</option>
                    </select>
                  </td>
                  <td className="p-3 text-muted-foreground">{s.lastRunDate || "Never"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 3. NOTIFICATION TEMPLATES CRUD PANEL
// ═══════════════════════════════════════════════════════════════════════════

export function NotificationTemplatesPanel({
  templates,
  onUseTemplate,
}: {
  templates: NotificationTemplateItem[];
  onUseTemplate: (tpl: NotificationTemplateItem) => void;
}) {
  const qc = useQueryClient();
  const [creating, setCreating] = React.useState(false);
  const [name, setName] = React.useState("");
  const [category, setCategory] = React.useState("general_announcement");
  const [title, setTitle] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [priority, setPriority] = React.useState<"low" | "normal" | "high" | "critical">("normal");
  const [language, setLanguage] = React.useState("en");

  const createMut = useMutation({
    mutationFn: async () => {
      return api.post("/super/notifications/templates", {
        name,
        category,
        title,
        message,
        defaultPriority: priority,
        language,
        status: "active",
      });
    },
    onSuccess: () => {
      toast.success("Notification template saved");
      setCreating(false);
      setName("");
      setTitle("");
      setMessage("");
      qc.invalidateQueries({ queryKey: ["super-notif-templates"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to create template");
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/super/notifications/templates/${id}`),
    onSuccess: () => {
      toast.success("Template deleted");
      qc.invalidateQueries({ queryKey: ["super-notif-templates"] });
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-foreground">Safe Reusable Notification Templates</h3>
          <p className="text-xs text-muted-foreground">
            Supports strictly whitelisted placeholders (`{"{{employee_name}}"}`, `{"{{tenant_name}}"}`, `{"{{event_date}}"}`, `{"{{maintenance_start}}"}`, `{"{{maintenance_end}}"}`) with XSS sanitization.
          </p>
        </div>
        <Button size="sm" variant="primary" onClick={() => setCreating((v) => !v)}>
          <i className="ph ph-plus mr-1.5" />
          {creating ? "Close Form" : "New Template"}
        </Button>
      </div>

      {creating && (
        <Card className="border border-primary/30 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Create Global Template</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Template Name *</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Quarterly Release Notes" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Category</Label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-10 rounded-lg border border-input bg-background px-2.5 text-xs"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Priority</Label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as any)}
                    className="w-full h-10 rounded-lg border border-input bg-background px-2.5 text-xs"
                  >
                    {PRIORITY_OPTIONS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Language</Label>
                  <Input value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="en" />
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Default Title *</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Use {{tenant_name}} or {{event_date}}" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Default Message *</Label>
              <Textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
              <div className="flex flex-wrap gap-1 pt-1">
                {TEMPLATE_PLACEHOLDERS.map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => setMessage((m) => `${m}${m ? " " : ""}${ph}`)}
                    className="rounded border border-border/80 bg-muted/40 px-1.5 py-0.5 text-[10px] font-mono hover:text-primary"
                  >
                    {ph}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setCreating(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={!name.trim() || !title.trim() || !message.trim() || createMut.isPending}
                onClick={() => createMut.mutate()}
              >
                Save Template
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {templates.map((tpl) => (
          <Card key={tpl.id} className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm text-foreground flex items-center gap-2">
                    {tpl.name}
                    {tpl.isSystem && <Badge variant="soft" className="text-[10px]">System</Badge>}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <Badge variant="secondary" className="text-[10px]">
                      {tpl.category.replace(/_/g, " ")}
                    </Badge>
                    <Badge variant={priorityBadgeVariant(tpl.defaultPriority)} className="text-[10px]">
                      {tpl.defaultPriority}
                    </Badge>
                    <Badge variant="info" className="text-[10px] uppercase">
                      {tpl.language}
                    </Badge>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <Button size="xs" variant="primary" onClick={() => onUseTemplate(tpl)}>
                    Use in Wizard
                  </Button>
                  {!tpl.isSystem && (
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={async () => {
                        if (await confirmAction(`Delete notification template "${tpl.name}"?`)) {
                          deleteMut.mutate(tpl.id);
                        }
                      }}
                    >
                      <i className="ph ph-trash text-rose-600" />
                    </Button>
                  )}
                </div>
              </div>
              <div className="text-xs font-medium text-foreground">{tpl.title}</div>
              <p className="text-xs text-muted-foreground line-clamp-3">{tpl.message}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 4. NOTIFICATION SETTINGS & CHANNEL HEALTH DIAGNOSTICS PANEL
// ═══════════════════════════════════════════════════════════════════════════

export function NotificationSettingsPanel({ channelHealth }: { channelHealth?: ChannelHealth }) {
  const rows = [
    {
      name: "In-App Notification Center",
      status: channelHealth?.inApp?.status || "operational",
      configured: true,
      detail: channelHealth?.inApp?.detail || "PostgreSQL inbox + realtime delivery",
    },
    {
      name: "In-App Popup Announcement Queue",
      status: channelHealth?.inAppPopup?.status || "operational",
      configured: true,
      detail: channelHealth?.inAppPopup?.detail || "Server-backed frequency & acknowledgement tracking",
    },
    {
      name: "Mobile Push (FCM HTTP v1 + Expo)",
      status: channelHealth?.mobilePush?.status || "partial",
      configured: Boolean(channelHealth?.mobilePush?.configured),
      detail: channelHealth?.mobilePush?.detail || "Checking provider credentials...",
    },
    {
      name: "Web Push (Service Worker VAPID)",
      status: channelHealth?.webPush?.status || "unconfigured",
      configured: Boolean(channelHealth?.webPush?.configured),
      detail: channelHealth?.webPush?.detail || "Checking VAPID keys...",
    },
    {
      name: "Email Outbox (SMTP)",
      status: channelHealth?.email?.status || "unconfigured",
      configured: Boolean(channelHealth?.email?.configured),
      detail: channelHealth?.email?.detail || "Checking SMTP configuration...",
    },
    {
      name: "Realtime Transport (Socket.IO / Pusher)",
      status: channelHealth?.realtime?.status || "polling_fallback",
      configured: Boolean(channelHealth?.realtime?.socketIo || channelHealth?.realtime?.pusher),
      detail: `Socket.IO: ${channelHealth?.realtime?.socketIo ? "Active" : "Offline"} · Pusher: ${
        channelHealth?.realtime?.pusher ? "Enabled" : "Disabled"
      }`,
    },
  ];

  return (
    <div className="space-y-5">
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Live Delivery Channel Diagnostics</CardTitle>
          <CardDescription className="text-xs">
            Verified directly from backend runtime environment and provider services. Unconfigured channels are automatically guarded in the Create Notification wizard.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {rows.map((r) => (
            <div
              key={r.name}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 p-3.5"
            >
              <div>
                <div className="text-sm font-semibold text-foreground">{r.name}</div>
                <div className="text-xs text-muted-foreground">{r.detail}</div>
              </div>
              <Badge variant={r.configured ? "success" : "warning"}>{r.status}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      {channelHealth?.mobilePush?.iosRichImageNote && (
        <Alert variant="ghost-info">
          <i className="ph-duotone ph-device-mobile text-lg" />
          <AlertTitle>Mobile Rich Image Push Behavior (Android &amp; iOS)</AlertTitle>
          <AlertDescription className="text-xs">
            {channelHealth.mobilePush.iosRichImageNote}
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
