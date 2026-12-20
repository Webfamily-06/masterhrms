import { format } from "date-fns";
import {
  formatDateLongInTimeZone,
  formatTimeInTimeZone,
  resolveDeviceTimeZone,
  resolveEffectiveTimeZone,
  normalizeConflictPayload,
  type CalendarAttendeeConflict,
  type CalendarRoomConflict,
  type CalendarConflictInfo,
  type CalendarErrorLike,
} from "@/lib/calendar-helpers";

export {
  normalizeConflictPayload,
  type CalendarAttendeeConflict,
  type CalendarRoomConflict,
  type CalendarConflictInfo,
  type CalendarErrorLike,
};

export type CalendarViewMode = "Month" | "Week" | "Day" | "List" | "Year";
export type CalendarRecurrenceScope = "this_occurrence" | "this_and_following" | "entire_series";

export interface CalendarRoom {
  id: string;
  name: string;
  capacity?: number | null;
  location?: string | null;
}

export interface CalendarAuditLog {
  id: string;
  action: string;
  createdAt?: string;
  userId?: string;
  ipAddress?: string;
  user?: { email?: string; name?: string } | null;
  details?: unknown;
}

export type CalendarEventPayload = Record<string, unknown> & {
  recurrenceScope?: CalendarRecurrenceScope;
  occurrenceDate?: string;
  ignoreConflicts?: boolean;
};

export interface CalendarShare {
  id?: string;
  recipientId: string;
  recipientName?: string | null;
  recipientEmail?: string | null;
  recipientAvatarUrl?: string | null;
  permission: "view" | "edit";
  rsvpStatus?: "pending" | "accepted" | "declined" | "tentative";
  sharedBy?: string;
  createdAt?: string;
  respondedAt?: string | null;
}

export interface CalendarReminderItem {
  id: string;
  minutesBefore: number;
  channel: "email" | "in_app" | "both";
  status?: string;
  dispatchedAt?: string | null;
  lastError?: string | null;
  channelStatus?: Record<string, unknown> | null;
  customScheduledAt?: string | null;
  customLabel?: string | null;
}

export interface CalendarCategory {
  id: string;
  name: string;
  label?: string;
  color: string;
  isSystem?: boolean;
}

export interface CalendarEventItem {
  id: string;
  masterEventId?: string;
  title: string;
  description?: string;
  startDate: string;
  endDate?: string;
  category: string;
  color?: string;
  location?: string;
  meetingLink?: string | null;
  status?: "confirmed" | "tentative" | "cancelled" | string;
  visibility?: "private" | "team" | "organization" | string;
  timezone?: string;
  cancelledAt?: string | null;
  cancelledById?: string | null;
  userRsvp?: "pending" | "accepted" | "declined" | "tentative";
  allDay?: boolean;
  userId?: string;
  tenantId?: string;
  isShared?: boolean;
  userPermission?: "owner" | "edit" | "view";
  organizerName?: string | null;
  organizerEmail?: string | null;
  organizerAvatarUrl?: string | null;
  shares?: CalendarShare[];
  reminders?: CalendarReminderItem[];
  sourceDomain?: string;
  sourceModule?: string | null;
  sourceId?: string;
  linkTo?: string;
  sourceUrl?: string | null;
  avatarUrl?: string;
  employeeName?: string;
  employeeInitials?: string;
  roomId?: string | null;
  room?: { id: string; name: string; location?: string } | null;
  recurrenceRule?: string | null;
  recurringSeriesId?: string | null;
  originalStartTime?: string | null;
  isRecurringInstance?: boolean;
  priority?: string;
  progress?: number;
  completed?: boolean;
  isExternal?: boolean;
}

export interface CalendarFormDraftState {
  title: string;
  date: string;
  endDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  category: string;
  location: string;
  meetingLink: string;
  roomId: string;
  description: string;
  visibility: "private" | "team" | "organization";
  timezone: string;
  recurrenceFreq: "none" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  recurrenceInterval: number;
  recurrenceEndType: "never" | "until" | "count";
  recurrenceUntil: string;
  recurrenceCount: number;
  recurrenceWeekdays: string[];
  shares: { userId: string; permission: "view" | "edit"; name?: string; email?: string }[];
  reminders: CalendarReminderItem[];
}

export interface ConferencingProviderSummary {
  id: string;
  name: string;
  description?: string;
  configured: boolean;
  enabled: boolean;
  oauthConnected?: boolean;
  readiness?: "live" | "unconfigured" | "needs_reconnect" | "planned";
  isSimulated?: boolean;
}

export const REMINDER_PRESET_OPTIONS = [
  { value: "5", label: "5 minutes before" },
  { value: "15", label: "15 minutes before" },
  { value: "30", label: "30 minutes before" },
  { value: "60", label: "1 hour before" },
  { value: "120", label: "2 hours before" },
  { value: "300", label: "5 hours before" },
  { value: "1440", label: "1 day before" },
  { value: "custom", label: "Custom date and time" },
];

export const DEFAULT_CATEGORY_STYLES: Record<
  string,
  { bg: string; text: string; dot: string; label: string }
> = {
  Meetings: { bg: "bg-teal-600 text-white", text: "text-teal-700", dot: "bg-teal-600", label: "Meetings" },
  meeting: { bg: "bg-teal-600 text-white", text: "text-teal-700", dot: "bg-teal-600", label: "Meetings" },
  Flights: { bg: "bg-blue-500 text-white", text: "text-blue-600", dot: "bg-blue-500", label: "Flights" },
  Birthday: { bg: "bg-rose-500 text-white", text: "text-rose-700", dot: "bg-rose-500", label: "Birthdays" },
  birthday: { bg: "bg-rose-500 text-white", text: "text-rose-700", dot: "bg-rose-500", label: "Birthdays" },
  anniversary: { bg: "bg-teal-600 text-white", text: "text-teal-700", dot: "bg-teal-600", label: "Work Anniversaries" },
  interview: { bg: "bg-cyan-600 text-white", text: "text-cyan-700", dot: "bg-cyan-600", label: "Interviews" },
  onboarding: { bg: "bg-fuchsia-600 text-white", text: "text-fuchsia-700", dot: "bg-fuchsia-600", label: "Onboarding" },
  Conference: { bg: "bg-amber-500 text-white", text: "text-amber-600", dot: "bg-amber-500", label: "Conference" },
  leave: { bg: "bg-amber-600 text-white", text: "text-amber-700", dot: "bg-amber-600", label: "Leave & PTO" },
  holiday: { bg: "bg-emerald-600 text-white", text: "text-emerald-700", dot: "bg-emerald-600", label: "Official Holiday" },
  training: { bg: "bg-purple-600 text-white", text: "text-purple-700", dot: "bg-purple-600", label: "Training & Cohorts" },
  organization: { bg: "bg-indigo-600 text-white", text: "text-indigo-700", dot: "bg-indigo-600", label: "Company Event" },
  team: { bg: "bg-sky-600 text-white", text: "text-sky-700", dot: "bg-sky-600", label: "Team Event" },
  general: { bg: "bg-teal-600 text-white", text: "text-teal-700", dot: "bg-teal-600", label: "General" },
  todo: { bg: "bg-sky-600 text-white", text: "text-sky-700", dot: "bg-sky-600", label: "Todo & Tasks" },
  "Todo & Tasks": { bg: "bg-sky-600 text-white", text: "text-sky-700", dot: "bg-sky-600", label: "Todo & Tasks" },
  projects: { bg: "bg-violet-600 text-white", text: "text-violet-700", dot: "bg-violet-600", label: "Projects" },
  crm: { bg: "bg-orange-600 text-white", text: "text-orange-700", dot: "bg-orange-600", label: "CRM Follow-ups" },
  helpdesk: { bg: "bg-rose-600 text-white", text: "text-rose-700", dot: "bg-rose-600", label: "Helpdesk SLA" },
};

export const COLOR_SWATCHES = [
  { name: "Teal", value: "bg-teal-600 text-white", dot: "bg-teal-600", hex: "#0d9488" },
  { name: "Indigo", value: "bg-indigo-600 text-white", dot: "bg-indigo-600", hex: "#4f46e5" },
  { name: "Purple", value: "bg-purple-600 text-white", dot: "bg-purple-600", hex: "#9333ea" },
  { name: "Rose", value: "bg-rose-600 text-white", dot: "bg-rose-600", hex: "#e11d48" },
  { name: "Blue", value: "bg-blue-600 text-white", dot: "bg-blue-600", hex: "#2563eb" },
  { name: "Emerald", value: "bg-emerald-600 text-white", dot: "bg-emerald-600", hex: "#059669" },
  { name: "Amber", value: "bg-amber-600 text-white", dot: "bg-amber-600", hex: "#d97706" },
  { name: "Sky", value: "bg-sky-600 text-white", dot: "bg-sky-600", hex: "#0284c7" },
];

export function formatReminderLabel(rem: CalendarReminderItem, timeZone?: string | null): string {
  if (rem.customScheduledAt) {
    try {
      const d = new Date(rem.customScheduledAt);
      if (!isNaN(d.getTime())) {
        if (timeZone) {
          return `Custom: ${formatDateLongInTimeZone(d, timeZone)} ${formatTimeInTimeZone(d, timeZone)}`;
        }
        return `Custom: ${format(d, "MMM d, yyyy h:mm a")}`;
      }
    } catch {
      // ignore invalid custom string
    }
  }
  const m = Number(rem.minutesBefore) || 0;
  if (m === 0) return "At start time";
  if (m < 60) return `${m} mins before`;
  if (m === 60) return "1 hour before";
  if (m % 60 === 0 && m < 1440) return `${m / 60} hours before`;
  if (m === 1440) return "1 day before";
  if (m % 1440 === 0) return `${m / 1440} days before`;
  return `${m} minutes before`;
}

export function cleanCalendarText(text?: string | null): string {
  if (!text) return "";
  return text.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|\u2700-\u27BF|\u2600-\u26FF/g, "").trim();
}

export function createDefaultReminder(existing: CalendarReminderItem[] = []): CalendarReminderItem {
  return {
    id: `rem-${Date.now()}-${existing.length + 1}`,
    minutesBefore: 15,
    channel: "both",
    customScheduledAt: null,
  };
}

export function getInitialNewEvent(
  currentDate?: Date,
  preferredTimeZone?: string | null,
  startHour?: number
): CalendarFormDraftState {
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const safeDate = currentDate && !isNaN(currentDate.getTime()) ? currentDate : new Date();
  const selectedStr = format(safeDate, "yyyy-MM-dd");
  const dateStr = selectedStr < todayStr ? todayStr : selectedStr;
  const pad = (n: number) => String(n).padStart(2, "0");
  const safeHour =
    typeof startHour === "number" && startHour >= 0 && startHour <= 22 ? startHour : 10;
  const startTime = `${pad(safeHour)}:00`;
  const endTime = `${pad(Math.min(23, safeHour + 1))}:00`;

  return {
    title: "",
    date: dateStr,
    endDate: dateStr,
    startTime,
    endTime,
    allDay: false,
    category: "Meetings",
    location: "",
    meetingLink: "",
    roomId: "",
    description: "",
    visibility: "team",
    timezone: resolveEffectiveTimeZone(preferredTimeZone, resolveDeviceTimeZone()),
    recurrenceFreq: "none",
    recurrenceInterval: 1,
    recurrenceEndType: "never",
    recurrenceUntil: "",
    recurrenceCount: 10,
    recurrenceWeekdays: [],
    shares: [],
    reminders: [
      {
        id: "rem-1",
        minutesBefore: 15,
        channel: "both",
        customScheduledAt: null,
      },
    ],
  };
}
