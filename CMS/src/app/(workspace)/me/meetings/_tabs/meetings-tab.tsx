"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { useSession, useCurrentProfile } from "@/lib/session";
import { useWorkspaceSettings } from "@/context/workspace-settings-context";
import {
  resolveEffectiveTimeZone,
  formatDateLongInTimeZone,
  formatTimeInTimeZone,
} from "@/lib/calendar-helpers";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/system-states/empty-state";
import {
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Video,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Search,
  CheckSquare,
  ExternalLink,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";

interface EssMeetingAttendee {
  rsvpStatus?: string | null;
  respondedAt?: string | null;
}

interface EssMeetingRecord {
  id: string;
  title: string;
  description?: string | null;
  startTime: string;
  endTime: string;
  location?: string | null;
  meetingUrl?: string | null;
  agenda?: string | null;
  status: string;
  organizerId?: string;
  organizer?: {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  room?: {
    id: string;
    name: string;
    location?: string | null;
  } | null;
  type?: {
    id: string;
    name: string;
  } | null;
  attendees?: EssMeetingAttendee[];
}

function getOrganizerDisplay(org?: EssMeetingRecord["organizer"]) {
  if (!org) return "Organizer";
  return `${org.firstName || ""} ${org.lastName || ""}`.trim() || "Organizer";
}

function RsvpBadge({ status }: { status?: string | null }) {
  const s = (status || "pending").toLowerCase();
  if (s === "accepted") return <Badge variant="success">Accepted</Badge>;
  if (s === "declined") return <Badge variant="destructive">Declined</Badge>;
  if (s === "tentative") return <Badge variant="warning">Tentative</Badge>;
  return <Badge variant="secondary">Pending RSVP</Badge>;
}

export default function EmployeeMeetingsPage() {
  const queryClient = useQueryClient();
  const { user } = useSession();
  const profile = useCurrentProfile(user);
  const { tenant: wsTenant, system: wsSystem } = useWorkspaceSettings();

  const activeTimezone = useMemo(
    () =>
      resolveEffectiveTimeZone(
        profile.data?.tenant?.timezone || wsSystem?.defaultTimezone || wsTenant?.timezone,
        "UTC"
      ),
    [profile.data?.tenant?.timezone, wsSystem?.defaultTimezone, wsTenant?.timezone]
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [rsvpFilter, setRsvpFilter] = useState<string>("all");
  const [timeScope, setTimeScope] = useState<"upcoming" | "past" | "all">("upcoming");

  const [rsvpModalTarget, setRsvpModalTarget] = useState<{
    meeting: EssMeetingRecord;
    rsvpStatus: "accepted" | "declined" | "tentative";
  } | null>(null);
  const [rsvpNotes, setRsvpNotes] = useState("");

  const {
    data: meetings = [],
    isLoading,
    error,
    refetch,
  } = useQuery<EssMeetingRecord[]>({
    queryKey: ["ess-my-meetings"],
    queryFn: async () => {
      const res = await api.get("/v1/me/meetings");
      return unwrapArray<EssMeetingRecord>(res);
    },
  });

  const rsvpMutation = useMutation({
    mutationFn: async ({
      meetingId,
      rsvpStatus,
      notes,
    }: {
      meetingId: string;
      rsvpStatus: "accepted" | "declined" | "tentative";
      notes?: string;
    }) =>
      api.post(`/v1/me/meetings/${encodeURIComponent(meetingId)}/rsvp`, {
        rsvpStatus,
        notes: notes?.trim() || undefined,
      }),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["ess-my-meetings"] });
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["hr-meetings"] });
      setRsvpModalTarget(null);
      setRsvpNotes("");
      toast.success(`RSVP updated to ${vars.rsvpStatus}.`);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Failed to update RSVP";
      toast.error(msg);
    },
  });

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const stats = useMemo(() => {
    let upcoming = 0;
    let pendingRsvp = 0;
    let accepted = 0;
    for (const m of meetings) {
      const endMs = new Date(m.endTime).getTime();
      if (!Number.isNaN(endMs) && endMs >= nowMs && m.status !== "cancelled") {
        upcoming++;
      }
      const myRsvp = (m.attendees?.[0]?.rsvpStatus || "").toLowerCase();
      if (m.attendees && m.attendees.length > 0 && m.status !== "cancelled") {
        if (myRsvp === "pending" || !myRsvp) pendingRsvp++;
        if (myRsvp === "accepted") accepted++;
      }
    }
    return { total: meetings.length, upcoming, pendingRsvp, accepted };
  }, [meetings, nowMs]);

  const filteredMeetings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return meetings.filter((m) => {
      const endMs = new Date(m.endTime).getTime();
      if (timeScope === "upcoming" && !Number.isNaN(endMs) && endMs < nowMs) return false;
      if (timeScope === "past" && !Number.isNaN(endMs) && endMs >= nowMs) return false;

      if (rsvpFilter !== "all") {
        const myRsvp = (m.attendees?.[0]?.rsvpStatus || "pending").toLowerCase();
        if (myRsvp !== rsvpFilter) return false;
      }

      if (q) {
        const orgName = getOrganizerDisplay(m.organizer).toLowerCase();
        const hay = `${m.title} ${m.description || ""} ${m.agenda || ""} ${m.room?.name || ""} ${orgName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [meetings, timeScope, rsvpFilter, searchQuery, nowMs]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Meetings"
        description={`View meetings you organize or attend and manage RSVP responses (${activeTimezone}).`}
        icon={CalendarIcon}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/me/meetings/action-items">
                <CheckSquare className="mr-1.5 h-4 w-4" />
                My Action Items
              </Link>
            </Button>
            <Button asChild variant="primary" size="sm">
              <Link href="/me/calendar">
                <CalendarIcon className="mr-1.5 h-4 w-4" />
                Open Calendar
              </Link>
            </Button>
          </div>
        }
      />

      {/* Summary Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="All My Meetings"
          value={stats.total}
          description="Organized or invited"
          icon={CalendarIcon}
          variant="primary"
          isLoading={isLoading}
        />
        <StatCard
          title="Upcoming"
          value={stats.upcoming}
          description="Active future meetings"
          icon={Clock}
          variant="info"
          isLoading={isLoading}
        />
        <StatCard
          title="Awaiting RSVP"
          value={stats.pendingRsvp}
          description="Pending invitations"
          icon={HelpCircle}
          variant="warning"
          isLoading={isLoading}
        />
        <StatCard
          title="Accepted"
          value={stats.accepted}
          description="Confirmed attendance"
          icon={CheckCircle2}
          variant="success"
          isLoading={isLoading}
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3.5 shadow-xs">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search meetings, rooms, agendas..."
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={timeScope}
            onValueChange={(v) => setTimeScope(v as "upcoming" | "past" | "all")}
          >
            <SelectTrigger className="h-9 w-[150px] text-xs" aria-label="Timeframe filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="upcoming">Upcoming</SelectItem>
              <SelectItem value="past">Past Meetings</SelectItem>
              <SelectItem value="all">All Time</SelectItem>
            </SelectContent>
          </Select>

          <Select value={rsvpFilter} onValueChange={setRsvpFilter}>
            <SelectTrigger className="h-9 w-[160px] text-xs" aria-label="RSVP filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Responses</SelectItem>
              <SelectItem value="pending">Pending RSVP</SelectItem>
              <SelectItem value="accepted">Accepted</SelectItem>
              <SelectItem value="tentative">Tentative</SelectItem>
              <SelectItem value="declined">Declined</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-xl border bg-card p-5 space-y-3">
              <Skeleton className="h-5 w-64" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center space-y-3">
          <AlertCircle className="mx-auto h-7 w-7 text-rose-600" />
          <p className="text-sm font-semibold text-rose-900">Unable to load your meetings</p>
          <p className="text-xs text-rose-800">
            {error instanceof Error ? error.message : "An unexpected error occurred."}
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      ) : filteredMeetings.length === 0 ? (
        <EmptyState
          title="No meetings match your filter"
          description="You will see meetings here when HR or teammates invite you or you organize a session."
        />
      ) : (
        <div className="space-y-3">
          {filteredMeetings.map((m) => {
            const isCancelled = String(m.status || "").toLowerCase() === "cancelled";
            const isInvited = Array.isArray(m.attendees) && m.attendees.length > 0;
            const myRsvp = (m.attendees?.[0]?.rsvpStatus || "pending").toLowerCase();
            const startHm = formatTimeInTimeZone(m.startTime, activeTimezone);
            const endHm = formatTimeInTimeZone(m.endTime, activeTimezone);

            return (
              <div
                key={m.id}
                className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-5 shadow-xs sm:flex-row sm:items-start"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-foreground">{m.title}</h2>
                    {isCancelled ? (
                      <Badge variant="destructive">Cancelled</Badge>
                    ) : (
                      <Badge variant="info" className="capitalize">
                        {m.status}
                      </Badge>
                    )}
                    {isInvited ? (
                      <RsvpBadge status={myRsvp} />
                    ) : (
                      <Badge variant="outline">Organizer</Badge>
                    )}
                    {m.type?.name && <Badge variant="soft">{m.type.name}</Badge>}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-medium text-foreground">
                      <Clock className="h-3.5 w-3.5 text-primary" />
                      {formatDateLongInTimeZone(m.startTime, activeTimezone)}
                      {startHm && endHm ? ` • ${startHm} – ${endHm}` : ""}
                    </span>
                    <span>Host: {getOrganizerDisplay(m.organizer)}</span>
                    {(m.room?.name || m.location) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {m.room?.name || m.location}
                      </span>
                    )}
                  </div>

                  {(m.description || m.agenda) && (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {m.agenda || m.description}
                    </p>
                  )}

                  {m.meetingUrl ? (
                    <a
                      href={m.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                    >
                      <Video className="h-3.5 w-3.5" />
                      Join Meeting Room
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Video className="h-3 w-3" />
                      No conferencing link configured
                    </span>
                  )}
                </div>

                {isInvited && !isCancelled && (
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:flex-col sm:items-end">
                    <span className="text-[11px] font-medium text-muted-foreground sm:mb-0.5">
                      Respond
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="xs"
                        variant={myRsvp === "accepted" ? "primary" : "outline"}
                        disabled={rsvpMutation.isPending}
                        onClick={() =>
                          setRsvpModalTarget({ meeting: m, rsvpStatus: "accepted" })
                        }
                      >
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Accept
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant={myRsvp === "tentative" ? "primary" : "outline"}
                        disabled={rsvpMutation.isPending}
                        onClick={() =>
                          setRsvpModalTarget({ meeting: m, rsvpStatus: "tentative" })
                        }
                      >
                        Tentative
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant={myRsvp === "declined" ? "destructive" : "outline"}
                        disabled={rsvpMutation.isPending}
                        onClick={() =>
                          setRsvpModalTarget({ meeting: m, rsvpStatus: "declined" })
                        }
                      >
                        <XCircle className="mr-1 h-3 w-3" />
                        Decline
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(rsvpModalTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRsvpModalTarget(null);
            setRsvpNotes("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="capitalize">
              Respond &ldquo;{rsvpModalTarget?.rsvpStatus}&rdquo;
            </DialogTitle>
            <DialogDescription>
              {rsvpModalTarget?.meeting.title}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label htmlFor="ess-rsvp-note" className="text-xs font-medium text-foreground">
              Optional note for the organizer
            </label>
            <Textarea
              id="ess-rsvp-note"
              rows={3}
              value={rsvpNotes}
              onChange={(e) => setRsvpNotes(e.target.value)}
              placeholder="e.g., Joining remotely from Bangalore..."
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRsvpModalTarget(null);
                setRsvpNotes("");
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={rsvpMutation.isPending}
              onClick={() => {
                if (!rsvpModalTarget) return;
                rsvpMutation.mutate({
                  meetingId: rsvpModalTarget.meeting.id,
                  rsvpStatus: rsvpModalTarget.rsvpStatus,
                  notes: rsvpNotes,
                });
              }}
            >
              {rsvpMutation.isPending ? "Saving..." : "Save Response"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
