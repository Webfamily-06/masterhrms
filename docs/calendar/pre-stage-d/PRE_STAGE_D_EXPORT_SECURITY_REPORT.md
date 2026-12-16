# MasterHRMS Calendar — Pre-Stage D Export Security Report (`CAL-DEF-003`)

**Date:** 2026-12-16  
**Status:** FIXED LOCALLY & VERIFIED

---

## 1. Identified Vulnerabilities

1. **iCalendar (`.ics`) CRLF & Parameter Injection:**
   - Unsanitized `\r`/`\n` control sequences inside event titles, descriptions, `URL:`, `RRULE:`, `ORGANIZER:MAILTO:`, or property parameters could inject arbitrary iCalendar properties (such as forged `VALARM` triggers or malicious attendees).
   - Long unwrapped ICS content lines violated RFC 5545 line-folding requirements.
2. **Spreadsheet CSV Formula Injection:**
   - Leading formula trigger characters (`=`, `+`, `-`, `@`, `\t`, `\r`, `\n`) in exported Google Calendar CSV cells allowed client-side spreadsheet formula execution when opened in Excel or Google Sheets.

---

## 2. Implemented Remediation (`server/src/services/calendar-export.service.ts`)

- Added control-character stripping (`stripControlChars`) across single-line properties and parameters.
- Added `sanitizeIcsParamValue`, `sanitizeIcsUri`, `sanitizeIcsRrule`, and `sanitizeIcsEmail`:
  - Rejects non-`http(s)` / malformed URIs and strips all control characters from `URL:` lines.
  - Validates `RRULE:` tokens against strict RFC 5545 allow-lists and strips injection sequences.
  - Validates/sanitizes `ORGANIZER:MAILTO:` addresses and display-name parameters (`CN=...`).
- Implemented RFC 5545 compliant `foldIcsLine` folding at 75 octets using CRLF + single space continuation (`\r\n `).
- Neutralized CSV formula cells by prefixing leading `=`, `+`, `-`, `@`, `\t`, `\r`, `\n` (and whitespace-prefixed formula strings) with a leading single quote (`'`) prior to RFC 4180 CSV quoting.

---

## 3. Regression Verification

- `server/src/tests/calendar-pre-d-export-injection.test.ts` (2 test cases) confirms:
  - Embedded `\r\nBEGIN:VALARM...` payloads in titles, descriptions, locations, URLs, RRULEs, and organizer fields are stripped/escaped with zero injected iCalendar properties.
  - Formula payloads (`=CMD(...)`, `+1+1`, `-2+3`, `@SUM(1,1)`, `\t=1+1`) in CSV cells are neutralized safely.
