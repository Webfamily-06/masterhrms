"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Image from "next/image";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, getAuthHeaders } from "@/lib/api";
import { useSession, useCurrentProfile } from "@/lib/session";
import { useWorkspaceSettings } from "@/context/workspace-settings-context";
import {
  resolveEffectiveTimeZone,
  getDateKeyInTimeZone,
  getTimeHmInTimeZone,
  formatTimeInTimeZone,
  parseRRuleInterval,
  parseRRuleToFormState,
  unwrapSharesResponse,
  hasElevatedCalendarAccess,
  isExplicitPermissionDenied,
  canOverrideSchedulingConflicts,
  isCompositeReadOnlyEvent,
  buildRRuleString,
} from "@/lib/calendar-helpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  BookOpen,
  ChevronDown,
  Download,
  Search,
  RefreshCw,
  AlertCircle,
  Filter,
  CheckSquare,
  Globe,
  ShieldAlert,
  Upload,
  CalendarSync,
} from "lucide-react";
import { CsvIcon } from "@/components/ui/document-export-icons";
import { toast } from "sonner";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  startOfYear,
  endOfYear,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  addWeeks,
  subWeeks,
  addDays,
  subDays,
  addYears,
  subYears,
} from "date-fns";
import { cn } from "@/lib/utils";
import { EligibleRecipient } from "./organization-member-selector";
import { CalendarGridViews } from "./calendar-grid-views";
import { CalendarCreateEventModal } from "./calendar-event-modal";
import { IcsImportDialog } from "./ics-import-dialog";
import { ExternalCalendarSyncPanel } from "./external-calendar-sync-panel";
import {
  CalendarAuditModal,
  CalendarConfirmActionDialog,
  CalendarConflictModal,
  CalendarCreateCategoryModal,
  CalendarDetailModal,
  CalendarRecurrenceScopeModal,
} from "./calendar-detail-modal";
import {
  CalendarAuditLog,
  CalendarCategory,
  CalendarConflictInfo,
  CalendarErrorLike,
  CalendarEventItem,
  CalendarEventPayload,
  CalendarFormDraftState,
  CalendarRecurrenceScope,
  CalendarRoom,
  CalendarShare,
  CalendarViewMode,
  COLOR_SWATCHES,
  DEFAULT_CATEGORY_STYLES,
  cleanCalendarText,
  getInitialNewEvent,
  normalizeConflictPayload,
} from "./calendar-types";

export {
  type CalendarRoom,
  type CalendarAttendeeConflict,
  type CalendarRoomConflict,
  type CalendarConflictInfo,
  type CalendarAuditLog,
  type CalendarEventPayload,
  type CalendarErrorLike,
  type CalendarShare,
  type CalendarReminderItem,
  type CalendarCategory,
  type CalendarEventItem,
  REMINDER_PRESET_OPTIONS,
  formatReminderLabel,
  cleanCalendarText,
  createDefaultReminder,
  getInitialNewEvent,
} from "./calendar-types";
export { ReminderSectionEditor } from "./calendar-reminder-editor";
export { buildRRuleString } from "@/lib/calendar-helpers";

interface UnifiedCalendarAppProps {
  mode?: "hr" | "apps" | "canonical" | "me";
  title?: string;
}

const BASE_SIDEBAR_CATEGORIES = [
  "Meetings",
  "Training",
  "Leave & Time Off",
  "Holidays",
  "Birthdays",
  "Work Anniversaries",
  "Candidate Interviews",
  "Candidate Onboarding",
  "Company Event",
  "Team Event",
  "Todo & Tasks",
  "General Events",
] as const;

const SIDEBAR_CATEGORY_ALIAS_MAP: Record<string, string> = {
  meeting: "Meetings",
  meetings: "Meetings",
  training: "Training",
  leave: "Leave & Time Off",
  "leave & time off": "Leave & Time Off",
  holiday: "Holidays",
  holidays: "Holidays",
  birthday: "Birthdays",
  birthdays: "Birthdays",
  anniversary: "Work Anniversaries",
  "work anniversaries": "Work Anniversaries",
  interview: "Candidate Interviews",
  "candidate interviews": "Candidate Interviews",
  onboarding: "Candidate Onboarding",
  "candidate onboarding": "Candidate Onboarding",
  organization: "Company Event",
  "company event": "Company Event",
  team: "Team Event",
  "team event": "Team Event",
  todo: "Todo & Tasks",
  "todo & tasks": "Todo & Tasks",
  event: "General Events",
  general: "General Events",
  "general events": "General Events",
};

function canonicalSidebarCategoryKey(raw?: string | null): string {
  const clean = String(raw || "").trim();
  if (!clean) return "General Events";
  return SIDEBAR_CATEGORY_ALIAS_MAP[clean.toLowerCase()] || clean;
}

function resolveCategorySwatchStyle(color: string) {
  if (color && !color.startsWith("#")) {
    return { bg: color, dot: color.split(" ")[0] || "bg-primary" };
  }
  const match = COLOR_SWATCHES.find((s) => s.hex.toLowerCase() === (color || "").toLowerCase());
  if (match) {
    return { bg: match.value, dot: match.dot };
  }
  return { bg: "bg-primary text-primary-foreground", dot: "bg-primary" };
}

function resolveInitialCalendarDate(): Date {
  if (typeof window !== "undefined") {
    const qDate = new URLSearchParams(window.location.search).get("date");
    if (qDate && /^\d{4}-\d{2}-\d{2}$/.test(qDate)) {
      const parsed = new Date(`${qDate}T12:00:00`);
      if (!isNaN(parsed.getTime())) {
        return parsed;
      }
    }
  }
  return new Date();
}

export function UnifiedCalendarApp({ mode = "hr", title = "Calendar" }: UnifiedCalendarAppProps) {
  const queryClient = useQueryClient();
  const { user } = useSession();
  const profile = useCurrentProfile();
  const { tenant: wsTenant, system: wsSystem } = useWorkspaceSettings();

  const tenantDefaultTz =
    wsTenant?.timezone ||
    profile.data?.tenant?.timezone ||
    wsSystem?.defaultTimezone ||
    null;

  const activeTimeZone = useMemo(
    () => resolveEffectiveTimeZone(tenantDefaultTz, null),
    [tenantDefaultTz]
  );

  const profileData = profile.data;

  const canReadHrComposite = useMemo(() => {
    const isEmployeePath = typeof window !== "undefined" && window.location.pathname.startsWith("/me");
    return !isEmployeePath && mode !== "apps" && mode !== "me" && hasElevatedCalendarAccess(user, profileData);
  }, [mode, user, profileData]);

  const isCalendarViewDenied = useMemo(
    () => isExplicitPermissionDenied("hrm.events.view", user, profileData),
    [user, profileData]
  );

  const isCalendarCreateDenied = useMemo(
    () => isExplicitPermissionDenied("hrm.events.create", user, profileData),
    [user, profileData]
  );

  const canManageSyncAddons = useMemo(
    () => hasElevatedCalendarAccess(user, profileData),
    [user, profileData]
  );

  const canOverrideConflicts = useMemo(
    () => canOverrideSchedulingConflicts(user, profileData),
    [user, profileData]
  );

  // Midnight-safe today key in active timezone (refreshes every 60s)
  const [clockTick, setClockTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setClockTick(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const todayDateStr = useMemo(
    () => getDateKeyInTimeZone(new Date(clockTick), activeTimeZone, false),
    [clockTick, activeTimeZone]
  );

  const [currentDate, setCurrentDate] = useState<Date>(() => resolveInitialCalendarDate());
  const [miniCalendarDate, setMiniCalendarDate] = useState<Date>(() => resolveInitialCalendarDate());
  const [viewMode, setViewMode] = useState<CalendarViewMode>(() => {
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      return "List";
    }
    return "Month";
  });
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setFilterDrawerOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Category filter state + search/status/source/organizer filters
  const [categoryToggles, setCategoryToggles] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const key of BASE_SIDEBAR_CATEGORIES) initial[key] = true;
    return initial;
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [participantFilter, setParticipantFilter] = useState("all");

  // Modal states
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventItem | null>(null);
  const [isEditingEvent, setIsEditingEvent] = useState(false);
  const [newCategoryModalOpen, setNewCategoryModalOpen] = useState(false);
  const [syncInfoModalOpen, setSyncInfoModalOpen] = useState(false);
  const [icsImportOpen, setIcsImportOpen] = useState(false);
  const [externalSyncOpen, setExternalSyncOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return Boolean(new URLSearchParams(window.location.search).get("calendarConnected"));
  });

  // Conflict & Recurrence scope modal states
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [conflictData, setConflictData] = useState<CalendarConflictInfo | null>(null);
  const [pendingPayload, setPendingPayload] = useState<CalendarEventPayload | null>(null);
  const [pendingAction, setPendingAction] = useState<"create" | "update" | null>(null);
  const [pendingRecurrenceScope, setPendingRecurrenceScope] = useState<CalendarRecurrenceScope | undefined>(undefined);

  const [recurrenceScopeModalOpen, setRecurrenceScopeModalOpen] = useState(false);
  const [recurrenceActionType, setRecurrenceActionType] = useState<"edit" | "cancel" | "delete">("edit");
  const [selectedRecurrenceScope, setSelectedRecurrenceScope] = useState<CalendarRecurrenceScope>("this_occurrence");
  const [cancelReason, setCancelReason] = useState("");

  // Non-recurring confirmations (replaces window.confirm)
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Audit logs state
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<CalendarAuditLog[]>([]);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);

  // Form states
  const [newCatName, setNewCatName] = useState("");
  const [newCatColor, setNewCatColor] = useState<string>(COLOR_SWATCHES[1].hex);
  const [newEvent, setNewEvent] = useState<CalendarFormDraftState>(() =>
    getInitialNewEvent(new Date(), tenantDefaultTz)
  );
  const [newEventTzOverride, setNewEventTzOverride] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<CalendarFormDraftState>(() =>
    getInitialNewEvent(new Date(), tenantDefaultTz)
  );
  const effectiveNewEvent = useMemo(
    () => ({
      ...newEvent,
      timezone: newEventTzOverride || activeTimeZone,
    }),
    [newEvent, newEventTzOverride, activeTimeZone]
  );

  const updateViewingDate = useCallback((next: Date | ((prev: Date) => Date)) => {
    setCurrentDate((prev) => {
      const resolved = typeof next === "function" ? next(prev) : next;
      setMiniCalendarDate(resolved);
      return resolved;
    });
  }, []);

  // Fetch Categories, Rooms & Eligible Recipients (for organizer/participant filter)
  const { data: dbCategories = [] } = useQuery<CalendarCategory[]>({
    queryKey: ["calendar-categories"],
    queryFn: async () => {
      try {
        const res = await api.get<{ data?: CalendarCategory[]; categories?: CalendarCategory[] } | CalendarCategory[]>(
          "/api/calendar/categories"
        );
        if (Array.isArray(res)) return res;
        if (Array.isArray(res?.data)) return res.data;
        if (Array.isArray(res?.categories)) return res.categories;
        return [];
      } catch {
        return [];
      }
    },
  });

  const { data: dbRooms = [] } = useQuery<CalendarRoom[]>({
    queryKey: ["calendar-rooms"],
    queryFn: async () => {
      try {
        const res = await api.get<{ data?: CalendarRoom[] } | CalendarRoom[]>("/api/calendar/rooms");
        if (Array.isArray(res)) return res;
        return Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  const { data: eligiblePeople = [] } = useQuery<EligibleRecipient[]>({
    queryKey: ["eligible-recipients", ""],
    queryFn: async () => {
      try {
        const res = await api.get<{ data?: EligibleRecipient[] } | EligibleRecipient[]>(
          "/api/calendar/eligible-recipients"
        );
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    staleTime: 60_000,
  });

  const { data: googleSyncStatus } = useQuery<{
    success?: boolean;
    implemented?: boolean;
    deferred?: boolean;
    status?: string;
    message?: string;
  } | null>({
    queryKey: ["calendar-google-sync-status"],
    queryFn: async () => {
      try {
        return await api.get("/api/calendar/google-sync/status");
      } catch (err) {
        const e = err as CalendarErrorLike;
        return {
          success: false,
          implemented: false,
          deferred: true,
          status: e?.response?.status === 403 ? "addon_required" : "unavailable",
          message: e?.message || "External Google Calendar sync add-on not enabled.",
        };
      }
    },
    enabled: syncInfoModalOpen && mode !== "me" && canManageSyncAddons,
    retry: false,
    staleTime: 60_000,
  });

  const categoryStyles = useMemo(() => {
    const map: Record<string, { bg: string; text: string; dot: string; label: string }> = {
      ...DEFAULT_CATEGORY_STYLES,
    };
    for (const cat of dbCategories) {
      const swatch = resolveCategorySwatchStyle(cat.color);
      if (!map[cat.name]) {
        map[cat.name] = {
          bg: swatch.bg,
          text: "text-foreground",
          dot: swatch.dot,
          label: cat.label || cat.name,
        };
      }
    }
    return map;
  }, [dbCategories]);

  const sidebarCategoryKeys = useMemo(() => {
    const merged = new Set<string>(BASE_SIDEBAR_CATEGORIES);
    for (const cat of dbCategories) {
      if (cat?.name) {
        merged.add(canonicalSidebarCategoryKey(cat.name));
      }
    }
    return Array.from(merged);
  }, [dbCategories]);

  // Dynamic query window (full year in Year view, 3-month window otherwise)
  const queryWindowStart = useMemo(() => {
    if (viewMode === "Year") return startOfYear(currentDate).toISOString();
    return startOfMonth(subMonths(currentDate, 1)).toISOString();
  }, [currentDate, viewMode]);

  const queryWindowEnd = useMemo(() => {
    if (viewMode === "Year") return endOfYear(currentDate).toISOString();
    return endOfMonth(addMonths(currentDate, 1)).toISOString();
  }, [currentDate, viewMode]);

  const windowCacheTag = useMemo(
    () => (viewMode === "Year" ? format(currentDate, "yyyy") : format(currentDate, "yyyy-MM")),
    [currentDate, viewMode]
  );

  // 1. Primary Calendar Events
  const {
    data: primaryEvents = [],
    isLoading: isLoadingPrimary,
    isError: isErrorPrimary,
    error: primaryError,
    refetch: refetchPrimary,
  } = useQuery<CalendarEventItem[]>({
    queryKey: [
      "calendar-events",
      windowCacheTag,
      participantFilter !== "all" ? participantFilter : undefined,
    ],
    enabled: !isCalendarViewDenied,
    queryFn: async () => {
      const params = new URLSearchParams({
        startDate: queryWindowStart,
        endDate: queryWindowEnd,
      });
      if (participantFilter !== "all") {
        params.set("attendeeId", participantFilter);
      }
      const res = await api.get<{ data?: Partial<CalendarEventItem>[] } | Partial<CalendarEventItem>[]>(
        `/api/calendar/events?${params.toString()}`
      );
      const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      return list.map((e) => {
        const cat = e.category || "Meetings";
        const style = categoryStyles[cat] || DEFAULT_CATEGORY_STYLES.Meetings;
        return {
          id: String(e.id || ""),
          masterEventId: e.masterEventId,
          title: String(e.title || "Untitled Event"),
          description: e.description || "",
          startDate: e.startDate ? new Date(e.startDate).toISOString() : new Date().toISOString(),
          endDate: e.endDate ? new Date(e.endDate).toISOString() : undefined,
          allDay: Boolean(e.allDay),
          category: cat,
          color: style.bg,
          location: e.location || "",
          meetingLink: e.meetingLink || null,
          status: e.status || "confirmed",
          visibility: e.visibility || "team",
          timezone: e.timezone || activeTimeZone,
          cancelledAt: e.cancelledAt || null,
          cancelledById: e.cancelledById || null,
          userRsvp: e.userRsvp || "pending",
          userId: e.userId,
          tenantId: e.tenantId,
          isShared: Boolean(e.isShared),
          userPermission: e.userPermission || (e.userId === user?.id ? "owner" : "view"),
          organizerName: e.organizerName || null,
          organizerEmail: e.organizerEmail || null,
          organizerAvatarUrl: e.organizerAvatarUrl || null,
          shares: Array.isArray(e.shares) ? e.shares : [],
          reminders: Array.isArray(e.reminders) ? e.reminders : [],
          roomId: e.roomId || null,
          room: e.room || null,
          recurrenceRule: e.recurrenceRule || null,
          recurringSeriesId: e.recurringSeriesId || null,
          originalStartTime: e.originalStartTime || null,
          isRecurringInstance: Boolean(e.isRecurringInstance),
          sourceDomain: e.sourceDomain || "calendar",
          sourceModule: e.sourceModule || null,
          sourceId: e.sourceId || e.id,
          linkTo: e.linkTo,
          priority: e.priority,
          progress: e.progress,
          completed: e.completed,
          employeeName: e.employeeName,
        } as CalendarEventItem;
      });
    },
  });

  // 2. Composite HRMS Events
  const {
    data: hrCompositeEvents = [],
    isError: isErrorComposite,
    error: compositeError,
    refetch: refetchComposite,
  } = useQuery<CalendarEventItem[]>({
    queryKey: ["hr-calendar-composite-events", windowCacheTag, canReadHrComposite],
    enabled: !isCalendarViewDenied && participantFilter === "all",
    queryFn: async () => {
      const compositeUrl = canReadHrComposite ? "/hr/calendar/events" : "/me/calendar/events";
      const res = await api.get<CalendarEventItem[]>(
        `${compositeUrl}?startDate=${encodeURIComponent(queryWindowStart)}&endDate=${encodeURIComponent(queryWindowEnd)}`
      );
      if (!Array.isArray(res)) return [];
      return res
        .filter((item) => item.sourceDomain !== "calendar")
        .map((item) => {
          const cat = item.category || "general";
          const style = categoryStyles[cat] || DEFAULT_CATEGORY_STYLES[cat] || DEFAULT_CATEGORY_STYLES.general;
          return {
            id: item.id,
            title: item.title,
            description: item.description || "",
            startDate: item.startDate,
            endDate: item.endDate,
            allDay: Boolean(item.allDay),
            category: cat,
            color: style.bg,
            location: item.location || "",
            sourceDomain: item.sourceDomain,
            sourceId: item.sourceId,
            linkTo: item.linkTo,
            status: item.status,
            userPermission: "view",
            avatarUrl: item.avatarUrl,
            employeeName: item.employeeName,
            employeeInitials: item.employeeInitials,
            priority: item.priority,
            progress: item.progress,
            completed: item.completed,
          } as CalendarEventItem;
        });
    },
  });

  const allEvents = useMemo(() => {
    const map = new Map<string, CalendarEventItem>();
    const seenMeetingLinks = new Set<string>();
    const seenMeetingSigs = new Set<string>();

    const recordMeetingKeys = (ev: CalendarEventItem) => {
      const cat = (ev.category || "").toLowerCase();
      if (cat === "meeting" || cat === "meetings" || ev.sourceDomain === "meetings") {
        if (ev.meetingLink) {
          seenMeetingLinks.add(ev.meetingLink.trim().toLowerCase());
        }
        seenMeetingSigs.add(
          `${cleanCalendarText(ev.title).toLowerCase()}|${new Date(ev.startDate).getTime()}`
        );
      }
    };

    for (const ev of primaryEvents) {
      map.set(ev.id, ev);
      recordMeetingKeys(ev);
    }
    for (const ev of hrCompositeEvents) {
      if (map.has(ev.id)) continue;
      if (ev.sourceDomain === "meetings") {
        const urlKey = ev.meetingLink ? ev.meetingLink.trim().toLowerCase() : "";
        const sig = `${cleanCalendarText(ev.title).toLowerCase()}|${new Date(ev.startDate).getTime()}`;
        if ((urlKey && seenMeetingLinks.has(urlKey)) || seenMeetingSigs.has(sig)) {
          continue;
        }
      }
      map.set(ev.id, ev);
      recordMeetingKeys(ev);
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
    );
  }, [primaryEvents, hrCompositeEvents]);

  const filteredEvents = useMemo(() => {
    return allEvents.filter((e) => {
      const cat = (e.category || "general").toLowerCase();
      const canonicalCat = canonicalSidebarCategoryKey(e.category);
      if (categoryToggles[canonicalCat] === false || categoryToggles[e.category] === false || categoryToggles[cat] === false) {
        return false;
      }

      if (statusFilter !== "all" && e.status !== statusFilter) return false;

      if (sourceFilter !== "all") {
        if (sourceFilter === "calendar" && e.sourceDomain && e.sourceDomain !== "calendar") return false;
        if (
          sourceFilter !== "calendar" &&
          e.sourceDomain !== sourceFilter &&
          e.sourceModule !== sourceFilter &&
          cat !== sourceFilter
        ) {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hit =
          (e.title || "").toLowerCase().includes(q) ||
          (e.description || "").toLowerCase().includes(q) ||
          (e.location || "").toLowerCase().includes(q) ||
          (e.category || "").toLowerCase().includes(q) ||
          (e.organizerName || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [allEvents, categoryToggles, statusFilter, sourceFilter, searchQuery]);

  const upcomingEvents = useMemo(() => {
    const now = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate()).getTime();
    return filteredEvents.filter((e) => new Date(e.startDate).getTime() >= now - 86400000).slice(0, 6);
  }, [filteredEvents, currentDate]);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    return eachDayOfInterval({
      start: startOfWeek(monthStart, { weekStartsOn: 0 }),
      end: endOfWeek(monthEnd, { weekStartsOn: 0 }),
    });
  }, [currentDate]);

  const miniCalendarDays = useMemo(() => {
    const monthStart = startOfMonth(miniCalendarDate);
    const monthEnd = endOfMonth(miniCalendarDate);
    return eachDayOfInterval({
      start: startOfWeek(monthStart, { weekStartsOn: 0 }),
      end: endOfWeek(monthEnd, { weekStartsOn: 0 }),
    });
  }, [miniCalendarDate]);

  const weekDays = useMemo(
    () =>
      eachDayOfInterval({
        start: startOfWeek(currentDate, { weekStartsOn: 0 }),
        end: endOfWeek(currentDate, { weekStartsOn: 0 }),
      }),
    [currentDate]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const evt of allEvents) {
      const canonical = canonicalSidebarCategoryKey(evt.category);
      counts[canonical] = (counts[canonical] || 0) + 1;
    }
    return counts;
  }, [allEvents]);

  // Build edit draft cleanly from hydrated event
  const hydrateEditFormFromEvent = useCallback(
    (evt: CalendarEventItem) => {
      const effectiveTz = resolveEffectiveTimeZone(evt.timezone, activeTimeZone);
      const parsedRRule = parseRRuleToFormState(evt.recurrenceRule);
      const startKey = getDateKeyInTimeZone(evt.startDate, effectiveTz, evt.allDay);
      const endKey = evt.endDate ? getDateKeyInTimeZone(evt.endDate, effectiveTz, evt.allDay) : startKey;

      setEditForm({
        title: evt.title,
        date: startKey,
        endDate: endKey >= startKey ? endKey : startKey,
        startTime: getTimeHmInTimeZone(evt.startDate, effectiveTz),
        endTime: evt.endDate ? getTimeHmInTimeZone(evt.endDate, effectiveTz) : "11:00",
        allDay: Boolean(evt.allDay),
        category: evt.category || "Meetings",
        location: evt.location || "",
        meetingLink: evt.meetingLink || "",
        roomId: evt.roomId || "",
        visibility: (evt.visibility as "private" | "team" | "organization") || "team",
        timezone: effectiveTz,
        recurrenceFreq: parsedRRule.recurrenceFreq,
        recurrenceInterval: parseRRuleInterval(evt.recurrenceRule),
        recurrenceEndType: parsedRRule.recurrenceEndType,
        recurrenceUntil: parsedRRule.recurrenceUntil,
        recurrenceCount: parsedRRule.recurrenceCount,
        recurrenceWeekdays: parsedRRule.recurrenceWeekdays,
        description: evt.description || "",
        shares: (evt.shares || []).map((s) => ({
          userId: s.recipientId,
          permission: s.permission,
          name: s.recipientName || undefined,
          email: s.recipientEmail || undefined,
        })),
        reminders: Array.isArray(evt.reminders) ? [...evt.reminders] : [],
      });
    },
    [activeTimeZone]
  );

  const openEventDetails = useCallback(
    (evt: CalendarEventItem) => {
      setSelectedEvent(evt);
      setIsEditingEvent(false);
      hydrateEditFormFromEvent(evt);
      setDetailsModalOpen(true);

      if (!isCompositeReadOnlyEvent(evt) && evt.id) {
        void api
          .get<{ data?: Partial<CalendarEventItem> } & Partial<CalendarEventItem>>(
            `/api/calendar/events/${encodeURIComponent(evt.id)}`
          )
          .then((res) => {
            const detail = res?.data && typeof res.data === "object" ? res.data : res;
            if (!detail || typeof detail !== "object") return;
            const merged = {
              ...evt,
              ...detail,
              shares: Array.isArray(detail.shares) ? detail.shares : evt.shares,
              reminders: Array.isArray(detail.reminders) ? detail.reminders : evt.reminders,
            };
            setSelectedEvent((current) => (current?.id === evt.id ? merged : current));
            hydrateEditFormFromEvent(merged);
          })
          .catch(() => {
            // Summary data already displayed
          });
      }
    },
    [hydrateEditFormFromEvent]
  );

  // URL deep-linking support (?eventId=...)
  useEffect(() => {
    if (typeof window === "undefined" || isCalendarViewDenied) return;
    const sp = new URLSearchParams(window.location.search);
    const qEventId = sp.get("eventId");
    if (!qEventId) return;

    let active = true;
    const hit = allEvents.find((e) => e.id === qEventId);
    if (hit) {
      Promise.resolve(hit).then((evt) => {
        if (active) openEventDetails(evt);
      });
    } else {
      void api
        .get<{ data?: CalendarEventItem }>(`/api/calendar/events/${encodeURIComponent(qEventId)}`)
        .then((res) => {
          if (active && res?.data?.id) openEventDetails(res.data);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
    // Intentionally inspect initial query params once on mount / permission ready
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCalendarViewDenied]);

  // Handle OAuth callback redirect (?calendarConnected=google|outlook)
  useEffect(() => {
    if (typeof window === "undefined" || isCalendarViewDenied) return;
    const sp = new URLSearchParams(window.location.search);
    const connectedProvider = sp.get("calendarConnected");
    if (!connectedProvider) return;
    const email = sp.get("email");
    const label =
      connectedProvider === "google"
        ? "Google Calendar"
        : connectedProvider === "outlook"
          ? "Outlook Calendar"
          : "External Calendar";
    toast.success(
      email ? `${label} connected (${email}).` : `${label} connected successfully.`
    );
    queryClient.invalidateQueries({ queryKey: ["calendar-external-sync-providers"] });
    queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
    queryClient.invalidateQueries({ queryKey: ["hr-calendar-composite-events"] });
    sp.delete("calendarConnected");
    sp.delete("email");
    const nextQuery = sp.toString();
    const cleanUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", cleanUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCalendarViewDenied]);

  // ─── MUTATIONS ──────────────────────────────────────────────────────────────
  const invalidateAllCalendarData = () => {
    queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
    queryClient.invalidateQueries({ queryKey: ["hr-calendar-composite-events"] });
  };

  const createCategoryMutation = useMutation({
    mutationFn: async ({ name, color }: { name: string; color: string }) =>
      await api.post("/api/calendar/categories", { name, color }),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["calendar-categories"] });
      toast.success(`Category "${vars.name}" created!`);
      setCategoryToggles((prev) => ({ ...prev, [vars.name]: true }));
      setNewEvent((prev) => ({ ...prev, category: vars.name }));
      setNewCatName("");
      setNewCategoryModalOpen(false);
    },
    onError: (err: CalendarErrorLike) => {
      toast.error(err?.message || "Failed to create category");
    },
  });

  const createEventMutation = useMutation({
    mutationFn: async (payload: CalendarEventPayload) =>
      await api.post("/api/calendar/events", payload),
    onSuccess: () => {
      invalidateAllCalendarData();
      toast.success("Calendar event created successfully!");
      setCreateModalOpen(false);
      setConflictModalOpen(false);
      setPendingPayload(null);
      setPendingAction(null);
      setNewEventTzOverride(null);
      setNewEvent(getInitialNewEvent(currentDate, activeTimeZone));
    },
    onError: (err: CalendarErrorLike, vars: CalendarEventPayload) => {
      const parsedConflicts = normalizeConflictPayload(err);
      if (err?.response?.status === 409 || err?.status === 409 || parsedConflicts) {
        setConflictData(parsedConflicts);
        setPendingPayload(vars);
        setPendingAction("create");
        setConflictModalOpen(true);
        return;
      }
      toast.error(err?.message || "Failed to create event");
    },
  });

  const updateEventMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: CalendarEventPayload }) =>
      await api.put(`/api/calendar/events/${encodeURIComponent(id)}`, payload),
    onSuccess: () => {
      invalidateAllCalendarData();
      toast.success("Calendar event updated successfully!");
      setIsEditingEvent(false);
      setDetailsModalOpen(false);
      setConflictModalOpen(false);
      setRecurrenceScopeModalOpen(false);
      setPendingPayload(null);
      setPendingAction(null);
      setPendingRecurrenceScope(undefined);
      setSelectedEvent(null);
    },
    onError: (err: CalendarErrorLike, vars: { id: string; payload: CalendarEventPayload }) => {
      const parsedConflicts = normalizeConflictPayload(err);
      if (err?.response?.status === 409 || err?.status === 409 || parsedConflicts) {
        setConflictData(parsedConflicts);
        setPendingPayload(vars?.payload || null);
        setPendingRecurrenceScope(vars?.payload?.recurrenceScope);
        setPendingAction("update");
        setConflictModalOpen(true);
        return;
      }
      toast.error(err?.message || "Failed to update event");
    },
  });

  const deleteEventMutation = useMutation({
    mutationFn: async ({
      id,
      recurrenceScope,
      occurrenceDate,
    }: {
      id: string;
      recurrenceScope?: CalendarRecurrenceScope;
      occurrenceDate?: string;
    }) => {
      const params = new URLSearchParams();
      if (recurrenceScope) params.set("recurrenceScope", recurrenceScope);
      if (occurrenceDate) params.set("occurrenceDate", occurrenceDate);
      const qs = params.toString();
      return await api.delete(`/api/calendar/events/${encodeURIComponent(id)}${qs ? `?${qs}` : ""}`);
    },
    onSuccess: () => {
      invalidateAllCalendarData();
      toast.success("Event removed from calendar.");
      setConfirmDeleteOpen(false);
      setRecurrenceScopeModalOpen(false);
      setDetailsModalOpen(false);
      setSelectedEvent(null);
    },
    onError: (err: CalendarErrorLike) => {
      toast.error(err?.message || "Failed to delete event.");
    },
  });

  const cancelEventMutation = useMutation({
    mutationFn: async ({
      id,
      recurrenceScope,
      occurrenceDate,
      reason,
    }: {
      id: string;
      recurrenceScope?: CalendarRecurrenceScope;
      occurrenceDate?: string;
      reason?: string;
    }) =>
      await api.post(`/api/calendar/events/${encodeURIComponent(id)}/cancel`, {
        recurrenceScope,
        occurrenceDate,
        reason: reason?.trim() || undefined,
      }),
    onSuccess: () => {
      invalidateAllCalendarData();
      toast.success("Event cancelled successfully.");
      setConfirmCancelOpen(false);
      setRecurrenceScopeModalOpen(false);
      setDetailsModalOpen(false);
      setCancelReason("");
      setSelectedEvent(null);
    },
    onError: (err: CalendarErrorLike) => {
      toast.error(err?.message || "Failed to cancel event");
    },
  });

  const rsvpEventMutation = useMutation({
    mutationFn: async ({
      id,
      rsvpStatus,
    }: {
      id: string;
      rsvpStatus: "pending" | "accepted" | "declined" | "tentative";
    }) => await api.post(`/api/calendar/events/${encodeURIComponent(id)}/rsvp`, { rsvpStatus }),
    onSuccess: (_res, vars) => {
      invalidateAllCalendarData();
      toast.success(`RSVP updated to ${vars.rsvpStatus}!`);
      if (selectedEvent) {
        setSelectedEvent({ ...selectedEvent, userRsvp: vars.rsvpStatus });
      }
    },
    onError: (err: CalendarErrorLike) => {
      toast.error(err?.message || "Failed to update RSVP");
    },
  });

  const shareEventMutation = useMutation({
    mutationFn: async ({
      id,
      recipientId,
      permission,
    }: {
      id: string;
      recipientId: string;
      permission: "view" | "edit";
    }) => await api.post(`/api/calendar/events/${encodeURIComponent(id)}/share`, { recipientId, permission }),
    onSuccess: (res: unknown) => {
      invalidateAllCalendarData();
      toast.success("Event shared successfully!");
      const shares = unwrapSharesResponse<CalendarShare>(res);
      if (selectedEvent && shares.length > 0) {
        setSelectedEvent({ ...selectedEvent, shares });
      }
    },
    onError: (err: CalendarErrorLike) => {
      toast.error(err?.message || "Failed to share event");
    },
  });

  const revokeShareMutation = useMutation({
    mutationFn: async ({ id, recipientId }: { id: string; recipientId: string }) =>
      await api.delete(`/api/calendar/events/${encodeURIComponent(id)}/share/${encodeURIComponent(recipientId)}`),
    onSuccess: (res: unknown, vars) => {
      invalidateAllCalendarData();
      toast.success("Share revoked.");
      if (selectedEvent) {
        const shares = unwrapSharesResponse<CalendarShare>(res);
        setSelectedEvent({
          ...selectedEvent,
          shares:
            shares.length > 0
              ? shares
              : (selectedEvent.shares || []).filter((s) => s.recipientId !== vars.recipientId),
        });
      }
    },
    onError: (err: CalendarErrorLike) => {
      toast.error(err?.message || "Failed to revoke share");
    },
  });

  // Submit Handlers
  const handleCreateSubmit = () => {
    const effectiveEndDate = newEvent.endDate || newEvent.date;
    const startDateTime = newEvent.allDay
      ? `${newEvent.date}T00:00:00`
      : `${newEvent.date}T${newEvent.startTime || "10:00"}:00`;
    const endDateTime = newEvent.allDay
      ? `${effectiveEndDate}T23:59:59`
      : `${effectiveEndDate}T${newEvent.endTime || "11:00"}:00`;

    const rrule = buildRRuleString(
      newEvent.recurrenceFreq,
      newEvent.recurrenceEndType,
      newEvent.recurrenceUntil,
      newEvent.recurrenceCount,
      newEvent.recurrenceWeekdays,
      newEvent.recurrenceInterval
    );

    createEventMutation.mutate({
      title: newEvent.title.trim(),
      startDate: startDateTime,
      endDate: endDateTime,
      allDay: newEvent.allDay,
      category: newEvent.category,
      location: newEvent.location.trim() || undefined,
      meetingLink: newEvent.meetingLink.trim() || undefined,
      roomId: newEvent.roomId || undefined,
      recurrenceRule: rrule || undefined,
      description: newEvent.description.trim() || undefined,
      visibility: newEvent.visibility,
      timezone: effectiveNewEvent.timezone,
      sharedWith:
        newEvent.shares.length > 0
          ? newEvent.shares.map((s) => ({ recipientId: s.userId, permission: s.permission }))
          : undefined,
      reminders: newEvent.reminders,
    });
  };

  const executeEventUpdate = (scope?: CalendarRecurrenceScope, ignoreConflicts = false) => {
    if (!selectedEvent) return;
    const effectiveEndDate = editForm.endDate || editForm.date;
    const startDateTime = editForm.allDay
      ? `${editForm.date}T00:00:00`
      : `${editForm.date}T${editForm.startTime || "10:00"}:00`;
    const endDateTime = editForm.allDay
      ? `${effectiveEndDate}T23:59:59`
      : `${effectiveEndDate}T${editForm.endTime || "11:00"}:00`;
    const isRecurringTarget = Boolean(
      selectedEvent.isRecurringInstance || selectedEvent.recurringSeriesId || selectedEvent.recurrenceRule
    );
    const effectiveScope =
      scope || (isRecurringTarget ? "this_occurrence" : undefined);
    setPendingRecurrenceScope(effectiveScope);

    const rrule = buildRRuleString(
      editForm.recurrenceFreq,
      editForm.recurrenceEndType,
      editForm.recurrenceUntil,
      editForm.recurrenceCount,
      editForm.recurrenceWeekdays,
      editForm.recurrenceInterval
    );

    updateEventMutation.mutate({
      id: selectedEvent.id,
      payload: {
        title: editForm.title.trim(),
        startDate: startDateTime,
        endDate: endDateTime,
        allDay: editForm.allDay,
        category: editForm.category,
        location: editForm.location.trim() || undefined,
        meetingLink: editForm.meetingLink.trim() || undefined,
        roomId: editForm.roomId || undefined,
        visibility: editForm.visibility,
        timezone: editForm.timezone,
        recurrenceRule: rrule || undefined,
        description: editForm.description.trim() || undefined,
        reminders: editForm.reminders,
        recurrenceScope: effectiveScope,
        occurrenceDate: selectedEvent.originalStartTime || selectedEvent.startDate,
        ignoreConflicts,
      },
    });
  };

  const isSelectedRecurring = Boolean(
    selectedEvent?.isRecurringInstance || selectedEvent?.recurringSeriesId || selectedEvent?.recurrenceRule
  );

  const handleUpdateSubmit = () => {
    if (!selectedEvent) return;
    if (isSelectedRecurring) {
      setSelectedRecurrenceScope("this_occurrence");
      setRecurrenceActionType("edit");
      setRecurrenceScopeModalOpen(true);
      return;
    }
    executeEventUpdate();
  };

  const handleCancelClick = (evt: CalendarEventItem) => {
    setSelectedEvent(evt);
    setCancelReason("");
    if (evt.isRecurringInstance || evt.recurringSeriesId || evt.recurrenceRule) {
      setSelectedRecurrenceScope("this_occurrence");
      setRecurrenceActionType("cancel");
      setRecurrenceScopeModalOpen(true);
    } else {
      setConfirmCancelOpen(true);
    }
  };

  const handleDeleteClick = (evt: CalendarEventItem) => {
    setSelectedEvent(evt);
    if (evt.isRecurringInstance || evt.recurringSeriesId || evt.recurrenceRule) {
      setSelectedRecurrenceScope("this_occurrence");
      setRecurrenceActionType("delete");
      setRecurrenceScopeModalOpen(true);
    } else {
      setConfirmDeleteOpen(true);
    }
  };

  const handleOpenAuditTrail = async (eventId: string) => {
    setAuditModalOpen(true);
    setIsLoadingAudit(true);
    try {
      const res = await api.get<{ data?: CalendarAuditLog[] }>(
        `/api/calendar/events/${encodeURIComponent(eventId)}/audit-logs`
      );
      setAuditLogs(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      const e = err as CalendarErrorLike;
      toast.error(e?.message || "Failed to load audit logs");
      setAuditLogs([]);
    } finally {
      setIsLoadingAudit(false);
    }
  };

  // Date Navigation
  const handlePrev = () => {
    if (viewMode === "Year") updateViewingDate((d) => subYears(d, 1));
    else if (viewMode === "Month") updateViewingDate((d) => subMonths(d, 1));
    else if (viewMode === "Week") updateViewingDate((d) => subWeeks(d, 1));
    else updateViewingDate((d) => subDays(d, 1));
  };

  const handleNext = () => {
    if (viewMode === "Year") updateViewingDate((d) => addYears(d, 1));
    else if (viewMode === "Month") updateViewingDate((d) => addMonths(d, 1));
    else if (viewMode === "Week") updateViewingDate((d) => addWeeks(d, 1));
    else updateViewingDate((d) => addDays(d, 1));
  };

  const handleToday = () => {
    const now = new Date();
    setCurrentDate(now);
    setMiniCalendarDate(now);
  };

  // CSV / ICS Export Handlers
  const triggerTextBlobDownload = (content: string, mimeType: string, filename: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportCalendarCSV = () => {
    const headers = ["Title", "Category", "Start Date", "End Date", "Location", "Description", "Shared With", "Reminders"];
    const rows = filteredEvents.map((e) => [
      `"${e.title.replace(/"/g, '""')}"`,
      `"${e.category}"`,
      `"${e.startDate}"`,
      `"${e.endDate || ""}"`,
      `"${(e.location || "").replace(/"/g, '""')}"`,
      `"${(e.description || "").replace(/"/g, '""')}"`,
      `"${(e.shares || []).map((s) => `${s.recipientName || s.recipientEmail || "Member"}:${s.permission}`).join("; ")}"`,
      `"${(e.reminders || []).map((r) => (r.customScheduledAt ? `custom(${r.customScheduledAt}):${r.channel}` : `${r.minutesBefore}m:${r.channel}`)).join("; ")}"`,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    triggerTextBlobDownload(csv, "text/csv;charset=utf-8;", `masterhrms-calendar-${windowCacheTag}.csv`);
    toast.success("Calendar exported to CSV.");
  };

  const buildClientIcsFallback = (items: CalendarEventItem[], calendarName = "MasterHRMS Calendar"): string => {
    const pad = (n: number) => String(n).padStart(2, "0");
    const fmtUtc = (d: Date) =>
      `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
    const fmtDate = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
    const esc = (s?: string | null) =>
      (s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\n|\r/g, "\\n");

    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//MasterHRMS//SaaS Calendar 2.0//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      `X-WR-CALNAME:${esc(calendarName)}`,
    ];

    const nowStamp = fmtUtc(new Date());
    for (const evt of items) {
      const start = new Date(evt.startDate);
      if (isNaN(start.getTime())) continue;
      const rawEnd = evt.endDate ? new Date(evt.endDate) : null;
      const end =
        rawEnd && !isNaN(rawEnd.getTime()) && rawEnd.getTime() >= start.getTime()
          ? rawEnd
          : evt.allDay
            ? start
            : new Date(start.getTime() + 3600000);
      lines.push("BEGIN:VEVENT");
      lines.push(`UID:${evt.id}@masterhrms.com`);
      lines.push(`DTSTAMP:${nowStamp}`);
      if (evt.allDay) {
        lines.push(`DTSTART;VALUE=DATE:${fmtDate(start)}`);
        lines.push(`DTEND;VALUE=DATE:${fmtDate(addDays(end, 1))}`);
      } else {
        lines.push(`DTSTART:${fmtUtc(start)}`);
        lines.push(`DTEND:${fmtUtc(end)}`);
      }
      lines.push(`SUMMARY:${esc(cleanCalendarText(evt.title) || "Event")}`);
      if (evt.description) lines.push(`DESCRIPTION:${esc(evt.description)}`);
      if (evt.location || evt.room?.name) lines.push(`LOCATION:${esc(evt.location || evt.room?.name)}`);
      lines.push("END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    return lines.join("\r\n");
  };

  const downloadFromApiOrFallback = async (
    endpoint: string,
    filename: string,
    mimeType: string,
    fallbackBuilder: () => string,
    successMessage: string
  ) => {
    try {
      const res = await fetch(endpoint, {
        method: "GET",
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const text = await res.text();
        if (text.trim().length > 0) {
          triggerTextBlobDownload(text, mimeType, filename);
          toast.success(successMessage);
          return;
        }
      }
    } catch {
      // Fallback below
    }
    triggerTextBlobDownload(fallbackBuilder(), mimeType, filename);
    toast.success(successMessage);
  };

  const handleDownloadWindowIcs = () =>
    downloadFromApiOrFallback(
      `/api/calendar/export/ics?startDate=${encodeURIComponent(queryWindowStart)}&endDate=${encodeURIComponent(queryWindowEnd)}`,
      `masterhrms-calendar-${windowCacheTag}.ics`,
      "text/calendar;charset=utf-8",
      () => buildClientIcsFallback(filteredEvents, "MasterHRMS Calendar"),
      "Calendar exported (.ics)."
    );

  const handleDownloadGoogleCalendarCsv = () =>
    downloadFromApiOrFallback(
      `/api/calendar/export/google-csv?startDate=${encodeURIComponent(queryWindowStart)}&endDate=${encodeURIComponent(queryWindowEnd)}`,
      `masterhrms-google-calendar-${windowCacheTag}.csv`,
      "text/csv;charset=utf-8",
      () => "",
      "Google Calendar CSV downloaded."
    );

  const handleDownloadEventIcs = (evt: CalendarEventItem) =>
    downloadFromApiOrFallback(
      `/api/calendar/events/${encodeURIComponent(evt.id)}/export/ics`,
      `event-${evt.id}.ics`,
      "text/calendar;charset=utf-8",
      () => buildClientIcsFallback([evt], cleanCalendarText(evt.title) || "MasterHRMS Event"),
      "Event exported (.ics)."
    );

  const handleOpenInGoogleCalendar = (evt: CalendarEventItem) => {
    const start = new Date(evt.startDate);
    const safeStart = isNaN(start.getTime()) ? new Date() : start;
    const rawEnd = evt.endDate ? new Date(evt.endDate) : null;
    const safeEnd =
      rawEnd && !isNaN(rawEnd.getTime()) && rawEnd.getTime() >= safeStart.getTime()
        ? rawEnd
        : evt.allDay
          ? addDays(safeStart, 1)
          : new Date(safeStart.getTime() + 3600000);
    const fmtUtc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
    const fmtDateOnly = (d: Date) => format(d, "yyyyMMdd");
    const datesParam = evt.allDay
      ? `${fmtDateOnly(safeStart)}/${fmtDateOnly(safeEnd <= safeStart ? addDays(safeStart, 1) : safeEnd)}`
      : `${fmtUtc(safeStart)}/${fmtUtc(safeEnd)}`;
    const params = new URLSearchParams({
      action: "TEMPLATE",
      text: cleanCalendarText(evt.title) || "MasterHRMS Event",
      dates: datesParam,
    });
    if (evt.description) params.set("details", evt.description);
    if (evt.location || evt.room?.name) params.set("location", evt.location || evt.room?.name || "");
    window.open(`https://calendar.google.com/calendar/render?${params.toString()}`, "_blank", "noopener,noreferrer");
  };

  const isUserOwnerOrAdmin =
    !isCompositeReadOnlyEvent(selectedEvent) &&
    (selectedEvent?.userPermission === "owner" ||
      selectedEvent?.userId === user?.id ||
      hasElevatedCalendarAccess(user, profileData));

  const canUserEdit = isUserOwnerOrAdmin || selectedEvent?.userPermission === "edit";

  const availableCategories = useMemo(() => {
    if (dbCategories.length > 0) return dbCategories.map((c) => c.name);
    return ["Meetings", "Training", "Leave & Time Off", "Holidays", "Birthdays", "General Events"];
  }, [dbCategories]);

  const openQuickCreate = (date: Date, startHour?: number) => {
    const dayStr = format(date, "yyyy-MM-dd");
    if (dayStr < todayDateStr) {
      toast.info("Cannot schedule events before today. Start date adjusted to today.");
    }
    setNewEventTzOverride(null);
    setNewEvent(getInitialNewEvent(date, activeTimeZone, startHour));
    setCreateModalOpen(true);
  };

  const renderSidebarContent = (isMobileDrawer = false) => (
    <div className="flex flex-col justify-between h-full">
      <div className="p-4 space-y-5 overflow-y-auto flex-1">
        <Button
          type="button"
          data-testid="create-event-btn"
          disabled={isCalendarViewDenied}
          onClick={() => {
            openQuickCreate(currentDate);
            if (isMobileDrawer) setFilterDrawerOpen(false);
          }}
          className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-2.5 rounded-xl shadow-xs gap-2 transition-all cursor-pointer"
        >
          <Plus className="size-4" /> Create New Event
        </Button>

        {/* Mini Calendar Browsing Widget */}
        <div className="border border-border rounded-xl p-3 bg-muted/20">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-foreground">
              {format(miniCalendarDate, "MMMM yyyy")}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMiniCalendarDate((d) => subMonths(d, 1))}
                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                title="Previous month"
                aria-label="Previous month"
              >
                <ChevronLeft className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setMiniCalendarDate((d) => addMonths(d, 1))}
                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                title="Next month"
                aria-label="Next month"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground font-semibold mb-1">
            <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px]">
            {miniCalendarDays.map((d, i) => {
              const inMonth = isSameMonth(d, miniCalendarDate);
              const isSelected = isSameDay(d, currentDate);
              const isTodayDate = format(d, "yyyy-MM-dd") === todayDateStr;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    updateViewingDate(d);
                    if (isMobileDrawer) setFilterDrawerOpen(false);
                  }}
                  className={cn(
                    "py-0.5 rounded cursor-pointer transition-colors font-medium flex items-center justify-center",
                    isSelected
                      ? "bg-primary text-primary-foreground font-bold"
                      : isTodayDate
                        ? "border border-primary text-primary font-bold"
                        : inMonth
                          ? "text-foreground hover:bg-muted"
                          : "text-muted-foreground/40 hover:bg-muted/40"
                  )}
                >
                  {format(d, "d")}
                </button>
              );
            })}
          </div>
        </div>

        {/* Upcoming Events Section */}
        <div>
          <h5 className="text-xs font-bold text-primary mb-3 flex items-center justify-between">
            <span>Upcoming Events</span>
            <Badge variant="outline" className="text-[10px] font-medium">
              {upcomingEvents.length}
            </Badge>
          </h5>
          <div className="space-y-2">
            {upcomingEvents.length === 0 ? (
              <p className="text-[11px] text-muted-foreground italic">No upcoming events scheduled.</p>
            ) : (
              upcomingEvents.map((item) => {
                const style =
                  categoryStyles[item.category] ||
                  categoryStyles[canonicalSidebarCategoryKey(item.category)] ||
                  DEFAULT_CATEGORY_STYLES.Meetings;
                const itemDateKey = getDateKeyInTimeZone(item.startDate, activeTimeZone, item.allDay);
                const tomorrowKey = getDateKeyInTimeZone(addDays(new Date(), 1), activeTimeZone, false);
                const itemTime12h = formatTimeInTimeZone(item.startDate, activeTimeZone);
                const timeLabel = item.allDay
                  ? itemDateKey === todayDateStr
                    ? "Today • All Day"
                    : itemDateKey === tomorrowKey
                      ? "Tomorrow • All Day"
                      : `${format(new Date(`${itemDateKey}T12:00:00`), "dd MMM")} • All Day`
                  : itemDateKey === todayDateStr
                    ? `Today, ${itemTime12h}`
                    : itemDateKey === tomorrowKey
                      ? `Tomorrow, ${itemTime12h}`
                      : `${format(new Date(`${itemDateKey}T12:00:00`), "dd MMM")}, ${itemTime12h}`;
                const isBirthday = item.category?.toLowerCase() === "birthday" || item.id.startsWith("birthday-");
                const isTodo = item.sourceDomain === "todo" || item.category?.toLowerCase() === "todo";

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      openEventDetails(item);
                      if (isMobileDrawer) setFilterDrawerOpen(false);
                    }}
                    className="w-full text-left flex items-start gap-2 text-xs cursor-pointer p-1.5 rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    {isBirthday ? (
                      item.avatarUrl ? (
                        <Image
                          src={item.avatarUrl}
                          alt={item.employeeName || cleanCalendarText(item.title)}
                          width={20}
                          height={20}
                          unoptimized
                          className="size-5 rounded-full object-cover shrink-0 ring-1 ring-rose-400 mt-0.5"
                        />
                      ) : (
                        <div className="size-5 rounded-full bg-rose-600 text-white font-bold text-[9px] flex items-center justify-center shrink-0 mt-0.5">
                          {item.employeeInitials || "BD"}
                        </div>
                      )
                    ) : isTodo ? (
                      <div className="size-5 rounded-md bg-sky-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                        <CheckSquare className="size-3" />
                      </div>
                    ) : (
                      <span className={cn("size-2 rounded-full mt-1.5 shrink-0", style.dot)} />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] text-muted-foreground">{timeLabel}</p>
                      <p className="font-semibold text-foreground text-xs mt-0.5 truncate">
                        {cleanCalendarText(item.title)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Dynamic Categories Section */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <h5 className="text-xs font-bold text-primary">Categories</h5>
            <button
              type="button"
              data-testid="add-category-btn"
              onClick={() => {
                setNewCategoryModalOpen(true);
                if (isMobileDrawer) setFilterDrawerOpen(false);
              }}
              className="size-5 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              title="Add Custom Category"
              aria-label="Add Custom Category"
            >
              <Plus className="size-3" />
            </button>
          </div>
          <div className="space-y-1.5">
            {sidebarCategoryKeys.map((cat) => {
              const style = categoryStyles[cat] || DEFAULT_CATEGORY_STYLES[cat] || {
                dot: "bg-primary",
                label: cat,
              };
              const count =
                categoryCounts[cat] ||
                (cat === "Birthdays" ? categoryCounts.Birthday || categoryCounts.birthday || 0 : 0);
              const isChecked = categoryToggles[cat] !== false;
              return (
                <label
                  key={cat}
                  className="flex items-center justify-between text-xs text-foreground cursor-pointer select-none py-0.5 hover:opacity-80"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() =>
                        setCategoryToggles((prev) => {
                          const nextVal = prev[cat] === false;
                          const next = { ...prev, [cat]: nextVal };
                          if (cat === "Birthdays" || cat === "Birthday" || cat === "birthday") {
                            next.Birthdays = nextVal;
                            next.Birthday = nextVal;
                            next.birthday = nextVal;
                            next.birthdays = nextVal;
                          }
                          return next;
                        })
                      }
                      className="rounded border-border accent-primary text-primary focus:ring-primary size-3.5 cursor-pointer"
                    />
                    <span className={cn("size-2 rounded-full shrink-0", style.dot)} />
                    <span className="capitalize truncate">{style.label || cat}</span>
                  </div>
                  {count > 0 && (
                    <span className="text-[10px] font-medium text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded-full">
                      {count}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Toolbar Icons */}
      <div className="p-2 border-t border-border flex items-center justify-around text-muted-foreground shrink-0">
        <button
          type="button"
          onClick={() => {
            invalidateAllCalendarData();
            queryClient.invalidateQueries({ queryKey: ["calendar-categories"] });
            toast.success("Calendar refreshed from server.");
          }}
          className="inline-flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          title="Refresh Schedules"
          aria-label="Refresh Schedules"
        >
          <RefreshCw className="size-4" />
        </button>
        <button
          type="button"
          onClick={exportCalendarCSV}
          className="inline-flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          title="Export CSV"
          aria-label="Export CSV"
        >
          <CsvIcon className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => setSyncInfoModalOpen(true)}
          className="inline-flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          title="Calendar Sync & Info"
          aria-label="Calendar Sync and Info"
        >
          <BookOpen className="size-4" />
        </button>
      </div>
    </div>
  );

  const activeCategoryCount = useMemo(
    () => sidebarCategoryKeys.filter((k) => categoryToggles[k] !== false).length,
    [sidebarCategoryKeys, categoryToggles]
  );

  const primaryStatusCode = (primaryError as CalendarErrorLike | null)?.response?.status ||
    (primaryError as CalendarErrorLike | null)?.status;
  const primaryErrCode =
    (primaryError as CalendarErrorLike | null)?.response?.data?.code ||
    (primaryError as CalendarErrorLike | null)?.data?.code ||
    (primaryError as CalendarErrorLike | null)?.code;
  const hasPermissionDenial = isCalendarViewDenied || primaryStatusCode === 403 || primaryErrCode === "RBAC_EXPLICIT_DENY";

  const activePeriodTitle =
    viewMode === "Year"
      ? format(currentDate, "yyyy")
      : viewMode === "Day"
        ? format(currentDate, "MMMM d, yyyy")
        : format(currentDate, "MMMM yyyy");

  return (
    <div className="flex flex-col min-h-[calc(100vh-5rem)] lg:h-[calc(100vh-4rem)] bg-background text-foreground lg:overflow-hidden">
      {/* Workspace Header */}
      <div className="px-4 sm:px-6 pt-3 pb-2 border-b border-border bg-card shrink-0">
        <PageHeader
          title={title}
          icon={CalendarIcon}
          breadcrumbs={false}
          className="border-b-0 pb-0"
          badge={
            <Badge variant="outline" className="text-[10px] gap-1 font-medium">
              <Globe className="size-3 text-primary" /> Organization Timezone: {activeTimeZone}
            </Badge>
          }
        />
      </div>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Sidebar (>= 1024px) */}
        <aside data-testid="calendar-sidebar" className="hidden lg:flex w-64 border-r border-border bg-card flex-col justify-between shrink-0">
          {renderSidebarContent(false)}
        </aside>

        {/* Mobile & Tablet Filter Drawer */}
        <Sheet open={filterDrawerOpen} onOpenChange={setFilterDrawerOpen}>
          <SheetContent side="left" className="w-[300px] sm:w-[340px] p-0 flex flex-col justify-between bg-card">
            <SheetHeader className="p-4 pb-2 border-b border-border">
              <SheetTitle className="text-sm font-bold">Calendar Filters</SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">
                Browse dates, filter categories, and view upcoming events.
              </SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-hidden">{renderSidebarContent(true)}</div>
          </SheetContent>
        </Sheet>

        {/* Main Calendar Canvas */}
        <main aria-label={title} className="flex-1 flex flex-col bg-card overflow-hidden min-w-0">
          {/* Desktop Navigation & View Toolbar (>= 1024px) */}
          <div className="hidden lg:flex min-h-14 px-6 py-1.5 border-b border-border items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleToday} className="min-h-11 px-3.5 text-sm font-medium cursor-pointer">
                Today
              </Button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handlePrev}
                  className="h-11 w-11 min-h-11 min-w-11 rounded-lg hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  title="Previous"
                  aria-label="Previous period"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="h-11 w-11 min-h-11 min-w-11 rounded-lg hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  title="Next"
                  aria-label="Next period"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            </div>

            <h2 className="text-lg font-bold text-foreground truncate">{activePeriodTitle}</h2>

            <div className="flex items-center border border-border rounded-lg overflow-hidden p-0.5 bg-muted/30">
              {(["Month", "Week", "Day", "Year", "List"] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => setViewMode(view)}
                  className={cn(
                    "inline-flex items-center justify-center min-h-11 min-w-11 px-3 py-2 text-xs sm:text-sm font-semibold rounded-md transition-all cursor-pointer",
                    viewMode === view
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {view}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile/Tablet Header Toolbar (< 1024px) */}
          <div className="flex lg:hidden flex-col border-b border-border shrink-0">
            <div className="flex items-center justify-between px-3 pt-2.5 pb-1.5 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setFilterDrawerOpen(true)}
                className="min-h-11 min-w-11 px-3 text-sm gap-1.5 shrink-0 cursor-pointer"
              >
                <Filter className="size-4 text-primary" />
                <span className="hidden sm:inline">Filters</span>
                <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-bold">
                  {activeCategoryCount}
                </Badge>
              </Button>

              <h2 className="text-sm sm:text-base font-bold text-foreground truncate text-center flex-1 min-w-0">
                {activePeriodTitle}
              </h2>

              <Button
                type="button"
                size="sm"
                disabled={isCalendarViewDenied}
                onClick={() => openQuickCreate(currentDate)}
                className="min-h-11 min-w-11 px-3 bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold gap-1 shrink-0 cursor-pointer"
              >
                <Plus className="size-4" />
                <span className="hidden sm:inline">New</span>
              </Button>
            </div>

            <div className="flex items-center justify-between px-3 pb-1.5 gap-2">
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleToday}
                  className="min-h-11 px-3.5 text-sm font-medium shrink-0 cursor-pointer"
                >
                  Today
                </Button>
                <button
                  type="button"
                  onClick={handlePrev}
                  className="h-11 w-11 min-h-11 min-w-11 rounded-md border border-border/60 hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                  aria-label="Previous"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="h-11 w-11 min-h-11 min-w-11 rounded-md border border-border/60 hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                  aria-label="Next"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 px-3 pb-2.5 overflow-x-auto no-scrollbar">
              {(["Month", "Week", "Day", "Year", "List"] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => setViewMode(view)}
                  className={cn(
                    "inline-flex items-center justify-center min-h-11 min-w-11 px-3 py-2 text-sm font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0",
                    viewMode === view
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground bg-muted/40"
                  )}
                >
                  {view}
                </button>
              ))}
            </div>
          </div>

          {/* Search, Filters & Export Bar */}
          <div className="px-3 sm:px-6 py-2.5 border-b border-border bg-muted/10 flex flex-col md:flex-row md:items-center gap-2 shrink-0">
            <div className="relative flex-1 min-w-0 max-w-full md:max-w-xs">
              <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search title, organizer, location..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="min-h-11 pl-9 bg-background"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap flex-1">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="min-h-11 text-sm w-[135px] bg-background">
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="confirmed">Confirmed</SelectItem>
                  <SelectItem value="tentative">Tentative</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>

              <Select value={sourceFilter} onValueChange={setSourceFilter}>
                <SelectTrigger className="min-h-11 text-sm w-[145px] bg-background">
                  <SelectValue placeholder="All Sources" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Sources</SelectItem>
                  <SelectItem value="calendar">User Events</SelectItem>
                  <SelectItem value="todo">Todos & Tasks</SelectItem>
                  <SelectItem value="projects">Projects</SelectItem>
                  <SelectItem value="crm">CRM Follow-ups</SelectItem>
                  <SelectItem value="helpdesk">Helpdesk</SelectItem>
                  <SelectItem value="birthday">Birthdays</SelectItem>
                  <SelectItem value="anniversary">Anniversaries</SelectItem>
                  <SelectItem value="interview">Interviews</SelectItem>
                  <SelectItem value="onboarding">Onboarding</SelectItem>
                  <SelectItem value="leave">Leave & PTO</SelectItem>
                  <SelectItem value="holiday">Holidays</SelectItem>
                  <SelectItem value="training">Training</SelectItem>
                </SelectContent>
              </Select>

              {eligiblePeople.length > 0 && (
                <Select value={participantFilter} onValueChange={setParticipantFilter}>
                  <SelectTrigger className="min-h-11 text-sm w-[160px] bg-background">
                    <SelectValue placeholder="All People" />
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    <SelectItem value="all">All People</SelectItem>
                    {eligiblePeople.map((person) => (
                      <SelectItem key={person.id} value={person.id} className="text-sm">
                        {person.name || person.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {(searchQuery || statusFilter !== "all" || sourceFilter !== "all" || participantFilter !== "all") && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                    setSourceFilter("all");
                    setParticipantFilter("all");
                  }}
                  className="min-h-11 text-sm text-muted-foreground hover:text-foreground cursor-pointer px-3"
                >
                  Clear
                </Button>
              )}

              <div className="ml-auto flex items-center gap-2 flex-wrap">
                {!hasPermissionDenial && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="External Sync"
                    data-testid="calendar-external-sync-btn"
                    onClick={() => setExternalSyncOpen(true)}
                    className="min-h-11 text-sm gap-1.5 cursor-pointer shrink-0"
                  >
                    <CalendarSync className="size-4 text-primary" />
                    <span className="hidden sm:inline">External Sync</span>
                  </Button>
                )}

                {!isCalendarCreateDenied && !hasPermissionDenial && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="Import .ics"
                    data-testid="calendar-import-ics-btn"
                    onClick={() => setIcsImportOpen(true)}
                    className="min-h-11 text-sm gap-1.5 cursor-pointer shrink-0"
                  >
                    <Upload className="size-4" />
                    <span className="hidden sm:inline">Import .ics</span>
                  </Button>
                )}

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11 text-sm gap-1.5 cursor-pointer shrink-0"
                    >
                      <Download className="size-4" />
                      <span className="hidden sm:inline">Export</span>
                      <ChevronDown className="size-3.5 opacity-70" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64 text-xs">
                    <DropdownMenuLabel className="text-[11px] text-muted-foreground">
                      Calendar Export & Download
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleDownloadWindowIcs} className="cursor-pointer justify-between">
                      <span>iCalendar File (.ics)</span>
                      <span className="text-[10px] text-muted-foreground">Apple / Outlook</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleDownloadGoogleCalendarCsv} className="cursor-pointer justify-between">
                      <span>Google Calendar (.csv)</span>
                      <span className="text-[10px] text-muted-foreground">Google Import</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={exportCalendarCSV} className="cursor-pointer justify-between">
                      <span>Full Agenda Report (.csv)</span>
                      <span className="text-[10px] text-muted-foreground">Spreadsheet</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </div>

          {/* Permission Denied Banner */}
          {hasPermissionDenial ? (
            <div className="p-6 flex-1 flex items-center justify-center" data-testid="calendar-permission-denied">
              <div className="max-w-md w-full p-6 rounded-xl border border-destructive/40 bg-destructive/5 text-center space-y-2">
                <ShieldAlert className="size-8 text-destructive mx-auto" />
                <h3 className="text-sm font-bold text-foreground">Calendar Access Restricted</h3>
                <p className="text-xs text-muted-foreground">
                  Your account has an explicit permission restriction (`hrm.events.view` denied). Contact your Tenant or HR Administrator if you require Calendar access.
                </p>
              </div>
            </div>
          ) : (
            <>
              {(isErrorPrimary || isErrorComposite) && (
                <div
                  role="alert"
                  className="mx-4 mt-3 px-3 py-2 rounded-lg border border-destructive/40 bg-destructive/10 text-destructive text-xs flex items-center justify-between gap-2 shrink-0"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertCircle className="size-4 shrink-0" />
                    <span className="truncate">
                      {(primaryError as CalendarErrorLike | null)?.message ||
                        (compositeError as CalendarErrorLike | null)?.message ||
                        "Unable to load some calendar events. Please check your connection and retry."}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-[11px] shrink-0"
                    onClick={() => {
                      void refetchPrimary();
                      void refetchComposite();
                    }}
                  >
                    Retry
                  </Button>
                </div>
              )}

              <CalendarGridViews
                viewMode={viewMode}
                currentDate={currentDate}
                todayDateStr={todayDateStr}
                activeTimeZone={activeTimeZone}
                calendarDays={calendarDays}
                weekDays={weekDays}
                filteredEvents={filteredEvents}
                isLoading={isLoadingPrimary}
                onOpenDetails={openEventDetails}
                onQuickCreateForDate={openQuickCreate}
                onSelectDateAndView={(date, nextView) => {
                  updateViewingDate(date);
                  setViewMode(nextView);
                }}
                onExportCsv={exportCalendarCSV}
              />
            </>
          )}
        </main>
      </div>

      {/* ─── MODALS ─── */}
      <CalendarCreateEventModal
        open={createModalOpen}
        onOpenChange={(nextOpen) => {
          setCreateModalOpen(nextOpen);
          if (!nextOpen) setNewEventTzOverride(null);
        }}
        form={effectiveNewEvent}
        onChange={(next) => {
          if (next.timezone !== effectiveNewEvent.timezone) {
            setNewEventTzOverride(next.timezone);
          }
          setNewEvent(next);
        }}
        availableCategories={availableCategories}
        dbRooms={dbRooms}
        todayDateStr={todayDateStr}
        tenantTimeZone={tenantDefaultTz}
        isSubmitting={createEventMutation.isPending}
        onSubmit={handleCreateSubmit}
      />

      <CalendarDetailModal
        open={detailsModalOpen}
        onOpenChange={setDetailsModalOpen}
        selectedEvent={selectedEvent}
        activeTimeZone={activeTimeZone}
        tenantTimeZone={tenantDefaultTz}
        todayDateStr={todayDateStr}
        isEditing={isEditingEvent}
        onSetEditing={setIsEditingEvent}
        editForm={editForm}
        onChangeEditForm={setEditForm}
        availableCategories={availableCategories}
        dbRooms={dbRooms}
        isUserOwnerOrAdmin={isUserOwnerOrAdmin}
        canUserEdit={canUserEdit}
        isUpdating={updateEventMutation.isPending}
        isDeleting={deleteEventMutation.isPending}
        isCancelling={cancelEventMutation.isPending}
        isRsvping={rsvpEventMutation.isPending}
        isSharing={shareEventMutation.isPending}
        onUpdateSubmit={handleUpdateSubmit}
        onDeleteEvent={handleDeleteClick}
        onCancelEvent={handleCancelClick}
        onRsvp={(id, rsvpStatus) => rsvpEventMutation.mutate({ id, rsvpStatus })}
        onAddShare={(id, recipientId, permission) => shareEventMutation.mutate({ id, recipientId, permission })}
        onRevokeShare={(id, recipientId) => revokeShareMutation.mutate({ id, recipientId })}
        onOpenAuditTrail={handleOpenAuditTrail}
        onDownloadIcs={handleDownloadEventIcs}
        onOpenGoogleCalendar={handleOpenInGoogleCalendar}
      />

      <CalendarConflictModal
        open={conflictModalOpen}
        onOpenChange={setConflictModalOpen}
        conflictData={conflictData}
        canOverride={canOverrideConflicts}
        isSubmitting={createEventMutation.isPending || updateEventMutation.isPending}
        onProceedAnyway={() => {
          if (pendingAction === "create" && pendingPayload) {
            createEventMutation.mutate({ ...pendingPayload, ignoreConflicts: true });
          } else if (pendingAction === "update" && pendingPayload) {
            executeEventUpdate(pendingRecurrenceScope, true);
          }
        }}
      />

      <CalendarRecurrenceScopeModal
        open={recurrenceScopeModalOpen}
        onOpenChange={setRecurrenceScopeModalOpen}
        actionType={recurrenceActionType}
        selectedScope={selectedRecurrenceScope}
        onSelectScope={setSelectedRecurrenceScope}
        cancelReason={cancelReason}
        onChangeCancelReason={setCancelReason}
        onConfirm={() => {
          if (!selectedEvent) return;
          const occDate = selectedEvent.originalStartTime || selectedEvent.startDate;
          if (recurrenceActionType === "cancel") {
            cancelEventMutation.mutate({
              id: selectedEvent.id,
              recurrenceScope: selectedRecurrenceScope,
              occurrenceDate: occDate,
              reason: cancelReason,
            });
          } else if (recurrenceActionType === "delete") {
            deleteEventMutation.mutate({
              id: selectedEvent.id,
              recurrenceScope: selectedRecurrenceScope,
              occurrenceDate: occDate,
            });
          } else {
            executeEventUpdate(selectedRecurrenceScope);
          }
        }}
      />

      <CalendarConfirmActionDialog
        open={confirmCancelOpen}
        onOpenChange={setConfirmCancelOpen}
        title="Cancel Calendar Event?"
        description="Invited participants will be notified and pending event reminders will be stopped."
        confirmLabel="Cancel Event"
        showReasonInput
        cancelReason={cancelReason}
        onChangeCancelReason={setCancelReason}
        variant="default"
        isLoading={cancelEventMutation.isPending}
        onConfirm={() => {
          if (!selectedEvent) return;
          cancelEventMutation.mutate({
            id: selectedEvent.id,
            reason: cancelReason,
          });
        }}
      />

      <CalendarConfirmActionDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Delete Calendar Event?"
        description="This permanently removes the event from the calendar."
        confirmLabel="Delete Permanently"
        variant="destructive"
        isLoading={deleteEventMutation.isPending}
        onConfirm={() => {
          if (!selectedEvent) return;
          deleteEventMutation.mutate({ id: selectedEvent.id });
        }}
      />

      <CalendarAuditModal
        open={auditModalOpen}
        onOpenChange={setAuditModalOpen}
        logs={auditLogs}
        isLoading={isLoadingAudit}
      />

      <CalendarCreateCategoryModal
        open={newCategoryModalOpen}
        onOpenChange={setNewCategoryModalOpen}
        name={newCatName}
        color={newCatColor}
        onChangeName={setNewCatName}
        onChangeColor={setNewCatColor}
        isSubmitting={createCategoryMutation.isPending}
        onSubmit={() => {
          if (!newCatName.trim()) {
            toast.error("Category name is required");
            return;
          }
          createCategoryMutation.mutate({ name: newCatName.trim(), color: newCatColor });
        }}
      />

      {/* Bulk .ics Calendar Import Dialog (Built-in on all plans; hidden when hrm.events.create is denied) */}
      {!isCalendarCreateDenied && (
        <IcsImportDialog
          open={icsImportOpen}
          onOpenChange={setIcsImportOpen}
          availableCategories={availableCategories}
          activeTimeZone={activeTimeZone}
          onImportSuccess={() => {
            invalidateAllCalendarData();
          }}
        />
      )}

      {/* External Calendar Two-Way Sync Drawer (Google, Outlook, iOS CalDAV) */}
      <ExternalCalendarSyncPanel
        open={externalSyncOpen}
        onOpenChange={setExternalSyncOpen}
        activeTimeZone={activeTimeZone}
        canManageAddons={canManageSyncAddons}
        isCalendarCreateDenied={isCalendarCreateDenied}
        onSyncSuccess={() => {
          invalidateAllCalendarData();
        }}
      />

      {/* Calendar Sync & Integration Status Modal (Honest posture — no fake sync claims) */}
      <Dialog open={syncInfoModalOpen} onOpenChange={setSyncInfoModalOpen}>
        <DialogContent className="w-[94vw] sm:max-w-md p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <BookOpen className="size-4 text-primary" /> Calendar Sync & Architecture Status
            </DialogTitle>
            <DialogDescription className="text-xs">
              Built-in calendar schedules, timezone preferences, and external two-way sync add-ons.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="p-3 rounded-lg border bg-muted/20 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Active Viewer Timezone</span>
                <Badge variant="outline" className="text-[10px]">{activeTimeZone}</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Workspace Default Timezone</span>
                <Badge variant="secondary" className="text-[10px]">{tenantDefaultTz || "UTC fallback"}</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Core Calendar &amp; Bulk .ics Import</span>
                <Badge variant="secondary" className="text-[10px]">Included (All Plans)</Badge>
              </div>
            </div>
            <div className="p-3 rounded-lg border bg-muted/20 space-y-1.5">
              <p className="font-semibold text-foreground">External Calendar Two-Way Sync Add-ons</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {googleSyncStatus?.message ||
                  "Connect Google Calendar, Outlook Calendar, or Apple iCloud CalDAV for delta two-way sync in the External Sync drawer, or use Import/Export (.ics) for manual transfer."}
              </p>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSyncInfoModalOpen(false);
                setExternalSyncOpen(true);
              }}
              className="min-h-11 px-4 text-sm gap-1.5 cursor-pointer"
            >
              <CalendarSync className="size-4" />
              Open External Sync
            </Button>
            <Button
              type="button"
              onClick={() => setSyncInfoModalOpen(false)}
              className="min-h-11 px-4 text-sm cursor-pointer"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default UnifiedCalendarApp;
