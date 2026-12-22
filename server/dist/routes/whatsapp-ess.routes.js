"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.publicWhatsappWebhookRouter = exports.meWhatsappBotRouter = exports.hrWhatsappBotRouter = void 0;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_1 = require("../context/tenant-context");
const prisma_1 = require("../prisma");
const whatsapp_ess_engine_service_1 = require("../services/whatsapp-ess-engine.service");
const whatsapp_platform_service_1 = require("../services/whatsapp-platform.service");
const whatsapp_embedded_signup_service_1 = require("../services/whatsapp-embedded-signup.service");
const workspace_host_1 = require("../lib/workspace-host");
const HR_WA_ROLES = [
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "admin",
    "company_admin",
    "hr_admin",
    "hr_manager",
    "hr",
];
const VALID_WA_PROVIDERS = ["sandbox_whatsapp_v1", "meta_cloud_api", "gupshup", "interakt", "twilio"];
function requireWaAdmin(req, res, next) {
    const roles = req.user?.roles || [];
    if (roles.some((r) => HR_WA_ROLES.includes(r)))
        return next();
    return res.status(403).json({ error: "Forbidden: HR or Tenant Admin role required." });
}
async function resolveCurrentEmployee(db, tenantId, req) {
    const userId = req.user?.userId || req.user?.id;
    const email = req.user?.email;
    return db.employee.findFirst({
        where: {
            tenantId,
            OR: [...(userId ? [{ userId }] : []), ...(email ? [{ email }] : [])],
        },
        select: {
            id: true,
            userId: true,
            email: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            phone: true,
            managerId: true,
            departmentId: true,
            branchId: true,
            position: true,
        },
    });
}
// =========================================================================
// HR WHATSAPP BOT CONSOLE & SIMULATOR (/api/hr/whatsapp-bot)
// =========================================================================
exports.hrWhatsappBotRouter = (0, express_1.Router)();
exports.hrWhatsappBotRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("whatsapp-ess-bot"), requireWaAdmin);
exports.hrWhatsappBotRouter.get("/overview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const [config, logs, employees] = await Promise.all([
            db.whatsAppBotConfig.findUnique({ where: { tenantId } }),
            db.whatsAppBotMessageLog.findMany({
                where: { tenantId },
                include: {
                    employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 80,
            }),
            db.employee.findMany({
                where: { tenantId, status: { not: "terminated" } },
                select: { id: true, employeeCode: true, firstName: true, lastName: true, phone: true, position: true },
                orderBy: { firstName: "asc" },
                take: 150,
            }),
        ]);
        const intentCounts = {};
        for (const l of logs) {
            intentCounts[l.parsedIntent] = (intentCounts[l.parsedIntent] || 0) + 1;
        }
        return res.json({
            config: config || {
                provider: "sandbox_whatsapp_v1",
                verifyToken: "masterhrms-wa-verify",
                isActive: true,
                displayPhone: "+91 90000 00000 (Sandbox)",
                enabledIntentsJson: {
                    leave: true,
                    attendance: true,
                    payslip: true,
                    form130: true,
                    helpdesk: true,
                    managerApprovals: true,
                },
                welcomeMessage: whatsapp_ess_engine_service_1.WHATSAPP_MENU_TEXT,
            },
            stats: {
                totalConversations: logs.length,
                processedCount: logs.filter((l) => l.executionStatus === "processed").length,
                leaveActions: logs.filter((l) => ["apply_leave", "manager_approve", "manager_reject"].includes(l.parsedIntent)).length,
                ticketsCreated: logs.filter((l) => ["create_ticket", "raise_ticket"].includes(l.parsedIntent)).length,
            },
            intentCounts,
            logs,
            employees,
            webhookUrlPath: "/api/public/whatsapp-ess/webhook",
            webhookUrl: `${(0, whatsapp_embedded_signup_service_1.getCanonicalPublicOrigin)()}/api/public/whatsapp-ess/webhook`,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load WhatsApp Bot console." });
    }
});
exports.hrWhatsappBotRouter.put("/config", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { provider = "sandbox_whatsapp_v1", phoneNumberId, businessAccountId, verifyToken, displayPhone, isActive = true, enabledIntentsJson, welcomeMessage, } = req.body;
        if (!VALID_WA_PROVIDERS.includes(String(provider))) {
            return res.status(400).json({ error: "Invalid WhatsApp gateway provider." });
        }
        const cleanVerifyToken = String(verifyToken ?? "").trim();
        if (cleanVerifyToken.length < 6 || cleanVerifyToken.length > 120) {
            return res.status(400).json({ error: "Webhook verify token must be between 6 and 120 characters." });
        }
        const cleanPhoneNumberId = String(phoneNumberId ?? "").trim() || null;
        if (provider !== "sandbox_whatsapp_v1" && !cleanPhoneNumberId) {
            return res.status(400).json({ error: "Phone Number ID is required for live WhatsApp Cloud API providers." });
        }
        const cleanDisplayPhone = String(displayPhone ?? "").trim().slice(0, 40) || null;
        const cleanBusinessId = String(businessAccountId ?? "").trim().slice(0, 120) || null;
        const saved = await db.whatsAppBotConfig.upsert({
            where: { tenantId },
            create: {
                tenantId,
                provider,
                phoneNumberId: cleanPhoneNumberId,
                businessAccountId: cleanBusinessId,
                verifyToken: cleanVerifyToken,
                displayPhone: cleanDisplayPhone,
                isActive: Boolean(isActive),
                enabledIntentsJson: enabledIntentsJson || null,
                welcomeMessage: welcomeMessage ? String(welcomeMessage).trim() : whatsapp_ess_engine_service_1.WHATSAPP_MENU_TEXT,
            },
            update: {
                provider,
                phoneNumberId: cleanPhoneNumberId,
                businessAccountId: cleanBusinessId,
                verifyToken: cleanVerifyToken,
                displayPhone: cleanDisplayPhone,
                isActive: Boolean(isActive),
                enabledIntentsJson: enabledIntentsJson ?? undefined,
                welcomeMessage: welcomeMessage !== undefined ? String(welcomeMessage).trim() || whatsapp_ess_engine_service_1.WHATSAPP_MENU_TEXT : undefined,
            },
        });
        return res.json(saved);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save WhatsApp Bot configuration." });
    }
});
exports.hrWhatsappBotRouter.post("/simulate", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { employeeId, message } = req.body;
        if (!employeeId || !message?.trim()) {
            return res.status(400).json({ error: "Employee and command message are required." });
        }
        const employee = await db.employee.findFirst({
            where: { id: employeeId, tenantId },
            select: {
                id: true,
                userId: true,
                email: true,
                employeeCode: true,
                firstName: true,
                lastName: true,
                phone: true,
                managerId: true,
                departmentId: true,
                branchId: true,
                position: true,
            },
        });
        if (!employee)
            return res.status(404).json({ error: "Employee not found." });
        const result = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
            db,
            tenantId,
            employee,
            rawMessage: String(message).trim(),
            fromPhone: employee.phone || "+91-SANDBOX",
            channel: "sandbox",
        });
        return res.status(201).json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to simulate WhatsApp message." });
    }
});
// =========================================================================
// EMPLOYEE SELF-SERVICE WHATSAPP SANDBOX CHAT (/api/me/whatsapp-bot)
// =========================================================================
exports.meWhatsappBotRouter = (0, express_1.Router)();
exports.meWhatsappBotRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("whatsapp-ess-bot"));
exports.meWhatsappBotRouter.get("/my-chat", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.json({ employee: null, logs: [], menuText: whatsapp_ess_engine_service_1.WHATSAPP_MENU_TEXT });
        const logs = await db.whatsAppBotMessageLog.findMany({
            where: { tenantId, employeeId: emp.id },
            orderBy: { createdAt: "desc" },
            take: 40,
        });
        return res.json({ employee: emp, logs: logs.reverse(), menuText: whatsapp_ess_engine_service_1.WHATSAPP_MENU_TEXT });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch WhatsApp assistant chat." });
    }
});
exports.meWhatsappBotRouter.post("/send", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found for your account." });
        const { message } = req.body;
        if (!message?.trim())
            return res.status(400).json({ error: "Message is required." });
        const result = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
            db,
            tenantId,
            employee: emp,
            rawMessage: String(message).trim(),
            fromPhone: emp.phone || "+91-SELF-SANDBOX",
            channel: "sandbox",
            actorRoles: req.user?.roles,
            actorPermissions: req.user?.permissions,
        });
        return res.status(201).json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to process WhatsApp message." });
    }
});
// =========================================================================
// PUBLIC META CLOUD API / BSP WEBHOOK (/api/public/whatsapp-ess/webhook)
// =========================================================================
exports.publicWhatsappWebhookRouter = (0, express_1.Router)();
exports.publicWhatsappWebhookRouter.get("/embedded-signup-callback", (req, res) => {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const error = typeof req.query.error === "string" ? req.query.error : "";
    const errorDescription = typeof req.query.error_description === "string"
        ? req.query.error_description
        : typeof req.query.error_message === "string"
            ? req.query.error_message
            : "";
    const payload = JSON.stringify({
        type: "MASTERHRMS_WA_EMBEDDED_OAUTH",
        code,
        state,
        error,
        errorDescription,
    }).replace(/</g, "\\u003c");
    res.setHeader("Cross-Origin-Opener-Policy", "unsafe-none");
    res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    const heading = error
        ? "Meta WhatsApp Signup Cancelled or Failed"
        : code
            ? "Meta WhatsApp Authorization Received"
            : "WhatsApp Embedded Signup Callback";
    const subtext = error
        ? errorDescription || error
        : code
            ? "Sending authorization back to MasterHRMS and closing this window..."
            : "Waiting for authorization parameters. You can close this window.";
    const canonicalOrigin = (0, whatsapp_embedded_signup_service_1.getCanonicalPublicOrigin)().replace(/\/+$/, "");
    const baseDomain = (0, workspace_host_1.getBaseDomain)();
    const targetOrigins = [canonicalOrigin];
    if (process.env.NODE_ENV !== "production") {
        targetOrigins.push("http://localhost:3000", "http://127.0.0.1:3000");
    }
    const reqOriginHeader = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
    if (reqOriginHeader) {
        try {
            const parsedOrigin = new URL(reqOriginHeader);
            if ((parsedOrigin.protocol === "https:" || (process.env.NODE_ENV !== "production" && parsedOrigin.protocol === "http:")) &&
                (parsedOrigin.hostname === baseDomain || parsedOrigin.hostname.endsWith(`.${baseDomain}`))) {
                targetOrigins.unshift(parsedOrigin.origin);
            }
        }
        catch { }
    }
    return res.status(200).send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>WhatsApp Embedded Signup — MasterHRMS</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 28px 32px; max-width: 440px; width: 100%; box-shadow: 0 10px 25px rgba(15,23,42,.06); text-align: center; }
    .dot { width: 44px; height: 44px; border-radius: 999px; background: ${error ? "#fee2e2" : "#dcfce7"}; color: ${error ? "#dc2626" : "#16a34a"}; display: inline-flex; align-items: center; justify-content: center; font-weight: 700; font-size: 20px; margin-bottom: 12px; }
    h1 { font-size: 16px; margin: 0 0 8px; }
    p { font-size: 13px; color: #475569; margin: 0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <div class="dot">${error ? "!" : "OK"}</div>
    <h1>${heading.replace(/</g, "&lt;")}</h1>
    <p>${subtext.replace(/</g, "&lt;")}</p>
  </div>
  <script>
    (function () {
      var data = ${payload};
      var allowedOrigins = ${JSON.stringify(Array.from(new Set(targetOrigins))).replace(/</g, "\\u003c")};
      try {
        if (window.opener && !window.opener.closed) {
          for (var i = 0; i < allowedOrigins.length; i++) {
            try { window.opener.postMessage(data, allowedOrigins[i]); } catch (e) {}
          }
        }
      } catch (e) {}
      setTimeout(function () {
        try { window.close(); } catch (e) {}
      }, 650);
    })();
  </script>
</body>
</html>`);
});
function timingSafeTokenMatch(provided, expected) {
    if (!provided || !expected)
        return false;
    const a = Buffer.from(provided, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length)
        return false;
    return crypto_1.default.timingSafeEqual(a, b);
}
exports.publicWhatsappWebhookRouter.get("/webhook", async (req, res) => {
    try {
        const mode = String(req.query["hub.mode"] || "").trim();
        const token = String(req.query["hub.verify_token"] || "").trim();
        const challenge = req.query["hub.challenge"];
        if (mode !== "subscribe" || !challenge || !token) {
            return res.status(400).json({ error: "Missing Meta webhook subscription verification parameters." });
        }
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const [match, platformWa] = await Promise.all([
            db.whatsAppBotConfig.findFirst({ where: { verifyToken: token, isActive: true } }),
            (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)(),
        ]);
        const envToken = String(process.env.WHATSAPP_VERIFY_TOKEN || "").trim();
        const platformToken = String(platformWa.verifyToken || "").trim();
        const accepted = Boolean(match) ||
            timingSafeTokenMatch(token, platformToken) ||
            timingSafeTokenMatch(token, envToken);
        if (!accepted) {
            return res.status(403).type("text/plain").send("Forbidden: Invalid verify_token");
        }
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        return res.status(200).send(String(challenge));
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.publicWhatsappWebhookRouter.post("/webhook", async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const metaValue = req.body?.entry?.[0]?.changes?.[0]?.value;
        const metaMsg = metaValue?.messages?.[0];
        const phoneNumberId = metaValue?.metadata?.phone_number_id;
        const config = phoneNumberId
            ? await db.whatsAppBotConfig.findFirst({ where: { phoneNumberId, isActive: true } })
            : null;
        // Fail-closed Meta X-Hub-Signature-256 cryptographic verification
        const [tenantWa, platformWa] = await Promise.all([
            config?.tenantId ? (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)({ tenantId: config.tenantId }).catch(() => null) : Promise.resolve(null),
            (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)().catch(() => null),
        ]);
        const appSecret = String(tenantWa?.appSecret || "").trim() ||
            String(platformWa?.appSecret || "").trim() ||
            String(process.env.WHATSAPP_APP_SECRET || "").trim();
        if (!appSecret) {
            return res.status(503).json({
                error: "WhatsApp webhook app secret is not configured.",
                code: "WEBHOOK_SECRET_NOT_CONFIGURED",
            });
        }
        const sigHeader = String(req.headers["x-hub-signature-256"] || "").trim();
        const rawBody = Buffer.isBuffer(req.rawBody)
            ? req.rawBody
            : typeof req.rawBody === "string"
                ? Buffer.from(req.rawBody, "utf8")
                : Buffer.from(JSON.stringify(req.body || {}), "utf8");
        if (!(0, whatsapp_platform_service_1.verifyMetaWebhookSignature)(rawBody, sigHeader, appSecret)) {
            return res.status(401).json({
                error: "Invalid Meta webhook cryptographic signature.",
                code: "INVALID_WEBHOOK_SIGNATURE",
            });
        }
        const fromPhone = String(metaMsg?.from || req.body?.from || "").trim();
        const text = String(metaMsg?.text?.body || req.body?.text || "").trim();
        if (!fromPhone || !text) {
            return res.status(200).json({ status: "ignored" });
        }
        if (!config?.tenantId) {
            return res.status(200).json({ status: "ignored_unmapped_workspace" });
        }
        const normalized10 = (0, whatsapp_ess_engine_service_1.normalizeIndianPhoneDigits)(fromPhone);
        const candidateEmployees = await db.employee.findMany({
            where: {
                tenantId: config.tenantId,
                status: { not: "terminated" },
                phone: { not: null },
            },
            select: {
                id: true,
                tenantId: true,
                userId: true,
                email: true,
                employeeCode: true,
                firstName: true,
                lastName: true,
                phone: true,
                managerId: true,
                departmentId: true,
                branchId: true,
                position: true,
            },
            take: 500,
        });
        const employee = candidateEmployees.find((e) => normalized10.length === 10 && (0, whatsapp_ess_engine_service_1.normalizeIndianPhoneDigits)(e.phone) === normalized10);
        const dispatchMetaReply = async (tenantIdForCreds, replyBody) => {
            if (!metaMsg || !replyBody)
                return { attempted: false, ok: false };
            const gateway = await (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)({ tenantId: tenantIdForCreds });
            const activePhoneId = String(phoneNumberId || gateway.phoneNumberId || "").trim();
            if (!activePhoneId || !gateway.accessToken) {
                return { attempted: false, ok: false, reason: "missing_meta_credentials" };
            }
            const sendRes = await (0, whatsapp_platform_service_1.sendMetaWhatsAppText)({
                phoneNumberId: activePhoneId,
                accessToken: gateway.accessToken,
                to: fromPhone,
                body: replyBody,
            });
            return { attempted: true, ...sendRes };
        };
        if (!employee) {
            const unmatchedReply = "Your WhatsApp number is not linked to an active employee profile in MasterHRMS.";
            await dispatchMetaReply(config?.tenantId, unmatchedReply);
            return res.status(200).json({ status: "ok" });
        }
        const result = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
            db,
            tenantId: employee.tenantId,
            employee,
            rawMessage: text,
            fromPhone,
            channel: "meta_webhook",
        });
        await dispatchMetaReply(employee.tenantId, result.replyText);
        // Never return private employee HR data (replyText, employeeCode, balances, etc.) in webhook HTTP response
        return res.status(200).json({ status: "ok" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "WhatsApp webhook execution failed." });
    }
});
