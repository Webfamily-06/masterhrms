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
            const transporter = nodemailer_1.default.createTransport({
                host: config.host,
                port: config.port,
                secure: isSsl,
                requireTLS: config.security === "STARTTLS",
                auth: {
                    user: config.user,
                    pass: config.pass,
                },
                tls: {
                    rejectUnauthorized: true,
                },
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
     * Send an outbound email through user's personal SMTP configuration
     */
    static async sendSmtp(config, emailData) {
        const ssrfCheck = await (0, user_email_crypto_service_1.validateHostForSsrf)(config.host);
        if (!ssrfCheck.valid) {
            return { success: false, error: ssrfCheck.reason };
        }
        try {
            const isSsl = config.security === "SSL/TLS" || config.port === 465;
            const transporter = nodemailer_1.default.createTransport({
                host: config.host,
                port: config.port,
                secure: isSsl,
                requireTLS: config.security === "STARTTLS",
                auth: {
                    user: config.user,
                    pass: config.pass,
                },
                tls: {
                    rejectUnauthorized: true,
                },
                connectionTimeout: 10000,
                greetingTimeout: 10000,
                socketTimeout: 15000,
            });
            const senderHeader = `"${config.fromName || config.user}" <${config.fromEmail || config.user}>`;
            const toList = Array.isArray(emailData.to) ? emailData.to.join(", ") : emailData.to;
            const info = await transporter.sendMail({
                from: senderHeader,
                to: toList,
                subject: emailData.subject || "No Subject",
                text: emailData.body || "",
                html: emailData.html || `<div style="font-family: sans-serif; line-height: 1.5;">${(emailData.body || "").replace(/\n/g, "<br/>")}</div>`,
                replyTo: emailData.replyTo || config.fromEmail || config.user,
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
            port: config.port,
            timeout: timeoutMs,
            rejectUnauthorized: true,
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
                    servername: config.host,
                    rejectUnauthorized: true,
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
                    const safeUser = config.user.replace(/["\\]/g, "");
                    const safePass = config.pass.replace(/["\\]/g, "");
                    socket.write(`a001 LOGIN "${safeUser}" "${safePass}"\r\n`);
                }
                socket.on("data", (chunk) => {
                    buffer += chunk.toString("utf8");
                    if (!startedAfterTls && buffer.includes("* OK") && !buffer.includes("a001")) {
                        const safeUser = config.user.replace(/["\\]/g, "");
                        const safePass = config.pass.replace(/["\\]/g, "");
                        socket.write(`a001 LOGIN "${safeUser}" "${safePass}"\r\n`);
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
            let step = startedAfterTls ? 1 : 0; // 0 = wait greeting, 1 = sent USER, 2 = sent PASS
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
     * Fetch mailbox messages list
     */
    static async fetchMessages(config, options = {}) {
        const ssrfCheck = await (0, user_email_crypto_service_1.validateHostForSsrf)(config.host);
        if (!ssrfCheck.valid) {
            return { success: false, total: 0, messages: [], error: ssrfCheck.reason };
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
            const folder = options.folder || "INBOX";
            const startedAfterTls = String(config.security || "").toUpperCase() === "STARTTLS" && config.port !== 993;
            let state = startedAfterTls ? "LOGIN" : "GREETING";
            let closeSocket = () => { };
            const finish = (result) => {
                if (resolved)
                    return;
                resolved = true;
                closeSocket();
                resolve(result);
            };
            closeSocket = this.openIncomingSocket(config, "IMAP", 10000, (socket) => {
                if (startedAfterTls) {
                    const safeUser = config.user.replace(/["\\]/g, "");
                    const safePass = config.pass.replace(/["\\]/g, "");
                    socket.write(`a001 LOGIN "${safeUser}" "${safePass}"\r\n`);
                }
                socket.on("data", (chunk) => {
                    buffer += chunk.toString("utf8");
                    if (state === "GREETING" && buffer.includes("* OK")) {
                        state = "LOGIN";
                        buffer = "";
                        const safeUser = config.user.replace(/["\\]/g, "");
                        const safePass = config.pass.replace(/["\\]/g, "");
                        socket.write(`a001 LOGIN "${safeUser}" "${safePass}"\r\n`);
                    }
                    else if (state === "LOGIN" && buffer.includes("a001 OK")) {
                        state = "SELECT";
                        buffer = "";
                        socket.write(`a002 SELECT "${folder}"\r\n`);
                    }
                    else if (state === "SELECT" && buffer.includes("a002 OK")) {
                        const matchExists = buffer.match(/\*\s+(\d+)\s+EXISTS/i);
                        total = matchExists ? parseInt(matchExists[1], 10) : 0;
                        if (total === 0) {
                            return finish({ success: true, total: 0, messages: [] });
                        }
                        state = "FETCH";
                        buffer = "";
                        const fetchStart = Math.max(1, total - (options.limit || 20) + 1);
                        socket.write(`a003 FETCH ${fetchStart}:${total} (UID FLAGS BODY.PEEK[HEADER.FIELDS (SUBJECT FROM TO DATE)])\r\n`);
                    }
                    else if (state === "FETCH" && buffer.includes("a003 OK")) {
                        const chunks = buffer.split(/\*\s+\d+\s+FETCH/gi).slice(1);
                        for (let i = 0; i < chunks.length; i++) {
                            const raw = chunks[i];
                            const uidMatch = raw.match(/UID\s+(\d+)/i);
                            const uid = uidMatch ? uidMatch[1] : String(i + 1);
                            const subjectMatch = raw.match(/Subject:\s*(.*?)(\r?\n[^\s]|$)/is);
                            const fromMatch = raw.match(/From:\s*(.*?)(\r?\n[^\s]|$)/is);
                            const toMatch = raw.match(/To:\s*(.*?)(\r?\n[^\s]|$)/is);
                            const dateMatch = raw.match(/Date:\s*(.*?)(\r?\n[^\s]|$)/is);
                            const unread = !raw.includes("\\Seen");
                            messages.unshift({
                                uid,
                                subject: subjectMatch ? subjectMatch[1].trim() : "(No Subject)",
                                from: fromMatch ? fromMatch[1].trim() : "Unknown Sender",
                                to: toMatch ? toMatch[1].trim() : config.user,
                                date: dateMatch ? new Date(dateMatch[1].trim()).toLocaleDateString() : "Today",
                                unread,
                            });
                        }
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
            const limit = Math.min(30, Math.max(1, options.limit || 20));
            const messages = [];
            let resolved = false;
            let closeSocket = () => { };
            const finish = (result) => {
                if (resolved)
                    return;
                resolved = true;
                closeSocket();
                resolve(result);
            };
            closeSocket = this.openIncomingSocket(config, "POP3", 10000, (socket) => {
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
                        step = 4;
                        currentSeq = total;
                        stopSeq = Math.max(1, total - limit + 1);
                        buffer = "";
                        socket.write(`TOP ${currentSeq} 0\r\n`);
                    }
                    else if (step === 4 && (buffer.includes("\r\n.\r\n") || buffer.includes("\n.\n"))) {
                        const subjectMatch = buffer.match(/Subject:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const fromMatch = buffer.match(/From:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const dateMatch = buffer.match(/Date:\s*(.*?)(\r?\n[^\s]|$)/is);
                        messages.push({
                            uid: String(currentSeq),
                            seqNumber: currentSeq,
                            subject: subjectMatch ? subjectMatch[1].trim() : "(No Subject)",
                            from: fromMatch ? fromMatch[1].trim() : "Sender",
                            to: config.user,
                            date: dateMatch ? new Date(dateMatch[1].trim()).toLocaleDateString() : "Recent",
                            unread: false,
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
     * Fetch a single message detail by UID (supports both IMAP and POP3)
     */
    static async fetchMessageDetail(config, uid, folder = "INBOX") {
        const ssrfCheck = await (0, user_email_crypto_service_1.validateHostForSsrf)(config.host);
        if (!ssrfCheck.valid) {
            return { success: false, error: ssrfCheck.reason };
        }
        if (config.protocol === "POP3") {
            return this.fetchPop3MessageDetail(config, uid);
        }
        return new Promise((resolve) => {
            let buffer = "";
            let resolved = false;
            const startedAfterTls = String(config.security || "").toUpperCase() === "STARTTLS" && config.port !== 993;
            let state = startedAfterTls ? "LOGIN" : "GREETING";
            let closeSocket = () => { };
            const finish = (result) => {
                if (resolved)
                    return;
                resolved = true;
                closeSocket();
                resolve(result);
            };
            closeSocket = this.openIncomingSocket(config, "IMAP", 10000, (socket) => {
                if (startedAfterTls) {
                    const safeUser = config.user.replace(/["\\]/g, "");
                    const safePass = config.pass.replace(/["\\]/g, "");
                    socket.write(`a001 LOGIN "${safeUser}" "${safePass}"\r\n`);
                }
                socket.on("data", (chunk) => {
                    buffer += chunk.toString("utf8");
                    if (state === "GREETING" && buffer.includes("* OK")) {
                        state = "LOGIN";
                        buffer = "";
                        const safeUser = config.user.replace(/["\\]/g, "");
                        const safePass = config.pass.replace(/["\\]/g, "");
                        socket.write(`a001 LOGIN "${safeUser}" "${safePass}"\r\n`);
                    }
                    else if (state === "LOGIN" && buffer.includes("a001 OK")) {
                        state = "SELECT";
                        buffer = "";
                        socket.write(`a002 SELECT "${folder}"\r\n`);
                    }
                    else if (state === "SELECT" && buffer.includes("a002 OK")) {
                        state = "FETCH";
                        buffer = "";
                        socket.write(`a003 UID FETCH ${uid} (BODY.PEEK[])\r\n`);
                    }
                    else if (state === "FETCH" && buffer.includes("a003 OK")) {
                        const subjectMatch = buffer.match(/Subject:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const fromMatch = buffer.match(/From:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const toMatch = buffer.match(/To:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const dateMatch = buffer.match(/Date:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const bodySplit = buffer.split(/\r?\n\r?\n/);
                        const text = bodySplit.length > 1 ? bodySplit.slice(1).join("\n\n").replace(/\r?\na003 OK.*$/i, "").trim() : "No text content.";
                        finish({
                            success: true,
                            message: {
                                uid,
                                subject: subjectMatch ? subjectMatch[1].trim() : "(No Subject)",
                                from: fromMatch ? fromMatch[1].trim() : "Unknown",
                                to: toMatch ? toMatch[1].trim() : config.user,
                                date: dateMatch ? dateMatch[1].trim() : new Date().toISOString(),
                                unread: false,
                                text,
                                html: `<div style="font-family: sans-serif; white-space: pre-wrap;">${text}</div>`,
                            },
                        });
                    }
                });
            }, (errMsg) => finish({ success: false, error: errMsg }));
        });
    }
    static fetchPop3MessageDetail(config, uid) {
        return new Promise((resolve) => {
            let buffer = "";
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
            closeSocket = this.openIncomingSocket(config, "POP3", 10000, (socket) => {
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
                        socket.write(`RETR ${msgNum}\r\n`);
                    }
                    else if (step === 2 && buffer.includes("-ERR")) {
                        finish({ success: false, error: "POP3 authentication failed" });
                    }
                    else if (step === 3 && (buffer.includes("\r\n.\r\n") || buffer.includes("\n.\n"))) {
                        const subjectMatch = buffer.match(/Subject:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const fromMatch = buffer.match(/From:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const toMatch = buffer.match(/To:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const dateMatch = buffer.match(/Date:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const bodySplit = buffer.split(/\r?\n\r?\n/);
                        const text = bodySplit.length > 1
                            ? bodySplit.slice(1).join("\n\n").replace(/\r?\n\.\r?\n?$/, "").trim()
                            : "No text content.";
                        finish({
                            success: true,
                            message: {
                                uid: String(msgNum),
                                subject: subjectMatch ? subjectMatch[1].trim() : "(No Subject)",
                                from: fromMatch ? fromMatch[1].trim() : "Unknown",
                                to: toMatch ? toMatch[1].trim() : config.user,
                                date: dateMatch ? dateMatch[1].trim() : new Date().toISOString(),
                                unread: false,
                                text,
                                html: `<div style="font-family: sans-serif; white-space: pre-wrap;">${text}</div>`,
                            },
                        });
                    }
                });
            }, (errMsg) => finish({ success: false, error: errMsg }));
        });
    }
}
exports.UserMailClientService = UserMailClientService;
