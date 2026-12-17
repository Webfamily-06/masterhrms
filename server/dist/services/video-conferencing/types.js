"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VideoConferenceError = void 0;
exports.normalizeVideoProviderId = normalizeVideoProviderId;
class VideoConferenceError extends Error {
    code;
    statusCode;
    providerId;
    retryable;
    details;
    constructor(code, message, statusCode = 400, options) {
        super(message);
        this.name = "VideoConferenceError";
        this.code = code;
        this.statusCode = statusCode;
        this.providerId = options?.providerId ?? null;
        this.retryable = Boolean(options?.retryable);
        this.details = options?.details;
    }
}
exports.VideoConferenceError = VideoConferenceError;
const PROVIDER_ID_MAP = {
    zoom: "zoom",
    "zoom-meeting": "zoom",
    zoom_meeting: "zoom",
    "google-meet": "google-meet",
    google_meet: "google-meet",
    googlemeet: "google-meet",
    zoho: "zoho-meeting",
    "zoho-meeting": "zoho-meeting",
    zoho_meeting: "zoho-meeting",
    "microsoft-teams": "microsoft-teams",
    microsoft_teams: "microsoft-teams",
    teams: "microsoft-teams",
};
function normalizeVideoProviderId(raw) {
    if (!raw)
        return null;
    const cleaned = String(raw).toLowerCase().trim();
    return PROVIDER_ID_MAP[cleaned] || null;
}
