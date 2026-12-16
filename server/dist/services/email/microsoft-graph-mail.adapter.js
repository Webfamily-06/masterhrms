"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MicrosoftGraphMailAdapter = exports.OAUTH_SECRET_PREFIX = void 0;
exports.encodeOAuthPayload = encodeOAuthPayload;
exports.parseOAuthPayload = parseOAuthPayload;
exports.normalizeGraphFolderKey = normalizeGraphFolderKey;
exports.mapRequestedFolderToWellKnown = mapRequestedFolderToWellKnown;
exports.inspectGraphAccessToken = inspectGraphAccessToken;
exports.isExtGuestProfile = isExtGuestProfile;
const prisma_1 = require("../../prisma");
const user_email_crypto_service_1 = require("./user-email-crypto.service");
const mail_status_types_1 = require("./mail-status.types");
const GRAPH_BASE_URL = "https://graph.microsoft.com/v1.0";
const MS_OAUTH_SCOPES = "offline_access User.Read Mail.Read Mail.ReadWrite Mail.Send";
const GRAPH_AUDIENCES = new Set(["00000003-0000-0000-c000-000000000000", "https://graph.microsoft.com"]);
const TOKEN_REFRESH_SKEW_MS = 120_000;
const CONSUMERS_TENANT_GUID = "9188040d-6c67-4c5b-b112-36a304b66dad";
exports.OAUTH_SECRET_PREFIX = "__masterhrms_oauth__:";
function encodeOAuthPayload(payload) {
    return `${exports.OAUTH_SECRET_PREFIX}${JSON.stringify(payload)}`;
}
function parseOAuthPayload(raw) {
    if (!raw || typeof raw !== "string" || !raw.startsWith(exports.OAUTH_SECRET_PREFIX)) {
        return null;
    }
    try {
        const parsed = JSON.parse(raw.slice(exports.OAUTH_SECRET_PREFIX.length));
        if (parsed && parsed.v === 1 && parsed.provider && parsed.accessToken) {
            return parsed;
        }
    }
    catch { }
    return null;
}
const inFlightRefreshes = new Map();
function normalizeGraphFolderKey(folder) {
    const wk = String(folder.wellKnownName || "").toLowerCase().trim();
    if (wk === "inbox")
        return "INBOX";
    if (wk === "sentitems")
        return "Sent";
    if (wk === "drafts")
        return "Drafts";
    if (wk === "deleteditems")
        return "Trash";
    if (wk === "junkemail")
        return "Spam";
    if (wk === "archive")
        return "Archive";
    const name = String(folder.displayName || "").trim();
    const up = name.toUpperCase();
    if (up === "INBOX")
        return "INBOX";
    if (up === "SENT ITEMS" || up === "SENT")
        return "Sent";
    if (up === "DRAFTS")
        return "Drafts";
    if (up === "DELETED ITEMS" || up === "TRASH")
        return "Trash";
    if (up === "JUNK EMAIL" || up === "SPAM")
        return "Spam";
    if (up === "ARCHIVE")
        return "Archive";
    return name || String(folder.id || "INBOX");
}
function mapRequestedFolderToWellKnown(requestedFolder) {
    const upper = String(requestedFolder || "INBOX").toUpperCase().trim();
    if (upper === "INBOX")
        return "inbox";
    if (upper.includes("SENT"))
        return "sentitems";
    if (upper.includes("DRAFT"))
        return "drafts";
    if (upper.includes("TRASH") || upper.includes("DELETED"))
        return "deleteditems";
    if (upper.includes("JUNK") || upper.includes("SPAM"))
        return "junkemail";
    if (upper.includes("ARCHIVE"))
        return "archive";
    return requestedFolder;
}
function inspectGraphAccessToken(accessToken, storedScope) {
    const scopeSet = new Set(String(storedScope || "")
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean));
    const parts = String(accessToken || "").split(".");
    if (parts.length !== 3) {
        // Consumer MSA tokens can be opaque compact tickets rather than JWTs
        const scpList = Array.from(scopeSet);
        const upperScp = scpList.map((s) => s.toLowerCase());
        return {
            isJwt: false,
            scp: scpList,
            roles: [],
            isAudienceValid: true,
            hasMailReadScope: upperScp.length === 0 || upperScp.some((s) => s.includes("mail.read")),
            hasMailSendScope: upperScp.length === 0 || upperScp.some((s) => s.includes("mail.send")),
            isExtGuestUpn: false,
        };
    }
    try {
        const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
        const claimScopes = String(claims?.scp || "")
            .split(/[\s,]+/)
            .map((s) => s.trim())
            .filter(Boolean);
        for (const s of claimScopes)
            scopeSet.add(s);
        const scp = Array.from(scopeSet);
        const upperScp = scp.map((s) => s.toLowerCase());
        const aud = typeof claims?.aud === "string" ? claims.aud : undefined;
        const isAudienceValid = !aud ||
            GRAPH_AUDIENCES.has(aud) ||
            aud.toLowerCase().startsWith("https://graph.microsoft.com");
        const upn = typeof claims?.upn === "string" ? claims.upn : undefined;
        const uniqueName = typeof claims?.unique_name === "string" ? claims.unique_name : undefined;
        const expMs = typeof claims?.exp === "number" ? claims.exp * 1000 : undefined;
        return {
            isJwt: true,
            aud,
            iss: typeof claims?.iss === "string" ? claims.iss : undefined,
            tid: typeof claims?.tid === "string" ? claims.tid : undefined,
            oid: typeof claims?.oid === "string" ? claims.oid : undefined,
            sub: typeof claims?.sub === "string" ? claims.sub : undefined,
            upn,
            uniqueName,
            email: typeof claims?.email === "string" ? claims.email.toLowerCase() : undefined,
            scp,
            roles: Array.isArray(claims?.roles) ? claims.roles : [],
            appid: typeof claims?.appid === "string" ? claims.appid : undefined,
            expMs,
            expIso: expMs ? new Date(expMs).toISOString() : undefined,
            isAudienceValid,
            hasMailReadScope: upperScp.some((s) => s === "mail.read" || s === "mail.readwrite" || s.endsWith("/mail.read") || s.endsWith("/mail.readwrite")),
            hasMailSendScope: upperScp.some((s) => s === "mail.send" || s.endsWith("/mail.send")),
            isExtGuestUpn: Boolean((upn && /#ext#@/i.test(upn)) || (uniqueName && /^live\.com#/i.test(uniqueName))),
        };
    }
    catch {
        return {
            isJwt: false,
            scp: Array.from(scopeSet),
            roles: [],
            isAudienceValid: true,
            hasMailReadScope: true,
            hasMailSendScope: true,
            isExtGuestUpn: false,
        };
    }
}
function isExtGuestProfile(meProfile, tokenMeta) {
    const upn = String(meProfile?.userPrincipalName || tokenMeta?.upn || "");
    if (/#ext#@/i.test(upn) && !meProfile?.mail) {
        return true;
    }
    if (tokenMeta?.uniqueName &&
        /^live\.com#/i.test(tokenMeta.uniqueName) &&
        tokenMeta?.tid &&
        tokenMeta.tid.toLowerCase() !== CONSUMERS_TENANT_GUID &&
        !meProfile?.mail) {
        return true;
    }
    return false;
}
class MicrosoftGraphMailAdapter {
    static parseGraphErrorResponse(res, requestUrl, bodyText, opts) {
        let parsedJson = null;
        try {
            parsedJson = bodyText ? JSON.parse(bodyText) : null;
        }
        catch { }
        const status = res.status;
        const requestId = res.headers?.get("request-id") ||
            parsedJson?.error?.innerError?.["request-id"] ||
            undefined;
        const clientRequestId = res.headers?.get("client-request-id") ||
            parsedJson?.error?.innerError?.["client-request-id"] ||
            undefined;
        const timestamp = parsedJson?.error?.innerError?.date ||
            res.headers?.get("date") ||
            new Date().toISOString();
        const diagnostics = res.headers?.get("x-ms-ags-diagnostic") || undefined;
        const rawWwwAuth = res.headers?.get("www-authenticate") || undefined;
        const wwwAuthenticate = rawWwwAuth ? (0, mail_status_types_1.redactSensitiveText)(rawWwwAuth) : undefined;
        const cleanUrl = requestUrl.split("?")[0];
        const graphCode = String(parsedJson?.error?.code || "").trim();
        const graphMsg = (0, mail_status_types_1.redactSensitiveText)(String(parsedJson?.error?.message || ""));
        let errorCode = graphCode || `GRAPH_HTTP_${status}`;
        let message = graphMsg || `Microsoft Graph error (${status})`;
        let classification = "SYNC_FAILED";
        let requiresReauth = false;
        let authExpired = false;
        if (status === 401) {
            if (opts?.isExtGuest) {
                errorCode = graphCode || "MICROSOFT_EXT_GUEST_NO_MAILBOX";
                message =
                    `Microsoft Graph HTTP 401 Unauthorized: Signed-in account resolved as an external B2B guest (#EXT#) inside Entra tenant ` +
                        `${opts?.tenantId || "unknown"} without an Exchange Online mailbox. Reconnect via Microsoft 'common' authority using a personal Outlook.com or licensed Microsoft 365 account.` +
                        (requestId ? ` (request-id: ${requestId})` : "");
                classification = "REAUTH_REQUIRED";
                requiresReauth = true;
            }
            else if (!bodyText && !graphMsg) {
                errorCode = graphCode || "GRAPH_UNAUTHORIZED_EMPTY_BODY";
                message =
                    `Microsoft Graph HTTP 401 Unauthorized (empty Exchange Online response). Your mailbox may lack an active Exchange Online license/session or requires re-authentication.` +
                        (requestId ? ` (request-id: ${requestId})` : "");
                classification = opts?.tokenExpired ? "AUTH_EXPIRED" : "REAUTH_REQUIRED";
                requiresReauth = !opts?.tokenExpired;
                authExpired = Boolean(opts?.tokenExpired);
            }
            else {
                errorCode = graphCode || "InvalidAuthenticationToken";
                message = `Microsoft Graph HTTP 401 (${errorCode}): ${graphMsg || "Authentication rejected."}` +
                    (requestId ? ` (request-id: ${requestId})` : "");
                classification = "AUTH_EXPIRED";
                authExpired = true;
                requiresReauth = true;
            }
        }
        else if (status === 403) {
            errorCode = graphCode || "ErrorAccessDenied";
            message =
                `Microsoft Graph HTTP 403 (${errorCode}): ${graphMsg || "Missing delegated mail permissions (Mail.Read / Mail.ReadWrite / Mail.Send) or admin consent required."}` +
                    (requestId ? ` (request-id: ${requestId})` : "");
            classification = "REAUTH_REQUIRED";
            requiresReauth = true;
        }
        else if (status === 404 &&
            /MailboxNotEnabledForRESTAPI|ResourceNotFound|ErrorNonExistentMailbox|MailboxNotHostedInExchangeOnline/i.test(`${graphCode} ${graphMsg}`)) {
            errorCode = graphCode || "MailboxNotEnabledForRESTAPI";
            message =
                `Microsoft Graph HTTP 404 (${errorCode}): ${graphMsg || "No active Exchange Online / Outlook mailbox found for this identity."}` +
                    (requestId ? ` (request-id: ${requestId})` : "");
            classification = "REAUTH_REQUIRED";
            requiresReauth = true;
        }
        else {
            message = `Microsoft Graph HTTP ${status} (${errorCode}): ${graphMsg || "Request failed."}` +
                (requestId ? ` (request-id: ${requestId})` : "");
        }
        console.error("[MicrosoftGraphMailAdapter] Graph API failure", {
            status,
            errorCode,
            requestUrl: cleanUrl,
            requestId,
            clientRequestId,
            timestamp,
            diagnostics,
            classification,
        });
        return {
            status,
            errorCode,
            message,
            requestUrl: cleanUrl,
            requestId,
            clientRequestId,
            timestamp,
            diagnostics,
            wwwAuthenticate,
            classification,
            requiresReauth,
            authExpired,
        };
    }
    static async persistAccountState(accountId, data) {
        if (!accountId || typeof prisma_1.rawPrisma?.userEmailAccount?.update !== "function") {
            return;
        }
        await prisma_1.rawPrisma.userEmailAccount.update({
            where: { id: accountId },
            data,
        });
    }
    static async persistAuthFailure(accountId, opts) {
        const safeMsg = (0, mail_status_types_1.redactSensitiveText)(opts.message);
        await this.persistAccountState(accountId, {
            status: opts.status,
            statusMessage: safeMsg.slice(0, 1000),
            lastErrorCode: String(opts.errorCode || "GRAPH_AUTH_ERROR").slice(0, 120),
            lastErrorDetail: safeMsg,
            lastErrorRequestId: opts.requestId ? String(opts.requestId).slice(0, 120) : null,
            lastErrorAt: new Date(),
        }).catch((err) => {
            console.error("[MicrosoftGraphMailAdapter] Failed to persist account auth failure:", err?.message);
        });
    }
    static isPayloadExpired(payload, nowMs = Date.now()) {
        if (!payload.expiresAt || !Number.isFinite(payload.expiresAt))
            return true;
        if (payload.expiresAt - TOKEN_REFRESH_SKEW_MS <= nowMs)
            return true;
        const tokenMeta = inspectGraphAccessToken(payload.accessToken, payload.scope);
        if (tokenMeta.expMs && tokenMeta.expMs - TOKEN_REFRESH_SKEW_MS <= nowMs) {
            return true;
        }
        return false;
    }
    /**
     * Single-flight expiration-aware token resolver & rotator for Microsoft Graph.
     * Deduplicates concurrent refreshes for the same accountId and atomically persists rotated refresh tokens.
     */
    static async ensureValidToken(acc, currentPayload, getCredentials, options = {}) {
        const accountId = String(acc?.id || "");
        const shouldRefresh = options.forceRefresh || this.isPayloadExpired(currentPayload);
        if (!shouldRefresh) {
            return { ok: true, payload: currentPayload };
        }
        if (accountId && inFlightRefreshes.has(accountId)) {
            return inFlightRefreshes.get(accountId);
        }
        const runRefresh = (async () => {
            let workingPayload = currentPayload;
            // Re-read DB row in case a parallel request/instance already rotated this token moments ago
            if (accountId && !options.bypassDbReload && typeof prisma_1.rawPrisma?.userEmailAccount?.findUnique === "function") {
                try {
                    const freshRow = await prisma_1.rawPrisma.userEmailAccount.findUnique({
                        where: { id: accountId },
                        select: {
                            id: true,
                            incomingPassCipher: true,
                            incomingPassIv: true,
                            incomingPassAuthTag: true,
                            authority: true,
                        },
                    });
                    if (freshRow?.incomingPassCipher && freshRow?.incomingPassIv && freshRow?.incomingPassAuthTag) {
                        const plain = (0, user_email_crypto_service_1.decryptEmailSecret)({
                            ciphertext: freshRow.incomingPassCipher,
                            iv: freshRow.incomingPassIv,
                            authTag: freshRow.incomingPassAuthTag,
                        });
                        const freshParsed = parseOAuthPayload(plain);
                        if (freshParsed) {
                            if (!options.forceRefresh && !this.isPayloadExpired(freshParsed)) {
                                return { ok: true, payload: freshParsed };
                            }
                            // Pick whichever refresh token looks newer if DB already rotated it
                            if (freshParsed.refreshToken && freshParsed.expiresAt >= (workingPayload.expiresAt || 0)) {
                                workingPayload = {
                                    ...freshParsed,
                                    authority: freshParsed.authority || freshRow.authority || workingPayload.authority,
                                };
                            }
                        }
                    }
                }
                catch { }
            }
            if (!workingPayload.refreshToken) {
                const msg = "Microsoft access token expired and no refresh token is stored. Please reconnect your Microsoft mailbox.";
                if (accountId) {
                    await this.persistAuthFailure(accountId, {
                        status: "REAUTH_REQUIRED",
                        errorCode: "NO_REFRESH_TOKEN",
                        message: msg,
                    });
                }
                return {
                    ok: false,
                    classification: "REAUTH_REQUIRED",
                    errorCode: "NO_REFRESH_TOKEN",
                    message: msg,
                };
            }
            const creds = await getCredentials();
            if (!creds.configured) {
                const msg = "Microsoft Mail OAuth client credentials are missing in Platform Settings.";
                if (accountId) {
                    await this.persistAuthFailure(accountId, {
                        status: "SYNC_FAILED",
                        errorCode: "OAUTH_APP_NOT_CONFIGURED",
                        message: msg,
                    });
                }
                return {
                    ok: false,
                    classification: "SYNC_FAILED",
                    errorCode: "OAUTH_APP_NOT_CONFIGURED",
                    message: msg,
                };
            }
            const authority = workingPayload.authority || acc?.authority || creds.microsoftMailTenantId || "common";
            const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(authority)}/oauth2/v2.0/token`;
            let res;
            let tokenJson = {};
            try {
                res = await fetch(tokenUrl, {
                    method: "POST",
                    headers: { "Content-Type": "application/x-www-form-urlencoded" },
                    body: new URLSearchParams({
                        client_id: creds.clientId,
                        client_secret: creds.clientSecret,
                        refresh_token: workingPayload.refreshToken,
                        grant_type: "refresh_token",
                        scope: workingPayload.scope || MS_OAUTH_SCOPES,
                    }),
                });
                tokenJson = await res.json().catch(() => ({}));
            }
            catch (err) {
                const msg = `Network error refreshing Microsoft token: ${err?.message || "request failed"}`;
                if (accountId) {
                    await this.persistAuthFailure(accountId, {
                        status: "SYNC_FAILED",
                        errorCode: "TOKEN_REFRESH_NETWORK_ERROR",
                        message: msg,
                    });
                }
                return {
                    ok: false,
                    classification: "SYNC_FAILED",
                    errorCode: "TOKEN_REFRESH_NETWORK_ERROR",
                    message: msg,
                };
            }
            if (!res.ok || !tokenJson?.access_token) {
                const oauthErr = String(tokenJson?.error || `HTTP_${res.status}`);
                const oauthDesc = (0, mail_status_types_1.redactSensitiveText)(String(tokenJson?.error_description || "Microsoft token refresh failed."));
                const errorCodes = Array.isArray(tokenJson?.error_codes) ? tokenJson.error_codes.map(String) : [];
                const correlationId = tokenJson?.correlation_id ? String(tokenJson.correlation_id) : undefined;
                const timestamp = tokenJson?.timestamp ? String(tokenJson.timestamp) : new Date().toISOString();
                const isRevokedOrConsentNeeded = oauthErr === "invalid_grant" ||
                    errorCodes.some((c) => ["70008", "700082", "50173", "65001", "50076", "50079", "70000"].includes(c)) ||
                    /revoked|expired.*refresh|interaction_required|AADSTS(70008|700082|50173|65001|50076|50079|70000)/i.test(oauthDesc);
                const classification = isRevokedOrConsentNeeded
                    ? "REAUTH_REQUIRED"
                    : oauthErr === "invalid_client"
                        ? "SYNC_FAILED"
                        : "AUTH_EXPIRED";
                const errorCode = errorCodes.length > 0 ? `AADSTS${errorCodes[0]}` : oauthErr;
                const message = `Microsoft token refresh rejected (${errorCode}): ${oauthDesc}` +
                    (correlationId ? ` [correlation_id: ${correlationId}]` : "");
                console.error("[MicrosoftGraphMailAdapter] Token refresh failed", {
                    accountId,
                    authority,
                    errorCode,
                    classification,
                    correlationId,
                    timestamp,
                });
                if (accountId) {
                    await this.persistAuthFailure(accountId, {
                        status: classification,
                        errorCode,
                        message,
                        requestId: correlationId,
                    });
                }
                return {
                    ok: false,
                    classification,
                    errorCode,
                    message,
                    correlationId,
                    timestamp,
                };
            }
            const expiresAt = Date.now() + Number(tokenJson.expires_in || 3600) * 1000;
            const newScope = tokenJson.scope ? String(tokenJson.scope) : workingPayload.scope || MS_OAUTH_SCOPES;
            const meta = inspectGraphAccessToken(String(tokenJson.access_token), newScope);
            const rotatedPayload = {
                ...workingPayload,
                authority,
                scope: newScope,
                subjectId: meta.oid || meta.sub || workingPayload.subjectId,
                verifiedEmail: workingPayload.verifiedEmail || meta.email,
                accessToken: String(tokenJson.access_token),
                refreshToken: tokenJson.refresh_token ? String(tokenJson.refresh_token) : workingPayload.refreshToken,
                expiresAt,
            };
            const encrypted = (0, user_email_crypto_service_1.encryptEmailSecret)(encodeOAuthPayload(rotatedPayload));
            if (accountId) {
                await this.persistAccountState(accountId, {
                    incomingPassCipher: encrypted.ciphertext,
                    incomingPassIv: encrypted.iv,
                    incomingPassAuthTag: encrypted.authTag,
                    smtpPassCipher: encrypted.ciphertext,
                    smtpPassIv: encrypted.iv,
                    smtpPassAuthTag: encrypted.authTag,
                    authority,
                    grantedScopes: newScope,
                    tokenExpiresAt: new Date(expiresAt),
                    lastErrorCode: null,
                    lastErrorDetail: null,
                    lastErrorRequestId: null,
                    lastErrorAt: null,
                });
            }
            return { ok: true, payload: rotatedPayload };
        })();
        if (accountId) {
            inFlightRefreshes.set(accountId, runRefresh);
        }
        try {
            return await runRefresh;
        }
        finally {
            if (accountId && inFlightRefreshes.get(accountId) === runRefresh) {
                inFlightRefreshes.delete(accountId);
            }
        }
    }
    /**
     * Executes a Microsoft Graph request with:
     * 1. Pre-flight expiry refresh
     * 2. Transient 429/5xx retry with backoff
     * 3. Single reactive force-refresh retry on HTTP 401
     * 4. Detailed Graph error capture & DB state persistence on failure
     */
    static async graphRequest(params) {
        const accountId = String(params.acc?.id || "");
        const delays = params.retryDelaysMs || [250, 700];
        const preflight = await this.ensureValidToken(params.acc, params.payload, params.getCredentials);
        if (!preflight.ok || !preflight.payload) {
            return {
                ok: false,
                status: 401,
                payload: params.payload,
                diagnostic: {
                    status: 401,
                    errorCode: preflight.errorCode || "AUTH_EXPIRED",
                    message: preflight.message || "Microsoft OAuth token refresh failed.",
                    requestUrl: params.url.split("?")[0],
                    clientRequestId: preflight.correlationId,
                    timestamp: preflight.timestamp || new Date().toISOString(),
                    classification: preflight.classification || "REAUTH_REQUIRED",
                    requiresReauth: preflight.classification !== "SYNC_FAILED",
                    authExpired: preflight.classification === "AUTH_EXPIRED",
                },
            };
        }
        let activePayload = preflight.payload;
        let refreshedAfter401 = false;
        for (let attempt = 0; attempt <= delays.length; attempt++) {
            const tokenMeta = inspectGraphAccessToken(activePayload.accessToken, activePayload.scope);
            const isExtGuest = isExtGuestProfile({ userPrincipalName: params.acc?.email }, tokenMeta) || tokenMeta.isExtGuestUpn;
            const res = await fetch(params.url, {
                method: params.method || "GET",
                headers: {
                    ...(params.headers || {}),
                    Authorization: `Bearer ${activePayload.accessToken}`,
                },
                body: params.body,
            });
            if (res.ok) {
                const text = await res.text().catch(() => "");
                let data = {};
                try {
                    data = text ? JSON.parse(text) : {};
                }
                catch { }
                return { ok: true, status: res.status, res, data, payload: activePayload };
            }
            if (res.status === 401 && !refreshedAfter401) {
                refreshedAfter401 = true;
                const forced = await this.ensureValidToken(params.acc, activePayload, params.getCredentials, {
                    forceRefresh: true,
                    bypassDbReload: true,
                });
                if (forced.ok && forced.payload) {
                    activePayload = forced.payload;
                    continue;
                }
                const diag = {
                    status: 401,
                    errorCode: forced.errorCode || "InvalidAuthenticationToken",
                    message: forced.message || "Microsoft Graph returned 401 and token refresh failed.",
                    requestUrl: params.url.split("?")[0],
                    clientRequestId: forced.correlationId,
                    timestamp: forced.timestamp || new Date().toISOString(),
                    classification: forced.classification || "REAUTH_REQUIRED",
                    requiresReauth: true,
                    authExpired: forced.classification === "AUTH_EXPIRED",
                };
                return { ok: false, status: 401, payload: activePayload, diagnostic: diag };
            }
            if ([429, 502, 503, 504].includes(res.status) && attempt < delays.length) {
                const retryAfterSec = Number(res.headers?.get("retry-after") || "0");
                const waitMs = retryAfterSec > 0 ? Math.min(3000, retryAfterSec * 1000) : delays[attempt];
                if (waitMs > 0) {
                    await new Promise((r) => setTimeout(r, waitMs));
                }
                continue;
            }
            const errText = await res.text().catch(() => "");
            const diagnostic = this.parseGraphErrorResponse(res, params.url, errText, {
                isExtGuest,
                tenantId: tokenMeta.tid || activePayload.authority,
                tokenExpired: refreshedAfter401,
            });
            if (accountId && (res.status === 401 || res.status === 403 || diagnostic.requiresReauth)) {
                await this.persistAuthFailure(accountId, {
                    status: diagnostic.classification,
                    errorCode: diagnostic.errorCode,
                    message: diagnostic.message,
                    requestId: diagnostic.requestId || diagnostic.clientRequestId,
                });
            }
            return { ok: false, status: res.status, res, payload: activePayload, diagnostic };
        }
        return {
            ok: false,
            status: 502,
            payload: activePayload,
            diagnostic: {
                status: 502,
                errorCode: "GRAPH_RETRY_EXHAUSTED",
                message: "Microsoft Graph request exhausted retries.",
                requestUrl: params.url.split("?")[0],
                timestamp: new Date().toISOString(),
                classification: "SYNC_FAILED",
                requiresReauth: false,
                authExpired: false,
            },
        };
    }
    /**
     * Real Microsoft Graph authentication, scope, identity, and mailbox verification.
     * CONNECTED is ONLY valid when BOTH /me and /me/mailFolders/inbox succeed.
     */
    static async verifyConnection(params) {
        let activePayload = params.payload;
        const tokenMeta = inspectGraphAccessToken(activePayload.accessToken, activePayload.scope);
        if (!tokenMeta.isAudienceValid) {
            const msg = `Invalid token audience '${tokenMeta.aud}' for Microsoft Graph. Reconnect Microsoft OAuth with Graph mail scopes.`;
            return {
                success: false,
                status: "REAUTH_REQUIRED",
                message: "Invalid Microsoft Graph token audience",
                error: msg,
                errorCode: "INVALID_TOKEN_AUDIENCE",
                payload: activePayload,
            };
        }
        if (!tokenMeta.hasMailReadScope) {
            const msg = "Microsoft OAuth token is missing required Mail.Read delegated permission. Grant Mail.Read / Mail.ReadWrite consent and reconnect.";
            return {
                success: false,
                status: "REAUTH_REQUIRED",
                message: "Missing Microsoft Graph Mail.Read permission",
                error: msg,
                errorCode: "MISSING_MAIL_READ_SCOPE",
                payload: activePayload,
            };
        }
        if (params.requireSendPermission && !tokenMeta.hasMailSendScope) {
            const msg = "Microsoft OAuth token is missing required Mail.Send delegated permission. Grant Mail.Send consent and reconnect.";
            return {
                success: false,
                status: "REAUTH_REQUIRED",
                message: "Missing Microsoft Graph Mail.Send permission",
                error: msg,
                errorCode: "MISSING_MAIL_SEND_SCOPE",
                payload: activePayload,
            };
        }
        const accStub = params.acc || { id: "", authority: activePayload.authority, email: params.expectedEmail || "" };
        const meCall = await this.graphRequest({
            acc: accStub,
            payload: activePayload,
            url: `${GRAPH_BASE_URL}/me?$select=id,displayName,mail,userPrincipalName,userType,otherMails`,
            getCredentials: params.getCredentials,
            retryDelaysMs: params.retryDelaysMs,
        });
        activePayload = meCall.payload;
        if (!meCall.ok) {
            const diag = meCall.diagnostic;
            return {
                success: false,
                status: diag.classification,
                message: "Microsoft Graph identity check failed",
                error: diag.message,
                errorCode: diag.errorCode,
                diagnostic: diag,
                payload: activePayload,
            };
        }
        const me = meCall.data || {};
        const meExtGuest = isExtGuestProfile(me, tokenMeta);
        const resolvedEmail = String(me.mail ||
            (!meExtGuest ? me.userPrincipalName : "") ||
            me.otherMails?.[0] ||
            tokenMeta.email ||
            me.userPrincipalName ||
            "")
            .trim()
            .toLowerCase();
        const resolvedDisplayName = String(me.displayName || resolvedEmail).trim();
        if (params.expectedSubjectId && me.id && me.id !== params.expectedSubjectId) {
            const msg = `Authenticated Microsoft identity (${resolvedEmail}) does not match the connected account subject. Disconnect or reconnect with the original account.`;
            return {
                success: false,
                status: "REAUTH_REQUIRED",
                message: "Microsoft account identity mismatch",
                error: msg,
                errorCode: "MAILBOX_IDENTITY_MISMATCH",
                payload: activePayload,
            };
        }
        if (params.expectedEmail &&
            !params.expectedEmail.toLowerCase().includes("#ext#@") &&
            resolvedEmail &&
            resolvedEmail !== params.expectedEmail.toLowerCase() &&
            !String(me.userPrincipalName || "").toLowerCase().includes(params.expectedEmail.toLowerCase())) {
            const msg = `Authenticated mailbox (${resolvedEmail}) does not match saved account (${params.expectedEmail}).`;
            return {
                success: false,
                status: "REAUTH_REQUIRED",
                message: "Microsoft mailbox mismatch",
                error: msg,
                errorCode: "MAILBOX_EMAIL_MISMATCH",
                payload: activePayload,
            };
        }
        // Real mailbox test: verify Exchange Online / Outlook mailbox accessibility (NOT just /v1.0/me)
        const inboxCall = await this.graphRequest({
            acc: { ...accStub, email: me.userPrincipalName || resolvedEmail },
            payload: activePayload,
            url: `${GRAPH_BASE_URL}/me/mailFolders/inbox`,
            getCredentials: params.getCredentials,
            retryDelaysMs: params.retryDelaysMs,
        });
        activePayload = inboxCall.payload;
        if (!inboxCall.ok) {
            const diag = inboxCall.diagnostic;
            if (meExtGuest && diag.status === 401 && accStub.id) {
                await this.persistAuthFailure(String(accStub.id), {
                    status: "REAUTH_REQUIRED",
                    errorCode: diag.errorCode,
                    message: diag.message,
                    requestId: diag.requestId || diag.clientRequestId,
                });
            }
            return {
                success: false,
                status: diag.classification,
                message: "Microsoft Graph inbox verification failed",
                error: diag.message,
                errorCode: diag.errorCode,
                diagnostic: diag,
                payload: activePayload,
            };
        }
        return {
            success: true,
            status: "CONNECTED",
            message: `Verified Microsoft 365 / Outlook mailbox (${resolvedEmail}) via Microsoft Graph OAuth.`,
            payload: activePayload,
            identity: {
                id: String(me.id || ""),
                email: resolvedEmail,
                displayName: resolvedDisplayName,
                userPrincipalName: String(me.userPrincipalName || resolvedEmail),
                isExtGuest: meExtGuest,
            },
        };
    }
    /**
     * Sync remote Microsoft Graph mail folders into UserEmailFolder (with @odata.nextLink pagination)
     */
    static async syncFolders(params) {
        let activePayload = params.payload;
        let nextUrl = `${GRAPH_BASE_URL}/me/mailFolders?$top=50`;
        const remoteFolders = [];
        for (let page = 0; page < 5 && nextUrl; page++) {
            const call = await this.graphRequest({
                acc: params.acc,
                payload: activePayload,
                url: nextUrl,
                getCredentials: params.getCredentials,
                retryDelaysMs: params.retryDelaysMs,
            });
            activePayload = call.payload;
            if (!call.ok) {
                return { ok: false, folders: [], payload: activePayload, diagnostic: call.diagnostic };
            }
            if (Array.isArray(call.data?.value)) {
                remoteFolders.push(...call.data.value);
            }
            nextUrl = typeof call.data?.["@odata.nextLink"] === "string" ? call.data["@odata.nextLink"] : null;
        }
        const syncedFolders = [];
        const folderDelegate = prisma_1.rawPrisma?.userEmailFolder;
        for (const rf of remoteFolders) {
            const remoteFolderId = String(rf.id || "");
            if (!remoteFolderId)
                continue;
            const folderKey = normalizeGraphFolderKey(rf);
            const displayName = String(rf.displayName || folderKey);
            const unreadCount = Number(rf.unreadItemCount || 0);
            const totalCount = Number(rf.totalItemCount || 0);
            let persistedId = remoteFolderId;
            if (folderDelegate && typeof folderDelegate.upsert === "function" && params.acc?.id && params.acc?.tenantId && params.acc?.userId) {
                const saved = await folderDelegate.upsert({
                    where: {
                        accountId_remoteFolderId: {
                            accountId: params.acc.id,
                            remoteFolderId,
                        },
                    },
                    update: {
                        wellKnownName: rf.wellKnownName ? String(rf.wellKnownName) : null,
                        folderKey,
                        displayName,
                        unreadCount,
                        totalCount,
                    },
                    create: {
                        tenantId: params.acc.tenantId,
                        userId: params.acc.userId,
                        accountId: params.acc.id,
                        remoteFolderId,
                        wellKnownName: rf.wellKnownName ? String(rf.wellKnownName) : null,
                        folderKey,
                        displayName,
                        unreadCount,
                        totalCount,
                    },
                });
                persistedId = saved.id;
            }
            syncedFolders.push({
                id: persistedId,
                remoteFolderId,
                wellKnownName: rf.wellKnownName || null,
                folderKey,
                displayName,
                unreadCount,
                totalCount,
            });
        }
        return { ok: true, folders: syncedFolders, payload: activePayload };
    }
    /**
     * Synchronize a Microsoft Graph folder using @odata.nextLink pagination + incremental delta links,
     * map into UserEmailMessage with duplicate prevention, and manage accurate status transitions.
     */
    static async syncAndListMessages(params) {
        const accountId = String(params.acc?.id || "");
        const folderInput = String(params.folder || "INBOX").trim() || "INBOX";
        const limit = Math.min(50, Math.max(1, Number(params.limit || 20)));
        const page = Math.max(1, Number(params.page || 1));
        const maxSyncPages = Math.max(1, Number(params.maxSyncPages || 5));
        if (accountId) {
            await this.persistAccountState(accountId, { status: "SYNCING" }).catch(() => { });
        }
        let activePayload = params.payload;
        const foldersSync = await this.syncFolders({
            acc: params.acc,
            payload: activePayload,
            getCredentials: params.getCredentials,
            retryDelaysMs: params.retryDelaysMs,
        });
        activePayload = foldersSync.payload;
        if (!foldersSync.ok) {
            const diag = foldersSync.diagnostic;
            if (accountId) {
                await this.persistAuthFailure(accountId, {
                    status: diag.classification,
                    errorCode: diag.errorCode,
                    message: diag.message,
                    requestId: diag.requestId || diag.clientRequestId,
                });
            }
            return {
                success: false,
                accountStatus: diag.classification,
                total: 0,
                messages: [],
                error: diag.message,
                errorCode: diag.errorCode,
                upstreamStatus: diag.status,
                graphError: diag,
                requiresReauth: diag.requiresReauth,
                authExpired: diag.authExpired,
            };
        }
        const folderDelegate = prisma_1.rawPrisma?.userEmailFolder;
        const msgDelegate = prisma_1.rawPrisma?.userEmailMessage;
        const wellKnownTarget = mapRequestedFolderToWellKnown(folderInput).toLowerCase();
        const matchedFolder = foldersSync.folders.find((f) => f.folderKey.toLowerCase() === folderInput.toLowerCase() ||
            String(f.wellKnownName || "").toLowerCase() === wellKnownTarget ||
            f.displayName.toLowerCase() === folderInput.toLowerCase() ||
            f.remoteFolderId === folderInput) || null;
        const canonicalFolderKey = matchedFolder?.folderKey || (folderInput.toUpperCase() === "INBOX" ? "INBOX" : folderInput);
        const graphFolderSegment = matchedFolder?.remoteFolderId || mapRequestedFolderToWellKnown(folderInput);
        let persistedFolder = null;
        if (folderDelegate && typeof folderDelegate.findFirst === "function" && accountId) {
            persistedFolder = await folderDelegate.findFirst({
                where: {
                    accountId,
                    tenantId: params.acc.tenantId,
                    userId: params.acc.userId,
                    OR: [
                        ...(matchedFolder?.remoteFolderId ? [{ remoteFolderId: matchedFolder.remoteFolderId }] : []),
                        { folderKey: canonicalFolderKey },
                    ],
                },
            });
        }
        const selectFields = "id,internetMessageId,conversationId,subject,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,isRead,hasAttachments,importance,bodyPreview";
        const initialDeltaUrl = `${GRAPH_BASE_URL}/me/mailFolders/${encodeURIComponent(graphFolderSegment)}/messages/delta?$top=${Math.max(limit, 25)}&$select=${selectFields}`;
        let nextUrl = !params.fullResync && persistedFolder?.deltaLink ? String(persistedFolder.deltaLink) : initialDeltaUrl;
        let usedDelta = Boolean(!params.fullResync && persistedFolder?.deltaLink);
        let finalDeltaLink = null;
        let hasMore = false;
        let syncedCount = 0;
        let removedCount = 0;
        const fetchedLiveRows = [];
        for (let pageIdx = 0; pageIdx < maxSyncPages && nextUrl; pageIdx++) {
            let call = await this.graphRequest({
                acc: params.acc,
                payload: activePayload,
                url: nextUrl,
                headers: { Prefer: 'odata.maxpagesize="50"' },
                getCredentials: params.getCredentials,
                retryDelaysMs: params.retryDelaysMs,
            });
            activePayload = call.payload;
            // 410 Gone on stale deltaLink -> reset and run full sync once
            if (!call.ok && call.status === 410 && usedDelta) {
                usedDelta = false;
                if (persistedFolder?.id && typeof folderDelegate?.update === "function") {
                    await folderDelegate.update({ where: { id: persistedFolder.id }, data: { deltaLink: null } }).catch(() => { });
                }
                nextUrl = initialDeltaUrl;
                call = await this.graphRequest({
                    acc: params.acc,
                    payload: activePayload,
                    url: nextUrl,
                    headers: { Prefer: 'odata.maxpagesize="50"' },
                    getCredentials: params.getCredentials,
                    retryDelaysMs: params.retryDelaysMs,
                });
                activePayload = call.payload;
            }
            // Fallback to standard paginated messages query if /delta isn't supported on a special virtual folder
            if (!call.ok && (call.status === 400 || call.status === 501) && nextUrl.includes("/messages/delta")) {
                usedDelta = false;
                nextUrl = `${GRAPH_BASE_URL}/me/mailFolders/${encodeURIComponent(graphFolderSegment)}/messages?$top=${limit}&$select=${selectFields}&$orderby=receivedDateTime%20desc`;
                call = await this.graphRequest({
                    acc: params.acc,
                    payload: activePayload,
                    url: nextUrl,
                    getCredentials: params.getCredentials,
                    retryDelaysMs: params.retryDelaysMs,
                });
                activePayload = call.payload;
            }
            if (!call.ok) {
                const diag = call.diagnostic;
                if (accountId) {
                    await this.persistAuthFailure(accountId, {
                        status: diag.classification,
                        errorCode: diag.errorCode,
                        message: diag.message,
                        requestId: diag.requestId || diag.clientRequestId,
                    });
                }
                return {
                    success: false,
                    accountStatus: diag.classification,
                    total: 0,
                    messages: [],
                    folders: foldersSync.folders,
                    error: diag.message,
                    errorCode: diag.errorCode,
                    upstreamStatus: diag.status,
                    graphError: diag,
                    requiresReauth: diag.requiresReauth,
                    authExpired: diag.authExpired,
                };
            }
            const items = Array.isArray(call.data?.value) ? call.data.value : [];
            for (const m of items) {
                const externalMessageId = String(m?.id || "").trim();
                if (!externalMessageId)
                    continue;
                if (m["@removed"]) {
                    removedCount += 1;
                    if (msgDelegate && typeof msgDelegate.updateMany === "function" && accountId) {
                        await msgDelegate.updateMany({
                            where: {
                                accountId,
                                tenantId: params.acc.tenantId,
                                userId: params.acc.userId,
                                externalMessageId,
                            },
                            data: { isDeleted: true },
                        });
                    }
                    continue;
                }
                syncedCount += 1;
                fetchedLiveRows.push(m);
                const fromName = m.from?.emailAddress?.name ? String(m.from.emailAddress.name).trim() : null;
                const fromAddress = m.from?.emailAddress?.address ? String(m.from.emailAddress.address).trim().toLowerCase() : null;
                const fromFormatted = fromName && fromAddress ? `${fromName} <${fromAddress}>` : fromAddress || fromName || "Unknown Sender";
                const toRecipients = Array.isArray(m.toRecipients)
                    ? m.toRecipients.map((r) => r?.emailAddress?.address).filter(Boolean)
                    : [];
                const ccRecipients = Array.isArray(m.ccRecipients)
                    ? m.ccRecipients.map((r) => r?.emailAddress?.address).filter(Boolean)
                    : [];
                const receivedAt = m.receivedDateTime ? new Date(m.receivedDateTime) : null;
                const sentAt = m.sentDateTime ? new Date(m.sentDateTime) : null;
                if (msgDelegate && typeof msgDelegate.upsert === "function" && accountId && params.acc?.tenantId && params.acc?.userId) {
                    await msgDelegate.upsert({
                        where: {
                            accountId_externalMessageId: {
                                accountId,
                                externalMessageId,
                            },
                        },
                        update: {
                            folderId: persistedFolder?.id || null,
                            folderKey: canonicalFolderKey,
                            internetMessageId: m.internetMessageId ? String(m.internetMessageId) : null,
                            conversationId: m.conversationId ? String(m.conversationId) : null,
                            subject: m.subject || "(No Subject)",
                            fromName,
                            fromAddress,
                            fromFormatted,
                            toRecipients,
                            ccRecipients,
                            receivedAt,
                            sentAt,
                            isRead: Boolean(m.isRead),
                            hasAttachments: Boolean(m.hasAttachments),
                            importance: m.importance ? String(m.importance) : null,
                            snippet: m.bodyPreview || "",
                            isDeleted: false,
                        },
                        create: {
                            tenantId: params.acc.tenantId,
                            userId: params.acc.userId,
                            accountId,
                            folderId: persistedFolder?.id || null,
                            folderKey: canonicalFolderKey,
                            externalMessageId,
                            internetMessageId: m.internetMessageId ? String(m.internetMessageId) : null,
                            conversationId: m.conversationId ? String(m.conversationId) : null,
                            subject: m.subject || "(No Subject)",
                            fromName,
                            fromAddress,
                            fromFormatted,
                            toRecipients,
                            ccRecipients,
                            receivedAt,
                            sentAt,
                            isRead: Boolean(m.isRead),
                            hasAttachments: Boolean(m.hasAttachments),
                            importance: m.importance ? String(m.importance) : null,
                            snippet: m.bodyPreview || "",
                            isDeleted: false,
                        },
                    });
                }
            }
            const nextLink = typeof call.data?.["@odata.nextLink"] === "string" ? call.data["@odata.nextLink"] : null;
            const deltaLink = typeof call.data?.["@odata.deltaLink"] === "string" ? call.data["@odata.deltaLink"] : null;
            if (deltaLink) {
                finalDeltaLink = deltaLink;
            }
            if (nextLink) {
                hasMore = pageIdx === maxSyncPages - 1;
                nextUrl = nextLink;
            }
            else {
                hasMore = false;
                nextUrl = null;
            }
        }
        const syncedAt = new Date();
        if (persistedFolder?.id && typeof folderDelegate?.update === "function") {
            await folderDelegate
                .update({
                where: { id: persistedFolder.id },
                data: {
                    ...(finalDeltaLink ? { deltaLink: finalDeltaLink } : {}),
                    lastSyncedAt: syncedAt,
                },
            })
                .catch(() => { });
        }
        if (accountId) {
            await this.persistAccountState(accountId, {
                status: "CONNECTED",
                statusMessage: `Synced ${canonicalFolderKey} via Microsoft Graph API.`,
                lastTestedAt: syncedAt,
                lastSyncedAt: syncedAt,
                lastErrorCode: null,
                lastErrorDetail: null,
                lastErrorRequestId: null,
                lastErrorAt: null,
            }).catch(() => { });
        }
        // Read chronologically ordered deduplicated messages from internal UserEmailMessage store when available
        if (msgDelegate && typeof msgDelegate.findMany === "function" && accountId && params.acc?.tenantId && params.acc?.userId) {
            const whereClause = {
                tenantId: params.acc.tenantId,
                userId: params.acc.userId,
                accountId,
                folderKey: canonicalFolderKey,
                isDeleted: false,
            };
            const [totalInDb, dbMessages] = await Promise.all([
                typeof msgDelegate.count === "function" ? msgDelegate.count({ where: whereClause }) : Promise.resolve(0),
                msgDelegate.findMany({
                    where: whereClause,
                    orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }],
                    skip: (page - 1) * limit,
                    take: limit,
                }),
            ]);
            const summaries = dbMessages.map((m) => ({
                uid: String(m.externalMessageId),
                subject: m.subject || "(No Subject)",
                from: m.fromFormatted || m.fromAddress || "Unknown Sender",
                to: Array.isArray(m.toRecipients) && m.toRecipients.length > 0 ? m.toRecipients.join(", ") : params.acc.email,
                date: m.receivedAt ? new Date(m.receivedAt).toISOString() : "Recent",
                unread: !m.isRead,
                snippet: m.snippet || "",
            }));
            return {
                success: true,
                accountStatus: "CONNECTED",
                total: totalInDb,
                messages: summaries,
                folders: foldersSync.folders,
                syncedCount,
                removedCount,
                hasMore,
                usedDelta,
                lastSyncedAt: syncedAt.toISOString(),
            };
        }
        // Pure unit-test fallback when DB model isn't wired
        const summaries = fetchedLiveRows
            .sort((a, b) => new Date(b.receivedDateTime || 0).getTime() - new Date(a.receivedDateTime || 0).getTime())
            .slice(0, limit)
            .map((m) => ({
            uid: String(m.id),
            subject: m.subject || "(No Subject)",
            from: m.from?.emailAddress?.name
                ? `${m.from.emailAddress.name} <${m.from.emailAddress.address}>`
                : m.from?.emailAddress?.address || "Unknown Sender",
            to: Array.isArray(m.toRecipients)
                ? m.toRecipients.map((r) => r?.emailAddress?.address).filter(Boolean).join(", ")
                : params.acc?.email || "",
            date: m.receivedDateTime ? new Date(m.receivedDateTime).toISOString() : "Recent",
            unread: !m.isRead,
            snippet: m.bodyPreview || "",
        }));
        return {
            success: true,
            accountStatus: "CONNECTED",
            total: summaries.length,
            messages: summaries,
            folders: foldersSync.folders,
            syncedCount,
            removedCount,
            hasMore,
            usedDelta,
            lastSyncedAt: syncedAt.toISOString(),
        };
    }
    static async fetchMessageDetail(params) {
        const call = await this.graphRequest({
            acc: params.acc,
            payload: params.payload,
            url: `${GRAPH_BASE_URL}/me/messages/${encodeURIComponent(params.uid)}?$select=id,subject,from,toRecipients,receivedDateTime,isRead,body,bodyPreview`,
            getCredentials: params.getCredentials,
            retryDelaysMs: params.retryDelaysMs,
        });
        if (!call.ok) {
            const diag = call.diagnostic;
            return {
                success: false,
                error: diag.message,
                upstreamStatus: diag.status,
                graphError: diag,
                requiresReauth: diag.requiresReauth,
                authExpired: diag.authExpired,
            };
        }
        const m = call.data || {};
        const html = m.body?.content || `<div style="font-family:sans-serif">${m.bodyPreview || ""}</div>`;
        const text = m.body?.contentType === "text" && m.body?.content
            ? String(m.body.content)
            : m.bodyPreview || "";
        const msgDelegate = prisma_1.rawPrisma?.userEmailMessage;
        if (msgDelegate && typeof msgDelegate.updateMany === "function" && params.acc?.id) {
            await msgDelegate
                .updateMany({
                where: {
                    accountId: params.acc.id,
                    tenantId: params.acc.tenantId,
                    userId: params.acc.userId,
                    externalMessageId: String(m.id || params.uid),
                },
                data: {
                    bodyText: text,
                    bodyHtml: html,
                },
            })
                .catch(() => { });
        }
        return {
            success: true,
            message: {
                uid: String(m.id || params.uid),
                subject: m.subject || "(No Subject)",
                from: m.from?.emailAddress?.name
                    ? `${m.from.emailAddress.name} <${m.from.emailAddress.address}>`
                    : m.from?.emailAddress?.address || "Unknown",
                to: Array.isArray(m.toRecipients)
                    ? m.toRecipients.map((r) => r?.emailAddress?.address).filter(Boolean).join(", ")
                    : params.acc?.email || "",
                date: m.receivedDateTime || new Date().toISOString(),
                unread: !m.isRead,
                text,
                html,
            },
        };
    }
    static async sendMail(params) {
        const tokenMeta = inspectGraphAccessToken(params.payload.accessToken, params.payload.scope);
        if (!tokenMeta.hasMailSendScope) {
            const msg = "Microsoft Graph Mail.Send permission is missing. Reconnect your Microsoft mailbox to grant Mail.Send.";
            return {
                success: false,
                error: msg,
                upstreamStatus: 403,
                requiresReauth: true,
                authExpired: false,
            };
        }
        const toList = (Array.isArray(params.emailData.to) ? params.emailData.to : [params.emailData.to])
            .map((s) => String(s).trim())
            .filter(Boolean);
        const call = await this.graphRequest({
            acc: params.acc,
            payload: params.payload,
            url: `${GRAPH_BASE_URL}/me/sendMail`,
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                message: {
                    subject: params.emailData.subject || "No Subject",
                    body: {
                        contentType: "HTML",
                        content: params.emailData.html ||
                            `<div style="font-family:sans-serif;line-height:1.5;">${(params.emailData.body || "").replace(/\n/g, "<br/>")}</div>`,
                    },
                    toRecipients: toList.map((addr) => ({ emailAddress: { address: addr } })),
                },
                saveToSentItems: true,
            }),
            getCredentials: params.getCredentials,
            retryDelaysMs: params.retryDelaysMs,
        });
        if (!call.ok) {
            const diag = call.diagnostic;
            return {
                success: false,
                error: diag.message,
                upstreamStatus: diag.status,
                graphError: diag,
                requiresReauth: diag.requiresReauth,
                authExpired: diag.authExpired,
            };
        }
        return {
            success: true,
            messageId: `msgraph-${Date.now()}`,
            accepted: toList,
        };
    }
}
exports.MicrosoftGraphMailAdapter = MicrosoftGraphMailAdapter;
