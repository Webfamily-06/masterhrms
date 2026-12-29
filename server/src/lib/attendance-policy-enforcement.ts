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
 * Verifies a time-bound signed QR attendance token (`<tsMs>.<nonce>.<hmacHex>`).
 */
export function verifySignedAttendanceQrToken(
  token: string,
  secret: string,
  nowMs: number = Date.now(),
  maxAgeSeconds: number = 120
): { valid: boolean; reason?: string } {
  const raw = String(token || "").trim();
  if (!raw || !secret) return { valid: false, reason: "Missing QR verification token or site secret." };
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

  // 2. IP restriction enforcement
  if (policy.ipRestrictionRequired && Array.isArray(input.allowedIps) && input.allowedIps.length > 0) {
    if (!input.clientIp || !ipMatchesAllowlist(input.clientIp, input.allowedIps)) {
      violations.push({
        code: "IP_NOT_ALLOWLISTED",
        message: "Attendance punch originated from an unauthorized network IP address.",
      });
    }
  }

  // 3. QR verification & expiry enforcement
  if (policy.qrRequired) {
    if (!input.qrToken) {
      violations.push({
        code: "QR_TOKEN_REQUIRED",
        message: "Live office QR scan verification is required by your attendance policy.",
      });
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
    }
  }

  const allowed = mode === "BLOCK" ? violations.length === 0 : true;
  const noteSuffix =
    violations.length > 0
      ? ` [Policy-${mode}: ${violations.map((v) => v.code).join(",")}]`
      : "";

  return { allowed, mode, violations, noteSuffix };
}
