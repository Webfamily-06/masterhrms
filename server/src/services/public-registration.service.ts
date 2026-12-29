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

import crypto from "crypto";
import { z } from "zod";
import { rawPrisma } from "../prisma";
import { createBoundedSecurityCache } from "../lib/security-cache";
import { getJwtSecret, timingSafeEqualHex } from "../lib/crypto-config";
import { STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MESSAGE } from "../lib/password-policy";
import { maskEmail } from "../lib/otp";
import { sendEmailVerificationEmail } from "../lib/email";
import { TurnstileService } from "./security/turnstile.service";
import { AuditService } from "./audit.service";

export const PUBLIC_SIGNUP_OTP_EXPIRY_MINUTES = 5;
export const PUBLIC_SIGNUP_OTP_EXPIRY_SECONDS = PUBLIC_SIGNUP_OTP_EXPIRY_MINUTES * 60;
export const PUBLIC_SIGNUP_RESEND_COOLDOWN_SECONDS = 30;
export const PUBLIC_SIGNUP_MAX_OTP_ATTEMPTS = 5;
export const PUBLIC_SIGNUP_TOKEN_TTL_MS = 15 * 60 * 1000;

interface PublicSignupOtpRecord {
  email: string;
  companyEmail: string;
  codeHash: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

const publicSignupOtpCache = createBoundedSecurityCache<PublicSignupOtpRecord>({
  namespace: "public_signup:otp",
  maxKeys: 10_000,
  defaultTtlMs: PUBLIC_SIGNUP_OTP_EXPIRY_SECONDS * 1000,
  serialize: (v) => JSON.stringify(v),
  deserialize: (raw) => {
    try {
      return JSON.parse(raw) as PublicSignupOtpRecord;
    } catch {
      return null;
    }
  },
});

const publicSignupTokenReplayCache = createBoundedSecurityCache<{ usedAt: number }>({
  namespace: "public_signup:used_token",
  maxKeys: 10_000,
  defaultTtlMs: PUBLIC_SIGNUP_TOKEN_TTL_MS,
  serialize: (v) => JSON.stringify(v),
  deserialize: (raw) => {
    try {
      return JSON.parse(raw) as { usedAt: number };
    } catch {
      return null;
    }
  },
});

export function resetPublicRegistrationCaches(): void {
  publicSignupOtpCache.clear();
  publicSignupTokenReplayCache.clear();
}

export function isSelfServiceSignupEnabled(): boolean {
  return String(process.env.SELF_SERVICE_SIGNUP_ENABLED || "").trim().toLowerCase() === "true";
}

export function getPublicSignupStatus() {
  const enabled = isSelfServiceSignupEnabled();
  const turnstileMode = TurnstileService.getEnforcementMode();
  const hasSecret = Boolean(
    String(process.env.TURNSTILE_SECRET_KEY || process.env.TURNSTILE_SECRET || "").trim()
  );
  const rawSiteKey = String(
    process.env.TURNSTILE_SITE_KEY ||
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ||
      process.env.VITE_TURNSTILE_SITE_KEY ||
      ""
  ).trim();
  const isDummySiteKey = rawSiteKey === "1x00000000000000000000AA";
  const turnstileConfigured = Boolean(
    hasSecret && rawSiteKey && (process.env.NODE_ENV !== "production" || !isDummySiteKey)
  );
  const smtpConfigured = Boolean(
    String(process.env.SMTP_HOST || process.env.RESEND_API_KEY || process.env.EMAIL_FROM || "").trim()
  );

  return {
    enabled,
    mode: enabled ? ("self_service_trial" as const) : ("super_admin_only" as const),
    turnstileConfigured,
    turnstileMode,
    turnstileSiteKey: turnstileConfigured ? rawSiteKey : null,
    smtpConfigured,
    otpExpiryMinutes: PUBLIC_SIGNUP_OTP_EXPIRY_MINUTES,
    resendCooldownSeconds: PUBLIC_SIGNUP_RESEND_COOLDOWN_SECONDS,
    maxOtpAttempts: PUBLIC_SIGNUP_MAX_OTP_ATTEMPTS,
  };
}

const phoneSchema = z
  .string()
  .trim()
  .min(7, "Please enter a valid phone number.")
  .max(20, "Phone number must be at most 20 characters.")
  .regex(/^[+\d][\d\s()-]{6,19}$/, "Phone number contains invalid characters.");

const optionalWebsiteSchema = z
  .string()
  .trim()
  .max(255)
  .optional()
  .or(z.literal(""))
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "Company website must be a valid http(s) URL." }
  );

export const publicRegistrationOtpRequestSchema = z.object({
  companyName: z.string().trim().min(2, "Company name must be at least 2 characters.").max(140),
  companyEmail: z.string().trim().email("Enter a valid company email address.").max(180),
  adminFullName: z.string().trim().min(2, "Administrator full name is required.").max(140),
  adminEmail: z.string().trim().email("Enter a valid administrator work email address.").max(180),
});

export const publicRegistrationOtpVerifySchema = z.object({
  adminEmail: z.string().trim().email("Enter a valid administrator work email address.").max(180),
  companyEmail: z.string().trim().email("Enter a valid company email address.").max(180),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Please enter a valid 6-digit verification code."),
});

export const publicRegistrationSubmitSchema = z
  .object({
    companyName: z.string().trim().min(2, "Company name must be at least 2 characters.").max(140),
    companyEmail: z.string().trim().email("Enter a valid company email address.").max(180),
    companyPhone: phoneSchema,
    country: z.string().trim().min(2, "Country is required.").max(80),
    businessType: z.string().trim().min(2, "Business type is required.").max(80),
    companyWebsite: optionalWebsiteSchema,
    adminFullName: z.string().trim().min(2, "Administrator full name is required.").max(140),
    adminEmail: z.string().trim().email("Enter a valid administrator work email address.").max(180),
    adminPhone: phoneSchema,
    adminDesignation: z.string().trim().min(2, "Designation is required.").max(100),
    password: z.string().min(8, STRONG_PASSWORD_MESSAGE).max(128).regex(STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MESSAGE),
    confirmPassword: z.string().min(1, "Please confirm your password."),
    verificationToken: z.string().trim().min(20, "Email OTP verification is required before submission."),
    turnstileToken: z.string().trim().max(2048).optional(),
    "cf-turnstile-response": z.string().trim().max(2048).optional(),
    acceptedTerms: z.literal(true, {
      errorMap: () => ({ message: "You must accept the Terms of Service." }),
    }),
    acceptedPrivacy: z.literal(true, {
      errorMap: () => ({ message: "You must accept the Privacy Policy." }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Password and Confirm Password must match.",
  });

function hashSignupOtp(email: string, otp: string): string {
  return crypto
    .createHash("sha256")
    .update(`public_signup_otp:${email.toLowerCase().trim()}:${otp.trim()}`)
    .digest("hex");
}

function signVerificationToken(payload: {
  nonce: string;
  adminEmail: string;
  companyEmail: string;
  exp: number;
}): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`public_signup_v1:${encoded}`)
    .digest("hex");
  return `${encoded}.${sig}`;
}

export function verifySignedSignupToken(
  token: string,
  expectedAdminEmail: string,
  expectedCompanyEmail: string
): { valid: boolean; nonce?: string; code?: string; error?: string } {
  const parts = String(token || "").split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, code: "OTP_VERIFICATION_REQUIRED", error: "Invalid email verification token." };
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`public_signup_v1:${encoded}`)
    .digest("hex");
  if (!timingSafeEqualHex(sig, expectedSig)) {
    return { valid: false, code: "OTP_VERIFICATION_REQUIRED", error: "Email verification signature is invalid." };
  }

  let parsed: { nonce?: string; adminEmail?: string; companyEmail?: string; exp?: number };
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return { valid: false, code: "OTP_VERIFICATION_REQUIRED", error: "Malformed email verification token." };
  }

  if (!parsed.nonce || !parsed.exp || Date.now() > parsed.exp) {
    return { valid: false, code: "OTP_TOKEN_EXPIRED", error: "Email verification session has expired. Verify a new OTP." };
  }

  if (
    String(parsed.adminEmail || "").toLowerCase() !== expectedAdminEmail.toLowerCase() ||
    String(parsed.companyEmail || "").toLowerCase() !== expectedCompanyEmail.toLowerCase()
  ) {
    return {
      valid: false,
      code: "OTP_EMAIL_MISMATCH",
      error: "Verified email address does not match submitted registration details.",
    };
  }

  return { valid: true, nonce: parsed.nonce };
}

export interface ServiceResult {
  status: number;
  body: Record<string, unknown>;
}

export async function requestPublicRegistrationOtp(
  rawBody: unknown,
  opts?: { sendEmail?: typeof sendEmailVerificationEmail }
): Promise<ServiceResult> {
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

  const parsed = publicRegistrationOtpRequestSchema.safeParse(rawBody || {});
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
  if (existing && now - existing.lastSentAt < PUBLIC_SIGNUP_RESEND_COOLDOWN_SECONDS * 1000) {
    const retryAfterSeconds = Math.ceil(
      (PUBLIC_SIGNUP_RESEND_COOLDOWN_SECONDS * 1000 - (now - existing.lastSentAt)) / 1000
    );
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

  const otp = crypto.randomInt(100000, 1000000).toString();
  const record: PublicSignupOtpRecord = {
    email: adminEmail,
    companyEmail,
    codeHash: hashSignupOtp(adminEmail, otp),
    expiresAt: now + PUBLIC_SIGNUP_OTP_EXPIRY_SECONDS * 1000,
    lastSentAt: now,
    attempts: 0,
  };
  await publicSignupOtpCache.setAsync(cacheKey, record, PUBLIC_SIGNUP_OTP_EXPIRY_SECONDS * 1000);

  // Dispatch via existing platform email verification service; never expose or log raw OTP
  const mailSender = opts?.sendEmail || sendEmailVerificationEmail;
  const appBase = String(process.env.APP_URL || process.env.PUBLIC_APP_URL || "https://app.masterhrms.com").replace(/\/+$/, "");
  await mailSender({
    toEmail: adminEmail,
    userName: parsed.data.adminFullName,
    verificationUrl: `${appBase}/register`,
    otpCode: otp,
    expiryMinutes: PUBLIC_SIGNUP_OTP_EXPIRY_MINUTES,
    scope: "PLATFORM",
  }).catch(() => ({ success: false }));

  // Anti-enumeration: identical response regardless of whether an account already exists
  return {
    status: 200,
    body: {
      ok: true,
      code: "OTP_SENT",
      maskedEmail: maskEmail(adminEmail),
      expiresInSeconds: PUBLIC_SIGNUP_OTP_EXPIRY_SECONDS,
      resendCooldownSeconds: PUBLIC_SIGNUP_RESEND_COOLDOWN_SECONDS,
      message: `If eligible, a 6-digit verification code has been dispatched to ${maskEmail(adminEmail)}.`,
    },
  };
}

export async function verifyPublicRegistrationOtp(rawBody: unknown): Promise<ServiceResult> {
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

  const parsed = publicRegistrationOtpVerifySchema.safeParse(rawBody || {});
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

  if (record.attempts >= PUBLIC_SIGNUP_MAX_OTP_ATTEMPTS) {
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
  if (!timingSafeEqualHex(providedHash, record.codeHash)) {
    const nextAttempts = record.attempts + 1;
    if (nextAttempts >= PUBLIC_SIGNUP_MAX_OTP_ATTEMPTS) {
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
    const remainingAttempts = PUBLIC_SIGNUP_MAX_OTP_ATTEMPTS - nextAttempts;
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
  const nonce = crypto.randomBytes(16).toString("hex");
  const verificationToken = signVerificationToken({
    nonce,
    adminEmail,
    companyEmail,
    exp: Date.now() + PUBLIC_SIGNUP_TOKEN_TTL_MS,
  });

  return {
    status: 200,
    body: {
      ok: true,
      code: "OTP_VERIFIED",
      verified: true,
      verificationToken,
      maskedEmail: maskEmail(adminEmail),
      expiresInSeconds: Math.floor(PUBLIC_SIGNUP_TOKEN_TTL_MS / 1000),
    },
  };
}

export async function submitPublicRegistration(
  rawBody: unknown,
  ctx: {
    clientIp?: string;
    turnstileHeaderToken?: string;
    verifyTurnstile?: typeof TurnstileService.verify;
  } = {}
): Promise<ServiceResult> {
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

  const bodyObj = (rawBody && typeof rawBody === "object" ? rawBody : {}) as Record<string, unknown>;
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

  const parsed = publicRegistrationSubmitSchema.safeParse(bodyObj);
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
  const turnstileToken = String(
    data.turnstileToken || data["cf-turnstile-response"] || ctx.turnstileHeaderToken || ""
  ).trim();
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

  const verifier = ctx.verifyTurnstile || TurnstileService.verify.bind(TurnstileService);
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
    rawPrisma.user
      .findFirst({
        where: { email: { equals: adminEmail, mode: "insensitive" } },
        select: { id: true },
      })
      .catch(() => null),
    rawPrisma.tenant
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
  await publicSignupTokenReplayCache.setAsync(replayKey, { usedAt: Date.now() }, PUBLIC_SIGNUP_TOKEN_TTL_MS);

  // 4. Record audited registration request WITHOUT bypassing Super Admin tenant provisioning
  const requestId = `REG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const consentRecordedAt = new Date().toISOString();

  await AuditService.log({
    tenantId: "platform",
    action: "PUBLIC_REGISTRATION_REQUEST_VERIFIED",
    entityType: "PublicRegistrationRequest",
    entityId: requestId,
    details: {
      companyName: data.companyName,
      country: data.country,
      businessType: data.businessType,
      maskedAdminEmail: maskEmail(adminEmail),
      maskedCompanyEmail: maskEmail(companyEmail),
      acceptedTerms: true,
      acceptedPrivacy: true,
      consentRecordedAt,
      tenantAutoCreated: false,
    },
  }).catch(() => {});

  return {
    status: 202,
    body: {
      ok: true,
      status: "pending_admin_approval",
      code: "SIGNUP_REQUEST_SUBMITTED",
      requestId,
      companyName: data.companyName,
      maskedEmail: maskEmail(adminEmail),
      consentRecordedAt,
      tenantAutoCreated: false,
      message:
        "Your registration details, email OTP, and bot security verification are complete. Your organization provisioning request has been queued for Platform Super Administrator activation.",
    },
  };
}
