"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.zoomWebhookAdminRouter = exports.zoomWebhookPublicRouter = void 0;
const express_1 = require("express");
const calendar_auth_js_1 = require("../lib/calendar-auth.js");
const booking_conferencing_service_js_1 = require("../services/booking-conferencing.service.js");
const zoom_webhook_service_js_1 = require("../services/zoom-webhook.service.js");
/**
 * Unauthenticated inbound Zoom Marketplace webhook endpoints.
 * Security relies on per-tenant HMAC-SHA256 (`x-zm-signature` + `x-zm-request-timestamp`)
 * verified against encrypted secrets in CredentialVaultService / SettingSecret.
 */
exports.zoomWebhookPublicRouter = (0, express_1.Router)();
async function handleZoomWebhookRequest(req, res) {
    try {
        const rawBody = req.rawBody instanceof Buffer
            ? req.rawBody
            : typeof req.rawBody === "string"
                ? req.rawBody
                : Buffer.isBuffer(req.body)
                    ? req.body
                    : JSON.stringify(req.body || {});
        const parsedBody = Buffer.isBuffer(req.body)
            ? JSON.parse(req.body.toString("utf8") || "{}")
            : typeof req.body === "string"
                ? JSON.parse(req.body || "{}")
                : req.body;
        const tenantIdentifier = typeof req.params?.tenantIdentifier === "string" && req.params.tenantIdentifier.trim()
            ? req.params.tenantIdentifier.trim()
            : typeof req.query?.tenant === "string" && req.query.tenant.trim()
                ? req.query.tenant.trim()
                : typeof req.query?.tenantId === "string" && req.query.tenantId.trim()
                    ? req.query.tenantId.trim()
                    : null;
        const forwardedFor = req.headers["x-forwarded-for"];
        const ipAddress = Array.isArray(forwardedFor)
            ? forwardedFor[0]
            : typeof forwardedFor === "string"
                ? forwardedFor.split(",")[0].trim()
                : req.ip || null;
        const result = await zoom_webhook_service_js_1.ZoomWebhookService.handleIncomingWebhook({
            rawBody,
            body: parsedBody,
            headers: req.headers,
            tenantIdentifier,
            ipAddress,
            userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : null,
        });
        return res.status(result.status).json(result.body);
    }
    catch (err) {
        if (err instanceof zoom_webhook_service_js_1.ZoomWebhookError) {
            return res.status(err.statusCode).json({
                error: err.message,
                code: err.code,
            });
        }
        if (err instanceof SyntaxError) {
            return res.status(400).json({
                error: "Invalid JSON webhook payload.",
                code: "INVALID_JSON",
            });
        }
        console.error("[ZoomWebhookRouter] Unhandled error:", err);
        return res.status(500).json({
            error: "Failed to process Zoom webhook event.",
            code: "ZOOM_WEBHOOK_ERROR",
        });
    }
}
exports.zoomWebhookPublicRouter.post("/", handleZoomWebhookRequest);
exports.zoomWebhookPublicRouter.post("/:tenantIdentifier", handleZoomWebhookRequest);
/**
 * Authenticated HR / Workspace Admin Zoom Webhook inspection & diagnostic routes.
 * Mounted inside `/api/hr-meetings/webhooks` (protected by `requireAuth` + `resolveTenantContext`).
 */
exports.zoomWebhookAdminRouter = (0, express_1.Router)();
exports.zoomWebhookAdminRouter.get("/config", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.calendarActor || (await (0, calendar_auth_js_1.resolveCalendarActor)(req));
        if (actor.isExplicitlyDenied("hrm.meetings.manage") ||
            actor.isExplicitlyDenied("hrm.events.manage")) {
            return res.status(403).json({
                error: "Access denied by explicit permission override.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const allowed = actor.isAdminOrHrAdmin ||
            actor.hasPermission("hrm.meetings.manage") ||
            actor.hasPermission("hrm.events.manage") ||
            actor.hasPermission("zoom.manage");
        if (!allowed) {
            return res.status(403).json({
                error: "Workspace or HR Administrator permissions are required to view webhook configuration.",
                code: "FORBIDDEN",
            });
        }
        const host = req.get("host") || "";
        const proto = req.headers["x-forwarded-proto"]
            ? String(req.headers["x-forwarded-proto"]).split(",")[0].trim()
            : req.protocol || "https";
        const baseUrl = host ? `${proto}://${host}` : "";
        const data = await zoom_webhook_service_js_1.ZoomWebhookService.getWebhookSetupSummary({
            tenantId,
            baseUrl,
        });
        return res.json({ success: true, data });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load Zoom webhook setup." });
    }
});
exports.zoomWebhookAdminRouter.get("/events", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.calendarActor || (await (0, calendar_auth_js_1.resolveCalendarActor)(req));
        if (actor.isExplicitlyDenied("hrm.meetings.view") && actor.isExplicitlyDenied("hrm.events.view")) {
            return res.status(403).json({
                error: "Access denied by explicit permission override.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const canView = actor.isAdminOrHrAdmin ||
            actor.roles.includes("manager") ||
            actor.hasPermission("hrm.meetings.view") ||
            actor.hasPermission("hrm.meetings.manage") ||
            actor.hasPermission("hrm.events.view") ||
            actor.hasPermission("zoom.manage");
        if (!canView) {
            return res.status(403).json({
                error: "HR or Meeting visibility permission is required to inspect Zoom webhook logs.",
                code: "FORBIDDEN",
            });
        }
        const data = await zoom_webhook_service_js_1.ZoomWebhookService.listRecentWebhookEvents(tenantId, {
            event: typeof req.query.event === "string" ? req.query.event : undefined,
            meetingId: typeof req.query.meetingId === "string" ? req.query.meetingId : undefined,
            limit: req.query.limit ? Number(req.query.limit) : 50,
        });
        return res.json({ success: true, data });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load Zoom webhook event history." });
    }
});
exports.zoomWebhookAdminRouter.post("/test-challenge", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.calendarActor || (await (0, calendar_auth_js_1.resolveCalendarActor)(req));
        if (actor.isExplicitlyDenied("hrm.meetings.manage")) {
            return res.status(403).json({
                error: "Access denied by explicit permission override.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const allowed = actor.isAdminOrHrAdmin ||
            actor.hasPermission("hrm.meetings.manage") ||
            actor.hasPermission("zoom.manage");
        if (!allowed) {
            return res.status(403).json({
                error: "Administrator permission is required to verify Zoom webhook signing.",
                code: "FORBIDDEN",
            });
        }
        const plainToken = typeof req.body?.plainToken === "string" && req.body.plainToken.trim()
            ? req.body.plainToken.trim()
            : "masterhrms-zoom-validation-check";
        const creds = await booking_conferencing_service_js_1.BookingConferencingService.getZoomWebhookCredentials(tenantId);
        if (!creds.webhookSecret) {
            return res.status(422).json({
                error: "Zoom Webhook Secret Token is not configured for this workspace.",
                code: "WEBHOOK_SECRET_NOT_CONFIGURED",
            });
        }
        const ts = String(Math.floor(Date.now() / 1000));
        const sampleRaw = JSON.stringify({
            event: "endpoint.url_validation",
            payload: { plainToken },
        });
        const sig = (0, zoom_webhook_service_js_1.computeZoomSignature)(creds.webhookSecret, ts, sampleRaw);
        const sigCheck = (0, zoom_webhook_service_js_1.verifyZoomWebhookSignature)({
            secretToken: creds.webhookSecret,
            signatureHeader: sig,
            timestampHeader: ts,
            rawBody: sampleRaw,
        });
        return res.json({
            success: true,
            data: {
                plainToken,
                encryptedToken: (0, zoom_webhook_service_js_1.computeZoomValidationToken)(creds.webhookSecret, plainToken),
                signatureVerified: sigCheck.valid,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to run Zoom webhook challenge self-test." });
    }
});
