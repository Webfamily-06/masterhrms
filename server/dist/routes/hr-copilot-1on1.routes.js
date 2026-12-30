"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrMeritSyncRouter = exports.me1on1Router = exports.hr1on1Router = exports.copilotAgentRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
const tenant_1 = require("../lib/tenant");
const prisma_1 = require("../prisma");
const hr_copilot_agent_service_1 = require("../services/hr-copilot-agent.service");
const pagination_1 = require("../lib/pagination");
// ============================================================================
// SHARED HELPERS
// ============================================================================
function sendServiceError(res, err, fallbackMessage) {
    if (err instanceof hr_copilot_agent_service_1.CopilotServiceError) {
        return res.status(err.status).json({
            error: err.message,
            code: err.code,
            ...(err.details ? { details: err.details } : {}),
        });
    }
    const status = Number(err?.status || err?.statusCode || 500);
    const message = status < 500 && err?.message ? err.message : fallbackMessage;
    return res.status(status).json({
        error: message,
        ...(err?.code ? { code: err.code } : {}),
    });
}
async function buildCopilotActor(req, tenantId) {
    const userId = String(req.user?.userId || req.user?.id || "");
    const email = String(req.user?.email || "");
    const roles = Array.isArray(req.user?.roles) ? req.user.roles.map(String) : [];
    const singleRole = req.user?.role ? String(req.user.role) : "";
    if (singleRole && !roles.includes(singleRole))
        roles.push(singleRole);
    const permissions = Array.isArray(req.user?.permissions) ? req.user.permissions.map(String) : [];
    const isHrOrAdmin = (0, hr_rbac_middleware_1.isHrOrAdminUser)(req, ["hrm.approvals.manage", "hrm.attendance.manage", "hrm.payroll.manage", "hrm.performance.manage"], []);
    const isManagerRole = roles.some((r) => ["manager", "department_head", "team_lead"].includes(r.toLowerCase()));
    const employee = await hr_copilot_agent_service_1.HrCopilotAgentService.resolveActorEmployee(tenantId, userId, email);
    return {
        tenantId,
        userId,
        email,
        roles,
        permissions,
        isHrOrAdmin,
        isManagerRole,
        employee,
    };
}
async function buildOneOnOneViewer(req, tenantId, allowHrAdminScope) {
    const userId = String(req.user?.userId || req.user?.id || "");
    const email = String(req.user?.email || "");
    const employee = await hr_copilot_agent_service_1.HrCopilotAgentService.resolveActorEmployee(tenantId, userId, email);
    const isHrAdmin = allowHrAdminScope
        ? (0, hr_rbac_middleware_1.isHrOrAdminUser)(req, ["hrm.performance.manage", "performance.manage"], [])
        : false;
    const displayName = employee
        ? `${employee.firstName} ${employee.lastName}`.trim()
        : req.user?.profile?.fullName || email || "User";
    return {
        tenantId,
        userId,
        email,
        employeeId: employee?.id || null,
        displayName,
        isHrAdmin,
    };
}
// ============================================================================
// 1. OMNICHANNEL NATURAL-LANGUAGE HR SUPER AGENT (/api/v1/figma-suite/copilot/*)
// ============================================================================
exports.copilotAgentRouter = (0, express_1.Router)();
const requireCopilotAdmin = (0, hr_rbac_middleware_1.requireHrOrAdmin)({
    allowedPermissions: ["hrm.settings.manage", "hrm.approvals.manage", "settings.manage"],
    deniedMessage: "Access denied: HR Administrator privileges are required to configure Copilot channels.",
});
/**
 * Channel Webhook Auth Gate:
 * Accepts EITHER authenticated Bearer JWT (`requireAuth`) OR a verified tenant channel secret
 * (`x-copilot-channel-secret` / `x-webhook-secret`) + tenantId. NEVER allows unauthenticated access!
 */
function requireCopilotChannelOrUserAuth(req, res, next) {
    if (req.user?.tenantId && (req.user?.userId || req.user?.id)) {
        return next();
    }
    const authHeader = String(req.headers.authorization || "");
    if (authHeader.toLowerCase().startsWith("bearer ")) {
        return (0, auth_1.requireAuth)(req, res, next);
    }
    const secretHeader = String(req.headers["x-copilot-channel-secret"] ||
        req.headers["x-webhook-secret"] ||
        req.headers["x-channel-secret"] ||
        "").trim();
    if (!secretHeader) {
        return res.status(401).json({
            error: "Authentication required: provide a valid Bearer token or x-copilot-channel-secret.",
            code: "CHANNEL_AUTH_REQUIRED",
        });
    }
    return next();
}
/**
 * POST /channel-webhook — Unified Slack Slash/Events, Microsoft Teams Bot Activity & WhatsApp adapter
 */
exports.copilotAgentRouter.post("/channel-webhook", requireCopilotChannelOrUserAuth, async (req, res) => {
    try {
        const normalized = (0, hr_copilot_agent_service_1.normalizeChannelWebhookPayload)(req.body || {});
        if (!normalized.message) {
            return res.status(400).json({
                error: "Webhook payload did not contain a natural-language message.",
                code: "EMPTY_CHANNEL_MESSAGE",
            });
        }
        let actor;
        if (req.user?.tenantId) {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            // If caller ALSO sent a channel secret header alongside JWT, verify it to catch bad secrets in testing
            const suppliedSecret = String(req.headers["x-copilot-channel-secret"] || req.headers["x-webhook-secret"] || "").trim();
            if (suppliedSecret) {
                const valid = await hr_copilot_agent_service_1.HrCopilotAgentService.verifyChannelSecret(tenantId, normalized.channel, suppliedSecret);
                if (!valid) {
                    return res.status(401).json({
                        error: "Invalid Copilot channel webhook secret.",
                        code: "INVALID_CHANNEL_SECRET",
                    });
                }
            }
            actor = await buildCopilotActor(req, tenantId);
        }
        else {
            // Channel-secret authenticated webhook path
            const tenantId = String(req.headers["x-tenant-id"] || req.body?.tenantId || "").trim();
            if (!tenantId || tenantId === "default") {
                return res.status(401).json({
                    error: "Valid x-tenant-id header or tenantId field is required for channel webhook auth.",
                    code: "TENANT_REQUIRED",
                });
            }
            const suppliedSecret = String(req.headers["x-copilot-channel-secret"] ||
                req.headers["x-webhook-secret"] ||
                req.headers["x-channel-secret"] ||
                "").trim();
            const valid = await hr_copilot_agent_service_1.HrCopilotAgentService.verifyChannelSecret(tenantId, normalized.channel, suppliedSecret);
            if (!valid) {
                return res.status(401).json({
                    error: "Invalid Copilot channel webhook secret.",
                    code: "INVALID_CHANNEL_SECRET",
                });
            }
            const matchedEmployee = await hr_copilot_agent_service_1.HrCopilotAgentService.resolveEmployeeByPhoneOrEmail(tenantId, normalized.externalUserEmail, normalized.externalUserPhone);
            if (!matchedEmployee) {
                return res.status(401).json({
                    error: "Unable to map channel sender identity to an active workspace employee.",
                    code: "CHANNEL_USER_UNMAPPED",
                });
            }
            actor = {
                tenantId,
                userId: matchedEmployee.userId || matchedEmployee.id,
                email: matchedEmployee.email,
                roles: ["employee"],
                permissions: [],
                isHrOrAdmin: false,
                isManagerRole: false,
                employee: matchedEmployee,
            };
        }
        const result = await hr_copilot_agent_service_1.HrCopilotAgentService.executeCommand({
            actor,
            message: normalized.message,
            mode: normalized.mode,
            channel: normalized.channel,
            referenceDate: normalized.referenceDate || undefined,
            overrides: normalized.overrides,
        });
        return res.json(result);
    }
    catch (err) {
        return sendServiceError(res, err, "Failed to process channel webhook command.");
    }
});
// All interactive Copilot endpoints strictly require JWT authentication
exports.copilotAgentRouter.use(auth_1.requireAuth);
/**
 * POST /command (and aliases /query, /execute) — Natural-language intent execution
 * Safe by default: write intents default to `mode: "preview"` unless `mode: "execute"` is explicitly requested.
 */
async function handleInteractiveCommand(req, res, defaultMode) {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const body = req.body || {};
        const message = String(body.message || body.prompt || body.text || "").trim();
        const rawChannel = String(body.channel || "web").toLowerCase().trim();
        const validChannels = ["web", "mobile", "whatsapp", "slack", "teams"];
        const channel = validChannels.includes(rawChannel)
            ? rawChannel
            : "web";
        const mode = body.mode === "execute" ? "execute" : body.mode === "preview" ? "preview" : defaultMode;
        const actor = await buildCopilotActor(req, tenantId);
        const result = await hr_copilot_agent_service_1.HrCopilotAgentService.executeCommand({
            actor,
            message,
            mode,
            channel,
            referenceDate: body.referenceDate,
            overrides: body.overrides,
        });
        return res.json(result);
    }
    catch (err) {
        return sendServiceError(res, err, "Failed to execute HR Super Agent command.");
    }
}
exports.copilotAgentRouter.post("/command", (req, res) => handleInteractiveCommand(req, res, "preview"));
exports.copilotAgentRouter.post("/query", (req, res) => handleInteractiveCommand(req, res, "preview"));
exports.copilotAgentRouter.post("/execute", (req, res) => handleInteractiveCommand(req, res, "execute"));
/**
 * GET /actions — List 7-day reversible Copilot action receipts (scoped by HR vs owner)
 */
exports.copilotAgentRouter.get("/actions", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const actor = await buildCopilotActor(req, tenantId);
        const receipts = await hr_copilot_agent_service_1.HrCopilotAgentService.listReceipts(tenantId, actor, {
            channel: req.query.channel ? String(req.query.channel) : undefined,
            status: req.query.status ? String(req.query.status) : undefined,
            intent: req.query.intent ? String(req.query.intent) : undefined,
        });
        return res.json({ actions: receipts, count: receipts.length });
    }
    catch (err) {
        return sendServiceError(res, err, "Failed to load Copilot action ledger.");
    }
});
/**
 * POST /actions/:actionId/undo — 7-day reversible rollback endpoint
 */
exports.copilotAgentRouter.post("/actions/:actionId/undo", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const actor = await buildCopilotActor(req, tenantId);
        const result = await hr_copilot_agent_service_1.HrCopilotAgentService.undoAction({
            tenantId,
            actionId: req.params.actionId,
            actor,
            reason: req.body?.reason,
        });
        return res.json(result);
    }
    catch (err) {
        return sendServiceError(res, err, "Failed to undo Copilot action.");
    }
});
/**
 * GET & PUT /channels/config — HR Admin configuration for Slack/Teams/WhatsApp webhook secrets
 */
exports.copilotAgentRouter.get("/channels/config", requireCopilotAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const cfg = await hr_copilot_agent_service_1.HrCopilotAgentService.getChannelSecretsConfig(tenantId);
        const mask = (v) => (v && v.length >= 6 ? `${v.slice(0, 3)}••••${v.slice(-2)}` : null);
        return res.json({
            enabledChannels: cfg.enabledChannels || { web: true, mobile: true, whatsapp: true, slack: true, teams: true },
            configured: {
                slack: Boolean(cfg.slackSecret),
                teams: Boolean(cfg.teamsSecret),
                whatsapp: Boolean(cfg.whatsappSecret),
                default: Boolean(cfg.defaultSecret),
            },
            maskedSecrets: {
                slack: mask(cfg.slackSecret),
                teams: mask(cfg.teamsSecret),
                whatsapp: mask(cfg.whatsappSecret),
                default: mask(cfg.defaultSecret),
            },
            webhookUrl: "/api/v1/figma-suite/copilot/channel-webhook",
            updatedAt: cfg.updatedAt || null,
        });
    }
    catch (err) {
        return sendServiceError(res, err, "Failed to load channel configuration.");
    }
});
exports.copilotAgentRouter.put("/channels/config", requireCopilotAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const cfg = await hr_copilot_agent_service_1.HrCopilotAgentService.saveChannelSecretsConfig(tenantId, req.body || {}, req.user?.userId);
        return res.json({
            ok: true,
            enabledChannels: cfg.enabledChannels,
            configured: {
                slack: Boolean(cfg.slackSecret),
                teams: Boolean(cfg.teamsSecret),
                whatsapp: Boolean(cfg.whatsappSecret),
                default: Boolean(cfg.defaultSecret),
            },
            updatedAt: cfg.updatedAt,
        });
    }
    catch (err) {
        return sendServiceError(res, err, "Failed to save channel configuration.");
    }
});
// ============================================================================
// 2. STRUCTURED MANAGER-REPORTEE 1:1 COACHING NOTES ROUTER FACTORY
// ============================================================================
function createOneOnOneRouter(options) {
    const router = (0, express_1.Router)();
    router.use(auth_1.requireAuth);
    if (options.allowHrAdminScope) {
        router.use((0, hr_rbac_middleware_1.requireHrOrAdmin)({
            allowedPermissions: ["hrm.performance.manage", "performance.manage"],
            allowedRoles: ["manager"],
            deniedMessage: "Access denied: HR Administrator or Manager privileges are required.",
        }));
    }
    // Collection root: GET /api/{hr,me}/performance/one-on-ones
    router.get("/", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const filters = {
                seriesId: req.query.seriesId ? String(req.query.seriesId) : undefined,
                employeeId: req.query.employeeId ? String(req.query.employeeId) : undefined,
                managerId: req.query.managerId ? String(req.query.managerId) : undefined,
                status: req.query.status ? String(req.query.status) : undefined,
            };
            const [series, sessions] = await Promise.all([
                hr_copilot_agent_service_1.OneOnOneCoachingService.listSeries(viewer, {
                    employeeId: filters.employeeId,
                    managerId: filters.managerId,
                    status: filters.status,
                }),
                hr_copilot_agent_service_1.OneOnOneCoachingService.listSessions(viewer, filters),
            ]);
            return res.json({ series, sessions, count: sessions.length });
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to load 1:1 coaching overview.");
        }
    });
    router.get("/participants", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            if (viewer.isHrAdmin) {
                const employees = await prisma_1.rawPrisma.employee.findMany({
                    where: { tenantId, status: "active" },
                    select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true, managerId: true },
                    orderBy: { firstName: "asc" },
                    take: 250,
                });
                return res.json({
                    selfEmployeeId: viewer.employeeId,
                    isHrAdmin: true,
                    directReports: employees.filter((e) => viewer.employeeId && e.managerId === viewer.employeeId),
                    employees: employees.map((e) => ({
                        id: e.id,
                        name: `${e.firstName} ${e.lastName}`.trim(),
                        employeeCode: e.employeeCode,
                        position: e.position,
                        managerId: e.managerId,
                    })),
                });
            }
            if (!viewer.employeeId) {
                return res.json({ selfEmployeeId: null, isHrAdmin: false, manager: null, directReports: [], employees: [] });
            }
            const [selfEmp, directReports] = await Promise.all([
                prisma_1.rawPrisma.employee.findFirst({
                    where: { tenantId, id: viewer.employeeId },
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        position: true,
                        managerId: true,
                    },
                }),
                prisma_1.rawPrisma.employee.findMany({
                    where: { tenantId, managerId: viewer.employeeId, status: "active" },
                    select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true },
                    orderBy: { firstName: "asc" },
                    take: (0, pagination_1.resolveSafeTake)(req),
                    skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
                }),
            ]);
            const myManager = selfEmp?.managerId
                ? await prisma_1.rawPrisma.employee.findFirst({
                    where: { tenantId, id: selfEmp.managerId },
                    select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true },
                })
                : null;
            return res.json({
                selfEmployeeId: viewer.employeeId,
                isHrAdmin: false,
                manager: myManager
                    ? {
                        id: myManager.id,
                        name: `${myManager.firstName} ${myManager.lastName}`.trim(),
                        employeeCode: myManager.employeeCode,
                        position: myManager.position,
                    }
                    : null,
                directReports: directReports.map((e) => ({
                    id: e.id,
                    name: `${e.firstName} ${e.lastName}`.trim(),
                    employeeCode: e.employeeCode,
                    position: e.position,
                })),
            });
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to load 1:1 participants.");
        }
    });
    // Series CRUD
    router.get("/series", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const series = await hr_copilot_agent_service_1.OneOnOneCoachingService.listSeries(viewer, {
                employeeId: req.query.employeeId ? String(req.query.employeeId) : undefined,
                managerId: req.query.managerId ? String(req.query.managerId) : undefined,
                status: req.query.status ? String(req.query.status) : undefined,
            });
            return res.json({ series, count: series.length });
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to load 1:1 series.");
        }
    });
    router.post("/series", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const created = await hr_copilot_agent_service_1.OneOnOneCoachingService.createSeries(viewer, req.body || {});
            return res.status(201).json({ series: created });
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to create 1:1 series.");
        }
    });
    router.put("/series/:seriesId", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const updated = await hr_copilot_agent_service_1.OneOnOneCoachingService.updateSeries(viewer, req.params.seriesId, req.body || {});
            return res.json({ series: updated });
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to update 1:1 series.");
        }
    });
    router.delete("/series/:seriesId", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const result = await hr_copilot_agent_service_1.OneOnOneCoachingService.deleteSeries(viewer, req.params.seriesId);
            return res.json(result);
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to delete 1:1 series.");
        }
    });
    // Sessions CRUD
    router.get("/sessions", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const sessions = await hr_copilot_agent_service_1.OneOnOneCoachingService.listSessions(viewer, {
                seriesId: req.query.seriesId ? String(req.query.seriesId) : undefined,
                employeeId: req.query.employeeId ? String(req.query.employeeId) : undefined,
                managerId: req.query.managerId ? String(req.query.managerId) : undefined,
                status: req.query.status ? String(req.query.status) : undefined,
            });
            return res.json({ sessions, count: sessions.length });
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to load 1:1 sessions.");
        }
    });
    router.get("/sessions/:sessionId", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const session = await hr_copilot_agent_service_1.OneOnOneCoachingService.getSession(viewer, req.params.sessionId);
            return res.json({ session });
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to load 1:1 session.");
        }
    });
    router.post("/sessions", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const session = await hr_copilot_agent_service_1.OneOnOneCoachingService.createSession(viewer, req.body || {});
            return res.status(201).json({ session });
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to schedule 1:1 session.");
        }
    });
    const handleUpdateSession = async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const session = await hr_copilot_agent_service_1.OneOnOneCoachingService.updateSession(viewer, req.params.sessionId, req.body || {});
            return res.json({ session });
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to update 1:1 session.");
        }
    };
    router.put("/sessions/:sessionId", handleUpdateSession);
    router.patch("/sessions/:sessionId", handleUpdateSession);
    router.delete("/sessions/:sessionId", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const result = await hr_copilot_agent_service_1.OneOnOneCoachingService.deleteSession(viewer, req.params.sessionId);
            return res.json(result);
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to delete 1:1 session.");
        }
    });
    // Shared Agenda Talking Points
    router.post("/sessions/:sessionId/agenda", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const result = await hr_copilot_agent_service_1.OneOnOneCoachingService.addAgendaItem(viewer, req.params.sessionId, req.body?.text);
            return res.status(201).json(result);
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to add agenda talking point.");
        }
    });
    router.patch("/sessions/:sessionId/agenda/:itemId", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const result = await hr_copilot_agent_service_1.OneOnOneCoachingService.updateAgendaItem(viewer, req.params.sessionId, req.params.itemId, req.body || {});
            return res.json(result);
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to update agenda item.");
        }
    });
    router.delete("/sessions/:sessionId/agenda/:itemId", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const result = await hr_copilot_agent_service_1.OneOnOneCoachingService.deleteAgendaItem(viewer, req.params.sessionId, req.params.itemId);
            return res.json(result);
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to remove agenda item.");
        }
    });
    // Action Items (with owner, dueDate, completion toggle, auto-carry-forward on next session)
    router.post("/sessions/:sessionId/actions", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const result = await hr_copilot_agent_service_1.OneOnOneCoachingService.addActionItem(viewer, req.params.sessionId, req.body || {});
            return res.status(201).json(result);
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to add action item.");
        }
    });
    router.patch("/sessions/:sessionId/actions/:actionId", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const result = await hr_copilot_agent_service_1.OneOnOneCoachingService.updateActionItem(viewer, req.params.sessionId, req.params.actionId, req.body || {});
            return res.json(result);
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to update action item.");
        }
    });
    router.delete("/sessions/:sessionId/actions/:actionId", async (req, res) => {
        try {
            const tenantId = (0, tenant_1.resolveTenantId)(req, res);
            if (!tenantId)
                return;
            const viewer = await buildOneOnOneViewer(req, tenantId, options.allowHrAdminScope);
            const result = await hr_copilot_agent_service_1.OneOnOneCoachingService.deleteActionItem(viewer, req.params.sessionId, req.params.actionId);
            return res.json(result);
        }
        catch (err) {
            return sendServiceError(res, err, "Failed to remove action item.");
        }
    });
    return router;
}
exports.hr1on1Router = createOneOnOneRouter({ allowHrAdminScope: true });
exports.me1on1Router = createOneOnOneRouter({ allowHrAdminScope: false });
// ============================================================================
// 3. APPRAISAL -> PAYROLL MERIT SYNC (/api/hr/performance/merit-sync/*)
// ============================================================================
exports.hrMeritSyncRouter = (0, express_1.Router)();
// Strictly HR / Admin / Payroll Manager guarded — plain employees & non-HR managers receive 403!
exports.hrMeritSyncRouter.use(auth_1.requireAuth, (0, hr_rbac_middleware_1.requireHrOrAdmin)({
    allowedPermissions: ["hrm.payroll.manage", "hrm.performance.manage"],
    allowedRoles: ["payroll_admin", "payroll_manager", "finance_manager"],
    deniedMessage: "Access denied: HR Administrator or Payroll Manager privileges are required for Appraisal Merit Sync.",
}));
exports.hrMeritSyncRouter.get("/matrix", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const matrix = await hr_copilot_agent_service_1.AppraisalMeritSyncService.getMatrix(tenantId);
        return res.json({ matrix });
    }
    catch (err) {
        return sendServiceError(res, err, "Failed to load merit matrix configuration.");
    }
});
exports.hrMeritSyncRouter.put("/matrix", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const actorId = String(req.user?.userId || req.user?.id || "hr_admin");
        const matrix = await hr_copilot_agent_service_1.AppraisalMeritSyncService.updateMatrix(tenantId, req.body || {}, actorId, req.user?.email);
        return res.json({ ok: true, matrix });
    }
    catch (err) {
        return sendServiceError(res, err, "Failed to update merit matrix configuration.");
    }
});
exports.hrMeritSyncRouter.get("/proposals", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const result = await hr_copilot_agent_service_1.AppraisalMeritSyncService.getProposals(tenantId, {
            cycleId: req.query.cycleId ? String(req.query.cycleId) : undefined,
            departmentId: req.query.departmentId ? String(req.query.departmentId) : undefined,
        });
        return res.json(result);
    }
    catch (err) {
        return sendServiceError(res, err, "Failed to compute appraisal merit sync proposals.");
    }
});
exports.hrMeritSyncRouter.post("/apply", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const actorId = String(req.user?.userId || req.user?.id || "hr_admin");
        const result = await hr_copilot_agent_service_1.AppraisalMeritSyncService.applyMeritSync(tenantId, req.body || {}, actorId, req.user?.email);
        return res.status(201).json(result);
    }
    catch (err) {
        return sendServiceError(res, err, "Failed to apply merit sync revisions.");
    }
});
