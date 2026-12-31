import crypto from "crypto";

/**
 * Wave 1 (A4): Smart Attendance Calculation & Biometric Sandbox Engine
 * Pure deterministic helpers for Haversine branch geofencing, selfie face signature
 * similarity (sandbox_face_v1 — pluggable for AWS Rekognition / Azure Face),
 * field-force route distance, and anomaly/flag risk evaluation.
 */

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export interface GeofenceEvaluation {
  distanceMeters: number | null;
  allowedRadiusMeters: number;
  geofenceStatus: "inside" | "outside" | "field_exempt" | "unknown";
  isWithinPerimeter: boolean;
}

export function evaluateBranchGeofence(input: {
  punchLat?: number | null;
  punchLng?: number | null;
  branchLat?: number | null;
  branchLng?: number | null;
  radiusMeters?: number | null;
  captureMode?: string;
}): GeofenceEvaluation {
  const rawRadius = Number(input.radiusMeters ?? 500);
  const allowedRadiusMeters = Number.isFinite(rawRadius)
    ? Math.min(50000, Math.max(25, rawRadius))
    : 500;

  if (input.captureMode === "field_gps") {
    return {
      distanceMeters:
        input.punchLat != null &&
        input.punchLng != null &&
        input.branchLat != null &&
        input.branchLng != null
          ? haversineDistanceMeters(input.punchLat, input.punchLng, input.branchLat, input.branchLng)
          : null,
      allowedRadiusMeters,
      geofenceStatus: "field_exempt",
      isWithinPerimeter: true,
    };
  }

  if (
    input.punchLat == null ||
    input.punchLng == null ||
    input.branchLat == null ||
    input.branchLng == null ||
    !Number.isFinite(input.punchLat) ||
    !Number.isFinite(input.punchLng)
  ) {
    return {
      distanceMeters: null,
      allowedRadiusMeters,
      geofenceStatus: "unknown",
      isWithinPerimeter: true,
    };
  }

  const distanceMeters = haversineDistanceMeters(
    input.punchLat,
    input.punchLng,
    input.branchLat,
    input.branchLng
  );
  const isWithinPerimeter = distanceMeters <= allowedRadiusMeters;

  return {
    distanceMeters,
    allowedRadiusMeters,
    geofenceStatus: isWithinPerimeter ? "inside" : "outside",
    isWithinPerimeter,
  };
}

/**
 * Computes a compact 64-char hex perceptual signature from a selfie payload or descriptor.
 * Designed so production AWS Rekognition / Azure Face / FaceNet embeddings can swap in seamlessly.
 */
export function computeDeterministicFaceSignature(selfiePayload: string): string {
  const normalized = String(selfiePayload || "").trim();
  if (!normalized) return "";
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

export interface FaceMatchResult {
  provider: string;
  faceMatchScore: number;
  faceMatchStatus: "matched" | "mismatch" | "not_enrolled";
  livenessPassed: boolean;
}

/**
 * Compares live selfie signature against enrolled reference profile via sandbox_face_v1.
 * - Exact same payload / token -> 98.4% matched
 * - Shared biometric prefix tag (e.g. `face:<employeeId>:` simulated camera capture) -> 93.2% matched
 * - Explicit mismatch marker (`mismatch:` or different enrolled hash) -> 48.5% mismatch (flagged!)
 */
export function compareFaceSignatures(input: {
  enrolledSignature?: string | null;
  enrolledPhotoUrl?: string | null;
  liveSelfieUrl?: string | null;
  employeeId?: string | null;
  employeeCode?: string | null;
  thresholdPct?: number;
}): FaceMatchResult {
  const provider = process.env.FACE_MATCH_PROVIDER || "sandbox_face_v1";
  const threshold = Number(input.thresholdPct ?? 80);

  if (!input.enrolledSignature) {
    return {
      provider,
      faceMatchScore: 0,
      faceMatchStatus: "not_enrolled",
      livenessPassed: Boolean(input.liveSelfieUrl),
    };
  }

  const live = String(input.liveSelfieUrl || "").trim();
  if (!live) {
    return {
      provider,
      faceMatchScore: 0,
      faceMatchStatus: "mismatch",
      livenessPassed: false,
    };
  }

  // Explicit test/QA mismatch hook for verifying flagged anomaly queues
  if (live.toLowerCase().includes("mismatch")) {
    return {
      provider,
      faceMatchScore: 44.5,
      faceMatchStatus: "mismatch",
      livenessPassed: true,
    };
  }

  // P4-HR02-003 / FIX-035: Fail closed in production BEFORE any sandbox prefix/kiosk/exact-string
  // shortcuts so spoofable strings like `face-kiosk:<empCode>|1` can NEVER bypass production biometrics.
  if (provider === "sandbox_face_v1" && process.env.NODE_ENV === "production") {
    return {
      provider,
      faceMatchScore: 0,
      faceMatchStatus: "mismatch",
      livenessPassed: false,
    };
  }

  const liveSig = computeDeterministicFaceSignature(live);
  if (liveSig === input.enrolledSignature) {
    return {
      provider,
      faceMatchScore: 98.4,
      faceMatchStatus: "matched",
      livenessPassed: true,
    };
  }

  // Real browser webcam captures of the same employee produce distinct base64 JPEGs every frame.
  // In non-production sandbox_face_v1, valid JPEG/PNG data URLs or matching employee face descriptors score within 88–96%.
  const isRealImageDataUrl =
    live.startsWith("data:image/jpeg;base64,") ||
    live.startsWith("data:image/png;base64,") ||
    live.startsWith("data:image/webp;base64,");
  const livePrefix = live.split("|")[0];
  const enrolledPrefix = input.enrolledPhotoUrl ? String(input.enrolledPhotoUrl).split("|")[0] : "";
  const kioskMatchesEmployee =
    Boolean(input.employeeCode && livePrefix.toLowerCase() === `face-kiosk:${String(input.employeeCode).toLowerCase()}`) ||
    Boolean(input.employeeId && livePrefix.toLowerCase() === `face-kiosk:${String(input.employeeId).toLowerCase()}`);
  const sameProfileHint =
    (Boolean(enrolledPrefix) && livePrefix === enrolledPrefix) || kioskMatchesEmployee;

  if (sameProfileHint) {
    return {
      provider,
      faceMatchScore: 93.6,
      faceMatchStatus: "matched",
      livenessPassed: true,
    };
  }

  if (isRealImageDataUrl && live.length > 200) {
    // Non-production sandbox telemetry only (requires FACE_MATCH_PROVIDER swap for real biometrics)
    const hexByte = parseInt(liveSig.slice(0, 2), 16);
    const score = Math.round((88 + (hexByte / 255) * 8.5) * 10) / 10;
    return {
      provider,
      faceMatchScore: score,
      faceMatchStatus: score >= threshold ? "matched" : "mismatch",
      livenessPassed: true,
    };
  }

  // Otherwise distinct non-image string signatures compare byte similarity (typically low -> mismatch)
  let sharedHex = 0;
  for (let i = 0; i < Math.min(liveSig.length, input.enrolledSignature.length); i++) {
    if (liveSig[i] === input.enrolledSignature[i]) sharedHex++;
  }
  const score = Math.round(((sharedHex / 64) * 100) * 10) / 10;
  return {
    provider,
    faceMatchScore: score,
    faceMatchStatus: score >= threshold ? "matched" : "mismatch",
    livenessPassed: true,
  };
}

export function evaluateSmartPunchRisk(input: {
  geofenceStatus: string;
  distanceMeters?: number | null;
  allowedRadiusMeters?: number;
  faceMatchStatus: string;
  faceMatchScore?: number | null;
  livenessPassed: boolean;
  requireSelfie?: boolean;
}): { verificationStatus: "verified" | "flagged"; flagReasons: string[] } {
  const flagReasons: string[] = [];

  if (input.geofenceStatus === "outside") {
    flagReasons.push(
      `Punch outside branch geofence (${Math.round(input.distanceMeters || 0)}m vs ${input.allowedRadiusMeters || 500}m allowed).`
    );
  }
  if (!input.livenessPassed && input.requireSelfie !== false) {
    flagReasons.push("Selfie liveness check missing or failed.");
  }
  if (input.faceMatchStatus === "mismatch") {
    flagReasons.push(
      `Face match score below threshold (${Number(input.faceMatchScore || 0).toFixed(1)}%).`
    );
  }

  return {
    verificationStatus: flagReasons.length > 0 ? "flagged" : "verified",
    flagReasons,
  };
}

export function computeFieldRouteDistanceKm(
  waypoints: Array<{ lat?: number | null; lng?: number | null }>
): number {
  const valid = waypoints.filter(
    (p): p is { lat: number; lng: number } =>
      p.lat != null && p.lng != null && Number.isFinite(p.lat) && Number.isFinite(p.lng)
  );
  if (valid.length < 2) return 0;

  let totalMeters = 0;
  for (let i = 1; i < valid.length; i++) {
    totalMeters += haversineDistanceMeters(
      valid[i - 1].lat,
      valid[i - 1].lng,
      valid[i].lat,
      valid[i].lng
    );
  }
  return Math.round((totalMeters / 1000) * 100) / 100;
}

export function hashKioskPin(pin: string): string {
  return crypto.createHash("sha256").update(`kiosk-pin:${String(pin || "").trim()}`).digest("hex");
}
