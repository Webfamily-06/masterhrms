import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { showFloatingNotice } from '@/store/floating-dock-store';
import { AppButton } from '@/components/ui/app-button';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar, type HeaderToolbarItem } from '@/components/ui/header-toolbar';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { CalendarSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import {
  CalendarFilterModal,
} from '@/components/calendar/calendar-filter-sheet';
import { CalendarIcsImportSheet } from '@/components/calendar/calendar-ics-import-sheet';
import { ExternalCalendarSyncSheet } from '@/components/calendar/external-calendar-sync-sheet';
import {
  CALENDAR_VIEW_SEGMENTS,
  type CalendarFilterState,
  type CalendarViewMode,
  countActiveCalendarFilters,
  eventMatchesFilters,
  INITIAL_CALENDAR_FILTERS,
} from '@/components/calendar/calendar-types';
import {
  AgendaListViewPanel,
  DayViewPanel,
  MonthViewPanel,
  WeekViewPanel,
  YearViewPanel,
} from '@/components/calendar/calendar-views';
import { useAppTheme } from '@/hooks/use-app-theme';
import { type CalendarEventRecord, hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import {
  buildWeekDays,
  expandEventDateKeys,
  formatDayGroupHeader,
  formatMonthYear,
  getDateKeyInTimeZone,
  hasElevatedCalendarAccess,
  isCalendarExplicitDenyError,
  isExplicitCalendarPermissionDenied,
  mergeCalendarEvents,
  normalizeCategoryBucket,
  pad2,
  parseDateKey,
  resolveEffectiveTimeZone,
  setSelectedCalendarEventCache,
} from '@/utils/calendar';
import { downloadAuthenticatedFile } from '@/utils/file-download';
import { impactLight } from '@/utils/haptics';

function isValidYmd(v?: string | null): v is string {
  return Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()));
}

export default function CalendarAppScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    eventId?: string;
    date?: string;
    calendarConnected?: string;
  }>();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [icsImportOpen, setIcsImportOpen] = useState(false);
  const [externalSyncOpen, setExternalSyncOpen] = useState(false);
  const [filters, setFilters] = useState<CalendarFilterState>(INITIAL_CALENDAR_FILTERS);
  const [searchQuery, setSearchQuery] = useState('');
  const [exportingIcs, setExportingIcs] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [clockMs, setClockMs] = useState(() => Date.now());

  const viewerTimeZone = useMemo(
    () => resolveEffectiveTimeZone(tenant?.timezone),
    [tenant?.timezone]
  );

  const todayKey = useMemo(
    () => getDateKeyInTimeZone(new Date(clockMs), viewerTimeZone, false),
    [clockMs, viewerTimeZone]
  );

  const initialDateParam = isValidYmd(params.date) ? params.date.trim() : null;
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => initialDateParam || todayKey);
  const [visibleYear, setVisibleYear] = useState<number>(() => {
    const base = parseDateKey(initialDateParam || todayKey) || new Date();
    return base.getFullYear();
  });
  const [visibleMonth, setVisibleMonth] = useState<number>(() => {
    const base = parseDateKey(initialDateParam || todayKey) || new Date();
    return base.getMonth();
  });

  // Sync incoming `?date=YYYY-MM-DD` route params when screen stays mounted
  const lastAppliedRouteDateRef = useRef<string | null>(initialDateParam);
  useEffect(() => {
    if (!isValidYmd(params.date)) return;
    const clean = params.date.trim();
    if (lastAppliedRouteDateRef.current === clean) return;
    lastAppliedRouteDateRef.current = clean;
    const parsed = parseDateKey(clean);
    if (!parsed) return;
    const timer = setTimeout(() => {
      setSelectedDateKey(clean);
      setVisibleYear(parsed.getFullYear());
      setVisibleMonth(parsed.getMonth());
    }, 0);
    return () => clearTimeout(timer);
  }, [params.date]);

  // Keep `todayKey` fresh across midnight transitions & app foreground resume
  useEffect(() => {
    const interval = setInterval(() => {
      setClockMs(Date.now());
    }, 60_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setClockMs(Date.now());
      }
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, []);

  // Hydrate `?eventId=...` cold/warm deep links cleanly without double pushing
  const handledRouteEventRef = useRef<string | null>(null);
  useEffect(() => {
    const targetId = typeof params.eventId === 'string' ? params.eventId.trim() : '';
    if (!targetId || handledRouteEventRef.current === targetId) return;
    handledRouteEventRef.current = targetId;
    router.push({
      pathname: '/sheets/calendar-event-detail',
      params: { eventId: targetId },
    });
  }, [params.eventId, router]);

  // Refresh sync & calendar queries when returning from an external OAuth callback link
  const handledCalendarConnectedRef = useRef<string | null>(null);
  useEffect(() => {
    const connectedProvider =
      typeof params.calendarConnected === 'string' ? params.calendarConnected.trim() : '';
    if (!connectedProvider || handledCalendarConnectedRef.current === connectedProvider) return;
    handledCalendarConnectedRef.current = connectedProvider;
    void queryClient.invalidateQueries({ queryKey: ['calendar-external-sync-providers'] });
    void queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
  }, [params.calendarConnected, queryClient]);

  const explicitlyDeniedView = useMemo(
    () => isExplicitCalendarPermissionDenied('hrm.events.view', user),
    [user]
  );
  const canCreate = useMemo(
    () => !explicitlyDeniedView && !isExplicitCalendarPermissionDenied('hrm.events.create', user),
    [explicitlyDeniedView, user]
  );
  const elevatedAccess = useMemo(() => hasElevatedCalendarAccess(user), [user]);

  // Dec 20 (visibleYear - 1) -> Jun 30 (visibleYear + 1) = 557 days (< 730d cap), fixing Jan edge-week Dec cutoff
  const { windowStartIso, windowEndIso } = useMemo(() => {
    const start = new Date(visibleYear - 1, 11, 20, 0, 0, 0, 0);
    const end = new Date(visibleYear + 1, 5, 30, 23, 59, 59, 999);
    return {
      windowStartIso: start.toISOString(),
      windowEndIso: end.toISOString(),
    };
  }, [visibleYear]);

  const eventsQuery = useQuery({
    queryKey: ['calendar-events', windowStartIso, windowEndIso],
    queryFn: () =>
      hrmsApi.getCalendarEvents({
        startDate: windowStartIso,
        endDate: windowEndIso,
      }),
    enabled: !explicitlyDeniedView,
    staleTime: 45_000,
    retry: 1,
  });

  const compositeQuery = useQuery({
    queryKey: ['calendar-composite-events', elevatedAccess, windowStartIso, windowEndIso],
    queryFn: () =>
      hrmsApi.getCompositeCalendarEvents(elevatedAccess, {
        startDate: windowStartIso,
        endDate: windowEndIso,
      }),
    enabled: !explicitlyDeniedView,
    staleTime: 60_000,
    retry: 1,
  });

  const categoriesQuery = useQuery({
    queryKey: ['calendar-categories'],
    queryFn: () => hrmsApi.getCalendarCategories(),
    enabled: !explicitlyDeniedView,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const externalProvidersQuery = useQuery({
    queryKey: ['calendar-external-sync-providers'],
    queryFn: () => hrmsApi.getExternalCalendarProviders(),
    enabled: !explicitlyDeniedView,
    staleTime: 2 * 60_000,
    retry: false,
  });

  const connectedExternalCount = useMemo(
    () => (externalProvidersQuery.data || []).filter((p) => p.connected).length,
    [externalProvidersQuery.data]
  );

  const allMergedEvents = useMemo(
    () => mergeCalendarEvents(eventsQuery.data || [], compositeQuery.data || []),
    [eventsQuery.data, compositeQuery.data]
  );

  const filteredEvents = useMemo(
    () =>
      allMergedEvents.filter((ev) =>
        eventMatchesFilters(ev, filters, user?.id || null, searchQuery)
      ),
    [allMergedEvents, filters, user?.id, searchQuery]
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventRecord[]>();
    for (const ev of filteredEvents) {
      const keys = expandEventDateKeys(ev, viewerTimeZone);
      for (const k of keys) {
        const list = map.get(k) || [];
        list.push(ev);
        map.set(k, list);
      }
    }
    return map;
  }, [filteredEvents, viewerTimeZone]);

  const categoryColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of categoriesQuery.data || []) {
      if (c?.name && c?.color) {
        map[c.name.toLowerCase()] = c.color;
      }
    }
    return map;
  }, [categoriesQuery.data]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(['Meetings', 'Training', 'Leave', 'Holidays', 'Birthdays', 'Events']);
    for (const c of categoriesQuery.data || []) {
      if (c?.name) set.add(normalizeCategoryBucket(c.name));
    }
    for (const ev of allMergedEvents) {
      if (ev?.category) set.add(normalizeCategoryBucket(ev.category, ev.sourceDomain));
    }
    return Array.from(set);
  }, [categoriesQuery.data, allMergedEvents]);

  const navigatePeriod = useCallback(
    (delta: -1 | 1) => {
      void impactLight();
      if (viewMode === 'year') {
        setVisibleYear((y) => y + delta);
        return;
      }
      if (viewMode === 'month') {
        const next = new Date(visibleYear, visibleMonth + delta, 1);
        setVisibleYear(next.getFullYear());
        setVisibleMonth(next.getMonth());
        setSelectedDateKey(
          `${next.getFullYear()}-${pad2(next.getMonth() + 1)}-01`
        );
        return;
      }
      if (viewMode === 'week') {
        const base = parseDateKey(selectedDateKey) || new Date();
        const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta * 7);
        const key = `${next.getFullYear()}-${pad2(next.getMonth() + 1)}-${pad2(next.getDate())}`;
        setSelectedDateKey(key);
        setVisibleYear(next.getFullYear());
        setVisibleMonth(next.getMonth());
        return;
      }
      if (viewMode === 'day') {
        const base = parseDateKey(selectedDateKey) || new Date();
        const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
        const key = `${next.getFullYear()}-${pad2(next.getMonth() + 1)}-${pad2(next.getDate())}`;
        setSelectedDateKey(key);
        setVisibleYear(next.getFullYear());
        setVisibleMonth(next.getMonth());
      }
    },
    [viewMode, visibleYear, visibleMonth, selectedDateKey]
  );

  const jumpToToday = useCallback(() => {
    void impactLight();
    const parsed = parseDateKey(todayKey) || new Date();
    setSelectedDateKey(todayKey);
    setVisibleYear(parsed.getFullYear());
    setVisibleMonth(parsed.getMonth());
  }, [todayKey]);

  const periodTitle = useMemo(() => {
    if (viewMode === 'year') return String(visibleYear);
    if (viewMode === 'day') return formatDayGroupHeader(selectedDateKey, todayKey);
    if (viewMode === 'week') {
      const days = buildWeekDays(parseDateKey(selectedDateKey) || new Date());
      const first = days[0];
      const last = days[6];
      if (!first || !last) return 'Week View';
      return `${first.key.slice(5)} → ${last.key.slice(5)}`;
    }
    return formatMonthYear(new Date(visibleYear, visibleMonth, 1));
  }, [viewMode, visibleYear, visibleMonth, selectedDateKey, todayKey]);

  const handleOpenCreate = useCallback(
    (dateKey?: string, startHour?: number) => {
      if (!canCreate) {
        showFloatingNotice({
          title: 'Permission Restricted',
          message: 'You do not have permission to create calendar events.',
          tone: 'warning',
        });
        return;
      }
      setSelectedCalendarEventCache(null);
      router.push({
        pathname: '/sheets/calendar-event-form',
        params: {
          mode: 'create',
          defaultDate: dateKey || selectedDateKey,
          ...(typeof startHour === 'number'
            ? { defaultStartTime: `${pad2(startHour)}:00`, defaultEndTime: `${pad2(Math.min(23, startHour + 1))}:00` }
            : {}),
        },
      });
    },
    [canCreate, router, selectedDateKey]
  );

  const handleOpenEvent = useCallback(
    (ev: CalendarEventRecord) => {
      setSelectedCalendarEventCache(ev);
      router.push({
        pathname: '/sheets/calendar-event-detail',
        params: { eventId: ev.id },
      });
    },
    [router]
  );

  const handleExportFeed = useCallback(
    async (format: 'ics' | 'google-csv') => {
      if (exportingIcs) return;
      setExportModalOpen(false);
      setExportingIcs(true);
      try {
        const qs = new URLSearchParams({
          startDate: windowStartIso,
          endDate: windowEndIso,
        });
        if (filters.category !== 'all') qs.set('category', filters.category);
        if (filters.status !== 'all') qs.set('status', filters.status);
        const isGoogle = format === 'google-csv';
        const res = await downloadAuthenticatedFile(
          isGoogle
            ? `/api/calendar/export/google-csv?${qs.toString()}`
            : `/api/calendar/export/ics?${qs.toString()}`,
          isGoogle
            ? `masterhrms-google-calendar-${visibleYear}.csv`
            : `masterhrms-calendar-${visibleYear}.ics`,
          isGoogle
            ? { mimeType: 'text/csv' }
            : { mimeType: 'text/calendar', uti: 'com.apple.ical.ics' }
        );
        if (!res.ok) {
          showFloatingNotice({
            title: 'Export Failed',
            message: res.error || (isGoogle ? 'Could not export Google Calendar CSV.' : 'Could not export calendar ICS feed.'),
            tone: 'danger',
          });
        }
      } finally {
        setExportingIcs(false);
      }
    },
    [exportingIcs, filters.category, filters.status, visibleYear, windowEndIso, windowStartIso]
  );

  const handleRefreshAll = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar-composite-events'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar-categories'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar-external-sync-providers'] }),
    ]);
  }, [queryClient]);

  const activeFilterCount = useMemo(() => countActiveCalendarFilters(filters), [filters]);

  const headerRightItems: HeaderToolbarItem[] = useMemo(() => {
    const items: HeaderToolbarItem[] = [
      {
        key: 'export-ics',
        icon: 'arrow.down.circle',
        accessibilityLabel: 'Export Calendar (.ics or Google Calendar CSV)',
        disabled: exportingIcs || explicitlyDeniedView,
        onPress: () => setExportModalOpen(true),
      },
      {
        key: 'filters',
        icon: 'slider.horizontal.3',
        accessibilityLabel: 'Filter Calendar Events',
        tintColor: activeFilterCount > 0 ? String(theme.brandPrimary) : undefined,
        onPress: () => setFilterModalOpen(true),
      },
    ];
    if (canCreate) {
      items.push({
        key: 'create',
        icon: 'plus',
        accessibilityLabel: 'Create Event',
        variant: 'prominent',
        onPress: () => handleOpenCreate(selectedDateKey),
      });
    }
    return items;
  }, [
    activeFilterCount,
    canCreate,
    explicitlyDeniedView,
    exportingIcs,
    handleOpenCreate,
    selectedDateKey,
    theme.brandPrimary,
  ]);

  const serverExplicitDeny =
    isCalendarExplicitDenyError(eventsQuery.error) ||
    isCalendarExplicitDenyError(compositeQuery.error);

  const isLoadingInitial =
    !explicitlyDeniedView &&
    eventsQuery.isLoading &&
    allMergedEvents.length === 0 &&
    !eventsQuery.error;

  const hasFatalError =
    !explicitlyDeniedView &&
    !serverExplicitDeny &&
    eventsQuery.isError &&
    allMergedEvents.length === 0;

  return (
    <View style={[styles.container, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen
        options={{
          title: 'Calendar',
        }}
      />
      <HeaderToolbar placement="right" items={headerRightItems} />

      <OfflineBanner />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={eventsQuery.isFetching || compositeQuery.isFetching}
            onRefresh={() => {
              void handleRefreshAll();
            }}
          />
        }
      >
        {explicitlyDeniedView || serverExplicitDeny ? (
          <AppCard padding={22} style={styles.denyCard}>
            <View style={[styles.denyIconBox, { backgroundColor: theme.bgDangerSoft }]}>
              <AppSymbol name="shield.alert" size={28} color={theme.danger} filled />
            </View>
            <AppText variant="cardTitle" style={{ textAlign: 'center' }}>
              Calendar Access Restricted
            </AppText>
            <AppText
              variant="body"
              color={theme.textSecondary}
              style={{ textAlign: 'center', marginTop: 4 }}
            >
              Your role permission policy explicitly denies calendar visibility (`hrm.events.view`). Contact your workspace administrator if you need access restored.
            </AppText>
          </AppCard>
        ) : (
          <>
            {/* Search & Viewer Timezone Strip */}
            <View style={styles.topControlsRow}>
              <View
                style={[
                  styles.searchWrap,
                  { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
                ]}
              >
                <AppSymbol name="magnifyingglass" size={16} color={theme.textMuted} />
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search events, rooms, hosts..."
                  placeholderTextColor={theme.textMuted}
                  style={[styles.searchInput, { color: theme.textPrimary }]}
                  returnKeyType="search"
                />
                {searchQuery ? (
                  <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                    <AppSymbol name="xmark.circle.fill" size={16} color={theme.textMuted} />
                  </Pressable>
                ) : null}
              </View>

              <View
                style={[
                  styles.tzPill,
                  { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
                ]}
              >
                <AppSymbol name="globe" size={14} color={theme.brandPrimary} />
                <AppText variant="captionSemiBold" numberOfLines={1} style={styles.tzPillText}>
                  {viewerTimeZone}
                </AppText>
              </View>
            </View>

            {/* Wave 6 Quick Actions: External Calendar Sync & Bulk .ics Import */}
            <View style={styles.quickActionsRow}>
              <Pressable
                onPress={() => {
                  void impactLight();
                  setExternalSyncOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Open External Calendar Sync"
                style={[
                  styles.quickActionBtn,
                  {
                    backgroundColor:
                      connectedExternalCount > 0 ? theme.bgBrandSoft : theme.bgSurface,
                    borderColor:
                      connectedExternalCount > 0 ? theme.brandPrimary : theme.borderSubtle,
                  },
                ]}
              >
                <AppSymbol
                  name="arrow.triangle.2.circlepath"
                  size={16}
                  color={connectedExternalCount > 0 ? theme.brandPrimary : theme.textPrimary}
                />
                <AppText
                  variant="captionSemiBold"
                  color={connectedExternalCount > 0 ? theme.brandPrimary : theme.textPrimary}
                  numberOfLines={1}
                >
                  {connectedExternalCount > 0 ? `Sync (${connectedExternalCount})` : 'Sync'}
                </AppText>
              </Pressable>

              {canCreate ? (
                <Pressable
                  onPress={() => {
                    void impactLight();
                    setIcsImportOpen(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Import ICS Calendar File"
                  style={[
                    styles.quickActionBtn,
                    {
                      backgroundColor: theme.bgSurface,
                      borderColor: theme.borderSubtle,
                    },
                  ]}
                >
                  <AppSymbol name="arrow.up.doc" size={16} color={theme.textPrimary} />
                  <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                    Import .ics
                  </AppText>
                </Pressable>
              ) : null}
            </View>

            {/* View Mode Segmented Switcher */}
            <SegmentedControl
              options={CALENDAR_VIEW_SEGMENTS}
              value={viewMode}
              onChange={(next) => {
                void impactLight();
                setViewMode(next);
              }}
              scrollable
            />

            {/* Date Navigation & Today Bar */}
            {viewMode !== 'all' ? (
              <AppCard padding={10} style={styles.navBarCard}>
                <View style={styles.navBarRow}>
                  <View style={styles.navArrowGroup}>
                    <Pressable
                      onPress={() => navigatePeriod(-1)}
                      accessibilityLabel="Previous period"
                      style={[styles.navIconBtn, { backgroundColor: theme.bgSurfaceAlt }]}
                    >
                      <AppSymbol name="arrow.left" size={18} color={theme.textPrimary} />
                    </Pressable>
                    <Pressable
                      onPress={() => navigatePeriod(1)}
                      accessibilityLabel="Next period"
                      style={[styles.navIconBtn, { backgroundColor: theme.bgSurfaceAlt }]}
                    >
                      <AppSymbol name="chevron.right" size={18} color={theme.textPrimary} />
                    </Pressable>
                  </View>

                  <AppText variant="cardTitle" numberOfLines={1} style={styles.periodLabel}>
                    {periodTitle}
                  </AppText>

                  <Pressable
                    onPress={jumpToToday}
                    style={[
                      styles.todayBtn,
                      { backgroundColor: theme.bgBrandSoft, borderColor: theme.brandPrimary },
                    ]}
                  >
                    <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                      Today
                    </AppText>
                  </Pressable>
                </View>
              </AppCard>
            ) : null}

            {/* Stale Cache Notice if background fetch failed with cached items */}
            {(eventsQuery.isError || compositeQuery.isError) && allMergedEvents.length > 0 ? (
              <AppCard
                padding={10}
                style={{ backgroundColor: theme.bgWarningSoft, borderColor: theme.warning }}
              >
                <View style={styles.staleRow}>
                  <AppSymbol name="exclamationmark.triangle" size={16} color={theme.warning} />
                  <AppText variant="caption" color={theme.textPrimary} style={{ flex: 1 }}>
                    Showing cached calendar items. Refresh when back online to sync latest changes.
                  </AppText>
                </View>
              </AppCard>
            ) : null}

            {/* Active Filter Summary Chip Row */}
            {activeFilterCount > 0 ? (
              <View style={styles.filterBannerRow}>
                <AppText variant="caption" color={theme.brandPrimary}>
                  {activeFilterCount} filter{activeFilterCount > 1 ? 's' : ''} active ({filteredEvents.length} shown)
                </AppText>
                <Pressable onPress={() => setFilters(INITIAL_CALENDAR_FILTERS)}>
                  <AppText variant="captionSemiBold" color={theme.danger}>
                    Reset
                  </AppText>
                </Pressable>
              </View>
            ) : null}

            {/* Main View Body */}
            {isLoadingInitial ? (
              <CalendarSkeleton />
            ) : hasFatalError ? (
              <ErrorState
                message={
                  eventsQuery.error instanceof Error
                    ? eventsQuery.error.message
                    : 'Unable to load calendar events.'
                }
                onRetry={() => {
                  void handleRefreshAll();
                }}
              />
            ) : viewMode === 'month' ? (
              <MonthViewPanel
                visibleYear={visibleYear}
                visibleMonth={visibleMonth}
                todayKey={todayKey}
                selectedDateKey={selectedDateKey}
                eventsByDate={eventsByDate}
                categoryColorMap={categoryColorMap}
                viewerTimeZone={viewerTimeZone}
                canCreate={canCreate}
                onSelectDate={(key) => {
                  setSelectedDateKey(key);
                  const d = parseDateKey(key);
                  if (d) {
                    setVisibleYear(d.getFullYear());
                    setVisibleMonth(d.getMonth());
                  }
                }}
                onPressEvent={handleOpenEvent}
                onCreateOnDay={handleOpenCreate}
              />
            ) : viewMode === 'week' ? (
              <WeekViewPanel
                selectedDateKey={selectedDateKey}
                todayKey={todayKey}
                eventsByDate={eventsByDate}
                categoryColorMap={categoryColorMap}
                viewerTimeZone={viewerTimeZone}
                canCreate={canCreate}
                onSelectDate={(key) => {
                  setSelectedDateKey(key);
                  const d = parseDateKey(key);
                  if (d) {
                    setVisibleYear(d.getFullYear());
                    setVisibleMonth(d.getMonth());
                  }
                }}
                onPressEvent={handleOpenEvent}
                onCreateOnDay={handleOpenCreate}
              />
            ) : viewMode === 'day' ? (
              <DayViewPanel
                selectedDateKey={selectedDateKey}
                todayKey={todayKey}
                eventsByDate={eventsByDate}
                categoryColorMap={categoryColorMap}
                viewerTimeZone={viewerTimeZone}
                canCreate={canCreate}
                onPressEvent={handleOpenEvent}
                onCreateOnDay={handleOpenCreate}
              />
            ) : viewMode === 'year' ? (
              <YearViewPanel
                visibleYear={visibleYear}
                todayKey={todayKey}
                events={filteredEvents}
                viewerTimeZone={viewerTimeZone}
                onSelectMonth={(monthIdx) => {
                  setVisibleMonth(monthIdx);
                  setSelectedDateKey(`${visibleYear}-${pad2(monthIdx + 1)}-01`);
                  setViewMode('month');
                }}
                onSelectDay={(dateKey) => {
                  setSelectedDateKey(dateKey);
                  const d = parseDateKey(dateKey);
                  if (d) {
                    setVisibleYear(d.getFullYear());
                    setVisibleMonth(d.getMonth());
                  }
                  setViewMode('day');
                }}
              />
            ) : (
              <AgendaListViewPanel
                events={filteredEvents}
                todayKey={todayKey}
                viewerTimeZone={viewerTimeZone}
                categoryColorMap={categoryColorMap}
                canCreate={canCreate}
                onPressEvent={handleOpenEvent}
                onCreateOnDay={handleOpenCreate}
              />
            )}
          </>
        )}
      </ScrollView>

      {canCreate && !explicitlyDeniedView && !serverExplicitDeny ? (
        <Pressable
          onPress={() => handleOpenCreate(selectedDateKey)}
          accessibilityRole="button"
          accessibilityLabel="Schedule new calendar event"
          style={[styles.fab, { backgroundColor: theme.brandPrimary }]}
        >
          <AppSymbol name="plus" size={24} color={theme.textOnBrand} />
        </Pressable>
      ) : null}

      <CalendarFilterModal
        visible={filterModalOpen}
        filters={filters}
        availableCategories={availableCategories}
        onChange={setFilters}
        onClose={() => setFilterModalOpen(false)}
      />

      <CalendarIcsImportSheet
        visible={icsImportOpen}
        viewerTimeZone={viewerTimeZone}
        availableCategories={availableCategories}
        onClose={() => setIcsImportOpen(false)}
      />

      <ExternalCalendarSyncSheet
        visible={externalSyncOpen}
        viewerTimeZone={viewerTimeZone}
        onClose={() => setExternalSyncOpen(false)}
      />

      <Modal
        visible={exportModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setExportModalOpen(false)}
      >
        <Pressable
          onPress={() => setExportModalOpen(false)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(15,23,42,0.45)',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              backgroundColor: theme.bgSurface,
              borderRadius: 16,
              padding: 18,
              gap: 12,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: theme.border,
            }}
          >
            <AppText variant="cardTitle">Export Calendar Schedule</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Choose `.ics` for iOS / Apple / Outlook Calendar or CSV for Android Google Calendar import.
            </AppText>
            <AppButton
              label="Apple / Outlook Calendar (.ics)"
              variant="primary"
              onPress={() => void handleExportFeed('ics')}
            />
            <AppButton
              label="Google Calendar CSV (Android Import)"
              variant="soft"
              onPress={() => void handleExportFeed('google-csv')}
            />
            <AppButton label="Cancel" variant="outline" onPress={() => setExportModalOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 96,
    gap: 12,
  },
  denyCard: {
    alignItems: 'center',
    gap: 10,
    marginTop: 24,
  },
  denyIconBox: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 8,
  },
  tzPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    minHeight: 42,
    maxWidth: 142,
  },
  tzPillText: {
    flexShrink: 1,
  },
  quickActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  navBarCard: {
    borderRadius: Radius.lg,
  },
  navBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  navArrowGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  navIconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 15,
  },
  todayBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  staleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
