/**
 * FIX-084 (GAP-072): Explicit ISO-8601 Timezone Offset Serializer for Mobile Attendance Regularization.
 *
 * Ensures proposed check-in / check-out wall-clock times always carry an explicit numeric UTC offset
 * (e.g. `2026-06-15T09:30:00+05:30` or `2026-03-08T03:05:00-04:00`) calculated for the EXACT target
 * local date & hour — preventing UTC-server drift, midnight date shifts, and DST transition bugs.
 */

const EXPLICIT_ISO_OFFSET_RE = /(?:Z|[+-]\d{2}:\d{2})$/i;

/**
 * Formats JS `Date.prototype.getTimezoneOffset()` minutes (minutes WEST of UTC,
 * e.g. `-330` for IST `+05:30`, `+240` for EDT `-04:00`, `0` for UTC `+00:00`)
 * into an RFC-3339 / ISO-8601 offset string (`+HH:MM` or `-HH:MM`).
 */
export function formatIsoOffsetFromMinutes(offsetMinutesWest: number): string {
  if (!Number.isFinite(offsetMinutesWest)) return '+00:00';
  // Invert sign: JS getTimezoneOffset() is positive west of UTC and negative east of UTC
  const totalEastMinutes = Math.round(-offsetMinutesWest);
  const sign = totalEastMinutes >= 0 ? '+' : '-';
  const absMins = Math.abs(totalEastMinutes);
  const hours = String(Math.floor(absMins / 60)).padStart(2, '0');
  const mins = String(absMins % 60).padStart(2, '0');
  return `${sign}${hours}:${mins}`;
}

/**
 * Serializes a local calendar date (`YYYY-MM-DD`) and wall-clock time (`HH:mm`, `H:mm`, `HH:mm:ss`,
 * or naive/offset ISO-8601 string) into an unambiguous ISO-8601 timestamp with explicit TZ offset.
 *
 * @param dateStr Calendar date string (YYYY-MM-DD)
 * @param timeVal User-entered local time or ISO timestamp
 * @param getOffsetMinutesForLocalDate Optional override for deterministic unit tests (defaults to `d => d.getTimezoneOffset()`)
 */
export function serializeLocalDateTimeWithOffset(
  dateStr: string,
  timeVal?: string,
  getOffsetMinutesForLocalDate: (localDate: Date) => number = (d) => d.getTimezoneOffset()
): string | undefined {
  if (!timeVal || !timeVal.trim()) return undefined;
  const clean = timeVal.trim();

  // Already has explicit ISO-8601 offset (Z or ±HH:MM) — preserve exact instant
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(clean)) {
    return clean;
  }

  let y: number;
  let mo: number;
  let d: number;
  let hh: number;
  let mm: number;
  let ss = 0;

  // Naive ISO-8601 string without offset: YYYY-MM-DDTHH:mm(:ss)
  const naiveIso = /^(\d{4})-(\d{2})-(\d{2})T(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(clean);
  if (naiveIso) {
    y = Number(naiveIso[1]);
    mo = Number(naiveIso[2]);
    d = Number(naiveIso[3]);
    hh = Number(naiveIso[4]);
    mm = Number(naiveIso[5]);
    ss = naiveIso[6] ? Number(naiveIso[6]) : 0;
  } else {
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr || '').trim());
    const hmMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(clean);
    if (!dateMatch || !hmMatch) return undefined;
    y = Number(dateMatch[1]);
    mo = Number(dateMatch[2]);
    d = Number(dateMatch[3]);
    hh = Number(hmMatch[1]);
    mm = Number(hmMatch[2]);
    ss = hmMatch[3] ? Number(hmMatch[3]) : 0;
  }

  if (
    mo < 1 ||
    mo > 12 ||
    d < 1 ||
    d > 31 ||
    hh < 0 ||
    hh > 23 ||
    mm < 0 ||
    mm > 59 ||
    ss < 0 ||
    ss > 59
  ) {
    return undefined;
  }

  // Construct target local Date at the EXACT requested date & wall-clock time
  // so DST transitions and midnight boundaries evaluate the offset for THAT instant.
  const targetLocal = new Date(y, mo - 1, d, hh, mm, ss);
  if (
    Number.isNaN(targetLocal.getTime()) ||
    targetLocal.getFullYear() !== y ||
    targetLocal.getMonth() !== mo - 1 ||
    targetLocal.getDate() !== d
  ) {
    return undefined;
  }

  const offsetStr = formatIsoOffsetFromMinutes(getOffsetMinutesForLocalDate(targetLocal));
  const yStr = String(y).padStart(4, '0');
  const mStr = String(mo).padStart(2, '0');
  const dStr = String(d).padStart(2, '0');
  const hStr = String(hh).padStart(2, '0');
  const minStr = String(mm).padStart(2, '0');
  const sStr = String(ss).padStart(2, '0');

  return `${yStr}-${mStr}-${dStr}T${hStr}:${minStr}:${sStr}${offsetStr}`;
}

export function hasExplicitIsoTimezoneOffset(isoValue: string): boolean {
  return EXPLICIT_ISO_OFFSET_RE.test(String(isoValue || '').trim());
}
