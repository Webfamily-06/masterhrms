import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import type { CalendarEventRecord } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import {
  buildMonthGrid,
  buildWeekDays,
  buildYearMonthGrid,
  cleanCalendarText,
  formatDayGroupHeader,
  formatEventTimeRange,
  formatHourLabel,
  getCategoryMeta,
  getDateKeyInTimeZone,
  getEventDaySlotMetrics,
  parseDateKey,
  parseTimeMinutesInTimeZone,
  WEEKDAY_SHORT,
} from '@/utils/calendar';
import { impactLight } from '@/utils/haptics';
import { resolveEventAccentColor } from './calendar-types';

const HOURS = Array.from({ length: 24 }, (_, idx) => idx);
const DAY_HOUR_HEIGHT = 60;
const WEEK_HOUR_HEIGHT = 52;
const MONTH_NAMES_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function CalendarEventCompactRow({
  ev,
  viewerTimeZone,
  categoryColorMap,
  onPress,
}: {
  ev: CalendarEventRecord;
  viewerTimeZone: string;
  categoryColorMap: Record<string, string>;
  onPress: (ev: CalendarEventRecord) => void;
}) {
  const theme = useAppTheme();
  const accent = resolveEventAccentColor(ev, categoryColorMap);
  const meta = getCategoryMeta(ev.category, theme, ev.sourceDomain);
  const isCancelled = ev.status === 'cancelled';

  return (
    <Pressable
      onPress={() => {
        void impactLight();
        onPress(ev);
      }}
      style={({ pressed }) => [
        styles.eventCardRow,
        {
          backgroundColor: theme.bgSurface,
          borderColor: theme.borderSubtle,
          opacity: pressed ? 0.85 : isCancelled ? 0.65 : 1,
        },
      ]}
    >
      <View style={[styles.eventAccentBar, { backgroundColor: isCancelled ? theme.danger : accent }]} />
      <View style={styles.eventCardBody}>
        <View style={styles.eventTopLine}>
          <AppText
            variant="cardTitle"
            numberOfLines={1}
            style={[
              styles.eventTitleText,
              isCancelled ? { textDecorationLine: 'line-through' } : null,
            ]}
          >
            {cleanCalendarText(ev.title)}
          </AppText>
          {ev.recurrenceRule ? (
            <AppSymbol name="arrow.triangle.2.circlepath" size={14} color={theme.brandPrimary} />
          ) : null}
        </View>

        <View style={styles.eventMetaRow}>
          <AppText variant="captionSemiBold" color={theme.brandPrimary} tabular>
            {formatEventTimeRange(ev, viewerTimeZone)}
          </AppText>
          <View style={[styles.catBadge, { backgroundColor: `${accent}18` }]}>
            <AppText variant="micro" color={accent}>
              {meta.label}
            </AppText>
          </View>
          {isCancelled ? (
            <View style={[styles.catBadge, { backgroundColor: theme.bgDangerSoft }]}>
              <AppText variant="micro" color={theme.danger}>
                Cancelled
              </AppText>
            </View>
          ) : null}
          {ev.userRsvp && ev.userRsvp !== 'pending' ? (
            <View style={[styles.catBadge, { backgroundColor: theme.bgInfoSoft }]}>
              <AppText variant="micro" color={theme.accentInfo}>
                RSVP: {ev.userRsvp}
              </AppText>
            </View>
          ) : null}
        </View>

        {ev.room?.name || ev.location || ev.organizerName ? (
          <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
            {[ev.room?.name || ev.location, ev.organizerName ? `Host: ${ev.organizerName}` : '']
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        ) : null}
      </View>
      <AppSymbol name="chevron.right" size={16} color={theme.textMuted} />
    </Pressable>
  );
}

interface PositionedBlock<T> {
  item: T;
  startMinutes: number;
  endMinutes: number;
  column: number;
  columns: number;
}

function layoutOverlappingBlocks(
  items: {
    ev: CalendarEventRecord;
    startMinutes: number;
    endMinutes: number;
  }[]
): PositionedBlock<CalendarEventRecord>[] {
  const sorted = [...items].sort(
    (a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes
  );
  const clusters: {
    ev: CalendarEventRecord;
    startMinutes: number;
    endMinutes: number;
    column: number;
  }[][] = [];
  let currentCluster: {
    ev: CalendarEventRecord;
    startMinutes: number;
    endMinutes: number;
    column: number;
  }[] = [];
  let clusterMaxEnd = -1;

  for (const item of sorted) {
    if (currentCluster.length === 0 || item.startMinutes < clusterMaxEnd) {
      currentCluster.push({ ...item, column: 0 });
      clusterMaxEnd = Math.max(clusterMaxEnd, item.endMinutes);
    } else {
      clusters.push(currentCluster);
      currentCluster = [{ ...item, column: 0 }];
      clusterMaxEnd = item.endMinutes;
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster);

  const output: PositionedBlock<CalendarEventRecord>[] = [];
  for (const cluster of clusters) {
    const colEnds: number[] = [];
    for (const block of cluster) {
      let colIdx = colEnds.findIndex((endMin) => endMin <= block.startMinutes);
      if (colIdx === -1) {
        colIdx = colEnds.length;
        colEnds.push(block.endMinutes);
      } else {
        colEnds[colIdx] = block.endMinutes;
      }
      block.column = colIdx;
    }
    const cols = Math.max(1, colEnds.length);
    for (const block of cluster) {
      output.push({
        item: block.ev,
        startMinutes: block.startMinutes,
        endMinutes: block.endMinutes,
        column: block.column,
        columns: cols,
      });
    }
  }
  return output;
}

// ── 1. Month View (overflow +N + Full Selected-Day Sheet/Agenda) ───────────
export function MonthViewPanel({
  visibleYear,
  visibleMonth,
  todayKey,
  selectedDateKey,
  eventsByDate,
  categoryColorMap,
  viewerTimeZone,
  canCreate,
  onSelectDate,
  onPressEvent,
  onCreateOnDay,
}: {
  visibleYear: number;
  visibleMonth: number;
  todayKey: string;
  selectedDateKey: string;
  eventsByDate: Map<string, CalendarEventRecord[]>;
  categoryColorMap: Record<string, string>;
  viewerTimeZone: string;
  canCreate: boolean;
  onSelectDate: (dateKey: string) => void;
  onPressEvent: (ev: CalendarEventRecord) => void;
  onCreateOnDay: (dateKey: string, startHour?: number) => void;
}) {
  const theme = useAppTheme();
  const [dayOverflowOpen, setDayOverflowOpen] = useState(false);

  const gridCells = useMemo(
    () => buildMonthGrid(visibleYear, visibleMonth),
    [visibleYear, visibleMonth]
  );

  const selectedDayEvents = useMemo(
    () => eventsByDate.get(selectedDateKey) || [],
    [eventsByDate, selectedDateKey]
  );

  return (
    <View style={styles.viewSection}>
      <AppCard padding={10} style={styles.monthCard}>
        <View style={styles.weekdayHeaderRow}>
          {WEEKDAY_SHORT.map((dayName) => (
            <View key={dayName} style={styles.weekdayHeaderCell}>
              <AppText variant="micro" color={theme.textMuted}>
                {dayName}
              </AppText>
            </View>
          ))}
        </View>

        <View style={styles.monthGridWrap}>
          {gridCells.map((cell) => {
            const cellEvents = eventsByDate.get(cell.key) || [];
            const isSelected = cell.key === selectedDateKey;
            const isToday = cell.key === todayKey;
            const visibleDots = cellEvents.slice(0, 3);
            const overflowCount = Math.max(0, cellEvents.length - 3);

            return (
              <Pressable
                key={cell.key}
                onPress={() => {
                  void impactLight();
                  onSelectDate(cell.key);
                  if (cellEvents.length > 3) {
                    setDayOverflowOpen(true);
                  }
                }}
                style={[
                  styles.monthCell,
                  isSelected
                    ? { backgroundColor: theme.bgBrandSoft, borderColor: theme.brandPrimary, borderWidth: 1.5 }
                    : isToday
                      ? { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border, borderWidth: 1 }
                      : null,
                ]}
              >
                <AppText
                  variant="bodySemiBold"
                  tabular
                  color={
                    isSelected
                      ? theme.brandPrimary
                      : isToday
                        ? theme.brandPrimary
                        : cell.inCurrentMonth
                          ? theme.textPrimary
                          : theme.textMuted
                  }
                  style={{ opacity: cell.inCurrentMonth ? 1 : 0.45 }}
                >
                  {cell.dayNum}
                </AppText>

                <View style={styles.dotsRow}>
                  {visibleDots.map((ev) => (
                    <View
                      key={ev.id}
                      style={[
                        styles.dot,
                        { backgroundColor: resolveEventAccentColor(ev, categoryColorMap) },
                      ]}
                    />
                  ))}
                  {overflowCount > 0 ? (
                    <AppText variant="micro" color={theme.brandPrimary} style={styles.overflowTxt}>
                      +{overflowCount}
                    </AppText>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </AppCard>

      <View style={styles.selectedDayHeader}>
        <View style={styles.selectedDayCopy}>
          <AppText variant="cardTitle">{formatDayGroupHeader(selectedDateKey, todayKey)}</AppText>
          <AppText variant="caption" color={theme.textMuted}>
            {selectedDayEvents.length === 0
              ? 'No scheduled items'
              : `${selectedDayEvents.length} item${selectedDayEvents.length > 1 ? 's' : ''}`}
          </AppText>
        </View>
        <View style={styles.selectedDayActions}>
          {selectedDayEvents.length > 3 ? (
            <AppButton
              label="All"
              variant="soft"
              onPress={() => setDayOverflowOpen(true)}
            />
          ) : null}
          {canCreate ? (
            <AppButton
              label="Add"
              variant="primary"
              icon={<AppSymbol name="plus" size={14} color={theme.textOnBrand} />}
              onPress={() => onCreateOnDay(selectedDateKey)}
            />
          ) : null}
        </View>
      </View>

      {selectedDayEvents.length === 0 ? (
        <EmptyState
          title="Clear Schedule"
          message="No events scheduled for this day."
          compact
          actionLabel={canCreate ? 'Schedule Event' : undefined}
          onAction={canCreate ? () => onCreateOnDay(selectedDateKey) : undefined}
        />
      ) : (
        <View style={styles.eventsListGap}>
          {selectedDayEvents.map((ev) => (
            <CalendarEventCompactRow
              key={`${selectedDateKey}-${ev.id}`}
              ev={ev}
              viewerTimeZone={viewerTimeZone}
              categoryColorMap={categoryColorMap}
              onPress={onPressEvent}
            />
          ))}
        </View>
      )}

      <Modal
        visible={dayOverflowOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDayOverflowOpen(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]}
          onPress={() => setDayOverflowOpen(false)}
        >
          <Pressable
            style={[
              styles.daySheet,
              { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHeader}>
              <AppText variant="cardTitle">{formatDayGroupHeader(selectedDateKey, todayKey)}</AppText>
              <Pressable onPress={() => setDayOverflowOpen(false)} hitSlop={8}>
                <AppSymbol name="xmark.circle.fill" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              <View style={styles.eventsListGap}>
                {selectedDayEvents.map((ev) => (
                  <CalendarEventCompactRow
                    key={`modal-${ev.id}`}
                    ev={ev}
                    viewerTimeZone={viewerTimeZone}
                    categoryColorMap={categoryColorMap}
                    onPress={(item) => {
                      setDayOverflowOpen(false);
                      onPressEvent(item);
                    }}
                  />
                ))}
              </View>
            </ScrollView>
            {canCreate ? (
              <AppButton
                label="Add Event On This Day"
                variant="primary"
                onPress={() => {
                  setDayOverflowOpen(false);
                  onCreateOnDay(selectedDateKey);
                }}
                style={{ marginTop: 12 }}
              />
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

// ── 2. Week View (7-Day Timeline + All-Day Band + Current-Time Bar) ────────
export function WeekViewPanel({
  selectedDateKey,
  todayKey,
  eventsByDate,
  categoryColorMap,
  viewerTimeZone,
  canCreate,
  onSelectDate,
  onPressEvent,
  onCreateOnDay,
}: {
  selectedDateKey: string;
  todayKey: string;
  eventsByDate: Map<string, CalendarEventRecord[]>;
  categoryColorMap: Record<string, string>;
  viewerTimeZone: string;
  canCreate: boolean;
  onSelectDate: (dateKey: string) => void;
  onPressEvent: (ev: CalendarEventRecord) => void;
  onCreateOnDay: (dateKey: string, startHour?: number) => void;
}) {
  const theme = useAppTheme();
  const { width } = useWindowDimensions();

  const weekDays = useMemo(() => {
    const anchor = parseDateKey(selectedDateKey) || new Date();
    return buildWeekDays(anchor);
  }, [selectedDateKey]);

  const isWide = width >= 760;
  const colWidth = isWide ? Math.max(88, Math.floor((width - 108) / 7)) : 104;
  const gridTotalWidth = colWidth * 7;

  const nowMinutes = useMemo(
    () => parseTimeMinutesInTimeZone(new Date(), viewerTimeZone),
    [viewerTimeZone]
  );

  return (
    <View style={styles.viewSection}>
      <AppCard padding={8}>
        {/* Interactive 7-day strip */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            <View style={{ flexDirection: 'row', marginLeft: 52 }}>
              {weekDays.map((day) => {
                const isSelected = day.key === selectedDateKey;
                const isToday = day.key === todayKey;
                const dayCount = (eventsByDate.get(day.key) || []).length;
                return (
                  <Pressable
                    key={day.key}
                    onPress={() => {
                      void impactLight();
                      onSelectDate(day.key);
                    }}
                    style={[
                      styles.weekDayColHeader,
                      {
                        width: colWidth,
                        backgroundColor: isSelected ? theme.bgBrandSoft : 'transparent',
                        borderColor: isSelected ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={isToday ? theme.brandPrimary : theme.textMuted}>
                      {day.dayShort}
                    </AppText>
                    <AppText
                      variant="cardTitle"
                      tabular
                      color={isSelected || isToday ? theme.brandPrimary : theme.textPrimary}
                    >
                      {day.dayNum}
                    </AppText>
                    <AppText variant="micro" color={theme.textMuted}>
                      {dayCount > 0 ? `${dayCount} ev` : '—'}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            {/* All-Day / Multi-Day Header Rail */}
            <View style={[styles.weekAllDayRow, { borderColor: theme.borderSubtle }]}>
              <View style={styles.hourGutterCell}>
                <AppText variant="micro" color={theme.textMuted}>
                  ALL DAY
                </AppText>
              </View>
              <View style={{ flexDirection: 'row', width: gridTotalWidth }}>
                {weekDays.map((day) => {
                  const list = (eventsByDate.get(day.key) || []).filter(
                    (ev) => getEventDaySlotMetrics(ev, day.key, viewerTimeZone).isAllDayOrMultiDayHeader
                  );
                  return (
                    <View
                      key={`ad-${day.key}`}
                      style={[
                        styles.weekAllDayCell,
                        { width: colWidth, borderLeftColor: theme.borderSubtle },
                      ]}
                    >
                      {list.slice(0, 2).map((ev) => {
                        const accent = resolveEventAccentColor(ev, categoryColorMap);
                        return (
                          <Pressable
                            key={ev.id}
                            onPress={() => onPressEvent(ev)}
                            style={[styles.allDayMiniPill, { backgroundColor: `${accent}24`, borderColor: accent }]}
                          >
                            <AppText variant="micro" color={accent} numberOfLines={1}>
                              {cleanCalendarText(ev.title)}
                            </AppText>
                          </Pressable>
                        );
                      })}
                      {list.length > 2 ? (
                        <AppText variant="micro" color={theme.brandPrimary}>
                          +{list.length - 2} more
                        </AppText>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </View>

            {/* 24h Hourly Grid */}
            <ScrollView style={{ maxHeight: 520 }} nestedScrollEnabled showsVerticalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', height: HOURS.length * WEEK_HOUR_HEIGHT }}>
                <View style={{ width: 52 }}>
                  {HOURS.map((h) => (
                    <View key={h} style={[styles.hourGutterCell, { height: WEEK_HOUR_HEIGHT }]}>
                      <AppText variant="micro" color={theme.textMuted} tabular>
                        {formatHourLabel(h)}
                      </AppText>
                    </View>
                  ))}
                </View>

                <View style={{ flexDirection: 'row', width: gridTotalWidth }}>
                  {weekDays.map((day) => {
                    const dayEvents = eventsByDate.get(day.key) || [];
                    const timedInputs = dayEvents
                      .map((ev) => {
                        const slot = getEventDaySlotMetrics(ev, day.key, viewerTimeZone);
                        if (slot.isAllDayOrMultiDayHeader) return null;
                        return { ev, startMinutes: slot.startMinutes, endMinutes: slot.endMinutes };
                      })
                      .filter(Boolean) as { ev: CalendarEventRecord; startMinutes: number; endMinutes: number }[];
                    const positioned = layoutOverlappingBlocks(timedInputs);
                    const isToday = day.key === todayKey;

                    return (
                      <View
                        key={`col-${day.key}`}
                        style={[
                          styles.weekDayTimelineCol,
                          {
                            width: colWidth,
                            height: HOURS.length * WEEK_HOUR_HEIGHT,
                            borderLeftColor: theme.borderSubtle,
                          },
                        ]}
                      >
                        {HOURS.map((h) => (
                          <Pressable
                            key={`${day.key}-${h}`}
                            disabled={!canCreate}
                            onPress={() => onCreateOnDay(day.key, h)}
                            style={[
                              styles.hourGridSlot,
                              { height: WEEK_HOUR_HEIGHT, borderBottomColor: theme.borderSubtle },
                            ]}
                          />
                        ))}

                        {isToday ? (
                          <View
                            pointerEvents="none"
                            style={[
                              styles.nowLine,
                              {
                                top: (nowMinutes / 60) * WEEK_HOUR_HEIGHT,
                                backgroundColor: theme.danger,
                              },
                            ]}
                          />
                        ) : null}

                        {positioned.map((blk) => {
                          const accent = resolveEventAccentColor(blk.item, categoryColorMap);
                          const top = (blk.startMinutes / 60) * WEEK_HOUR_HEIGHT;
                          const heightPx = Math.max(
                            22,
                            ((blk.endMinutes - blk.startMinutes) / 60) * WEEK_HOUR_HEIGHT - 2
                          );
                          const colPct = 100 / blk.columns;
                          const leftPct = blk.column * colPct;
                          return (
                            <Pressable
                              key={`wblk-${day.key}-${blk.item.id}`}
                              onPress={() => onPressEvent(blk.item)}
                              style={[
                                styles.timedBlock,
                                {
                                  top,
                                  height: heightPx,
                                  left: `${leftPct}%`,
                                  width: `${Math.max(20, colPct - 2)}%`,
                                  backgroundColor: `${accent}24`,
                                  borderLeftColor: accent,
                                },
                              ]}
                            >
                              <AppText variant="micro" color={theme.textPrimary} numberOfLines={1}>
                                {cleanCalendarText(blk.item.title)}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </View>
                    );
                  })}
                </View>
              </View>
            </ScrollView>
          </View>
        </ScrollView>
      </AppCard>
    </View>
  );
}

// ── 3. Day View (24h Vertical Timeline + All-Day Rail + Tap-to-Create) ─────
export function DayViewPanel({
  selectedDateKey,
  todayKey,
  eventsByDate,
  categoryColorMap,
  viewerTimeZone,
  canCreate,
  onPressEvent,
  onCreateOnDay,
}: {
  selectedDateKey: string;
  todayKey: string;
  eventsByDate: Map<string, CalendarEventRecord[]>;
  categoryColorMap: Record<string, string>;
  viewerTimeZone: string;
  canCreate: boolean;
  onPressEvent: (ev: CalendarEventRecord) => void;
  onCreateOnDay: (dateKey: string, startHour?: number) => void;
}) {
  const theme = useAppTheme();
  const dayEvents = useMemo(
    () => eventsByDate.get(selectedDateKey) || [],
    [eventsByDate, selectedDateKey]
  );

  const allDayEvents = useMemo(
    () =>
      dayEvents.filter(
        (ev) => getEventDaySlotMetrics(ev, selectedDateKey, viewerTimeZone).isAllDayOrMultiDayHeader
      ),
    [dayEvents, selectedDateKey, viewerTimeZone]
  );

  const positioned = useMemo(() => {
    const list = dayEvents
      .map((ev) => {
        const slot = getEventDaySlotMetrics(ev, selectedDateKey, viewerTimeZone);
        if (slot.isAllDayOrMultiDayHeader) return null;
        return { ev, startMinutes: slot.startMinutes, endMinutes: slot.endMinutes };
      })
      .filter(Boolean) as { ev: CalendarEventRecord; startMinutes: number; endMinutes: number }[];
    return layoutOverlappingBlocks(list);
  }, [dayEvents, selectedDateKey, viewerTimeZone]);

  const nowMinutes = useMemo(
    () => parseTimeMinutesInTimeZone(new Date(), viewerTimeZone),
    [viewerTimeZone]
  );
  const isToday = selectedDateKey === todayKey;

  return (
    <View style={styles.viewSection}>
      <AppCard padding={12}>
        <View style={styles.selectedDayHeader}>
          <View>
            <AppText variant="cardTitle">{formatDayGroupHeader(selectedDateKey, todayKey)}</AppText>
            <AppText variant="caption" color={theme.textMuted}>
              {dayEvents.length} scheduled item{dayEvents.length === 1 ? '' : 's'} ({viewerTimeZone})
            </AppText>
          </View>
          {canCreate ? (
            <AppButton
              label="Schedule"
              variant="primary"
              icon={<AppSymbol name="plus" size={14} color={theme.textOnBrand} />}
              onPress={() => onCreateOnDay(selectedDateKey)}
            />
          ) : null}
        </View>

        {allDayEvents.length > 0 ? (
          <View style={[styles.allDayBand, { borderColor: theme.borderSubtle, backgroundColor: theme.bgSurfaceAlt }]}>
            <AppText variant="micro" color={theme.textMuted} style={{ marginBottom: 6 }}>
              ALL DAY & MULTI-DAY
            </AppText>
            <View style={styles.eventsListGap}>
              {allDayEvents.map((ev) => (
                <CalendarEventCompactRow
                  key={`day-ad-${ev.id}`}
                  ev={ev}
                  viewerTimeZone={viewerTimeZone}
                  categoryColorMap={categoryColorMap}
                  onPress={onPressEvent}
                />
              ))}
            </View>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', marginTop: 10, height: HOURS.length * DAY_HOUR_HEIGHT }}>
          <View style={{ width: 54 }}>
            {HOURS.map((h) => (
              <View key={h} style={[styles.hourGutterCell, { height: DAY_HOUR_HEIGHT }]}>
                <AppText variant="micro" color={theme.textMuted} tabular>
                  {formatHourLabel(h)}
                </AppText>
              </View>
            ))}
          </View>

          <View style={{ flex: 1, position: 'relative', borderLeftWidth: 1, borderLeftColor: theme.borderSubtle }}>
            {HOURS.map((h) => (
              <Pressable
                key={`day-slot-${h}`}
                disabled={!canCreate}
                onPress={() => {
                  void impactLight();
                  onCreateOnDay(selectedDateKey, h);
                }}
                style={[
                  styles.hourGridSlot,
                  { height: DAY_HOUR_HEIGHT, borderBottomColor: theme.borderSubtle },
                ]}
              >
                {canCreate ? (
                  <AppText variant="micro" color={theme.textMuted} style={{ opacity: 0.45, paddingLeft: 8 }}>
                    +
                  </AppText>
                ) : null}
              </Pressable>
            ))}

            {isToday ? (
              <View
                pointerEvents="none"
                style={[
                  styles.nowLine,
                  { top: (nowMinutes / 60) * DAY_HOUR_HEIGHT, backgroundColor: theme.danger },
                ]}
              />
            ) : null}

            {positioned.map((blk) => {
              const accent = resolveEventAccentColor(blk.item, categoryColorMap);
              const top = (blk.startMinutes / 60) * DAY_HOUR_HEIGHT;
              const heightPx = Math.max(
                28,
                ((blk.endMinutes - blk.startMinutes) / 60) * DAY_HOUR_HEIGHT - 2
              );
              const colPct = 100 / blk.columns;
              const leftPct = blk.column * colPct;
              const isCancelled = blk.item.status === 'cancelled';

              return (
                <Pressable
                  key={`dblk-${blk.item.id}`}
                  onPress={() => {
                    void impactLight();
                    onPressEvent(blk.item);
                  }}
                  style={[
                    styles.timedBlock,
                    {
                      top,
                      height: heightPx,
                      left: `${leftPct}%`,
                      width: `${Math.max(24, colPct - 1.5)}%`,
                      backgroundColor: `${accent}22`,
                      borderLeftColor: isCancelled ? theme.danger : accent,
                    },
                  ]}
                >
                  <AppText
                    variant="captionSemiBold"
                    color={theme.textPrimary}
                    numberOfLines={1}
                    style={isCancelled ? { textDecorationLine: 'line-through' } : undefined}
                  >
                    {cleanCalendarText(blk.item.title)}
                  </AppText>
                  <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                    {formatEventTimeRange(blk.item, viewerTimeZone)}
                    {blk.item.room?.name ? ` · ${blk.item.room.name}` : ''}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      </AppCard>
    </View>
  );
}

// ── 4. Year View (12-Month Heat Grid + Drilldown) ─────────────────────────
export function YearViewPanel({
  visibleYear,
  todayKey,
  events,
  viewerTimeZone,
  onSelectMonth,
  onSelectDay,
}: {
  visibleYear: number;
  todayKey: string;
  events: CalendarEventRecord[];
  viewerTimeZone: string;
  onSelectMonth: (monthIndex: number) => void;
  onSelectDay: (dateKey: string) => void;
}) {
  const theme = useAppTheme();
  const { width } = useWindowDimensions();
  const cols = width >= 720 ? 3 : 2;
  const yearMonths = useMemo(
    () => buildYearMonthGrid(visibleYear, events, viewerTimeZone),
    [visibleYear, events, viewerTimeZone]
  );

  return (
    <View style={[styles.yearGrid, { flexDirection: 'row', flexWrap: 'wrap' }]}>
      {yearMonths.map((month) => {
        const monthCount = month.days.reduce((sum, d) => sum + d.eventCount, 0);
        return (
          <View key={month.monthIndex} style={{ width: `${100 / cols}%`, padding: 4 }}>
            <AppCard padding={10}>
              <Pressable
                onPress={() => {
                  void impactLight();
                  onSelectMonth(month.monthIndex);
                }}
                style={styles.yearMonthHeader}
              >
                <AppText variant="cardTitle">{MONTH_NAMES_SHORT[month.monthIndex]}</AppText>
                {monthCount > 0 ? (
                  <View style={[styles.catBadge, { backgroundColor: theme.bgBrandSoft }]}>
                    <AppText variant="micro" color={theme.brandPrimary} tabular>
                      {monthCount}
                    </AppText>
                  </View>
                ) : null}
              </Pressable>

              <View style={styles.yearMiniGrid}>
                {month.days.map((d) => {
                  if (!d.inMonth) {
                    return <View key={d.dateKey} style={styles.yearMiniDayCell} />;
                  }
                  const isToday = d.dateKey === todayKey;
                  const busyBg =
                    d.eventCount >= 3
                      ? theme.brandPrimary
                      : d.eventCount > 0
                        ? theme.bgBrandSoft
                        : 'transparent';
                  const busyColor =
                    d.eventCount >= 3
                      ? theme.textOnBrand
                      : d.eventCount > 0
                        ? theme.brandPrimary
                        : theme.textPrimary;

                  return (
                    <Pressable
                      key={d.dateKey}
                      onPress={() => {
                        void impactLight();
                        onSelectDay(d.dateKey);
                      }}
                      style={[
                        styles.yearMiniDayCell,
                        {
                          backgroundColor: busyBg,
                          borderColor: isToday ? theme.brandPrimary : 'transparent',
                          borderWidth: isToday ? 1.5 : 0,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={busyColor} tabular>
                        {d.dayNumber}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </AppCard>
          </View>
        );
      })}
    </View>
  );
}

// ── 5. List / Agenda View (Chronological Grouped + Load More) ──────────────
export function AgendaListViewPanel({
  events,
  todayKey,
  viewerTimeZone,
  categoryColorMap,
  canCreate,
  onPressEvent,
  onCreateOnDay,
}: {
  events: CalendarEventRecord[];
  todayKey: string;
  viewerTimeZone: string;
  categoryColorMap: Record<string, string>;
  canCreate: boolean;
  onPressEvent: (ev: CalendarEventRecord) => void;
  onCreateOnDay: (dateKey: string) => void;
}) {
  const [limit, setLimit] = useState(35);

  const grouped = useMemo(() => {
    const sorted = [...events].sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
    );
    const sliced = sorted.slice(0, limit);
    const map = new Map<string, CalendarEventRecord[]>();
    for (const ev of sliced) {
      const k = getDateKeyInTimeZone(ev.startDate, viewerTimeZone, ev.allDay);
      const bucket = map.get(k) || [];
      bucket.push(ev);
      map.set(k, bucket);
    }
    return {
      groups: Array.from(map.entries()),
      totalCount: sorted.length,
      showingCount: sliced.length,
    };
  }, [events, limit, viewerTimeZone]);

  if (grouped.totalCount === 0) {
    return (
      <EmptyState
        title="No Events Match"
        message="Adjust search or active calendar filters, or schedule a new event."
        actionLabel={canCreate ? 'Create Event' : undefined}
        onAction={canCreate ? () => onCreateOnDay(todayKey) : undefined}
      />
    );
  }

  return (
    <View style={styles.viewSection}>
      {grouped.groups.map(([dateKey, items]) => (
        <View key={dateKey} style={styles.agendaGroup}>
          <AppText variant="captionSemiBold" style={{ marginBottom: 6 }}>
            {formatDayGroupHeader(dateKey, todayKey)}
          </AppText>
          <View style={styles.eventsListGap}>
            {items.map((ev) => (
              <CalendarEventCompactRow
                key={`agg-${dateKey}-${ev.id}`}
                ev={ev}
                viewerTimeZone={viewerTimeZone}
                categoryColorMap={categoryColorMap}
                onPress={onPressEvent}
              />
            ))}
          </View>
        </View>
      ))}

      {grouped.showingCount < grouped.totalCount ? (
        <AppButton
          label={`Load More (${grouped.totalCount - grouped.showingCount} remaining)`}
          variant="outline"
          onPress={() => setLimit((prev) => prev + 35)}
          style={{ marginTop: 12 }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  viewSection: {
    gap: 12,
  },
  monthCard: {
    borderRadius: Radius.xl,
  },
  weekdayHeaderRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekdayHeaderCell: {
    width: '14.285%',
    alignItems: 'center',
    paddingVertical: 4,
  },
  monthGridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  monthCell: {
    width: '14.285%',
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 6,
    paddingHorizontal: 2,
    borderRadius: Radius.md,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  overflowTxt: {
    fontSize: 9,
    fontWeight: '700',
  },
  selectedDayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  selectedDayCopy: {
    flex: 1,
    gap: 2,
  },
  selectedDayActions: {
    flexDirection: 'row',
    gap: 8,
  },
  eventsListGap: {
    gap: 8,
  },
  eventCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  eventAccentBar: {
    width: 4,
    alignSelf: 'stretch',
    borderRadius: 4,
  },
  eventCardBody: {
    flex: 1,
    gap: 4,
  },
  eventTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  eventTitleText: {
    flex: 1,
    fontSize: 15,
  },
  eventMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  catBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  daySheet: {
    maxHeight: '82%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: 16,
    paddingBottom: 28,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  weekDayColHeader: {
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
  },
  weekAllDayRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    paddingVertical: 4,
  },
  weekAllDayCell: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 3,
    gap: 3,
    minHeight: 28,
  },
  allDayMiniPill: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  hourGutterCell: {
    width: 52,
    alignItems: 'flex-end',
    paddingRight: 8,
    paddingTop: 4,
  },
  weekDayTimelineCol: {
    position: 'relative',
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  hourGridSlot: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    justifyContent: 'flex-start',
  },
  nowLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    zIndex: 5,
  },
  timedBlock: {
    position: 'absolute',
    borderLeftWidth: 3,
    borderRadius: Radius.sm,
    paddingHorizontal: 5,
    paddingVertical: 3,
    overflow: 'hidden',
    zIndex: 3,
  },
  allDayBand: {
    marginTop: 10,
    padding: 10,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  yearGrid: {
    marginHorizontal: -4,
  },
  yearMonthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  yearMiniGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  yearMiniDayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  agendaGroup: {
    marginBottom: 14,
  },
});
