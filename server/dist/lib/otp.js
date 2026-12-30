"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OTP_EXPIRY_MINUTES = void 0;
exports.generateSecureOtp = generateSecureOtp;
exports.hashOtp = hashOtp;
exports.maskEmail = maskEmail;
exports.checkResendEligibility = checkResendEligibility;
exports.createOrReplaceOtp = createOrReplaceOtp;
exports.verifyOtpCode = verifyOtpCode;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const crypto_config_1 = require("./crypto-config");
exports.OTP_EXPIRY_MINUTES = 5;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 30;
function otpPurposeWhere(purpose) {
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
function generateSecureOtp() {
    return crypto_1.default.randomInt(100000, 1000000).toString();
}
/**
 * Hash OTP using SHA-256 for secure database storage (optionally bound to purpose)
 */
function hashOtp(otp, purpose) {
    const material = purpose ? `${purpose}:${otp.trim()}` : otp.trim();
    return crypto_1.default.createHash("sha256").update(material).digest("hex");
}
/**
 * Mask email address for secure public display: e.g. john.doe@company.com -> j••••e@company.com
 */
function maskEmail(email) {
    if (!email || !email.includes("@"))
        return "••••@••••";
    const [local, domain] = email.split("@");
    if (local.length <= 2) {
        return local.charAt(0) + "•••@" + domain;
    }
    const first = local.charAt(0);
    const last = local.charAt(local.length - 1);
    return first + "•".repeat(Math.max(local.length - 2, 4)) + last + "@" + domain;
}
/**
 * Check if user is eligible to resend OTP based on 30s cooldown
 */
async function checkResendEligibility(userId) {
    const latestOtp = await prisma_1.prisma.twoFactorOtp.findFirst({
        where: { userId },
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
async function createOrReplaceOtp(userId, purpose = "login_2fa") {
    // Invalidate any existing unused OTPs for the same purpose only
    await prisma_1.prisma.twoFactorOtp.updateMany({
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
    const expiresAt = new Date(Date.now() + exports.OTP_EXPIRY_MINUTES * 60 * 1000);
    await prisma_1.prisma.twoFactorOtp.create({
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
async function verifyOtpCode(userId, rawCode, purpose = "login_2fa") {
    const cleanCode = String(rawCode || "").trim().replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleanCode)) {
        return { valid: false, error: "Please enter a valid 6-digit verification code." };
    }
    const latestOtp = await prisma_1.prisma.twoFactorOtp.findFirst({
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
    // Check Expiration
    if (latestOtp.expiresAt.getTime() < Date.now()) {
        await prisma_1.prisma.twoFactorOtp.update({
            where: { id: latestOtp.id },
            data: { usedAt: new Date() },
        });
        return {
            valid: false,
            error: "This verification code has expired. Please request a new code.",
        };
    }
    // Check Attempt Limit
    if (latestOtp.attemptCount >= MAX_ATTEMPTS) {
        await prisma_1.prisma.twoFactorOtp.update({
            where: { id: latestOtp.id },
            data: { usedAt: new Date() },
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
    if (!(0, crypto_config_1.timingSafeEqualHex)(inputHash, storedDigest)) {
        const newCount = latestOtp.attemptCount + 1;
        await prisma_1.prisma.twoFactorOtp.update({
            where: { id: latestOtp.id },
            data: { attemptCount: newCount },
        });
        const remaining = MAX_ATTEMPTS - newCount;
        if (remaining <= 0) {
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
    // OTP Matches! Mark as verified and used
    await prisma_1.prisma.twoFactorOtp.update({
        where: { id: latestOtp.id },
        data: {
            verifiedAt: new Date(),
            usedAt: new Date(),
        },
    });
    return { valid: true };
}
