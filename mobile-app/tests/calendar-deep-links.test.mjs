import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveCalendarDeepLink } from '../utils/calendar.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, '..');

test('maps calendar and meetings web URLs to registered Expo Router screens', () => {
  assert.equal(resolveCalendarDeepLink('/hr/calendar', true), '/apps/calendar');
  assert.equal(resolveCalendarDeepLink('/me/calendar?date=2026-07-01', false), '/apps/calendar?date=2026-07-01');
  assert.equal(resolveCalendarDeepLink('/me/meetings', false), '/ess/meetings');
  assert.equal(resolveCalendarDeepLink('/hr/meetings', true), '/hr/meetings');
  assert.equal(resolveCalendarDeepLink('/hr/meetings', false), '/ess/meetings');
});

test('_layout.tsx protects /sheets routes behind auth guard', () => {
  const layoutSrc = fs.readFileSync(path.join(mobileRoot, 'app/_layout.tsx'), 'utf8');
  assert.equal(layoutSrc.includes("pathname.startsWith('/sheets')"), true);
});

test('push-notifications.ts and notifications center route calendar deep links through resolveCalendarDeepLink', () => {
  const pushSrc = fs.readFileSync(path.join(mobileRoot, 'services/push-notifications.ts'), 'utf8');
  const notifSrc = fs.readFileSync(
    path.join(mobileRoot, 'components/notifications/reanimated-notifications-center.tsx'),
    'utf8'
  );
  assert.equal(pushSrc.includes('resolveCalendarDeepLink'), true);
  assert.equal(notifSrc.includes('resolveCalendarDeepLink'), true);
});
