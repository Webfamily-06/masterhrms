import crypto from "crypto";
import speakeasy from "speakeasy";
import QRCode from "qrcode";
import { prisma, rawPrisma } from "../../prisma";
import { encryptSecret, decryptSecret } from "../../services/settings/settings.service";
import { AuditService } from "../../services/audit.service";
import { OutboxService } from "../../services/outbox.service";

function emitMfaAudit(params: {
  tenantId?: string | null;
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  outcome: "SUCCESS" | "FAILURE" | "DENIED";
  severity?: "info" | "warn" | "high" | "critical";
  entityId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, any>;
}): Promise<any> {
  if (typeof (AuditService as any)?.logSecurityEvent === "function") {
    return (AuditService as any)
      .logSecurityEvent({
        ...params,
        category: "mfa",
        entityType: "User",
        entityId: params.entityId || params.actorId || "unknown",
      })
      .catch(() => null);
  }
  if (params.tenantId && typeof (AuditService as any)?.logMutation === "function") {
    return AuditService.logMutation({
      tenantId: params.tenantId,
      actorId: params.actorId,
      actorEmail: params.actorEmail,
      action: params.action,
      entityType: "User",
      entityId: params.entityId || params.actorId || "unknown",
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      metadata: params.metadata,
    }).catch(() => null);
  }
  return Promise.resolve(null);
}
import { createBoundedSecurityCache } from "../../lib/security-cache";
import { verifyPasswordQueued } from "../../lib/password-worker-pool";

const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes lockout
const TOTP_REPLAY_TTL_MS = 90 * 1000;
const PENDING_TOTP_SETTING_GROUP = "2fa_pending_setup";
const PENDING_TOTP_SETTING_KEY = "totp";
const PENDING_TOTP_TTL_MS = 15 * 60 * 1000; // 15 minutes pending enrollment expiry

// Bounded TTL replay cache (with optional Redis write-through when configured)
const replayCache = createBoundedSecurityCache<number>({
  namespace: "auth:totp_replay",
  maxKeys: 20_000,
  defaultTtlMs: TOTP_REPLAY_TTL_MS,
  serialize: (val) => String(val),
  deserialize: (raw) => {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  },
});

// Bounded TTL brute-force failure tracker (with optional Redis write-through when configured)
const failureTracker = createBoundedSecurityCache<{ count: number; lockedUntil: number }>({
  namespace: "auth:totp_failures",
  maxKeys: 20_000,
  defaultTtlMs: LOCKOUT_MS,
  serialize: (state) => JSON.stringify(state),
  deserialize: (raw) => {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.count === "number" && typeof parsed.lockedUntil === "number") {
        return parsed as { count: number; lockedUntil: number };
      }
      return null;
    } catch {
      return null;
    }
  },
});

export function resetTwoFactorSecurityCachesForTest(): void {
  replayCache.clear();
  failureTracker.clear();
}

interface PendingTotpSetupPayload {
  encryptedSecret: string;
  hashedBackupCodes: StoredBackupCodeEntry[];
  expiresAt: string;
  createdAt: string;
}

export interface StoredBackupCodeEntry {
  hash: string;
  createdAt: string;
  expiresAt: string;
}

const BACKUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 unambiguous chars (5 bits/char)
const DEFAULT_BACKUP_CODE_TTL_DAYS = Number(process.env.BACKUP_CODE_TTL_DAYS || 365);

export function hashBackupCode(rawCode: string): string {
  const normalized = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

/**
 * SEC-005: Cryptographically secure backup code generator using crypto.randomInt().
 * Generates 8-character codes (XXXX-XXXX) with 40 bits of entropy from an unambiguous alphabet.
 */
export function generateRandomBackupCodes(count = 8): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    let part1 = "";
    let part2 = "";
    for (let j = 0; j < 4; j++) {
      part1 += BACKUP_CODE_ALPHABET[crypto.randomInt(0, BACKUP_CODE_ALPHABET.length)];
      part2 += BACKUP_CODE_ALPHABET[crypto.randomInt(0, BACKUP_CODE_ALPHABET.length)];
    }
    codes.add(`${part1}-${part2}`);
  }
  return Array.from(codes);
}

export function createHashedBackupCodeEntries(
  rawCodes: string[],
  ttlDays = DEFAULT_BACKUP_CODE_TTL_DAYS
): StoredBackupCodeEntry[] {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000).toISOString();
  const createdAt = now.toISOString();
  return rawCodes.map((code) => ({
    hash: hashBackupCode(code),
    createdAt,
    expiresAt,
  }));
}

function timingSafeHexMatch(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || a.length === 0) {
    return false;
  }
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export class TwoFactorService {
  private static getDb() {
    return rawPrisma || prisma;
  }

  /**
   * Pack AES-256-GCM components into storage string: iv:authTag:ciphertext
   */
  private static serializeEncryptedSecret(secretBase32: string): string {
    const enc = encryptSecret(secretBase32);
    return `${enc.iv}:${enc.authTag}:${enc.ciphertext}`;
  }

  /**
   * Unpack and decrypt stored secret
   */
  private static deserializeEncryptedSecret(stored: string): string {
    const parts = stored.split(":");
    if (parts.length !== 3) {
      throw new Error("Invalid encrypted secret format");
    }
    const [iv, authTag, ciphertext] = parts;
    return decryptSecret(ciphertext, iv, authTag);
  }

  /**
   * Check if user is locked out due to excessive failed attempts
   */
  public static isLockedOut(userId: string): { locked: boolean; secondsRemaining: number } {
    const state = failureTracker.get(userId);
    if (!state) return { locked: false, secondsRemaining: 0 };
    if (state.count >= MAX_FAILURES && Date.now() < state.lockedUntil) {
      const seconds = Math.ceil((state.lockedUntil - Date.now()) / 1000);
      return { locked: true, secondsRemaining: seconds };
    }
    return { locked: false, secondsRemaining: 0 };
  }

  /**
   * Record a failed attempt
   */
  public static recordFailure(userId: string): { locked: boolean; attemptsLeft: number } {
    const now = Date.now();
    const state = failureTracker.get(userId) || { count: 0, lockedUntil: 0 };
    state.count += 1;
    if (state.count >= MAX_FAILURES) {
      state.lockedUntil = now + LOCKOUT_MS;
      failureTracker.set(userId, state);
      return { locked: true, attemptsLeft: 0 };
    }
    failureTracker.set(userId, state);
    return { locked: false, attemptsLeft: MAX_FAILURES - state.count };
  }

  /**
   * Clear failure tracker on successful verification
   */
  public static clearFailures(userId: string): void {
    failureTracker.delete(userId);
  }

  /**
   * Step 1: Initiate TOTP Enrollment
   * Generates a base32 secret, otpauth URL, QR Code Data URL, and 8 backup codes.
   * Stores pending setup in `Setting` (`scope: USER`, `group: 2fa_pending_setup`, `key: totp`, 15m TTL)
   * WITHOUT overwriting any active live `user.twoFactorSecret` or `user.twoFactorBackupCodes`.
   * When 2FA is already enabled, requires re-authentication via currentPassword or currentTotp.
   */
  public static async initiateTotpSetup(
    userId: string,
    tenantId?: string,
    actorContext?: { ipAddress?: string; userAgent?: string },
    reauth?: { currentPassword?: string; currentTotp?: string }
  ) {
    const db = this.getDb();
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        twoFactorEnabled: true,
        twoFactorSecret: true,
      },
    });

    if (!user) {
      throw new Error("User not found");
    }

    // If TOTP 2FA is already active, require fresh re-authentication before issuing a replacement pending secret
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      const providedTotp = reauth?.currentTotp ? String(reauth.currentTotp).trim() : "";
      const providedPassword = reauth?.currentPassword ? String(reauth.currentPassword) : "";
      if (!providedTotp && !providedPassword) {
        throw new Error(
          "Two-Factor Authentication is already enabled. Please provide your current password or 6-digit authenticator code to reconfigure 2FA."
        );
      }
      if (providedTotp) {
        const verified = await this.verifyTotpOrBackup(userId, providedTotp, tenantId, actorContext);
        if (!verified.valid) {
          throw new Error(verified.error || "Invalid current authenticator code.");
        }
      } else if (providedPassword) {
        const pwdMatch = await verifyPasswordQueued(providedPassword, user.passwordHash);
        if (!pwdMatch) {
          throw new Error("Incorrect current password.");
        }
      }
    }

    const secret = speakeasy.generateSecret({
      length: 20,
      name: `MasterHRMS (${user.email})`,
      issuer: "MasterHRMS",
    });

    const otpauthUrl = speakeasy.otpauthURL({
      secret: secret.base32,
      label: `MasterHRMS (${user.email})`,
      issuer: "MasterHRMS",
      encoding: "base32",
    });

    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);
    const rawBackupCodes = generateRandomBackupCodes(8);
    const hashedBackupCodes = createHashedBackupCodeEntries(rawBackupCodes);

    const encryptedSecretStr = this.serializeEncryptedSecret(secret.base32);

    const pendingPayload: PendingTotpSetupPayload = {
      encryptedSecret: encryptedSecretStr,
      hashedBackupCodes,
      expiresAt: new Date(Date.now() + PENDING_TOTP_TTL_MS).toISOString(),
      createdAt: new Date().toISOString(),
    };

    // Persist pending TOTP setup safely in Setting without touching live User.twoFactorSecret
    const existingPending = await db.setting.findFirst({
      where: {
        scope: "USER",
        scopeId: userId,
        group: PENDING_TOTP_SETTING_GROUP,
        key: PENDING_TOTP_SETTING_KEY,
      },
    });

    if (existingPending) {
      await db.setting.update({
        where: { id: existingPending.id },
        data: {
          valueJson: pendingPayload as any,
          valueType: "json",
          isSecret: true,
        },
      });
    } else {
      await db.setting.create({
        data: {
          scope: "USER",
          scopeId: userId,
          group: PENDING_TOTP_SETTING_GROUP,
          key: PENDING_TOTP_SETTING_KEY,
          valueJson: pendingPayload as any,
          valueType: "json",
          isSecret: true,
        },
      });
    }

    await emitMfaAudit({
      tenantId: tenantId || null,
      actorId: userId,
      actorEmail: user.email,
      action: "two_factor.setup_initiated",
      outcome: "SUCCESS",
      severity: "info",
      entityId: userId,
      ipAddress: actorContext?.ipAddress,
      userAgent: actorContext?.userAgent,
      metadata: { method: "TOTP" },
    });

    // Return the raw secret and backup codes ONLY during enrollment
    return {
      secret: secret.base32,
      qrCode: qrCodeDataUrl,
      otpauthUrl,
      backupCodes: rawBackupCodes,
    };
  }

  /**
   * Step 2: Confirm TOTP Setup
   * Verifies the submitted 6-digit code against the pending setup secret stored in `Setting`.
   * Enforces brute-force lockout tracking and promotes secret + backup codes into `User` only on valid TOTP.
   */
  public static async confirmTotpSetup(
    userId: string,
    token: string,
    tenantId?: string,
    actorContext?: { ipAddress?: string; userAgent?: string }
  ) {
    const lockout = this.isLockedOut(userId);
    if (lockout.locked) {
      return {
        success: false,
        rateLimited: true,
        secondsRemaining: lockout.secondsRemaining,
        error: `Too many failed attempts. Account temporarily locked for ${Math.ceil(
          lockout.secondsRemaining / 60
        )} minutes.`,
      };
    }

    const cleanToken = String(token || "").trim();
    if (!/^\d{6}$/.test(cleanToken)) {
      return { success: false, error: "Verification code must be 6 digits." };
    }

    const db = this.getDb();
    const [user, pendingSetting] = await Promise.all([
      db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          twoFactorEnabled: true,
          twoFactorSecret: true,
          twoFactorBackupCodes: true,
        },
      }),
      db.setting?.findFirst
        ? db.setting.findFirst({
            where: {
              scope: "USER",
              scopeId: userId,
              group: PENDING_TOTP_SETTING_GROUP,
              key: PENDING_TOTP_SETTING_KEY,
            },
          })
        : Promise.resolve(null),
    ]);

    if (!user) {
      return { success: false, error: "User not found." };
    }

    let encryptedSecretToVerify: string | null = null;
    let hashedBackupCodesToPromote: StoredBackupCodeEntry[] | null = null;

    if (pendingSetting?.valueJson) {
      const pending = pendingSetting.valueJson as Partial<PendingTotpSetupPayload>;
      if (!pending.expiresAt || new Date(pending.expiresAt).getTime() <= Date.now()) {
        await db.setting.delete({ where: { id: pendingSetting.id } }).catch(() => {});
        return { success: false, error: "2FA setup session has expired. Please initiate setup again." };
      }
      if (pending.encryptedSecret) {
        encryptedSecretToVerify = pending.encryptedSecret;
        hashedBackupCodesToPromote = Array.isArray(pending.hashedBackupCodes)
          ? pending.hashedBackupCodes
          : null;
      }
    } else if (!user.twoFactorEnabled && user.twoFactorSecret) {
      // Backward compatibility for legacy pending enrollments stored directly on User before upgrade
      encryptedSecretToVerify = user.twoFactorSecret;
    }

    if (!encryptedSecretToVerify) {
      return { success: false, error: "2FA setup has not been initiated." };
    }

    let decryptedSecret: string;
    try {
      decryptedSecret = this.deserializeEncryptedSecret(encryptedSecretToVerify);
    } catch {
      return { success: false, error: "Failed to decrypt secret key." };
    }

    const isValid = speakeasy.totp.verify({
      secret: decryptedSecret,
      encoding: "base32",
      token: cleanToken,
      window: 1, // ±30s drift tolerance
    });

    if (!isValid) {
      const failureResult = this.recordFailure(userId);
      await emitMfaAudit({
        tenantId: tenantId || null,
        actorId: userId,
        actorEmail: user.email,
        action: "MFA_VERIFY_FAILED",
        outcome: "FAILURE",
        severity: failureResult.locked ? "high" : "warn",
        entityId: userId,
        ipAddress: actorContext?.ipAddress,
        userAgent: actorContext?.userAgent,
        metadata: {
          method: "TOTP",
          stage: "setup_confirm",
          locked: failureResult.locked,
          attemptsLeft: failureResult.attemptsLeft,
        },
      });
      if (failureResult.locked) {
        return {
          success: false,
          rateLimited: true,
          secondsRemaining: LOCKOUT_MS / 1000,
          error: "Too many failed attempts. Account temporarily locked for 15 minutes.",
        };
      }
      return {
        success: false,
        error: `Invalid verification code. Please check your authenticator app. (${failureResult.attemptsLeft} attempts remaining)`,
      };
    }

    replayCache.set(`${userId}:${cleanToken}`, Date.now() + TOTP_REPLAY_TTL_MS, TOTP_REPLAY_TTL_MS);
    this.clearFailures(userId);

    const now = new Date();
    await db.user.update({
      where: { id: userId },
      data: {
        twoFactorEnabled: true,
        twoFactorSecret: encryptedSecretToVerify,
        ...(hashedBackupCodesToPromote
          ? { twoFactorBackupCodes: JSON.stringify(hashedBackupCodesToPromote) }
          : {}),
        twoFactorConfirmedAt: now,
      },
    });

    if (pendingSetting?.id) {
      await db.setting.delete({ where: { id: pendingSetting.id } }).catch(() => {});
    }

    await emitMfaAudit({
      tenantId: tenantId || null,
      actorId: userId,
      actorEmail: user.email,
      action: "two_factor.totp_enabled",
      outcome: "SUCCESS",
      severity: "info",
      entityId: userId,
      ipAddress: actorContext?.ipAddress,
      userAgent: actorContext?.userAgent,
      metadata: { method: "TOTP", confirmedAt: now },
    });

    if (tenantId) {
      await OutboxService.createOutboxEvent({
        tenantId,
        eventType: "two_factor.totp_enabled",
        entityType: "User",
        entityId: userId,
        actorId: userId,
        payload: { userId, email: user.email, confirmedAt: now.toISOString() },
      });
    }

    return { success: true, twoFactorEnabled: true };
  }

  /**
   * Verify TOTP code or Backup recovery code during login or step-up challenge.
   */
  public static async verifyTotpOrBackup(
    userId: string,
    codeOrToken: string,
    tenantId?: string,
    actorContext?: { ipAddress?: string; userAgent?: string }
  ): Promise<{
    valid: boolean;
    method?: "TOTP" | "BACKUP_CODE";
    remainingBackupCodes?: number;
    error?: string;
    rateLimited?: boolean;
    secondsRemaining?: number;
  }> {
    const lockout = this.isLockedOut(userId);
    if (lockout.locked) {
      return {
        valid: false,
        rateLimited: true,
        secondsRemaining: lockout.secondsRemaining,
        error: `Too many failed attempts. Account temporarily locked for ${Math.ceil(
          lockout.secondsRemaining / 60
        )} minutes.`,
      };
    }

    const raw = (codeOrToken || "").trim();
    if (!raw) {
      return { valid: false, error: "Code is required." };
    }

    const db = this.getDb();
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        twoFactorEnabled: true,
        twoFactorSecret: true,
        twoFactorBackupCodes: true,
      },
    });

    if (!user || !user.twoFactorEnabled) {
      return { valid: false, error: "Two-factor authentication is not active for this account." };
    }

    // 1. Check if it is a 6-digit TOTP token
    if (/^\d{6}$/.test(raw) && user.twoFactorSecret) {
      // Replay check
      const replayKey = `${userId}:${raw}`;
      const expiresAt = replayCache.get(replayKey);
      if (expiresAt && expiresAt > Date.now()) {
        await emitMfaAudit({
          tenantId: tenantId || null,
          actorId: userId,
          actorEmail: user.email,
          action: "MFA_VERIFY_FAILED",
          outcome: "DENIED",
          severity: "high",
          entityId: userId,
          ipAddress: actorContext?.ipAddress,
          userAgent: actorContext?.userAgent,
          metadata: { method: "TOTP", reason: "totp_replay_detected" },
        });
        return { valid: false, error: "Code has already been used. Please wait for the next TOTP code." };
      }

      let decryptedSecret: string;
      try {
        decryptedSecret = this.deserializeEncryptedSecret(user.twoFactorSecret);
      } catch {
        return { valid: false, error: "Corrupted 2FA configuration." };
      }

      const isValid = speakeasy.totp.verify({
        secret: decryptedSecret,
        encoding: "base32",
        token: raw,
        window: 1, // ±30s
      });

      if (isValid) {
        replayCache.set(replayKey, Date.now() + TOTP_REPLAY_TTL_MS, TOTP_REPLAY_TTL_MS);
        this.clearFailures(userId);
        return { valid: true, method: "TOTP" };
      }
    }

    // 2. Check if it is a valid backup code (supports both structured entries with expiry & legacy string[] hashes)
    if (user.twoFactorBackupCodes) {
      let storedEntries: Array<string | StoredBackupCodeEntry> = [];
      try {
        const parsed = JSON.parse(user.twoFactorBackupCodes);
        storedEntries = Array.isArray(parsed) ? parsed : [];
      } catch {
        storedEntries = [];
      }

      const submittedHash = hashBackupCode(raw);
      const nowMs = Date.now();
      let matchIndex = -1;
      let matchedExpired = false;

      for (let i = 0; i < storedEntries.length; i++) {
        const entry = storedEntries[i];
        const entryHash = typeof entry === "string" ? entry : entry?.hash;
        if (entryHash && timingSafeHexMatch(entryHash, submittedHash)) {
          if (typeof entry !== "string" && entry.expiresAt && new Date(entry.expiresAt).getTime() <= nowMs) {
            matchedExpired = true;
          } else {
            matchIndex = i;
          }
          break;
        }
      }

      if (matchedExpired) {
        return {
          valid: false,
          error: "This backup recovery code has expired. Please use your authenticator app or regenerate backup codes.",
        };
      }

      if (matchIndex !== -1) {
        // Consume the backup code atomically via optimistic CAS (single-use even under concurrent requests)
        const expectedStoredBackupCodes = user.twoFactorBackupCodes;
        storedEntries.splice(matchIndex, 1);
        const consumeResult = await db.user.updateMany({
          where: {
            id: userId,
            twoFactorBackupCodes: expectedStoredBackupCodes,
          },
          data: {
            twoFactorBackupCodes: JSON.stringify(storedEntries),
          },
        });
        if (consumeResult.count !== 1) {
          return {
            valid: false,
            error: "This backup recovery code was already used. Please use another backup code or your authenticator app.",
          };
        }

        this.clearFailures(userId);

        await emitMfaAudit({
          tenantId: tenantId || null,
          actorId: userId,
          actorEmail: user.email,
          action: "two_factor.backup_code_used",
          outcome: "SUCCESS",
          severity: "warn",
          entityId: userId,
          ipAddress: actorContext?.ipAddress,
          userAgent: actorContext?.userAgent,
          metadata: { remaining: storedEntries.length },
        });

        if (tenantId) {
          await OutboxService.createOutboxEvent({
            tenantId,
            eventType: "two_factor.backup_code_used",
            entityType: "User",
            entityId: userId,
            actorId: userId,
            payload: { userId, remaining: storedEntries.length },
          });
        }

        return {
          valid: true,
          method: "BACKUP_CODE",
          remainingBackupCodes: storedEntries.length,
        };
      }
    }

    // Both checks failed: record failure
    const failureResult = this.recordFailure(userId);
    await emitMfaAudit({
      tenantId: tenantId || null,
      actorId: userId,
      actorEmail: user.email,
      action: "MFA_VERIFY_FAILED",
      outcome: "FAILURE",
      severity: failureResult.locked ? "high" : "warn",
      entityId: userId,
      ipAddress: actorContext?.ipAddress,
      userAgent: actorContext?.userAgent,
      metadata: {
        method: /^\d{6}$/.test(raw) ? "TOTP" : "BACKUP_CODE",
        locked: failureResult.locked,
        attemptsLeft: failureResult.attemptsLeft,
      },
    });
    if (failureResult.locked) {
      return {
        valid: false,
        rateLimited: true,
        secondsRemaining: LOCKOUT_MS / 1000,
        error: "Too many failed attempts. Account temporarily locked for 15 minutes.",
      };
    }

    return {
      valid: false,
      error: `Invalid verification code or backup code. (${failureResult.attemptsLeft} attempts remaining)`,
    };
  }

  /**
   * Regenerate 8 fresh backup codes. Requires valid TOTP authentication.
   */
  public static async regenerateBackupCodes(
    userId: string,
    currentTotp: string,
    tenantId?: string,
    actorContext?: { ipAddress?: string; userAgent?: string }
  ) {
    const verifyResult = await this.verifyTotpOrBackup(userId, currentTotp, tenantId, actorContext);
    if (!verifyResult.valid) {
      return { success: false, error: verifyResult.error || "Invalid 2FA code." };
    }

    const newCodes = generateRandomBackupCodes(8);
    const newHashes = createHashedBackupCodeEntries(newCodes);

    const db = this.getDb();
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    await db.user.update({
      where: { id: userId },
      data: {
        twoFactorBackupCodes: JSON.stringify(newHashes),
      },
    });

    await emitMfaAudit({
      tenantId: tenantId || null,
      actorId: userId,
      actorEmail: user?.email,
      action: "two_factor.backup_codes_regenerated",
      outcome: "SUCCESS",
      severity: "warn",
      entityId: userId,
      ipAddress: actorContext?.ipAddress,
      userAgent: actorContext?.userAgent,
      metadata: { count: newCodes.length },
    });

    return { success: true, backupCodes: newCodes };
  }

  /**
   * Disable 2FA on the user account. Requires valid TOTP authentication.
   */
  public static async disableTwoFactor(
    userId: string,
    currentTotp: string,
    tenantId?: string,
    actorContext?: { ipAddress?: string; userAgent?: string }
  ) {
    const verifyResult = await this.verifyTotpOrBackup(userId, currentTotp, tenantId, actorContext);
    if (!verifyResult.valid) {
      return { success: false, error: verifyResult.error || "Invalid 2FA code." };
    }

    const db = this.getDb();
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    await db.user.update({
      where: { id: userId },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorBackupCodes: null,
        twoFactorConfirmedAt: null,
      },
    });

    await emitMfaAudit({
      tenantId: tenantId || null,
      actorId: userId,
      actorEmail: user?.email,
      action: "two_factor.disabled",
      outcome: "SUCCESS",
      severity: "high",
      entityId: userId,
      ipAddress: actorContext?.ipAddress,
      userAgent: actorContext?.userAgent,
      metadata: { method: "totp_reauth" },
    });

    if (tenantId) {
      await OutboxService.createOutboxEvent({
        tenantId,
        eventType: "two_factor.disabled",
        entityType: "User",
        entityId: userId,
        actorId: userId,
        payload: { userId, disabledAt: new Date().toISOString() },
      });
    }

    return { success: true, twoFactorEnabled: false };
  }

  /**
   * Get 2FA configuration status for user
   */
  public static async getStatus(userId: string) {
    const db = this.getDb();
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        twoFactorEnabled: true,
        twoFactorSecret: true,
        twoFactorBackupCodes: true,
        twoFactorConfirmedAt: true,
      },
    });

    if (!user) {
      throw new Error("User not found");
    }

    let remainingCodes = 0;
    if (user.twoFactorBackupCodes) {
      try {
        const parsed = JSON.parse(user.twoFactorBackupCodes);
        if (Array.isArray(parsed)) remainingCodes = parsed.length;
      } catch {
        remainingCodes = 0;
      }
    }

    return {
      twoFactorEnabled: Boolean(user.twoFactorEnabled),
      twoFactorMethod: user.twoFactorSecret ? "TOTP" : (user.twoFactorEnabled ? "EMAIL_OTP" : "NONE"),
      backupCodesRemaining: remainingCodes,
      confirmedAt: user.twoFactorConfirmedAt,
    };
  }
}
