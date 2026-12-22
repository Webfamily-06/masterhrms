import crypto from "crypto";

/**
 * MASTERHRMS — WebRTC ICE Service
 *
 * Supports:
 * 1. Default free public STUN servers for direct peer-to-peer WebRTC (1:1 calls & mesh meetings).
 * 2. Optional enterprise TURN/TURNS relay servers for symmetric NAT / corporate firewall traversal:
 *    - Configure `TURN_SERVER_URLS` (comma-separated, e.g. `turn:turn.example.com:3478,turns:turn.example.com:5349`)
 *    - Either `TURN_SHARED_SECRET` (RFC 5766 / coturn ephemeral HMAC-SHA1 time-limited credentials)
 *      OR static `TURN_USERNAME` + `TURN_CREDENTIAL`.
 */

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface IceDiagnostics {
  mode: "webrtc_mesh";
  configured: boolean;
  relay: "none" | "turn";
  stunOnly: boolean;
  iceServersCount: number;
}

const FREE_PUBLIC_STUN_SERVERS: IceServerConfig[] = [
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

function buildTurnServerFromValues(
  rawUrls: string,
  usernameOpt: string,
  credentialOpt: string,
  sharedSecretOpt: string,
  userId?: string,
  ttlSeconds = 3600
): IceServerConfig[] {
  const result: IceServerConfig[] = [];
  if (!rawUrls) return result;

  const allUrls = rawUrls
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  const stunUrls = allUrls.filter((u) => u.startsWith("stun:") || u.startsWith("stuns:"));
  if (stunUrls.length > 0) {
    result.push({ urls: stunUrls });
  }

  const turnUrls = allUrls.filter((u) => u.startsWith("turn:") || u.startsWith("turns:"));
  if (turnUrls.length === 0) return result;

  if (sharedSecretOpt) {
    const expiry = Math.floor(Date.now() / 1000) + Math.max(60, ttlSeconds);
    const username = `${expiry}:${userId || "anon"}`;
    const credential = crypto
      .createHmac("sha1", sharedSecretOpt)
      .update(username)
      .digest("base64");
    result.push({ urls: turnUrls, username, credential });
    return result;
  }

  if (usernameOpt && credentialOpt) {
    result.push({ urls: turnUrls, username: usernameOpt, credential: credentialOpt });
  } else if (!usernameOpt && credentialOpt) {
    // Treat credential-only without username as coturn HMAC shared secret (matches CallingTurnCard UI hint)
    const expiry = Math.floor(Date.now() / 1000) + Math.max(60, ttlSeconds);
    const username = `${expiry}:${userId || "anon"}`;
    const credential = crypto
      .createHmac("sha1", credentialOpt)
      .update(username)
      .digest("base64");
    result.push({ urls: turnUrls, username, credential });
  }

  return result;
}

function resolveEnvTurnUrls(): string {
  const parts = [
    (process.env.TURN_URL || "").trim(),
    (process.env.TURN_SERVER_URLS || "").trim(),
  ].filter(Boolean);
  if (parts.length === 0) return "";
  const deduped = Array.from(
    new Set(
      parts
        .join(",")
        .split(",")
        .map((u) => u.trim())
        .filter(Boolean)
    )
  );
  return deduped.join(",");
}

function buildTurnIceServer(userId?: string, ttlSeconds = 3600): IceServerConfig | null {
  const rawUrls = resolveEnvTurnUrls();
  if (!rawUrls) return null;
  const built = buildTurnServerFromValues(
    rawUrls,
    (process.env.TURN_USERNAME || "").trim(),
    (process.env.TURN_CREDENTIAL || "").trim(),
    (process.env.TURN_SHARED_SECRET || "").trim(),
    userId,
    ttlSeconds
  );
  const existingTurn = built.find((s) => {
    const u = Array.isArray(s.urls) ? s.urls[0] : s.urls;
    return typeof u === "string" && (u.startsWith("turn:") || u.startsWith("turns:"));
  });
  if (existingTurn) return existingTurn;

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

let cachedSettingsTurn: { expiresAt: number; rawUrls: string; username: string; credential: string } | null = null;

export function resetIceSettingsCache(): void {
  cachedSettingsTurn = null;
}

export class WebRtcIceService {
  /**
   * Returns ICE servers for WebRTC 1:1 and mesh calls (sync env-only).
   */
  public static getIceServers(userId?: string, ttlSeconds = 3600): IceServerConfig[] {
    const servers: IceServerConfig[] = FREE_PUBLIC_STUN_SERVERS.map((s) => ({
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
  public static async getIceServersAsync(userId?: string, ttlSeconds = 3600): Promise<IceServerConfig[]> {
    const servers = this.getIceServers(userId, ttlSeconds);
    try {
      const now = Date.now();
      if (!cachedSettingsTurn || cachedSettingsTurn.expiresAt <= now) {
        const { SettingsService } = await import("./settings/settings.service");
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
        const fromSettings = buildTurnServerFromValues(
          cachedSettingsTurn.rawUrls,
          cachedSettingsTurn.username,
          cachedSettingsTurn.credential,
          "",
          userId,
          ttlSeconds
        );
        for (const s of fromSettings) {
          const first = Array.isArray(s.urls) ? s.urls[0] : s.urls;
          if (typeof first === "string" && (first.startsWith("turn:") || first.startsWith("turns:"))) {
            servers.push(s);
          }
        }
      }
    } catch {
      // Non-fatal fallback to default STUN + env TURN
    }
    return servers;
  }

  /**
   * WebRTC mesh ICE diagnostics (indicates STUN-only vs TURN-enabled relay readiness).
   */
  public static getDiagnostics(userId?: string): IceDiagnostics {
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
