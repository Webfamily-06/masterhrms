import { Router, Request, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { VideoConferenceOrchestrator } from "../services/video-conferencing/conferencing-orchestrator.service";
import { VideoConferenceProviderRegistry } from "../services/video-conferencing/provider-registry";
import { ConferencingRbacService } from "../services/video-conferencing/conferencing-rbac.service";
import { ConferencingTokenService } from "../services/video-conferencing/conferencing-token.service";
import { ConferencingSyncService } from "../services/video-conferencing/conferencing-sync.service";
import { ConferencingInvitationService } from "../services/video-conferencing/conferencing-invitation.service";
import { ConferencingAuditService } from "../services/video-conferencing/conferencing-audit.service";
import { ConferencingWebhookService } from "../services/video-conferencing/conferencing-webhook.service";
import {
  VideoConferenceError,
  normalizeVideoProviderId,
} from "../services/video-conferencing/types";

const prisma = rawPrisma || proxiedPrisma;
export const videoConferencingRouter = Router();

async function buildActor(req: AuthRequest) {
  const userId = req.user?.userId || (req.user as any)?.id;
  const tenantId = req.tenantId || req.user?.tenantId;
  let employeeId: string | null = null;
  if (userId && tenantId) {
    const emp = await prisma.employee
      .findFirst({
        where: { tenantId, userId, status: { notIn: ["terminated", "inactive"] } },
        select: { id: true },
      })
      .catch(() => null);
    employeeId = emp?.id || null;
  }
  return ConferencingRbacService.extractActor(req, employeeId);
}

function handleVcError(res: Response, err: any, fallback = "Video conferencing request failed.") {
  if (err instanceof VideoConferenceError) {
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

videoConferencingRouter.get("/invitations/:token/respond", async (req: Request, res: Response) => {
  try {
    const tenantId = String(req.query.tenantId || "").trim();
    const rawStatus = String(req.query.status || "accepted").toLowerCase();
    const status =
      rawStatus === "declined" || rawStatus === "tentative" ? rawStatus : "accepted";
    if (!tenantId) {
      return res.status(400).json({ error: "tenantId query parameter is required." });
    }
    const result = await VideoConferenceOrchestrator.respondExternalRsvp({
      tenantId,
      rsvpToken: String(req.params.token),
      status,
    });
    return res.json({ success: true, data: result });
  } catch (err: any) {
    return handleVcError(res, err, "Failed to record external RSVP");
  }
});

videoConferencingRouter.post("/invitations/:token/respond", async (req: Request, res: Response) => {
  try {
    const tenantId = String(req.body?.tenantId || req.query.tenantId || "").trim();
    const rawStatus = String(req.body?.status || req.query.status || "accepted").toLowerCase();
    const status =
      rawStatus === "declined" || rawStatus === "tentative" ? rawStatus : "accepted";
    if (!tenantId) {
      return res.status(400).json({ error: "tenantId is required." });
    }
    const result = await VideoConferenceOrchestrator.respondExternalRsvp({
      tenantId,
      rsvpToken: String(req.params.token),
      status,
    });
    return res.json({ success: true, data: result });
  } catch (err: any) {
    return handleVcError(res, err, "Failed to record external RSVP");
  }
});

// ─── Multi-Provider Normalized Webhook Endpoint ────────────────────────────────

videoConferencingRouter.post("/webhooks/:providerId", async (req: Request, res: Response) => {
  try {
    const providerId = normalizeVideoProviderId(req.params.providerId);
    if (!providerId) {
      return res.status(400).json({ error: `Unsupported webhook provider: ${req.params.providerId}` });
    }

    if (providerId === "zoom") {
      const rawBodyStr = Buffer.isBuffer((req as any).rawBody)
        ? (req as any).rawBody.toString("utf8")
        : typeof (req as any).rawBody === "string"
          ? (req as any).rawBody
          : JSON.stringify(req.body || {});
      const result = await ConferencingWebhookService.getZoomWebhookService().handleIncomingWebhook(
        {
          rawBody: rawBodyStr,
          body: req.body,
          headers: req.headers as Record<string, string | string[] | undefined>,
          tenantIdentifier: req.query.tenantId ? String(req.query.tenantId) : null,
        },
      );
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
    const rawBodyBuf = Buffer.isBuffer((req as any).rawBody)
      ? (req as any).rawBody
      : Buffer.from(
          typeof (req as any).rawBody === "string" ? (req as any).rawBody : JSON.stringify(req.body || {}),
          "utf8"
        );
    const verification = await ConferencingWebhookService.verifyNormalizedWebhookRequest({
      providerId,
      tenantId,
      rawBody: rawBodyBuf,
      headers: req.headers as Record<string, string | string[] | undefined>,
      body: req.body,
    });
    if (!verification.ok) {
      return res.status(verification.status || 401).json({
        error: verification.error || "Webhook verification failed.",
        code: verification.code || "INVALID_WEBHOOK_SIGNATURE",
      });
    }

    const out = await ConferencingWebhookService.handleNormalizedWebhook({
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
  } catch (err: any) {
    return handleVcError(res, err, "Webhook processing failed");
  }
});

// ─── Authenticated Tenant Routes ───────────────────────────────────────────────

videoConferencingRouter.use(requireAuth, resolveTenantContext);

// Marketplace, Provider Capabilities, Entitlements & Connection Overview
videoConferencingRouter.get("/marketplace", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    const data = await VideoConferenceOrchestrator.getMarketplaceOverview(actor);
    return res.json({ success: true, data });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

videoConferencingRouter.get("/providers", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    const data = await VideoConferenceOrchestrator.getMarketplaceOverview(actor);
    return res.json({ success: true, providers: data.providers, futureProviders: data.futureProviders });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

videoConferencingRouter.get("/providers/:providerId", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    const providerId = normalizeVideoProviderId(req.params.providerId);
    if (!providerId) {
      return res.status(404).json({ error: `Provider '${req.params.providerId}' not found.` });
    }
    const overview = await VideoConferenceOrchestrator.getMarketplaceOverview(actor);
    const found = overview.providers.find((p) => p.id === providerId);
    if (!found) {
      return res.status(404).json({ error: "Provider not registered." });
    }
    return res.json({ success: true, data: found });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

videoConferencingRouter.post("/providers/:providerId/health-check", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    await ConferencingRbacService.assertPermission(actor, "meetings.manage_provider");
    const adapter = VideoConferenceProviderRegistry.get(req.params.providerId);
    const result = await adapter.healthCheck(actor.tenantId);
    return res.json({ success: true, data: result });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

videoConferencingRouter.post("/providers/:providerId/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    await ConferencingRbacService.assertPermission(actor, "meetings.manage_provider");
    const adapter = VideoConferenceProviderRegistry.get(req.params.providerId);
    await adapter.disconnect(actor.tenantId, actor.userId);
    await ConferencingAuditService.log({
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
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

// Host Management
videoConferencingRouter.get("/providers/:providerId/hosts", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    await ConferencingRbacService.assertPermission(actor, "meetings.view");
    const providerId = normalizeVideoProviderId(req.params.providerId);
    if (!providerId) {
      return res.status(400).json({ error: `Unsupported provider: ${req.params.providerId}` });
    }
    const hosts = await ConferencingTokenService.listHostAccounts(actor.tenantId, providerId);
    return res.json({ success: true, data: hosts });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

videoConferencingRouter.post("/providers/:providerId/hosts", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    await ConferencingRbacService.assertPermission(actor, "meetings.manage_provider");
    const providerId = normalizeVideoProviderId(req.params.providerId);
    if (!providerId) {
      return res.status(400).json({ error: `Unsupported provider: ${req.params.providerId}` });
    }
    const hosts = await ConferencingTokenService.upsertHostAccount(
      actor.tenantId,
      providerId,
      req.body || {},
      actor.userId,
    );
    await ConferencingAuditService.log({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      actorEmail: actor.email,
      action: "CONFERENCING_HOST_ADDED",
      entityType: "conferencing_host",
      entityId: String(req.body?.email || providerId),
      providerId,
    });
    return res.status(201).json({ success: true, data: hosts });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

videoConferencingRouter.delete("/providers/:providerId/hosts/:hostId", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    await ConferencingRbacService.assertPermission(actor, "meetings.manage_provider");
    const providerId = normalizeVideoProviderId(req.params.providerId);
    if (!providerId) {
      return res.status(400).json({ error: `Unsupported provider: ${req.params.providerId}` });
    }
    const hosts = await ConferencingTokenService.removeHostAccount(
      actor.tenantId,
      providerId,
      String(req.params.hostId),
      actor.userId,
    );
    await ConferencingAuditService.log({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      actorEmail: actor.email,
      action: "CONFERENCING_HOST_REMOVED",
      entityType: "conferencing_host",
      entityId: String(req.params.hostId),
      providerId,
    });
    return res.json({ success: true, data: hosts });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

// Unified Meetings CRUD & Lifecycle
videoConferencingRouter.get("/meetings", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    const data = await VideoConferenceOrchestrator.listMeetings(actor, {
      sourceModule: req.query.sourceModule ? (String(req.query.sourceModule) as any) : undefined,
      projectId: req.query.projectId ? String(req.query.projectId) : undefined,
      crmEntityId: req.query.crmEntityId ? String(req.query.crmEntityId) : undefined,
      ticketId: req.query.ticketId ? String(req.query.ticketId) : undefined,
      interviewId: req.query.interviewId ? String(req.query.interviewId) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
    });
    return res.json({ success: true, data });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

videoConferencingRouter.post("/meetings", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    const created = await VideoConferenceOrchestrator.scheduleMeeting(actor, {
      ...(req.body || {}),
      sourceModule: req.body?.sourceModule || "custom",
    });
    return res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

videoConferencingRouter.get("/meetings/:id", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    const found = await ConferencingSyncService.findById(actor.tenantId, String(req.params.id));
    if (!found) {
      return res.status(404).json({ error: "Meeting not found." });
    }
    await ConferencingRbacService.assertPermission(actor, "meetings.view", {
      meeting: found,
      allowOwnerOrHost: true,
    });
    return res.json({
      success: true,
      data: ConferencingRbacService.sanitizeMeetingForViewer(found, actor),
    });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

videoConferencingRouter.patch("/meetings/:id/reschedule", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    const updated = await VideoConferenceOrchestrator.rescheduleMeeting(
      actor,
      String(req.params.id),
      req.body || {},
    );
    return res.json({ success: true, data: updated });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

videoConferencingRouter.post("/meetings/:id/cancel", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    const cancelled = await VideoConferenceOrchestrator.cancelMeeting(actor, String(req.params.id), {
      reason: req.body?.reason,
      notifyAttendees: req.body?.notifyAttendees,
    });
    return res.json({ success: true, data: cancelled });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

videoConferencingRouter.post("/meetings/:id/reinvite", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    const meeting = await ConferencingSyncService.findById(actor.tenantId, String(req.params.id));
    if (!meeting) return res.status(404).json({ error: "Meeting not found." });
    await ConferencingRbacService.assertPermission(actor, "meetings.invite_external", {
      meeting,
      allowOwnerOrHost: true,
    });
    const extra = Array.isArray(req.body?.externalAttendees)
      ? ConferencingInvitationService.buildExternalInvitations(
          meeting.id,
          req.body.externalAttendees,
          meeting.externalInvitations,
        )
      : meeting.externalInvitations;

    const updatedInvites = await ConferencingInvitationService.sendExternalInvitations({
      meeting,
      invitations: extra,
      kind: meeting.status === "cancelled" ? "cancel" : "invite",
      actorUserId: actor.userId,
      actorEmail: actor.email,
    });
    meeting.externalInvitations = updatedInvites;
    meeting.updatedAt = new Date().toISOString();
    await ConferencingSyncService.upsertMeeting(meeting);
    return res.json({
      success: true,
      data: ConferencingRbacService.sanitizeMeetingForViewer(meeting, actor),
    });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

// Sync Retry Queue
videoConferencingRouter.get("/retry-queue", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    await ConferencingRbacService.assertPermission(actor, "meetings.manage_provider");
    const jobs = await ConferencingSyncService.listRetryJobs(actor.tenantId);
    return res.json({ success: true, data: jobs });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});

videoConferencingRouter.post("/retry-queue/process", async (req: AuthRequest, res: Response) => {
  try {
    const actor = await buildActor(req);
    const result = await VideoConferenceOrchestrator.runRetryQueue(actor);
    return res.json({ success: true, data: result });
  } catch (err: any) {
    return handleVcError(res, err);
  }
});
