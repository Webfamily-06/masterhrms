"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { getSocketClient, isSocketDisabled } from "@/lib/socket";
import { useCurrentProfile, useSession } from "@/lib/session";
import {
  isSuperAdminUser,
  isWorkspaceAdminUser,
  isHrAdminUser,
  hasMappedManagementAccess,
} from "@/lib/permissions";
import { sanitizeNotificationUrl } from "@/lib/safe-notification-url";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ActiveBroadcast {
  id: string;
  recipientId?: string | null;
  title: string;
  shortDescription?: string | null;
  message: string;
  severity: "info" | "warning" | "critical" | "maintenance";
  category?: string;
  priority?: "low" | "normal" | "high" | "critical";
  displayMode?: "banner" | "popup" | "both";
  imageUrl?: string | null;
  attachmentMetadata?: { url?: string | null; fileName?: string } | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  actionLabel?: string | null;
  actionUrl?: string | null;
  dismissible: boolean;
  requireAcknowledgement?: boolean;
  maintenance?: {
    lifecycleStatus?: string;
    affectedModules?: string[];
    expectedEndAt?: string | null;
    supportContact?: string | null;
    instructions?: string | null;
  } | null;
  startsAt?: string;
  endsAt?: string | null;
  updatedAt?: string;
  acknowledgedAt?: string | null;
  dismissedAt?: string | null;
}

const SESSION_STARTED_ISO = new Date().toISOString();
const DISMISSED_LOCAL_KEY = "hrms_dismissed_platform_broadcasts_v2";

function loadLocalDismissed(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DISMISSED_LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalDismissed(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DISMISSED_LOCAL_KEY, JSON.stringify(ids.slice(-100)));
  } catch {
    // ignore
  }
}

function resolveImgUrl(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) return trimmed;
  if (trimmed.startsWith("/uploads/")) return `/api${trimmed}`;
  return trimmed;
}

function formatWindow(startsAt?: string, endsAt?: string | null): string | null {
  if (!startsAt && !endsAt) return null;
  const fmt = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  };
  const s = startsAt ? fmt(startsAt) : null;
  const e = endsAt ? fmt(endsAt) : null;
  if (s && e) return `${s} – ${e}`;
  if (e) return `Until ${e}`;
  return null;
}

function mapVisualConfig(b: ActiveBroadcast) {
  const cat = String(b.category || "").toLowerCase();
  if (cat.includes("wish") || cat.includes("birthday") || cat.includes("anniversary") || cat.includes("festival")) {
    return {
      variant: "ghost-primary" as const,
      icon: <i className="ph-duotone ph-confetti text-lg leading-none text-violet-600 dark:text-violet-400" />,
      badgeLabel: "Wishes & Greetings",
      badgeVariant: "purple" as const,
      accentSurface: "bg-violet-500/10",
      ringColor: "border-violet-400/30",
      iconClass: "ph-duotone ph-confetti text-violet-600 dark:text-violet-300",
    };
  }
  if (b.severity === "critical" || b.priority === "critical" || cat.includes("emergency") || cat.includes("security")) {
    return {
      variant: "ghost-danger" as const,
      icon: <i className="ph-duotone ph-warning-octagon text-lg leading-none" />,
      badgeLabel: cat.includes("security") ? "Security Alert" : "Critical Priority",
      badgeVariant: "destructive" as const,
      accentSurface: "bg-rose-500/10",
      ringColor: "border-rose-400/30",
      iconClass: "ph-duotone ph-shield-warning text-rose-600 dark:text-rose-300",
    };
  }
  if (b.severity === "maintenance" || cat.includes("maintenance")) {
    return {
      variant: "border-warning" as const,
      icon: <i className="ph-duotone ph-wrench text-lg leading-none text-amber-600 dark:text-amber-400" />,
      badgeLabel:
        b.maintenance?.lifecycleStatus === "maintenance_active"
          ? "Maintenance Active"
          : "Scheduled Maintenance",
      badgeVariant: "warning" as const,
      accentSurface: "bg-amber-500/10",
      ringColor: "border-amber-400/30",
      iconClass: "ph-duotone ph-wrench text-amber-600 dark:text-amber-300",
    };
  }
  return {
    variant: "ghost-info" as const,
    icon: <i className="ph-duotone ph-megaphone text-lg leading-none" />,
    badgeLabel: "Announcement",
    badgeVariant: "info" as const,
    accentSurface: "bg-sky-500/10",
    ringColor: "border-sky-400/30",
    iconClass: "ph-duotone ph-megaphone text-sky-600 dark:text-sky-300",
  };
}

export function PlatformBroadcastBanner() {
  const router = useRouter();
  const qc = useQueryClient();
  const [mounted, setMounted] = React.useState(false);
  const [localDismissed, setLocalDismissed] = React.useState<string[]>([]);
  const [manualPopup, setManualPopup] = React.useState<ActiveBroadcast | null>(null);
  const [submittingAction, setSubmittingAction] = React.useState(false);

  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id || profile?.tenantId || null;

  const isEmployeeOnly = React.useMemo(() => {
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

  React.useEffect(() => {
    setMounted(true);
    setLocalDismissed(loadLocalDismissed());
  }, []);

  // Listen for drawer/inbox popup requests & live realtime popup/maintenance events (Socket.IO + Pusher)
  React.useEffect(() => {
    const onOpenPopup = (ev: Event) => {
      const detail = (ev as CustomEvent<ActiveBroadcast>).detail;
      if (detail && detail.title) setManualPopup(detail);
    };
    window.addEventListener("hrms:open-broadcast-popup", onOpenPopup);

    const refreshActive = () => {
      qc.invalidateQueries({ queryKey: ["platform-active-popups", tenantId] });
      qc.invalidateQueries({ queryKey: ["platform-active-broadcasts"] });
    };

    const onPusherEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ eventName?: string; data?: any }>).detail;
      const evtName = detail?.eventName;
      if (
        evtName === "popup:new" ||
        evtName === "maintenance:updated" ||
        evtName === "notification:ack" ||
        evtName === "notification:dismissed"
      ) {
        refreshActive();
      }
    };
    window.addEventListener("hrms:pusher", onPusherEvent);

    const socket = !isSocketDisabled() ? getSocketClient() : null;
    if (socket) {
      socket.on("popup:new", refreshActive);
      socket.on("maintenance:updated", refreshActive);
      socket.on("notification:ack", refreshActive);
      socket.on("notification:dismissed", refreshActive);
    }

    return () => {
      window.removeEventListener("hrms:open-broadcast-popup", onOpenPopup);
      window.removeEventListener("hrms:pusher", onPusherEvent);
      if (socket) {
        socket.off("popup:new", refreshActive);
        socket.off("maintenance:updated", refreshActive);
        socket.off("notification:ack", refreshActive);
        socket.off("notification:dismissed", refreshActive);
      }
    };
  }, [qc, tenantId]);

  const { data: feed = { popups: [], banners: [] } } = useQuery<{
    popups: ActiveBroadcast[];
    banners: ActiveBroadcast[];
  }>({
    queryKey: ["platform-active-popups", tenantId],
    enabled: Boolean(user?.id && tenantId),
    staleTime: 45_000,
    refetchInterval: 90_000,
    retry: false,
    queryFn: async () => {
      try {
        const res = await api.get("/platform/notifications/popups/active", {
          params: { sessionStartedAt: SESSION_STARTED_ISO },
        });
        const d = (res as any)?.data || res || {};
        if (Array.isArray(d.popups) || Array.isArray(d.banners)) {
          return { popups: d.popups || [], banners: d.banners || [] };
        }
      } catch {
        // Fallback to legacy endpoint
      }
      try {
        const res = await api.get("/platform/broadcasts/active");
        const arr = ((res as any)?.data?.broadcasts || (res as any)?.broadcasts || []) as ActiveBroadcast[];
        return {
          popups: arr.filter((b) => b.displayMode === "popup" || b.displayMode === "both"),
          banners: arr.filter((b) => b.displayMode !== "popup"),
        };
      } catch {
        return { popups: [], banners: [] };
      }
    },
  });

  const markLocal = React.useCallback((id: string) => {
    setLocalDismissed((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveLocalDismissed(next);
      return next;
    });
  }, []);

  const handleDismiss = React.useCallback(
    async (b: ActiveBroadcast) => {
      if (b.requireAcknowledgement && !b.dismissible && !b.acknowledgedAt) return;
      setSubmittingAction(true);
      try {
        await api.post(`/platform/notifications/${b.id}/dismiss`).catch(() => {});
      } finally {
        setSubmittingAction(false);
        markLocal(b.id);
        setManualPopup(null);
        qc.invalidateQueries({ queryKey: ["platform-active-popups", tenantId] });
      }
    },
    [markLocal, qc, tenantId]
  );

  const handleAcknowledge = React.useCallback(
    async (b: ActiveBroadcast) => {
      setSubmittingAction(true);
      try {
        await api.post(`/platform/notifications/${b.id}/acknowledge`).catch(() => {});
      } finally {
        setSubmittingAction(false);
        markLocal(b.id);
        setManualPopup(null);
        qc.invalidateQueries({ queryKey: ["platform-active-popups", tenantId] });
        qc.invalidateQueries({ queryKey: ["me-notifications-list"] });
        qc.invalidateQueries({ queryKey: ["hr-notifications-list"] });
      }
    },
    [markLocal, qc, tenantId]
  );

  const visibleBanners = React.useMemo(() => {
    if (!mounted) return [];
    return (feed.banners || []).filter(
      (b) => !b.dismissedAt && (!b.dismissible || !localDismissed.includes(b.id))
    );
  }, [mounted, feed.banners, localDismissed]);

  // Sequential queue: displays ONLY the highest-priority pending popup at a time
  const activePopup = React.useMemo(() => {
    if (!mounted) return null;
    if (manualPopup) return manualPopup;
    return (feed.popups || []).find((b) => !b.dismissedAt && !localDismissed.includes(b.id)) || null;
  }, [mounted, feed.popups, localDismissed, manualPopup]);

  const handleCta = async (b: ActiveBroadcast) => {
    const rawTarget = b.ctaUrl || b.actionUrl;
    if (rawTarget) {
      const checked = sanitizeNotificationUrl(rawTarget, {
        isEmployeeOnly,
        isSuperAdmin: isSuperAdminUser(profile),
      });
      if (checked.safeUrl) {
        if (checked.isExternal) {
          window.open(checked.safeUrl, "_blank", "noopener,noreferrer");
        } else {
          router.push(checked.safeUrl);
        }
      }
    }
    if (b.requireAcknowledgement) {
      await handleAcknowledge(b);
    } else {
      await handleDismiss(b);
    }
  };

  if (!mounted || (visibleBanners.length === 0 && !activePopup)) {
    return null;
  }

  const popupCfg = activePopup ? mapVisualConfig(activePopup) : null;
  const popupImg = activePopup ? resolveImgUrl(activePopup.imageUrl) : null;
  const ctaLabel = activePopup?.ctaLabel || activePopup?.actionLabel;

  return (
    <>
      {visibleBanners.length > 0 && (
        <div className="mb-4 space-y-2.5" role="region" aria-label="Platform announcements">
          {visibleBanners.map((b) => {
            const cfg = mapVisualConfig(b);
            const windowLabel = formatWindow(b.startsAt, b.maintenance?.expectedEndAt || b.endsAt);
            return (
              <Alert
                key={b.id}
                variant={cfg.variant}
                dismissible={b.dismissible}
                onDismiss={b.dismissible ? () => void handleDismiss(b) : undefined}
                className="shadow-xs"
              >
                {cfg.icon}
                <AlertTitle className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  <span>{b.title}</span>
                  <Badge variant={cfg.badgeVariant} className="text-[10px] font-semibold">
                    {cfg.badgeLabel}
                  </Badge>
                  {windowLabel && <span className="text-[11px] font-normal opacity-80">({windowLabel})</span>}
                </AlertTitle>
                <AlertDescription className="text-xs leading-relaxed mt-0.5 flex flex-wrap items-center justify-between gap-2">
                  <span>{b.shortDescription || b.message}</span>
                  <div className="flex items-center gap-2">
                    {b.maintenance?.affectedModules?.length ? (
                      <Badge variant="secondary" className="text-[10px]">
                        Affected: {b.maintenance.affectedModules.join(", ")}
                      </Badge>
                    ) : null}
                    <Button size="xs" variant="outline" onClick={() => setManualPopup(b)}>
                      View Details
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(activePopup)}
        onOpenChange={(open) => {
          if (!open && activePopup) {
            if (!activePopup.requireAcknowledgement || activePopup.dismissible) {
              void handleDismiss(activePopup);
            }
          }
        }}
      >
        {activePopup && popupCfg && (
          <DialogContent className="sm:max-w-lg p-0 overflow-hidden rounded-2xl border border-border/80 shadow-2xl">
            <div className={`relative ${popupCfg.accentSurface} p-5 pb-4 border-b ${popupCfg.ringColor}`}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <Badge variant={popupCfg.badgeVariant} className="text-[11px] font-semibold px-2.5 py-0.5">
                  {popupCfg.badgeLabel}
                </Badge>
                {formatWindow(activePopup.startsAt, activePopup.maintenance?.expectedEndAt || activePopup.endsAt) && (
                  <span className="text-[11px] text-muted-foreground font-medium">
                    {formatWindow(activePopup.startsAt, activePopup.maintenance?.expectedEndAt || activePopup.endsAt)}
                  </span>
                )}
              </div>

              {popupImg ? (
                <div className="overflow-hidden rounded-xl border border-border/60 shadow-sm mb-3 bg-background/60">
                  <img
                    src={popupImg}
                    alt={activePopup.title}
                    className="w-full max-h-52 object-cover"
                  />
                </div>
              ) : (
                <div className="h-12 w-12 rounded-2xl bg-card border border-border/80 shadow-xs flex items-center justify-center mb-3">
                  <i className={`${popupCfg.iconClass} text-2xl`} />
                </div>
              )}

              <DialogHeader className="text-left space-y-1">
                <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                  {activePopup.title}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Official announcement from MasterHRMS Platform Communication Center
                </DialogDescription>
              </DialogHeader>
            </div>

            <div className="p-5 pt-4 space-y-3">
              <p className="text-sm text-foreground/90 whitespace-pre-line leading-relaxed">
                {activePopup.message}
              </p>

              {activePopup.maintenance && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs space-y-1">
                  {activePopup.maintenance.affectedModules?.length ? (
                    <div>
                      <strong>Affected Modules:</strong> {activePopup.maintenance.affectedModules.join(", ")}
                    </div>
                  ) : null}
                  {activePopup.maintenance.instructions && (
                    <div>
                      <strong>Instructions:</strong> {activePopup.maintenance.instructions}
                    </div>
                  )}
                  {activePopup.maintenance.supportContact && (
                    <div>
                      <strong>Support:</strong> {activePopup.maintenance.supportContact}
                    </div>
                  )}
                </div>
              )}

              {activePopup.attachmentMetadata?.url && (
                <a
                  href={resolveImgUrl(activePopup.attachmentMetadata.url) || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  <i className="ph ph-paperclip" />
                  {activePopup.attachmentMetadata.fileName || "Download Attachment"}
                </a>
              )}
            </div>

            <DialogFooter className="px-5 py-3.5 bg-muted/30 border-t border-border/60 flex flex-wrap items-center justify-end gap-2">
              {(!activePopup.requireAcknowledgement || activePopup.dismissible) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submittingAction}
                  onClick={() => void handleDismiss(activePopup)}
                >
                  Dismiss
                </Button>
              )}
              {ctaLabel && (activePopup.ctaUrl || activePopup.actionUrl) && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={submittingAction}
                  onClick={() => void handleCta(activePopup)}
                >
                  {ctaLabel}
                </Button>
              )}
              {activePopup.requireAcknowledgement && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={submittingAction}
                  onClick={() => void handleAcknowledge(activePopup)}
                >
                  <i className="ph-bold ph-check mr-1.5" />
                  Acknowledge &amp; Continue
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
