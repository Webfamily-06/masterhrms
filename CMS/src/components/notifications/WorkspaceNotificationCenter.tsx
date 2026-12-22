"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/system-states";
import {
  KpiGridSkeleton,
  LiveDataTransition,
  Skeleton,
  TableSkeleton,
} from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  MonthYearFilterBar,
  TablePaginationBar,
  extractAvailableYears,
  groupItemsByMonthYear,
} from "@/components/ui/month-year-pagination";

interface InboxItem {
  id: string;
  title: string;
  body: string;
  module: string;
  channel: string;
  linkTo?: string | null;
  readAt?: string | null;
  metadataJson?: any;
  createdAt: string;
}

const FILTER_TABS = [
  { key: "all", label: "All" },
  { key: "approvals", label: "Approvals" },
  { key: "payroll", label: "Payroll" },
  { key: "announcements", label: "Announcements" },
  { key: "maintenance", label: "Maintenance" },
  { key: "hr", label: "HR" },
  { key: "wishes", label: "Wishes" },
  { key: "emergency", label: "Emergency" },
];

const SERVER_SUPPORTED_FILTERS = new Set([
  "all",
  "unread",
  "announcements",
  "maintenance",
  "hr",
  "wishes",
  "emergency",
]);

function resolveMediaUrl(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) return trimmed;
  if (trimmed.startsWith("/uploads/")) return `/api${trimmed}`;
  return trimmed;
}

function getIconForModule(mod: string) {
  const m = String(mod || "").toUpperCase();
  if (m === "MAINTENANCE") return "ph-duotone ph-wrench text-amber-600";
  if (m === "WISHES") return "ph-duotone ph-confetti text-violet-600";
  if (m === "SECURITY" || m === "EMERGENCY") return "ph-duotone ph-shield-warning text-rose-600";
  if (m === "HR_ANNOUNCEMENT" || m === "POLICY") return "ph-duotone ph-users-three text-sky-600";
  if (m === "PAYROLL" || m === "BILLING") return "ph-duotone ph-credit-card text-emerald-600";
  if (m.includes("APPROV")) return "ph-duotone ph-check-circle text-primary";
  return "ph-duotone ph-bell-ringing text-primary";
}

function matchesClientFilter(item: InboxItem, filter: string, unreadOnly: boolean): boolean {
  if (unreadOnly && item.readAt) return false;
  if (filter === "all" || SERVER_SUPPORTED_FILTERS.has(filter)) return true;

  const text = `${item.title || ""} ${item.body || ""} ${item.module || ""} ${item.linkTo || ""} ${item.metadataJson?.category || ""}`.toLowerCase();
  if (filter === "approvals") {
    return (
      text.includes("approv") ||
      text.includes("sign-off") ||
      text.includes("pending review") ||
      text.includes("regularization") ||
      String(item.module || "").toUpperCase() === "LEAVE"
    );
  }
  if (filter === "payroll") {
    return (
      String(item.module || "").toUpperCase() === "PAYROLL" ||
      String(item.module || "").toUpperCase() === "BILLING" ||
      text.includes("payroll") ||
      text.includes("payslip") ||
      text.includes("pay run") ||
      text.includes("disbursement") ||
      text.includes("salary") ||
      text.includes("tds") ||
      text.includes("epf")
    );
  }
  return true;
}

function mapUrlForEmployeePortal(rawUrl?: string | null, item?: InboxItem): string {
  const url = String(rawUrl || "").trim();
  if (url && url.startsWith("/me/")) return url;
  if (url && /^https?:\/\//i.test(url)) return url;

  const text = `${url} ${item?.title || ""} ${item?.body || ""} ${item?.module || ""}`.toLowerCase();
  if (text.includes("helpdesk") || text.includes("ticket")) return "/me/helpdesk";
  if (text.includes("asset")) return text.includes("request") ? "/me/assets/requests" : "/me/assets";
  if (text.includes("exit") || text.includes("offboard") || text.includes("clearance")) return "/me/lifecycle/exit";
  if (text.includes("warning") || text.includes("disciplinary")) return "/me/lifecycle/warnings";
  if (text.includes("leave")) return "/me/leave";
  if (text.includes("attendance") || text.includes("regularization")) return "/me/attendance";
  if (text.includes("payroll") || text.includes("payslip") || text.includes("salary") || text.includes("disbursement") || text.includes("payout")) {
    return "/me/payroll/payslips";
  }
  if (text.includes("todo") || text.includes("task")) return "/me/todo";
  if (text.includes("approval")) return "/me/approvals";
  if (url && !url.startsWith("/hr/") && !url.startsWith("/tenant/") && !url.startsWith("/admin/")) {
    return url;
  }
  return "/me/dashboard";
}

function resolveInlineAction(item: InboxItem, isEmployeePortal: boolean): { label: string; href: string } | null {
  const text = `${item.title || ""} ${item.body || ""} ${item.module || ""} ${item.linkTo || ""}`.toLowerCase();
  const explicitUrl = item.metadataJson?.ctaUrl || item.linkTo;

  // M-P1-18: Employee Portal notifications must NEVER render HR-admin "Review & approve" CTAs or /hr/payroll/* fallback URLs
  if (isEmployeePortal) {
    const safeHref = mapUrlForEmployeePortal(explicitUrl, item);
    if (text.includes("helpdesk") || text.includes("ticket")) {
      return { label: "View Ticket", href: safeHref };
    }
    if (text.includes("asset")) {
      return { label: "View Details", href: safeHref };
    }
    if (text.includes("exit") || text.includes("clearance") || text.includes("warning")) {
      return { label: "View Details", href: safeHref };
    }
    if (text.includes("payroll") || text.includes("payslip") || text.includes("salary") || text.includes("disbursement")) {
      return { label: "View Details", href: safeHref };
    }
    if (explicitUrl || text.includes("approv") || text.includes("leave") || text.includes("attendance")) {
      return { label: "View Details", href: safeHref };
    }
    return null;
  }

  if (text.includes("disbursement") || text.includes("transfer") || text.includes("payout")) {
    return { label: "Inspect transfer", href: explicitUrl || "/hr/payroll?tab=disbursements" };
  }
  if (text.includes("approv") || text.includes("sign-off")) {
    return { label: "Review & approve", href: explicitUrl || "/hr/payroll?tab=approvals" };
  }
  if (text.includes("pay run") || String(item.module || "").toUpperCase() === "PAYROLL") {
    return { label: "Review run", href: explicitUrl || "/hr/payroll" };
  }
  if (explicitUrl) {
    return { label: item.metadataJson?.ctaLabel || "Open", href: explicitUrl };
  }
  return null;
}

export function WorkspaceNotificationCenter({
  title,
  description,
  queryPrefix,
  portalScope,
}: {
  title: string;
  description: string;
  queryPrefix: string;
  portalScope?: "me" | "hr" | "tenant";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);

  const isEmployeePortal =
    portalScope === "me" ||
    Boolean(pathname?.startsWith("/me")) ||
    queryPrefix.startsWith("me-");

  const hasHrAdminRole = React.useMemo(() => {
    const roles = (profile?.roles || []).map((r: string) => String(r).toLowerCase());
    return roles.some((r: string) =>
      ["super_admin", "tenant_admin", "workspace_admin", "admin", "company_admin", "hr_admin", "hr_manager", "payroll_admin"].includes(r)
    );
  }, [profile?.roles]);

  // Hide HR/Payroll admin preference controls from Employee Portal & non-HR employees
  const showHrPayrollPrefs = !isEmployeePortal && hasHrAdminRole;

  const [filter, setFilter] = React.useState("all");
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [yearFilter, setYearFilter] = React.useState("ALL");
  const [monthFilter, setMonthFilter] = React.useState("ALL");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(25);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [dailyEmailSummary, setDailyEmailSummary] = React.useState<boolean>(true);

  const prefsQuery = useQuery({
    queryKey: ["paydesk-notification-preferences"],
    enabled: showHrPayrollPrefs,
    queryFn: async () => {
      try {
        return await paydeskApi.getNotificationPreferences();
      } catch {
        return {};
      }
    },
    staleTime: 60_000,
  });

  React.useEffect(() => {
    const data: any = prefsQuery.data;
    if (!data || typeof data !== "object") return;
    const val =
      data.dailyEmailSummary ??
      data.preferences?.dailyEmailSummary ??
      data.daily_email_summary;
    if (typeof val === "boolean") setDailyEmailSummary(val);
  }, [prefsQuery.data]);

  const updateDailySummaryMut = useMutation({
    mutationFn: async (checked: boolean) =>
      paydeskApi.updateNotificationPreferences({ dailyEmailSummary: checked }),
    onMutate: (checked) => {
      const previous = dailyEmailSummary;
      setDailyEmailSummary(checked);
      return { previous };
    },
    onSuccess: (_res, checked) => {
      toast.success(checked ? "Daily email summary enabled" : "Daily email summary paused");
      qc.invalidateQueries({ queryKey: ["paydesk-notification-preferences"] });
    },
    onError: (_err, _checked, ctx) => {
      if (ctx && typeof ctx.previous === "boolean") setDailyEmailSummary(ctx.previous);
      toast.error("Failed to update daily summary preference");
    },
  });

  const serverFilter = SERVER_SUPPORTED_FILTERS.has(filter)
    ? unreadOnly && filter === "all"
      ? "unread"
      : filter
    : unreadOnly
      ? "unread"
      : "all";

  const inboxQuery = useQuery({
    queryKey: [queryPrefix, serverFilter, search, yearFilter, monthFilter, page, pageSize],
    queryFn: async () => {
      const res = await api.get("/platform/notifications/inbox", {
        params: {
          filter: serverFilter,
          search: search || undefined,
          year: yearFilter !== "ALL" ? yearFilter : undefined,
          month: monthFilter !== "ALL" ? monthFilter : undefined,
          page,
          limit: pageSize,
        },
      });
      return (res as any)?.data || res || { notifications: [], total: 0, unreadCount: 0 };
    },
  });

  const detailQuery = useQuery({
    queryKey: ["platform-notification-detail", selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => {
      const res = await api.get(`/platform/notifications/${selectedId}`);
      return (res as any)?.data || res;
    },
  });

  const markReadMut = useMutation({
    mutationFn: async (id: string) => api.post(`/shared/notifications/${encodeURIComponent(id)}/read`),
    onSuccess: (_data, id) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("hrms:notifications-sync", { detail: { action: "read", id } }));
      }
      qc.invalidateQueries({ queryKey: [queryPrefix] });
      qc.invalidateQueries({ queryKey: ["platform-notification-detail"] });
    },
  });

  const markUnreadMut = useMutation({
    mutationFn: async (id: string) => api.post(`/shared/notifications/${encodeURIComponent(id)}/unread`),
    onSuccess: (_data, id) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("hrms:notifications-sync", { detail: { action: "unread", id } }));
      }
      toast.success("Marked notification as unread");
      qc.invalidateQueries({ queryKey: [queryPrefix] });
      qc.invalidateQueries({ queryKey: ["platform-notification-detail"] });
    },
  });

  const markAllReadMut = useMutation({
    mutationFn: async () => api.post("/shared/notifications/read-all"),
    onSuccess: () => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("hrms:notifications-sync", { detail: { action: "read-all" } }));
      }
      toast.success("All notifications marked as read");
      qc.invalidateQueries({ queryKey: [queryPrefix] });
    },
  });

  const ackMut = useMutation({
    mutationFn: async (id: string) => api.post(`/platform/notifications/${encodeURIComponent(id)}/acknowledge`),
    onSuccess: () => {
      toast.success("Notification acknowledged");
      qc.invalidateQueries({ queryKey: [queryPrefix] });
      qc.invalidateQueries({ queryKey: ["platform-notification-detail"] });
      qc.invalidateQueries({ queryKey: ["platform-active-popups"] });
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/shared/notifications/${encodeURIComponent(id)}`),
    onSuccess: (_data, id) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("hrms:notifications-sync", { detail: { action: "delete", id } }));
      }
      toast.success("Notification removed from your view");
      setSelectedId((cur) => (cur === id ? null : cur));
      qc.invalidateQueries({ queryKey: [queryPrefix] });
    },
  });

  const clearReadMut = useMutation({
    mutationFn: async () => api.delete("/shared/notifications/clear-read"),
    onSuccess: () => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("hrms:notifications-sync", { detail: { action: "clear-read" } }));
      }
      toast.success("Read notifications cleared");
      setSelectedId(null);
      qc.invalidateQueries({ queryKey: [queryPrefix] });
    },
  });

  const clearAllMut = useMutation({
    mutationFn: async () => api.delete("/shared/notifications/clear-all"),
    onSuccess: () => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("hrms:notifications-sync", { detail: { action: "clear-all" } }));
      }
      toast.success("All notifications cleared");
      setSelectedId(null);
      qc.invalidateQueries({ queryKey: [queryPrefix] });
    },
  });

  const rawNotifications = (inboxQuery.data?.notifications || []) as InboxItem[];
  const notifications = React.useMemo(
    () => rawNotifications.filter((item) => matchesClientFilter(item, filter, unreadOnly)),
    [rawNotifications, filter, unreadOnly]
  );

  const availableYears = React.useMemo(() => {
    const curYear = new Date().getFullYear();
    const base = [String(curYear), String(curYear - 1), String(curYear - 2)];
    return extractAvailableYears([...base.map((y) => `${y}-01-01`), ...rawNotifications.map((n) => n.createdAt)]);
  }, [rawNotifications]);

  const groupedNotifications = React.useMemo(
    () => groupItemsByMonthYear(notifications, (item) => item.createdAt),
    [notifications]
  );

  const total = inboxQuery.data?.total || 0;
  const unreadCount = inboxQuery.data?.unreadCount || 0;
  const detail = detailQuery.data;

  const openDetail = (item: InboxItem) => {
    setSelectedId(item.id);
    if (!item.readAt) {
      markReadMut.mutate(item.id);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title={title}
        description={description}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {showHrPayrollPrefs && (
              <label className="inline-flex items-center gap-2 rounded-lg border border-border/80 bg-card px-3 py-1.5 cursor-pointer select-none shadow-2xs">
                <Switch
                  checked={dailyEmailSummary}
                  disabled={updateDailySummaryMut.isPending}
                  onCheckedChange={(checked) => updateDailySummaryMut.mutate(checked)}
                  aria-label="Email me a daily summary"
                />
                <span className="text-xs font-medium text-foreground whitespace-nowrap">
                  Email me a daily summary
                </span>
              </label>
            )}

            {unreadCount > 0 && (
              <Button
                size="sm"
                variant="outline"
                disabled={markAllReadMut.isPending}
                onClick={() => markAllReadMut.mutate()}
              >
                <i className="ph ph-checks mr-1.5" />
                Mark All as Read
              </Button>
            )}
            {total > unreadCount && (
              <Button
                size="sm"
                variant="outline"
                disabled={clearReadMut.isPending}
                onClick={() => clearReadMut.mutate()}
              >
                <i className="ph ph-broom mr-1.5" />
                Clear Read
              </Button>
            )}
            {total > 0 && (
              <Button
                size="sm"
                variant="ghost"
                className="text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
                disabled={clearAllMut.isPending}
                onClick={() => clearAllMut.mutate()}
              >
                <i className="ph ph-trash mr-1.5" />
                Clear All
              </Button>
            )}
          </div>
        }
      />

      <LiveDataTransition
        isLoading={inboxQuery.isLoading}
        skeleton={<KpiGridSkeleton count={3} />}
      >
      <StatsOverviewGrid>
        <StatCard
          title="All Notifications"
          value={total}
          description="Total received"
          icon={<i className="ph-duotone ph-bell text-lg" />}
          variant="primary"
        />
        <StatCard
          title="Unread Alerts"
          value={unreadCount}
          description="Needs attention"
          icon={<i className="ph-duotone ph-warning-circle text-lg" />}
          variant={unreadCount > 0 ? "warning" : "default"}
        />
        <StatCard
          title="Read"
          value={Math.max(total - unreadCount, 0)}
          description="Reviewed items"
          icon={<i className="ph-duotone ph-check-circle text-lg" />}
          variant="success"
        />
      </StatsOverviewGrid>
      </LiveDataTransition>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTER_TABS.map((t) => (
                <Button
                  key={t.key}
                  size="xs"
                  variant={filter === t.key ? "primary" : "outline"}
                  onClick={() => {
                    setFilter(t.key);
                    setPage(1);
                  }}
                >
                  {t.label}
                </Button>
              ))}

              <button
                type="button"
                onClick={() => {
                  setUnreadOnly((v) => !v);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 h-7 rounded-md border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  unreadOnly
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-input bg-background text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                }`}
              >
                <span
                  className={`size-1.5 rounded-full ${
                    unreadOnly ? "bg-primary" : "bg-muted-foreground/50"
                  }`}
                />
                Unread only
                {unreadCount > 0 && <span className="tabular-nums">({unreadCount})</span>}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <MonthYearFilterBar
                yearFilter={yearFilter}
                monthFilter={monthFilter}
                availableYears={availableYears}
                onYearChange={(yr) => {
                  setYearFilter(yr);
                  setPage(1);
                }}
                onMonthChange={(mo) => {
                  setMonthFilter(mo);
                  setPage(1);
                }}
              />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search notifications..."
                className="w-52 h-8 text-xs"
              />
            </div>
          </div>

          <LiveDataTransition
            isLoading={inboxQuery.isLoading}
            contentKey={`${filter}-${unreadOnly}-${yearFilter}-${monthFilter}-${page}-${pageSize}`}
            skeleton={<TableSkeleton rows={5} cols={3} className="border-0 shadow-none" />}
          >
          {groupedNotifications.length === 0 ? (
            <EmptyState
              illustration="bell"
              title="You're all caught up"
              description="No notifications match your current filter."
            />
          ) : (
            <div className="space-y-4">
              {groupedNotifications.map(({ key, label, items }) => (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      {label}
                    </span>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {items.length} {items.length === 1 ? "item" : "items"}
                    </span>
                  </div>

                  <div className="divide-y divide-border/60 border border-border/80 rounded-lg overflow-hidden">
                    {items.map((item) => {
                      const img = resolveMediaUrl(item.metadataJson?.imageUrl);
                      const priority = item.metadataJson?.priority || "normal";
                      const inlineAction = resolveInlineAction(item, isEmployeePortal);
                      return (
                        <div
                          key={item.id}
                          onClick={() => openDetail(item)}
                          className={`flex items-start justify-between gap-3 p-3.5 cursor-pointer transition-colors hover:bg-muted/40 ${
                            priority === "critical"
                              ? "border-l-[3px] border-l-rose-600 bg-rose-500/[0.04]"
                              : !item.readAt
                                ? "bg-primary/[0.03]"
                                : ""
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="h-9 w-9 rounded-lg border border-border/80 bg-background flex items-center justify-center shrink-0">
                              <i className={`${getIconForModule(item.module)} text-lg`} />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`text-sm ${
                                    !item.readAt ? "font-bold text-foreground" : "font-medium text-foreground/90"
                                  }`}
                                >
                                  {item.title}
                                </span>
                                {!item.readAt && <span className="h-2 w-2 rounded-full bg-primary inline-block" />}
                                {priority === "critical" && (
                                  <Badge variant="destructive" className="text-[10px]">
                                    Critical
                                  </Badge>
                                )}
                                {priority === "high" && (
                                  <Badge variant="warning" className="text-[10px]">
                                    High
                                  </Badge>
                                )}
                                <Badge variant="soft" className="text-[10px]">
                                  {item.module.replace(/_/g, " ")}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground line-clamp-2">{item.body}</p>
                              <div className="flex flex-wrap items-center gap-3 pt-0.5">
                                <span className="text-[11px] text-muted-foreground tabular-nums">
                                  {new Date(item.createdAt).toLocaleString()}
                                </span>
                                {inlineAction && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (!item.readAt) markReadMut.mutate(item.id);
                                      if (/^https?:\/\//i.test(inlineAction.href)) {
                                        window.open(inlineAction.href, "_blank", "noopener,noreferrer");
                                      } else {
                                        router.push(inlineAction.href);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md bg-primary/10 border border-primary/20 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 transition-colors cursor-pointer"
                                  >
                                    {inlineAction.label}
                                    <i className="ph ph-arrow-right text-[10px]" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {img && (
                              <img
                                src={img}
                                alt=""
                                className="h-12 w-16 rounded-md object-cover border border-border/60"
                              />
                            )}
                            {item.readAt && (
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  markUnreadMut.mutate(item.id);
                                }}
                                title="Mark as unread"
                                aria-label="Mark as unread"
                              >
                                <i className="ph ph-envelope-simple text-muted-foreground hover:text-primary" />
                              </Button>
                            )}
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteMut.mutate(item.id);
                              }}
                              title="Remove notification"
                              aria-label="Remove notification"
                            >
                              <i className="ph ph-trash text-muted-foreground hover:text-rose-600" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
          </LiveDataTransition>

          <TablePaginationBar
            page={page}
            pageSize={pageSize}
            totalItems={total}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            pageSizeOptions={[10, 25, 50]}
            itemLabel="notifications"
          />
        </CardContent>
      </Card>

      {/* Full Notification Detail Modal */}
      <Dialog open={Boolean(selectedId)} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="sm:max-w-lg rounded-2xl">
          <LiveDataTransition
            isLoading={detailQuery.isLoading && !detail}
            skeleton={
              <div className="space-y-3 py-4">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-3.5 w-1/2" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
            }
          >
          {detail && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 mb-1">
                  <Badge variant="soft" className="text-[10px] uppercase">
                    {String(detail.category || "announcement").replace(/_/g, " ")}
                  </Badge>
                  {detail.isExpired && (
                    <Badge variant="secondary" className="text-[10px]">
                      Expired
                    </Badge>
                  )}
                  {detail.acknowledgedAt && (
                    <Badge variant="success" className="text-[10px]">
                      Acknowledged
                    </Badge>
                  )}
                </div>
                <DialogTitle className="text-lg font-bold">{detail.title}</DialogTitle>
                <DialogDescription className="text-xs">
                  From {detail.sender} · Published {new Date(detail.publishedAt).toLocaleString()}
                  {detail.expiresAt ? ` · Expires ${new Date(detail.expiresAt).toLocaleString()}` : ""}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-2">
                {resolveMediaUrl(detail.imageUrl) && (
                  <img
                    src={resolveMediaUrl(detail.imageUrl)!}
                    alt={detail.title}
                    className="w-full max-h-56 object-cover rounded-xl border border-border/80"
                  />
                )}
                <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">{detail.message}</p>
                {detail.attachmentMetadata?.url && (
                  <a
                    href={resolveMediaUrl(detail.attachmentMetadata.url) || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    <i className="ph ph-paperclip" />
                    {detail.attachmentMetadata.fileName || "View Attachment"}
                  </a>
                )}
              </div>

              <DialogFooter className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    markUnreadMut.mutate(detail.id);
                    setSelectedId(null);
                  }}
                  disabled={markUnreadMut.isPending}
                >
                  Mark Unread
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => deleteMut.mutate(detail.id)}
                  disabled={deleteMut.isPending}
                >
                  Remove
                </Button>
                {detail.actionUrl && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const url = isEmployeePortal
                        ? mapUrlForEmployeePortal(detail.actionUrl, {
                            id: detail.id,
                            title: detail.title,
                            body: detail.message,
                            module: detail.category || "",
                            channel: "IN_APP",
                            linkTo: detail.actionUrl,
                            createdAt: detail.publishedAt,
                          })
                        : detail.actionUrl;
                      setSelectedId(null);
                      if (/^https?:\/\//i.test(url)) window.open(url, "_blank", "noopener,noreferrer");
                      else router.push(url);
                    }}
                  >
                    {isEmployeePortal ? "View Details" : (detail.actionLabel || "Open Link")}
                  </Button>
                )}
                {detail.displayConfig?.requireAcknowledgement && !detail.acknowledgedAt && (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={ackMut.isPending}
                    onClick={() => ackMut.mutate(detail.id)}
                  >
                    <i className="ph-bold ph-check mr-1.5" />
                    Acknowledge
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
          </LiveDataTransition>
        </DialogContent>
      </Dialog>
    </div>
  );
}
