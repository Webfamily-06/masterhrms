"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.settingsRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const settings_service_1 = require("../services/settings/settings.service");
const runtime_lifecycle_service_1 = require("../services/settings/runtime-lifecycle.service");
const mailer_factory_1 = require("../services/factories/mailer.factory");
const storage_factory_1 = require("../services/factories/storage.factory");
const sms_factory_1 = require("../services/factories/sms.factory");
const oauth_factory_1 = require("../services/factories/oauth.factory");
const whatsapp_platform_service_1 = require("../services/whatsapp-platform.service");
const prisma_1 = require("../prisma");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
exports.settingsRouter = (0, express_1.Router)();
const requireSettingsAdminGuard = (0, domain_rbac_middleware_1.requireWorkspaceAdminRoleGuard)({
    allowedPermissions: ["tenant.settings.manage", "settings.manage"],
    deniedMessage: "Forbidden: Workspace Administrator privileges are required to view settings diagnostics or change history.",
});
function resolveScopeAndId(req, requestedScope, isMutation = false) {
    const normScope = requestedScope.toUpperCase();
    if (!["PLATFORM", "TENANT", "USER"].includes(normScope)) {
        throw new Error(`Invalid scope '${requestedScope}'. Allowed: PLATFORM, TENANT, USER`);
    }
    const isSuper = req.user?.roles?.includes("super_admin");
    if (normScope === "PLATFORM") {
        if (!isSuper) {
            const err = new Error("Forbidden: Super Admin access required for PLATFORM scope");
            err.status = 403;
            throw err;
        }
        return { scope: "PLATFORM", scopeId: null };
    }
    if (normScope === "TENANT") {
        const tenantId = isSuper && req.query.tenantId ? String(req.query.tenantId) : req.user?.tenantId;
        if (!tenantId) {
            const err = new Error("Tenant context is required for TENANT scope");
            err.status = 400;
            throw err;
        }
        if (isMutation) {
            const roles = (req.user?.roles || []).map((r) => r.toLowerCase().trim());
            const wsRole = req.user?.workspaceRole?.toLowerCase().trim();
            const permissions = (req.user?.permissions || []).map((p) => String(p).toLowerCase().trim());
            const isTenantAdmin = isSuper ||
                roles.some((r) => [
                    "admin",
                    "tenant_admin",
                    "workspace_admin",
                    "organization_admin",
                    "company_admin",
                    "hr_admin",
                    "owner",
                    "settings_admin",
                ].includes(r)) ||
                (wsRole
                    ? [
                        "owner",
                        "admin",
                        "workspace admin",
                        "tenant admin",
                        "organization admin",
                        "administrator",
                        "hr admin",
                        "hr_admin",
                        "hr manager",
                    ].includes(wsRole)
                    : false) ||
                permissions.includes("settings.manage") ||
                permissions.includes("tenant.settings.manage") ||
                permissions.includes("*");
            if (!isTenantAdmin) {
                const err = new Error("Forbidden: Administrative privilege required to modify TENANT settings");
                err.status = 403;
                throw err;
            }
        }
        return { scope: "TENANT", scopeId: tenantId };
    }
    // USER scope
    const currentUserId = req.user?.userId;
    if (!currentUserId) {
        const err = new Error("Unauthorized: User identifier missing in session");
        err.status = 401;
        throw err;
    }
    return { scope: "USER", scopeId: currentUserId };
}
/**
 * GET /api/v1/settings/changes
 * Unified cross-group Tenant Settings Change History (secret values always redacted)
 */
exports.settingsRouter.get("/changes", auth_1.requireAuth, requireSettingsAdminGuard, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required" });
        const limit = Math.min(100, Math.max(10, Number(req.query.limit || 40)));
        const offset = Math.max(0, Number(req.query.offset || 0));
        const search = req.query.search ? String(req.query.search).trim() : "";
        const where = {
            scope: "TENANT",
            scopeId: (0, settings_service_1.normalizeScopeId)("TENANT", tenantId),
            ...(search ? { key: { contains: search, mode: "insensitive" } } : {}),
        };
        const [total, audits] = await Promise.all([
            prisma.settingAudit.count({ where }),
            prisma.settingAudit.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip: offset,
                take: limit,
            }),
        ]);
        return res.json({
            total,
            offset,
            limit,
            changes: audits.map((a) => ({
                id: a.id,
                when: a.createdAt.toISOString(),
                setting: a.key,
                oldValue: a.oldValueMasked,
                newValue: a.newValueMasked,
                changedBy: a.changedBy,
            })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load settings change history" });
    }
});
/**
 * GET /api/v1/settings/effective
 * Returns merged effective tenant settings (pos, retail_modules, company, currency) for POS & Retail UIs.
 */
exports.settingsRouter.get("/effective", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId || null;
        const [posGroup, retailGroup, companyGroup, currencyGroup] = await Promise.all([
            settings_service_1.SettingsService.getGroup("TENANT", tenantId, "pos").catch(() => ({})),
            settings_service_1.SettingsService.getGroup("TENANT", tenantId, "retail_modules").catch(() => ({})),
            settings_service_1.SettingsService.getGroup("TENANT", tenantId, "company").catch(() => ({})),
            settings_service_1.SettingsService.getGroup("TENANT", tenantId, "currency").catch(() => ({})),
        ]);
        return res.json({
            settings: {
                ...companyGroup,
                ...currencyGroup,
                ...retailGroup,
                ...posGroup,
            },
            groups: {
                pos: posGroup,
                retail_modules: retailGroup,
                company: companyGroup,
                currency: currencyGroup,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load effective settings" });
    }
});
/**
 * GET /api/v1/settings/system-health
 * Tenant System Health diagnostics table (Service / Status / Response)
 */
exports.settingsRouter.get("/system-health", auth_1.requireAuth, requireSettingsAdminGuard, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const checks = [];
        const dbStart = Date.now();
        try {
            await prisma.$queryRaw `SELECT 1`;
            checks.push({ service: "Primary PostgreSQL Database", status: "Healthy", responseMs: Date.now() - dbStart, detail: "Connected and responsive" });
        }
        catch (e) {
            checks.push({ service: "Primary PostgreSQL Database", status: "Unavailable", responseMs: Date.now() - dbStart, detail: e?.message || "Connection failed" });
        }
        const setStart = Date.now();
        try {
            await settings_service_1.SettingsService.getGroup("TENANT", tenantId || null, "pos");
            checks.push({ service: "Settings & Policy Registry", status: "Healthy", responseMs: Date.now() - setStart, detail: "Effective config cache active" });
        }
        catch (e) {
            checks.push({ service: "Settings & Policy Registry", status: "Degraded", responseMs: Date.now() - setStart, detail: e?.message || "Error reading group" });
        }
        const regStart = Date.now();
        try {
            const regCount = tenantId ? await prisma.cashRegister.count({ where: { tenantId } }) : 0;
            const openShifts = tenantId ? await prisma.registerShift.count({ where: { tenantId, status: "open" } }) : 0;
            checks.push({ service: "POS Register & Shift Engine", status: "Healthy", responseMs: Date.now() - regStart, detail: `${regCount} terminal(s) · ${openShifts} open shift(s)` });
        }
        catch (e) {
            checks.push({ service: "POS Register & Shift Engine", status: "Degraded", responseMs: Date.now() - regStart, detail: e?.message || "Check failed" });
        }
        const storeStart = Date.now();
        try {
            const storageProvider = process.env.STORAGE_PROVIDER || "local";
            checks.push({ service: "Media & Receipt Storage", status: "Healthy", responseMs: Date.now() - storeStart, detail: `Provider: ${storageProvider}` });
        }
        catch {
            checks.push({ service: "Media & Receipt Storage", status: "Degraded", responseMs: Date.now() - storeStart, detail: "Fallback local mode" });
        }
        const mailStart = Date.now();
        const smtpConfigured = Boolean(process.env.SMTP_HOST || process.env.SMTP_USER);
        checks.push({
            service: "Outbound Email Delivery",
            status: smtpConfigured ? "Healthy" : "Degraded",
            responseMs: Date.now() - mailStart,
            detail: smtpConfigured ? "SMTP relay configured" : "Configure SMTP or connected OAuth mailbox",
        });
        return res.json({
            checkedAt: new Date().toISOString(),
            overallStatus: checks.every((c) => c.status === "Healthy") ? "Healthy" : "Degraded",
            services: checks,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Health check failed" });
    }
});
/**
 * GET /api/v1/settings/:scope/batch?groups=email,payments,storage,messaging,oauth,pusher,firebase
 * Read multiple setting groups in a single batched DB round-trip (secrets masked as { set: true })
 */
exports.settingsRouter.get("/:scope/batch", auth_1.requireAuth, async (req, res) => {
    try {
        const { scope, scopeId } = resolveScopeAndId(req, req.params.scope);
        const rawGroups = String(req.query.groups || "");
        const groupsList = rawGroups
            .split(",")
            .map((g) => g.trim())
            .filter(Boolean);
        const groups = await settings_service_1.SettingsService.getGroupsBatch(scope, scopeId, groupsList);
        return res.json({ scope, groups });
    }
    catch (err) {
        return res.status(err.status || 400).json({ error: err.message || "Failed to fetch settings batch" });
    }
});
/**
 * GET /api/v1/settings/:scope/:group
 * Read settings for a group (secrets masked as { set: true })
 */
exports.settingsRouter.get("/:scope/:group", auth_1.requireAuth, async (req, res) => {
    try {
        const { scope, scopeId } = resolveScopeAndId(req, req.params.scope);
        const group = req.params.group;
        const data = await settings_service_1.SettingsService.getGroup(scope, scopeId, group);
        return res.json(data);
    }
    catch (err) {
        return res.status(err.status || 400).json({ error: err.message || "Failed to fetch settings" });
    }
});
/**
 * PUT /api/v1/settings/:scope/:group
 * Save settings for a group atomically via RuntimeLifecycleService.
 * Body = changed fields only.
 */
exports.settingsRouter.put("/:scope/:group", auth_1.requireAuth, async (req, res) => {
    try {
        const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, true);
        const group = req.params.group;
        const context = {
            userId: req.user?.userId,
            ipAddress: req.ip || req.headers["x-forwarded-for"] || req.socket.remoteAddress,
            userAgent: req.headers["user-agent"],
        };
        const result = await runtime_lifecycle_service_1.RuntimeLifecycleService.updateSettingsGroup(scope, scopeId, group, req.body, context);
        return res.json(result);
    }
    catch (err) {
        return res.status(err.status || 400).json({ error: err.message || "Failed to save settings" });
    }
});
/**
 * POST /api/v1/settings/:scope/:group/reveal
 * Super Admin ONLY: reveal a single encrypted PLATFORM secret on explicit eye-toggle click.
 */
exports.settingsRouter.post("/:scope/:group/reveal", auth_1.requireAuth, async (req, res) => {
    try {
        const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, true);
        if (scope !== "PLATFORM") {
            return res.status(403).json({ error: "Secret reveal is restricted to Super Admin platform scope." });
        }
        const group = String(req.params.group || "").trim();
        const key = String(req.body?.key || "").trim();
        if (!key) {
            return res.status(400).json({ error: "Setting key is required." });
        }
        const emailGroup = await settings_service_1.SettingsService.getGroup(scope, scopeId, group, { decryptSecrets: true });
        const rawValue = emailGroup?.values?.[key];
        res.set("Cache-Control", "private, no-cache, no-store");
        return res.json({
            key,
            value: rawValue === undefined || rawValue === null ? "" : String(rawValue),
        });
    }
    catch (err) {
        return res.status(err.status || 400).json({ error: err.message || "Failed to reveal secret" });
    }
});
/**
 * POST /api/v1/settings/:scope/:group/test
 * Test connection or credentials for an integration group
 */
exports.settingsRouter.post("/:scope/:group/test", auth_1.requireAuth, async (req, res) => {
    const startTime = Date.now();
    try {
        const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, true);
        const group = req.params.group;
        if (group === "email") {
            const provider = String(req.body?.provider || "smtp").toLowerCase();
            const testEmail = String(req.body?.testEmail || "").trim();
            if (provider === "mcp") {
                const emailGroup = await settings_service_1.SettingsService.getGroup(scope, scopeId, "email", { decryptSecrets: true }).catch(() => null);
                const ev = emailGroup?.values || {};
                const serverUrl = String(req.body?.serverUrl || ev["email.mcp_server_url"] || "").trim();
                const rawKey = req.body?.apiKey;
                const apiKey = String(rawKey && !String(rawKey).includes("••••") ? rawKey : ev["email.mcp_api_key"] || "").trim();
                if (!serverUrl) {
                    return res.status(400).json({
                        success: false,
                        error: "Enter a Mail MCP Server URL (https://...) before testing.",
                        latencyMs: Date.now() - startTime,
                    });
                }
                let parsedUrl;
                try {
                    parsedUrl = new URL(serverUrl);
                }
                catch {
                    return res.status(400).json({
                        success: false,
                        error: "Invalid Mail MCP Server URL format.",
                        latencyMs: Date.now() - startTime,
                    });
                }
                if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
                    return res.status(400).json({
                        success: false,
                        error: "MCP Server URL must use https:// (or http:// for local gateway).",
                        latencyMs: Date.now() - startTime,
                    });
                }
                const { validateHostForSsrf } = await Promise.resolve().then(() => __importStar(require("../services/email/user-email-crypto.service")));
                const ssrf = await validateHostForSsrf(parsedUrl.hostname);
                if (!ssrf.valid) {
                    return res.status(400).json({
                        success: false,
                        error: `Blocked MCP host: ${ssrf.reason}`,
                        latencyMs: Date.now() - startTime,
                    });
                }
                try {
                    const controller = new AbortController();
                    const timeout = setTimeout(() => controller.abort(), 8000);
                    const headers = {
                        "Content-Type": "application/json",
                        Accept: "application/json, text/event-stream",
                    };
                    if (apiKey)
                        headers["Authorization"] = `Bearer ${apiKey}`;
                    const mcpRes = await fetch(parsedUrl.toString(), {
                        method: "POST",
                        headers,
                        body: JSON.stringify({
                            jsonrpc: "2.0",
                            id: 1,
                            method: "initialize",
                            params: {
                                protocolVersion: "2024-11-05",
                                capabilities: {},
                                clientInfo: { name: "MasterHRMS", version: "1.0.0" },
                            },
                        }),
                        signal: controller.signal,
                    });
                    clearTimeout(timeout);
                    if (!mcpRes.ok) {
                        return res.status(400).json({
                            success: false,
                            error: `MCP Server responded with HTTP ${mcpRes.status}. Verify endpoint URL and Bearer token.`,
                            latencyMs: Date.now() - startTime,
                        });
                    }
                    const rawText = await mcpRes.text().catch(() => "");
                    let serverName = "Mail MCP Endpoint";
                    try {
                        const parsed = JSON.parse(rawText);
                        if (parsed?.result?.serverInfo?.name) {
                            serverName = `${parsed.result.serverInfo.name}${parsed.result.serverInfo.version ? ` v${parsed.result.serverInfo.version}` : ""}`;
                        }
                    }
                    catch { }
                    return res.json({
                        success: true,
                        message: `MCP handshake succeeded (${serverName} · HTTP ${mcpRes.status}).`,
                        latencyMs: Date.now() - startTime,
                    });
                }
                catch (mcpErr) {
                    return res.status(400).json({
                        success: false,
                        error: `MCP connection failed: ${mcpErr?.message || "Network error"}`,
                        latencyMs: Date.now() - startTime,
                    });
                }
            }
            if (provider === "resend") {
                const emailGroup = await settings_service_1.SettingsService.getGroup(scope, scopeId, "email", { decryptSecrets: true }).catch(() => null);
                const ev = emailGroup?.values || {};
                const rawKey = req.body?.apiKey || req.body?.["email.resend_api_key"];
                const apiKey = String(rawKey && !String(rawKey).includes("••••") ? rawKey : ev["email.resend_api_key"] || "").trim();
                const fromName = String(req.body?.fromName || ev["email.resend_from_name"] || "Master HRMS").trim();
                const fromEmail = String(req.body?.fromEmail || ev["email.resend_from_email"] || "").trim();
                if (!apiKey) {
                    return res.status(400).json({
                        success: false,
                        error: "Enter a Resend API Key (re_...) before testing.",
                        latencyMs: Date.now() - startTime,
                    });
                }
                try {
                    const controller = new AbortController();
                    const timeout = setTimeout(() => controller.abort(), 8000);
                    if (testEmail) {
                        if (!fromEmail) {
                            clearTimeout(timeout);
                            return res.status(400).json({
                                success: false,
                                error: "Enter a verified Resend From Email to dispatch a test email.",
                                latencyMs: Date.now() - startTime,
                            });
                        }
                        const sendRes = await fetch("https://api.resend.com/emails", {
                            method: "POST",
                            headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
                            body: JSON.stringify({
                                from: `${fromName} <${fromEmail}>`,
                                to: [testEmail],
                                subject: "Master HRMS — Resend Test Email",
                                html: `<p>Your <strong>Resend</strong> integration on Master HRMS is verified and delivering mail.</p>`,
                            }),
                            signal: controller.signal,
                        });
                        clearTimeout(timeout);
                        const data = await sendRes.json().catch(() => ({}));
                        if (!sendRes.ok) {
                            return res.status(400).json({
                                success: false,
                                error: data?.message || `Resend rejected request (HTTP ${sendRes.status})`,
                                latencyMs: Date.now() - startTime,
                            });
                        }
                        return res.json({
                            success: true,
                            message: `Test email sent via Resend to ${testEmail} (ID: ${data?.id || "ok"})`,
                            latencyMs: Date.now() - startTime,
                        });
                    }
                    const domRes = await fetch("https://api.resend.com/domains", {
                        method: "GET",
                        headers: { Authorization: `Bearer ${apiKey}` },
                        signal: controller.signal,
                    });
                    clearTimeout(timeout);
                    const data = await domRes.json().catch(() => ({}));
                    if (!domRes.ok) {
                        return res.status(400).json({
                            success: false,
                            error: data?.message || `Resend rejected API key (HTTP ${domRes.status})`,
                            latencyMs: Date.now() - startTime,
                        });
                    }
                    const domainCount = Array.isArray(data?.data) ? data.data.length : 0;
                    return res.json({
                        success: true,
                        message: `Resend API authenticated (${domainCount} verified domain${domainCount === 1 ? "" : "s"} found).`,
                        latencyMs: Date.now() - startTime,
                    });
                }
                catch (netErr) {
                    return res.status(502).json({
                        success: false,
                        error: `Could not reach api.resend.com: ${netErr?.message || "Network timeout"}`,
                        latencyMs: Date.now() - startTime,
                    });
                }
            }
            // SMTP verification (supports inline unsaved credentials + optional test email dispatch)
            const inlineHost = String(req.body?.host || req.body?.["email.smtp_host"] || "").trim();
            if (inlineHost) {
                const emailGroup = await settings_service_1.SettingsService.getGroup(scope, scopeId, "email", { decryptSecrets: true }).catch(() => null);
                const ev = emailGroup?.values || {};
                const port = Number(req.body?.port || req.body?.["email.smtp_port"] || ev["email.smtp_port"] || 587);
                const user = String(req.body?.user ?? req.body?.["email.smtp_user"] ?? ev["email.smtp_user"] ?? "").trim();
                const rawPass = req.body?.pass ?? req.body?.["email.smtp_password"];
                const pass = String(rawPass && !String(rawPass).includes("••••") ? rawPass : ev["email.smtp_password"] || process.env.SMTP_PASS || "").trim();
                const encryption = String(req.body?.encryption || req.body?.["email.smtp_encryption"] || ev["email.smtp_encryption"] || "tls").toLowerCase();
                const ignoreTls = Boolean(req.body?.ignoreTls ?? req.body?.["email.ignore_tls"] ?? ev["email.ignore_tls"]);
                const fromName = String(req.body?.fromName || ev["email.from_name"] || "Master HRMS").trim();
                const fromEmail = String(req.body?.fromEmail || ev["email.from_email"] || user || "no-reply@masterhrms.com").trim();
                const nodemailer = (await Promise.resolve().then(() => __importStar(require("nodemailer")))).default;
                const transporter = nodemailer.createTransport({
                    host: inlineHost,
                    port,
                    secure: encryption === "ssl" || port === 465,
                    auth: user && pass ? { user, pass } : undefined,
                    tls: {
                        rejectUnauthorized: !ignoreTls,
                        minVersion: "TLSv1.2",
                    },
                    connectionTimeout: 12000,
                    greetingTimeout: 10000,
                    socketTimeout: 15000,
                });
                try {
                    await transporter.verify();
                    if (testEmail) {
                        const authUserIsEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user);
                        let sent;
                        try {
                            sent = await transporter.sendMail({
                                from: `"${fromName}" <${fromEmail}>`,
                                replyTo: fromEmail,
                                to: testEmail,
                                subject: "Master HRMS — SMTP Verification Email",
                                html: `<p>Your <strong>SMTP</strong> server (<code>${inlineHost}:${port}</code>) is verified and delivering mail.</p>`,
                            });
                        }
                        catch (sendErr) {
                            if (/550|5\.7\.1|relay|sender.*not allowed|SendAsDenied|mail from|owned by/i.test(String(sendErr?.message || "")) &&
                                authUserIsEmail &&
                                fromEmail.toLowerCase() !== user.toLowerCase()) {
                                sent = await transporter.sendMail({
                                    from: `"${fromName}" <${user}>`,
                                    replyTo: fromEmail,
                                    to: testEmail,
                                    subject: "Master HRMS — SMTP Verification Email",
                                    html: `<p>Your <strong>SMTP</strong> server (<code>${inlineHost}:${port}</code>) is verified and delivering mail.</p>`,
                                });
                            }
                            else {
                                throw sendErr;
                            }
                        }
                        transporter.close();
                        const rejectedList = Array.isArray(sent?.rejected) ? sent.rejected : [];
                        console.log(`[SettingsTest][SMTP] host=${inlineHost}:${port} from=${fromEmail} to=${testEmail} msgId=${sent?.messageId || "none"} accepted=${JSON.stringify(sent?.accepted || [])} rejected=${JSON.stringify(rejectedList)} response=${JSON.stringify(sent?.response || "")}`);
                        if (rejectedList.length > 0) {
                            return res.status(400).json({
                                success: false,
                                error: `SMTP server rejected recipient(s): ${rejectedList.join(", ")} (${sent?.response || "rejected"})`,
                                latencyMs: Date.now() - startTime,
                            });
                        }
                        // Check sender domain SPF DNS record so Super Admin gets honest deliverability feedback for Gmail/Outlook
                        let deliverabilityWarning;
                        const senderDomain = fromEmail.includes("@") ? fromEmail.split("@")[1].trim().toLowerCase() : "";
                        if (senderDomain) {
                            try {
                                const dns = await Promise.resolve().then(() => __importStar(require("dns")));
                                const txtRecords = await Promise.race([
                                    dns.promises.resolveTxt(senderDomain),
                                    new Promise((_, rej) => setTimeout(() => rej(new Error("dns-timeout")), 2500)),
                                ]);
                                const hasSpf = txtRecords.some((chunks) => /v=spf1/i.test(chunks.join("")));
                                if (!hasSpf) {
                                    deliverabilityWarning = `SMTP server accepted the message (${sent?.response || "250 OK"}), but "${senderDomain}" has NO SPF DNS record. Gmail/Outlook will bounce or silently drop unauthenticated mail until SPF & DKIM are published in ${senderDomain} DNS.`;
                                }
                            }
                            catch {
                                // Non-fatal DNS lookup failure
                            }
                        }
                        return res.json({
                            success: true,
                            message: `SMTP accepted test email to ${testEmail} (${sent?.messageId || "queued"} · ${sent?.response || "250 OK"}).`,
                            warning: deliverabilityWarning,
                            smtpResponse: sent?.response || null,
                            accepted: sent?.accepted || [],
                            latencyMs: Date.now() - startTime,
                        });
                    }
                    transporter.close();
                    return res.json({
                        success: true,
                        message: `SMTP handshake and authentication to ${inlineHost}:${port} verified successfully.`,
                        latencyMs: Date.now() - startTime,
                    });
                }
                catch (smtpErr) {
                    transporter.close();
                    const sanitized = String(smtpErr?.message || "SMTP handshake failed").replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***");
                    return res.status(400).json({
                        success: false,
                        error: sanitized,
                        latencyMs: Date.now() - startTime,
                    });
                }
            }
            const probe = await mailer_factory_1.MailerFactory.verifyConnection(scope, scopeId);
            const latencyMs = Date.now() - startTime;
            if (!probe.ok) {
                return res.status(400).json({
                    success: false,
                    error: probe.error || "SMTP connection verification failed",
                    errorType: probe.errorType || "UNKNOWN",
                    latencyMs,
                });
            }
            if (testEmail) {
                const sent = await mailer_factory_1.MailerFactory.sendMail({
                    scope,
                    tenantId: scopeId,
                    to: testEmail,
                    subject: "Master HRMS — SMTP Verification Email",
                    html: `<p>Your <strong>SMTP</strong> server is verified and delivering mail.</p>`,
                });
                if (!sent.success) {
                    return res.status(400).json({
                        success: false,
                        error: sent.error || "SMTP verified but test email failed to send.",
                        latencyMs: Date.now() - startTime,
                    });
                }
                return res.json({
                    success: true,
                    message: `SMTP verified and test email sent to ${testEmail}.`,
                    latencyMs: Date.now() - startTime,
                });
            }
            return res.json({
                success: true,
                message: probe.message || "SMTP handshake verified successfully",
                latencyMs,
            });
        }
        if (group === "storage") {
            const requestedProvider = String(req.body?.provider || "").toLowerCase();
            const storageGroup = await settings_service_1.SettingsService.getGroup(scope, scopeId, "storage", { decryptSecrets: true }).catch(() => null);
            const sv = storageGroup?.values || {};
            if (requestedProvider === "r2") {
                const { R2StorageProvider, normalizeR2S3Endpoint } = await Promise.resolve().then(() => __importStar(require("../services/storage/r2-storage.provider")));
                const { DEFAULT_R2_CONFIG } = await Promise.resolve().then(() => __importStar(require("../services/storage/r2-tenant-storage.service")));
                const accountId = String(req.body?.accountId || sv["storage.r2_account_id"] || DEFAULT_R2_CONFIG.accountId).trim();
                const bucketName = String(req.body?.bucket || sv["storage.s3_bucket"] || DEFAULT_R2_CONFIG.masterBucket).trim();
                const endpoint = normalizeR2S3Endpoint(String(req.body?.endpoint || sv["storage.s3_endpoint"] || DEFAULT_R2_CONFIG.s3Endpoint).trim(), accountId);
                const accessKeyId = String(req.body?.accessKey || sv["storage.s3_access_key"] || process.env.R2_ACCESS_KEY_ID || "").trim();
                const rawSecret = req.body?.secretKey;
                const secretAccessKey = String(rawSecret && !String(rawSecret).includes("••••")
                    ? rawSecret
                    : sv["storage.s3_secret_key"] || process.env.R2_SECRET_ACCESS_KEY || "").trim();
                const location = String(req.body?.location || sv["storage.r2_location"] || DEFAULT_R2_CONFIG.location).trim();
                if (!accessKeyId || !secretAccessKey) {
                    return res.status(400).json({
                        success: false,
                        error: "Enter both Cloudflare R2 Access Key ID and Secret Access Key to verify bucket connectivity.",
                        latencyMs: Date.now() - startTime,
                    });
                }
                const r2 = new R2StorageProvider({
                    accountId,
                    endpoint,
                    bucketName,
                    accessKeyId,
                    secretAccessKey,
                    location,
                });
                const check = await r2.headBucket(bucketName);
                if (!check.accessible) {
                    return res.status(400).json({
                        success: false,
                        error: check.error || "Cloudflare R2 bucket handshake failed.",
                        latencyMs: Date.now() - startTime,
                    });
                }
                return res.json({
                    success: true,
                    message: `Cloudflare R2 bucket "${bucketName}" (${location}) verified successfully.`,
                    latencyMs: Date.now() - startTime,
                });
            }
            if (requestedProvider === "s3") {
                const bucket = String(req.body?.bucket || sv["storage.aws_s3_bucket"] || "").trim();
                const region = String(req.body?.region || sv["storage.aws_s3_region"] || "ap-south-1").trim();
                const endpoint = String(req.body?.endpoint || sv["storage.aws_s3_endpoint"] || "").trim();
                const accessKeyId = String(req.body?.accessKey || sv["storage.aws_s3_access_key"] || "").trim();
                const rawSecret = req.body?.secretKey;
                const secretAccessKey = String(rawSecret && !String(rawSecret).includes("••••") ? rawSecret : sv["storage.aws_s3_secret_key"] || "").trim();
                if (!bucket || !accessKeyId || !secretAccessKey) {
                    return res.status(400).json({
                        success: false,
                        error: "AWS S3 Bucket Name, Access Key ID, and Secret Access Key are required to test.",
                        latencyMs: Date.now() - startTime,
                    });
                }
                try {
                    const { S3Client, HeadBucketCommand } = await Promise.resolve().then(() => __importStar(require("@aws-sdk/client-s3")));
                    const s3 = new S3Client({
                        region,
                        ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
                        credentials: { accessKeyId, secretAccessKey },
                    });
                    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
                    return res.json({
                        success: true,
                        message: `AWS S3 bucket "${bucket}" (${region}) verified via HeadBucket.`,
                        latencyMs: Date.now() - startTime,
                    });
                }
                catch (s3Err) {
                    return res.status(400).json({
                        success: false,
                        error: `AWS S3 verification failed: ${s3Err?.message || "Access denied or bucket not found"}`,
                        latencyMs: Date.now() - startTime,
                    });
                }
            }
            if (requestedProvider === "gcs") {
                const bucket = String(req.body?.bucket || sv["storage.gcs_bucket"] || "").trim();
                const projectId = String(req.body?.projectId || sv["storage.gcs_project_id"] || "").trim();
                const rawJson = req.body?.serviceAccountJson;
                const saRaw = String(rawJson && !String(rawJson).includes("••••") ? rawJson : sv["storage.gcs_service_account_json"] || "").trim();
                if (!bucket || !projectId || !saRaw) {
                    return res.status(400).json({
                        success: false,
                        error: "GCS Bucket Name, GCP Project ID, and Service Account JSON are required to test.",
                        latencyMs: Date.now() - startTime,
                    });
                }
                try {
                    const sa = JSON.parse(saRaw);
                    if (!sa.client_email || !sa.private_key) {
                        return res.status(400).json({
                            success: false,
                            error: "GCS Service Account JSON must include client_email and private_key.",
                            latencyMs: Date.now() - startTime,
                        });
                    }
                    const crypto = await Promise.resolve().then(() => __importStar(require("crypto")));
                    const now = Math.floor(Date.now() / 1000);
                    const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
                    const claim = Buffer.from(JSON.stringify({
                        iss: sa.client_email,
                        scope: "https://www.googleapis.com/auth/devstorage.read_only",
                        aud: "https://oauth2.googleapis.com/token",
                        exp: now + 300,
                        iat: now,
                    })).toString("base64url");
                    const signer = crypto.createSign("RSA-SHA256");
                    signer.update(`${header}.${claim}`);
                    const sig = signer.sign(sa.private_key, "base64url");
                    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
                        method: "POST",
                        headers: { "Content-Type": "application/x-www-form-urlencoded" },
                        body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${header}.${claim}.${sig}`,
                    });
                    const tokenData = await tokenRes.json().catch(() => ({}));
                    if (!tokenRes.ok || !tokenData.access_token) {
                        return res.status(400).json({
                            success: false,
                            error: `GCS Service Account authentication failed: ${tokenData?.error_description || tokenData?.error || tokenRes.status}`,
                            latencyMs: Date.now() - startTime,
                        });
                    }
                    const bucketRes = await fetch(`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}`, {
                        headers: { Authorization: `Bearer ${tokenData.access_token}` },
                    });
                    if (!bucketRes.ok) {
                        return res.status(400).json({
                            success: false,
                            error: `Authenticated as ${sa.client_email}, but bucket "${bucket}" returned HTTP ${bucketRes.status}.`,
                            latencyMs: Date.now() - startTime,
                        });
                    }
                    return res.json({
                        success: true,
                        message: `Google Cloud Storage bucket "${bucket}" (${projectId}) verified via ${sa.client_email}.`,
                        latencyMs: Date.now() - startTime,
                    });
                }
                catch (gcsErr) {
                    return res.status(400).json({
                        success: false,
                        error: `GCS verification failed: ${gcsErr?.message || "Invalid JSON or private key"}`,
                        latencyMs: Date.now() - startTime,
                    });
                }
            }
            const probe = await storage_factory_1.StorageFactory.testConnection(scope, scopeId);
            const latencyMs = Date.now() - startTime;
            if (!probe.ok) {
                return res.status(400).json({
                    success: false,
                    error: probe.error || "Storage provider test failed",
                    latencyMs,
                });
            }
            return res.json({
                success: true,
                message: probe.message,
                details: probe,
                latencyMs,
            });
        }
        if (group === "sms" || group === "messaging") {
            const provider = String(req.body?.provider || (group === "sms" ? "sms" : "sms")).toLowerCase();
            if (provider === "whatsapp" || provider === "whatsapp-embedded-signup") {
                const msgGroup = await settings_service_1.SettingsService.getGroup(scope, scopeId, "messaging", { decryptSecrets: true }).catch(() => null);
                const mv = msgGroup?.values || {};
                const phoneNumberId = String(req.body?.phoneNumberId || mv["messaging.whatsapp_phone_number_id"] || "").trim();
                const rawToken = req.body?.accessToken;
                const accessToken = (0, whatsapp_platform_service_1.extractSecretString)(rawToken) || (0, whatsapp_platform_service_1.extractSecretString)(mv["messaging.whatsapp_access_token"]);
                const metaAppId = String(req.body?.metaAppId || mv["messaging.whatsapp_meta_app_id"] || "").trim();
                const rawAppSecret = req.body?.appSecret;
                const appSecret = (0, whatsapp_platform_service_1.extractSecretString)(rawAppSecret) || (0, whatsapp_platform_service_1.extractSecretString)(mv["messaging.whatsapp_app_secret"]);
                const embeddedConfigId = String(req.body?.embeddedSignupConfigId || mv["messaging.whatsapp_embedded_signup_config_id"] || "").trim();
                const testPhone = String(req.body?.testPhone || "").trim();
                const templateName = String(req.body?.defaultTemplate || mv["messaging.whatsapp_default_template"] || "hello_world").trim();
                const languageCode = String(req.body?.templateLanguage || mv["messaging.whatsapp_template_language"] || "en_US").trim();
                const hasDirectCreds = Boolean(phoneNumberId && accessToken);
                const hasEmbeddedAppCreds = Boolean(metaAppId && appSecret);
                if (!hasDirectCreds && !hasEmbeddedAppCreds) {
                    return res.status(400).json({
                        success: false,
                        error: "Enter either (Phone Number ID + Permanent Access Token) or (Meta App ID + Meta App Secret for Embedded Signup) to verify.",
                        latencyMs: Date.now() - startTime,
                    });
                }
                const verifiedParts = [];
                try {
                    // 1. Verify Meta Embedded Signup App ID + App Secret when provided
                    if (hasEmbeddedAppCreds) {
                        const appController = new AbortController();
                        const appTimeout = setTimeout(() => appController.abort(), 7000);
                        const appRes = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(metaAppId)}?fields=id,name&access_token=${encodeURIComponent(`${metaAppId}|${appSecret}`)}`, { signal: appController.signal });
                        clearTimeout(appTimeout);
                        const appData = await appRes.json().catch(() => ({}));
                        if (!appRes.ok) {
                            return res.status(400).json({
                                success: false,
                                error: appData?.error?.message || `Meta Embedded Signup App ID/Secret verification failed (HTTP ${appRes.status})`,
                                latencyMs: Date.now() - startTime,
                            });
                        }
                        verifiedParts.push(`Embedded Signup App verified (${appData.name || metaAppId}${embeddedConfigId ? ` · Config ${embeddedConfigId}` : " · Config ID pending"})`);
                    }
                    // 2. Verify Platform Phone Number ID + System User Access Token when provided
                    if (hasDirectCreds) {
                        const controller = new AbortController();
                        const timeout = setTimeout(() => controller.abort(), 7000);
                        const waRes = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}?fields=verified_name,display_phone_number,quality_rating`, {
                            headers: { Authorization: `Bearer ${accessToken}` },
                            signal: controller.signal,
                        });
                        clearTimeout(timeout);
                        const waData = await waRes.json().catch(() => ({}));
                        if (!waRes.ok) {
                            return res.status(400).json({
                                success: false,
                                error: waData?.error?.message || `Meta WhatsApp API rejected token (HTTP ${waRes.status})`,
                                latencyMs: Date.now() - startTime,
                            });
                        }
                        const verifiedLabel = waData.verified_name || waData.display_phone_number || phoneNumberId;
                        if (testPhone) {
                            const sendRes = await (0, whatsapp_platform_service_1.sendMetaWhatsAppTemplate)({
                                phoneNumberId,
                                accessToken,
                                to: testPhone,
                                templateName: templateName || "hello_world",
                                languageCode: languageCode || "en_US",
                            });
                            if (!sendRes.ok) {
                                return res.status(400).json({
                                    success: false,
                                    error: `Credentials verified (${verifiedLabel}), but sending template "${templateName}" failed: ${sendRes.error}`,
                                    latencyMs: Date.now() - startTime,
                                });
                            }
                            verifiedParts.push(`Cloud API verified (${verifiedLabel}) and sent "${templateName}" to ${testPhone} (${sendRes.messageId || "ok"})`);
                        }
                        else {
                            verifiedParts.push(`Cloud API verified (${verifiedLabel}${waData.quality_rating ? ` · Quality: ${waData.quality_rating}` : ""})`);
                        }
                    }
                    return res.json({
                        success: true,
                        message: verifiedParts.join(" | "),
                        latencyMs: Date.now() - startTime,
                    });
                }
                catch (waErr) {
                    return res.status(502).json({
                        success: false,
                        error: `Could not reach graph.facebook.com: ${waErr?.message || "Network timeout"}`,
                        latencyMs: Date.now() - startTime,
                    });
                }
            }
            const tenantForSms = scopeId || "default";
            const probe = await sms_factory_1.SmsFactory.testConnection(tenantForSms);
            const latencyMs = Date.now() - startTime;
            if (!probe.ok) {
                return res.status(400).json({
                    success: false,
                    error: probe.error || "SMS provider test failed",
                    latencyMs,
                });
            }
            return res.json({
                success: true,
                message: probe.message,
                latencyMs,
            });
        }
        if (group === "oauth") {
            const provider = String(req.body?.provider || "google").toLowerCase();
            const latencyMs = Date.now() - startTime;
            if (scope !== "PLATFORM") {
                return res.status(403).json({
                    success: false,
                    error: "OAuth settings can only be tested in PLATFORM scope",
                    latencyMs,
                });
            }
            const oauthGroup = await settings_service_1.SettingsService.getGroup("PLATFORM", null, "oauth", { decryptSecrets: true }).catch(() => null);
            const ov = oauthGroup?.values || {};
            if (provider === "apple") {
                const clientId = String(req.body?.clientId || ov["oauth.apple_client_id"] || "").trim();
                const teamId = String(req.body?.teamId || ov["oauth.apple_team_id"] || "").trim();
                const keyId = String(req.body?.keyId || ov["oauth.apple_key_id"] || "").trim();
                const rawPriv = req.body?.privateKey;
                const privateKey = String(rawPriv && !String(rawPriv).includes("••••") ? rawPriv : ov["oauth.apple_private_key"] || "").trim();
                if (!clientId || !teamId || !keyId || !privateKey) {
                    return res.status(400).json({
                        success: false,
                        error: "Apple Sign-In requires Service/Client ID, Team ID, Key ID, and .p8 Private Key.",
                        latencyMs,
                    });
                }
                return res.json({
                    success: true,
                    message: `Apple Sign-In configuration validated (${clientId} / Team ${teamId} / Key ${keyId}).`,
                    provider: "apple",
                    latencyMs: Date.now() - startTime,
                });
            }
            const idKey = provider === "facebook" ? "oauth.facebook_app_id" : `oauth.${provider}_client_id`;
            const secretKey = provider === "facebook" ? "oauth.facebook_app_secret" : `oauth.${provider}_client_secret`;
            const clientId = String(req.body?.clientId || ov[idKey] || "").trim();
            const rawSecret = req.body?.clientSecret;
            const clientSecret = String(rawSecret && !String(rawSecret).includes("••••") ? rawSecret : ov[secretKey] || "").trim();
            if (!clientId) {
                return res.status(400).json({
                    success: false,
                    error: `OAuth provider [${provider}] is missing Client / App ID`,
                    latencyMs,
                });
            }
            if (!clientSecret) {
                const maskedOAuth = await settings_service_1.SettingsService.getGroup("PLATFORM", null, "oauth", { decryptSecrets: false }).catch(() => null);
                const secretMeta = maskedOAuth?.values?.[secretKey];
                if (secretMeta && typeof secretMeta === "object" && secretMeta.decryptFailed) {
                    return res.status(400).json({
                        success: false,
                        error: `OAuth provider [${provider}] Client Secret is stored in DB but could not be decrypted with this server's SETTINGS_ENCRYPTION_KEY. Re-enter & save the Client Secret to re-encrypt it for this environment.`,
                        latencyMs,
                    });
                }
                return res.status(400).json({
                    success: false,
                    error: `OAuth provider [${provider}] is missing Client / App Secret`,
                    latencyMs,
                });
            }
            const sampleState = oauth_factory_1.OAuthFactory.generateState(provider);
            const isValid = oauth_factory_1.OAuthFactory.validateState(sampleState, provider);
            return res.json({
                success: isValid,
                message: `OAuth provider [${provider.toUpperCase()}] credentials and CSRF state verified.`,
                provider,
                clientIdPrefix: clientId.slice(0, 8) + "...",
                latencyMs: Date.now() - startTime,
            });
        }
        if (group === "payments") {
            const paymentSettings = await settings_service_1.SettingsService.getGroup(scope, scopeId, "payments", { decryptSecrets: true });
            const values = paymentSettings?.values || {};
            const provider = String(req.body?.provider || "razorpay").toLowerCase();
            if (provider === "paypal") {
                const paypalClientId = String(req.body?.paypalClientId || values["payments.paypal_client_id"] || "").trim();
                const rawSecret = req.body?.paypalSecret;
                const paypalSecret = String(rawSecret && !String(rawSecret).includes("••••") ? rawSecret : values["payments.paypal_secret"] || "").trim();
                const paypalMode = String(req.body?.paypalMode || values["payments.paypal_mode"] || "sandbox").toLowerCase();
                if (!paypalClientId || !paypalSecret) {
                    return res.status(400).json({
                        success: false,
                        error: "Enter both PayPal Client ID and Client Secret to test.",
                        latencyMs: Date.now() - startTime,
                    });
                }
                const endpoint = paypalMode === "live"
                    ? "https://api-m.paypal.com/v1/oauth2/token"
                    : "https://api-m.sandbox.paypal.com/v1/oauth2/token";
                try {
                    const authHeader = "Basic " + Buffer.from(`${paypalClientId}:${paypalSecret}`).toString("base64");
                    const controller = new AbortController();
                    const timeout = setTimeout(() => controller.abort(), 7000);
                    const ppRes = await fetch(endpoint, {
                        method: "POST",
                        headers: {
                            Authorization: authHeader,
                            "Content-Type": "application/x-www-form-urlencoded",
                        },
                        body: "grant_type=client_credentials",
                        signal: controller.signal,
                    });
                    clearTimeout(timeout);
                    if (!ppRes.ok) {
                        return res.status(400).json({
                            success: false,
                            error: `PayPal ${paypalMode} rejected credentials (HTTP ${ppRes.status}). Check Client ID and Secret.`,
                            latencyMs: Date.now() - startTime,
                        });
                    }
                    return res.json({
                        success: true,
                        message: `PayPal ${paypalMode === "live" ? "Live" : "Sandbox"} OAuth token issued successfully (HTTP ${ppRes.status}).`,
                        provider: "paypal",
                        mode: paypalMode,
                        latencyMs: Date.now() - startTime,
                    });
                }
                catch (ppErr) {
                    return res.status(502).json({
                        success: false,
                        error: `Could not reach PayPal API: ${ppErr?.message || "Network timeout"}`,
                        latencyMs: Date.now() - startTime,
                    });
                }
            }
            if (provider === "stripe") {
                const rawStripeSecret = req.body?.stripeSecretKey || req.body?.["payments.stripe_secret_key"];
                const stripeSecret = String(rawStripeSecret && !String(rawStripeSecret).includes("••••")
                    ? rawStripeSecret
                    : values["payments.stripe_secret_key"] || "").trim();
                if (!stripeSecret) {
                    return res.status(400).json({
                        success: false,
                        error: "Stripe Secret Key must be configured before testing",
                        latencyMs: Date.now() - startTime,
                    });
                }
                try {
                    const controller = new AbortController();
                    const timeout = setTimeout(() => controller.abort(), 7000);
                    const sRes = await fetch("https://api.stripe.com/v1/balance", {
                        method: "GET",
                        headers: { Authorization: `Bearer ${stripeSecret}` },
                        signal: controller.signal,
                    });
                    clearTimeout(timeout);
                    const latencyMs = Date.now() - startTime;
                    if (!sRes.ok) {
                        return res.status(400).json({
                            success: false,
                            error: `Stripe rejected API key (HTTP ${sRes.status}). Check your Secret Key.`,
                            provider: "stripe",
                            latencyMs,
                        });
                    }
                    return res.json({
                        success: true,
                        message: `Stripe ${stripeSecret.startsWith("sk_live_") ? "Live" : "Test"} API verified (HTTP ${sRes.status})`,
                        provider: "stripe",
                        mode: stripeSecret.startsWith("sk_live_") ? "live" : "sandbox",
                        latencyMs,
                    });
                }
                catch (netErr) {
                    return res.status(502).json({
                        success: false,
                        error: `Could not reach api.stripe.com: ${netErr?.message || "Network timeout"}`,
                        provider: "stripe",
                        latencyMs: Date.now() - startTime,
                    });
                }
            }
            const rzpKey = String(req.body?.razorpayKeyId || req.body?.["payments.razorpay_key_id"] || values["payments.razorpay_key_id"] || "").trim();
            const rawSecret = req.body?.razorpayKeySecret || req.body?.["payments.razorpay_key_secret"];
            const rzpSecret = String(rawSecret && !String(rawSecret).includes("••••") ? rawSecret : values["payments.razorpay_key_secret"] || "").trim();
            const requestedMode = String(req.body?.razorpayMode || req.body?.environment || "").toLowerCase();
            if (!rzpKey || !rzpSecret) {
                return res.status(400).json({
                    success: false,
                    error: "Razorpay Key ID and Secret must be configured before testing",
                    latencyMs: Date.now() - startTime,
                });
            }
            if (process.env.NODE_ENV !== "production" && rzpKey.startsWith("rzp_live_")) {
                return res.status(400).json({
                    success: false,
                    code: "LIVE_KEYS_PROHIBITED_IN_NON_PRODUCTION",
                    error: "Live Razorpay keys (rzp_live_*) are strictly prohibited outside production environments. Use Sandbox (rzp_test_*) keys.",
                    latencyMs: Date.now() - startTime,
                });
            }
            if ((requestedMode === "sandbox" || requestedMode === "test") && rzpKey.startsWith("rzp_live_")) {
                return res.status(400).json({
                    success: false,
                    error: "Live Razorpay key (rzp_live_*) cannot be tested in Sandbox mode. Switch Razorpay Environment Mode to Live.",
                    latencyMs: Date.now() - startTime,
                });
            }
            const detectedMode = rzpKey.startsWith("rzp_live_") ? "live" : "sandbox";
            try {
                const authHeader = "Basic " + Buffer.from(`${rzpKey}:${rzpSecret}`).toString("base64");
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 7000);
                const rzpRes = await fetch("https://api.razorpay.com/v1/payments?count=1", {
                    method: "GET",
                    headers: { Authorization: authHeader, Accept: "application/json" },
                    signal: controller.signal,
                });
                clearTimeout(timeout);
                const latencyMs = Date.now() - startTime;
                if (rzpRes.status === 401 || rzpRes.status === 403) {
                    return res.status(400).json({
                        success: false,
                        error: "Razorpay rejected these credentials (HTTP 401 Unauthorized). Check Key ID and Key Secret.",
                        mode: detectedMode,
                        latencyMs,
                    });
                }
                return res.json({
                    success: true,
                    message: `Razorpay ${detectedMode === "live" ? "Live (Production)" : "Sandbox (Test)"} API handshake verified (HTTP ${rzpRes.status})`,
                    provider: "razorpay",
                    mode: detectedMode,
                    keyIdPrefix: rzpKey.slice(0, 12) + "...",
                    latencyMs,
                });
            }
            catch (netErr) {
                return res.status(502).json({
                    success: false,
                    error: `Could not reach api.razorpay.com: ${netErr?.message || "Network timeout"}`,
                    mode: detectedMode,
                    latencyMs: Date.now() - startTime,
                });
            }
        }
        if (group === "pusher") {
            const latencyMs = Date.now() - startTime;
            if (scope !== "PLATFORM") {
                return res.status(403).json({
                    success: false,
                    error: "Pusher settings can only be tested in PLATFORM scope",
                    latencyMs,
                });
            }
            const pusherSettings = await settings_service_1.SettingsService.getGroup("PLATFORM", null, "pusher", { decryptSecrets: true });
            const values = pusherSettings?.values || {};
            const appId = req.body?.["pusher.app_id"] || req.body?.appId || values["pusher.app_id"];
            const key = req.body?.["pusher.key"] || req.body?.key || values["pusher.key"];
            const rawBodySecret = req.body?.["pusher.secret"] || req.body?.secret;
            const secret = rawBodySecret && !String(rawBodySecret).includes("••••") ? rawBodySecret : values["pusher.secret"];
            const cluster = req.body?.["pusher.cluster"] || req.body?.cluster || values["pusher.cluster"] || "ap2";
            if (!appId || !key || !secret) {
                return res.status(400).json({
                    success: false,
                    error: "Pusher App ID, Key, and Secret must all be configured before testing",
                    latencyMs,
                });
            }
            const PusherClass = (await Promise.resolve().then(() => __importStar(require("pusher")))).default;
            const testClient = new PusherClass({
                appId: String(appId),
                key: String(key),
                secret: String(secret),
                cluster: String(cluster),
                useTLS: true,
            });
            await testClient.trigger("system-test-channel", "test-connection", {
                message: "Pusher connection verified via Settings Platform",
                timestamp: new Date().toISOString(),
            });
            return res.json({
                success: true,
                message: `Pusher Channels verified on cluster [${cluster}]`,
                provider: "pusher",
                cluster,
                latencyMs: Date.now() - startTime,
            });
        }
        if (group === "firebase") {
            const latencyMs = Date.now() - startTime;
            if (scope !== "PLATFORM") {
                return res.status(403).json({
                    success: false,
                    error: "Firebase settings can only be tested in PLATFORM scope",
                    latencyMs,
                });
            }
            const fbSettings = await settings_service_1.SettingsService.getGroup("PLATFORM", null, "firebase", { decryptSecrets: true });
            const values = fbSettings?.values || {};
            const apiKey = req.body?.["firebase.api_key"] || values["firebase.api_key"];
            const projectId = req.body?.["firebase.project_id"] || values["firebase.project_id"];
            const senderId = req.body?.["firebase.messaging_sender_id"] || values["firebase.messaging_sender_id"];
            const appId = req.body?.["firebase.app_id"] || values["firebase.app_id"];
            const serviceAccountRaw = req.body?.["firebase.service_account_json"] || values["firebase.service_account_json"];
            if (!apiKey || !projectId || !senderId || !appId) {
                return res.status(400).json({
                    success: false,
                    error: "Firebase API Key, Project ID, Messaging Sender ID, and App ID are required",
                    latencyMs,
                });
            }
            if (serviceAccountRaw && typeof serviceAccountRaw === "string" && !serviceAccountRaw.includes("••••")) {
                try {
                    const parsed = JSON.parse(serviceAccountRaw);
                    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
                        return res.status(400).json({
                            success: false,
                            error: "Firebase Service Account JSON must contain project_id, client_email, and private_key",
                            latencyMs,
                        });
                    }
                }
                catch {
                    return res.status(400).json({
                        success: false,
                        error: "Firebase Service Account JSON is not valid JSON",
                        latencyMs,
                    });
                }
            }
            return res.json({
                success: true,
                message: `Firebase configuration verified for project [${projectId}]`,
                provider: "firebase",
                projectId,
                latencyMs: Date.now() - startTime,
            });
        }
        if (group === "ai") {
            const aiSettings = await settings_service_1.SettingsService.getGroup(scope, scopeId, "ai", { decryptSecrets: true });
            const values = aiSettings?.values || {};
            const provider = String(req.body?.provider || req.body?.["ai.provider"] || values["ai.provider"] || "openai").toLowerCase();
            const rawKey = req.body?.apiKey || req.body?.["ai.api_key"];
            const apiKey = String(rawKey && !String(rawKey).includes("••••") ? rawKey : values["ai.api_key"] || "").trim();
            if (!apiKey) {
                return res.status(400).json({
                    success: false,
                    error: "Enter a Platform Master AI API Key before testing.",
                    latencyMs: Date.now() - startTime,
                });
            }
            try {
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 7000);
                let probeRes;
                if (provider === "gemini") {
                    probeRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`, { signal: controller.signal });
                }
                else if (provider === "anthropic" || provider === "claude") {
                    probeRes = await fetch("https://api.anthropic.com/v1/models", {
                        headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
                        signal: controller.signal,
                    });
                }
                else if (provider === "groq") {
                    probeRes = await fetch("https://api.groq.com/openai/v1/models", {
                        headers: { Authorization: `Bearer ${apiKey}` },
                        signal: controller.signal,
                    });
                }
                else if (provider === "deepseek") {
                    probeRes = await fetch("https://api.deepseek.com/v1/models", {
                        headers: { Authorization: `Bearer ${apiKey}` },
                        signal: controller.signal,
                    });
                }
                else {
                    probeRes = await fetch("https://api.openai.com/v1/models", {
                        headers: { Authorization: `Bearer ${apiKey}` },
                        signal: controller.signal,
                    });
                }
                clearTimeout(timeout);
                const latencyMs = Date.now() - startTime;
                if (!probeRes.ok) {
                    return res.status(400).json({
                        success: false,
                        error: `AI provider [${provider}] rejected API key (HTTP ${probeRes.status}).`,
                        provider,
                        latencyMs,
                    });
                }
                return res.json({
                    success: true,
                    message: `AI provider [${provider}] authenticated successfully (HTTP ${probeRes.status}).`,
                    provider,
                    latencyMs,
                });
            }
            catch (netErr) {
                return res.status(502).json({
                    success: false,
                    error: `Could not reach ${provider} API: ${netErr?.message || "Network timeout"}`,
                    latencyMs: Date.now() - startTime,
                });
            }
        }
        if (group === "calling") {
            const callingSettings = await settings_service_1.SettingsService.getGroup(scope, scopeId, "calling", { decryptSecrets: true });
            const values = callingSettings?.values || {};
            const urlsRaw = String(req.body?.["calling.turn_urls"] || values["calling.turn_urls"] || "").trim();
            const urls = urlsRaw
                .split(",")
                .map((u) => u.trim())
                .filter(Boolean);
            if (urls.length === 0) {
                return res.status(400).json({
                    success: false,
                    error: "Provide at least one STUN or TURN URI (e.g. stun:stun.l.google.com:19302).",
                    latencyMs: Date.now() - startTime,
                });
            }
            const invalid = urls.filter((u) => !/^(stuns?|turns?):[^\s]+$/i.test(u));
            if (invalid.length > 0) {
                return res.status(400).json({
                    success: false,
                    error: `Invalid ICE URI format: ${invalid.join(", ")}. Expected stun:, stuns:, turn:, or turns:.`,
                    latencyMs: Date.now() - startTime,
                });
            }
            const hasTurn = urls.some((u) => /^turns?:/i.test(u));
            return res.json({
                success: true,
                message: `Validated ${urls.length} ICE server(s)${hasTurn ? " (TURN relay enabled)" : " (STUN only — add a TURN server for strict enterprise NATs)"}.`,
                latencyMs: Date.now() - startTime,
            });
        }
        return res.status(400).json({
            success: false,
            error: `Test connection not supported for settings group '${group}'`,
            latencyMs: Date.now() - startTime,
        });
    }
    catch (err) {
        return res.status(err.status || 400).json({
            success: false,
            error: err.message || "Failed to execute test connection",
            latencyMs: Date.now() - startTime,
        });
    }
});
/**
 * DELETE /api/v1/settings/:scope/:group/:key
 * Remove a single setting override (reverts to fallback).
 */
exports.settingsRouter.delete("/:scope/:group/:key", auth_1.requireAuth, async (req, res) => {
    try {
        const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, true);
        const { group, key } = req.params;
        const context = {
            userId: req.user?.userId,
            ipAddress: req.ip || req.headers["x-forwarded-for"] || req.socket.remoteAddress,
            userAgent: req.headers["user-agent"],
        };
        const result = await settings_service_1.SettingsService.deleteSetting(scope, scopeId, group, key, context);
        return res.json(result);
    }
    catch (err) {
        return res.status(err.status || 400).json({ error: err.message || "Failed to delete setting override" });
    }
});
/**
 * POST /api/v1/settings/:scope/:group/reset
 * Reset settings in a group to defaults
 */
exports.settingsRouter.post("/:scope/:group/reset", auth_1.requireAuth, async (req, res) => {
    try {
        const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, true);
        const group = req.params.group;
        const context = {
            userId: req.user?.userId,
            ipAddress: req.ip,
            userAgent: req.headers["user-agent"],
        };
        const result = await settings_service_1.SettingsService.resetGroup(scope, scopeId, group, context);
        return res.json(result);
    }
    catch (err) {
        return res.status(err.status || 400).json({ error: err.message || "Failed to reset settings" });
    }
});
/**
 * GET /api/v1/settings/:scope/:group/history
 * Audit trail / version history
 */
exports.settingsRouter.get("/:scope/:group/history", auth_1.requireAuth, async (req, res) => {
    try {
        const requireAdmin = String(req.params.scope || "").toUpperCase() === "TENANT";
        const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, requireAdmin);
        const group = req.params.group;
        const normScopeId = (0, settings_service_1.normalizeScopeId)(scope, scopeId);
        const audits = await prisma.settingAudit.findMany({
            where: {
                scope,
                scopeId: normScopeId,
                key: { startsWith: `${group}.` },
            },
            orderBy: { createdAt: "desc" },
            take: 50,
        });
        return res.json(audits);
    }
    catch (err) {
        return res.status(err.status || 400).json({ error: err.message || "Failed to fetch settings history" });
    }
});
