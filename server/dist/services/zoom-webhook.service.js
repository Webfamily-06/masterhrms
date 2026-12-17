"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ZoomWebhookService = exports.ZoomWebhookError = void 0;
exports.computeZoomSignature = computeZoomSignature;
exports.computeZoomValidationToken = computeZoomValidationToken;
exports.isTimestampWithinReplayWindow = isTimestampWithinReplayWindow;
exports.verifyZoomWebhookSignature = verifyZoomWebhookSignature;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const calendar_feed_helpers_1 = require("../lib/calendar-feed-helpers");
const calendar_timezone_1 = require("../lib/calendar-timezone");
const audit_service_1 = require("./audit.service");
const booking_conferencing_service_1 = require("./booking-conferencing.service");
const notification_service_1 = require("./notification.service");
const socket_1 = require("../socket");
const zoom_webhook_types_1 = require("./zoom-webhook.types");
const DEDUP_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_DEDUP_KEYS = 1000;
class ZoomWebhookError extends Error {
    statusCode;
    code;
    constructor(code, message, statusCode = 400) {
        super(message);
        this.name = "ZoomWebhookError";
        this.code = code;
        this.statusCode = statusCode;
    }
}
exports.ZoomWebhookError = ZoomWebhookError;
function getDb() {
    return prisma_1.rawPrisma || prisma_1.prisma;
}
class PrismaZoomWebhookDbAdapter {
    async findZoomMeetings(tenantId, zoomMeetingId) {
        const db = getDb();
        if (!zoomMeetingId || typeof db?.zoomMeeting?.findMany !== "function")
            return [];
        return db.zoomMeeting.findMany({
            where: {
                tenantId,
                OR: [
                    { zoomMeetingId },
                    { joinUrl: { contains: zoomMeetingId } },
                    { startUrl: { contains: zoomMeetingId } },
                ],
            },
            select: { id: true, zoomMeetingId: true, status: true },
        });
    }
    async updateZoomMeeting(id, tenantId, data) {
        const db = getDb();
        if (typeof db?.zoomMeeting?.updateMany !== "function")
            return;
        await db.zoomMeeting.updateMany({
            where: { id, tenantId },
            data,
        });
    }
    async findHrMeetings(tenantId, zoomMeetingId) {
        const db = getDb();
        if (!zoomMeetingId || typeof db?.meeting?.findMany !== "function")
            return [];
        return db.meeting.findMany({
            where: {
                tenantId,
                OR: [
                    { meetingUrl: { contains: zoomMeetingId } },
                    { agenda: { contains: zoomMeetingId } },
                ],
            },
            include: {
                organizer: { select: { id: true, userId: true, email: true } },
                attendees: {
                    include: {
                        employee: { select: { id: true, userId: true, email: true } },
                    },
                },
            },
        });
    }
    async updateHrMeeting(id, tenantId, data) {
        const db = getDb();
        if (typeof db?.meeting?.updateMany !== "function")
            return;
        await db.meeting.updateMany({
            where: { id, tenantId },
            data,
        });
    }
    async updateMeetingAttendee(attendeeId, data) {
        const db = getDb();
        if (typeof db?.meetingAttendee?.update !== "function")
            return;
        await db.meetingAttendee.update({
            where: { id: attendeeId },
            data,
        });
    }
    async createMeetingMinuteIfNew(params) {
        const db = getDb();
        if (typeof db?.meetingMinute?.findFirst !== "function" || typeof db?.meetingMinute?.create !== "function") {
            return false;
        }
        const existing = await db.meetingMinute.findFirst({
            where: {
                tenantId: params.tenantId,
                meetingId: params.meetingId,
                topic: params.topic,
                content: params.content,
            },
            select: { id: true },
        });
        if (existing)
            return false;
        await db.meetingMinute.create({
            data: {
                tenantId: params.tenantId,
                meetingId: params.meetingId,
                topic: params.topic.slice(0, 255),
                type: params.type,
                content: params.content,
                recordedByName: params.recordedByName ? params.recordedByName.slice(0, 150) : "Zoom AI Companion",
                recordedByEmail: params.recordedByEmail ? params.recordedByEmail.slice(0, 150) : null,
                recordedAt: params.recordedAt || new Date(),
            },
        });
        return true;
    }
    async findCalendarEvents(tenantId, zoomMeetingId) {
        const db = getDb();
        if (!zoomMeetingId || typeof db?.calendarEvent?.findMany !== "function")
            return [];
        return db.calendarEvent.findMany({
            where: {
                tenantId,
                meetingLink: { contains: zoomMeetingId },
            },
            select: {
                id: true,
                userId: true,
                title: true,
                status: true,
                meetingLink: true,
                shares: { select: { recipientId: true } },
            },
        });
    }
    async updateCalendarEvent(id, tenantId, data) {
        const db = getDb();
        if (typeof db?.calendarEvent?.updateMany !== "function")
            return;
        await db.calendarEvent.updateMany({
            where: { id, tenantId },
            data,
        });
    }
    async findTenantAdminUserIds(tenantId) {
        const db = getDb();
        if (typeof db?.userRoleAssignment?.findMany !== "function")
            return [];
        const rows = await db.userRoleAssignment.findMany({
            where: {
                tenantId,
                role: {
                    isActive: true,
                    OR: [
                        {
                            templateKey: {
                                in: [
                                    "TENANT_OWNER",
                                    "TENANT_ADMIN",
                                    "HR_ADMIN",
                                    "HR",
                                    "tenant_owner",
                                    "tenant_admin",
                                    "hr_admin",
                                    "hr",
                                ],
                            },
                        },
                        {
                            name: {
                                in: ["Tenant Owner", "Tenant Admin", "HR Admin", "HR", "Admin", "Super Admin"],
                            },
                        },
                    ],
                },
            },
            select: { userId: true },
            take: 25,
        });
        return Array.from(new Set((rows || []).map((r) => String(r?.userId || "").trim()).filter(Boolean)));
    }
    async resolveUserIdByEmail(tenantId, email) {
        const clean = email.trim().toLowerCase();
        if (!clean)
            return null;
        const db = getDb();
        if (typeof db?.user?.findFirst !== "function")
            return null;
        const u = await db.user.findFirst({
            where: {
                email: { equals: clean, mode: "insensitive" },
                profile: { tenantId },
            },
            select: { id: true },
        });
        return u?.id ? String(u.id) : null;
    }
}
function computeZoomSignature(secretToken, timestamp, rawBody) {
    const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : String(rawBody || "");
    const message = `${zoom_webhook_types_1.ZOOM_SIGNATURE_VERSION}:${timestamp}:${bodyStr}`;
    const digest = crypto_1.default.createHmac("sha256", secretToken).update(message).digest("hex");
    return `${zoom_webhook_types_1.ZOOM_SIGNATURE_VERSION}=${digest}`;
}
function computeZoomValidationToken(secretToken, plainToken) {
    return crypto_1.default.createHmac("sha256", secretToken).update(plainToken).digest("hex");
}
function timingSafeStringEquals(a, b) {
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length !== bufB.length)
        return false;
    return crypto_1.default.timingSafeEqual(bufA, bufB);
}
function isTimestampWithinReplayWindow(timestampHeader, nowMs = Date.now(), toleranceSeconds = zoom_webhook_types_1.ZOOM_DEFAULT_REPLAY_WINDOW_SECONDS) {
    const trimmed = String(timestampHeader || "").trim();
    if (!/^\d+$/.test(trimmed))
        return false;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0)
        return false;
    // Zoom normally sends epoch seconds (10 digits); support 13-digit ms cleanly as well
    const tsMs = trimmed.length >= 13 ? parsed : parsed * 1000;
    return Math.abs(nowMs - tsMs) <= toleranceSeconds * 1000;
}
function verifyZoomWebhookSignature(params) {
    const secretToken = String(params.secretToken || "").trim();
    if (!secretToken) {
        return { valid: false, reason: "Zoom webhook secret token is not configured." };
    }
    const sig = String(params.signatureHeader || "").trim();
    const ts = String(params.timestampHeader || "").trim();
    if (!sig || !ts) {
        return { valid: false, reason: "Missing x-zm-signature or x-zm-request-timestamp header." };
    }
    if (!isTimestampWithinReplayWindow(ts, params.nowMs, params.toleranceSeconds)) {
        return { valid: false, reason: "Zoom webhook request timestamp is outside the permitted replay window." };
    }
    const expected = computeZoomSignature(secretToken, ts, params.rawBody);
    if (!timingSafeStringEquals(sig.toLowerCase(), expected.toLowerCase())) {
        return { valid: false, reason: "Zoom webhook HMAC signature mismatch." };
    }
    return { valid: true };
}
function formatDateAndHmInTimeZone(date, timeZone) {
    const tz = timeZone && (0, calendar_timezone_1.isValidIanaTimezone)(timeZone) ? timeZone : "UTC";
    try {
        const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: tz,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        }).formatToParts(date);
        const getPart = (t) => parts.find((p) => p.type === t)?.value || "00";
        const year = getPart("year");
        const month = getPart("month");
        const day = getPart("day");
        const hourRaw = getPart("hour");
        const hour = hourRaw === "24" ? "00" : hourRaw;
        const minute = getPart("minute");
        return {
            dateOnlyUtc: new Date(`${year}-${month}-${day}T00:00:00.000Z`),
            timeHm: `${hour}:${minute}`,
        };
    }
    catch {
        const iso = date.toISOString();
        return {
            dateOnlyUtc: new Date(`${iso.slice(0, 10)}T00:00:00.000Z`),
            timeHm: iso.slice(11, 16),
        };
    }
}
function extractZoomIds(obj) {
    if (!obj)
        return { meetingId: null, meetingUuid: null, topic: null };
    const rawId = obj.id ?? obj.meeting_id ?? obj.meeting_number ?? null;
    const rawUuid = obj.meeting_uuid ?? obj.uuid ?? null;
    const rawTopic = obj.topic ?? obj.meeting_topic ?? null;
    const meetingId = rawId !== null && rawId !== undefined && String(rawId).trim() ? String(rawId).trim() : null;
    const meetingUuid = typeof rawUuid === "string" && rawUuid.trim() ? rawUuid.trim() : null;
    const topic = typeof rawTopic === "string" && rawTopic.trim() ? rawTopic.trim() : null;
    return { meetingId, meetingUuid, topic };
}
function computeDedupKey(params) {
    const { meetingId, meetingUuid } = extractZoomIds(params.obj);
    const participantKey = params.obj?.participant?.participant_uuid ||
        params.obj?.participant?.participant_user_id ||
        params.obj?.participant?.user_id ||
        params.obj?.participant?.email ||
        params.obj?.participant?.user_name ||
        "";
    const fileKey = params.obj?.file_id ||
        params.obj?.chat_message_file?.message_id ||
        params.obj?.chat_message_file?.file_id ||
        params.obj?.registrant?.id ||
        "";
    const basis = [
        params.tenantId,
        params.event,
        String(params.eventTs || 0),
        String(params.trackingId || ""),
        meetingUuid || "",
        meetingId || "",
        participantKey,
        fileKey,
        String(params.operatorId || ""),
    ].join("|");
    return crypto_1.default.createHash("sha256").update(basis).digest("hex");
}
function summarizeZoomEvent(event, obj, payload) {
    const { meetingId, topic } = extractZoomIds(obj);
    const label = topic ? `'${topic}'` : meetingId ? `Meeting #${meetingId}` : "Zoom Session";
    const pName = obj?.participant?.user_name || obj?.participant?.invitee_name || obj?.participant?.email;
    switch (event) {
        case "meeting.started":
            return `${label} started.`;
        case "meeting.ended":
            return `${label} ended.`;
        case "meeting.created":
            return `${label} created in Zoom.`;
        case "meeting.updated":
            return `${label} updated (${payload?.scope || "series"}) by ${payload?.operator || "host"}.`;
        case "meeting.deleted":
            return `${label} deleted (${payload?.operation || "all"}) by ${payload?.operator || "host"}.`;
        case "meeting.recovered":
            return `${label} recovered by ${payload?.operator || "host"}.`;
        case "meeting.converted_to_webinar":
            return `${label} converted into a Webinar.`;
        case "meeting.participant_joined":
            return `${pName || "Participant"} joined ${label}.`;
        case "meeting.participant_left":
            return `${pName || "Participant"} left ${label}${obj?.participant?.leave_reason ? ` (${obj.participant.leave_reason})` : ""}.`;
        case "meeting.participant_jbh_waiting":
            return `${pName || "Attendee"} has been waiting for the host in ${label}.`;
        case "meeting.participant_jbh_waiting_left":
            return `Waiting attendee ${pName || ""} left ${label} before host joined.`;
        case "meeting.participant_jbh_joined":
            return `${pName || "Participant"} joined ${label} before host arrived.`;
        case "meeting.participant_joined_waiting_room":
            return `${pName || "Attendee"} entered the waiting room for ${label}.`;
        case "meeting.participant_admitted":
            return `${pName || "Attendee"} admitted from waiting room into ${label}.`;
        case "meeting.participant_left_waiting_room":
            return `${pName || "Attendee"} left the waiting room for ${label}.`;
        case "meeting.participant_left_breakout_room":
            return `${pName || "Participant"} left breakout room ${obj?.breakout_room_uuid || ""} in ${label}.`;
        case "meeting.breakout_room_sharing_ended":
            return `${pName || "Participant"} stopped ${obj?.participant?.sharing_details?.content || "screen"} sharing in breakout room.`;
        case "meeting.participant_phone_callout_ringing":
            return `Phone call-out ringing for ${obj?.participant?.invitee_name || "invitee"} in ${label}.`;
        case "meeting.invitation_dispatched":
            return `Meeting invitation sent to ${obj?.participant?.email || obj?.participant?.participant_user_id || "recipient"} for ${label}.`;
        case "meeting.invitation_accepted":
            return `${payload?.operator || obj?.participant?.email || "Invitee"} accepted meeting invitation for ${label}.`;
        case "meeting.registration_approved":
            return `Registrant ${obj?.registrant?.email || ""} approved for ${label}.`;
        case "meeting.registration_denied":
            return `Registrant ${obj?.registrant?.email || ""} denied for ${label}.`;
        case "meeting.device_tested": {
            const tr = obj?.test_result;
            return `Device test by ${tr?.user_name || tr?.user_id || "user"} (cam:${tr?.camera_status ?? "-"}, mic:${tr?.microphone_status ?? "-"}, spk:${tr?.speaker_status ?? "-"}).`;
        }
        case "meeting.summary_completed":
            return `AI Companion summary completed: '${obj?.summary_title || topic || label}'.`;
        case "meeting.summary_shared":
            return `AI Companion summary '${obj?.summary_title || label}' shared with ${(obj?.share_with_users || []).length} user(s).`;
        case "meeting.summary_recovered":
            return `AI Companion summary '${obj?.summary_title || label}' recovered from trash by ${payload?.operator || "user"}.`;
        case "meeting.aic_transcript_completed":
            return `AI Companion transcript (${obj?.attach_type || "durable_transcript"}) ready for ${label}.`;
        case "meeting.ai_companion_started":
            return `AI Companion started for ${label}.`;
        case "meeting.ai_companion_stopped":
            return `AI Companion stopped for ${label}.`;
        case "meeting.ai_companion_assets_deleted":
            return `AI Companion assets deleted (${(obj?.ai_companion?.deleted_assets || []).join(", ")}) for ${label}.`;
        case "meeting.risk_alert":
            return `At-Risk Meeting Notifier: ${label} link detected on ${obj?.armn_details?.post_platform || "public site"}.`;
        case "meeting.alert":
            return `Service quality alert on ${label}: ${(obj?.issues || []).join(", ") || "Quality degradation"}.`;
        case "meeting.chat_message_file_sent":
            return `In-meeting file '${obj?.chat_message_file?.file_name || "file"}' shared by ${obj?.chat_message_file?.sender_name || "participant"}.`;
        default:
            return `${event} received for ${label}.`;
    }
}
class ZoomWebhookService {
    static dbAdapter = new PrismaZoomWebhookDbAdapter();
    static inFlightDedupKeys = new Set();
    static setDbAdapterForTests(adapter) {
        ZoomWebhookService.dbAdapter = adapter || new PrismaZoomWebhookDbAdapter();
    }
    /**
     * Processes an incoming Zoom Webhook HTTP request with signature verification,
     * endpoint.url_validation challenge handling, multi-tenant isolation, deduplication,
     * DB state sync across ZoomMeeting/Meeting/CalendarEvent/MeetingMinute, AuditLog, and Realtime.
     */
    static async handleIncomingWebhook(params) {
        const rawBodyStr = Buffer.isBuffer(params.rawBody)
            ? params.rawBody.toString("utf8")
            : String(params.rawBody || "");
        const envelope = params.body;
        if (!envelope || typeof envelope !== "object" || typeof envelope.event !== "string" || !envelope.event.trim()) {
            throw new ZoomWebhookError("INVALID_PAYLOAD", "Valid Zoom webhook event payload is required.", 400);
        }
        const eventName = envelope.event.trim();
        const payload = (envelope.payload && typeof envelope.payload === "object" ? envelope.payload : {});
        const headerVal = (k) => {
            const raw = params.headers[k] ?? params.headers[k.toLowerCase()];
            return Array.isArray(raw) ? String(raw[0] || "") : String(raw || "");
        };
        const sigHeader = headerVal("x-zm-signature");
        const tsHeader = headerVal("x-zm-request-timestamp");
        const trackingId = headerVal("x-zm-trackingid") || null;
        const accountId = typeof payload.account_id === "string" ? payload.account_id.trim() : "";
        const tenantIdentifier = params.tenantIdentifier ? String(params.tenantIdentifier).trim() : "";
        const candidates = await booking_conferencing_service_1.BookingConferencingService.resolveZoomWebhookTenantCandidates({
            tenantIdentifier: tenantIdentifier || undefined,
            accountId: accountId || undefined,
        });
        if (candidates.length === 0) {
            throw new ZoomWebhookError("ZOOM_TENANT_NOT_FOUND", "No workspace Zoom configuration matched this webhook request.", 404);
        }
        // Handle official Zoom URL validation handshake cleanly
        if (eventName === "endpoint.url_validation") {
            const plainToken = typeof payload.plainToken === "string" ? payload.plainToken.trim() : "";
            if (!plainToken) {
                throw new ZoomWebhookError("INVALID_VALIDATION_TOKEN", "payload.plainToken is required for endpoint.url_validation.", 400);
            }
            const verifiedCandidates = candidates.filter((c) => {
                if (!c.webhookSecret)
                    return false;
                if (sigHeader && tsHeader) {
                    return verifyZoomWebhookSignature({
                        secretToken: c.webhookSecret,
                        signatureHeader: sigHeader,
                        timestampHeader: tsHeader,
                        rawBody: rawBodyStr,
                        nowMs: params.nowMs,
                        toleranceSeconds: params.replayToleranceSeconds,
                    }).valid;
                }
                return Boolean(tenantIdentifier) || candidates.length === 1;
            });
            if (verifiedCandidates.length !== 1 || !verifiedCandidates[0].webhookSecret) {
                throw new ZoomWebhookError("INVALID_WEBHOOK_SIGNATURE", "Unable to verify webhook secret token for Zoom endpoint validation.", 401);
            }
            const matched = verifiedCandidates[0];
            const encryptedToken = computeZoomValidationToken(matched.webhookSecret, plainToken);
            await audit_service_1.AuditService.logMutation({
                tenantId: matched.tenantId,
                action: "ZOOM_WEBHOOK_URL_VALIDATED",
                entityType: "ZoomWebhook",
                entityId: matched.accountId || matched.tenantId,
                metadata: { event: eventName, verifiedAt: new Date().toISOString() },
                ipAddress: params.ipAddress || null,
                userAgent: params.userAgent || null,
            }).catch(() => { });
            return {
                status: 200,
                body: {
                    plainToken,
                    encryptedToken,
                },
            };
        }
        // Verify HMAC signature strictly against tenant's encrypted Zoom webhook secret
        const verifiedMatches = [];
        let lastVerifyReason = "Invalid Zoom webhook signature.";
        for (const candidate of candidates) {
            if (!candidate.webhookSecret)
                continue;
            const check = verifyZoomWebhookSignature({
                secretToken: candidate.webhookSecret,
                signatureHeader: sigHeader,
                timestampHeader: tsHeader,
                rawBody: rawBodyStr,
                nowMs: params.nowMs,
                toleranceSeconds: params.replayToleranceSeconds,
            });
            if (check.valid) {
                verifiedMatches.push(candidate);
            }
            else if (check.reason) {
                lastVerifyReason = check.reason;
            }
        }
        if (verifiedMatches.length !== 1) {
            throw new ZoomWebhookError("INVALID_WEBHOOK_SIGNATURE", lastVerifyReason, 401);
        }
        const tenantId = verifiedMatches[0].tenantId;
        const obj = payload.object;
        const eventTs = Number(envelope.event_ts || payload.time_stamp || Date.now());
        const dedupKey = computeDedupKey({
            tenantId,
            event: eventName,
            eventTs,
            trackingId,
            obj,
            operatorId: typeof payload.operator_id === "string" ? payload.operator_id : null,
        });
        // Check atomic idempotency under tenant lock
        const dedupCheck = await booking_conferencing_service_1.BookingConferencingService.updateTenantSettingWithLock(tenantId, zoom_webhook_types_1.ZOOM_WEBHOOK_EVENTS_SETTING_KEY, { dedupKeys: [], events: [] }, (state) => {
            const now = Date.now();
            const activeDedup = (state.dedupKeys || []).filter((d) => d.expiresAt > now);
            return {
                dedupKeys: activeDedup,
                events: state.events || [],
            };
        }, "system:zoom-webhook");
        if (dedupCheck.dedupKeys.some((d) => d.key === dedupKey) ||
            ZoomWebhookService.inFlightDedupKeys.has(dedupKey)) {
            return {
                status: 200,
                body: {
                    received: true,
                    duplicate: true,
                    tenantId,
                    event: eventName,
                },
            };
        }
        ZoomWebhookService.inFlightDedupKeys.add(dedupKey);
        try {
            // Process event and synchronize HR / Calendar tables
            const syncOutcome = await ZoomWebhookService.processVerifiedEvent({
                tenantId,
                eventName,
                eventTs,
                envelope,
                payload,
                obj,
                dedupKey,
                ipAddress: params.ipAddress || null,
                userAgent: params.userAgent || null,
            });
            return {
                status: 200,
                body: {
                    received: true,
                    duplicate: false,
                    tenantId,
                    event: eventName,
                    category: syncOutcome.category,
                    matchedZoomMeetings: syncOutcome.matchedZoomMeetingIds.length,
                    matchedMeetings: syncOutcome.matchedMeetingIds.length,
                    matchedCalendarEvents: syncOutcome.matchedCalendarEventIds.length,
                },
            };
        }
        finally {
            ZoomWebhookService.inFlightDedupKeys.delete(dedupKey);
        }
    }
    static async processVerifiedEvent(params) {
        const { tenantId, eventName, eventTs, envelope, payload, obj, dedupKey } = params;
        const db = ZoomWebhookService.dbAdapter;
        const category = (0, zoom_webhook_types_1.classifyZoomWebhookEvent)(eventName);
        const { meetingId, meetingUuid, topic } = extractZoomIds(obj);
        const sanitizedPayload = (0, zoom_webhook_types_1.sanitizeZoomWebhookPayload)(envelope);
        const occurredAt = Number.isFinite(eventTs) && eventTs > 0
            ? new Date(String(eventTs).length >= 13 ? eventTs : eventTs * 1000).toISOString()
            : new Date().toISOString();
        const matchedZoomMeetings = meetingId ? await db.findZoomMeetings(tenantId, meetingId) : [];
        const matchedHrMeetings = meetingId ? await db.findHrMeetings(tenantId, meetingId) : [];
        const matchedCalendarEvents = meetingId ? await db.findCalendarEvents(tenantId, meetingId) : [];
        const matchedZoomMeetingIds = matchedZoomMeetings.map((m) => m.id);
        const matchedMeetingIds = matchedHrMeetings.map((m) => m.id);
        const matchedCalendarEventIds = matchedCalendarEvents.map((e) => e.id);
        const participantEmail = String(obj?.participant?.email || payload?.operator || "")
            .trim()
            .toLowerCase();
        // 1. Lifecycle & Metadata Sync across ZoomMeeting, Meeting & CalendarEvent
        if (eventName === "meeting.started") {
            await Promise.all([
                ...matchedZoomMeetings.map((zm) => db.updateZoomMeeting(zm.id, tenantId, { status: "started" })),
                ...matchedHrMeetings.map((hm) => db.updateHrMeeting(hm.id, tenantId, { status: "in_progress" })),
            ]);
        }
        else if (eventName === "meeting.ended") {
            await Promise.all([
                ...matchedZoomMeetings.map((zm) => db.updateZoomMeeting(zm.id, tenantId, { status: "ended" })),
                ...matchedHrMeetings.map((hm) => db.updateHrMeeting(hm.id, tenantId, { status: "completed" })),
            ]);
        }
        else if (eventName === "meeting.deleted") {
            const op = String(payload.operation || "all").toLowerCase();
            await Promise.all([
                ...matchedZoomMeetings.map((zm) => db.updateZoomMeeting(zm.id, tenantId, { status: "cancelled" })),
                ...matchedHrMeetings.map((hm) => db.updateHrMeeting(hm.id, tenantId, { status: "cancelled" })),
                ...(op !== "single"
                    ? matchedCalendarEvents.map((ce) => db.updateCalendarEvent(ce.id, tenantId, {
                        status: "cancelled",
                        cancelledAt: new Date(),
                    }))
                    : []),
            ]);
        }
        else if (eventName === "meeting.recovered") {
            await Promise.all([
                ...matchedZoomMeetings.map((zm) => db.updateZoomMeeting(zm.id, tenantId, { status: "scheduled" })),
                ...matchedHrMeetings.map((hm) => db.updateHrMeeting(hm.id, tenantId, { status: "scheduled" })),
                ...matchedCalendarEvents.map((ce) => db.updateCalendarEvent(ce.id, tenantId, { status: "confirmed", cancelledAt: null })),
            ]);
        }
        else if (eventName === "meeting.updated") {
            const parsedStart = obj?.start_time ? new Date(obj.start_time) : null;
            const validStart = parsedStart && !Number.isNaN(parsedStart.getTime()) ? parsedStart : null;
            const durationMin = typeof obj?.duration === "number" && obj.duration > 0 ? Math.round(obj.duration) : null;
            const computedEnd = validStart && durationMin ? new Date(validStart.getTime() + durationMin * 60_000) : null;
            if (matchedZoomMeetings.length > 0) {
                const zmPatch = {};
                if (topic)
                    zmPatch.topic = topic;
                if (typeof obj?.agenda === "string")
                    zmPatch.description = obj.agenda;
                if (durationMin)
                    zmPatch.durationMinutes = durationMin;
                if (typeof obj?.join_url === "string" && obj.join_url.trim()) {
                    zmPatch.joinUrl = obj.join_url.trim();
                }
                if (validStart) {
                    const { dateOnlyUtc, timeHm } = formatDateAndHmInTimeZone(validStart, obj?.timezone);
                    zmPatch.startDate = dateOnlyUtc;
                    zmPatch.startTime = timeHm;
                }
                if (Object.keys(zmPatch).length > 0) {
                    await Promise.all(matchedZoomMeetings.map((zm) => db.updateZoomMeeting(zm.id, tenantId, zmPatch)));
                }
            }
            if (matchedHrMeetings.length > 0) {
                const hmPatch = {};
                if (topic)
                    hmPatch.title = topic.slice(0, 200);
                if (typeof obj?.agenda === "string")
                    hmPatch.agenda = obj.agenda;
                if (validStart)
                    hmPatch.startTime = validStart;
                if (computedEnd)
                    hmPatch.endTime = computedEnd;
                if (typeof obj?.join_url === "string" && obj.join_url.trim()) {
                    hmPatch.meetingUrl = obj.join_url.trim().slice(0, 500);
                }
                if (Object.keys(hmPatch).length > 0) {
                    await Promise.all(matchedHrMeetings.map((hm) => db.updateHrMeeting(hm.id, tenantId, hmPatch)));
                }
            }
            if (matchedCalendarEvents.length > 0) {
                const calPatch = {};
                if (topic)
                    calPatch.title = topic.slice(0, 255);
                if (typeof obj?.agenda === "string")
                    calPatch.description = obj.agenda;
                if (validStart)
                    calPatch.startDate = validStart;
                if (computedEnd)
                    calPatch.endDate = computedEnd;
                if (obj?.timezone && (0, calendar_timezone_1.isValidIanaTimezone)(obj.timezone))
                    calPatch.timezone = obj.timezone;
                if (typeof obj?.join_url === "string" && obj.join_url.trim()) {
                    calPatch.meetingLink = obj.join_url.trim().slice(0, 500);
                }
                if (Object.keys(calPatch).length > 0) {
                    await Promise.all(matchedCalendarEvents.map((ce) => db.updateCalendarEvent(ce.id, tenantId, calPatch)));
                }
            }
        }
        // 2. Participant Attendance & Invitation RSVP Sync
        if ((eventName === "meeting.participant_joined" || eventName === "meeting.participant_jbh_joined") &&
            participantEmail) {
            for (const hm of matchedHrMeetings) {
                for (const att of hm.attendees || []) {
                    const attEmail = String(att.employee?.email || "").trim().toLowerCase();
                    if (attEmail && attEmail === participantEmail && att.attendanceStatus !== "present") {
                        await db.updateMeetingAttendee(att.id, { attendanceStatus: "present" });
                    }
                }
            }
        }
        if (eventName === "meeting.invitation_accepted" && participantEmail) {
            for (const hm of matchedHrMeetings) {
                for (const att of hm.attendees || []) {
                    const attEmail = String(att.employee?.email || "").trim().toLowerCase();
                    if (attEmail && attEmail === participantEmail) {
                        await db.updateMeetingAttendee(att.id, {
                            rsvpStatus: "accepted",
                            respondedAt: new Date(),
                        });
                    }
                }
            }
        }
        // 3. AI Companion Summary & Transcript Sync into MeetingMinute
        if (eventName === "meeting.summary_completed" ||
            eventName === "meeting.summary_shared" ||
            eventName === "meeting.summary_recovered" ||
            eventName === "meeting.aic_transcript_completed") {
            const minuteTopic = eventName === "meeting.aic_transcript_completed"
                ? `AI Transcript (${obj?.attach_type || "durable_transcript"}): ${topic || meetingId || "Zoom"}`
                : `AI Summary: ${obj?.summary_title || topic || meetingId || "Zoom Meeting"}`;
            const contentParts = [];
            if (obj?.summary_overview)
                contentParts.push(String(obj.summary_overview));
            if (obj?.summary_content)
                contentParts.push(String(obj.summary_content));
            if (eventName === "meeting.summary_shared" && Array.isArray(obj?.share_with_users)) {
                const recipients = obj.share_with_users.map((u) => u.user_email).filter(Boolean).join(", ");
                if (recipients)
                    contentParts.push(`Summary shared with: ${recipients}`);
            }
            if (eventName === "meeting.summary_recovered") {
                contentParts.push(`Summary recovered from trash by ${payload.operator || "host"}.`);
            }
            if (eventName === "meeting.aic_transcript_completed" && obj?.file_id) {
                contentParts.push(`Transcript File ID: ${obj.file_id} (type: ${obj.attach_type || "durable_transcript"})`);
            }
            if (contentParts.length === 0) {
                contentParts.push(summarizeZoomEvent(eventName, obj, payload));
            }
            const contentText = contentParts.join("\n\n");
            for (const hm of matchedHrMeetings) {
                await db.createMeetingMinuteIfNew({
                    tenantId,
                    meetingId: hm.id,
                    topic: minuteTopic,
                    type: eventName === "meeting.aic_transcript_completed" ? "note" : "discussion",
                    content: contentText,
                    recordedByName: eventName === "meeting.summary_shared" || eventName === "meeting.summary_recovered"
                        ? String(payload.operator || "Zoom AI Companion")
                        : "Zoom AI Companion",
                    recordedByEmail: typeof obj?.meeting_host_email === "string"
                        ? obj.meeting_host_email
                        : typeof payload.operator === "string"
                            ? payload.operator
                            : null,
                    recordedAt: new Date(occurredAt),
                });
            }
        }
        const summaryText = summarizeZoomEvent(eventName, obj, payload);
        // 4. Persist Sanitized Event History & Deduplication Key in Tenant Setting JSON
        const record = {
            id: `zw-${crypto_1.default.randomBytes(6).toString("hex")}`,
            dedupKey,
            tenantId,
            event: eventName,
            category,
            eventTs,
            occurredAt,
            receivedAt: new Date().toISOString(),
            accountId: typeof payload.account_id === "string" ? payload.account_id : null,
            meetingId,
            meetingUuid,
            topic,
            operator: typeof payload.operator === "string" ? payload.operator : null,
            operation: typeof payload.operation === "string" ? payload.operation : typeof payload.scope === "string" ? payload.scope : null,
            matchedZoomMeetingIds,
            matchedMeetingIds,
            matchedCalendarEventIds,
            summaryText,
            sanitizedPayload,
        };
        await booking_conferencing_service_1.BookingConferencingService.updateTenantSettingWithLock(tenantId, zoom_webhook_types_1.ZOOM_WEBHOOK_EVENTS_SETTING_KEY, { dedupKeys: [], events: [] }, (state) => {
            const now = Date.now();
            const dedupKeys = [
                ...(state.dedupKeys || []).filter((d) => d.expiresAt > now),
                { key: dedupKey, expiresAt: now + DEDUP_TTL_MS },
            ].slice(-MAX_DEDUP_KEYS);
            const events = [record, ...(state.events || [])].slice(0, zoom_webhook_types_1.MAX_STORED_ZOOM_WEBHOOK_EVENTS);
            return { dedupKeys, events };
        }, "system:zoom-webhook");
        // 5. Append-Only Audit Log Entry (tokens & passwords redacted)
        const auditAction = eventName === "meeting.risk_alert"
            ? "ZOOM_MEETING_RISK_ALERT"
            : `ZOOM_WEBHOOK_${eventName.replace(/[^a-zA-Z0-9]+/g, "_").toUpperCase()}`.slice(0, 50);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorEmail: typeof payload.operator === "string" ? payload.operator : null,
            action: auditAction,
            entityType: "ZoomWebhook",
            entityId: meetingUuid || meetingId || record.id,
            metadata: {
                event: eventName,
                category,
                meetingId,
                topic,
                summaryText,
                matchedZoomMeetingIds,
                matchedMeetingIds,
                matchedCalendarEventIds,
            },
            ipAddress: params.ipAddress,
            userAgent: params.userAgent,
        }).catch(() => { });
        // 6. Realtime Socket.IO + Pusher Broadcasts & Targeted Host/Admin Notifications
        const realtimePayload = {
            id: record.id,
            event: eventName,
            category,
            meetingId,
            meetingUuid,
            topic,
            summaryText,
            occurredAt,
            matchedZoomMeetingIds,
            matchedMeetingIds,
            matchedCalendarEventIds,
        };
        (0, socket_1.getIO)()?.to(`tenant:${tenantId}`).emit("zoom:webhook:event", realtimePayload);
        if (matchedHrMeetings.length > 0 || matchedZoomMeetings.length > 0) {
            (0, socket_1.getIO)()?.to(`tenant:${tenantId}`).emit("meeting:upcoming:sync", {
                ...realtimePayload,
                meetingId: matchedMeetingIds[0] || matchedZoomMeetingIds[0] || meetingId,
            });
        }
        if (eventName === "meeting.risk_alert" || eventName === "meeting.alert") {
            (0, socket_1.getIO)()?.to(`tenant:${tenantId}`).emit("zoom:security:alert", realtimePayload);
        }
        const calendarEventType = eventName === "meeting.deleted" ? "calendar:event-cancelled" : "calendar:event-updated";
        const calendarUserIds = Array.from(new Set([
            ...matchedCalendarEvents.map((c) => c.userId),
            ...matchedCalendarEvents.flatMap((c) => (c.shares || []).map((s) => s.recipientId)),
            ...matchedHrMeetings.map((hm) => hm.organizer?.userId || "").filter(Boolean),
        ]));
        if (matchedCalendarEvents.length > 0 ||
            eventName === "meeting.started" ||
            eventName === "meeting.ended" ||
            eventName === "meeting.updated" ||
            eventName === "meeting.deleted" ||
            eventName === "meeting.recovered") {
            await (0, calendar_feed_helpers_1.emitCalendarRealtime)({
                tenantId,
                event: calendarEventType,
                payload: {
                    ...realtimePayload,
                    eventId: matchedCalendarEventIds[0] || null,
                },
                targetUserIds: calendarUserIds,
                broadcastTenant: true,
            }).catch(() => { });
        }
        // Targeted notifications for actionable security/waiting-room/AI events
        if (eventName === "meeting.risk_alert" ||
            eventName === "meeting.participant_jbh_waiting" ||
            eventName === "meeting.participant_joined_waiting_room" ||
            eventName === "meeting.summary_completed" ||
            eventName === "meeting.aic_transcript_completed") {
            const hostEmail = String(obj?.host_email || obj?.meeting_host_email || "").trim();
            const hostUserId = hostEmail ? await db.resolveUserIdByEmail(tenantId, hostEmail) : null;
            const organizerUserIds = matchedHrMeetings
                .map((hm) => hm.organizer?.userId || "")
                .filter(Boolean);
            const notifyTargets = new Set([
                ...organizerUserIds,
                ...(hostUserId ? [hostUserId] : []),
            ]);
            if (eventName === "meeting.risk_alert" || notifyTargets.size === 0) {
                const adminIds = await db.findTenantAdminUserIds(tenantId);
                for (const aid of adminIds)
                    notifyTargets.add(aid);
            }
            const notifTitle = eventName === "meeting.risk_alert"
                ? "Zoom Security Alert: Exposed Meeting Link"
                : eventName === "meeting.participant_jbh_waiting" ||
                    eventName === "meeting.participant_joined_waiting_room"
                    ? "Participant Waiting in Zoom Meeting"
                    : "Zoom AI Summary / Transcript Ready";
            for (const uid of notifyTargets) {
                await notification_service_1.NotificationService.createNotification({
                    tenantId,
                    userId: uid,
                    title: notifTitle,
                    message: summaryText,
                    type: eventName === "meeting.risk_alert" ? "SECURITY_ALERT" : "MEETING_WEBHOOK",
                    actionUrl: matchedMeetingIds[0]
                        ? `/hr/meetings/${matchedMeetingIds[0]}`
                        : "/hr/meetings",
                    metadata: {
                        idempotencyKey: `zoom-wh:${dedupKey}:${uid}`,
                        event: eventName,
                        meetingId,
                        topic,
                    },
                }).catch(() => { });
            }
        }
        return {
            category,
            matchedZoomMeetingIds,
            matchedMeetingIds,
            matchedCalendarEventIds,
        };
    }
    static async listRecentWebhookEvents(tenantId, filters) {
        const state = await booking_conferencing_service_1.BookingConferencingService.getTenantSettingJson(tenantId, zoom_webhook_types_1.ZOOM_WEBHOOK_EVENTS_SETTING_KEY, { dedupKeys: [], events: [] });
        const evFilter = filters?.event ? filters.event.trim().toLowerCase() : "";
        const idFilter = filters?.meetingId ? filters.meetingId.trim() : "";
        const limit = Math.max(1, Math.min(200, Number(filters?.limit || 50)));
        return (state.events || [])
            .filter((item) => {
            if (evFilter && item.event.toLowerCase() !== evFilter)
                return false;
            if (idFilter && item.meetingId !== idFilter && item.meetingUuid !== idFilter)
                return false;
            return true;
        })
            .slice(0, limit);
    }
    static async getWebhookSetupSummary(params) {
        const creds = await booking_conferencing_service_1.BookingConferencingService.getZoomWebhookCredentials(params.tenantId);
        const db = getDb();
        let tenantSlug = null;
        if (typeof db?.tenant?.findUnique === "function") {
            const t = await db.tenant.findUnique({
                where: { id: params.tenantId },
                select: { slug: true },
            }).catch(() => null);
            tenantSlug = t?.slug || null;
        }
        const origin = (params.baseUrl || "").replace(/\/+$/, "");
        const identifier = tenantSlug || params.tenantId;
        return {
            providerId: "zoom",
            configured: creds.configured,
            enabled: creds.enabled,
            hasWebhookSecret: Boolean(creds.webhookSecret),
            accountId: creds.accountId,
            webhookUrlConfigured: creds.webhookUrl,
            endpoints: {
                shared: `${origin}/api/webhooks/zoom`,
                tenantScoped: `${origin}/api/webhooks/zoom/${identifier}`,
            },
            signatureHeader: "x-zm-signature",
            timestampHeader: "x-zm-request-timestamp",
            signatureVersion: zoom_webhook_types_1.ZOOM_SIGNATURE_VERSION,
            replayWindowSeconds: zoom_webhook_types_1.ZOOM_DEFAULT_REPLAY_WINDOW_SECONDS,
            supportedEvents: zoom_webhook_types_1.SUPPORTED_ZOOM_WEBHOOK_EVENT_CATALOG,
        };
    }
}
exports.ZoomWebhookService = ZoomWebhookService;
