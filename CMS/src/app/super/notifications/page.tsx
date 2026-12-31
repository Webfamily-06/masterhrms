"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/system-states";
import { toast } from "sonner";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";
import {
  ChannelHealth,
  GlobalNotificationItem,
  NotificationTemplateItem,
  TenantWishesItem,
  formatCategoryLabel,
  priorityBadgeVariant,
  resolvePreviewImageUrl,
  statusBadgeVariant,
} from "@/components/super-notifications/types";
import { CreateNotificationWizard } from "@/components/super-notifications/CreateNotificationWizard";
import { DeliveryReportsPanel } from "@/components/super-notifications/DeliveryReportsPanel";
import {
  MaintenanceAnnouncementsPanel,
  NotificationSettingsPanel,
  NotificationTemplatesPanel,
  WishesGreetingsPanel,
} from "@/components/super-notifications/MaintenanceWishesTemplates";

type SectionKey =
  | "overview"
  | "create"
  | "all"
  | "scheduled"
  | "maintenance"
  | "popups"
  | "wishes"
  | "reports"
  | "templates"
  | "settings";

const SECTIONS: Array<{ key: SectionKey; label: string; icon: string }> = [
  { key: "overview", label: "Overview", icon: "ph-duotone ph-squares-four" },
  { key: "create", label: "Create Notification", icon: "ph-duotone ph-plus-circle" },
  { key: "all", label: "All Notifications", icon: "ph-duotone ph-list-bullets" },
  { key: "scheduled", label: "Scheduled", icon: "ph-duotone ph-clock-countdown" },
  { key: "maintenance", label: "Maintenance", icon: "ph-duotone ph-wrench" },
  { key: "popups", label: "Popups", icon: "ph-duotone ph-browsers" },
  { key: "wishes", label: "Wishes & Greetings", icon: "ph-duotone ph-confetti" },
  { key: "reports", label: "Delivery Reports", icon: "ph-duotone ph-chart-bar" },
  { key: "templates", label: "Templates", icon: "ph-duotone ph-file-text" },
  { key: "settings", label: "Settings", icon: "ph-duotone ph-gear-six" },
];

export default function SuperNotificationsPage() {
  const qc = useQueryClient();
  const [section, setSection] = React.useState<SectionKey>("overview");
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [listPage, setListPage] = React.useState(1);
  const listLimit = 25;
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [reportNotificationId, setReportNotificationId] = React.useState<string | undefined>(undefined);
  const [wizardTemplate, setWizardTemplate] = React.useState<NotificationTemplateItem | null>(null);
  const [wizardInitialCategory, setWizardInitialCategory] = React.useState<string | undefined>(undefined);

  // 1. Overview KPIs + Channel Health
  const overviewQuery = useQuery({
    queryKey: ["super-notif-overview"],
    queryFn: async () => {
      const res = await api.get("/super/notifications/overview");
      return (res as any)?.data || res || {};
    },
    refetchInterval: 30_000,
  });

  // 2. Notification Lists (adapts to active section)
  const listQuery = useQuery({
    queryKey: ["super-notif-list", section, search, statusFilter, categoryFilter, listPage],
    enabled: ["all", "scheduled", "maintenance", "popups"].includes(section),
    queryFn: async () => {
      const res = await api.get("/super/notifications", {
        params: {
          search: search || undefined,
          status:
            section === "scheduled"
              ? "scheduled"
              : statusFilter !== "all"
              ? statusFilter
              : undefined,
          category: categoryFilter !== "all" ? categoryFilter : undefined,
          maintenanceOnly: section === "maintenance" ? "true" : undefined,
          popupOnly: section === "popups" ? "true" : undefined,
          page: listPage,
          limit: listLimit,
        },
      });
      return (res as any)?.data || res || { items: [], total: 0 };
    },
  });

  // 3. Templates
  const templatesQuery = useQuery({
    queryKey: ["super-notif-templates"],
    queryFn: async () => {
      const res = await api.get("/super/notifications/templates");
      return ((res as any)?.data?.templates || (res as any)?.templates || []) as NotificationTemplateItem[];
    },
    staleTime: 60_000,
  });

  // 4. Wishes settings
  const wishesQuery = useQuery({
    queryKey: ["super-notif-wishes-settings"],
    enabled: section === "wishes",
    queryFn: async () => {
      const res = await api.get("/super/notifications/wishes/settings");
      return ((res as any)?.data?.settings || (res as any)?.settings || []) as TenantWishesItem[];
    },
  });

  // 5. Tenants catalog for Delivery Reports filter
  const catalogQuery = useQuery({
    queryKey: ["super-notif-targeting-catalog"],
    queryFn: async () => {
      const res = await api.get("/super/notifications/targeting-catalog");
      return (res as any)?.data || res || { tenants: [] };
    },
    staleTime: 120_000,
  });

  // Lifecycle action mutations
  const publishMut = useMutation({
    mutationFn: async (id: string) => api.post(`/super/notifications/${id}/publish`),
    onSuccess: () => {
      toast.success("Notification accepted and queued for asynchronous delivery.");
      qc.invalidateQueries({ queryKey: ["super-notif-overview"] });
      qc.invalidateQueries({ queryKey: ["super-notif-list"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Publish failed"),
  });

  const cancelMut = useMutation({
    mutationFn: async (id: string) => api.post(`/super/notifications/${id}/cancel`),
    onSuccess: () => {
      toast.success("Notification cancelled");
      qc.invalidateQueries({ queryKey: ["super-notif-overview"] });
      qc.invalidateQueries({ queryKey: ["super-notif-list"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Cancel failed"),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/super/notifications/${id}`),
    onSuccess: () => {
      toast.success("Notification deleted");
      qc.invalidateQueries({ queryKey: ["super-notif-overview"] });
      qc.invalidateQueries({ queryKey: ["super-notif-list"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Delete failed"),
  });

  const kpis = overviewQuery.data?.kpis || {};
  const channelHealth = overviewQuery.data?.channelHealth as ChannelHealth | undefined;
  const recentCampaigns = (overviewQuery.data?.recentCampaigns || []) as GlobalNotificationItem[];
  const listItems = (listQuery.data?.items || []) as GlobalNotificationItem[];
  const templates = templatesQuery.data || [];
  const wishesSettings = wishesQuery.data || [];
  const tenants = catalogQuery.data?.tenants || [];

  const KPI_CARDS = [
    { label: "Total Notifications", value: kpis.totalNotifications ?? 0, icon: "ph-duotone ph-bell-ringing", accent: "text-primary bg-primary/10" },
    { label: "Published", value: kpis.publishedNotifications ?? 0, icon: "ph-duotone ph-paper-plane-tilt", accent: "text-emerald-600 bg-emerald-500/10" },
    { label: "Scheduled", value: kpis.scheduledNotifications ?? 0, icon: "ph-duotone ph-clock-countdown", accent: "text-amber-600 bg-amber-500/10" },
    { label: "Drafts", value: kpis.draftNotifications ?? 0, icon: "ph-duotone ph-note-pencil", accent: "text-slate-600 bg-slate-500/10" },
    { label: "Target Tenants", value: kpis.totalTargetTenants ?? 0, icon: "ph-duotone ph-buildings", accent: "text-sky-600 bg-sky-500/10" },
    { label: "Target Users", value: kpis.totalTargetUsers ?? 0, icon: "ph-duotone ph-users-three", accent: "text-indigo-600 bg-indigo-500/10" },
    { label: "Successfully Delivered", value: kpis.successfullyDelivered ?? 0, icon: "ph-duotone ph-check-circle", accent: "text-emerald-600 bg-emerald-500/10" },
    { label: "Failed Deliveries", value: kpis.failedDeliveries ?? 0, icon: "ph-duotone ph-warning-octagon", accent: "text-rose-600 bg-rose-500/10" },
    { label: "Pending Deliveries", value: kpis.pendingDeliveries ?? 0, icon: "ph-duotone ph-hourglass-medium", accent: "text-amber-600 bg-amber-500/10" },
    { label: "Read Notifications", value: kpis.readNotifications ?? 0, icon: "ph-duotone ph-envelope-open", accent: "text-sky-600 bg-sky-500/10" },
    { label: "Unread Notifications", value: kpis.unreadNotifications ?? 0, icon: "ph-duotone ph-envelope", accent: "text-violet-600 bg-violet-500/10" },
    { label: "Push Success Rate", value: `${kpis.pushDeliverySuccessRate ?? 0}%`, icon: "ph-duotone ph-device-mobile", accent: "text-primary bg-primary/10" },
  ];

  const openWizard = (opts?: { category?: string; template?: NotificationTemplateItem | null }) => {
    setWizardTemplate(opts?.template ?? null);
    setWizardInitialCategory(opts?.category);
    setSection("create");
  };

  const renderCampaignTable = (items: GlobalNotificationItem[], emptyTitle: string, emptyDesc: string) => {
    if (items.length === 0) {
      return (
        <EmptyState
          illustration="alerts"
          title={emptyTitle}
          description={emptyDesc}
          actionLabel="Create Notification"
          onAction={() => openWizard()}
        />
      );
    }

    return (
      <div className="overflow-x-auto border border-border/80 rounded-lg bg-card">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border/80">
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Notification</th>
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Audience</th>
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Status</th>
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Delivery / Read / Ack</th>
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Schedule / Expiry</th>
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {items.map((item) => {
              const img = resolvePreviewImageUrl(item.imageUrl);
              return (
                <tr key={item.id} className="hover:bg-muted/40 transition-colors">
                  <td className="p-3 max-w-xs">
                    <div className="flex items-start gap-2.5">
                      {img && (
                        <img
                          src={img}
                          alt=""
                          className="h-10 w-14 rounded-md object-cover border border-border/60 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground line-clamp-1">{item.title}</div>
                        <div className="text-[11px] text-muted-foreground line-clamp-1">
                          {item.shortDescription || item.message}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          <Badge variant={priorityBadgeVariant(item.priority)} className="text-[10px]">
                            {item.priority}
                          </Badge>
                          <Badge variant="soft" className="text-[10px]">
                            {formatCategoryLabel(item.category, item.customCategory)}
                          </Badge>
                          {item.displayConfigJson?.showAsPopup && (
                            <Badge variant="purple" className="text-[10px]">Popup</Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="font-medium text-foreground capitalize">
                      {item.audienceType.replace(/_/g, " ")}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {item.targetTenantCount} tenants · {item.targetUserCount} users
                    </div>
                  </td>
                  <td className="p-3">
                    <Badge variant={statusBadgeVariant(item.status)} className="text-[10px]">
                      {item.status}
                    </Badge>
                  </td>
                  <td className="p-3 text-[11px]">
                    <div className="text-emerald-600 font-medium">Delivered: {item.deliveredCount}</div>
                    <div className="text-muted-foreground">
                      Read: {item.readCount} · Ack: {item.acknowledgedCount}
                      {item.failedCount > 0 && (
                        <span className="text-rose-600 font-semibold ml-1">· Failed: {item.failedCount}</span>
                      )}
                    </div>
                  </td>
                  <td className="p-3 text-[11px] text-muted-foreground">
                    <div>
                      {item.scheduledAt
                        ? `Sched: ${new Date(item.scheduledAt).toLocaleString()}`
                        : item.publishedAt
                        ? `Sent: ${new Date(item.publishedAt).toLocaleString()}`
                        : `Created: ${new Date(item.createdAt).toLocaleDateString()}`}
                    </div>
                    {item.expiresAt && <div>Exp: {new Date(item.expiresAt).toLocaleString()}</div>}
                  </td>
                  <td className="p-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {(item.status === "draft" || item.status === "scheduled") && (
                        <Button
                          size="xs"
                          variant="primary"
                          disabled={publishMut.isPending}
                          onClick={async () => {
                            if (await confirmAction(`Publish "${item.title}" to ${item.targetTenantCount} tenant(s) and ${item.targetUserCount} user(s) now?`)) {
                              publishMut.mutate(item.id);
                            }
                          }}
                        >
                          Publish
                        </Button>
                      )}
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          setReportNotificationId(item.id);
                          setSection("reports");
                        }}
                      >
                        Report
                      </Button>
                      {item.status !== "cancelled" && item.status !== "expired" && item.status !== "completed" && (
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={cancelMut.isPending}
                          onClick={async () => {
                            if (await confirmAction(`Cancel notification "${item.title}"?`)) {
                              cancelMut.mutate(item.id);
                            }
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                      {(item.status === "draft" || item.status === "cancelled" || item.status === "expired") && (
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={deleteMut.isPending}
                          onClick={async () => {
                            if (await confirmAction(`Permanently delete notification "${item.title}"?`)) {
                              deleteMut.mutate(item.id);
                            }
                          }}
                        >
                          <i className="ph ph-trash text-rose-600" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {(Number(listQuery.data?.total || 0) > listLimit || listPage > 1) && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border/70 text-xs text-muted-foreground">
            <span>
              Page {listPage} of {Math.max(1, Math.ceil(Number(listQuery.data?.total || items.length) / listLimit))} ({Number(listQuery.data?.total || items.length)} total)
            </span>
            <div className="flex items-center gap-2">
              <Button size="xs" variant="outline" disabled={listPage <= 1} onClick={() => setListPage((p) => Math.max(1, p - 1))}>Previous</Button>
              <Button size="xs" variant="outline" disabled={listPage * listLimit >= Number(listQuery.data?.total || 0)} onClick={() => setListPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {(overviewQuery.isError || listQuery.isError) && (
        <Alert variant="ghost-danger" className="flex items-center justify-between gap-4">
          <span className="text-xs">
            Failed to load notification data: {((listQuery.error || overviewQuery.error) as any)?.message || "Request failed."}
          </span>
          <Button size="sm" variant="outline" onClick={() => { overviewQuery.refetch(); listQuery.refetch(); }} className="min-h-11 shrink-0">
            Retry
          </Button>
        </Alert>
      )}

      <PageHeader
        title="Global Notification & Communication Center"
        description="Orchestrate tenant-safe announcements, mobile push notifications, in-app popups, maintenance lifecycles, automated wishes, and delivery telemetry."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setSection("reports")}>
              <i className="ph-duotone ph-chart-bar mr-1.5" />
              Delivery Reports
            </Button>
            <Button variant="primary" size="sm" onClick={() => openWizard()}>
              <i className="ph-duotone ph-plus-circle mr-1.5" />
              Create Notification
            </Button>
          </div>
        }
      />

      {/* 10-Section Horizontal Navigation Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-border/80">
        {SECTIONS.map((tab) => {
          const active = section === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSection(tab.key)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                active
                  ? "bg-primary text-white shadow-xs"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              }`}
            >
              <i className={`${tab.icon} text-sm`} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: OVERVIEW (12 KPI WIDGETS + HEALTH + RECENT CAMPAIGNS) */}
      {section === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
            {KPI_CARDS.map((card) => (
              <Card key={card.label} className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-muted-foreground line-clamp-1">
                      {card.label}
                    </span>
                    <span className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${card.accent}`}>
                      <i className={`${card.icon} text-sm`} />
                    </span>
                  </div>
                  <div className="text-xl font-bold text-foreground mt-2">
                    {overviewQuery.isLoading ? "—" : card.value}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Live Channel Health Strip */}
          {channelHealth && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-foreground mr-1">Channel Health:</span>
                  <Badge variant="success">In-App: Ready</Badge>
                  <Badge variant={channelHealth.mobilePush.configured ? "success" : "warning"}>
                    Mobile Push: {channelHealth.mobilePush.fcmConfigured ? "FCM v1 + Expo" : "Expo Only"}
                  </Badge>
                  <Badge variant={channelHealth.webPush.configured ? "success" : "secondary"}>
                    Web Push: {channelHealth.webPush.configured ? "VAPID Ready" : "Unconfigured"}
                  </Badge>
                  <Badge variant={channelHealth.email.configured ? "success" : "secondary"}>
                    Email: {channelHealth.email.configured ? "SMTP Ready" : "Disabled"}
                  </Badge>
                  <Badge variant={channelHealth.realtime.socketIo ? "success" : "info"}>
                    Realtime: {channelHealth.realtime.socketIo ? "Socket.IO Live" : "Pusher / Polling"}
                  </Badge>
                </div>
                <Button size="xs" variant="outline" onClick={() => setSection("settings")}>
                  Inspect Diagnostics
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Recent Campaigns */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-semibold">Recent Global Notifications</CardTitle>
                  <CardDescription className="text-xs">
                    Latest platform-wide broadcasts, popups, maintenance notices, and wishes campaigns.
                  </CardDescription>
                </div>
                <Button size="xs" variant="outline" onClick={() => setSection("all")}>
                  View All
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {renderCampaignTable(
                recentCampaigns,
                "No global notifications created yet",
                "Use the 5-step Create Notification wizard to broadcast announcements, popups, maintenance windows, or festival wishes."
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* SECTION 2: CREATE NOTIFICATION 5-STEP WIZARD */}
      {section === "create" && (
        <CreateNotificationWizard
          key={`${wizardTemplate?.id || "blank"}-${wizardInitialCategory || "default"}`}
          channelHealth={channelHealth}
          templates={templates}
          initialTemplate={wizardTemplate}
          initialCategory={wizardInitialCategory}
          onSuccess={() => {
            setWizardTemplate(null);
            setWizardInitialCategory(undefined);
            qc.invalidateQueries({ queryKey: ["super-notif-overview"] });
            qc.invalidateQueries({ queryKey: ["super-notif-list"] });
            setSection("all");
          }}
          onCancel={() => setSection("overview")}
        />
      )}

      {/* SECTION 3: ALL NOTIFICATIONS */}
      {section === "all" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title or message..."
              className="max-w-xs h-9 text-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="published">Published</option>
              <option value="queued">Queued</option>
              <option value="scheduled">Scheduled</option>
              <option value="draft">Draft</option>
              <option value="completed">Completed</option>
              <option value="expired">Expired</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Categories</option>
              <option value="general_announcement">General Announcement</option>
              <option value="important_announcement">Important</option>
              <option value="maintenance">Maintenance</option>
              <option value="emergency">Emergency</option>
              <option value="hr_announcement">HR Announcement</option>
              <option value="employee_announcement">Employee Announcement</option>
              <option value="birthday_wishes">Birthday Wishes</option>
              <option value="work_anniversary">Work Anniversary</option>
              <option value="festival_wishes">Festival Wishes</option>
              <option value="product_updates">Product Updates</option>
              <option value="policy_updates">Policy Updates</option>
              <option value="security_alerts">Security Alerts</option>
            </select>
          </div>
          {renderCampaignTable(
            listItems,
            "No notifications found",
            "Adjust your search filters or create a new global notification."
          )}
        </div>
      )}

      {/* SECTION 4: SCHEDULED NOTIFICATIONS */}
      {section === "scheduled" &&
        renderCampaignTable(
          listItems,
          "No scheduled notifications",
          "Schedule upcoming maintenance alerts, policy reminders, or festival greetings in UTC."
        )}

      {/* SECTION 5: MAINTENANCE ANNOUNCEMENTS */}
      {section === "maintenance" && (
        <MaintenanceAnnouncementsPanel
          items={listItems}
          onCreateMaintenance={() => openWizard({ category: "maintenance" })}
        />
      )}

      {/* SECTION 6: POPUP ANNOUNCEMENTS */}
      {section === "popups" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-foreground">In-App Popup Announcements</h3>
              <p className="text-xs text-muted-foreground">
                Popups are queued sequentially by priority with server-side dismissal and acknowledgement enforcement.
              </p>
            </div>
            <Button size="sm" variant="primary" onClick={() => openWizard({ category: "important_announcement" })}>
              <i className="ph-duotone ph-browsers mr-1.5" />
              Create Popup Announcement
            </Button>
          </div>
          {renderCampaignTable(
            listItems,
            "No popup announcements configured",
            "Enable In-App Popup in Step 3 or Step 4 of the wizard to launch a rich modal announcement."
          )}
        </div>
      )}

      {/* SECTION 7: WISHES & GREETINGS */}
      {section === "wishes" && (
        <WishesGreetingsPanel
          settings={wishesSettings}
          onLaunchFestivalBroadcast={() => openWizard({ category: "festival_wishes" })}
        />
      )}

      {/* SECTION 8: DELIVERY REPORTS */}
      {section === "reports" && (
        <DeliveryReportsPanel
          initialNotificationId={reportNotificationId}
          tenants={tenants}
        />
      )}

      {/* SECTION 9: NOTIFICATION TEMPLATES */}
      {section === "templates" && (
        <NotificationTemplatesPanel
          templates={templates}
          onUseTemplate={(tpl) => openWizard({ template: tpl })}
        />
      )}

      {/* SECTION 10: SETTINGS */}
      {section === "settings" && <NotificationSettingsPanel channelHealth={channelHealth} />}
    </div>
  );
}
