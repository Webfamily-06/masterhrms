/**
 * Typed OpenAPI 3.1.1 contracts and sanitization helpers for Zoom Meetings, Webinars,
 * Cloud Recording, AI Companion, and TSP Webhooks.
 */

export const ZOOM_WEBHOOK_EVENTS_SETTING_KEY = "zoom_webhook_events";
export const ZOOM_SIGNATURE_VERSION = "v0";
export const ZOOM_DEFAULT_REPLAY_WINDOW_SECONDS = 300; // 5 minutes
export const MAX_STORED_ZOOM_WEBHOOK_EVENTS = 200;

export type ZoomMeetingTypeCode = 0 | 1 | 2 | 3 | 4 | 7 | 8 | 10;
export type ZoomWebinarTypeCode = 5 | 6 | 9;
export type ZoomRecordingContainerTypeCode = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 99 | 100;

export interface ZoomCustomKey {
  key: string;
  value: string;
}

export interface ZoomTrackingField {
  field: string;
  value: string;
}

export interface ZoomOccurrence {
  occurrence_id: string;
  start_time: string;
  duration?: number;
  status?: "available" | "deleted" | string;
}

export interface ZoomParticipantPayload {
  id?: string;
  user_id?: string;
  parent_user_id?: string;
  participant_user_id?: string;
  participant_uuid?: string;
  user_name?: string;
  email?: string;
  phone_number?: string | number;
  customer_key?: string;
  registrant_id?: string;
  join_time?: string;
  leave_time?: string;
  leave_reason?: string;
  date_time?: string;
  old_role?: "host" | "co-host" | "attendee" | string;
  new_role?: "host" | "co-host" | "attendee" | string;
  invitee_name?: string;
  sharing_details?: {
    content?: "application" | "whiteboard" | "desktop" | "airplay" | "camera" | "unknown" | string;
    date_time?: string;
    file_link?: string;
    link_source?: "" | "deep_link" | "in_meeting" | string;
    source?: "" | "dropbox" | string;
  };
  feedback?: {
    satisfied?: boolean;
    comments?: string | null;
    feedback_details?: Array<{ id: string; name: string }> | null;
  };
}

export interface ZoomRegistrantPayload {
  id?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  join_url?: string;
  participant_pin_code?: number;
  tracking_source?: {
    id: string;
    source_name: string;
    tracking_url: string;
  };
}

export interface ZoomRecurrenceSpec {
  type?: 1 | 2 | 3 | number;
  repeat_interval?: number;
  weekly_days?: string;
  monthly_day?: number;
  monthly_week?: -1 | 1 | 2 | 3 | 4 | number;
  monthly_week_day?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | number;
  end_times?: number;
  end_date_time?: string;
}

export interface ZoomMeetingUpdatedSettings {
  allow_host_control_participant_mute_state?: boolean;
  allow_participants_to_transcribe_meetings_with_my_notes?: {
    enable?: boolean;
    participant_scope?: "organization" | "all" | string;
  };
  alternative_hosts?: string;
  approval_type?: 0 | 1 | 2 | number;
  audio?: "telephony" | "voip" | "both" | string;
  authentication_domains?: string;
  authentication_name?: string;
  authentication_option?: string;
  auto_recording?: "local" | "cloud" | "none" | string;
  auto_start_ai_companion_questions?: boolean;
  auto_start_meeting_summary?: boolean;
  continuous_meeting_chat?: {
    enable?: boolean;
    channel_id?: string;
    auto_add_invited_external_users?: boolean;
    auto_add_meeting_participants?: boolean;
  };
  disable_recording_control?: "none" | "all" | string;
  email_in_attendee_report?: boolean;
  enforce_login?: boolean;
  enforce_login_domains?: string;
  host_video?: boolean;
  jbh_time?: 0 | 5 | 10 | number;
  join_before_host?: boolean;
  language_interpretation?: {
    enable: boolean;
    interpreters?: Array<{ email?: string; interpreter_languages?: string; languages?: string }>;
  };
  meeting_authentication?: boolean;
  meeting_invitees?: Array<{ email?: string }>;
  mute_upon_entry?: boolean;
  participant_video?: boolean;
  prevent_screen_capture?: boolean;
  registration_type?: 1 | 2 | 3 | number;
  sign_language_interpretation?: {
    enable: boolean;
    interpreters?: Array<{ email?: string; sign_language?: string }>;
  };
  summary_template_id?: string;
  support_participants_receive_summary?: boolean;
  use_pmi?: boolean;
  waiting_room?: boolean;
  watermark?: boolean;
  who_can_ask_questions?: 1 | 2 | 3 | 4 | 5 | number;
  who_will_receive_summary?: 1 | 2 | 3 | 4 | number;
}

export interface ZoomRiskAlertDetails {
  meeting_url?: string;
  post_platform?: string;
  post_time?: string;
  post_user?: string;
  social_link?: string;
  recommended_enable_settings?: string[];
  recommended_disable_settings?: string[];
}

export interface ZoomDeviceTestResult {
  user_id?: string;
  user_name?: string;
  camera_status?: 0 | 1 | 2 | number;
  microphone_status?: 0 | 1 | 2 | number;
  speaker_status?: 0 | 1 | 2 | number;
  os?: string;
}

export interface ZoomChatMessageFilePayload {
  date_time?: string;
  sender_session_id?: string;
  sender_name?: string;
  sender_email?: string;
  sender_type?: "host" | "guest" | string;
  sender_context?: "meeting" | "breakout_room" | string;
  recipient_session_id?: string;
  recipient_name?: string;
  recipient_email?: string;
  recipient_type?: "everyone" | "host" | "guest" | "group" | "host_group" | string;
  recipient_context?: "meeting" | "breakout_room" | string;
  message_id?: string;
  file_id?: string;
  file_name?: string;
  file_size?: number;
  file_type?: string;
  file_owner_id?: string;
  download_url?: string;
}

export interface ZoomAiCompanionState {
  questions?: boolean;
  summary?: boolean;
  deleted_assets?: Array<"transcripts" | "summaries" | string>;
}

export interface ZoomRecordingArchiveFile {
  id?: string;
  file_type?: "MP4" | "M4A" | "TRANSCRIPT" | "CHAT" | "CC" | "CHAT_MESSAGE" | string;
  file_extension?: string;
  file_name?: string;
  file_size?: number;
  download_url?: string;
  status?: "completed" | "processing" | "failed" | string;
  recording_type?: string;
  individual?: boolean;
  participant_email?: string;
  participant_join_time?: string;
  participant_leave_time?: string;
  encryption_fingerprint?: string;
  number_of_messages?: number;
  storage_location?: string;
}

export interface ZoomWebhookObjectPayload {
  id?: string | number;
  uuid?: string;
  meeting_id?: string | number;
  meeting_uuid?: string;
  meeting_number?: string | number;
  breakout_room_uuid?: string;
  parent_meeting_id?: string;
  recurrence_event_id?: string;
  host_id?: string;
  host_account_id?: string;
  host_email?: string;
  meeting_host_id?: string;
  meeting_host_email?: string;
  topic?: string;
  meeting_topic?: string;
  agenda?: string;
  type?: number;
  start_time?: string;
  end_time?: string;
  meeting_start_time?: string;
  meeting_end_time?: string;
  complete_time?: string;
  timezone?: string;
  duration?: number;
  duration_in_second?: number;
  join_url?: string;
  registration_url?: string;
  password?: string;
  practice_session?: boolean;
  status?: string;
  is_breakout_room?: boolean;
  meeting_type?: "internal" | "external" | string;
  account_name?: string;
  recording_count?: number;
  total_size?: number;
  group_id?: string;
  custom_keys?: ZoomCustomKey[];
  tracking_fields?: ZoomTrackingField[];
  occurrences?: ZoomOccurrence[];
  settings?: ZoomMeetingUpdatedSettings;
  recurrence?: ZoomRecurrenceSpec;
  participant?: ZoomParticipantPayload;
  registrant?: ZoomRegistrantPayload;
  test_result?: ZoomDeviceTestResult;
  armn_details?: ZoomRiskAlertDetails;
  ai_companion?: ZoomAiCompanionState;
  chat_message_file?: ZoomChatMessageFilePayload;
  archive_files?: ZoomRecordingArchiveFile[];
  issues?: string[];
  // Summary & Transcript fields
  summary_title?: string;
  summary_content?: string;
  summary_overview?: string;
  summary_created_time?: string;
  summary_last_modified_time?: string;
  summary_start_time?: string;
  summary_end_time?: string;
  share_with_users?: Array<{ user_email: string }>;
  file_id?: string;
  attach_type?: string;
  // TSP fields
  email?: string;
  tsp_credentials?: {
    conference_code?: string;
    leader_pin?: string;
    tsp_bridge?: string;
    dial_in_numbers?: Array<{
      code?: string;
      number?: string;
      type?: "toll" | "tollfree" | "media_link" | string;
      country_label?: "US_TSP_TB" | "EU_TSP_TB" | string;
    }>;
  };
  [key: string]: unknown;
}

export interface ZoomWebhookEnvelope {
  event: string;
  event_ts?: number;
  download_token?: string;
  payload: {
    plainToken?: string;
    account_id?: string;
    operator?: string;
    operator_id?: string;
    operation?: "all" | "single" | "range" | string;
    scope?: "single" | "all" | "range" | string;
    time_stamp?: number;
    old_object?: Record<string, unknown> | null;
    object?: ZoomWebhookObjectPayload;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export type ZoomSupportedWebhookCategory =
  | "validation"
  | "meeting_lifecycle"
  | "meeting_participant"
  | "meeting_ai_summary"
  | "meeting_security_alert"
  | "meeting_chat_dlp"
  | "webinar"
  | "recording"
  | "tsp"
  | "other";

export interface StoredZoomWebhookEventRecord {
  id: string;
  dedupKey: string;
  tenantId: string;
  event: string;
  category: ZoomSupportedWebhookCategory;
  eventTs: number;
  occurredAt: string;
  receivedAt: string;
  accountId: string | null;
  meetingId: string | null;
  meetingUuid: string | null;
  topic: string | null;
  operator: string | null;
  operation: string | null;
  matchedZoomMeetingIds: string[];
  matchedMeetingIds: string[];
  matchedCalendarEventIds: string[];
  summaryText: string;
  sanitizedPayload: Record<string, unknown>;
}

export interface ZoomWebhookEventsState {
  dedupKeys: Array<{ key: string; expiresAt: number }>;
  events: StoredZoomWebhookEventRecord[];
}

export const SUPPORTED_ZOOM_WEBHOOK_EVENT_CATALOG: ReadonlyArray<{
  event: string;
  category: ZoomSupportedWebhookCategory;
  description: string;
}> = [
  { event: "endpoint.url_validation", category: "validation", description: "Zoom Marketplace endpoint HMAC URL challenge verification" },
  { event: "meeting.started", category: "meeting_lifecycle", description: "Marks matched ZoomMeeting started & Meeting in_progress" },
  { event: "meeting.ended", category: "meeting_lifecycle", description: "Marks matched ZoomMeeting ended & Meeting completed" },
  { event: "meeting.created", category: "meeting_lifecycle", description: "Logs scheduled meeting creation & emits calendar/meeting realtime sync" },
  { event: "meeting.updated", category: "meeting_lifecycle", description: "Syncs topic, schedule window, timezone, and join URL across ZoomMeeting, Meeting & CalendarEvent" },
  { event: "meeting.deleted", category: "meeting_lifecycle", description: "Cancels matched ZoomMeeting, Meeting & CalendarEvent respecting recurrence scope/operation" },
  { event: "meeting.recovered", category: "meeting_lifecycle", description: "Restores cancelled ZoomMeeting, Meeting & CalendarEvent back to scheduled/confirmed" },
  { event: "meeting.converted_to_webinar", category: "meeting_lifecycle", description: "Records webinar conversion metadata & emits realtime update" },
  { event: "meeting.participant_joined", category: "meeting_participant", description: "Marks matching MeetingAttendee attendanceStatus='present' & notifies workspace" },
  { event: "meeting.participant_left", category: "meeting_participant", description: "Records participant departure timestamp & leave reason" },
  { event: "meeting.participant_jbh_waiting", category: "meeting_participant", description: "Alerts host when participant waits for host to join (JBH disabled)" },
  { event: "meeting.participant_jbh_waiting_left", category: "meeting_participant", description: "Records waiting participant leaving prior to host join" },
  { event: "meeting.participant_jbh_joined", category: "meeting_participant", description: "Marks matching attendee present when joining before host" },
  { event: "meeting.participant_joined_waiting_room", category: "meeting_participant", description: "Emits realtime waiting-room admission alert for meeting host" },
  { event: "meeting.participant_admitted", category: "meeting_participant", description: "Records waiting-room admission event" },
  { event: "meeting.participant_left_waiting_room", category: "meeting_participant", description: "Records waiting-room departure event" },
  { event: "meeting.participant_left_breakout_room", category: "meeting_participant", description: "Records breakout room departure details" },
  { event: "meeting.breakout_room_sharing_ended", category: "meeting_participant", description: "Logs breakout room screenshare stop telemetry" },
  { event: "meeting.participant_phone_callout_ringing", category: "meeting_participant", description: "Logs PSTN phone call-out invitee ringing status" },
  { event: "meeting.invitation_dispatched", category: "meeting_participant", description: "Logs dispatched in-client meeting invitation" },
  { event: "meeting.invitation_accepted", category: "meeting_participant", description: "Updates matching MeetingAttendee RSVP to 'accepted'" },
  { event: "meeting.registration_approved", category: "meeting_participant", description: "Records approved meeting registrant (omitting join_url/PIN secrets from logs)" },
  { event: "meeting.registration_denied", category: "meeting_participant", description: "Records denied meeting registrant" },
  { event: "meeting.device_tested", category: "meeting_participant", description: "Records participant camera/mic/speaker health telemetry" },
  { event: "meeting.summary_completed", category: "meeting_ai_summary", description: "Appends AI Companion summary note to matched HR MeetingMinute" },
  { event: "meeting.summary_shared", category: "meeting_ai_summary", description: "Records summary sharing recipients onto matched HR MeetingMinute" },
  { event: "meeting.summary_recovered", category: "meeting_ai_summary", description: "Restores/appends recovered AI summary entry on matched HR MeetingMinute" },
  { event: "meeting.aic_transcript_completed", category: "meeting_ai_summary", description: "Records durable_transcript file reference on matched HR MeetingMinute" },
  { event: "meeting.ai_companion_started", category: "meeting_ai_summary", description: "Logs AI Companion activation (questions/summary)" },
  { event: "meeting.ai_companion_stopped", category: "meeting_ai_summary", description: "Logs AI Companion stop event" },
  { event: "meeting.ai_companion_assets_deleted", category: "meeting_ai_summary", description: "Audits deletion of AI Companion transcripts/summaries" },
  { event: "meeting.risk_alert", category: "meeting_security_alert", description: "High-severity At-Risk Meeting Notifier (ARMN) security alert & admin notification" },
  { event: "meeting.alert", category: "meeting_security_alert", description: "Meeting QOS network/audio/video/CPU alert audit & realtime notice" },
  { event: "meeting.chat_message_file_sent", category: "meeting_chat_dlp", description: "In-meeting chat DLP file transfer audit log (without persisting download tokens)" },
  { event: "webinar.ended", category: "webinar", description: "Logs webinar completion event" },
  { event: "webinar.deleted", category: "webinar", description: "Logs webinar deletion event with operation scope" },
  { event: "webinar.recovered", category: "webinar", description: "Logs webinar recovery event" },
  { event: "webinar.converted_to_meeting", category: "webinar", description: "Logs webinar-to-meeting conversion" },
  { event: "webinar.participant_role_changed", category: "webinar", description: "Logs webinar host/co-host/attendee role change" },
  { event: "webinar.registration_denied", category: "webinar", description: "Logs denied webinar registrant" },
  { event: "webinar.registration_approved", category: "webinar", description: "Logs approved webinar registrant" },
  { event: "webinar.participant_feedback", category: "webinar", description: "Logs webinar CSAT feedback & quality tags" },
  { event: "webinar.chat_message_file_downloaded", category: "webinar", description: "Logs webinar chat file DLP download event" },
  { event: "recording.completed", category: "recording", description: "Logs cloud recording availability without persisting download_token" },
  { event: "recording.registration_approved", category: "recording", description: "Logs on-demand recording registrant approval" },
  { event: "recording.archive_files_completed", category: "recording", description: "Logs FINRA/compliance archive file metadata without persisting download_token" },
  { event: "user.tsp_created", category: "tsp", description: "Logs TSP audio credential creation (with PINs redacted)" },
  { event: "user.tsp_deleted", category: "tsp", description: "Logs TSP audio credential deletion (with PINs redacted)" },
];

export function classifyZoomWebhookEvent(eventName: string): ZoomSupportedWebhookCategory {
  const e = String(eventName || "").trim().toLowerCase();
  if (e === "endpoint.url_validation") return "validation";
  if (e === "meeting.risk_alert" || e === "meeting.alert") return "meeting_security_alert";
  if (e === "meeting.chat_message_file_sent") return "meeting_chat_dlp";
  if (
    e === "meeting.summary_completed" ||
    e === "meeting.summary_shared" ||
    e === "meeting.summary_recovered" ||
    e === "meeting.summary_trashed" ||
    e === "meeting.summary_deleted" ||
    e === "meeting.aic_transcript_completed" ||
    e === "meeting.ai_companion_started" ||
    e === "meeting.ai_companion_stopped" ||
    e === "meeting.ai_companion_assets_deleted"
  ) {
    return "meeting_ai_summary";
  }
  if (e.startsWith("meeting.participant_") || e.startsWith("meeting.registration_") || e.startsWith("meeting.invitation_") || e === "meeting.breakout_room_sharing_ended" || e === "meeting.device_tested") {
    return "meeting_participant";
  }
  if (e.startsWith("meeting.")) return "meeting_lifecycle";
  if (e.startsWith("webinar.")) return "webinar";
  if (e.startsWith("recording.")) return "recording";
  if (e.startsWith("user.tsp_")) return "tsp";
  return "other";
}

const REDACTED_KEYS = new Set([
  "download_token",
  "password",
  "encrypted_password",
  "h323_password",
  "pstn_password",
  "leader_pin",
  "participant_pin_code",
  "client_secret",
  "webhook_secret",
  "access_token",
  "refresh_token",
  "authorization",
]);

/**
 * Deeply clones and redacts credentials, download tokens, passwords, and PINs before
 * writing incoming Zoom webhook payloads into Setting JSON or AuditLog tables.
 */
export function sanitizeZoomWebhookPayload(input: unknown, depth = 0): Record<string, unknown> {
  if (depth > 8 || !input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }
  const redactValue = (val: unknown, curDepth: number): unknown => {
    if (curDepth > 8) return "[TRUNCATED]";
    if (Array.isArray(val)) {
      return val.slice(0, 50).map((item) => redactValue(item, curDepth + 1));
    }
    if (val && typeof val === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (REDACTED_KEYS.has(k.toLowerCase())) {
          out[k] = "[REDACTED]";
        } else if (k.toLowerCase() === "download_url" && typeof v === "string" && v.includes("access_token=")) {
          out[k] = v.replace(/access_token=[^&]+/gi, "access_token=[REDACTED]");
        } else {
          out[k] = redactValue(v, curDepth + 1);
        }
      }
      return out;
    }
    return val;
  };
  return redactValue(input, depth) as Record<string, unknown>;
}
