import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { apiRequest } from './api';
import { STORAGE_KEYS } from './storage';

export interface ScheduledTrialReminder {
  notificationId: string | null;
  channel: 'native-local' | 'web-saved';
  planId: string;
  planName: string;
  yearlyPriceLabel: string;
  startedAtIso: string;
  reminderDateIso: string;
  chargeDateIso: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function getTrialMilestones(baseDate = new Date(), trialDays = 3) {
  const safeDays = Math.max(1, Math.round(trialDays));
  const reminderOffsetDays = Math.max(1, safeDays - 1);
  const start = new Date(baseDate);
  const reminderDate = new Date(start.getTime() + reminderOffsetDays * DAY_MS);
  reminderDate.setHours(9, 0, 0, 0);
  // Ensure reminderDate stays strictly in the future on clock edge cases.
  if (reminderDate.getTime() <= start.getTime()) {
    reminderDate.setTime(start.getTime() + reminderOffsetDays * DAY_MS);
  }
  const chargeDate = new Date(start.getTime() + safeDays * DAY_MS);
  return { start, reminderDate, chargeDate, reminderDay: reminderOffsetDays, chargeDay: safeDays };
}

export function formatShortCalendarDate(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export async function getSavedTrialReminder(): Promise<ScheduledTrialReminder | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.TRIAL_REMINDER);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ScheduledTrialReminder;
    return parsed?.reminderDateIso ? parsed : null;
  } catch {
    return null;
  }
}

export async function scheduleTrialDay5Reminder(params: {
  planId: string;
  planName: string;
  yearlyPriceLabel: string;
  trialDays?: number;
}): Promise<ScheduledTrialReminder> {
  const { start, reminderDate, chargeDate } = getTrialMilestones(new Date(), params.trialDays ?? 3);
  let notificationId: string | null = null;
  let channel: ScheduledTrialReminder['channel'] = 'web-saved';

  const prior = await getSavedTrialReminder();

  if (Platform.OS !== 'web') {
    try {
      const Notifications = await import('expo-notifications');

      if (prior?.notificationId) {
        await Notifications.cancelScheduledNotificationAsync(prior.notificationId).catch(() => {});
      }

      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('trial-reminders', {
          name: 'Trial & Billing Reminders',
          importance: Notifications.AndroidImportance.HIGH,
        }).catch(() => {});
      }

      let perms = await Notifications.getPermissionsAsync();
      if (!perms.granted && perms.status !== 'granted') {
        perms = await Notifications.requestPermissionsAsync({
          ios: {
            allowAlert: true,
            allowBadge: true,
            allowSound: true,
          },
        });
      }

      if (perms.granted || perms.status === 'granted') {
        notificationId = await Notifications.scheduleNotificationAsync({
          content: {
            title: `${params.planName} trial ends in 2 days`,
            body: `Your first billing charge of ${params.yearlyPriceLabel} starts on ${formatShortCalendarDate(chargeDate)}. Cancel anytime before then.`,
            data: { type: 'trial_reminder', route: '/paywall' },
            ...(Platform.OS === 'android' ? { channelId: 'trial-reminders' } : {}),
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: reminderDate,
          },
        });
        channel = 'native-local';
      }
    } catch {
      // Non-fatal fallback: keep the reminder record saved locally even if native notification module is unavailable.
      channel = 'web-saved';
    }
  }

  const record: ScheduledTrialReminder = {
    notificationId,
    channel,
    planId: params.planId,
    planName: params.planName,
    yearlyPriceLabel: params.yearlyPriceLabel,
    startedAtIso: start.toISOString(),
    reminderDateIso: reminderDate.toISOString(),
    chargeDateIso: chargeDate.toISOString(),
  };

  await AsyncStorage.setItem(STORAGE_KEYS.TRIAL_REMINDER, JSON.stringify(record)).catch(() => {});
  return record;
}

export interface RestorePurchaseResult {
  found: boolean;
  planName?: string;
  status?: string;
  message: string;
}

export async function restoreWorkspaceSubscription(): Promise<RestorePurchaseResult> {
  try {
    const res = await apiRequest<Record<string, unknown>>('/api/workspace/subscription', {
      timeoutMs: 8000,
    });
    const sub = (res?.subscription ?? res) as Record<string, unknown> | null;
    const status = typeof sub?.status === 'string' ? sub.status : undefined;
    const planName =
      typeof sub?.planName === 'string'
        ? sub.planName
        : typeof (sub?.plan as Record<string, unknown> | undefined)?.name === 'string'
          ? String((sub?.plan as Record<string, unknown>).name)
          : undefined;

    if (status && ['ACTIVE', 'TRIAL', 'TRIALING'].includes(status.toUpperCase())) {
      return {
        found: true,
        planName: planName || 'Growth Enterprise',
        status: status.toUpperCase(),
        message: `Restored active workspace plan (${planName || 'Pro'}, ${status}).`,
      };
    }

    return {
      found: false,
      message: 'No active Pro subscription or trial was found for this account.',
    };
  } catch {
    return {
      found: false,
      message: 'Sign in with your organization account to restore an existing workspace plan.',
    };
  }
}
