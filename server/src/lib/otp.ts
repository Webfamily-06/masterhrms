import crypto from "crypto";
import { prisma } from "../prisma";
import { timingSafeEqualHex } from "./crypto-config";

export const OTP_EXPIRY_MINUTES = 5;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 30;

export type OtpPurpose = "login_2fa" | "password_reset" | "email_verify" | "2fa_setup" | "password_change";

function otpPurposeWhere(purpose: OtpPurpose) {
  if (purpose === "login_2fa") {
    return {
      OR: [
        { codeHash: { startsWith: "login_2fa:" } },
        { NOT: { codeHash: { contains: ":" } } },
      ],
    };
  }
  return { codeHash: { startsWith: `${purpose}:` } };
}

/**
 * Generate cryptographically secure 6-digit numeric OTP
 */
export function generateSecureOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Hash OTP using SHA-256 for secure database storage (optionally bound to purpose)
 */
export function hashOtp(otp: string, purpose?: OtpPurpose): string {
  const material = purpose ? `${purpose}:${otp.trim()}` : otp.trim();
  return crypto.createHash("sha256").update(material).digest("hex");
}

/**
 * Mask email address for secure public display: e.g. john.doe@company.com -> j••••e@company.com
 */
export function maskEmail(email: string): string {
  if (!email || !email.includes("@")) return "••••@••••";
  const [local, domain] = email.split("@");
  if (local.length <= 2) {
    return local.charAt(0) + "•••@" + domain;
  }
  const first = local.charAt(0);
  const last = local.charAt(local.length - 1);
  return first + "•".repeat(Math.max(local.length - 2, 4)) + last + "@" + domain;
}

/**
 * Check if user is eligible to resend OTP based on 30s cooldown (optionally scoped by purpose)
 */
export async function checkResendEligibility(
  userId: string,
  purpose?: OtpPurpose
): Promise<{
  allowed: boolean;
  secondsRemaining: number;
}> {
  const latestOtp = await prisma.twoFactorOtp.findFirst({
    where: {
      userId,
      ...(purpose ? otpPurposeWhere(purpose) : {}),
    },
    orderBy: { createdAt: "desc" },
  });

  if (!latestOtp) {
    return { allowed: true, secondsRemaining: 0 };
  }

  const elapsedMs = Date.now() - latestOtp.createdAt.getTime();
  const cooldownMs = RESEND_COOLDOWN_SECONDS * 1000;

  if (elapsedMs < cooldownMs) {
    const remainingSec = Math.ceil((cooldownMs - elapsedMs) / 1000);
    return { allowed: false, secondsRemaining: remainingSec };
  }

  return { allowed: true, secondsRemaining: 0 };
}

/**
 * Invalidate existing OTPs for this purpose and generate a fresh 6-digit OTP
 */
export async function createOrReplaceOtp(
  userId: string,
  purpose: OtpPurpose = "login_2fa"
): Promise<{
  otp: string;
  expiresAt: Date;
}> {
  // Invalidate any existing unused OTPs for the same purpose only
  await prisma.twoFactorOtp.updateMany({
    where: {
      userId,
      usedAt: null,
      ...otpPurposeWhere(purpose),
    },
    data: {
      usedAt: new Date(),
    },
  });

  const otp = generateSecureOtp();
  const digest = hashOtp(otp, purpose);
  const codeHash = `${purpose}:${digest}`;
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  await prisma.twoFactorOtp.create({
    data: {
      userId,
      codeHash,
      expiresAt,
      attemptCount: 0,
    },
  });

  return { otp, expiresAt };
}

/**
 * Verify submitted OTP against purpose-bound database hash (constant-time comparison)
 */
export async function verifyOtpCode(
  userId: string,
  rawCode: string,
  purpose: OtpPurpose = "login_2fa"
): Promise<{ valid: boolean; error?: string }> {
  const cleanCode = String(rawCode || "").trim().replace(/\s+/g, "");

  if (!/^\d{6}$/.test(cleanCode)) {
    return { valid: false, error: "Please enter a valid 6-digit verification code." };
  }

  const latestOtp = await prisma.twoFactorOtp.findFirst({
    where: {
      userId,
      usedAt: null,
      ...otpPurposeWhere(purpose),
    },
    orderBy: { createdAt: "desc" },
  });

  if (!latestOtp) {
    return {
      valid: false,
      error: "This verification code has expired or was not requested. Please request a new code.",
    };
  }

  const now = new Date();

  // Check Expiration
  if (latestOtp.expiresAt.getTime() < now.getTime()) {
    await prisma.twoFactorOtp.updateMany({
      where: { id: latestOtp.id, usedAt: null },
      data: { usedAt: now },
    });
    return {
      valid: false,
      error: "This verification code has expired. Please request a new code.",
    };
  }

  // Check Attempt Limit
  if (latestOtp.attemptCount >= MAX_ATTEMPTS) {
    await prisma.twoFactorOtp.updateMany({
      where: { id: latestOtp.id, usedAt: null },
      data: { usedAt: now },
    });
    return {
      valid: false,
      error: "Too many incorrect attempts. This code has been invalidated. Please request a new code.",
    };
  }

  const storedRaw = String(latestOtp.codeHash || "");
  const isPrefixed = storedRaw.startsWith(`${purpose}:`);
  const storedDigest = isPrefixed ? storedRaw.slice(purpose.length + 1) : storedRaw;
  const inputHash = isPrefixed ? hashOtp(cleanCode, purpose) : hashOtp(cleanCode);

  if (!timingSafeEqualHex(inputHash, storedDigest)) {
    const newCount = latestOtp.attemptCount + 1;
    const isFinalAttempt = newCount >= MAX_ATTEMPTS;
    const failedUpdate = await prisma.twoFactorOtp.updateMany({
      where: {
        id: latestOtp.id,
        usedAt: null,
        attemptCount: { lt: MAX_ATTEMPTS },
      },
      data: {
        attemptCount: { increment: 1 },
        ...(isFinalAttempt ? { usedAt: now } : {}),
      },
    });

    const remaining = MAX_ATTEMPTS - newCount;
    if (failedUpdate.count === 0 || remaining <= 0) {
      return {
        valid: false,
        error: "Too many incorrect attempts. This code has been invalidated. Please request a new code.",
      };
    }

    return {
      valid: false,
      error: "Invalid verification code. " + remaining + " attempt" + (remaining === 1 ? "" : "s") + " remaining.",
    };
  }

  // OTP Matches! Consume atomically (prevents parallel replay race)
  const consumed = await prisma.twoFactorOtp.updateMany({
    where: {
      id: latestOtp.id,
      usedAt: null,
      expiresAt: { gt: now },
      attemptCount: { lt: MAX_ATTEMPTS },
    },
    data: {
      verifiedAt: now,
      usedAt: now,
    },
  });

  if (consumed.count === 0) {
    return {
      valid: false,
      error: "This verification code has expired or has already been used. Please request a new code.",
    };
  }

  return { valid: true };
}
