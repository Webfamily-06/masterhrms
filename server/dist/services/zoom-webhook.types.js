"use strict";
/**
 * Typed OpenAPI 3.1.1 contracts and sanitization helpers for Zoom Meetings, Webinars,
 * Cloud Recording, AI Companion, and TSP Webhooks.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SUPPORTED_ZOOM_WEBHOOK_EVENT_CATALOG = exports.MAX_STORED_ZOOM_WEBHOOK_EVENTS = exports.ZOOM_DEFAULT_REPLAY_WINDOW_SECONDS = exports.ZOOM_SIGNATURE_VERSION = exports.ZOOM_WEBHOOK_EVENTS_SETTING_KEY = void 0;
exports.classifyZoomWebhookEvent = classifyZoomWebhookEvent;
exports.sanitizeZoomWebhookPayload = sanitizeZoomWebhookPayload;
exports.ZOOM_WEBHOOK_EVENTS_SETTING_KEY = "zoom_webhook_events";
exports.ZOOM_SIGNATURE_VERSION = "v0";
exports.ZOOM_DEFAULT_REPLAY_WINDOW_SECONDS = 300; // 5 minutes
exports.MAX_STORED_ZOOM_WEBHOOK_EVENTS = 200;
exports.SUPPORTED_ZOOM_WEBHOOK_EVENT_CATALOG = [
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
function classifyZoomWebhookEvent(eventName) {
    const e = String(eventName || "").trim().toLowerCase();
    if (e === "endpoint.url_validation")
        return "validation";
    if (e === "meeting.risk_alert" || e === "meeting.alert")
        return "meeting_security_alert";
    if (e === "meeting.chat_message_file_sent")
        return "meeting_chat_dlp";
    if (e === "meeting.summary_completed" ||
        e === "meeting.summary_shared" ||
        e === "meeting.summary_recovered" ||
        e === "meeting.summary_trashed" ||
        e === "meeting.summary_deleted" ||
        e === "meeting.aic_transcript_completed" ||
        e === "meeting.ai_companion_started" ||
        e === "meeting.ai_companion_stopped" ||
        e === "meeting.ai_companion_assets_deleted") {
        return "meeting_ai_summary";
    }
    if (e.startsWith("meeting.participant_") || e.startsWith("meeting.registration_") || e.startsWith("meeting.invitation_") || e === "meeting.breakout_room_sharing_ended" || e === "meeting.device_tested") {
        return "meeting_participant";
    }
    if (e.startsWith("meeting."))
        return "meeting_lifecycle";
    if (e.startsWith("webinar."))
        return "webinar";
    if (e.startsWith("recording."))
        return "recording";
    if (e.startsWith("user.tsp_"))
        return "tsp";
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
function sanitizeZoomWebhookPayload(input, depth = 0) {
    if (depth > 8 || !input || typeof input !== "object" || Array.isArray(input)) {
        return {};
    }
    const redactValue = (val, curDepth) => {
        if (curDepth > 8)
            return "[TRUNCATED]";
        if (Array.isArray(val)) {
            return val.slice(0, 50).map((item) => redactValue(item, curDepth + 1));
        }
        if (val && typeof val === "object") {
            const out = {};
            for (const [k, v] of Object.entries(val)) {
                if (REDACTED_KEYS.has(k.toLowerCase())) {
                    out[k] = "[REDACTED]";
                }
                else if (k.toLowerCase() === "download_url" && typeof v === "string" && v.includes("access_token=")) {
                    out[k] = v.replace(/access_token=[^&]+/gi, "access_token=[REDACTED]");
                }
                else {
                    out[k] = redactValue(v, curDepth + 1);
                }
            }
            return out;
        }
        return val;
    };
    return redactValue(input, depth);
}
