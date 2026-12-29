'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { MailSenderSelect } from "@/components/email/mail-sender-select";
import {
  Video,
  Link2,
  Copy,
  ExternalLink,
  Calendar,
  Clock,
  Users,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Lock,
  Loader2,
  XCircle,
  RefreshCw,
} from "lucide-react";

export type VideoProviderId = "zoom" | "google-meet" | "zoho-meeting" | "microsoft-teams";
export type MeetingMode = "online" | "in_person" | "hybrid";

export interface MarketplaceProviderOverview {
  id: VideoProviderId;
  addonSlug: string;
  name: string;
  shortName: string;
  vendor: string;
  icon: string;
  tagline: string;
  description: string;
  capabilities: {
    supportsPasscode: boolean;
    supportsWaitingRoom: boolean;
    supportsAutoRecording: boolean;
    supportsHostSelection: boolean;
    supportsWebhook: boolean;
    supportsCalendarSync: boolean;
  };
  entitlement: {
    entitled: boolean;
    purchasedOrTrial: boolean;
    subscriptionStatus: string;
    reason?: string | null;
    monthlyPrice?: number | null;
  };
  connection: {
    connected: boolean;
    healthStatus: "healthy" | "needs_reconnect" | "not_connected" | "platform_unconfigured";
    readiness?: "live" | "unconfigured" | "needs_reconnect" | "planned";
    isSimulated?: boolean;
    connectedAccountEmail?: string | null;
    hosts: Array<{ id: string; email: string; displayName?: string | null; isDefault: boolean }>;
  };
  readiness?: "live" | "unconfigured" | "needs_reconnect" | "planned";
  isSimulated?: boolean;
  permissions: {
    canView: boolean;
    canCreate: boolean;
    canManageProvider: boolean;
    canInviteExternal: boolean;
  };
  readyToSchedule: boolean;
  setupStage: string;
}

export interface ExternalGuestEntry {
  email: string;
  name?: string;
  role?: "candidate" | "external_panelist" | "client" | "vendor" | "guest" | "attendee";
}

interface VideoConferencingSchedulerPanelProps {
  sourceModule: "recruitment" | "hr_meetings" | "projects" | "crm" | "helpdesk" | "custom";
  sourceRecordId?: string | null;
  projectId?: string | null;
  crmEntityType?: "lead" | "deal" | "contact" | "customer";
  crmEntityId?: string | null;
  ticketId?: string | null;
  defaultTitle?: string;
  defaultTimezone?: string;
  subTypeOptions?: Array<{ value: string; label: string }>;
  defaultSubType?: string;
  prefillExternalAttendees?: ExternalGuestEntry[];
  onScheduled?: (meeting: any) => void;
}

function StatusPill({ provider }: { provider: MarketplaceProviderOverview }) {
  const effectiveReadiness = provider.readiness || provider.connection.readiness;

  if (!provider.entitlement.entitled) {
    return (
      <Badge variant="outline" className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300">
        <Lock className="size-3" />
        Addon Locked
      </Badge>
    );
  }
  if (effectiveReadiness === "needs_reconnect" || provider.connection.healthStatus === "needs_reconnect") {
    return (
      <Badge variant="destructive" className="gap-1">
        <AlertCircle className="size-3" />
        Reconnect Required
      </Badge>
    );
  }
  if (
    provider.connection.healthStatus === "platform_unconfigured" ||
    (effectiveReadiness === "unconfigured" && !provider.connection.connected)
  ) {
    return (
      <Badge variant="outline" className="gap-1 border-border bg-muted/40 text-foreground">
        <Link2 className="size-3" />
        Provider Not Configured
      </Badge>
    );
  }
  if (!provider.connection.connected) {
    return (
      <Badge variant="outline" className="gap-1 border-slate-400/50 bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
        <Link2 className="size-3" />
        Not Connected
      </Badge>
    );
  }
  return (
    <Badge variant="success" className="gap-1">
      <CheckCircle2 className="size-3" />
      Live Room Join
    </Badge>
  );
}

export function VideoConferencingSchedulerPanel({
  sourceModule,
  sourceRecordId,
  projectId,
  crmEntityType,
  crmEntityId,
  ticketId,
  defaultTitle = "",
  defaultTimezone = "UTC",
  subTypeOptions,
  defaultSubType,
  prefillExternalAttendees = [],
  onScheduled,
}: VideoConferencingSchedulerPanelProps) {
  const queryClient = useQueryClient();

  const [title, setTitle] = useState(defaultTitle);
  const [mode, setMode] = useState<MeetingMode>("online");
  const [providerId, setProviderId] = useState<VideoProviderId | "">("");
  const [hostEmail, setHostEmail] = useState("");
  const [subType, setSubType] = useState(defaultSubType || subTypeOptions?.[0]?.value || "");
  const [date, setDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [time, setTime] = useState("10:00");
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [waitingRoom, setWaitingRoom] = useState(true);
  const [passcode, setPasscode] = useState("");
  const [autoRecording, setAutoRecording] = useState<"none" | "local" | "cloud">("none");
  const [description, setDescription] = useState("");
  const [guestEmailInput, setGuestEmailInput] = useState("");
  const [guestNameInput, setGuestNameInput] = useState("");
  const [externalGuests, setExternalGuests] = useState<ExternalGuestEntry[]>(prefillExternalAttendees);
  const [requestedSenderId, setRequestedSenderId] = useState("platform");

  const { data: marketplace, isLoading: loadingProviders } = useQuery({
    queryKey: ["vc-marketplace-overview"],
    queryFn: async () => {
      const res: any = await api.get("/video-conferencing/marketplace");
      return res?.data || res;
    },
    staleTime: 30_000,
  });

  const providers: MarketplaceProviderOverview[] = marketplace?.providers || [];

  const listQueryKey = [
    "vc-module-meetings",
    sourceModule,
    projectId || "",
    crmEntityId || "",
    ticketId || "",
    sourceRecordId || "",
  ];

  const { data: meetings = [], isLoading: loadingMeetings } = useQuery({
    queryKey: listQueryKey,
    queryFn: async () => {
      const res: any = await api.get("/video-conferencing/meetings", {
        params: {
          sourceModule,
          ...(projectId ? { projectId } : {}),
          ...(crmEntityId ? { crmEntityId } : {}),
          ...(ticketId ? { ticketId } : {}),
        },
      });
      return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
    },
  });

  const selectedProvider = useMemo(
    () => providers.find((p) => p.id === providerId) || providers.find((p) => p.readyToSchedule) || null,
    [providers, providerId],
  );

  const activeProviderId = (providerId || selectedProvider?.id || "") as VideoProviderId | "";

  const scheduleMutation = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error("Meeting title is required.");
      const startIso = new Date(`${date}T${time}:00`).toISOString();
      if ((mode === "online" || mode === "hybrid") && !activeProviderId) {
        throw new Error("Select a connected video provider first.");
      }

      if (sourceModule === "projects" && projectId) {
        return api.post(`/projects/${projectId}/meetings`, {
          title: title.trim(),
          description: description.trim() || undefined,
          mode,
          providerId: mode === "in_person" ? null : activeProviderId,
          startIso,
          durationMinutes,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || defaultTimezone,
          meetingType: subType || "sprint_sync",
          hostEmail: hostEmail || undefined,
          externalAttendees: externalGuests,
          requestedSenderId: externalGuests.length > 0 ? requestedSenderId : undefined,
          options: { waitingRoom, passcode: passcode.trim() || undefined, autoRecording },
        });
      }

      if (sourceModule === "crm" && crmEntityId) {
        return api.post("/crm/meetings", {
          entityType: crmEntityType || "lead",
          entityId: crmEntityId,
          title: title.trim(),
          publicAgenda: description.trim() || title.trim(),
          mode,
          providerId: mode === "in_person" ? null : activeProviderId,
          startIso,
          durationMinutes,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || defaultTimezone,
          callType: subType || "customer_demo",
          hostEmail: hostEmail || undefined,
          externalAttendees: externalGuests,
          requestedSenderId: externalGuests.length > 0 ? requestedSenderId : undefined,
          options: { waitingRoom, passcode: passcode.trim() || undefined, autoRecording },
        });
      }

      if (sourceModule === "helpdesk" && ticketId) {
        return api.post(`/helpdesk/tickets/${ticketId}/meetings`, {
          title: title.trim(),
          mode,
          providerId: mode === "in_person" ? null : activeProviderId,
          startIso,
          durationMinutes,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || defaultTimezone,
          hostEmail: hostEmail || undefined,
          externalAttendees: externalGuests,
          requestedSenderId: externalGuests.length > 0 ? requestedSenderId : undefined,
          options: { waitingRoom, passcode: passcode.trim() || undefined, autoRecording },
        });
      }

      return api.post("/video-conferencing/meetings", {
        title: title.trim(),
        description: description.trim() || undefined,
        mode,
        providerId: mode === "in_person" ? null : activeProviderId,
        startIso,
        durationMinutes,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || defaultTimezone,
        sourceModule,
        sourceRecordId: sourceRecordId || undefined,
        sourceSubType: subType || undefined,
        hostEmail: hostEmail || undefined,
        externalAttendees: externalGuests,
        requestedSenderId: externalGuests.length > 0 ? requestedSenderId : undefined,
        options: { waitingRoom, passcode: passcode.trim() || undefined, autoRecording },
      });
    },
    onSuccess: (res: any) => {
      const created = res?.data || res;
      toast.success("Meeting scheduled & synchronized.");
      setTitle(defaultTitle);
      setDescription("");
      setPasscode("");
      queryClient.invalidateQueries({ queryKey: listQueryKey });
      queryClient.invalidateQueries({ queryKey: ["vc-marketplace-overview"] });
      onScheduled?.(created);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to schedule meeting");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (meetingId: string) => {
      return api.post(`/video-conferencing/meetings/${meetingId}/cancel`, {
        reason: "Cancelled from workspace",
        notifyAttendees: true,
      });
    },
    onSuccess: () => {
      toast.success("Meeting cancelled and guests notified.");
      queryClient.invalidateQueries({ queryKey: listQueryKey });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to cancel meeting");
    },
  });

  function addGuest() {
    const email = guestEmailInput.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error("Enter a valid guest email address.");
      return;
    }
    if (externalGuests.some((g) => g.email.toLowerCase() === email)) {
      toast.error("Guest already added.");
      return;
    }
    setExternalGuests((prev) => [
      ...prev,
      { email, name: guestNameInput.trim() || undefined, role: sourceModule === "crm" || sourceModule === "projects" ? "client" : "guest" },
    ]);
    setGuestEmailInput("");
    setGuestNameInput("");
  }

  return (
    <div className="space-y-6">
      {/* Step 1: Scheduler Card (Single cohesive flat surface per UX rules) */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Video className="size-5 text-primary" />
              Schedule Video Conference
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              Provision a live room via entitled addons and send external ICS calendar invitations automatically.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(["online", "hybrid", "in_person"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  "min-h-[44px] px-4 rounded-lg border text-sm font-medium transition-colors cursor-pointer",
                  mode === m
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-foreground border-border hover:bg-muted",
                )}
              >
                {m === "online" ? "Online" : m === "hybrid" ? "Hybrid" : "In-Person"}
              </button>
            ))}
          </div>
        </div>

        {/* Provider Selection (only for online / hybrid) */}
        {mode !== "in_person" && (
          <div className="space-y-2">
            <Label className="text-sm font-semibold text-foreground">
              1. Choose Video Conferencing Provider
            </Label>
            {loadingProviders ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-3">
                <Loader2 className="size-4 animate-spin" /> Checking entitled providers...
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {providers.map((p) => {
                  const selected = activeProviderId === p.id;
                  const disabled = !p.readyToSchedule;
                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        if (!disabled) setProviderId(p.id);
                      }}
                      className={cn(
                        "rounded-xl border p-4 space-y-3 transition-colors",
                        disabled
                          ? "bg-muted/40 border-border/70 opacity-85"
                          : selected
                            ? "bg-primary/5 border-primary ring-1 ring-primary cursor-pointer"
                            : "bg-background border-border hover:border-primary/50 cursor-pointer",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img src={p.icon} alt={p.name} className="size-8 rounded-md object-contain shrink-0" />
                          <span className="font-semibold text-sm text-foreground truncate">{p.name}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <StatusPill provider={p} />
                        {!p.entitlement.entitled ? (
                          <Link
                            href={`/addons/${p.addonSlug}` as any}
                            className="text-xs font-semibold text-primary hover:underline min-h-[44px] inline-flex items-center"
                          >
                            Unlock
                          </Link>
                        ) : !p.connection.connected ? (
                          <Link
                            href={`/addons/${p.addonSlug}` as any}
                            className="text-xs font-semibold text-primary hover:underline min-h-[44px] inline-flex items-center"
                          >
                            Connect
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Group 2: Schedule Fields (<= 7 controls, 16px inputs, >= 44px height) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="vc-title" className="text-sm font-semibold text-foreground">
              2. Meeting Title *
            </Label>
            <Input
              id="vc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Sprint Planning, Client Demo, Technical Interview"
              className="h-11 text-base"
            />
          </div>

          {subTypeOptions && subTypeOptions.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="vc-subtype" className="text-sm font-semibold text-foreground">
                Session Type
              </Label>
              <select
                id="vc-subtype"
                value={subType}
                onChange={(e) => setSubType(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-border bg-background text-base text-foreground"
              >
                {subTypeOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode !== "in_person" && selectedProvider && selectedProvider.connection.hosts.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="vc-host" className="text-sm font-semibold text-foreground">
                Host Account
              </Label>
              <select
                id="vc-host"
                value={hostEmail}
                onChange={(e) => setHostEmail(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-border bg-background text-base text-foreground"
              >
                <option value="">
                  Default ({selectedProvider.connection.connectedAccountEmail || "Connected Host"})
                </option>
                {selectedProvider.connection.hosts.map((h) => (
                  <option key={h.id} value={h.email}>
                    {h.displayName ? `${h.displayName} (${h.email})` : h.email}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="vc-date" className="text-sm font-semibold text-foreground">
              Date *
            </Label>
            <DatePickerInput
              id="vc-date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-11 text-base"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="vc-time" className="text-sm font-semibold text-foreground">
                Start Time *
              </Label>
              <TimeSelect12h
                id="vc-time"
                value={time}
                onChange={setTime}
                aria-label="Meeting start time"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vc-duration" className="text-sm font-semibold text-foreground">
                Duration (min)
              </Label>
              <Input
                id="vc-duration"
                type="number"
                min={5}
                max={480}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 30)}
                className="h-11 text-base"
              />
            </div>
          </div>

          {mode !== "in_person" && selectedProvider?.capabilities?.supportsPasscode && (
            <div className="space-y-1.5">
              <Label htmlFor="vc-passcode" className="text-sm font-semibold text-foreground">
                Passcode (Optional)
              </Label>
              <Input
                id="vc-passcode"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Auto or custom passcode"
                className="h-11 text-base"
              />
            </div>
          )}

          {mode !== "in_person" && selectedProvider?.capabilities?.supportsWaitingRoom && (
            <div className="flex items-center justify-between rounded-lg border border-border px-4 min-h-[44px]">
              <Label htmlFor="vc-waiting" className="text-sm font-medium text-foreground cursor-pointer">
                Enable Waiting Room / Lobby
              </Label>
              <Switch id="vc-waiting" checked={waitingRoom} onCheckedChange={setWaitingRoom} />
            </div>
          )}
        </div>

        {/* Group 3: External Guest Invitations */}
        <div className="pt-4 border-t border-border/70 space-y-3">
          <Label className="text-sm font-semibold text-foreground">
            3. External Participants (Email + Calendar ICS Invite)
          </Label>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={guestNameInput}
              onChange={(e) => setGuestNameInput(e.target.value)}
              placeholder="Guest Name (optional)"
              className="h-11 text-base sm:w-48"
            />
            <Input
              type="email"
              value={guestEmailInput}
              onChange={(e) => setGuestEmailInput(e.target.value)}
              placeholder="guest@company.com"
              className="h-11 text-base flex-1"
            />
            <Button type="button" variant="outline" onClick={addGuest} className="h-11 px-4 shrink-0">
              <Plus className="size-4 mr-1.5" /> Add Guest
            </Button>
          </div>
          {externalGuests.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {externalGuests.map((g) => (
                  <Badge key={g.email} variant="secondary" className="h-9 px-3 text-sm gap-2">
                    <span>{g.name ? `${g.name} <${g.email}>` : g.email}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${g.email}`}
                      onClick={() => setExternalGuests((prev) => prev.filter((x) => x.email !== g.email))}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </Badge>
                ))}
              </div>
              <MailSenderSelect
                id="vc-invite-sender"
                module="calendar"
                label="Send Guest Invites From"
                value={requestedSenderId}
                onChange={setRequestedSenderId}
              />
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <Button
            type="button"
            disabled={scheduleMutation.isPending}
            onClick={() => scheduleMutation.mutate()}
            className="h-11 px-6 text-base font-semibold"
          >
            {scheduleMutation.isPending ? (
              <>
                <Loader2 className="size-4 mr-2 animate-spin" />
                Provisioning Live Room...
              </>
            ) : (
              <>
                <Video className="size-4 mr-2" />
                Schedule Meeting
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Scheduled Module Meetings List */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-base font-semibold text-foreground">Scheduled Video Meetings</h4>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => queryClient.invalidateQueries({ queryKey: listQueryKey })}
            className="min-h-[44px]"
          >
            <RefreshCw className="size-4 mr-1.5" /> Refresh
          </Button>
        </div>

        {loadingMeetings ? (
          <div className="py-8 flex items-center justify-center text-sm text-muted-foreground">
            <Loader2 className="size-4 mr-2 animate-spin" /> Loading meetings...
          </div>
        ) : meetings.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            No video meetings scheduled in this module yet.
          </p>
        ) : (
          <div className="space-y-3">
            {meetings.map((m: any) => (
              <div
                key={m.id}
                className="rounded-xl border border-border/80 bg-background p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-base text-foreground">{m.title}</span>
                    {m.providerId && (
                      <Badge variant="outline" className="capitalize">
                        {m.providerId.replace("-", " ")}
                      </Badge>
                    )}
                    <Badge variant={m.status === "cancelled" ? "destructive" : "success"} className="capitalize">
                      {m.status}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="size-3.5" />
                      {new Date(m.startIso).toLocaleString()}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" />
                      {m.durationMinutes} min
                    </span>
                    {Array.isArray(m.externalInvitations) && m.externalInvitations.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-3.5" />
                        {m.externalInvitations.length} external guest(s)
                      </span>
                    )}
                  </div>
                  {Array.isArray(m.externalInvitations) && m.externalInvitations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {m.externalInvitations.map((inv: any) => (
                        <Badge key={inv.id} variant="secondary" className="text-xs">
                          {inv.email} · {inv.rsvpStatus === "pending" ? inv.deliveryStatus : inv.rsvpStatus}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {m.joinUrl && m.status !== "cancelled" && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          navigator.clipboard?.writeText(m.joinUrl);
                          toast.success("Join link copied.");
                        }}
                        className="h-11"
                      >
                        <Copy className="size-4 mr-1.5" /> Copy
                      </Button>
                      <Button asChild className="h-11">
                        <a href={m.joinUrl} target="_blank" rel="noreferrer">
                          <ExternalLink className="size-4 mr-1.5" /> Join
                        </a>
                      </Button>
                    </>
                  )}
                  {m.status !== "cancelled" && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-11 text-destructive hover:text-destructive"
                      disabled={cancelMutation.isPending}
                      onClick={() => cancelMutation.mutate(m.id)}
                    >
                      <XCircle className="size-4 mr-1.5" /> Cancel
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
