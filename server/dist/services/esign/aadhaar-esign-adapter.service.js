"use strict";
/**
 * FIX-049 (GAP-039): India Aadhaar eSign / CCA DSC ESP Adapter Layer
 * Supports Leegality & Digio HTTP contracts + fail-closed default when unconfigured.
 * Links Offer Release, Appointment, Revision, and Exit letters via a unified envelope helper.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DigioEsignAdapter = exports.LeegalityEsignAdapter = exports.UnconfiguredFailClosedEsignAdapter = exports.HR_LETTER_WORKFLOW_TYPES = void 0;
exports.getAadhaarEsignEspStatus = getAadhaarEsignEspStatus;
exports.resolveConfiguredEsignAdapter = resolveConfiguredEsignAdapter;
exports.HR_LETTER_WORKFLOW_TYPES = [
    "offer_letter",
    "appointment_letter",
    "salary_revision",
    "exit_relieving_letter",
];
/**
 * Honest fail-closed ESP readiness status without leaking any secret values.
 */
function getAadhaarEsignEspStatus() {
    const mode = String(process.env.ESIGN_PROVIDER || "").trim().toLowerCase();
    if (mode === "leegality") {
        const missing = [];
        if (!String(process.env.LEEGALITY_AUTH_TOKEN || "").trim())
            missing.push("LEEGALITY_AUTH_TOKEN");
        if (!String(process.env.LEEGALITY_PROFILE_ID || "").trim())
            missing.push("LEEGALITY_PROFILE_ID");
        const configured = missing.length === 0;
        return {
            configured,
            provider: configured ? "leegality" : "unconfigured_fail_closed",
            mode: configured ? "esp_configured" : "esp_not_configured",
            supportedWorkflows: exports.HR_LETTER_WORKFLOW_TYPES,
            legalBasis: "IT Act 2000 Section 3A / CCA-Licensed ESP (Leegality)",
            missingConfig: missing,
            message: configured
                ? "Leegality CCA Aadhaar eSign / DSC ESP is configured."
                : "Leegality selected but credentials are incomplete. Aadhaar eSign fails closed.",
        };
    }
    if (mode === "digio") {
        const missing = [];
        if (!String(process.env.DIGIO_CLIENT_ID || "").trim())
            missing.push("DIGIO_CLIENT_ID");
        if (!String(process.env.DIGIO_CLIENT_SECRET || "").trim())
            missing.push("DIGIO_CLIENT_SECRET");
        const configured = missing.length === 0;
        return {
            configured,
            provider: configured ? "digio" : "unconfigured_fail_closed",
            mode: configured ? "esp_configured" : "esp_not_configured",
            supportedWorkflows: exports.HR_LETTER_WORKFLOW_TYPES,
            legalBasis: "IT Act 2000 Section 3A / CCA-Licensed ESP (Digio)",
            missingConfig: missing,
            message: configured
                ? "Digio CCA Aadhaar eSign / DSC ESP is configured."
                : "Digio selected but credentials are incomplete. Aadhaar eSign fails closed.",
        };
    }
    return {
        configured: false,
        provider: "unconfigured_fail_closed",
        mode: "esp_not_configured",
        supportedWorkflows: exports.HR_LETTER_WORKFLOW_TYPES,
        legalBasis: "IT Act 2000 Section 3A / CCA-Licensed ESP",
        missingConfig: ["ESIGN_PROVIDER", "LEEGALITY_AUTH_TOKEN|DIGIO_CLIENT_ID"],
        message: "ESP Not Configured — No CCA-licensed Aadhaar eSign provider (Leegality / Digio) is configured. Standard cryptographic envelopes remain available; legal Aadhaar eSign fails closed.",
    };
}
class UnconfiguredFailClosedEsignAdapter {
    name = "unconfigured_fail_closed";
    async initiateSigning() {
        return {
            ok: false,
            provider: this.name,
            status: "unconfigured",
            error: "No CCA-licensed Aadhaar eSign ESP configured (ESIGN_PROVIDER / credentials unset). Never simulates legal eSign.",
        };
    }
}
exports.UnconfiguredFailClosedEsignAdapter = UnconfiguredFailClosedEsignAdapter;
class LeegalityEsignAdapter {
    authToken;
    profileId;
    baseUrl;
    timeoutMs;
    name = "leegality";
    constructor(authToken, profileId, baseUrl = "https://app1.leegality.com/api/v3.0", timeoutMs = 12_000) {
        this.authToken = authToken;
        this.profileId = profileId;
        this.baseUrl = baseUrl;
        this.timeoutMs = timeoutMs;
    }
    async initiateSigning(payload) {
        if (!this.authToken || !this.profileId) {
            return { ok: false, provider: this.name, status: "unconfigured", error: "LEEGALITY_AUTH_TOKEN and LEEGALITY_PROFILE_ID are required." };
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeoutMs);
        try {
            const res = await fetch(`${this.baseUrl.replace(/\/+$/, "")}/sign/request`, {
                method: "POST",
                headers: { "Content-Type": "application/json", "X-Auth-Token": this.authToken },
                body: JSON.stringify({
                    profileId: this.profileId,
                    file: { name: payload.documentName, file: payload.documentBase64Pdf },
                    invitees: payload.signers.map((s) => ({
                        name: s.name,
                        email: s.email,
                        phone: s.phone,
                        signatures: [{ type: s.signMode === "dsc" ? "DSC" : "AADHAAR" }],
                    })),
                    irn: `${payload.tenantId}:${payload.workflowType}:${payload.referenceId}`,
                }),
                signal: controller.signal,
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || json?.status !== 1) {
                return { ok: false, provider: this.name, status: "failed", error: json?.messages?.[0]?.message || `Leegality HTTP ${res.status}` };
            }
            const urls = (json?.data?.invitees || []).map((inv) => ({
                email: String(inv.email || ""),
                signUrl: String(inv.signUrl || ""),
            }));
            return {
                ok: true,
                provider: this.name,
                status: "initiated",
                externalDocumentId: String(json?.data?.documentId || ""),
                signingUrls: urls,
            };
        }
        catch (err) {
            return { ok: false, provider: this.name, status: "failed", error: err?.message || "Leegality request failed." };
        }
        finally {
            clearTimeout(timer);
        }
    }
}
exports.LeegalityEsignAdapter = LeegalityEsignAdapter;
class DigioEsignAdapter {
    clientId;
    clientSecret;
    baseUrl;
    timeoutMs;
    name = "digio";
    constructor(clientId, clientSecret, baseUrl = "https://api.digio.in", timeoutMs = 12_000) {
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.baseUrl = baseUrl;
        this.timeoutMs = timeoutMs;
    }
    async initiateSigning(payload) {
        if (!this.clientId || !this.clientSecret) {
            return { ok: false, provider: this.name, status: "unconfigured", error: "DIGIO_CLIENT_ID and DIGIO_CLIENT_SECRET are required." };
        }
        const basic = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64");
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeoutMs);
        try {
            const res = await fetch(`${this.baseUrl.replace(/\/+$/, "")}/v2/client/document/uploadpdf`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Basic ${basic}` },
                body: JSON.stringify({
                    file_name: payload.documentName,
                    file_data: payload.documentBase64Pdf,
                    expire_in_days: payload.expiryDays ?? 10,
                    signers: payload.signers.map((s) => ({
                        identifier: s.email,
                        name: s.name,
                        sign_type: s.signMode === "dsc" ? "dsc" : "aadhaar",
                    })),
                }),
                signal: controller.signal,
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json?.id) {
                return { ok: false, provider: this.name, status: "failed", error: json?.message || `Digio HTTP ${res.status}` };
            }
            return {
                ok: true,
                provider: this.name,
                status: "initiated",
                externalDocumentId: String(json.id),
            };
        }
        catch (err) {
            return { ok: false, provider: this.name, status: "failed", error: err?.message || "Digio request failed." };
        }
        finally {
            clearTimeout(timer);
        }
    }
}
exports.DigioEsignAdapter = DigioEsignAdapter;
function resolveConfiguredEsignAdapter() {
    const mode = String(process.env.ESIGN_PROVIDER || "").trim().toLowerCase();
    if (mode === "leegality") {
        return new LeegalityEsignAdapter(String(process.env.LEEGALITY_AUTH_TOKEN || "").trim(), String(process.env.LEEGALITY_PROFILE_ID || "").trim(), process.env.LEEGALITY_BASE_URL || undefined);
    }
    if (mode === "digio") {
        return new DigioEsignAdapter(String(process.env.DIGIO_CLIENT_ID || "").trim(), String(process.env.DIGIO_CLIENT_SECRET || "").trim(), process.env.DIGIO_BASE_URL || undefined);
    }
    return new UnconfiguredFailClosedEsignAdapter();
}
