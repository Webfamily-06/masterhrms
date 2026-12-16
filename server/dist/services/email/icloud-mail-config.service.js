"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSanitizedIcloudMailConfig = getSanitizedIcloudMailConfig;
exports.getPublicIcloudMailAvailability = getPublicIcloudMailAvailability;
exports.saveIcloudMailConfig = saveIcloudMailConfig;
exports.testIcloudMailConnection = testIcloudMailConnection;
exports.setIcloudMailPublishStatus = setIcloudMailPublishStatus;
const net_1 = __importDefault(require("net"));
const tls_1 = __importDefault(require("tls"));
const prisma_1 = require("../../prisma");
const user_email_crypto_service_1 = require("./user-email-crypto.service");
const user_mail_client_service_1 = require("./user-mail-client.service");
const canonical_133_addons_seed_1 = require("../../seeds/canonical-133-addons.seed");
const SETTING_GROUP = "icloud_mail";
const SETTING_SCOPE = "PLATFORM";
const SETTING_SCOPE_ID = "PLATFORM";
const DEFAULTS = {
    incomingProtocol: "IMAP",
    incomingHost: "imap.mail.me.com",
    incomingPort: 993,
    incomingSecurity: "SSL/TLS",
    smtpHost: "smtp.mail.me.com",
    smtpPort: 587,
    smtpSecurity: "STARTTLS",
};
const KEYS = {
    enabled: "icloud_mail.enabled",
    incomingProtocol: "icloud_mail.incoming_protocol",
    incomingHost: "icloud_mail.incoming_host",
    incomingPort: "icloud_mail.incoming_port",
    incomingSecurity: "icloud_mail.incoming_security",
    smtpHost: "icloud_mail.smtp_host",
    smtpPort: "icloud_mail.smtp_port",
    smtpSecurity: "icloud_mail.smtp_security",
    testEmail: "icloud_mail.test_email",
    testAppPassword: "icloud_mail.test_app_password",
    lastTestedAt: "icloud_mail.last_tested_at",
    lastTestStatus: "icloud_mail.last_test_status",
    lastTestMessage: "icloud_mail.last_test_message",
};
function parseBoolean(val, fallback = false) {
    if (typeof val === "boolean")
        return val;
    if (typeof val === "string") {
        const lower = val.trim().toLowerCase();
        if (lower === "true")
            return true;
        if (lower === "false")
            return false;
    }
    return fallback;
}
function parsePort(val, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 1 || num > 65535)
        return fallback;
    return Math.trunc(num);
}
function parseSecurity(val, fallback) {
    const s = String(val || "").trim().toUpperCase();
    if (s === "SSL/TLS" || s === "SSL" || s === "TLS")
        return "SSL/TLS";
    if (s === "STARTTLS")
        return "STARTTLS";
    if (s === "NONE")
        return "NONE";
    return fallback;
}
function parseProtocol(val, fallback) {
    const s = String(val || "").trim().toUpperCase();
    return s === "POP3" ? "POP3" : s === "IMAP" ? "IMAP" : fallback;
}
function isMaskedValue(raw) {
    const s = String(raw || "").trim();
    return !s || /^[•*]+$/.test(s);
}
async function upsertSetting(key, value, options = {}) {
    const valueJson = options.isSecret && typeof value === "string" && value
        ? (0, user_email_crypto_service_1.encryptEmailSecret)(value)
        : value ?? null;
    await prisma_1.rawPrisma.setting.upsert({
        where: {
            scope_scopeId_key: {
                scope: SETTING_SCOPE,
                scopeId: SETTING_SCOPE_ID,
                key,
            },
        },
        update: {
            valueJson,
            group: SETTING_GROUP,
            valueType: options.valueType || (options.isSecret ? "secret" : "string"),
            isSecret: Boolean(options.isSecret),
            updatedBy: options.updatedBy || "system",
        },
        create: {
            scope: SETTING_SCOPE,
            scopeId: SETTING_SCOPE_ID,
            group: SETTING_GROUP,
            key,
            valueJson,
            valueType: options.valueType || (options.isSecret ? "secret" : "string"),
            isSecret: Boolean(options.isSecret),
            updatedBy: options.updatedBy || "system",
        },
    });
}
async function loadRawIcloudSettings() {
    const rows = await prisma_1.rawPrisma.setting.findMany({
        where: {
            scope: SETTING_SCOPE,
            scopeId: SETTING_SCOPE_ID,
            group: SETTING_GROUP,
        },
        select: {
            key: true,
            valueJson: true,
            isSecret: true,
        },
    });
    const map = {};
    for (const row of rows) {
        map[row.key] = { value: row.valueJson, isSecret: row.isSecret };
    }
    return map;
}
async function getIcloudAddonStatus() {
    try {
        const addon = await prisma_1.rawPrisma.addon.findUnique({
            where: { slug: "icloud-mail" },
            select: { status: true },
        });
        return String(addon?.status || "coming_soon").toLowerCase();
    }
    catch {
        return "coming_soon";
    }
}
/**
 * Verifies strict TLS / STARTTLS server reachability & protocol banner without needing user credentials.
 */
async function probeServerBannerAndTls(params) {
    const startedAt = Date.now();
    await (0, user_email_crypto_service_1.validateHostForSsrf)(params.host);
    return new Promise((resolve) => {
        let settled = false;
        const finish = (res) => {
            if (settled)
                return;
            settled = true;
            try {
                activeSocket.destroy();
            }
            catch { }
            resolve({ ...res, latencyMs: Date.now() - startedAt });
        };
        const servername = net_1.default.isIP(params.host) ? undefined : params.host;
        let activeSocket;
        if (params.security === "SSL/TLS") {
            activeSocket = tls_1.default.connect({
                host: params.host,
                port: params.port,
                rejectUnauthorized: true,
                servername,
            });
        }
        else {
            activeSocket = net_1.default.connect({
                host: params.host,
                port: params.port,
            });
        }
        activeSocket.setTimeout(params.timeoutMs || 10000);
        activeSocket.on("timeout", () => {
            finish({ ok: false, error: `${params.protocol} connection to ${params.host}:${params.port} timed out` });
        });
        activeSocket.on("error", (err) => {
            finish({ ok: false, error: err?.message || `${params.protocol} connection failed` });
        });
        let buffer = "";
        let upgradedToTls = params.security === "SSL/TLS";
        let sentStartTls = false;
        const handleData = (chunk) => {
            buffer += chunk.toString("utf8");
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() || "";
            for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line)
                    continue;
                if (params.protocol === "IMAP") {
                    if (line.startsWith("* OK") || line.startsWith("* PREAUTH")) {
                        return finish({ ok: true, banner: line });
                    }
                    if (line.startsWith("* BYE") || line.startsWith("* NO")) {
                        return finish({ ok: false, error: line });
                    }
                }
                else if (params.protocol === "POP3") {
                    if (line.startsWith("+OK")) {
                        return finish({ ok: true, banner: line });
                    }
                    if (line.startsWith("-ERR")) {
                        return finish({ ok: false, error: line });
                    }
                }
                else if (params.protocol === "SMTP") {
                    // Wait for complete multi-line 220/250 response
                    if (/^\d{3}-/.test(line))
                        continue;
                    if (!upgradedToTls && params.security === "STARTTLS") {
                        if (!sentStartTls && line.startsWith("220")) {
                            sentStartTls = true;
                            activeSocket.write("EHLO masterhrms.local\r\n");
                            continue;
                        }
                        if (sentStartTls && line.startsWith("250")) {
                            activeSocket.write("STARTTLS\r\n");
                            continue;
                        }
                        if (sentStartTls && line.startsWith("220")) {
                            upgradedToTls = true;
                            const tlsSock = tls_1.default.connect({
                                socket: activeSocket,
                                host: params.host,
                                rejectUnauthorized: true,
                                servername,
                            });
                            activeSocket = tlsSock;
                            tlsSock.on("secureConnect", () => {
                                finish({ ok: true, banner: `SMTP STARTTLS verified (${line})` });
                            });
                            tlsSock.on("error", (err) => {
                                finish({ ok: false, error: `SMTP STARTTLS handshake failed: ${err?.message || "TLS error"}` });
                            });
                            return;
                        }
                    }
                    if (line.startsWith("220")) {
                        return finish({ ok: true, banner: line });
                    }
                    if (/^[45]\d\d/.test(line)) {
                        return finish({ ok: false, error: line });
                    }
                }
            }
        };
        activeSocket.on("data", handleData);
    });
}
async function getSanitizedIcloudMailConfig() {
    const [settings, addonStatus] = await Promise.all([loadRawIcloudSettings(), getIcloudAddonStatus()]);
    const incomingProtocol = parseProtocol(settings[KEYS.incomingProtocol]?.value, DEFAULTS.incomingProtocol);
    const incomingHost = String(settings[KEYS.incomingHost]?.value || DEFAULTS.incomingHost).trim();
    const incomingPort = parsePort(settings[KEYS.incomingPort]?.value, DEFAULTS.incomingPort);
    const incomingSecurity = parseSecurity(settings[KEYS.incomingSecurity]?.value, DEFAULTS.incomingSecurity);
    const smtpHost = String(settings[KEYS.smtpHost]?.value || DEFAULTS.smtpHost).trim();
    const smtpPort = parsePort(settings[KEYS.smtpPort]?.value, DEFAULTS.smtpPort);
    const smtpSecurity = parseSecurity(settings[KEYS.smtpSecurity]?.value, DEFAULTS.smtpSecurity);
    const testEmail = String(settings[KEYS.testEmail]?.value || "").trim();
    const hasTestAppPassword = Boolean(settings[KEYS.testAppPassword]?.value);
    const published = addonStatus === "active";
    const comingSoon = !published;
    const enabled = parseBoolean(settings[KEYS.enabled]?.value, false);
    const configured = Boolean(incomingHost && smtpHost && incomingPort > 0 && smtpPort > 0);
    const lastTestStatusRaw = String(settings[KEYS.lastTestStatus]?.value || "idle").toLowerCase();
    const lastTestStatus = lastTestStatusRaw === "success" || lastTestStatusRaw === "failed" ? lastTestStatusRaw : "idle";
    const lastTestedAtRaw = settings[KEYS.lastTestedAt]?.value;
    const lastTestMessageRaw = settings[KEYS.lastTestMessage]?.value;
    return {
        enabled,
        configured,
        ready: published && enabled && configured,
        published,
        comingSoon,
        addonStatus,
        incomingProtocol,
        incomingHost,
        incomingPort,
        incomingSecurity,
        smtpHost,
        smtpPort,
        smtpSecurity,
        testEmail,
        hasTestAppPassword,
        lastTestedAt: typeof lastTestedAtRaw === "string" && lastTestedAtRaw ? lastTestedAtRaw : null,
        lastTestStatus,
        lastTestMessage: typeof lastTestMessageRaw === "string" && lastTestMessageRaw ? lastTestMessageRaw : null,
    };
}
async function getPublicIcloudMailAvailability() {
    const cfg = await getSanitizedIcloudMailConfig();
    return {
        enabled: cfg.enabled,
        configured: cfg.configured,
        ready: cfg.ready,
        published: cfg.published,
        comingSoon: cfg.comingSoon,
        status: cfg.addonStatus,
        incomingProtocol: cfg.incomingProtocol,
        incomingHost: cfg.incomingHost,
        incomingPort: cfg.incomingPort,
        incomingSecurity: cfg.incomingSecurity,
        smtpHost: cfg.smtpHost,
        smtpPort: cfg.smtpPort,
        smtpSecurity: cfg.smtpSecurity,
    };
}
async function saveIcloudMailConfig(input, updatedBy) {
    const current = await getSanitizedIcloudMailConfig();
    const incomingProtocol = parseProtocol(input.incomingProtocol, current.incomingProtocol);
    const incomingHost = String(input.incomingHost ?? current.incomingHost).trim() || DEFAULTS.incomingHost;
    const incomingPort = parsePort(input.incomingPort, incomingProtocol === "POP3" ? 995 : DEFAULTS.incomingPort);
    const incomingSecurity = parseSecurity(input.incomingSecurity, current.incomingSecurity);
    const smtpHost = String(input.smtpHost ?? current.smtpHost).trim() || DEFAULTS.smtpHost;
    const smtpPort = parsePort(input.smtpPort, current.smtpPort);
    const smtpSecurity = parseSecurity(input.smtpSecurity, current.smtpSecurity);
    await (0, user_email_crypto_service_1.validateHostForSsrf)(incomingHost);
    await (0, user_email_crypto_service_1.validateHostForSsrf)(smtpHost);
    const enabled = input.enabled !== undefined ? Boolean(input.enabled) : current.enabled;
    const testEmail = input.testEmail !== undefined ? String(input.testEmail || "").trim().toLowerCase() : current.testEmail;
    await Promise.all([
        upsertSetting(KEYS.enabled, enabled, { valueType: "boolean", updatedBy }),
        upsertSetting(KEYS.incomingProtocol, incomingProtocol, { updatedBy }),
        upsertSetting(KEYS.incomingHost, incomingHost, { updatedBy }),
        upsertSetting(KEYS.incomingPort, incomingPort, { valueType: "number", updatedBy }),
        upsertSetting(KEYS.incomingSecurity, incomingSecurity, { updatedBy }),
        upsertSetting(KEYS.smtpHost, smtpHost, { updatedBy }),
        upsertSetting(KEYS.smtpPort, smtpPort, { valueType: "number", updatedBy }),
        upsertSetting(KEYS.smtpSecurity, smtpSecurity, { updatedBy }),
        upsertSetting(KEYS.testEmail, testEmail, { updatedBy }),
    ]);
    if (input.testAppPassword !== undefined && !isMaskedValue(input.testAppPassword)) {
        await upsertSetting(KEYS.testAppPassword, String(input.testAppPassword).trim(), {
            isSecret: true,
            updatedBy,
        });
    }
    return getSanitizedIcloudMailConfig();
}
async function testIcloudMailConnection(input = {}, updatedBy) {
    const startedAt = Date.now();
    const [settings, current] = await Promise.all([loadRawIcloudSettings(), getSanitizedIcloudMailConfig()]);
    const incomingProtocol = parseProtocol(input.incomingProtocol, current.incomingProtocol);
    const incomingHost = String(input.incomingHost ?? current.incomingHost).trim() || DEFAULTS.incomingHost;
    const incomingPort = parsePort(input.incomingPort, current.incomingPort);
    const incomingSecurity = parseSecurity(input.incomingSecurity, current.incomingSecurity);
    const smtpHost = String(input.smtpHost ?? current.smtpHost).trim() || DEFAULTS.smtpHost;
    const smtpPort = parsePort(input.smtpPort, current.smtpPort);
    const smtpSecurity = parseSecurity(input.smtpSecurity, current.smtpSecurity);
    const testEmail = String(input.testEmail ?? current.testEmail).trim().toLowerCase();
    let testAppPassword = "";
    if (input.testAppPassword !== undefined && !isMaskedValue(input.testAppPassword)) {
        testAppPassword = String(input.testAppPassword).trim();
    }
    else if (settings[KEYS.testAppPassword]?.value) {
        try {
            const storedSecret = settings[KEYS.testAppPassword].value;
            if (storedSecret && typeof storedSecret === "object" && storedSecret.ciphertext) {
                testAppPassword = (0, user_email_crypto_service_1.decryptEmailSecret)(storedSecret);
            }
            else if (typeof storedSecret === "string") {
                const parsed = JSON.parse(storedSecret);
                testAppPassword = (0, user_email_crypto_service_1.decryptEmailSecret)(parsed);
            }
        }
        catch {
            throw new Error("Stored iCloud test App-Specific Password could not be decrypted. Please re-enter it.");
        }
    }
    if (Boolean(testEmail) !== Boolean(testAppPassword)) {
        const errMsg = "Provide both an Apple ID email and an App-Specific Password for authenticated testing, or leave both blank to verify server TLS reachability.";
        await Promise.all([
            upsertSetting(KEYS.lastTestedAt, new Date().toISOString(), { updatedBy }),
            upsertSetting(KEYS.lastTestStatus, "failed", { updatedBy }),
            upsertSetting(KEYS.lastTestMessage, errMsg, { updatedBy }),
        ]);
        return {
            ok: false,
            message: errMsg,
            latencyMs: Date.now() - startedAt,
            authenticated: false,
            config: await getSanitizedIcloudMailConfig(),
        };
    }
    try {
        let message = "";
        let authenticated = false;
        if (testEmail && testAppPassword) {
            const [incomingResult, smtpResult] = await Promise.all([
                user_mail_client_service_1.UserMailClientService.testIncoming({
                    protocol: incomingProtocol,
                    host: incomingHost,
                    port: incomingPort,
                    security: incomingSecurity,
                    user: testEmail,
                    pass: testAppPassword,
                }),
                user_mail_client_service_1.UserMailClientService.testSmtp({
                    host: smtpHost,
                    port: smtpPort,
                    security: smtpSecurity,
                    user: testEmail,
                    pass: testAppPassword,
                }),
            ]);
            if (!incomingResult.success || !smtpResult.success) {
                const failures = [
                    !incomingResult.success ? `${incomingProtocol}: ${incomingResult.error || incomingResult.message}` : null,
                    !smtpResult.success ? `SMTP: ${smtpResult.error || smtpResult.message}` : null,
                ]
                    .filter(Boolean)
                    .join(" | ");
                throw new Error(failures || "iCloud authentication test failed");
            }
            authenticated = true;
            message = `Authenticated iCloud ${incomingProtocol} (${incomingHost}:${incomingPort}) & SMTP (${smtpHost}:${smtpPort}) verified for ${testEmail}.`;
        }
        else {
            const [incomingProbe, smtpProbe] = await Promise.all([
                probeServerBannerAndTls({
                    host: incomingHost,
                    port: incomingPort,
                    security: incomingSecurity,
                    protocol: incomingProtocol,
                }),
                probeServerBannerAndTls({
                    host: smtpHost,
                    port: smtpPort,
                    security: smtpSecurity,
                    protocol: "SMTP",
                }),
            ]);
            if (!incomingProbe.ok || !smtpProbe.ok) {
                const failures = [
                    !incomingProbe.ok ? `${incomingProtocol}: ${incomingProbe.error}` : null,
                    !smtpProbe.ok ? `SMTP: ${smtpProbe.error}` : null,
                ]
                    .filter(Boolean)
                    .join(" | ");
                throw new Error(failures || "iCloud Mail server reachability check failed");
            }
            message = `Strict TLS verified for iCloud ${incomingProtocol} (${incomingHost}:${incomingPort}) & SMTP (${smtpHost}:${smtpPort}). Add optional Apple ID credentials to test mailbox authentication.`;
        }
        await Promise.all([
            upsertSetting(KEYS.lastTestedAt, new Date().toISOString(), { updatedBy }),
            upsertSetting(KEYS.lastTestStatus, "success", { updatedBy }),
            upsertSetting(KEYS.lastTestMessage, message, { updatedBy }),
        ]);
        return {
            ok: true,
            message,
            latencyMs: Date.now() - startedAt,
            authenticated,
            config: await getSanitizedIcloudMailConfig(),
        };
    }
    catch (err) {
        const errMsg = err?.message || "Failed to verify iCloud Mail servers";
        await Promise.all([
            upsertSetting(KEYS.lastTestedAt, new Date().toISOString(), { updatedBy }),
            upsertSetting(KEYS.lastTestStatus, "failed", { updatedBy }),
            upsertSetting(KEYS.lastTestMessage, errMsg, { updatedBy }),
        ]).catch(() => { });
        return {
            ok: false,
            message: errMsg,
            latencyMs: Date.now() - startedAt,
            authenticated: false,
            config: await getSanitizedIcloudMailConfig(),
        };
    }
}
async function setIcloudMailPublishStatus(publish, updatedBy) {
    // Ensure canonical addon row exists before updating status
    let existing = await prisma_1.rawPrisma.addon.findUnique({ where: { slug: "icloud-mail" } });
    if (!existing) {
        await (0, canonical_133_addons_seed_1.syncCanonical133Addons)(prisma_1.rawPrisma);
        existing = await prisma_1.rawPrisma.addon.findUnique({ where: { slug: "icloud-mail" } });
    }
    const nextStatus = publish ? "active" : "coming_soon";
    const nextDescription = publish
        ? "Connect Apple @icloud.com and @me.com mailboxes seamlessly with pre-configured iCloud IMAP & STARTTLS SMTP."
        : "Pre-Booking (Coming Soon): Connect Apple @icloud.com and @me.com mailboxes via App-Specific Passwords.";
    const nextTagline = publish
        ? "Connect Apple @icloud.com and @me.com mailboxes via App-Specific Passwords."
        : "Pre-Booking (Coming Soon) — Connect Apple @icloud.com and @me.com mailboxes.";
    if (existing) {
        await prisma_1.rawPrisma.addon.update({
            where: { id: existing.id },
            data: {
                status: nextStatus,
                description: nextDescription,
                tagline: nextTagline,
                icon: "/addons-icons/ICloud.svg",
            },
        });
    }
    // Ensure default platform settings are initialized and enabled when publishing
    const current = await getSanitizedIcloudMailConfig();
    await Promise.all([
        upsertSetting(KEYS.enabled, publish ? true : current.enabled, { valueType: "boolean", updatedBy }),
        upsertSetting(KEYS.incomingProtocol, current.incomingProtocol, { updatedBy }),
        upsertSetting(KEYS.incomingHost, current.incomingHost, { updatedBy }),
        upsertSetting(KEYS.incomingPort, current.incomingPort, { valueType: "number", updatedBy }),
        upsertSetting(KEYS.incomingSecurity, current.incomingSecurity, { updatedBy }),
        upsertSetting(KEYS.smtpHost, current.smtpHost, { updatedBy }),
        upsertSetting(KEYS.smtpPort, current.smtpPort, { valueType: "number", updatedBy }),
        upsertSetting(KEYS.smtpSecurity, current.smtpSecurity, { updatedBy }),
    ]);
    return getSanitizedIcloudMailConfig();
}
