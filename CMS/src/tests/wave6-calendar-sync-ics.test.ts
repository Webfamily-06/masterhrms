import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  MAX_ICS_FILE_BYTES,
  WAVE6_CALENDAR_ENDPOINTS,
  extractWave6ApiError,
  formatExternalSyncRunSummary,
  formatIcsImportSummaryText,
  formatSyncTimestamp12h,
  normalizeExternalProvidersResponse,
  normalizeExternalSyncRunResult,
  normalizeIcsImportResponse,
  resolveConferencingReadinessDisplay,
  resolveExternalProviderDisplayState,
  validateIcsClientInput,
  validateIosCaldavConnectInput,
} from "../lib/calendar-wave6-helpers.ts";

const CMS_ROOT = path.resolve(import.meta.dirname, "../..");

function readCms(rel: string): string {
  return fs.readFileSync(path.join(CMS_ROOT, rel), "utf8");
}

test("normalizeIcsImportResponse and formatIcsImportSummaryText accurately format dry-run and real import server payloads", () => {
  const dryRunRes = normalizeIcsImportResponse({
    success: true,
    dryRun: true,
    calendarName: "Company Holidays 2026",
    summary: {
      totalParsed: 12,
      imported: 0,
      wouldImport: 9,
      skippedDuplicates: 2,
      skippedInvalid: 1,
      errors: [{ index: 4, uid: "bad-4", reason: "Missing DTSTART" }],
    },
    importedEventIds: [],
    events: [
      {
        uid: "hol-1",
        sourceId: "ics-abc",
        title: "Foundation Day",
        startDate: "2026-08-15T00:00:00.000Z",
        endDate: "2026-08-15T23:59:59.000Z",
        allDay: true,
        timezone: "Asia/Kolkata",
        status: "confirmed",
        location: "HQ",
        recurrenceRule: null,
        exdates: [],
        action: "import",
      },
    ],
  });

  assert.equal(dryRunRes.dryRun, true);
  assert.equal(dryRunRes.calendarName, "Company Holidays 2026");
  assert.equal(dryRunRes.summary.totalParsed, 12);
  assert.equal(dryRunRes.summary.wouldImport, 9);
  assert.equal(dryRunRes.summary.skippedDuplicates, 2);
  assert.equal(dryRunRes.summary.skippedInvalid, 1);
  assert.equal(dryRunRes.summary.errors.length, 1);
  assert.equal(
    formatIcsImportSummaryText(dryRunRes),
    "9 ready to import · 12 parsed · 2 duplicates skipped · 1 invalid skipped · 1 error"
  );

  const realImportRes = normalizeIcsImportResponse({
    success: true,
    data: {
      dryRun: false,
      calendarName: null,
      summary: {
        totalParsed: 3,
        imported: 3,
        wouldImport: 3,
        skippedDuplicates: 0,
        skippedInvalid: 0,
        errors: [],
      },
      importedEventIds: ["evt-1", "evt-2", "evt-3"],
      events: [],
    },
  });

  assert.equal(realImportRes.dryRun, false);
  assert.equal(realImportRes.summary.imported, 3);
  assert.equal(realImportRes.importedEventIds.length, 3);
  assert.equal(formatIcsImportSummaryText(realImportRes), "3 imported · 3 parsed");
});

test("validateIcsClientInput enforces .ics extension, 2 MB cap, and RFC 5545 paste structure", () => {
  assert.ok(validateIcsClientInput({ mode: "file", file: null, pastedContent: "" }));
  assert.ok(
    validateIcsClientInput({
      mode: "file",
      file: { name: "schedule.csv", size: 500 },
      pastedContent: "",
    })
  );
  assert.ok(
    validateIcsClientInput({
      mode: "file",
      file: { name: "huge.ics", size: MAX_ICS_FILE_BYTES + 1 },
      pastedContent: "",
    })
  );
  assert.equal(
    validateIcsClientInput({
      mode: "file",
      file: { name: "team.ics", size: 1024 },
      pastedContent: "",
    }),
    null
  );

  assert.ok(
    validateIcsClientInput({
      mode: "paste",
      file: null,
      pastedContent: "not an ics payload",
    })
  );
  assert.equal(
    validateIcsClientInput({
      mode: "paste",
      file: null,
      pastedContent: "BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nSUMMARY:Test\nEND:VEVENT\nEND:VCALENDAR",
    }),
    null
  );
});

test("resolveExternalProviderDisplayState honestly maps connected, not_connected, not_configured, not_entitled, needs_reconnect, and error states", () => {
  const normalized = normalizeExternalProvidersResponse({
    success: true,
    providers: [
      {
        provider: "google",
        addonSlug: "google-calendar",
        entitled: true,
        oauthConfigured: true,
        connected: true,
        accountEmail: "hr@acme.test",
        lastSyncAt: "2026-12-20T15:30:00.000Z",
        lastError: null,
        status: "connected",
      },
      {
        provider: "outlook",
        addonSlug: "outlook-calendar",
        entitled: true,
        oauthConfigured: false,
        connected: false,
        accountEmail: null,
        lastSyncAt: null,
        lastError: null,
        status: "not_configured",
      },
      {
        provider: "ios",
        addonSlug: "ios-calendar",
        entitled: false,
        oauthConfigured: true,
        connected: false,
        accountEmail: null,
        lastSyncAt: null,
        lastError: null,
        status: "not_entitled",
      },
    ],
  });

  assert.equal(normalized.length, 3);

  const googleView = resolveExternalProviderDisplayState(normalized[0]);
  assert.equal(googleView.label, "Connected");
  assert.equal(googleView.canSync, true);
  assert.equal(googleView.canDisconnect, true);
  assert.equal(googleView.canConnect, false);

  const outlookView = resolveExternalProviderDisplayState(normalized[1]);
  assert.equal(outlookView.label, "Provider Not Configured");
  assert.equal(outlookView.isUnconfigured, true);
  assert.equal(outlookView.canConnect, false);
  assert.equal(outlookView.canSync, false);

  const iosView = resolveExternalProviderDisplayState(normalized[2]);
  assert.equal(iosView.label, "Add-on Required");
  assert.equal(iosView.isAddonLocked, true);
  assert.equal(iosView.canConnect, false);
  assert.equal(iosView.canSync, false);

  const reconnectView = resolveExternalProviderDisplayState({
    provider: "google",
    addonSlug: "google-calendar",
    entitled: true,
    oauthConfigured: true,
    connected: true,
    accountEmail: "hr@acme.test",
    lastSyncAt: null,
    lastError: "Refresh token revoked",
    status: "needs_reconnect",
  });
  assert.equal(reconnectView.label, "Reconnect Required");
  assert.equal(reconnectView.canReconnect, true);
  assert.equal(reconnectView.canSync, false);

  const notConnectedView = resolveExternalProviderDisplayState({
    provider: "outlook",
    addonSlug: "outlook-calendar",
    entitled: true,
    oauthConfigured: true,
    connected: false,
    accountEmail: null,
    lastSyncAt: null,
    lastError: null,
    status: "not_connected",
  });
  assert.equal(notConnectedView.label, "Not Connected");
  assert.equal(notConnectedView.canConnect, true);
  assert.equal(notConnectedView.canSync, false);
});

test("external sync result normalization, 12-hour timestamp formatting, and iOS CalDAV HTTPS validation work accurately", () => {
  const runResult = normalizeExternalSyncRunResult(
    {
      success: true,
      implemented: true,
      provider: "google",
      status: "synced",
      syncedAt: "2026-12-20T14:45:00.000Z",
      pulled: { created: 2, updated: 1, deleted: 0 },
      pushed: { created: 1, updated: 0, deleted: 1 },
      conflicts: [
        {
          localEventId: "evt-1",
          externalId: "gcal-1",
          resolution: "remote_applied",
          localUpdatedAt: "2026-12-20T12:00:00.000Z",
          remoteUpdatedAt: "2026-12-20T13:00:00.000Z",
        },
      ],
      syncCursor: "sync-token-abc",
    },
    "google"
  );

  assert.equal(
    formatExternalSyncRunSummary(runResult),
    "Pulled +2 / ~1 / -0 · Pushed +1 / ~0 / -1 · 1 conflict"
  );
  const formatted12h = formatSyncTimestamp12h("2026-12-20T14:45:00.000Z", "UTC");
  assert.match(formatted12h, /2:45\s?PM/i);
  assert.equal(formatSyncTimestamp12h(null, "UTC"), "Never synced");

  assert.ok(
    validateIosCaldavConnectInput({
      appleId: "invalid-email",
      appSpecificPassword: "abcd-efgh-ijkl-mnop",
    })
  );
  assert.ok(
    validateIosCaldavConnectInput({
      appleId: "user@icloud.com",
      appSpecificPassword: "",
    })
  );
  assert.ok(
    validateIosCaldavConnectInput({
      appleId: "user@icloud.com",
      appSpecificPassword: "abcd-efgh-ijkl-mnop",
      caldavUrl: "http://insecure.example.com/dav",
    })
  );
  assert.equal(
    validateIosCaldavConnectInput({
      appleId: "user@icloud.com",
      appSpecificPassword: "abcd-efgh-ijkl-mnop",
      caldavUrl: "https://caldav.icloud.com",
    }),
    null
  );
});

test("resolveConferencingReadinessDisplay handles Wave 6 live, unconfigured, needs_reconnect and legacy planned states honestly", () => {
  const live = resolveConferencingReadinessDisplay({
    readiness: "live",
    isSimulated: false,
    oauthConnected: true,
    configured: true,
    enabled: true,
  });
  assert.equal(live.state, "live");
  assert.equal(live.label, "Live Room Join");
  assert.equal(live.isLive, true);
  assert.equal(live.canProvision, true);

  const unconfigured = resolveConferencingReadinessDisplay({
    readiness: "unconfigured",
    isSimulated: false,
    oauthConnected: false,
    configured: false,
    enabled: false,
  });
  assert.equal(unconfigured.state, "unconfigured");
  assert.equal(unconfigured.label, "Provider Not Configured");
  assert.equal(unconfigured.isLive, false);
  assert.equal(unconfigured.canProvision, false);

  const reconnect = resolveConferencingReadinessDisplay({
    readiness: "needs_reconnect",
    isSimulated: false,
    oauthConnected: false,
    configured: true,
    enabled: true,
  });
  assert.equal(reconnect.state, "needs_reconnect");
  assert.equal(reconnect.label, "Reconnect Required");
  assert.equal(reconnect.isLive, false);
  assert.equal(reconnect.canProvision, false);

  // Legacy Stage D mock backward compatibility
  const legacyPlanned = resolveConferencingReadinessDisplay({
    readiness: "planned",
    isSimulated: true,
    configured: false,
    enabled: false,
  });
  assert.equal(legacyPlanned.state, "planned");
  assert.equal(legacyPlanned.label, "Sandbox / Planned");
  assert.equal(legacyPlanned.isLive, false);
});

test("extractWave6ApiError maps Wave 6 fail-closed backend error codes to honest messages", () => {
  assert.match(
    extractWave6ApiError({ status: 413, code: "ICS_PAYLOAD_TOO_LARGE" }, "fallback"),
    /2 MB/
  );
  assert.match(
    extractWave6ApiError({ status: 400, code: "ICS_EVENT_LIMIT_EXCEEDED" }, "fallback"),
    /500 events/
  );
  assert.match(
    extractWave6ApiError({ status: 422, code: "PROVIDER_NOT_CONFIGURED" }, "fallback"),
    /not configured/i
  );
  assert.match(
    extractWave6ApiError({ status: 422, code: "CALDAV_AUTH_FAILED" }, "fallback"),
    /App-Specific Password/i
  );
  assert.match(
    extractWave6ApiError({ status: 400, code: "SSRF_BLOCKED" }, "fallback"),
    /SSRF/i
  );
});

test("Wave 6 REST API contract paths and CMS component wiring match backend spec with zero UX violations", () => {
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.icsImport, "/api/calendar/import/ics");
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.externalSyncProviders, "/api/calendar/external-sync/providers");
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.externalSyncConnect("google"), "/api/calendar/google-sync/connect");
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.externalSyncConnect("outlook"), "/api/calendar/outlook-sync/connect");
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.externalSyncConnect("ios"), "/api/calendar/ios-sync/connect");
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.externalSyncRun("google"), "/api/calendar/google-sync");
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.externalSyncRun("outlook"), "/api/calendar/outlook-sync");
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.externalSyncRun("ios"), "/api/calendar/ios-sync");
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.externalSyncDisconnect("google"), "/api/calendar/google-sync/disconnect");
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.externalSyncDisconnect("outlook"), "/api/calendar/outlook-sync/disconnect");
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.externalSyncDisconnect("ios"), "/api/calendar/ios-sync/disconnect");
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.conferencingProviders, "/api/calendar/conferencing/providers");
  assert.equal(WAVE6_CALENDAR_ENDPOINTS.conferencingRooms, "/api/calendar/conferencing/rooms");

  const icsDialog = readCms("src/components/calendar/ics-import-dialog.tsx");
  const syncPanel = readCms("src/components/calendar/external-calendar-sync-panel.tsx");
  const calendarApp = readCms("src/components/calendar/unified-calendar-app.tsx");
  const hrMeetings = readCms("src/app/(workspace)/hr/meetings/page.tsx");
  const sheetUi = readCms("src/components/ui/sheet.tsx");

  // Overlay z-index & header clearance + mobile icon-only button accessibility
  assert.equal(sheetUi.includes("z-[9999]"), true);
  assert.equal(sheetUi.includes("z-[10000]"), true);
  assert.equal(syncPanel.includes("pr-12"), true);
  assert.equal(icsDialog.includes("pr-12"), true);
  assert.equal(calendarApp.includes('aria-label="External Sync"'), true);
  assert.equal(calendarApp.includes('aria-label="Import .ics"'), true);

  // Bulk .ics import uses existing AnimatedFileUpload + dryRun preview & real import
  assert.equal(icsDialog.includes("AnimatedFileUpload"), true);
  assert.equal(icsDialog.includes("WAVE6_CALENDAR_ENDPOINTS.icsImport"), true);
  assert.equal(icsDialog.includes("dryRun"), true);
  assert.equal(icsDialog.includes("skippedDuplicates"), true);
  assert.equal(icsDialog.includes("skippedInvalid"), true);
  assert.equal(icsDialog.includes('type="time"'), false);
  assert.equal(icsDialog.includes("bg-gradient-"), false);

  // External sync panel consumes providers endpoint + conflict strategies + iOS CalDAV + disconnect confirmation
  assert.equal(syncPanel.includes("WAVE6_CALENDAR_ENDPOINTS.externalSyncProviders"), true);
  assert.equal(syncPanel.includes("WAVE6_CALENDAR_ENDPOINTS.externalSyncConnect"), true);
  assert.equal(syncPanel.includes("WAVE6_CALENDAR_ENDPOINTS.externalSyncRun"), true);
  assert.equal(syncPanel.includes("WAVE6_CALENDAR_ENDPOINTS.externalSyncDisconnect"), true);
  assert.equal(syncPanel.includes("appSpecificPassword"), true);
  assert.equal(syncPanel.includes("caldavUrl"), true);
  assert.equal(syncPanel.includes("ConfirmationDialog"), true);
  assert.equal(syncPanel.includes("window.confirm"), false);
  assert.equal(syncPanel.includes('type="time"'), false);
  assert.equal(syncPanel.includes("bg-gradient-"), false);

  // UnifiedCalendarApp wires both components & respects hrm.events.create explicit DENY
  assert.equal(calendarApp.includes("IcsImportDialog"), true);
  assert.equal(calendarApp.includes("ExternalCalendarSyncPanel"), true);
  assert.equal(calendarApp.includes('isExplicitPermissionDenied("hrm.events.create"'), true);
  assert.equal(calendarApp.includes("calendar-import-ics-btn"), true);
  assert.equal(calendarApp.includes("calendar-external-sync-btn"), true);

  // Live conferencing readiness alignment preserves legacy compatibility + honest Wave 6 states
  assert.equal(hrMeetings.includes("Live Room Join"), true);
  assert.equal(hrMeetings.includes("Provider Not Configured"), true);
  assert.equal(hrMeetings.includes("Reconnect Required"), true);
  assert.equal(hrMeetings.includes("Sandbox / Planned"), true);
  assert.equal(hrMeetings.includes("oauthConnected"), true);
});
