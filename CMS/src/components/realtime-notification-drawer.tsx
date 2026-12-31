"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRealtimeSocket, RealtimeNotification } from "@/lib/socket";
import { useIncomingCall } from "@/context/incoming-call-context";
import { useCurrentProfile } from "@/lib/session";
import {
  isSuperAdminUser,
  isWorkspaceAdminUser,
  isHrAdminUser,
  hasMappedManagementAccess,
} from "@/lib/permissions";
import { paydeskApi } from "@/lib/paydesk-api";
import { api } from "@/lib/api";
import { sanitizeNotificationUrl } from "@/lib/safe-notification-url";
import { useQuery } from "@tanstack/react-query";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { EmptyState } from "@/components/system-states";
import { toast } from "sonner";
import {
  Bell,
  CheckCheck,
  Trash2,
  Clock,
  Calendar,
  CreditCard,
  MessageSquare,
  AlertCircle,
  ShieldAlert,
  Wrench,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Landmark,
  AtSign,
  Mail,
  X,
} from "lucide-react";

type PaydeskNotifTab = "all" | "approvals" | "payroll" | "mentions" | "system";
type TimeBucketKey = "TODAY" | "YESTERDAY" | "THIS WEEK" | "EARLIER";

const PAYDESK_TABS: Array<{ key: PaydeskNotifTab; label: string }> = [
  { key: "all", label: "All" },
  { key: "approvals", label: "Approvals" },
  { key: "payroll", label: "Payroll" },
  { key: "mentions", label: "Mentions" },
  { key: "system", label: "System" },
];

const BUCKET_ORDER: TimeBucketKey[] = ["TODAY", "YESTERDAY", "THIS WEEK", "EARLIER"];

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

function getChronologicalBucket(iso: string): TimeBucketKey {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "TODAY";
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 6 * 86_400_000;
  const ts = d.getTime();
  if (ts >= startOfToday) return "TODAY";
  if (ts >= startOfYesterday) return "YESTERDAY";
  if (ts >= startOfWeek) return "THIS WEEK";
  return "EARLIER";
}

function resolveImgSrc(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const t = url.trim();
  if (/^https?:\/\//i.test(t) || t.startsWith("data:")) return t;
  if (t.startsWith("/uploads/")) return `/api${t}`;
  return t;
}

function isHighPriorityNotification(n: RealtimeNotification): boolean {
  const cat = String(n.category || n.metadataJson?.category || "").toLowerCase();
  const sev = String(n.metadataJson?.severity || n.metadataJson?.priority || "").toLowerCase();
  return Boolean(n.highPriority || sev === "critical" || sev === "high" || cat === "security" || cat === "emergency");
}

function classifyNotificationFlags(n: RealtimeNotification) {
  const cat = String(n.category || n.metadataJson?.category || "").toLowerCase();
  const mod = String(n.metadataJson?.module || "").toLowerCase();
  const text = `${n.title || ""} ${n.description || ""} ${n.linkTo || ""} ${cat} ${mod}`.toLowerCase();

  const isApproval =
    cat.includes("approv") ||
    mod.includes("approv") ||
    text.includes("approval") ||
    text.includes("approve") ||
    text.includes("sign-off") ||
    text.includes("pending review") ||
    text.includes("regularization") ||
    n.type === "leave";

  const isPayroll =
    n.type === "payroll" ||
    cat.includes("payroll") ||
    cat.includes("billing") ||
    text.includes("payroll") ||
    text.includes("payslip") ||
    text.includes("pay run") ||
    text.includes("disbursement") ||
    text.includes("transfer") ||
    text.includes("salary") ||
    text.includes("tds") ||
    text.includes("epf") ||
    text.includes("statutory");

  const isMention =
    n.type === "chat" ||
    cat.includes("mention") ||
    Boolean(n.metadataJson?.isMention) ||
    text.includes("mentioned you") ||
    text.includes("@") ||
    text.includes("commented on");

  const isSystem =
    n.type === "system" ||
    n.type === "calendar" ||
    n.type === "punch" ||
    cat === "security" ||
    cat === "maintenance" ||
    cat === "announcement" ||
    cat === "wishes" ||
    (!isApproval && !isPayroll && !isMention);

  return { isApproval, isPayroll, isMention, isSystem };
}

function matchesTab(n: RealtimeNotification, tab: PaydeskNotifTab): boolean {
  if (tab === "all") return true;
  const f = classifyNotificationFlags(n);
  if (tab === "approvals") return f.isApproval;
  if (tab === "payroll") return f.isPayroll;
  if (tab === "mentions") return f.isMention;
  return f.isSystem;
}

interface ContextualAction {
  label: string;
  href: string;
  tone: "primary" | "success" | "outline";
}

function resolveContextualActions(n: RealtimeNotification, isEmployeeOnly: boolean): ContextualAction[] {
  const meta = n.metadataJson || {};
  const text = `${n.title || ""} ${n.description || ""} ${n.linkTo || ""} ${n.category || ""}`.toLowerCase();
  const explicitUrl = meta.ctaUrl || n.linkTo || "";
  const actions: ContextualAction[] = [];

  if (text.includes("disbursement") || text.includes("transfer") || text.includes("payout") || text.includes("bank batch")) {
    actions.push({
      label: "Inspect transfer",
      href: explicitUrl || (isEmployeeOnly ? "/me/payroll/payslips" : "/hr/payroll/disbursements"),
      tone: "primary",
    });
  } else if (
    (text.includes("payroll") || text.includes("pay run")) &&
    (text.includes("approv") || text.includes("sign-off") || text.includes("review"))
  ) {
    actions.push({
      label: "Review run",
      href: explicitUrl || (isEmployeeOnly ? "/me/payroll/payslips" : "/hr/payroll/approvals"),
      tone: "primary",
    });
    if (!isEmployeeOnly) {
      actions.push({
        label: "Approve",
        href: explicitUrl || "/hr/payroll/approvals",
        tone: "success",
      });
    }
  } else if (text.includes("approval") || text.includes("pending review") || text.includes("approve")) {
    actions.push({
      label: "Approve",
      href: explicitUrl || (isEmployeeOnly ? "/me/leave/applications" : "/hr/payroll/approvals"),
      tone: "success",
    });
  } else if (n.type === "payroll" || text.includes("pay run") || text.includes("payslip")) {
    actions.push({
      label: text.includes("payslip") ? "Open" : "Review run",
      href: explicitUrl || (isEmployeeOnly ? "/me/payroll/payslips" : "/hr/payroll/runs"),
      tone: "primary",
    });
  } else if (explicitUrl) {
    actions.push({
      label: meta.ctaLabel || "Open",
      href: explicitUrl,
      tone: "outline",
    });
  }

  return actions;
}

export function RealtimeNotificationDrawer() {
  const router = useRouter();
  const { data: profile } = useCurrentProfile();
  const {
    notifications,
    unreadCount,
    markAllAsRead,
    markAsRead,
    markAsUnread,
    removeNotification,
    clearReadNotifications,
    clearAllNotifications,
  } = useRealtimeSocket();
  const { isPushSupported, pushPermission, isSubscribedToPush, enablePushNotifications } =
    useIncomingCall();

  const [panelTab, setPanelTab] = useState<"notifications" | "insights">("notifications");
  const [filter, setFilter] = useState<PaydeskNotifTab>("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [open, setOpen] = useState(false);

  // Daily Email Summary preference state
  const [dailyEmailSummary, setDailyEmailSummary] = useState<boolean>(true);
  const [prefsLoaded, setPrefsLoaded] = useState<boolean>(false);
  const [savingPref, setSavingPref] = useState<boolean>(false);

  const isEmployeeOnly = useMemo(() => {
    const roles = profile?.roles || [];
    const normalized = roles.map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
    const isAdminOrSuper =
      isSuperAdminUser(profile) ||
      isWorkspaceAdminUser(profile) ||
      isHrAdminUser(profile) ||
      roles.some((r) => ["admin", "super_admin", "tenant_admin", "hr_admin", "hr_manager", "hr"].includes(r));
    const isPayrollRole = normalized.some((r) => ["payroll", "payrolladmin", "payrollmanager", "financepayroll"].includes(r));
    const isRecruiter = normalized.some((r) => ["recruiter", "talentacquisition", "recruitmentmanager"].includes(r));
    return (
      (roles.includes("employee") || roles.includes("manager")) &&
      !isAdminOrSuper &&
      !isPayrollRole &&
      !isRecruiter &&
      !hasMappedManagementAccess(profile)
    );
  }, [profile]);

  const allNotificationsHref = isEmployeeOnly ? "/me/notifications" : "/hr/notifications";

  // Hydrate notification preferences lazily when drawer opens (HR / Admin only)
  useEffect(() => {
    if (!open || prefsLoaded || !profile || isEmployeeOnly) return;
    let cancelled = false;
    (async () => {
      try {
        const res: any = await paydeskApi.getNotificationPreferences();
        if (!cancelled && res && typeof res === "object") {
          const val =
            res.dailyEmailSummary ??
            res.preferences?.dailyEmailSummary ??
            res.daily_email_summary;
          if (typeof val === "boolean") setDailyEmailSummary(val);
        }
      } catch {
        // Keep safe default if backend preference store is unavailable
      } finally {
        if (!cancelled) setPrefsLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, prefsLoaded, profile]);

  const handleToggleDailySummary = async (checked: boolean) => {
    const prev = dailyEmailSummary;
    setDailyEmailSummary(checked);
    setSavingPref(true);
    try {
      await paydeskApi.updateNotificationPreferences({ dailyEmailSummary: checked });
      toast.success(checked ? "Daily email digest enabled" : "Daily email digest paused");
    } catch {
      setDailyEmailSummary(prev);
      toast.error("Could not update daily summary preference");
    } finally {
      setSavingPref(false);
    }
  };

  // Base set respecting Unread Only toggle for accurate tab counts
  const baseScopedNotifications = useMemo(
    () => (unreadOnly ? notifications.filter((n) => !n.read) : notifications),
    [notifications, unreadOnly]
  );

  const tabCounts = useMemo<Record<PaydeskNotifTab, number>>(() => {
    const counts: Record<PaydeskNotifTab, number> = {
      all: baseScopedNotifications.length,
      approvals: 0,
      payroll: 0,
      mentions: 0,
      system: 0,
    };
    for (const n of baseScopedNotifications) {
      const f = classifyNotificationFlags(n);
      if (f.isApproval) counts.approvals++;
      if (f.isPayroll) counts.payroll++;
      if (f.isMention) counts.mentions++;
      if (f.isSystem) counts.system++;
    }
    return counts;
  }, [baseScopedNotifications]);

  const filteredNotifications = useMemo(
    () => baseScopedNotifications.filter((n) => matchesTab(n, filter)),
    [baseScopedNotifications, filter]
  );

  const chronologicalGroups = useMemo(() => {
    const map: Record<TimeBucketKey, RealtimeNotification[]> = {
      TODAY: [],
      YESTERDAY: [],
      "THIS WEEK": [],
      EARLIER: [],
    };
    const sorted = [...filteredNotifications].sort((a, b) => {
      const ta = new Date(a.timestamp).getTime() || 0;
      const tb = new Date(b.timestamp).getTime() || 0;
      return tb - ta;
    });
    for (const item of sorted) {
      map[getChronologicalBucket(item.timestamp)].push(item);
    }
    return BUCKET_ORDER.map((bucket) => ({
      bucket,
      items: map[bucket],
    })).filter((g) => g.items.length > 0);
  }, [filteredNotifications]);

  const highPriorityCount = useMemo(
    () => filteredNotifications.filter(isHighPriorityNotification).length,
    [filteredNotifications]
  );

  const hasReadNotifications = useMemo(
    () => notifications.some((n) => n.read),
    [notifications]
  );

  const insightsStats = useMemo(() => {
    const byCat = { approvals: 0, payroll: 0, mentions: 0, maintenance: 0, wishes: 0, system: 0 };
    for (const n of notifications) {
      const cat = String(n.category || n.metadataJson?.category || "").toLowerCase();
      const f = classifyNotificationFlags(n);
      if (f.isApproval) byCat.approvals++;
      if (f.isPayroll) byCat.payroll++;
      if (f.isMention) byCat.mentions++;
      if (cat === "maintenance") byCat.maintenance++;
      else if (cat === "wishes") byCat.wishes++;
      else if (f.isSystem) byCat.system++;
    }
    return byCat;
  }, [notifications]);

  const getIcon = (n: RealtimeNotification) => {
    const cat = String(n.category || n.metadataJson?.category || "").toLowerCase();
    const sev = String(n.metadataJson?.severity || "").toLowerCase();
    const f = classifyNotificationFlags(n);
    if (sev === "critical" || cat === "security") {
      return <ShieldAlert className="size-4 text-rose-600" />;
    }
    if (cat === "maintenance" || sev === "maintenance") {
      return <Wrench className="size-4 text-amber-600" />;
    }
    if (cat === "wishes") {
      return <Sparkles className="size-4 text-violet-600" />;
    }
    if (f.isApproval) {
      return <CheckCircle2 className="size-4 text-emerald-600" />;
    }
    if (f.isPayroll) {
      return n.linkTo?.includes("disbursement") ? (
        <Landmark className="size-4 text-primary" />
      ) : (
        <CreditCard className="size-4 text-primary" />
      );
    }
    if (f.isMention) {
      return <AtSign className="size-4 text-purple-600" />;
    }
    switch (n.type) {
      case "calendar":
        return <Calendar className="size-4 text-indigo-600" />;
      case "punch":
        return <Clock className="size-4 text-blue-600" />;
      case "leave":
        return <Calendar className="size-4 text-amber-600" />;
      case "chat":
        return <MessageSquare className="size-4 text-purple-600" />;
      default:
        return <AlertCircle className="size-4 text-primary" />;
    }
  };

  const getInlinePill = (n: RealtimeNotification) => {
    if (isHighPriorityNotification(n)) return { label: "Urgent", variant: "destructive" as const };
    const cat = String(n.category || n.metadataJson?.category || "").toLowerCase();
    if (cat === "security") return { label: "Security", variant: "destructive" as const };
    if (cat === "maintenance") return { label: "Maintenance", variant: "warning" as const };
    if (cat === "wishes") return { label: "Wishes", variant: "purple" as const };
    if (cat === "billing") return { label: "Billing", variant: "info" as const };
    return null;
  };

  const handleActionNavigate = (n: RealtimeNotification, href: string) => {
    if (!n.read) markAsRead(n.id);
    setOpen(false);
    const checked = sanitizeNotificationUrl(href, {
      isEmployeeOnly,
      isSuperAdmin: isSuperAdminUser(profile),
      fallbackUrl: allNotificationsHref,
    });
    if (!checked.safeUrl) return;
    if (checked.isExternal) {
      window.open(checked.safeUrl, "_blank", "noopener,noreferrer");
    } else {
      router.push(checked.safeUrl);
    }
  };

  const openPopupIfRich = (n: RealtimeNotification) => {
    if (!n.read) markAsRead(n.id);
    const meta = n.metadataJson || {};
    if (meta.source === "platform_broadcast" || meta.globalNotificationId || n.imageUrl || meta.displayMode === "popup" || meta.displayMode === "both") {
      const requireAcknowledgement = Boolean(meta.requireAcknowledgement);
      const acknowledgedAt = meta.acknowledgedAt || null;
      const dismissible = requireAcknowledgement
        ? Boolean(acknowledgedAt) && meta.allowDismiss !== false
        : meta.allowDismiss !== false && meta.dismissible !== false;
      const checkedCta = sanitizeNotificationUrl(meta.ctaUrl || meta.actionUrl || n.linkTo, {
        isEmployeeOnly,
        isSuperAdmin: isSuperAdminUser(profile),
      });
      window.dispatchEvent(
        new CustomEvent("hrms:open-broadcast-popup", {
          detail: {
            id: meta.globalNotificationId || meta.broadcastId || n.id,
            title: n.title,
            message: n.description,
            severity: meta.severity || (n.highPriority ? "critical" : "info"),
            category: meta.category || "announcement",
            displayMode: "popup",
            imageUrl: n.imageUrl || meta.imageUrl || null,
            ctaLabel: meta.ctaLabel || meta.actionLabel || null,
            ctaUrl: checkedCta.safeUrl,
            dismissible,
            requireAcknowledgement,
            acknowledgedAt,
            startsAt: meta.startsAt || n.timestamp,
            endsAt: meta.endsAt || meta.expiresAt || null,
          },
        })
      );
      setOpen(false);
      return;
    }
    const targetUrl = meta.ctaUrl || meta.actionUrl || n.linkTo;
    if (targetUrl) {
      handleActionNavigate(n, targetUrl);
    }
  };

  const renderCard = (n: RealtimeNotification) => {
    const isHigh = isHighPriorityNotification(n);
    const imgSrc = resolveImgSrc(n.imageUrl || n.metadataJson?.imageUrl);
    const pill = getInlinePill(n);
    const actions = resolveContextualActions(n, isEmployeeOnly);

    return (
      <div
        key={n.id}
        onClick={() => openPopupIfRich(n)}
        className={`rounded-xl p-3 transition-all duration-150 cursor-pointer border hover:shadow-xs ${
          isHigh
            ? "bg-rose-50/90 dark:bg-rose-950/35 border-rose-200/80 dark:border-rose-800/50 border-l-[3px] border-l-rose-600"
            : !n.read
              ? "bg-primary/[0.04] dark:bg-primary/[0.08] border-primary/20"
              : "bg-card border-border/75 hover:bg-muted/35"
        }`}
      >
        <div className="flex items-start gap-2.5">
          <div className="size-8 rounded-lg bg-background shadow-xs border border-border/60 grid place-items-center shrink-0 mt-0.5">
            {getIcon(n)}
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {!n.read && (
                  <span
                    className={`size-1.5 rounded-full shrink-0 ${
                      isHigh ? "bg-rose-600" : "bg-primary"
                    }`}
                  />
                )}
                <p
                  className="text-xs font-bold leading-snug text-foreground line-clamp-1"
                  title={n.title}
                >
                  {n.title}
                </p>
                {pill && (
                  <Badge variant={pill.variant} className="text-[9px] px-1.5 py-0 h-4">
                    {pill.label}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[10px] text-muted-foreground whitespace-nowrap tabular-nums">
                  {formatRelativeTime(n.timestamp)}
                </span>
                {n.read && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      markAsUnread(n.id);
                    }}
                    title="Mark as unread"
                    aria-label="Mark notification as unread"
                    className="min-h-11 min-w-11 rounded-md inline-flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                  >
                    <Mail className="size-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeNotification(n.id);
                  }}
                  title="Remove notification"
                  aria-label="Remove notification"
                  className="min-h-11 min-w-11 rounded-md inline-flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            {n.description ? (
              <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-2">
                {n.description}
              </p>
            ) : null}

            {imgSrc && (
              <img
                src={imgSrc}
                alt={n.title}
                className="mt-1.5 w-full h-24 rounded-lg object-cover border border-border/60"
              />
            )}

            {actions.length > 0 && (
              <div className="pt-1.5 flex flex-wrap items-center gap-1.5">
                {actions.map((act, idx) => (
                  <button
                    key={`${act.label}-${idx}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleActionNavigate(n, act.href);
                    }}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                      act.tone === "success"
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : act.tone === "primary"
                          ? "bg-primary/10 text-primary border border-primary/25 hover:bg-primary/20"
                          : "bg-muted text-foreground border border-border/70 hover:bg-muted/80"
                    }`}
                  >
                    {act.label}
                    <ArrowRight className="size-2.5" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // FIX-045 & P1-NOTIF-003: Fetch retail operational alerts ONLY for authorized non-ESS users
  const {
    data: retailAlertsData,
    isLoading: retailAlertsLoading,
    isError: retailAlertsError,
  } = useQuery<{
    data?: Array<{ id: string; severity: string; title: string; message: string; href?: string; linkTo?: string }>;
    alerts?: Array<{ id: string; severity: string; title: string; message: string; href?: string; linkTo?: string }>;
  }>({
    queryKey: ["retail-operational-alerts"],
    queryFn: async () => {
      return await api.get("/platform/notifications/retail-alerts");
    },
    enabled: open && !isEmployeeOnly,
    staleTime: 30_000,
    retry: 1,
  });
  const retailAlerts = Array.isArray(retailAlertsData?.data)
    ? retailAlertsData.data
    : Array.isArray(retailAlertsData?.alerts)
      ? retailAlertsData.alerts
      : [];
  void retailAlertsLoading;
  void retailAlertsError;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-11 rounded-xl hover:bg-secondary/80 transition-colors"
          title="Notifications"
          aria-label="Open notifications center"
        >
          <Bell className="size-4 text-foreground/80" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-black text-white shadow-xs tabular-nums">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[calc(100vw-1rem)] sm:w-[430px] max-w-md p-0 rounded-2xl shadow-2xl border overflow-hidden bg-background flex flex-col"
      >
        {/* Top Bar + Segmented Pill + Canonical Paydesk Filter Tabs */}
        <div className="p-3.5 border-b border-border/70 space-y-2.5 bg-background">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="size-6 rounded-lg bg-primary text-primary-foreground grid place-items-center">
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
                  className="min-h-11 min-w-11 text-[11px] px-2.5 text-primary border-primary/30 hover:bg-primary/10 cursor-pointer"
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
                  className="min-h-11 min-w-11 text-[11px] gap-1 px-2.5 font-semibold text-primary"
                >
                  <CheckCheck className="size-3.5" /> Mark read
                </Button>
              )}
              {hasReadNotifications && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearReadNotifications}
                  className="min-h-11 min-w-11 text-[11px] px-2.5 font-semibold text-muted-foreground hover:text-foreground"
                  title="Clear read notifications"
                >
                  Clear read
                </Button>
              )}
              {notifications.length > 0 && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={clearAllNotifications}
                  className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                  title="Clear all"
                  aria-label="Clear all notifications"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              )}
            </div>
          </div>

          {/* Segmented Control: Notifications | Insights */}
          <div className="grid grid-cols-2 p-0.5 rounded-lg bg-muted/70 border border-border/60">
            <button
              type="button"
              onClick={() => setPanelTab("notifications")}
              className={`py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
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
              className={`py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                panelTab === "insights"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Insights
            </button>
          </div>

          {/* Live Retail & Inventory Operational Alerts */}
          {retailAlerts.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center justify-between">
                <span>Live Store Alerts ({retailAlerts.length})</span>
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {retailAlerts.slice(0, 4).map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      const checked = sanitizeNotificationUrl(
                        al.href || al.linkTo || "/manage-stock?tab=low-stock",
                        { isEmployeeOnly, fallbackUrl: "/manage-stock?tab=low-stock" }
                      );
                      router.push(checked.safeUrl || "/manage-stock?tab=low-stock");
                    }}
                    className="w-full min-h-11 text-left rounded-lg bg-background/80 hover:bg-background px-2.5 py-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="truncate font-semibold">{al.title}</span>
                    <ArrowRight className="size-3.5 shrink-0 text-amber-600" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Paydesk Canonical Filter Tabs + Unread Only Chip */}
          {panelTab === "notifications" && (
            <div className="space-y-2">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {PAYDESK_TABS.map((tab) => {
                  const isActive = filter === tab.key;
                  const count = tabCounts[tab.key];
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilter(tab.key)}
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full transition-colors whitespace-nowrap cursor-pointer border ${
                        isActive
                          ? "bg-primary/10 text-primary border-primary/30"
                          : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <span>{tab.label}</span>
                      {count > 0 && (
                        <span
                          className={`inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold tabular-nums ${
                            isActive
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted-foreground/15 text-muted-foreground"
                          }`}
                        >
                          {count > 99 ? "99+" : count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setUnreadOnly((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                    unreadOnly
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground"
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
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  {filteredNotifications.length} shown
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <ScrollArea className="max-h-[380px]">
          {panelTab === "insights" ? (
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl p-3 bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-800/40">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    High-Priority
                  </p>
                  <p className="text-xl font-bold text-foreground mt-0.5 tabular-nums">{highPriorityCount}</p>
                </div>
                <div className="rounded-xl p-3 bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/60 dark:border-sky-800/40">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Unread Alerts</p>
                  <p className="text-xl font-bold text-foreground mt-0.5 tabular-nums">{unreadCount}</p>
                </div>
              </div>
              <div className="rounded-xl border border-border/70 p-3 space-y-2 text-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Activity Breakdown
                </p>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Approvals Queue</span>
                  <span className="font-semibold tabular-nums">{insightsStats.approvals}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Payroll &amp; Disbursements</span>
                  <span className="font-semibold tabular-nums">{insightsStats.payroll}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Mentions &amp; Comments</span>
                  <span className="font-semibold tabular-nums">{insightsStats.mentions}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">System &amp; Maintenance</span>
                  <span className="font-semibold tabular-nums">
                    {insightsStats.system + insightsStats.maintenance}
                  </span>
                </div>
              </div>
            </div>
          ) : chronologicalGroups.length === 0 ? (
            <div className="p-4">
              <EmptyState
                compact
                illustration="bell"
                title={unreadOnly ? "No Unread Alerts" : "All Caught Up"}
                description={
                  unreadOnly
                    ? "Everything in this filter has been reviewed."
                    : "Approvals, payroll updates, mentions, and system notices stream here live."
                }
              />
            </div>
          ) : (
            <div className="p-3.5 space-y-4">
              {chronologicalGroups.map(({ bucket, items }) => (
                <div key={bucket} className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {bucket}
                    </p>
                    <span className="text-[10px] text-muted-foreground/80 tabular-nums">
                      {items.length}
                    </span>
                  </div>
                  <div className="space-y-2">{items.map((n) => renderCard(n))}</div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>

        {/* Sticky Drawer Footer: HR Daily Email Summary Switch (hidden for ESS) + View All Link */}
        <div className="border-t border-border/75 bg-muted/30 px-3.5 py-2.5 flex items-center justify-between gap-3">
          {!isEmployeeOnly ? (
            <label className="flex items-center gap-2 cursor-pointer select-none min-w-0 min-h-11">
              <Switch
                checked={dailyEmailSummary}
                disabled={savingPref}
                onCheckedChange={handleToggleDailySummary}
                aria-label="Email me a daily summary"
              />
              <span className="text-xs font-medium text-foreground truncate">
                Email me a daily summary
              </span>
            </label>
          ) : (
            <span className="text-xs text-muted-foreground">Personal inbox</span>
          )}

          <Link
            href={allNotificationsHref}
            onClick={() => setOpen(false)}
            className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-primary hover:underline shrink-0 whitespace-nowrap"
          >
            View all notifications
            <ArrowRight className="size-3" />
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
