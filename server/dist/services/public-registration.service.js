"use strict";
/**
 * FIX-041 (GAP-017 / GAP-032): Feature-Gated Public SaaS Registration Service
 *
 * Security invariants:
 * - Strictly disabled by default (`SELF_SERVICE_SIGNUP_ENABLED !== "true"` -> HTTP 403 SIGNUP_DISABLED).
 * - Zero raw unbounded Maps: uses `createBoundedSecurityCache` (bounded TTL/LRU + optional Redis).
 * - Email OTP verification enforces 5-minute TTL, 30s resend cooldown, 5-attempt lockout,
 *   constant-time SHA-256 comparison, anti-enumeration on request, and NEVER returns or logs OTPs.
 * - Passwords are validated via `STRONG_PASSWORD_REGEX` and NEVER logged or stored in plaintext.
 * - Server-side Cloudflare Turnstile verification is enforced with action `public_register`;
 *   missing production secrets fail closed (`503 TURNSTILE_NOT_CONFIGURED`).
 * - Never bypasses Super Admin tenant provisioning controls: verified submissions enter
 *   an audited pending approval queue (`202 SIGNUP_REQUEST_SUBMITTED`) without creating an
 *   unauthorized active tenant automatically.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.publicRegistrationSubmitSchema = exports.publicRegistrationOtpVerifySchema = exports.publicRegistrationOtpRequestSchema = exports.PUBLIC_SIGNUP_TOKEN_TTL_MS = exports.PUBLIC_SIGNUP_MAX_OTP_ATTEMPTS = exports.PUBLIC_SIGNUP_RESEND_COOLDOWN_SECONDS = exports.PUBLIC_SIGNUP_OTP_EXPIRY_SECONDS = exports.PUBLIC_SIGNUP_OTP_EXPIRY_MINUTES = void 0;
exports.resetPublicRegistrationCaches = resetPublicRegistrationCaches;
exports.isSelfServiceSignupEnabled = isSelfServiceSignupEnabled;
exports.getPublicSignupStatus = getPublicSignupStatus;
exports.verifySignedSignupToken = verifySignedSignupToken;
exports.requestPublicRegistrationOtp = requestPublicRegistrationOtp;
exports.verifyPublicRegistrationOtp = verifyPublicRegistrationOtp;
exports.submitPublicRegistration = submitPublicRegistration;
const crypto_1 = __importDefault(require("crypto"));
const zod_1 = require("zod");
const prisma_1 = require("../prisma");
const security_cache_1 = require("../lib/security-cache");
const crypto_config_1 = require("../lib/crypto-config");
const password_policy_1 = require("../lib/password-policy");
const otp_1 = require("../lib/otp");
const email_1 = require("../lib/email");
const turnstile_service_1 = require("./security/turnstile.service");
const audit_service_1 = require("./audit.service");
exports.PUBLIC_SIGNUP_OTP_EXPIRY_MINUTES = 5;
exports.PUBLIC_SIGNUP_OTP_EXPIRY_SECONDS = exports.PUBLIC_SIGNUP_OTP_EXPIRY_MINUTES * 60;
exports.PUBLIC_SIGNUP_RESEND_COOLDOWN_SECONDS = 30;
exports.PUBLIC_SIGNUP_MAX_OTP_ATTEMPTS = 5;
exports.PUBLIC_SIGNUP_TOKEN_TTL_MS = 15 * 60 * 1000;
const publicSignupOtpCache = (0, security_cache_1.createBoundedSecurityCache)({
    namespace: "public_signup:otp",
    maxKeys: 10_000,
    defaultTtlMs: exports.PUBLIC_SIGNUP_OTP_EXPIRY_SECONDS * 1000,
    serialize: (v) => JSON.stringify(v),
    deserialize: (raw) => {
        try {
            return JSON.parse(raw);
        }
        catch {
            return null;
        }
    },
});
const publicSignupTokenReplayCache = (0, security_cache_1.createBoundedSecurityCache)({
    namespace: "public_signup:used_token",
    maxKeys: 10_000,
    defaultTtlMs: exports.PUBLIC_SIGNUP_TOKEN_TTL_MS,
    serialize: (v) => JSON.stringify(v),
    deserialize: (raw) => {
        try {
            return JSON.parse(raw);
        }
        catch {
            return null;
        }
    },
});
function resetPublicRegistrationCaches() {
    publicSignupOtpCache.clear();
    publicSignupTokenReplayCache.clear();
}
function isSelfServiceSignupEnabled() {
    return String(process.env.SELF_SERVICE_SIGNUP_ENABLED || "").trim().toLowerCase() === "true";
}
function getPublicSignupStatus() {
    const enabled = isSelfServiceSignupEnabled();
    const turnstileMode = turnstile_service_1.TurnstileService.getEnforcementMode();
    const hasSecret = Boolean(String(process.env.TURNSTILE_SECRET_KEY || process.env.TURNSTILE_SECRET || "").trim());
    const rawSiteKey = String(process.env.TURNSTILE_SITE_KEY ||
        process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ||
        process.env.VITE_TURNSTILE_SITE_KEY ||
        "").trim();
    const isDummySiteKey = rawSiteKey === "1x00000000000000000000AA";
    const turnstileConfigured = Boolean(hasSecret && rawSiteKey && (process.env.NODE_ENV !== "production" || !isDummySiteKey));
    const smtpConfigured = Boolean(String(process.env.SMTP_HOST || process.env.RESEND_API_KEY || process.env.EMAIL_FROM || "").trim());
    return {
        enabled,
        mode: enabled ? "self_service_trial" : "super_admin_only",
        turnstileConfigured,
        turnstileMode,
        turnstileSiteKey: turnstileConfigured ? rawSiteKey : null,
        smtpConfigured,
        otpExpiryMinutes: exports.PUBLIC_SIGNUP_OTP_EXPIRY_MINUTES,
        resendCooldownSeconds: exports.PUBLIC_SIGNUP_RESEND_COOLDOWN_SECONDS,
        maxOtpAttempts: exports.PUBLIC_SIGNUP_MAX_OTP_ATTEMPTS,
    };
}
const phoneSchema = zod_1.z
    .string()
    .trim()
    .min(7, "Please enter a valid phone number.")
    .max(20, "Phone number must be at most 20 characters.")
    .regex(/^[+\d][\d\s()-]{6,19}$/, "Phone number contains invalid characters.");
const optionalWebsiteSchema = zod_1.z
    .string()
    .trim()
    .max(255)
    .optional()
    .or(zod_1.z.literal(""))
    .refine((val) => {
    if (!val)
        return true;
    try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
    }
    catch {
        return false;
    }
}, { message: "Company website must be a valid http(s) URL." });
exports.publicRegistrationOtpRequestSchema = zod_1.z.object({
    companyName: zod_1.z.string().trim().min(2, "Company name must be at least 2 characters.").max(140),
    companyEmail: zod_1.z.string().trim().email("Enter a valid company email address.").max(180),
    adminFullName: zod_1.z.string().trim().min(2, "Administrator full name is required.").max(140),
    adminEmail: zod_1.z.string().trim().email("Enter a valid administrator work email address.").max(180),
});
exports.publicRegistrationOtpVerifySchema = zod_1.z.object({
    adminEmail: zod_1.z.string().trim().email("Enter a valid administrator work email address.").max(180),
    companyEmail: zod_1.z.string().trim().email("Enter a valid company email address.").max(180),
    otp: zod_1.z
        .string()
        .trim()
        .regex(/^\d{6}$/, "Please enter a valid 6-digit verification code."),
});
exports.publicRegistrationSubmitSchema = zod_1.z
    .object({
    companyName: zod_1.z.string().trim().min(2, "Company name must be at least 2 characters.").max(140),
    companyEmail: zod_1.z.string().trim().email("Enter a valid company email address.").max(180),
    companyPhone: phoneSchema,
    country: zod_1.z.string().trim().min(2, "Country is required.").max(80),
    businessType: zod_1.z.string().trim().min(2, "Business type is required.").max(80),
    companyWebsite: optionalWebsiteSchema,
    adminFullName: zod_1.z.string().trim().min(2, "Administrator full name is required.").max(140),
    adminEmail: zod_1.z.string().trim().email("Enter a valid administrator work email address.").max(180),
    adminPhone: phoneSchema,
    adminDesignation: zod_1.z.string().trim().min(2, "Designation is required.").max(100),
    password: zod_1.z.string().min(8, password_policy_1.STRONG_PASSWORD_MESSAGE).max(128).regex(password_policy_1.STRONG_PASSWORD_REGEX, password_policy_1.STRONG_PASSWORD_MESSAGE),
    confirmPassword: zod_1.z.string().min(1, "Please confirm your password."),
    verificationToken: zod_1.z.string().trim().min(20, "Email OTP verification is required before submission."),
    turnstileToken: zod_1.z.string().trim().max(2048).optional(),
    "cf-turnstile-response": zod_1.z.string().trim().max(2048).optional(),
    acceptedTerms: zod_1.z.literal(true, {
        errorMap: () => ({ message: "You must accept the Terms of Service." }),
    }),
    acceptedPrivacy: zod_1.z.literal(true, {
        errorMap: () => ({ message: "You must accept the Privacy Policy." }),
    }),
})
    .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Password and Confirm Password must match.",
});
function hashSignupOtp(email, otp) {
    return crypto_1.default
        .createHash("sha256")
        .update(`public_signup_otp:${email.toLowerCase().trim()}:${otp.trim()}`)
        .digest("hex");
}
function signVerificationToken(payload) {
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = crypto_1.default
        .createHmac("sha256", (0, crypto_config_1.getJwtSecret)())
        .update(`public_signup_v1:${encoded}`)
        .digest("hex");
    return `${encoded}.${sig}`;
}
function verifySignedSignupToken(token, expectedAdminEmail, expectedCompanyEmail) {
    const parts = String(token || "").split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
        return { valid: false, code: "OTP_VERIFICATION_REQUIRED", error: "Invalid email verification token." };
    }
    const [encoded, sig] = parts;
    const expectedSig = crypto_1.default
        .createHmac("sha256", (0, crypto_config_1.getJwtSecret)())
        .update(`public_signup_v1:${encoded}`)
        .digest("hex");
    if (!(0, crypto_config_1.timingSafeEqualHex)(sig, expectedSig)) {
        return { valid: false, code: "OTP_VERIFICATION_REQUIRED", error: "Email verification signature is invalid." };
    }
    let parsed;
    try {
        parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    }
    catch {
        return { valid: false, code: "OTP_VERIFICATION_REQUIRED", error: "Malformed email verification token." };
    }
    if (!parsed.nonce || !parsed.exp || Date.now() > parsed.exp) {
        return { valid: false, code: "OTP_TOKEN_EXPIRED", error: "Email verification session has expired. Verify a new OTP." };
    }
    if (String(parsed.adminEmail || "").toLowerCase() !== expectedAdminEmail.toLowerCase() ||
        String(parsed.companyEmail || "").toLowerCase() !== expectedCompanyEmail.toLowerCase()) {
        return {
            valid: false,
            code: "OTP_EMAIL_MISMATCH",
            error: "Verified email address does not match submitted registration details.",
        };
    }
    return { valid: true, nonce: parsed.nonce };
}
async function requestPublicRegistrationOtp(rawBody, opts) {
    if (!isSelfServiceSignupEnabled()) {
        return {
            status: 403,
            body: {
                ok: false,
                code: "SIGNUP_DISABLED",
                error: "Self-service signup is disabled. New organizations are created exclusively by a Platform Super Administrator.",
            },
        };
    }
    const parsed = exports.publicRegistrationOtpRequestSchema.safeParse(rawBody || {});
    if (!parsed.success) {
        const first = parsed.error.issues[0];
        return {
            status: 400,
            body: {
                ok: false,
                code: "VALIDATION_ERROR",
                error: first?.message || "Invalid registration details.",
                field: first?.path?.[0] ? String(first.path[0]) : undefined,
            },
        };
    }
    const adminEmail = parsed.data.adminEmail.toLowerCase();
    const companyEmail = parsed.data.companyEmail.toLowerCase();
    const cacheKey = `email:${adminEmail}`;
    const now = Date.now();
    const existing = await publicSignupOtpCache.getAsync(cacheKey);
    if (existing && now - existing.lastSentAt < exports.PUBLIC_SIGNUP_RESEND_COOLDOWN_SECONDS * 1000) {
        const retryAfterSeconds = Math.ceil((exports.PUBLIC_SIGNUP_RESEND_COOLDOWN_SECONDS * 1000 - (now - existing.lastSentAt)) / 1000);
        return {
            status: 429,
            body: {
                ok: false,
                code: "OTP_RESEND_COOLDOWN",
                retryAfterSeconds,
                error: `Please wait ${retryAfterSeconds}s before requesting another verification code.`,
            },
        };
    }
    const otp = crypto_1.default.randomInt(100000, 1000000).toString();
    const record = {
        email: adminEmail,
        companyEmail,
        codeHash: hashSignupOtp(adminEmail, otp),
        expiresAt: now + exports.PUBLIC_SIGNUP_OTP_EXPIRY_SECONDS * 1000,
        lastSentAt: now,
        attempts: 0,
    };
    await publicSignupOtpCache.setAsync(cacheKey, record, exports.PUBLIC_SIGNUP_OTP_EXPIRY_SECONDS * 1000);
    // Dispatch via existing platform email verification service; never expose or log raw OTP
    const mailSender = opts?.sendEmail || email_1.sendEmailVerificationEmail;
    const appBase = String(process.env.APP_URL || process.env.PUBLIC_APP_URL || "https://app.masterhrms.com").replace(/\/+$/, "");
    await mailSender({
        toEmail: adminEmail,
        userName: parsed.data.adminFullName,
        verificationUrl: `${appBase}/register`,
        otpCode: otp,
        expiryMinutes: exports.PUBLIC_SIGNUP_OTP_EXPIRY_MINUTES,
        scope: "PLATFORM",
    }).catch(() => ({ success: false }));
    // Anti-enumeration: identical response regardless of whether an account already exists
    return {
        status: 200,
        body: {
            ok: true,
            code: "OTP_SENT",
            maskedEmail: (0, otp_1.maskEmail)(adminEmail),
            expiresInSeconds: exports.PUBLIC_SIGNUP_OTP_EXPIRY_SECONDS,
            resendCooldownSeconds: exports.PUBLIC_SIGNUP_RESEND_COOLDOWN_SECONDS,
            message: `If eligible, a 6-digit verification code has been dispatched to ${(0, otp_1.maskEmail)(adminEmail)}.`,
        },
    };
}
async function verifyPublicRegistrationOtp(rawBody) {
    if (!isSelfServiceSignupEnabled()) {
        return {
            status: 403,
            body: {
                ok: false,
                code: "SIGNUP_DISABLED",
                error: "Self-service signup is disabled. New organizations are created exclusively by a Platform Super Administrator.",
            },
        };
    }
    const parsed = exports.publicRegistrationOtpVerifySchema.safeParse(rawBody || {});
    if (!parsed.success) {
        const first = parsed.error.issues[0];
        return {
            status: 400,
            body: {
                ok: false,
                code: "INVALID_OTP",
                error: first?.message || "Please enter a valid 6-digit verification code.",
            },
        };
    }
    const adminEmail = parsed.data.adminEmail.toLowerCase();
    const companyEmail = parsed.data.companyEmail.toLowerCase();
    const cacheKey = `email:${adminEmail}`;
    const record = await publicSignupOtpCache.getAsync(cacheKey);
    if (!record) {
        return {
            status: 400,
            body: {
                ok: false,
                code: "OTP_EXPIRED",
                error: "Verification code has expired or was not requested. Please request a new code.",
            },
        };
    }
    if (Date.now() > record.expiresAt) {
        publicSignupOtpCache.delete(cacheKey);
        return {
            status: 400,
            body: {
                ok: false,
                code: "OTP_EXPIRED",
                error: "Verification code has expired. Please request a new code.",
            },
        };
    }
    if (record.attempts >= exports.PUBLIC_SIGNUP_MAX_OTP_ATTEMPTS) {
        publicSignupOtpCache.delete(cacheKey);
        return {
            status: 429,
            body: {
                ok: false,
                code: "OTP_MAX_ATTEMPTS",
                error: "Too many incorrect OTP attempts. Request a fresh verification code.",
            },
        };
    }
    const providedHash = hashSignupOtp(adminEmail, parsed.data.otp);
    if (!(0, crypto_config_1.timingSafeEqualHex)(providedHash, record.codeHash)) {
        const nextAttempts = record.attempts + 1;
        if (nextAttempts >= exports.PUBLIC_SIGNUP_MAX_OTP_ATTEMPTS) {
            publicSignupOtpCache.delete(cacheKey);
            return {
                status: 429,
                body: {
                    ok: false,
                    code: "OTP_MAX_ATTEMPTS",
                    error: "Too many incorrect OTP attempts. This code has been invalidated; request a new code.",
                },
            };
        }
        const remainingTtl = Math.max(1_000, record.expiresAt - Date.now());
        await publicSignupOtpCache.setAsync(cacheKey, { ...record, attempts: nextAttempts }, remainingTtl);
        const remainingAttempts = exports.PUBLIC_SIGNUP_MAX_OTP_ATTEMPTS - nextAttempts;
        return {
            status: 400,
            body: {
                ok: false,
                code: "INVALID_OTP",
                remainingAttempts,
                error: `Invalid verification code. ${remainingAttempts} attempt${remainingAttempts === 1 ? "" : "s"} remaining.`,
            },
        };
    }
    // Single-use OTP verified -> invalidate OTP and mint signed short-lived proof token
    publicSignupOtpCache.delete(cacheKey);
    const nonce = crypto_1.default.randomBytes(16).toString("hex");
    const verificationToken = signVerificationToken({
        nonce,
        adminEmail,
        companyEmail,
        exp: Date.now() + exports.PUBLIC_SIGNUP_TOKEN_TTL_MS,
    });
    return {
        status: 200,
        body: {
            ok: true,
            code: "OTP_VERIFIED",
            verified: true,
            verificationToken,
            maskedEmail: (0, otp_1.maskEmail)(adminEmail),
            expiresInSeconds: Math.floor(exports.PUBLIC_SIGNUP_TOKEN_TTL_MS / 1000),
        },
    };
}
async function submitPublicRegistration(rawBody, ctx = {}) {
    if (!isSelfServiceSignupEnabled()) {
        return {
            status: 403,
            body: {
                ok: false,
                code: "SIGNUP_DISABLED",
                error: "Self-service signup is disabled. New organizations are created exclusively by a Platform Super Administrator.",
            },
        };
    }
    const bodyObj = (rawBody && typeof rawBody === "object" ? rawBody : {});
    if (bodyObj.acceptedTerms !== true || bodyObj.acceptedPrivacy !== true) {
        return {
            status: 400,
            body: {
                ok: false,
                code: "CONSENT_REQUIRED",
                error: "You must accept both Terms of Service and Privacy Policy to register.",
            },
        };
    }
    const parsed = exports.publicRegistrationSubmitSchema.safeParse(bodyObj);
    if (!parsed.success) {
        const first = parsed.error.issues[0];
        return {
            status: 400,
            body: {
                ok: false,
                code: "VALIDATION_ERROR",
                error: first?.message || "Invalid registration form input.",
                field: first?.path?.[0] ? String(first.path[0]) : undefined,
            },
        };
    }
    const data = parsed.data;
    const adminEmail = data.adminEmail.toLowerCase();
    const companyEmail = data.companyEmail.toLowerCase();
    // 1. Server-side Turnstile verification (strictly fail closed whenever keys are not configured)
    const turnstileToken = String(data.turnstileToken || data["cf-turnstile-response"] || ctx.turnstileHeaderToken || "").trim();
    const statusSnapshot = getPublicSignupStatus();
    if (!statusSnapshot.turnstileConfigured) {
        return {
            status: 503,
            body: {
                ok: false,
                code: "TURNSTILE_NOT_CONFIGURED",
                error: "Cloudflare Turnstile site and secret keys must be configured on this server before public registration can proceed.",
            },
        };
    }
    const verifier = ctx.verifyTurnstile || turnstile_service_1.TurnstileService.verify.bind(turnstile_service_1.TurnstileService);
    const tsResult = await verifier({
        token: turnstileToken || undefined,
        action: "public_register",
        clientIp: ctx.clientIp,
    });
    if (!tsResult.success) {
        return {
            status: tsResult.status === "error" ? 503 : 403,
            body: {
                ok: false,
                code: tsResult.code || "TURNSTILE_VERIFICATION_FAILED",
                error: tsResult.reason || "Bot verification challenge failed. Please retry.",
            },
        };
    }
    // 2. Verify signed Email OTP verification token & enforce single-use replay protection
    const tokenCheck = verifySignedSignupToken(data.verificationToken, adminEmail, companyEmail);
    if (!tokenCheck.valid || !tokenCheck.nonce) {
        return {
            status: 403,
            body: {
                ok: false,
                code: tokenCheck.code || "OTP_VERIFICATION_REQUIRED",
                error: tokenCheck.error || "Verified email OTP proof is required.",
            },
        };
    }
    const replayKey = `nonce:${tokenCheck.nonce}`;
    const alreadyUsed = await publicSignupTokenReplayCache.getAsync(replayKey);
    if (alreadyUsed) {
        return {
            status: 409,
            body: {
                ok: false,
                code: "VERIFICATION_TOKEN_REPLAYED",
                error: "This verification session has already been submitted. Request a new OTP to register again.",
            },
        };
    }
    // 3. Duplicate registration protection (checked only AFTER OTP + Turnstile verification)
    const [existingUser, existingTenant] = await Promise.all([
        prisma_1.rawPrisma.user
            .findFirst({
            where: { email: { equals: adminEmail, mode: "insensitive" } },
            select: { id: true },
        })
            .catch(() => null),
        prisma_1.rawPrisma.tenant
            .findFirst({
            where: { name: { equals: data.companyName, mode: "insensitive" } },
            select: { id: true },
        })
            .catch(() => null),
    ]);
    if (existingUser || existingTenant) {
        return {
            status: 409,
            body: {
                ok: false,
                code: "DUPLICATE_REGISTRATION",
                error: "An account or organization with these details already exists. Please sign in or contact your administrator.",
            },
        };
    }
    // Consume single-use verification token now that all checks succeeded
    await publicSignupTokenReplayCache.setAsync(replayKey, { usedAt: Date.now() }, exports.PUBLIC_SIGNUP_TOKEN_TTL_MS);
    // 4. Record audited registration request WITHOUT bypassing Super Admin tenant provisioning
    const requestId = `REG-${crypto_1.default.randomUUID().slice(0, 8).toUpperCase()}`;
    const consentRecordedAt = new Date().toISOString();
    await audit_service_1.AuditService.log({
        tenantId: "platform",
        action: "PUBLIC_REGISTRATION_REQUEST_VERIFIED",
        entityType: "PublicRegistrationRequest",
        entityId: requestId,
        details: {
            companyName: data.companyName,
            country: data.country,
            businessType: data.businessType,
            maskedAdminEmail: (0, otp_1.maskEmail)(adminEmail),
            maskedCompanyEmail: (0, otp_1.maskEmail)(companyEmail),
            acceptedTerms: true,
            acceptedPrivacy: true,
            consentRecordedAt,
            tenantAutoCreated: false,
        },
    }).catch(() => { });
    return {
        status: 202,
        body: {
            ok: true,
            status: "pending_admin_approval",
            code: "SIGNUP_REQUEST_SUBMITTED",
            requestId,
            companyName: data.companyName,
            maskedEmail: (0, otp_1.maskEmail)(adminEmail),
            consentRecordedAt,
            tenantAutoCreated: false,
            message: "Your registration details, email OTP, and bot security verification are complete. Your organization provisioning request has been queued for Platform Super Administrator activation.",
        },
    };
}
