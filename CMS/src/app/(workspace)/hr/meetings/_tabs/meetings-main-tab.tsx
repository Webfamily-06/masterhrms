"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@/lib/router-compat";
import { api, API_BASE, ApiError, unwrapArray } from "@/lib/api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { useWorkspaceSettings } from "@/context/workspace-settings-context";
import {
  formatTimeHm12h,
  formatTimeInTimeZone,
  getDateKeyInTimeZone,
  getSelectableTimeZones,
  resolveEffectiveTimeZone,
  zonedWallClockToIso,
} from "@/lib/calendar-helpers";
import { resolveConferencingReadinessDisplay } from "@/lib/calendar-wave6-helpers";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import {
  Plus,
  Calendar as CalendarIcon,
  CalendarClock,
  MapPin,
  Clock,
  Eye,
  EyeOff,
  Edit,
  RefreshCw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ArrowDown,
  Video,
  Link2,
  Copy,
  ExternalLink,
  Download,
  Settings2,
  ShieldCheck,
  Lock,
  Users,
  Ban,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import { EmptyState } from "@/components/system-states/empty-state";

// ─── Preserved Internal HR Meetings Types ───────────────────────────

interface EmployeeOption {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
}

interface MeetingTypeOption {
  id: string;
  name: string;
  color?: string;
  defaultDuration?: number;
}

interface MeetingRoomOption {
  id: string;
  name: string;
  roomType?: string;
}

interface MeetingItem {
  id: string;
  title: string;
  description?: string;
  typeId?: string | null;
  type?: { id: string; name: string; color?: string } | null;
  roomId?: string | null;
  room?: { id: string; name: string; roomType?: string } | null;
  organizerId: string;
  organizer?: {
    id: string;
    firstName: string;
    lastName: string;
    name: string;
    email?: string;
    avatarUrl?: string | null;
  } | null;
  meetingDate: string;
  startTimeStr: string;
  endTimeStr: string;
  startTime?: string;
  endTime?: string;
  startTime12h?: string;
  endTime12h?: string;
  timezone?: string;
  durationMinutes: number;
  recurrence: string;
  recurrenceEndDate?: string;
  agenda?: string;
  status: string;
  attendees: Array<{
    id: string;
    employee?: {
      id: string;
      name: string;
      email?: string;
      avatarUrl?: string | null;
    } | null;
  }>;
  attendeesCount: number;
  minutesCount: number;
}

// ─── Booking Pages & 6-Provider Video Conferencing Types ────────────

type VideoConferencingProviderId =
  | "zoom"
  | "zoho_meeting"
  | "microsoft_teams"
  | "google_meet"
  | "jitsi";

interface VideoConferencingFieldDefinition {
  key: string;
  label: string;
  type: "text" | "password" | "url" | "email" | "select";
  required: boolean;
  secret: boolean;
  isCustomUrl?: boolean;
  defaultValue?: string;
  options?: string[];
  placeholder?: string;
}

interface MaskedVideoProviderView {
  id: VideoConferencingProviderId;
  name: string;
  description: string;
  authType: string;
  supportsPasscode: boolean;
  supportsCustomServerUrl: boolean;
  fields: VideoConferencingFieldDefinition[];
  configured: boolean;
  enabled: boolean;
  oauthConnected?: boolean;
  isSimulated?: boolean;
  readiness?: "live" | "unconfigured" | "needs_reconnect" | "planned";
  config: Record<string, string>;
  maskedSecrets: Record<string, string>;
  hasSecrets: Record<string, boolean>;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface ProvisionedMeetingRoom {
  providerId: VideoConferencingProviderId;
  providerName: string;
  providerConfigured: boolean;
  readiness?: "live";
  isSimulated?: boolean;
  externalMeetingId?: string | null;
  title: string;
  startIso: string;
  endIso: string;
  durationMinutes: number;
  joinUrl: string;
  hostUrl: string;
  roomCode: string;
  passcode: string | null;
  ics: string;
}

type WeekdayKey = 0 | 1 | 2 | 3 | 4 | 5 | 6;
interface AvailabilityWindow {
  start: string;
  end: string;
}
type WeeklyAvailability = Record<WeekdayKey, AvailabilityWindow[]>;

interface BookingTypeRecord {
  id: string;
  tenantId: string;
  slug: string;
  title: string;
  description: string;
  hostName: string;
  hostEmail: string;
  timezone: string;
  durationMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  maxBookingsPerDay: number;
  conferenceProvider: VideoConferencingProviderId | null;
  weeklyAvailability: WeeklyAvailability;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface AvailableSlot {
  startTime: string;
  endTime: string;
  startIso: string;
  endIso: string;
}

interface ComputeAvailableSlotsResult {
  bookingTypeId: string;
  slug: string;
  dateYmd: string;
  weekday: WeekdayKey;
  timezone: string;
  durationMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  maxBookingsPerDay: number;
  confirmedCount: number;
  dailyLimitReached: boolean;
  remainingCapacity: number | null;
  slots: AvailableSlot[];
}

interface BookingAppointmentView {
  id: string;
  bookingTypeId: string;
  bookingTypeSlug: string;
  bookingTypeTitle: string;
  dateYmd: string;
  startTime: string;
  endTime: string;
  startIso: string;
  endIso: string;
  timezone: string;
  durationMinutes: number;
  inviteeName: string;
  inviteeEmail: string;
  notes: string;
  status: "confirmed" | "cancelled";
  conferenceProvider: VideoConferencingProviderId | null;
  joinUrl: string | null;
  roomCode: string | null;
  passcode: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
}

interface WeekdayRowState {
  day: WeekdayKey;
  label: string;
  enabled: boolean;
  start: string;
  end: string;
}

const WEEKDAY_META: Array<{ day: WeekdayKey; label: string; short: string }> = [
  { day: 1, label: "Monday", short: "Mon" },
  { day: 2, label: "Tuesday", short: "Tue" },
  { day: 3, label: "Wednesday", short: "Wed" },
  { day: 4, label: "Thursday", short: "Thu" },
  { day: 5, label: "Friday", short: "Fri" },
  { day: 6, label: "Saturday", short: "Sat" },
  { day: 0, label: "Sunday", short: "Sun" },
];

const PROVIDER_LABELS: Record<VideoConferencingProviderId, string> = {
  zoom: "Zoom Meetings",
  zoho_meeting: "Zoho Meeting",
  microsoft_teams: "Microsoft Teams",
  google_meet: "Google Meet",
  jitsi: "Jitsi Meet",
};

function defaultWeekdayRows(): WeekdayRowState[] {
  return WEEKDAY_META.map((d) => ({
    day: d.day,
    label: d.label,
    enabled: d.day >= 1 && d.day <= 5,
    start: "09:00",
    end: "17:00",
  }));
}

function weeklyAvailabilityToRows(wa?: WeeklyAvailability | null): WeekdayRowState[] {
  if (!wa) return defaultWeekdayRows();
  return WEEKDAY_META.map((d) => {
    const wins = wa[d.day];
    const first = Array.isArray(wins) && wins.length > 0 ? wins[0] : null;
    return {
      day: d.day,
      label: d.label,
      enabled: Boolean(first),
      start: first?.start || "09:00",
      end: first?.end || "17:00",
    };
  });
}

function rowsToWeeklyAvailability(rows: WeekdayRowState[]): WeeklyAvailability {
  const out: WeeklyAvailability = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (const r of rows) {
    out[r.day] = r.enabled ? [{ start: r.start || "09:00", end: r.end || "17:00" }] : [];
  }
  return out;
}

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function shiftDays(base: Date, delta: number): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
  return toYmd(d);
}

function resolveAvatarSrc(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  const base = (API_BASE || "").replace(/\/api\/?$/, "").replace(/\/+$/, "");
  return `${base}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message || fallback;
  if (err && typeof err === "object") {
    const anyErr = err as { response?: { data?: { error?: string } }; message?: string };
    if (anyErr.response?.data?.error) return anyErr.response.data.error;
    if (anyErr.message) return anyErr.message;
  }
  return fallback;
}

function MeetingStatusBadge({ status }: { status: string }) {
  const s = String(status || "scheduled").toLowerCase();
  if (s === "completed" || s === "held") {
    return <Badge variant="success">Held</Badge>;
  }
  if (s === "in_progress") {
    return <Badge variant="warning">In Progress</Badge>;
  }
  if (s === "cancelled") {
    return <Badge variant="destructive">Cancelled</Badge>;
  }
  return <Badge variant="info">Scheduled</Badge>;
}

const MINI_WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export default function HrMeetingsPage() {
  const currentPath = useRouterState({ select: (r) => r.location.pathname });
  const isEmployeePortal = currentPath.startsWith("/me");
  const router = useRouter();
  const queryClient = useQueryClient();

  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const { tenant: wsTenant, system: wsSystem } = useWorkspaceSettings();
  const tenantId = profile?.tenant_id || profile?.tenantId || profile?.tenant?.id || "";
  const defaultTimezone = useMemo(
    () =>
      resolveEffectiveTimeZone(
        wsTenant?.timezone || profile?.tenant?.timezone || wsSystem?.defaultTimezone,
        "UTC"
      ),
    [wsTenant?.timezone, profile?.tenant?.timezone, wsSystem?.defaultTimezone]
  );
  const timeZoneOptions = useMemo(
    () => getSelectableTimeZones(defaultTimezone, wsSystem?.defaultTimezone),
    [defaultTimezone, wsSystem?.defaultTimezone]
  );

  const todayDate = useMemo(() => new Date(), []);
  const todayYmd = useMemo(
    () => getDateKeyInTimeZone(todayDate, defaultTimezone),
    [todayDate, defaultTimezone]
  );
  const yesterdayYmd = useMemo(() => shiftDays(todayDate, -1), [todayDate]);
  const tomorrowYmd = useMemo(() => shiftDays(todayDate, 1), [todayDate]);

  const [activeTab, setActiveTab] = useState<string>("schedule");

  // ── Preserved Internal HR Meetings State ──────────────────────────
  const [selectedDate, setSelectedDate] = useState<string>(todayYmd);
  const [calMonth, setCalMonth] = useState<Date>(
    () => new Date(todayDate.getFullYear(), todayDate.getMonth(), 1)
  );

  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<MeetingItem | null>(null);
  const [statusTarget, setStatusTarget] = useState<MeetingItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MeetingItem | null>(null);

  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formTypeId, setFormTypeId] = useState("");
  const [formRoomId, setFormRoomId] = useState("");
  const [formDate, setFormDate] = useState(todayYmd);
  const [formStartTime, setFormStartTime] = useState("09:00");
  const [formEndTime, setFormEndTime] = useState("10:00");
  const [formOrganizerId, setFormOrganizerId] = useState("");
  const [formRecurrence, setFormRecurrence] = useState("none");
  const [formRecurrenceEnd, setFormRecurrenceEnd] = useState("");
  const [formAgenda, setFormAgenda] = useState("");
  const [formMode, setFormMode] = useState<"online" | "hybrid" | "in_person">("online");
  const [formProviderId, setFormProviderId] = useState("");
  const [formExternalGuests, setFormExternalGuests] = useState("");
  const [nextStatus, setNextStatus] = useState("scheduled");

  // ── Booking Pages & Slots State ───────────────────────────────────
  const [bookingTypeModalOpen, setBookingTypeModalOpen] = useState(false);
  const [editingBookingTypeId, setEditingBookingTypeId] = useState<string | null>(null);
  const [btTitle, setBtTitle] = useState("");
  const [btSlug, setBtSlug] = useState("");
  const [btDescription, setBtDescription] = useState("");
  const [btHostName, setBtHostName] = useState("");
  const [btHostEmail, setBtHostEmail] = useState("");
  const [btTimezone, setBtTimezone] = useState("");
  const effectiveBtTimezone = btTimezone || defaultTimezone;
  const [btDuration, setBtDuration] = useState(30);
  const [btBufferBefore, setBtBufferBefore] = useState(10);
  const [btBufferAfter, setBtBufferAfter] = useState(10);
  const [btMaxPerDay, setBtMaxPerDay] = useState(8);
  const [btProvider, setBtProvider] = useState<string>("none");
  const [btIsActive, setBtIsActive] = useState(true);
  const [btWeekdays, setBtWeekdays] = useState<WeekdayRowState[]>(() => defaultWeekdayRows());
  const [deleteBtTarget, setDeleteBtTarget] = useState<BookingTypeRecord | null>(null);

  const [slotInspectTarget, setSlotInspectTarget] = useState<BookingTypeRecord | null>(null);
  const [slotInspectDate, setSlotInspectDate] = useState<string>(todayYmd);

  const [cancelApptTarget, setCancelApptTarget] = useState<BookingAppointmentView | null>(null);
  const [cancelApptReason, setCancelApptReason] = useState("");

  // ── 6-Provider Video Conferencing State ───────────────────────────
  const [configProviderTarget, setConfigProviderTarget] = useState<MaskedVideoProviderView | null>(null);
  const [provEnabled, setProvEnabled] = useState(true);
  const [provConfigValues, setProvConfigValues] = useState<Record<string, string>>({});
  const [provSecretValues, setProvSecretValues] = useState<Record<string, string>>({});
  const [provSecretVisible, setProvSecretVisible] = useState<Record<string, boolean>>({});

  const [instantRoomOpen, setInstantRoomOpen] = useState(false);
  const [roomProviderId, setRoomProviderId] = useState<VideoConferencingProviderId>("zoom");
  const [roomTitle, setRoomTitle] = useState("");
  const [roomDate, setRoomDate] = useState(todayYmd);
  const [roomTime, setRoomTime] = useState("10:00");
  const [roomDuration, setRoomDuration] = useState(30);
  const [roomHostName, setRoomHostName] = useState("");
  const [roomHostEmail, setRoomHostEmail] = useState("");
  const [roomPasscodeProtected, setRoomPasscodeProtected] = useState(true);
  const [provisionedRoom, setProvisionedRoom] = useState<ProvisionedMeetingRoom | null>(null);

  // ── Preserved Internal HR Meetings Queries ────────────────────────

  const { data: meetings = [], isLoading } = useQuery<MeetingItem[]>({
    queryKey: ["hr-meetings"],
    queryFn: async () => {
      const res = await api.get("/hr/meetings");
      return unwrapArray<MeetingItem>(res);
    },
  });

  const { data: meetingTypes = [] } = useQuery<MeetingTypeOption[]>({
    queryKey: ["hr-meeting-types-picker"],
    queryFn: async () => {
      const res = await api.get("/hr/meetings/types");
      return unwrapArray<MeetingTypeOption>(res);
    },
  });

  const { data: meetingRooms = [] } = useQuery<MeetingRoomOption[]>({
    queryKey: ["hr-meeting-rooms-picker"],
    queryFn: async () => {
      const res = await api.get("/hr/meetings/rooms");
      return unwrapArray<MeetingRoomOption>(res);
    },
  });

  const { data: employees = [] } = useQuery<EmployeeOption[]>({
    queryKey: ["hr-employees-for-meetings"],
    enabled: !isEmployeePortal,
    queryFn: async () => {
      const res = await api.get("/hr/employees?limit=500");
      return unwrapArray<EmployeeOption>(res);
    },
  });

  // ── New Booking Pages & Video Conferencing Queries ────────────────

  const { data: bookingTypes = [], isLoading: bookingTypesLoading } = useQuery<BookingTypeRecord[]>({
    queryKey: ["calendar-booking-types", tenantId],
    enabled: !isEmployeePortal,
    queryFn: async () => {
      try {
        const res = await api.get("/calendar/bookings/types");
        const payload = res?.data || res || [];
        return Array.isArray(payload) ? payload : unwrapArray<BookingTypeRecord>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: appointments = [], isLoading: appointmentsLoading } = useQuery<BookingAppointmentView[]>({
    queryKey: ["calendar-booking-appointments", tenantId],
    enabled: !isEmployeePortal,
    queryFn: async () => {
      try {
        const res = await api.get("/calendar/bookings/appointments");
        const payload = res?.data || res || [];
        return Array.isArray(payload) ? payload : unwrapArray<BookingAppointmentView>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: videoProviders = [], isLoading: providersLoading } = useQuery<MaskedVideoProviderView[]>({
    queryKey: ["calendar-conferencing-providers", tenantId],
    enabled: !isEmployeePortal,
    queryFn: async () => {
      try {
        const res = await api.get("/calendar/conferencing/providers");
        const payload = res?.data || res || [];
        return Array.isArray(payload) ? payload : unwrapArray<MaskedVideoProviderView>(res);
      } catch {
        return [];
      }
    },
  });

  const {
    data: liveSlots,
    isLoading: liveSlotsLoading,
    refetch: refetchLiveSlots,
  } = useQuery<ComputeAvailableSlotsResult | null>({
    queryKey: ["calendar-public-booking-slots", tenantId, slotInspectTarget?.slug, slotInspectDate],
    enabled: Boolean(tenantId && slotInspectTarget?.slug && slotInspectDate),
    queryFn: async () => {
      if (!tenantId || !slotInspectTarget?.slug) return null;
      const res = await api.get(
        `/calendar/public/bookings/${encodeURIComponent(tenantId)}/${encodeURIComponent(slotInspectTarget.slug)}/slots`,
        { params: { date: slotInspectDate } }
      );
      return (res?.data || res || null) as ComputeAvailableSlotsResult | null;
    },
  });

  // ── Preserved Internal HR Meetings Mutations ──────────────────────

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      id?: string;
      title: string;
      description?: string;
      typeId?: string;
      roomId?: string;
      meetingDate: string;
      startTime: string;
      endTime: string;
      organizerId: string;
      recurrence: string;
      recurrenceEndDate?: string;
      agenda?: string;
      mode?: string;
      providerId?: string;
      externalAttendees?: Array<{ email: string; name?: string }>;
    }) => {
      if (payload.id) return api.put(`/hr/meetings/${payload.id}`, payload);
      return api.post("/hr/meetings", payload);
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["hr-meetings"] });
      queryClient.invalidateQueries({ queryKey: ["ess-my-meetings"] });
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["hr-calendar-composite-events"] });
      toast.success(editTarget ? "Meeting updated." : "Meeting scheduled.");
      setSelectedDate(vars.meetingDate);
      setFormOpen(false);
      setEditTarget(null);
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to save meeting."));
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.patch(`/hr/meetings/${id}/status`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-meetings"] });
      queryClient.invalidateQueries({ queryKey: ["ess-my-meetings"] });
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["hr-calendar-composite-events"] });
      toast.success("Meeting status updated.");
      setStatusTarget(null);
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to update status."));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/hr/meetings/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-meetings"] });
      queryClient.invalidateQueries({ queryKey: ["ess-my-meetings"] });
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["hr-calendar-composite-events"] });
      toast.success("Meeting deleted.");
      setDeleteTarget(null);
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to delete meeting."));
    },
  });

  // ── Booking Pages & Conferencing Mutations ────────────────────────

  const saveBookingTypeMutation = useMutation({
    mutationFn: async (payload: { id?: string | null; body: Record<string, unknown> }) => {
      if (payload.id) {
        return api.put(`/calendar/bookings/types/${payload.id}`, payload.body);
      }
      return api.post("/calendar/bookings/types", payload.body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-booking-types", tenantId] });
      setBookingTypeModalOpen(false);
      setEditingBookingTypeId(null);
      toast.success(editingBookingTypeId ? "Booking page updated." : "Booking page created.");
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to save booking page."));
    },
  });

  const deleteBookingTypeMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/calendar/bookings/types/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-booking-types", tenantId] });
      setDeleteBtTarget(null);
      toast.success("Booking page deleted.");
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to delete booking page."));
    },
  });

  const cancelAppointmentMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason?: string }) =>
      api.post(`/calendar/bookings/appointments/${id}/cancel`, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-booking-appointments", tenantId] });
      queryClient.invalidateQueries({ queryKey: ["calendar-public-booking-slots"] });
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["hr-calendar-composite-events"] });
      setCancelApptTarget(null);
      setCancelApptReason("");
      toast.success("Appointment cancelled and slot released.");
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to cancel appointment."));
    },
  });

  const saveProviderMutation = useMutation({
    mutationFn: async ({
      providerId,
      body,
    }: {
      providerId: VideoConferencingProviderId;
      body: Record<string, unknown>;
    }) => api.put(`/calendar/conferencing/providers/${providerId}`, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-conferencing-providers", tenantId] });
      setConfigProviderTarget(null);
      setProvSecretValues({});
      setProvSecretVisible({});
      toast.success("Video provider configured and secrets encrypted in Vault.");
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to save video provider configuration."));
    },
  });

  const provisionRoomMutation = useMutation({
    mutationFn: async (body: {
      providerId: VideoConferencingProviderId;
      title: string;
      startIso: string;
      durationMinutes: number;
      hostName?: string;
      hostEmail?: string;
      passcodeProtected?: boolean;
    }) => {
      const res = await api.post("/calendar/conferencing/rooms", body);
      return (res?.data || res) as ProvisionedMeetingRoom;
    },
    onSuccess: (room) => {
      setProvisionedRoom(room);
      toast.success(`${room.providerName} meeting room provisioned.`);
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to provision meeting room."));
    },
  });

  // ── Internal Meeting Handlers (Preserved) ─────────────────────────

  function openSchedule() {
    setEditTarget(null);
    setFormTitle("");
    setFormDescription("");
    setFormTypeId("");
    setFormRoomId("");
    setFormDate(selectedDate || todayYmd);
    setFormStartTime("09:00");
    setFormEndTime("10:00");
    setFormOrganizerId("");
    setFormRecurrence("none");
    setFormRecurrenceEnd("");
    setFormAgenda("");
    setFormOpen(true);
  }

  function openEdit(m: MeetingItem) {
    setEditTarget(m);
    setFormTitle(m.title || "");
    setFormDescription(m.description || "");
    setFormTypeId(m.typeId || m.type?.id || "");
    setFormRoomId(m.roomId || m.room?.id || "");
    setFormDate(m.meetingDate || todayYmd);
    setFormStartTime(m.startTimeStr || "09:00");
    setFormEndTime(m.endTimeStr || "10:00");
    setFormOrganizerId(m.organizerId || m.organizer?.id || "");
    setFormRecurrence(m.recurrence || "none");
    setFormRecurrenceEnd(m.recurrenceEndDate || "");
    setFormAgenda(m.agenda || "");
    setFormOpen(true);
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!formTitle.trim() || !formTypeId || !formDate || !formStartTime || !formEndTime || !formOrganizerId) {
      toast.error("Please fill all required fields.");
      return;
    }
    saveMutation.mutate({
      id: editTarget?.id,
      title: formTitle.trim(),
      description: formDescription.trim() || undefined,
      typeId: formTypeId,
      roomId: formRoomId || undefined,
      meetingDate: formDate,
      startTime: formStartTime,
      endTime: formEndTime,
      organizerId: formOrganizerId,
      recurrence: formRecurrence || "none",
      recurrenceEndDate: formRecurrenceEnd || undefined,
      agenda: formAgenda.trim() || undefined,
      mode: formMode,
      providerId: formMode !== "in_person" && formProviderId ? formProviderId : undefined,
      externalAttendees: formExternalGuests
        .split(",")
        .map((s) => s.trim())
        .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
        .map((email) => ({ email })),
    });
  }

  // ── Booking Type & Conferencing Handlers ──────────────────────────

  function openCreateBookingType() {
    setEditingBookingTypeId(null);
    setBtTitle("");
    setBtSlug("");
    setBtDescription("");
    setBtHostName(profile?.full_name || "");
    setBtHostEmail(profile?.email || "");
    setBtTimezone(defaultTimezone);
    setBtDuration(30);
    setBtBufferBefore(10);
    setBtBufferAfter(10);
    setBtMaxPerDay(8);
    setBtProvider("zoom");
    setBtIsActive(true);
    setBtWeekdays(defaultWeekdayRows());
    setBookingTypeModalOpen(true);
  }

  function openEditBookingType(bt: BookingTypeRecord) {
    setEditingBookingTypeId(bt.id);
    setBtTitle(bt.title);
    setBtSlug(bt.slug);
    setBtDescription(bt.description || "");
    setBtHostName(bt.hostName || "");
    setBtHostEmail(bt.hostEmail || "");
    setBtTimezone(bt.timezone || defaultTimezone);
    setBtDuration(bt.durationMinutes);
    setBtBufferBefore(bt.bufferBeforeMinutes);
    setBtBufferAfter(bt.bufferAfterMinutes);
    setBtMaxPerDay(bt.maxBookingsPerDay);
    setBtProvider(bt.conferenceProvider || "none");
    setBtIsActive(Boolean(bt.isActive));
    setBtWeekdays(weeklyAvailabilityToRows(bt.weeklyAvailability));
    setBookingTypeModalOpen(true);
  }

  function handleBookingTypeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!btTitle.trim() || !btHostName.trim()) {
      toast.error("Booking page title and host name are required.");
      return;
    }
    saveBookingTypeMutation.mutate({
      id: editingBookingTypeId,
      body: {
        title: btTitle.trim(),
        slug: btSlug.trim() || undefined,
        description: btDescription.trim(),
        hostName: btHostName.trim(),
        hostEmail: btHostEmail.trim() || undefined,
        timezone: effectiveBtTimezone,
        durationMinutes: Number(btDuration) || 30,
        bufferBeforeMinutes: Math.max(0, Number(btBufferBefore) || 0),
        bufferAfterMinutes: Math.max(0, Number(btBufferAfter) || 0),
        maxBookingsPerDay: Math.max(0, Number(btMaxPerDay) || 0),
        conferenceProvider: btProvider === "none" ? null : btProvider,
        weeklyAvailability: rowsToWeeklyAvailability(btWeekdays),
        isActive: btIsActive,
      },
    });
  }

  function openConfigureProvider(provider: MaskedVideoProviderView) {
    setConfigProviderTarget(provider);
    setProvEnabled(provider.configured ? provider.enabled : true);
    const nextConfig: Record<string, string> = {};
    for (const f of provider.fields) {
      if (!f.secret) {
        nextConfig[f.key] = provider.config?.[f.key] ?? f.defaultValue ?? "";
      }
    }
    setProvConfigValues(nextConfig);
    setProvSecretValues({});
    setProvSecretVisible({});
  }

  function handleSaveProviderSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!configProviderTarget) return;

    const cleanSecrets: Record<string, string> = {};
    for (const [key, val] of Object.entries(provSecretValues)) {
      if (val.trim().length > 0) {
        cleanSecrets[key] = val.trim();
      }
    }

    saveProviderMutation.mutate({
      providerId: configProviderTarget.id,
      body: {
        enabled: provEnabled,
        config: provConfigValues,
        secrets: cleanSecrets,
      },
    });
  }

  function openInstantRoomModal(providerId?: VideoConferencingProviderId) {
    const firstLive = videoProviders.find(
      (p) => resolveConferencingReadinessDisplay(p).isLive
    );
    setRoomProviderId(providerId || firstLive?.id || "jitsi");
    setRoomTitle("");
    setRoomDate(selectedDate || todayYmd);
    setRoomTime("10:00");
    setRoomDuration(30);
    setRoomHostName(profile?.full_name || "");
    setRoomHostEmail(profile?.email || "");
    setRoomPasscodeProtected(true);
    setProvisionedRoom(null);
    setInstantRoomOpen(true);
  }

  function handleProvisionRoomSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!roomTitle.trim()) {
      toast.error("Meeting title is required.");
      return;
    }
    const isoString = zonedWallClockToIso(roomDate, roomTime, defaultTimezone);
    if (!isoString) {
      toast.error("Please select a valid date and time.");
      return;
    }
    provisionRoomMutation.mutate({
      providerId: roomProviderId,
      title: roomTitle.trim(),
      startIso: isoString,
      durationMinutes: Number(roomDuration) || 30,
      hostName: roomHostName.trim() || undefined,
      hostEmail: roomHostEmail.trim() || undefined,
      passcodeProtected: roomPasscodeProtected,
    });
  }

  function copyText(text: string, label: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(
        () => toast.success(`${label} copied to clipboard.`),
        () => toast.error("Failed to copy to clipboard.")
      );
    }
  }

  function downloadIcsFile(ics: string, filename: string) {
    if (typeof window === "undefined") return;
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }

  // ── Derived Data (Preserved + New KPIs) ───────────────────────────

  const meetingsByDate = useMemo(() => {
    const map = new Map<string, MeetingItem[]>();
    for (const m of meetings) {
      const k = m.meetingDate;
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(m);
    }
    return map;
  }, [meetings]);

  const dayMeetings = useMemo(
    () => meetingsByDate.get(selectedDate) || [],
    [meetingsByDate, selectedDate]
  );

  const summary = useMemo(() => {
    let scheduled = 0;
    let inProgress = 0;
    let completed = 0;
    let cancelled = 0;
    for (const m of dayMeetings) {
      const s = String(m.status || "scheduled").toLowerCase();
      if (s === "completed" || s === "held") completed += 1;
      else if (s === "in_progress") inProgress += 1;
      else if (s === "cancelled") cancelled += 1;
      else scheduled += 1;
    }
    return { scheduled, inProgress, completed, cancelled, total: dayMeetings.length };
  }, [dayMeetings]);

  const miniDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; ymd: string | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, ymd: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, ymd: toYmd(new Date(year, month, d)) });
    }
    return cells;
  }, [calMonth]);

  function selectDateAndSyncMonth(ymd: string) {
    setSelectedDate(ymd);
    const [y, m] = ymd.split("-").map(Number);
    if (y && m) setCalMonth(new Date(y, m - 1, 1));
  }

  const activeBookingPagesCount = bookingTypes.filter((b) => b.isActive).length;
  const confirmedAppointmentsCount = appointments.filter((a) => a.status === "confirmed").length;
  const readyProvidersCount = videoProviders.filter(
    (p) => resolveConferencingReadinessDisplay(p).isLive
  ).length;
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const selectedRoomProvider = videoProviders.find((p) => p.id === roomProviderId);
  const selectedRoomReadiness = selectedRoomProvider
    ? resolveConferencingReadinessDisplay(selectedRoomProvider)
    : null;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Meetings, Bookings & Conferencing"
        description="Schedule internal HR meetings, publish external appointment booking pages, and manage 6-provider video conferencing."
        icon={CalendarIcon}
        actions={
          !isEmployeePortal ? (
            <div className="flex items-center gap-2 flex-wrap">
              <Button asChild variant="outline" size="sm">
                <Link href="/hr/meetings/rooms">Rooms</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/hr/meetings/types">Meeting Types</Link>
              </Button>
              <Button variant="primary" size="sm" onClick={openSchedule}>
                <Plus className="size-4" />
                Schedule Meeting
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* KPI Row */}
      {!isEmployeePortal && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Meetings on Selected Day"
            value={summary.total}
            description={`${summary.scheduled} scheduled, ${summary.completed} held`}
            icon={CalendarIcon}
            variant="primary"
          />
          <StatCard
            title="Active Booking Pages"
            value={activeBookingPagesCount}
            description={`${bookingTypes.length} total booking templates`}
            icon={CalendarClock}
            variant="info"
            isLoading={bookingTypesLoading}
          />
          <StatCard
            title="Booked Appointments"
            value={confirmedAppointmentsCount}
            description={`${appointments.length} total external bookings`}
            icon={Users}
            variant="success"
            isLoading={appointmentsLoading}
          />
          <StatCard
            title="Video Providers Ready"
            value={`${readyProvidersCount} / ${videoProviders.length || 5}`}
            description="Live OAuth & built-in Jitsi hub"
            icon={Video}
            variant="purple"
            isLoading={providersLoading}
          />
        </div>
      )}

      {/* Single-Row Horizontally Scrollable TabsList with Non-Color-Only Active Bottom Border */}
      <Tabs sidebarMenu={false} value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList
          aria-label="Meetings and conferencing workspaces"
          className="flex flex-nowrap overflow-x-auto w-full justify-start h-auto rounded-none border-b border-border bg-transparent p-0 gap-1"
        >
          <TabsTrigger
            value="schedule"
            className="shrink-0 rounded-none border-b-2 border-transparent px-4 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground shadow-none gap-2 data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
          >
            <CalendarIcon className="size-4" />
            Meetings Schedule ({meetings.length})
          </TabsTrigger>
          {!isEmployeePortal && (
            <>
              <TabsTrigger
                value="bookings"
                className="shrink-0 rounded-none border-b-2 border-transparent px-4 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground shadow-none gap-2 data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <CalendarClock className="size-4" />
                Booking Pages & Appointments ({bookingTypes.length})
              </TabsTrigger>
              <TabsTrigger
                value="conferencing"
                className="shrink-0 rounded-none border-b-2 border-transparent px-4 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground shadow-none gap-2 data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <Video className="size-4" />
                Video Conferencing Hub ({videoProviders.length || 5} Providers)
              </TabsTrigger>
            </>
          )}
        </TabsList>

        {/* ===================== TAB 1: MEETINGS SCHEDULE (PRESERVED 100%) ===================== */}
        <TabsContent value="schedule" className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Day Schedule Timeline */}
            <div className="lg:col-span-9 rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-border/60 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                  <span className="font-bold text-sm text-foreground">{selectedDate}</span>
                  <button
                    type="button"
                    onClick={() => selectDateAndSyncMonth(todayYmd)}
                    className="rounded-md border border-border/80 bg-background hover:bg-muted px-2 py-0.5 text-xs font-medium text-foreground transition-colors"
                  >
                    Today
                  </button>
                </div>

                <Badge variant="success">
                  {dayMeetings.length} {dayMeetings.length === 1 ? "Meeting" : "Meetings"}
                </Badge>
              </div>

              {isLoading ? (
                <div className="p-10 text-center text-sm text-muted-foreground">
                  Loading meetings...
                </div>
              ) : dayMeetings.length === 0 ? (
                <div className="p-14 text-center space-y-3">
                  <div className="h-12 w-12 mx-auto rounded-full bg-muted flex items-center justify-center text-muted-foreground">
                    <CalendarIcon className="h-6 w-6" />
                  </div>
                  <div className="text-sm font-semibold text-foreground">
                    No meetings scheduled for {selectedDate}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Select another date on the calendar or schedule a new meeting.
                  </p>
                  {!isEmployeePortal && (
                    <Button onClick={openSchedule} size="sm" variant="success">
                      <Plus className="h-3.5 w-3.5" />
                      Schedule Meeting
                    </Button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {dayMeetings.map((m) => {
                    const orgName = m.organizer?.name || "HR Organizer";
                    const visibleAttendees = (m.attendees || []).slice(0, 4);
                    const extraAttendees = Math.max(0, (m.attendees || []).length - 4);

                    return (
                      <div
                        key={m.id}
                        className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-muted/30 transition-colors"
                      >
                        <div className="flex items-start gap-4 min-w-0">
                          <div className="flex flex-col items-center text-xs font-semibold text-foreground w-[72px] shrink-0 pt-0.5 whitespace-nowrap">
                            <span>
                              {(m.startTime ? formatTimeInTimeZone(m.startTime, defaultTimezone) : "") ||
                                m.startTime12h ||
                                formatTimeHm12h(m.startTimeStr)}
                            </span>
                            <ArrowDown className="h-3 w-3 text-muted-foreground my-0.5" />
                            <span className="text-muted-foreground font-medium">
                              {(m.endTime ? formatTimeInTimeZone(m.endTime, defaultTimezone) : "") ||
                                m.endTime12h ||
                                formatTimeHm12h(m.endTimeStr)}
                            </span>
                          </div>

                          {resolveAvatarSrc(m.organizer?.avatarUrl) ? (
                            <Image
                              src={resolveAvatarSrc(m.organizer?.avatarUrl)!}
                              alt={orgName}
                              width={40}
                              height={40}
                              unoptimized
                              className="h-10 w-10 rounded-full object-cover border border-border/60 shrink-0 mt-0.5"
                            />
                          ) : (
                            <div className="h-10 w-10 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center border border-primary/20 shrink-0 mt-0.5">
                              {getInitials(orgName)}
                            </div>
                          )}

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!isEmployeePortal) router.push(`/hr/meetings/${m.id}`);
                                }}
                                className="font-bold text-sm text-foreground hover:text-emerald-600 transition-colors text-left"
                              >
                                {m.title}
                              </button>
                              <MeetingStatusBadge status={m.status} />
                            </div>

                            <div className="text-xs text-muted-foreground truncate">
                              <span className="font-medium text-foreground/80">{orgName}</span>
                              {m.organizer?.email && <span> | {m.organizer.email}</span>}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3" />
                                {m.room?.name || "Unassigned Room"}
                              </span>
                              {m.type?.name && (
                                <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                                  {m.type.name}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2.5 shrink-0">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title="View Details"
                              aria-label={`View details for ${m.title}`}
                              onClick={() => {
                                if (!isEmployeePortal) router.push(`/hr/meetings/${m.id}`);
                              }}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {!isEmployeePortal && (
                              <>
                                <button
                                  type="button"
                                  title="Edit Meeting"
                                  aria-label={`Edit meeting ${m.title}`}
                                  onClick={() => openEdit(m)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-amber-600 hover:bg-amber-500/10 transition-colors"
                                >
                                  <Edit className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Update Status"
                                  aria-label={`Update status for ${m.title}`}
                                  onClick={() => {
                                    setNextStatus(m.status || "scheduled");
                                    setStatusTarget(m);
                                  }}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-blue-600 hover:bg-blue-500/10 transition-colors"
                                >
                                  <RefreshCw className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Delete Meeting"
                                  aria-label={`Delete meeting ${m.title}`}
                                  onClick={() => setDeleteTarget(m)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-rose-600 hover:bg-rose-500/10 transition-colors"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-2.5">
                            {visibleAttendees.length > 0 && (
                              <div className="flex items-center -space-x-1.5">
                                {visibleAttendees.map((att) => {
                                  const name = att.employee?.name || "A";
                                  const attSrc = resolveAvatarSrc(att.employee?.avatarUrl);
                                  return attSrc ? (
                                    <Image
                                      key={att.id}
                                      src={attSrc}
                                      alt={name}
                                      title={name}
                                      width={24}
                                      height={24}
                                      unoptimized
                                      className="h-6 w-6 rounded-full object-cover ring-2 ring-card"
                                    />
                                  ) : (
                                    <div
                                      key={att.id}
                                      title={name}
                                      className="h-6 w-6 rounded-full bg-primary/15 text-primary text-[9px] font-bold flex items-center justify-center ring-2 ring-card"
                                    >
                                      {getInitials(name)}
                                    </div>
                                  );
                                })}
                                {extraAttendees > 0 && (
                                  <span className="pl-2.5 text-[11px] font-semibold text-muted-foreground">
                                    +{extraAttendees}
                                  </span>
                                )}
                              </div>
                            )}
                            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground font-medium">
                              <Clock className="h-3.5 w-3.5" />
                              {m.durationMinutes}m
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Sidebar: Mini Calendar + Summary + Quick Filters */}
            <div className="lg:col-span-3 space-y-4">
              <div className="rounded-xl border border-border/80 bg-card shadow-xs p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() =>
                      setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))
                    }
                    className="h-7 w-7 rounded-md hover:bg-muted flex items-center justify-center text-muted-foreground"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="text-xs font-bold text-foreground">
                    {calMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
                  </span>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() =>
                      setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))
                    }
                    className="h-7 w-7 rounded-md hover:bg-muted flex items-center justify-center text-muted-foreground"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-muted-foreground">
                  {MINI_WEEKDAYS.map((d) => (
                    <div key={d} className="py-1">
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
                  {miniDays.map((cell, idx) => {
                    if (!cell.day || !cell.ymd) {
                      return <div key={`empty-${idx}`} />;
                    }
                    const isSelected = cell.ymd === selectedDate;
                    const isToday = cell.ymd === todayYmd;
                    const hasMeetings = (meetingsByDate.get(cell.ymd)?.length || 0) > 0;

                    return (
                      <button
                        key={cell.ymd}
                        type="button"
                        onClick={() => setSelectedDate(cell.ymd!)}
                        className={`relative mx-auto h-8 w-8 rounded-lg flex flex-col items-center justify-center transition-colors ${
                          isSelected
                            ? "bg-emerald-600 text-white font-bold"
                            : isToday
                              ? "text-emerald-600 font-bold hover:bg-emerald-500/10"
                              : "text-foreground hover:bg-muted"
                        }`}
                      >
                        <span>{cell.day}</span>
                        {hasMeetings && (
                          <span
                            className={`h-1 w-1 rounded-full absolute bottom-1 ${
                              isSelected ? "bg-white" : "bg-emerald-500"
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-border/80 bg-card shadow-xs p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground">Meeting Summary</span>
                  <span className="text-[11px] text-muted-foreground">({selectedDate})</span>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-muted-foreground">
                      <span className="h-2 w-2 rounded-full bg-blue-600" />
                      Scheduled
                    </span>
                    <span className="font-bold text-foreground">{summary.scheduled}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-muted-foreground">
                      <span className="h-2 w-2 rounded-full bg-amber-500" />
                      In Progress
                    </span>
                    <span className="font-bold text-foreground">{summary.inProgress}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-muted-foreground">
                      <span className="h-2 w-2 rounded-full bg-emerald-600" />
                      Completed
                    </span>
                    <span className="font-bold text-foreground">{summary.completed}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-muted-foreground">
                      <span className="h-2 w-2 rounded-full bg-rose-600" />
                      Cancelled
                    </span>
                    <span className="font-bold text-foreground">{summary.cancelled}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs font-bold text-foreground">
                  <span>Total Meetings</span>
                  <span>{summary.total}</span>
                </div>
              </div>

              <div className="rounded-xl border border-border/80 bg-card shadow-xs p-4 space-y-2">
                <div className="text-xs font-bold text-foreground mb-1">Quick Filters</div>
                {[
                  { label: "Yesterday", ymd: yesterdayYmd },
                  { label: "Today", ymd: todayYmd },
                  { label: "Tomorrow", ymd: tomorrowYmd },
                ].map((item) => {
                  const active = selectedDate === item.ymd;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => selectDateAndSyncMonth(item.ymd)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                        active
                          ? "bg-emerald-500/10 text-emerald-700 font-semibold"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <CalendarIcon className="h-3.5 w-3.5" />
                        {item.label}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </TabsContent>

        {/* ===================== TAB 2: BOOKING PAGES & APPOINTMENTS ===================== */}
        {!isEmployeePortal && (
          <TabsContent value="bookings" className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-foreground">Public Appointment Booking Pages</h2>
                <p className="text-xs text-muted-foreground">
                  Publish timezone-safe booking links with buffer windows, daily capacity caps, and automatic video room provisioning.
                </p>
              </div>
              <Button type="button" variant="primary" size="sm" onClick={openCreateBookingType}>
                <Plus className="size-4" />
                New Booking Page
              </Button>
            </div>

            {bookingTypes.length === 0 ? (
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="py-12 text-center space-y-3">
                  <div className="size-12 mx-auto rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <CalendarClock className="size-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-foreground">
                      No Booking Pages Configured
                    </h3>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      Create an interview or consultation booking page so candidates and external partners can reserve open slots without double-booking conflicts.
                    </p>
                  </div>
                  <Button type="button" variant="primary" size="sm" onClick={openCreateBookingType}>
                    <Plus className="size-4" />
                    Create Booking Page
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {bookingTypes.map((bt) => {
                  // CAL-DEF-011: Point booking links at the canonical user-facing /book route rather than exposing the raw JSON API path.
                  const publicPath = `/book/${tenantId || ":tenantId"}/${bt.slug}`;
                  const publicFullUrl = origin ? `${origin}${publicPath}` : publicPath;
                  const activeDays = WEEKDAY_META.filter(
                    (d) => (bt.weeklyAvailability?.[d.day]?.length || 0) > 0
                  ).map((d) => d.short);

                  return (
                    <Card
                      key={bt.id}
                      className="border border-border/80 rounded-xl bg-card shadow-xs flex flex-col justify-between"
                    >
                      <CardHeader className="pb-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <CardTitle className="text-base font-semibold truncate">
                              {bt.title}
                            </CardTitle>
                            <code className="text-[11px] font-mono text-primary block truncate">
                              /{bt.slug}
                            </code>
                          </div>
                          <Badge variant={bt.isActive ? "success" : "secondary"}>
                            {bt.isActive ? "Active" : "Paused"}
                          </Badge>
                        </div>
                        {bt.description && (
                          <CardDescription className="text-xs line-clamp-2">
                            {bt.description}
                          </CardDescription>
                        )}
                      </CardHeader>

                      <CardContent className="space-y-4">
                        <div className="rounded-lg border border-border/70 bg-muted/30 p-3 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">Host</span>
                            <span className="font-medium text-foreground truncate">{bt.hostName}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">Duration & Buffers</span>
                            <span className="font-mono text-[11px]">
                              {bt.durationMinutes}m ({bt.bufferBeforeMinutes}m / {bt.bufferAfterMinutes}m)
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">Daily Cap</span>
                            <span className="font-mono text-[11px]">
                              {bt.maxBookingsPerDay === 0 ? "Unlimited" : `${bt.maxBookingsPerDay} / day`}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">Video Provider</span>
                            <Badge variant="soft" className="text-[10px]">
                              {bt.conferenceProvider
                                ? PROVIDER_LABELS[bt.conferenceProvider]
                                : "In-Person / None"}
                            </Badge>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">Days ({bt.timezone})</span>
                            <span className="text-[11px] text-foreground">
                              {activeDays.length > 0 ? activeDays.join(", ") : "None"}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-border/60">
                          <Button
                            type="button"
                            size="xs"
                            variant="soft"
                            onClick={() => copyText(publicFullUrl, "Public booking URL")}
                          >
                            <Link2 className="size-3" />
                            Copy URL
                          </Button>
                          <Button
                            asChild
                            size="xs"
                            variant="outline"
                          >
                            <Link href={publicPath} target="_blank" rel="noopener noreferrer">
                              <ExternalLink className="size-3" />
                              Open
                            </Link>
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => {
                              setSlotInspectTarget(bt);
                              setSlotInspectDate(todayYmd);
                            }}
                          >
                            <Clock className="size-3" />
                            Live Slots
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => openEditBookingType(bt)}
                          >
                            <Edit className="size-3" />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            className="text-rose-600 hover:bg-rose-500/10 ml-auto"
                            aria-label={`Delete booking page ${bt.title}`}
                            onClick={() => setDeleteBtTarget(bt)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Booked Appointments Table */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle id="booked-appointments-heading" className="text-base font-semibold">
                  Booked External Appointments ({appointments.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Cancelling an appointment immediately frees its time slot and buffer window.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="booked-appointments-heading"
                  className="overflow-x-auto border-t border-border/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Table className="border-0 rounded-none">
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                          Invitee
                        </TableHead>
                        <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                          Booking Page
                        </TableHead>
                        <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                          Date & Slot
                        </TableHead>
                        <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                          Video Room
                        </TableHead>
                        <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                          Status
                        </TableHead>
                        <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                          Action
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {appointments.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-8 text-xs text-muted-foreground"><EmptyState compact title="No external appointments booked yet" description="Share a public booking page URL to start receiving bookings." className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                        </TableRow>
                      ) : (
                        appointments.map((appt) => (
                          <TableRow key={appt.id} className="hover:bg-muted/40 transition-colors">
                            <TableCell className="text-xs">
                              <div className="font-semibold text-foreground">{appt.inviteeName}</div>
                              <div className="text-[11px] text-muted-foreground">
                                {appt.inviteeEmail}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              <div className="font-medium text-foreground">
                                {appt.bookingTypeTitle}
                              </div>
                              <div className="font-mono text-[11px] text-muted-foreground">
                                /{appt.bookingTypeSlug}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs whitespace-nowrap">
                              <div className="font-mono font-semibold text-foreground">
                                {appt.dateYmd} ({formatTimeHm12h(appt.startTime)} - {formatTimeHm12h(appt.endTime)})
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {appt.timezone} ({appt.durationMinutes}m)
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              {appt.joinUrl ? (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5">
                                    <Badge variant="soft" className="text-[10px]">
                                      {appt.conferenceProvider
                                        ? PROVIDER_LABELS[appt.conferenceProvider]
                                        : "Video"}
                                    </Badge>
                                    <a
                                      href={appt.joinUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                                    >
                                      Join <ExternalLink className="size-3" />
                                    </a>
                                  </div>
                                  {appt.passcode && (
                                    <div className="text-[10px] font-mono text-muted-foreground">
                                      Passcode: {appt.passcode}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-[11px]">No link</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={appt.status === "confirmed" ? "success" : "destructive"}
                              >
                                {appt.status === "confirmed" ? "Confirmed" : "Cancelled"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap">
                              {appt.status === "confirmed" ? (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="ghost"
                                  className="text-rose-600 hover:bg-rose-500/10"
                                  onClick={() => {
                                    setCancelApptTarget(appt);
                                    setCancelApptReason("");
                                  }}
                                >
                                  <Ban className="size-3" />
                                  Cancel
                                </Button>
                              ) : (
                                <span className="text-[11px] text-muted-foreground">
                                  Slot released
                                </span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* ===================== TAB 3: LIVE VIDEO CONFERENCING HUB ===================== */}
        {!isEmployeePortal && (
          <TabsContent value="conferencing" className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Unified Live Video Conferencing Hub
                </h2>
                <p className="text-xs text-muted-foreground">
                  Configure Zoom Meetings, Zoho Meeting, Microsoft Teams, Google Meet, and built-in Jitsi Meet with AES-256-GCM Vault secret storage and live RFC-5545 .ics room provisioning.
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="min-h-11 px-4"
                onClick={() => openInstantRoomModal()}
              >
                <Sparkles className="size-4" />
                Provision Instant Room
              </Button>
            </div>

            <Alert variant="ghost-info" icon={<Lock className="size-4" />}>
              <AlertTitle>Zero-Plaintext Secret Vault &amp; Honest Live Provisioning</AlertTitle>
              <AlertDescription>
                OAuth secrets and tokens are encrypted using tenant-scoped AES-256-GCM. Unconfigured Zoom, Meet, Teams, and Zoho providers fail closed without fabricating preview URLs.
              </AlertDescription>
            </Alert>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {videoProviders.map((prov) => {
                const readinessInfo = resolveConferencingReadinessDisplay(prov);
                const readinessLabel =
                  readinessInfo.state === "live"
                    ? "Live Room Join"
                    : readinessInfo.state === "needs_reconnect"
                      ? "Reconnect Required"
                      : readinessInfo.state === "planned"
                        ? "Sandbox / Planned"
                        : "Provider Not Configured";

                return (
                  <Card
                    key={prov.id}
                    data-testid={`conferencing-provider-card-${prov.id}`}
                    className="border border-border/80 rounded-xl bg-card shadow-xs flex flex-col justify-between"
                  >
                    <CardHeader className="pb-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Video className="size-4 text-primary shrink-0" />
                            <CardTitle className="text-base font-semibold">{prov.name}</CardTitle>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge variant="outline" className="text-[10px] font-mono">
                              {prov.authType}
                            </Badge>
                            {prov.oauthConnected && (
                              <Badge variant="success" className="text-[10px]">
                                OAuth Connected
                              </Badge>
                            )}
                            {prov.supportsPasscode && (
                              <Badge variant="soft" className="text-[10px]">
                                Passcode
                              </Badge>
                            )}
                            {prov.supportsCustomServerUrl && (
                              <Badge variant="purple" className="text-[10px]">
                                Self-Hosted URL
                              </Badge>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <Badge
                            variant={
                              prov.configured && prov.enabled
                                ? "success"
                                : prov.configured
                                  ? "warning"
                                  : "secondary"
                            }
                          >
                            {prov.configured && prov.enabled
                              ? "Enabled"
                              : prov.configured
                                ? "Paused"
                                : "Unconfigured"}
                          </Badge>
                          <Badge
                            variant={readinessInfo.badgeVariant}
                            data-testid={`conferencing-readiness-${prov.id}`}
                            className="text-[10px]"
                          >
                            {readinessLabel}
                          </Badge>
                        </div>
                      </div>
                      <CardDescription className="text-xs leading-relaxed">
                        {prov.description}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="space-y-4">
                      <div className="rounded-lg border border-border/70 bg-muted/30 p-3 space-y-1.5 text-xs">
                        {prov.fields.map((field) => {
                          const val = field.secret
                            ? prov.hasSecrets?.[field.key]
                              ? prov.maskedSecrets?.[field.key] || "Encrypted"
                              : "Not set"
                            : prov.config?.[field.key] || field.defaultValue || "Not set";
                          return (
                            <div key={field.key} className="flex items-center justify-between gap-2">
                              <span className="text-muted-foreground truncate">{field.label}</span>
                              <span className="font-mono text-[11px] truncate max-w-[155px]" title={val}>
                                {val}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {!readinessInfo.isLive && (
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          {readinessInfo.description}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                        <Button
                          type="button"
                          size="sm"
                          variant="soft"
                          className="min-h-11 px-3 text-xs"
                          onClick={() => openInstantRoomModal(prov.id)}
                        >
                          <Video className="size-3.5" />
                          Instant Room
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={prov.configured ? "outline" : "primary"}
                          className="min-h-11 px-3 text-xs"
                          onClick={() => openConfigureProvider(prov)}
                        >
                          <Settings2 className="size-3.5" />
                          Configure Provider
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>
        )}
      </Tabs>

      {/* ===================== PRESERVED MODALS: INTERNAL HR MEETINGS ===================== */}

      {/* Schedule / Edit Meeting Modal */}
      <Dialog
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle>{editTarget ? "Edit Meeting" : "Schedule New Meeting"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleFormSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="hr-meeting-title">
                Meeting Title <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="hr-meeting-title"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. Q1 Planning Meeting"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hr-meeting-desc">Description</Label>
              <Textarea
                id="hr-meeting-desc"
                rows={3}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="e.g. Quarterly planning session to review goals..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hr-meeting-type">
                Meeting Type <span className="text-rose-500">*</span>
              </Label>
              <Select value={formTypeId} onValueChange={setFormTypeId}>
                <SelectTrigger id="hr-meeting-type">
                  <SelectValue placeholder="Select Meeting Type" />
                </SelectTrigger>
                <SelectContent>
                  {meetingTypes.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hr-meeting-room">Meeting Room</Label>
              <Select value={formRoomId} onValueChange={setFormRoomId}>
                <SelectTrigger id="hr-meeting-room">
                  <SelectValue placeholder="Select Meeting Room" />
                </SelectTrigger>
                <SelectContent>
                  {meetingRooms.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {`${r.name} (${r.roomType === "virtual" ? "Virtual" : "Physical"})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hr-meeting-date">
                Meeting Date <span className="text-rose-500">*</span>
              </Label>
              <DatePickerInput
                id="hr-meeting-date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="hr-meeting-start">
                  Start Time <span className="text-rose-500">*</span>
                </Label>
                <TimeSelect12h
                  id="hr-meeting-start"
                  value={formStartTime}
                  onChange={setFormStartTime}
                  aria-label="Meeting start time"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-meeting-end">
                  End Time <span className="text-rose-500">*</span>
                </Label>
                <TimeSelect12h
                  id="hr-meeting-end"
                  value={formEndTime}
                  onChange={setFormEndTime}
                  aria-label="Meeting end time"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hr-meeting-org">
                Organizer <span className="text-rose-500">*</span>
              </Label>
              <Select value={formOrganizerId} onValueChange={setFormOrganizerId}>
                <SelectTrigger id="hr-meeting-org">
                  <SelectValue placeholder="Select Organizer" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {`${emp.firstName} ${emp.lastName}`.trim()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hr-meeting-rec">
                Recurrence <span className="text-rose-500">*</span>
              </Label>
              <Select value={formRecurrence} onValueChange={setFormRecurrence}>
                <SelectTrigger id="hr-meeting-rec">
                  <SelectValue placeholder="Select Recurrence" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hr-meeting-rec-end">Recurrence End Date</Label>
              <DatePickerInput
                id="hr-meeting-rec-end"
                value={formRecurrenceEnd}
                onChange={(e) => setFormRecurrenceEnd(e.target.value)}
              />
            </div>

            <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="hr-meeting-mode">Meeting Format</Label>
                  <select
                    id="hr-meeting-mode"
                    value={formMode}
                    onChange={(e) => setFormMode(e.target.value as any)}
                    className="w-full min-h-[44px] px-3 rounded-md border border-input bg-background text-base"
                  >
                    <option value="online">Online Video</option>
                    <option value="hybrid">Hybrid (Room + Video)</option>
                    <option value="in_person">In-Person Only</option>
                  </select>
                </div>
                {formMode !== "in_person" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="hr-meeting-provider">Video Provider</Label>
                    <select
                      id="hr-meeting-provider"
                      value={formProviderId}
                      onChange={(e) => setFormProviderId(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-md border border-input bg-background text-base"
                    >
                      <option value="">No external video room</option>
                      <option value="zoom">Zoom Meeting</option>
                      <option value="google-meet">Google Meet</option>
                      <option value="zoho-meeting">Zoho Meeting</option>
                      <option value="microsoft-teams">Microsoft Teams</option>
                    </select>
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-meeting-ext-guests">External Guest Emails (comma-separated, receives ICS invite)</Label>
                <Input
                  id="hr-meeting-ext-guests"
                  value={formExternalGuests}
                  onChange={(e) => setFormExternalGuests(e.target.value)}
                  placeholder="guest@partner.com, advisor@company.com"
                  className="h-11 text-base"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hr-meeting-agenda">Agenda</Label>
              <Textarea
                id="hr-meeting-agenda"
                rows={3}
                value={formAgenda}
                onChange={(e) => setFormAgenda(e.target.value)}
                placeholder={"e.g. 1. Review last quarter results\n2. Set new targets..."}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending} variant="success">
                {saveMutation.isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Update Meeting Status Modal */}
      <Dialog open={Boolean(statusTarget)} onOpenChange={(o) => !o && setStatusTarget(null)}>
        <DialogContent className="sm:max-w-sm overscroll-contain">
          <DialogHeader>
            <DialogTitle>Update Meeting Status</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="hr-meeting-status">
                Status <span className="text-rose-500">*</span>
              </Label>
              <Select value={nextStatus} onValueChange={setNextStatus}>
                <SelectTrigger id="hr-meeting-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStatusTarget(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="success"
                disabled={statusMutation.isPending}
                onClick={() =>
                  statusTarget &&
                  statusMutation.mutate({ id: statusTarget.id, status: nextStatus })
                }
              >
                {statusMutation.isPending ? "Updating..." : "Update Status"}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Meeting Confirmation Modal */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent variant="modal" className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle>Delete Meeting</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete{" "}
            <span className="font-semibold text-foreground">{deleteTarget?.title}</span>? This
            action cannot be undone.
          </p>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              autoFocus
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===================== NEW MODALS: BOOKING TYPES, SLOTS, CONFERENCING ===================== */}

      {/* Create / Edit Booking Type Modal */}
      <Dialog open={bookingTypeModalOpen} onOpenChange={setBookingTypeModalOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarClock className="size-5 text-primary" />
              {editingBookingTypeId ? "Edit Booking Page" : "Create Booking Page"}
            </DialogTitle>
            <DialogDescription>
              Define slot duration, buffers, daily limits, video conferencing provider, and weekly availability hours.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleBookingTypeSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="bt-title">
                  Booking Title <span className="text-rose-600">*</span>
                </Label>
                <Input
                  id="bt-title"
                  value={btTitle}
                  onChange={(e) => setBtTitle(e.target.value)}
                  placeholder="e.g. 30-Min Candidate Screening"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bt-slug">URL Slug</Label>
                <Input
                  id="bt-slug"
                  value={btSlug}
                  onChange={(e) => setBtSlug(e.target.value)}
                  placeholder="candidate-screening (auto if blank)"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bt-desc">Description</Label>
              <Textarea
                id="bt-desc"
                rows={2}
                value={btDescription}
                onChange={(e) => setBtDescription(e.target.value)}
                placeholder="Displayed to invitees on the public booking page"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="bt-host-name">
                  Host Name <span className="text-rose-600">*</span>
                </Label>
                <Input
                  id="bt-host-name"
                  value={btHostName}
                  onChange={(e) => setBtHostName(e.target.value)}
                  placeholder="HR Recruiter"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bt-host-email">Host Email</Label>
                <Input
                  id="bt-host-email"
                  type="email"
                  value={btHostEmail}
                  onChange={(e) => setBtHostEmail(e.target.value)}
                  placeholder="recruiter@company.example"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bt-tz">IANA Timezone</Label>
                <Select value={effectiveBtTimezone} onValueChange={setBtTimezone}>
                  <SelectTrigger id="bt-tz" className="text-xs">
                    <SelectValue placeholder="Select timezone" />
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

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="bt-duration">Duration (min)</Label>
                <Input
                  id="bt-duration"
                  type="number"
                  min={5}
                  max={480}
                  value={btDuration}
                  onChange={(e) => setBtDuration(Number(e.target.value) || 30)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bt-buf-before">Buffer Before</Label>
                <Input
                  id="bt-buf-before"
                  type="number"
                  min={0}
                  max={240}
                  value={btBufferBefore}
                  onChange={(e) => setBtBufferBefore(Number(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bt-buf-after">Buffer After</Label>
                <Input
                  id="bt-buf-after"
                  type="number"
                  min={0}
                  max={240}
                  value={btBufferAfter}
                  onChange={(e) => setBtBufferAfter(Number(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bt-max-day">Max / Day (0=Inf)</Label>
                <Input
                  id="bt-max-day"
                  type="number"
                  min={0}
                  max={500}
                  value={btMaxPerDay}
                  onChange={(e) => setBtMaxPerDay(Number(e.target.value) || 0)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div className="space-y-1.5">
                <Label htmlFor="bt-provider">Conference Provider</Label>
                <Select value={btProvider} onValueChange={setBtProvider}>
                  <SelectTrigger id="bt-provider">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None (In-Person / Phone)</SelectItem>
                    <SelectItem value="jitsi">Jitsi Meet (Built-in Live)</SelectItem>
                    <SelectItem value="zoom">Zoom Meetings</SelectItem>
                    <SelectItem value="zoho_meeting">Zoho Meeting</SelectItem>
                    <SelectItem value="microsoft_teams">Microsoft Teams</SelectItem>
                    <SelectItem value="google_meet">Google Meet</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border/80 px-3 py-2">
                <Label htmlFor="bt-active" className="text-xs font-semibold cursor-pointer">
                  Publicly Active
                </Label>
                <Switch id="bt-active" checked={btIsActive} onCheckedChange={setBtIsActive} />
              </div>
            </div>

            <fieldset className="space-y-2 rounded-xl border border-border/80 p-3.5">
              <legend className="text-xs font-bold uppercase tracking-wider text-foreground px-1">
                Weekly Availability Hours
              </legend>
              <div className="space-y-2">
                {btWeekdays.map((row, idx) => (
                  <div
                    key={row.day}
                    className="grid grid-cols-12 gap-2 items-center text-xs"
                  >
                    <div className="col-span-4 flex items-center gap-2">
                      <input
                        id={`bt-day-${row.day}`}
                        type="checkbox"
                        checked={row.enabled}
                        onChange={(e) =>
                          setBtWeekdays((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, enabled: e.target.checked } : item
                            )
                          )
                        }
                        className="accent-primary"
                      />
                      <Label htmlFor={`bt-day-${row.day}`} className="text-xs cursor-pointer">
                        {row.label}
                      </Label>
                    </div>
                    <div className="col-span-4">
                      <TimeSelect12h
                        disabled={!row.enabled}
                        value={row.start}
                        aria-label={`${row.label} start time`}
                        onChange={(val) =>
                          setBtWeekdays((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, start: val } : item
                            )
                          )
                        }
                      />
                    </div>
                    <div className="col-span-4">
                      <TimeSelect12h
                        disabled={!row.enabled}
                        value={row.end}
                        aria-label={`${row.label} end time`}
                        onChange={(val) =>
                          setBtWeekdays((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, end: val } : item
                            )
                          )
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBookingTypeModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={saveBookingTypeMutation.isPending}
              >
                {saveBookingTypeMutation.isPending ? "Saving..." : "Save Booking Page"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Inspect Live Open Slots Modal */}
      <Dialog
        open={Boolean(slotInspectTarget)}
        onOpenChange={(o) => !o && setSlotInspectTarget(null)}
      >
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clock className="size-5 text-primary" />
              Live Open Slots: {slotInspectTarget?.title}
            </DialogTitle>
            <DialogDescription>
              Real-time slot computation factoring weekday hours, buffers, existing confirmed bookings, and daily limits.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="inspect-slot-date">Select Date</Label>
                <DatePickerInput
                  id="inspect-slot-date"
                  value={slotInspectDate}
                  onChange={(e) => setSlotInspectDate(e.target.value)}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => refetchLiveSlots()}
              >
                <RefreshCw className="size-4" />
                Refresh
              </Button>
            </div>

            {liveSlotsLoading ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                Computing open slots...
              </div>
            ) : !liveSlots ? (
              <Alert variant="ghost-warning">
                <AlertTitle>Unable to load live slots</AlertTitle>
                <AlertDescription>
                  Ensure this booking page is marked Active so public slot lookups are enabled.
                </AlertDescription>
              </Alert>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap text-xs rounded-lg border border-border/70 bg-muted/20 p-3">
                  <span>Timezone: {liveSlots.timezone}</span>
                  <span>Confirmed: {liveSlots.confirmedCount}</span>
                  <span>
                    Remaining:{" "}
                    {liveSlots.remainingCapacity === null ? "Unlimited" : liveSlots.remainingCapacity}
                  </span>
                </div>

                {liveSlots.dailyLimitReached ? (
                  <Alert variant="ghost-warning">
                    <AlertTitle>Daily Capacity Limit Reached</AlertTitle>
                    <AlertDescription>
                      Maximum bookings ({liveSlots.maxBookingsPerDay}) reached for {liveSlots.dateYmd}.
                    </AlertDescription>
                  </Alert>
                ) : liveSlots.slots.length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg">
                    No open slots available on {liveSlots.dateYmd}.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {liveSlots.slots.map((slot) => (
                      <div
                        key={slot.startIso}
                        className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-center font-mono text-xs font-semibold text-primary"
                      >
                        {formatTimeHm12h(slot.startTime)} - {formatTimeHm12h(slot.endTime)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setSlotInspectTarget(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Booking Page Confirmation */}
      <Dialog open={Boolean(deleteBtTarget)} onOpenChange={(o) => !o && setDeleteBtTarget(null)}>
        <DialogContent variant="modal" className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle>Delete Booking Page</DialogTitle>
            <DialogDescription>
              Delete <span className="font-semibold text-foreground">{deleteBtTarget?.title}</span>? Public booking links for this slug will immediately stop accepting reservations.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              autoFocus
              onClick={() => setDeleteBtTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteBookingTypeMutation.isPending}
              onClick={() => deleteBtTarget && deleteBookingTypeMutation.mutate(deleteBtTarget.id)}
            >
              {deleteBookingTypeMutation.isPending ? "Deleting..." : "Delete Page"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Booked Appointment Confirmation */}
      <Dialog
        open={Boolean(cancelApptTarget)}
        onOpenChange={(o) => !o && setCancelApptTarget(null)}
      >
        <DialogContent variant="modal" className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle>Cancel Booked Appointment</DialogTitle>
            <DialogDescription>
              Cancel appointment with{" "}
              <span className="font-semibold text-foreground">{cancelApptTarget?.inviteeName}</span>{" "}
              on {cancelApptTarget?.dateYmd} ({cancelApptTarget?.startTime})? The slot will be freed immediately.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="cancel-appt-reason">Cancellation Reason (Optional)</Label>
              <Input
                id="cancel-appt-reason"
                value={cancelApptReason}
                onChange={(e) => setCancelApptReason(e.target.value)}
                placeholder="e.g. Rescheduled at invitee request"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                autoFocus
                onClick={() => setCancelApptTarget(null)}
              >
                Keep Appointment
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={cancelAppointmentMutation.isPending}
                onClick={() =>
                  cancelApptTarget &&
                  cancelAppointmentMutation.mutate({
                    id: cancelApptTarget.id,
                    reason: cancelApptReason.trim() || undefined,
                  })
                }
              >
                {cancelAppointmentMutation.isPending ? "Cancelling..." : "Cancel & Free Slot"}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Configure Video Conferencing Provider Modal */}
      <Dialog
        open={Boolean(configProviderTarget)}
        onOpenChange={(o) => {
          if (!o) {
            setConfigProviderTarget(null);
            setProvSecretValues({});
            setProvSecretVisible({});
          }
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Video className="size-5 text-primary" />
              Configure {configProviderTarget?.name}
            </DialogTitle>
            <DialogDescription>
              {configProviderTarget?.description}
            </DialogDescription>
          </DialogHeader>

          {configProviderTarget && (
            <form onSubmit={handleSaveProviderSubmit} className="space-y-4">

              <div className="flex items-center justify-between rounded-lg border border-border/80 px-3 py-2.5">
                <div>
                  <Label htmlFor="prov-enabled" className="text-xs font-semibold cursor-pointer">
                    Enable Provider
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Make this provider active for bookings and instant rooms.
                  </p>
                </div>
                <Switch
                  id="prov-enabled"
                  checked={provEnabled}
                  onCheckedChange={setProvEnabled}
                />
              </div>

              {configProviderTarget.fields.map((field) => {
                const fieldId = `prov-field-${field.key}`;

                if (field.secret) {
                  const isVisible = Boolean(provSecretVisible[field.key]);
                  const hasStored = Boolean(configProviderTarget.hasSecrets?.[field.key]);
                  const maskedVal = configProviderTarget.maskedSecrets?.[field.key];
                  return (
                    <div key={field.key} className="space-y-1.5">
                      <Label htmlFor={fieldId}>
                        {field.label}
                        {field.required && !hasStored && (
                          <span className="text-rose-600 ml-1" aria-hidden="true">*</span>
                        )}
                      </Label>
                      <div className="relative">
                        <Input
                          id={fieldId}
                          name={field.key}
                          type={isVisible ? "text" : "password"}
                          value={provSecretValues[field.key] || ""}
                          onChange={(e) =>
                            setProvSecretValues((prev) => ({
                              ...prev,
                              [field.key]: e.target.value,
                            }))
                          }
                          placeholder={
                            hasStored
                              ? `Stored: ${maskedVal || "****"} (leave blank to keep)`
                              : field.placeholder || `Enter ${field.label}`
                          }
                          required={provEnabled && field.required && !hasStored}
                          autoComplete="new-password"
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          className="pr-10 font-mono text-xs"
                        />
                        <button
                          type="button"
                          aria-pressed={isVisible}
                          aria-label={isVisible ? `Hide ${field.label}` : `Show ${field.label}`}
                          onClick={() =>
                            setProvSecretVisible((prev) => ({
                              ...prev,
                              [field.key]: !prev[field.key],
                            }))
                          }
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {isVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Stored with AES-256-GCM Vault encryption. Leave blank to retain the saved secret.
                      </p>
                    </div>
                  );
                }

                if (field.type === "select" && Array.isArray(field.options)) {
                  return (
                    <div key={field.key} className="space-y-1.5">
                      <Label htmlFor={fieldId}>{field.label}</Label>
                      <Select
                        value={provConfigValues[field.key] || field.defaultValue || field.options[0]}
                        onValueChange={(v) =>
                          setProvConfigValues((prev) => ({ ...prev, [field.key]: v }))
                        }
                      >
                        <SelectTrigger id={fieldId}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {field.options.map((opt) => (
                            <SelectItem key={opt} value={opt}>
                              {opt}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                }

                return (
                  <div key={field.key} className="space-y-1.5">
                    <Label htmlFor={fieldId}>
                      {field.label}
                      {field.required && (
                        <span className="text-rose-600 ml-1" aria-hidden="true">*</span>
                      )}
                    </Label>
                    <Input
                      id={fieldId}
                      name={field.key}
                      type={field.type === "url" ? "url" : field.type === "email" ? "email" : "text"}
                      value={provConfigValues[field.key] ?? ""}
                      onChange={(e) =>
                        setProvConfigValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder || field.defaultValue || ""}
                      required={provEnabled && field.required}
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className={field.type === "url" ? "font-mono text-xs" : undefined}
                    />
                    {field.isCustomUrl && (
                      <p className="text-[11px] text-muted-foreground">
                        SSRF-guarded: public HTTPS URL only.
                      </p>
                    )}
                  </div>
                );
              })}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfigProviderTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={saveProviderMutation.isPending}
                >
                  {saveProviderMutation.isPending ? "Saving..." : "Save Provider Config"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Provision Instant Room Modal */}
      <Dialog
        open={instantRoomOpen}
        onOpenChange={(o) => {
          setInstantRoomOpen(o);
          if (!o) setProvisionedRoom(null);
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Video className="size-5 text-primary" />
              Provision Instant Video Room
            </DialogTitle>
            <DialogDescription>
              Generate a join link, host link, optional passcode, and downloadable RFC-5545 .ics calendar invite.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleProvisionRoomSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="instant-provider">Video Provider</Label>
              <Select
                value={roomProviderId}
                onValueChange={(v) => setRoomProviderId(v as VideoConferencingProviderId)}
              >
                <SelectTrigger id="instant-provider" className="min-h-11 text-base">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PROVIDER_LABELS).map(([id, label]) => (
                    <SelectItem key={id} value={id}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedRoomReadiness && !selectedRoomReadiness.isLive && (
                <Alert variant="ghost-warning" className="mt-2">
                  <AlertTitle>{selectedRoomReadiness.label}</AlertTitle>
                  <AlertDescription>
                    {selectedRoomReadiness.description} No simulated join links will be generated.
                  </AlertDescription>
                </Alert>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="instant-title">
                Meeting Title <span className="text-rose-600">*</span>
              </Label>
              <Input
                id="instant-title"
                value={roomTitle}
                onChange={(e) => setRoomTitle(e.target.value)}
                placeholder="e.g. Executive Panel Interview"
                required
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="instant-date">Date</Label>
                <DatePickerInput
                  id="instant-date"
                  value={roomDate}
                  onChange={(e) => setRoomDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="instant-time">Start Time</Label>
                <TimeSelect12h
                  id="instant-time"
                  value={roomTime}
                  onChange={setRoomTime}
                  aria-label="Instant room start time"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="instant-dur">Duration (m)</Label>
                <Input
                  id="instant-dur"
                  type="number"
                  min={5}
                  max={1440}
                  value={roomDuration}
                  onChange={(e) => setRoomDuration(Number(e.target.value) || 30)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="instant-host-name">Host Name</Label>
                <Input
                  id="instant-host-name"
                  value={roomHostName}
                  onChange={(e) => setRoomHostName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="instant-host-email">Host Email</Label>
                <Input
                  id="instant-host-email"
                  type="email"
                  value={roomHostEmail}
                  onChange={(e) => setRoomHostEmail(e.target.value)}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
            </div>

            {(selectedRoomProvider?.supportsPasscode ?? true) && (
              <div className="flex items-center gap-2">
                <input
                  id="instant-passcode"
                  type="checkbox"
                  checked={roomPasscodeProtected}
                  onChange={(e) => setRoomPasscodeProtected(e.target.checked)}
                  className="accent-primary"
                />
                <Label htmlFor="instant-passcode" className="text-xs cursor-pointer">
                  Require meeting room passcode
                </Label>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setInstantRoomOpen(false)}
              >
                Close
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={provisionRoomMutation.isPending}
              >
                {provisionRoomMutation.isPending ? "Provisioning..." : "Generate Room & .ics"}
              </Button>
            </div>
          </form>

          {provisionedRoom && (
            <div
              className="mt-2 pt-4 border-t border-border/70 space-y-3"
              role="status"
              aria-live="polite"
            >
              <Alert variant="ghost-success" icon={<CheckCircle2 className="size-4" />}>
                <AlertTitle>{provisionedRoom.providerName} Room Ready</AlertTitle>
                <AlertDescription>
                  Room code: <span className="font-mono font-semibold">{provisionedRoom.roomCode}</span>
                  {provisionedRoom.passcode ? ` | Passcode: ${provisionedRoom.passcode}` : ""}
                </AlertDescription>
              </Alert>

              <div className="space-y-2 text-xs">
                <div className="space-y-1">
                  <span className="text-muted-foreground font-medium">Join URL</span>
                  <div className="flex items-center gap-1.5">
                    <code className="flex-1 font-mono text-[11px] bg-muted/50 border border-border rounded-md px-2.5 py-1.5 break-all">
                      {provisionedRoom.joinUrl}
                    </code>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => copyText(provisionedRoom.joinUrl, "Join URL")}
                    >
                      <Copy className="size-3" />
                    </Button>
                    <Button asChild size="xs" variant="soft">
                      <a
                        href={provisionedRoom.joinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Open join URL in new tab"
                      >
                        <ExternalLink className="size-3" />
                      </a>
                    </Button>
                  </div>
                </div>

                {provisionedRoom.passcode && (
                  <div className="flex items-center justify-between rounded-md border border-border/70 px-3 py-2 bg-muted/20">
                    <span className="text-muted-foreground">Room Passcode</span>
                    <div className="flex items-center gap-2">
                      <code className="font-mono font-bold text-foreground">
                        {provisionedRoom.passcode}
                      </code>
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() => copyText(provisionedRoom.passcode!, "Room passcode")}
                      >
                        <Copy className="size-3" />
                      </Button>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1 flex-wrap">
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() =>
                      downloadIcsFile(
                        provisionedRoom.ics,
                        `${provisionedRoom.providerId}-${provisionedRoom.roomCode}.ics`
                      )
                    }
                  >
                    <Download className="size-4" />
                    Download .ics Invite
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => copyText(provisionedRoom.ics, ".ics calendar invite")}
                  >
                    <Copy className="size-4" />
                    Copy .ics Text
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
