import jwt from "jsonwebtoken";
import crypto from "crypto";
import { getJwtSecret } from "./crypto-config";
import {
  getActivePqcKeyRing,
  signJwtWithPqc,
  signMonolithicHybridJwt,
  verifyMonolithicHybridJwt,
  type PqcJwtProof,
} from "./pqc-crypto";

export interface JwtPayload {
  userId: string;
  email: string;
  tenantId?: string;
  roles: string[];
  sessionId?: string;
  jti?: string;
  pqcAlg?: "ML-DSA-65";
  pqcKid?: string;
  pqcSigHash?: string;
  /** Impersonation (super-admin or tenant-admin acting as user) claims. */
  isImpersonating?: boolean;
  impersonatorUserId?: string;
  impersonatorEmail?: string;
  impersonatorRole?: string;
  impersonationType?: "super_admin" | "tenant_admin";
  impersonatorSessionId?: string;
  permissions?: string[];
  /** FIX-016: Restricted read-only session issued exclusively to exited employees with alumni_access. */
  alumniOnly?: boolean;
}

export interface HybridSessionTokenResult {
  token: string;
  pqcProof: PqcJwtProof;
  protocol: "HYBRID-PQC-AUTH-V1";
}

export function getJwtExpiresIn(): string {
  return process.env.JWT_EXPIRES_IN || "1h";
}

export function getJwtExpiresInMs(): number {
  return parseExpiresInSeconds(getJwtExpiresIn()) * 1000;
}

function parseExpiresInSeconds(spec: string): number {
  const match = /^(\d+)([smhd])?$/i.exec(spec.trim());
  if (!match) return 7 * 24 * 60 * 60;
  const val = Number(match[1]);
  const unit = (match[2] || "s").toLowerCase();
  switch (unit) {
    case "m":
      return val * 60;
    case "h":
      return val * 3600;
    case "d":
      return val * 86400;
    default:
      return val;
  }
}

export function generateToken(payload: JwtPayload): string {
  const activePqc = getActivePqcKeyRing();
  const enrichedPayload: JwtPayload = {
    ...payload,
    jti: payload.jti || crypto.randomUUID(),
    pqcAlg: payload.pqcAlg || "ML-DSA-65",
    pqcKid: payload.pqcKid || activePqc.keyId,
  };

  return jwt.sign(enrichedPayload, getJwtSecret(), {
    algorithm: "HS256",
    expiresIn: getJwtExpiresIn() as any,
  });
}

export function issueHybridSessionToken(payload: JwtPayload): HybridSessionTokenResult {
  const token = generateToken(payload);
  const pqcProof = signJwtWithPqc(token);
  return {
    token,
    pqcProof,
    protocol: "HYBRID-PQC-AUTH-V1",
  };
}

export function generateMonolithicPqcToken(payload: JwtPayload): string {
  const ttlSeconds = parseExpiresInSeconds(getJwtExpiresIn());
  return signMonolithicHybridJwt(
    {
      ...payload,
      jti: payload.jti || crypto.randomUUID(),
    },
    ttlSeconds
  );
}

export function verifyToken(token: string): JwtPayload {
  if (token.includes("~")) {
    return verifyMonolithicHybridJwt<JwtPayload & Record<string, unknown>>(token);
  }
  return jwt.verify(token, getJwtSecret(), {
    algorithms: ["HS256"],
    clockTolerance: 30,
  }) as JwtPayload;
}

export interface MfaChallengePayload {
  jti?: string;
  purpose: "2fa-login";
  userId: string;
  email: string;
  tenantId?: string;
  method: "totp" | "email";
  portal?: "super" | "tenant";
  trustDevice?: boolean;
  /** FIX-082: Preserve rememberMe choice cryptographically across 2FA verification step */
  rememberMe?: boolean;
}

export type MfaTokenInput = Omit<MfaChallengePayload, "purpose" | "method"> &
  Partial<Pick<MfaChallengePayload, "purpose" | "method">>;

export function generateMfaToken(input: MfaTokenInput): string {
  const payload: MfaChallengePayload = {
    ...input,
    jti: input.jti || crypto.randomUUID(),
    purpose: "2fa-login",
    method: input.method || "email",
  };
  return jwt.sign(payload, getJwtSecret(), {
    algorithm: "HS256",
    expiresIn: "10m",
  });
}

export function verifyMfaToken(token: string): MfaChallengePayload {
  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: ["HS256"],
    clockTolerance: 30,
  }) as MfaChallengePayload;
  if (decoded.purpose !== "2fa-login" || !decoded.userId) {
    throw new Error("Invalid MFA verification token");
  }
  return decoded;
}
