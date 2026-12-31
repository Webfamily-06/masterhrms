/**
 * FIX-054 (GAP-046): Policy-Driven Runtime Attendance Enforcement (Geofence / IP / QR)
 *
 * - Supports explicit `WARN` (records violation notes + audit trail, allows punch)
 *   and `BLOCK` (rejects punch with HTTP 403 + clear machine-readable code + audit event).
 * - Never activates strict blocking for tenants/policies that do not opt in (`enforcementMode !== "BLOCK"`).
 * - Missing optional coordinates/IP/QR groups fail safely according to policy flags.
 */

import crypto from "crypto";

export interface AttendanceEnforcementPolicy {
  enforcementMode?: string | null; // "WARN" | "BLOCK" | "OFF"
  geofenceRequired?: boolean | null;
  ipRestrictionRequired?: boolean | null;
  qrRequired?: boolean | null;
}

export interface ActiveQrCodeGroup {
  code: string;
  mode?: string | null;
  secretSeed: string;
  rotationIntervalSec?: number | null;
}

export interface AttendanceEnforcementInput {
  policy?: AttendanceEnforcementPolicy | null;
  isGeoValid: boolean;
  hasCoords: boolean;
  branchHasGeofence: boolean;
  geoDistanceMeters?: number | null;
  allowedRadiusMeters?: number | null;
  clientIp?: string | null;
  allowedIps?: string[];
  qrToken?: string | null;
  expectedQrSecret?: string | null;
  qrGroups?: ActiveQrCodeGroup[];
  qrIssuedAtMs?: number | null;
  qrMaxAgeSeconds?: number;
  nowMs?: number;
}

export interface AttendanceEnforcementResult {
  allowed: boolean;
  mode: "OFF" | "WARN" | "BLOCK";
  violations: Array<{ code: string; message: string }>;
  noteSuffix: string;
}

function ipMatchesAllowlist(clientIp: string, allowlist: string[]): boolean {
  const clean = String(clientIp || "")
    .trim()
    .replace(/^::ffff:/, "");
  if (!clean) return false;
  for (const rawEntry of allowlist) {
    const entry = String(rawEntry || "").trim().replace(/^::ffff:/, "");
    if (!entry) continue;
    if (entry === "*" || entry === clean) return true;
    // Simple IPv4 CIDR prefix support (e.g., 192.168.1.0/24)
    if (entry.includes("/")) {
      const [net, bitsStr] = entry.split("/");
      const bits = Number(bitsStr);
      const toInt = (ip: string) => {
        const p = ip.split(".").map(Number);
        if (p.length !== 4 || p.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return null;
        return ((p[0] << 24) >>> 0) + ((p[1] << 16) >>> 0) + ((p[2] << 8) >>> 0) + p[3];
      };
      const a = toInt(clean);
      const b = toInt(net);
      if (a !== null && b !== null && Number.isInteger(bits) && bits >= 0 && bits <= 32) {
        const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
        if ((a & mask) === (b & mask)) return true;
      }
    }
  }
  return false;
}

/**
 * Computes a dynamic office checkpoint QR token (`MHRMS-QR:<code>:<step>:<hmac12>`).
 */
export function computeDynamicQrToken(
  seed: string,
  code: string,
  intervalSec: number,
  offsetSteps: number = 0,
  nowMs: number = Date.now()
): string {
  const safeInterval = Math.max(15, Number(intervalSec) || 60);
  const step = Math.floor(nowMs / 1000 / safeInterval) + offsetSteps;
  const hmac = crypto
    .createHmac("sha256", seed)
    .update(`${code}:${step}`)
    .digest("hex")
    .slice(0, 12)
    .toUpperCase();
  return `MHRMS-QR:${code}:${step}:${hmac}`;
}

/**
 * Verifies a time-bound signed QR attendance token in EITHER format:
 * 1. Colon-separated office checkpoint token: `MHRMS-QR:<code>:<step>:<hmac12>` (or `MHRMS-QR:<code>:STATIC` when group mode === "static")
 * 2. Dot-separated signed token: `<tsMs>.<nonce>.<hmacHex>`
 */
export function verifySignedAttendanceQrToken(
  token: string,
  secret: string,
  nowMs: number = Date.now(),
  maxAgeSeconds: number = 120,
  groupMeta?: { code?: string; mode?: string | null; rotationIntervalSec?: number | null }
): { valid: boolean; reason?: string } {
  const raw = String(token || "").trim();
  if (!raw || !secret) return { valid: false, reason: "Missing QR verification token or site secret." };

  if (raw.startsWith("MHRMS-QR:")) {
    const parts = raw.split(":");
    const code = parts[1];
    if (!code) {
      return { valid: false, reason: "Malformed MasterHRMS QR attendance token." };
    }
    if (groupMeta?.code && groupMeta.code !== code) {
      return { valid: false, reason: "QR checkpoint code mismatch." };
    }
    if (parts.length === 3 && parts[2] === "STATIC") {
      if (groupMeta?.mode === "static") {
        return { valid: true };
      }
      return { valid: false, reason: "Static QR token is not permitted for a dynamic QR checkpoint." };
    }
    if (parts.length !== 4) {
      return { valid: false, reason: "Malformed MasterHRMS QR attendance token." };
    }
    const [, tokenCode, stepStr, sigRaw] = parts;
    const stepNum = Number(stepStr);
    if (!Number.isInteger(stepNum)) {
      return { valid: false, reason: "Invalid QR time window step." };
    }
    const intervalSec = Math.max(15, Number(groupMeta?.rotationIntervalSec || 60));
    const currentStep = Math.floor(nowMs / 1000 / intervalSec);
    if (stepNum < currentStep - 1 || stepNum > currentStep) {
      return { valid: false, reason: "QR attendance code has expired. Please scan the live screen QR." };
    }
    const expected = crypto
      .createHmac("sha256", secret)
      .update(`${tokenCode}:${stepNum}`)
      .digest("hex")
      .slice(0, 12)
      .toUpperCase();
    const a = Buffer.from(sigRaw.toUpperCase(), "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: "QR attendance signature verification failed." };
    }
    return { valid: true };
  }

  const parts = raw.split(".");
  if (parts.length !== 3) {
    return { valid: false, reason: "Malformed QR attendance token." };
  }
  const [tsStr, nonce, sig] = parts;
  const tsMs = Number(tsStr);
  if (!Number.isFinite(tsMs) || !nonce) {
    return { valid: false, reason: "Invalid QR timestamp payload." };
  }
  const ageMs = nowMs - tsMs;
  if (ageMs < -30_000 || ageMs > maxAgeSeconds * 1000) {
    return { valid: false, reason: "QR attendance code has expired. Please scan the live screen QR." };
  }
  const expected = crypto.createHmac("sha256", secret).update(`${tsStr}.${nonce}`).digest("hex");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: "QR attendance signature verification failed." };
  }
  return { valid: true };
}

export function verifyAttendanceQrAgainstGroups(
  token: string,
  groups: ActiveQrCodeGroup[],
  nowMs: number = Date.now(),
  maxAgeSeconds: number = 120
): { valid: boolean; reason?: string; matchedGroup?: ActiveQrCodeGroup } {
  const raw = String(token || "").trim();
  if (!raw) return { valid: false, reason: "Missing QR verification token." };
  if (!Array.isArray(groups) || groups.length === 0) {
    return { valid: false, reason: "No active QR checkpoint is configured for this organization." };
  }

  if (raw.startsWith("MHRMS-QR:")) {
    const code = raw.split(":")[1];
    const targetGroup = groups.find((g) => g.code === code);
    if (!targetGroup) {
      return { valid: false, reason: "QR checkpoint not found or inactive." };
    }
    const res = verifySignedAttendanceQrToken(raw, targetGroup.secretSeed, nowMs, maxAgeSeconds, {
      code: targetGroup.code,
      mode: targetGroup.mode,
      rotationIntervalSec: targetGroup.rotationIntervalSec,
    });
    return res.valid ? { valid: true, matchedGroup: targetGroup } : res;
  }

  let lastReason = "QR attendance verification failed.";
  for (const g of groups) {
    if (!g.secretSeed) continue;
    const res = verifySignedAttendanceQrToken(raw, g.secretSeed, nowMs, maxAgeSeconds, {
      code: g.code,
      mode: g.mode,
      rotationIntervalSec: g.rotationIntervalSec,
    });
    if (res.valid) return { valid: true, matchedGroup: g };
    if (res.reason) lastReason = res.reason;
  }
  return { valid: false, reason: lastReason };
}

export function evaluateAttendancePolicyEnforcement(
  input: AttendanceEnforcementInput
): AttendanceEnforcementResult {
  const policy = input.policy;
  if (!policy) {
    return { allowed: true, mode: "OFF", violations: [], noteSuffix: "" };
  }

  const rawMode = String(policy.enforcementMode || "WARN").trim().toUpperCase();
  const mode: "OFF" | "WARN" | "BLOCK" =
    rawMode === "BLOCK" ? "BLOCK" : rawMode === "OFF" ? "OFF" : "WARN";

  if (mode === "OFF") {
    return { allowed: true, mode: "OFF", violations: [], noteSuffix: "" };
  }

  const violations: Array<{ code: string; message: string }> = [];

  // 1. Geofence enforcement
  if (policy.geofenceRequired) {
    if (!input.hasCoords) {
      violations.push({
        code: "GEOFENCE_COORDS_REQUIRED",
        message: "GPS coordinates are required by your attendance policy.",
      });
    } else if (input.branchHasGeofence && !input.isGeoValid) {
      violations.push({
        code: "GEOFENCE_OUT_OF_RANGE",
        message: `Punch location is outside the allowed branch geofence (${Math.round(input.geoDistanceMeters || 0)}m vs ${input.allowedRadiusMeters || 500}m allowed).`,
      });
    }
  }

  // 2. IP restriction enforcement (P4-HR02-002: fail closed when ipRestrictionRequired is active)
  if (policy.ipRestrictionRequired) {
    if (!Array.isArray(input.allowedIps) || input.allowedIps.length === 0) {
      violations.push({
        code: "IP_NOT_ALLOWLISTED",
        message: "IP restriction is required by your attendance policy, but no active office IP allowlist is configured.",
      });
    } else if (!input.clientIp || !ipMatchesAllowlist(input.clientIp, input.allowedIps)) {
      violations.push({
        code: "IP_NOT_ALLOWLISTED",
        message: "Attendance punch originated from an unauthorized network IP address.",
      });
    }
  }

  // 3. QR verification & expiry enforcement (P4-HR02-002: never accept arbitrary strings when qrRequired is active)
  if (policy.qrRequired) {
    if (!input.qrToken) {
      violations.push({
        code: "QR_TOKEN_REQUIRED",
        message: "Live office QR scan verification is required by your attendance policy.",
      });
    } else if (Array.isArray(input.qrGroups) && input.qrGroups.length > 0) {
      const qrCheck = verifyAttendanceQrAgainstGroups(
        input.qrToken,
        input.qrGroups,
        input.nowMs ?? Date.now(),
        input.qrMaxAgeSeconds ?? 120
      );
      if (!qrCheck.valid) {
        violations.push({
          code: "QR_TOKEN_INVALID",
          message: qrCheck.reason || "QR attendance verification failed.",
        });
      }
    } else if (input.expectedQrSecret) {
      const qrCheck = verifySignedAttendanceQrToken(
        input.qrToken,
        input.expectedQrSecret,
        input.nowMs ?? Date.now(),
        input.qrMaxAgeSeconds ?? 120
      );
      if (!qrCheck.valid) {
        violations.push({
          code: "QR_TOKEN_INVALID",
          message: qrCheck.reason || "QR attendance verification failed.",
        });
      }
    } else {
      violations.push({
        code: "QR_TOKEN_INVALID",
        message: "QR attendance verification is enabled, but no active office QR checkpoint secret is configured.",
      });
    }
  }

  const allowed = mode === "BLOCK" ? violations.length === 0 : true;
  const noteSuffix =
    violations.length > 0
      ? ` [Policy-${mode}: ${violations.map((v) => v.code).join(",")}]`
      : "";

  return { allowed, mode, violations, noteSuffix };
}
