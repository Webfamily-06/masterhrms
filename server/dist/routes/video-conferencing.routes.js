"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.videoConferencingRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const prisma_1 = require("../prisma");
const conferencing_orchestrator_service_1 = require("../services/video-conferencing/conferencing-orchestrator.service");
const provider_registry_1 = require("../services/video-conferencing/provider-registry");
const conferencing_rbac_service_1 = require("../services/video-conferencing/conferencing-rbac.service");
const conferencing_token_service_1 = require("../services/video-conferencing/conferencing-token.service");
const conferencing_sync_service_1 = require("../services/video-conferencing/conferencing-sync.service");
const conferencing_invitation_service_1 = require("../services/video-conferencing/conferencing-invitation.service");
const conferencing_audit_service_1 = require("../services/video-conferencing/conferencing-audit.service");
const conferencing_webhook_service_1 = require("../services/video-conferencing/conferencing-webhook.service");
const types_1 = require("../services/video-conferencing/types");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
exports.videoConferencingRouter = (0, express_1.Router)();
async function buildActor(req) {
    const userId = req.user?.userId || req.user?.id;
    const tenantId = req.tenantId || req.user?.tenantId;
    let employeeId = null;
    if (userId && tenantId) {
        const emp = await prisma.employee
            .findFirst({
            where: { tenantId, userId, status: { notIn: ["terminated", "inactive"] } },
            select: { id: true },
        })
            .catch(() => null);
        employeeId = emp?.id || null;
    }
    return conferencing_rbac_service_1.ConferencingRbacService.extractActor(req, employeeId);
}
function handleVcError(res, err, fallback = "Video conferencing request failed.") {
    if (err instanceof types_1.VideoConferenceError) {
        return res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
            providerId: err.providerId,
            retryable: err.retryable,
            ...(err.details ? { details: err.details } : {}),
        });
    }
    return res.status(err?.statusCode || 500).json({
        error: err?.message || fallback,
        code: err?.code || "CONFERENCING_ERROR",
    });
}
// ─── Public External Guest RSVP Endpoint (Token Verified) ──────────────────────
exports.videoConferencingRouter.get("/invitations/:token/respond", async (req, res) => {
    try {
        const tenantId = String(req.query.tenantId || "").trim();
        const rawStatus = String(req.query.status || "accepted").toLowerCase();
        const status = rawStatus === "declined" || rawStatus === "tentative" ? rawStatus : "accepted";
        if (!tenantId) {
            return res.status(400).json({ error: "tenantId query parameter is required." });
        }
        const result = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.respondExternalRsvp({
            tenantId,
            rsvpToken: String(req.params.token),
            status,
        });
        return res.json({ success: true, data: result });
    }
    catch (err) {
        return handleVcError(res, err, "Failed to record external RSVP");
    }
});
exports.videoConferencingRouter.post("/invitations/:token/respond", async (req, res) => {
    try {
        const tenantId = String(req.body?.tenantId || req.query.tenantId || "").trim();
        const rawStatus = String(req.body?.status || req.query.status || "accepted").toLowerCase();
        const status = rawStatus === "declined" || rawStatus === "tentative" ? rawStatus : "accepted";
        if (!tenantId) {
            return res.status(400).json({ error: "tenantId is required." });
        }
        const result = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.respondExternalRsvp({
            tenantId,
            rsvpToken: String(req.params.token),
            status,
        });
        return res.json({ success: true, data: result });
    }
    catch (err) {
        return handleVcError(res, err, "Failed to record external RSVP");
    }
});
// ─── Multi-Provider Normalized Webhook Endpoint ────────────────────────────────
exports.videoConferencingRouter.post("/webhooks/:providerId", async (req, res) => {
    try {
        const providerId = (0, types_1.normalizeVideoProviderId)(req.params.providerId);
        if (!providerId) {
            return res.status(400).json({ error: `Unsupported webhook provider: ${req.params.providerId}` });
        }
        if (providerId === "zoom") {
            const rawBodyStr = Buffer.isBuffer(req.rawBody)
                ? req.rawBody.toString("utf8")
                : typeof req.rawBody === "string"
                    ? req.rawBody
                    : JSON.stringify(req.body || {});
            const result = await conferencing_webhook_service_1.ConferencingWebhookService.getZoomWebhookService().handleIncomingWebhook({
                rawBody: rawBodyStr,
                body: req.body,
                headers: req.headers,
                tenantIdentifier: req.query.tenantId ? String(req.query.tenantId) : null,
            });
            return res.status(result.status).json(result.body);
        }
        const tenantId = String(req.body?.tenantId || req.query.tenantId || "").trim();
        const eventId = String(req.body?.eventId || req.body?.id || `${providerId}-${Date.now()}`);
        const eventType = String(req.body?.eventType || req.body?.event || "meeting.updated");
        const externalMeetingId = String(req.body?.externalMeetingId || req.body?.meetingId || "").trim();
        if (!tenantId || !externalMeetingId) {
            return res.status(400).json({ error: "tenantId and externalMeetingId are required." });
        }
        // Fail-closed cryptographic / secret verification before mutating meetings or interviews
        const rawBodyBuf = Buffer.isBuffer(req.rawBody)
            ? req.rawBody
            : Buffer.from(typeof req.rawBody === "string" ? req.rawBody : JSON.stringify(req.body || {}), "utf8");
        const verification = await conferencing_webhook_service_1.ConferencingWebhookService.verifyNormalizedWebhookRequest({
            providerId,
            tenantId,
            rawBody: rawBodyBuf,
            headers: req.headers,
            body: req.body,
        });
        if (!verification.ok) {
            return res.status(verification.status || 401).json({
                error: verification.error || "Webhook verification failed.",
                code: verification.code || "INVALID_WEBHOOK_SIGNATURE",
            });
        }
        const out = await conferencing_webhook_service_1.ConferencingWebhookService.handleNormalizedWebhook({
            providerId,
            tenantId,
            eventId,
            eventType,
            externalMeetingId,
            status: req.body?.status,
            recordingUrl: req.body?.recordingUrl,
            participantEmail: req.body?.participantEmail,
            rawSummary: req.body,
        });
        return res.json({ success: true, data: out });
    }
    catch (err) {
        return handleVcError(res, err, "Webhook processing failed");
    }
});
// ─── Authenticated Tenant Routes ───────────────────────────────────────────────
exports.videoConferencingRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
// Marketplace, Provider Capabilities, Entitlements & Connection Overview
exports.videoConferencingRouter.get("/marketplace", async (req, res) => {
    try {
        const actor = await buildActor(req);
        const data = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.getMarketplaceOverview(actor);
        return res.json({ success: true, data });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
exports.videoConferencingRouter.get("/providers", async (req, res) => {
    try {
        const actor = await buildActor(req);
        const data = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.getMarketplaceOverview(actor);
        return res.json({ success: true, providers: data.providers, futureProviders: data.futureProviders });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
exports.videoConferencingRouter.get("/providers/:providerId", async (req, res) => {
    try {
        const actor = await buildActor(req);
        const providerId = (0, types_1.normalizeVideoProviderId)(req.params.providerId);
        if (!providerId) {
            return res.status(404).json({ error: `Provider '${req.params.providerId}' not found.` });
        }
        const overview = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.getMarketplaceOverview(actor);
        const found = overview.providers.find((p) => p.id === providerId);
        if (!found) {
            return res.status(404).json({ error: "Provider not registered." });
        }
        return res.json({ success: true, data: found });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
exports.videoConferencingRouter.post("/providers/:providerId/health-check", async (req, res) => {
    try {
        const actor = await buildActor(req);
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.manage_provider");
        const adapter = provider_registry_1.VideoConferenceProviderRegistry.get(req.params.providerId);
        const result = await adapter.healthCheck(actor.tenantId);
        return res.json({ success: true, data: result });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
exports.videoConferencingRouter.post("/providers/:providerId/disconnect", async (req, res) => {
    try {
        const actor = await buildActor(req);
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.manage_provider");
        const adapter = provider_registry_1.VideoConferenceProviderRegistry.get(req.params.providerId);
        await adapter.disconnect(actor.tenantId, actor.userId);
        await conferencing_audit_service_1.ConferencingAuditService.log({
            tenantId: actor.tenantId,
            actorId: actor.userId,
            actorEmail: actor.email,
            action: "CONFERENCING_PROVIDER_DISCONNECTED",
            entityType: "conferencing_provider",
            entityId: adapter.descriptor.id,
            providerId: adapter.descriptor.id,
            ipAddress: actor.ipAddress,
            userAgent: actor.userAgent,
        });
        return res.json({ success: true, message: `${adapter.descriptor.name} disconnected cleanly.` });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
// Host Management
exports.videoConferencingRouter.get("/providers/:providerId/hosts", async (req, res) => {
    try {
        const actor = await buildActor(req);
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.view");
        const providerId = (0, types_1.normalizeVideoProviderId)(req.params.providerId);
        if (!providerId) {
            return res.status(400).json({ error: `Unsupported provider: ${req.params.providerId}` });
        }
        const hosts = await conferencing_token_service_1.ConferencingTokenService.listHostAccounts(actor.tenantId, providerId);
        return res.json({ success: true, data: hosts });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
exports.videoConferencingRouter.post("/providers/:providerId/hosts", async (req, res) => {
    try {
        const actor = await buildActor(req);
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.manage_provider");
        const providerId = (0, types_1.normalizeVideoProviderId)(req.params.providerId);
        if (!providerId) {
            return res.status(400).json({ error: `Unsupported provider: ${req.params.providerId}` });
        }
        const hosts = await conferencing_token_service_1.ConferencingTokenService.upsertHostAccount(actor.tenantId, providerId, req.body || {}, actor.userId);
        await conferencing_audit_service_1.ConferencingAuditService.log({
            tenantId: actor.tenantId,
            actorId: actor.userId,
            actorEmail: actor.email,
            action: "CONFERENCING_HOST_ADDED",
            entityType: "conferencing_host",
            entityId: String(req.body?.email || providerId),
            providerId,
        });
        return res.status(201).json({ success: true, data: hosts });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
exports.videoConferencingRouter.delete("/providers/:providerId/hosts/:hostId", async (req, res) => {
    try {
        const actor = await buildActor(req);
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.manage_provider");
        const providerId = (0, types_1.normalizeVideoProviderId)(req.params.providerId);
        if (!providerId) {
            return res.status(400).json({ error: `Unsupported provider: ${req.params.providerId}` });
        }
        const hosts = await conferencing_token_service_1.ConferencingTokenService.removeHostAccount(actor.tenantId, providerId, String(req.params.hostId), actor.userId);
        await conferencing_audit_service_1.ConferencingAuditService.log({
            tenantId: actor.tenantId,
            actorId: actor.userId,
            actorEmail: actor.email,
            action: "CONFERENCING_HOST_REMOVED",
            entityType: "conferencing_host",
            entityId: String(req.params.hostId),
            providerId,
        });
        return res.json({ success: true, data: hosts });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
// Unified Meetings CRUD & Lifecycle
exports.videoConferencingRouter.get("/meetings", async (req, res) => {
    try {
        const actor = await buildActor(req);
        const data = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.listMeetings(actor, {
            sourceModule: req.query.sourceModule ? String(req.query.sourceModule) : undefined,
            projectId: req.query.projectId ? String(req.query.projectId) : undefined,
            crmEntityId: req.query.crmEntityId ? String(req.query.crmEntityId) : undefined,
            ticketId: req.query.ticketId ? String(req.query.ticketId) : undefined,
            interviewId: req.query.interviewId ? String(req.query.interviewId) : undefined,
            status: req.query.status ? String(req.query.status) : undefined,
        });
        return res.json({ success: true, data });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
exports.videoConferencingRouter.post("/meetings", async (req, res) => {
    try {
        const actor = await buildActor(req);
        const created = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.scheduleMeeting(actor, {
            ...(req.body || {}),
            sourceModule: req.body?.sourceModule || "custom",
        });
        return res.status(201).json({ success: true, data: created });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
exports.videoConferencingRouter.get("/meetings/:id", async (req, res) => {
    try {
        const actor = await buildActor(req);
        const found = await conferencing_sync_service_1.ConferencingSyncService.findById(actor.tenantId, String(req.params.id));
        if (!found) {
            return res.status(404).json({ error: "Meeting not found." });
        }
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.view", {
            meeting: found,
            allowOwnerOrHost: true,
        });
        return res.json({
            success: true,
            data: conferencing_rbac_service_1.ConferencingRbacService.sanitizeMeetingForViewer(found, actor),
        });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
exports.videoConferencingRouter.patch("/meetings/:id/reschedule", async (req, res) => {
    try {
        const actor = await buildActor(req);
        const updated = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.rescheduleMeeting(actor, String(req.params.id), req.body || {});
        return res.json({ success: true, data: updated });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
exports.videoConferencingRouter.post("/meetings/:id/cancel", async (req, res) => {
    try {
        const actor = await buildActor(req);
        const cancelled = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.cancelMeeting(actor, String(req.params.id), {
            reason: req.body?.reason,
            notifyAttendees: req.body?.notifyAttendees,
        });
        return res.json({ success: true, data: cancelled });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
exports.videoConferencingRouter.post("/meetings/:id/reinvite", async (req, res) => {
    try {
        const actor = await buildActor(req);
        const meeting = await conferencing_sync_service_1.ConferencingSyncService.findById(actor.tenantId, String(req.params.id));
        if (!meeting)
            return res.status(404).json({ error: "Meeting not found." });
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.invite_external", {
            meeting,
            allowOwnerOrHost: true,
        });
        const extra = Array.isArray(req.body?.externalAttendees)
            ? conferencing_invitation_service_1.ConferencingInvitationService.buildExternalInvitations(meeting.id, req.body.externalAttendees, meeting.externalInvitations)
            : meeting.externalInvitations;
        const updatedInvites = await conferencing_invitation_service_1.ConferencingInvitationService.sendExternalInvitations({
            meeting,
            invitations: extra,
            kind: meeting.status === "cancelled" ? "cancel" : "invite",
            actorUserId: actor.userId,
            actorEmail: actor.email,
        });
        meeting.externalInvitations = updatedInvites;
        meeting.updatedAt = new Date().toISOString();
        await conferencing_sync_service_1.ConferencingSyncService.upsertMeeting(meeting);
        return res.json({
            success: true,
            data: conferencing_rbac_service_1.ConferencingRbacService.sanitizeMeetingForViewer(meeting, actor),
        });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
// Sync Retry Queue
exports.videoConferencingRouter.get("/retry-queue", async (req, res) => {
    try {
        const actor = await buildActor(req);
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.manage_provider");
        const jobs = await conferencing_sync_service_1.ConferencingSyncService.listRetryJobs(actor.tenantId);
        return res.json({ success: true, data: jobs });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
exports.videoConferencingRouter.post("/retry-queue/process", async (req, res) => {
    try {
        const actor = await buildActor(req);
        const result = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.runRetryQueue(actor);
        return res.json({ success: true, data: result });
    }
    catch (err) {
        return handleVcError(res, err);
    }
});
