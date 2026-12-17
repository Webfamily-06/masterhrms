# MASTERHRMS Calendar Stage E — Calendar Views Report

**Date:** 2026-12-17  
**Components:** `mobile-app/app/apps/calendar.tsx`, `mobile-app/components/calendar/calendar-views.tsx`, `mobile-app/components/calendar/calendar-filter-sheet.tsx`

---

## 1. Five Views Implemented

| View | Component | Verified Capabilities |
|---|---|---|
| **Day** | `DayViewPanel` | 24-hour vertical timeline (`60px/hr`), All-Day & multi-day top band, `todayKey` current-time indicator line, overlap column layout (`layoutOverlappingBlocks`), overnight continuation segments, empty-hour tap-to-create (`onCreateOnDay(selectedDateKey, hour)`). |
| **Week** | `WeekViewPanel` | Sunday–Saturday interactive 7-day header (`buildWeekDays`), All-Day / multi-day header rail across columns with `+N more` overflow indicator, horizontal-ready 24h hourly grid (`52px/hr`), timezone-aware slot placement (`getEventDaySlotMetrics`), overlap columns, current-time bar, tap-to-create & tap-to-view. |
| **Month** | `MonthViewPanel` | Weekday-aligned 35/42 cell grid (`buildMonthGrid`), event dots + visible `+N` overflow badge when a day has > 3 items, selected-day full agenda list + overflowing All-Day modal sheet (never hides events past item 3), Add button. |
| **Year** | `YearViewPanel` | 12-month heat-density grid (`buildYearMonthGrid`) across responsive 2-column phone / 3-column tablet grid; tapping any month switches to `Month` view, tapping any day switches to `Day` view on that exact date. |
| **List / Agenda** | `AgendaListViewPanel` | Chronologically grouped agenda sorted by `startDate`, formatted in `viewerTimeZone`, displaying category badges, recurring indicators, organizer/room info, RSVP pill, cancellation state, and incremental `Load More (+35)` pagination. |

## 2. Window Boundary & Filter Fixes

- **Dec/Jan Edge-Week Fix:** `CalendarAppScreen` shifted `windowStartIso` from `new Date(visibleYear, 0, 1)` to `new Date(visibleYear - 1, 11, 20, 0, 0, 0, 0)` (ending `visibleYear + 1` Jun 30 -> 557 days, safely within the 730-day backend cap), capturing previous-year December days visible in January week 1.
- **Midnight & Foreground Tick:** `todayKey` refreshes via a 60s interval and `AppState` foreground listener (`active`).
- **Search & Multi-Dimensional Filtering:** `CalendarFilterModal` filters across `status`, `visibility`, `participant` (`organized` vs `invited`), `sourceDomain`, `category`, and search text (`title`, `description`, `location`, `organizer`, `room`).
