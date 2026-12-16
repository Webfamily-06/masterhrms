import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
} from 'react-native-reanimated';
import { Stack, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { getLiquidGlassStyle, LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { CalendarSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { type CalendarEventRecord, hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import {
  buildMonthGrid,
  cleanCalendarText,
  expandEventDateKeys,
  formatDayGroupHeader,
  formatEventTimeRange,
  formatMonthYear,
  getCategoryMeta,
  getEventDateKey,
  mergeCalendarEvents,
  normalizeCategoryBucket,
  pad2,
  resolveEffectiveTimeZone,
  setSelectedCalendarEventCache,
  toDateKey,
  WEEKDAY_SHORT,
} from '@/utils/calendar';
import { impactLight } from '@/utils/haptics';
import { isHrUser } from '@/utils/roles';

type CalendarViewMode = 'month' | 'year' | 'day' | 'all';

const MONTH_SHORT_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

const BASE_CATEGORY_FILTERS = [
  'All',
  'Meetings',
  'Events',
  'Holidays',
  'Leave',
  'Training',
  'Birthdays',
  'Anniversaries',
  'Interviews',
  'Onboarding',
  'Tasks',
] as const;

const PAGE_BATCH_SIZE = 30;
const DAY_PILL_WIDTH = 56;
const DAY_PILL_GAP = 8;

export default function CalendarAppScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const tenantTimeZone = useAppStore((s) => s.tenant.timezone);
  const hrAccess = useMemo(() => isHrUser(user), [user]);
  const activeTimeZone = useMemo(
    () => resolveEffectiveTimeZone(null, tenantTimeZone),
    [tenantTimeZone]
  );

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);

  const [visibleMonth, setVisibleMonth] = useState<Date>(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDayKey, setSelectedDayKey] = useState<string>(todayKey);
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_BATCH_SIZE);

  const dayStripRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);

  const visibleYear = visibleMonth.getFullYear();
  const visibleMonthIndex = visibleMonth.getMonth();

  // Rolling window covering visibleYear cleanly (Jan 1 of visibleYear -> Jun 30 of visibleYear+1, or prev 6m -> next 12m, always <= 550 days < 730d backend cap)
  const { windowStartIso, windowEndIso } = useMemo(() => {
    const start = new Date(visibleYear, 0, 1, 0, 0, 0, 0);
    const end = new Date(visibleYear + 1, 5, 30, 23, 59, 59, 999);
    return {
      windowStartIso: start.toISOString(),
      windowEndIso: end.toISOString(),
    };
  }, [visibleYear]);

  const primaryQuery = useQuery({
    queryKey: ['calendar-events', windowStartIso, windowEndIso],
    queryFn: () =>
      hrmsApi.getCalendarEvents({
        startDate: windowStartIso,
        endDate: windowEndIso,
      }),
  });

  const compositeQuery = useQuery({
    queryKey: ['calendar-composite-events', hrAccess ? 'hr' : 'me', windowStartIso, windowEndIso],
    queryFn: () =>
      hrmsApi.getCompositeCalendarEvents(hrAccess, {
        startDate: windowStartIso,
        endDate: windowEndIso,
      }),
  });

  const categoriesQuery = useQuery({
    queryKey: ['calendar-categories'],
    queryFn: () => hrmsApi.getCalendarCategories(),
  });

  const allEvents = useMemo(
    () => mergeCalendarEvents(primaryQuery.data || [], compositeQuery.data || []),
    [primaryQuery.data, compositeQuery.data]
  );

  // Category & search filtering
  const matchingEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEvents.filter((ev) => {
      if (activeCategory !== 'All') {
        const bucket = normalizeCategoryBucket(ev.category, ev.sourceDomain);
        if (bucket.toLowerCase() !== activeCategory.toLowerCase()) {
          return false;
        }
      }
      if (q) {
        const hay = `${ev.title || ''} ${ev.description || ''} ${ev.location || ''} ${ev.category || ''} ${ev.employeeName || ''} ${ev.room?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allEvents, activeCategory, searchQuery]);

  // Index events by YYYY-MM-DD and YYYY-MM (expanding multi-day ranges & preserving @db.Date)
  const { eventsByDateKey, eventsByMonthKey } = useMemo(() => {
    const byDay = new Map<string, CalendarEventRecord[]>();
    const byMonth = new Map<string, CalendarEventRecord[]>();
    for (const ev of matchingEvents) {
      const dayKeys = expandEventDateKeys(ev, activeTimeZone);
      const monthSeen = new Set<string>();
      for (const dayKey of dayKeys) {
        const dList = byDay.get(dayKey);
        if (dList) dList.push(ev);
        else byDay.set(dayKey, [ev]);

        const monthKey = dayKey.slice(0, 7);
        if (!monthSeen.has(monthKey)) {
          monthSeen.add(monthKey);
          const mList = byMonth.get(monthKey);
          if (mList) mList.push(ev);
          else byMonth.set(monthKey, [ev]);
        }
      }
    }
    return { eventsByDateKey: byDay, eventsByMonthKey: byMonth };
  }, [matchingEvents, activeTimeZone]);

  // Category counts + merged tenant custom categories
  const { categoryCounts, categoryFilterOptions } = useMemo(() => {
    const counts: Record<string, number> = { All: allEvents.length };
    const options: string[] = [...BASE_CATEGORY_FILTERS];
    const seenLower = new Set(options.map((c) => c.toLowerCase()));
    for (const cat of categoriesQuery.data || []) {
      const normalized = normalizeCategoryBucket(cat.name);
      if (normalized && !seenLower.has(normalized.toLowerCase())) {
        seenLower.add(normalized.toLowerCase());
        options.push(normalized);
      }
    }
    for (const ev of allEvents) {
      const bucket = normalizeCategoryBucket(ev.category, ev.sourceDomain);
      counts[bucket] = (counts[bucket] || 0) + 1;
      if (bucket && !seenLower.has(bucket.toLowerCase())) {
        seenLower.add(bucket.toLowerCase());
        options.push(bucket);
      }
    }
    return { categoryCounts: counts, categoryFilterOptions: options };
  }, [allEvents, categoriesQuery.data]);

  const monthCells = useMemo(
    () => buildMonthGrid(visibleYear, visibleMonthIndex),
    [visibleYear, visibleMonthIndex]
  );

  // Full scrollable days list for the active month (Day Strip Scroller)
  const scrollableMonthDays = useMemo(() => {
    const daysInMonth = new Date(visibleYear, visibleMonthIndex + 1, 0).getDate();
    const list: Array<{
      date: Date;
      key: string;
      dayNum: number;
      weekday: string;
    }> = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(visibleYear, visibleMonthIndex, day);
      list.push({
        date: d,
        key: toDateKey(d),
        dayNum: day,
        weekday: WEEKDAY_SHORT[d.getDay()],
      });
    }
    return list;
  }, [visibleYear, visibleMonthIndex]);

  // Smoothly auto-scroll the horizontal day strip whenever active day or mode changes
  useEffect(() => {
    if (viewMode !== 'day' && viewMode !== 'month') return;
    const idx = scrollableMonthDays.findIndex((d) => d.key === selectedDayKey);
    if (idx < 0) return;
    const timer = setTimeout(() => {
      const targetX = Math.max(0, idx * (DAY_PILL_WIDTH + DAY_PILL_GAP) - 110);
      dayStripRef.current?.scrollTo({ x: targetX, animated: true });
    }, 80);
    return () => clearTimeout(timer);
  }, [selectedDayKey, viewMode, scrollableMonthDays]);

  const visibleMonthKey = `${visibleYear}-${pad2(visibleMonthIndex + 1)}`;

  const monthEvents = useMemo(
    () => eventsByMonthKey.get(visibleMonthKey) || [],
    [eventsByMonthKey, visibleMonthKey]
  );

  const yearEvents = useMemo(() => {
    const prefix = `${visibleYear}-`;
    return matchingEvents.filter((ev) =>
      expandEventDateKeys(ev, activeTimeZone).some((k) => k.startsWith(prefix))
    );
  }, [matchingEvents, visibleYear, activeTimeZone]);

  const dayEvents = useMemo(
    () => eventsByDateKey.get(selectedDayKey) || [],
    [eventsByDateKey, selectedDayKey]
  );

  // Scoped event list based on active viewMode
  const scopedEvents = useMemo(() => {
    if (viewMode === 'day') {
      return dayEvents;
    }
    if (viewMode === 'month') {
      return monthEvents;
    }
    if (viewMode === 'year') {
      return yearEvents;
    }
    // 'all': upcoming chronological first, then previous newest-first
    const upcoming: CalendarEventRecord[] = [];
    const previous: CalendarEventRecord[] = [];
    for (const ev of matchingEvents) {
      const dk = getEventDateKey(ev.startDate, ev.allDay, ev.timezone || activeTimeZone);
      if (dk >= todayKey) upcoming.push(ev);
      else previous.push(ev);
    }
    previous.sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());
    return [...upcoming, ...previous];
  }, [viewMode, dayEvents, monthEvents, yearEvents, matchingEvents, todayKey, activeTimeZone]);

  const paginatedEvents = useMemo(
    () => scopedEvents.slice(0, visibleCount),
    [scopedEvents, visibleCount]
  );

  const groupedSections = useMemo(() => {
    const groups: Array<{ dateKey: string; isPast: boolean; items: CalendarEventRecord[] }> = [];
    const indexByKey = new Map<string, number>();
    for (const ev of paginatedEvents) {
      const dateKey =
        viewMode === 'day'
          ? selectedDayKey
          : getEventDateKey(ev.startDate, ev.allDay, ev.timezone || activeTimeZone);
      const existingIdx = indexByKey.get(dateKey);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(ev);
      } else {
        indexByKey.set(dateKey, groups.length);
        groups.push({
          dateKey,
          isPast: dateKey < todayKey,
          items: [ev],
        });
      }
    }
    return groups;
  }, [paginatedEvents, todayKey]);

  const shiftMonth = (delta: number) => {
    impactLight();
    const next = new Date(visibleYear, visibleMonthIndex + delta, 1);
    setVisibleMonth(next);
    setSelectedDayKey(toDateKey(next));
    if (viewMode === 'all' || viewMode === 'year') {
      setViewMode('month');
    }
    setVisibleCount(PAGE_BATCH_SIZE);
  };

  const shiftYear = (delta: number) => {
    impactLight();
    const next = new Date(visibleYear + delta, visibleMonthIndex, 1);
    setVisibleMonth(next);
    setVisibleCount(PAGE_BATCH_SIZE);
  };

  const jumpToToday = () => {
    impactLight();
    setVisibleMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDayKey(todayKey);
    setViewMode('month');
    setVisibleCount(PAGE_BATCH_SIZE);
  };

  const handleSelectDay = (cellKey: string, cellDate: Date, switchToDayView = true) => {
    impactLight();
    if (cellDate.getMonth() !== visibleMonthIndex || cellDate.getFullYear() !== visibleYear) {
      setVisibleMonth(new Date(cellDate.getFullYear(), cellDate.getMonth(), 1));
    }
    setSelectedDayKey(cellKey);
    if (switchToDayView) {
      setViewMode('day');
    }
    setVisibleCount(PAGE_BATCH_SIZE);
  };

  const handleSelectYearMonthTile = (monthIdx: number) => {
    impactLight();
    const next = new Date(visibleYear, monthIdx, 1);
    setVisibleMonth(next);
    setSelectedDayKey(toDateKey(next));
    setViewMode('month');
    setVisibleCount(PAGE_BATCH_SIZE);
  };

  const handleOpenCreate = () => {
    impactLight();
    const initialDate = selectedDayKey >= todayKey ? selectedDayKey : todayKey;
    router.push({
      pathname: '/sheets/calendar-event-form',
      params: { mode: 'create', initialDate },
    });
  };

  const handleOpenDetail = (ev: CalendarEventRecord) => {
    impactLight();
    setSelectedCalendarEventCache(ev);
    router.push({
      pathname: '/sheets/calendar-event-detail',
      params: { eventId: ev.id },
    });
  };

  const isLoading = primaryQuery.isLoading && compositeQuery.isLoading && allEvents.length === 0;
  const isRefreshing = primaryQuery.isRefetching || compositeQuery.isRefetching;

  const handleRefresh = () => {
    void Promise.all([primaryQuery.refetch(), compositeQuery.refetch()]);
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen
        options={{
          title: hrAccess ? 'Company Calendar' : 'Calendar & Meetings',
        }}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'create-event',
            icon: 'plus',
            accessibilityLabel: 'Schedule Event or Meeting',
            onPress: handleOpenCreate,
          },
        ]}
      />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={theme.brandPrimary}
          />
        }
      >
        {/* Top Action & Sync Summary Banner */}
        <View style={styles.topRow}>
          <View style={styles.flex}>
            <AppText variant="bodySemiBold">
              {hrAccess ? 'HR & Workspace Calendar' : 'My Schedule & Events'}
            </AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              {allEvents.length} synced events · {visibleYear}
            </AppText>
          </View>
          <Pressable
            onPress={handleOpenCreate}
            accessibilityRole="button"
            accessibilityLabel="Schedule Event"
            style={({ pressed }) => [
              styles.createBtn,
              {
                backgroundColor: theme.brandPrimary,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <AppSymbol name="plus" size={15} color={theme.textOnBrand} weight="bold" />
            <AppText variant="captionSemiBold" color={theme.textOnBrand}>
              Schedule Event
            </AppText>
          </Pressable>
        </View>

        {/* Animated View Mode Switcher: Day | Month | Year | All */}
        <View
          style={[
            styles.modeBar,
            getLiquidGlassStyle(theme, 'pill'),
          ]}
        >
          {(
            [
              { key: 'day' as const, label: 'Day' },
              { key: 'month' as const, label: 'Month' },
              { key: 'year' as const, label: 'Year' },
              { key: 'all' as const, label: `All (${matchingEvents.length})` },
            ] as const
          ).map((tab) => {
            const active = viewMode === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  impactLight();
                  setViewMode(tab.key);
                  setVisibleCount(PAGE_BATCH_SIZE);
                }}
                style={({ pressed }) => [
                  styles.modeBtn,
                  active
                    ? { backgroundColor: theme.brandPrimary }
                    : pressed
                      ? { backgroundColor: theme.bgSurfaceAlt }
                      : undefined,
                ]}
              >
                <AppText
                  variant="captionSemiBold"
                  color={active ? theme.textOnBrand : theme.textSecondary}
                  numberOfLines={1}
                >
                  {tab.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {/* YEAR VIEW — Animated 12-Month Grid */}
        <SwipeTabView
          tabs={['day', 'month', 'year', 'all'] as const}
          value={viewMode}
          onChange={(next) => {
            setViewMode(next);
            setVisibleCount(PAGE_BATCH_SIZE);
          }}
          style={{ gap: 12 }}
        >
        {viewMode === 'year' ? (
          <Animated.View
            key={`year-${visibleYear}`}
            entering={FadeIn.duration(220)}
            exiting={FadeOut.duration(140)}
            layout={LinearTransition.springify().damping(18)}
            style={[
              styles.calendarCard,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <View style={styles.monthHeader}>
              <Pressable
                onPress={() => shiftYear(-1)}
                accessibilityRole="button"
                accessibilityLabel="Previous year"
                style={({ pressed }) => [
                  styles.navIconBtn,
                  { backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgCanvas },
                ]}
              >
                <AppSymbol name="arrow.left" size={16} color={theme.textPrimary} />
              </Pressable>

              <View style={styles.monthTitleWrap}>
                <AppText variant="title">{visibleYear}</AppText>
                <AppText variant="micro" color={theme.textSecondary}>
                  {yearEvents.length} {yearEvents.length === 1 ? 'event' : 'events'} in {visibleYear} · Tap a month
                </AppText>
              </View>

              <View style={styles.monthHeaderRight}>
                <Pressable
                  onPress={jumpToToday}
                  accessibilityRole="button"
                  accessibilityLabel="Jump to today"
                  style={({ pressed }) => [
                    styles.todayPill,
                    {
                      backgroundColor: pressed ? theme.bgBrandSoft : theme.bgCanvas,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <AppText variant="micro" color={theme.brandPrimary}>
                    Today
                  </AppText>
                </Pressable>
                <Pressable
                  onPress={() => shiftYear(1)}
                  accessibilityRole="button"
                  accessibilityLabel="Next year"
                  style={({ pressed }) => [
                    styles.navIconBtn,
                    { backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgCanvas },
                  ]}
                >
                  <AppSymbol name="chevron.right" size={16} color={theme.textPrimary} />
                </Pressable>
              </View>
            </View>

            <View style={styles.yearGrid}>
              {MONTH_SHORT_LABELS.map((label, mIdx) => {
                const mKey = `${visibleYear}-${pad2(mIdx + 1)}`;
                const mList = eventsByMonthKey.get(mKey) || [];
                const isCurrentMonth =
                  visibleYear === today.getFullYear() && mIdx === today.getMonth();
                const isSelectedMonth = mIdx === visibleMonthIndex;
                const dotColors = mList
                  .slice(0, 4)
                  .map((ev) => getCategoryMeta(ev.category, theme, ev.sourceDomain).color);
                const densityPct = Math.min(100, Math.round((mList.length / 12) * 100));

                return (
                  <Animated.View
                    key={mKey}
                    entering={FadeInDown.delay(mIdx * 24).duration(220)}
                    style={styles.yearTileWrap}
                  >
                    <Pressable
                      onPress={() => handleSelectYearMonthTile(mIdx)}
                      accessibilityRole="button"
                      accessibilityLabel={`${label} ${visibleYear}, ${mList.length} events`}
                      style={({ pressed }) => [
                        styles.yearTile,
                        {
                          backgroundColor: isCurrentMonth
                            ? theme.bgBrandSoft
                            : pressed
                              ? theme.bgSurfaceAlt
                              : theme.bgCanvas,
                          borderColor: isCurrentMonth || isSelectedMonth
                            ? theme.brandPrimary
                            : theme.border,
                        },
                      ]}
                    >
                      <View style={styles.yearTileHeader}>
                        <AppText
                          variant="bodySemiBold"
                          color={isCurrentMonth ? theme.brandPrimary : theme.textPrimary}
                        >
                          {label}
                        </AppText>
                        <View
                          style={[
                            styles.yearCountBadge,
                            {
                              backgroundColor:
                                mList.length > 0 ? theme.brandPrimary : theme.bgSurfaceAlt,
                            },
                          ]}
                        >
                          <AppText
                            variant="micro"
                            color={mList.length > 0 ? theme.textOnBrand : theme.textMuted}
                          >
                            {mList.length}
                          </AppText>
                        </View>
                      </View>

                      {/* Mini density activity bar */}
                      <View style={[styles.yearBarTrack, { backgroundColor: theme.bgSurfaceAlt }]}>
                        <View
                          style={[
                            styles.yearBarFill,
                            {
                              width: `${mList.length > 0 ? Math.max(18, densityPct) : 0}%`,
                              backgroundColor: theme.brandPrimary,
                            },
                          ]}
                        />
                      </View>

                      <View style={styles.dotRow}>
                        {dotColors.length > 0 ? (
                          dotColors.map((color, idx) => (
                            <View key={idx} style={[styles.eventDot, { backgroundColor: color }]} />
                          ))
                        ) : (
                          <AppText variant="micro" color={theme.textMuted}>
                            No events
                          </AppText>
                        )}
                      </View>
                    </Pressable>
                  </Animated.View>
                );
              })}
            </View>
          </Animated.View>
        ) : null}

        {/* MONTH VIEW — Animated Calendar Grid + Horizontal Day Scroller */}
        {viewMode === 'month' ? (
          <Animated.View
            key={`month-${visibleMonthKey}`}
            entering={FadeIn.duration(220)}
            exiting={FadeOut.duration(140)}
            layout={LinearTransition.springify().damping(18)}
            style={[
              styles.calendarCard,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <View style={styles.monthHeader}>
              <Pressable
                onPress={() => shiftMonth(-1)}
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                style={({ pressed }) => [
                  styles.navIconBtn,
                  { backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgCanvas },
                ]}
              >
                <AppSymbol name="arrow.left" size={16} color={theme.textPrimary} />
              </Pressable>

              <Pressable
                onPress={() => {
                  impactLight();
                  setViewMode('year');
                }}
                accessibilityRole="button"
                accessibilityLabel="Switch to year view"
                style={styles.monthTitleWrap}
              >
                <View style={styles.monthTitleRow}>
                  <AppText variant="subtitle">{formatMonthYear(visibleMonth)}</AppText>
                  <AppSymbol name="chevron.down" size={13} color={theme.brandPrimary} />
                </View>
                <AppText variant="micro" color={theme.textSecondary}>
                  {monthEvents.length} {monthEvents.length === 1 ? 'event' : 'events'} this month
                </AppText>
              </Pressable>

              <View style={styles.monthHeaderRight}>
                <Pressable
                  onPress={jumpToToday}
                  accessibilityRole="button"
                  accessibilityLabel="Jump to today"
                  style={({ pressed }) => [
                    styles.todayPill,
                    {
                      backgroundColor: pressed ? theme.bgBrandSoft : theme.bgCanvas,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <AppText variant="micro" color={theme.brandPrimary}>
                    Today
                  </AppText>
                </Pressable>
                <Pressable
                  onPress={() => shiftMonth(1)}
                  accessibilityRole="button"
                  accessibilityLabel="Next month"
                  style={({ pressed }) => [
                    styles.navIconBtn,
                    { backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgCanvas },
                  ]}
                >
                  <AppSymbol name="chevron.right" size={16} color={theme.textPrimary} />
                </Pressable>
              </View>
            </View>

            {/* Weekday Labels */}
            <View style={styles.weekdayRow}>
              {WEEKDAY_SHORT.map((wd) => (
                <View key={wd} style={styles.weekdayCell}>
                  <AppText variant="micro" color={theme.textMuted}>
                    {wd}
                  </AppText>
                </View>
              ))}
            </View>

            {/* Day Grid */}
            <View style={styles.gridWrap}>
              {monthCells.map((cell) => {
                const isSelected = cell.key === selectedDayKey;
                const isToday = cell.key === todayKey;
                const cellEvents = eventsByDateKey.get(cell.key) || [];
                const dotColors = cellEvents
                  .slice(0, 3)
                  .map((ev) => getCategoryMeta(ev.category, theme, ev.sourceDomain).color);

                return (
                  <Pressable
                    key={cell.key}
                    onPress={() => handleSelectDay(cell.key, cell.date, true)}
                    accessibilityRole="button"
                    accessibilityLabel={`${cell.key}, ${cellEvents.length} events`}
                    style={({ pressed }) => [
                      styles.dayCell,
                      {
                        backgroundColor: isSelected
                          ? theme.brandPrimary
                          : isToday
                            ? theme.bgBrandSoft
                            : pressed
                              ? theme.bgSurfaceAlt
                              : 'transparent',
                      },
                    ]}
                  >
                    <AppText
                      variant={isSelected || isToday ? 'captionSemiBold' : 'caption'}
                      color={
                        isSelected
                          ? theme.textOnBrand
                          : !cell.inCurrentMonth
                            ? theme.textMuted
                            : isToday
                              ? theme.brandPrimary
                              : theme.textPrimary
                      }
                    >
                      {cell.dayNum}
                    </AppText>
                    <View style={styles.dotRow}>
                      {dotColors.map((color, idx) => (
                        <View
                          key={idx}
                          style={[
                            styles.eventDot,
                            { backgroundColor: isSelected ? theme.textOnBrand : color },
                          ]}
                        />
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        ) : null}
        </SwipeTabView>

        {/* HORIZONTAL SCROLLABLE DAYS STRIP (Visible in Day, Month & All views for smooth day scrolling!) */}
        {viewMode !== 'year' ? (
          <Animated.View
            entering={FadeIn.duration(220)}
            layout={LinearTransition.springify().damping(18)}
            style={[
              styles.dayStripCard,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <View style={styles.dayStripHeader}>
              <Pressable
                onPress={() => shiftMonth(-1)}
                accessibilityRole="button"
                accessibilityLabel="Previous month days"
                style={({ pressed }) => [
                  styles.stripNavBtn,
                  { backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgCanvas },
                ]}
              >
                <AppSymbol name="arrow.left" size={14} color={theme.textPrimary} />
              </Pressable>

              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                {formatMonthYear(visibleMonth)} · Scroll Days
              </AppText>

              <Pressable
                onPress={() => shiftMonth(1)}
                accessibilityRole="button"
                accessibilityLabel="Next month days"
                style={({ pressed }) => [
                  styles.stripNavBtn,
                  { backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgCanvas },
                ]}
              >
                <AppSymbol name="chevron.right" size={14} color={theme.textPrimary} />
              </Pressable>
            </View>

            <ScrollView
              ref={dayStripRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.dayStripScroll}
            >
              {scrollableMonthDays.map((d) => {
                const isSelected = d.key === selectedDayKey;
                const isToday = d.key === todayKey;
                const count = (eventsByDateKey.get(d.key) || []).length;
                const dots = (eventsByDateKey.get(d.key) || [])
                  .slice(0, 3)
                  .map((ev) => getCategoryMeta(ev.category, theme, ev.sourceDomain).color);

                return (
                  <Pressable
                    key={d.key}
                    onPress={() => handleSelectDay(d.key, d.date, true)}
                    accessibilityRole="button"
                    accessibilityLabel={`${d.weekday} ${d.dayNum}, ${count} events`}
                    style={({ pressed }) => [
                      styles.dayPill,
                      {
                        backgroundColor: isSelected
                          ? theme.brandPrimary
                          : isToday
                            ? theme.bgBrandSoft
                            : pressed
                              ? theme.bgSurfaceAlt
                              : theme.bgCanvas,
                        borderColor: isSelected || isToday ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="micro"
                      color={
                        isSelected
                          ? theme.textOnBrand
                          : isToday
                            ? theme.brandPrimary
                            : theme.textSecondary
                      }
                    >
                      {d.weekday}
                    </AppText>
                    <AppText
                      variant="subtitle"
                      color={
                        isSelected
                          ? theme.textOnBrand
                          : isToday
                            ? theme.brandPrimary
                            : theme.textPrimary
                      }
                    >
                      {d.dayNum}
                    </AppText>
                    <View style={styles.dotRow}>
                      {dots.map((color, idx) => (
                        <View
                          key={idx}
                          style={[
                            styles.eventDot,
                            { backgroundColor: isSelected ? theme.textOnBrand : color },
                          ]}
                        />
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Animated.View>
        ) : null}

        {/* Search Field */}
        <View
          style={[
            styles.searchBox,
            { backgroundColor: theme.bgSurface, borderColor: theme.border },
          ]}
        >
          <AppSymbol name="magnifyingglass" size={16} color={theme.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={(txt) => {
              setSearchQuery(txt);
              if (txt.trim() && viewMode !== 'all') {
                setViewMode('all');
              }
              setVisibleCount(PAGE_BATCH_SIZE);
            }}
            placeholder="Search events, meetings, rooms, or people..."
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            returnKeyType="search"
            style={[styles.searchInput, { color: theme.textPrimary }]}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <AppSymbol name="xmark.circle" size={16} color={theme.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {/* Category Filter Chips with Live Counts */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {categoryFilterOptions.map((cat) => {
            const count = categoryCounts[cat] || 0;
            if (cat !== 'All' && count === 0) return null;
            const active = activeCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => {
                  impactLight();
                  setActiveCategory(cat);
                  setVisibleCount(PAGE_BATCH_SIZE);
                }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                    borderColor: active ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <AppText
                  variant="captionSemiBold"
                  color={active ? theme.textOnBrand : theme.textSecondary}
                >
                  {cat} ({count})
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Animated Events List */}
        {(primaryQuery.isError || compositeQuery.isError) && allEvents.length > 0 ? (
          <View
            style={{
              padding: 10,
              borderRadius: Radius.md,
              backgroundColor: theme.bgDangerSoft,
              borderColor: theme.danger,
              borderWidth: StyleSheet.hairlineWidth,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <AppText variant="captionSemiBold" color={theme.danger} style={styles.flex}>
              Some calendar sources failed to sync. Pull or tap Retry.
            </AppText>
            <Pressable onPress={handleRefresh} hitSlop={8}>
              <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                Retry
              </AppText>
            </Pressable>
          </View>
        ) : null}

        {isLoading ? (
          <CalendarSkeleton />
        ) : (primaryQuery.isError || compositeQuery.isError) && allEvents.length === 0 ? (
          <ErrorState
            message="Unable to load workspace calendar events."
            onRetry={() => {
              void primaryQuery.refetch();
              void compositeQuery.refetch();
            }}
          />
        ) : groupedSections.length === 0 ? (
          <Animated.View entering={FadeIn.duration(220)}>
            <EmptyState
              illustration="appointments"
              title={
                viewMode === 'day'
                  ? `No Events on ${formatDayGroupHeader(selectedDayKey, todayKey)}`
                  : viewMode === 'month'
                    ? `No Events in ${formatMonthYear(visibleMonth)}`
                    : viewMode === 'year'
                      ? `No Events in ${visibleYear}`
                      : 'No Matching Events'
              }
              message={
                viewMode !== 'all' && allEvents.length > 0
                  ? 'Scroll the day strip, switch to Year or All view, or schedule a new event.'
                  : 'Schedule a meeting, training session, or company event to share with your team.'
              }
              actionLabel={viewMode !== 'all' && allEvents.length > 0 ? 'Show All Events' : 'Schedule Event'}
              onAction={
                viewMode !== 'all' && allEvents.length > 0
                  ? () => {
                      impactLight();
                      setViewMode('all');
                      setActiveCategory('All');
                      setSearchQuery('');
                    }
                  : handleOpenCreate
              }
            />
          </Animated.View>
        ) : (
          <View style={styles.listStack}>
            {groupedSections.map((group, gIdx) => (
              <Animated.View
                key={`${viewMode}-${group.dateKey}`}
                entering={FadeInDown.delay(Math.min(gIdx * 40, 240)).duration(220)}
              >
                <GroupedSection
                  title={`${formatDayGroupHeader(group.dateKey, todayKey)}${group.isPast ? ' · Previous' : ''}`}
                  allowViewToggle
                >
                  {group.items.map((ev) => {
                    const meta = getCategoryMeta(ev.category, theme, ev.sourceDomain);
                    const isCancelled = ev.status === 'cancelled';
                    return (
                      <GroupedRow
                        key={ev.id}
                        onPress={() => handleOpenDetail(ev)}
                        trailing={<AppSymbol name="chevron.right" size={14} color={theme.textMuted} />}
                      >
                        <View style={styles.eventRow}>
                          <View style={[styles.eventIconBox, { backgroundColor: meta.bgSoft }]}>
                            <AppSymbol name={meta.icon} size={18} color={meta.color} filled />
                          </View>
                          <View style={styles.flex}>
                            <View style={styles.eventTitleRow}>
                              <AppText
                                variant="bodySemiBold"
                                numberOfLines={1}
                                style={[styles.flex, isCancelled ? styles.cancelledText : undefined]}
                              >
                                {cleanCalendarText(ev.title)}
                              </AppText>
                              <View style={[styles.miniPill, { backgroundColor: meta.bgSoft }]}>
                                <AppText variant="micro" color={meta.color}>
                                  {meta.label}
                                </AppText>
                              </View>
                            </View>

                            <View style={styles.eventSubRow}>
                              <AppSymbol name="clock" size={12} color={theme.textSecondary} />
                              <AppText variant="caption" color={theme.textSecondary}>
                                {formatEventTimeRange(ev)}
                              </AppText>
                              {ev.location || ev.room?.name ? (
                                <>
                                  <AppText variant="caption" color={theme.textMuted}>
                                    ·
                                  </AppText>
                                  <AppText
                                    variant="caption"
                                    color={theme.textSecondary}
                                    numberOfLines={1}
                                    style={styles.flex}
                                  >
                                    {ev.room?.name || ev.location}
                                  </AppText>
                                </>
                              ) : null}
                            </View>

                            {ev.meetingLink || isCancelled || ev.recurrenceRule ? (
                              <View style={styles.tagRow}>
                                {ev.meetingLink ? (
                                  <View style={[styles.inlineTag, { backgroundColor: theme.bgInfoSoft }]}>
                                    <AppSymbol name="video" size={11} color={theme.accentInfo} filled />
                                    <AppText variant="micro" color={theme.accentInfo}>
                                      Video Link
                                    </AppText>
                                  </View>
                                ) : null}
                                {ev.recurrenceRule ? (
                                  <View style={[styles.inlineTag, { backgroundColor: theme.bgVioletSoft }]}>
                                    <AppText variant="micro" color={theme.accentViolet}>
                                      Recurring
                                    </AppText>
                                  </View>
                                ) : null}
                                {isCancelled ? (
                                  <View style={[styles.inlineTag, { backgroundColor: theme.bgDangerSoft }]}>
                                    <AppText variant="micro" color={theme.danger}>
                                      Cancelled
                                    </AppText>
                                  </View>
                                ) : null}
                              </View>
                            ) : null}
                          </View>
                        </View>
                      </GroupedRow>
                    );
                  })}
                </GroupedSection>
              </Animated.View>
            ))}

            {scopedEvents.length > visibleCount ? (
              <Pressable
                onPress={() => {
                  impactLight();
                  setVisibleCount((c) => c + PAGE_BATCH_SIZE);
                }}
                style={({ pressed }) => [
                  styles.loadMoreBtn,
                  {
                    backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
                    borderColor: theme.border,
                  },
                ]}
              >
                <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                  Show More Events ({scopedEvents.length - visibleCount} remaining)
                </AppText>
              </Pressable>
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 44 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.full,
  },
  modeBar: {
    flexDirection: 'row',
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarCard: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 10,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  monthTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  monthTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  monthHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  navIconBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  yearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -4,
  },
  yearTileWrap: {
    width: '33.3333%',
    padding: 4,
  },
  yearTile: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 8,
  },
  yearTileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  yearCountBadge: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearBarTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  yearBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekdayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    height: 42,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  dayStripCard: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    gap: 8,
  },
  dayStripHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  stripNavBtn: {
    width: 28,
    height: 28,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayStripScroll: {
    paddingHorizontal: 12,
    gap: DAY_PILL_GAP,
  },
  dayPill: {
    width: DAY_PILL_WIDTH,
    height: 68,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: 6,
  },
  eventDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  filterRow: { gap: 8, paddingVertical: 2 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  listStack: { gap: 14 },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  eventIconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cancelledText: {
    textDecorationLine: 'line-through',
    opacity: 0.65,
  },
  miniPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  eventSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 5,
  },
  inlineTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  loadMoreBtn: {
    height: 44,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
