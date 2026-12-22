"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebRtcIceService = void 0;
exports.resetIceSettingsCache = resetIceSettingsCache;
const crypto_1 = __importDefault(require("crypto"));
const FREE_PUBLIC_STUN_SERVERS = [
    {
        urls: [
            "stun:stun.l.google.com:19302",
            "stun:stun1.l.google.com:19302",
            "stun:stun2.l.google.com:19302",
            "stun:stun3.l.google.com:19302",
            "stun:stun4.l.google.com:19302",
            "stun:stun.cloudflare.com:3478",
        ],
    },
];
function buildTurnServerFromValues(rawUrls, usernameOpt, credentialOpt, sharedSecretOpt, userId, ttlSeconds = 3600) {
    const result = [];
    if (!rawUrls)
        return result;
    const allUrls = rawUrls
        .split(",")
        .map((u) => u.trim())
        .filter(Boolean);
    const stunUrls = allUrls.filter((u) => u.startsWith("stun:") || u.startsWith("stuns:"));
    if (stunUrls.length > 0) {
        result.push({ urls: stunUrls });
    }
    const turnUrls = allUrls.filter((u) => u.startsWith("turn:") || u.startsWith("turns:"));
    if (turnUrls.length === 0)
        return result;
    if (sharedSecretOpt) {
        const expiry = Math.floor(Date.now() / 1000) + Math.max(60, ttlSeconds);
        const username = `${expiry}:${userId || "anon"}`;
        const credential = crypto_1.default
            .createHmac("sha1", sharedSecretOpt)
            .update(username)
            .digest("base64");
        result.push({ urls: turnUrls, username, credential });
        return result;
    }
    if (usernameOpt && credentialOpt) {
        result.push({ urls: turnUrls, username: usernameOpt, credential: credentialOpt });
    }
    else if (!usernameOpt && credentialOpt) {
        // Treat credential-only without username as coturn HMAC shared secret (matches CallingTurnCard UI hint)
        const expiry = Math.floor(Date.now() / 1000) + Math.max(60, ttlSeconds);
        const username = `${expiry}:${userId || "anon"}`;
        const credential = crypto_1.default
            .createHmac("sha1", credentialOpt)
            .update(username)
            .digest("base64");
        result.push({ urls: turnUrls, username, credential });
    }
    return result;
}
function resolveEnvTurnUrls() {
    const parts = [
        (process.env.TURN_URL || "").trim(),
        (process.env.TURN_SERVER_URLS || "").trim(),
    ].filter(Boolean);
    if (parts.length === 0)
        return "";
    const deduped = Array.from(new Set(parts
        .join(",")
        .split(",")
        .map((u) => u.trim())
        .filter(Boolean)));
    return deduped.join(",");
}
function buildTurnIceServer(userId, ttlSeconds = 3600) {
    const rawUrls = resolveEnvTurnUrls();
    if (!rawUrls)
        return null;
    const built = buildTurnServerFromValues(rawUrls, (process.env.TURN_USERNAME || "").trim(), (process.env.TURN_CREDENTIAL || "").trim(), (process.env.TURN_SHARED_SECRET || "").trim(), userId, ttlSeconds);
    const existingTurn = built.find((s) => {
        const u = Array.isArray(s.urls) ? s.urls[0] : s.urls;
        return typeof u === "string" && (u.startsWith("turn:") || u.startsWith("turns:"));
    });
    if (existingTurn)
        return existingTurn;
    // If TURN_URL / TURN_SERVER_URLS specifies a turn:/turns: URI without credentials, still surface the relay URL cleanly
    const bareTurnUrls = rawUrls
        .split(",")
        .map((u) => u.trim())
        .filter((u) => u.startsWith("turn:") || u.startsWith("turns:"));
    if (bareTurnUrls.length > 0) {
        return { urls: bareTurnUrls };
    }
    return null;
}
let cachedSettingsTurn = null;
function resetIceSettingsCache() {
    cachedSettingsTurn = null;
}
class WebRtcIceService {
    /**
     * Returns ICE servers for WebRTC 1:1 and mesh calls (sync env-only).
     */
    static getIceServers(userId, ttlSeconds = 3600) {
        const servers = FREE_PUBLIC_STUN_SERVERS.map((s) => ({
            urls: Array.isArray(s.urls) ? [...s.urls] : s.urls,
        }));
        const turnServer = buildTurnIceServer(userId, ttlSeconds);
        if (turnServer) {
            servers.push(turnServer);
        }
        return servers;
    }
    /**
     * Async ICE resolver that combines default STUN, env TURN, and Super Admin
     * Platform Calling Settings (`calling.turn_urls`, `calling.turn_username`, `calling.turn_credential`).
     */
    static async getIceServersAsync(userId, ttlSeconds = 3600) {
        const servers = this.getIceServers(userId, ttlSeconds);
        try {
            const now = Date.now();
            if (!cachedSettingsTurn || cachedSettingsTurn.expiresAt <= now) {
                const { SettingsService } = await Promise.resolve().then(() => __importStar(require("./settings/settings.service")));
                const group = await SettingsService.getGroup("PLATFORM", null, "calling", { decryptSecrets: true });
                const vals = group?.values || {};
                cachedSettingsTurn = {
                    expiresAt: now + 30_000,
                    rawUrls: typeof vals["calling.turn_urls"] === "string" ? vals["calling.turn_urls"].trim() : "",
                    username: typeof vals["calling.turn_username"] === "string" ? vals["calling.turn_username"].trim() : "",
                    credential: typeof vals["calling.turn_credential"] === "string" ? vals["calling.turn_credential"].trim() : "",
                };
            }
            if (cachedSettingsTurn.rawUrls) {
                const fromSettings = buildTurnServerFromValues(cachedSettingsTurn.rawUrls, cachedSettingsTurn.username, cachedSettingsTurn.credential, "", userId, ttlSeconds);
                for (const s of fromSettings) {
                    const first = Array.isArray(s.urls) ? s.urls[0] : s.urls;
                    if (typeof first === "string" && (first.startsWith("turn:") || first.startsWith("turns:"))) {
                        servers.push(s);
                    }
                }
            }
        }
        catch {
            // Non-fatal fallback to default STUN + env TURN
        }
        return servers;
    }
    /**
     * WebRTC mesh ICE diagnostics (indicates STUN-only vs TURN-enabled relay readiness).
     */
    static getDiagnostics(userId) {
        const turnServer = buildTurnIceServer(userId);
        const hasTurn = Boolean(turnServer);
        return {
            mode: "webrtc_mesh",
            configured: true,
            relay: hasTurn ? "turn" : "none",
            stunOnly: !hasTurn,
            iceServersCount: this.getIceServers(userId).length,
        };
    }
}
exports.WebRtcIceService = WebRtcIceService;
