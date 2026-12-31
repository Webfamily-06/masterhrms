import crypto from "crypto";
import jwt from "jsonwebtoken";
import { Request, Response, NextFunction } from "express";
import { TurnstileService } from "../services/security/turnstile.service";
import { getJwtSecret, timingSafeEqualHex } from "../lib/crypto-config";
import {
  isTokenRevokedInSecurityCache,
  revokeTokenInSecurityCache,
} from "../lib/security-cache";

const MOBILE_ATTESTATION_CLOCK_SKEW_MS = 5 * 60 * 1000;
const MOBILE_ATTESTATION_CHALLENGE_TTL_SEC = 120;

function extractClientIp(req: Request): string {
  const raw =
    (req.headers["cf-connecting-ip"] as string) ||
    (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    "127.0.0.1";
  return raw.trim().replace(/^::ffff:/, "");
}

function getAttestationSigningSecret(): string {
  const explicit = String(process.env.MOBILE_APP_ATTESTATION_SECRET || "").trim();
  if (explicit) return explicit;
  return `mobile-attest:${getJwtSecret()}`;
}

function isMobileHeaderPresent(req: Request): boolean {
  const userAgent = (req.headers["user-agent"] as string) || "";
  return (
    req.headers["x-client-platform"] === "mobile" ||
    req.headers["x-mobile-app"] === "true" ||
    userAgent.includes("MasterHRMS-Mobile") ||
    userAgent.includes("Expo")
  );
}

/**
 * Issues a short-lived (120s), single-use, IP- and action-bound signed mobile attestation challenge.
 * Clients sign a proof over `${challenge}:${action}:${ts}` (or HMAC with shared key when bundled)
 * so native mobile apps can complete Turnstile-protected flows in production without exposing
 * a spoofable static header bypass.
 */
export function issueMobileAttestationChallenge(params: {
  clientIp: string;
  action: string;
  path?: string;
}): { token: string; challenge: string; expiresAt: string; ttlSeconds: number } {
  const jti = crypto.randomUUID();
  const challenge = crypto.randomBytes(16).toString("hex");
  const expiresAtMs = Date.now() + MOBILE_ATTESTATION_CHALLENGE_TTL_SEC * 1000;
  const token = jwt.sign(
    {
      typ: "mobile_attest_challenge",
      jti,
      challenge,
      ip: params.clientIp,
      action: params.action,
      path: params.path || "",
    },
    getAttestationSigningSecret(),
    {
      algorithm: "HS256",
      expiresIn: MOBILE_ATTESTATION_CHALLENGE_TTL_SEC,
    }
  );
  return {
    token,
    challenge,
    expiresAt: new Date(expiresAtMs).toISOString(),
    ttlSeconds: MOBILE_ATTESTATION_CHALLENGE_TTL_SEC,
  };
}

async function verifySignedChallengeToken(
  req: Request,
  expectedAction: string
): Promise<boolean> {
  if (!isMobileHeaderPresent(req)) return false;

  const attestToken = String(req.headers["x-mobile-attestation-token"] || "").trim();
  const attestProof = String(req.headers["x-mobile-attestation-proof"] || "").trim();
  const attestTs = String(req.headers["x-mobile-attestation-ts"] || "").trim();
  if (!attestToken || !attestProof || !attestTs) return false;

  const tsNum = Number(attestTs);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > MOBILE_ATTESTATION_CLOCK_SKEW_MS) {
    return false;
  }

  try {
    const decoded = jwt.verify(attestToken, getAttestationSigningSecret(), {
      algorithms: ["HS256"],
      clockTolerance: 15,
    }) as Record<string, any>;

    if (decoded?.typ !== "mobile_attest_challenge" || !decoded?.jti || !decoded?.challenge) {
      return false;
    }

    if (decoded.action && decoded.action !== expectedAction) {
      return false;
    }

    const reqIp = extractClientIp(req);
    if (decoded.ip && decoded.ip !== reqIp) {
      return false;
    }

    const revokeKey = `mob_attest:${decoded.jti}`;
    if (await isTokenRevokedInSecurityCache(revokeKey)) {
      return false;
    }

    const expectedProof = crypto
      .createHash("sha256")
      .update(`${decoded.challenge}:${expectedAction}:${attestTs}`)
      .digest("hex");

    if (!timingSafeEqualHex(attestProof.toLowerCase(), expectedProof)) {
      return false;
    }

    // Consume single-use challenge token immediately
    await revokeTokenInSecurityCache(revokeKey, MOBILE_ATTESTATION_CHALLENGE_TTL_SEC + 30);
    return true;
  } catch {
    return false;
  }
}

async function hasVerifiedMobileAttestation(
  req: Request,
  expectedAction: string
): Promise<boolean> {
  const attestationSecret = String(process.env.MOBILE_APP_ATTESTATION_SECRET || "").trim();
  const attestHeader = String(req.headers["x-mobile-attestation"] || "").trim();
  const attestTs = String(req.headers["x-mobile-attestation-ts"] || "").trim();

  if (attestationSecret && attestHeader && attestTs) {
    const tsNum = Number(attestTs);
    if (Number.isFinite(tsNum) && Math.abs(Date.now() - tsNum) <= MOBILE_ATTESTATION_CLOCK_SKEW_MS) {
      const fullPathname = String(req.originalUrl || req.url || "").split("?")[0] || "";
      const candidatePaths = Array.from(
        new Set([req.path || "", fullPathname].filter(Boolean))
      );
      for (const candidatePath of candidatePaths) {
        const expected = crypto
          .createHmac("sha256", attestationSecret)
          .update(`${attestTs}:${candidatePath}`)
          .digest("hex");
        if (timingSafeEqualHex(attestHeader.toLowerCase(), expected)) {
          return true;
        }
      }
    }
  }

  // Verified short-lived signed mobile attestation challenge (IP-bound, action-bound, single-use)
  if (await verifySignedChallengeToken(req, expectedAction)) {
    return true;
  }

  // Outside production only, allow standard mobile dev headers so local Expo development works seamlessly.
  // In production, unattested mobile headers NEVER bypass Turnstile.
  if (process.env.NODE_ENV !== "production") {
    return isMobileHeaderPresent(req);
  }
  return false;
}

export interface RequireTurnstileOptions {
  /** Deprecated: unattested legacy mobile header bypass is permanently removed in production. */
  allowLegacyMobileHeader?: boolean;
}

/**
 * Express middleware that enforces Cloudflare Turnstile bot verification
 * on public submission endpoints (login, registration, super-login, forgot-password, career apply).
 */
export function requireTurnstile(
  actionOrResolver: string | ((req: Request) => string),
  _options?: RequireTurnstileOptions
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const expectedAction =
      typeof actionOrResolver === "function" ? actionOrResolver(req) : actionOrResolver;

    if (await hasVerifiedMobileAttestation(req, expectedAction)) {
      (req as any).turnstile = {
        success: true,
        status: "bypassed",
        reason: "Verified native mobile client bypasses web Turnstile challenge.",
        action: expectedAction,
      };
      return next();
    }

    // Extract token from standard Cloudflare form field or API JSON payload or header
    const token =
      req.body?.["cf-turnstile-response"] ||
      req.body?.turnstileToken ||
      req.headers["cf-turnstile-response"] ||
      req.headers["x-turnstile-token"];

    const clientIp = extractClientIp(req);

    const result = await TurnstileService.verify({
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
    (req as any).turnstile = result;

    next();
  };
}
