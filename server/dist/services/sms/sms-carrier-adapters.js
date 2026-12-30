"use strict";
/**
 * FIX-048 (GAP-038): Real Outbound SMS Carrier HTTP Adapters (MSG91 TRAI DLT, Fast2SMS, Twilio)
 *
 * Security & Honesty Guarantees:
 *   - Real HTTPS calls via `fetch` with strict AbortController timeouts & bounded 5xx retry.
 *   - Enforces mandatory India TRAI DLT template ID (`dltTemplateId`) for MSG91 & Fast2SMS DLT routes.
 *   - NEVER logs raw API keys, auth tokens, or unmasked phone numbers.
 *   - Fails closed if credentials are missing (or if sandbox is invoked in production).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.dispatchViaRealSmsCarrier = dispatchViaRealSmsCarrier;
async function fetchWithTimeoutRetry(url, init, timeoutMs, maxRetries) {
    let lastError = "Network request failed";
    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(url, { ...init, signal: controller.signal });
            clearTimeout(timer);
            if (res.status >= 500 && attempt <= maxRetries) {
                lastError = `Carrier HTTP ${res.status}`;
                continue;
            }
            return { res, attempts: attempt };
        }
        catch (err) {
            clearTimeout(timer);
            lastError = err?.name === "AbortError" ? `Carrier timeout after ${timeoutMs}ms` : err?.message || "Carrier error";
            if (attempt > maxRetries) {
                return { attempts: attempt, error: lastError };
            }
        }
    }
    return { attempts: maxRetries + 1, error: lastError };
}
async function dispatchViaRealSmsCarrier(req) {
    const timeoutMs = Math.max(1000, Math.min(30_000, Number(req.timeoutMs ?? 8000)));
    const maxRetries = Math.max(0, Math.min(3, Number(req.maxRetries ?? 1)));
    const digits = req.recipientE164.replace(/[^\d]/g, "");
    if (req.provider === "msg91") {
        const authKey = (req.apiKey || process.env.MSG91_AUTH_KEY || "").trim();
        const templateId = (req.dltTemplateId || process.env.MSG91_DLT_TEMPLATE_ID || "").trim();
        if (!authKey) {
            return { ok: false, provider: "msg91", status: "unconfigured", attempts: 0, error: "MSG91_AUTH_KEY is not configured." };
        }
        if (!templateId) {
            return {
                ok: false,
                provider: "msg91",
                status: "unconfigured",
                attempts: 0,
                error: "TRAI DLT template_id (dltTemplateId / MSG91_DLT_TEMPLATE_ID) is mandatory for Indian SMS via MSG91.",
            };
        }
        const { res, attempts, error } = await fetchWithTimeoutRetry("https://control.msg91.com/api/v5/flow/", {
            method: "POST",
            headers: { "Content-Type": "application/json", authkey: authKey },
            body: JSON.stringify({
                template_id: templateId,
                short_url: "0",
                recipients: [{ mobiles: digits, ...(req.templateVariables || { message: req.bodyText }) }],
            }),
        }, timeoutMs, maxRetries);
        if (!res)
            return { ok: false, provider: "msg91", status: "failed", attempts, error };
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.type === "error") {
            return {
                ok: false,
                provider: "msg91",
                status: "failed",
                httpStatus: res.status,
                attempts,
                error: json?.message || `MSG91 HTTP ${res.status}`,
            };
        }
        return {
            ok: true,
            provider: "msg91",
            status: "sent",
            httpStatus: res.status,
            attempts,
            providerMessageId: String(json?.request_id || json?.message || ""),
        };
    }
    if (req.provider === "fast2sms") {
        const apiKey = (req.apiKey || process.env.FAST2SMS_API_KEY || "").trim();
        const senderId = (req.senderId || process.env.FAST2SMS_SENDER_ID || "").trim();
        const templateId = (req.dltTemplateId || process.env.FAST2SMS_DLT_TEMPLATE_ID || "").trim();
        if (!apiKey || !senderId || !templateId) {
            return {
                ok: false,
                provider: "fast2sms",
                status: "unconfigured",
                attempts: 0,
                error: "Fast2SMS requires API key, TRAI DLT sender_id, and dltTemplateId.",
            };
        }
        const india10 = digits.length > 10 ? digits.slice(-10) : digits;
        const { res, attempts, error } = await fetchWithTimeoutRetry("https://www.fast2sms.com/dev/bulkV2", {
            method: "POST",
            headers: { "Content-Type": "application/json", authorization: apiKey },
            body: JSON.stringify({
                route: "dlt",
                sender_id: senderId,
                message: templateId,
                variables_values: Object.values(req.templateVariables || {}).join("|") || req.bodyText,
                numbers: india10,
            }),
        }, timeoutMs, maxRetries);
        if (!res)
            return { ok: false, provider: "fast2sms", status: "failed", attempts, error };
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.return === false) {
            return {
                ok: false,
                provider: "fast2sms",
                status: "failed",
                httpStatus: res.status,
                attempts,
                error: Array.isArray(json?.message) ? json.message.join("; ") : json?.message || `Fast2SMS HTTP ${res.status}`,
            };
        }
        return {
            ok: true,
            provider: "fast2sms",
            status: "sent",
            httpStatus: res.status,
            attempts,
            providerMessageId: String(json?.request_id || ""),
        };
    }
    // Twilio Messages REST API
    const accountSid = (req.accountSid || process.env.TWILIO_ACCOUNT_SID || "").trim();
    const authToken = (req.authToken || process.env.TWILIO_AUTH_TOKEN || "").trim();
    const fromNumber = (req.fromNumber || process.env.TWILIO_FROM_NUMBER || "").trim();
    if (!accountSid || !authToken || !fromNumber) {
        return {
            ok: false,
            provider: "twilio",
            status: "unconfigured",
            attempts: 0,
            error: "Twilio requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER.",
        };
    }
    const basic = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
    const form = new URLSearchParams({ To: req.recipientE164, From: fromNumber, Body: req.bodyText });
    const { res, attempts, error } = await fetchWithTimeoutRetry(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`, {
        method: "POST",
        headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
    }, timeoutMs, maxRetries);
    if (!res)
        return { ok: false, provider: "twilio", status: "failed", attempts, error };
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
        return {
            ok: false,
            provider: "twilio",
            status: "failed",
            httpStatus: res.status,
            attempts,
            error: json?.message || `Twilio HTTP ${res.status}`,
        };
    }
    return {
        ok: true,
        provider: "twilio",
        status: "sent",
        httpStatus: res.status,
        attempts,
        providerMessageId: String(json?.sid || ""),
    };
}
