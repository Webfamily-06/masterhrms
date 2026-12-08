import crypto from "crypto";
import { prisma as proxiedPrisma, rawPrisma } from "../prisma";
import { getJwtSecret, timingSafeEqualString } from "../lib/crypto-config";
import { CredentialVaultService } from "./security/credential-vault.service";
import {
  assertSafeOutboundUrl,
  SsrfGuardError,
  type SsrfGuardOptions,
} from "./security/ssrf-guard.service";

/**
 * MASTERHRMS — Zero-Trust SSO Hub, 2FA/CIDR Policy Engine & Tamper-Evident Audit Service
 *
 * Consolidates WorkDo's Security suite, all 9 Social/Enterprise OAuth/OIDC Sign-In providers
 * (`google`, `microsoft`, `outlook`, `linkedin`, `facebook`, `twitter`, `github`, `slack`,
 * `bitbucket`) plus `custom_oidc`, 2FA & IPv4 CIDR Zero-Trust policy enforcement,
 * tamper-evident SHA-256 hash-chained security audit logs, and sliding-window API key rate
 * limiting into a single tenant-isolated security engine.
 */

export const ZERO_TRUST_SSO_SETTING_GROUP = "zero_trust_sso";
export const AUDIT_CHAIN_GENESIS_HASH = "0".repeat(64);

export const WORKDO_SSO_PROVIDER_KEYS = [
  "google",
  "microsoft",
  "outlook",
  "linkedin",
  "facebook",
  "twitter",
  "github",
  "slack",
  "bitbucket",
  "custom_oidc",
] as const;

export type SsoProviderKey = (typeof WORKDO_SSO_PROVIDER_KEYS)[number];
export type SsoProtocol = "oidc" | "oauth2";

export interface SsoProviderDefinition {
  providerKey: SsoProviderKey;
  name: string;
  protocol: SsoProtocol;
  issuerUrl: string | null;
  authorizeEndpoint: string;
  tokenEndpoint: string;
  defaultScopes: readonly string[];
  supportsPkce: boolean;
  requiredFields: readonly string[];
}

export const WORKDO_SSO_PROVIDERS: readonly SsoProviderDefinition[] = [
  {
    providerKey: "google",
    name: "Google",
    protocol: "oidc",
    issuerUrl: "https://accounts.google.com",
    authorizeEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenEndpoint: "https://oauth2.googleapis.com/token",
    defaultScopes: ["openid", "email", "profile"],
    supportsPkce: true,
    requiredFields: ["clientId", "clientSecret"],
  },
  {
    providerKey: "microsoft",
    name: "Microsoft Entra ID",
    protocol: "oidc",
    issuerUrl: "https://login.microsoftonline.com/common/v2.0",
    authorizeEndpoint: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenEndpoint: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    defaultScopes: ["openid", "email", "profile", "User.Read"],
    supportsPkce: true,
    requiredFields: ["clientId", "clientSecret"],
  },
  {
    providerKey: "outlook",
    name: "Outlook",
    protocol: "oidc",
    issuerUrl: "https://login.microsoftonline.com/consumers/v2.0",
    authorizeEndpoint: "https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize",
    tokenEndpoint: "https://login.microsoftonline.com/consumers/oauth2/v2.0/token",
    defaultScopes: ["openid", "email", "profile", "User.Read"],
    supportsPkce: true,
    requiredFields: ["clientId", "clientSecret"],
  },
  {
    providerKey: "linkedin",
    name: "LinkedIn",
    protocol: "oidc",
    issuerUrl: "https://www.linkedin.com/oauth",
    authorizeEndpoint: "https://www.linkedin.com/oauth/v2/authorization",
    tokenEndpoint: "https://www.linkedin.com/oauth/v2/accessToken",
    defaultScopes: ["openid", "profile", "email"],
    supportsPkce: true,
    requiredFields: ["clientId", "clientSecret"],
  },
  {
    providerKey: "facebook",
    name: "Facebook",
    protocol: "oauth2",
    issuerUrl: null,
    authorizeEndpoint: "https://www.facebook.com/v19.0/dialog/oauth",
    tokenEndpoint: "https://graph.facebook.com/v19.0/oauth/access_token",
    defaultScopes: ["email", "public_profile"],
    supportsPkce: true,
    requiredFields: ["clientId", "clientSecret"],
  },
  {
    providerKey: "twitter",
    name: "Twitter / X",
    protocol: "oauth2",
    issuerUrl: null,
    authorizeEndpoint: "https://twitter.com/i/oauth2/authorize",
    tokenEndpoint: "https://api.twitter.com/2/oauth2/token",
    defaultScopes: ["tweet.read", "users.read", "offline.access"],
    supportsPkce: true,
    requiredFields: ["clientId", "clientSecret"],
  },
  {
    providerKey: "github",
    name: "GitHub",
    protocol: "oauth2",
    issuerUrl: null,
    authorizeEndpoint: "https://github.com/login/oauth/authorize",
    tokenEndpoint: "https://github.com/login/oauth/access_token",
    defaultScopes: ["read:user", "user:email"],
    supportsPkce: true,
    requiredFields: ["clientId", "clientSecret"],
  },
  {
    providerKey: "slack",
    name: "Slack",
    protocol: "oidc",
    issuerUrl: "https://slack.com",
    authorizeEndpoint: "https://slack.com/openid/connect/authorize",
    tokenEndpoint: "https://slack.com/api/openid.connect.token",
    defaultScopes: ["openid", "email", "profile"],
    supportsPkce: true,
    requiredFields: ["clientId", "clientSecret"],
  },
  {
    providerKey: "bitbucket",
    name: "Bitbucket",
    protocol: "oauth2",
    issuerUrl: null,
    authorizeEndpoint: "https://bitbucket.org/site/oauth2/authorize",
    tokenEndpoint: "https://bitbucket.org/site/oauth2/access_token",
    defaultScopes: ["account", "email"],
    supportsPkce: true,
    requiredFields: ["clientId", "clientSecret"],
  },
  {
    providerKey: "custom_oidc",
    name: "Custom OIDC / Enterprise IdP",
    protocol: "oidc",
    issuerUrl: null,
    authorizeEndpoint: "",
    tokenEndpoint: "",
    defaultScopes: ["openid", "email", "profile"],
    supportsPkce: true,
    requiredFields: ["clientId", "clientSecret", "issuerUrl", "authorizeUrl", "tokenUrl"],
  },
] as const;

export const WORKDO_SSO_PROVIDER_MAP: Readonly<Record<SsoProviderKey, SsoProviderDefinition>> =
  WORKDO_SSO_PROVIDERS.reduce(
    (acc, def) => {
      acc[def.providerKey] = def;
      return acc;
    },
    {} as Record<SsoProviderKey, SsoProviderDefinition>
  );

export const ALLOWED_AUTH_METHODS = ["password", "sso", "api_key", "passkey"] as const;
export type AllowedAuthMethod = (typeof ALLOWED_AUTH_METHODS)[number];

export type ZeroTrustAccessDecision =
  | "ALLOW"
  | "CHALLENGE_2FA"
  | "DENY_IP_RESTRICTED"
  | "DENY_AUTH_METHOD";

export type ZeroTrustSsoErrorCode =
  | "INVALID_TENANT"
  | "UNKNOWN_PROVIDER"
  | "INVALID_INPUT"
  | "INVALID_CIDR"
  | "PROVIDER_NOT_CONFIGURED"
  | "PROVIDER_DISABLED"
  | "INVALID_STATE"
  | "EXPIRED_STATE"
  | "RATE_LIMIT_EXCEEDED";

export class ZeroTrustSsoError extends Error {
  public readonly code: ZeroTrustSsoErrorCode;
  public readonly statusCode: number;
  public readonly retryAfterSeconds?: number;

  constructor(
    code: ZeroTrustSsoErrorCode,
    message: string,
    statusCode = 400,
    options?: { retryAfterSeconds?: number }
  ) {
    super(message);
    this.name = "ZeroTrustSsoError";
    this.code = code;
    this.statusCode = statusCode;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

export interface ZeroTrustActorContext {
  actorId: string;
  actorEmail?: string | null;
  ipAddress?: string | null;
}

export type ActorInput = ZeroTrustActorContext | string | null | undefined;

export interface StoredSsoProviderRecord {
  tenantId: string;
  providerKey: SsoProviderKey;
  clientId: string;
  /** AES-256-GCM versioned envelope from CredentialVaultService (`v1:<iv>:<tag>:<cipher>`). */
  encryptedSecret: string | null;
  hasClientSecret: boolean;
  maskedClientSecret: string;
  issuerUrl: string | null;
  authorizeUrl: string | null;
  tokenUrl: string | null;
  allowedDomains: string[];
  autoProvisionRole: string | null;
  enabled: boolean;
  updatedAt: string;
  updatedBy: string | null;
}

export interface MaskedSsoProviderView {
  providerKey: SsoProviderKey;
  name: string;
  protocol: SsoProtocol;
  authorizeEndpoint: string;
  tokenEndpoint: string;
  defaultScopes: readonly string[];
  supportsPkce: boolean;
  requiredFields: readonly string[];
  configured: boolean;
  enabled: boolean;
  clientId: string | null;
  hasClientSecret: boolean;
  maskedClientSecret: string;
  issuerUrl: string | null;
  authorizeUrl: string | null;
  tokenUrl: string | null;
  allowedDomains: string[];
  autoProvisionRole: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface SaveSsoProviderConfigInput {
  clientId: string;
  clientSecret?: string | null;
  issuerUrl?: string | null;
  authorizeUrl?: string | null;
  tokenUrl?: string | null;
  allowedDomains?: string[];
  autoProvisionRole?: string | null;
  enabled?: boolean;
  /** Optional SSRF guard options (e.g., injectable DNS lookup for deterministic tests). */
  ssrfOptions?: SsrfGuardOptions;
}

export interface PkceAuthorizationRequestInput {
  redirectUri: string;
  returnPath?: string;
  scopes?: string[];
  stateTtlSeconds?: number;
  ssrfOptions?: SsrfGuardOptions;
}

export interface PkceAuthorizationRequestResult {
  providerKey: SsoProviderKey;
  providerName: string;
  protocol: SsoProtocol;
  authorizationUrl: string;
  state: string;
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  nonce: string;
  redirectUri: string;
  returnPath: string;
  scopes: string[];
  expiresAt: string;
}

export interface SignedSsoStatePayload {
  v: 1;
  tenantId: string;
  providerKey: SsoProviderKey;
  nonce: string;
  returnPath: string;
  iat: number;
  exp: number;
}

export interface VerifyStateOptions {
  expectedTenantId?: string;
  expectedProviderKey?: SsoProviderKey;
  nowMs?: number;
}

export interface ZeroTrustSecurityPolicy {
  tenantId: string;
  enforce2faForAdmins: boolean;
  enforce2faForAllUsers: boolean;
  allowedAuthMethods: AllowedAuthMethod[];
  sessionTimeoutMinutes: number;
  ipAllowlistCidr: string[];
  requireTurnstileOnPublicForms: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface SaveSecurityPolicyInput {
  enforce2faForAdmins?: boolean;
  enforce2faForAllUsers?: boolean;
  allowedAuthMethods?: string[];
  sessionTimeoutMinutes?: number;
  ipAllowlistCidr?: string[];
  requireTurnstileOnPublicForms?: boolean;
}

export interface EvaluateAccessPolicyInput {
  clientIp: string;
  roles: string[];
  hasTotpEnabled: boolean;
  authMethod: string;
}

export interface EvaluateAccessPolicyResult {
  decision: ZeroTrustAccessDecision;
  reasons: string[];
}

export interface AppendAuditEventInput {
  action: string;
  actorId: string;
  actorEmail?: string | null;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}

export interface SecurityAuditEvent {
  id: string;
  seq: number;
  tenantId: string;
  action: string;
  actorId: string;
  actorEmail: string | null;
  resourceType: string;
  resourceId: string | null;
  ipAddress: string | null;
  metadata: Record<string, unknown>;
  timestamp: string;
  prevHash: string;
  eventHash: string;
}

export interface AuditChainVerificationResult {
  valid: boolean;
  totalEvents: number;
  brokenAtSeq: number | null;
  brokenReason: string | null;
  headHash: string;
}

export interface ApiKeyRateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  limit: number;
}

export interface ZeroTrustStore {
  getSsoProvider(
    tenantId: string,
    providerKey: SsoProviderKey
  ): Promise<StoredSsoProviderRecord | null>;
  listSsoProviders(tenantId: string): Promise<StoredSsoProviderRecord[]>;
  saveSsoProvider(record: StoredSsoProviderRecord): Promise<void>;
  getSecurityPolicy(tenantId: string): Promise<ZeroTrustSecurityPolicy | null>;
  saveSecurityPolicy(policy: ZeroTrustSecurityPolicy): Promise<void>;
  getAuditEvents(tenantId: string): Promise<SecurityAuditEvent[]>;
  saveAuditEvents(tenantId: string, events: SecurityAuditEvent[], updatedBy?: string | null): Promise<void>;
}

// ─── Storage Keys & Persistence Implementations ─────────────────────

function getDb() {
  return (rawPrisma || proxiedPrisma) as any;
}

function ssoSettingKey(providerKey: SsoProviderKey): string {
  return `sso:${providerKey}`;
}

const POLICY_SETTING_KEY = "policy:default";
const AUDIT_STREAM_SETTING_KEY = "audit:stream";

export class PrismaZeroTrustStore implements ZeroTrustStore {
  async getSsoProvider(
    tenantId: string,
    providerKey: SsoProviderKey
  ): Promise<StoredSsoProviderRecord | null> {
    const db = getDb();
    if (!db?.setting?.findFirst) return null;
    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: ZERO_TRUST_SSO_SETTING_GROUP,
        key: ssoSettingKey(providerKey),
      },
    });
    if (!row?.valueJson || typeof row.valueJson !== "object") return null;
    return row.valueJson as StoredSsoProviderRecord;
  }

  async listSsoProviders(tenantId: string): Promise<StoredSsoProviderRecord[]> {
    const db = getDb();
    if (!db?.setting?.findMany) return [];
    const rows = await db.setting.findMany({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: ZERO_TRUST_SSO_SETTING_GROUP,
        key: { startsWith: "sso:" },
      },
    });
    return (Array.isArray(rows) ? rows : [])
      .map((r: any) => r?.valueJson)
      .filter((v: any): v is StoredSsoProviderRecord => Boolean(v && typeof v === "object"));
  }

  async saveSsoProvider(record: StoredSsoProviderRecord): Promise<void> {
    const db = getDb();
    if (!db?.setting?.upsert) return;
    const key = ssoSettingKey(record.providerKey);
    await db.setting.upsert({
      where: {
        scope_scopeId_key: {
          scope: "TENANT",
          scopeId: record.tenantId,
          key,
        },
      },
      create: {
        scope: "TENANT",
        scopeId: record.tenantId,
        group: ZERO_TRUST_SSO_SETTING_GROUP,
        key,
        valueJson: record as any,
        valueType: "json",
        isSecret: Boolean(record.encryptedSecret),
        updatedBy: record.updatedBy ? record.updatedBy.slice(0, 36) : null,
      },
      update: {
        group: ZERO_TRUST_SSO_SETTING_GROUP,
        valueJson: record as any,
        valueType: "json",
        isSecret: Boolean(record.encryptedSecret),
        updatedBy: record.updatedBy ? record.updatedBy.slice(0, 36) : null,
      },
    });
  }

  async getSecurityPolicy(tenantId: string): Promise<ZeroTrustSecurityPolicy | null> {
    const db = getDb();
    if (!db?.setting?.findFirst) return null;
    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: ZERO_TRUST_SSO_SETTING_GROUP,
        key: POLICY_SETTING_KEY,
      },
    });
    if (!row?.valueJson || typeof row.valueJson !== "object") return null;
    return row.valueJson as ZeroTrustSecurityPolicy;
  }

  async saveSecurityPolicy(policy: ZeroTrustSecurityPolicy): Promise<void> {
    const db = getDb();
    if (!db?.setting?.upsert) return;
    await db.setting.upsert({
      where: {
        scope_scopeId_key: {
          scope: "TENANT",
          scopeId: policy.tenantId,
          key: POLICY_SETTING_KEY,
        },
      },
      create: {
        scope: "TENANT",
        scopeId: policy.tenantId,
        group: ZERO_TRUST_SSO_SETTING_GROUP,
        key: POLICY_SETTING_KEY,
        valueJson: policy as any,
        valueType: "json",
        isSecret: false,
        updatedBy: policy.updatedBy ? policy.updatedBy.slice(0, 36) : null,
      },
      update: {
        group: ZERO_TRUST_SSO_SETTING_GROUP,
        valueJson: policy as any,
        valueType: "json",
        isSecret: false,
        updatedBy: policy.updatedBy ? policy.updatedBy.slice(0, 36) : null,
      },
    });
  }

  async getAuditEvents(tenantId: string): Promise<SecurityAuditEvent[]> {
    const db = getDb();
    if (!db?.setting?.findFirst) return [];
    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: ZERO_TRUST_SSO_SETTING_GROUP,
        key: AUDIT_STREAM_SETTING_KEY,
      },
    });
    const events = row?.valueJson?.events;
    return Array.isArray(events) ? (events as SecurityAuditEvent[]) : [];
  }

  async saveAuditEvents(
    tenantId: string,
    events: SecurityAuditEvent[],
    updatedBy?: string | null
  ): Promise<void> {
    const db = getDb();
    if (!db?.setting?.upsert) return;
    await db.setting.upsert({
      where: {
        scope_scopeId_key: {
          scope: "TENANT",
          scopeId: tenantId,
          key: AUDIT_STREAM_SETTING_KEY,
        },
      },
      create: {
        scope: "TENANT",
        scopeId: tenantId,
        group: ZERO_TRUST_SSO_SETTING_GROUP,
        key: AUDIT_STREAM_SETTING_KEY,
        valueJson: { events } as any,
        valueType: "json",
        isSecret: false,
        updatedBy: updatedBy ? updatedBy.slice(0, 36) : null,
      },
      update: {
        group: ZERO_TRUST_SSO_SETTING_GROUP,
        valueJson: { events } as any,
        valueType: "json",
        isSecret: false,
        updatedBy: updatedBy ? updatedBy.slice(0, 36) : null,
      },
    });
  }
}

export class InMemoryZeroTrustStore implements ZeroTrustStore {
  private readonly providers = new Map<string, StoredSsoProviderRecord>();
  private readonly policies = new Map<string, ZeroTrustSecurityPolicy>();
  private readonly audits = new Map<string, SecurityAuditEvent[]>();

  private providerMapKey(tenantId: string, providerKey: string): string {
    return `${tenantId}::${providerKey}`;
  }

  async getSsoProvider(
    tenantId: string,
    providerKey: SsoProviderKey
  ): Promise<StoredSsoProviderRecord | null> {
    const rec = this.providers.get(this.providerMapKey(tenantId, providerKey));
    return rec ? structuredClone(rec) : null;
  }

  async listSsoProviders(tenantId: string): Promise<StoredSsoProviderRecord[]> {
    const prefix = `${tenantId}::`;
    const list: StoredSsoProviderRecord[] = [];
    for (const [key, value] of this.providers.entries()) {
      if (key.startsWith(prefix)) {
        list.push(structuredClone(value));
      }
    }
    return list;
  }

  async saveSsoProvider(record: StoredSsoProviderRecord): Promise<void> {
    this.providers.set(
      this.providerMapKey(record.tenantId, record.providerKey),
      structuredClone(record)
    );
  }

  async getSecurityPolicy(tenantId: string): Promise<ZeroTrustSecurityPolicy | null> {
    const pol = this.policies.get(tenantId);
    return pol ? structuredClone(pol) : null;
  }

  async saveSecurityPolicy(policy: ZeroTrustSecurityPolicy): Promise<void> {
    this.policies.set(policy.tenantId, structuredClone(policy));
  }

  async getAuditEvents(tenantId: string): Promise<SecurityAuditEvent[]> {
    const events = this.audits.get(tenantId) || [];
    return structuredClone(events);
  }

  async saveAuditEvents(tenantId: string, events: SecurityAuditEvent[]): Promise<void> {
    this.audits.set(tenantId, structuredClone(events));
  }

  /**
   * Direct test helper for simulating out-of-band storage tampering of audit records.
   */
  tamperAuditEvents(
    tenantId: string,
    mutator: (events: SecurityAuditEvent[]) => SecurityAuditEvent[]
  ): void {
    const current = structuredClone(this.audits.get(tenantId) || []);
    const mutated = mutator(current);
    this.audits.set(tenantId, structuredClone(mutated));
  }

  clear(): void {
    this.providers.clear();
    this.policies.clear();
    this.audits.clear();
  }
}

// ─── Pure Validation & Cryptographic Helpers ────────────────────────

function requireTenantId(tenantId: string): string {
  const clean = typeof tenantId === "string" ? tenantId.trim() : "";
  if (!clean || clean.includes(":") || clean.includes("\0")) {
    throw new ZeroTrustSsoError(
      "INVALID_TENANT",
      "A valid tenantId (without ':' or null bytes) is required.",
      400
    );
  }
  return clean;
}

function requireProviderDefinition(providerKey: string): SsoProviderDefinition {
  const clean = typeof providerKey === "string" ? providerKey.trim().toLowerCase() : "";
  if (!Object.prototype.hasOwnProperty.call(WORKDO_SSO_PROVIDER_MAP, clean)) {
    throw new ZeroTrustSsoError(
      "UNKNOWN_PROVIDER",
      `Unsupported SSO provider '${String(providerKey)}'. Supported providers: ${WORKDO_SSO_PROVIDER_KEYS.join(", ")}.`,
      400
    );
  }
  return WORKDO_SSO_PROVIDER_MAP[clean as SsoProviderKey];
}

function normalizeActor(actor?: ActorInput): ZeroTrustActorContext {
  if (!actor) {
    return { actorId: "system", actorEmail: null, ipAddress: null };
  }
  if (typeof actor === "string") {
    return { actorId: actor.trim() || "system", actorEmail: null, ipAddress: null };
  }
  return {
    actorId: (actor.actorId || "system").trim() || "system",
    actorEmail: actor.actorEmail ? actor.actorEmail.trim() : null,
    ipAddress: actor.ipAddress ? actor.ipAddress.trim() : null,
  };
}

function looksLikeMaskedPlaceholder(value: string): boolean {
  const trimmed = value.trim();
  return trimmed === "****" || trimmed.startsWith("****...") || trimmed.includes("****...");
}

function normalizeAllowedDomains(domains?: unknown): string[] {
  if (!Array.isArray(domains)) return [];
  const normalized: string[] = [];
  for (const raw of domains) {
    if (typeof raw !== "string") {
      throw new ZeroTrustSsoError("INVALID_INPUT", "allowedDomains entries must be strings.", 400);
    }
    const clean = raw.trim().toLowerCase().replace(/^@+/, "");
    if (!clean) continue;
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(clean)) {
      throw new ZeroTrustSsoError(
        "INVALID_INPUT",
        `Invalid allowed domain '${raw}'. Provide a valid domain name such as 'acme.com'.`,
        400
      );
    }
    if (!normalized.includes(clean)) {
      normalized.push(clean);
    }
  }
  return normalized;
}

function sanitizeReturnPath(returnPath?: string): string {
  if (typeof returnPath !== "string" || !returnPath.trim()) {
    return "/";
  }
  const trimmed = returnPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    throw new ZeroTrustSsoError(
      "INVALID_INPUT",
      "returnPath must be a relative path starting with a single '/'.",
      400
    );
  }
  return trimmed;
}

function deriveStateSigningKey(): Buffer {
  return crypto
    .createHmac("sha256", getJwtSecret())
    .update("master-hrms-zero-trust-sso-state-signing-key-v1", "utf8")
    .digest();
}

function parseStrictIpv4ToUint32(raw: string): number | null {
  if (typeof raw !== "string") return null;
  let ip = raw.trim();
  if (!ip) return null;
  // Unwrap IPv4-mapped IPv6 addresses commonly produced by dual-stack Express sockets
  if (ip.toLowerCase().startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  const parts = ip.split(".");
  if (parts.length !== 4) return null;

  let value = 0;
  for (const part of parts) {
    if (!/^(0|[1-9][0-9]{0,2})$/.test(part)) return null;
    const octet = Number.parseInt(part, 10);
    if (octet < 0 || octet > 255) return null;
    value = (value << 8) | octet;
  }
  return value >>> 0;
}

function parseIpv4CidrEntry(raw: string): { network: number; prefix: number; normalized: string } | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.includes("/")) {
    const parts = trimmed.split("/");
    if (parts.length !== 2) return null;
    const [ipPart, prefixPart] = parts;
    if (!/^(0|[1-9][0-9]?)$/.test(prefixPart)) return null;
    const prefix = Number.parseInt(prefixPart, 10);
    if (prefix < 0 || prefix > 32) return null;
    const network = parseStrictIpv4ToUint32(ipPart);
    if (network === null) return null;
    return { network, prefix, normalized: `${ipPart.trim()}/${prefix}` };
  }

  const ipNum = parseStrictIpv4ToUint32(trimmed);
  if (ipNum === null) return null;
  return { network: ipNum, prefix: 32, normalized: trimmed };
}

function isAdminRoleList(roles: readonly string[]): boolean {
  const adminExact = new Set([
    "super_admin",
    "admin",
    "tenant_admin",
    "workspace_admin",
    "workspace admin",
    "tenant admin",
    "administrator",
    "owner",
    "hr_admin",
    "security_admin",
  ]);
  for (const rawRole of roles) {
    const normalized = String(rawRole || "")
      .trim()
      .toLowerCase();
    if (!normalized) continue;
    if (adminExact.has(normalized) || normalized.includes("admin")) {
      return true;
    }
  }
  return false;
}

/**
 * Produces deterministic, sorted-key canonical JSON for cryptographic hashing.
 */
export function canonicalizeJson(value: unknown): string {
  if (value === null || value === undefined) {
    return "null";
  }
  if (typeof value === "boolean" || typeof value === "number" || typeof value === "string") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJson(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((k) => record[k] !== undefined)
      .sort();
    const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalizeJson(record[k])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(String(value));
}

/**
 * Computes the SHA-256 chain hash for an immutable security audit record:
 * `sha256(prevHash + "|" + seq + "|" + tenantId + "|" + action + "|" + timestamp + "|" + canonicalMetadata)`
 */
export function computeAuditEventHash(params: {
  prevHash: string;
  seq: number;
  tenantId: string;
  action: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}): string {
  const canonicalMetadata = canonicalizeJson(params.metadata ?? {});
  const preimage = `${params.prevHash}|${params.seq}|${params.tenantId}|${params.action}|${params.timestamp}|${canonicalMetadata}`;
  return crypto.createHash("sha256").update(preimage, "utf8").digest("hex");
}

function buildDefaultPolicy(tenantId: string): ZeroTrustSecurityPolicy {
  return {
    tenantId,
    enforce2faForAdmins: false,
    enforce2faForAllUsers: false,
    allowedAuthMethods: [...ALLOWED_AUTH_METHODS],
    sessionTimeoutMinutes: 480,
    ipAllowlistCidr: [],
    requireTurnstileOnPublicForms: false,
    updatedAt: null,
    updatedBy: null,
  };
}

function toMaskedProviderView(
  def: SsoProviderDefinition,
  stored?: StoredSsoProviderRecord | null
): MaskedSsoProviderView {
  const effectiveIssuer = stored?.issuerUrl ?? def.issuerUrl;
  const effectiveAuthorize = stored?.authorizeUrl || def.authorizeEndpoint;
  const effectiveToken = stored?.tokenUrl || def.tokenEndpoint;
  const hasEndpoints = Boolean(effectiveAuthorize && effectiveToken);
  const configured = Boolean(stored?.clientId && stored?.hasClientSecret && hasEndpoints);

  return {
    providerKey: def.providerKey,
    name: def.name,
    protocol: def.protocol,
    authorizeEndpoint: effectiveAuthorize,
    tokenEndpoint: effectiveToken,
    defaultScopes: def.defaultScopes,
    supportsPkce: def.supportsPkce,
    requiredFields: def.requiredFields,
    configured,
    enabled: Boolean(stored?.enabled),
    clientId: stored?.clientId ?? null,
    hasClientSecret: Boolean(stored?.hasClientSecret),
    maskedClientSecret: stored?.maskedClientSecret ?? "",
    issuerUrl: effectiveIssuer,
    authorizeUrl: stored?.authorizeUrl ?? (def.authorizeEndpoint || null),
    tokenUrl: stored?.tokenUrl ?? (def.tokenEndpoint || null),
    allowedDomains: stored?.allowedDomains ? [...stored.allowedDomains] : [],
    autoProvisionRole: stored?.autoProvisionRole ?? null,
    updatedAt: stored?.updatedAt ?? null,
    updatedBy: stored?.updatedBy ?? null,
  };
}

// ─── Main Zero-Trust SSO, Policy & Audit Service ────────────────────

export class ZeroTrustSsoService {
  private static store: ZeroTrustStore = new PrismaZeroTrustStore();
  private static defaultSsrfOptions: SsrfGuardOptions = {};
  private static auditLocks = new Map<string, Promise<unknown>>();
  private static apiKeyRateWindows = new Map<string, number[]>();

  static setStore(customStore: ZeroTrustStore): void {
    ZeroTrustSsoService.store = customStore;
  }

  static getStore(): ZeroTrustStore {
    return ZeroTrustSsoService.store;
  }

  static resetStore(): void {
    ZeroTrustSsoService.store = new PrismaZeroTrustStore();
    ZeroTrustSsoService.auditLocks.clear();
  }

  static setSsrfOptions(options: SsrfGuardOptions): void {
    ZeroTrustSsoService.defaultSsrfOptions = { ...options };
  }

  static resetSsrfOptions(): void {
    ZeroTrustSsoService.defaultSsrfOptions = {};
  }

  static resetRateLimiters(): void {
    ZeroTrustSsoService.apiKeyRateWindows.clear();
  }

  private static mergeSsrfOptions(override?: SsrfGuardOptions): SsrfGuardOptions {
    return {
      ...ZeroTrustSsoService.defaultSsrfOptions,
      ...(override || {}),
    };
  }

  private static async withAuditLock<T>(tenantId: string, fn: () => Promise<T>): Promise<T> {
    const previous = ZeroTrustSsoService.auditLocks.get(tenantId) || Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => gate);
    ZeroTrustSsoService.auditLocks.set(tenantId, chained);

    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (ZeroTrustSsoService.auditLocks.get(tenantId) === chained) {
        ZeroTrustSsoService.auditLocks.delete(tenantId);
      }
    }
  }

  // ── 1. Tenant SSO Hub (9 WorkDo Providers + Custom OIDC) ──────────

  static async listSsoProviders(tenantId: string): Promise<MaskedSsoProviderView[]> {
    const cleanTenantId = requireTenantId(tenantId);
    const savedRecords = await ZeroTrustSsoService.store.listSsoProviders(cleanTenantId);
    const byKey = new Map<SsoProviderKey, StoredSsoProviderRecord>(
      savedRecords.map((rec) => [rec.providerKey, rec])
    );

    return WORKDO_SSO_PROVIDERS.map((def) => toMaskedProviderView(def, byKey.get(def.providerKey)));
  }

  static async saveSsoProviderConfig(
    tenantId: string,
    providerKey: string,
    input: SaveSsoProviderConfigInput,
    actor?: ActorInput
  ): Promise<MaskedSsoProviderView> {
    const cleanTenantId = requireTenantId(tenantId);
    const def = requireProviderDefinition(providerKey);
    const actorCtx = normalizeActor(actor);
    const ssrfOpts = ZeroTrustSsoService.mergeSsrfOptions(input?.ssrfOptions);

    // Validate all tenant-supplied OIDC/OAuth URLs against SSRF guard FIRST
    let validatedIssuerUrl: string | null = null;
    let validatedAuthorizeUrl: string | null = null;
    let validatedTokenUrl: string | null = null;

    if (typeof input?.issuerUrl === "string" && input.issuerUrl.trim().length > 0) {
      const checked = await assertSafeOutboundUrl(input.issuerUrl.trim(), ssrfOpts);
      validatedIssuerUrl = checked.url.replace(/\/+$/, "");
    }
    if (typeof input?.authorizeUrl === "string" && input.authorizeUrl.trim().length > 0) {
      const checked = await assertSafeOutboundUrl(input.authorizeUrl.trim(), ssrfOpts);
      validatedAuthorizeUrl = checked.url;
    }
    if (typeof input?.tokenUrl === "string" && input.tokenUrl.trim().length > 0) {
      const checked = await assertSafeOutboundUrl(input.tokenUrl.trim(), ssrfOpts);
      validatedTokenUrl = checked.url;
    }

    const existing = await ZeroTrustSsoService.store.getSsoProvider(cleanTenantId, def.providerKey);

    const clientId =
      typeof input?.clientId === "string" && input.clientId.trim().length > 0
        ? input.clientId.trim()
        : existing?.clientId || "";

    if (!clientId) {
      throw new ZeroTrustSsoError(
        "INVALID_INPUT",
        `SSO provider '${def.providerKey}' requires a non-empty clientId.`,
        400
      );
    }

    // For custom_oidc, require at least issuerUrl or explicit authorizeUrl + tokenUrl
    const resolvedIssuerUrl = validatedIssuerUrl ?? existing?.issuerUrl ?? def.issuerUrl;
    let resolvedAuthorizeUrl = validatedAuthorizeUrl ?? existing?.authorizeUrl ?? null;
    let resolvedTokenUrl = validatedTokenUrl ?? existing?.tokenUrl ?? null;

    if (def.providerKey === "custom_oidc") {
      if (!resolvedIssuerUrl && (!resolvedAuthorizeUrl || !resolvedTokenUrl)) {
        throw new ZeroTrustSsoError(
          "INVALID_INPUT",
          "custom_oidc requires a valid https issuerUrl or both authorizeUrl and tokenUrl.",
          400
        );
      }
      if (resolvedIssuerUrl && !resolvedAuthorizeUrl) {
        resolvedAuthorizeUrl = `${resolvedIssuerUrl}/oauth2/authorize`;
      }
      if (resolvedIssuerUrl && !resolvedTokenUrl) {
        resolvedTokenUrl = `${resolvedIssuerUrl}/oauth2/token`;
      }
    }

    // Encrypt clientSecret via CredentialVaultService bound to `${tenantId}:sso_provider:${providerKey}`
    let encryptedSecret = existing?.encryptedSecret ?? null;
    let hasClientSecret = Boolean(existing?.hasClientSecret && existing?.encryptedSecret);
    let maskedClientSecret = existing?.maskedClientSecret ?? "";

    if (typeof input?.clientSecret === "string") {
      const trimmedSecret = input.clientSecret.trim();
      if (trimmedSecret.length > 0 && !looksLikeMaskedPlaceholder(trimmedSecret)) {
        encryptedSecret = CredentialVaultService.encryptJson(
          cleanTenantId,
          `sso_provider:${def.providerKey}`,
          { clientSecret: trimmedSecret }
        );
        hasClientSecret = true;
        maskedClientSecret = CredentialVaultService.maskSecret(trimmedSecret);
      }
    }

    const allowedDomains =
      input?.allowedDomains !== undefined
        ? normalizeAllowedDomains(input.allowedDomains)
        : existing?.allowedDomains ?? [];

    const autoProvisionRole =
      input?.autoProvisionRole !== undefined
        ? input.autoProvisionRole
          ? String(input.autoProvisionRole).trim()
          : null
        : existing?.autoProvisionRole ?? null;

    const enabled =
      typeof input?.enabled === "boolean" ? input.enabled : (existing?.enabled ?? true);

    const record: StoredSsoProviderRecord = {
      tenantId: cleanTenantId,
      providerKey: def.providerKey,
      clientId,
      encryptedSecret,
      hasClientSecret,
      maskedClientSecret,
      issuerUrl: resolvedIssuerUrl,
      authorizeUrl: resolvedAuthorizeUrl,
      tokenUrl: resolvedTokenUrl,
      allowedDomains,
      autoProvisionRole,
      enabled,
      updatedAt: new Date().toISOString(),
      updatedBy: actorCtx.actorId,
    };

    await ZeroTrustSsoService.store.saveSsoProvider(record);

    const view = toMaskedProviderView(def, record);

    await ZeroTrustSsoService.appendAuditEvent(cleanTenantId, {
      action: "SSO_PROVIDER_UPDATED",
      actorId: actorCtx.actorId,
      actorEmail: actorCtx.actorEmail,
      resourceType: "SsoProvider",
      resourceId: def.providerKey,
      ipAddress: actorCtx.ipAddress,
      metadata: {
        providerKey: def.providerKey,
        protocol: def.protocol,
        enabled: record.enabled,
        configured: view.configured,
        hasClientSecret: record.hasClientSecret,
        allowedDomains: record.allowedDomains,
        autoProvisionRole: record.autoProvisionRole,
      },
    });

    return view;
  }

  /**
   * Server-side vault decryption helper enforcing tenant + provider AAD isolation.
   * Never exposed on read API routes.
   */
  static async decryptSsoProviderSecret(
    tenantId: string,
    providerKey: string
  ): Promise<string | null> {
    const cleanTenantId = requireTenantId(tenantId);
    const def = requireProviderDefinition(providerKey);
    const stored = await ZeroTrustSsoService.store.getSsoProvider(cleanTenantId, def.providerKey);
    if (!stored?.encryptedSecret) return null;
    const decrypted = CredentialVaultService.decryptJson<{ clientSecret: string }>(
      cleanTenantId,
      `sso_provider:${def.providerKey}`,
      stored.encryptedSecret
    );
    return decrypted.clientSecret;
  }

  /**
   * Builds an RFC-7636 PKCE S256 authorization request with HMAC-SHA256 signed anti-CSRF state.
   */
  static async createPkceAuthorizationRequest(
    tenantId: string,
    providerKey: string,
    input: PkceAuthorizationRequestInput
  ): Promise<PkceAuthorizationRequestResult> {
    const cleanTenantId = requireTenantId(tenantId);
    const def = requireProviderDefinition(providerKey);
    const ssrfOpts = ZeroTrustSsoService.mergeSsrfOptions(input?.ssrfOptions);

    if (!input || typeof input.redirectUri !== "string" || !input.redirectUri.trim()) {
      throw new ZeroTrustSsoError("INVALID_INPUT", "redirectUri is required.", 400);
    }

    const safeRedirect = await assertSafeOutboundUrl(input.redirectUri.trim(), ssrfOpts);
    const returnPath = sanitizeReturnPath(input.returnPath);

    const stored = await ZeroTrustSsoService.store.getSsoProvider(cleanTenantId, def.providerKey);
    if (!stored || !stored.clientId) {
      throw new ZeroTrustSsoError(
        "PROVIDER_NOT_CONFIGURED",
        `SSO provider '${def.providerKey}' is not configured for tenant '${cleanTenantId}'.`,
        400
      );
    }
    if (!stored.enabled) {
      throw new ZeroTrustSsoError(
        "PROVIDER_DISABLED",
        `SSO provider '${def.providerKey}' is currently disabled.`,
        400
      );
    }

    const effectiveAuthorize = stored.authorizeUrl || def.authorizeEndpoint;
    if (!effectiveAuthorize) {
      throw new ZeroTrustSsoError(
        "PROVIDER_NOT_CONFIGURED",
        `SSO provider '${def.providerKey}' does not have an authorization endpoint configured.`,
        400
      );
    }

    // 32-byte cryptographically random PKCE verifier + SHA-256 Base64URL S256 challenge
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const codeChallenge = crypto
      .createHash("sha256")
      .update(codeVerifier, "ascii")
      .digest("base64url");

    const nonce = crypto.randomBytes(16).toString("base64url");
    const iat = Date.now();
    const ttlSeconds = Math.min(3600, Math.max(30, Math.round(input.stateTtlSeconds ?? 600)));
    const exp = iat + ttlSeconds * 1000;

    const statePayload: SignedSsoStatePayload = {
      v: 1,
      tenantId: cleanTenantId,
      providerKey: def.providerKey,
      nonce,
      returnPath,
      iat,
      exp,
    };

    const state = ZeroTrustSsoService.signStatePayload(statePayload);

    const scopes =
      Array.isArray(input.scopes) && input.scopes.length > 0
        ? input.scopes.map((s) => String(s).trim()).filter(Boolean)
        : [...def.defaultScopes];

    const authUrl = new URL(effectiveAuthorize);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", stored.clientId);
    authUrl.searchParams.set("redirect_uri", safeRedirect.url);
    authUrl.searchParams.set("scope", scopes.join(" "));
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("code_challenge", codeChallenge);
    authUrl.searchParams.set("code_challenge_method", "S256");
    if (def.protocol === "oidc") {
      authUrl.searchParams.set("nonce", nonce);
    }

    return {
      providerKey: def.providerKey,
      providerName: def.name,
      protocol: def.protocol,
      authorizationUrl: authUrl.toString(),
      state,
      codeVerifier,
      codeChallenge,
      codeChallengeMethod: "S256",
      nonce,
      redirectUri: safeRedirect.url,
      returnPath,
      scopes,
      expiresAt: new Date(exp).toISOString(),
    };
  }

  private static signStatePayload(payload: SignedSsoStatePayload): string {
    const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sigB64 = crypto
      .createHmac("sha256", deriveStateSigningKey())
      .update(payloadB64, "utf8")
      .digest("base64url");
    return `${payloadB64}.${sigB64}`;
  }

  /**
   * Verifies an HMAC-SHA256 signed anti-CSRF state token using constant-time comparison
   * (`timingSafeEqualString`) and rejects forged, malformed, or expired tokens with HTTP 401.
   */
  static verifySignedState(
    stateToken: string,
    options?: VerifyStateOptions
  ): SignedSsoStatePayload {
    if (typeof stateToken !== "string" || !stateToken.trim()) {
      throw new ZeroTrustSsoError("INVALID_STATE", "Missing SSO state token.", 401);
    }

    const segments = stateToken.trim().split(".");
    if (segments.length !== 2 || !segments[0] || !segments[1]) {
      throw new ZeroTrustSsoError("INVALID_STATE", "Malformed SSO state token format.", 401);
    }

    const [payloadB64, providedSig] = segments;
    const expectedSig = crypto
      .createHmac("sha256", deriveStateSigningKey())
      .update(payloadB64, "utf8")
      .digest("base64url");

    if (!timingSafeEqualString(providedSig, expectedSig)) {
      throw new ZeroTrustSsoError(
        "INVALID_STATE",
        "SSO state signature verification failed (possible CSRF forgery).",
        401
      );
    }

    let parsed: SignedSsoStatePayload;
    try {
      const rawJson = Buffer.from(payloadB64, "base64url").toString("utf8");
      parsed = JSON.parse(rawJson) as SignedSsoStatePayload;
    } catch {
      throw new ZeroTrustSsoError("INVALID_STATE", "Unable to decode SSO state payload.", 401);
    }

    if (
      !parsed ||
      parsed.v !== 1 ||
      typeof parsed.tenantId !== "string" ||
      !parsed.tenantId ||
      typeof parsed.providerKey !== "string" ||
      typeof parsed.nonce !== "string" ||
      typeof parsed.iat !== "number" ||
      typeof parsed.exp !== "number"
    ) {
      throw new ZeroTrustSsoError("INVALID_STATE", "SSO state payload is incomplete.", 401);
    }

    const nowMs = options?.nowMs ?? Date.now();
    if (nowMs > parsed.exp) {
      throw new ZeroTrustSsoError("EXPIRED_STATE", "SSO state token has expired.", 401);
    }

    if (options?.expectedTenantId && !timingSafeEqualString(parsed.tenantId, options.expectedTenantId)) {
      throw new ZeroTrustSsoError(
        "INVALID_STATE",
        "SSO state tenant does not match target workspace.",
        401
      );
    }

    if (options?.expectedProviderKey && parsed.providerKey !== options.expectedProviderKey) {
      throw new ZeroTrustSsoError(
        "INVALID_STATE",
        "SSO state provider does not match callback provider.",
        401
      );
    }

    return parsed;
  }

  // ── 2. Zero-Trust Security Policy Engine ──────────────────────────

  static async getSecurityPolicy(tenantId: string): Promise<ZeroTrustSecurityPolicy> {
    const cleanTenantId = requireTenantId(tenantId);
    const saved = await ZeroTrustSsoService.store.getSecurityPolicy(cleanTenantId);
    if (!saved) {
      return buildDefaultPolicy(cleanTenantId);
    }
    return {
      ...buildDefaultPolicy(cleanTenantId),
      ...saved,
      tenantId: cleanTenantId,
      allowedAuthMethods:
        Array.isArray(saved.allowedAuthMethods) && saved.allowedAuthMethods.length > 0
          ? [...saved.allowedAuthMethods]
          : [...ALLOWED_AUTH_METHODS],
      ipAllowlistCidr: Array.isArray(saved.ipAllowlistCidr) ? [...saved.ipAllowlistCidr] : [],
    };
  }

  static async saveSecurityPolicy(
    tenantId: string,
    input: SaveSecurityPolicyInput,
    actor?: ActorInput
  ): Promise<ZeroTrustSecurityPolicy> {
    const cleanTenantId = requireTenantId(tenantId);
    const actorCtx = normalizeActor(actor);
    const current = await ZeroTrustSsoService.getSecurityPolicy(cleanTenantId);

    let allowedAuthMethods = current.allowedAuthMethods;
    if (input?.allowedAuthMethods !== undefined) {
      if (!Array.isArray(input.allowedAuthMethods) || input.allowedAuthMethods.length === 0) {
        throw new ZeroTrustSsoError(
          "INVALID_INPUT",
          "allowedAuthMethods must be a non-empty array.",
          400
        );
      }
      const validSet = new Set<string>(ALLOWED_AUTH_METHODS);
      const deduped: AllowedAuthMethod[] = [];
      for (const method of input.allowedAuthMethods) {
        const clean = String(method || "")
          .trim()
          .toLowerCase();
        if (!validSet.has(clean)) {
          throw new ZeroTrustSsoError(
            "INVALID_INPUT",
            `Unsupported auth method '${String(method)}'. Allowed values: ${ALLOWED_AUTH_METHODS.join(", ")}.`,
            400
          );
        }
        if (!deduped.includes(clean as AllowedAuthMethod)) {
          deduped.push(clean as AllowedAuthMethod);
        }
      }
      allowedAuthMethods = deduped;
    }

    let sessionTimeoutMinutes = current.sessionTimeoutMinutes;
    if (input?.sessionTimeoutMinutes !== undefined) {
      const numeric = Number(input.sessionTimeoutMinutes);
      if (!Number.isFinite(numeric)) {
        throw new ZeroTrustSsoError(
          "INVALID_INPUT",
          "sessionTimeoutMinutes must be a finite number.",
          400
        );
      }
      sessionTimeoutMinutes = Math.min(1440, Math.max(15, Math.round(numeric)));
    }

    let ipAllowlistCidr = current.ipAllowlistCidr;
    if (input?.ipAllowlistCidr !== undefined) {
      if (!Array.isArray(input.ipAllowlistCidr)) {
        throw new ZeroTrustSsoError("INVALID_CIDR", "ipAllowlistCidr must be an array of IPv4/CIDR strings.", 400);
      }
      const normalizedCidrs: string[] = [];
      for (const entry of input.ipAllowlistCidr) {
        const parsed = parseIpv4CidrEntry(String(entry ?? ""));
        if (!parsed) {
          throw new ZeroTrustSsoError(
            "INVALID_CIDR",
            `Invalid IPv4 address or CIDR block '${String(entry)}'. Expected e.g. '203.0.113.0/24' or '198.51.100.42'.`,
            400
          );
        }
        if (!normalizedCidrs.includes(parsed.normalized)) {
          normalizedCidrs.push(parsed.normalized);
        }
      }
      ipAllowlistCidr = normalizedCidrs;
    }

    const updated: ZeroTrustSecurityPolicy = {
      tenantId: cleanTenantId,
      enforce2faForAdmins:
        typeof input?.enforce2faForAdmins === "boolean"
          ? input.enforce2faForAdmins
          : current.enforce2faForAdmins,
      enforce2faForAllUsers:
        typeof input?.enforce2faForAllUsers === "boolean"
          ? input.enforce2faForAllUsers
          : current.enforce2faForAllUsers,
      allowedAuthMethods,
      sessionTimeoutMinutes,
      ipAllowlistCidr,
      requireTurnstileOnPublicForms:
        typeof input?.requireTurnstileOnPublicForms === "boolean"
          ? input.requireTurnstileOnPublicForms
          : current.requireTurnstileOnPublicForms,
      updatedAt: new Date().toISOString(),
      updatedBy: actorCtx.actorId,
    };

    await ZeroTrustSsoService.store.saveSecurityPolicy(updated);

    await ZeroTrustSsoService.appendAuditEvent(cleanTenantId, {
      action: "SECURITY_POLICY_UPDATED",
      actorId: actorCtx.actorId,
      actorEmail: actorCtx.actorEmail,
      resourceType: "SecurityPolicy",
      resourceId: cleanTenantId,
      ipAddress: actorCtx.ipAddress,
      metadata: {
        enforce2faForAdmins: updated.enforce2faForAdmins,
        enforce2faForAllUsers: updated.enforce2faForAllUsers,
        allowedAuthMethods: updated.allowedAuthMethods,
        sessionTimeoutMinutes: updated.sessionTimeoutMinutes,
        ipAllowlistCidrCount: updated.ipAllowlistCidr.length,
        requireTurnstileOnPublicForms: updated.requireTurnstileOnPublicForms,
      },
    });

    return updated;
  }

  /**
   * Accurate IPv4 CIDR bitmask matcher.
   * Returns `true` when `cidrs` is empty, `false` when `clientIp` is malformed or outside all CIDRs.
   */
  static isIpAllowed(clientIp: string, cidrs: readonly string[]): boolean {
    if (!Array.isArray(cidrs) || cidrs.length === 0) {
      return true;
    }

    const clientInt = parseStrictIpv4ToUint32(clientIp);
    if (clientInt === null) {
      return false;
    }

    for (const rawCidr of cidrs) {
      const parsed = parseIpv4CidrEntry(rawCidr);
      if (!parsed) continue;

      if (parsed.prefix === 0) {
        return true;
      }

      const mask = (0xffffffff << (32 - parsed.prefix)) >>> 0;
      if (((clientInt & mask) >>> 0) === ((parsed.network & mask) >>> 0)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Deterministically evaluates IPv4 CIDR allowlist, allowed authentication methods,
   * and 2FA enforcement policies for a tenant access attempt.
   */
  static async evaluateAccessPolicy(
    tenantId: string,
    context: EvaluateAccessPolicyInput
  ): Promise<EvaluateAccessPolicyResult> {
    const cleanTenantId = requireTenantId(tenantId);
    const policy = await ZeroTrustSsoService.getSecurityPolicy(cleanTenantId);

    const reasons: string[] = [];
    const normalizedMethod = String(context?.authMethod || "")
      .trim()
      .toLowerCase();
    const roles = Array.isArray(context?.roles) ? context.roles : [];
    const hasTotpEnabled = Boolean(context?.hasTotpEnabled);

    const ipDenied =
      policy.ipAllowlistCidr.length > 0 &&
      !ZeroTrustSsoService.isIpAllowed(context?.clientIp || "", policy.ipAllowlistCidr);
    if (ipDenied) {
      reasons.push(
        `Client IP '${context?.clientIp || "unknown"}' is not within tenant IP allowlist.`
      );
    }

    const methodDenied = !policy.allowedAuthMethods.includes(
      normalizedMethod as AllowedAuthMethod
    );
    if (methodDenied) {
      reasons.push(
        `Authentication method '${normalizedMethod || "unknown"}' is not permitted by tenant policy.`
      );
    }

    const isAdmin = isAdminRoleList(roles);
    const requires2fa =
      normalizedMethod !== "api_key" &&
      (policy.enforce2faForAllUsers || (policy.enforce2faForAdmins && isAdmin));

    const needs2faChallenge = requires2fa && !hasTotpEnabled;
    if (needs2faChallenge) {
      reasons.push(
        policy.enforce2faForAllUsers
          ? "Tenant policy enforces 2FA (TOTP) for all users."
          : "Tenant policy enforces 2FA (TOTP) for administrative roles."
      );
    }

    if (ipDenied) {
      return { decision: "DENY_IP_RESTRICTED", reasons };
    }
    if (methodDenied) {
      return { decision: "DENY_AUTH_METHOD", reasons };
    }
    if (needs2faChallenge) {
      return { decision: "CHALLENGE_2FA", reasons };
    }

    return {
      decision: "ALLOW",
      reasons: ["Access complies with all tenant Zero-Trust security policies."],
    };
  }

  // ── 3. Tamper-Evident Hash-Chained Security Audit Stream ──────────

  static async appendAuditEvent(
    tenantId: string,
    input: AppendAuditEventInput
  ): Promise<SecurityAuditEvent> {
    const cleanTenantId = requireTenantId(tenantId);
    const action = typeof input?.action === "string" ? input.action.trim() : "";
    const actorId = typeof input?.actorId === "string" ? input.actorId.trim() : "";
    const resourceType =
      typeof input?.resourceType === "string" ? input.resourceType.trim() : "";

    if (!action || !actorId || !resourceType) {
      throw new ZeroTrustSsoError(
        "INVALID_INPUT",
        "Audit events require non-empty action, actorId, and resourceType.",
        400
      );
    }

    return ZeroTrustSsoService.withAuditLock(cleanTenantId, async () => {
      const events = await ZeroTrustSsoService.store.getAuditEvents(cleanTenantId);
      const last = events.length > 0 ? events[events.length - 1] : null;
      const seq = last ? last.seq + 1 : 1;
      const prevHash = last ? last.eventHash : AUDIT_CHAIN_GENESIS_HASH;
      const timestamp = new Date().toISOString();
      const metadata =
        input.metadata && typeof input.metadata === "object" && !Array.isArray(input.metadata)
          ? { ...input.metadata }
          : {};

      const eventHash = computeAuditEventHash({
        prevHash,
        seq,
        tenantId: cleanTenantId,
        action,
        timestamp,
        metadata,
      });

      const record: SecurityAuditEvent = {
        id: crypto.randomUUID(),
        seq,
        tenantId: cleanTenantId,
        action,
        actorId,
        actorEmail: input.actorEmail ? input.actorEmail.trim() : null,
        resourceType,
        resourceId: input.resourceId ? String(input.resourceId).trim() : null,
        ipAddress: input.ipAddress ? String(input.ipAddress).trim() : null,
        metadata,
        timestamp,
        prevHash,
        eventHash,
      };

      const nextEvents = [...events, record];
      await ZeroTrustSsoService.store.saveAuditEvents(cleanTenantId, nextEvents, actorId);
      return structuredClone(record);
    });
  }

  static async listAuditEvents(tenantId: string, limit = 50): Promise<SecurityAuditEvent[]> {
    const cleanTenantId = requireTenantId(tenantId);
    const clampedLimit = Math.min(500, Math.max(1, Math.round(Number(limit) || 50)));
    const events = await ZeroTrustSsoService.store.getAuditEvents(cleanTenantId);
    return events.slice(-clampedLimit);
  }

  /**
   * Walks the entire tenant audit stream recomputing every SHA-256 event hash and verifying
   * strict sequence continuity (`1..N`) and `prevHash -> previous.eventHash` chaining.
   */
  static async verifyAuditChain(tenantId: string): Promise<AuditChainVerificationResult> {
    const cleanTenantId = requireTenantId(tenantId);
    const events = await ZeroTrustSsoService.store.getAuditEvents(cleanTenantId);

    if (events.length === 0) {
      return {
        valid: true,
        totalEvents: 0,
        brokenAtSeq: null,
        brokenReason: null,
        headHash: AUDIT_CHAIN_GENESIS_HASH,
      };
    }

    let expectedPrevHash = AUDIT_CHAIN_GENESIS_HASH;

    for (let i = 0; i < events.length; i += 1) {
      const entry = events[i];
      const expectedSeq = i + 1;

      if (!entry || entry.tenantId !== cleanTenantId) {
        return {
          valid: false,
          totalEvents: events.length,
          brokenAtSeq: entry?.seq ?? expectedSeq,
          brokenReason: `TENANT_MISMATCH: Audit entry at index ${i} does not match tenant '${cleanTenantId}'.`,
          headHash: events[events.length - 1]?.eventHash || AUDIT_CHAIN_GENESIS_HASH,
        };
      }

      if (entry.seq !== expectedSeq) {
        return {
          valid: false,
          totalEvents: events.length,
          brokenAtSeq: expectedSeq,
          brokenReason: `SEQUENCE_GAP: Expected sequence ${expectedSeq}, found ${entry.seq} (record deleted or reordered).`,
          headHash: events[events.length - 1]?.eventHash || AUDIT_CHAIN_GENESIS_HASH,
        };
      }

      if (!timingSafeEqualString(entry.prevHash, expectedPrevHash)) {
        return {
          valid: false,
          totalEvents: events.length,
          brokenAtSeq: entry.seq,
          brokenReason: `PREV_HASH_MISMATCH: Entry seq ${entry.seq} prevHash does not match previous eventHash.`,
          headHash: events[events.length - 1]?.eventHash || AUDIT_CHAIN_GENESIS_HASH,
        };
      }

      const recomputedHash = computeAuditEventHash({
        prevHash: entry.prevHash,
        seq: entry.seq,
        tenantId: entry.tenantId,
        action: entry.action,
        timestamp: entry.timestamp,
        metadata: entry.metadata,
      });

      if (!timingSafeEqualString(entry.eventHash, recomputedHash)) {
        return {
          valid: false,
          totalEvents: events.length,
          brokenAtSeq: entry.seq,
          brokenReason: `EVENT_HASH_MISMATCH: Entry seq ${entry.seq} payload was tampered after hashing.`,
          headHash: events[events.length - 1]?.eventHash || AUDIT_CHAIN_GENESIS_HASH,
        };
      }

      expectedPrevHash = entry.eventHash;
    }

    return {
      valid: true,
      totalEvents: events.length,
      brokenAtSeq: null,
      brokenReason: null,
      headHash: expectedPrevHash,
    };
  }

  // ── 4. Scoped API Key Sliding-Window Rate Limiter ─────────────────

  /**
   * Evaluates a 60-second sliding-window rate limit for a scoped API key.
   * Throws HTTP 429 (`ZeroTrustSsoError("RATE_LIMIT_EXCEEDED")`) when quota is exhausted.
   */
  static checkApiKeyRateLimit(
    keyId: string,
    limitPerMinute: number,
    options?: { nowMs?: number; windowMs?: number; throwOnExceeded?: boolean }
  ): ApiKeyRateLimitResult {
    const cleanKeyId = typeof keyId === "string" ? keyId.trim() : "";
    if (!cleanKeyId) {
      throw new ZeroTrustSsoError("INVALID_INPUT", "keyId is required for rate limiting.", 400);
    }

    const limit = Math.round(Number(limitPerMinute));
    if (!Number.isFinite(limit) || limit < 1) {
      throw new ZeroTrustSsoError(
        "INVALID_INPUT",
        "limitPerMinute must be a positive integer.",
        400
      );
    }

    const nowMs = options?.nowMs ?? Date.now();
    const windowMs = options?.windowMs ?? 60_000;
    const existing = ZeroTrustSsoService.apiKeyRateWindows.get(cleanKeyId) || [];
    const active = existing.filter((ts) => nowMs - ts < windowMs);

    if (active.length >= limit) {
      const oldestTs = active[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestTs + windowMs - nowMs) / 1000));
      ZeroTrustSsoService.apiKeyRateWindows.set(cleanKeyId, active);

      if (options?.throwOnExceeded !== false) {
        throw new ZeroTrustSsoError(
          "RATE_LIMIT_EXCEEDED",
          `API key '${cleanKeyId}' exceeded its rate limit of ${limit} requests/minute. Retry in ${retryAfterSeconds}s.`,
          429,
          { retryAfterSeconds }
        );
      }

      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
        limit,
      };
    }

    active.push(nowMs);
    ZeroTrustSsoService.apiKeyRateWindows.set(cleanKeyId, active);

    return {
      allowed: true,
      remaining: Math.max(0, limit - active.length),
      retryAfterSeconds: 0,
      limit,
    };
  }
}

export { SsrfGuardError };
