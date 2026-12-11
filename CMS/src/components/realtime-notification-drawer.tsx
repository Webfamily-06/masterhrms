import { useMemo, useState } from "react";
import { useRealtimeSocket, RealtimeNotification, NotificationCategory } from "@/lib/socket";
import { useIncomingCall } from "@/context/incoming-call-context";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { EmptyState } from "@/components/system-states";
import {
  Bell,
  CheckCheck,
  Trash2,
  Clock,
  Calendar,
  CreditCard,
  MessageSquare,
  AlertCircle,
  ExternalLink,
  ShieldAlert,
  Wrench,
  Sparkles,
} from "lucide-react";

const CATEGORIES: Array<{ key: "all" | NotificationCategory; label: string }> = [
  { key: "all", label: "All" },
  { key: "system", label: "System" },
  { key: "calendar", label: "Calendar" },
  { key: "punch", label: "Attendance" },
  { key: "leave", label: "Leave" },
  { key: "payroll", label: "Payroll" },
];

function formatRelativeTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "now";
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return diffHr < 8 ? `${diffHr}h ago` : "today";
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "yesterday";
  if (diffDay < 7) return `${diffDay}d ago`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function resolveImgSrc(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const t = url.trim();
  if (/^https?:\/\//i.test(t) || t.startsWith("data:")) return t;
  if (t.startsWith("/uploads/")) return `/api${t}`;
  return t;
}

export function RealtimeNotificationDrawer() {
  const { notifications, unreadCount, markAllAsRead, markAsRead, clearAllNotifications } =
    useRealtimeSocket();
  const { isPushSupported, pushPermission, isSubscribedToPush, enablePushNotifications } =
    useIncomingCall();
  const [panelTab, setPanelTab] = useState<"notifications" | "insights">("notifications");
  const [filter, setFilter] = useState<"all" | NotificationCategory>("all");
  const [open, setOpen] = useState(false);

  const filteredNotifications = useMemo(
    () =>
      notifications.filter((n) => {
        if (filter === "all") return true;
        return n.type === filter;
      }),
    [notifications, filter]
  );

  const highPriorityItems = useMemo(
    () =>
      filteredNotifications.filter((n) => {
        const cat = String(n.category || n.metadataJson?.category || "").toLowerCase();
        const sev = String(n.metadataJson?.severity || "").toLowerCase();
        return Boolean(n.highPriority || sev === "critical" || cat === "security");
      }),
    [filteredNotifications]
  );

  const standardItems = useMemo(() => {
    const hiIds = new Set(highPriorityItems.map((x) => x.id));
    return filteredNotifications.filter((n) => !hiIds.has(n.id));
  }, [filteredNotifications, highPriorityItems]);

  const insightsStats = useMemo(() => {
    const byCat = { system: 0, maintenance: 0, wishes: 0, leave: 0, payroll: 0, chat: 0 };
    for (const n of notifications) {
      const cat = String(n.category || n.metadataJson?.category || "").toLowerCase();
      if (cat === "maintenance") byCat.maintenance++;
      else if (cat === "wishes") byCat.wishes++;
      else if (n.type === "leave") byCat.leave++;
      else if (n.type === "payroll") byCat.payroll++;
      else if (n.type === "chat") byCat.chat++;
      else byCat.system++;
    }
    return byCat;
  }, [notifications]);

  const getIcon = (n: RealtimeNotification) => {
    const cat = String(n.category || n.metadataJson?.category || "").toLowerCase();
    const sev = String(n.metadataJson?.severity || "").toLowerCase();
    if (sev === "critical" || cat === "security") {
      return <ShieldAlert className="size-4 text-rose-600" />;
    }
    if (cat === "maintenance" || sev === "maintenance") {
      return <Wrench className="size-4 text-primary" />;
    }
    if (cat === "wishes") {
      return <Sparkles className="size-4 text-violet-600" />;
    }
    switch (n.type) {
      case "calendar":
        return <Calendar className="size-4 text-indigo-600" />;
      case "punch":
        return <Clock className="size-4 text-blue-600" />;
      case "leave":
        return <Calendar className="size-4 text-amber-600" />;
      case "payroll":
        return <CreditCard className="size-4 text-primary" />;
      case "chat":
        return <MessageSquare className="size-4 text-purple-600" />;
      default:
        return <AlertCircle className="size-4 text-primary" />;
    }
  };

  const getInlinePill = (n: RealtimeNotification) => {
    const cat = String(n.category || n.metadataJson?.category || "").toLowerCase();
    if (cat === "security") return { label: "Security", variant: "warning" as const };
    if (cat === "maintenance") return { label: "Maintenance", variant: "warning" as const };
    if (cat === "wishes") return { label: "Wishes", variant: "purple" as const };
    if (cat === "billing") return { label: "Billing", variant: "info" as const };
    return null;
  };

  const openPopupIfRich = (n: RealtimeNotification) => {
    if (!n.read) markAsRead(n.id);
    const meta = n.metadataJson || {};
    if (meta.source === "platform_broadcast" || n.imageUrl || meta.displayMode === "popup" || meta.displayMode === "both") {
      window.dispatchEvent(
        new CustomEvent("hrms:open-broadcast-popup", {
          detail: {
            id: meta.broadcastId || n.id,
            title: n.title,
            message: n.description,
            severity: meta.severity || (n.highPriority ? "critical" : "info"),
            category: meta.category || "announcement",
            displayMode: "popup",
            imageUrl: n.imageUrl || meta.imageUrl || null,
            ctaLabel: meta.ctaLabel || null,
            ctaUrl: meta.ctaUrl || n.linkTo || null,
            dismissible: true,
            startsAt: meta.startsAt || n.timestamp,
            endsAt: meta.endsAt || null,
          },
        })
      );
      setOpen(false);
    }
  };

  const renderCard = (n: RealtimeNotification, isHigh: boolean) => {
    const imgSrc = resolveImgSrc(n.imageUrl || n.metadataJson?.imageUrl);
    const pill = getInlinePill(n);

    return (
      <div
        key={n.id}
        onClick={() => openPopupIfRich(n)}
        className={`rounded-2xl p-3.5 transition-all duration-200 cursor-pointer border hover:shadow-sm ${
          isHigh
            ? "bg-rose-50/90 dark:bg-rose-950/35 border-rose-200/70 dark:border-rose-800/50"
            : "bg-sky-50/80 dark:bg-sky-950/25 border-sky-200/60 dark:border-sky-800/40"
        } ${n.read ? "opacity-80" : "ring-1 ring-primary/15"}`}
      >
        <div className="flex items-start gap-3">
          <div className="size-9 rounded-xl bg-background shadow-xs border border-border/50 grid place-items-center shrink-0">
            {getIcon(n)}
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <p
                  className="text-xs font-bold leading-snug text-foreground line-clamp-1"
                  title={n.title}
                >
                  {n.title}
                </p>
                {pill && (
                  <Badge variant={pill.variant} className="text-[9px] px-1.5 py-0">
                    {pill.label}
                  </Badge>
                )}
              </div>
              <span className="text-[10px] text-muted-foreground shrink-0 whitespace-nowrap">
                {formatRelativeTime(n.timestamp)}
              </span>
            </div>
            {n.description ? (
              <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-3">
                {n.description}
              </p>
            ) : null}
            {imgSrc && (
              <img
                src={imgSrc}
                alt={n.title}
                className="mt-2 w-full h-24 rounded-xl object-cover border border-border/60"
              />
            )}
            {n.linkTo && !imgSrc && (
              <div className="pt-0.5 flex items-center gap-1 text-[10px] text-primary font-semibold">
                <a
                  href={n.linkTo}
                  className="hover:underline inline-flex items-center gap-0.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  View Details <ExternalLink className="size-2.5" />
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-9 rounded-xl hover:bg-secondary/80 transition-colors"
          title="Notifications"
          aria-label="Open notifications center"
        >
          <Bell className="size-4 text-foreground/80" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-black text-white shadow-xs animate-pulse">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[calc(100vw-2rem)] sm:w-[400px] max-w-md p-0 rounded-2xl shadow-2xl border overflow-hidden bg-background"
      >
        {/* Top Bar + Segmented Pill (Reference Design: Notifications | Insights) */}
        <div className="p-3.5 border-b space-y-3 bg-background">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="size-6 rounded-full bg-primary text-primary-foreground grid place-items-center">
                <i className="ph-fill ph-lightning text-xs" />
              </div>
              <h4 className="font-bold text-xs tracking-tight text-foreground">Notifications</h4>
              {isPushSupported && pushPermission === "granted" && isSubscribedToPush && (
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Push Live
                </span>
              )}
              {isPushSupported && pushPermission !== "granted" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={enablePushNotifications}
                  className="h-5 text-[9px] px-1.5 text-primary border-primary/30 hover:bg-primary/10 cursor-pointer"
                >
                  Enable Push
                </Button>
              )}
            </div>

            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={markAllAsRead}
                  className="h-7 text-[10px] gap-1 px-2 font-semibold text-primary"
                >
                  <CheckCheck className="size-3" /> Mark read
                </Button>
              )}
              {notifications.length > 0 && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={clearAllNotifications}
                  className="size-7 text-muted-foreground hover:text-destructive"
                  title="Clear all"
                  aria-label="Clear all notifications"
                >
                  <Trash2 className="size-3" />
                </Button>
              )}
            </div>
          </div>

          {/* Reference Segmented Control: Notifications | Insights */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-muted/70 border border-border/50">
            <button
              type="button"
              onClick={() => setPanelTab("notifications")}
              className={`py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                panelTab === "notifications"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Notifications
            </button>
            <button
              type="button"
              onClick={() => setPanelTab("insights")}
              className={`py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                panelTab === "insights"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Insights
            </button>
          </div>

          {panelTab === "notifications" && (
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {CATEGORIES.map((cat) => {
                const isActive = filter === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setFilter(cat.key)}
                    className={`text-[10px] font-semibold px-2.5 py-1 rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? "bg-primary/12 text-primary border border-primary/25"
                        : "text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Body */}
        <ScrollArea className="max-h-[420px]">
          {panelTab === "insights" ? (
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl p-3 bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-800/40">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600">High-Priority</p>
                  <p className="text-xl font-bold text-foreground mt-0.5">{highPriorityItems.length}</p>
                </div>
                <div className="rounded-xl p-3 bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/60 dark:border-sky-800/40">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Unread Alerts</p>
                  <p className="text-xl font-bold text-foreground mt-0.5">{unreadCount}</p>
                </div>
              </div>
              <div className="rounded-xl border border-border/70 p-3 space-y-2 text-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Activity Breakdown
                </p>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">System & Broadcasts</span>
                  <span className="font-semibold">{insightsStats.system}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Scheduled Maintenance</span>
                  <span className="font-semibold">{insightsStats.maintenance}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Wishes & Celebrations</span>
                  <span className="font-semibold">{insightsStats.wishes}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Leave & Payroll Updates</span>
                  <span className="font-semibold">{insightsStats.leave + insightsStats.payroll}</span>
                </div>
              </div>
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="p-4">
              <EmptyState
                compact
                illustration="bell"
                title="All Caught Up"
                description="Platform announcements, maintenance notices, and workspace alerts stream here live."
              />
            </div>
          ) : (
            <div className="p-3.5 space-y-4">
              {highPriorityItems.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-0.5">
                    HIGH-PRIORITY
                  </p>
                  <div className="space-y-2.5">
                    {highPriorityItems.map((n) => renderCard(n, true))}
                  </div>
                </div>
              )}

              {standardItems.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-0.5">
                    THIS WEEK
                  </p>
                  <div className="space-y-2.5">
                    {standardItems.map((n) => renderCard(n, false))}
                  </div>
                </div>
              )}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
