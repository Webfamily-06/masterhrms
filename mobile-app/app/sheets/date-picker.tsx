import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { formatReadableDate } from '@/components/ui/picker-fields';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useSheetStore } from '@/store/sheet-store';
import { Radius } from '@/theme/tokens';
import { impactLight, notifySuccess } from '@/utils/haptics';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function parseIsoParts(iso?: string): { year: number; month: number; day: number } {
  if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso.trim())) {
    const [y, m, d] = iso.trim().split('-').map(Number);
    if (y > 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { year: y, month: m - 1, day: d };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

export default function DatePickerSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const request = useSheetStore((s) => s.datePicker);
  const setDatePicker = useSheetStore((s) => s.setDatePicker);

  const initialParts = useMemo(() => parseIsoParts(request?.value), [request?.value]);
  const todayIso = useMemo(() => {
    const now = new Date();
    return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);
  const [selectedIso, setSelectedIso] = useState(
    toIsoDate(initialParts.year, initialParts.month, initialParts.day)
  );

  const calendarCells = useMemo(() => {
    const firstDow = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ key: string; day: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstDow; i++) {
      cells.push({ key: `blank-pre-${i}`, day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toIsoDate(viewYear, viewMonth, d);
      cells.push({ key: iso, day: d, iso });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ key: `blank-post-${cells.length}`, day: null, iso: null });
    }
    return cells;
  }, [viewMonth, viewYear]);

  const shiftMonth = (delta: number) => {
    void impactLight();
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleJumpToday = () => {
    void impactLight();
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    const iso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
    if (
      (!request?.minDate || iso >= request.minDate) &&
      (!request?.maxDate || iso <= request.maxDate)
    ) {
      setSelectedIso(iso);
    }
  };

  const handleClose = () => {
    setDatePicker(null);
    router.back();
  };

  const handleConfirm = () => {
    void notifySuccess();
    const cb = request?.onSelect;
    setDatePicker(null);
    cb?.(selectedIso);
    router.back();
  };

  return (
    <BottomSheetFrame
      title={request?.title || 'Select Date'}
      variant="popup"
      onClose={handleClose}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: 'Confirm Date',
        onPress: handleConfirm,
      }}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Selected Date Preview */}
        <AppCard padding={14} style={styles.previewCard}>
          <View style={styles.previewRow}>
            <View style={[styles.previewIcon, { backgroundColor: theme.bgBrandSoft }]}>
              <AppSymbol name="calendar" size={20} color={theme.brandPrimary} weight="semibold" />
            </View>
            <View style={styles.flex}>
              <AppText variant="caption" color={theme.textSecondary}>
                Selected Date
              </AppText>
              <AppText variant="h3" testID="date-picker-selected-label">
                {formatReadableDate(selectedIso)}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={handleJumpToday}
              style={[styles.todayPill, { backgroundColor: theme.bgBrandSoft }]}
            >
              <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                Today
              </AppText>
            </Pressable>
          </View>
        </AppCard>

        {/* Interactive Month Calendar */}
        <AppCard padding={14} style={styles.calendarCard}>
          <View style={styles.monthHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous Month"
              onPress={() => shiftMonth(-1)}
              style={[styles.navBtn, { backgroundColor: theme.bgSurfaceAlt }]}
            >
              <AppSymbol name="arrow.left" size={16} color={theme.textPrimary} weight="semibold" />
            </Pressable>
            <AppText variant="cardTitle">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next Month"
              onPress={() => shiftMonth(1)}
              style={[styles.navBtn, { backgroundColor: theme.bgSurfaceAlt }]}
            >
              <AppSymbol name="chevron.right" size={16} color={theme.textPrimary} weight="semibold" />
            </Pressable>
          </View>

          <View style={styles.weekdayRow}>
            {WEEKDAYS.map((day) => (
              <View key={day} style={styles.cell}>
                <AppText variant="micro" color={theme.textMuted}>
                  {day}
                </AppText>
              </View>
            ))}
          </View>

          <View style={styles.grid}>
            {calendarCells.map((cell) => {
              if (!cell.day || !cell.iso) {
                return <View key={cell.key} style={styles.cell} />;
              }
              const isSelected = cell.iso === selectedIso;
              const isToday = cell.iso === todayIso;
              const isDisabled =
                Boolean(request?.minDate && cell.iso < request.minDate) ||
                Boolean(request?.maxDate && cell.iso > request.maxDate);

              return (
                <Pressable
                  key={cell.key}
                  testID={`calendar-day-${cell.iso}`}
                  disabled={isDisabled}
                  accessibilityRole="button"
                  accessibilityLabel={formatReadableDate(cell.iso)}
                  accessibilityState={{ selected: isSelected, disabled: isDisabled }}
                  onPress={() => {
                    void impactLight();
                    setSelectedIso(cell.iso!);
                  }}
                  style={[
                    styles.cell,
                    styles.dayBtn,
                    isSelected
                      ? { backgroundColor: theme.brandPrimary }
                      : isToday
                        ? { backgroundColor: theme.bgBrandSoft }
                        : undefined,
                    isDisabled ? styles.disabledCell : undefined,
                  ]}
                >
                  <AppText
                    variant={isSelected ? 'bodySemiBold' : 'body'}
                    color={
                      isSelected
                        ? theme.textOnBrand
                        : isToday
                          ? theme.brandPrimary
                          : theme.textPrimary
                    }
                    tabular
                  >
                    {cell.day}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </AppCard>

        <View style={styles.actionRow}>
          <AppButton label="Cancel" variant="outline" onPress={handleClose} style={styles.flex} />
          <AppButton
            testID="date-picker-confirm-btn"
            label="Confirm Date"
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
  previewCard: { borderRadius: Radius.lg, borderCurve: 'continuous' },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  previewIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  calendarCard: { gap: 12 },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: '14.2857%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBtn: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  disabledCell: {
    opacity: 0.3,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
