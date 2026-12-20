/**
 * Pure, React-Native-free Wave 6 Calendar helpers:
 * - Bulk RFC 5545 `.ics` client validation & summary formatting
 * - External Calendar Two-Way Sync (Google, Outlook, iOS/iCloud CalDAV) state & summary helpers
 * - Live Conferencing readiness mapping (Wave 6 `live` | `unconfigured` | `needs_reconnect` | `planned`)
 *
 * Directly unit-tested via `node --test tests/wave6-calendar-ics-sync.test.mjs`.
 */

export const MAX_ICS_CLIENT_BYTES = 2 * 1024 * 1024; // 2 MB server guard
export const MAX_ICS_EVENTS_CLIENT_CAP = 500; // 500 events/import server guard

export type ExternalCalendarProviderId = 'google' | 'outlook' | 'ios';

export type ExternalSyncConflictStrategy = 'newest_wins' | 'remote_wins' | 'local_wins';

export type ExternalProviderStatusKey =
  | 'connected'
  | 'not_connected'
  | 'not_configured'
  | 'not_entitled'
  | 'needs_reconnect'
  | 'error';

export type ConferencingReadiness = 'live' | 'unconfigured' | 'needs_reconnect' | 'planned';

export type Wave6BadgeTone = 'brand' | 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export interface IcsImportErrorItem {
  index: number;
  uid?: string;
  reason: string;
}

export interface IcsImportEventPreview {
  uid: string;
  sourceId: string;
  title: string;
  startDate: string;
  endDate: string;
  allDay: boolean;
  timezone: string;
  status: 'confirmed' | 'tentative' | 'cancelled' | string;
  location?: string | null;
  recurrenceRule?: string | null;
  exdates?: string[];
  action: 'import' | 'skip_duplicate' | string;
  eventId?: string;
}

export interface IcsImportSummary {
  totalParsed: number;
  imported: number;
  wouldImport: number;
  skippedDuplicates: number;
  skippedInvalid: number;
  errors: IcsImportErrorItem[];
}

export interface IcsImportResponse {
  success?: boolean;
  dryRun: boolean;
  calendarName: string | null;
  summary: IcsImportSummary;
  importedEventIds: string[];
  events: IcsImportEventPreview[];
}

export interface ExternalCalendarProviderStatus {
  provider: ExternalCalendarProviderId;
  addonSlug: string;
  entitled: boolean;
  oauthConfigured: boolean;
  connected: boolean;
  accountEmail: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  status: ExternalProviderStatusKey;
  calendarUrl?: string | null;
}

export interface ExternalCalendarOAuthConnectResult {
  provider: 'google' | 'outlook';
  authUrl: string;
  authorizeUrl?: string;
  callbackUrl?: string;
  state?: string;
}

export interface ExternalCalendarCaldavConnectResult {
  provider: 'ios';
  connected: boolean;
  accountEmail: string | null;
  calendarUrl?: string | null;
  status: string;
}

export interface ExternalSyncConflictRecord {
  localEventId: string;
  externalId: string;
  resolution: 'remote_applied' | 'local_pushed' | string;
  localUpdatedAt?: string;
  remoteUpdatedAt?: string;
}

export interface ExternalCalendarSyncResult {
  success?: boolean;
  implemented?: boolean;
  provider: ExternalCalendarProviderId;
  status: string;
  syncedAt: string;
  pulled: {
    created: number;
    updated: number;
    deleted: number;
  };
  pushed: {
    created: number;
    updated: number;
    deleted: number;
  };
  conflicts: ExternalSyncConflictRecord[];
  syncCursor: string | null;
}

export interface ConferencingProviderReadinessInput {
  id?: string;
  name?: string;
  configured?: boolean;
  enabled?: boolean;
  entitled?: boolean;
  oauthConnected?: boolean;
  connected?: boolean;
  isSimulated?: boolean;
  readiness?: string;
  setupStage?: string;
  healthStatus?: string;
}

// ── 1. Bulk `.ics` Client Validation & Summary Formatting ────────────────────

export function estimateUtf8ByteLength(text: string): number {
  if (!text) return 0;
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export function formatByteSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface IcsClientValidationResult {
  valid: boolean;
  code?: 'EMPTY_ICS' | 'ICS_PAYLOAD_TOO_LARGE' | 'INVALID_ICS_FORMAT' | 'ICS_EVENT_LIMIT_EXCEEDED';
  error?: string;
  byteLength: number;
  eventCountEstimate: number;
}

export function validateIcsContentClient(rawContent: string): IcsClientValidationResult {
  const cleaned = typeof rawContent === 'string' ? rawContent.replace(/^\uFEFF/, '') : '';
  const trimmed = cleaned.trim();
  const byteLength = estimateUtf8ByteLength(cleaned);

  if (!trimmed) {
    return {
      valid: false,
      code: 'EMPTY_ICS',
      error: 'Select an .ics file or paste RFC 5545 calendar text first.',
      byteLength: 0,
      eventCountEstimate: 0,
    };
  }

  if (byteLength > MAX_ICS_CLIENT_BYTES) {
    return {
      valid: false,
      code: 'ICS_PAYLOAD_TOO_LARGE',
      error: `Calendar file is ${formatByteSizeLabel(byteLength)} and exceeds the 2 MB limit.`,
      byteLength,
      eventCountEstimate: 0,
    };
  }

  const hasVCalendar = /BEGIN:VCALENDAR/i.test(trimmed);
  if (!hasVCalendar) {
    return {
      valid: false,
      code: 'INVALID_ICS_FORMAT',
      error: 'Missing BEGIN:VCALENDAR header. Provide a valid RFC 5545 .ics calendar file.',
      byteLength,
      eventCountEstimate: 0,
    };
  }

  const eventMatches = trimmed.match(/BEGIN:VEVENT/gi) || [];
  const eventCountEstimate = eventMatches.length;

  if (eventCountEstimate === 0) {
    return {
      valid: false,
      code: 'INVALID_ICS_FORMAT',
      error: 'No VEVENT entries found inside this .ics calendar.',
      byteLength,
      eventCountEstimate: 0,
    };
  }

  if (eventCountEstimate > MAX_ICS_EVENTS_CLIENT_CAP) {
    return {
      valid: false,
      code: 'ICS_EVENT_LIMIT_EXCEEDED',
      error: `Found ${eventCountEstimate} events. Imports are capped at ${MAX_ICS_EVENTS_CLIENT_CAP} events per file.`,
      byteLength,
      eventCountEstimate,
    };
  }

  return {
    valid: true,
    byteLength,
    eventCountEstimate,
  };
}

export function normalizeIcsImportSummary(
  summary: Partial<IcsImportSummary> | null | undefined
): IcsImportSummary {
  const toNonNegInt = (val: unknown): number => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  };
  const errors = Array.isArray(summary?.errors)
    ? summary.errors
        .filter((e): e is IcsImportErrorItem => Boolean(e && typeof e === 'object'))
        .map((e, idx) => ({
          index: Number.isFinite(Number(e.index)) ? Number(e.index) : idx,
          ...(e.uid ? { uid: String(e.uid) } : {}),
          reason: String(e.reason || 'Invalid VEVENT entry'),
        }))
    : [];

  return {
    totalParsed: toNonNegInt(summary?.totalParsed),
    imported: toNonNegInt(summary?.imported),
    wouldImport: toNonNegInt(summary?.wouldImport),
    skippedDuplicates: toNonNegInt(summary?.skippedDuplicates),
    skippedInvalid: toNonNegInt(summary?.skippedInvalid),
    errors,
  };
}

export function formatIcsImportSummaryText(
  result: Pick<IcsImportResponse, 'dryRun' | 'summary'>
): string {
  const s = normalizeIcsImportSummary(result.summary);
  const parts: string[] = [];

  if (result.dryRun) {
    parts.push(
      `Preview: ${s.wouldImport} ${s.wouldImport === 1 ? 'event' : 'events'} ready to import`
    );
  } else {
    parts.push(`Imported ${s.imported} ${s.imported === 1 ? 'event' : 'events'}`);
  }

  if (s.skippedDuplicates > 0) {
    parts.push(
      `${s.skippedDuplicates} ${s.skippedDuplicates === 1 ? 'duplicate' : 'duplicates'} skipped`
    );
  }
  if (s.skippedInvalid > 0) {
    parts.push(`${s.skippedInvalid} invalid skipped`);
  }

  return parts.join(' · ');
}

export function mapIcsImportErrorMessage(err: {
  code?: string;
  status?: number;
  message?: string;
}): string {
  const code = String(err.code || '').toUpperCase();
  if (err.status === 413 || code === 'ICS_PAYLOAD_TOO_LARGE') {
    return 'This .ics file exceeds the 2 MB maximum size limit.';
  }
  if (code === 'ICS_EVENT_LIMIT_EXCEEDED') {
    return `This .ics calendar exceeds the maximum of ${MAX_ICS_EVENTS_CLIENT_CAP} events per import.`;
  }
  if (err.status === 403 || code === 'RBAC_EXPLICIT_DENY') {
    return 'Your role policy explicitly denies creating or importing calendar events.';
  }
  if (code === 'INVALID_ICS_FORMAT' || code === 'INVALID_ICS_PAYLOAD') {
    return err.message || 'The provided file is not a valid RFC 5545 .ics calendar.';
  }
  return err.message || 'Unable to import .ics calendar right now.';
}

// ── 2. External Calendar Two-Way Sync Helpers ────────────────────────────────

export interface ExternalProviderMeta {
  provider: ExternalCalendarProviderId;
  name: string;
  shortName: string;
  addonSlug: string;
  authMode: 'oauth' | 'caldav';
  protocolLabel: string;
}

export const EXTERNAL_CALENDAR_PROVIDER_META: Record<
  ExternalCalendarProviderId,
  ExternalProviderMeta
> = {
  google: {
    provider: 'google',
    name: 'Google Calendar',
    shortName: 'Google',
    addonSlug: 'google-calendar',
    authMode: 'oauth',
    protocolLabel: 'Google Calendar API v3 (OAuth 2.0)',
  },
  outlook: {
    provider: 'outlook',
    name: 'Outlook / Microsoft 365',
    shortName: 'Outlook',
    addonSlug: 'outlook-calendar',
    authMode: 'oauth',
    protocolLabel: 'Microsoft Graph Calendar Delta (OAuth 2.0)',
  },
  ios: {
    provider: 'ios',
    name: 'Apple iCloud Calendar',
    shortName: 'iCloud',
    addonSlug: 'ios-calendar',
    authMode: 'caldav',
    protocolLabel: 'Apple iCloud CalDAV (HTTPS)',
  },
};

export const EXTERNAL_SYNC_CONFLICT_STRATEGIES: ReadonlyArray<{
  value: ExternalSyncConflictStrategy;
  label: string;
  description: string;
}> = [
  {
    value: 'newest_wins',
    label: 'Newest Wins',
    description: 'Most recently modified event wins when both sides changed.',
  },
  {
    value: 'remote_wins',
    label: 'External Wins',
    description: 'External calendar edits overwrite conflicting MasterHRMS changes.',
  },
  {
    value: 'local_wins',
    label: 'HRMS Wins',
    description: 'MasterHRMS calendar edits overwrite conflicting external changes.',
  },
];

export interface ExternalSyncProviderUiState {
  provider: ExternalCalendarProviderId;
  displayName: string;
  badgeLabel: string;
  tone: Wave6BadgeTone;
  actionKind: 'addon_required' | 'unconfigured' | 'connect' | 'reconnect' | 'sync';
  canConnect: boolean;
  canSync: boolean;
  canDisconnect: boolean;
  helperText: string;
}

export function getExternalSyncProviderState(
  status: ExternalCalendarProviderStatus
): ExternalSyncProviderUiState {
  const meta = EXTERNAL_CALENDAR_PROVIDER_META[status.provider];
  const displayName = meta?.name || status.provider;

  if (!status.entitled || status.status === 'not_entitled') {
    return {
      provider: status.provider,
      displayName,
      badgeLabel: 'Add-on Required',
      tone: 'neutral',
      actionKind: 'addon_required',
      canConnect: false,
      canSync: false,
      canDisconnect: false,
      helperText: `Activate the "${status.addonSlug || meta.addonSlug}" add-on in Web Add-on Marketplace to enable two-way sync.`,
    };
  }

  if (
    status.provider !== 'ios' &&
    (!status.oauthConfigured || status.status === 'not_configured')
  ) {
    return {
      provider: status.provider,
      displayName,
      badgeLabel: 'Provider Not Configured',
      tone: 'warning',
      actionKind: 'unconfigured',
      canConnect: false,
      canSync: false,
      canDisconnect: false,
      helperText:
        'Workspace OAuth credentials are not configured yet. Ask a workspace admin to add OAuth credentials in Web Settings.',
    };
  }

  if (status.status === 'needs_reconnect') {
    return {
      provider: status.provider,
      displayName,
      badgeLabel: 'Reconnect Required',
      tone: 'danger',
      actionKind: 'reconnect',
      canConnect: true,
      canSync: false,
      canDisconnect: status.connected,
      helperText:
        status.lastError ||
        'Authorization expired or was revoked. Reconnect your account to resume synchronization.',
    };
  }

  if (status.connected) {
    if (status.status === 'error') {
      return {
        provider: status.provider,
        displayName,
        badgeLabel: 'Sync Error',
        tone: 'danger',
        actionKind: 'sync',
        canConnect: true,
        canSync: true,
        canDisconnect: true,
        helperText: status.lastError || 'The last sync attempt encountered an error. Retry sync or reconnect.',
      };
    }

    return {
      provider: status.provider,
      displayName,
      badgeLabel: 'Connected',
      tone: 'success',
      actionKind: 'sync',
      canConnect: false,
      canSync: true,
      canDisconnect: true,
      helperText: status.accountEmail
        ? `Connected as ${status.accountEmail}`
        : 'Two-way calendar sync is connected and ready.',
    };
  }

  return {
    provider: status.provider,
    displayName,
    badgeLabel: 'Not Connected',
    tone: 'info',
    actionKind: 'connect',
    canConnect: true,
    canSync: false,
    canDisconnect: false,
    helperText:
      status.provider === 'ios'
        ? 'Sign in with your Apple ID and an iCloud App-Specific Password to sync over HTTPS CalDAV.'
        : `Connect your ${meta.shortName} account to enable two-way calendar sync.`,
  };
}

export interface IosCaldavValidationResult {
  valid: boolean;
  errors: {
    appleId?: string;
    appSpecificPassword?: string;
    caldavUrl?: string;
  };
}

export function validateIosCaldavConnectInput(input: {
  appleId: string;
  appSpecificPassword: string;
  caldavUrl?: string;
}): IosCaldavValidationResult {
  const errors: IosCaldavValidationResult['errors'] = {};
  const appleId = String(input.appleId || '').trim();
  const password = String(input.appSpecificPassword || '').trim();
  const caldavUrl = String(input.caldavUrl || '').trim();

  if (!appleId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(appleId)) {
    errors.appleId = 'Enter a valid Apple ID email address.';
  }

  if (!password || password.length < 4) {
    errors.appSpecificPassword = 'Enter your iCloud App-Specific Password.';
  }

  if (caldavUrl) {
    if (!/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(caldavUrl)) {
      errors.caldavUrl = 'CalDAV URL must use HTTPS (e.g. https://caldav.icloud.com).';
    } else {
      try {
        const parsed = new URL(caldavUrl);
        const host = parsed.hostname.toLowerCase();
        if (
          host === 'localhost' ||
          host === '0.0.0.0' ||
          host === '::1' ||
          host.startsWith('127.') ||
          host.startsWith('10.') ||
          host.startsWith('169.254.') ||
          host.startsWith('192.168.') ||
          /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
        ) {
          errors.caldavUrl = 'Private or local network CalDAV URLs are blocked for security.';
        }
      } catch {
        errors.caldavUrl = 'Enter a valid HTTPS CalDAV URL.';
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface FormattedExternalSyncSummary {
  headline: string;
  pulledTotal: number;
  pushedTotal: number;
  conflictsCount: number;
  pulledDetail: string;
  pushedDetail: string;
}

export function formatExternalSyncResultSummary(
  result: ExternalCalendarSyncResult
): FormattedExternalSyncSummary {
  const pulled = result.pulled || { created: 0, updated: 0, deleted: 0 };
  const pushed = result.pushed || { created: 0, updated: 0, deleted: 0 };
  const conflictsCount = Array.isArray(result.conflicts) ? result.conflicts.length : 0;

  const pCreated = Math.max(0, Number(pulled.created) || 0);
  const pUpdated = Math.max(0, Number(pulled.updated) || 0);
  const pDeleted = Math.max(0, Number(pulled.deleted) || 0);
  const pulledTotal = pCreated + pUpdated + pDeleted;

  const uCreated = Math.max(0, Number(pushed.created) || 0);
  const uUpdated = Math.max(0, Number(pushed.updated) || 0);
  const uDeleted = Math.max(0, Number(pushed.deleted) || 0);
  const pushedTotal = uCreated + uUpdated + uDeleted;

  const pulledDetail = `+${pCreated} added · ${pUpdated} updated · -${pDeleted} removed`;
  const pushedDetail = `+${uCreated} added · ${uUpdated} updated · -${uDeleted} removed`;

  if (pulledTotal === 0 && pushedTotal === 0 && conflictsCount === 0) {
    return {
      headline: 'Calendars are already up to date.',
      pulledTotal,
      pushedTotal,
      conflictsCount,
      pulledDetail,
      pushedDetail,
    };
  }

  const parts = [`Pulled ${pulledTotal}`, `Pushed ${pushedTotal}`];
  if (conflictsCount > 0) {
    parts.push(`${conflictsCount} ${conflictsCount === 1 ? 'conflict' : 'conflicts'} resolved`);
  }

  return {
    headline: parts.join(' · '),
    pulledTotal,
    pushedTotal,
    conflictsCount,
    pulledDetail,
    pushedDetail,
  };
}

export function formatExternalSyncTimestamp(
  iso: string | null | undefined,
  timeZone?: string
): string {
  if (!iso) return 'Never synced';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Never synced';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      ...(timeZone ? { timeZone } : {}),
    }).format(dt);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  }
}

export function mapExternalSyncErrorMessage(err: {
  code?: string;
  status?: number;
  message?: string;
}): string {
  const code = String(err.code || '').toUpperCase();
  if (code === 'ADDON_NOT_ENTITLED' || err.status === 403) {
    return err.message || 'This calendar sync add-on is not enabled for your workspace.';
  }
  if (code === 'PROVIDER_NOT_CONFIGURED') {
    return 'Provider Not Configured — ask your workspace admin to configure OAuth credentials in Web Settings.';
  }
  if (code === 'ACCOUNT_NOT_CONNECTED') {
    return 'Connect your external calendar account before running a sync.';
  }
  if (code === 'TOKEN_REFRESH_FAILED') {
    return 'Authorization expired. Reconnect your calendar account to continue syncing.';
  }
  if (code === 'SSRF_BLOCKED' || code === 'INVALID_CALDAV_URL') {
    return err.message || 'CalDAV URL was rejected. Use a public HTTPS CalDAV server URL.';
  }
  if (code === 'CALDAV_AUTH_FAILED' || code === 'INVALID_CALDAV_CREDENTIALS') {
    return 'Apple iCloud authentication failed. Verify your Apple ID and App-Specific Password.';
  }
  return err.message || 'Calendar synchronization failed. Please try again.';
}

// ── 3. Live Conferencing Readiness Mapping ───────────────────────────────────

export function resolveConferencingReadiness(
  provider: ConferencingProviderReadinessInput
): ConferencingReadiness {
  if (provider.isSimulated === true) {
    return 'planned';
  }

  const rawReadiness = String(provider.readiness || '').trim().toLowerCase();
  const setupStage = String(provider.setupStage || '').trim().toLowerCase();
  const healthStatus = String(provider.healthStatus || '').trim().toLowerCase();

  if (
    rawReadiness === 'needs_reconnect' ||
    setupStage === 'needs_reconnect' ||
    healthStatus === 'needs_reconnect'
  ) {
    return 'needs_reconnect';
  }

  if (rawReadiness === 'planned') {
    return 'planned';
  }

  if (rawReadiness === 'unconfigured') {
    return 'unconfigured';
  }

  if (rawReadiness === 'live') {
    if (provider.entitled === false || provider.enabled === false) {
      return 'unconfigured';
    }
    return 'live';
  }

  if (provider.entitled === false) {
    return 'unconfigured';
  }

  if ((provider.oauthConnected || provider.connected || provider.configured) && provider.enabled !== false) {
    return 'live';
  }

  return 'unconfigured';
}

export interface ConferencingReadinessDisplay {
  readiness: ConferencingReadiness;
  isLive: boolean;
  badgeLabel: string;
  chipSuffix: string;
  subtitle: string;
  tone: Wave6BadgeTone;
}

export function getConferencingReadinessDisplay(
  provider: ConferencingProviderReadinessInput
): ConferencingReadinessDisplay {
  const setupStage = String(provider.setupStage || '').trim().toLowerCase();
  const readiness = resolveConferencingReadiness(provider);

  if (provider.entitled === false || setupStage === 'addon_locked') {
    return {
      readiness: 'unconfigured',
      isLive: false,
      badgeLabel: 'Add-on Required',
      chipSuffix: ' (Add-on Required)',
      subtitle: 'Activate this add-on in Web Add-on Marketplace to schedule live rooms.',
      tone: 'neutral',
    };
  }

  if (readiness === 'live') {
    const viaOAuth = Boolean(provider.oauthConnected || provider.connected);
    return {
      readiness: 'live',
      isLive: true,
      badgeLabel: 'Live',
      chipSuffix: ' (Live)',
      subtitle: viaOAuth
        ? 'Live OAuth room provisioning enabled'
        : 'Live room generation enabled',
      tone: 'success',
    };
  }

  if (readiness === 'needs_reconnect') {
    return {
      readiness: 'needs_reconnect',
      isLive: false,
      badgeLabel: 'Reconnect Required',
      chipSuffix: ' (Reconnect Required)',
      subtitle: 'OAuth connection expired or revoked — reconnect in Web Settings.',
      tone: 'danger',
    };
  }

  if (readiness === 'planned') {
    return {
      readiness: 'planned',
      isLive: false,
      badgeLabel: 'Planned',
      chipSuffix: ' (Planned)',
      subtitle: 'Provider preview — live room provisioning not yet active.',
      tone: 'warning',
    };
  }

  return {
    readiness: 'unconfigured',
    isLive: false,
    badgeLabel: 'Provider Not Configured',
    chipSuffix: ' (Not Configured)',
    subtitle: 'Provider Not Configured — connect credentials or OAuth in Web Settings.',
    tone: 'warning',
  };
}

export function getMeetingLinkProviderLabel(meetingLink: string | null | undefined): string {
  const url = String(meetingLink || '').toLowerCase();
  if (!url) return 'Online Video Call';
  if (url.includes('zoom.us')) return 'Zoom Meeting';
  if (url.includes('meet.google.com')) return 'Google Meet';
  if (url.includes('teams.microsoft.com') || url.includes('teams.live.com')) {
    return 'Microsoft Teams';
  }
  if (url.includes('zoho')) return 'Zoho Meeting';
  if (url.includes('meet.jit.si') || url.includes('jitsi')) return 'Jitsi Meet';
  return 'Online Video Call';
}
