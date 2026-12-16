import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "crypto";
import {
  CryptoConfigurationError,
  EMAIL_CRYPTO_SECRET_SALT,
  LEGACY_DEFAULT_SEED_JWT,
  getEmailCryptoKeys,
  getEmailCryptoKeysDetailed,
  getEmailCryptoConfigDiagnostics,
  validateStartupCryptoConfig,
} from "../lib/crypto-config";
import {
  encryptEmailSecret,
  decryptEmailSecret,
  decryptEmailSecretDetailed,
  tryDecryptEmailSecret,
} from "../services/email/user-email-crypto.service";

const { store, mockSettings, mockTenantConn } = vi.hoisted(() => {
  const accounts = new Map<string, any>();
  const folders = new Map<string, any>();
  const messages = new Map<string, any>();

  const settingsValues: Record<string, any> = {
    "oauth.microsoft_enabled": true,
    "oauth.microsoft_client_id": "ms-client-id-mock",
    "oauth.microsoft_client_secret": "ms-client-secret-mock-value",
    "oauth.microsoft_mail_tenant_id": "common",
    "oauth.zoho_enabled": true,
    "oauth.zoho_client_id": "zoho-client-id-mock",
    "oauth.zoho_client_secret": "zoho-client-secret-mock-value",
    "oauth.zoho_region": "com",
  };

  const makeAccountOps = () => ({
    findFirst: vi.fn(async ({ where }: any = {}) => {
      for (const acc of accounts.values()) {
        if (where?.id && acc.id !== where.id) continue;
        if (where?.userId && acc.userId !== where.userId) continue;
        if (where?.tenantId && acc.tenantId !== where.tenantId) continue;
        if (where?.email && acc.email !== where.email) continue;
        return { ...acc };
      }
      return null;
    }),
    findMany: vi.fn(async ({ where }: any = {}) => {
      const list: any[] = [];
      for (const acc of accounts.values()) {
        if (where?.id && acc.id !== where.id) continue;
        if (where?.userId && acc.userId !== where.userId) continue;
        if (where?.tenantId && acc.tenantId !== where.tenantId) continue;
        list.push({ ...acc });
      }
      return list;
    }),
    findUnique: vi.fn(async ({ where }: any = {}) => {
      const acc = accounts.get(where?.id);
      return acc ? { ...acc } : null;
    }),
    count: vi.fn(async ({ where }: any = {}) => {
      let c = 0;
      for (const acc of accounts.values()) {
        if (where?.userId && acc.userId !== where.userId) continue;
        if (where?.tenantId && acc.tenantId !== where.tenantId) continue;
        c += 1;
      }
      return c;
    }),
    create: vi.fn(async ({ data }: any) => {
      const id = data.id || `acc-${accounts.size + 1}`;
      const row = { id, createdAt: new Date(), updatedAt: new Date(), ...data };
      accounts.set(id, row);
      return { ...row };
    }),
    update: vi.fn(async ({ where, data }: any) => {
      const prev = accounts.get(where.id);
      if (!prev) throw new Error(`Account ${where.id} not found`);
      const next = { ...prev, ...data, updatedAt: new Date() };
      accounts.set(where.id, next);
      return { ...next };
    }),
  });

  const makeFolderOps = () => ({
    findFirst: vi.fn(async () => null),
    findMany: vi.fn(async () => []),
    upsert: vi.fn(async ({ create }: any) => ({ id: `fld-${folders.size + 1}`, ...create })),
    update: vi.fn(async () => null),
  });

  return {
    store: { accounts, folders, messages, settingsValues, makeAccountOps, makeFolderOps },
    mockSettings: {
      getGroup: vi.fn(async () => ({ values: settingsValues })),
    },
    mockTenantConn: {
      getInstance: vi.fn(() => ({
        getClientForTenant: vi.fn(async () => ({ client: null, strategy: "SHARED_SCHEMA", status: "ACTIVE" })),
      })),
    },
  };
});

vi.mock("../prisma", () => {
  const client: any = {
    userEmailAccount: store.makeAccountOps(),
    userEmailFolder: store.makeFolderOps(),
    userEmailMessage: { findMany: vi.fn(async () => []), upsert: vi.fn(async () => ({})) },
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => (where?.id ? { id: where.id } : null)),
    },
    $disconnect: vi.fn(async () => {}),
  };
  return { prisma: client, rawPrisma: client };
});

vi.mock("../context/tenant-context", () => ({
  runWithTenantContext: vi.fn(async (_ctx: any, fn: () => Promise<any>) => fn()),
}));

vi.mock("../services/settings/settings.service", () => ({
  SettingsService: mockSettings,
}));

vi.mock("../services/tenant-connection-manager.service", () => ({
  TenantConnectionManager: mockTenantConn,
}));

vi.mock("../services/email/mail-cache.service", () => ({
  normalizeCanonicalFolderKey: (f: string) => {
    const up = String(f || "INBOX").toUpperCase();
    if (up === "INBOX") return "INBOX";
    if (up.includes("SENT")) return "SENT";
    return up;
  },
  MailCacheService: {
    upsertFolderMessages: vi.fn(async () => ({ upserted: 0 })),
    persistMessageDetail: vi.fn(async () => {}),
    applyLocalMutation: vi.fn(async () => {}),
    queryMessages: vi.fn(async () => ({ total: 0, messages: [], hasMore: false })),
    getConversationThread: vi.fn(async () => []),
  },
}));

import { prisma, rawPrisma } from "../prisma";
import {
  MailOAuthService,
  encodeOAuthMailSecret,
  parseOAuthMailSecret,
  mapZohoApiDomainToRegion,
  resolveMailOAuthPayloadForAccount,
} from "../services/email/mail-oauth.service";
import { MicrosoftGraphMailAdapter } from "../services/email/microsoft-graph-mail.adapter";
import { auditAndReencryptMailCredentials } from "../scripts/reencrypt-mail-credentials";

function encryptWithRawSecret(secret: string, plaintext: string) {
  const key = crypto.scryptSync(secret, EMAIL_CRYPTO_SECRET_SALT, 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  let ciphertext = cipher.update(plaintext, "utf8", "hex");
  ciphertext += cipher.final("hex");
  return {
    ciphertext,
    iv: iv.toString("hex"),
    authTag: cipher.getAuthTag().toString("hex"),
  };
}

describe("Phase 6 & 7 — Mail Credential Encryption, Rotation & Zoho Discovery", () => {
  const savedEnv: Record<string, string | undefined> = {};
  const trackedVars = [
    "NODE_ENV",
    "EMAIL_CRYPTO_SECRET",
    "EMAIL_CRYPTO_SECRET_RING",
    "ENCRYPTION_KEY",
    "JWT_SECRET",
    "DATABASE_URL",
  ];
  const realFetch = global.fetch;

  beforeEach(() => {
    for (const k of trackedVars) savedEnv[k] = process.env[k];
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = "test-jwt-secret-key-with-at-least-32-chars-ok";
    process.env.EMAIL_CRYPTO_SECRET = "test-primary-email-crypto-secret-32chars!";
    delete process.env.EMAIL_CRYPTO_SECRET_RING;
    delete process.env.ENCRYPTION_KEY;
    delete process.env.DATABASE_URL;
    store.accounts.clear();
    store.folders.clear();
    store.messages.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = realFetch;
    for (const k of trackedVars) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  });

  it("1. encrypts and decrypts Outlook OAuth credentials reliably", () => {
    const payload = {
      v: 1 as const,
      provider: "microsoft" as const,
      authority: "common",
      verifiedEmail: "user@outlook.com",
      subjectId: "fda579af99e0674f",
      accessToken: "ms-access-token-sample",
      refreshToken: "ms-refresh-token-sample",
      expiresAt: Date.now() + 3600_000,
    };
    const enc = encryptEmailSecret(encodeOAuthMailSecret(payload));
    const dec = decryptEmailSecretDetailed(enc);
    expect(dec.usedLegacyKey).toBe(false);
    const parsed = parseOAuthMailSecret(dec.plaintext);
    expect(parsed).toMatchObject({
      provider: "microsoft",
      verifiedEmail: "user@outlook.com",
      refreshToken: "ms-refresh-token-sample",
    });
  });

  it("2. encrypts and decrypts Zoho OAuth credentials with region and zohoAccountId", () => {
    const payload = {
      v: 1 as const,
      provider: "zoho" as const,
      zohoRegion: "in" as const,
      zohoAccountId: "748392019384",
      verifiedEmail: "admin@tsvhomes.in",
      accessToken: "1000.zoho-access",
      refreshToken: "1000.zoho-refresh",
      expiresAt: Date.now() + 3600_000,
    };
    const enc = encryptEmailSecret(encodeOAuthMailSecret(payload));
    const dec = decryptEmailSecret(enc);
    const parsed = parseOAuthMailSecret(dec);
    expect(parsed).toMatchObject({
      provider: "zoho",
      zohoRegion: "in",
      zohoAccountId: "748392019384",
    });
  });

  it("3. generates unique random 12-byte IVs for consecutive OAuth credential encryptions", () => {
    const encoded = encodeOAuthMailSecret({
      v: 1,
      provider: "microsoft",
      accessToken: "same-token",
      expiresAt: Date.now() + 60_000,
    });
    const enc1 = encryptEmailSecret(encoded);
    const enc2 = encryptEmailSecret(encoded);
    expect(enc1.iv).not.toBe(enc2.iv);
    expect(enc1.ciphertext).not.toBe(enc2.ciphertext);
    expect(enc1.iv).toHaveLength(24);
    expect(enc1.authTag).toHaveLength(32);
  });

  it("4. decrypts historical ciphertexts via EMAIL_CRYPTO_SECRET_RING, JWT_SECRET, and LEGACY_DEFAULT_SEED_JWT", () => {
    const oldRotatedSecret = "old-production-email-crypto-secret-2025-32ch!";
    process.env.EMAIL_CRYPTO_SECRET_RING = oldRotatedSecret;

    const ringCipher = encryptWithRawSecret(
      oldRotatedSecret,
      encodeOAuthMailSecret({ v: 1, provider: "zoho", zohoRegion: "in", accessToken: "ring-tok", expiresAt: Date.now() + 99_000 })
    );
    const jwtCipher = encryptWithRawSecret(
      process.env.JWT_SECRET!,
      encodeOAuthMailSecret({ v: 1, provider: "microsoft", accessToken: "jwt-tok", expiresAt: Date.now() + 99_000 })
    );
    const seedCipher = encryptWithRawSecret(LEGACY_DEFAULT_SEED_JWT, "legacy-imap-password");

    const r1 = decryptEmailSecretDetailed(ringCipher);
    const r2 = decryptEmailSecretDetailed(jwtCipher);
    const r3 = decryptEmailSecretDetailed(seedCipher);

    expect(r1.usedLegacyKey).toBe(true);
    expect(parseOAuthMailSecret(r1.plaintext)?.accessToken).toBe("ring-tok");
    expect(r2.usedLegacyKey).toBe(true);
    expect(parseOAuthMailSecret(r2.plaintext)?.accessToken).toBe("jwt-tok");
    expect(r3.usedLegacyKey).toBe(true);
    expect(r3.plaintext).toBe("legacy-imap-password");
  });

  it("5. upgrades legacy-encrypted accounts to active key only after verified decryption & dry-run vs apply audit", async () => {
    const prevKey = "previous-rotated-secret-key-length-at-least-32!";
    process.env.EMAIL_CRYPTO_SECRET_RING = prevKey;

    const zohoPayload = encodeOAuthMailSecret({
      v: 1,
      provider: "zoho",
      zohoRegion: "in",
      zohoAccountId: "99887766",
      accessToken: "z-live-tok",
      refreshToken: "z-ref-tok",
      expiresAt: Date.now() + 3600_000,
    });
    const oldEnc = encryptWithRawSecret(prevKey, zohoPayload);
    const wrongKeyEnc = encryptWithRawSecret("completely-unknown-external-secret-32chars!", zohoPayload);

    await prisma.userEmailAccount.create({
      data: {
        id: "acc-legacy",
        tenantId: "tenant-1",
        userId: "user-1",
        email: "admin@tsvhomes.in",
        provider: "zoho",
        authMode: "ZOHO_OAUTH",
        status: "CONNECTED",
        incomingPassCipher: oldEnc.ciphertext,
        incomingPassIv: oldEnc.iv,
        incomingPassAuthTag: oldEnc.authTag,
        smtpPassCipher: oldEnc.ciphertext,
        smtpPassIv: oldEnc.iv,
        smtpPassAuthTag: oldEnc.authTag,
      },
    });

    await prisma.userEmailAccount.create({
      data: {
        id: "acc-mismatch",
        tenantId: "tenant-1",
        userId: "user-2",
        email: "broken@outlook.com",
        provider: "microsoft",
        authMode: "MICROSOFT_GRAPH",
        status: "CONNECTED",
        incomingPassCipher: wrongKeyEnc.ciphertext,
        incomingPassIv: wrongKeyEnc.iv,
        incomingPassAuthTag: wrongKeyEnc.authTag,
        smtpPassCipher: wrongKeyEnc.ciphertext,
        smtpPassIv: wrongKeyEnc.iv,
        smtpPassAuthTag: wrongKeyEnc.authTag,
      },
    });

    // Dry-run must NOT mutate any records
    const dryRun = await auditAndReencryptMailCredentials(rawPrisma as any, { apply: false });
    expect(dryRun.totalScanned).toBe(2);
    expect(dryRun.legacyUpgradeableCount).toBe(1);
    expect(dryRun.keyMismatchCount).toBe(1);
    expect(dryRun.reencryptedCount).toBe(0);
    expect((await prisma.userEmailAccount.findUnique({ where: { id: "acc-legacy" } })).incomingPassCipher).toBe(oldEnc.ciphertext);

    // Runtime resolveMailOAuthPayloadForAccount also safely upgrades legacy record on read
    const accLegacy = await prisma.userEmailAccount.findUnique({ where: { id: "acc-legacy" } });
    const resolved = await resolveMailOAuthPayloadForAccount(
      accLegacy,
      accLegacy.incomingPassCipher,
      accLegacy.incomingPassIv,
      accLegacy.incomingPassAuthTag
    );
    expect(resolved.oauth?.zohoAccountId).toBe("99887766");

    // Verify acc-legacy now decrypts with active key WITHOUT requiring the ring, while acc-mismatch was untouched
    delete process.env.EMAIL_CRYPTO_SECRET_RING;
    const upgraded = await prisma.userEmailAccount.findUnique({ where: { id: "acc-legacy" } });
    expect(upgraded.incomingPassCipher).not.toBe(oldEnc.ciphertext);
    const activeDec = decryptEmailSecretDetailed({
      ciphertext: upgraded.incomingPassCipher,
      iv: upgraded.incomingPassIv,
      authTag: upgraded.incomingPassAuthTag,
    });
    expect(activeDec.usedLegacyKey).toBe(false);

    const untouchedMismatch = await prisma.userEmailAccount.findUnique({ where: { id: "acc-mismatch" } });
    expect(untouchedMismatch.incomingPassCipher).toBe(wrongKeyEnc.ciphertext);
  });

  it("6. detects key mismatch vs invalid ciphertext and throws MAIL_REAUTH_REQUIRED cleanly", async () => {
    const foreignEnc = encryptWithRawSecret(
      "different-vercel-production-secret-32chars!",
      encodeOAuthMailSecret({ v: 1, provider: "zoho", accessToken: "t", expiresAt: Date.now() + 9999 })
    );

    const mismatchTry = tryDecryptEmailSecret(foreignEnc);
    expect(mismatchTry).toMatchObject({ ok: false, code: "MAIL_CRYPTO_KEY_MISMATCH" });

    const invalidTry = tryDecryptEmailSecret({ ciphertext: "not-hex!", iv: "1234", authTag: "5678" });
    expect(invalidTry).toMatchObject({ ok: false, code: "MAIL_CRYPTO_INVALID_PAYLOAD" });

    await expect(
      resolveMailOAuthPayloadForAccount(
        { id: "acc-bad" },
        foreignEnc.ciphertext,
        foreignEnc.iv,
        foreignEnc.authTag
      )
    ).rejects.toMatchObject({
      code: "MAIL_REAUTH_REQUIRED",
      accountStatus: "REAUTH_REQUIRED",
      requiresReauth: true,
      upstreamStatus: 401,
      message: "Stored email credentials could not be decrypted with the active server key. Please reconnect this mailbox account.",
    });
  });

  it("7. fails closed in production when EMAIL_CRYPTO_SECRET is missing or < 32 chars and warns on remote dev DB", () => {
    process.env.NODE_ENV = "production";
    delete process.env.EMAIL_CRYPTO_SECRET;
    delete process.env.ENCRYPTION_KEY;
    expect(() => getEmailCryptoKeys()).toThrow(CryptoConfigurationError);

    process.env.EMAIL_CRYPTO_SECRET = "too-short-secret";
    expect(() => getEmailCryptoKeys()).toThrow(CryptoConfigurationError);
    expect(getEmailCryptoConfigDiagnostics().validForProduction).toBe(false);

    process.env.NODE_ENV = "development";
    delete process.env.EMAIL_CRYPTO_SECRET;
    process.env.DATABASE_URL = "postgresql://postgres:pw@db.ofzbhbcnizyegroggkxl.supabase.co:5432/postgres";
    const audit = validateStartupCryptoConfig();
    expect(audit.warnings.some((w) => w.includes("EMAIL_CRYPTO_SECRET is unset"))).toBe(true);
  });

  it("8. persists re-encrypted refreshed tokens and sends unquoted odata.maxpagesize=50 to Graph delta", async () => {
    const expiredMsPayload = {
      v: 1 as const,
      provider: "microsoft" as const,
      authority: "common",
      verifiedEmail: "gowthamwilsan@outlook.com",
      subjectId: "fda579af99e0674f",
      accessToken: "expired-ms-access",
      refreshToken: "ms-refresh-v1",
      expiresAt: Date.now() - 60_000,
    };
    const oldEnc = encryptEmailSecret(encodeOAuthMailSecret(expiredMsPayload));
    const acc = await prisma.userEmailAccount.create({
      data: {
        id: "acc-ms-sync",
        tenantId: "tenant-1",
        userId: "user-1",
        email: "gowthamwilsan@outlook.com",
        provider: "microsoft",
        authMode: "MICROSOFT_GRAPH",
        externalSubjectId: "fda579af99e0674f",
        status: "CONNECTED",
        incomingPassCipher: oldEnc.ciphertext,
        incomingPassIv: oldEnc.iv,
        incomingPassAuthTag: oldEnc.authTag,
        smtpPassCipher: oldEnc.ciphertext,
        smtpPassIv: oldEnc.iv,
        smtpPassAuthTag: oldEnc.authTag,
      },
    });

    const seenHeaders: Array<Record<string, any> | undefined> = [];
    global.fetch = vi.fn(async (input: any, init?: any) => {
      const url = String(input);
      if (url.includes("/oauth2/v2.0/token")) {
        return new Response(
          JSON.stringify({
            access_token: "fresh-ms-access-v2",
            refresh_token: "ms-refresh-v2",
            expires_in: 3600,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/messages/delta")) {
        seenHeaders.push(init?.headers);
        return new Response(
          JSON.stringify({
            value: [],
            "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta?$deltatoken=d1",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    }) as any;

    const resolved = await resolveMailOAuthPayloadForAccount(
      acc,
      acc.incomingPassCipher,
      acc.incomingPassIv,
      acc.incomingPassAuthTag
    );
    expect(resolved.oauth?.accessToken).toBe("fresh-ms-access-v2");

    const updatedAcc = await prisma.userEmailAccount.findUnique({ where: { id: "acc-ms-sync" } });
    const reRead = parseOAuthMailSecret(
      decryptEmailSecret({
        ciphertext: updatedAcc.incomingPassCipher,
        iv: updatedAcc.incomingPassIv,
        authTag: updatedAcc.incomingPassAuthTag,
      })
    );
    expect(reRead?.refreshToken).toBe("ms-refresh-v2");

    const syncRes = await MicrosoftGraphMailAdapter.syncAndListMessages({
      acc: updatedAcc,
      payload: resolved.oauth!,
      getCredentials: async () => ({
        enabled: true,
        configured: true,
        ready: true,
        clientId: "ms-client-id-mock",
        clientSecret: "ms-client-secret-mock-value",
        microsoftTenantId: "common",
        microsoftMailTenantId: "common",
        zohoRegion: "in",
      }),
      folder: "INBOX",
      limit: 25,
      retryDelaysMs: [0],
    });
    expect(syncRes.success).toBe(true);
    expect(seenHeaders.length).toBeGreaterThan(0);
    expect(seenHeaders[0]?.Prefer).toBe("odata.maxpagesize=50");
  });

  it("9 & 10. handles multiple accounts independently and isolates credentials across tenants/users", async () => {
    const encA = encryptEmailSecret("tenant-a-secret-pass");
    const encB = encryptEmailSecret(encodeOAuthMailSecret({ v: 1, provider: "zoho", accessToken: "t-b", expiresAt: Date.now() + 9999 }));

    await prisma.userEmailAccount.create({
      data: {
        id: "acc-t1",
        tenantId: "tenant-A",
        userId: "user-A",
        email: "a@companya.com",
        incomingPassCipher: encA.ciphertext,
        incomingPassIv: encA.iv,
        incomingPassAuthTag: encA.authTag,
      },
    });
    await prisma.userEmailAccount.create({
      data: {
        id: "acc-t2",
        tenantId: "tenant-B",
        userId: "user-B",
        email: "b@companyb.com",
        incomingPassCipher: encB.ciphertext,
        incomingPassIv: encB.iv,
        incomingPassAuthTag: encB.authTag,
      },
    });

    const crossTenantQuery = await prisma.userEmailAccount.findFirst({
      where: { id: "acc-t2", tenantId: "tenant-A", userId: "user-A" },
    });
    expect(crossTenantQuery).toBeNull();

    const auditTenantA = await auditAndReencryptMailCredentials(rawPrisma as any, { tenantId: "tenant-A" });
    expect(auditTenantA.totalScanned).toBe(1);
    expect(auditTenantA.items[0].email).toBe("a@companya.com");
  });

  it("11. Phase 7 — discovers Zoho Mail accountId on India Data Center (.in) via api_domain & persists missing zohoAccountId", async () => {
    expect(mapZohoApiDomainToRegion("https://www.zohoapis.in")).toBe("in");
    expect(mapZohoApiDomainToRegion("https://mail.zoho.eu")).toBe("eu");

    // Seed an existing Zoho account missing zohoAccountId and defaulting to "com"
    const initialZoho = encodeOAuthMailSecret({
      v: 1,
      provider: "zoho",
      zohoRegion: "com",
      verifiedEmail: "admin@tsvhomes.in",
      accessToken: "1000.zoho-in-access",
      refreshToken: "1000.zoho-in-refresh",
      expiresAt: Date.now() + 3600_000,
    });
    const enc = encryptEmailSecret(initialZoho);
    const acc = await prisma.userEmailAccount.create({
      data: {
        id: "acc-zoho-in",
        tenantId: "tenant-tsv",
        userId: "user-tsv-1",
        email: "admin@tsvhomes.in",
        provider: "zoho",
        authMode: "ZOHO_OAUTH",
        status: "CONNECTED",
        incomingPassCipher: enc.ciphertext,
        incomingPassIv: enc.iv,
        incomingPassAuthTag: enc.authTag,
        smtpPassCipher: enc.ciphertext,
        smtpPassIv: enc.iv,
        smtpPassAuthTag: enc.authTag,
      },
    });

    const queriedUrls: string[] = [];
    global.fetch = vi.fn(async (input: any) => {
      const url = String(input);
      queriedUrls.push(url);
      if (url.startsWith("https://mail.zoho.com/api/accounts")) {
        // US DC rejects token issued by India DC
        return new Response(JSON.stringify({ status: { code: 401, description: "Invalid token" } }), { status: 401 });
      }
      if (url.startsWith("https://mail.zoho.in/api/accounts/89100234567/folders")) {
        return new Response(
          JSON.stringify({ data: [{ folderId: "fld-inbox", folderType: "Inbox", folderName: "Inbox" }] }),
          { status: 200 }
        );
      }
      if (url.startsWith("https://mail.zoho.in/api/accounts/89100234567/messages/view")) {
        return new Response(JSON.stringify({ status: { code: 200 }, data: [] }), { status: 200 });
      }
      if (url === "https://mail.zoho.in/api/accounts") {
        return new Response(
          JSON.stringify({
            status: { code: 200 },
            data: [
              {
                accountId: "89100234567",
                zuid: "700123456",
                primaryEmailAddress: "admin@tsvhomes.in",
                displayName: "TSV Homes Admin",
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    }) as any;

    const oauthPayload = parseOAuthMailSecret(initialZoho)!;
    const syncRes = await MailOAuthService.fetchMessagesOAuth(acc, oauthPayload, { folder: "INBOX" });
    expect(syncRes.success).toBe(true);
    expect(queriedUrls.some((u) => u.startsWith("https://mail.zoho.in/api/accounts"))).toBe(true);

    // Verify zohoAccountId + "in" DC were persisted into encrypted credentials
    const persisted = await prisma.userEmailAccount.findUnique({ where: { id: "acc-zoho-in" } });
    expect(persisted.incomingHost).toBe("imap.zoho.in");
    expect(persisted.smtpHost).toBe("smtp.zoho.in");
    expect(persisted.externalSubjectId).toBe("700123456");

    const updatedOAuth = parseOAuthMailSecret(
      decryptEmailSecret({
        ciphertext: persisted.incomingPassCipher,
        iv: persisted.incomingPassIv,
        authTag: persisted.incomingPassAuthTag,
      })
    );
    expect(updatedOAuth?.zohoRegion).toBe("in");
    expect(updatedOAuth?.zohoAccountId).toBe("89100234567");
    expect(getEmailCryptoKeysDetailed().activeFingerprint).toHaveLength(8);
  });
});
