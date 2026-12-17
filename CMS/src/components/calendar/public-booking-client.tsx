"use client";

import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import { API_BASE } from "@/lib/api";
import {
  resolveEffectiveTimeZone,
  getSelectableTimeZones,
  getDateKeyInTimeZone,
  formatTimeInTimeZone,
  formatTimeHm12h,
  formatDateLongInTimeZone,
  validatePublicBookingForm,
} from "@/lib/calendar-helpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import {
  Calendar as CalendarIcon,
  Clock,
  Globe,
  Video,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  XCircle,
  UserCheck,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import { format, addMonths, subMonths, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval } from "date-fns";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export interface PublicBookingMetadata {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  hostName?: string | null;
  timezone: string;
  durationMinutes: number;
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  maxBookingsPerDay?: number | null;
  conferenceProvider?: string | null;
  weeklyAvailability?: Record<string, Array<{ start: string; end: string }>>;
  isActive: boolean;
  workspaceName?: string | null;
  workspaceLogoUrl?: string | null;
}

export interface PublicSlotItem {
  startTime: string;
  endTime: string;
  startIso?: string;
  endIso?: string;
}

export interface PublicSlotsPayload {
  bookingTypeId: string;
  slug: string;
  dateYmd: string;
  weekday: string;
  timezone: string;
  durationMinutes: number;
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  maxBookingsPerDay?: number | null;
  confirmedCount: number;
  dailyLimitReached: boolean;
  remainingCapacity?: number | null;
  slots: PublicSlotItem[];
}

export interface PublicBookingConfirmation {
  booking: {
    id: string;
    bookingTypeId?: string;
    dateYmd: string;
    startTime: string;
    endTime: string;
    timezone: string;
    inviteeName: string;
    inviteeEmail: string;
    notes?: string | null;
    status: string;
    conferenceProvider?: string | null;
    joinUrl?: string | null;
  };
  joinUrl?: string | null;
  roomCode?: string | null;
  passcode?: string | null;
  cancelToken?: string | null;
  ics?: string | null;
}

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

async function publicFetchJson<T>(
  subpath: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; code?: string; error?: string; data?: T }> {
  const cleanBase = (API_BASE || "/api").replace(/\/+$/, "");
  const cleanSub = subpath.startsWith("/") ? subpath : `/${subpath}`;
  const url = cleanBase.endsWith("/api") ? `${cleanBase}${cleanSub}` : `${cleanBase}/api${cleanSub}`;

  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
    });
    const body = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      code?: string;
      error?: string;
      data?: T;
    };
    return {
      ok: res.ok && body?.success !== false,
      status: res.status,
      code: body?.code,
      error: body?.error,
      data: body?.data,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      error: err instanceof Error ? err.message : "Network error while contacting booking service",
    };
  }
}

export function PublicBookingClient({
  tenantId,
  slug,
  initialCancelToken,
}: {
  tenantId: string;
  slug: string;
  initialCancelToken?: string;
}) {
  const [meta, setMeta] = useState<PublicBookingMetadata | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState<{ status: number; message: string } | null>(null);

  const [displayMonth, setDisplayMonth] = useState<Date>(() => new Date());
  const [selectedDateYmd, setSelectedDateYmd] = useState<string>("");
  const [visitorTzOverride, setVisitorTzOverride] = useState<string>("");

  const [slotsPayload, setSlotsPayload] = useState<PublicSlotsPayload | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<PublicSlotItem | null>(null);

  const [inviteeName, setInviteeName] = useState("");
  const [inviteeEmail, setInviteeEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [formErrors, setFormErrors] = useState<{
    dateYmd?: string;
    startTime?: string;
    inviteeName?: string;
    inviteeEmail?: string;
  }>({});
  const [submitBanner, setSubmitBanner] = useState<{ tone: "conflict" | "error"; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const [confirmation, setConfirmation] = useState<PublicBookingConfirmation | null>(null);

  // Cancellation state (either from confirmation card or direct ?cancelToken= URL)
  const [manualCancelToken, setManualCancelToken] = useState<string>(initialCancelToken || "");
  const [cancelReason, setCancelReason] = useState("");
  const [cancelDialogOpen, setCancelDialogOpen] = useState(Boolean(initialCancelToken));
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelOutcome, setCancelOutcome] = useState<{
    cancelled: boolean;
    alreadyCancelled?: boolean;
    slotReleased?: boolean;
    message?: string;
  } | null>(null);

  const hostTimezone = useMemo(
    () => resolveEffectiveTimeZone(meta?.timezone, "UTC"),
    [meta?.timezone]
  );

  const visitorTimeZone = useMemo(
    () => resolveEffectiveTimeZone(visitorTzOverride || null, hostTimezone),
    [visitorTzOverride, hostTimezone]
  );

  const timeZoneOptions = useMemo(
    () => getSelectableTimeZones(visitorTimeZone, hostTimezone),
    [visitorTimeZone, hostTimezone]
  );

  const todayInHostTz = useMemo(
    () => getDateKeyInTimeZone(new Date(), hostTimezone, false),
    [hostTimezone]
  );

  const loadSlotsForDate = useCallback(
    async (dateYmd: string) => {
      if (!dateYmd) return;
      setSlotsLoading(true);
      setSlotsError(null);
      setSelectedSlot(null);
      const res = await publicFetchJson<PublicSlotsPayload>(
        `/calendar/public/bookings/${encodeURIComponent(tenantId)}/${encodeURIComponent(slug)}/slots?date=${encodeURIComponent(dateYmd)}`
      );
      if (res.ok && res.data) {
        setSlotsPayload(res.data);
      } else {
        setSlotsPayload(null);
        setSlotsError(res.error || "Unable to load available time slots for this date.");
      }
      setSlotsLoading(false);
    },
    [tenantId, slug]
  );

  useEffect(() => {
    let active = true;
    const run = async () => {
      setMetaLoading(true);
      setMetaError(null);
      const res = await publicFetchJson<PublicBookingMetadata>(
        `/calendar/public/bookings/${encodeURIComponent(tenantId)}/${encodeURIComponent(slug)}`
      );
      if (!active) return;

      if (res.ok && res.data) {
        setMeta(res.data);
        const tz = resolveEffectiveTimeZone(res.data.timezone, "UTC");
        const todayYmd = getDateKeyInTimeZone(new Date(), tz, false);
        // Find first date within 14 days that has availability rules
        const avail = res.data.weeklyAvailability || {};
        let pickedYmd = todayYmd;
        for (let offset = 0; offset < 14; offset++) {
          const probe = new Date(Date.now() + offset * 86400000);
          const candidateYmd = getDateKeyInTimeZone(probe, tz, false);
          const weekdayIdx = new Date(`${candidateYmd}T12:00:00Z`).getUTCDay();
          const dayKey = WEEKDAY_KEYS[weekdayIdx];
          if (Array.isArray(avail[dayKey]) && avail[dayKey].length > 0) {
            pickedYmd = candidateYmd;
            break;
          }
        }
        setSelectedDateYmd(pickedYmd);
        void loadSlotsForDate(pickedYmd);
      } else {
        setMetaError({
          status: res.status,
          message:
            res.status === 404
              ? "This booking page does not exist or is no longer active."
              : res.status === 403
                ? "This workspace is currently unavailable for public bookings."
                : res.error || "Failed to load booking details.",
        });
      }
      setMetaLoading(false);
    };
    void run();
    return () => {
      active = false;
    };
  }, [tenantId, slug, loadSlotsForDate]);

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(displayMonth), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(displayMonth), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [displayMonth]);

  const isDateAvailableByRule = useCallback(
    (ymd: string) => {
      if (ymd < todayInHostTz) return false;
      const avail = meta?.weeklyAvailability;
      if (!avail) return true;
      const weekdayIdx = new Date(`${ymd}T12:00:00Z`).getUTCDay();
      const dayKey = WEEKDAY_KEYS[weekdayIdx];
      return Array.isArray(avail[dayKey]) && avail[dayKey].length > 0;
    },
    [meta?.weeklyAvailability, todayInHostTz]
  );

  const handleSelectDate = (ymd: string) => {
    if (!isDateAvailableByRule(ymd)) return;
    setSelectedDateYmd(ymd);
    setSubmitBanner(null);
    setFormErrors({});
    void loadSlotsForDate(ymd);
  };

  const formatSlotForVisitor = (slot: PublicSlotItem) => {
    if (!slot.startIso || !slot.endIso) {
      return `${formatTimeHm12h(slot.startTime)} – ${formatTimeHm12h(slot.endTime)}`;
    }
    const startStr = formatTimeInTimeZone(slot.startIso, visitorTimeZone) || formatTimeHm12h(slot.startTime);
    const endStr = formatTimeInTimeZone(slot.endIso, visitorTimeZone) || formatTimeHm12h(slot.endTime);
    return `${startStr} – ${endStr}`;
  };

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;

    const validation = validatePublicBookingForm({
      dateYmd: selectedDateYmd,
      startTime: selectedSlot?.startTime || "",
      inviteeName,
      inviteeEmail,
    });
    if (Object.keys(validation).length > 0) {
      setFormErrors(validation);
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    setFormErrors({});
    setSubmitBanner(null);

    try {
      const res = await publicFetchJson<PublicBookingConfirmation>(
        `/calendar/public/bookings/${encodeURIComponent(tenantId)}/${encodeURIComponent(slug)}/book`,
        {
          method: "POST",
          body: JSON.stringify({
            dateYmd: selectedDateYmd,
            startTime: selectedSlot?.startTime,
            inviteeName: inviteeName.trim(),
            inviteeEmail: inviteeEmail.trim().toLowerCase(),
            notes: notes.trim() || undefined,
          }),
        }
      );

      if (res.ok && res.data?.booking) {
        setConfirmation(res.data);
        if (res.data.cancelToken) {
          setManualCancelToken(res.data.cancelToken);
        }
        toast.success("Appointment confirmed.");
      } else if (res.status === 409) {
        setSubmitBanner({
          tone: "conflict",
          message:
            res.error ||
            "That time slot was just reserved or conflicts with the host's calendar. Available slots have been refreshed.",
        });
        await loadSlotsForDate(selectedDateYmd);
      } else if (res.status === 422 && res.code === "PROVIDER_NOT_CONFIGURED") {
        setSubmitBanner({
          tone: "error",
          message:
            res.error ||
            "Conferencing provider is not configured for this workspace. Please contact the organizer.",
        });
      } else {
        setSubmitBanner({
          tone: "error",
          message: res.error || "Unable to complete booking. Please try again.",
        });
        if (res.status === 400) {
          await loadSlotsForDate(selectedDateYmd);
        }
      }
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleDownloadIcs = () => {
    if (!confirmation?.ics) return;
    const blob = new Blob([confirmation.ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-${confirmation.booking.dateYmd}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleConfirmCancellation = async () => {
    const tokenToUse = (manualCancelToken || confirmation?.cancelToken || "").trim();
    if (!tokenToUse) {
      toast.error("Cancellation token is missing.");
      return;
    }
    setIsCancelling(true);
    try {
      const res = await publicFetchJson<{
        alreadyCancelled?: boolean;
        slotReleased?: boolean;
      }>(`/calendar/public/bookings/${encodeURIComponent(tenantId)}/cancel/${encodeURIComponent(tokenToUse)}`, {
        method: "POST",
        body: JSON.stringify({
          reason: cancelReason.trim() || "Cancelled by invitee via public booking portal",
        }),
      });
      if (res.ok) {
        setCancelOutcome({
          cancelled: true,
          alreadyCancelled: Boolean(res.data?.alreadyCancelled),
          slotReleased: Boolean(res.data?.slotReleased),
          message: res.data?.alreadyCancelled
            ? "This appointment was already cancelled."
            : "Your appointment has been cancelled and the slot has been released.",
        });
        setCancelDialogOpen(false);
        if (confirmation?.booking) {
          setConfirmation({
            ...confirmation,
            booking: { ...confirmation.booking, status: "cancelled" },
          });
        }
        toast.success("Appointment cancelled.");
      } else {
        toast.error(res.error || "Invalid or expired cancellation token.");
      }
    } finally {
      setIsCancelling(false);
    }
  };

  if (metaLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border bg-card p-6 lg:col-span-4">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
          <div className="space-y-4 rounded-2xl border bg-card p-6 lg:col-span-8">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (metaError || !meta) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-lg items-center justify-center px-4 py-12">
        <div className="w-full rounded-2xl border bg-card p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold text-foreground">Booking Unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {metaError?.message || "This scheduling page could not be found."}
          </p>
        </div>
      </div>
    );
  }

  const conferenceJoinUrl = confirmation?.joinUrl || confirmation?.booking?.joinUrl || null;

  return (
    <div className="min-h-screen bg-muted/20 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Top brand bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-5 py-4 shadow-sm">
          <div className="flex items-center gap-3">
            {meta.workspaceLogoUrl ? (
              <Image
                src={meta.workspaceLogoUrl}
                alt={meta.workspaceName || "Workspace logo"}
                width={36}
                height={36}
                unoptimized
                className="h-9 w-9 rounded-lg border object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary font-semibold text-sm">
                {(meta.workspaceName || meta.title || "M").slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-sm font-semibold text-foreground">
                {meta.workspaceName || "Workspace Scheduling"}
              </p>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Verified public booking portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-muted-foreground" />
            <Select value={visitorTimeZone} onValueChange={setVisitorTzOverride}>
              <SelectTrigger className="h-8 w-[220px] text-xs" aria-label="Display timezone">
                <SelectValue placeholder="Display timezone" />
              </SelectTrigger>
              <SelectContent>
                {timeZoneOptions.map((tz) => (
                  <SelectItem key={tz.value} value={tz.value} className="text-xs">
                    {tz.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Cancel-token outcome banner */}
        {cancelOutcome?.cancelled && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Appointment Cancelled</p>
              <p className="text-xs mt-0.5">{cancelOutcome.message}</p>
            </div>
          </div>
        )}

        {/* Confirmation Screen */}
        {confirmation ? (
          <div className="rounded-2xl border bg-card p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
                    confirmation.booking.status === "cancelled"
                      ? "bg-muted text-muted-foreground"
                      : "bg-emerald-100 text-emerald-700"
                  )}
                >
                  {confirmation.booking.status === "cancelled" ? (
                    <XCircle className="h-6 w-6" />
                  ) : (
                    <CheckCircle2 className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <Badge variant={confirmation.booking.status === "cancelled" ? "secondary" : "default"}>
                    {confirmation.booking.status === "cancelled" ? "Cancelled" : "Confirmed"}
                  </Badge>
                  <h1 className="mt-1.5 text-xl font-bold text-foreground">{meta.title}</h1>
                  <p className="text-sm text-muted-foreground">
                    Booked by {confirmation.booking.inviteeName} ({confirmation.booking.inviteeEmail})
                  </p>
                </div>
              </div>

              {confirmation.ics && confirmation.booking.status !== "cancelled" && (
                <Button type="button" variant="outline" size="sm" onClick={handleDownloadIcs}>
                  <Download className="mr-1.5 h-4 w-4" />
                  Download .ics
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-xl border bg-muted/20 p-4 sm:grid-cols-3 text-sm">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Date</p>
                <p className="mt-0.5 font-semibold">
                  {formatDateLongInTimeZone(
                    `${confirmation.booking.dateYmd}T12:00:00Z`,
                    confirmation.booking.timezone
                  )}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground">Time ({confirmation.booking.timezone})</p>
                <p className="mt-0.5 font-semibold">
                  {formatTimeHm12h(confirmation.booking.startTime)} – {formatTimeHm12h(confirmation.booking.endTime)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground">Host</p>
                <p className="mt-0.5 font-semibold">{meta.hostName || "Assigned Team Host"}</p>
              </div>
            </div>

            {conferenceJoinUrl ? (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-2">
                <p className="text-sm font-semibold text-indigo-950 flex items-center gap-2">
                  <Video className="h-4 w-4 text-indigo-600" />
                  Video Meeting Room Ready
                </p>
                <a
                  href={conferenceJoinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 underline break-all"
                >
                  {conferenceJoinUrl}
                </a>
                {(confirmation.roomCode || confirmation.passcode) && (
                  <p className="text-xs text-indigo-900">
                    {confirmation.roomCode ? `Room Code: ${confirmation.roomCode} ` : ""}
                    {confirmation.passcode ? `Passcode: ${confirmation.passcode}` : ""}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">
                No external conferencing URL was returned by the server for this booking.
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              {confirmation.cancelToken && (
                <p className="text-xs text-muted-foreground">
                  Cancellation Reference: <code className="rounded bg-muted px-1.5 py-0.5">{confirmation.cancelToken}</code>
                </p>
              )}
              <div className="flex items-center gap-2">
                {confirmation.booking.status !== "cancelled" && confirmation.cancelToken && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setCancelDialogOpen(true)}
                  >
                    Cancel Appointment
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setConfirmation(null);
                    setSelectedSlot(null);
                    void loadSlotsForDate(selectedDateYmd);
                  }}
                >
                  Book Another Slot
                </Button>
              </div>
            </div>
          </div>
        ) : (
          /* Main Two-Column Booking Flow */
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Sidebar: Booking Type Details */}
            <div className="space-y-5 rounded-2xl border bg-card p-6 shadow-sm lg:col-span-4">
              <div>
                <Badge variant="outline" className="mb-2">
                  {meta.durationMinutes} min session
                </Badge>
                <h1 className="text-xl font-bold text-foreground">{meta.title}</h1>
                {meta.hostName && (
                  <p className="mt-1 text-sm text-muted-foreground flex items-center gap-1.5">
                    <UserCheck className="h-4 w-4 text-primary" />
                    Hosted by {meta.hostName}
                  </p>
                )}
              </div>

              {meta.description && (
                <p className="text-sm leading-relaxed text-muted-foreground">{meta.description}</p>
              )}

              <div className="space-y-2.5 border-t pt-4 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-primary" />
                  <span>
                    Duration: <strong className="text-foreground">{meta.durationMinutes} minutes</strong>
                    {(meta.bufferBeforeMinutes || meta.bufferAfterMinutes) ? (
                      <>
                        {" "}
                        (+{meta.bufferBeforeMinutes || 0}m / +{meta.bufferAfterMinutes || 0}m buffer)
                      </>
                    ) : null}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 shrink-0 text-primary" />
                  <span>
                    Host timezone: <strong className="text-foreground">{hostTimezone}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Video className="h-4 w-4 shrink-0 text-primary" />
                  <span>
                    Conferencing:{" "}
                    <strong className="text-foreground uppercase">
                      {meta.conferenceProvider || "jitsi"}
                    </strong>
                  </span>
                </div>
                {typeof meta.maxBookingsPerDay === "number" && (
                  <div className="flex items-center gap-2">
                    <CalendarIcon className="h-4 w-4 shrink-0 text-primary" />
                    <span>Daily capacity: up to {meta.maxBookingsPerDay} bookings/day</span>
                  </div>
                )}
              </div>

              {manualCancelToken && (
                <div className="rounded-xl border bg-muted/30 p-3 space-y-2">
                  <p className="text-xs font-medium text-foreground">Manage existing booking</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => setCancelDialogOpen(true)}
                  >
                    Cancel via Reference Token
                  </Button>
                </div>
              )}
            </div>

            {/* Right Main Panel: Calendar + Slots + Visitor Form */}
            <div className="space-y-6 rounded-2xl border bg-card p-6 shadow-sm lg:col-span-8">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                {/* Date Picker Grid */}
                <div className="md:col-span-7 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-foreground">1. Select a Date</h2>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label="Previous month"
                        onClick={() => setDisplayMonth((d) => subMonths(d, 1))}
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span className="min-w-[115px] text-center text-xs font-semibold">
                        {format(displayMonth, "MMMM yyyy")}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label="Next month"
                        onClick={() => setDisplayMonth((d) => addMonths(d, 1))}
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
                    {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                      <div key={d} className="py-1">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {calendarDays.map((dayObj) => {
                      const ymd = format(dayObj, "yyyy-MM-dd");
                      const inCurrentMonth = dayObj.getMonth() === displayMonth.getMonth();
                      const available = isDateAvailableByRule(ymd);
                      const isSelected = ymd === selectedDateYmd;

                      return (
                        <button
                          key={ymd}
                          type="button"
                          disabled={!available}
                          onClick={() => handleSelectDate(ymd)}
                          aria-label={ymd}
                          aria-pressed={isSelected}
                          className={cn(
                            "h-9 rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            !inCurrentMonth && "opacity-40",
                            isSelected
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : available
                                ? "bg-primary/10 text-foreground hover:bg-primary/20"
                                : "cursor-not-allowed text-muted-foreground/40 line-through"
                          )}
                        >
                          {dayObj.getDate()}
                        </button>
                      );
                    })}
                  </div>
                  {formErrors.dateYmd && (
                    <p className="text-xs text-rose-600">{formErrors.dateYmd}</p>
                  )}
                </div>

                {/* Slot Picker */}
                <div className="md:col-span-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-foreground">2. Select a Time</h2>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      aria-label="Refresh available slots"
                      onClick={() => void loadSlotsForDate(selectedDateYmd)}
                    >
                      <RefreshCw className={cn("h-3.5 w-3.5", slotsLoading && "animate-spin")} />
                    </Button>
                  </div>

                  <p className="text-[11px] text-muted-foreground">
                    Showing in <strong>{visitorTimeZone}</strong>
                    {slotsPayload && typeof slotsPayload.remainingCapacity === "number" ? (
                      <> • {slotsPayload.remainingCapacity} remaining today</>
                    ) : null}
                  </p>

                  {slotsLoading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-9 w-full rounded-lg" />
                      <Skeleton className="h-9 w-full rounded-lg" />
                      <Skeleton className="h-9 w-full rounded-lg" />
                    </div>
                  ) : slotsError ? (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                      {slotsError}
                    </div>
                  ) : slotsPayload?.dailyLimitReached ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                      Daily booking capacity reached for {selectedDateYmd}. Please choose another date.
                    </div>
                  ) : !slotsPayload || slotsPayload.slots.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                      No open time slots on {selectedDateYmd}.
                    </div>
                  ) : (
                    <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
                      {slotsPayload.slots.map((slot) => {
                        const isPicked =
                          selectedSlot?.startTime === slot.startTime &&
                          selectedSlot?.endTime === slot.endTime;
                        return (
                          <button
                            key={`${slot.startTime}-${slot.endTime}`}
                            type="button"
                            onClick={() => {
                              setSelectedSlot(slot);
                              setFormErrors((prev) => ({ ...prev, startTime: undefined }));
                              setSubmitBanner(null);
                            }}
                            aria-pressed={isPicked}
                            className={cn(
                              "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors",
                              isPicked
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-background hover:border-primary/60 hover:bg-primary/5"
                            )}
                          >
                            <span>{formatSlotForVisitor(slot)}</span>
                            <span className={cn("text-[10px]", isPicked ? "opacity-90" : "text-muted-foreground")}>
                              {hostTimezone !== visitorTimeZone ? `${formatTimeHm12h(slot.startTime)} ${hostTimezone.split("/").pop()}` : "Open"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {formErrors.startTime && (
                    <p className="text-xs text-rose-600">{formErrors.startTime}</p>
                  )}
                </div>
              </div>

              {/* Invitee Details Form */}
              <form onSubmit={handleBookSubmit} className="space-y-4 border-t pt-5">
                <h2 className="text-sm font-semibold text-foreground">3. Your Details</h2>

                {submitBanner && (
                  <div
                    role="alert"
                    className={cn(
                      "rounded-lg border p-3 text-xs flex items-start gap-2",
                      submitBanner.tone === "conflict"
                        ? "border-amber-200 bg-amber-50 text-amber-900"
                        : "border-rose-200 bg-rose-50 text-rose-900"
                    )}
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{submitBanner.message}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="booking-invitee-name" className="text-xs font-medium text-foreground">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      id="booking-invitee-name"
                      value={inviteeName}
                      onChange={(e) => {
                        setInviteeName(e.target.value);
                        setFormErrors((p) => ({ ...p, inviteeName: undefined }));
                      }}
                      placeholder="Alex Johnson"
                      aria-invalid={Boolean(formErrors.inviteeName)}
                    />
                    {formErrors.inviteeName && (
                      <p className="text-xs text-rose-600">{formErrors.inviteeName}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="booking-invitee-email" className="text-xs font-medium text-foreground">
                      Work Email <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      id="booking-invitee-email"
                      type="email"
                      value={inviteeEmail}
                      onChange={(e) => {
                        setInviteeEmail(e.target.value);
                        setFormErrors((p) => ({ ...p, inviteeEmail: undefined }));
                      }}
                      placeholder="alex@company.com"
                      aria-invalid={Boolean(formErrors.inviteeEmail)}
                    />
                    {formErrors.inviteeEmail && (
                      <p className="text-xs text-rose-600">{formErrors.inviteeEmail}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="booking-notes" className="text-xs font-medium text-foreground">
                    Agenda or Notes (optional)
                  </label>
                  <Textarea
                    id="booking-notes"
                    rows={2}
                    maxLength={500}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Share anything helpful for the host before your meeting..."
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-muted-foreground">
                    {selectedSlot
                      ? `Selected: ${selectedDateYmd} at ${formatSlotForVisitor(selectedSlot)} (${visitorTimeZone})`
                      : "Select an available date and time slot above to confirm."}
                  </p>
                  <Button type="submit" disabled={isSubmitting || !selectedSlot}>
                    {isSubmitting ? "Confirming..." : "Confirm Booking"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Token Cancellation Confirmation */}
      <ConfirmationDialog
        open={cancelDialogOpen}
        onOpenChange={setCancelDialogOpen}
        title="Cancel Appointment"
        description={
          manualCancelToken
            ? `Are you sure you want to cancel your appointment using reference token ${manualCancelToken}? The slot will be released immediately.`
            : "Enter your cancellation reference token to release your booked slot."
        }
        confirmLabel={isCancelling ? "Cancelling..." : "Confirm Cancellation"}
        variant="destructive"
        isLoading={isCancelling}
        onConfirm={handleConfirmCancellation}
      >
        <div className="space-y-2 py-2">
          <Input
            value={manualCancelToken}
            onChange={(e) => setManualCancelToken(e.target.value)}
            placeholder="Cancellation token"
            aria-label="Cancellation token"
          />
          <Textarea
            rows={2}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Optional cancellation reason"
            aria-label="Cancellation reason"
          />
        </div>
      </ConfirmationDialog>
    </div>
  );
}
