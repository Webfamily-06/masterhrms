import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useSheetStore } from '@/store/sheet-store';
import { Radius } from '@/theme/tokens';
import { impactLight, notifySuccess } from '@/utils/haptics';

const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
const MINUTES_STEP = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const;

const QUICK_PRESETS = [
  { label: '09:00 AM', h12: 9, min: 0, period: 'AM' as const },
  { label: '09:30 AM', h12: 9, min: 30, period: 'AM' as const },
  { label: '10:00 AM', h12: 10, min: 0, period: 'AM' as const },
  { label: '02:00 PM', h12: 2, min: 0, period: 'PM' as const },
  { label: '06:00 PM', h12: 6, min: 0, period: 'PM' as const },
  { label: '06:30 PM', h12: 6, min: 30, period: 'PM' as const },
];

function parseTime24(hhmm?: string): { hour12: number; minute: number; period: 'AM' | 'PM' } {
  if (hhmm && /^\d{1,2}:\d{2}$/.test(hhmm.trim())) {
    const [h, m] = hhmm.trim().split(':').map(Number);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      const period: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
      const hour12 = h % 12 === 0 ? 12 : h % 12;
      return { hour12, minute: m, period };
    }
  }
  return { hour12: 9, minute: 30, period: 'AM' };
}

function to24HourString(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  let h24 = hour12 % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export default function TimePickerSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const request = useSheetStore((s) => s.timePicker);
  const setTimePicker = useSheetStore((s) => s.setTimePicker);

  const initial = useMemo(() => parseTime24(request?.value), [request?.value]);
  const [hour12, setHour12] = useState(initial.hour12);
  const [minute, setMinute] = useState(initial.minute);
  const [period, setPeriod] = useState<'AM' | 'PM'>(initial.period);

  const hhmm24 = to24HourString(hour12, minute, period);
  const display12 = `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;

  const handleClose = () => {
    setTimePicker(null);
    router.back();
  };

  const handleConfirm = () => {
    void notifySuccess();
    const cb = request?.onSelect;
    setTimePicker(null);
    cb?.(hhmm24);
    router.back();
  };

  return (
    <BottomSheetFrame
      title={request?.title || 'Select Time'}
      variant="popup"
      onClose={handleClose}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: 'Set Time',
        onPress: handleConfirm,
      }}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Digital Preview + AM/PM Switch */}
        <AppCard padding={16} style={styles.previewCard}>
          <View style={styles.previewRow}>
            <View>
              <AppText variant="caption" color={theme.textSecondary}>
                Selected Time
              </AppText>
              <AppText variant="display" color={theme.brandPrimary} tabular testID="time-picker-display">
                {display12}
              </AppText>
            </View>
            <AppBadge label={period === 'AM' ? 'Morning (AM)' : 'Afternoon / Eve (PM)'} tone="info" />
          </View>

          <SegmentedControl
            value={period}
            onChange={(next) => {
              void impactLight();
              setPeriod(next);
            }}
            options={[
              { key: 'AM', label: 'AM (Morning)' },
              { key: 'PM', label: 'PM (Afternoon / Eve)' },
            ]}
          />
        </AppCard>

        {/* Quick Presets */}
        <View style={styles.section}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            QUICK PRESETS
          </AppText>
          <View style={styles.presetWrap}>
            {QUICK_PRESETS.map((p) => {
              const active = hour12 === p.h12 && minute === p.min && period === p.period;
              return (
                <Pressable
                  key={p.label}
                  onPress={() => {
                    void impactLight();
                    setHour12(p.h12);
                    setMinute(p.min);
                    setPeriod(p.period);
                  }}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                      borderColor: active ? theme.brandPrimary : theme.border,
                    },
                  ]}
                >
                  <AppText
                    variant="captionSemiBold"
                    color={active ? theme.textOnBrand : theme.textPrimary}
                    tabular
                  >
                    {p.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Hour Grid (1–12) */}
        <AppCard padding={14} style={styles.gridCard}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            HOUR
          </AppText>
          <View style={styles.numGrid}>
            {HOURS_12.map((h) => {
              const active = hour12 === h;
              return (
                <Pressable
                  key={h}
                  testID={`time-hour-${h}`}
                  onPress={() => {
                    void impactLight();
                    setHour12(h);
                  }}
                  style={[
                    styles.numCell,
                    {
                      backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                      borderColor: active ? theme.brandPrimary : theme.border,
                    },
                  ]}
                >
                  <AppText
                    variant={active ? 'bodySemiBold' : 'body'}
                    color={active ? theme.textOnBrand : theme.textPrimary}
                    tabular
                  >
                    {String(h).padStart(2, '0')}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </AppCard>

        {/* Minute Grid (00–55) */}
        <AppCard padding={14} style={styles.gridCard}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            MINUTE
          </AppText>
          <View style={styles.numGrid}>
            {MINUTES_STEP.map((m) => {
              const active = minute === m;
              return (
                <Pressable
                  key={m}
                  testID={`time-min-${m}`}
                  onPress={() => {
                    void impactLight();
                    setMinute(m);
                  }}
                  style={[
                    styles.numCell,
                    {
                      backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                      borderColor: active ? theme.accentInfo : theme.border,
                    },
                  ]}
                >
                  <AppText
                    variant={active ? 'bodySemiBold' : 'body'}
                    color={active ? theme.textOnBrand : theme.textPrimary}
                    tabular
                  >
                    {String(m).padStart(2, '0')}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </AppCard>

        <View style={styles.actionRow}>
          <AppButton label="Cancel" variant="outline" onPress={handleClose} style={styles.flex} />
          <AppButton
            testID="time-picker-confirm-btn"
            label="Set Time"
            variant="primary"
            onPress={handleConfirm}
            style={styles.flex}
          />
        </View>
      </ScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32, gap: 14 },
  previewCard: { gap: 14 },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  section: { gap: 8 },
  presetWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  gridCard: { gap: 10 },
  numGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  numCell: {
    width: '15.2%',
    minWidth: 0,
    height: 40,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
