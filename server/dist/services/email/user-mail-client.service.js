"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserMailClientService = void 0;
const net_1 = __importDefault(require("net"));
const tls_1 = __importDefault(require("tls"));
const nodemailer_1 = __importDefault(require("nodemailer"));
const user_email_crypto_service_1 = require("./user-email-crypto.service");
const email_deliverability_1 = require("../../lib/email-deliverability");
const mail_mime_helper_1 = require("./mail-mime.helper");
function buildTlsClientOptions(host) {
    const trimmed = String(host || "").trim();
    return {
        rejectUnauthorized: true,
        // RFC 6066 SNI is required by Google (imap.gmail.com returns invalid2.invalid without SNI)
        // and prohibited for raw IP literals.
        ...(trimmed && net_1.default.isIP(trimmed) === 0 ? { servername: trimmed } : {}),
    };
}
function buildImapLoginCommand(config) {
    if (config.oauthAccessToken) {
        const raw = `user=${config.user}\x01auth=Bearer ${config.oauthAccessToken}\x01\x01`;
        const xoauth2 = Buffer.from(raw, "utf8").toString("base64");
        return `a001 AUTHENTICATE XOAUTH2 ${xoauth2}\r\n`;
    }
    const safeUser = config.user.replace(/["\\]/g, "");
    const safePass = config.pass.replace(/["\\]/g, "");
    return `a001 LOGIN "${safeUser}" "${safePass}"\r\n`;
}
/**
 * RFC 7628 / Gmail XOAUTH2 returns `+ <base64-json>\r\n` on SASL rejection and waits
 * for an empty `\r\n` client response before sending `a001 NO [AUTHENTICATIONFAILED]`.
 */
function acknowledgeXoauthChallengeIfNeeded(buffer, socket, sentBlankRef) {
    if (!sentBlankRef.sent && /(?:^|\r?\n)\+ [^\r\n]*\r?\n/.test(buffer)) {
        sentBlankRef.sent = true;
        socket.write("\r\n");
    }
}
function resolveImapTargetFolder(folder, oauthProvider) {
    const requested = String(folder || "INBOX").trim();
    const low = requested.toLowerCase();
    if (oauthProvider === "google") {
        if (low === "inbox")
            return "INBOX";
        if (low === "sent")
            return "[Gmail]/Sent Mail";
        if (low === "drafts")
            return "[Gmail]/Drafts";
        if (low === "trash")
            return "[Gmail]/Trash";
        if (low === "spam" || low === "junk")
            return "[Gmail]/Spam";
        if (low === "archive")
            return "[Gmail]/All Mail";
        return requested;
    }
    if (oauthProvider === "yahoo") {
        if (low === "inbox")
            return "Inbox";
        if (low === "sent")
            return "Sent";
        if (low === "drafts")
            return "Draft";
        if (low === "trash")
            return "Trash";
        if (low === "spam" || low === "junk")
            return "Bulk Mail";
        if (low === "archive")
            return "Archive";
        return requested;
    }
    return requested;
}
class UserMailClientService {
    /**
     * Test SMTP Connectivity & Authentication
     */
    static async testSmtp(config) {
        const ssrfCheck = await (0, user_email_crypto_service_1.validateHostForSsrf)(config.host);
        if (!ssrfCheck.valid) {
            return { success: false, message: "Security validation failed", error: ssrfCheck.reason };
        }
        try {
            const isSsl = config.security === "SSL/TLS" || config.port === 465;
            const heloName = (0, email_deliverability_1.resolveHeloDomain)(config.fromEmail || config.user);
            const transporter = nodemailer_1.default.createTransport({
                host: config.host,
                port: config.port,
                secure: isSsl,
                requireTLS: config.security === "STARTTLS",
                ...(heloName ? { name: heloName } : {}),
                auth: {
                    user: config.user,
                    pass: config.pass,
                },
                tls: buildTlsClientOptions(config.host),
                connectionTimeout: 8000,
                greetingTimeout: 8000,
                socketTimeout: 10000,
            });
            await transporter.verify();
            return { success: true, message: `Successfully connected and authenticated with SMTP server (${config.host}:${config.port}).` };
        }
        catch (err) {
            const sanitized = (err?.message || "SMTP connection failed").replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***");
            return { success: false, message: "SMTP authentication or connection failed", error: sanitized };
        }
    }
    /**
     * Send an outbound email through user's personal SMTP configuration (with attachments, Cc/Bcc & DMARC alignment)
     */
    static async sendSmtp(config, emailData) {
        const ssrfCheck = await (0, user_email_crypto_service_1.validateHostForSsrf)(config.host);
        if (!ssrfCheck.valid) {
            return { success: false, error: ssrfCheck.reason };
        }
        try {
            const isSsl = config.security === "SSL/TLS" || config.port === 465;
            const aligned = (0, email_deliverability_1.resolveAlignedSender)({
                requestedFromEmail: config.fromEmail,
                smtpUser: config.user,
                requestedReplyTo: emailData.replyTo,
            });
            const heloName = (0, email_deliverability_1.resolveHeloDomain)(aligned.fromEmail);
            const transporter = nodemailer_1.default.createTransport({
                host: config.host,
                port: config.port,
                secure: isSsl,
                requireTLS: config.security === "STARTTLS",
                ...(heloName ? { name: heloName } : {}),
                auth: config.oauthAccessToken
                    ? {
                        type: "OAuth2",
                        user: config.user,
                        accessToken: config.oauthAccessToken,
                    }
                    : {
                        user: config.user,
                        pass: config.pass,
                    },
                tls: buildTlsClientOptions(config.host),
                connectionTimeout: 10000,
                greetingTimeout: 10000,
                socketTimeout: 20000,
            });
            const senderHeader = `"${config.fromName || aligned.fromEmail}" <${aligned.fromEmail}>`;
            const toList = Array.isArray(emailData.to) ? emailData.to.join(", ") : emailData.to;
            const ccList = emailData.cc
                ? Array.isArray(emailData.cc)
                    ? emailData.cc.join(", ")
                    : emailData.cc
                : undefined;
            const bccList = emailData.bcc
                ? Array.isArray(emailData.bcc)
                    ? emailData.bcc.join(", ")
                    : emailData.bcc
                : undefined;
            const info = await transporter.sendMail({
                from: senderHeader,
                to: toList,
                ...(ccList ? { cc: ccList } : {}),
                ...(bccList ? { bcc: bccList } : {}),
                ...(emailData.inReplyTo ? { inReplyTo: emailData.inReplyTo, references: emailData.inReplyTo } : {}),
                subject: emailData.subject || "No Subject",
                text: emailData.body || "",
                html: emailData.html || (0, email_deliverability_1.buildCleanEmailHtml)(emailData.body || ""),
                replyTo: aligned.replyTo,
                xMailer: false,
                ...(emailData.icalEvent ? { icalEvent: emailData.icalEvent } : {}),
                ...(emailData.attachments && emailData.attachments.length > 0
                    ? {
                        attachments: emailData.attachments.map((att) => ({
                            filename: att.filename,
                            content: att.content,
                            contentType: att.contentType || "application/octet-stream",
                        })),
                    }
                    : {}),
            });
            return {
                success: true,
                messageId: info.messageId,
                accepted: info.accepted,
            };
        }
        catch (err) {
            const sanitized = (err?.message || "Outbound SMTP dispatch failed").replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***");
            return { success: false, error: sanitized };
        }
    }
    /**
     * Test Incoming (IMAP or POP3) Connectivity & Authentication
     */
    static async testIncoming(config) {
        const ssrfCheck = await (0, user_email_crypto_service_1.validateHostForSsrf)(config.host);
        if (!ssrfCheck.valid) {
            return { success: false, message: "Security validation failed", error: ssrfCheck.reason };
        }
        if (config.protocol === "POP3") {
            return this.testPop3(config);
        }
        return this.testImap(config);
    }
    static openIncomingSocket(config, protocol, timeoutMs, onReady, onFail) {
        const useImplicitTls = config.security === "SSL/TLS" ||
            (protocol === "IMAP" && config.port === 993) ||
            (protocol === "POP3" && config.port === 995);
        const useStartTls = !useImplicitTls && String(config.security || "").toUpperCase() === "STARTTLS";
        const opts = {
            host: config.host,
            port: Number(config.port),
            timeout: timeoutMs,
            ...buildTlsClientOptions(config.host),
        };
        let activeSock = useImplicitTls ? tls_1.default.connect(opts) : net_1.default.connect(opts);
        let closed = false;
        const cleanup = () => {
            closed = true;
            try {
                activeSock.destroy();
            }
            catch { }
        };
        if (!useStartTls) {
            activeSock.on("timeout", () => onFail("Connection timed out"));
            activeSock.on("error", (err) => onFail(err?.message || "Connection error"));
            onReady(activeSock);
            return cleanup;
        }
        // Negotiate STARTTLS (IMAP STARTTLS / POP3 STLS) before handing encrypted socket to protocol handler
        let preTlsBuf = "";
        let sentStartTls = false;
        const onPreTimeout = () => onFail("STARTTLS handshake timed out");
        const onPreError = (err) => onFail(err?.message || "STARTTLS connection error");
        const onPreData = (chunk) => {
            if (closed)
                return;
            preTlsBuf += chunk.toString("utf8");
            if (!sentStartTls) {
                if ((protocol === "IMAP" && preTlsBuf.includes("* OK")) || (protocol === "POP3" && preTlsBuf.includes("+OK"))) {
                    sentStartTls = true;
                    preTlsBuf = "";
                    activeSock.write(protocol === "IMAP" ? "a000 STARTTLS\r\n" : "STLS\r\n");
                }
                return;
            }
            if ((protocol === "IMAP" && preTlsBuf.includes("a000 OK")) || (protocol === "POP3" && preTlsBuf.includes("+OK"))) {
                activeSock.removeListener("data", onPreData);
                activeSock.removeListener("timeout", onPreTimeout);
                activeSock.removeListener("error", onPreError);
                const tlsSock = tls_1.default.connect({
                    socket: activeSock,
                    ...buildTlsClientOptions(config.host),
                    timeout: timeoutMs,
                });
                activeSock = tlsSock;
                tlsSock.on("timeout", () => onFail("TLS socket timed out"));
                tlsSock.on("error", (err) => onFail(err?.message || "TLS upgrade error"));
                tlsSock.once("secureConnect", () => {
                    if (!closed)
                        onReady(tlsSock);
                });
            }
            else if ((protocol === "IMAP" && (preTlsBuf.includes("a000 NO") || preTlsBuf.includes("a000 BAD"))) ||
                (protocol === "POP3" && preTlsBuf.includes("-ERR"))) {
                onFail("Mail server rejected STARTTLS upgrade");
            }
        };
        activeSock.on("timeout", onPreTimeout);
        activeSock.on("error", onPreError);
        activeSock.on("data", onPreData);
        return cleanup;
    }
    // ─── Native Socket IMAP Client ───────────────────────────────────
    static testImap(config) {
        return new Promise((resolve) => {
            let buffer = "";
            let resolved = false;
            const startedAfterTls = String(config.security || "").toUpperCase() === "STARTTLS" && config.port !== 993;
            const xoauthChallengeRef = { sent: false };
            let closeSocket = () => { };
            const finish = (result) => {
                if (resolved)
                    return;
                resolved = true;
                closeSocket();
                resolve(result);
            };
            closeSocket = this.openIncomingSocket(config, "IMAP", 8000, (socket) => {
                if (startedAfterTls) {
                    socket.write(buildImapLoginCommand(config));
                }
                socket.on("data", (chunk) => {
                    buffer += chunk.toString("utf8");
                    if (!startedAfterTls && buffer.includes("* OK") && !buffer.includes("a001")) {
                        socket.write(buildImapLoginCommand(config));
                    }
                    if (config.oauthAccessToken && !buffer.includes("a001 OK") && !buffer.includes("a001 NO")) {
                        acknowledgeXoauthChallengeIfNeeded(buffer, socket, xoauthChallengeRef);
                    }
                    if (buffer.includes("a001 OK")) {
                        finish({ success: true, message: `Successfully connected and authenticated with IMAP server (${config.host}:${config.port}).` });
                    }
                    else if (buffer.includes("a001 NO") || buffer.includes("a001 BAD")) {
                        const sanitized = buffer.replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***").trim();
                        finish({ success: false, message: "IMAP authentication failed (invalid username or password)", error: sanitized });
                    }
                });
            }, (errMsg) => {
                const sanitized = errMsg.replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***");
                finish({ success: false, message: "IMAP connection error", error: sanitized });
            });
        });
    }
    // ─── Native Socket POP3 Client ───────────────────────────────────
    static testPop3(config) {
        return new Promise((resolve) => {
            let buffer = "";
            const startedAfterTls = String(config.security || "").toUpperCase() === "STARTTLS" && config.port !== 995;
            let step = startedAfterTls ? 1 : 0;
            let resolved = false;
            let closeSocket = () => { };
            const finish = (result) => {
                if (resolved)
                    return;
                resolved = true;
                closeSocket();
                resolve(result);
            };
            closeSocket = this.openIncomingSocket(config, "POP3", 8000, (socket) => {
                if (startedAfterTls) {
                    socket.write(`USER ${config.user}\r\n`);
                }
                socket.on("data", (chunk) => {
                    buffer += chunk.toString("utf8");
                    if (step === 0 && buffer.includes("+OK")) {
                        step = 1;
                        buffer = "";
                        socket.write(`USER ${config.user}\r\n`);
                    }
                    else if (step === 1) {
                        if (buffer.includes("+OK")) {
                            step = 2;
                            buffer = "";
                            socket.write(`PASS ${config.pass}\r\n`);
                        }
                        else if (buffer.includes("-ERR")) {
                            finish({ success: false, message: "POP3 rejected user", error: buffer.trim() });
                        }
                    }
                    else if (step === 2) {
                        if (buffer.includes("+OK")) {
                            finish({ success: true, message: `Successfully connected and authenticated with POP3 server (${config.host}:${config.port}).` });
                        }
                        else if (buffer.includes("-ERR")) {
                            finish({ success: false, message: "POP3 authentication failed", error: "Authentication failed" });
                        }
                    }
                });
            }, (errMsg) => {
                const sanitized = errMsg.replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***");
                finish({ success: false, message: "POP3 connection error", error: sanitized });
            });
        });
    }
    /**
     * Fetch mailbox messages list with offset pagination & optional search (supports IMAP, XOAUTH2 IMAP, and POP3)
     */
    static async fetchMessages(config, options = {}) {
        const ssrfCheck = await (0, user_email_crypto_service_1.validateHostForSsrf)(config.host);
        if (!ssrfCheck.valid) {
            return { success: false, total: 0, page: 1, limit: 25, totalPages: 1, hasMore: false, messages: [], error: ssrfCheck.reason };
        }
        if (config.protocol === "POP3") {
            return this.fetchPop3Messages(config, options);
        }
        return this.fetchImapMessages(config, options);
    }
    static fetchImapMessages(config, options) {
        return new Promise((resolve) => {
            let buffer = "";
            const messages = [];
            let total = 0;
            let resolved = false;
            const folder = resolveImapTargetFolder(options.folder || "INBOX", options.oauthProvider);
            const page = Math.max(1, Number(options.page || 1));
            const limit = Math.min(50, Math.max(1, Number(options.limit || 25)));
            const searchQ = String(options.search || "").replace(/["\\\r\n]/g, "").trim();
            const startedAfterTls = String(config.security || "").toUpperCase() === "STARTTLS" && config.port !== 993;
            let state = startedAfterTls ? "LOGIN" : "GREETING";
            const xoauthChallengeRef = { sent: false };
            let closeSocket = () => { };
            const finish = (result) => {
                if (resolved)
                    return;
                resolved = true;
                closeSocket();
                const totalPages = Math.max(1, Math.ceil(result.total / limit));
                resolve({
                    ...result,
                    page,
                    limit,
                    totalPages,
                    hasMore: page < totalPages,
                });
            };
            closeSocket = this.openIncomingSocket(config, "IMAP", 15000, (socket) => {
                if (startedAfterTls) {
                    socket.write(buildImapLoginCommand(config));
                }
                socket.on("data", (chunk) => {
                    buffer += chunk.toString("utf8");
                    if (state === "GREETING" && buffer.includes("* OK")) {
                        state = "LOGIN";
                        buffer = "";
                        socket.write(buildImapLoginCommand(config));
                    }
                    else if (state === "LOGIN" && buffer.includes("a001 OK")) {
                        state = "SELECT";
                        buffer = "";
                        socket.write(`a002 SELECT "${folder}"\r\n`);
                    }
                    else if (state === "LOGIN" && config.oauthAccessToken && !buffer.includes("a001 NO") && !buffer.includes("a001 BAD")) {
                        acknowledgeXoauthChallengeIfNeeded(buffer, socket, xoauthChallengeRef);
                    }
                    else if (state === "SELECT" && buffer.includes("a002 OK")) {
                        const matchExists = buffer.match(/\*\s+(\d+)\s+EXISTS/i);
                        total = matchExists ? parseInt(matchExists[1], 10) : 0;
                        if (total === 0) {
                            return finish({ success: true, total: 0, messages: [] });
                        }
                        if (searchQ) {
                            state = "SEARCH";
                            buffer = "";
                            socket.write(`a003 UID SEARCH OR SUBJECT "${searchQ}" FROM "${searchQ}"\r\n`);
                        }
                        else {
                            const fetchEnd = total - (page - 1) * limit;
                            const fetchStart = Math.max(1, total - page * limit + 1);
                            if (fetchEnd < 1 || fetchStart > fetchEnd) {
                                return finish({ success: true, total, messages: [] });
                            }
                            state = "FETCH";
                            buffer = "";
                            socket.write(`a004 FETCH ${fetchStart}:${fetchEnd} (UID FLAGS RFC822.SIZE BODY.PEEK[HEADER.FIELDS (SUBJECT FROM TO CC DATE CONTENT-TYPE)])\r\n`);
                        }
                    }
                    else if (state === "SEARCH" && (buffer.includes("a003 OK") || buffer.includes("a003 NO") || buffer.includes("a003 BAD"))) {
                        const searchLine = buffer.match(/\*\s+SEARCH([^\r\n]*)/i);
                        const allUids = searchLine
                            ? searchLine[1]
                                .trim()
                                .split(/\s+/)
                                .filter((u) => /^\d+$/.test(u))
                                .reverse()
                            : [];
                        total = allUids.length;
                        const pageUids = allUids.slice((page - 1) * limit, page * limit);
                        if (pageUids.length === 0) {
                            return finish({ success: true, total, messages: [] });
                        }
                        state = "FETCH";
                        buffer = "";
                        socket.write(`a004 UID FETCH ${pageUids.join(",")} (UID FLAGS RFC822.SIZE BODY.PEEK[HEADER.FIELDS (SUBJECT FROM TO CC DATE CONTENT-TYPE)])\r\n`);
                    }
                    else if (state === "FETCH" && buffer.includes("a004 OK")) {
                        const chunks = buffer.split(/\*\s+\d+\s+FETCH/gi).slice(1);
                        for (let i = 0; i < chunks.length; i++) {
                            const raw = chunks[i];
                            const uidMatch = raw.match(/UID\s+(\d+)/i);
                            const uid = uidMatch ? uidMatch[1] : String(i + 1);
                            const sizeMatch = raw.match(/RFC822\.SIZE\s+(\d+)/i);
                            const subjectMatch = raw.match(/^Subject:\s*([\s\S]*?)(?=\r?\n[^\s]|\r?\n\r?\n|$)/im);
                            const fromMatch = raw.match(/^From:\s*([\s\S]*?)(?=\r?\n[^\s]|\r?\n\r?\n|$)/im);
                            const toMatch = raw.match(/^To:\s*([\s\S]*?)(?=\r?\n[^\s]|\r?\n\r?\n|$)/im);
                            const ccMatch = raw.match(/^Cc:\s*([\s\S]*?)(?=\r?\n[^\s]|\r?\n\r?\n|$)/im);
                            const dateMatch = raw.match(/^Date:\s*([\s\S]*?)(?=\r?\n[^\s]|\r?\n\r?\n|$)/im);
                            const contentTypeMatch = raw.match(/^Content-Type:\s*([\s\S]*?)(?=\r?\n[^\s]|\r?\n\r?\n|$)/im);
                            const unread = !raw.includes("\\Seen");
                            const starred = raw.includes("\\Flagged");
                            const hasMixed = Boolean(contentTypeMatch && /multipart\/mixed/i.test(contentTypeMatch[1]));
                            const parsedDate = dateMatch ? new Date((0, mail_mime_helper_1.decodeRfc2047Header)(dateMatch[1])) : null;
                            const isoDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : new Date().toISOString();
                            messages.unshift({
                                uid,
                                subject: (0, mail_mime_helper_1.decodeRfc2047Header)(subjectMatch?.[1]) || "(No Subject)",
                                from: (0, mail_mime_helper_1.decodeRfc2047Header)(fromMatch?.[1]) || "Unknown Sender",
                                to: (0, mail_mime_helper_1.decodeRfc2047Header)(toMatch?.[1]) || config.user,
                                cc: ccMatch ? (0, mail_mime_helper_1.decodeRfc2047Header)(ccMatch[1]) : undefined,
                                date: isoDate,
                                unread,
                                isRead: !unread,
                                starred,
                                isStarred: starred,
                                hasAttachments: hasMixed,
                                size: sizeMatch ? parseInt(sizeMatch[1], 10) : undefined,
                            });
                        }
                        // Sort newest UID first consistently
                        messages.sort((a, b) => (parseInt(b.uid, 10) || 0) - (parseInt(a.uid, 10) || 0));
                        finish({ success: true, total, messages });
                    }
                    else if (buffer.includes("a001 NO") || buffer.includes("a001 BAD")) {
                        finish({ success: false, total: 0, messages: [], error: "IMAP Authentication Failed" });
                    }
                    else if (buffer.includes("a002 NO") || buffer.includes("a002 BAD")) {
                        finish({ success: false, total: 0, messages: [], error: `Cannot select folder ${folder}` });
                    }
                });
            }, (errMsg) => finish({ success: false, total: 0, messages: [], error: errMsg }));
        });
    }
    static fetchPop3Messages(config, options) {
        return new Promise((resolve) => {
            let buffer = "";
            const startedAfterTls = String(config.security || "").toUpperCase() === "STARTTLS" && config.port !== 995;
            let step = startedAfterTls ? 1 : 0;
            let total = 0;
            let currentSeq = 0;
            let stopSeq = 1;
            const page = Math.max(1, Number(options.page || 1));
            const limit = Math.min(30, Math.max(1, Number(options.limit || 25)));
            const messages = [];
            let resolved = false;
            let closeSocket = () => { };
            const finish = (result) => {
                if (resolved)
                    return;
                resolved = true;
                closeSocket();
                const totalPages = Math.max(1, Math.ceil((result.total || 0) / limit));
                resolve({
                    ...result,
                    page,
                    limit,
                    totalPages,
                    hasMore: page < totalPages,
                });
            };
            closeSocket = this.openIncomingSocket(config, "POP3", 12000, (socket) => {
                if (startedAfterTls) {
                    socket.write(`USER ${config.user}\r\n`);
                }
                socket.on("data", (chunk) => {
                    buffer += chunk.toString("utf8");
                    if (step === 0 && buffer.includes("+OK")) {
                        step = 1;
                        buffer = "";
                        socket.write(`USER ${config.user}\r\n`);
                    }
                    else if (step === 1 && buffer.includes("+OK")) {
                        step = 2;
                        buffer = "";
                        socket.write(`PASS ${config.pass}\r\n`);
                    }
                    else if (step === 2 && buffer.includes("+OK")) {
                        step = 3;
                        buffer = "";
                        socket.write(`STAT\r\n`);
                    }
                    else if (step === 2 && buffer.includes("-ERR")) {
                        finish({ success: false, total: 0, messages: [], error: "POP3 Authentication Failed" });
                    }
                    else if (step === 3 && buffer.includes("+OK")) {
                        const statMatch = buffer.match(/\+OK\s+(\d+)\s+(\d+)/);
                        total = statMatch ? parseInt(statMatch[1], 10) : 0;
                        if (total === 0) {
                            return finish({
                                success: true,
                                total: 0,
                                messages: [],
                                protocolNote: "POP3 mailbox connected. 0 messages on server.",
                            });
                        }
                        const startTop = total - (page - 1) * limit;
                        stopSeq = Math.max(1, total - page * limit + 1);
                        if (startTop < 1 || stopSeq > startTop) {
                            return finish({
                                success: true,
                                total,
                                messages: [],
                                protocolNote: "POP3 mailbox page empty.",
                            });
                        }
                        step = 4;
                        currentSeq = startTop;
                        buffer = "";
                        socket.write(`TOP ${currentSeq} 0\r\n`);
                    }
                    else if (step === 4 && (buffer.includes("\r\n.\r\n") || buffer.includes("\n.\n"))) {
                        const subjectMatch = buffer.match(/^Subject:\s*([\s\S]*?)(?=\r?\n[^\s]|\r?\n\r?\n|$)/im);
                        const fromMatch = buffer.match(/^From:\s*([\s\S]*?)(?=\r?\n[^\s]|\r?\n\r?\n|$)/im);
                        const dateMatch = buffer.match(/^Date:\s*([\s\S]*?)(?=\r?\n[^\s]|\r?\n\r?\n|$)/im);
                        const parsedDate = dateMatch ? new Date((0, mail_mime_helper_1.decodeRfc2047Header)(dateMatch[1])) : null;
                        messages.push({
                            uid: String(currentSeq),
                            seqNumber: currentSeq,
                            subject: (0, mail_mime_helper_1.decodeRfc2047Header)(subjectMatch?.[1]) || "(No Subject)",
                            from: (0, mail_mime_helper_1.decodeRfc2047Header)(fromMatch?.[1]) || "Sender",
                            to: config.user,
                            date: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : new Date().toISOString(),
                            unread: false,
                            isRead: true,
                        });
                        if (currentSeq > stopSeq) {
                            currentSeq -= 1;
                            buffer = "";
                            socket.write(`TOP ${currentSeq} 0\r\n`);
                        }
                        else {
                            finish({
                                success: true,
                                total,
                                messages,
                                protocolNote: "POP3 mailbox connected (single spool; server folders are POP3 Inbox only).",
                            });
                        }
                    }
                });
            }, (errMsg) => finish({ success: false, total: 0, messages: [], error: errMsg }));
        });
    }
    /**
     * Fetch a single message detail with full MIME parsing (`mailparser`) + attachments (supports IMAP, XOAUTH2 IMAP, and POP3)
     */
    static async fetchMessageDetail(config, uid, folder = "INBOX", oauthProvider) {
        const ssrfCheck = await (0, user_email_crypto_service_1.validateHostForSsrf)(config.host);
        if (!ssrfCheck.valid) {
            return { success: false, error: ssrfCheck.reason };
        }
        if (config.protocol === "POP3") {
            return this.fetchPop3MessageDetail(config, uid);
        }
        const targetFolder = resolveImapTargetFolder(folder, oauthProvider);
        return new Promise((resolve) => {
            const rawChunks = [];
            let textControl = "";
            let resolved = false;
            const startedAfterTls = String(config.security || "").toUpperCase() === "STARTTLS" && config.port !== 993;
            let state = startedAfterTls ? "LOGIN" : "GREETING";
            const xoauthChallengeRef = { sent: false };
            let closeSocket = () => { };
            const finish = (result) => {
                if (resolved)
                    return;
                resolved = true;
                closeSocket();
                resolve(result);
            };
            closeSocket = this.openIncomingSocket(config, "IMAP", 20000, (socket) => {
                if (startedAfterTls) {
                    socket.write(buildImapLoginCommand(config));
                }
                socket.on("data", async (chunk) => {
                    if (state === "FETCH") {
                        rawChunks.push(chunk);
                        const tailProbe = Buffer.concat(rawChunks.slice(-2)).toString("latin1");
                        if (tailProbe.includes("a003 OK") || tailProbe.includes("a003 NO") || tailProbe.includes("a003 BAD")) {
                            if (tailProbe.includes("a003 NO") || tailProbe.includes("a003 BAD")) {
                                return finish({ success: false, error: "Message could not be fetched from mail server." });
                            }
                            const fullBuf = Buffer.concat(rawChunks);
                            const rawMime = (0, mail_mime_helper_1.extractImapFetchLiteral)(fullBuf, "a003 OK");
                            try {
                                const parsed = await (0, mail_mime_helper_1.parseRfc822WithAttachments)(rawMime, {
                                    uid,
                                    fallbackTo: config.user,
                                });
                                finish({
                                    success: true,
                                    message: {
                                        uid: parsed.uid,
                                        subject: parsed.subject,
                                        from: parsed.from,
                                        to: parsed.to,
                                        cc: parsed.cc,
                                        date: parsed.date,
                                        unread: false,
                                        isRead: true,
                                        hasAttachments: parsed.attachments.length > 0,
                                        attachmentCount: parsed.attachments.length,
                                        text: parsed.text,
                                        html: parsed.html,
                                        rawHeadersText: parsed.rawHeadersText,
                                        internetMessageId: parsed.internetMessageId,
                                        attachments: parsed.attachments,
                                        attachmentPayloads: parsed.attachmentPayloads,
                                    },
                                });
                            }
                            catch (parseErr) {
                                finish({ success: false, error: parseErr?.message || "Failed to parse email MIME content" });
                            }
                        }
                        return;
                    }
                    textControl += chunk.toString("utf8");
                    if (state === "GREETING" && textControl.includes("* OK")) {
                        state = "LOGIN";
                        textControl = "";
                        socket.write(buildImapLoginCommand(config));
                    }
                    else if (state === "LOGIN" && textControl.includes("a001 OK")) {
                        state = "SELECT";
                        textControl = "";
                        socket.write(`a002 SELECT "${targetFolder}"\r\n`);
                    }
                    else if (state === "LOGIN" && config.oauthAccessToken && !textControl.includes("a001 NO") && !textControl.includes("a001 BAD")) {
                        acknowledgeXoauthChallengeIfNeeded(textControl, socket, xoauthChallengeRef);
                    }
                    else if (state === "SELECT" && textControl.includes("a002 OK")) {
                        state = "FETCH";
                        textControl = "";
                        socket.write(`a003 UID FETCH ${uid} (BODY.PEEK[])\r\n`);
                    }
                    else if (textControl.includes("a001 NO") ||
                        textControl.includes("a001 BAD") ||
                        textControl.includes("a002 NO") ||
                        textControl.includes("a002 BAD")) {
                        finish({ success: false, error: "IMAP authentication or folder selection failed" });
                    }
                });
            }, (errMsg) => finish({ success: false, error: errMsg }));
        });
    }
    static fetchPop3MessageDetail(config, uid) {
        return new Promise((resolve) => {
            const rawChunks = [];
            let textControl = "";
            let resolved = false;
            const startedAfterTls = String(config.security || "").toUpperCase() === "STARTTLS" && config.port !== 995;
            let step = startedAfterTls ? 1 : 0;
            let closeSocket = () => { };
            const finish = (result) => {
                if (resolved)
                    return;
                resolved = true;
                closeSocket();
                resolve(result);
            };
            const msgNum = parseInt(String(uid || "1"), 10) || 1;
            closeSocket = this.openIncomingSocket(config, "POP3", 20000, (socket) => {
                if (startedAfterTls) {
                    socket.write(`USER ${config.user}\r\n`);
                }
                socket.on("data", async (chunk) => {
                    if (step === 3) {
                        rawChunks.push(chunk);
                        const tail = Buffer.concat(rawChunks.slice(-2)).toString("latin1");
                        if (tail.includes("\r\n.\r\n") || tail.includes("\n.\n")) {
                            const fullBuf = Buffer.concat(rawChunks);
                            const firstLineBreak = fullBuf.indexOf(Buffer.from("\r\n"));
                            let bodyBuf = firstLineBreak >= 0 ? fullBuf.subarray(firstLineBreak + 2) : fullBuf;
                            const dotIdx = bodyBuf.lastIndexOf(Buffer.from("\r\n.\r\n"));
                            if (dotIdx >= 0)
                                bodyBuf = bodyBuf.subarray(0, dotIdx);
                            try {
                                const parsed = await (0, mail_mime_helper_1.parseRfc822WithAttachments)(bodyBuf, {
                                    uid: String(msgNum),
                                    fallbackTo: config.user,
                                });
                                finish({
                                    success: true,
                                    message: {
                                        uid: parsed.uid,
                                        subject: parsed.subject,
                                        from: parsed.from,
                                        to: parsed.to,
                                        cc: parsed.cc,
                                        date: parsed.date,
                                        unread: false,
                                        isRead: true,
                                        hasAttachments: parsed.attachments.length > 0,
                                        attachmentCount: parsed.attachments.length,
                                        text: parsed.text,
                                        html: parsed.html,
                                        rawHeadersText: parsed.rawHeadersText,
                                        internetMessageId: parsed.internetMessageId,
                                        attachments: parsed.attachments,
                                        attachmentPayloads: parsed.attachmentPayloads,
                                    },
                                });
                            }
                            catch (parseErr) {
                                finish({ success: false, error: parseErr?.message || "Failed to parse POP3 MIME content" });
                            }
                        }
                        return;
                    }
                    textControl += chunk.toString("utf8");
                    if (step === 0 && textControl.includes("+OK")) {
                        step = 1;
                        textControl = "";
                        socket.write(`USER ${config.user}\r\n`);
                    }
                    else if (step === 1 && textControl.includes("+OK")) {
                        step = 2;
                        textControl = "";
                        socket.write(`PASS ${config.pass}\r\n`);
                    }
                    else if (step === 2 && textControl.includes("+OK")) {
                        step = 3;
                        textControl = "";
                        socket.write(`RETR ${msgNum}\r\n`);
                    }
                    else if (step === 2 && textControl.includes("-ERR")) {
                        finish({ success: false, error: "POP3 authentication failed" });
                    }
                });
            }, (errMsg) => finish({ success: false, error: errMsg }));
        });
    }
    /**
     * Fetch a single attachment payload from an IMAP/POP3/XOAUTH2 message
     */
    static async fetchMessageAttachment(config, uid, attachmentId, folder = "INBOX", oauthProvider) {
        const detail = await this.fetchMessageDetail(config, uid, folder, oauthProvider);
        if (!detail.success || !detail.message) {
            return { success: false, error: detail.error || "Could not load message for attachment download" };
        }
        const found = (detail.message.attachmentPayloads || []).find((a) => a.id === attachmentId || a.contentId === attachmentId || a.filename === attachmentId);
        if (!found) {
            return { success: false, error: "Attachment not found in message" };
        }
        return { success: true, attachment: found };
    }
    /**
     * Mutate flags or delete/move messages on IMAP / XOAUTH2 / POP3
     */
    static async mutateMessages(config, params) {
        const ssrfCheck = await (0, user_email_crypto_service_1.validateHostForSsrf)(config.host);
        if (!ssrfCheck.valid) {
            return { success: false, affected: 0, error: ssrfCheck.reason };
        }
        const cleanUids = params.uids.map((u) => String(u).trim()).filter((u) => /^\d+$/.test(u));
        if (cleanUids.length === 0) {
            return { success: false, affected: 0, error: "No valid message UIDs supplied" };
        }
        if (params.action === "mark_important" ||
            params.action === "unmark_important" ||
            params.action === "apply_label" ||
            params.action === "remove_label" ||
            params.action === "snooze") {
            // Metadata tags, custom labels, importance, and snooze state are managed in our synced DB cache
            return { success: true, affected: cleanUids.length };
        }
        if (config.protocol === "POP3") {
            if (params.action === "delete" || params.action === "trash") {
                return this.deletePop3Messages(config, cleanUids);
            }
            // POP3 protocol has no server-side read/star flags; DB cache update handles UI state cleanly
            return { success: true, affected: cleanUids.length };
        }
        const srcFolder = resolveImapTargetFolder(params.folder || "INBOX", params.oauthProvider);
        const dstFolder = params.action === "trash"
            ? resolveImapTargetFolder("Trash", params.oauthProvider)
            : params.action === "archive"
                ? resolveImapTargetFolder("Archive", params.oauthProvider)
                : params.action === "report_spam"
                    ? resolveImapTargetFolder("Spam", params.oauthProvider)
                    : params.action === "not_spam" || params.action === "restore"
                        ? resolveImapTargetFolder("INBOX", params.oauthProvider)
                        : params.targetFolder
                            ? resolveImapTargetFolder(params.targetFolder, params.oauthProvider)
                            : "";
        const uidSet = cleanUids.join(",");
        return new Promise((resolve) => {
            let buffer = "";
            let resolved = false;
            const startedAfterTls = String(config.security || "").toUpperCase() === "STARTTLS" && config.port !== 993;
            let state = startedAfterTls ? "LOGIN" : "GREETING";
            const xoauthChallengeRef = { sent: false };
            let closeSocket = () => { };
            const finish = (r) => {
                if (resolved)
                    return;
                resolved = true;
                closeSocket();
                resolve(r);
            };
            const sendMutationCmd = (socket) => {
                if (params.action === "mark_read") {
                    state = "CMD_DONE";
                    socket.write(`a003 UID STORE ${uidSet} +FLAGS.SILENT (\\Seen)\r\n`);
                }
                else if (params.action === "mark_unread") {
                    state = "CMD_DONE";
                    socket.write(`a003 UID STORE ${uidSet} -FLAGS.SILENT (\\Seen)\r\n`);
                }
                else if (params.action === "star") {
                    state = "CMD_DONE";
                    socket.write(`a003 UID STORE ${uidSet} +FLAGS.SILENT (\\Flagged)\r\n`);
                }
                else if (params.action === "unstar") {
                    state = "CMD_DONE";
                    socket.write(`a003 UID STORE ${uidSet} -FLAGS.SILENT (\\Flagged)\r\n`);
                }
                else if (params.action === "delete") {
                    state = "DELETE_EXPUNGE";
                    socket.write(`a003 UID STORE ${uidSet} +FLAGS.SILENT (\\Deleted)\r\n`);
                }
                else if (dstFolder) {
                    state = "COPY_OR_MOVE";
                    socket.write(`a003 UID COPY ${uidSet} "${dstFolder}"\r\n`);
                }
                else {
                    finish({ success: false, affected: 0, error: "Unsupported mailbox action" });
                }
            };
            closeSocket = this.openIncomingSocket(config, "IMAP", 15000, (socket) => {
                if (startedAfterTls)
                    socket.write(buildImapLoginCommand(config));
                socket.on("data", (chunk) => {
                    buffer += chunk.toString("utf8");
                    if (state === "GREETING" && buffer.includes("* OK")) {
                        state = "LOGIN";
                        buffer = "";
                        socket.write(buildImapLoginCommand(config));
                    }
                    else if (state === "LOGIN" && buffer.includes("a001 OK")) {
                        state = "SELECT";
                        buffer = "";
                        socket.write(`a002 SELECT "${srcFolder}"\r\n`);
                    }
                    else if (state === "LOGIN" && config.oauthAccessToken && !buffer.includes("a001 NO") && !buffer.includes("a001 BAD")) {
                        acknowledgeXoauthChallengeIfNeeded(buffer, socket, xoauthChallengeRef);
                    }
                    else if (state === "SELECT" && buffer.includes("a002 OK")) {
                        buffer = "";
                        sendMutationCmd(socket);
                    }
                    else if (state === "CMD_DONE" && buffer.includes("a003 OK")) {
                        finish({ success: true, affected: cleanUids.length });
                    }
                    else if (state === "COPY_OR_MOVE" && buffer.includes("a003 OK")) {
                        state = "DELETE_EXPUNGE";
                        buffer = "";
                        socket.write(`a004 UID STORE ${uidSet} +FLAGS.SILENT (\\Deleted)\r\n`);
                    }
                    else if (state === "COPY_OR_MOVE" && (buffer.includes("a003 NO") || buffer.includes("a003 BAD"))) {
                        // Target Trash/Archive folder name might differ on custom IMAP servers; fall back to flagging deleted if Trash
                        if (params.action === "trash") {
                            state = "EXPUNGE_ONLY";
                            buffer = "";
                            socket.write(`a005 UID STORE ${uidSet} +FLAGS.SILENT (\\Deleted)\r\n`);
                        }
                        else {
                            finish({ success: false, affected: 0, error: `Could not move message(s) to ${dstFolder}` });
                        }
                    }
                    else if (state === "DELETE_EXPUNGE" && (buffer.includes("a003 OK") || buffer.includes("a004 OK"))) {
                        state = "EXPUNGE_DONE";
                        buffer = "";
                        socket.write(`a005 UID EXPUNGE ${uidSet}\r\n`);
                    }
                    else if ((state === "EXPUNGE_DONE" || state === "EXPUNGE_ONLY") && (buffer.includes("a005 OK") || buffer.includes("a005 BAD"))) {
                        finish({ success: true, affected: cleanUids.length });
                    }
                    else if (buffer.includes("a001 NO") ||
                        buffer.includes("a001 BAD") ||
                        buffer.includes("a002 NO") ||
                        buffer.includes("a003 NO")) {
                        finish({ success: false, affected: 0, error: "Mail server rejected message update" });
                    }
                });
            }, (errMsg) => finish({ success: false, affected: 0, error: errMsg }));
        });
    }
    static deletePop3Messages(config, uids) {
        return new Promise((resolve) => {
            let buffer = "";
            let resolved = false;
            const startedAfterTls = String(config.security || "").toUpperCase() === "STARTTLS" && config.port !== 995;
            let step = startedAfterTls ? 1 : 0;
            let idx = 0;
            let closeSocket = () => { };
            const finish = (r) => {
                if (resolved)
                    return;
                resolved = true;
                closeSocket();
                resolve(r);
            };
            closeSocket = this.openIncomingSocket(config, "POP3", 12000, (socket) => {
                if (startedAfterTls)
                    socket.write(`USER ${config.user}\r\n`);
                socket.on("data", (chunk) => {
                    buffer += chunk.toString("utf8");
                    if (step === 0 && buffer.includes("+OK")) {
                        step = 1;
                        buffer = "";
                        socket.write(`USER ${config.user}\r\n`);
                    }
                    else if (step === 1 && buffer.includes("+OK")) {
                        step = 2;
                        buffer = "";
                        socket.write(`PASS ${config.pass}\r\n`);
                    }
                    else if (step === 2 && buffer.includes("+OK")) {
                        step = 3;
                        buffer = "";
                        socket.write(`DELE ${uids[idx]}\r\n`);
                    }
                    else if (step === 3 && buffer.includes("+OK")) {
                        idx += 1;
                        buffer = "";
                        if (idx < uids.length) {
                            socket.write(`DELE ${uids[idx]}\r\n`);
                        }
                        else {
                            step = 4;
                            socket.write(`QUIT\r\n`);
                        }
                    }
                    else if (step === 4 && buffer.includes("+OK")) {
                        finish({ success: true, affected: uids.length });
                    }
                    else if (buffer.includes("-ERR")) {
                        finish({ success: false, affected: 0, error: "POP3 delete command failed" });
                    }
                });
            }, (errMsg) => finish({ success: false, affected: 0, error: errMsg }));
        });
    }
    static async manageImapFolder(config, params) {
        if (config.protocol === "POP3") {
            return { success: true };
        }
        const ssrfCheck = await (0, user_email_crypto_service_1.validateHostForSsrf)(config.host);
        if (!ssrfCheck.valid) {
            return { success: false, error: ssrfCheck.reason };
        }
        const safeName = String(params.folderName || "").replace(/[\r\n"]/g, "").trim();
        const safeNew = String(params.newName || "").replace(/[\r\n"]/g, "").trim();
        if (!safeName)
            return { success: false, error: "Folder name is required" };
        if (params.action === "rename" && !safeNew) {
            return { success: false, error: "New folder name is required" };
        }
        return new Promise((resolve) => {
            let buffer = "";
            let resolved = false;
            const startedAfterTls = String(config.security || "").toUpperCase() === "STARTTLS" && config.port !== 993;
            let state = startedAfterTls ? "LOGIN" : "GREETING";
            const xoauthChallengeRef = { sent: false };
            let closeSocket = () => { };
            const finish = (r) => {
                if (resolved)
                    return;
                resolved = true;
                closeSocket();
                resolve(r);
            };
            const sendFolderCmd = (socket) => {
                state = "CMD_DONE";
                if (params.action === "create") {
                    socket.write(`a002 CREATE "${safeName}"\r\n`);
                }
                else if (params.action === "rename") {
                    socket.write(`a002 RENAME "${safeName}" "${safeNew}"\r\n`);
                }
                else {
                    socket.write(`a002 DELETE "${safeName}"\r\n`);
                }
            };
            closeSocket = this.openIncomingSocket(config, "IMAP", 12000, (socket) => {
                if (startedAfterTls)
                    socket.write(buildImapLoginCommand(config));
                socket.on("data", (chunk) => {
                    buffer += chunk.toString("utf8");
                    if (state === "GREETING" && buffer.includes("* OK")) {
                        state = "LOGIN";
                        buffer = "";
                        socket.write(buildImapLoginCommand(config));
                    }
                    else if (state === "LOGIN" && buffer.includes("a001 OK")) {
                        buffer = "";
                        sendFolderCmd(socket);
                    }
                    else if (state === "LOGIN" && config.oauthAccessToken && !buffer.includes("a001 NO") && !buffer.includes("a001 BAD")) {
                        acknowledgeXoauthChallengeIfNeeded(buffer, socket, xoauthChallengeRef);
                    }
                    else if (state === "CMD_DONE" && buffer.includes("a002 OK")) {
                        finish({ success: true });
                    }
                    else if (buffer.includes("a001 NO") ||
                        buffer.includes("a001 BAD") ||
                        buffer.includes("a002 NO") ||
                        buffer.includes("a002 BAD")) {
                        finish({ success: false, error: "Mail server rejected folder operation" });
                    }
                });
            }, (errMsg) => finish({ success: false, error: errMsg }));
        });
    }
}
exports.UserMailClientService = UserMailClientService;
