import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

interface DateTileBadgeProps {
  /** ISO date string (YYYY-MM-DD or full ISO timestamp) */
  date?: string | null;
  /** Optional explicit top/bottom override */
  dayLabel?: string;
  subLabel?: string;
  size?: number;
}

/**
 * Signature Obsidian Noir rounded date tile from the HR Reference UI:
 * Displays bold day number + uppercase weekday/month in crisp contrasting text.
 */
export function DateTileBadge({ date, dayLabel, subLabel, size = 46 }: DateTileBadgeProps) {
  const theme = useAppTheme();

  let top = dayLabel || '—';
  let bottom = subLabel || '';

  if (date && (!dayLabel || !subLabel)) {
    const raw = String(date).trim();
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const dt = match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      : new Date(raw);
    if (!Number.isNaN(dt.getTime())) {
      top = dayLabel || String(dt.getDate()).padStart(2, '0');
      bottom = subLabel || `${WEEKDAYS[dt.getDay()]} · ${MONTHS[dt.getMonth()]}`.slice(0, 3);
    }
  }

  return (
    <View
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          backgroundColor: theme.brandPrimary,
        },
      ]}
    >
      <AppText variant="bodySemiBold" color={theme.textOnBrand} tabular style={styles.dayText}>
        {top}
      </AppText>
      {bottom ? (
        <AppText variant="micro" color={theme.textOnBrand} style={styles.subText}>
          {bottom}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: Radius.md - 2,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  dayText: {
    fontSize: 15,
    lineHeight: 18,
  },
  subText: {
    fontSize: 9.5,
    lineHeight: 11,
    opacity: 0.78,
    letterSpacing: 0.4,
  },
});
