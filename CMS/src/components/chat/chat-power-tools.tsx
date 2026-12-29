"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, API_BASE, getAuthToken, unwrapArray } from "@/lib/api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { useWorkspaceSettings } from "@/context/workspace-settings-context";
import { getSocketClient } from "@/lib/socket";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import {
  formatDateLongInTimeZone,
  formatTimeInTimeZone,
  getDateKeyInTimeZone,
  getTimeHmInTimeZone,
  resolveEffectiveTimeZone,
  zonedWallClockToIso,
} from "@/lib/calendar-helpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Calendar,
  Video,
  Copy,
  ExternalLink,
  Plus,
  Star,
  Clock,
  Timer,
  Download,
  Bell,
  BellOff,
  MessageSquare,
  Trash2,
  Send,
  Mic,
} from "lucide-react";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import {
  MeetingAddonSelector,
  DEFAULT_MEETING_CONTROLS,
  type MeetingAddonProviderId,
  type MeetingControlsState,
} from "@/components/meetings/MeetingAddonSelector";

interface UpcomingMeeting {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  status: string;
  meetingUrl: string;
  roomName: string;
  typeName: string;
  organizerName: string;
  attendeesCount: number;
}

export function UpcomingMeetingsSyncBar({
  workspacePrefix = "/hr",
  onScheduleClick,
}: {
  workspacePrefix?: string;
  onScheduleClick?: () => void;
}) {
  const queryClient = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const { tenant: wsTenant, system: wsSystem } = useWorkspaceSettings();
  const activeTimezone = resolveEffectiveTimeZone(
    wsTenant?.timezone || profile?.tenant?.timezone || wsSystem?.defaultTimezone,
    "UTC"
  );
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [meetingDate, setMeetingDate] = useState("");
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("10:30");
  const [agenda, setAgenda] = useState("");
  const [providerId, setProviderId] = useState<MeetingAddonProviderId>("none");
  const [meetingLink, setMeetingLink] = useState("");
  const [meetingControls, setMeetingControls] = useState<MeetingControlsState>(DEFAULT_MEETING_CONTROLS);
  const [defaultMeetingDateRef] = useState(() => new Date());
  const effectiveMeetingDate =
    meetingDate || getDateKeyInTimeZone(defaultMeetingDateRef, activeTimezone);

  const { data: upcoming = [] } = useQuery<UpcomingMeeting[]>({
    queryKey: ["chat-upcoming-meetings"],
    queryFn: async () => {
      const res = await api.get("/chat/upcoming-meetings");
      return unwrapArray<UpcomingMeeting>(res);
    },
    refetchInterval: 60000,
  });

  useEffect(() => {
    const socket = getSocketClient();
    if (!socket) return;
    const onSync = () => {
      queryClient.invalidateQueries({ queryKey: ["chat-upcoming-meetings"] });
    };
    socket.on("meeting:upcoming:sync", onSync);
    return () => {
      socket.off("meeting:upcoming:sync", onSync);
    };
  }, [queryClient]);

  const scheduleMutation = useMutation({
    mutationFn: async () =>
      api.post("/chat/schedule-meeting", {
        title: title.trim(),
        meetingDate: effectiveMeetingDate,
        startTime,
        endTime,
        timezone: activeTimezone,
        agenda: agenda.trim() || undefined,
        meetingLink: meetingLink.trim() || undefined,
        providerId: providerId !== "none" ? providerId : undefined,
        passcodeProtected: meetingControls.passcodeProtected,
        passcode: meetingControls.customPasscode.trim() || undefined,
        meetingOptions:
          providerId !== "none"
            ? {
                waitingRoom: meetingControls.waitingRoom,
                hostVideo: meetingControls.hostVideo,
                participantVideo: meetingControls.participantVideo,
                muteOnEntry: meetingControls.muteOnEntry,
                autoRecording: meetingControls.autoRecording,
              }
            : undefined,
      }),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ["chat-upcoming-meetings"] });
      queryClient.invalidateQueries({ queryKey: ["hr-meetings"] });
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["hr-calendar-composite-events"] });
      const link = res?.meetingUrl || res?.data?.meetingUrl;
      toast.success(
        link ? `Meeting scheduled! Link generated: ${link}` : "Meeting scheduled & synced."
      );
      setScheduleOpen(false);
      setTitle("");
      setMeetingDate("");
      setAgenda("");
      setProviderId("none");
      setMeetingLink("");
      setMeetingControls(DEFAULT_MEETING_CONTROLS);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to schedule meeting.");
    },
  });

  return (
    <>
      <div className="px-3 py-2 border-b border-border/70 bg-emerald-500/5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0 overflow-x-auto">
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
            <Calendar className="h-3.5 w-3.5" />
            Upcoming Meetings ({upcoming.length})
          </span>

          {upcoming.length === 0 ? (
            <span className="text-muted-foreground text-[11px]">No upcoming meetings</span>
          ) : (
            upcoming.slice(0, 3).map((m) => {
              const dt = new Date(m.startTime);
              const timeStr = Number.isNaN(dt.getTime())
                ? ""
                : dt.toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: true,
                    timeZone: activeTimezone,
                  });
              return (
                <div
                  key={m.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-card border border-border/80 px-2.5 py-1 shrink-0"
                >
                  <Video className="h-3 w-3 text-emerald-600" />
                  <span className="font-medium text-foreground max-w-[140px] truncate">
                    {m.title}
                  </span>
                  <span className="text-[10px] text-muted-foreground">{timeStr}</span>
                  <button
                    type="button"
                    title="Copy Meeting Link"
                    onClick={() => {
                      const fullLink = m.meetingUrl.startsWith("http")
                        ? m.meetingUrl
                        : `${window.location.origin}${m.meetingUrl}`;
                      navigator.clipboard.writeText(fullLink);
                      toast.success("Meeting link copied.");
                    }}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <a
                    href={m.meetingUrl || `${workspacePrefix}/chat/calls`}
                    className="text-emerald-600 hover:text-emerald-700 font-semibold inline-flex items-center"
                    title="Join Meeting"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              );
            })
          )}
        </div>

        <Button
          type="button"
          size="xs"
          onClick={() => {
            if (onScheduleClick) {
              onScheduleClick();
            } else {
              setScheduleOpen(true);
            }
          }}
          className="bg-emerald-600 hover:bg-emerald-700 text-white h-7 text-[11px] gap-1 shrink-0"
        >
          <Plus className="h-3 w-3" />
          Schedule Meeting
        </Button>
      </div>

      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Schedule Meeting (Auto-generates Link)</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) {
                toast.error("Meeting title is required.");
                return;
              }
              scheduleMutation.mutate();
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <Label>
                Meeting Title <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sprint Sync"
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Date</Label>
              <DatePickerInput
                value={effectiveMeetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Start Time</Label>
                <TimeSelect12h
                  value={startTime}
                  onChange={setStartTime}
                  aria-label="Meeting start time"
                />
              </div>
              <div className="space-y-1">
                <Label>End Time</Label>
                <TimeSelect12h
                  value={endTime}
                  onChange={setEndTime}
                  aria-label="Meeting end time"
                />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Organization Timezone: <span className="font-mono font-medium text-foreground">{activeTimezone}</span>
            </p>
            <div className="space-y-1">
              <Label>Agenda</Label>
              <Textarea
                rows={2}
                value={agenda}
                onChange={(e) => setAgenda(e.target.value)}
                placeholder="Optional agenda..."
              />
            </div>

            <MeetingAddonSelector
              compact
              selectedProvider={providerId}
              onSelectProvider={setProviderId}
              meetingLink={meetingLink}
              onMeetingLinkChange={setMeetingLink}
              meetingOptions={meetingControls}
              onMeetingOptionsChange={setMeetingControls}
              title={title}
              startIso={zonedWallClockToIso(effectiveMeetingDate, startTime, activeTimezone)}
              durationMinutes={(() => {
                const s = new Date(zonedWallClockToIso(effectiveMeetingDate, startTime, activeTimezone)).getTime();
                const e = new Date(zonedWallClockToIso(effectiveMeetingDate, endTime, activeTimezone)).getTime();
                if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return 30;
                return Math.max(15, Math.min(1440, Math.round((e - s) / 60000)));
              })()}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setScheduleOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={scheduleMutation.isPending}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {scheduleMutation.isPending ? "Scheduling..." : "Schedule & Sync"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export async function downloadChatExport(
  threadId: string,
  format: "xlsx" | "csv" | "json" = "xlsx"
) {
  if (!threadId) {
    toast.info("Open a conversation first to export its transcript.");
    return;
  }
  try {
    const token = getAuthToken();
    const url = `/api/chat/conversations/${encodeURIComponent(threadId)}/export?format=${format}`;
    const res = await fetch(url, {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error(`Export failed (${res.status})`);
    }
    const blob = await res.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeThread = threadId.replace(/[^a-zA-Z0-9_-]/g, "_");
    a.href = downloadUrl;
    a.download = `chat-export-${safeThread}.${format === "xlsx" ? "xlsx" : format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(downloadUrl);
    toast.success(`Exported conversation as ${format === "xlsx" ? "Excel (.xlsx)" : format.toUpperCase()}`);
  } catch (err: any) {
    toast.error(err?.message || "Failed to export conversation.");
  }
}

export function StarredMessagesDialog({
  open,
  onOpenChange,
  onSelectThreadMessage,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectThreadMessage?: (messageId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [threadModalMsgId, setThreadModalMsgId] = useState<string | null>(null);
  const [threadReplyText, setThreadReplyText] = useState("");

  const { data: starredMessages = [] } = useQuery<any[]>({
    queryKey: ["chat-starred-messages"],
    enabled: open,
    queryFn: async () => {
      const res = await api.get("/chat/messages/starred");
      return unwrapArray(res);
    },
  });

  const { data: threadData } = useQuery<{ root: any; replies: any[] }>({
    queryKey: ["chat-thread-replies", threadModalMsgId],
    enabled: Boolean(threadModalMsgId),
    queryFn: async () => {
      const res: any = await api.get(`/chat/messages/${threadModalMsgId}/thread`);
      return res?.data || res;
    },
  });

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg max-h-[80vh] overflow-y-auto font-sans">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Star className="size-4 text-amber-500" />
              <span>Starred Messages</span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-1">
            {starredMessages.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No starred messages yet. Star any message from hover or right-click actions to bookmark it here.
              </p>
            ) : (
              starredMessages.map((m: any) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-border/80 bg-muted/20 p-3 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{m.senderName}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setThreadModalMsgId(m.id);
                          onSelectThreadMessage?.(m.id);
                        }}
                        className="text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MessageSquare className="size-3" />
                        <span>Thread</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.post(`/chat/messages/${m.id}/star`, {});
                          queryClient.invalidateQueries({ queryKey: ["chat-starred-messages"] });
                          toast.success("Removed from starred.");
                        }}
                        className="text-destructive hover:underline cursor-pointer"
                      >
                        Unstar
                      </button>
                    </div>
                  </div>
                  <p className="text-foreground whitespace-pre-wrap">{m.content}</p>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(threadModalMsgId)} onOpenChange={(o) => !o && setThreadModalMsgId(null)}>
        <DialogContent className="sm:max-w-lg max-h-[80vh] overflow-y-auto font-sans">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Thread Replies</DialogTitle>
          </DialogHeader>
          {threadData && (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-border/80 bg-muted/40 p-3">
                <div className="font-bold text-foreground">{threadData.root?.senderName}</div>
                <p className="mt-1 text-foreground">{threadData.root?.content}</p>
              </div>
              <div className="space-y-2 pl-3 border-l-2 border-primary/40">
                {(threadData.replies || []).map((r: any) => (
                  <div key={r.id} className="rounded-lg bg-card border border-border/70 p-2.5">
                    <div className="font-semibold text-foreground">{r.senderName}</div>
                    <p className="mt-0.5 text-foreground">{r.content}</p>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-2">
                <Input
                  value={threadReplyText}
                  onChange={(e) => setThreadReplyText(e.target.value)}
                  placeholder="Reply in thread..."
                  className="h-9 text-xs"
                />
                <Button
                  size="sm"
                  variant="primary"
                  className="h-9"
                  onClick={async () => {
                    if (!threadModalMsgId || !threadReplyText.trim()) return;
                    await api.post(`/chat/messages/${threadModalMsgId}/thread`, {
                      content: threadReplyText.trim(),
                    });
                    setThreadReplyText("");
                    queryClient.invalidateQueries({ queryKey: ["chat-thread-replies", threadModalMsgId] });
                    toast.success("Thread reply sent.");
                  }}
                >
                  <Send className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ScheduleMessageDialog({
  open,
  onOpenChange,
  threadId,
  recipientLabel,
  initialContent = "",
  onScheduled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  threadId?: string | null;
  recipientLabel?: string;
  initialContent?: string;
  onScheduled?: () => void;
}) {
  const queryClient = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const { tenant: wsTenant, system: wsSystem } = useWorkspaceSettings();
  const activeTimezone = resolveEffectiveTimeZone(
    wsTenant?.timezone || profile?.tenant?.timezone || wsSystem?.defaultTimezone,
    "UTC"
  );
  const [schedContent, setSchedContent] = useState<string | null>(null);
  const [schedDate, setSchedDate] = useState("");
  const [schedTime, setSchedTime] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [defaultNextHourRef] = useState(() => {
    const nextHour = new Date(Date.now() + 60 * 60 * 1000);
    nextHour.setSeconds(0, 0);
    return nextHour;
  });
  const effectiveSchedContent = schedContent ?? initialContent;
  const effectiveSchedDate =
    schedDate || getDateKeyInTimeZone(defaultNextHourRef, activeTimezone);
  const effectiveSchedTime =
    schedTime || getTimeHmInTimeZone(defaultNextHourRef, activeTimezone) || "10:00";

  const { data: scheduledMessages = [] } = useQuery<any[]>({
    queryKey: ["chat-scheduled-messages"],
    enabled: open,
    queryFn: async () => {
      const res = await api.get("/chat/messages/scheduled");
      return unwrapArray(res);
    },
  });

  const applyPreset = (hoursFromNow?: number, tomorrowNine?: boolean) => {
    if (tomorrowNine) {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      setSchedDate(getDateKeyInTimeZone(tomorrow, activeTimezone));
      setSchedTime("09:00");
    } else if (hoursFromNow) {
      const target = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
      target.setSeconds(0, 0);
      setSchedDate(getDateKeyInTimeZone(target, activeTimezone));
      setSchedTime(getTimeHmInTimeZone(target, activeTimezone) || "10:00");
    }
  };

  const threadScheduled = threadId
    ? scheduledMessages.filter((sm: any) => sm.threadId === threadId)
    : scheduledMessages;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="schedule-message-dialog" className="sm:max-w-md font-sans">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <Clock className="size-4 text-primary" />
            <span>Schedule Message</span>
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-xs">
          {recipientLabel && (
            <div className="px-3 py-2 rounded-lg bg-muted/50 border border-border/70 flex items-center justify-between">
              <span className="text-muted-foreground">Sending to</span>
              <span className="font-semibold text-foreground truncate max-w-[220px]">
                {recipientLabel}
              </span>
            </div>
          )}

          <div className="space-y-1">
            <Label className="text-xs font-medium">Message</Label>
            <Textarea
              data-testid="input-schedule-message-content"
              rows={3}
              value={effectiveSchedContent}
              onChange={(e) => setSchedContent(e.target.value)}
              placeholder="Enter message to schedule..."
              className="text-xs font-sans"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Send Date &amp; Time</Label>
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => applyPreset(1)}
              >
                In 1 Hour
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => applyPreset(3)}
              >
                In 3 Hours
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => applyPreset(undefined, true)}
              >
                Tomorrow 9:00 AM
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <DatePickerInput
                data-testid="input-schedule-message-time"
                value={effectiveSchedDate}
                onChange={(e) => setSchedDate(e.target.value)}
                className="h-8 text-xs font-sans"
              />
              <TimeSelect12h
                value={effectiveSchedTime}
                onChange={setSchedTime}
                aria-label="Scheduled message time"
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Organization Timezone: <span className="font-mono font-medium text-foreground">{activeTimezone}</span>
            </p>
          </div>

          <DialogFooter className="gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              data-testid="btn-confirm-schedule-message"
              disabled={submitting || !threadId || !effectiveSchedContent.trim() || !effectiveSchedDate}
              onClick={async () => {
                if (!threadId || !effectiveSchedContent.trim() || !effectiveSchedDate) {
                  toast.error("Please enter a message and future send time.");
                  return;
                }
                setSubmitting(true);
                try {
                  const scheduledIso = zonedWallClockToIso(
                    effectiveSchedDate,
                    effectiveSchedTime,
                    activeTimezone
                  );
                  await api.post("/chat/messages/schedule", {
                    threadId,
                    content: effectiveSchedContent.trim(),
                    scheduledFor: scheduledIso,
                  });
                  toast.success(
                    `Message scheduled for ${formatDateLongInTimeZone(scheduledIso, activeTimezone)} • ${formatTimeInTimeZone(scheduledIso, activeTimezone)}`
                  );
                  setSchedContent("");
                  queryClient.invalidateQueries({ queryKey: ["chat-scheduled-messages"] });
                  onScheduled?.();
                } catch (err: any) {
                  toast.error(err?.response?.data?.error || "Failed to schedule message.");
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              <Clock className="size-3.5" />
              <span>{submitting ? "Scheduling..." : "Schedule Send"}</span>
            </Button>
          </DialogFooter>

          {threadScheduled.length > 0 && (
            <div className="pt-2 border-t border-border/60 space-y-2 max-h-40 overflow-y-auto">
              <div className="text-[11px] font-semibold text-muted-foreground">
                Pending Scheduled ({threadScheduled.length})
              </div>
              {threadScheduled.map((sm: any) => (
                <div
                  key={sm.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/70 p-2 text-xs bg-muted/20"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground mb-0">{sm.content}</p>
                    <p className="text-[10px] text-muted-foreground mb-0">
                      {formatDateLongInTimeZone(sm.scheduledFor, activeTimezone)} •{" "}
                      {formatTimeInTimeZone(sm.scheduledFor, activeTimezone)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.delete(`/chat/messages/scheduled/${sm.id}`);
                      queryClient.invalidateQueries({ queryKey: ["chat-scheduled-messages"] });
                      toast.success("Scheduled message cancelled.");
                    }}
                    className="text-destructive hover:bg-destructive/10 p-1 rounded cursor-pointer"
                    title="Cancel scheduled message"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DisappearingMessagesDialog({
  open,
  onOpenChange,
  threadId,
  threadTitle,
  currentTtlSeconds = 0,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  threadId?: string | null;
  threadTitle?: string;
  currentTtlSeconds?: number;
}) {
  const queryClient = useQueryClient();
  const [disappearTtl, setDisappearTtl] = useState(String(currentTtlSeconds || 0));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDisappearTtl(String(currentTtlSeconds || 0));
    }
  }, [open, currentTtlSeconds]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="disappearing-messages-dialog" className="sm:max-w-sm font-sans">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <Timer className="size-4 text-primary" />
            <span>Disappearing Messages</span>
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-xs">
          <p className="text-muted-foreground leading-relaxed mb-0">
            Configure auto-expiration for new messages in{" "}
            <span className="font-semibold text-foreground">{threadTitle || "this chat"}</span>.
          </p>
          <Select value={disappearTtl} onValueChange={setDisappearTtl}>
            <SelectTrigger data-testid="select-disappearing-ttl" className="h-9 text-xs font-sans">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="font-sans text-xs">
              <SelectItem value="0">Off</SelectItem>
              <SelectItem value="3600">1 Hour</SelectItem>
              <SelectItem value="86400">24 Hours</SelectItem>
              <SelectItem value="604800">7 Days</SelectItem>
              <SelectItem value="2592000">30 Days</SelectItem>
            </SelectContent>
          </Select>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              data-testid="btn-save-disappearing-ttl"
              disabled={saving || !threadId}
              onClick={async () => {
                if (!threadId) return;
                setSaving(true);
                try {
                  await api.patch(
                    `/chat/conversations/${encodeURIComponent(threadId)}/disappearing`,
                    { ttlSeconds: Number(disappearTtl) }
                  );
                  queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
                  toast.success("Disappearing message setting updated.");
                  onOpenChange(false);
                } catch (err: any) {
                  toast.error(err?.response?.data?.error || "Failed to update disappearing timer.");
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? "Saving..." : "Save Setting"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ChatPowerToolsBar({
  threadId,
  onSelectThreadMessage,
}: {
  threadId?: string | null;
  onSelectThreadMessage?: (messageId: string) => void;
}) {
  const queryClient = useQueryClient();

  const [starredOpen, setStarredOpen] = useState(false);
  const [scheduleMsgOpen, setScheduleMsgOpen] = useState(false);
  const [disappearOpen, setDisappearOpen] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const { data: pushStatus } = useQuery<{ enabled: boolean; count: number }>({
    queryKey: ["chat-push-status"],
    queryFn: async () => {
      const res: any = await api.get("/chat/push/status");
      return res?.data || res || { enabled: false, count: 0 };
    },
  });

  async function handleTogglePush() {
    try {
      if (pushStatus?.enabled) {
        await api.delete("/chat/push/unsubscribe");
        toast.success("Offline push notifications disabled.");
      } else {
        if (typeof window !== "undefined" && "Notification" in window) {
          await Notification.requestPermission();
        }
        await api.post("/chat/push/subscribe", {
          platform: "web",
          endpoint: typeof window !== "undefined" ? window.location.origin : "web",
        });
        toast.success("Offline push notifications enabled.");
      }
      queryClient.invalidateQueries({ queryKey: ["chat-push-status"] });
    } catch (err: any) {
      toast.error(err?.message || "Failed to update push notifications.");
    }
  }

  function handleQuickVoiceTranscribe() {
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.info("Live voice transcription requires Chrome/Edge Web Speech API.");
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    setTranscribing(true);
    rec.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        navigator.clipboard?.writeText(transcript).catch(() => {});
        toast.success(`Transcribed & copied: "${transcript}"`);
      }
      setTranscribing(false);
    };
    rec.onerror = () => {
      setTranscribing(false);
      toast.error("Voice transcription failed or microphone denied.");
    };
    rec.onend = () => setTranscribing(false);
    rec.start();
  }

  return (
    <>
      <div className="px-3 py-1.5 border-b border-border/60 bg-muted/20 flex flex-wrap items-center gap-1.5 text-[11px] font-sans">
        <button
          type="button"
          onClick={() => setStarredOpen(true)}
          className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-card hover:bg-muted px-2 py-1 font-medium text-foreground"
        >
          <Star className="h-3 w-3 text-amber-500" />
          Starred
        </button>

        {threadId && (
          <>
            <button
              type="button"
              onClick={() => setScheduleMsgOpen(true)}
              className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-card hover:bg-muted px-2 py-1 font-medium text-foreground"
            >
              <Clock className="h-3 w-3 text-primary" />
              Schedule Msg
            </button>

            <button
              type="button"
              onClick={() => setDisappearOpen(true)}
              className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-card hover:bg-muted px-2 py-1 font-medium text-foreground"
            >
              <Timer className="h-3 w-3 text-purple-600" />
              Disappearing
            </button>

            <button
              type="button"
              onClick={() => downloadChatExport(threadId, "xlsx")}
              className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-card hover:bg-muted px-2 py-1 font-medium text-foreground"
            >
              <ExcelIcon className="h-3.5 w-3.5" />
              Export Excel
            </button>
          </>
        )}

        <button
          type="button"
          onClick={handleQuickVoiceTranscribe}
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium ${
            transcribing
              ? "border-rose-500 bg-rose-500/10 text-rose-600 animate-pulse"
              : "border-border/70 bg-card hover:bg-muted text-foreground"
          }`}
        >
          <Mic className="h-3 w-3 text-rose-500" />
          {transcribing ? "Listening..." : "Voice Transcribe"}
        </button>

        <button
          type="button"
          onClick={handleTogglePush}
          className="ml-auto inline-flex items-center gap-1 rounded-md border border-border/70 bg-card hover:bg-muted px-2 py-1 font-medium text-foreground"
          title="Toggle Offline Push Notifications"
        >
          {pushStatus?.enabled ? (
            <>
              <Bell className="h-3 w-3 text-emerald-600" />
              Push On
            </>
          ) : (
            <>
              <BellOff className="h-3 w-3 text-muted-foreground" />
              Push Off
            </>
          )}
        </button>
      </div>

      <StarredMessagesDialog
        open={starredOpen}
        onOpenChange={setStarredOpen}
        onSelectThreadMessage={onSelectThreadMessage}
      />
      <ScheduleMessageDialog
        open={scheduleMsgOpen}
        onOpenChange={setScheduleMsgOpen}
        threadId={threadId}
      />
      <DisappearingMessagesDialog
        open={disappearOpen}
        onOpenChange={setDisappearOpen}
        threadId={threadId}
      />
    </>
  );
}
