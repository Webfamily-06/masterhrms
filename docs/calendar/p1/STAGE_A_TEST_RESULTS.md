# MasterHRMS Calendar P1 — Stage A Test Execution Results

**Date:** 2026-12-16  
**Environment:** Local Windows workspace (`C:\Users\TSV Global Solutions\Documents\hrms\server`), Vitest `v2.1.9`, TypeScript `tsc`  
**Post-Final-Edit Verification Run:** Task `task-8821` (Exit Code `0`)

---

## 1. Command Execution Summary

| Check | Command Executed | Exit Code | Result |
|---|---|---|---|
| **P0 Regression + Stage A Targeted Run** | `.\node_modules\.bin\vitest.cmd run src\tests\calendar-p1-stage-a.test.ts src\tests\calendar-p0.test.ts` | `0` | **`2 passed (2)` files, `30 passed (30)` tests** (`calendar-p0.test.ts` `17/17`, `calendar-p1-stage-a.test.ts` `13/13`) |
| **Server TypeScript Check** | `npx tsc --noEmit` | `0` | **0 errors** |
| **Server Production Emit (`dist`)** | `npx tsc` + `Copy-Item "src\lib\password-worker.cjs" "dist\lib\password-worker.cjs" -Force` | `0` | **`SERVER_DIST_OK`** |
| **Full Server Vitest Suite (Sequential)** | `.\node_modules\.bin\vitest.cmd run --passWithNoTests --no-file-parallelism` | `0` | **`9 passed (9)` test files, `76 passed (76)` tests**, `0` failed, `0` skipped (`21.71s`) |

---

## 2. Full Server Test File Breakdown (76/76 Passed)

| Test File | Passed | Total | Status |
|---|---|---|---|
| `src/tests/calendar-p0.test.ts` | 17 | 17 | **PASS (P0 Non-Regression)** |
| `src/tests/calendar-p1-stage-a.test.ts` | 13 | 13 | **PASS (Stage A New Suite)** |
| `src/tests/microsoft-graph-mail.test.ts` | 8 | 8 | **PASS** |
| `src/tests/mail-credential-crypto.test.ts` | 10 | 10 | **PASS** |
| `src/tests/gmail-tls-mail.test.ts` | 5 | 5 | **PASS** |
| `src/tests/mail-module-features.test.ts` | 9 | 9 | **PASS** |
| `src/tests/icloud-mail-publish.test.ts` | 5 | 5 | **PASS** |
| `src/tests/mail-oauth.test.ts` | 3 | 3 | **PASS** |
| `src/tests/mailbox-enterprise.test.ts` | 6 | 6 | **PASS** |
| **Total** | **76** | **76** | **PASS (0 failed, 0 skipped)** |

---

## 3. Mandatory Stage A Test Case Mapping (`src/tests/calendar-p1-stage-a.test.ts`)

1. **`Asia/Kolkata` timezone conversion:** Verifies `2026-12-16 09:30 IST -> 2026-12-16T04:00:00.000Z`, `2026-12-16 01:15 IST -> 2026-12-15T19:45:00.000Z` with `formatDateKeyInTimeZone === "2026-12-16"` and offset `+19800000ms`.
2. **`UTC` timezone conversion:** Verifies `2026-06-15 14:45 UTC -> 2026-06-15T14:45:00.000Z` and offset `0ms`.
3. **`America/New_York` DST transition:** Verifies Spring-Forward `2026-03-07 09:00 EST (14:00Z)` -> `2026-03-08 09:00 EDT (13:00Z)`, spring-forward skipped `02:30 -> 03:30 EDT`, and Fall-Back `2026-11-01 09:00 EST (14:00Z)`.
4. **`America/Los_Angeles` timezone conversion:** Verifies `2026-12-15 20:00 PST -> 2026-12-16T04:00:00.000Z` preserves local date key `"2026-12-15"`, and summer `PDT` `09:00 -> 16:00Z`.
5. **Invalid IANA timezone input:** Verifies `""`, `"Mars/Olympus_Mons"`, `"Invalid/Zone"`, `"+05:30"`, `null` fail `isValidIanaTimezone`, fall back safely in `normalizeIanaTimezone`/`resolveEffectiveTimezone`, and `BookingConferencingService.saveBookingType` rejects `"Mars/Phobos"` with `INVALID_TIMEZONE` (`statusCode: 400`).
6. **Weekly recurrence preserving `09:00` local wall-clock across DST (`America/New_York`):** Verifies `FREQ=WEEKLY;COUNT=5` across `2026-03-02..2026-03-30` shifts UTC from `14:00Z` to `13:00Z` so local wall-clock remains `09:00` in both `expandSeries` and `previewOccurrences`.
7. **Monthly & Yearly recurrence boundaries:** Verifies `MONTHLY` Jan 31 -> Feb 28 -> Mar 31 -> Apr 30 in `Asia/Kolkata` and `YEARLY` Feb 29 leap year `2024..2028` (`2024-02-29`, `2025-02-28`, `2026-02-28`, `2027-02-28`, `2028-02-29`) at `09:00 America/New_York`.
8. **Recurrence exception attachment without duplicate occurrences (`expandSeries`):** Verifies exact ISO exception, legacy local-date fallback exception, duplicate exception ID suppression, and `<!--META:...-->` stripping.
9. **Recurrence exception non-duplication (`GET /api/calendar/events` HTTP route):** Verifies an in-window recurring series + in-window exception row renders the exception (`exc-dec14`) **once** (`toHaveLength(1)`), removes base `master-1`, and retains `organizerName`.
10. **Multi-day all-day ICS export & date-only Holiday export:** Verifies Dec 16–18 IST all-day event exports `DTSTART;VALUE=DATE:20261216` / `DTEND;VALUE=DATE:20261219`, Holiday exports `20261225`–`20261226`, `X-WR-TIMEZONE` matches options/event TZ, and `<!--META:...-->` is stripped.
11. **UTC-negative timezone all-day & CSV export:** Verifies `America/New_York` single-day (`20261216`–`20261217`) and exclusive-end 2-day (`20261216`–`20261218`) `VALUE=DATE` bounds plus `America/Los_Angeles` Google CSV local formatting (`12/15/2026`, `08:00 PM`).
12. **`BookingConferencingService` shared timezone utilities & tenant default:** Verifies omitted booking timezone defaults to `Tenant.timezone` (`America/New_York`), DST Sunday slot generation starts `2026-03-08T13:00:00.000Z`, and public booking `.ics` emits `X-WR-TIMEZONE:Europe/London`.
13. **Booking appointment ICS DST & BST offset:** Verified `2026-07-08 09:00 Europe/London -> 2026-07-08T08:00:00.000Z` in `bookAppointment`.
