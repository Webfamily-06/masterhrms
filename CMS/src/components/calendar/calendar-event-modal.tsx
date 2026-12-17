"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { format } from "date-fns";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  CalendarCheck,
  Repeat,
  Globe,
  Share2,
  Building2,
  Video,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Eye,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  buildRRuleString,
  getSelectableTimeZones,
  validateCalendarEventDraft,
  CalendarEventFieldErrors,
} from "@/lib/calendar-helpers";
import { OrganizationMemberSelector } from "./organization-member-selector";
import { ReminderSectionEditor } from "./calendar-reminder-editor";
import {
  CalendarConflictInfo,
  CalendarErrorLike,
  CalendarFormDraftState,
  CalendarRoom,
  ConferencingProviderSummary,
  normalizeConflictPayload,
} from "./calendar-types";

interface CalendarEventFormFieldsProps {
  mode: "create" | "edit";
  form: CalendarFormDraftState;
  onChange: (next: CalendarFormDraftState) => void;
  availableCategories: string[];
  dbRooms: CalendarRoom[];
  todayDateStr: string;
  tenantTimeZone?: string | null;
  minDateYmd?: string;
  excludeEventId?: string;
  fieldErrors: CalendarEventFieldErrors;
  showInlineShares?: boolean;
  canGenerateVideoRoom?: boolean;
}

interface RecurrencePreviewItem {
  startDate: string;
  endDate: string;
}

export function CalendarEventFormFields({
  mode,
  form,
  onChange,
  availableCategories,
  dbRooms,
  todayDateStr,
  tenantTimeZone,
  minDateYmd,
  excludeEventId,
  fieldErrors,
  showInlineShares = true,
  canGenerateVideoRoom = true,
}: CalendarEventFormFieldsProps) {
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewOccurrences, setPreviewOccurrences] = useState<RecurrencePreviewItem[]>([]);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [conflictLoading, setConflictLoading] = useState(false);
  const [proactiveConflicts, setProactiveConflicts] = useState<CalendarConflictInfo | null>(null);
  const [conflictCheckedClean, setConflictCheckedClean] = useState(false);

  const [selectedVideoProvider, setSelectedVideoProvider] = useState("jitsi");
  const [provisioningVideo, setProvisioningVideo] = useState(false);
  const [videoNotice, setVideoNotice] = useState<{ type: "info" | "error"; text: string } | null>(null);
  const [showTimezoneOverride, setShowTimezoneOverride] = useState(false);

  const timeZones = useMemo(
    () => getSelectableTimeZones(form.timezone, tenantTimeZone),
    [form.timezone, tenantTimeZone]
  );

  // Load workspace conferencing provider configuration states cleanly (safe fallback if role lacks settings read)
  const { data: providerList = [] } = useQuery<ConferencingProviderSummary[]>({
    queryKey: ["calendar-conferencing-providers-summary"],
    queryFn: async () => {
      try {
        const res = await api.get<{ data?: ConferencingProviderSummary[] }>("/api/calendar/conferencing/providers");
        return Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [{ id: "jitsi", name: "Jitsi Meet", configured: true, enabled: true }];
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  const handleRecurrencePreview = async () => {
    const rrule = buildRRuleString(
      form.recurrenceFreq,
      form.recurrenceEndType,
      form.recurrenceUntil,
      form.recurrenceCount,
      form.recurrenceWeekdays,
      form.recurrenceInterval
    );
    if (!rrule || !form.date) return;

    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const startIso = `${form.date}T${form.allDay ? "00:00" : form.startTime || "10:00"}:00`;
      const res = await api.post<{ data?: { occurrences?: RecurrencePreviewItem[] } }>(
        "/api/calendar/recurrence/preview",
        {
          startDate: startIso,
          recurrenceRule: rrule,
          recurrenceEndType: form.recurrenceEndType,
          recurrenceCount: form.recurrenceEndType === "count" ? form.recurrenceCount : undefined,
          recurrenceUntil: form.recurrenceEndType === "until" ? form.recurrenceUntil : undefined,
          maxOccurrences: 6,
          timezone: form.timezone,
        }
      );
      const list = Array.isArray(res?.data?.occurrences) ? res.data.occurrences : [];
      setPreviewOccurrences(list);
    } catch (err) {
      const e = err as CalendarErrorLike;
      setPreviewError(e?.message || "Could not preview recurrence dates.");
      setPreviewOccurrences([]);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleCheckConflicts = async () => {
    const effectiveEndDate = form.endDate || form.date;
    const startIso = form.allDay ? `${form.date}T00:00:00` : `${form.date}T${form.startTime || "10:00"}:00`;
    const endIso = form.allDay
      ? `${effectiveEndDate}T23:59:59`
      : `${effectiveEndDate}T${form.endTime || "11:00"}:00`;

    setConflictLoading(true);
    setConflictCheckedClean(false);
    setProactiveConflicts(null);
    try {
      const res = await api.post<{ data?: CalendarConflictInfo }>("/api/calendar/check-conflicts", {
        startDate: startIso,
        endDate: endIso,
        attendeeIds: form.shares.map((s) => s.userId),
        roomId: form.roomId || undefined,
        excludeEventId,
      });
      const parsed = normalizeConflictPayload(res?.data || {});
      if (parsed) {
        setProactiveConflicts(parsed);
      } else {
        setConflictCheckedClean(true);
      }
    } catch (err) {
      const e = err as CalendarErrorLike;
      toast.error(e?.message || "Failed to check availability");
    } finally {
      setConflictLoading(false);
    }
  };

  const handleProvisionVideo = async () => {
    if (!form.title.trim()) {
      toast.error("Enter an event title before provisioning a video link.");
      return;
    }
    setProvisioningVideo(true);
    setVideoNotice(null);
    try {
      const startIso = new Date(`${form.date}T${form.allDay ? "09:00" : form.startTime || "10:00"}:00`).toISOString();
      const endIso = new Date(
        `${form.endDate || form.date}T${form.allDay ? "10:00" : form.endTime || "11:00"}:00`
      ).toISOString();
      const diffMins = Math.max(
        15,
        Math.min(1440, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000) || 60)
      );

      const res = await api.post<{
        data?: {
          joinUrl?: string;
          providerName?: string;
          isSimulated?: boolean;
          readiness?: string;
        };
      }>("/api/calendar/conferencing/rooms", {
        providerId: selectedVideoProvider,
        title: form.title.trim(),
        startIso,
        durationMinutes: diffMins,
      });

      const room = res?.data;
      if (room?.joinUrl) {
        onChange({ ...form, meetingLink: room.joinUrl });
        if (room.isSimulated) {
          setVideoNotice({
            type: "info",
            text: `${room.providerName || selectedVideoProvider} is in planned preview mode (readiness: ${room.readiness || "planned"}). Link assigned without external OAuth sync.`,
          });
        } else {
          setVideoNotice({
            type: "info",
            text: `Live ${room.providerName || "Jitsi"} conferencing link attached.`,
          });
        }
      }
    } catch (err) {
      const e = err as CalendarErrorLike;
      const code = e?.response?.data?.code || e?.data?.code || e?.code;
      if (code === "PROVIDER_NOT_CONFIGURED") {
        setVideoNotice({
          type: "error",
          text:
            e?.message ||
            "Provider not configured or disabled for this workspace. Configure it in Meetings > Video Hub or switch to Jitsi Meet.",
        });
      } else {
        setVideoNotice({
          type: "error",
          text: e?.message || "Unable to provision video conferencing room.",
        });
      }
    } finally {
      setProvisioningVideo(false);
    }
  };

  return (
    <div className="space-y-3 py-2 text-xs">
      {/* Title */}
      <div>
        <Label className="text-xs font-medium" htmlFor={`cal-title-${mode}`}>
          Event Title *
        </Label>
        <Input
          id={`cal-title-${mode}`}
          placeholder="e.g. Executive Compensation Sync"
          value={form.title}
          onChange={(e) => onChange({ ...form, title: e.target.value })}
          className={cn("text-xs mt-1", fieldErrors.title && "border-destructive")}
          aria-invalid={Boolean(fieldErrors.title)}
        />
        {fieldErrors.title && <p className="text-[11px] text-destructive mt-1">{fieldErrors.title}</p>}
      </div>

      {/* Category & Visibility */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <Label className="text-xs font-medium">Category</Label>
          <Select value={form.category} onValueChange={(val) => onChange({ ...form, category: val })}>
            <SelectTrigger className="text-xs mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {availableCategories.map((c) => (
                <SelectItem key={c} value={c} className="text-xs">
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs font-medium flex items-center gap-1">
            <Globe className="size-3 text-primary" /> Visibility
          </Label>
          <Select
            value={form.visibility}
            onValueChange={(val) =>
              onChange({
                ...form,
                visibility: val as "private" | "team" | "organization",
              })
            }
          >
            <SelectTrigger className="text-xs mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="private">Private (Only me & invitees)</SelectItem>
              <SelectItem value="team">Team (Department & shared)</SelectItem>
              <SelectItem value="organization">Organization (All employees)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* All-Day Toggle & Dates */}
      <div className="p-2.5 rounded-lg border bg-muted/20 space-y-2.5">
        <div className="flex items-center justify-between">
          <Label htmlFor={`cal-allday-${mode}`} className="text-xs font-medium cursor-pointer">
            All-Day Event
          </Label>
          <Switch
            id={`cal-allday-${mode}`}
            checked={form.allDay}
            onCheckedChange={(checked) => onChange({ ...form, allDay: checked })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <Label className="text-[11px] text-muted-foreground font-semibold">Start Date *</Label>
            <Input
              type="date"
              min={minDateYmd}
              value={form.date}
              onChange={(e) => {
                const nextStart = e.target.value;
                onChange({
                  ...form,
                  date: nextStart,
                  endDate: form.endDate < nextStart ? nextStart : form.endDate,
                });
              }}
              className="text-xs mt-0.5"
            />
            {fieldErrors.date && <p className="text-[10px] text-destructive mt-0.5">{fieldErrors.date}</p>}
          </div>
          <div>
            <Label className="text-[11px] text-muted-foreground font-semibold">End Date *</Label>
            <Input
              type="date"
              min={form.date || minDateYmd}
              value={form.endDate || form.date}
              onChange={(e) => onChange({ ...form, endDate: e.target.value })}
              className="text-xs mt-0.5"
            />
            {fieldErrors.endDate && <p className="text-[10px] text-destructive mt-0.5">{fieldErrors.endDate}</p>}
          </div>
        </div>

        {!form.allDay && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <Label className="text-[11px] text-muted-foreground font-semibold">Start Time (12h)</Label>
              <TimeSelect12h
                value={form.startTime}
                onChange={(val) => onChange({ ...form, startTime: val })}
                aria-label="Start Time"
                className="mt-0.5"
              />
            </div>
            <div>
              <Label className="text-[11px] text-muted-foreground font-semibold">End Time (12h)</Label>
              <TimeSelect12h
                value={form.endTime}
                onChange={(val) => onChange({ ...form, endTime: val })}
                aria-label="End Time"
                className="mt-0.5"
              />
            </div>
            {fieldErrors.time && (
              <p className="col-span-full text-[10px] text-destructive">{fieldErrors.time}</p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
              <Globe className="size-3 text-primary" />
              Organization Timezone: <strong className="text-foreground">{form.timezone}</strong>
            </span>
            <button
              type="button"
              onClick={() => setShowTimezoneOverride((v) => !v)}
              className="text-[11px] text-primary hover:underline cursor-pointer font-medium"
            >
              {showTimezoneOverride ? "Done" : "Change"}
            </button>
          </div>
          {showTimezoneOverride && (
            <Select value={form.timezone} onValueChange={(val) => onChange({ ...form, timezone: val })}>
              <SelectTrigger className="text-xs mt-0.5" aria-label="Event Timezone">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-60">
                {timeZones.map((tz) => (
                  <SelectItem key={tz.value} value={tz.value} className="text-xs">
                    {tz.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {fieldErrors.timezone && (
            <p className="text-[10px] text-destructive mt-0.5">{fieldErrors.timezone}</p>
          )}
        </div>
      </div>

      {/* Location & Meeting Room */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <Label className="text-xs font-medium">Location (Optional)</Label>
          <Input
            placeholder="e.g. Boardroom B"
            value={form.location}
            onChange={(e) => onChange({ ...form, location: e.target.value })}
            className="text-xs mt-1"
          />
        </div>
        <div>
          <Label className="text-xs font-medium flex items-center gap-1">
            <Building2 className="size-3 text-primary" /> Meeting Room
          </Label>
          <Select
            value={form.roomId || "none"}
            onValueChange={(val) => onChange({ ...form, roomId: val === "none" ? "" : val })}
          >
            <SelectTrigger className="text-xs mt-1">
              <SelectValue placeholder="No room selected" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No room assigned</SelectItem>
              {dbRooms.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name} {r.capacity ? `(${r.capacity} seats)` : ""} {r.location ? `• ${r.location}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Video Conferencing Link & Honest Provisioning */}
      <div className="p-2.5 rounded-lg border bg-muted/15 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs font-medium flex items-center gap-1">
            <Video className="size-3.5 text-primary" /> Video Meeting Link
          </Label>
          {canGenerateVideoRoom && (
            <div className="flex items-center gap-1.5">
              <Select value={selectedVideoProvider} onValueChange={setSelectedVideoProvider}>
                <SelectTrigger className="h-7 text-[11px] w-[130px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {providerList.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      {p.name}
                      {p.id !== "jitsi" && (!p.configured || !p.enabled) ? " (Not Configured)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-[11px] px-2 cursor-pointer"
                onClick={handleProvisionVideo}
                disabled={provisioningVideo}
              >
                {provisioningVideo ? <Loader2 className="size-3 animate-spin" /> : "Attach Link"}
              </Button>
            </div>
          )}
        </div>
        <Input
          placeholder="Paste video call URL or attach workspace Jitsi room above"
          value={form.meetingLink}
          onChange={(e) => onChange({ ...form, meetingLink: e.target.value })}
          className="text-xs"
        />
        {videoNotice && (
          <p
            className={cn(
              "text-[11px] flex items-center gap-1",
              videoNotice.type === "error" ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"
            )}
          >
            <AlertCircle className="size-3 shrink-0" />
            <span>{videoNotice.text}</span>
          </p>
        )}
      </div>

      {/* Recurrence Controls + Live Preview */}
      <div className="border-t pt-2 space-y-2">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-medium flex items-center gap-1.5">
            <Repeat className="size-3.5 text-primary" /> Recurrence & Repeat Rules
          </Label>
          <span className="text-[10px] text-muted-foreground">RFC 5545 Series</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <Label className="text-[10px] text-muted-foreground uppercase font-semibold">Frequency</Label>
            <Select
              value={form.recurrenceFreq}
              onValueChange={(val) =>
                onChange({
                  ...form,
                  recurrenceFreq: val as CalendarFormDraftState["recurrenceFreq"],
                })
              }
            >
              <SelectTrigger className="text-xs mt-0.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Does not repeat</SelectItem>
                <SelectItem value="DAILY">Daily</SelectItem>
                <SelectItem value="WEEKLY">Weekly</SelectItem>
                <SelectItem value="MONTHLY">Monthly</SelectItem>
                <SelectItem value="YEARLY">Yearly</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {form.recurrenceFreq !== "none" && (
            <>
              <div>
                <Label className="text-[10px] text-muted-foreground uppercase font-semibold">Interval</Label>
                <Input
                  type="number"
                  min={1}
                  max={99}
                  value={form.recurrenceInterval}
                  onChange={(e) =>
                    onChange({
                      ...form,
                      recurrenceInterval: Math.max(1, Math.min(99, Number.parseInt(e.target.value, 10) || 1)),
                    })
                  }
                  className="text-xs mt-0.5"
                />
              </div>

              <div>
                <Label className="text-[10px] text-muted-foreground uppercase font-semibold">End Condition</Label>
                <Select
                  value={form.recurrenceEndType}
                  onValueChange={(val) =>
                    onChange({
                      ...form,
                      recurrenceEndType: val as CalendarFormDraftState["recurrenceEndType"],
                    })
                  }
                >
                  <SelectTrigger className="text-xs mt-0.5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="never">No end date</SelectItem>
                    <SelectItem value="until">Until date</SelectItem>
                    <SelectItem value="count">After N occurrences</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
        </div>

        {form.recurrenceFreq === "WEEKLY" && (
          <div>
            <Label className="text-[10px] text-muted-foreground uppercase font-semibold block mb-1">Repeat On</Label>
            <div className="flex gap-1 flex-wrap">
              {(["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const).map((day) => {
                const isSelected = form.recurrenceWeekdays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => {
                      const updated = isSelected
                        ? form.recurrenceWeekdays.filter((d) => d !== day)
                        : [...form.recurrenceWeekdays, day];
                      onChange({ ...form, recurrenceWeekdays: updated });
                    }}
                    className={cn(
                      "px-2 py-1 text-[10px] font-bold rounded cursor-pointer transition-colors",
                      isSelected
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {form.recurrenceFreq !== "none" && form.recurrenceEndType === "until" && (
          <div>
            <Label className="text-[10px] text-muted-foreground uppercase font-semibold">Repeat Until Date</Label>
            <Input
              type="date"
              min={form.date || todayDateStr}
              value={form.recurrenceUntil}
              onChange={(e) => onChange({ ...form, recurrenceUntil: e.target.value })}
              className="text-xs mt-0.5"
            />
          </div>
        )}

        {form.recurrenceFreq !== "none" && form.recurrenceEndType === "count" && (
          <div>
            <Label className="text-[10px] text-muted-foreground uppercase font-semibold">Number of Occurrences</Label>
            <Input
              type="number"
              min={1}
              max={500}
              value={form.recurrenceCount}
              onChange={(e) =>
                onChange({
                  ...form,
                  recurrenceCount: Math.max(1, Math.min(500, Number.parseInt(e.target.value, 10) || 10)),
                })
              }
              className="text-xs mt-0.5"
            />
          </div>
        )}

        {fieldErrors.recurrence && (
          <p className="text-[11px] text-destructive">{fieldErrors.recurrence}</p>
        )}

        {form.recurrenceFreq !== "none" && (
          <div className="space-y-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRecurrencePreview}
              disabled={previewLoading}
              className="h-7 text-[11px] gap-1.5 cursor-pointer"
            >
              {previewLoading ? <Loader2 className="size-3 animate-spin" /> : <Eye className="size-3" />}
              Preview Occurrences
            </Button>
            {previewError && <p className="text-[10px] text-destructive">{previewError}</p>}
            {previewOccurrences.length > 0 && (
              <div className="p-2 rounded bg-muted/40 border space-y-1">
                <p className="text-[10px] font-semibold text-muted-foreground">
                  Next {previewOccurrences.length} server-verified dates ({form.timezone}):
                </p>
                <div className="flex flex-wrap gap-1">
                  {previewOccurrences.map((occ, idx) => (
                    <Badge key={idx} variant="secondary" className="text-[10px]">
                      {format(new Date(occ.startDate), "MMM d, yyyy")}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Description */}
      <div>
        <Label className="text-xs font-medium">Description</Label>
        <Textarea
          value={form.description}
          onChange={(e) => onChange({ ...form, description: e.target.value })}
          placeholder="Optional notes or agenda..."
          className="text-xs mt-1 h-16"
        />
      </div>

      {/* Attendees & Sharing */}
      {showInlineShares && (
        <div className="border-t pt-2 space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <Share2 className="size-3.5 text-primary" /> Invite & Share With Employees
            </Label>
            <span className="text-[10px] text-muted-foreground">{form.shares.length} selected</span>
          </div>
          <OrganizationMemberSelector
            value={form.shares.map((s) => ({
              recipientId: s.userId,
              permission: s.permission,
              name: s.name,
              email: s.email,
            }))}
            onChange={(nextShares) =>
              onChange({
                ...form,
                shares: nextShares.map((ns) => ({
                  userId: ns.recipientId,
                  permission: ns.permission,
                  name: ns.name,
                  email: ns.email,
                })),
              })
            }
          />
        </div>
      )}

      {/* Proactive Availability / Conflict Pre-check */}
      <div className="border-t pt-2 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">
            Verify attendee & room availability before saving
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCheckConflicts}
            disabled={conflictLoading}
            className="h-7 text-[11px] gap-1.5 cursor-pointer"
          >
            {conflictLoading ? <Loader2 className="size-3 animate-spin" /> : <CalendarCheck className="size-3" />}
            Check Conflicts
          </Button>
        </div>

        {conflictCheckedClean && (
          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
            <CheckCircle2 className="size-3.5" /> No attendee or meeting room conflicts found for this slot.
          </p>
        )}

        {proactiveConflicts && (
          <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-1 text-[11px]">
            <p className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1">
              <AlertCircle className="size-3.5" /> Conflicts Detected
            </p>
            {proactiveConflicts.attendeeConflicts?.map((c, i) => (
              <p key={`ac-${i}`}>
                • {c.attendeeName || "Attendee"}: {c.conflictingEventTitle || c.reason || "Busy"}{" "}
                {c.conflictingEventTime ? `(${c.conflictingEventTime})` : ""}
              </p>
            ))}
            {proactiveConflicts.roomConflicts?.map((c, i) => (
              <p key={`rc-${i}`} className="text-destructive">
                • Room {c.roomName || ""}: {c.conflictingEventTitle || c.conflictingTitle || "Booked"}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Multi-Reminder Editor */}
      <ReminderSectionEditor
        reminders={form.reminders}
        onChange={(rems) => onChange({ ...form, reminders: rems })}
        eventDate={form.date}
        eventStartTime={form.startTime}
        errorText={fieldErrors.reminders}
      />
    </div>
  );
}

interface CalendarCreateEventModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: CalendarFormDraftState;
  onChange: (next: CalendarFormDraftState) => void;
  availableCategories: string[];
  dbRooms: CalendarRoom[];
  todayDateStr: string;
  tenantTimeZone?: string | null;
  isSubmitting: boolean;
  onSubmit: () => void;
}

export function CalendarCreateEventModal({
  open,
  onOpenChange,
  form,
  onChange,
  availableCategories,
  dbRooms,
  todayDateStr,
  tenantTimeZone,
  isSubmitting,
  onSubmit,
}: CalendarCreateEventModalProps) {
  const [submittedOnce, setSubmittedOnce] = useState(false);

  const errors = useMemo(() => {
    if (!submittedOnce) return {};
    return validateCalendarEventDraft({
      title: form.title,
      date: form.date,
      endDate: form.endDate || form.date,
      startTime: form.startTime,
      endTime: form.endTime,
      allDay: form.allDay,
      timezone: form.timezone,
      minDateYmd: todayDateStr,
      recurrenceFreq: form.recurrenceFreq,
      recurrenceEndType: form.recurrenceEndType,
      recurrenceUntil: form.recurrenceUntil,
      recurrenceCount: form.recurrenceCount,
      reminders: form.reminders,
    });
  }, [submittedOnce, form, todayDateStr]);

  const handleSave = () => {
    setSubmittedOnce(true);
    const currentErrors = validateCalendarEventDraft({
      title: form.title,
      date: form.date,
      endDate: form.endDate || form.date,
      startTime: form.startTime,
      endTime: form.endTime,
      allDay: form.allDay,
      timezone: form.timezone,
      minDateYmd: todayDateStr,
      recurrenceFreq: form.recurrenceFreq,
      recurrenceEndType: form.recurrenceEndType,
      recurrenceUntil: form.recurrenceUntil,
      recurrenceCount: form.recurrenceCount,
      reminders: form.reminders,
    });
    if (Object.keys(currentErrors).length > 0) {
      const firstMsg = Object.values(currentErrors)[0];
      if (firstMsg) toast.error(firstMsg);
      return;
    }
    onSubmit();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setSubmittedOnce(false);
        onOpenChange(next);
      }}
    >
      <DialogContent className="w-[94vw] sm:max-w-lg max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <CalendarCheck className="size-4 text-primary" /> Schedule Calendar Event
          </DialogTitle>
          <DialogDescription className="text-xs">
            Create an event, configure timezone/recurrence rules, check room availability, and invite team members.
          </DialogDescription>
        </DialogHeader>

        <CalendarEventFormFields
          mode="create"
          form={form}
          onChange={onChange}
          availableCategories={availableCategories}
          dbRooms={dbRooms}
          todayDateStr={todayDateStr}
          tenantTimeZone={tenantTimeZone}
          minDateYmd={todayDateStr}
          fieldErrors={errors}
        />

        <DialogFooter
          data-testid="dialog-footer"
          className="sticky bottom-0 bg-background/95 backdrop-blur-xs pt-3 pb-1 -mx-4 sm:-mx-6 px-4 sm:px-6 border-t border-border/50 gap-2 flex-col-reverse sm:flex-row"
        >
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
            onClick={handleSave}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Saving..." : "Save Event"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
