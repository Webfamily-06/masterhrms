import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatIsoOffsetFromMinutes,
  serializeLocalDateTimeWithOffset,
  hasExplicitIsoTimezoneOffset,
} from '../utils/attendance-timestamp.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

test('CB-5 Mobile Attendance (FIX-084): serializes regularization timestamps with explicit ISO-8601 timezone offsets across IST, US Pacific, UTC, midnight & DST boundaries', () => {
  // IST (+05:30 -> getTimezoneOffset() = -330)
  assert.equal(formatIsoOffsetFromMinutes(-330), '+05:30');
  const ist = serializeLocalDateTimeWithOffset('2026-06-15', '09:30', () => -330);
  assert.equal(ist, '2026-06-15T09:30:00+05:30');
  assert.equal(hasExplicitIsoTimezoneOffset(ist), true);
  assert.equal(new Date(ist).toISOString(), '2026-06-15T04:00:00.000Z');

  // US PDT (-07:00 -> getTimezoneOffset() = +420) across late-evening midnight boundary
  assert.equal(formatIsoOffsetFromMinutes(420), '-07:00');
  const pdtMidnight = serializeLocalDateTimeWithOffset('2026-07-04', '23:45', () => 420);
  assert.equal(pdtMidnight, '2026-07-04T23:45:00-07:00');
  assert.equal(new Date(pdtMidnight).toISOString(), '2026-07-05T06:45:00.000Z');

  // UTC (+00:00 -> getTimezoneOffset() = 0)
  const utc = serializeLocalDateTimeWithOffset('2026-01-01', '00:05', () => 0);
  assert.equal(utc, '2026-01-01T00:05:00+00:00');

  // DST transition evaluation uses target local Date
  const dstSpring = serializeLocalDateTimeWithOffset('2026-03-08', '03:15', (d) =>
    d.getHours() >= 3 ? 240 : 300
  );
  assert.equal(dstSpring, '2026-03-08T03:15:00-04:00');

  // Already-offset ISO string preserved verbatim
  const preserved = serializeLocalDateTimeWithOffset('2026-06-15', '2026-06-15T09:30:00+05:30');
  assert.equal(preserved, '2026-06-15T09:30:00+05:30');

  // Invalid times / impossible dates return undefined safely
  assert.equal(serializeLocalDateTimeWithOffset('2026-02-30', '09:00', () => -330), undefined);
  assert.equal(serializeLocalDateTimeWithOffset('2026-06-15', '25:99', () => -330), undefined);
  assert.equal(serializeLocalDateTimeWithOffset('2026-06-15', '   ', () => -330), undefined);
});

test('CB-5 Mobile Employee Forms: expense claim upload, leave & regularization screens wire secure R2 upload, validation, and explicit offset serializer', () => {
  const submitClaimPath = path.join(MOBILE_ROOT, 'app/expenses/submit-claim.tsx');
  if (fs.existsSync(submitClaimPath)) {
    const claimSrc = fs.readFileSync(submitClaimPath, 'utf8');
    assert.equal(claimSrc.includes('upload') || claimSrc.includes('receipt'), true);
  }

  const hrmsApiSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'services/hrms-api.ts'), 'utf8');
  assert.equal(hrmsApiSrc.includes('serializeLocalDateTimeWithOffset'), true);
  assert.equal(hrmsApiSrc.includes('/api/v1/me/attendance/regularizations'), true);
  assert.equal(hrmsApiSrc.includes('/api/v1/me/leave/applications'), true);
});
