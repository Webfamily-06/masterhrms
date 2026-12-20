export const MAX_ICS_FILE_BYTES = 2 * 1024 * 1024; // 2 MB server hard cap
export const MAX_ICS_EVENTS_PER_IMPORT = 500;

export type ExternalCalendarProviderId = "google" | "outlook" | "ios";

export type ExternalSyncConflictStrategy = "newest_wins" | "remote_wins" | "local_wins";

export type ExternalProviderConnectionStatus =
  | "connected"
  | "not_connected"
  | "not_configured"
  | "not_entitled"
  | "needs_reconnect"
  | "error";

export type ConferencingReadinessState =
  | "live"
  | "unconfigured"
  | "needs_reconnect"
  | "planned";

export const WAVE6_CALENDAR_ENDPOINTS = {
  icsImport: "/api/calendar/import/ics",
  externalSyncProviders: "/api/calendar/external-sync/providers",
  externalSyncStatus: (provider: ExternalCalendarProviderId) =>
    `/api/calendar/${provider}-sync/status`,
  externalSyncConnect: (provider: ExternalCalendarProviderId) =>
    `/api/calendar/${provider}-sync/connect`,
  externalSyncRun: (provider: ExternalCalendarProviderId) =>
    `/api/calendar/${provider}-sync`,
  externalSyncDisconnect: (provider: ExternalCalendarProviderId) =>
    `/api/calendar/${provider}-sync/disconnect`,
  conferencingProviders: "/api/calendar/conferencing/providers",
  conferencingRooms: "/api/calendar/conferencing/rooms",
  videoConferencingProviders: "/api/video-conferencing/providers",
  videoConferencingMarketplace: "/api/video-conferencing/marketplace",
} as const;

export const EXTERNAL_PROVIDER_META: Record<
  ExternalCalendarProviderId,
  {
    name: string;
    shortName: string;
    addonSlug: string;
    authKind: "oauth" | "caldav";
    description: string;
    setupHint: string;
  }
> = {
  google: {
    name: "Google Calendar",
    shortName: "Google",
    addonSlug: "google-calendar",
    authKind: "oauth",
    description: "Two-way delta sync with your Google Calendar via OAuth 2.0.",
    setupHint: "Requires Google Calendar OAuth client credentials configured by your Workspace Admin.",
  },
  outlook: {
    name: "Outlook Calendar",
    shortName: "Outlook",
    addonSlug: "outlook-calendar",
    authKind: "oauth",
    description: "Two-way Microsoft Graph delta sync with Outlook / Microsoft 365.",
    setupHint: "Requires Microsoft Entra / Outlook OAuth client credentials configured by your Workspace Admin.",
  },
  ios: {
    name: "iOS / iCloud CalDAV",
    shortName: "iCloud CalDAV",
    addonSlug: "ios-calendar",
    authKind: "caldav",
    description: "Two-way CalDAV sync with Apple iCloud Calendar using an App-Specific Password.",
    setupHint: "Generate an App-Specific Password in your Apple Account security settings (HTTPS CalDAV only).",
  },
};

export const CONFLICT_STRATEGY_OPTIONS: ReadonlyArray<{
  value: ExternalSyncConflictStrategy;
  label: string;
  description: string;
}> = [
  {
    value: "newest_wins",
    label: "Newest Wins (Recommended)",
    description: "Keeps whichever copy (MasterHRMS or external) was updated most recently.",
  },
  {
    value: "remote_wins",
    label: "Remote Wins",
    description: "External calendar edits overwrite conflicting MasterHRMS changes.",
  },
  {
    value: "local_wins",
    label: "Local Wins",
    description: "MasterHRMS edits overwrite conflicting external calendar changes.",
  },
];

// ─── Bulk .ics Import Types & Helpers ─────────────────────────────────────────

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
  status: "confirmed" | "tentative" | "cancelled";
  location: string | null;
  recurrenceRule: string | null;
  exdates: string[];
  action: "import" | "skip_duplicate";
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
  success: boolean;
  dryRun: boolean;
  calendarName: string | null;
  summary: IcsImportSummary;
  importedEventIds: string[];
  events: IcsImportEventPreview[];
}

export function normalizeIcsImportResponse(raw: unknown): IcsImportResponse {
  const root = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const payload =
    root.data && typeof root.data === "object" && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  const rawSummary =
    payload.summary && typeof payload.summary === "object"
      ? (payload.summary as Record<string, unknown>)
      : {};

  const rawErrors = Array.isArray(rawSummary.errors) ? rawSummary.errors : [];
  const errors: IcsImportErrorItem[] = rawErrors.map((item, idx) => {
    const rec = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return {
      index: typeof rec.index === "number" ? rec.index : idx,
      uid: typeof rec.uid === "string" ? rec.uid : undefined,
      reason: typeof rec.reason === "string" && rec.reason.trim() ? rec.reason : "Invalid VEVENT entry",
    };
  });

  const rawEvents = Array.isArray(payload.events) ? payload.events : [];
  const events: IcsImportEventPreview[] = rawEvents.map((ev) => {
    const rec = ev && typeof ev === "object" ? (ev as Record<string, unknown>) : {};
    const statusRaw = String(rec.status || "confirmed").toLowerCase();
    const status: IcsImportEventPreview["status"] =
      statusRaw === "tentative" || statusRaw === "cancelled" ? statusRaw : "confirmed";
    return {
      uid: String(rec.uid || ""),
      sourceId: String(rec.sourceId || ""),
      title: String(rec.title || "Untitled Event"),
      startDate: String(rec.startDate || ""),
      endDate: String(rec.endDate || ""),
      allDay: Boolean(rec.allDay),
      timezone: String(rec.timezone || "UTC"),
      status,
      location: typeof rec.location === "string" && rec.location.trim() ? rec.location : null,
      recurrenceRule:
        typeof rec.recurrenceRule === "string" && rec.recurrenceRule.trim() ? rec.recurrenceRule : null,
      exdates: Array.isArray(rec.exdates) ? rec.exdates.map(String) : [],
      action: rec.action === "skip_duplicate" ? "skip_duplicate" : "import",
      eventId: typeof rec.eventId === "string" ? rec.eventId : undefined,
    };
  });

  const importedEventIds = Array.isArray(payload.importedEventIds)
    ? payload.importedEventIds.map(String)
    : [];

  return {
    success: root.success !== false,
    dryRun: Boolean(payload.dryRun),
    calendarName:
      typeof payload.calendarName === "string" && payload.calendarName.trim()
        ? payload.calendarName.trim()
        : null,
    summary: {
      totalParsed: Number(rawSummary.totalParsed ?? events.length) || 0,
      imported: Number(rawSummary.imported ?? importedEventIds.length) || 0,
      wouldImport: Number(rawSummary.wouldImport ?? 0) || 0,
      skippedDuplicates: Number(rawSummary.skippedDuplicates ?? 0) || 0,
      skippedInvalid: Number(rawSummary.skippedInvalid ?? 0) || 0,
      errors,
    },
    importedEventIds,
    events,
  };
}

export function formatIcsImportSummaryText(res: IcsImportResponse): string {
  const { summary, dryRun } = res;
  const parts: string[] = [];
  if (dryRun) {
    parts.push(`${summary.wouldImport} ready to import`);
  } else {
    parts.push(`${summary.imported} imported`);
  }
  parts.push(`${summary.totalParsed} parsed`);
  if (summary.skippedDuplicates > 0) {
    parts.push(`${summary.skippedDuplicates} duplicate${summary.skippedDuplicates === 1 ? "" : "s"} skipped`);
  }
  if (summary.skippedInvalid > 0) {
    parts.push(`${summary.skippedInvalid} invalid skipped`);
  }
  if (summary.errors.length > 0) {
    parts.push(`${summary.errors.length} error${summary.errors.length === 1 ? "" : "s"}`);
  }
  return parts.join(" · ");
}

export function validateIcsClientInput(params: {
  mode: "file" | "paste";
  file: Pick<File, "name" | "size"> | null;
  pastedContent: string;
}): string | null {
  if (params.mode === "file") {
    if (!params.file) {
      return "Choose or drop an .ics file to continue.";
    }
    if (!params.file.name.toLowerCase().endsWith(".ics")) {
      return "Only iCalendar (.ics) files are supported.";
    }
    if (params.file.size <= 0) {
      return "The selected .ics file is empty.";
    }
    if (params.file.size > MAX_ICS_FILE_BYTES) {
      return "ICS file exceeds the maximum allowed size of 2 MB.";
    }
    return null;
  }

  const trimmed = params.pastedContent.trim();
  if (!trimmed) {
    return "Paste RFC 5545 .ics calendar content before continuing.";
  }
  const byteSize = new TextEncoder().encode(trimmed).byteLength;
  if (byteSize > MAX_ICS_FILE_BYTES) {
    return "Pasted ICS content exceeds the maximum allowed size of 2 MB.";
  }
  if (!/BEGIN:VCALENDAR/i.test(trimmed) || !/BEGIN:VEVENT/i.test(trimmed)) {
    return "Content must contain a valid VCALENDAR block with at least one VEVENT.";
  }
  return null;
}

// ─── External Calendar Two-Way Sync Types & Helpers ───────────────────────────

export interface ExternalSyncProviderState {
  provider: ExternalCalendarProviderId;
  addonSlug: string;
  entitled: boolean;
  oauthConfigured: boolean;
  connected: boolean;
  accountEmail: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  status: ExternalProviderConnectionStatus;
  calendarUrl?: string | null;
}

export interface ExternalSyncConflictRecord {
  localEventId: string;
  externalId: string;
  resolution: "remote_applied" | "local_pushed";
  localUpdatedAt: string;
  remoteUpdatedAt: string;
}

export interface ExternalSyncRunResult {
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

export interface ExternalProviderDisplayState {
  label: string;
  tone: "success" | "warning" | "destructive" | "secondary" | "outline";
  helperText: string;
  canConnect: boolean;
  canReconnect: boolean;
  canSync: boolean;
  canDisconnect: boolean;
  isAddonLocked: boolean;
  isUnconfigured: boolean;
}

export function normalizeExternalProvidersResponse(raw: unknown): ExternalSyncProviderState[] {
  const root = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(root.providers)
      ? root.providers
      : Array.isArray(root.data)
        ? root.data
        : [];

  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => {
      const providerRaw = String(item.provider || "").toLowerCase();
      const provider: ExternalCalendarProviderId =
        providerRaw === "outlook" || providerRaw === "ios" ? providerRaw : "google";
      const meta = EXTERNAL_PROVIDER_META[provider];
      const statusRaw = String(item.status || "not_connected").toLowerCase();
      const validStatuses: ExternalProviderConnectionStatus[] = [
        "connected",
        "not_connected",
        "not_configured",
        "not_entitled",
        "needs_reconnect",
        "error",
      ];
      const status = validStatuses.includes(statusRaw as ExternalProviderConnectionStatus)
        ? (statusRaw as ExternalProviderConnectionStatus)
        : "not_connected";

      return {
        provider,
        addonSlug: typeof item.addonSlug === "string" && item.addonSlug ? item.addonSlug : meta.addonSlug,
        entitled: Boolean(item.entitled),
        oauthConfigured: Boolean(item.oauthConfigured),
        connected: Boolean(item.connected),
        accountEmail: typeof item.accountEmail === "string" && item.accountEmail.trim() ? item.accountEmail : null,
        lastSyncAt: typeof item.lastSyncAt === "string" && item.lastSyncAt.trim() ? item.lastSyncAt : null,
        lastError: typeof item.lastError === "string" && item.lastError.trim() ? item.lastError : null,
        status,
        calendarUrl: typeof item.calendarUrl === "string" && item.calendarUrl.trim() ? item.calendarUrl : null,
      };
    });
}

export function resolveExternalProviderDisplayState(
  providerState: ExternalSyncProviderState
): ExternalProviderDisplayState {
  const meta = EXTERNAL_PROVIDER_META[providerState.provider];

  if (providerState.status === "not_entitled" || !providerState.entitled) {
    return {
      label: "Add-on Required",
      tone: "warning",
      helperText: `Activate the ${meta.name} add-on (${providerState.addonSlug}) to enable two-way calendar sync.`,
      canConnect: false,
      canReconnect: false,
      canSync: false,
      canDisconnect: false,
      isAddonLocked: true,
      isUnconfigured: false,
    };
  }

  if (
    providerState.status === "not_configured" ||
    (meta.authKind === "oauth" && !providerState.oauthConfigured)
  ) {
    return {
      label: "Provider Not Configured",
      tone: "outline",
      helperText: meta.setupHint,
      canConnect: false,
      canReconnect: false,
      canSync: false,
      canDisconnect: false,
      isAddonLocked: false,
      isUnconfigured: true,
    };
  }

  if (providerState.status === "needs_reconnect") {
    return {
      label: "Reconnect Required",
      tone: "destructive",
      helperText:
        providerState.lastError ||
        `${meta.name} authorization expired or was revoked. Reconnect your account to resume syncing.`,
      canConnect: true,
      canReconnect: true,
      canSync: false,
      canDisconnect: providerState.connected,
      isAddonLocked: false,
      isUnconfigured: false,
    };
  }

  if (providerState.status === "error") {
    return {
      label: "Sync Error",
      tone: "destructive",
      helperText: providerState.lastError || `Last sync with ${meta.name} reported an error.`,
      canConnect: !providerState.connected,
      canReconnect: providerState.connected,
      canSync: providerState.connected,
      canDisconnect: providerState.connected,
      isAddonLocked: false,
      isUnconfigured: false,
    };
  }

  if (providerState.connected && providerState.status === "connected") {
    return {
      label: "Connected",
      tone: "success",
      helperText: providerState.accountEmail
        ? `Linked to ${providerState.accountEmail}`
        : `${meta.name} account connected and ready for two-way sync.`,
      canConnect: false,
      canReconnect: false,
      canSync: true,
      canDisconnect: true,
      isAddonLocked: false,
      isUnconfigured: false,
    };
  }

  return {
    label: "Not Connected",
    tone: "secondary",
    helperText: meta.description,
    canConnect: true,
    canReconnect: false,
    canSync: false,
    canDisconnect: false,
    isAddonLocked: false,
    isUnconfigured: false,
  };
}

export function normalizeExternalSyncRunResult(
  raw: unknown,
  fallbackProvider: ExternalCalendarProviderId
): ExternalSyncRunResult {
  const root = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const payload =
    root.data && typeof root.data === "object" && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  const pulled = (payload.pulled && typeof payload.pulled === "object"
    ? payload.pulled
    : {}) as Record<string, unknown>;
  const pushed = (payload.pushed && typeof payload.pushed === "object"
    ? payload.pushed
    : {}) as Record<string, unknown>;

  const rawConflicts = Array.isArray(payload.conflicts) ? payload.conflicts : [];
  const conflicts: ExternalSyncConflictRecord[] = rawConflicts.map((c) => {
    const rec = c && typeof c === "object" ? (c as Record<string, unknown>) : {};
    return {
      localEventId: String(rec.localEventId || ""),
      externalId: String(rec.externalId || ""),
      resolution: rec.resolution === "local_pushed" ? "local_pushed" : "remote_applied",
      localUpdatedAt: String(rec.localUpdatedAt || ""),
      remoteUpdatedAt: String(rec.remoteUpdatedAt || ""),
    };
  });

  const provRaw = String(payload.provider || fallbackProvider).toLowerCase();
  const provider: ExternalCalendarProviderId =
    provRaw === "outlook" || provRaw === "ios" || provRaw === "google" ? provRaw : fallbackProvider;

  return {
    provider,
    status: String(payload.status || "synced"),
    syncedAt: typeof payload.syncedAt === "string" && payload.syncedAt ? payload.syncedAt : new Date().toISOString(),
    pulled: {
      created: Number(pulled.created ?? 0) || 0,
      updated: Number(pulled.updated ?? 0) || 0,
      deleted: Number(pulled.deleted ?? 0) || 0,
    },
    pushed: {
      created: Number(pushed.created ?? 0) || 0,
      updated: Number(pushed.updated ?? 0) || 0,
      deleted: Number(pushed.deleted ?? 0) || 0,
    },
    conflicts,
    syncCursor: typeof payload.syncCursor === "string" ? payload.syncCursor : null,
  };
}

export function formatExternalSyncRunSummary(result: ExternalSyncRunResult): string {
  const pullText = `Pulled +${result.pulled.created} / ~${result.pulled.updated} / -${result.pulled.deleted}`;
  const pushText = `Pushed +${result.pushed.created} / ~${result.pushed.updated} / -${result.pushed.deleted}`;
  const conflictCount = result.conflicts.length;
  const conflictText = `${conflictCount} conflict${conflictCount === 1 ? "" : "s"}`;
  return `${pullText} · ${pushText} · ${conflictText}`;
}

export function formatSyncTimestamp12h(
  iso: string | null | undefined,
  timeZone?: string | null
): string {
  if (!iso) return "Never synced";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Never synced";
  const safeTz = (() => {
    if (timeZone && timeZone.trim()) {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: timeZone.trim() });
        return timeZone.trim();
      } catch {
        // fall through to UTC
      }
    }
    return "UTC";
  })();
  try {
    const datePart = new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(d);
    const timePart = new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(d);
    return `${datePart}, ${timePart}`;
  } catch {
    return d.toLocaleString("en-US", { hour12: true });
  }
}

export function validateIosCaldavConnectInput(input: {
  appleId: string;
  appSpecificPassword: string;
  caldavUrl?: string;
}): string | null {
  const appleId = input.appleId.trim();
  if (!appleId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(appleId)) {
    return "Enter a valid Apple ID email address.";
  }
  if (!input.appSpecificPassword.trim()) {
    return "Enter an Apple App-Specific Password.";
  }
  const url = (input.caldavUrl || "").trim();
  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:") {
        return "CalDAV server URL must use HTTPS.";
      }
    } catch {
      return "Enter a valid HTTPS CalDAV server URL (e.g. https://caldav.icloud.com).";
    }
  }
  return null;
}

// ─── Live Conferencing Readiness Alignment ────────────────────────────────────

export interface ConferencingReadinessInput {
  readiness?: string | null;
  isSimulated?: boolean | null;
  oauthConnected?: boolean | null;
  configured?: boolean | null;
  enabled?: boolean | null;
}

export interface ConferencingReadinessDisplay {
  state: ConferencingReadinessState;
  label: "Live Room Join" | "Provider Not Configured" | "Reconnect Required" | "Sandbox / Planned";
  badgeVariant: "soft" | "outline" | "destructive";
  isLive: boolean;
  canProvision: boolean;
  description: string;
}

export function resolveConferencingReadinessDisplay(
  input: ConferencingReadinessInput
): ConferencingReadinessDisplay {
  const readiness = String(input.readiness || "").toLowerCase();

  // Backward compatibility with legacy "planned" / simulated payloads (e.g. Stage D Playwright mocks)
  if (readiness === "planned" || input.isSimulated === true) {
    return {
      state: "planned",
      label: "Sandbox / Planned",
      badgeVariant: "outline",
      isLive: false,
      canProvision: false,
      description: "Provider is in legacy planned/sandbox preview mode.",
    };
  }

  if (readiness === "needs_reconnect") {
    return {
      state: "needs_reconnect",
      label: "Reconnect Required",
      badgeVariant: "destructive",
      isLive: false,
      canProvision: false,
      description: "OAuth credentials expired or were revoked. Reconnect this provider to create live meeting rooms.",
    };
  }

  if (readiness === "live" && !input.isSimulated) {
    return {
      state: "live",
      label: "Live Room Join",
      badgeVariant: "soft",
      isLive: true,
      canProvision: true,
      description: input.oauthConnected
        ? "Live OAuth provisioning active — generates real join URLs."
        : "Live room provisioning active — generates real join URLs.",
    };
  }

  if (readiness === "unconfigured") {
    return {
      state: "unconfigured",
      label: "Provider Not Configured",
      badgeVariant: "outline",
      isLive: false,
      canProvision: false,
      description: "Configure live credentials or connect OAuth to enable real meeting room provisioning.",
    };
  }

  // Fallback when readiness field is omitted by older endpoints
  if (input.configured && input.enabled && !input.isSimulated) {
    return {
      state: "live",
      label: "Live Room Join",
      badgeVariant: "soft",
      isLive: true,
      canProvision: true,
      description: "Live room provisioning active.",
    };
  }

  return {
    state: "unconfigured",
    label: "Provider Not Configured",
    badgeVariant: "outline",
    isLive: false,
    canProvision: false,
    description: "Configure live credentials or connect OAuth to enable real meeting room provisioning.",
  };
}

// ─── Structured API Error Formatter ───────────────────────────────────────────

export function extractWave6ApiError(err: unknown, fallback: string): string {
  if (!err || typeof err !== "object") return fallback;
  const anyErr = err as {
    status?: number;
    code?: string;
    message?: string;
    response?: { status?: number; data?: { code?: string; error?: string } };
    data?: { code?: string; error?: string };
  };
  const code = anyErr.code || anyErr.response?.data?.code || anyErr.data?.code || "";
  const status = anyErr.status || anyErr.response?.status;
  const serverMsg = anyErr.response?.data?.error || anyErr.data?.error || anyErr.message || "";

  switch (code) {
    case "ICS_PAYLOAD_TOO_LARGE":
      return "ICS file exceeds the maximum allowed size of 2 MB.";
    case "ICS_EVENT_LIMIT_EXCEEDED":
      return "ICS import exceeds the maximum limit of 500 events per import.";
    case "PROVIDER_NOT_CONFIGURED":
      return serverMsg || "Provider is not configured yet. Ask your Workspace Admin to configure OAuth credentials.";
    case "ACCOUNT_NOT_CONNECTED":
      return serverMsg || "Connect your external calendar account before running a sync.";
    case "CALDAV_AUTH_FAILED":
      return serverMsg || "Apple iCloud CalDAV rejected the Apple ID or App-Specific Password.";
    case "SSRF_BLOCKED":
      return serverMsg || "The CalDAV server URL was blocked by SSRF security policy. Use a public HTTPS endpoint.";
    case "ADDON_NOT_ENTITLED":
    case "ADDON_REQUIRED":
      return serverMsg || "This external calendar add-on is not active on your current workspace plan.";
    case "RBAC_EXPLICIT_DENY":
      return serverMsg || "This calendar action is explicitly restricted for your account.";
    default:
      if (status === 413) return "ICS file exceeds the maximum allowed size of 2 MB.";
      if (status === 403 && !serverMsg) return "Add-on entitlement or permission required for this operation.";
      return serverMsg || fallback;
  }
}
