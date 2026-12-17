"use client";

import React, { useMemo } from "react";
import Image from "next/image";
import {
  format,
  isSameMonth,
  isSameDay,
} from "date-fns";
import {
  Calendar as CalendarIcon,
  CheckSquare,
  Bell,
  Share2,
  Repeat,
  Plus,
  Clock,
  MapPin,
  Video,
  Ban,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { CsvIcon } from "@/components/ui/document-export-icons";
import { cn } from "@/lib/utils";
import {
  buildYearMonthGrid,
  formatDateLongInTimeZone,
  formatHourLabel,
  formatTimeInTimeZone,
  getDateKeyInTimeZone,
  getEventDaySlotMetrics,
  isEventOnDayInTimeZone,
  parseTimeMinutesInTimeZone,
} from "@/lib/calendar-helpers";
import {
  CalendarEventItem,
  CalendarViewMode,
  cleanCalendarText,
} from "./calendar-types";

interface CalendarGridViewsProps {
  viewMode: CalendarViewMode;
  currentDate: Date;
  todayDateStr: string;
  activeTimeZone: string;
  calendarDays: Date[];
  weekDays: Date[];
  filteredEvents: CalendarEventItem[];
  isLoading: boolean;
  onOpenDetails: (evt: CalendarEventItem) => void;
  onQuickCreateForDate: (date: Date, startHour?: number) => void;
  onSelectDateAndView: (date: Date, nextView: CalendarViewMode) => void;
  onExportCsv: () => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const WEEK_HOUR_HEIGHT = 48; // px per hour -> compact, scannable, full 24h grid
const DAY_HOUR_HEIGHT = 54;

function EventBadgeIcons({ evt }: { evt: CalendarEventItem }) {
  const isRecurring = Boolean(evt.isRecurringInstance || evt.recurringSeriesId || evt.recurrenceRule);
  return (
    <span className="inline-flex items-center gap-1 shrink-0">
      {evt.status === "cancelled" && <Ban className="size-2.5 opacity-90" aria-label="Cancelled" />}
      {isRecurring && <Repeat className="size-2.5 opacity-85" aria-label="Recurring event" />}
      {evt.isShared && <Share2 className="size-2.5 opacity-80" aria-label="Shared event" />}
      {evt.reminders && evt.reminders.length > 0 && (
        <Bell className="size-2.5 opacity-80" aria-label="Has reminder" />
      )}
    </span>
  );
}

function EventPill({
  evt,
  compact = false,
  activeTimeZone,
  onClick,
}: {
  evt: CalendarEventItem;
  compact?: boolean;
  activeTimeZone: string;
  onClick: (e: React.MouseEvent) => void;
}) {
  const isBirthday = evt.category?.toLowerCase() === "birthday" || evt.id.startsWith("birthday-");
  const isTodo = evt.sourceDomain === "todo" || evt.category?.toLowerCase() === "todo";
  const isCancelled = evt.status === "cancelled";

  return (
    <button
      type="button"
      data-testid="calendar-event-pill"
      onClick={onClick}
      className={cn(
        "w-full text-left px-1.5 py-0.5 rounded text-[10px] sm:text-[11px] font-medium truncate cursor-pointer shadow-2xs transition-transform hover:scale-[1.01] flex items-center justify-between gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isCancelled
          ? "bg-muted text-muted-foreground line-through border border-border/80"
          : evt.color || "bg-primary text-primary-foreground"
      )}
      title={`${cleanCalendarText(evt.title)} (${evt.category}${isCancelled ? " — Cancelled" : ""})`}
    >
      <span className="flex items-center gap-1 min-w-0 truncate">
        {isBirthday &&
          (evt.avatarUrl ? (
            <Image
              src={evt.avatarUrl}
              alt={evt.employeeName || cleanCalendarText(evt.title)}
              width={14}
              height={14}
              unoptimized
              className="size-3.5 rounded-full object-cover shrink-0 ring-1 ring-white/60"
            />
          ) : (
            <span className="size-3.5 rounded-full bg-white/30 text-[8px] font-bold flex items-center justify-center shrink-0">
              {evt.employeeInitials || "BD"}
            </span>
          ))}
        {isTodo && <CheckSquare className="size-3 shrink-0 opacity-90" />}
        {!compact && !evt.allDay && (
          <span className="opacity-85 text-[9px] shrink-0 hidden sm:inline">
            {formatTimeInTimeZone(evt.startDate, activeTimeZone)}
          </span>
        )}
        <span className={cn("truncate", evt.completed && "line-through opacity-80")}>
          {cleanCalendarText(evt.title)}
        </span>
      </span>
      <EventBadgeIcons evt={evt} />
    </button>
  );
}

export function CalendarGridViews({
  viewMode,
  currentDate,
  todayDateStr,
  activeTimeZone,
  calendarDays,
  weekDays,
  filteredEvents,
  isLoading,
  onOpenDetails,
  onQuickCreateForDate,
  onSelectDateAndView,
  onExportCsv,
}: CalendarGridViewsProps) {
  const yearGrid = useMemo(
    () => (viewMode === "Year" ? buildYearMonthGrid(currentDate.getFullYear(), filteredEvents, activeTimeZone) : []),
    [viewMode, currentDate, filteredEvents, activeTimeZone]
  );

  if (isLoading && filteredEvents.length === 0) {
    return (
      <div className="p-4 sm:p-6 space-y-3 flex-1 overflow-hidden" data-testid="calendar-loading-skeleton">
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={`hdr-${i}`} className="h-6 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 flex-1">
          {Array.from({ length: 28 }).map((_, i) => (
            <Skeleton key={`cell-${i}`} className="h-20 sm:h-24 w-full rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  /* ─── MONTH VIEW (with +N more popover overflow) ─── */
  if (viewMode === "Month") {
    return (
      <div className="flex-1 flex flex-col overflow-hidden" data-testid="calendar-view-month">
        <div className="grid grid-cols-7 border-b border-border bg-muted/20 text-center py-2 text-[10px] sm:text-[11px] font-bold text-muted-foreground uppercase shrink-0">
          <span><span className="hidden sm:inline">Sun</span><span className="sm:hidden">S</span></span>
          <span><span className="hidden sm:inline">Mon</span><span className="sm:hidden">M</span></span>
          <span><span className="hidden sm:inline">Tue</span><span className="sm:hidden">T</span></span>
          <span><span className="hidden sm:inline">Wed</span><span className="sm:hidden">W</span></span>
          <span><span className="hidden sm:inline">Thu</span><span className="sm:hidden">T</span></span>
          <span><span className="hidden sm:inline">Fri</span><span className="sm:hidden">F</span></span>
          <span><span className="hidden sm:inline">Sat</span><span className="sm:hidden">S</span></span>
        </div>

        <div className="grid grid-cols-7 auto-rows-fr flex-1 divide-x divide-y divide-border overflow-y-auto">
          {calendarDays.map((d, idx) => {
            const dayStr = format(d, "yyyy-MM-dd");
            const dayEvents = filteredEvents.filter((e) =>
              isEventOnDayInTimeZone(e, dayStr, activeTimeZone)
            );
            const inMonth = isSameMonth(d, currentDate);
            const isTodayDate = dayStr === todayDateStr || isSameDay(d, new Date());
            const maxVisible = 3;
            const visibleEvents = dayEvents.slice(0, maxVisible);
            const overflowCount = Math.max(0, dayEvents.length - maxVisible);

            return (
              <div
                key={idx}
                role="gridcell"
                tabIndex={0}
                aria-label={`${format(d, "MMMM d, yyyy")}, ${dayEvents.length} events`}
                onClick={() => onQuickCreateForDate(d)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onQuickCreateForDate(d);
                  }
                }}
                className={cn(
                  "min-h-[82px] sm:min-h-[110px] p-1 sm:p-1.5 flex flex-col justify-start transition-colors cursor-pointer hover:bg-muted/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                  !inMonth && "bg-muted/10 text-muted-foreground/60"
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectDateAndView(d, "Day");
                    }}
                    className={cn(
                      "size-5 sm:size-6 flex items-center justify-center text-[10px] sm:text-xs font-semibold rounded-full transition-colors hover:bg-muted",
                      isTodayDate ? "bg-primary text-primary-foreground font-bold hover:bg-primary/90" : "text-foreground"
                    )}
                    title={`Open ${format(d, "MMM d")} in Day view`}
                  >
                    {format(d, "d")}
                  </button>
                  {dayEvents.length > 0 && (
                    <span className="text-[9px] text-muted-foreground hidden md:inline">
                      {dayEvents.length}
                    </span>
                  )}
                </div>

                <div className="space-y-0.5 sm:space-y-1 flex-1 min-w-0">
                  {visibleEvents.map((evt) => (
                    <EventPill
                      key={`${evt.id}-${dayStr}`}
                      evt={evt}
                      compact
                      activeTimeZone={activeTimeZone}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDetails(evt);
                      }}
                    />
                  ))}

                  {overflowCount > 0 && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full text-left px-1.5 py-0.5 rounded text-[10px] font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                        >
                          +{overflowCount} more
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="start"
                        className="w-72 p-2.5 space-y-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-between border-b pb-1.5">
                          <span className="text-xs font-bold">{format(d, "EEE, MMM d")}</span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-6 text-[11px] px-2"
                            onClick={() => onSelectDateAndView(d, "Day")}
                          >
                            Day View
                          </Button>
                        </div>
                        <div className="space-y-1 max-h-56 overflow-y-auto">
                          {dayEvents.map((evt) => (
                            <EventPill
                              key={`${evt.id}-pop-${dayStr}`}
                              evt={evt}
                              activeTimeZone={activeTimeZone}
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenDetails(evt);
                              }}
                            />
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /* ─── WEEK VIEW (Hourly Timeline + All-Day Rail) ─── */
  if (viewMode === "Week") {
    const now = new Date();
    const nowMin = getDateKeyInTimeZone(now, activeTimeZone) === todayDateStr
      ? parseTimeMinutesInTimeZone(now, activeTimeZone)
      : null;

    return (
      <div className="flex-1 flex flex-col overflow-hidden" data-testid="calendar-view-week">
        <div className="overflow-auto flex-1">
          <div className="min-w-[760px]">
            {/* Sticky Day Headers */}
            <div className="sticky top-0 z-20 bg-card border-b border-border">
              <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] divide-x divide-border text-center">
                <div className="py-2 text-[10px] font-semibold text-muted-foreground flex items-center justify-center">
                  All Day
                </div>
                {weekDays.map((d) => {
                  const dayStr = format(d, "yyyy-MM-dd");
                  const isTodayDate = dayStr === todayDateStr || isSameDay(d, new Date());
                  const dayEvents = filteredEvents.filter((e) =>
                    isEventOnDayInTimeZone(e, dayStr, activeTimeZone)
                  );
                  const allDayEvts = dayEvents.filter(
                    (e) => getEventDaySlotMetrics(e, dayStr, activeTimeZone).isAllDayOrMultiDayHeader
                  );

                  return (
                    <div key={dayStr} className={cn("p-1.5", isTodayDate && "bg-primary/5")}>
                      <button
                        type="button"
                        onClick={() => onSelectDateAndView(d, "Day")}
                        className={cn(
                          "text-[11px] font-bold uppercase cursor-pointer hover:underline",
                          isTodayDate ? "text-primary" : "text-muted-foreground"
                        )}
                      >
                        {format(d, "EEE d")}
                      </button>
                      <div className="mt-1 space-y-0.5 max-h-16 overflow-y-auto">
                        {allDayEvts.map((evt) => (
                          <EventPill
                            key={`${evt.id}-wk-allday-${dayStr}`}
                            evt={evt}
                            compact
                            activeTimeZone={activeTimeZone}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenDetails(evt);
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 24-Hour Time Grid */}
            <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] divide-x divide-border relative">
              {/* Time Gutter */}
              <div className="bg-muted/10 select-none">
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    style={{ height: `${WEEK_HOUR_HEIGHT}px` }}
                    className="pr-2 pt-0.5 text-right text-[10px] font-medium text-muted-foreground border-b border-border/40"
                  >
                    {formatHourLabel(hour)}
                  </div>
                ))}
              </div>

              {/* 7 Day Columns */}
              {weekDays.map((d) => {
                const dayStr = format(d, "yyyy-MM-dd");
                const isTodayDate = dayStr === todayDateStr;
                const timedEvents = filteredEvents.filter((e) => {
                  if (!isEventOnDayInTimeZone(e, dayStr, activeTimeZone)) return false;
                  return !getEventDaySlotMetrics(e, dayStr, activeTimeZone).isAllDayOrMultiDayHeader;
                });

                return (
                  <div key={`col-${dayStr}`} className="relative">
                    {HOURS.map((hour) => (
                      <div
                        key={hour}
                        style={{ height: `${WEEK_HOUR_HEIGHT}px` }}
                        onClick={() => onQuickCreateForDate(d, hour)}
                        className="border-b border-border/40 hover:bg-muted/20 cursor-pointer transition-colors"
                        title={`Add event on ${format(d, "MMM d")} at ${formatHourLabel(hour)}`}
                      />
                    ))}

                    {isTodayDate && nowMin !== null && (
                      <div
                        aria-hidden="true"
                        style={{ top: `${(nowMin / 60) * WEEK_HOUR_HEIGHT}px` }}
                        className="absolute inset-x-0 border-t-2 border-rose-500 z-10 pointer-events-none"
                      />
                    )}

                    {timedEvents.map((evt, idx) => {
                      const metrics = getEventDaySlotMetrics(evt, dayStr, activeTimeZone);
                      const topPx = (metrics.startMinutes / 60) * WEEK_HOUR_HEIGHT;
                      const heightPx = Math.max(
                        24,
                        ((metrics.endMinutes - metrics.startMinutes) / 60) * WEEK_HOUR_HEIGHT
                      );
                      const isCancelled = evt.status === "cancelled";
                      const indentPx = (idx % 3) * 4;

                      return (
                        <button
                          key={`${evt.id}-wk-timed-${dayStr}`}
                          type="button"
                          data-testid="calendar-event-pill"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenDetails(evt);
                          }}
                          style={{
                            top: `${topPx}px`,
                            height: `${heightPx}px`,
                            left: `${4 + indentPx}px`,
                            right: "4px",
                          }}
                          className={cn(
                            "absolute z-10 rounded-md px-1.5 py-1 text-left text-[10px] shadow-xs overflow-hidden cursor-pointer border border-white/20 flex flex-col justify-start transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isCancelled
                              ? "bg-muted text-muted-foreground line-through border-border"
                              : evt.color || "bg-primary text-primary-foreground"
                          )}
                          title={`${cleanCalendarText(evt.title)} (${formatTimeInTimeZone(evt.startDate, activeTimeZone)})`}
                        >
                          <div className="flex items-center justify-between gap-1 font-semibold truncate">
                            <span className="truncate">{cleanCalendarText(evt.title)}</span>
                            <EventBadgeIcons evt={evt} />
                          </div>
                          {heightPx >= 36 && (
                            <span className="text-[9px] opacity-85 truncate">
                              {formatTimeInTimeZone(evt.startDate, activeTimeZone)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ─── DAY VIEW (Hourly Timeline + Full Metadata Cards) ─── */
  if (viewMode === "Day") {
    const dayStr = format(currentDate, "yyyy-MM-dd");
    const dayEvents = filteredEvents.filter((e) =>
      isEventOnDayInTimeZone(e, dayStr, activeTimeZone)
    );
    const allDayEvts = dayEvents.filter(
      (e) => getEventDaySlotMetrics(e, dayStr, activeTimeZone).isAllDayOrMultiDayHeader
    );
    const timedEvts = dayEvents.filter(
      (e) => !getEventDaySlotMetrics(e, dayStr, activeTimeZone).isAllDayOrMultiDayHeader
    );

    return (
      <div className="flex-1 flex flex-col overflow-hidden" data-testid="calendar-view-day">
        <div className="p-3 sm:px-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0 bg-card">
          <div>
            <h3 className="text-base sm:text-lg font-bold">{format(currentDate, "EEEE, MMMM d, yyyy")}</h3>
            <p className="text-xs text-muted-foreground">
              {dayEvents.length} {dayEvents.length === 1 ? "item" : "items"} scheduled ({activeTimeZone})
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs gap-1.5 self-start sm:self-auto cursor-pointer"
            onClick={() => onQuickCreateForDate(currentDate, 10)}
          >
            <Plus className="size-3.5" /> Add Event
          </Button>
        </div>

        {/* All-Day Banner */}
        {allDayEvts.length > 0 && (
          <div className="px-3 sm:px-6 py-2.5 border-b border-border bg-muted/15 space-y-1.5 shrink-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              All-Day & Multi-Day ({allDayEvts.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
              {allDayEvts.map((evt) => (
                <EventPill
                  key={`${evt.id}-day-allday`}
                  evt={evt}
                  activeTimeZone={activeTimeZone}
                  onClick={() => onOpenDetails(evt)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Hourly Day Grid */}
        <div className="flex-1 overflow-y-auto">
          {dayEvents.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground text-xs px-4">
              <CalendarIcon className="size-10 mx-auto mb-2 opacity-40 text-primary" />
              <p className="font-medium text-foreground">No events scheduled for this day.</p>
              <p className="mt-1">Click any hour slot below or use Add Event to create one.</p>
            </div>
          ) : null}

          <div className="grid grid-cols-[64px_1fr] divide-x divide-border relative">
            <div className="bg-muted/10 select-none">
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  style={{ height: `${DAY_HOUR_HEIGHT}px` }}
                  className="pr-2 pt-1 text-right text-[11px] font-medium text-muted-foreground border-b border-border/40"
                >
                  {formatHourLabel(hour)}
                </div>
              ))}
            </div>

            <div className="relative">
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  style={{ height: `${DAY_HOUR_HEIGHT}px` }}
                  onClick={() => onQuickCreateForDate(currentDate, hour)}
                  className="border-b border-border/40 hover:bg-muted/20 cursor-pointer transition-colors"
                  title={`Create event at ${formatHourLabel(hour)}`}
                />
              ))}

              {timedEvts.map((evt, idx) => {
                const metrics = getEventDaySlotMetrics(evt, dayStr, activeTimeZone);
                const topPx = (metrics.startMinutes / 60) * DAY_HOUR_HEIGHT;
                const heightPx = Math.max(
                  40,
                  ((metrics.endMinutes - metrics.startMinutes) / 60) * DAY_HOUR_HEIGHT
                );
                const isCancelled = evt.status === "cancelled";

                return (
                  <button
                    key={`${evt.id}-day-timed`}
                    type="button"
                    data-testid="calendar-event-pill"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenDetails(evt);
                    }}
                    style={{
                      top: `${topPx}px`,
                      height: `${heightPx}px`,
                      left: `${8 + (idx % 2) * 8}px`,
                      right: "10px",
                    }}
                    className={cn(
                      "absolute z-10 rounded-lg px-3 py-1.5 text-left shadow-xs border border-white/20 overflow-hidden cursor-pointer flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isCancelled
                        ? "bg-muted text-muted-foreground line-through border-border"
                        : evt.color || "bg-primary text-primary-foreground"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm truncate">
                        <span className="truncate">{cleanCalendarText(evt.title)}</span>
                        <EventBadgeIcons evt={evt} />
                      </div>
                      <div className="flex items-center gap-3 text-[10px] opacity-90 truncate mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" />
                          {formatTimeInTimeZone(evt.startDate, activeTimeZone)}
                          {evt.endDate ? ` – ${formatTimeInTimeZone(evt.endDate, activeTimeZone)}` : ""}
                        </span>
                        {evt.location && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="size-3" /> {evt.location}
                          </span>
                        )}
                        {evt.meetingLink && (
                          <span className="inline-flex items-center gap-1">
                            <Video className="size-3" /> Video
                          </span>
                        )}
                      </div>
                    </div>
                    <Badge variant="secondary" className="text-[10px] uppercase shrink-0">
                      {evt.category}
                    </Badge>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ─── YEAR VIEW (12-Month Enterprise Density Overview) ─── */
  if (viewMode === "Year") {
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ];
    return (
      <div className="flex-1 p-3 sm:p-5 overflow-y-auto" data-testid="calendar-view-year">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {yearGrid.map((month) => (
            <div
              key={month.monthIndex}
              className="border border-border rounded-xl p-3 bg-card shadow-2xs flex flex-col"
            >
              <button
                type="button"
                onClick={() =>
                  onSelectDateAndView(
                    new Date(currentDate.getFullYear(), month.monthIndex, 1),
                    "Month"
                  )
                }
                className="text-left text-xs font-bold text-foreground hover:text-primary mb-2 flex items-center justify-between cursor-pointer"
              >
                <span>{monthNames[month.monthIndex]}</span>
                <span className="text-[10px] text-muted-foreground font-medium">
                  {month.days.reduce((acc, d) => acc + d.eventCount, 0)} items
                </span>
              </button>

              <div className="grid grid-cols-7 gap-1 text-center text-[9px] text-muted-foreground font-semibold mb-1">
                <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[10px]">
                {month.days.map((cell) => {
                  if (!cell.inMonth) {
                    return <div key={cell.dateKey} className="h-6" />;
                  }
                  const isTodayCell = cell.dateKey === todayDateStr;
                  const cellDate = new Date(`${cell.dateKey}T12:00:00`);
                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => onSelectDateAndView(cellDate, "Day")}
                      className={cn(
                        "h-6 rounded flex flex-col items-center justify-center relative cursor-pointer transition-colors hover:bg-muted",
                        isTodayCell && "bg-primary text-primary-foreground font-bold hover:bg-primary/90",
                        !isTodayCell && cell.eventCount > 0 && "bg-primary/10 text-primary font-semibold"
                      )}
                      title={`${cell.dateKey}: ${cell.eventCount} events`}
                    >
                      <span>{cell.dayNumber}</span>
                      {cell.eventCount > 0 && !isTodayCell && (
                        <span className="size-1 rounded-full bg-primary absolute bottom-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  /* ─── LIST / AGENDA VIEW ─── */
  return (
    <div className="p-3 sm:p-6 overflow-y-auto space-y-2.5 sm:space-y-3 flex-1" data-testid="calendar-view-list">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
        <h4 className="font-bold text-sm text-foreground">
          Scheduled Events Agenda ({filteredEvents.length})
        </h4>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onExportCsv}
          className="text-xs gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <CsvIcon className="size-3.5" /> Export CSV
        </Button>
      </div>

      {filteredEvents.length === 0 ? (
        <div className="py-12 text-center text-muted-foreground text-xs">
          No calendar events match the current filters.
        </div>
      ) : (
        filteredEvents.map((evt) => {
          const isCancelled = evt.status === "cancelled";
          return (
            <button
              key={evt.id}
              type="button"
              data-testid="calendar-event-pill"
              onClick={() => onOpenDetails(evt)}
              className={cn(
                "w-full text-left p-3 rounded-xl border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-muted/30 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isCancelled && "opacity-70"
              )}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={cn("size-3 rounded-full shrink-0", evt.color?.split(" ")[0] || "bg-primary")} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h5 className={cn("font-semibold text-sm text-foreground truncate", isCancelled && "line-through")}>
                      {cleanCalendarText(evt.title)}
                    </h5>
                    <EventBadgeIcons evt={evt} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDateLongInTimeZone(evt.startDate, activeTimeZone)}
                    {evt.allDay ? " • All Day" : ` at ${formatTimeInTimeZone(evt.startDate, activeTimeZone)}`}
                    {!evt.allDay && evt.endDate ? ` – ${formatTimeInTimeZone(evt.endDate, activeTimeZone)}` : ""}
                    {evt.location ? ` • ${evt.location}` : ""}
                    {evt.organizerName ? ` • Organizer: ${evt.organizerName}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
                {evt.status && evt.status !== "confirmed" && (
                  <Badge
                    variant={evt.status === "cancelled" ? "destructive" : "secondary"}
                    className="text-[10px] capitalize"
                  >
                    {evt.status}
                  </Badge>
                )}
                <Badge variant="outline" className="text-[10px] capitalize">
                  {evt.category}
                </Badge>
              </div>
            </button>
          );
        })
      )}
    </div>
  );
}
