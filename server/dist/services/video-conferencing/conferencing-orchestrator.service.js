"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.VideoConferenceOrchestrator = void 0;
const crypto_1 = __importDefault(require("crypto"));
require("./adapters");
const provider_registry_1 = require("./provider-registry");
const conferencing_entitlement_service_1 = require("./conferencing-entitlement.service");
const conferencing_rbac_service_1 = require("./conferencing-rbac.service");
const conferencing_token_service_1 = require("./conferencing-token.service");
const conferencing_invitation_service_1 = require("./conferencing-invitation.service");
const conferencing_sync_service_1 = require("./conferencing-sync.service");
const conferencing_audit_service_1 = require("./conferencing-audit.service");
const types_1 = require("./types");
class VideoConferenceOrchestrator {
    /**
     * Returns complete state for all 4 active meeting addons + Coming Soon future providers,
     * explicitly separating Entitlement, Platform OAuth readiness, Tenant/Host OAuth Connection,
     * Capabilities, Module Usage Matrix, and User Permission status.
     */
    static async getMarketplaceOverview(actor) {
        const descriptors = provider_registry_1.VideoConferenceProviderRegistry.listDescriptors();
        const canView = actor.isSuperAdmin ||
            actor.isTenantAdmin ||
            conferencing_rbac_service_1.ConferencingRbacService.hasPermission(actor, "meetings.view");
        const canCreate = conferencing_rbac_service_1.ConferencingRbacService.hasPermission(actor, "meetings.create");
        const canManageProvider = conferencing_rbac_service_1.ConferencingRbacService.hasPermission(actor, "meetings.manage_provider");
        const canInviteExternal = conferencing_rbac_service_1.ConferencingRbacService.hasPermission(actor, "meetings.invite_external");
        const providers = await Promise.all(descriptors.map(async (descriptor) => {
            const adapter = provider_registry_1.VideoConferenceProviderRegistry.get(descriptor.id);
            const [entitlement, connection] = await Promise.all([
                conferencing_entitlement_service_1.ConferencingEntitlementService.getProviderEntitlement(actor.tenantId, descriptor.id),
                adapter.getConnectionStatus(actor.tenantId),
            ]);
            const readyToSchedule = entitlement.entitled &&
                connection.connected &&
                connection.healthStatus !== "needs_reconnect" &&
                canCreate;
            let setupStage;
            if (!entitlement.entitled)
                setupStage = "addon_locked";
            else if (!connection.platformReady && !connection.connected)
                setupStage = "needs_platform_config";
            else if (!connection.connected)
                setupStage = "needs_oauth_connection";
            else if (connection.healthStatus === "needs_reconnect")
                setupStage = "needs_reconnect";
            else if (!canCreate)
                setupStage = "user_permission_denied";
            else
                setupStage = "ready";
            return {
                ...descriptor,
                entitlement,
                connection,
                readiness: connection.readiness,
                isSimulated: false,
                permissions: {
                    canView,
                    canCreate,
                    canManageProvider,
                    canInviteExternal,
                },
                readyToSchedule,
                setupStage,
            };
        }));
        return {
            providers,
            futureProviders: provider_registry_1.VideoConferenceProviderRegistry.listFutureProviders(),
            moduleRoutes: provider_registry_1.VERIFIED_CONFERENCING_MODULE_ROUTES,
        };
    }
    static async scheduleMeeting(actor, input) {
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.create", {
            additionalModulePermissions: input.additionalModulePermissions,
        });
        const hasExternal = Array.isArray(input.externalAttendees) && input.externalAttendees.length > 0;
        if (hasExternal) {
            await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.invite_external", {
                additionalModulePermissions: input.additionalModulePermissions,
            });
        }
        // Idempotency return for duplicate submit protection
        const existingByIdem = await conferencing_sync_service_1.ConferencingSyncService.findByIdempotencyKey(actor.tenantId, input.idempotencyKey);
        if (existingByIdem) {
            return conferencing_rbac_service_1.ConferencingRbacService.sanitizeMeetingForViewer(existingByIdem, actor);
        }
        const title = String(input.title || "").trim();
        if (!title) {
            throw new types_1.VideoConferenceError("VALIDATION_ERROR", "Meeting title is required.", 400);
        }
        const { startDate, endDate, durationMinutes } = conferencing_sync_service_1.ConferencingSyncService.assertValidScheduleRange(input.startIso, input.durationMinutes);
        const startIso = startDate.toISOString();
        const endIso = endDate.toISOString();
        const timezone = String(input.timezone || "UTC").trim() || "UTC";
        const mode = input.mode || (input.providerId ? "online" : "in_person");
        let providerId = null;
        let providerResult = null;
        if (mode === "online" || mode === "hybrid") {
            providerId = (0, types_1.normalizeVideoProviderId)(input.providerId);
            if (!providerId) {
                throw new types_1.VideoConferenceError("VALIDATION_ERROR", "A video provider (zoom, google-meet, zoho-meeting, or microsoft-teams) is required for online or hybrid meetings.", 400);
            }
            // Enforce Entitlement strictly
            await conferencing_entitlement_service_1.ConferencingEntitlementService.assertEntitled(actor.tenantId, providerId);
            // Provision REAL external meeting — zero fake URLs allowed on failure!
            const adapter = provider_registry_1.VideoConferenceProviderRegistry.get(providerId);
            try {
                providerResult = await adapter.createMeeting(actor.tenantId, {
                    topic: title,
                    description: input.description || undefined,
                    startIso,
                    endIso,
                    durationMinutes,
                    timezone,
                    hostEmail: input.hostEmail || undefined,
                    hostAccountId: input.hostAccountId || undefined,
                    options: {
                        ...(input.options || {}),
                        attendeeEmails: (input.externalAttendees || []).map((a) => a.email),
                    },
                });
            }
            catch (err) {
                await conferencing_audit_service_1.ConferencingAuditService.log({
                    tenantId: actor.tenantId,
                    actorId: actor.userId,
                    actorEmail: actor.email,
                    action: "VIDEO_MEETING_PROVIDER_FAILED",
                    entityType: "video_conference_meeting",
                    entityId: input.sourceRecordId || "new",
                    providerId,
                    metadata: {
                        sourceModule: input.sourceModule,
                        error: err?.message || "Provider failure",
                        code: err?.code || "PROVIDER_API_ERROR",
                    },
                    ipAddress: actor.ipAddress,
                    userAgent: actor.userAgent,
                });
                if (err instanceof types_1.VideoConferenceError)
                    throw err;
                throw new types_1.VideoConferenceError("PROVIDER_API_ERROR", err?.message || `Failed to create live ${adapter.descriptor.name} room.`, err?.statusCode || 502, { providerId, retryable: true });
            }
        }
        const meetingId = `vc-${crypto_1.default.randomUUID()}`;
        const now = new Date().toISOString();
        let externalInvitations = conferencing_invitation_service_1.ConferencingInvitationService.buildExternalInvitations(meetingId, input.externalAttendees || []);
        const record = {
            id: meetingId,
            tenantId: actor.tenantId,
            title,
            description: input.description ?? null,
            sourceModule: input.sourceModule,
            sourceRecordId: input.sourceRecordId ?? null,
            sourceSubType: input.sourceSubType ?? null,
            projectId: input.projectId ?? null,
            crmEntityType: input.crmEntityType ?? null,
            crmEntityId: input.crmEntityId ?? null,
            ticketId: input.ticketId ?? null,
            interviewId: input.interviewId ?? null,
            hrMeetingId: input.hrMeetingId ?? null,
            calendarEventId: null,
            zoomMeetingRecordId: null,
            mode,
            providerId,
            externalMeetingId: providerResult?.externalMeetingId || null,
            roomCode: providerResult?.roomCode || null,
            joinUrl: providerResult?.joinUrl || null,
            hostUrl: providerResult?.hostUrl || null,
            passcode: providerResult?.passcode ?? input.options?.passcode ?? null,
            startIso,
            endIso,
            durationMinutes,
            timezone,
            status: "scheduled",
            syncStatus: providerResult ? "synced" : "not_applicable",
            syncError: null,
            createdByUserId: actor.userId,
            hostUserId: input.hostUserId || actor.userId,
            hostEmail: input.hostEmail || actor.email || null,
            hostName: input.hostName || null,
            internalEmployeeIds: Array.from(new Set((input.internalEmployeeIds || []).map(String))),
            externalInvitations,
            options: input.options || {},
            idempotencyKey: input.idempotencyKey || null,
            createdAt: now,
            updatedAt: now,
        };
        if (input.sendInvites !== false && externalInvitations.length > 0) {
            record.externalInvitations = await conferencing_invitation_service_1.ConferencingInvitationService.sendExternalInvitations({
                meeting: record,
                invitations: externalInvitations,
                kind: "invite",
                organizerName: record.hostName || undefined,
                organizerEmail: record.hostEmail || actor.email || undefined,
                actorUserId: actor.userId,
                actorEmail: actor.email,
                actorRoles: actor.roles,
                requestedSenderId: input.requestedSenderId || null,
            });
            // Enqueue failed email retries automatically
            if (record.externalInvitations.some((i) => i.deliveryStatus === "failed")) {
                await conferencing_sync_service_1.ConferencingSyncService.enqueueRetryJob({
                    tenantId: actor.tenantId,
                    meetingRecordId: record.id,
                    operation: "send_invites",
                    providerId,
                    payload: { kind: "invite" },
                    error: "One or more external email invitations failed initial delivery.",
                });
            }
        }
        if (input.syncCalendar !== false) {
            record.calendarEventId = await conferencing_sync_service_1.ConferencingSyncService.syncToCalendarEvent({
                meeting: record,
                userIds: input.internalUserIds,
            });
        }
        await conferencing_sync_service_1.ConferencingSyncService.upsertMeeting(record);
        if (input.internalUserIds && input.internalUserIds.length > 0) {
            await conferencing_invitation_service_1.ConferencingInvitationService.notifyInternalUsers({
                tenantId: actor.tenantId,
                userIds: input.internalUserIds,
                title: `New Meeting: ${record.title}`,
                message: `${record.title} scheduled for ${record.startIso}`,
                meetingId: record.id,
            });
        }
        await conferencing_audit_service_1.ConferencingAuditService.log({
            tenantId: actor.tenantId,
            actorId: actor.userId,
            actorEmail: actor.email,
            action: "VIDEO_MEETING_CREATED",
            entityType: "video_conference_meeting",
            entityId: record.id,
            providerId,
            after: record,
            ipAddress: actor.ipAddress,
            userAgent: actor.userAgent,
        });
        return conferencing_rbac_service_1.ConferencingRbacService.sanitizeMeetingForViewer(record, actor);
    }
    static async listMeetings(actor, filters) {
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.view", {
            allowOwnerOrHost: true,
        });
        const canManageAll = conferencing_rbac_service_1.ConferencingRbacService.hasPermission(actor, "meetings.manage_all");
        let rows = await conferencing_sync_service_1.ConferencingSyncService.listMeetings(actor.tenantId);
        if (!canManageAll && !actor.isTenantAdmin && !actor.isSuperAdmin) {
            rows = rows.filter((m) => m.createdByUserId === actor.userId ||
                m.hostUserId === actor.userId ||
                (actor.employeeId && m.internalEmployeeIds.includes(actor.employeeId)));
        }
        if (filters?.sourceModule)
            rows = rows.filter((m) => m.sourceModule === filters.sourceModule);
        if (filters?.projectId)
            rows = rows.filter((m) => m.projectId === filters.projectId);
        if (filters?.crmEntityId)
            rows = rows.filter((m) => m.crmEntityId === filters.crmEntityId);
        if (filters?.ticketId)
            rows = rows.filter((m) => m.ticketId === filters.ticketId);
        if (filters?.interviewId)
            rows = rows.filter((m) => m.interviewId === filters.interviewId);
        if (filters?.status)
            rows = rows.filter((m) => m.status === filters.status);
        return rows
            .sort((a, b) => new Date(b.startIso).getTime() - new Date(a.startIso).getTime())
            .map((m) => conferencing_rbac_service_1.ConferencingRbacService.sanitizeMeetingForViewer(m, actor));
    }
    static async rescheduleMeeting(actor, meetingId, input) {
        const existing = await conferencing_sync_service_1.ConferencingSyncService.findById(actor.tenantId, meetingId);
        if (!existing) {
            throw new types_1.VideoConferenceError("NOT_FOUND", "Meeting record not found.", 404);
        }
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.reschedule", {
            meeting: existing,
            allowOwnerOrHost: true,
            additionalModulePermissions: input.additionalModulePermissions,
        });
        if (existing.status === "cancelled") {
            throw new types_1.VideoConferenceError("INVALID_STATE", "Cannot reschedule a cancelled meeting.", 400);
        }
        const { startDate, endDate, durationMinutes } = conferencing_sync_service_1.ConferencingSyncService.assertValidScheduleRange(input.startIso || existing.startIso, input.durationMinutes ?? existing.durationMinutes);
        const startIso = startDate.toISOString();
        const endIso = endDate.toISOString();
        const timezone = input.timezone || existing.timezone || "UTC";
        const beforeSnapshot = { ...existing };
        let syncStatus = existing.syncStatus;
        let syncError = null;
        if (existing.providerId && existing.externalMeetingId) {
            await conferencing_entitlement_service_1.ConferencingEntitlementService.assertEntitled(actor.tenantId, existing.providerId);
            const adapter = provider_registry_1.VideoConferenceProviderRegistry.get(existing.providerId);
            try {
                const updatedExt = await adapter.updateMeeting(actor.tenantId, {
                    externalMeetingId: existing.externalMeetingId,
                    topic: input.title || existing.title,
                    description: input.description ?? existing.description ?? undefined,
                    startIso,
                    endIso,
                    durationMinutes,
                    timezone,
                    options: input.options || existing.options,
                });
                if (updatedExt.joinUrl)
                    existing.joinUrl = updatedExt.joinUrl;
                if (updatedExt.hostUrl)
                    existing.hostUrl = updatedExt.hostUrl;
                syncStatus = "synced";
            }
            catch (err) {
                syncStatus = "sync_failed";
                syncError = err?.message || "Provider reschedule failed";
                await conferencing_sync_service_1.ConferencingSyncService.enqueueRetryJob({
                    tenantId: actor.tenantId,
                    meetingRecordId: existing.id,
                    operation: "update",
                    providerId: existing.providerId,
                    payload: { startIso, endIso, durationMinutes, timezone, title: input.title },
                    error: syncError || "Provider reschedule failed",
                });
                throw new types_1.VideoConferenceError(err?.code || "PROVIDER_API_ERROR", `${syncError} (Retry queued)`, err?.statusCode || 502, { providerId: existing.providerId, retryable: true });
            }
        }
        existing.title = input.title ? String(input.title).trim() : existing.title;
        existing.description = input.description !== undefined ? input.description : existing.description;
        existing.startIso = startIso;
        existing.endIso = endIso;
        existing.durationMinutes = durationMinutes;
        existing.timezone = timezone;
        existing.syncStatus = syncStatus;
        existing.syncError = syncError;
        existing.updatedAt = new Date().toISOString();
        if (Array.isArray(input.externalAttendees)) {
            await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.invite_external", {
                meeting: existing,
                additionalModulePermissions: input.additionalModulePermissions,
            });
            existing.externalInvitations = conferencing_invitation_service_1.ConferencingInvitationService.buildExternalInvitations(existing.id, input.externalAttendees, existing.externalInvitations);
        }
        if (input.sendInvites !== false && existing.externalInvitations.length > 0) {
            existing.externalInvitations = await conferencing_invitation_service_1.ConferencingInvitationService.sendExternalInvitations({
                meeting: existing,
                invitations: existing.externalInvitations,
                kind: "reschedule",
                organizerName: existing.hostName || undefined,
                organizerEmail: existing.hostEmail || actor.email || undefined,
                actorUserId: actor.userId,
                actorEmail: actor.email,
                actorRoles: actor.roles,
                requestedSenderId: input.requestedSenderId || null,
            });
        }
        existing.calendarEventId = await conferencing_sync_service_1.ConferencingSyncService.syncToCalendarEvent({ meeting: existing });
        await conferencing_sync_service_1.ConferencingSyncService.upsertMeeting(existing);
        await conferencing_audit_service_1.ConferencingAuditService.log({
            tenantId: actor.tenantId,
            actorId: actor.userId,
            actorEmail: actor.email,
            action: "VIDEO_MEETING_RESCHEDULED",
            entityType: "video_conference_meeting",
            entityId: existing.id,
            providerId: existing.providerId,
            before: beforeSnapshot,
            after: existing,
            ipAddress: actor.ipAddress,
            userAgent: actor.userAgent,
        });
        return conferencing_rbac_service_1.ConferencingRbacService.sanitizeMeetingForViewer(existing, actor);
    }
    static async cancelMeeting(actor, meetingId, options) {
        const existing = await conferencing_sync_service_1.ConferencingSyncService.findById(actor.tenantId, meetingId);
        if (!existing) {
            throw new types_1.VideoConferenceError("NOT_FOUND", "Meeting record not found.", 404);
        }
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.cancel", {
            meeting: existing,
            allowOwnerOrHost: true,
            additionalModulePermissions: options?.additionalModulePermissions,
        });
        const beforeSnapshot = { ...existing };
        if (existing.providerId && existing.externalMeetingId) {
            const adapter = provider_registry_1.VideoConferenceProviderRegistry.get(existing.providerId);
            try {
                await adapter.cancelMeeting(actor.tenantId, existing.externalMeetingId, options?.reason);
                existing.syncStatus = "synced";
                existing.syncError = null;
            }
            catch (err) {
                existing.syncStatus = "sync_failed";
                existing.syncError = err?.message || "Provider cancellation failed";
                await conferencing_sync_service_1.ConferencingSyncService.enqueueRetryJob({
                    tenantId: actor.tenantId,
                    meetingRecordId: existing.id,
                    operation: "cancel",
                    providerId: existing.providerId,
                    payload: { reason: options?.reason || null },
                    error: existing.syncError || "Provider cancel failed",
                });
            }
        }
        existing.status = "cancelled";
        existing.cancelledAt = new Date().toISOString();
        existing.cancelReason = options?.reason || null;
        existing.updatedAt = new Date().toISOString();
        if (options?.notifyAttendees !== false && existing.externalInvitations.length > 0) {
            existing.externalInvitations = await conferencing_invitation_service_1.ConferencingInvitationService.sendExternalInvitations({
                meeting: existing,
                invitations: existing.externalInvitations,
                kind: "cancel",
                organizerName: existing.hostName || undefined,
                organizerEmail: existing.hostEmail || actor.email || undefined,
                actorUserId: actor.userId,
                actorEmail: actor.email,
                actorRoles: actor.roles,
                requestedSenderId: options?.requestedSenderId || null,
            });
        }
        await conferencing_sync_service_1.ConferencingSyncService.syncToCalendarEvent({ meeting: existing });
        await conferencing_sync_service_1.ConferencingSyncService.upsertMeeting(existing);
        await conferencing_audit_service_1.ConferencingAuditService.log({
            tenantId: actor.tenantId,
            actorId: actor.userId,
            actorEmail: actor.email,
            action: "VIDEO_MEETING_CANCELLED",
            entityType: "video_conference_meeting",
            entityId: existing.id,
            providerId: existing.providerId,
            before: beforeSnapshot,
            after: existing,
            ipAddress: actor.ipAddress,
            userAgent: actor.userAgent,
        });
        return conferencing_rbac_service_1.ConferencingRbacService.sanitizeMeetingForViewer(existing, actor);
    }
    static async respondExternalRsvp(params) {
        const found = await conferencing_sync_service_1.ConferencingSyncService.findByRsvpToken(params.tenantId, params.rsvpToken);
        if (!found) {
            throw new types_1.VideoConferenceError("NOT_FOUND", "Invitation token is invalid or expired.", 404);
        }
        const inv = found.meeting.externalInvitations[found.invitationIndex];
        inv.rsvpStatus = params.status;
        inv.deliveryStatus = params.status;
        inv.respondedAt = new Date().toISOString();
        found.meeting.updatedAt = new Date().toISOString();
        await conferencing_sync_service_1.ConferencingSyncService.upsertMeeting(found.meeting);
        await conferencing_audit_service_1.ConferencingAuditService.log({
            tenantId: params.tenantId,
            actorEmail: inv.email,
            action: "VIDEO_MEETING_RSVP_UPDATED",
            entityType: "video_conference_meeting",
            entityId: found.meeting.id,
            providerId: found.meeting.providerId,
            metadata: { guestEmail: inv.email, rsvpStatus: params.status },
        });
        return {
            meetingId: found.meeting.id,
            title: found.meeting.title,
            rsvpStatus: inv.rsvpStatus,
            respondedAt: inv.respondedAt,
        };
    }
    static async runRetryQueue(actor) {
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.manage_provider");
        const jobs = await conferencing_sync_service_1.ConferencingSyncService.listRetryJobs(actor.tenantId);
        const now = Date.now();
        let processed = 0;
        let succeeded = 0;
        let failed = 0;
        for (const job of jobs) {
            if (job.status !== "queued")
                continue;
            if (new Date(job.nextAttemptAt).getTime() > now)
                continue;
            const meeting = await conferencing_sync_service_1.ConferencingSyncService.findById(actor.tenantId, job.meetingRecordId);
            if (!meeting) {
                job.status = "dead_letter";
                job.lastError = "Associated meeting record no longer exists.";
                continue;
            }
            processed += 1;
            try {
                if (job.operation === "send_invites") {
                    const pending = meeting.externalInvitations.filter((i) => i.deliveryStatus === "failed" || i.deliveryStatus === "pending");
                    if (pending.length > 0) {
                        const retried = await conferencing_invitation_service_1.ConferencingInvitationService.sendExternalInvitations({
                            meeting,
                            invitations: pending,
                            kind: job.payload?.kind || "invite",
                            actorUserId: actor.userId,
                            actorEmail: actor.email,
                        });
                        for (const u of retried) {
                            const idx = meeting.externalInvitations.findIndex((i) => i.id === u.id);
                            if (idx >= 0)
                                meeting.externalInvitations[idx] = u;
                        }
                        await conferencing_sync_service_1.ConferencingSyncService.upsertMeeting(meeting);
                        if (retried.some((u) => u.deliveryStatus === "failed")) {
                            throw new Error("Some email invitations still failed on retry.");
                        }
                    }
                }
                else if (job.operation === "cancel" && meeting.providerId && meeting.externalMeetingId) {
                    const adapter = provider_registry_1.VideoConferenceProviderRegistry.get(meeting.providerId);
                    await adapter.cancelMeeting(actor.tenantId, meeting.externalMeetingId, job.payload?.reason);
                    meeting.syncStatus = "synced";
                    meeting.syncError = null;
                    await conferencing_sync_service_1.ConferencingSyncService.upsertMeeting(meeting);
                }
                else if (job.operation === "update" && meeting.providerId && meeting.externalMeetingId) {
                    const adapter = provider_registry_1.VideoConferenceProviderRegistry.get(meeting.providerId);
                    await adapter.updateMeeting(actor.tenantId, {
                        externalMeetingId: meeting.externalMeetingId,
                        startIso: meeting.startIso,
                        endIso: meeting.endIso,
                        durationMinutes: meeting.durationMinutes,
                        timezone: meeting.timezone,
                        topic: meeting.title,
                    });
                    meeting.syncStatus = "synced";
                    meeting.syncError = null;
                    await conferencing_sync_service_1.ConferencingSyncService.upsertMeeting(meeting);
                }
                job.status = "completed";
                job.lastError = null;
                job.updatedAt = new Date().toISOString();
                succeeded += 1;
            }
            catch (err) {
                job.attempts += 1;
                job.lastError = err?.message || "Retry execution failed";
                job.updatedAt = new Date().toISOString();
                if (job.attempts >= job.maxAttempts)
                    job.status = "dead_letter";
                else
                    job.nextAttemptAt = new Date(Date.now() + Math.pow(2, job.attempts) * 30_000).toISOString();
                failed += 1;
            }
        }
        await conferencing_sync_service_1.ConferencingSyncService.saveRetryJobs(actor.tenantId, jobs);
        return { processed, succeeded, failed, totalJobs: jobs.length };
    }
    static async getHostManagementState(actor, providerIdRaw) {
        await conferencing_rbac_service_1.ConferencingRbacService.assertPermission(actor, "meetings.manage_provider");
        const providerId = (0, types_1.normalizeVideoProviderId)(providerIdRaw);
        if (!providerId) {
            throw new types_1.VideoConferenceError("UNSUPPORTED_PROVIDER", `Unsupported provider: ${providerIdRaw}`, 400);
        }
        const adapter = provider_registry_1.VideoConferenceProviderRegistry.get(providerId);
        const [entitlement, connection, hosts] = await Promise.all([
            conferencing_entitlement_service_1.ConferencingEntitlementService.getProviderEntitlement(actor.tenantId, providerId),
            adapter.getConnectionStatus(actor.tenantId),
            conferencing_token_service_1.ConferencingTokenService.listHostAccounts(actor.tenantId, providerId),
        ]);
        return { provider: adapter.descriptor, entitlement, connection, hosts };
    }
}
exports.VideoConferenceOrchestrator = VideoConferenceOrchestrator;
