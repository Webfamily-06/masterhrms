import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { DateTileBadge } from '@/components/ui/date-tile-badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { EmptyState } from '@/components/ui/state-view';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';
import { asNum, asStr, employeeDisplayName, statusTone } from './helpers';

const FULL_MONTHS = [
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
] as const;

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

type StatusFilterKey = 'ALL' | 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ON_LEAVE' | 'ABSENT';
type GroupByMode = 'monthly' | 'yearly';

interface NormalizedAttendanceRow {
  raw: Record<string, unknown>;
  id: string;
  isoDate: string; // YYYY-MM-DD
  year: number;
  monthIndex: number; // 0-11
  day: number;
  sortKey: string;
  status: string;
  inTime: string;
  outTime: string;
  hours: number;
  displayDate: string;
  employeeName: string;
}

interface MonthGroup {
  key: string; // YYYY-MM
  year: number;
  monthIndex: number;
  isCurrentMonth: boolean;
  heading: string; // "This Month" | "November - 2026" | "October - 2026"
  subHeading: string; // e.g. "December - 2026" for current month, or "" for past months
  records: NormalizedAttendanceRow[];
  presentCount: number;
  lateCount: number;
  totalHours: number;
}

interface YearGroup {
  year: number;
  isCurrentYear: boolean;
  heading: string; // "This Year · 2026" | "2025"
  months: MonthGroup[];
  totalRecords: number;
  presentCount: number;
  lateCount: number;
  totalHours: number;
}

function extractTimeHHMM(rawVal: unknown): string {
  if (!rawVal) return '';
  const s = String(rawVal).trim();
  if (!s) return '';
  // ISO timestamp e.g. 2026-12-11T09:15:00.000Z -> localize to HH:MM
  if (s.includes('T') && s.length >= 16) {
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    }
    return s.slice(11, 16);
  }
  if (/^\d{2}:\d{2}/.test(s)) return s.slice(0, 5);
  return s;
}

function parseIsoDateParts(raw: Record<string, unknown>): {
  isoDate: string;
  year: number;
  monthIndex: number;
  day: number;
} {
  const candidate = String(raw.date || raw.attendanceDate || raw.workDate || raw.createdAt || '').trim();
  const ymdMatch = candidate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const monthIndex = Math.max(0, Math.min(11, Number(ymdMatch[2]) - 1));
    const day = Number(ymdMatch[3]);
    return {
      isoDate: `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}`,
      year,
      monthIndex,
      day,
    };
  }
  const d = candidate ? new Date(candidate) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const year = safe.getFullYear();
  const monthIndex = safe.getMonth();
  const day = safe.getDate();
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return { isoDate: `${year}-${mm}-${dd}`, year, monthIndex, day };
}

function formatReadableDay(year: number, monthIndex: number, day: number): string {
  const dt = new Date(year, monthIndex, day);
  const wd = SHORT_WEEKDAYS[dt.getDay()] || '';
  const mon = SHORT_MONTHS[monthIndex] || '';
  return `${wd}, ${String(day).padStart(2, '0')} ${mon} ${year}`;
}

function isPresentLike(status: string): boolean {
  return status === 'PRESENT' || status === 'LATE' || status === 'HALF_DAY' || status === 'WFH';
}

export interface AttendanceHistoryListProps {
  records: Record<string, unknown>[];
  /** Include employee name on each row (for HR Attendance Register) */
  showEmployeeName?: boolean;
  /** Show status filter chips (All / Present / Late / Half Day / On Leave) */
  showStatusFilter?: boolean;
  /** Initial grouping mode */
  defaultGroupBy?: GroupByMode;
  /** Enable left/right swipe on the records list to toggle Monthly ↔ Yearly (disable when nested inside a parent SwipeTabView) */
  enableModeSwipe?: boolean;
  emptyTitle?: string;
  emptyMessage?: string;
}

/**
 * Chronological Monthly & Yearly Attendance History list sorted strictly newest-first.
 * Displays clear headings: "This Month", "November - 2026", "October - 2026", etc.,
 * with collapsible month/year groups, summary metrics, and swipeable Monthly ↔ Yearly views.
 */
export function AttendanceHistoryList({
  records,
  showEmployeeName = false,
  showStatusFilter = true,
  defaultGroupBy = 'monthly',
  enableModeSwipe = true,
  emptyTitle = 'No Attendance Records Yet',
  emptyMessage = 'Your daily check-ins, shift hours, and monthly attendance history will appear here.',
}: AttendanceHistoryListProps) {
  const theme = useAppTheme();
  const [groupBy, setGroupBy] = useState<GroupByMode>(defaultGroupBy);
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('ALL');
  const [selectedYear, setSelectedYear] = useState<number | 'ALL'>('ALL');
  const [collapsedKeys, setCollapsedKeys] = useState<Record<string, boolean>>({});

  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const currentMonthIndex = now.getMonth();

  // Normalize & sort strictly descending (latest date first)
  const normalizedAll = useMemo<NormalizedAttendanceRow[]>(() => {
    return records
      .map((raw, idx) => {
        const { isoDate, year, monthIndex, day } = parseIsoDateParts(raw);
        const status = asStr(raw.status, 'PRESENT').toUpperCase();
        const inTime = extractTimeHHMM(raw.checkIn || raw.checkInTime);
        const outTime = extractTimeHHMM(raw.checkOut || raw.checkOutTime);
        const hours = asNum(raw.hours ?? raw.workHours ?? raw.workedHours, 0);
        const checkInSort = raw.checkIn ? String(raw.checkIn) : '';
        return {
          raw,
          id: asStr(raw.id) || `${isoDate}-${idx}`,
          isoDate,
          year,
          monthIndex,
          day,
          sortKey: `${isoDate}_${checkInSort}`,
          status,
          inTime,
          outTime,
          hours,
          displayDate: formatReadableDay(year, monthIndex, day),
          employeeName: showEmployeeName ? employeeDisplayName(raw) : '',
        };
      })
      .sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  }, [records, showEmployeeName]);

  const availableYears = useMemo(() => {
    return Array.from(new Set(normalizedAll.map((r) => r.year))).sort((a, b) => b - a);
  }, [normalizedAll]);

  const filtered = useMemo(() => {
    return normalizedAll.filter((r) => {
      if (selectedYear !== 'ALL' && r.year !== selectedYear) return false;
      if (statusFilter === 'ALL') return true;
      return r.status === statusFilter;
    });
  }, [normalizedAll, selectedYear, statusFilter]);

  const monthGroups = useMemo<MonthGroup[]>(() => {
    const bucket = new Map<string, NormalizedAttendanceRow[]>();
    for (const row of filtered) {
      const key = `${row.year}-${String(row.monthIndex + 1).padStart(2, '0')}`;
      const list = bucket.get(key);
      if (list) list.push(row);
      else bucket.set(key, [row]);
    }

    return Array.from(bucket.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, rows]) => {
        const first = rows[0];
        const isCurrentMonth = first.year === currentYear && first.monthIndex === currentMonthIndex;
        const formattedMonthYear = `${FULL_MONTHS[first.monthIndex]} - ${first.year}`;
        let presentCount = 0;
        let lateCount = 0;
        let totalHours = 0;
        for (const r of rows) {
          if (isPresentLike(r.status)) presentCount += 1;
          if (r.status === 'LATE') lateCount += 1;
          totalHours += r.hours;
        }
        return {
          key,
          year: first.year,
          monthIndex: first.monthIndex,
          isCurrentMonth,
          heading: isCurrentMonth ? 'This Month' : formattedMonthYear,
          subHeading: isCurrentMonth ? formattedMonthYear : '',
          records: rows,
          presentCount,
          lateCount,
          totalHours,
        };
      });
  }, [currentMonthIndex, currentYear, filtered]);

  const yearGroups = useMemo<YearGroup[]>(() => {
    const byYear = new Map<number, MonthGroup[]>();
    for (const mg of monthGroups) {
      const existing = byYear.get(mg.year);
      if (existing) existing.push(mg);
      else byYear.set(mg.year, [mg]);
    }

    return Array.from(byYear.entries())
      .sort(([a], [b]) => b - a)
      .map(([year, months]) => {
        let totalRecords = 0;
        let presentCount = 0;
        let lateCount = 0;
        let totalHours = 0;
        for (const m of months) {
          totalRecords += m.records.length;
          presentCount += m.presentCount;
          lateCount += m.lateCount;
          totalHours += m.totalHours;
        }
        const isCurrentYear = year === currentYear;
        return {
          year,
          isCurrentYear,
          heading: isCurrentYear ? `This Year · ${year}` : String(year),
          months,
          totalRecords,
          presentCount,
          lateCount,
          totalHours,
        };
      });
  }, [currentYear, monthGroups]);

  const toggleCollapse = (key: string) => {
    void impactLight();
    setCollapsedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderMonthBlock = (mg: MonthGroup, showYearBannerAbove: boolean) => {
    const collapsed = Boolean(collapsedKeys[mg.key]);
    const hoursLabel = mg.totalHours > 0 ? ` · ${mg.totalHours.toFixed(1)}h` : '';
    const summaryLabel = `${mg.records.length} ${mg.records.length === 1 ? 'day' : 'days'}${hoursLabel}`;

    return (
      <View key={mg.key} style={styles.groupBlock}>
        {showYearBannerAbove ? (
          <View style={styles.yearDividerRow}>
            <View style={[styles.yearDividerLine, { backgroundColor: theme.border }]} />
            <View style={[styles.yearPill, { backgroundColor: theme.bgBrandSoft, borderColor: theme.border }]}>
              <AppSymbol name="calendar" size={12} color={theme.brandPrimary} weight="semibold" />
              <AppText variant="micro" color={theme.brandPrimary}>
                {mg.year === currentYear ? `${mg.year} · Current Year` : String(mg.year)}
              </AppText>
            </View>
            <View style={[styles.yearDividerLine, { backgroundColor: theme.border }]} />
          </View>
        ) : null}

        <Pressable
          onPress={() => toggleCollapse(mg.key)}
          accessibilityRole="button"
          accessibilityState={{ expanded: !collapsed }}
          style={({ pressed }) => [
            styles.monthHeaderBar,
            {
              backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
              borderColor: mg.isCurrentMonth ? theme.brandPrimary : theme.border,
            },
          ]}
        >
          <View style={styles.monthHeaderLeft}>
            <View
              style={[
                styles.monthAccentDot,
                { backgroundColor: mg.isCurrentMonth ? theme.brandPrimary : theme.accentInfo },
              ]}
            />
            <View style={styles.flex}>
              <View style={styles.monthTitleRow}>
                <AppText variant="cardTitle" color={theme.textPrimary} numberOfLines={1}>
                  {mg.heading}
                </AppText>
                {mg.isCurrentMonth && mg.subHeading ? (
                  <View style={[styles.subMonthTag, { backgroundColor: theme.bgBrandSoft }]}>
                    <AppText variant="micro" color={theme.brandPrimary} numberOfLines={1}>
                      {mg.subHeading}
                    </AppText>
                  </View>
                ) : null}
              </View>
              <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                {summaryLabel}
                {mg.presentCount > 0 ? ` · ${mg.presentCount} present` : ''}
                {mg.lateCount > 0 ? ` · ${mg.lateCount} late` : ''}
              </AppText>
            </View>
          </View>
          <AppSymbol
            name={collapsed ? 'chevron.right' : 'chevron.down'}
            size={14}
            color={theme.textMuted}
            weight="semibold"
          />
        </Pressable>

        {!collapsed ? (
          <GroupedSection disableViewToggle>
            {mg.records.map((row, idx, arr) => {
              const punchParts = [
                row.inTime ? `In ${row.inTime}` : null,
                row.outTime ? `Out ${row.outTime}` : null,
                row.hours > 0 ? `${row.hours.toFixed(1)}h` : null,
              ].filter(Boolean);
              const detailText = punchParts.length > 0 ? punchParts.join(' · ') : 'Attendance logged';
              const rowTitle = showEmployeeName ? row.employeeName : row.displayDate;
              const rowSubtitle = showEmployeeName ? `${row.displayDate} · ${detailText}` : detailText;
              const badgeLabel = row.status.replace(/_/g, ' ');

              return (
                <GroupedRow
                  key={row.id}
                  title={rowTitle}
                  subtitle={rowSubtitle}
                  leading={<DateTileBadge date={row.isoDate} size={44} />}
                  trailing={<AppBadge label={badgeLabel} tone={statusTone(row.status)} />}
                  isLast={idx === arr.length - 1}
                />
              );
            })}
          </GroupedSection>
        ) : null}
      </View>
    );
  };

  if (normalizedAll.length === 0) {
    return <EmptyState illustration="shifts" title={emptyTitle} message={emptyMessage} />;
  }

  return (
    <View style={styles.root}>
      {/* Monthly / Yearly Grouping Toggle */}
      <SegmentedControl
        value={groupBy}
        onChange={setGroupBy}
        options={[
          { key: 'monthly', label: 'Monthly', count: monthGroups.length },
          { key: 'yearly', label: 'Yearly', count: yearGroups.length },
        ]}
      />

      {/* Year Filter Strip (shown whenever records exist across years or multiple years) */}
      {availableYears.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Pressable
            onPress={() => {
              void impactLight();
              setSelectedYear('ALL');
            }}
            style={[
              styles.chipBtn,
              {
                backgroundColor: selectedYear === 'ALL' ? theme.brandPrimary : theme.bgSurface,
                borderColor: selectedYear === 'ALL' ? theme.brandPrimary : theme.border,
              },
            ]}
          >
            <AppText
              variant="micro"
              color={selectedYear === 'ALL' ? theme.textOnBrand : theme.textSecondary}
            >
              All Years ({normalizedAll.length})
            </AppText>
          </Pressable>
          {availableYears.map((yr) => {
            const active = selectedYear === yr;
            return (
              <Pressable
                key={yr}
                onPress={() => {
                  void impactLight();
                  setSelectedYear(yr);
                }}
                style={[
                  styles.chipBtn,
                  {
                    backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                    borderColor: active ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                  {yr === currentYear ? `${yr} (Current)` : String(yr)}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* Status Filter Strip */}
      {showStatusFilter ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(
            [
              { key: 'ALL', label: `All (${normalizedAll.length})` },
              { key: 'PRESENT', label: 'Present' },
              { key: 'LATE', label: 'Late' },
              { key: 'HALF_DAY', label: 'Half Day' },
              { key: 'ON_LEAVE', label: 'On Leave' },
            ] as const
          ).map((f) => {
            const active = statusFilter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => {
                  void impactLight();
                  setStatusFilter(f.key);
                }}
                style={[
                  styles.chipBtn,
                  {
                    backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                    borderColor: active ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                  {f.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <SwipeTabView
        tabs={['monthly', 'yearly'] as const}
        value={groupBy}
        onChange={setGroupBy}
        enabled={enableModeSwipe}
        style={styles.groupsStack}
      >
        {filtered.length === 0 ? (
          <EmptyState
            illustration="shifts"
            title="No Matching Attendance Records"
            message={`No attendance logs matched the selected filters.`}
          />
        ) : groupBy === 'monthly' ? (
          monthGroups.map((mg, idx) => {
            const prevYear = idx > 0 ? monthGroups[idx - 1].year : null;
            const showYearBanner = availableYears.length > 1 && (idx === 0 || prevYear !== mg.year);
            return renderMonthBlock(mg, showYearBanner);
          })
        ) : (
          yearGroups.map((yg) => {
            const yrKey = `year-${yg.year}`;
            const yearCollapsed = Boolean(collapsedKeys[yrKey]);
            return (
              <View key={yrKey} style={styles.yearSection}>
                <Pressable
                  onPress={() => toggleCollapse(yrKey)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: !yearCollapsed }}
                  style={({ pressed }) => [
                    styles.yearCardHeader,
                    {
                      backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
                      borderColor: yg.isCurrentYear ? theme.brandPrimary : theme.border,
                    },
                  ]}
                >
                  <View style={styles.yearHeaderTop}>
                    <View style={[styles.yearIconTile, { backgroundColor: theme.bgBrandSoft }]}>
                      <AppSymbol name="calendar" size={16} color={theme.brandPrimary} weight="semibold" />
                    </View>
                    <View style={styles.flex}>
                      <AppText variant="h3" color={theme.textPrimary}>
                        {yg.heading}
                      </AppText>
                      <AppText variant="micro" color={theme.textSecondary}>
                        {yg.months.length} {yg.months.length === 1 ? 'month' : 'months'} · {yg.totalRecords}{' '}
                        {yg.totalRecords === 1 ? 'record' : 'records'}
                      </AppText>
                    </View>
                    <AppSymbol
                      name={yearCollapsed ? 'chevron.right' : 'chevron.down'}
                      size={15}
                      color={theme.textMuted}
                      weight="semibold"
                    />
                  </View>

                  <View style={[styles.yearStatsStrip, { borderTopColor: theme.borderSubtle }]}>
                    <View style={styles.yearStatItem}>
                      <AppText variant="bodySemiBold" color={theme.success} tabular>
                        {yg.presentCount}
                      </AppText>
                      <AppText variant="micro" color={theme.textMuted}>
                        Present
                      </AppText>
                    </View>
                    <View style={styles.yearStatItem}>
                      <AppText variant="bodySemiBold" color={theme.warning} tabular>
                        {yg.lateCount}
                      </AppText>
                      <AppText variant="micro" color={theme.textMuted}>
                        Late
                      </AppText>
                    </View>
                    <View style={styles.yearStatItem}>
                      <AppText variant="bodySemiBold" color={theme.brandPrimary} tabular>
                        {yg.totalHours > 0 ? `${yg.totalHours.toFixed(1)}h` : `${yg.totalRecords}d`}
                      </AppText>
                      <AppText variant="micro" color={theme.textMuted}>
                        {yg.totalHours > 0 ? 'Logged Hrs' : 'Total Days'}
                      </AppText>
                    </View>
                  </View>
                </Pressable>

                {!yearCollapsed ? (
                  <View style={styles.yearMonthsStack}>
                    {yg.months.map((mg) => renderMonthBlock(mg, false))}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </SwipeTabView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 12,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  chipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  groupsStack: {
    gap: 14,
  },
  groupBlock: {
    gap: 8,
  },
  yearDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
    marginBottom: 2,
  },
  yearDividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  yearPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  monthHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  monthHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  monthAccentDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  monthTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  subMonthTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  yearSection: {
    gap: 10,
  },
  yearCardHeader: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  yearHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  yearIconTile: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearStatsStrip: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  yearStatItem: {
    alignItems: 'center',
    gap: 2,
  },
  yearMonthsStack: {
    gap: 12,
    paddingLeft: 4,
  },
});
