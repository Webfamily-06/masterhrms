import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  canOverrideSchedulingConflicts,
  hasElevatedCalendarAccess,
  isCalendarExplicitDenyError,
  isCompositeReadOnlyEvent,
  isExplicitCalendarPermissionDenied,
  resolveCalendarDeepLink,
  validatePublicBookingForm,
} from '../utils/calendar.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, '..');

test('RBAC helpers enforce explicit DENY and restrict conflict override to authorized managers/HR/admins', () => {
  const employee = { role: 'employee', permissions: ['ess.profile.view', 'hrm.events.create'], deniedPermissions: [] };
  assert.equal(hasElevatedCalendarAccess(employee), false);
  assert.equal(canOverrideSchedulingConflicts(employee), false);

  const customHrViewer = { role: 'employee', permissions: ['hrm.events.view'], deniedPermissions: [] };
  assert.equal(hasElevatedCalendarAccess(customHrViewer), true);
  assert.equal(canOverrideSchedulingConflicts(customHrViewer), false);

  const manager = { role: 'manager', permissions: [], deniedPermissions: [] };
  assert.equal(canOverrideSchedulingConflicts(manager), true);

  const deniedHr = { role: 'hr_admin', permissions: [], deniedPermissions: ['hrm.events.view', 'hrm.events.manage'] };
  assert.equal(isExplicitCalendarPermissionDenied('hrm.events.view', deniedHr), true);
  assert.equal(hasElevatedCalendarAccess(deniedHr), false);
  assert.equal(canOverrideSchedulingConflicts(deniedHr), false);

  assert.equal(isCalendarExplicitDenyError({ status: 403, code: 'RBAC_EXPLICIT_DENY' }), true);
  assert.equal(isCompositeReadOnlyEvent({ sourceDomain: 'leave' }), true);
  assert.equal(isCompositeReadOnlyEvent({ sourceDomain: 'calendar' }), false);
});

test('validatePublicBookingForm validates date, slot format, name length, and email', () => {
  assert.deepEqual(
    validatePublicBookingForm({
      dateYmd: '2026-12-22',
      startTime: '14:30',
      inviteeName: 'Asha Menon',
      inviteeEmail: 'asha@example.com',
    }),
    {}
  );

  const errs = validatePublicBookingForm({
    dateYmd: 'invalid',
    startTime: '2:30 PM',
    inviteeName: 'A',
    inviteeEmail: 'bad-email',
  });
  assert.ok(errs.dateYmd);
  assert.ok(errs.startTime);
  assert.ok(errs.inviteeName);
  assert.ok(errs.inviteeEmail);
});

test('resolveCalendarDeepLink normalizes full URLs, custom schemes, and role-scoped meeting destinations', () => {
  assert.equal(
    resolveCalendarDeepLink('https://www.masterhrms.com/calendar?eventId=evt-99', false),
    '/apps/calendar?eventId=evt-99'
  );
  assert.equal(
    resolveCalendarDeepLink('masterhrms://calendar/events/evt-123', false),
    '/apps/calendar?eventId=evt-123'
  );
  assert.equal(resolveCalendarDeepLink('/hr/meetings', false), '/ess/meetings');
  assert.equal(resolveCalendarDeepLink('/hr/meetings', true), '/hr/meetings');
});

test('Realtime, Cold Push, Meetings, and Public Booking screens wire required Stage E guarantees', () => {
  const apiSrc = fs.readFileSync(path.join(mobileRoot, 'services/hrms-api.ts'), 'utf8');
  assert.equal(apiSrc.includes("code !== 'RBAC_EXPLICIT_DENY'"), true);
  assert.equal(apiSrc.includes('/api/calendar/public/bookings/'), true);
  assert.equal(apiSrc.includes('skipAuth: true'), true);

  const rtSrc = fs.readFileSync(path.join(mobileRoot, 'services/chat-realtime.ts'), 'utf8');
  for (const evt of [
    'calendar:reminder-due',
    'calendar:event-shared',
    'calendar:event-revoked',
    'calendar:event-unshared',
    'calendar:rsvp-updated',
    'calendar:event-updated',
    'calendar:event-cancelled',
    'calendar:event-deleted',
    'calendar:deleted',
    'calendar:synced',
    'leave:updated',
  ]) {
    assert.equal(rtSrc.includes(`'${evt}'`), true, `Missing ${evt} in SERVER_EVENTS`);
  }

  const providerSrc = fs.readFileSync(
    path.join(mobileRoot, 'components/chat/chat-realtime-provider.tsx'),
    'utf8'
  );
  assert.equal(providerSrc.includes("queryKey: ['calendar-events']"), true);
  assert.equal(providerSrc.includes("queryKey: ['ess-my-meetings']"), true);

  const layoutSrc = fs.readFileSync(path.join(mobileRoot, 'app/_layout.tsx'), 'utf8');
  assert.equal(layoutSrc.includes('name="book/[tenantId]/[slug]"'), true);
  assert.equal(layoutSrc.includes("pathname.startsWith('/book')"), false);
  assert.equal(layoutSrc.includes('pendingDeepLink'), true);

  const pushSrc = fs.readFileSync(path.join(mobileRoot, 'services/push-notifications.ts'), 'utf8');
  assert.equal(pushSrc.includes('setPendingDeepLink'), true);

  const bookingSrc = fs.readFileSync(
    path.join(mobileRoot, 'app/book/[tenantId]/[slug].tsx'),
    'utf8'
  );
  assert.equal(bookingSrc.includes('SLOT_ALREADY_BOOKED'), true);
  assert.equal(bookingSrc.includes('PROVIDER_NOT_CONFIGURED'), true);
  assert.equal(bookingSrc.includes('submitLockRef'), true);
});
