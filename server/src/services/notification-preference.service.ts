import { z } from "zod";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";

const db = rawPrisma || proxiedPrisma;

const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const channelsPatchSchema = z
  .object({
    inApp: z.boolean().optional(),
    push: z.boolean().optional(),
    email: z.boolean().optional(),
    sms: z.boolean().optional(),
    whatsapp: z.boolean().optional(),
  })
  .strict();

const quietHoursPatchSchema = z
  .object({
    enabled: z.boolean().optional(),
    start: z.string().regex(HH_MM_REGEX, "quietHours.start must be HH:MM (24-hour)").optional(),
    end: z.string().regex(HH_MM_REGEX, "quietHours.end must be HH:MM (24-hour)").optional(),
    timezone: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

export const notificationPreferencesPatchSchema = z
  .object({
    channels: channelsPatchSchema.optional(),
    quietHours: quietHoursPatchSchema.optional(),
    categories: z.record(z.string().trim().min(1).max(64), z.boolean()).optional(),
    dailyEmailSummary: z.boolean().optional(),
    emailDailySummary: z.boolean().optional(),
    autopilotDailyDigest: z.boolean().optional(),
    payrollCutoffReminder: z.boolean().optional(),
    payrollApprovalNeeded: z.boolean().optional(),
    disbursementSettled: z.boolean().optional(),
    disbursementFailureAlert: z.boolean().optional(),
    statutoryDueReminder: z.boolean().optional(),
    payslipBounceAlert: z.boolean().optional(),
    quietHoursEnabled: z.boolean().optional(),
    quietHoursStart: z.string().regex(HH_MM_REGEX, "quietHoursStart must be HH:MM (24-hour)").optional(),
    quietHoursEnd: z.string().regex(HH_MM_REGEX, "quietHoursEnd must be HH:MM (24-hour)").optional(),
    timezone: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

export type NotificationPreferencesPatch = z.infer<typeof notificationPreferencesPatchSchema>;

export interface UnifiedNotificationPreferences {
  channels: {
    inApp: boolean;
    push: boolean;
    email: boolean;
    sms: boolean;
    whatsapp: boolean;
  };
  quietHours: {
    enabled: boolean;
    start: string;
    end: string;
    timezone: string;
  };
  categories: Record<string, boolean>;
  dailyEmailSummary: boolean;
  emailDailySummary: boolean;
  autopilotDailyDigest: boolean;
  payrollCutoffReminder: boolean;
  payrollApprovalNeeded: boolean;
  disbursementSettled: boolean;
  disbursementFailureAlert: boolean;
  statutoryDueReminder: boolean;
  payslipBounceAlert: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  updatedAt?: string;
}

export type NotificationDeliveryChannel =
  | "in_app"
  | "in_app_popup"
  | "inApp"
  | "push"
  | "mobile_push"
  | "web_push"
  | "email"
  | "sms"
  | "whatsapp";

export interface ShouldDeliverParams {
  tenantId: string;
  userId: string;
  channel: NotificationDeliveryChannel | string;
  category?: string | null;
  priority?: string | null;
  isMandatory?: boolean;
  now?: Date;
}

export interface ShouldDeliverDecision {
  allowed: boolean;
  reason?: string;
}

const USER_SETTING_KEYS = [
  "user.notifications_email",
  "user.notifications_inapp",
  "user.notifications_push",
  "user.quiet_hours_enabled",
  "user.quiet_hours_start",
  "user.quiet_hours_end",
] as const;

function parseHhMmToMinutes(hhmm: string): number | null {
  const m = HH_MM_REGEX.exec(String(hhmm || "").trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function isValidTimeZone(tz?: string | null): tz is string {
  if (!tz || typeof tz !== "string" || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

function getMinutesInTimeZone(date: Date, timeZone: string): number {
  const effectiveTz = isValidTimeZone(timeZone) ? timeZone.trim() : "UTC";
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: effectiveTz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const hourRaw = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
    const minRaw = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
    const hour = hourRaw === 24 ? 0 : hourRaw;
    return hour * 60 + minRaw;
  } catch {
    return date.getUTCHours() * 60 + date.getUTCMinutes();
  }
}

export function isWithinQuietHours(
  quietHours: { enabled: boolean; start: string; end: string; timezone?: string },
  now: Date = new Date()
): boolean {
  if (!quietHours.enabled) return false;
  const startMins = parseHhMmToMinutes(quietHours.start);
  const endMins = parseHhMmToMinutes(quietHours.end);
  if (startMins === null || endMins === null || startMins === endMins) return false;

  const currentMins = getMinutesInTimeZone(now, quietHours.timezone || "UTC");
  if (startMins < endMins) {
    // Daytime window (e.g. 13:00 -> 15:00)
    return currentMins >= startMins && currentMins < endMins;
  }
  // Overnight window (e.g. 22:00 -> 07:00)
  return currentMins >= startMins || currentMins < endMins;
}

function isMandatoryOrCritical(params: {
  isMandatory?: boolean;
  priority?: string | null;
  category?: string | null;
}): boolean {
  if (params.isMandatory) return true;
  const prio = String(params.priority || "").toLowerCase().trim();
  if (prio === "critical") return true;
  const cat = String(params.category || "").toLowerCase().trim();
  return (
    cat === "security" ||
    cat === "security_alerts" ||
    cat === "sos" ||
    cat === "emergency"
  );
}

export function buildDefaultPreferences(timezone = "Asia/Kolkata"): UnifiedNotificationPreferences {
  return {
    channels: {
      inApp: true,
      push: true,
      email: true,
      sms: false,
      whatsapp: false,
    },
    quietHours: {
      enabled: false,
      start: "21:00",
      end: "08:00",
      timezone: isValidTimeZone(timezone) ? timezone : "UTC",
    },
    categories: {},
    dailyEmailSummary: true,
    emailDailySummary: true,
    autopilotDailyDigest: true,
    payrollCutoffReminder: true,
    payrollApprovalNeeded: true,
    disbursementSettled: true,
    disbursementFailureAlert: true,
    statutoryDueReminder: true,
    payslipBounceAlert: true,
    quietHoursEnabled: false,
    quietHoursStart: "21:00",
    quietHoursEnd: "08:00",
  };
}

export class NotificationPreferenceService {
  /**
   * Unified read merging BOTH:
   *  - `TENANT` scope `notif_prefs:${userId}` (Paydesk / Notification Center preferences)
   *  - `USER` scope `user.notifications_*` / `user.quiet_hours_*` (settings-registry.ts)
   */
  public static async getPreferences(
    tenantId: string,
    userId: string
  ): Promise<UnifiedNotificationPreferences> {
    const defaults = buildDefaultPreferences();
    if (!tenantId || !userId) return defaults;

    const key = `notif_prefs:${userId}`;
    let savedTenantRow: any = null;
    let userSettingRows: any[] = [];

    try {
      const [tenantRow, uRows] = await Promise.all([
        db.setting?.findFirst
          ? db.setting.findFirst({
              where: { scope: "TENANT", scopeId: tenantId, key },
            })
          : null,
        db.setting?.findMany
          ? db.setting.findMany({
              where: {
                scope: "USER",
                scopeId: userId,
                key: { in: [...USER_SETTING_KEYS] },
              },
            })
          : [],
      ]);
      savedTenantRow = tenantRow;
      userSettingRows = Array.isArray(uRows) ? uRows : [];
    } catch {
      return defaults;
    }

    const savedObj =
      savedTenantRow?.valueJson && typeof savedTenantRow.valueJson === "object"
        ? (savedTenantRow.valueJson as Record<string, any>)
        : {};
    const tenantUpdatedAtMs = savedTenantRow?.updatedAt
      ? new Date(savedTenantRow.updatedAt).getTime()
      : 0;

    const userMap = new Map<string, { value: any; updatedAtMs: number }>();
    for (const row of userSettingRows) {
      if (!row?.key) continue;
      userMap.set(String(row.key), {
        value: row.valueJson,
        updatedAtMs: row.updatedAt ? new Date(row.updatedAt).getTime() : 0,
      });
    }

    const pickWithUserSync = <T>(
      userKey: string,
      tenantVal: T | undefined,
      fallback: T
    ): T => {
      const uEntry = userMap.get(userKey);
      if (uEntry !== undefined && uEntry.value !== undefined && uEntry.value !== null) {
        if (tenantVal === undefined || uEntry.updatedAtMs > tenantUpdatedAtMs) {
          return uEntry.value as T;
        }
      }
      return tenantVal !== undefined ? tenantVal : fallback;
    };

    const savedChannels =
      savedObj.channels && typeof savedObj.channels === "object" ? savedObj.channels : {};
    const savedQuiet =
      savedObj.quietHours && typeof savedObj.quietHours === "object" ? savedObj.quietHours : {};

    const channels = {
      inApp: Boolean(
        pickWithUserSync(
          "user.notifications_inapp",
          typeof savedChannels.inApp === "boolean" ? savedChannels.inApp : undefined,
          defaults.channels.inApp
        )
      ),
      push: Boolean(
        pickWithUserSync(
          "user.notifications_push",
          typeof savedChannels.push === "boolean" ? savedChannels.push : undefined,
          defaults.channels.push
        )
      ),
      email: Boolean(
        pickWithUserSync(
          "user.notifications_email",
          typeof savedChannels.email === "boolean" ? savedChannels.email : undefined,
          defaults.channels.email
        )
      ),
      sms: typeof savedChannels.sms === "boolean" ? savedChannels.sms : defaults.channels.sms,
      whatsapp:
        typeof savedChannels.whatsapp === "boolean"
          ? savedChannels.whatsapp
          : defaults.channels.whatsapp,
    };

    const rawQuietEnabled = pickWithUserSync(
      "user.quiet_hours_enabled",
      typeof savedQuiet.enabled === "boolean"
        ? savedQuiet.enabled
        : typeof savedObj.quietHoursEnabled === "boolean"
          ? savedObj.quietHoursEnabled
          : undefined,
      defaults.quietHours.enabled
    );
    const rawQuietStart = String(
      pickWithUserSync(
        "user.quiet_hours_start",
        typeof savedQuiet.start === "string"
          ? savedQuiet.start
          : typeof savedObj.quietHoursStart === "string"
            ? savedObj.quietHoursStart
            : undefined,
        defaults.quietHours.start
      )
    );
    const rawQuietEnd = String(
      pickWithUserSync(
        "user.quiet_hours_end",
        typeof savedQuiet.end === "string"
          ? savedQuiet.end
          : typeof savedObj.quietHoursEnd === "string"
            ? savedObj.quietHoursEnd
            : undefined,
        defaults.quietHours.end
      )
    );
    const rawTz =
      typeof savedQuiet.timezone === "string" && isValidTimeZone(savedQuiet.timezone)
        ? savedQuiet.timezone.trim()
        : typeof savedObj.timezone === "string" && isValidTimeZone(savedObj.timezone)
          ? savedObj.timezone.trim()
          : defaults.quietHours.timezone;

    const quietHours = {
      enabled: Boolean(rawQuietEnabled),
      start: HH_MM_REGEX.test(rawQuietStart) ? rawQuietStart : defaults.quietHours.start,
      end: HH_MM_REGEX.test(rawQuietEnd) ? rawQuietEnd : defaults.quietHours.end,
      timezone: rawTz,
    };

    const categories: Record<string, boolean> = {};
    if (savedObj.categories && typeof savedObj.categories === "object") {
      for (const [k, v] of Object.entries(savedObj.categories)) {
        if (typeof v === "boolean") {
          categories[String(k).toLowerCase().trim()] = v;
        }
      }
    }

    const resolvedDigest =
      typeof savedObj.dailyEmailSummary === "boolean"
        ? savedObj.dailyEmailSummary
        : typeof savedObj.emailDailySummary === "boolean"
          ? savedObj.emailDailySummary
          : typeof savedObj.autopilotDailyDigest === "boolean"
            ? savedObj.autopilotDailyDigest
            : defaults.dailyEmailSummary;

    return {
      channels,
      quietHours,
      categories,
      dailyEmailSummary: resolvedDigest,
      emailDailySummary: resolvedDigest,
      autopilotDailyDigest: resolvedDigest,
      payrollCutoffReminder:
        typeof savedObj.payrollCutoffReminder === "boolean"
          ? savedObj.payrollCutoffReminder
          : defaults.payrollCutoffReminder,
      payrollApprovalNeeded:
        typeof savedObj.payrollApprovalNeeded === "boolean"
          ? savedObj.payrollApprovalNeeded
          : defaults.payrollApprovalNeeded,
      disbursementSettled:
        typeof savedObj.disbursementSettled === "boolean"
          ? savedObj.disbursementSettled
          : defaults.disbursementSettled,
      disbursementFailureAlert:
        typeof savedObj.disbursementFailureAlert === "boolean"
          ? savedObj.disbursementFailureAlert
          : defaults.disbursementFailureAlert,
      statutoryDueReminder:
        typeof savedObj.statutoryDueReminder === "boolean"
          ? savedObj.statutoryDueReminder
          : defaults.statutoryDueReminder,
      payslipBounceAlert:
        typeof savedObj.payslipBounceAlert === "boolean"
          ? savedObj.payslipBounceAlert
          : defaults.payslipBounceAlert,
      quietHoursEnabled: quietHours.enabled,
      quietHoursStart: quietHours.start,
      quietHoursEnd: quietHours.end,
      ...(typeof savedObj.updatedAt === "string" ? { updatedAt: savedObj.updatedAt } : {}),
    };
  }

  /**
   * Strict Zod-validated update (zero mass-assignment!) writing symmetrically to BOTH
   * `TENANT` `notif_prefs:${userId}` and `USER` `user.notifications_*` / `user.quiet_hours_*`.
   */
  public static async updatePreferences(
    tenantId: string,
    userId: string,
    rawBody: unknown
  ): Promise<UnifiedNotificationPreferences> {
    const parsed = notificationPreferencesPatchSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const msg = issue
        ? `Invalid notification preference (${issue.path.join(".") || "payload"}): ${issue.message}`
        : "Invalid notification preferences payload";
      throw Object.assign(new Error(msg), { status: 400, code: "INVALID_NOTIFICATION_PREFERENCES" });
    }

    const body = parsed.data;
    if (body.quietHours?.timezone && !isValidTimeZone(body.quietHours.timezone)) {
      throw Object.assign(new Error("Invalid quietHours.timezone IANA identifier"), {
        status: 400,
        code: "INVALID_NOTIFICATION_PREFERENCES",
      });
    }
    if (body.timezone && !isValidTimeZone(body.timezone)) {
      throw Object.assign(new Error("Invalid timezone IANA identifier"), {
        status: 400,
        code: "INVALID_NOTIFICATION_PREFERENCES",
      });
    }

    const current = await this.getPreferences(tenantId, userId);

    const hasDigestPatch =
      typeof body.dailyEmailSummary === "boolean" ||
      typeof body.emailDailySummary === "boolean" ||
      typeof body.autopilotDailyDigest === "boolean";
    const resolvedDigest =
      typeof body.dailyEmailSummary === "boolean"
        ? body.dailyEmailSummary
        : typeof body.emailDailySummary === "boolean"
          ? body.emailDailySummary
          : typeof body.autopilotDailyDigest === "boolean"
            ? body.autopilotDailyDigest
            : current.dailyEmailSummary;

    const nextChannels = {
      inApp: body.channels?.inApp ?? current.channels.inApp,
      push: body.channels?.push ?? current.channels.push,
      email: body.channels?.email ?? current.channels.email,
      sms: body.channels?.sms ?? current.channels.sms,
      whatsapp: body.channels?.whatsapp ?? current.channels.whatsapp,
    };

    const nextQuietHours = {
      enabled:
        body.quietHours?.enabled ??
        body.quietHoursEnabled ??
        current.quietHours.enabled,
      start:
        body.quietHours?.start ??
        body.quietHoursStart ??
        current.quietHours.start,
      end:
        body.quietHours?.end ??
        body.quietHoursEnd ??
        current.quietHours.end,
      timezone:
        body.quietHours?.timezone ??
        body.timezone ??
        current.quietHours.timezone,
    };

    const nextCategories: Record<string, boolean> = { ...current.categories };
    if (body.categories) {
      for (const [k, v] of Object.entries(body.categories)) {
        nextCategories[String(k).toLowerCase().trim()] = Boolean(v);
      }
    }

    const nowIso = new Date().toISOString();
    const merged: UnifiedNotificationPreferences = {
      channels: nextChannels,
      quietHours: nextQuietHours,
      categories: nextCategories,
      dailyEmailSummary: hasDigestPatch ? resolvedDigest : current.dailyEmailSummary,
      emailDailySummary: hasDigestPatch ? resolvedDigest : current.emailDailySummary,
      autopilotDailyDigest: hasDigestPatch ? resolvedDigest : current.autopilotDailyDigest,
      payrollCutoffReminder: body.payrollCutoffReminder ?? current.payrollCutoffReminder,
      payrollApprovalNeeded: body.payrollApprovalNeeded ?? current.payrollApprovalNeeded,
      disbursementSettled: body.disbursementSettled ?? current.disbursementSettled,
      disbursementFailureAlert: body.disbursementFailureAlert ?? current.disbursementFailureAlert,
      statutoryDueReminder: body.statutoryDueReminder ?? current.statutoryDueReminder,
      payslipBounceAlert: body.payslipBounceAlert ?? current.payslipBounceAlert,
      quietHoursEnabled: nextQuietHours.enabled,
      quietHoursStart: nextQuietHours.start,
      quietHoursEnd: nextQuietHours.end,
      updatedAt: nowIso,
    };

    const key = `notif_prefs:${userId}`;
    const existing = await db.setting.findFirst({
      where: { scope: "TENANT", scopeId: tenantId, key },
    });
    if (existing) {
      await db.setting.update({
        where: { id: existing.id },
        data: { valueJson: merged as any, updatedBy: userId, version: { increment: 1 } },
      });
    } else {
      await db.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: "user_notifications",
          key,
          valueJson: merged as any,
          valueType: "json",
          updatedBy: userId,
        },
      });
    }

    // Symmetrically mirror to USER-scoped settings-registry keys so both endpoints stay in lockstep
    const mirroredUserSettings: Array<{ key: string; value: any; valueType: string }> = [
      { key: "user.notifications_inapp", value: nextChannels.inApp, valueType: "boolean" },
      { key: "user.notifications_push", value: nextChannels.push, valueType: "boolean" },
      { key: "user.notifications_email", value: nextChannels.email, valueType: "boolean" },
      { key: "user.quiet_hours_enabled", value: nextQuietHours.enabled, valueType: "boolean" },
      { key: "user.quiet_hours_start", value: nextQuietHours.start, valueType: "string" },
      { key: "user.quiet_hours_end", value: nextQuietHours.end, valueType: "string" },
    ];

    await Promise.allSettled(
      mirroredUserSettings.map(async (item) => {
        if (typeof db.setting?.upsert === "function") {
          await db.setting.upsert({
            where: {
              scope_scopeId_key: {
                scope: "USER",
                scopeId: userId,
                key: item.key,
              },
            },
            create: {
              scope: "USER",
              scopeId: userId,
              group: "user",
              key: item.key,
              valueJson: item.value as any,
              valueType: item.valueType,
              updatedBy: userId,
            },
            update: {
              valueJson: item.value as any,
              updatedBy: userId,
              updatedAt: new Date(),
            },
          });
        }
      })
    );

    return merged;
  }

  /**
   * Authoritative delivery gate:
   * - Checks channel toggle (`inApp`, `push`, `email`, `sms`, `whatsapp`)
   * - Checks category opt-out (`categories[category] === false`)
   * - Checks quiet hours in user's configured timezone (for interruptive channels)
   * - Bypasses opt-outs and quiet hours ONLY when `isMandatory || priority === "critical" || category === "security" || category === "sos"`
   */
  public static async shouldDeliver(
    params: ShouldDeliverParams
  ): Promise<ShouldDeliverDecision> {
    if (
      isMandatoryOrCritical({
        isMandatory: params.isMandatory,
        priority: params.priority,
        category: params.category,
      })
    ) {
      return { allowed: true };
    }

    const prefs = await this.getPreferences(params.tenantId, params.userId);
    const ch = String(params.channel || "").toLowerCase().trim();

    if (ch === "in_app" || ch === "in_app_popup" || ch === "inapp") {
      if (!prefs.channels.inApp) {
        return { allowed: false, reason: "channel_in_app_disabled" };
      }
    } else if (ch === "push" || ch === "mobile_push" || ch === "web_push") {
      if (!prefs.channels.push) {
        return { allowed: false, reason: "channel_push_disabled" };
      }
    } else if (ch === "email") {
      if (!prefs.channels.email) {
        return { allowed: false, reason: "channel_email_disabled" };
      }
    } else if (ch === "sms") {
      if (!prefs.channels.sms) {
        return { allowed: false, reason: "channel_sms_disabled" };
      }
    } else if (ch === "whatsapp") {
      if (!prefs.channels.whatsapp) {
        return { allowed: false, reason: "channel_whatsapp_disabled" };
      }
    }

    const normCat = String(params.category || "").toLowerCase().trim();
    if (normCat && prefs.categories[normCat] === false) {
      return { allowed: false, reason: `category_${normCat}_opted_out` };
    }

    // Quiet hours suppress interruptive delivery channels (push, popup, email, sms, whatsapp)
    const isInterruptive =
      ch === "push" ||
      ch === "mobile_push" ||
      ch === "web_push" ||
      ch === "in_app_popup" ||
      ch === "email" ||
      ch === "sms" ||
      ch === "whatsapp";

    if (isInterruptive && isWithinQuietHours(prefs.quietHours, params.now || new Date())) {
      return { allowed: false, reason: "quiet_hours_active" };
    }

    return { allowed: true };
  }
}
