"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireTurnstile = requireTurnstile;
const crypto_1 = __importDefault(require("crypto"));
const turnstile_service_1 = require("../services/security/turnstile.service");
const crypto_config_1 = require("../lib/crypto-config");
function hasVerifiedMobileAttestation(req, allowLegacyMobileHeader = false) {
    const attestationSecret = String(process.env.MOBILE_APP_ATTESTATION_SECRET || "").trim();
    const attestHeader = String(req.headers["x-mobile-attestation"] || "").trim();
    const attestTs = String(req.headers["x-mobile-attestation-ts"] || "").trim();
    if (attestationSecret && attestHeader && attestTs) {
        const tsNum = Number(attestTs);
        if (Number.isFinite(tsNum) && Math.abs(Date.now() - tsNum) <= 5 * 60 * 1000) {
            const expected = crypto_1.default
                .createHmac("sha256", attestationSecret)
                .update(`${attestTs}:${req.path || ""}`)
                .digest("hex");
            if ((0, crypto_config_1.timingSafeEqualHex)(attestHeader, expected)) {
                return true;
            }
        }
    }
    // Allow unattested mobile headers outside production, or ONLY on explicitly exempted
    // routes (forgot-password / verify-reset-otp) until native mobile attestation ships.
    if (process.env.NODE_ENV !== "production" || allowLegacyMobileHeader) {
        const userAgent = req.headers["user-agent"] || "";
        return (req.headers["x-client-platform"] === "mobile" ||
            req.headers["x-mobile-app"] === "true" ||
            userAgent.includes("MasterHRMS-Mobile") ||
            userAgent.includes("Expo"));
    }
    return false;
}
/**
 * Express middleware that enforces Cloudflare Turnstile bot verification
 * on public submission endpoints (login, registration, super-login, career apply).
 */
function requireTurnstile(actionOrResolver, options) {
    return async (req, res, next) => {
        const expectedAction = typeof actionOrResolver === "function" ? actionOrResolver(req) : actionOrResolver;
        if (hasVerifiedMobileAttestation(req, Boolean(options?.allowLegacyMobileHeader))) {
            req.turnstile = {
                success: true,
                status: "bypassed",
                reason: "Verified native mobile client bypasses web Turnstile challenge.",
                action: expectedAction,
            };
            return next();
        }
        // Extract token from standard Cloudflare form field or API JSON payload or header
        const token = req.body?.["cf-turnstile-response"] ||
            req.body?.turnstileToken ||
            req.headers["cf-turnstile-response"] ||
            req.headers["x-turnstile-token"];
        const clientIp = req.headers["cf-connecting-ip"] ||
            req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
            req.ip ||
            req.socket.remoteAddress;
        const result = await turnstile_service_1.TurnstileService.verify({
            token: typeof token === "string" ? token : undefined,
            action: expectedAction,
            clientIp,
        });
        if (!result.success) {
            const statusCode = result.status === "error" ? 503 : 403;
            return res.status(statusCode).json({
                error: result.reason || "Bot verification challenge required.",
                code: result.code || "TURNSTILE_VERIFICATION_FAILED",
                status: result.status,
            });
        }
        // Attach verification outcome to request for auditing/analytics
        req.turnstile = result;
        next();
    };
}
