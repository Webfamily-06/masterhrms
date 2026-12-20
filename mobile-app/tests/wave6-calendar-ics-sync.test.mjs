import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  estimateUtf8ByteLength,
  formatByteSizeLabel,
  formatExternalSyncResultSummary,
  formatExternalSyncTimestamp,
  formatIcsImportSummaryText,
  getConferencingReadinessDisplay,
  getExternalSyncProviderState,
  getMeetingLinkProviderLabel,
  mapExternalSyncErrorMessage,
  mapIcsImportErrorMessage,
  MAX_ICS_CLIENT_BYTES,
  MAX_ICS_EVENTS_CLIENT_CAP,
  normalizeIcsImportSummary,
  resolveConferencingReadiness,
  validateIcsContentClient,
  validateIosCaldavConnectInput,
} from '../utils/calendar-wave6-helpers.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

test('validateIcsContentClient enforces RFC 5545 structure, 2 MB byte cap, and 500 event limit', () => {
  const empty = validateIcsContentClient('   ');
  assert.equal(empty.valid, false);
  assert.equal(empty.code, 'EMPTY_ICS');

  const noCal = validateIcsContentClient('BEGIN:VEVENT\nSUMMARY:Orphan\nEND:VEVENT');
  assert.equal(noCal.valid, false);
  assert.equal(noCal.code, 'INVALID_ICS_FORMAT');

  const noEvent = validateIcsContentClient('BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR');
  assert.equal(noEvent.valid, false);
  assert.equal(noEvent.code, 'INVALID_ICS_FORMAT');

  const validIcs = [
    '\uFEFFBEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'UID:evt-1@masterhrms.com',
    'SUMMARY:Sprint Planning',
    'DTSTART:20261221T090000Z',
    'DTEND:20261221T100000Z',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:evt-2@masterhrms.com',
    'SUMMARY:Retrospective',
    'DTSTART:20261222T150000Z',
    'DTEND:20261222T160000Z',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const validRes = validateIcsContentClient(validIcs);
  assert.equal(validRes.valid, true);
  assert.equal(validRes.eventCountEstimate, 2);
  assert.ok(validRes.byteLength > 0);

  const tooManyEvents =
    'BEGIN:VCALENDAR\n' +
    Array.from({ length: MAX_ICS_EVENTS_CLIENT_CAP + 1 }, (_, i) => `BEGIN:VEVENT\nUID:${i}\nEND:VEVENT`).join('\n') +
    '\nEND:VCALENDAR';
  const capRes = validateIcsContentClient(tooManyEvents);
  assert.equal(capRes.valid, false);
  assert.equal(capRes.code, 'ICS_EVENT_LIMIT_EXCEEDED');
  assert.equal(capRes.eventCountEstimate, 501);

  const oversized = 'BEGIN:VCALENDAR\n' + 'A'.repeat(MAX_ICS_CLIENT_BYTES + 16) + '\nEND:VCALENDAR';
  const sizeRes = validateIcsContentClient(oversized);
  assert.equal(sizeRes.valid, false);
  assert.equal(sizeRes.code, 'ICS_PAYLOAD_TOO_LARGE');

  assert.equal(estimateUtf8ByteLength('hello'), 5);
  assert.equal(estimateUtf8ByteLength('₹'), 3);
  assert.equal(formatByteSizeLabel(512), '512 B');
  assert.equal(formatByteSizeLabel(2048), '2.0 KB');
  assert.equal(formatByteSizeLabel(2 * 1024 * 1024), '2.00 MB');
});

test('ICS summary normalization, formatting, and error mapping handle dryRun and real imports', () => {
  const normalized = normalizeIcsImportSummary({
    totalParsed: 10,
    imported: 0,
    wouldImport: 7,
    skippedDuplicates: 2,
    skippedInvalid: 1,
    errors: [{ index: 4, uid: 'bad-uid', reason: 'Missing DTSTART' }],
  });
  assert.equal(normalized.totalParsed, 10);
  assert.equal(normalized.wouldImport, 7);
  assert.equal(normalized.errors.length, 1);

  assert.equal(
    formatIcsImportSummaryText({ dryRun: true, summary: normalized }),
    'Preview: 7 events ready to import · 2 duplicates skipped · 1 invalid skipped'
  );

  assert.equal(
    formatIcsImportSummaryText({
      dryRun: false,
      summary: {
        totalParsed: 1,
        imported: 1,
        wouldImport: 1,
        skippedDuplicates: 0,
        skippedInvalid: 0,
        errors: [],
      },
    }),
    'Imported 1 event'
  );

  assert.match(
    mapIcsImportErrorMessage({ status: 413, code: 'ICS_PAYLOAD_TOO_LARGE' }),
    /2 MB/
  );
  assert.match(
    mapIcsImportErrorMessage({ status: 400, code: 'ICS_EVENT_LIMIT_EXCEEDED' }),
    /500 events/
  );
  assert.match(
    mapIcsImportErrorMessage({ status: 403, code: 'RBAC_EXPLICIT_DENY' }),
    /explicitly denies/i
  );
});

test('getExternalSyncProviderState maps honest Wave 6 statuses without fabricating connections', () => {
  const notEntitled = getExternalSyncProviderState({
    provider: 'google',
    addonSlug: 'google-calendar',
    entitled: false,
    oauthConfigured: true,
    connected: false,
    accountEmail: null,
    lastSyncAt: null,
    lastError: null,
    status: 'not_entitled',
  });
  assert.equal(notEntitled.badgeLabel, 'Add-on Required');
  assert.equal(notEntitled.canConnect, false);
  assert.equal(notEntitled.canSync, false);

  const unconfiguredOAuth = getExternalSyncProviderState({
    provider: 'outlook',
    addonSlug: 'outlook-calendar',
    entitled: true,
    oauthConfigured: false,
    connected: false,
    accountEmail: null,
    lastSyncAt: null,
    lastError: null,
    status: 'not_configured',
  });
  assert.equal(unconfiguredOAuth.badgeLabel, 'Provider Not Configured');
  assert.equal(unconfiguredOAuth.tone, 'warning');
  assert.equal(unconfiguredOAuth.canConnect, false);
  assert.equal(unconfiguredOAuth.canSync, false);

  // iOS CalDAV does not use OAuth client config — entitled + disconnected must allow CalDAV connect
  const iosReadyToConnect = getExternalSyncProviderState({
    provider: 'ios',
    addonSlug: 'ios-calendar',
    entitled: true,
    oauthConfigured: false,
    connected: false,
    accountEmail: null,
    lastSyncAt: null,
    lastError: null,
    status: 'not_connected',
  });
  assert.equal(iosReadyToConnect.badgeLabel, 'Not Connected');
  assert.equal(iosReadyToConnect.canConnect, true);
  assert.equal(iosReadyToConnect.canSync, false);

  const needsReconnect = getExternalSyncProviderState({
    provider: 'google',
    addonSlug: 'google-calendar',
    entitled: true,
    oauthConfigured: true,
    connected: true,
    accountEmail: 'alex@acme.com',
    lastSyncAt: '2026-12-20T10:00:00.000Z',
    lastError: 'Refresh token revoked',
    status: 'needs_reconnect',
  });
  assert.equal(needsReconnect.badgeLabel, 'Reconnect Required');
  assert.equal(needsReconnect.tone, 'danger');
  assert.equal(needsReconnect.canConnect, true);
  assert.equal(needsReconnect.canSync, false);
  assert.equal(needsReconnect.canDisconnect, true);

  const connected = getExternalSyncProviderState({
    provider: 'google',
    addonSlug: 'google-calendar',
    entitled: true,
    oauthConfigured: true,
    connected: true,
    accountEmail: 'alex@acme.com',
    lastSyncAt: '2026-12-20T10:00:00.000Z',
    lastError: null,
    status: 'connected',
  });
  assert.equal(connected.badgeLabel, 'Connected');
  assert.equal(connected.tone, 'success');
  assert.equal(connected.canSync, true);
  assert.equal(connected.canDisconnect, true);
  assert.equal(connected.canConnect, false);
});

test('validateIosCaldavConnectInput enforces email, password, HTTPS-only URL, and SSRF guard', () => {
  assert.equal(
    validateIosCaldavConnectInput({
      appleId: 'alex@icloud.com',
      appSpecificPassword: 'abcd-efgh-ijkl-mnop',
      caldavUrl: '',
    }).valid,
    true
  );

  assert.equal(
    validateIosCaldavConnectInput({
      appleId: 'alex@icloud.com',
      appSpecificPassword: 'abcd-efgh-ijkl-mnop',
      caldavUrl: 'https://caldav.icloud.com',
    }).valid,
    true
  );

  const badHttp = validateIosCaldavConnectInput({
    appleId: 'not-an-email',
    appSpecificPassword: '12',
    caldavUrl: 'http://caldav.icloud.com',
  });
  assert.equal(badHttp.valid, false);
  assert.ok(badHttp.errors.appleId);
  assert.ok(badHttp.errors.appSpecificPassword);
  assert.ok(badHttp.errors.caldavUrl);

  const ssrfLocal = validateIosCaldavConnectInput({
    appleId: 'alex@icloud.com',
    appSpecificPassword: 'abcd-efgh-ijkl-mnop',
    caldavUrl: 'https://127.0.0.1:8443/caldav',
  });
  assert.equal(ssrfLocal.valid, false);
  assert.match(ssrfLocal.errors.caldavUrl || '', /blocked/i);
});

test('External sync summary formatting and 12h AM/PM timestamps match UX rules', () => {
  const emptySummary = formatExternalSyncResultSummary({
    provider: 'google',
    status: 'synced',
    syncedAt: '2026-12-20T16:22:00.000Z',
    pulled: { created: 0, updated: 0, deleted: 0 },
    pushed: { created: 0, updated: 0, deleted: 0 },
    conflicts: [],
    syncCursor: null,
  });
  assert.equal(emptySummary.headline, 'Calendars are already up to date.');
  assert.equal(emptySummary.pulledTotal, 0);
  assert.equal(emptySummary.pushedTotal, 0);

  const populatedSummary = formatExternalSyncResultSummary({
    provider: 'outlook',
    status: 'synced',
    syncedAt: '2026-12-20T16:22:00.000Z',
    pulled: { created: 2, updated: 1, deleted: 0 },
    pushed: { created: 1, updated: 0, deleted: 1 },
    conflicts: [{ localEventId: 'e1', externalId: 'ext1', resolution: 'remote_applied' }],
    syncCursor: 'delta-token',
  });
  assert.equal(populatedSummary.headline, 'Pulled 3 · Pushed 2 · 1 conflict resolved');
  assert.equal(populatedSummary.pulledDetail, '+2 added · 1 updated · -0 removed');
  assert.equal(populatedSummary.pushedDetail, '+1 added · 0 updated · -1 removed');

  const formattedTs = formatExternalSyncTimestamp('2026-12-20T16:22:00.000Z', 'UTC');
  assert.match(formattedTs, /(AM|PM)$/);
  assert.equal(formatExternalSyncTimestamp(null), 'Never synced');

  assert.match(
    mapExternalSyncErrorMessage({ code: 'PROVIDER_NOT_CONFIGURED' }),
    /Provider Not Configured/
  );
  assert.match(mapExternalSyncErrorMessage({ code: 'CALDAV_AUTH_FAILED' }), /iCloud/i);
});

test('Conferencing readiness mapping aligns with Wave 6 live, unconfigured, needs_reconnect, and Jitsi labels', () => {
  assert.equal(
    resolveConferencingReadiness({
      id: 'jitsi',
      configured: true,
      enabled: true,
      oauthConnected: false,
      isSimulated: false,
      readiness: 'live',
    }),
    'live'
  );
  const jitsiDisplay = getConferencingReadinessDisplay({
    id: 'jitsi',
    configured: true,
    enabled: true,
    oauthConnected: false,
    isSimulated: false,
    readiness: 'live',
  });
  assert.equal(jitsiDisplay.isLive, true);
  assert.equal(jitsiDisplay.badgeLabel, 'Live');
  assert.equal(jitsiDisplay.tone, 'success');

  const zoomUnconfigured = getConferencingReadinessDisplay({
    id: 'zoom',
    configured: false,
    enabled: true,
    entitled: true,
    oauthConnected: false,
    isSimulated: false,
    readiness: 'unconfigured',
  });
  assert.equal(zoomUnconfigured.isLive, false);
  assert.equal(zoomUnconfigured.badgeLabel, 'Provider Not Configured');
  assert.equal(zoomUnconfigured.tone, 'warning');

  const teamsReconnect = getConferencingReadinessDisplay({
    id: 'microsoft-teams',
    configured: true,
    enabled: true,
    entitled: true,
    oauthConnected: true,
    isSimulated: false,
    readiness: 'needs_reconnect',
  });
  assert.equal(teamsReconnect.isLive, false);
  assert.equal(teamsReconnect.badgeLabel, 'Reconnect Required');
  assert.equal(teamsReconnect.tone, 'danger');

  const lockedAddon = getConferencingReadinessDisplay({
    id: 'google-meet',
    configured: false,
    enabled: false,
    entitled: false,
    isSimulated: false,
    readiness: 'unconfigured',
    setupStage: 'addon_locked',
  });
  assert.equal(lockedAddon.isLive, false);
  assert.equal(lockedAddon.badgeLabel, 'Add-on Required');
  assert.equal(lockedAddon.tone, 'neutral');

  assert.equal(getMeetingLinkProviderLabel('https://meet.jit.si/hrms-sync-123'), 'Jitsi Meet');
  assert.equal(getMeetingLinkProviderLabel('https://us05web.zoom.us/j/123456'), 'Zoom Meeting');
  assert.equal(getMeetingLinkProviderLabel('https://meet.google.com/abc-defg-hij'), 'Google Meet');
  assert.equal(getMeetingLinkProviderLabel('https://teams.microsoft.com/l/meetup-join/x'), 'Microsoft Teams');
  assert.equal(getMeetingLinkProviderLabel('https://meeting.zoho.com/meeting/123'), 'Zoho Meeting');
});

test('Wave 6 API methods, calendar sheets, conferencing readiness, and UX guards are wired cleanly', () => {
  const apiSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'services/hrms-api.ts'), 'utf8');
  for (const symbol of [
    'async importCalendarIcs(',
    '/api/calendar/import/ics',
    'async getExternalCalendarProviders(',
    '/api/calendar/external-sync/providers',
    'async connectExternalCalendarOAuth(',
    '/api/calendar/google-sync/connect',
    '/api/calendar/outlook-sync/connect',
    'async connectIosCalendarCaldav(',
    '/api/calendar/ios-sync/connect',
    'async syncExternalCalendar(',
    '/api/calendar/google-sync',
    '/api/calendar/outlook-sync',
    '/api/calendar/ios-sync',
    'async disconnectExternalCalendar(',
    '/api/calendar/conferencing/rooms',
  ]) {
    assert.equal(apiSrc.includes(symbol), true, `Missing ${symbol} in services/hrms-api.ts`);
  }

  const calSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/apps/calendar.tsx'), 'utf8');
  assert.equal(calSrc.includes('<CalendarIcsImportSheet'), true);
  assert.equal(calSrc.includes('<ExternalCalendarSyncSheet'), true);
  assert.equal(calSrc.includes('Import .ics'), true);

  const icsSheetSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, 'components/calendar/calendar-ics-import-sheet.tsx'),
    'utf8'
  );
  assert.equal(icsSheetSrc.includes('expo-document-picker'), true);
  assert.equal(icsSheetSrc.includes('expo-file-system/legacy'), true);
  assert.equal(icsSheetSrc.includes('hrmsApi.importCalendarIcs('), true);
  assert.equal(icsSheetSrc.includes('Dry-Run Preview'), true);

  const syncSheetSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, 'components/calendar/external-calendar-sync-sheet.tsx'),
    'utf8'
  );
  assert.equal(syncSheetSrc.includes('hrmsApi.getExternalCalendarProviders('), true);
  assert.equal(syncSheetSrc.includes('hrmsApi.connectExternalCalendarOAuth('), true);
  assert.equal(syncSheetSrc.includes('hrmsApi.connectIosCalendarCaldav('), true);
  assert.equal(syncSheetSrc.includes('hrmsApi.syncExternalCalendar('), true);
  assert.equal(syncSheetSrc.includes('hrmsApi.disconnectExternalCalendar('), true);
  assert.equal(syncSheetSrc.includes('Alert.alert('), true);
  assert.equal(syncSheetSrc.includes('Provider Not Configured'), true);
  assert.equal(syncSheetSrc.includes('Add-on Required'), true);

  const formSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, 'app/sheets/calendar-event-form.tsx'),
    'utf8'
  );
  assert.equal(formSrc.includes('getConferencingReadinessDisplay('), true);
  assert.equal(formSrc.includes('Provider Not Configured'), true);
  assert.equal(formSrc.includes('Reconnect Required'), true);

  const panelsSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, 'components/hr/enterprise-addon-panels.tsx'),
    'utf8'
  );
  assert.equal(panelsSrc.includes('getConferencingReadinessDisplay('), true);

  // Strict UX guard check across all Wave 6 new & modified UI files
  const touchedUiFiles = [
    'components/calendar/calendar-ics-import-sheet.tsx',
    'components/calendar/external-calendar-sync-sheet.tsx',
    'app/apps/calendar.tsx',
    'app/sheets/calendar-event-form.tsx',
    'app/sheets/calendar-event-detail.tsx',
    'components/hr/enterprise-addon-panels.tsx',
  ];
  for (const rel of touchedUiFiles) {
    const src = fs.readFileSync(path.join(MOBILE_ROOT, rel), 'utf8');
    assert.equal(src.includes('LinearGradient'), false, `${rel} must not use LinearGradient`);
    assert.equal(src.includes('withRepeat('), false, `${rel} must not use withRepeat`);
  }
});
