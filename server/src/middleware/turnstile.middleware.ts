import crypto from "crypto";
import { Request, Response, NextFunction } from "express";
import { TurnstileService } from "../services/security/turnstile.service";
import { timingSafeEqualHex } from "../lib/crypto-config";

function hasVerifiedMobileAttestation(req: Request, allowLegacyMobileHeader = false): boolean {
  const attestationSecret = String(process.env.MOBILE_APP_ATTESTATION_SECRET || "").trim();
  const attestHeader = String(req.headers["x-mobile-attestation"] || "").trim();
  const attestTs = String(req.headers["x-mobile-attestation-ts"] || "").trim();

  if (attestationSecret && attestHeader && attestTs) {
    const tsNum = Number(attestTs);
    if (Number.isFinite(tsNum) && Math.abs(Date.now() - tsNum) <= 5 * 60 * 1000) {
      const expected = crypto
        .createHmac("sha256", attestationSecret)
        .update(`${attestTs}:${req.path || ""}`)
        .digest("hex");
      if (timingSafeEqualHex(attestHeader, expected)) {
        return true;
      }
    }
  }

  // Allow unattested mobile headers outside production, or ONLY on explicitly exempted
  // routes (forgot-password / verify-reset-otp) until native mobile attestation ships.
  if (process.env.NODE_ENV !== "production" || allowLegacyMobileHeader) {
    const userAgent = (req.headers["user-agent"] as string) || "";
    return (
      req.headers["x-client-platform"] === "mobile" ||
      req.headers["x-mobile-app"] === "true" ||
      userAgent.includes("MasterHRMS-Mobile") ||
      userAgent.includes("Expo")
    );
  }
  return false;
}

export interface RequireTurnstileOptions {
  /**
   * Temporary compatibility flag allowing unattested native mobile headers on specific
   * rate-limited recovery endpoints until mobile app attestation ships.
   */
  allowLegacyMobileHeader?: boolean;
}

/**
 * Express middleware that enforces Cloudflare Turnstile bot verification
 * on public submission endpoints (login, registration, super-login, career apply).
 */
export function requireTurnstile(
  actionOrResolver: string | ((req: Request) => string),
  options?: RequireTurnstileOptions
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const expectedAction =
      typeof actionOrResolver === "function" ? actionOrResolver(req) : actionOrResolver;

    if (hasVerifiedMobileAttestation(req, Boolean(options?.allowLegacyMobileHeader))) {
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

    const clientIp =
      (req.headers["cf-connecting-ip"] as string) ||
      (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
      req.ip ||
      req.socket.remoteAddress;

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
