import { rawPrisma, prisma as proxiedPrisma } from "../../prisma";
import { encryptSecret, decryptSecret } from "../settings/settings.service";
import {
  BridgeProviderId,
  PROVIDER_HOSTS_GROUP,
  normalizeProviderKey,
} from "./token-helpers";
import { ProviderHostAccount, VideoConferenceError, VideoProviderId } from "./types";
import { getConferencingFetchTransport } from "./adapters/adapter-utils";

const prisma = rawPrisma || proxiedPrisma;

const PLATFORM_SETTING_GROUP = "platform_productivity_oauth";
const TENANT_SETTING_GROUP = "tenant_productivity_oauth";

interface EncryptedBlob {
  ciphertext: string;
  iv: string;
  authTag: string;
  keyVersion?: number;
}

export interface ResolvedProviderToken {
  token: string;
  stored: Record<string, any>;
  platformCfg: Record<string, any>;
  hostEmail: string | null;
  dataCenter: string | null;
}

function safeDecrypt(blob: EncryptedBlob | null | undefined): string | null {
  if (!blob?.ciphertext || !blob?.iv || !blob?.authTag) return null;
  try {
    return decryptSecret(blob.ciphertext, blob.iv, blob.authTag);
  } catch {
    return null;
  }
}

export function sanitizeZohoDataCenter(raw?: string | null): string {
  const cleaned = String(raw || "com").trim().toLowerCase();
  return ["com", "eu", "in", "com.au", "jp", "ca", "sa", "com.cn"].includes(cleaned)
    ? cleaned
    : "com";
}

function resolvePlatformVendorKey(providerId: VideoProviderId): "zoom" | "google" | "zoho" | "onenote" {
  switch (providerId) {
    case "zoom":
      return "zoom";
    case "google-meet":
      return "google";
    case "zoho-meeting":
      return "zoho";
    case "microsoft-teams":
      return "onenote";
  }
}

function resolveOAuthSettingKey(
  providerId: VideoProviderId,
): "zoom-meeting" | "google-meet" | "zoho-meeting" | "microsoft-teams" {
  switch (providerId) {
    case "zoom":
      return "zoom-meeting";
    case "google-meet":
      return "google-meet";
    case "zoho-meeting":
      return "zoho-meeting";
    case "microsoft-teams":
      return "microsoft-teams";
  }
}

function buildTokenEndpoint(
  vendor: "zoom" | "google" | "zoho" | "onenote",
  opts: { azureTenantId?: string; zohoRegion?: string },
): string {
  if (vendor === "zoom") return "https://zoom.us/oauth/token";
  if (vendor === "google") return "https://oauth2.googleapis.com/token";
  if (vendor === "onenote") {
    const azureTenant = String(opts.azureTenantId || "common").trim() || "common";
    return `https://login.microsoftonline.com/${encodeURIComponent(azureTenant)}/oauth2/v2.0/token`;
  }
  const dc = sanitizeZohoDataCenter(opts.zohoRegion);
  return `https://accounts.zoho.${dc}/oauth/v2/token`;
}

export class ConferencingTokenService {
  static getOAuthSettingKey = resolveOAuthSettingKey;
  static getPlatformVendorKey = resolvePlatformVendorKey;

  static async getRawTenantAndPlatformSettings(tenantId: string, providerId: VideoProviderId) {
    const oauthKey = resolveOAuthSettingKey(providerId);
    const vendor = resolvePlatformVendorKey(providerId);
    const [tenantRow, platformRow] = await Promise.all([
      prisma.setting.findFirst({
        where: { scope: "TENANT", scopeId: tenantId, group: TENANT_SETTING_GROUP, key: oauthKey },
      }),
      prisma.setting.findFirst({
        where: { scope: "PLATFORM", scopeId: null, group: PLATFORM_SETTING_GROUP, key: vendor },
      }),
    ]);

    const stored = ((tenantRow?.valueJson as Record<string, any>) || {}) as Record<string, any>;
    const platformCfg = ((platformRow?.valueJson as Record<string, any>) || {}) as Record<string, any>;
    return { tenantRow, platformRow, stored, platformCfg, oauthKey, vendor };
  }

  static isPlatformConfigured(platformCfg: Record<string, any>, stored?: Record<string, any>): boolean {
    const platReady = Boolean(platformCfg.enabled !== false && platformCfg.clientId && platformCfg.clientSecretEnc?.ciphertext);
    const manualReady = Boolean(
      stored &&
        stored.connectionMode !== "platform" &&
        stored.clientId &&
        (stored.clientSecretEnc?.ciphertext || stored.accountId),
    );
    return platReady || manualReady;
  }

  static async listHostAccounts(tenantId: string, providerId: VideoProviderId): Promise<ProviderHostAccount[]> {
    const [{ stored }, extraRow] = await Promise.all([
      this.getRawTenantAndPlatformSettings(tenantId, providerId),
      prisma.setting
        .findFirst({
          where: { scope: "TENANT", scopeId: tenantId, group: PROVIDER_HOSTS_GROUP, key: providerId },
        })
        .catch(() => null),
    ]);

    const hosts: ProviderHostAccount[] = [];
    if (stored.authenticated && stored.enabled !== false && stored.accessTokenEnc?.ciphertext) {
      hosts.push({
        id: `primary:${providerId}`,
        providerId,
        email: String(stored.connectedAccountEmail || stored.defaultHostEmail || "connected-host@workspace"),
        displayName: stored.connectedAccountName || stored.hostName || "Primary Connected Host",
        accountLabel: stored.connectionMode === "platform" ? "Workspace OAuth" : "Custom OAuth App",
        isDefault: true,
        connected: true,
        lastVerifiedAt: stored.lastVerifiedAt || stored.connectedAt || null,
        tokenExpiresAt: stored.tokenExpiresAt || null,
      });
    }

    const extraList = Array.isArray((extraRow?.valueJson as any)?.hosts)
      ? ((extraRow?.valueJson as any).hosts as any[])
      : [];
    for (const item of extraList) {
      if (!item?.email) continue;
      if (hosts.some((h) => h.email.toLowerCase() === String(item.email).toLowerCase())) continue;
      hosts.push({
        id: String(item.id || `host:${item.email}`),
        providerId,
        email: String(item.email),
        displayName: item.displayName || item.email,
        accountLabel: item.accountLabel || "Configured Host",
        isDefault: Boolean(item.isDefault && hosts.length === 0),
        connected: Boolean(hosts.length > 0),
        lastVerifiedAt: item.lastVerifiedAt || null,
        tokenExpiresAt: null,
      });
    }
    return hosts;
  }

  static async upsertHostAccount(
    tenantId: string,
    providerId: VideoProviderId,
    input: { email: string; displayName?: string; accountLabel?: string; isDefault?: boolean },
    actorUserId?: string | null,
  ): Promise<ProviderHostAccount[]> {
    const email = String(input.email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new VideoConferenceError("VALIDATION_ERROR", "A valid host email address is required.", 400, { providerId });
    }

    const existing = await prisma.setting.findFirst({
      where: { scope: "TENANT", scopeId: tenantId, group: PROVIDER_HOSTS_GROUP, key: providerId },
    });
    const currentHosts = Array.isArray((existing?.valueJson as any)?.hosts)
      ? ([...(existing?.valueJson as any).hosts] as any[])
      : [];

    const idx = currentHosts.findIndex((h) => String(h.email || "").toLowerCase() === email);
    const entry = {
      id: idx >= 0 ? currentHosts[idx].id : `host-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      email,
      displayName: input.displayName?.trim() || email,
      accountLabel: input.accountLabel?.trim() || "Delegate Host",
      isDefault: Boolean(input.isDefault),
      lastVerifiedAt: new Date().toISOString(),
    };

    if (entry.isDefault) {
      for (const h of currentHosts) h.isDefault = false;
    }
    if (idx >= 0) currentHosts[idx] = entry;
    else currentHosts.push(entry);

    if (existing) {
      await prisma.setting.update({
        where: { id: existing.id },
        data: { valueJson: { hosts: currentHosts, updatedBy: actorUserId || null } as any },
      });
    } else {
      await prisma.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: PROVIDER_HOSTS_GROUP,
          key: providerId,
          valueType: "json",
          valueJson: { hosts: currentHosts, updatedBy: actorUserId || null } as any,
        },
      });
    }

    return this.listHostAccounts(tenantId, providerId);
  }

  static async removeHostAccount(
    tenantId: string,
    providerId: VideoProviderId,
    hostId: string,
    actorUserId?: string | null,
  ): Promise<ProviderHostAccount[]> {
    const existing = await prisma.setting.findFirst({
      where: { scope: "TENANT", scopeId: tenantId, group: PROVIDER_HOSTS_GROUP, key: providerId },
    });
    const currentHosts = Array.isArray((existing?.valueJson as any)?.hosts)
      ? ((existing?.valueJson as any).hosts as any[]).filter((h) => String(h.id) !== String(hostId))
      : [];

    if (existing) {
      await prisma.setting.update({
        where: { id: existing.id },
        data: { valueJson: { hosts: currentHosts, updatedBy: actorUserId || null } as any },
      });
    }
    return this.listHostAccounts(tenantId, providerId);
  }

  static async getValidAccessToken(
    tenantId: string,
    providerId: VideoProviderId,
  ): Promise<ResolvedProviderToken> {
    const { tenantRow, stored, platformCfg, vendor } = await this.getRawTenantAndPlatformSettings(
      tenantId,
      providerId,
    );

    if (!stored.authenticated || stored.enabled === false) {
      throw new VideoConferenceError(
        "PROVIDER_NOT_CONNECTED",
        `${providerId} is not connected for this workspace. Connect an authorized account first.`,
        422,
        { providerId, retryable: false },
      );
    }

    const dc =
      providerId === "zoho-meeting"
        ? sanitizeZohoDataCenter(stored.connectionMode === "platform" ? platformCfg.zohoRegion : stored.zohoRegion)
        : null;

    const existingAccess = safeDecrypt(stored.accessTokenEnc);
    const expiresAtMs = stored.tokenExpiresAt ? new Date(stored.tokenExpiresAt).getTime() : 0;
    if (existingAccess && (!expiresAtMs || expiresAtMs - Date.now() > 60_000)) {
      return {
        token: existingAccess,
        stored,
        platformCfg,
        hostEmail: stored.connectedAccountEmail || null,
        dataCenter: dc,
      };
    }

    const refreshToken = safeDecrypt(stored.refreshTokenEnc);
    const mode = stored.connectionMode === "platform" ? "platform" : "manual";
    const clientId = String(mode === "platform" ? platformCfg.clientId || "" : stored.clientId || "").trim();
    const clientSecret =
      mode === "platform" ? safeDecrypt(platformCfg.clientSecretEnc) : safeDecrypt(stored.clientSecretEnc);

    if (!refreshToken && !(providerId === "zoom" && stored.accountId && clientId && clientSecret)) {
      if (existingAccess && expiresAtMs > Date.now()) {
        return {
          token: existingAccess,
          stored,
          platformCfg,
          hostEmail: stored.connectedAccountEmail || null,
          dataCenter: dc,
        };
      }
      throw new VideoConferenceError(
        "PROVIDER_TOKEN_EXPIRED",
        `${providerId} access token has expired and no refresh token is available. Reconnect your account.`,
        422,
        { providerId, retryable: false },
      );
    }

    if (!clientId || !clientSecret) {
      throw new VideoConferenceError(
        "PROVIDER_NOT_CONFIGURED",
        `${providerId} OAuth client credentials are missing on the server.`,
        422,
        { providerId, retryable: false },
      );
    }

    const tokenUrl =
      providerId === "zoom" && stored.accountId && !refreshToken
        ? `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(String(stored.accountId))}`
        : buildTokenEndpoint(vendor, {
            azureTenantId: mode === "platform" ? platformCfg.azureTenantId : stored.azureTenantId,
            zohoRegion: dc || undefined,
          });

    const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded" };
    let bodyStr = "";
    if (providerId === "zoom") {
      headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
      bodyStr = refreshToken
        ? new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }).toString()
        : "";
    } else {
      bodyStr = new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken!,
        client_id: clientId,
        client_secret: clientSecret,
      }).toString();
    }

    const tokenRes = await getConferencingFetchTransport()(tokenUrl, {
      method: "POST",
      headers,
      ...(bodyStr ? { body: bodyStr } : {}),
    }).catch((err) => {
      throw new VideoConferenceError(
        "PROVIDER_TOKEN_REFRESH_FAILED",
        `Network error refreshing ${providerId} token: ${err?.message || "unknown"}`,
        502,
        { providerId, retryable: true },
      );
    });

    const tokenData: any = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData?.access_token) {
      const errDetail = tokenData?.error_description || tokenData?.reason || tokenData?.error || `HTTP ${tokenRes.status}`;
      if (tenantRow) {
        await prisma.setting
          .update({
            where: { id: tenantRow.id },
            data: {
              valueJson: {
                ...stored,
                lastError: `Token refresh failed: ${errDetail}`,
              } as any,
            },
          })
          .catch(() => {});
      }
      throw new VideoConferenceError(
        "PROVIDER_TOKEN_EXPIRED",
        `Failed to refresh ${providerId} token: ${errDetail}. Please reconnect the provider account.`,
        422,
        { providerId, retryable: tokenRes.status >= 500 || tokenRes.status === 429 },
      );
    }

    const nextValue: Record<string, any> = {
      ...stored,
      accessTokenEnc: encryptSecret(String(tokenData.access_token)),
      ...(tokenData.refresh_token ? { refreshTokenEnc: encryptSecret(String(tokenData.refresh_token)) } : {}),
      tokenExpiresAt: new Date(Date.now() + (Number(tokenData.expires_in) || 3600) * 1000).toISOString(),
      lastError: null,
    };

    if (tenantRow) {
      await prisma.setting.update({
        where: { id: tenantRow.id },
        data: { valueJson: nextValue as any },
      });
    }

    return {
      token: String(tokenData.access_token),
      stored: nextValue,
      platformCfg,
      hostEmail: nextValue.connectedAccountEmail || null,
      dataCenter: dc,
    };
  }

  static async disconnectProvider(
    tenantId: string,
    providerId: VideoProviderId,
    actorUserId?: string | null,
  ): Promise<void> {
    const { tenantRow, stored } = await this.getRawTenantAndPlatformSettings(tenantId, providerId);
    if (!tenantRow) return;

    const nextValue = {
      ...stored,
      authenticated: false,
      enabled: false,
      accessTokenEnc: null,
      refreshTokenEnc: null,
      tokenExpiresAt: null,
      connectedAccountEmail: null,
      disconnectedAt: new Date().toISOString(),
      disconnectedBy: actorUserId || null,
      lastError: null,
    };

    await prisma.setting.update({
      where: { id: tenantRow.id },
      data: { valueJson: nextValue as any },
    });
  }

  static normalizeProviderKey = normalizeProviderKey;
  static resolveBridgeKey(providerId: VideoProviderId): BridgeProviderId | "zoom" {
    return providerId === "zoom" ? "zoom" : (providerId as BridgeProviderId);
  }
}
