"use strict";
/**
 * FIX-054 (GAP-046): Policy-Driven Runtime Attendance Enforcement (Geofence / IP / QR)
 *
 * - Supports explicit `WARN` (records violation notes + audit trail, allows punch)
 *   and `BLOCK` (rejects punch with HTTP 403 + clear machine-readable code + audit event).
 * - Never activates strict blocking for tenants/policies that do not opt in (`enforcementMode !== "BLOCK"`).
 * - Missing optional coordinates/IP/QR groups fail safely according to policy flags.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifySignedAttendanceQrToken = verifySignedAttendanceQrToken;
exports.evaluateAttendancePolicyEnforcement = evaluateAttendancePolicyEnforcement;
const crypto_1 = __importDefault(require("crypto"));
function ipMatchesAllowlist(clientIp, allowlist) {
    const clean = String(clientIp || "")
        .trim()
        .replace(/^::ffff:/, "");
    if (!clean)
        return false;
    for (const rawEntry of allowlist) {
        const entry = String(rawEntry || "").trim().replace(/^::ffff:/, "");
        if (!entry)
            continue;
        if (entry === "*" || entry === clean)
            return true;
        // Simple IPv4 CIDR prefix support (e.g., 192.168.1.0/24)
        if (entry.includes("/")) {
            const [net, bitsStr] = entry.split("/");
            const bits = Number(bitsStr);
            const toInt = (ip) => {
                const p = ip.split(".").map(Number);
                if (p.length !== 4 || p.some((x) => !Number.isInteger(x) || x < 0 || x > 255))
                    return null;
                return ((p[0] << 24) >>> 0) + ((p[1] << 16) >>> 0) + ((p[2] << 8) >>> 0) + p[3];
            };
            const a = toInt(clean);
            const b = toInt(net);
            if (a !== null && b !== null && Number.isInteger(bits) && bits >= 0 && bits <= 32) {
                const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
                if ((a & mask) === (b & mask))
                    return true;
            }
        }
    }
    return false;
}
/**
 * Verifies a time-bound signed QR attendance token (`<tsMs>.<nonce>.<hmacHex>`).
 */
function verifySignedAttendanceQrToken(token, secret, nowMs = Date.now(), maxAgeSeconds = 120) {
    const raw = String(token || "").trim();
    if (!raw || !secret)
        return { valid: false, reason: "Missing QR verification token or site secret." };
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
    const expected = crypto_1.default.createHmac("sha256", secret).update(`${tsStr}.${nonce}`).digest("hex");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !crypto_1.default.timingSafeEqual(a, b)) {
        return { valid: false, reason: "QR attendance signature verification failed." };
    }
    return { valid: true };
}
function evaluateAttendancePolicyEnforcement(input) {
    const policy = input.policy;
    if (!policy) {
        return { allowed: true, mode: "OFF", violations: [], noteSuffix: "" };
    }
    const rawMode = String(policy.enforcementMode || "WARN").trim().toUpperCase();
    const mode = rawMode === "BLOCK" ? "BLOCK" : rawMode === "OFF" ? "OFF" : "WARN";
    if (mode === "OFF") {
        return { allowed: true, mode: "OFF", violations: [], noteSuffix: "" };
    }
    const violations = [];
    // 1. Geofence enforcement
    if (policy.geofenceRequired) {
        if (!input.hasCoords) {
            violations.push({
                code: "GEOFENCE_COORDS_REQUIRED",
                message: "GPS coordinates are required by your attendance policy.",
            });
        }
        else if (input.branchHasGeofence && !input.isGeoValid) {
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
        }
        else if (input.expectedQrSecret) {
            const qrCheck = verifySignedAttendanceQrToken(input.qrToken, input.expectedQrSecret, input.nowMs ?? Date.now(), input.qrMaxAgeSeconds ?? 120);
            if (!qrCheck.valid) {
                violations.push({
                    code: "QR_TOKEN_INVALID",
                    message: qrCheck.reason || "QR attendance verification failed.",
                });
            }
        }
    }
    const allowed = mode === "BLOCK" ? violations.length === 0 : true;
    const noteSuffix = violations.length > 0
        ? ` [Policy-${mode}: ${violations.map((v) => v.code).join(",")}]`
        : "";
    return { allowed, mode, violations, noteSuffix };
}
