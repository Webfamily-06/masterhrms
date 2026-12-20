"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import {
  CONFLICT_STRATEGY_OPTIONS,
  EXTERNAL_PROVIDER_META,
  WAVE6_CALENDAR_ENDPOINTS,
  extractWave6ApiError,
  formatExternalSyncRunSummary,
  formatSyncTimestamp12h,
  normalizeExternalProvidersResponse,
  normalizeExternalSyncRunResult,
  resolveExternalProviderDisplayState,
  validateIosCaldavConnectInput,
  type ExternalCalendarProviderId,
  type ExternalSyncConflictStrategy,
  type ExternalSyncProviderState,
  type ExternalSyncRunResult,
} from "@/lib/calendar-wave6-helpers";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import {
  AlertCircle,
  ArrowLeftRight,
  CalendarSync,
  CheckCircle2,
  Cloud,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  PlugZap,
  RefreshCw,
  ShieldAlert,
  Unplug,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface ExternalCalendarSyncPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeTimeZone: string;
  canManageAddons: boolean;
  isCalendarCreateDenied?: boolean;
  onSyncSuccess: () => void;
}

export function ExternalCalendarSyncPanel({
  open,
  onOpenChange,
  activeTimeZone,
  canManageAddons,
  isCalendarCreateDenied = false,
  onSyncSuccess,
}: ExternalCalendarSyncPanelProps) {
  const queryClient = useQueryClient();

  const [conflictStrategy, setConflictStrategy] =
    useState<ExternalSyncConflictStrategy>("newest_wins");
  const [iosFormOpen, setIosFormOpen] = useState(false);
  const [iosAppleId, setIosAppleId] = useState("");
  const [iosAppPassword, setIosAppPassword] = useState("");
  const [iosPasswordVisible, setIosPasswordVisible] = useState(false);
  const [iosCaldavUrl, setIosCaldavUrl] = useState("");
  const [iosValidationError, setIosValidationError] = useState<string | null>(null);

  const [disconnectTarget, setDisconnectTarget] =
    useState<ExternalCalendarProviderId | null>(null);
  const [lastRunByProvider, setLastRunByProvider] = useState<
    Partial<Record<ExternalCalendarProviderId, ExternalSyncRunResult>>
  >({});
  const [pendingAuthBanner, setPendingAuthBanner] = useState<{
    provider: ExternalCalendarProviderId;
    authUrl: string;
  } | null>(null);

  const {
    data: providers = [],
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery<ExternalSyncProviderState[]>({
    queryKey: ["calendar-external-sync-providers"],
    enabled: open,
    queryFn: async () => {
      const res = await api.get(WAVE6_CALENDAR_ENDPOINTS.externalSyncProviders);
      return normalizeExternalProvidersResponse(res);
    },
    staleTime: 15_000,
  });

  const invalidateSyncQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["calendar-external-sync-providers"] });
    queryClient.invalidateQueries({ queryKey: ["calendar-google-sync-status"] });
  };

  const oauthConnectMutation = useMutation({
    mutationFn: async (provider: "google" | "outlook") => {
      const returnPath =
        typeof window !== "undefined" ? window.location.pathname : "/hr/calendar";
      const res = await api.post<{
        data?: { authUrl?: string; authorizeUrl?: string; provider?: string };
        authUrl?: string;
        authorizeUrl?: string;
      }>(WAVE6_CALENDAR_ENDPOINTS.externalSyncConnect(provider), {
        returnPath,
      });
      const authUrl =
        res?.data?.authUrl ||
        res?.data?.authorizeUrl ||
        res?.authUrl ||
        res?.authorizeUrl;
      if (!authUrl) {
        throw new Error(`No OAuth authorization URL returned for ${EXTERNAL_PROVIDER_META[provider].name}.`);
      }
      return { provider, authUrl };
    },
    onSuccess: ({ provider, authUrl }) => {
      setPendingAuthBanner({ provider, authUrl });
      const popup =
        typeof window !== "undefined"
          ? window.open(authUrl, "_blank", "noopener,noreferrer")
          : null;
      if (!popup) {
        toast.info(
          `Popup blocked. Click "Continue to ${EXTERNAL_PROVIDER_META[provider].shortName}" below to authorize.`
        );
      } else {
        toast.info(
          `Finish signing in to ${EXTERNAL_PROVIDER_META[provider].name}, then click Refresh Status.`
        );
      }
    },
    onError: (err: unknown, provider) => {
      toast.error(
        extractWave6ApiError(
          err,
          `Unable to start ${EXTERNAL_PROVIDER_META[provider].name} OAuth sign-in.`
        )
      );
    },
  });

  const iosConnectMutation = useMutation({
    mutationFn: async () => {
      const errMsg = validateIosCaldavConnectInput({
        appleId: iosAppleId,
        appSpecificPassword: iosAppPassword,
        caldavUrl: iosCaldavUrl,
      });
      if (errMsg) {
        setIosValidationError(errMsg);
        throw new Error(errMsg);
      }
      setIosValidationError(null);
      return api.post(WAVE6_CALENDAR_ENDPOINTS.externalSyncConnect("ios"), {
        appleId: iosAppleId.trim(),
        appSpecificPassword: iosAppPassword.trim(),
        caldavUrl: iosCaldavUrl.trim() || undefined,
      });
    },
    onSuccess: () => {
      setIosAppPassword("");
      setIosPasswordVisible(false);
      setIosFormOpen(false);
      setIosValidationError(null);
      invalidateSyncQueries();
      toast.success("iOS / iCloud CalDAV calendar connected.");
    },
    onError: (err: unknown) => {
      const msg = extractWave6ApiError(
        err,
        "Failed to connect Apple iCloud CalDAV credentials."
      );
      setIosValidationError(msg);
      toast.error(msg);
    },
  });

  const runSyncMutation = useMutation({
    mutationFn: async (provider: ExternalCalendarProviderId) => {
      const res = await api.post(WAVE6_CALENDAR_ENDPOINTS.externalSyncRun(provider), {
        conflictStrategy,
      });
      return normalizeExternalSyncRunResult(res, provider);
    },
    onSuccess: (result) => {
      setLastRunByProvider((prev) => ({ ...prev, [result.provider]: result }));
      invalidateSyncQueries();
      onSyncSuccess();
      toast.success(
        `${EXTERNAL_PROVIDER_META[result.provider].name} synced: ${formatExternalSyncRunSummary(result)}`
      );
    },
    onError: (err: unknown, provider) => {
      invalidateSyncQueries();
      toast.error(
        extractWave6ApiError(
          err,
          `Failed to synchronize ${EXTERNAL_PROVIDER_META[provider].name}.`
        )
      );
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async (provider: ExternalCalendarProviderId) =>
      api.post(WAVE6_CALENDAR_ENDPOINTS.externalSyncDisconnect(provider), {}),
    onSuccess: (_res, provider) => {
      setLastRunByProvider((prev) => {
        const next = { ...prev };
        delete next[provider];
        return next;
      });
      setDisconnectTarget(null);
      invalidateSyncQueries();
      toast.success(`${EXTERNAL_PROVIDER_META[provider].name} disconnected.`);
    },
    onError: (err: unknown, provider) => {
      toast.error(
        extractWave6ApiError(
          err,
          `Failed to disconnect ${EXTERNAL_PROVIDER_META[provider].name}.`
        )
      );
    },
  });

  const activeStrategyInfo = CONFLICT_STRATEGY_OPTIONS.find(
    (opt) => opt.value === conflictStrategy
  );
  const connectedCount = providers.filter(
    (p) => p.connected && p.status === "connected"
  ).length;

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          data-testid="external-calendar-sync-drawer"
          className="w-full sm:max-w-xl p-0 flex flex-col bg-card"
        >
          <SheetHeader className="p-5 sm:p-6 pb-4 border-b border-border space-y-2 shrink-0 text-left">
            <div className="flex items-center justify-between gap-3 pr-12">
              <SheetTitle className="text-lg font-bold flex items-center gap-2 text-foreground">
                <CalendarSync className="size-5 text-primary shrink-0" />
                External Calendar Two-Way Sync
              </SheetTitle>
              <Badge variant={connectedCount > 0 ? "success" : "secondary"} className="text-xs shrink-0">
                {connectedCount} / {providers.length || 3} Connected
              </Badge>
            </div>
            <SheetDescription className="text-sm text-muted-foreground">
              Connect Google Calendar, Outlook Calendar, or Apple iCloud CalDAV for delta two-way event synchronization.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
            {/* Permission restriction notice if user has hrm.events.create explicit DENY */}
            {isCalendarCreateDenied && (
              <div
                role="alert"
                className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200"
              >
                <ShieldAlert className="size-4 shrink-0 mt-0.5" />
                <span>
                  Your account has an explicit restriction on <code className="font-mono">hrm.events.create</code>. You can inspect provider status here, but connecting or running sync is disabled.
                </span>
              </div>
            )}

            {/* Co-located Sync Controls Card: Conflict Policy + Refresh */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <ArrowLeftRight className="size-4 text-primary shrink-0" />
                  <span className="text-sm font-bold text-foreground">
                    Two-Way Conflict Resolution
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void refetch()}
                  disabled={isFetching}
                  className="min-h-11 px-3 text-sm gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={cn("size-4", isFetching && "animate-spin")} />
                  Refresh Status
                </Button>
              </div>

              <div className="space-y-1">
                <Label
                  htmlFor="external-sync-conflict-strategy"
                  className="text-sm font-semibold text-foreground"
                >
                  Conflict Strategy
                </Label>
                <Select
                  value={conflictStrategy}
                  onValueChange={(val) =>
                    setConflictStrategy(val as ExternalSyncConflictStrategy)
                  }
                >
                  <SelectTrigger
                    id="external-sync-conflict-strategy"
                    data-testid="external-sync-conflict-select"
                    className="min-h-11 text-base bg-background"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CONFLICT_STRATEGY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value} className="text-sm">
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {activeStrategyInfo && (
                  <p className="text-xs text-muted-foreground pt-1">
                    {activeStrategyInfo.description}
                  </p>
                )}
              </div>
            </div>

            {/* Pending OAuth Popup Helper Banner */}
            {pendingAuthBanner && (
              <div
                role="status"
                className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <PlugZap className="size-4 text-primary shrink-0 mt-0.5" />
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-foreground">
                      {EXTERNAL_PROVIDER_META[pendingAuthBanner.provider].name} authorization started
                    </p>
                    <p className="text-muted-foreground">
                      Complete sign-in in the provider tab. Once redirected back, click Refresh Status below to load your connected account.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Button asChild variant="outline" size="sm" className="min-h-11 text-sm gap-1.5">
                    <a
                      href={pendingAuthBanner.authUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="size-4" />
                      Continue to {EXTERNAL_PROVIDER_META[pendingAuthBanner.provider].shortName}
                    </a>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setPendingAuthBanner(null);
                      void refetch();
                    }}
                    className="min-h-11 text-sm cursor-pointer"
                  >
                    Check Connection
                  </Button>
                </div>
              </div>
            )}

            {/* Loading / Error / Provider Cards */}
            {isLoading ? (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-border bg-muted/20 p-8 flex items-center justify-center gap-3 text-sm text-muted-foreground"
              >
                <Loader2 className="size-5 animate-spin text-primary" />
                <span>Checking external calendar provider entitlements and connection status...</span>
              </div>
            ) : isError ? (
              <div
                role="alert"
                className="rounded-xl border border-destructive/40 bg-destructive/10 p-5 space-y-3 text-sm text-destructive"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="size-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">Could not load external sync providers</p>
                    <p className="text-xs">
                      {extractWave6ApiError(
                        error,
                        "Unable to verify external calendar provider status right now."
                      )}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void refetch()}
                  className="min-h-11 text-sm cursor-pointer"
                >
                  Retry
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {providers.map((prov) => {
                  const meta = EXTERNAL_PROVIDER_META[prov.provider];
                  const display = resolveExternalProviderDisplayState(prov);
                  const lastRun = lastRunByProvider[prov.provider];
                  const isSyncingThis =
                    runSyncMutation.isPending && runSyncMutation.variables === prov.provider;
                  const isConnectingOAuth =
                    oauthConnectMutation.isPending &&
                    oauthConnectMutation.variables === prov.provider;
                  const isDisconnectingThis =
                    disconnectMutation.isPending &&
                    disconnectMutation.variables === prov.provider;

                  return (
                    <section
                      key={prov.provider}
                      data-testid={`external-sync-card-${prov.provider}`}
                      aria-label={meta.name}
                      className="rounded-xl border border-border bg-background p-4 sm:p-5 space-y-4"
                    >
                      {/* Provider Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Cloud className="size-4 text-primary shrink-0" />
                            <h3 className="text-base font-bold text-foreground">
                              {meta.name}
                            </h3>
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            {display.helperText}
                          </p>
                        </div>

                        <Badge
                          variant={display.tone}
                          data-testid={`external-sync-status-${prov.provider}`}
                          className="shrink-0 text-xs gap-1"
                        >
                          {display.isAddonLocked && <Lock className="size-3" />}
                          {prov.connected && prov.status === "connected" && (
                            <CheckCircle2 className="size-3" />
                          )}
                          {prov.status === "needs_reconnect" && (
                            <AlertCircle className="size-3" />
                          )}
                          {display.label}
                        </Badge>
                      </div>

                      {/* Real Server Metadata Details */}
                      <div className="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Add-on Entitlement</span>
                          <span className="font-semibold text-foreground">
                            {prov.entitled ? "Active" : `Required (${prov.addonSlug})`}
                          </span>
                        </div>
                        {meta.authKind === "oauth" && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">OAuth Configuration</span>
                            <span className="font-semibold text-foreground">
                              {prov.oauthConfigured ? "Configured" : "Not Configured"}
                            </span>
                          </div>
                        )}
                        {prov.accountEmail && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">Connected Account</span>
                            <span className="font-mono font-semibold text-foreground truncate max-w-[230px]">
                              {prov.accountEmail}
                            </span>
                          </div>
                        )}
                        {prov.calendarUrl && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">CalDAV Endpoint</span>
                            <span
                              className="font-mono text-foreground truncate max-w-[230px]"
                              title={prov.calendarUrl}
                            >
                              {prov.calendarUrl}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Last Sync</span>
                          <span className="font-medium text-foreground">
                            {formatSyncTimestamp12h(prov.lastSyncAt, activeTimeZone)}
                          </span>
                        </div>
                      </div>

                      {/* Honest Last Error Banner */}
                      {prov.lastError && (
                        <div
                          role="alert"
                          className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive flex items-start gap-2"
                        >
                          <AlertCircle className="size-4 shrink-0 mt-0.5" />
                          <span className="leading-relaxed">{prov.lastError}</span>
                        </div>
                      )}

                      {/* Last Manual Sync Summary */}
                      {lastRun && (
                        <div
                          data-testid={`external-sync-summary-${prov.provider}`}
                          className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                              <CheckCircle2 className="size-3.5" />
                              Sync Completed
                            </span>
                            <span className="text-muted-foreground">
                              {formatSyncTimestamp12h(lastRun.syncedAt, activeTimeZone)}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="rounded-md border border-border bg-card p-2">
                              <p className="text-[11px] text-muted-foreground">Pulled</p>
                              <p className="font-bold text-foreground tabular-nums mt-0.5">
                                +{lastRun.pulled.created} / ~{lastRun.pulled.updated} / -{lastRun.pulled.deleted}
                              </p>
                            </div>
                            <div className="rounded-md border border-border bg-card p-2">
                              <p className="text-[11px] text-muted-foreground">Pushed</p>
                              <p className="font-bold text-foreground tabular-nums mt-0.5">
                                +{lastRun.pushed.created} / ~{lastRun.pushed.updated} / -{lastRun.pushed.deleted}
                              </p>
                            </div>
                            <div className="rounded-md border border-border bg-card p-2">
                              <p className="text-[11px] text-muted-foreground">Conflicts</p>
                              <p className="font-bold text-foreground tabular-nums mt-0.5">
                                {lastRun.conflicts.length}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* iOS / iCloud CalDAV Connect Form */}
                      {prov.provider === "ios" &&
                        iosFormOpen &&
                        prov.entitled &&
                        !isCalendarCreateDenied && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              iosConnectMutation.mutate();
                            }}
                            className="rounded-xl border border-border bg-muted/20 p-4 space-y-4"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-bold text-foreground flex items-center gap-1.5">
                                <KeyRound className="size-4 text-primary" />
                                Connect Apple iCloud CalDAV
                              </span>
                            </div>

                            <div className="space-y-1">
                              <Label
                                htmlFor="ios-caldav-apple-id"
                                className="text-sm font-semibold text-foreground"
                              >
                                Apple ID Email *
                              </Label>
                              <Input
                                id="ios-caldav-apple-id"
                                data-testid="ios-caldav-apple-id"
                                type="email"
                                required
                                autoComplete="username"
                                value={iosAppleId}
                                onChange={(e) => setIosAppleId(e.target.value)}
                                placeholder="name@icloud.com"
                                className="min-h-11 text-base bg-background"
                              />
                            </div>

                            <div className="space-y-1">
                              <Label
                                htmlFor="ios-caldav-app-password"
                                className="text-sm font-semibold text-foreground"
                              >
                                App-Specific Password *
                              </Label>
                              <div className="relative">
                                <Input
                                  id="ios-caldav-app-password"
                                  data-testid="ios-caldav-app-password"
                                  type={iosPasswordVisible ? "text" : "password"}
                                  required
                                  autoComplete="new-password"
                                  value={iosAppPassword}
                                  onChange={(e) => setIosAppPassword(e.target.value)}
                                  placeholder="xxxx-xxxx-xxxx-xxxx"
                                  className="min-h-11 pr-12 text-base font-mono bg-background"
                                />
                                <button
                                  type="button"
                                  aria-label={
                                    iosPasswordVisible
                                      ? "Hide App-Specific Password"
                                      : "Show App-Specific Password"
                                  }
                                  onClick={() => setIosPasswordVisible((v) => !v)}
                                  className="absolute right-0 top-0 h-11 w-11 min-h-11 min-w-11 inline-flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                  {iosPasswordVisible ? (
                                    <EyeOff className="size-4" />
                                  ) : (
                                    <Eye className="size-4" />
                                  )}
                                </button>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                Encrypted at rest with AES-256-GCM. Never enter your primary Apple ID password.
                              </p>
                            </div>

                            <div className="space-y-1">
                              <Label
                                htmlFor="ios-caldav-url"
                                className="text-sm font-semibold text-foreground"
                              >
                                CalDAV Server URL (Optional)
                              </Label>
                              <Input
                                id="ios-caldav-url"
                                data-testid="ios-caldav-url"
                                type="url"
                                value={iosCaldavUrl}
                                onChange={(e) => setIosCaldavUrl(e.target.value)}
                                placeholder="https://caldav.icloud.com"
                                className="min-h-11 text-base font-mono bg-background"
                              />
                              <p className="text-xs text-muted-foreground">
                                Defaults to https://caldav.icloud.com (public HTTPS endpoints only, SSRF protected).
                              </p>
                            </div>

                            {iosValidationError && (
                              <p role="alert" className="text-xs font-medium text-destructive">
                                {iosValidationError}
                              </p>
                            )}

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => {
                                  setIosFormOpen(false);
                                  setIosValidationError(null);
                                }}
                                disabled={iosConnectMutation.isPending}
                                className="min-h-11 px-4 text-sm cursor-pointer"
                              >
                                Cancel
                              </Button>
                              <Button
                                type="submit"
                                data-testid="ios-caldav-submit-btn"
                                disabled={iosConnectMutation.isPending}
                                className="min-h-11 px-5 text-sm font-semibold gap-2 cursor-pointer"
                              >
                                {iosConnectMutation.isPending ? (
                                  <Loader2 className="size-4 animate-spin" />
                                ) : (
                                  <PlugZap className="size-4" />
                                )}
                                Verify &amp; Connect
                              </Button>
                            </div>
                          </form>
                        )}

                      {/* Action Footer */}
                      <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                        {display.isAddonLocked ? (
                          canManageAddons ? (
                            <Button
                              asChild
                              variant="outline"
                              className="min-h-11 px-4 text-sm font-semibold gap-1.5"
                            >
                              <Link
                                href={`/tenant/addon?addon=${encodeURIComponent(prov.addonSlug)}`}
                              >
                                <Lock className="size-4" />
                                Unlock {meta.shortName} Add-on
                              </Link>
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Contact your Workspace Admin to activate the {meta.name} add-on.
                            </span>
                          )
                        ) : display.isUnconfigured ? (
                          canManageAddons ? (
                            <Button
                              asChild
                              variant="outline"
                              className="min-h-11 px-4 text-sm font-semibold gap-1.5"
                            >
                              <Link href="/tenant/integrations">
                                <KeyRound className="size-4" />
                                Configure OAuth in Integrations
                              </Link>
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Workspace OAuth credentials are not configured yet. Contact your Admin.
                            </span>
                          )
                        ) : (
                          <div className="flex items-center gap-2 flex-wrap w-full justify-end">
                            {display.canDisconnect && (
                              <Button
                                type="button"
                                variant="outline"
                                data-testid={`external-sync-disconnect-${prov.provider}`}
                                disabled={isDisconnectingThis || isSyncingThis}
                                onClick={() => setDisconnectTarget(prov.provider)}
                                className="min-h-11 px-4 text-sm text-destructive hover:text-destructive gap-1.5 cursor-pointer mr-auto"
                              >
                                {isDisconnectingThis ? (
                                  <Loader2 className="size-4 animate-spin" />
                                ) : (
                                  <Unplug className="size-4" />
                                )}
                                Disconnect
                              </Button>
                            )}

                            {(display.canConnect || display.canReconnect) &&
                              (prov.provider === "ios" ? (
                                !iosFormOpen && (
                                  <Button
                                    type="button"
                                    data-testid="external-sync-connect-ios"
                                    disabled={isCalendarCreateDenied}
                                    onClick={() => {
                                      setIosValidationError(null);
                                      setIosFormOpen(true);
                                    }}
                                    className="min-h-11 px-4 text-sm font-semibold gap-2 cursor-pointer"
                                  >
                                    <PlugZap className="size-4" />
                                    {display.canReconnect
                                      ? "Reconnect iCloud CalDAV"
                                      : "Connect iCloud CalDAV"}
                                  </Button>
                                )
                              ) : (
                                <Button
                                  type="button"
                                  data-testid={`external-sync-connect-${prov.provider}`}
                                  disabled={isCalendarCreateDenied || isConnectingOAuth}
                                  onClick={() => oauthConnectMutation.mutate(prov.provider as "google" | "outlook")}
                                  className="min-h-11 px-4 text-sm font-semibold gap-2 cursor-pointer"
                                >
                                  {isConnectingOAuth ? (
                                    <Loader2 className="size-4 animate-spin" />
                                  ) : (
                                    <ExternalLink className="size-4" />
                                  )}
                                  {display.canReconnect
                                    ? `Reconnect ${meta.shortName}`
                                    : `Connect ${meta.shortName}`}
                                </Button>
                              ))}

                            {display.canSync && (
                              <Button
                                type="button"
                                data-testid={`external-sync-run-${prov.provider}`}
                                disabled={isCalendarCreateDenied || isSyncingThis}
                                onClick={() => runSyncMutation.mutate(prov.provider)}
                                className="min-h-11 px-4 text-sm font-semibold gap-2 cursor-pointer"
                              >
                                {isSyncingThis ? (
                                  <Loader2 className="size-4 animate-spin" />
                                ) : (
                                  <RefreshCw className="size-4" />
                                )}
                                {isSyncingThis ? "Syncing..." : "Sync Now"}
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmationDialog
        open={Boolean(disconnectTarget)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDisconnectTarget(null);
        }}
        title={
          disconnectTarget
            ? `Disconnect ${EXTERNAL_PROVIDER_META[disconnectTarget].name}?`
            : "Disconnect Calendar?"
        }
        description="Stored sync tokens for this calendar will be removed. Already-synced events remain in your MasterHRMS calendar."
        confirmLabel="Disconnect"
        variant="destructive"
        isLoading={disconnectMutation.isPending}
        onConfirm={() => {
          if (disconnectTarget) {
            disconnectMutation.mutate(disconnectTarget);
          }
        }}
      />
    </>
  );
}
