"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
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
  Lock,
  Crown,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  Copy,
  KeyRound,
  Video,
  ShieldCheck,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Link } from "@/lib/router-compat";
import { useNavigationResolver } from "@/lib/navigation-resolver";
import { AddonConnectModalShowcase } from "@/components/addons/AddonConnectModalShowcase";
import {
  clearMeetingOAuthResult,
  subscribeMeetingOAuthResult,
  type MeetingOAuthBridgeResult,
} from "@/lib/meeting-oauth-bridge";

export type MeetingAddonProviderId =
  | "none"
  | "zoom"
  | "zoho_meeting"
  | "microsoft_teams"
  | "google_meet";

export interface MeetingAddonAvailabilityItem {
  conferencingId: Exclude<MeetingAddonProviderId, "none">;
  oauthId: "zoom-meeting" | "zoho-meeting" | "microsoft-teams" | "google-meet";
  addonSlug: string;
  name: string;
  icon: string;
  supportsPasscode: boolean;
  entitled: boolean;
  platformReady: boolean;
  manualReady: boolean;
  oauthConnected: boolean;
  hubConfigured: boolean;
  connected: boolean;
  readiness?: "live" | "unconfigured" | "needs_reconnect" | "planned";
  isSimulated?: boolean;
  connectedAccountEmail?: string | null;
  connectedAccountName?: string | null;
  lastError?: string | null;
  canConnect: boolean;
  isAdmin: boolean;
}

export interface MeetingControlsState {
  passcodeProtected: boolean;
  customPasscode: string;
  waitingRoom: boolean;
  hostVideo: boolean;
  participantVideo: boolean;
  muteOnEntry: boolean;
  autoRecording: "none" | "local" | "cloud";
}

export const DEFAULT_MEETING_CONTROLS: MeetingControlsState = {
  passcodeProtected: true,
  customPasscode: "",
  waitingRoom: true,
  hostVideo: true,
  participantVideo: true,
  muteOnEntry: false,
  autoRecording: "none",
};

const FALLBACK_MEETING_ITEMS: MeetingAddonAvailabilityItem[] = [
  {
    conferencingId: "zoom",
    oauthId: "zoom-meeting",
    addonSlug: "zoom",
    name: "Zoom Meeting",
    icon: "/addons-icons/ZoomMeeting.png",
    supportsPasscode: true,
    entitled: false,
    platformReady: false,
    manualReady: false,
    oauthConnected: false,
    hubConfigured: false,
    connected: false,
    canConnect: false,
    isAdmin: false,
  },
  {
    conferencingId: "zoho_meeting",
    oauthId: "zoho-meeting",
    addonSlug: "zoho",
    name: "Zoho Meeting",
    icon: "/addons-icons/ZohoMeeting.png",
    supportsPasscode: true,
    entitled: false,
    platformReady: false,
    manualReady: false,
    oauthConnected: false,
    hubConfigured: false,
    connected: false,
    canConnect: false,
    isAdmin: false,
  },
  {
    conferencingId: "microsoft_teams",
    oauthId: "microsoft-teams",
    addonSlug: "microsoft-teams",
    name: "Microsoft Teams",
    icon: "/addons-icons/MicrosoftTeams.svg",
    supportsPasscode: false,
    entitled: false,
    platformReady: false,
    manualReady: false,
    oauthConnected: false,
    hubConfigured: false,
    connected: false,
    canConnect: false,
    isAdmin: false,
  },
  {
    conferencingId: "google_meet",
    oauthId: "google-meet",
    addonSlug: "google-meet",
    name: "Google Meet",
    icon: "/addons-icons/GoogleMeet.png",
    supportsPasscode: false,
    entitled: false,
    platformReady: false,
    manualReady: false,
    oauthConnected: false,
    hubConfigured: false,
    connected: false,
    canConnect: false,
    isAdmin: false,
  },
];

interface MeetingAddonSelectorProps {
  selectedProvider: MeetingAddonProviderId;
  onSelectProvider: (next: MeetingAddonProviderId) => void;
  meetingLink: string;
  onMeetingLinkChange: (next: string) => void;
  meetingOptions: MeetingControlsState;
  onMeetingOptionsChange: (next: MeetingControlsState) => void;
  title: string;
  startIso: string;
  durationMinutes: number;
  attendeeEmails?: string[];
  /** Optional override to use Calendar Admin room endpoint first when available */
  preferAdminConferencingEndpoint?: boolean;
  onProvisionedRoom?: (room: {
    joinUrl: string;
    providerName?: string;
    passcode?: string | null;
    roomCode?: string;
    isSimulated?: boolean;
    readiness?: string;
  }) => void;
  compact?: boolean;
}

export function MeetingAddonSelector({
  selectedProvider,
  onSelectProvider,
  meetingLink,
  onMeetingLinkChange,
  meetingOptions,
  onMeetingOptionsChange,
  title,
  startIso,
  durationMinutes,
  attendeeEmails,
  preferAdminConferencingEndpoint = false,
  onProvisionedRoom,
  compact = false,
}: MeetingAddonSelectorProps) {
  const qc = useQueryClient();
  const { isEntitled, isWorkspaceAdmin, isSuperAdmin } = useNavigationResolver();
  const canPurchaseAddons = Boolean(isWorkspaceAdmin || isSuperAdmin);

  const authTabRef = useRef<Window | null>(null);
  const [connectingOAuthId, setConnectingOAuthId] = useState<string | null>(null);
  const [provisioning, setProvisioning] = useState(false);
  const [provisionNotice, setProvisionNotice] = useState<{
    type: "success" | "info" | "error";
    text: string;
  } | null>(null);

  const { data: providers = FALLBACK_MEETING_ITEMS, isFetching, refetch } = useQuery<
    MeetingAddonAvailabilityItem[]
  >({
    queryKey: ["meeting-addons-availability"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/integrations/productivity/meetings/availability");
        const list = res?.providers || res?.data?.providers;
        return Array.isArray(list) && list.length > 0 ? list : FALLBACK_MEETING_ITEMS;
      } catch {
        return FALLBACK_MEETING_ITEMS;
      }
    },
    staleTime: 20_000,
  });

  // Also check NavigationResolver aliases so client entitlement cache and backend agree
  const resolvedProviders = providers.map((item) => {
    const clientEntitled =
      item.entitled ||
      isEntitled(item.addonSlug) ||
      isEntitled(item.oauthId);
    const entitled = Boolean(clientEntitled);
    const needsReconnect = item.readiness === "needs_reconnect";
    const connected = entitled && !needsReconnect && (item.oauthConnected || item.hubConfigured);
    return {
      ...item,
      entitled,
      connected,
      canConnect: entitled && (item.platformReady || item.manualReady || needsReconnect),
    };
  });

  useEffect(() => {
    const unsub = subscribeMeetingOAuthResult((result: MeetingOAuthBridgeResult) => {
      setConnectingOAuthId(null);
      authTabRef.current = null;
      if (result.status === "connected") {
        toast.success(
          result.email
            ? `Connected as ${result.email}! You can now generate a live meeting link.`
            : "Meeting Add-on connected! You can now schedule live meetings.",
        );
        qc.invalidateQueries({ queryKey: ["meeting-addons-availability"] });
        qc.invalidateQueries({ queryKey: ["tenant-productivity-oauth"] });
        qc.invalidateQueries({ queryKey: ["calendar-conferencing-providers-summary"] });
        refetch();
      } else if (result.error) {
        toast.error(result.error);
      }
    });
    return unsub;
  }, [qc, refetch]);

  const activeItem =
    selectedProvider === "none"
      ? null
      : resolvedProviders.find((p) => p.conferencingId === selectedProvider) || null;

  const handleStartOAuthConnect = async (item: MeetingAddonAvailabilityItem) => {
    if (!item.entitled) {
      toast.info(
        canPurchaseAddons
          ? `Purchase ${item.name} in Tenant Add-ons first.`
          : "This is a Pro Add-on — Contact your Admin.",
      );
      return;
    }

    clearMeetingOAuthResult();

    let authTab: Window | null = null;
    if (typeof window !== "undefined") {
      try {
        authTab = window.open("about:blank", "masterhrms-meeting-oauth");
        if (authTab) {
          authTab.document.open();
          authTab.document.write(
            `<!doctype html><html><head><title>Connecting ${item.name} — MasterHRMS</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;"><div style="text-align:center;padding:24px;"><p style="font-size:15px;font-weight:600;margin:0 0 6px;">Opening ${item.name} Sign-In...</p><p style="font-size:13px;color:#64748b;margin:0;">Complete authorization in this tab. MasterHRMS will update automatically.</p></div></body></html>`,
          );
          authTab.document.close();
        }
      } catch {
        authTab = null;
      }
    }

    setConnectingOAuthId(item.oauthId);
    try {
      const res: any = await api.post(
        `/integrations/productivity/meetings/${item.oauthId}/oauth/start`,
        {
          returnOrigin: typeof window !== "undefined" ? window.location.origin : undefined,
          returnPath: typeof window !== "undefined" ? window.location.pathname : "/calendar",
          oauthFlow: authTab ? "tab" : "redirect",
        },
      );
      const url = res?.authUrl || res?.data?.authUrl;
      if (url) {
        if (authTab && !authTab.closed) {
          authTabRef.current = authTab;
          authTab.location.href = url;
          try {
            authTab.focus();
          } catch {}
          return;
        }
        window.location.href = url;
        return;
      }
      if (authTab && !authTab.closed) authTab.close();
      setConnectingOAuthId(null);
      toast.error(res?.error || `Could not start ${item.name} OAuth login.`);
    } catch (err: any) {
      if (authTab && !authTab.closed) authTab.close();
      setConnectingOAuthId(null);
      toast.error(err?.response?.data?.error || err?.message || `Failed to connect ${item.name}.`);
    }
  };

  const handleGenerateRoom = async () => {
    if (!activeItem) return;
    if (!title.trim()) {
      toast.error("Enter a Meeting Title before generating a meeting link.");
      return;
    }
    if (!activeItem.entitled) {
      toast.error("Purchase this Meeting Add-on first or contact your Admin.");
      return;
    }
    if (!activeItem.connected) {
      toast.error(`Please sign in / connect ${activeItem.name} first.`);
      return;
    }

    setProvisioning(true);
    setProvisionNotice(null);
    const payload = {
      providerId: activeItem.conferencingId,
      title: title.trim(),
      startIso,
      durationMinutes,
      passcodeProtected: meetingOptions.passcodeProtected,
      passcode: meetingOptions.customPasscode.trim() || undefined,
      meetingOptions: {
        waitingRoom: meetingOptions.waitingRoom,
        hostVideo: meetingOptions.hostVideo,
        participantVideo: meetingOptions.participantVideo,
        muteOnEntry: meetingOptions.muteOnEntry,
        autoRecording: meetingOptions.autoRecording,
        attendeeEmails,
      },
    };

    try {
      let res: any;
      if (preferAdminConferencingEndpoint) {
        try {
          res = await api.post("/api/calendar/conferencing/rooms", payload);
        } catch (adminErr: any) {
          if (adminErr?.response?.status === 403 || adminErr?.status === 403) {
            res = await api.post("/integrations/productivity/meetings/provision", payload);
          } else {
            throw adminErr;
          }
        }
      } else {
        res = await api.post("/integrations/productivity/meetings/provision", payload);
      }

      const room = res?.data || res;
      if (room?.joinUrl) {
        onMeetingLinkChange(room.joinUrl);
        onProvisionedRoom?.(room);
        setProvisionNotice({
          type: "success",
          text: `Live ${room.providerName || activeItem.name} room created${room.passcode ? ` (Passcode: ${room.passcode})` : ""}!`,
        });
        toast.success(`${activeItem.name} link attached!`);
      }
    } catch (err: any) {
      const code = err?.response?.data?.code || err?.code;
      const msg =
        code === "ADDON_REQUIRED"
          ? `${activeItem.name} is a Pro Add-on. Please purchase it or contact your Workspace Admin.`
          : code === "PROVIDER_NOT_CONFIGURED"
            ? `${activeItem.name} is not connected or enabled yet. Sign in above or configure it in Integrations.`
            : err?.response?.data?.error || err?.message || `Unable to create ${activeItem.name} room.`;
      setProvisionNotice({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setProvisioning(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <Video className="size-3.5 text-primary" />
          <span className="text-xs font-bold text-foreground">
            Meeting Add-ons &amp; Video Conferencing
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectProvider("none")}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer",
              selectedProvider === "none"
                ? "border-primary bg-primary/10 text-primary"
                : "border-border bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            Built-in / Manual URL
          </button>
          <button
            type="button"
            onClick={() => refetch()}
            title="Refresh Add-on Status"
            className="text-muted-foreground hover:text-foreground cursor-pointer p-0.5"
          >
            <RefreshCw className={cn("size-3", isFetching && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* 4 Meeting Add-on Cards with Add-on Icons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {resolvedProviders.map((item) => {
          const isSelected = selectedProvider === item.conferencingId;
          return (
            <button
              key={item.conferencingId}
              type="button"
              onClick={() => {
                setProvisionNotice(null);
                onSelectProvider(item.conferencingId);
              }}
              className={cn(
                "group relative flex flex-col items-start gap-1.5 rounded-xl border p-2.5 text-left transition-all cursor-pointer",
                isSelected
                  ? "border-primary bg-primary/[0.06] ring-1 ring-primary/30 shadow-xs"
                  : "border-border/80 bg-background hover:border-primary/40",
              )}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <div className="size-8 rounded-lg border border-border/70 bg-white dark:bg-slate-100 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={item.icon}
                    alt={item.name}
                    className="size-full object-contain"
                  />
                </div>
                {!item.entitled ? (
                  <Badge
                    variant="outline"
                    className="text-[9px] px-1.5 py-0 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 gap-0.5"
                  >
                    <Lock className="size-2.5" />
                    Pro
                  </Badge>
                ) : item.readiness === "needs_reconnect" ? (
                  <Badge
                    variant="destructive"
                    className="text-[9px] px-1.5 py-0 gap-0.5"
                  >
                    <AlertCircle className="size-2.5" />
                    Reconnect
                  </Badge>
                ) : item.connected ? (
                  <Badge
                    variant="outline"
                    className="text-[9px] px-1.5 py-0 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 gap-0.5"
                  >
                    <CheckCircle2 className="size-2.5" />
                    Live
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="text-[9px] px-1.5 py-0 border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 gap-0.5"
                  >
                    <KeyRound className="size-2.5" />
                    {item.canConnect ? "Login" : "Unconfigured"}
                  </Badge>
                )}
              </div>
              <span className="text-[11px] font-semibold text-foreground leading-tight truncate w-full">
                {item.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Mode Body */}
      {selectedProvider === "none" || !activeItem ? (
        <div className="space-y-1.5 pt-1">
          <Label className="text-[11px] font-semibold text-foreground">
            Meeting / Video Call URL (Optional)
          </Label>
          <Input
            value={meetingLink}
            onChange={(e) => onMeetingLinkChange(e.target.value)}
            placeholder="Paste custom video call URL or leave blank for built-in workspace room"
            className="h-8 text-xs bg-background"
          />
        </div>
      ) : !activeItem.entitled ? (
        /* ── CASE A: NOT PURCHASED -> CONTACT YOUR ADMIN (Mail Page Pattern) ── */
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <div className="size-8 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Lock className="size-4" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-bold text-foreground">
                {canPurchaseAddons
                  ? `${activeItem.name} Pro Add-on Required`
                  : "This is a Pro Add-on — Contact Your Admin"}
              </p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                {canPurchaseAddons
                  ? `Purchase and activate "${activeItem.name}" in Tenant Add-ons before signing in and scheduling meetings with ${activeItem.name}.`
                  : `Your organization has not activated ${activeItem.name} yet. Please contact your Workspace Admin to request ${activeItem.name} access.`}
              </p>
            </div>
          </div>

          {canPurchaseAddons ? (
            <Link
              to={`/tenant/addon?addon=${encodeURIComponent(activeItem.addonSlug)}`}
              className="block"
            >
              <Button type="button" size="sm" className="w-full h-8 text-xs font-semibold gap-1.5">
                <Crown className="size-3.5" />
                Purchase {activeItem.name} in Tenant Add-ons
              </Button>
            </Link>
          ) : (
            <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2 flex items-center gap-2 text-[11px] text-muted-foreground">
              <AlertCircle className="size-3.5 text-amber-600 shrink-0" />
              <span>Please contact your Workspace Admin to enable {activeItem.name}.</span>
            </div>
          )}
        </div>
      ) : !activeItem.connected ? (
        /* ── CASE B: PURCHASED -> SIGN IN / CONNECT ADDON ── */
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/[0.06] p-3 space-y-3">
          {!compact && (
            <AddonConnectModalShowcase
              addonName={activeItem.name}
              addonImageUrl={activeItem.icon}
              compact
              description={`Sign in to ${activeItem.name} to automatically create live meeting links, passcodes, and participant invites directly from this scheduler.`}
            />
          )}
          {compact && (
            <div className="flex items-center gap-2.5">
              <div className="size-9 rounded-lg border border-border bg-white p-1.5 shrink-0">
                <img src={activeItem.icon} alt={activeItem.name} className="size-full object-contain" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground">
                  Sign in to {activeItem.name}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {activeItem.name} is purchased. Connect your account once to create live meetings here.
                </p>
              </div>
            </div>
          )}

          {activeItem.canConnect ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {connectingOAuthId === activeItem.oauthId && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => {
                    try {
                      if (authTabRef.current && !authTabRef.current.closed) {
                        authTabRef.current.close();
                      }
                    } catch {}
                    authTabRef.current = null;
                    setConnectingOAuthId(null);
                  }}
                >
                  Cancel
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                disabled={Boolean(connectingOAuthId)}
                onClick={() => handleStartOAuthConnect(activeItem)}
                className="h-8 px-4 text-xs font-semibold gap-1.5"
              >
                {connectingOAuthId === activeItem.oauthId ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Waiting for {activeItem.name} Login...
                  </>
                ) : (
                  <>
                    <ExternalLink className="size-3.5" />
                    Sign in &amp; Connect {activeItem.name}
                  </>
                )}
              </Button>
            </div>
          ) : canPurchaseAddons ? (
            <div className="space-y-2">
              <p className="text-[11px] text-muted-foreground">
                Add-on is active, but OAuth App credentials are not configured yet. Configure it in Tenant Integrations to enable sign-in.
              </p>
              <Link to="/tenant/integrations" className="inline-block">
                <Button type="button" size="sm" variant="outline" className="h-8 text-xs gap-1.5">
                  <KeyRound className="size-3.5" />
                  Configure {activeItem.name} in Integrations
                </Button>
              </Link>
            </div>
          ) : (
            <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2 flex items-center gap-2 text-[11px] text-muted-foreground">
              <AlertCircle className="size-3.5 text-sky-600 shrink-0" />
              <span>
                {activeItem.name} is purchased. Ask your Workspace Admin to connect {activeItem.name} in Integrations.
              </span>
            </div>
          )}
        </div>
      ) : (
        /* ── CASE C: PURCHASED & CONNECTED -> ALL MEETING FUNCTIONS + LINK GENERATION ── */
        <div className="space-y-3 pt-1">
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={activeItem.icon}
                alt={activeItem.name}
                className="size-5 rounded object-contain bg-white p-0.5 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 truncate">
                  {activeItem.name} Connected
                  {activeItem.connectedAccountEmail
                    ? ` · ${activeItem.connectedAccountEmail}`
                    : activeItem.connectedAccountName
                      ? ` · ${activeItem.connectedAccountName}`
                      : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {activeItem.canConnect && (
                <button
                  type="button"
                  onClick={() => handleStartOAuthConnect(activeItem)}
                  className="text-[10px] font-semibold text-primary hover:underline cursor-pointer px-1.5"
                >
                  Switch Account
                </button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={handleGenerateRoom}
                disabled={provisioning}
                className="h-7 px-2.5 text-[11px] font-semibold gap-1"
              >
                {provisioning ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Sparkles className="size-3" />
                )}
                {meetingLink ? `Regenerate ${activeItem.name}` : `Generate ${activeItem.name} Link`}
              </Button>
            </div>
          </div>

          {/* All Meeting Functions & Room Security Controls */}
          <div className="rounded-lg border border-border/70 bg-background/80 p-2.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
              <ShieldCheck className="size-3.5 text-primary" />
              <span>{activeItem.name} Meeting Functions &amp; Controls</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <label className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-2.5 py-1.5 cursor-pointer">
                <span>Waiting Room / Lobby</span>
                <Switch
                  checked={meetingOptions.waitingRoom}
                  onCheckedChange={(v) =>
                    onMeetingOptionsChange({ ...meetingOptions, waitingRoom: v })
                  }
                />
              </label>

              <label className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-2.5 py-1.5 cursor-pointer">
                <span>Mute Participants on Entry</span>
                <Switch
                  checked={meetingOptions.muteOnEntry}
                  onCheckedChange={(v) =>
                    onMeetingOptionsChange({ ...meetingOptions, muteOnEntry: v })
                  }
                />
              </label>

              <label className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-2.5 py-1.5 cursor-pointer">
                <span>Host Video On</span>
                <Switch
                  checked={meetingOptions.hostVideo}
                  onCheckedChange={(v) =>
                    onMeetingOptionsChange({ ...meetingOptions, hostVideo: v })
                  }
                />
              </label>

              <label className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-2.5 py-1.5 cursor-pointer">
                <span>Participant Video On</span>
                <Switch
                  checked={meetingOptions.participantVideo}
                  onCheckedChange={(v) =>
                    onMeetingOptionsChange({ ...meetingOptions, participantVideo: v })
                  }
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
              <div className="space-y-1">
                <Label className="text-[11px] font-medium">Auto Recording</Label>
                <Select
                  value={meetingOptions.autoRecording}
                  onValueChange={(v) =>
                    onMeetingOptionsChange({
                      ...meetingOptions,
                      autoRecording: v as "none" | "local" | "cloud",
                    })
                  }
                >
                  <SelectTrigger className="h-7 text-[11px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" className="text-xs">Off (Manual Recording)</SelectItem>
                    <SelectItem value="local" className="text-xs">Local Computer</SelectItem>
                    <SelectItem value="cloud" className="text-xs">Cloud Recording</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {activeItem.supportsPasscode && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] font-medium">Meeting Passcode</Label>
                    <Switch
                      checked={meetingOptions.passcodeProtected}
                      onCheckedChange={(v) =>
                        onMeetingOptionsChange({ ...meetingOptions, passcodeProtected: v })
                      }
                    />
                  </div>
                  {meetingOptions.passcodeProtected && (
                    <Input
                      value={meetingOptions.customPasscode}
                      onChange={(e) =>
                        onMeetingOptionsChange({
                          ...meetingOptions,
                          customPasscode: e.target.value.slice(0, 12),
                        })
                      }
                      placeholder="Auto passcode if blank"
                      className="h-7 text-[11px] font-mono"
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Attached Meeting URL */}
          <div className="space-y-1">
            <Label className="text-[11px] font-semibold text-foreground">
              {activeItem.name} Join URL
            </Label>
            <div className="flex items-center gap-1.5">
              <Input
                value={meetingLink}
                onChange={(e) => onMeetingLinkChange(e.target.value)}
                placeholder={`Click "Generate ${activeItem.name} Link" or auto-created on schedule`}
                className="h-8 text-xs bg-background font-mono"
              />
              {meetingLink && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2 shrink-0"
                    title="Copy Meeting Link"
                    onClick={() => {
                      navigator.clipboard?.writeText(meetingLink);
                      toast.success("Meeting link copied.");
                    }}
                  >
                    <Copy className="size-3.5" />
                  </Button>
                  <a
                    href={meetingLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center h-8 px-2 rounded-md border border-border bg-background hover:bg-muted shrink-0"
                    title="Open Meeting Link"
                  >
                    <ExternalLink className="size-3.5" />
                  </a>
                </>
              )}
            </div>
          </div>

          {provisionNotice && (
            <p
              className={cn(
                "text-[11px] flex items-center gap-1.5",
                provisionNotice.type === "error"
                  ? "text-rose-600 dark:text-rose-400"
                  : provisionNotice.type === "success"
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-muted-foreground",
              )}
            >
              {provisionNotice.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
