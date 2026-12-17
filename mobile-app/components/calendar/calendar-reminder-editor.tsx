import React, { useMemo } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { DatePickerField, TimePickerField } from '@/components/ui/picker-fields';
import { useAppTheme } from '@/hooks/use-app-theme';
import type { CalendarReminderPayload } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import {
  formatReminderDeliveryDisplay,
  formatReminderLabel,
  getDateKeyInTimeZone,
  getTimeHmInTimeZone,
  zonedWallClockToUtcIso,
} from '@/utils/calendar';
import { impactLight } from '@/utils/haptics';

const REMINDER_PRESETS: { value: number; label: string }[] = [
  { value: 0, label: 'At start' },
  { value: 5, label: '5m' },
  { value: 15, label: '15m' },
  { value: 30, label: '30m' },
  { value: 60, label: '1h' },
  { value: 120, label: '2h' },
  { value: 1440, label: '1d' },
];

const CHANNELS: { value: 'both' | 'in_app' | 'email'; label: string }[] = [
  { value: 'both', label: 'Email & App' },
  { value: 'in_app', label: 'In-App' },
  { value: 'email', label: 'Email' },
];

function computeDefaultCustomSchedule(eventStartMs: number | null) {
  const now = new Date().getTime();
  const effectiveStart = eventStartMs ?? now + 3600_000;
  const targetMs = Math.max(now + 5 * 60_000, Math.min(effectiveStart, effectiveStart - 15 * 60_000));
  return {
    customScheduledAt: new Date(targetMs).toISOString(),
    minutesBefore: Math.max(0, Math.round((effectiveStart - targetMs) / 60_000)),
  };
}

function computeMinutesBeforeCustom(eventStartMs: number | null, customMs: number) {
  const effectiveStart = eventStartMs ?? customMs + 15 * 60_000;
  return Math.max(0, Math.round((effectiveStart - customMs) / 60_000));
}

export interface CalendarReminderEditorProps {
  reminders: CalendarReminderPayload[];
  eventDate: string;
  eventStartTime: string;
  eventTimeZone: string;
  errorText?: string;
  onChange: (next: CalendarReminderPayload[]) => void;
}

export function CalendarReminderEditor({
  reminders,
  eventDate,
  eventStartTime,
  eventTimeZone,
  errorText,
  onChange,
}: CalendarReminderEditorProps) {
  const theme = useAppTheme();

  const eventStartMs = useMemo(() => {
    const iso = zonedWallClockToUtcIso(eventDate, eventStartTime || '10:00', eventTimeZone);
    const ms = new Date(iso).getTime();
    return Number.isNaN(ms) ? null : ms;
  }, [eventDate, eventStartTime, eventTimeZone]);

  const handleAddReminder = () => {
    void impactLight();
    const existingCount = reminders.length;
    const defaultMinutes = existingCount === 0 ? 15 : existingCount === 1 ? 60 : 1440;
    onChange([
      ...reminders,
      {
        id: `rem-draft-${existingCount + 1}-${Math.round(Math.random() * 1e6)}`,
        minutesBefore: defaultMinutes,
        channel: 'both',
        customScheduledAt: null,
        customLabel: null,
      },
    ]);
  };

  const handleRemoveReminder = (idx: number) => {
    void impactLight();
    onChange(reminders.filter((_, i) => i !== idx));
  };

  const handleSelectPreset = (idx: number, minutes: number) => {
    void impactLight();
    const next = [...reminders];
    next[idx] = {
      ...next[idx],
      minutesBefore: minutes,
      customScheduledAt: null,
    };
    onChange(next);
  };

  const handleEnableCustomDateTime = (idx: number) => {
    void impactLight();
    const defaults = computeDefaultCustomSchedule(eventStartMs);
    const next = [...reminders];
    next[idx] = {
      ...next[idx],
      customScheduledAt: defaults.customScheduledAt,
      minutesBefore: defaults.minutesBefore,
    };
    onChange(next);
  };

  const handleCustomDateOrTimeChange = (idx: number, nextDate: string, nextTime: string) => {
    const iso = zonedWallClockToUtcIso(nextDate, nextTime || '09:00', eventTimeZone);
    const ms = new Date(iso).getTime();
    if (Number.isNaN(ms)) return;
    const diffMins = computeMinutesBeforeCustom(eventStartMs, ms);
    const next = [...reminders];
    next[idx] = {
      ...next[idx],
      customScheduledAt: iso,
      minutesBefore: diffMins,
    };
    onChange(next);
  };

  const handleChannelChange = (idx: number, channel: 'both' | 'in_app' | 'email') => {
    void impactLight();
    const next = [...reminders];
    next[idx] = {
      ...next[idx],
      channel,
    };
    onChange(next);
  };

  const handleLabelChange = (idx: number, customLabel: string) => {
    const next = [...reminders];
    next[idx] = {
      ...next[idx],
      customLabel: customLabel || null,
    };
    onChange(next);
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <AppSymbol name="bell.badge" size={16} color={theme.brandPrimary} />
          <AppText variant="bodySemiBold">Reminders ({reminders.length})</AppText>
        </View>
        <Pressable
          onPress={handleAddReminder}
          style={[styles.addBtn, { backgroundColor: theme.bgBrandSoft, borderColor: theme.brandPrimary }]}
        >
          <AppSymbol name="plus" size={14} color={theme.brandPrimary} />
          <AppText variant="captionSemiBold" color={theme.brandPrimary}>
            Add Reminder
          </AppText>
        </Pressable>
      </View>

      {errorText ? (
        <View style={[styles.errorBanner, { backgroundColor: theme.bgDangerSoft }]}>
          <AppSymbol name="exclamationmark.triangle" size={14} color={theme.danger} />
          <AppText variant="caption" color={theme.danger} style={{ flex: 1 }}>
            {errorText}
          </AppText>
        </View>
      ) : null}

      {reminders.length === 0 ? (
        <AppText variant="caption" color={theme.textMuted} style={{ fontStyle: 'italic' }}>
          No reminders configured. Tap Add Reminder to notify yourself before start.
        </AppText>
      ) : (
        <View style={styles.listGap}>
          {reminders.map((rem, idx) => {
            const isCustom = Boolean(rem.customScheduledAt);
            const customDateStr = rem.customScheduledAt
              ? getDateKeyInTimeZone(rem.customScheduledAt, eventTimeZone, false)
              : eventDate;
            const customTimeStr = rem.customScheduledAt
              ? getTimeHmInTimeZone(rem.customScheduledAt, eventTimeZone)
              : eventStartTime || '09:45';
            const delivery = formatReminderDeliveryDisplay(rem);
            const toneColor =
              delivery.overallTone === 'success'
                ? theme.success
                : delivery.overallTone === 'warning'
                  ? theme.warning
                  : delivery.overallTone === 'error'
                    ? theme.danger
                    : theme.textMuted;

            return (
              <View
                key={rem.id || `rem-${idx}`}
                style={[
                  styles.card,
                  { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
                ]}
              >
                <View style={styles.cardTopRow}>
                  <AppText variant="captionSemiBold" color={theme.textPrimary} style={{ flex: 1 }}>
                    #{idx + 1} · {formatReminderLabel(rem, eventTimeZone)}
                  </AppText>
                  <View style={styles.statusRow}>
                    {rem.status ? (
                      <View style={[styles.statusPill, { borderColor: toneColor }]}>
                        <AppText variant="micro" color={toneColor}>
                          {delivery.overallLabel}
                        </AppText>
                      </View>
                    ) : null}
                    <Pressable
                      onPress={() => handleRemoveReminder(idx)}
                      accessibilityLabel={`Remove reminder ${idx + 1}`}
                      hitSlop={8}
                    >
                      <AppSymbol name="trash" size={16} color={theme.danger} />
                    </Pressable>
                  </View>
                </View>

                {/* Relative Presets + Custom Mode Chip */}
                <View style={styles.chipsWrap}>
                  {REMINDER_PRESETS.map((preset) => {
                    const active = !isCustom && rem.minutesBefore === preset.value;
                    return (
                      <Pressable
                        key={preset.value}
                        onPress={() => handleSelectPreset(idx, preset.value)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? theme.bgBrandSoft : theme.bgSurface,
                            borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                          },
                        ]}
                      >
                        <AppText
                          variant="micro"
                          color={active ? theme.brandPrimary : theme.textSecondary}
                        >
                          {preset.label}
                        </AppText>
                      </Pressable>
                    );
                  })}

                  <Pressable
                    onPress={() => handleEnableCustomDateTime(idx)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: isCustom ? theme.bgBrandSoft : theme.bgSurface,
                        borderColor: isCustom ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      variant="micro"
                      color={isCustom ? theme.brandPrimary : theme.textSecondary}
                    >
                      Custom Time
                    </AppText>
                  </Pressable>
                </View>

                {isCustom ? (
                  <View style={styles.customBox}>
                    <View style={styles.customDateRow}>
                      <View style={{ flex: 1 }}>
                        <DatePickerField
                          label="Reminder Date"
                          value={customDateStr}
                          maxDate={eventDate}
                          onChange={(nextD) =>
                            handleCustomDateOrTimeChange(idx, nextD, customTimeStr)
                          }
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <TimePickerField
                          label="Reminder Time"
                          value={customTimeStr}
                          onChange={(nextT) =>
                            handleCustomDateOrTimeChange(idx, customDateStr, nextT)
                          }
                        />
                      </View>
                    </View>

                    <TextInput
                      value={rem.customLabel || ''}
                      onChangeText={(txt) => handleLabelChange(idx, txt)}
                      placeholder="Optional note / custom reminder label"
                      placeholderTextColor={theme.textMuted}
                      style={[
                        styles.labelInput,
                        {
                          color: theme.textPrimary,
                          backgroundColor: theme.bgSurface,
                          borderColor: theme.border,
                        },
                      ]}
                    />
                  </View>
                ) : null}

                {/* Delivery Channel Selector */}
                <View style={styles.channelRow}>
                  {CHANNELS.map((ch) => {
                    const active = (rem.channel || 'both') === ch.value;
                    return (
                      <Pressable
                        key={ch.value}
                        onPress={() => handleChannelChange(idx, ch.value)}
                        style={[
                          styles.channelChip,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                            borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                          },
                        ]}
                      >
                        <AppText
                          variant="micro"
                          color={active ? theme.textOnBrand : theme.textSecondary}
                        >
                          {ch.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                {rem.lastError ? (
                  <AppText variant="micro" color={theme.danger}>
                    Last delivery error: {rem.lastError}
                  </AppText>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: Radius.md,
  },
  listGap: {
    gap: 10,
  },
  card: {
    padding: 10,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  customBox: {
    gap: 8,
  },
  customDateRow: {
    flexDirection: 'row',
    gap: 8,
  },
  labelInput: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  channelRow: {
    flexDirection: 'row',
    gap: 6,
  },
  channelChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
});
