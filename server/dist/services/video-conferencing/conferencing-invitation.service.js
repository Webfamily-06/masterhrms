"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConferencingInvitationService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const email_1 = require("../../lib/email");
const calendar_export_service_1 = require("../calendar-export.service");
const notification_service_1 = require("../notification.service");
const workspace_host_1 = require("../../lib/workspace-host");
const conferencing_audit_service_1 = require("./conferencing-audit.service");
const mail_delivery_service_1 = require("../email/mail-delivery.service");
function escapeHtml(str) {
    return String(str || "").replace(/[&<>'"]/g, (tag) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "'": "&#39;",
        '"': "&quot;",
    }[tag] || tag));
}
function getProviderLabel(providerId) {
    switch (providerId) {
        case "zoom":
            return "Zoom Meeting";
        case "google-meet":
            return "Google Meet";
        case "zoho-meeting":
            return "Zoho Meeting";
        case "microsoft-teams":
            return "Microsoft Teams";
        default:
            return "Online / In-Person";
    }
}
class ConferencingInvitationService {
    static buildExternalInvitations(meetingId, attendees, existingInvitations = []) {
        const existingByEmail = new Map(existingInvitations.map((inv) => [inv.email.toLowerCase(), inv]));
        const seen = new Set();
        const results = [];
        for (const raw of attendees) {
            const email = String(raw?.email || "").trim().toLowerCase();
            if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
                continue;
            if (seen.has(email))
                continue;
            seen.add(email);
            const prev = existingByEmail.get(email);
            results.push({
                id: prev?.id || `extinv-${crypto_1.default.randomUUID()}`,
                meetingRecordId: meetingId,
                email,
                name: String(raw.name || prev?.name || email.split("@")[0] || "Guest").trim(),
                role: raw.role || prev?.role || "guest",
                rsvpToken: prev?.rsvpToken || crypto_1.default.randomBytes(24).toString("hex"),
                deliveryStatus: prev?.deliveryStatus || "pending",
                rsvpStatus: prev?.rsvpStatus || "pending",
                sentAt: prev?.sentAt || null,
                respondedAt: prev?.respondedAt || null,
                lastError: prev?.lastError || null,
                retryCount: prev?.retryCount || 0,
            });
        }
        return results;
    }
    /**
     * Dispatches real external invitations via SMTP with RFC-5545 ICS attachment.
     * Security invariant: hostUrl / internal notes are NEVER included in guest invitations.
     */
    static async sendExternalInvitations(params) {
        const { meeting, invitations, kind } = params;
        if (invitations.length === 0)
            return [];
        const config = await (0, email_1.getDynamicEmailConfig)({ scope: "TENANT", tenantId: meeting.tenantId });
        const appName = params.tenantName || config.appName || "MasterHRMS";
        const providerLabel = getProviderLabel(meeting.providerId);
        const hasSmtp = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
        const hasTestTransport = Boolean(email_1.MailerFactory.testTransport);
        // Public-safe location/description (NEVER include hostUrl / startUrl / internal CRM/HR notes)
        const joinLine = meeting.joinUrl ? `Join Meeting: ${meeting.joinUrl}` : "";
        const passcodeLine = meeting.passcode ? `Passcode: ${meeting.passcode}` : "";
        const publicDescription = [
            `${appName} scheduled ${kind === "cancel" ? "cancellation" : kind === "reschedule" ? "updated meeting" : "meeting"}: ${meeting.title}`,
            `Provider: ${providerLabel}`,
            joinLine,
            passcodeLine,
        ]
            .filter(Boolean)
            .join("\n");
        const icsContent = calendar_export_service_1.CalendarExportService.generateIcs([
            {
                id: meeting.id,
                title: meeting.title,
                description: publicDescription,
                startDate: meeting.startIso,
                endDate: meeting.endIso,
                timezone: meeting.timezone,
                location: meeting.joinUrl || "Workspace",
                meetingLink: meeting.joinUrl || undefined,
                status: kind === "cancel" ? "CANCELLED" : "CONFIRMED",
                organizerEmail: params.organizerEmail || meeting.hostEmail || config.smtpFromEmail,
                organizerName: params.organizerName || meeting.hostName || appName,
            },
        ], {
            calendarName: `${appName} Invitation`,
            tenantId: meeting.tenantId,
            timezone: meeting.timezone,
        });
        const rootUrl = (0, workspace_host_1.getRootUrl)();
        const updated = [];
        for (const inv of invitations) {
            const actionVerb = kind === "cancel" ? "Cancelled" : kind === "reschedule" ? "Rescheduled" : "Invitation";
            const subject = `[${appName}] ${actionVerb}: ${meeting.title}`;
            const acceptUrl = `${rootUrl}/api/video-conferencing/invitations/${encodeURIComponent(inv.rsvpToken)}/respond?status=accepted&tenantId=${encodeURIComponent(meeting.tenantId)}`;
            const declineUrl = `${rootUrl}/api/video-conferencing/invitations/${encodeURIComponent(inv.rsvpToken)}/respond?status=declined&tenantId=${encodeURIComponent(meeting.tenantId)}`;
            const html = `<!DOCTYPE html><html><body style="font-family:'Public Sans',Inter,Arial,sans-serif;background:#f8fafc;padding:32px 16px;color:#0f172a;">
        <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:36px;">
          <p style="font-size:13px;font-weight:600;color:#64748b;margin:0 0 10px 0;">${escapeHtml(appName)} · ${escapeHtml(providerLabel)}</p>
          <h1 style="font-size:28px;line-height:1.18;letter-spacing:-0.032em;margin:0 0 16px 0;color:#0f172a;">${escapeHtml(actionVerb)}: ${escapeHtml(meeting.title)}</h1>
          <p style="font-size:15px;line-height:1.65;color:#334155;margin:0 0 20px 0;">Hello ${escapeHtml(inv.name)},</p>
          <table style="width:100%;font-size:15px;color:#334155;border-collapse:collapse;margin-bottom:24px;">
            <tr><td style="padding:8px 0;font-weight:600;width:130px;color:#64748b;">Start</td><td>${escapeHtml(meeting.startIso)} (${escapeHtml(meeting.timezone)})</td></tr>
            <tr><td style="padding:8px 0;font-weight:600;color:#64748b;">Duration</td><td>${meeting.durationMinutes} minutes</td></tr>
            <tr><td style="padding:8px 0;font-weight:600;color:#64748b;">Format</td><td>${escapeHtml(meeting.mode)} · ${escapeHtml(providerLabel)}</td></tr>
            ${meeting.passcode ? `<tr><td style="padding:8px 0;font-weight:600;color:#64748b;">Passcode</td><td><code>${escapeHtml(meeting.passcode)}</code></td></tr>` : ""}
            ${meeting.cancelReason ? `<tr><td style="padding:8px 0;font-weight:600;color:#64748b;">Reason</td><td>${escapeHtml(meeting.cancelReason)}</td></tr>` : ""}
          </table>
          ${kind !== "cancel" && meeting.joinUrl
                ? `<div style="margin:24px 0;"><a href="${escapeHtml(meeting.joinUrl)}" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:13px 26px;border-radius:10px;">Join ${escapeHtml(providerLabel)}</a></div>`
                : ""}
          ${kind !== "cancel"
                ? `<div style="margin-top:20px;padding-top:20px;border-top:1px solid #e2e8f0;font-size:13px;color:#475569;">
                   RSVP: <a href="${escapeHtml(acceptUrl)}" style="color:#059669;font-weight:600;text-decoration:none;">Accept</a> ·
                   <a href="${escapeHtml(declineUrl)}" style="color:#475569;font-weight:600;text-decoration:none;">Decline</a>
                 </div>`
                : ""}
        </div>
      </body></html>`;
            const text = [
                `${actionVerb}: ${meeting.title}`,
                `Hello ${inv.name},`,
                `Start: ${meeting.startIso} (${meeting.timezone})`,
                `Duration: ${meeting.durationMinutes} minutes`,
                `Provider: ${providerLabel}`,
                meeting.joinUrl && kind !== "cancel" ? `Join URL: ${meeting.joinUrl}` : "",
                meeting.passcode && kind !== "cancel" ? `Passcode: ${meeting.passcode}` : "",
                meeting.cancelReason ? `Reason: ${meeting.cancelReason}` : "",
            ]
                .filter(Boolean)
                .join("\n");
            // Legacy mock compatibility check (used only when test harness stubs MailerFactory without sendMail)
            const isLegacyMockOnly = hasTestTransport && typeof email_1.MailerFactory.sendMail !== "function";
            if (isLegacyMockOnly) {
                try {
                    const transporter = await email_1.MailerFactory.getTransporter("TENANT", meeting.tenantId);
                    const fromEmail = config.smtpUser && config.smtpUser.includes("@") ? config.smtpUser : config.smtpFromEmail;
                    await transporter.sendMail({
                        from: `"${config.smtpFromName}" <${fromEmail}>`,
                        to: inv.email,
                        replyTo: params.organizerEmail || config.smtpFromEmail,
                        subject,
                        text,
                        html,
                        attachments: [
                            {
                                filename: "invite.ics",
                                content: icsContent,
                                contentType: "text/calendar; charset=utf-8; method=" + (kind === "cancel" ? "CANCEL" : "REQUEST"),
                            },
                        ],
                    });
                    updated.push({
                        ...inv,
                        deliveryStatus: kind === "cancel" ? "cancelled" : "sent",
                        sentAt: new Date().toISOString(),
                        lastError: null,
                    });
                }
                catch (err) {
                    updated.push({
                        ...inv,
                        deliveryStatus: "failed",
                        lastError: err?.message || "SMTP send error",
                        retryCount: inv.retryCount + 1,
                    });
                }
                continue;
            }
            // Route calendar/video conferencing guest invitations through Hybrid Mail Engine
            try {
                await (0, mail_delivery_service_1.sendMail)({
                    tenantId: meeting.tenantId,
                    userId: params.actorUserId ?? meeting.createdByUserId ?? null,
                    actorEmail: params.actorEmail ?? null,
                    roles: params.actorRoles || [],
                    sourceModule: "calendar",
                    sourceResourceId: meeting.id,
                    to: inv.email,
                    replyTo: params.organizerEmail || config.smtpFromEmail,
                    subject,
                    text,
                    html,
                    attachments: [
                        {
                            filename: "invite.ics",
                            content: Buffer.from(icsContent, "utf8"),
                            contentType: "text/calendar; charset=utf-8; method=" + (kind === "cancel" ? "CANCEL" : "REQUEST"),
                        },
                    ],
                    requestedSenderId: params.requestedSenderId || null,
                    classification: "business",
                });
                updated.push({
                    ...inv,
                    deliveryStatus: kind === "cancel" ? "cancelled" : "sent",
                    sentAt: new Date().toISOString(),
                    lastError: null,
                });
            }
            catch (err) {
                updated.push({
                    ...inv,
                    deliveryStatus: "failed",
                    lastError: err?.message || "Mail delivery failed",
                    retryCount: inv.retryCount + 1,
                });
            }
        }
        await conferencing_audit_service_1.ConferencingAuditService.log({
            tenantId: meeting.tenantId,
            actorId: params.actorUserId ?? meeting.createdByUserId,
            actorEmail: params.actorEmail,
            action: "VIDEO_MEETING_INVITES_SENT",
            entityType: "video_conference_meeting",
            entityId: meeting.id,
            providerId: meeting.providerId,
            metadata: {
                kind,
                totalRecipients: updated.length,
                sentCount: updated.filter((u) => u.deliveryStatus === "sent" || u.deliveryStatus === "cancelled").length,
                failedCount: updated.filter((u) => u.deliveryStatus === "failed").length,
            },
        });
        return updated;
    }
    static async notifyInternalUsers(params) {
        const uniqueIds = Array.from(new Set(params.userIds.map(String).filter(Boolean)));
        for (const userId of uniqueIds) {
            await notification_service_1.NotificationService.createNotification({
                tenantId: params.tenantId,
                userId,
                title: params.title,
                message: params.message,
                type: "MEETING_CONFERENCING",
                actionUrl: params.actionUrl || "/me/meetings",
                metadata: {
                    meetingRecordId: params.meetingId,
                    idempotencyKey: `vc:${params.meetingId}:${userId}:${params.title}`,
                },
            }).catch(() => { });
        }
    }
}
exports.ConferencingInvitationService = ConferencingInvitationService;
