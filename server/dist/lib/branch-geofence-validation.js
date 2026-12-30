"use strict";
/**
 * FIX-089: Branch Geofence Coordinate & Radius Validator + Express Middleware
 *
 * - Preserves nullable coordinates and existing default geofenceRadius (500m).
 * - Enforces strict geographic ranges: latitude [-90, 90], longitude [-180, 180],
 *   geofenceRadius integer [50, 50000] meters.
 * - Requires latitude and longitude to be provided together (or both cleared/null).
 * - Never activates strict attendance blocking policy automatically.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_GEOFENCE_RADIUS_METERS = exports.MAX_GEOFENCE_RADIUS_METERS = exports.MIN_GEOFENCE_RADIUS_METERS = void 0;
exports.validateBranchGeofencePayload = validateBranchGeofencePayload;
exports.validateBranchGeofenceMiddleware = validateBranchGeofenceMiddleware;
exports.MIN_GEOFENCE_RADIUS_METERS = 50;
exports.MAX_GEOFENCE_RADIUS_METERS = 50_000;
exports.DEFAULT_GEOFENCE_RADIUS_METERS = 500;
function parseOptionalCoord(raw, label, min, max) {
    if (raw === undefined)
        return { provided: false, value: null };
    if (raw === null || String(raw).trim() === "") {
        return { provided: true, value: null };
    }
    const num = typeof raw === "number" ? raw : Number(String(raw).trim());
    if (!Number.isFinite(num) || num < min || num > max) {
        return {
            provided: true,
            value: null,
            error: `${label} must be a valid number between ${min} and ${max}.`,
        };
    }
    return { provided: true, value: Math.round(num * 1_000_000) / 1_000_000 };
}
function validateBranchGeofencePayload(body, opts) {
    const input = body && typeof body === "object" ? body : {};
    const normalized = {};
    const latRes = parseOptionalCoord(input.latitude, "Latitude", -90, 90);
    if (latRes.error)
        return { valid: false, error: latRes.error, normalized };
    const lngRes = parseOptionalCoord(input.longitude, "Longitude", -180, 180);
    if (lngRes.error)
        return { valid: false, error: lngRes.error, normalized };
    if (latRes.provided || lngRes.provided) {
        const hasLat = latRes.value !== null;
        const hasLng = lngRes.value !== null;
        if (hasLat !== hasLng) {
            return {
                valid: false,
                error: "Both latitude and longitude must be provided together (or leave both blank).",
                normalized,
            };
        }
        if (latRes.provided)
            normalized.latitude = latRes.value;
        if (lngRes.provided)
            normalized.longitude = lngRes.value;
    }
    if (Object.prototype.hasOwnProperty.call(input, "geofenceRadius") && input.geofenceRadius !== undefined) {
        const rawRad = input.geofenceRadius;
        if (rawRad === null || String(rawRad).trim() === "") {
            normalized.geofenceRadius = opts?.isCreate ? exports.DEFAULT_GEOFENCE_RADIUS_METERS : exports.DEFAULT_GEOFENCE_RADIUS_METERS;
        }
        else {
            const rad = typeof rawRad === "number" ? rawRad : Number(String(rawRad).trim());
            if (!Number.isFinite(rad) ||
                !Number.isInteger(rad) ||
                rad < exports.MIN_GEOFENCE_RADIUS_METERS ||
                rad > exports.MAX_GEOFENCE_RADIUS_METERS) {
                return {
                    valid: false,
                    error: `Geofence radius must be a whole number between ${exports.MIN_GEOFENCE_RADIUS_METERS} and ${exports.MAX_GEOFENCE_RADIUS_METERS} meters.`,
                    normalized,
                };
            }
            normalized.geofenceRadius = rad;
        }
    }
    return { valid: true, normalized };
}
function validateBranchGeofenceMiddleware(req, res, next) {
    const method = req.method.toUpperCase();
    if (method !== "POST" && method !== "PUT" && method !== "PATCH") {
        return next();
    }
    const check = validateBranchGeofencePayload(req.body, { isCreate: method === "POST" });
    if (!check.valid) {
        return res.status(400).json({
            error: check.error,
            code: "INVALID_BRANCH_GEOFENCE",
        });
    }
    if (req.body && typeof req.body === "object") {
        if (Object.prototype.hasOwnProperty.call(check.normalized, "latitude")) {
            req.body.latitude = check.normalized.latitude;
        }
        if (Object.prototype.hasOwnProperty.call(check.normalized, "longitude")) {
            req.body.longitude = check.normalized.longitude;
        }
        if (Object.prototype.hasOwnProperty.call(check.normalized, "geofenceRadius")) {
            req.body.geofenceRadius = check.normalized.geofenceRadius;
        }
    }
    return next();
}
