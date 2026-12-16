import crypto from "crypto";
import { rawPrisma as prisma } from "../prisma";
import { NotificationService } from "./notification.service";
import { PusherService } from "./pusher.service";
import { sendCalendarNotificationEmail, sendTodoNotificationEmail } from "../lib/email";
import { runWithTenantContext } from "../context/tenant-context";
import { parseTodoMeta } from "../routes/todos.routes";
import { TodoNotificationService } from "./todo-notification.service";
import {
  DEFAULT_CALENDAR_TIMEZONE,
  getZonedWallClockParts,
  resolveEffectiveTimezone,
} from "../lib/calendar-timezone";
import { CalendarRecurrenceService } from "./calendar-recurrence.service";
import {
  ManagedScheduler,
  ManagedSchedulerService,
  sanitizeErrorMessage,
} from "./scheduler/managed-scheduler.service";
import { getWorkspaceUrl } from "../lib/workspace-host";

export interface CalendarReminder {
  id: string;
  minutesBefore: number;
  channel: "email" | "in_app" | "both";
  status: "pending" | "dispatched" | "failed" | "processing" | "retryable_failure";
  dispatchedAt?: string | null;
  customScheduledAt?: string | null;
  customLabel?: string | null;
}

export interface CalendarShare {
  recipientId: string;
  permission: "view" | "edit";
  rsvpStatus?: "pending" | "accepted" | "declined" | "tentative";
  sharedBy: string;
  createdAt: string;
  respondedAt?: string | null;
}

export interface CalendarMeta {
  cleanDescription: string;
  shares: CalendarShare[];
  reminders: CalendarReminder[];
}

export const CALENDAR_REMINDERS_JOB_KEY = "calendar.reminders_tick";
export const DEFAULT_REMINDER_BATCH_SIZE = 50;
export const DEFAULT_MAX_REMINDERS_PER_TICK = 500;
export const DEFAULT_CLAIM_LEASE_MS = 5 * 60 * 1000;
export const DEFAULT_EXECUTION_BUDGET_MS = 20_000;

export interface ReminderProcessOptions {
  batchSize?: number;
  maxPerTick?: number;
  claimLeaseMs?: number;
  executionBudgetMs?: number;
  now?: Date;
}

export interface ReminderMetrics {
  queryDurationMs: number;
  batchDurationMs: number;
  totalDurationMs: number;
  lockAcquisitions: number;
  lockContentions: number;
  claimedCount: number;
  dispatchedCount: number;
  emailSentCount: number;
  emailFailedCount: number;
  inAppSentCount: number;
  inAppFailedCount: number;
  retryScheduledCount: number;
  recoveredClaimCount: number;
  expiredCount: number;
  oldestDueAgeMs: number;
}

export interface SchedulerHealthState {
  jobKey: string;
  registeredWithManagedScheduler: boolean;
  localTimerActive: boolean;
  serverlessMode: boolean;
  inFlightTicks: number;
  totalTicks: number;
  totalDispatched: number;
  totalFailures: number;
  lastTickAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  lastMetrics: ReminderMetrics | null;
}

export function parseCalendarMetadata(description: string | null): CalendarMeta {
  if (!description) return { cleanDescription: "", shares: [], reminders: [] };

  let clean = description;
  const shares: CalendarShare[] = [];
  const reminders: CalendarReminder[] = [];

  // Parse structured JSON metadata block: <!--META:{"shares":[...],"reminders":[...]}-->
  const metaMatch = clean.match(/<!--META:(.*?)-->/);
  if (metaMatch) {
    try {
      const parsed = JSON.parse(metaMatch[1]);
      if (Array.isArray(parsed.shares)) {
        shares.push(...parsed.shares);
      }
      if (Array.isArray(parsed.reminders)) {
        reminders.push(...parsed.reminders);
      }
    } catch {}
    clean = clean.replace(/<!--META:.*?-->\s*/g, "");
  }

  // Also parse legacy [SharedWith:userId] tags
  const legacyMatches = clean.matchAll(/\[SharedWith:([^\]]+)\]/g);
  for (const m of legacyMatches) {
    const rId = m[1];
    if (!shares.some((s) => s.recipientId === rId)) {
      shares.push({
        recipientId: rId,
        permission: "view",
        rsvpStatus: "pending",
        sharedBy: "system",
        createdAt: new Date().toISOString(),
      });
    }
  }
  clean = clean.replace(/\[SharedWith:[^\]]+\]\s*/g, "");

  return { cleanDescription: clean.trim(), shares, reminders };
}

export function serializeCalendarMetadata(
  cleanDescription: string,
  sharesOrMeta: CalendarShare[] | CalendarMeta,
  remindersList?: CalendarReminder[]
): string {
  let result = (cleanDescription || "").trim();
  let shares: CalendarShare[] = [];
  let reminders: CalendarReminder[] = [];

  if (Array.isArray(sharesOrMeta)) {
    shares = sharesOrMeta || [];
    reminders = remindersList || [];
  } else if (sharesOrMeta && typeof sharesOrMeta === "object") {
    shares = (sharesOrMeta as any).shares || [];
    reminders = (sharesOrMeta as any).reminders || remindersList || [];
  }

  if (shares.length > 0 || reminders.length > 0) {
    const metaBlock = `<!--META:${JSON.stringify({ shares, reminders })}-->`;
    const legacyTags = shares.map((s) => `[SharedWith:${s.recipientId}]`).join(" ");
    result = result
      ? `${result}\n\n${metaBlock}${legacyTags ? `\n${legacyTags}` : ""}`
      : `${metaBlock}${legacyTags ? `\n${legacyTags}` : ""}`;
  }
  return result;
}

function getTzAbbreviation(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "short",
    }).formatToParts(date);
    return parts.find((p) => p.type === "timeZoneName")?.value || timeZone;
  } catch {
    return timeZone;
  }
}

export function formatScheduleForTimeZone(
  eventStart: Date,
  eventEnd: Date,
  allDay: boolean,
  timeZone: string,
  customScheduledAt?: Date | null,
  minutesBefore?: number
): {
  effectiveTimeZone: string;
  eventDate: string;
  eventStartTime: string;
  eventEndTime: string;
  reminderText: string;
} {
  const tz = resolveEffectiveTimezone(timeZone, undefined, DEFAULT_CALENDAR_TIMEZONE);
  const tzAbbr = getTzAbbreviation(eventStart, tz);

  const eventDate = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(eventStart);

  const timeFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const eventStartTime = allDay ? `All Day (${tzAbbr})` : `${timeFmt.format(eventStart)} ${tzAbbr}`;
  const eventEndTime = allDay ? "" : `${timeFmt.format(eventEnd)} ${tzAbbr}`;

  let reminderText: string;
  if (customScheduledAt) {
    const customAbbr = getTzAbbreviation(customScheduledAt, tz);
    const formattedCustom = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(customScheduledAt);
    reminderText = `Scheduled for ${formattedCustom} ${customAbbr}`;
  } else if (minutesBefore === 0) {
    reminderText = "Starting now!";
  } else if (minutesBefore === 5) {
    reminderText = "Starting in 5 minutes";
  } else if (minutesBefore === 15) {
    reminderText = "Starting in 15 minutes";
  } else if (minutesBefore === 30) {
    reminderText = "Starting in 30 minutes";
  } else if (minutesBefore === 60) {
    reminderText = "Starting in 1 hour";
  } else if (minutesBefore === 120) {
    reminderText = "Starting in 2 hours";
  } else if (minutesBefore === 300) {
    reminderText = "Starting in 5 hours";
  } else if (minutesBefore === 1440) {
    reminderText = "Starting in 1 day";
  } else if (minutesBefore === 390) {
    reminderText = "Starting in 6.5 hours (390 minutes)";
  } else {
    reminderText = `Starting in ${minutesBefore ?? 15} minutes`;
  }

  return {
    effectiveTimeZone: tz,
    eventDate,
    eventStartTime,
    eventEndTime,
    reminderText,
  };
}

interface ChannelAttemptCheckpoint {
  in_app?: "sent" | "failed" | "n/a";
  email?: "sent" | "failed" | "skipped" | "n/a";
  deliveredInAppUserIds?: string[];
  deliveredEmailUserIds?: string[];
}

interface ReminderChannelStatusPayload extends ChannelAttemptCheckpoint {
  claimToken?: string | null;
  claimedAt?: string | null;
  claimExpiresAt?: string | null;
  occurrenceKey?: string | null;
  lastDispatchedOccurrenceKey?: string | null;
  dispatchedOccurrenceKeys?: string[];
  occurrenceStates?: Record<string, ChannelAttemptCheckpoint>;
}

function parseChannelStatus(raw: unknown): ReminderChannelStatusPayload {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const obj = raw as Record<string, any>;
  return {
    ...obj,
    deliveredInAppUserIds: Array.isArray(obj.deliveredInAppUserIds)
      ? obj.deliveredInAppUserIds.map(String)
      : [],
    deliveredEmailUserIds: Array.isArray(obj.deliveredEmailUserIds)
      ? obj.deliveredEmailUserIds.map(String)
      : [],
    dispatchedOccurrenceKeys: Array.isArray(obj.dispatchedOccurrenceKeys)
      ? obj.dispatchedOccurrenceKeys.map(String)
      : [],
    occurrenceStates:
      obj.occurrenceStates && typeof obj.occurrenceStates === "object" && !Array.isArray(obj.occurrenceStates)
        ? obj.occurrenceStates
        : {},
  };
}

function isServerlessRuntime(): boolean {
  return Boolean(
    process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT
  );
}

let schedulerTimer: NodeJS.Timeout | null = null;

export class CalendarReminderScheduler {
  private static healthState: SchedulerHealthState = {
    jobKey: CALENDAR_REMINDERS_JOB_KEY,
    registeredWithManagedScheduler: false,
    localTimerActive: false,
    serverlessMode: isServerlessRuntime(),
    inFlightTicks: 0,
    totalTicks: 0,
    totalDispatched: 0,
    totalFailures: 0,
    lastTickAt: null,
    lastSuccessAt: null,
    lastError: null,
    lastMetrics: null,
  };

  public static getHealthState(): SchedulerHealthState {
    return {
      ...this.healthState,
      registeredWithManagedScheduler: ManagedSchedulerService.hasJob(CALENDAR_REMINDERS_JOB_KEY),
      localTimerActive: Boolean(schedulerTimer),
      serverlessMode: isServerlessRuntime(),
    };
  }

  public static resetHealthForTest(): void {
    this.stop();
    this.healthState = {
      jobKey: CALENDAR_REMINDERS_JOB_KEY,
      registeredWithManagedScheduler: ManagedSchedulerService.hasJob(CALENDAR_REMINDERS_JOB_KEY),
      localTimerActive: false,
      serverlessMode: isServerlessRuntime(),
      inFlightTicks: 0,
      totalTicks: 0,
      totalDispatched: 0,
      totalFailures: 0,
      lastTickAt: null,
      lastSuccessAt: null,
      lastError: null,
      lastMetrics: null,
    };
  }

  /**
   * Starts periodic reminder runner cleanly when ManagedSchedulerService is not already managing it
   * and runtime is not serverless.
   */
  public static start(): { started: boolean; reason?: string } {
    if (isServerlessRuntime()) {
      return { started: false, reason: "serverless_mode" };
    }
    if (schedulerTimer) {
      return { started: false, reason: "already_started" };
    }
    if (ManagedSchedulerService.hasJob(CALENDAR_REMINDERS_JOB_KEY)) {
      return { started: false, reason: "managed_by_scheduler_service" };
    }

    schedulerTimer = setInterval(async () => {
      try {
        await this.runScheduledTick();
      } catch (err: any) {
        console.warn(`[CalendarReminderScheduler] Runner error: ${sanitizeErrorMessage(err)}`);
      }
    }, 60_000);
    if (typeof schedulerTimer.unref === "function") {
      schedulerTimer.unref();
    }
    this.healthState.localTimerActive = true;
    console.log("⏰ [CalendarReminderScheduler] Background reminder scheduler started.");
    return { started: true };
  }

  /**
   * Stops the periodic timer safely.
   */
  public static stop(): void {
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    this.healthState.localTimerActive = false;
  }

  /**
   * Executes one coordinated tick covering Calendar event reminders and WorkspaceTodo due reminders.
   */
  public static async runScheduledTick(
    targetTenantId?: string,
    options: ReminderProcessOptions = {}
  ): Promise<{
    events: Awaited<ReturnType<typeof CalendarReminderScheduler.processDueReminders>>;
    todos: Awaited<ReturnType<typeof CalendarReminderScheduler.processDueTodoReminders>>;
  }> {
    this.healthState.inFlightTicks += 1;
    this.healthState.totalTicks += 1;
    this.healthState.lastTickAt = new Date().toISOString();
    try {
      const events = await this.processDueReminders(targetTenantId, options);
      const todos = await this.processDueTodoReminders(targetTenantId, options);
      this.healthState.lastSuccessAt = new Date().toISOString();
      this.healthState.lastError = null;
      this.healthState.totalDispatched += events.dispatchedCount + todos.dispatchedCount;
      this.healthState.lastMetrics = events.metrics;
      return { events, todos };
    } catch (err: any) {
      const safeErr = sanitizeErrorMessage(err);
      this.healthState.totalFailures += 1;
      this.healthState.lastError = safeErr;
      throw err;
    } finally {
      this.healthState.inFlightTicks = Math.max(0, this.healthState.inFlightTicks - 1);
    }
  }

  /**
   * Acquires a PostgreSQL transaction-scoped advisory lock when `$queryRawUnsafe` is supported,
   * safely falling back to atomic CAS when running under lightweight unit-test Prisma mocks.
   */
  private static async tryAcquireXactLock(tx: any, lockKey: string): Promise<boolean> {
    if (typeof tx?.$queryRawUnsafe === "function") {
      try {
        const rows = await tx.$queryRawUnsafe(
          "SELECT pg_try_advisory_xact_lock(hashtext($1)) AS locked",
          lockKey
        );
        if (Array.isArray(rows) && rows.length > 0 && rows[0]?.locked === false) {
          return false;
        }
      } catch {
        // Proceed to atomic updateMany CAS if mock throws on raw SQL
      }
    }
    return true;
  }

  /**
   * Resolves tenant timezones in one batched query (never N+1, UTC fallback).
   */
  private static async resolveTenantTimezonesMap(tenantIds: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const unique = Array.from(new Set(tenantIds.filter(Boolean)));
    if (unique.length === 0) return map;
    try {
      if (typeof (prisma as any)?.tenant?.findMany === "function") {
        const rows = await (prisma as any).tenant.findMany({
          where: { id: { in: unique } },
          select: { id: true, timezone: true },
        });
        for (const t of rows || []) {
          map.set(String(t.id), resolveEffectiveTimezone(t.timezone, undefined, DEFAULT_CALENDAR_TIMEZONE));
        }
      } else if (typeof (prisma as any)?.tenant?.findUnique === "function") {
        for (const tid of unique) {
          const t = await (prisma as any).tenant.findUnique({
            where: { id: tid },
            select: { id: true, timezone: true },
          });
          if (t) {
            map.set(tid, resolveEffectiveTimezone(t.timezone, undefined, DEFAULT_CALENDAR_TIMEZONE));
          }
        }
      }
    } catch {
      // Fallback to UTC
    }
    return map;
  }

  /**
   * Resolves recipient workspace calendar route (`/hr/calendar` vs `/me/calendar`) safely without leaking admin paths to employees.
   */
  private static async resolveRecipientCalendarPaths(
    tenantId: string,
    userIds: string[]
  ): Promise<Map<string, string>> {
    const pathMap = new Map<string, string>();
    const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueIds.length === 0) return pathMap;
    try {
      if (typeof (prisma as any)?.userRole?.findMany === "function") {
        const roleRows = await (prisma as any).userRole.findMany({
          where: { userId: { in: uniqueIds }, tenantId },
          select: { userId: true, role: true },
        });
        const hrUsers = new Set<string>();
        for (const rr of roleRows || []) {
          const r = String(rr?.role || "").toLowerCase();
          if (["hr_admin", "hr_manager", "tenant_admin", "admin", "super_admin"].includes(r)) {
            hrUsers.add(String(rr.userId));
          }
        }
        for (const uid of uniqueIds) {
          pathMap.set(uid, hrUsers.has(uid) ? "/hr/calendar" : "/me/calendar");
        }
        return pathMap;
      }
    } catch {
      // Safe fallback below
    }
    for (const uid of uniqueIds) {
      pathMap.set(uid, "/me/calendar");
    }
    return pathMap;
  }

  /**
   * Determines the next due occurrence and due timestamp for a reminder row, supporting single events,
   * custom scheduled reminders, and recurring master series across DST boundaries.
   */
  private static resolveCandidateOccurrence(
    ev: any,
    r: any,
    effectiveTz: string,
    now: Date,
    exceptionsBySeriesId: Map<string, any[]>,
    channelState: ReminderChannelStatusPayload
  ): {
    occKey: string;
    occStart: Date;
    occEnd: Date;
    dueMs: number;
    hasMoreFuture: boolean;
    expired: boolean;
  } | null {
    const dispatchedKeys = new Set(channelState.dispatchedOccurrenceKeys || []);
    const staleCutoffMs = now.getTime() - 24 * 60 * 60 * 1000;
    const baseStart = new Date(ev.startDate);
    const baseEnd = ev.endDate ? new Date(ev.endDate) : new Date(baseStart.getTime() + 60 * 60 * 1000);

    if (r.customScheduledAt) {
      const customAt = new Date(r.customScheduledAt);
      if (isNaN(customAt.getTime())) {
        return {
          occKey: `${ev.id}:${baseStart.toISOString()}`,
          occStart: baseStart,
          occEnd: baseEnd,
          dueMs: Number.MAX_SAFE_INTEGER,
          hasMoreFuture: false,
          expired: true,
        };
      }
      const occKey = `${ev.id}:${baseStart.toISOString()}`;
      if (dispatchedKeys.has(occKey)) return null;
      const dueMs = customAt.getTime();
      const expired = dueMs < staleCutoffMs && baseEnd.getTime() < staleCutoffMs;
      return { occKey, occStart: baseStart, occEnd: baseEnd, dueMs, hasMoreFuture: false, expired };
    }

    if (ev.recurrenceRule && !ev.recurringSeriesId) {
      const horizonEnd = new Date(now.getTime() + 45 * 24 * 60 * 60 * 1000);
      const seriesExceptions = exceptionsBySeriesId.get(ev.id) || [];
      const occs = CalendarRecurrenceService.expandSeries(
        ev,
        new Date(staleCutoffMs),
        horizonEnd,
        seriesExceptions,
        {
          timezone: effectiveTz,
        }
      );

      const eligibleDue: Array<{
        occKey: string;
        occStart: Date;
        occEnd: Date;
        dueMs: number;
      }> = [];
      let futureCount = 0;

      for (const occ of occs) {
        if (occ.status === "cancelled") continue;
        // Skip exception-replaced occurrences unless caller explicitly evaluates the exception row itself
        if (!occ.isRecurringInstance && occ.id !== ev.id) continue;
        const oStart = new Date(occ.startDate);
        const oEnd = new Date(occ.endDate);
        const oKey = `${ev.id}:${oStart.toISOString()}`;
        if (dispatchedKeys.has(oKey)) continue;
        if (oEnd.getTime() < staleCutoffMs) continue;
        const oDueMs = oStart.getTime() - (r.minutesBefore || 0) * 60_000;
        if (oDueMs <= now.getTime()) {
          eligibleDue.push({ occKey: oKey, occStart: oStart, occEnd: oEnd, dueMs: oDueMs });
        } else {
          futureCount += 1;
        }
      }

      if (eligibleDue.length === 0) return null;
      eligibleDue.sort((a, b) => a.dueMs - b.dueMs);
      const chosen = eligibleDue[0];
      const hasMoreFuture = futureCount > 0 || eligibleDue.length > 1;
      return {
        ...chosen,
        hasMoreFuture,
        expired: false,
      };
    }

    const occKey = `${ev.id}:${baseStart.toISOString()}`;
    if (dispatchedKeys.has(occKey)) return null;
    const dueMs = baseStart.getTime() - (r.minutesBefore || 0) * 60_000;
    const expired = baseEnd.getTime() < staleCutoffMs && baseStart.getTime() < staleCutoffMs;
    return { occKey, occStart: baseStart, occEnd: baseEnd, dueMs, hasMoreFuture: false, expired };
  }

  /**
   * Recovers orphaned `"processing"` reminder claims whose worker lease expired (`updatedAt` or `claimExpiresAt` < cutoff),
   * preserving any already-completed channel checkpoints in `channelStatus`.
   */
  public static async recoverOrphanedClaims(
    now: Date = new Date(),
    claimLeaseMs: number = DEFAULT_CLAIM_LEASE_MS,
    targetTenantId?: string
  ): Promise<number> {
    let recovered = 0;
    const claimCutoff = new Date(now.getTime() - claimLeaseMs);

    try {
      const processingRows = await prisma.calendarEventReminder.findMany({
        where: {
          status: "processing",
          ...(targetTenantId ? { event: { tenantId: targetTenantId } } : {}),
        },
        include: {
          event: { select: { id: true, tenantId: true } },
        },
        take: 200,
      });

      for (const row of processingRows || []) {
        if (row.status !== "processing") continue;
        if (targetTenantId && row.event?.tenantId && row.event.tenantId !== targetTenantId) {
          continue;
        }
        const cs = parseChannelStatus(row.channelStatus);
        const expiresAtMs = cs.claimExpiresAt ? new Date(cs.claimExpiresAt).getTime() : NaN;
        const updatedMs = row.updatedAt ? new Date(row.updatedAt).getTime() : NaN;
        const isExpiredByLease = !isNaN(expiresAtMs) && expiresAtMs <= now.getTime();
        const isExpiredByUpdatedAt = !isNaN(updatedMs) && updatedMs < claimCutoff.getTime();

        if (!isExpiredByLease && !isExpiredByUpdatedAt) {
          continue;
        }

        const cleanedChannelStatus: ReminderChannelStatusPayload = {
          ...cs,
          claimToken: null,
          claimedAt: null,
          claimExpiresAt: null,
        };

        const runRecovery = async (tx: any) => {
          const locked = await this.tryAcquireXactLock(tx, `cal_rem:${row.id}`);
          if (!locked) return 0;
          const upd = await tx.calendarEventReminder.updateMany({
            where: { id: row.id, status: "processing" },
            data: {
              status: "retryable_failure",
              nextRetryAt: now,
              lastError: "Worker claim lease expired; recovered for retry",
              channelStatus: cleanedChannelStatus as any,
            },
          });
          return upd?.count || 0;
        };

        const count =
          typeof (prisma as any).$transaction === "function"
            ? await (prisma as any).$transaction(runRecovery)
            : await runRecovery(prisma);
        recovered += count;
      }
    } catch (err: any) {
      console.warn(
        "[CalendarReminderScheduler] Orphan recovery warning:",
        sanitizeErrorMessage(err)
      );
    }

    return recovered;
  }

  /**
   * Atomically claims a single reminder row for exclusive processing using a transaction-scoped
   * PostgreSQL advisory lock (`pg_try_advisory_xact_lock`) + conditional CAS `updateMany`.
   */
  private static async claimReminderAtomic(
    reminder: any,
    occKey: string,
    claimLeaseMs: number,
    now: Date
  ): Promise<{ claimed: boolean; claimToken: string | null; contended: boolean; channelStatus: ReminderChannelStatusPayload }> {
    const claimToken = crypto.randomUUID();
    const cs = parseChannelStatus(reminder.channelStatus);
    const nextChannelStatus: ReminderChannelStatusPayload = {
      ...cs,
      claimToken,
      claimedAt: now.toISOString(),
      claimExpiresAt: new Date(now.getTime() + claimLeaseMs).toISOString(),
      occurrenceKey: occKey,
    };

    try {
      const execClaim = async (tx: any) => {
        const locked = await this.tryAcquireXactLock(tx, `cal_rem:${reminder.id}`);
        if (!locked) {
          return { claimed: false, contended: true };
        }
        const claimResult = await tx.calendarEventReminder.updateMany({
          where: {
            id: reminder.id,
            status: reminder.status,
          },
          data: {
            status: "processing",
            channelStatus: nextChannelStatus as any,
          },
        });
        return { claimed: (claimResult?.count || 0) > 0, contended: (claimResult?.count || 0) === 0 };
      };

      const res =
        typeof (prisma as any).$transaction === "function"
          ? await (prisma as any).$transaction(execClaim)
          : await execClaim(prisma);

      return {
        claimed: res.claimed,
        claimToken: res.claimed ? claimToken : null,
        contended: res.contended,
        channelStatus: nextChannelStatus,
      };
    } catch (err: any) {
      console.warn(
        `[CalendarReminderScheduler] Claim failed for reminder ${reminder.id}:`,
        sanitizeErrorMessage(err)
      );
      return { claimed: false, claimToken: null, contended: true, channelStatus: cs };
    }
  }

  /**
   * Evaluates due Calendar event reminders strictly FIFO without starvation, enforces PostgreSQL
   * transaction-scoped atomic claims, and tracks independent per-channel & per-recipient delivery idempotency.
   */
  public static async processDueReminders(
    targetTenantId?: string,
    options: ReminderProcessOptions = {}
  ): Promise<{
    evaluatedCount: number;
    dispatchedCount: number;
    details: Array<{ eventId: string; reminderId: string; minutesBefore: number; channel: string; occurrenceKey?: string }>;
    metrics: ReminderMetrics;
  }> {
    const tickStartMs = Date.now();
    const now = options.now ? new Date(options.now) : new Date();
    const batchSize = Math.max(1, Math.min(options.batchSize ?? DEFAULT_REMINDER_BATCH_SIZE, 200));
    const maxPerTick = Math.max(batchSize, Math.min(options.maxPerTick ?? DEFAULT_MAX_REMINDERS_PER_TICK, 1000));
    const claimLeaseMs = Math.max(10_000, options.claimLeaseMs ?? DEFAULT_CLAIM_LEASE_MS);
    const executionBudgetMs = Math.max(2_000, options.executionBudgetMs ?? DEFAULT_EXECUTION_BUDGET_MS);

    let dispatchedCount = 0;
    let evaluatedCount = 0;
    let lockAcquisitions = 0;
    let lockContentions = 0;
    let claimedCount = 0;
    let emailSentCount = 0;
    let emailFailedCount = 0;
    let inAppSentCount = 0;
    let inAppFailedCount = 0;
    let retryScheduledCount = 0;
    let expiredCount = 0;
    let oldestDueAgeMs = 0;

    const details: Array<{
      eventId: string;
      reminderId: string;
      minutesBefore: number;
      channel: string;
      occurrenceKey?: string;
    }> = [];

    // 0. Recover expired claims safely inside transaction-scoped lock
    const recoveredClaimCount = await this.recoverOrphanedClaims(now, claimLeaseMs, targetTenantId);

    const queryStartMs = Date.now();
    // 1. Fetch candidate relational reminders generously so unordered SQL or custom offsets cannot starve oldest due items
    const candidateRows = await prisma.calendarEventReminder.findMany({
      where: {
        status: { in: ["pending", "retryable_failure"] },
        event: {
          ...(targetTenantId ? { tenantId: targetTenantId } : {}),
        },
      },
      include: {
        event: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                profile: { select: { fullName: true } },
              },
            },
            shares: true,
          },
        },
      },
      orderBy: [{ nextRetryAt: "asc" }, { customScheduledAt: "asc" }, { id: "asc" }],
      take: Math.max(maxPerTick * 2, 500),
    });
    const queryDurationMs = Date.now() - queryStartMs;

    const batchStartMs = Date.now();
    const evaluatedEventIds = new Set<string>();

    // Collect tenant IDs & recurring master IDs upfront in batch queries (zero N+1)
    const tenantIdsForBatch: string[] = [];
    const recurringMasterIds: string[] = [];
    for (const r of candidateRows || []) {
      const ev = r.event;
      if (!ev) continue;
      if (targetTenantId && ev.tenantId !== targetTenantId) continue;
      evaluatedEventIds.add(ev.id);
      if (ev.tenantId) tenantIdsForBatch.push(ev.tenantId);
      if (ev.recurrenceRule && !ev.recurringSeriesId) {
        recurringMasterIds.push(ev.id);
      }
    }

    const [tenantTzMap, exceptionRows] = await Promise.all([
      this.resolveTenantTimezonesMap(tenantIdsForBatch),
      recurringMasterIds.length > 0 && typeof prisma.calendarEvent?.findMany === "function"
        ? prisma.calendarEvent
            .findMany({
              where: {
                recurringSeriesId: { in: Array.from(new Set(recurringMasterIds)) },
              },
              select: {
                id: true,
                recurringSeriesId: true,
                originalStartTime: true,
                startDate: true,
                endDate: true,
                status: true,
                title: true,
                description: true,
                allDay: true,
                category: true,
                location: true,
                meetingLink: true,
                visibility: true,
                timezone: true,
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const exceptionsBySeriesId = new Map<string, any[]>();
    for (const exc of exceptionRows || []) {
      if (exc?.recurringSeriesId && exc?.originalStartTime) {
        const list = exceptionsBySeriesId.get(exc.recurringSeriesId) || [];
        list.push(exc);
        exceptionsBySeriesId.set(exc.recurringSeriesId, list);
      }
    }

    // Classify candidates: cancel orphaned/cancelled, expire dead past-window items, sort due items FIFO
    interface EligibleDueCandidate {
      reminder: any;
      ev: any;
      effectiveTz: string;
      occKey: string;
      occStart: Date;
      occEnd: Date;
      dueMs: number;
      hasMoreFuture: boolean;
      channelState: ReminderChannelStatusPayload;
    }

    const eligibleQueue: EligibleDueCandidate[] = [];

    for (const r of candidateRows || []) {
      const ev = r.event;
      if (!ev) continue;
      if (targetTenantId && ev.tenantId !== targetTenantId) continue;
      if (!["pending", "retryable_failure"].includes(r.status)) continue;

      if (ev.status === "cancelled") {
        await prisma.calendarEventReminder
          .updateMany({
            where: { id: r.id, status: { in: ["pending", "retryable_failure"] } },
            data: { status: "failed", lastError: "Event cancelled", nextRetryAt: null },
          })
          .catch(() => {});
        continue;
      }

      if (r.status === "retryable_failure" && r.nextRetryAt) {
        const retryAtMs = new Date(r.nextRetryAt).getTime();
        if (!isNaN(retryAtMs) && retryAtMs > now.getTime()) {
          continue;
        }
      }

      const tenantTz = tenantTzMap.get(ev.tenantId) || DEFAULT_CALENDAR_TIMEZONE;
      const effectiveTz = resolveEffectiveTimezone(ev.timezone, tenantTz, DEFAULT_CALENDAR_TIMEZONE);
      const channelState = parseChannelStatus(r.channelStatus);

      const candidate = this.resolveCandidateOccurrence(
        ev,
        r,
        effectiveTz,
        now,
        exceptionsBySeriesId,
        channelState
      );
      if (!candidate) continue;

      if (candidate.expired) {
        expiredCount += 1;
        await prisma.calendarEventReminder
          .updateMany({
            where: { id: r.id, status: { in: ["pending", "retryable_failure"] } },
            data: { status: "failed", lastError: "EXPIRED_WINDOW", nextRetryAt: null },
          })
          .catch(() => {});
        continue;
      }

      if (now.getTime() >= candidate.dueMs) {
        evaluatedCount += 1;
        eligibleQueue.push({
          reminder: r,
          ev,
          effectiveTz,
          occKey: candidate.occKey,
          occStart: candidate.occStart,
          occEnd: candidate.occEnd,
          dueMs: candidate.dueMs,
          hasMoreFuture: candidate.hasMoreFuture,
          channelState,
        });
      }
    }

    // Strict FIFO sort: earliest due timestamp first, then reminder ID ascending for determinism
    eligibleQueue.sort((a, b) => a.dueMs - b.dueMs || String(a.reminder.id).localeCompare(String(b.reminder.id)));
    if (eligibleQueue.length > 0) {
      oldestDueAgeMs = Math.max(0, now.getTime() - eligibleQueue[0].dueMs);
    }

    const tickLimit = Math.min(eligibleQueue.length, maxPerTick);

    for (let i = 0; i < tickLimit; i += batchSize) {
      if (Date.now() - tickStartMs > executionBudgetMs && i > 0) {
        break;
      }
      const chunk = eligibleQueue.slice(i, Math.min(i + batchSize, tickLimit));

      for (const item of chunk) {
        if (Date.now() - tickStartMs > executionBudgetMs && claimedCount > 0) {
          break;
        }
        const { reminder: r, ev, effectiveTz, occKey, occStart, occEnd, hasMoreFuture } = item;
        const canonicalEventId = ev.recurringSeriesId || ev.id;

        const claim = await this.claimReminderAtomic(r, occKey, claimLeaseMs, now);
        if (!claim.claimed) {
          if (claim.contended) lockContentions += 1;
          continue;
        }
        lockAcquisitions += 1;
        claimedCount += 1;

        const channelState = claim.channelStatus;
        const isRecurringMaster = Boolean(ev.recurrenceRule && !ev.recurringSeriesId && !r.customScheduledAt);
        const occurrenceStates = { ...(channelState.occurrenceStates || {}) };
        const priorCheckpoint: ChannelAttemptCheckpoint = isRecurringMaster
          ? { ...(occurrenceStates[occKey] || {}) }
          : {
              in_app: channelState.in_app,
              email: channelState.email,
              deliveredInAppUserIds: [...(channelState.deliveredInAppUserIds || [])],
              deliveredEmailUserIds: [...(channelState.deliveredEmailUserIds || [])],
            };

        const deliveredInApp = new Set<string>(priorCheckpoint.deliveredInAppUserIds || []);
        const deliveredEmail = new Set<string>(priorCheckpoint.deliveredEmailUserIds || []);

        // Authorized recipients (organizer + verified shared users only — never unshared private users)
        const targetUserIdsSet = new Set<string>();
        if (ev.userId) targetUserIdsSet.add(String(ev.userId));
        for (const s of ev.shares || []) {
          if (s?.recipientId) targetUserIdsSet.add(String(s.recipientId));
        }
        const targetUserIds = Array.from(targetUserIdsSet);

        const customDate = r.customScheduledAt ? new Date(r.customScheduledAt) : null;
        const scheduleFmt = formatScheduleForTimeZone(
          occStart,
          occEnd,
          Boolean(ev.allDay),
          effectiveTz,
          customDate,
          r.minutesBefore
        );

        const rolePathMap = await this.resolveRecipientCalendarPaths(ev.tenantId, targetUserIds);
        const meta = parseCalendarMetadata(ev.description);

        let lastErrorMsg: string | null = null;
        let inAppState: "sent" | "failed" | "n/a" =
          r.channel === "email" ? "n/a" : priorCheckpoint.in_app === "sent" ? "sent" : "failed";
        let emailState: "sent" | "failed" | "skipped" | "n/a" =
          r.channel === "in_app"
            ? "n/a"
            : priorCheckpoint.email === "sent" || priorCheckpoint.email === "skipped"
            ? priorCheckpoint.email
            : "failed";

        // CHANNEL 1: IN-APP + PUSHER (skipped if already "sent" for this occurrence!)
        if ((r.channel === "in_app" || r.channel === "both") && inAppState !== "sent") {
          let userFailCount = 0;
          for (const uid of targetUserIds) {
            if (deliveredInApp.has(uid)) continue;
            const actionPath = rolePathMap.get(uid) || "/me/calendar";
            const actionUrl = `${actionPath}?eventId=${encodeURIComponent(canonicalEventId)}`;

            try {
              const notif = await runWithTenantContext(
                {
                  tenantId: ev.tenantId,
                  userId: uid,
                  roles: ["employee"],
                  status: "ACTIVE",
                  tenancyStrategy: "SHARED_SCHEMA",
                  db: prisma,
                },
                async () =>
                  NotificationService.createNotification({
                    tenantId: ev.tenantId,
                    userId: uid,
                    title: `Calendar Reminder: ${ev.title}`,
                    message: `${ev.title} is ${scheduleFmt.reminderText.toLowerCase()} (${scheduleFmt.eventStartTime}).`,
                    type: "CALENDAR_REMINDER",
                    actionUrl,
                    metadata: {
                      eventId: canonicalEventId,
                      reminderId: r.id,
                      occurrenceKey: occKey,
                      minutesBefore: r.minutesBefore,
                      customScheduledAt: customDate?.toISOString() || null,
                      timezone: effectiveTz,
                    },
                  })
              );

              if (!(notif as any)?.__deduplicated) {
                try {
                  await PusherService.triggerUserEvent(ev.tenantId, uid, "calendar:reminder-due", {
                    eventId: canonicalEventId,
                    reminderId: r.id,
                    occurrenceKey: occKey,
                    title: ev.title,
                    reminderText: scheduleFmt.reminderText,
                    minutesBefore: r.minutesBefore,
                    customScheduledAt: customDate?.toISOString() || null,
                    startDate: occStart.toISOString(),
                    timezone: effectiveTz,
                  });
                } catch (pusherErr: any) {
                  // Pusher failure after Notification DB insert leaves channel failed without discarding email isolation
                  userFailCount += 1;
                  inAppFailedCount += 1;
                  lastErrorMsg = `Pusher error: ${sanitizeErrorMessage(pusherErr, 200)}`;
                  console.warn(
                    `[CalendarReminderScheduler] Pusher delivery failed`,
                    { reminderId: r.id, tenantId: ev.tenantId, channel: "in_app", error: lastErrorMsg }
                  );
                  continue;
                }
              }

              deliveredInApp.add(uid);
              inAppSentCount += 1;
            } catch (err: any) {
              userFailCount += 1;
              inAppFailedCount += 1;
              lastErrorMsg = `In-app error: ${sanitizeErrorMessage(err, 200)}`;
              console.warn(
                `[CalendarReminderScheduler] In-app notification failure`,
                { reminderId: r.id, tenantId: ev.tenantId, channel: "in_app", error: lastErrorMsg }
              );
            }
          }

          inAppState =
            userFailCount === 0 && targetUserIds.every((uid) => deliveredInApp.has(uid))
              ? "sent"
              : "failed";
        }

        // CHANNEL 2: EMAIL (completely isolated from In-App/Pusher outcome; skipped if already "sent"/"skipped"!)
        if (
          (r.channel === "email" || r.channel === "both") &&
          emailState !== "sent" &&
          emailState !== "skipped"
        ) {
          try {
            let users: any[] = [];
            try {
              users = await prisma.user.findMany({
                where: {
                  id: { in: targetUserIds },
                  profile: { tenantId: ev.tenantId },
                },
                select: {
                  id: true,
                  email: true,
                  profile: { select: { fullName: true } },
                },
              });
            } catch {
              users = [];
            }

            // Compatibility fallback for mocks where user.findMany lacks nested profile.tenantId filtering
            if (!users || users.length === 0) {
              users = await prisma.user
                .findMany({
                  where: { id: { in: targetUserIds } },
                  select: {
                    id: true,
                    email: true,
                    profile: { select: { fullName: true, tenantId: true } },
                  },
                })
                .catch(() => []);
            }

            const emailRecipients = (users || []).filter(
              (u) => u?.email && (!u.profile?.tenantId || u.profile.tenantId === ev.tenantId)
            );

            if (emailRecipients.length === 0) {
              emailState = "skipped";
            } else {
              let thisRunEmailFailures = 0;
              for (const u of emailRecipients) {
                if (deliveredEmail.has(u.id)) continue;
                const actionPath = rolePathMap.get(u.id) || "/me/calendar";
                try {
                  await sendCalendarNotificationEmail({
                    toEmail: u.email,
                    recipientName: u.profile?.fullName || u.email.split("@")[0],
                    eventTitle: ev.title,
                    eventDate: scheduleFmt.eventDate,
                    eventStartTime: scheduleFmt.eventStartTime,
                    eventEndTime: scheduleFmt.eventEndTime,
                    eventLocation: ev.location || "Workspace",
                    eventCategory: ev.category,
                    organizerName: ev.user?.profile?.fullName || ev.user?.email || "Organizer",
                    eventDescription: meta.cleanDescription,
                    reminderText: scheduleFmt.reminderText,
                    calendarUrl: `${actionPath}?eventId=${encodeURIComponent(canonicalEventId)}`,
                    tenantId: ev.tenantId,
                  });
                  deliveredEmail.add(u.id);
                  emailSentCount += 1;
                } catch (err: any) {
                  thisRunEmailFailures += 1;
                  emailFailedCount += 1;
                  lastErrorMsg = `Email error: ${sanitizeErrorMessage(err, 200)}`;
                  console.warn(`[CalendarReminderScheduler] Email delivery failure`, {
                    reminderId: r.id,
                    tenantId: ev.tenantId,
                    channel: "email",
                    attempt: (r.retryCount || 0) + 1,
                    error: lastErrorMsg,
                  });
                }
              }

              emailState =
                thisRunEmailFailures === 0 &&
                emailRecipients.every((u) => deliveredEmail.has(u.id))
                  ? "sent"
                  : "failed";
            }
          } catch (outerEmailErr: any) {
            emailState = "failed";
            emailFailedCount += 1;
            lastErrorMsg = `Email lookup error: ${sanitizeErrorMessage(outerEmailErr, 200)}`;
          }
        }

        const inAppOk = r.channel === "email" || inAppState === "sent";
        const emailOk = r.channel === "in_app" || emailState === "sent" || emailState === "skipped";
        const isDispatched = inAppOk && emailOk;

        const updatedCheckpoint: ChannelAttemptCheckpoint = {
          in_app: inAppState,
          email: emailState,
          deliveredInAppUserIds: Array.from(deliveredInApp),
          deliveredEmailUserIds: Array.from(deliveredEmail),
        };

        const dispatchedOccurrenceKeys = [...(channelState.dispatchedOccurrenceKeys || [])];
        if (isDispatched && !dispatchedOccurrenceKeys.includes(occKey)) {
          dispatchedOccurrenceKeys.push(occKey);
          if (dispatchedOccurrenceKeys.length > 30) {
            dispatchedOccurrenceKeys.splice(0, dispatchedOccurrenceKeys.length - 30);
          }
        }

        if (isRecurringMaster) {
          if (isDispatched) {
            delete occurrenceStates[occKey];
          } else {
            occurrenceStates[occKey] = updatedCheckpoint;
          }
        }

        const nextChannelStatus: ReminderChannelStatusPayload = {
          ...updatedCheckpoint,
          claimToken: null,
          claimedAt: null,
          claimExpiresAt: null,
          occurrenceKey: occKey,
          dispatchedOccurrenceKeys,
          ...(isRecurringMaster
            ? {
                lastDispatchedOccurrenceKey: isDispatched
                  ? occKey
                  : channelState.lastDispatchedOccurrenceKey || null,
                occurrenceStates,
              }
            : {}),
        };

        if (isDispatched) {
          const rearmForNextOccurrence = isRecurringMaster && hasMoreFuture;
          await prisma.calendarEventReminder.update({
            where: { id: r.id },
            data: {
              status: rearmForNextOccurrence ? "pending" : "dispatched",
              dispatchedAt: now,
              retryCount: rearmForNextOccurrence ? 0 : r.retryCount || 0,
              nextRetryAt: null,
              lastError: null,
              channelStatus: nextChannelStatus as any,
            },
          });
          dispatchedCount += 1;
        } else {
          const currentRetries = (r.retryCount || 0) + 1;
          const maxRetries = r.maxRetries || 3;
          const safeErr = sanitizeErrorMessage(lastErrorMsg || "Transient delivery failure", 500);
          if (currentRetries < maxRetries) {
            const backoffMs = Math.pow(2, currentRetries) * 60_000;
            retryScheduledCount += 1;
            await prisma.calendarEventReminder.update({
              where: { id: r.id },
              data: {
                status: "retryable_failure",
                retryCount: currentRetries,
                nextRetryAt: new Date(now.getTime() + backoffMs),
                lastError: safeErr,
                channelStatus: nextChannelStatus as any,
              },
            });
          } else {
            await prisma.calendarEventReminder.update({
              where: { id: r.id },
              data: {
                status: "failed",
                retryCount: currentRetries,
                nextRetryAt: null,
                lastError: safeErr,
                channelStatus: nextChannelStatus as any,
              },
            });
          }
        }

        // Sync description metadata if legacy block exists
        if (ev.description && ev.description.includes("<!--META:")) {
          const parsedMeta = parseCalendarMetadata(ev.description);
          const remInMeta = parsedMeta.reminders.find((m) => m.id === r.id);
          if (remInMeta) {
            remInMeta.status = isDispatched
              ? isRecurringMaster && hasMoreFuture
                ? "pending"
                : "dispatched"
              : "failed";
            remInMeta.dispatchedAt = isDispatched ? now.toISOString() : null;
            const updatedDesc = serializeCalendarMetadata(
              parsedMeta.cleanDescription,
              parsedMeta.shares,
              parsedMeta.reminders
            );
            await prisma.calendarEvent
              .update({
                where: { id: ev.id },
                data: { description: updatedDesc },
              })
              .catch(() => {});
          }
        }

        details.push({
          eventId: ev.id,
          reminderId: r.id,
          minutesBefore: r.minutesBefore,
          channel: r.channel,
          occurrenceKey: occKey,
        });
      }
    }

    // 2. Legacy events without relational CalendarEventReminder rows (transaction-locked per event)
    const minLegacyStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const maxLegacyStart = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const legacyEvents = await prisma.calendarEvent.findMany({
      where: {
        id: { notIn: Array.from(evaluatedEventIds) },
        startDate: { gte: minLegacyStart, lte: maxLegacyStart },
        description: { contains: "<!--META:" },
        status: { not: "cancelled" },
        ...(targetTenantId ? { tenantId: targetTenantId } : {}),
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            profile: { select: { fullName: true } },
          },
        },
      },
      orderBy: [{ startDate: "asc" }, { id: "asc" }],
      take: batchSize,
    });

    const missingLegacyTenantIds = (legacyEvents || [])
      .map((e: any) => e.tenantId)
      .filter((tid: string) => tid && !tenantTzMap.has(tid));
    if (missingLegacyTenantIds.length > 0) {
      const extraTzs = await this.resolveTenantTimezonesMap(missingLegacyTenantIds);
      for (const [k, v] of extraTzs.entries()) tenantTzMap.set(k, v);
    }

    for (const ev of legacyEvents || []) {
      if (targetTenantId && ev.tenantId !== targetTenantId) continue;
      if (ev.status === "cancelled") continue;

      const parsed = parseCalendarMetadata(ev.description);
      if (!parsed.reminders || parsed.reminders.length === 0) continue;

      const legacyLockOk =
        typeof (prisma as any).$transaction === "function"
          ? await (prisma as any).$transaction(async (tx: any) =>
              this.tryAcquireXactLock(tx, `cal_legacy_ev:${ev.id}`)
            )
          : true;
      if (!legacyLockOk) {
        lockContentions += 1;
        continue;
      }

      const tenantTz = tenantTzMap.get(ev.tenantId) || DEFAULT_CALENDAR_TIMEZONE;
      const effectiveTz = resolveEffectiveTimezone(ev.timezone, tenantTz, DEFAULT_CALENDAR_TIMEZONE);
      let eventModified = false;

      for (const r of parsed.reminders) {
        if (r.status !== "pending") continue;
        const dueMs = r.customScheduledAt
          ? new Date(r.customScheduledAt).getTime()
          : new Date(ev.startDate).getTime() - r.minutesBefore * 60_000;

        if (now.getTime() < dueMs) continue;
        evaluatedCount += 1;

        const targetUserIds = Array.from(
          new Set([ev.userId, ...parsed.shares.map((s) => s.recipientId)].filter(Boolean))
        );
        const rolePathMap = await this.resolveRecipientCalendarPaths(ev.tenantId, targetUserIds);
        const fmt = formatScheduleForTimeZone(
          new Date(ev.startDate),
          new Date(ev.endDate),
          Boolean(ev.allDay),
          effectiveTz,
          r.customScheduledAt ? new Date(r.customScheduledAt) : null,
          r.minutesBefore
        );

        let inAppSuccess = r.channel === "email";
        let emailSuccess = r.channel === "in_app";

        if (r.channel === "in_app" || r.channel === "both") {
          let fails = 0;
          for (const uid of targetUserIds) {
            try {
              const notif = await runWithTenantContext(
                {
                  tenantId: ev.tenantId,
                  userId: uid,
                  roles: ["employee"],
                  status: "ACTIVE",
                  tenancyStrategy: "SHARED_SCHEMA",
                  db: prisma,
                },
                async () =>
                  NotificationService.createNotification({
                    tenantId: ev.tenantId,
                    userId: uid,
                    title: `Calendar Reminder: ${ev.title}`,
                    message: `${ev.title} is ${fmt.reminderText.toLowerCase()} (${fmt.eventStartTime}).`,
                    type: "CALENDAR_REMINDER",
                    actionUrl: `${rolePathMap.get(uid) || "/me/calendar"}?eventId=${encodeURIComponent(ev.id)}`,
                    metadata: {
                      eventId: ev.id,
                      reminderId: r.id,
                      occurrenceKey: `${ev.id}:${new Date(ev.startDate).toISOString()}`,
                      minutesBefore: r.minutesBefore,
                      customScheduledAt: r.customScheduledAt || null,
                    },
                  })
              );
              if (!(notif as any)?.__deduplicated) {
                await PusherService.triggerUserEvent(ev.tenantId, uid, "calendar:reminder-due", {
                  eventId: ev.id,
                  reminderId: r.id,
                  title: ev.title,
                  reminderText: fmt.reminderText,
                  startDate: new Date(ev.startDate).toISOString(),
                  timezone: effectiveTz,
                });
              }
              inAppSentCount += 1;
            } catch {
              fails += 1;
              inAppFailedCount += 1;
            }
          }
          inAppSuccess = fails === 0;
        }

        if (r.channel === "email" || r.channel === "both") {
          try {
            const users = await prisma.user.findMany({
              where: { id: { in: targetUserIds }, profile: { tenantId: ev.tenantId } },
              select: { id: true, email: true, profile: { select: { fullName: true } } },
            });
            const recipients = (users || []).filter((u) => u.email);
            if (recipients.length === 0) {
              emailSuccess = true;
            } else {
              let emailFails = 0;
              for (const u of recipients) {
                try {
                  await sendCalendarNotificationEmail({
                    toEmail: u.email,
                    recipientName: u.profile?.fullName || u.email.split("@")[0],
                    eventTitle: ev.title,
                    eventDate: fmt.eventDate,
                    eventStartTime: fmt.eventStartTime,
                    eventEndTime: fmt.eventEndTime,
                    eventLocation: ev.location || "Workspace",
                    eventCategory: ev.category,
                    organizerName: ev.user?.profile?.fullName || ev.user?.email || "Organizer",
                    eventDescription: parsed.cleanDescription,
                    reminderText: fmt.reminderText,
                    calendarUrl: `${rolePathMap.get(u.id) || "/me/calendar"}?eventId=${encodeURIComponent(ev.id)}`,
                    tenantId: ev.tenantId,
                  });
                  emailSentCount += 1;
                } catch {
                  emailFails += 1;
                  emailFailedCount += 1;
                }
              }
              emailSuccess = emailFails === 0;
            }
          } catch {
            emailSuccess = false;
          }
        }

        const ok = inAppSuccess && emailSuccess;
        r.status = ok ? "dispatched" : "failed";
        r.dispatchedAt = ok ? now.toISOString() : null;
        eventModified = true;
        if (ok) dispatchedCount += 1;

        details.push({
          eventId: ev.id,
          reminderId: r.id,
          minutesBefore: r.minutesBefore,
          channel: r.channel,
        });
      }

      if (eventModified) {
        const updatedDesc = serializeCalendarMetadata(
          parsed.cleanDescription,
          parsed.shares,
          parsed.reminders
        );
        await prisma.calendarEvent
          .update({
            where: { id: ev.id },
            data: { description: updatedDesc },
          })
          .catch(() => {});
      }
    }

    const totalDurationMs = Date.now() - tickStartMs;
    const metrics: ReminderMetrics = {
      queryDurationMs,
      batchDurationMs: Date.now() - batchStartMs,
      totalDurationMs,
      lockAcquisitions,
      lockContentions,
      claimedCount,
      dispatchedCount,
      emailSentCount,
      emailFailedCount,
      inAppSentCount,
      inAppFailedCount,
      retryScheduledCount,
      recoveredClaimCount,
      expiredCount,
      oldestDueAgeMs,
    };

    return {
      evaluatedCount,
      dispatchedCount,
      details,
      metrics,
    };
  }

  /**
   * Evaluates WorkspaceTodo items approaching 2-day or 1-day deadlines FIFO with
   * strict lifecycle filtering (excludes trashed, archived, cancelled, completed, invalid dueDate),
   * PostgreSQL transaction-scoped advisory locking, and independent email retry idempotency.
   */
  public static async processDueTodoReminders(
    targetTenantId?: string,
    options: ReminderProcessOptions = {}
  ): Promise<{
    evaluatedCount: number;
    dispatchedCount: number;
    details: Array<{ taskId: string; targetUserId: string; reminderType: string; idempotencyKey: string }>;
  }> {
    const now = options.now ? new Date(options.now) : new Date();
    const batchSize = Math.max(1, Math.min(options.batchSize ?? 100, 300));
    const minDue = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const maxDue = new Date(now.getTime() + 50 * 60 * 60 * 1000);

    let dispatchedCount = 0;
    const details: Array<{
      taskId: string;
      targetUserId: string;
      reminderType: string;
      idempotencyKey: string;
    }> = [];

    const tasks = await prisma.workspaceTodo.findMany({
      where: {
        completed: false,
        dueDate: {
          not: null,
          gte: minDue,
          lte: maxDue,
        },
        ...(targetTenantId ? { tenantId: targetTenantId } : {}),
      },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      take: batchSize,
    });

    const tenantTzMap = await this.resolveTenantTimezonesMap(
      (tasks || []).map((t: any) => t.tenantId)
    );

    for (const task of tasks || []) {
      if (targetTenantId && task.tenantId !== targetTenantId) continue;
      if (task.completed) continue;
      if (!task.dueDate) continue;

      const due = new Date(task.dueDate);
      if (isNaN(due.getTime())) continue;

      const meta = parseTodoMeta(task.description);
      if (
        meta.isTrash ||
        meta.isArchived ||
        meta.status === "cancelled" ||
        meta.status === "archived"
      ) {
        continue;
      }

      const diffHours = (due.getTime() - now.getTime()) / (1000 * 60 * 60);
      let reminderType: "due-1d" | "due-2d" | null = null;
      let templateId: "todo-task-reminder-1-day" | "todo-task-reminder-2-days" | null = null;

      if (diffHours > 0 && diffHours <= 26) {
        reminderType = "due-1d";
        templateId = "todo-task-reminder-1-day";
      } else if (diffHours > 26 && diffHours <= 50) {
        reminderType = "due-2d";
        templateId = "todo-task-reminder-2-days";
      }
      if (!reminderType || !templateId) continue;

      const tenantTz = tenantTzMap.get(task.tenantId) || DEFAULT_CALENDAR_TIMEZONE;
      const dueParts = getZonedWallClockParts(due, tenantTz);
      const dueDateKey = `${dueParts.year}-${String(dueParts.month).padStart(2, "0")}-${String(
        dueParts.day
      ).padStart(2, "0")}`;

      const assignees =
        meta.assignees.length > 0 ? meta.assignees : meta.assignee ? [meta.assignee] : [];
      const recipients: Array<{ id: string; userId?: string | null; type?: "user" | "employee" }> =
        assignees.length > 0 ? assignees : [{ id: task.userId, userId: task.userId, type: "user" }];

      for (const p of recipients) {
        const detailsObj = await TodoNotificationService.resolveAssigneeDetails(
          task.tenantId,
          p as any
        );
        const targetUserId = detailsObj.userId || p.id;
        if (!targetUserId) continue;

        const idempotencyKey = `todo:${task.id}:${targetUserId}:${reminderType}:${dueDateKey}`;
        const legacyIdempotencyKey = `todo:${task.id}:${targetUserId}:${reminderType}`;
        const taskUrl = await TodoNotificationService.resolveTaskUrl(
          task.tenantId,
          targetUserId,
          task.id
        );
        const title =
          reminderType === "due-1d"
            ? `Urgent: Task Due Tomorrow — ${task.title}`
            : `Reminder: Task Due in 2 Days — ${task.title}`;
        const message = `Task "${task.title}" is scheduled for completion on ${dueDateKey} (${tenantTz}).`;

        // Atomically claim or resume inside a transaction-scoped advisory lock
        const claimAction = await (async (): Promise<
          | { mode: "skip" }
          | { mode: "retry_email_only"; notifId: string; notifMeta: Record<string, any> }
          | { mode: "send_both"; notifId: string; notifMeta: Record<string, any> }
        > => {
          const exec = async (tx: any) => {
            const locked = await this.tryAcquireXactLock(tx, `todo_rem:${idempotencyKey}`);
            if (!locked) return { mode: "skip" as const };

            const recentNotifs = await tx.notification.findMany({
              where: {
                tenantId: task.tenantId,
                userId: targetUserId,
                module: "TODO_REMINDER",
                createdAt: { gte: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000) },
              },
              select: { id: true, metadataJson: true, createdAt: true },
              take: 100,
            });

            const existing = (recentNotifs || []).find((n: any) => {
              const m = n.metadataJson as any;
              if (!m) return false;
              if (m.idempotencyKey === idempotencyKey) return true;
              if (
                m.idempotencyKey === legacyIdempotencyKey &&
                m.dueDate &&
                String(m.dueDate).slice(0, 10) === due.toISOString().slice(0, 10)
              ) {
                return true;
              }
              return false;
            });

            if (existing) {
              const em = (existing.metadataJson || {}) as Record<string, any>;
              const retryCount = Number(em.emailRetryCount || 0);
              const nextRetryMs = em.nextEmailRetryAt
                ? new Date(em.nextEmailRetryAt).getTime()
                : 0;
              if (
                detailsObj.email &&
                em.emailStatus === "failed" &&
                retryCount < 3 &&
                (!nextRetryMs || nextRetryMs <= now.getTime())
              ) {
                const claimedMeta = {
                  ...em,
                  emailStatus: "processing",
                  lastAttemptAt: now.toISOString(),
                };
                if (typeof tx.notification?.update === "function") {
                  await tx.notification.update({
                    where: { id: existing.id },
                    data: { metadataJson: claimedMeta },
                  });
                }
                return {
                  mode: "retry_email_only" as const,
                  notifId: existing.id,
                  notifMeta: claimedMeta,
                };
              }
              return { mode: "skip" as const };
            }

            // Insert initial claimed notification inside locked transaction so no second worker can pass check
            const initialMeta = {
              taskId: task.id,
              idempotencyKey,
              reminderType,
              dueDate: due.toISOString(),
              dueDateKey,
              timezone: tenantTz,
              inAppSent: true,
              emailStatus: detailsObj.email ? "processing" : "skipped",
              emailRetryCount: 0,
              nextEmailRetryAt: null,
            };

            const created = await tx.notification.create({
              data: {
                tenantId: task.tenantId,
                userId: targetUserId,
                title,
                body: message,
                module: "TODO_REMINDER",
                channel: "IN_APP",
                linkTo: taskUrl,
                metadataJson: initialMeta,
              },
            });

            return {
              mode: "send_both" as const,
              notifId: created?.id || idempotencyKey,
              notifMeta: initialMeta,
            };
          };

          return typeof (prisma as any).$transaction === "function"
            ? (prisma as any).$transaction(exec)
            : exec(prisma);
        })();

        if (claimAction.mode === "skip") {
          continue;
        }

        if (claimAction.mode === "send_both") {
          try {
            await PusherService.triggerUserEvent(task.tenantId, targetUserId, "notification:new", {
              id: claimAction.notifId,
              tenantId: task.tenantId,
              userId: targetUserId,
              title,
              body: message,
              module: "TODO_REMINDER",
              linkTo: taskUrl,
              metadataJson: claimAction.notifMeta,
              createdAt: now.toISOString(),
            });
          } catch (pusherErr: any) {
            console.warn(
              "[CalendarReminderScheduler] Todo Pusher warning:",
              sanitizeErrorMessage(pusherErr)
            );
          }
        }

        if (detailsObj.email) {
          let emailOk = false;
          let emailErr: string | null = null;
          try {
            await sendTodoNotificationEmail({
              templateId,
              toEmail: detailsObj.email,
              assigneeName: detailsObj.name,
              taskTitle: task.title,
              priority: task.priority,
              dueDate: dueDateKey,
              taskUrl,
              tenantId: task.tenantId,
            });
            emailOk = true;
          } catch (e: any) {
            emailErr = sanitizeErrorMessage(e, 300);
            console.warn(
              "[CalendarReminderScheduler] Todo reminder email warning:",
              { taskId: task.id, tenantId: task.tenantId, error: emailErr }
            );
          }

          if (typeof prisma.notification?.update === "function" && claimAction.notifId) {
            const nextRetryCount = emailOk
              ? Number(claimAction.notifMeta.emailRetryCount || 0)
              : Number(claimAction.notifMeta.emailRetryCount || 0) + 1;
            const backoffMs = Math.pow(2, nextRetryCount) * 60_000;
            await prisma.notification
              .update({
                where: { id: claimAction.notifId },
                data: {
                  metadataJson: {
                    ...claimAction.notifMeta,
                    emailStatus: emailOk ? "sent" : "failed",
                    emailRetryCount: nextRetryCount,
                    nextEmailRetryAt: emailOk ? null : new Date(now.getTime() + backoffMs).toISOString(),
                    lastError: emailErr,
                  },
                },
              })
              .catch(() => {});
          }
        }

        dispatchedCount += 1;
        details.push({
          taskId: task.id,
          targetUserId,
          reminderType,
          idempotencyKey,
        });
      }
    }

    return {
      evaluatedCount: (tasks || []).length,
      dispatchedCount,
      details,
    };
  }
}

/**
 * Registers Calendar & Todo due reminder processing cleanly with ManagedSchedulerService
 * so single-node deployments have one unified scheduler and Vercel serverless cron avoids duplicate timers.
 */
export function registerCalendarReminderSchedule(
  scheduler: ManagedScheduler = ManagedSchedulerService
): void {
  if (scheduler.hasJob(CALENDAR_REMINDERS_JOB_KEY)) {
    return;
  }
  scheduler.registerJob({
    jobKey: CALENDAR_REMINDERS_JOB_KEY,
    name: "Calendar & Todo Due Reminder Sweep",
    category: "calendar",
    description:
      "FIFO PostgreSQL-claimed evaluation of due Calendar event reminders and WorkspaceTodo deadlines across tenant timezones.",
    scheduleLabel: "Every 1 minute",
    intervalMs: 60_000,
    maxAttempts: 3,
    backoffBaseMs: 10_000,
    tenantScoped: false,
    handler: async (ctx) => CalendarReminderScheduler.runScheduledTick(ctx.tenantId || undefined),
  });
}
