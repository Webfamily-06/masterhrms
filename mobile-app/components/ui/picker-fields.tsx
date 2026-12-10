import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Href, useRouter } from 'expo-router';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useSheetStore } from '@/store/sheet-store';
import { Radius } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatReadableDate(iso: string | undefined | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso.trim())) return '';
  const [y, m, d] = iso.trim().split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return iso;
  return `${DAYS_SHORT[dt.getDay()]}, ${MONTHS_SHORT[dt.getMonth()]} ${d}, ${y}`;
}

export function formatReadableTime(hhmm: string | undefined | null): string {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return '';
  const [rawH, rawM] = hhmm.trim().split(':').map(Number);
  if (rawH < 0 || rawH > 23 || rawM < 0 || rawM > 59) return hhmm;
  const period = rawH >= 12 ? 'PM' : 'AM';
  const h12 = rawH % 12 === 0 ? 12 : rawH % 12;
  return `${String(h12).padStart(2, '0')}:${String(rawM).padStart(2, '0')} ${period}`;
}

interface DatePickerFieldProps {
  label?: string;
  value: string;
  onChange: (isoDate: string) => void;
  minDate?: string;
  maxDate?: string;
  placeholder?: string;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function DatePickerField({
  label,
  value,
  onChange,
  minDate,
  maxDate,
  placeholder = 'Select date',
  disabled = false,
  testID,
  style,
}: DatePickerFieldProps) {
  const theme = useAppTheme();
  const router = useRouter();
  const setDatePicker = useSheetStore((s) => s.setDatePicker);

  const display = formatReadableDate(value);

  const handleOpen = () => {
    if (disabled) return;
    void impactLight();
    setDatePicker({
      title: label || 'Select Date',
      value,
      minDate,
      maxDate,
      onSelect: onChange,
    });
    router.push('/sheets/date-picker' as Href);
  };

  return (
    <View style={[styles.wrap, style]}>
      {label ? (
        <AppText variant="captionSemiBold" color={theme.textPrimary}>
          {label}
        </AppText>
      ) : null}
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${display || placeholder}` : display || placeholder}
        disabled={disabled}
        onPress={handleOpen}
        style={({ pressed }) => [
          styles.field,
          {
            backgroundColor: theme.bgCanvas,
            borderColor: theme.border,
            opacity: disabled ? 0.55 : pressed ? 0.8 : 1,
          },
        ]}
      >
        <View style={[styles.iconPill, { backgroundColor: theme.bgBrandSoft }]}>
          <AppSymbol name="calendar" size={16} color={theme.brandPrimary} weight="semibold" />
        </View>
        <View style={styles.flex}>
          <AppText
            variant="body"
            color={display ? theme.textPrimary : theme.textMuted}
            numberOfLines={1}
          >
            {display || placeholder}
          </AppText>
        </View>
        <AppSymbol name="chevron.right" size={14} color={theme.textMuted} weight="semibold" />
      </Pressable>
    </View>
  );
}

interface TimePickerFieldProps {
  label?: string;
  value: string;
  onChange: (hhmm: string) => void;
  placeholder?: string;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function TimePickerField({
  label,
  value,
  onChange,
  placeholder = 'Select time',
  disabled = false,
  testID,
  style,
}: TimePickerFieldProps) {
  const theme = useAppTheme();
  const router = useRouter();
  const setTimePicker = useSheetStore((s) => s.setTimePicker);

  const display = formatReadableTime(value);

  const handleOpen = () => {
    if (disabled) return;
    void impactLight();
    setTimePicker({
      title: label || 'Select Time',
      value,
      onSelect: onChange,
    });
    router.push('/sheets/time-picker' as Href);
  };

  return (
    <View style={[styles.wrap, style]}>
      {label ? (
        <AppText variant="captionSemiBold" color={theme.textPrimary}>
          {label}
        </AppText>
      ) : null}
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${display || placeholder}` : display || placeholder}
        disabled={disabled}
        onPress={handleOpen}
        style={({ pressed }) => [
          styles.field,
          {
            backgroundColor: theme.bgCanvas,
            borderColor: theme.border,
            opacity: disabled ? 0.55 : pressed ? 0.8 : 1,
          },
        ]}
      >
        <View style={[styles.iconPill, { backgroundColor: theme.bgInfoSoft }]}>
          <AppSymbol name="clock" size={16} color={theme.accentInfo} weight="semibold" />
        </View>
        <View style={styles.flex}>
          <AppText
            variant="body"
            color={display ? theme.textPrimary : theme.textMuted}
            tabular
            numberOfLines={1}
          >
            {display || placeholder}
          </AppText>
        </View>
        <AppSymbol name="chevron.right" size={14} color={theme.textMuted} weight="semibold" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  flex: {
    flex: 1,
  },
  field: {
    minHeight: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconPill: {
    width: 30,
    height: 30,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
