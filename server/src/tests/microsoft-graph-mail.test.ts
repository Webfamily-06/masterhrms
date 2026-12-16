import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "../lib/crypto-config";
import { encryptEmailSecret, decryptEmailSecret } from "../services/email/user-email-crypto.service";

// Helper to create unsigned mock Graph JWTs with realistic claims (never real secrets)
function makeMockJwt(claims: Record<string, any>): string {
  const hdr = Buffer.from(JSON.stringify({ typ: "JWT", alg: "RS256" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${hdr}.${body}.mock-signature`;
}

const { stateStore, mockSettings, mockTenantConn } = vi.hoisted(() => {
  const accounts = new Map<string, any>();
  const folders = new Map<string, any>();
  const messages = new Map<string, any>();

  const store = { accounts, folders, messages };

  const settingsValues: Record<string, any> = {
    "oauth.microsoft_enabled": true,
    "oauth.microsoft_client_id": "be825e8e-mock-client-id",
    "oauth.microsoft_client_secret": "mock-client-secret-value-do-not-log",
    // Intentionally set SSO tenant GUID to reproduce the exact production misconfiguration bug:
    // Mail OAuth must STILL default to "common" unless oauth.microsoft_mail_tenant_id is set!
    "oauth.microsoft_tenant_id": "8e019dd2-b168-4848-9806-acdffea2254f",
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
    updateMany: vi.fn(async ({ where, data }: any) => {
      let count = 0;
      for (const [id, acc] of accounts.entries()) {
        if (where?.id && acc.id !== where.id) continue;
        if (where?.userId && acc.userId !== where.userId) continue;
        if (where?.tenantId && acc.tenantId !== where.tenantId) continue;
        accounts.set(id, { ...acc, ...data });
        count += 1;
      }
      return { count };
    }),
  });

  const makeFolderOps = () => ({
    findFirst: vi.fn(async ({ where }: any = {}) => {
      for (const f of folders.values()) {
        if (where?.accountId && f.accountId !== where.accountId) continue;
        if (where?.tenantId && f.tenantId !== where.tenantId) continue;
        if (where?.userId && f.userId !== where.userId) continue;
        if (Array.isArray(where?.OR)) {
          const matchesOr = where.OR.some(
            (cond: any) =>
              (cond.remoteFolderId && f.remoteFolderId === cond.remoteFolderId) ||
              (cond.folderKey && f.folderKey === cond.folderKey)
          );
          if (!matchesOr) continue;
        }
        return { ...f };
      }
      return null;
    }),
    findMany: vi.fn(async ({ where }: any = {}) => {
      const out: any[] = [];
      for (const f of folders.values()) {
        if (where?.accountId && f.accountId !== where.accountId) continue;
        if (where?.tenantId && f.tenantId !== where.tenantId) continue;
        if (where?.userId && f.userId !== where.userId) continue;
        out.push({ ...f });
      }
      return out;
    }),
    upsert: vi.fn(async ({ where, update, create }: any) => {
      const key = `${where.accountId_remoteFolderId.accountId}::${where.accountId_remoteFolderId.remoteFolderId}`;
      const existing = folders.get(key);
      const next = existing
        ? { ...existing, ...update, updatedAt: new Date() }
        : { id: `fld-${folders.size + 1}`, deltaLink: null, ...create, updatedAt: new Date() };
      folders.set(key, next);
      return { ...next };
    }),
    update: vi.fn(async ({ where, data }: any) => {
      for (const [k, f] of folders.entries()) {
        if (f.id === where.id) {
          const next = { ...f, ...data, updatedAt: new Date() };
          folders.set(k, next);
          return { ...next };
        }
      }
      return null;
    }),
    deleteMany: vi.fn(async ({ where }: any) => {
      let count = 0;
      for (const [k, f] of folders.entries()) {
        if (where?.accountId && f.accountId !== where.accountId) continue;
        folders.delete(k);
        count += 1;
      }
      return { count };
    }),
  });

  const makeMessageOps = () => ({
    upsert: vi.fn(async ({ where, update, create }: any) => {
      const k = `${where.accountId_externalMessageId.accountId}::${where.accountId_externalMessageId.externalMessageId}`;
      const existing = messages.get(k);
      const next = existing
        ? { ...existing, ...update, updatedAt: new Date() }
        : { id: `msg-${messages.size + 1}`, ...create, createdAt: new Date(), updatedAt: new Date() };
      messages.set(k, next);
      return { ...next };
    }),
    updateMany: vi.fn(async ({ where, data }: any) => {
      let count = 0;
      for (const [k, m] of messages.entries()) {
        if (where?.accountId && m.accountId !== where.accountId) continue;
        if (where?.externalMessageId && m.externalMessageId !== where.externalMessageId) continue;
        messages.set(k, { ...m, ...data });
        count += 1;
      }
      return { count };
    }),
    count: vi.fn(async ({ where }: any = {}) => {
      let c = 0;
      for (const m of messages.values()) {
        if (where?.tenantId && m.tenantId !== where.tenantId) continue;
        if (where?.userId && m.userId !== where.userId) continue;
        if (where?.accountId && m.accountId !== where.accountId) continue;
        if (where?.folderKey && m.folderKey !== where.folderKey) continue;
        if (where?.isDeleted !== undefined && m.isDeleted !== where.isDeleted) continue;
        c += 1;
      }
      return c;
    }),
    findMany: vi.fn(async ({ where, skip = 0, take = 50 }: any = {}) => {
      const list: any[] = [];
      for (const m of messages.values()) {
        if (where?.tenantId && m.tenantId !== where.tenantId) continue;
        if (where?.userId && m.userId !== where.userId) continue;
        if (where?.accountId && m.accountId !== where.accountId) continue;
        if (where?.folderKey && m.folderKey !== where.folderKey) continue;
        if (where?.isDeleted !== undefined && m.isDeleted !== where.isDeleted) continue;
        list.push({ ...m });
      }
      list.sort((a, b) => new Date(b.receivedAt || 0).getTime() - new Date(a.receivedAt || 0).getTime());
      return list.slice(skip, skip + take);
    }),
    deleteMany: vi.fn(async ({ where }: any) => {
      let count = 0;
      for (const [k, m] of messages.entries()) {
        if (where?.accountId && m.accountId !== where.accountId) continue;
        messages.delete(k);
        count += 1;
      }
      return { count };
    }),
  });

  const sharedClient = {
    userEmailAccount: makeAccountOps(),
    userEmailFolder: makeFolderOps(),
    userEmailMessage: makeMessageOps(),
  };

  return {
    stateStore: { accounts, folders, messages, settingsValues, sharedClient },
    mockSettings: {
      getGroup: vi.fn(async (_scope: string, _id: any, _group: string, opts?: any) => {
        if (opts?.decryptSecrets === false) {
          return {
            values: {
              ...settingsValues,
              "oauth.microsoft_client_secret": { set: true, decryptFailed: false },
            },
          };
        }
        return { values: { ...settingsValues } };
      }),
    },
    mockTenantConn: {
      getClientForTenant: vi.fn(async () => ({
        client: sharedClient,
        strategy: "SHARED_SCHEMA",
        status: "ACTIVE",
      })),
      getSharedClient: () => sharedClient,
    },
  };
});

vi.mock("../services/settings/settings.service", () => ({
  SettingsService: mockSettings,
}));

vi.mock("../services/tenant-connection-manager.service", () => ({
  TenantConnectionManager: {
    getInstance: () => mockTenantConn,
  },
}));

import { rawPrisma } from "../prisma";
import {
  MailOAuthService,
  encodeOAuthMailSecret,
  parseOAuthMailSecret,
  getPlatformOAuthCredentials,
} from "../services/email/mail-oauth.service";
import { MicrosoftGraphMailAdapter } from "../services/email/microsoft-graph-mail.adapter";
import { UserMailClientService } from "../services/email/user-mail-client.service";

describe("Microsoft 365 Graph OAuth Forensic Lifecycle & Sync E2E", () => {
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    stateStore.accounts.clear();
    stateStore.folders.clear();
    stateStore.messages.clear();
    delete stateStore.settingsValues["oauth.microsoft_mail_tenant_id"];

    vi.spyOn(rawPrisma.tenant, "findUnique").mockResolvedValue({ id: "tenant-1" } as any);
    (rawPrisma as any).userEmailAccount = stateStore.sharedClient.userEmailAccount;
    (rawPrisma as any).userEmailFolder = stateStore.sharedClient.userEmailFolder;
    (rawPrisma as any).userEmailMessage = stateStore.sharedClient.userEmailMessage;
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
    vi.restoreAllMocks();
  });

  it("1. New Microsoft connection defaults to /common, verifies /me + /mailFolders/inbox, and uses GRAPH metadata instead of outlook.office365.com:993", async () => {
    const authRes = await MailOAuthService.createAuthorizeUrl({
      provider: "microsoft",
      userId: "user-1",
      tenantId: "tenant-1",
      returnOrigin: "http://localhost:3000",
      oauthFlow: "tab",
    });

    // Must use /common (even though oauth.microsoft_tenant_id is an Entra directory GUID!)
    expect(authRes.url).toContain("https://login.microsoftonline.com/common/oauth2/v2.0/authorize");
    const parsedState = new URL(authRes.url).searchParams.get("state")!;
    const validJwt = makeMockJwt({
      aud: "00000003-0000-0000-c000-000000000000",
      tid: "9188040d-6c67-4c5b-b112-36a304b66dad",
      oid: "user-oid-1",
      email: "alex@outlook.com",
      scp: "offline_access User.Read Mail.Read Mail.ReadWrite Mail.Send",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/common/oauth2/v2.0/token")) {
        return new Response(
          JSON.stringify({
            access_token: validJwt,
            refresh_token: "rt-initial-1",
            expires_in: 3600,
            scope: "offline_access User.Read Mail.Read Mail.ReadWrite Mail.Send",
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1.0/me?")) {
        return new Response(
          JSON.stringify({
            id: "user-oid-1",
            displayName: "Alex Rivera",
            mail: "alex@outlook.com",
            userPrincipalName: "alex@outlook.com",
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/v1.0/me/mailFolders/inbox")) {
        return new Response(JSON.stringify({ id: "inbox-id", displayName: "Inbox" }), { status: 200 });
      }
      if (url.includes("/v1.0/me/mailFolders?$top=50")) {
        return new Response(
          JSON.stringify({
            value: [{ id: "fld-inbox", wellKnownName: "inbox", displayName: "Inbox", totalItemCount: 1, unreadItemCount: 1 }],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/messages/delta")) {
        return new Response(
          JSON.stringify({
            value: [
              {
                id: "graph-msg-1",
                subject: "Welcome to Microsoft 365",
                from: { emailAddress: { name: "HR Team", address: "hr@company.com" } },
                toRecipients: [{ emailAddress: { address: "alex@outlook.com" } }],
                receivedDateTime: "2026-12-15T10:00:00Z",
                isRead: false,
                bodyPreview: "Your account is active.",
              },
            ],
            "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/mailFolders/fld-inbox/messages/delta?$deltatoken=d1",
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as any;

    const redirect = await MailOAuthService.handleOAuthCallback("microsoft", {
      code: "auth-code",
      state: parsedState,
    });

    expect(redirect).toContain("mailConnected=microsoft");
    expect(redirect).toContain("email=alex%40outlook.com");
    const saved = Array.from(stateStore.accounts.values())[0];
    expect(saved.status).toBe("CONNECTED");
    expect(saved.authMode).toBe("MICROSOFT_GRAPH");
    expect(saved.incomingProtocol).toBe("GRAPH");
    expect(saved.incomingHost).toBe("graph.microsoft.com");
    expect(saved.incomingPort).toBe(443);
    expect(saved.incomingHost).not.toBe("outlook.office365.com");
    expect(stateStore.messages.size).toBe(1);
  });

  it("2. Existing connected account verifies identity + mailbox access cleanly and never invokes IMAP sockets", async () => {
    const imapSpy = vi.spyOn(UserMailClientService, "testIncoming");
    const token = makeMockJwt({
      aud: "00000003-0000-0000-c000-000000000000",
      oid: "oid-existing",
      email: "alex@outlook.com",
      scp: "User.Read Mail.Read Mail.Send",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const secretPayload = {
      v: 1 as const,
      provider: "microsoft" as const,
      authority: "common",
      scope: "User.Read Mail.Read Mail.Send",
      subjectId: "oid-existing",
      verifiedEmail: "alex@outlook.com",
      accessToken: token,
      refreshToken: "rt-existing",
      expiresAt: Date.now() + 3600_000,
    };

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/v1.0/me?")) {
        return new Response(
          JSON.stringify({ id: "oid-existing", displayName: "Alex", mail: "alex@outlook.com", userPrincipalName: "alex@outlook.com" }),
          { status: 200 }
        );
      }
      if (url.endsWith("/v1.0/me/mailFolders/inbox")) {
        return new Response(JSON.stringify({ id: "inbox-id", displayName: "Inbox" }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }) as any;

    const verify = await MailOAuthService.testIncomingOAuth(
      { id: "acc-existing", email: "alex@outlook.com", externalSubjectId: "oid-existing", verifiedMailboxEmail: "alex@outlook.com" },
      secretPayload
    );

    expect(verify.success).toBe(true);
    expect(verify.status).toBe("CONNECTED");
    expect(imapSpy).not.toHaveBeenCalled();
  });

  it("3 & 4. Handles expired access token + HTTP 401 retry + single-flight concurrent refresh with token rotation & persistence", async () => {
    const expiredJwt = makeMockJwt({
      aud: "00000003-0000-0000-c000-000000000000",
      oid: "oid-1",
      email: "alex@outlook.com",
      scp: "offline_access User.Read Mail.Read",
      exp: Math.floor(Date.now() / 1000) - 300,
    });
    const freshJwt = makeMockJwt({
      aud: "00000003-0000-0000-c000-000000000000",
      oid: "oid-1",
      email: "alex@outlook.com",
      scp: "offline_access User.Read Mail.Read",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    const initialPayload = {
      v: 1 as const,
      provider: "microsoft" as const,
      authority: "common",
      scope: "offline_access User.Read Mail.Read",
      subjectId: "oid-1",
      verifiedEmail: "alex@outlook.com",
      accessToken: expiredJwt,
      refreshToken: "rt-old-1",
      expiresAt: Date.now() - 300_000,
    };
    const enc = encryptEmailSecret(encodeOAuthMailSecret(initialPayload));
    stateStore.accounts.set("acc-concurrent", {
      id: "acc-concurrent",
      userId: "user-1",
      tenantId: "tenant-1",
      email: "alex@outlook.com",
      authority: "common",
      authMode: "MICROSOFT_GRAPH",
      incomingPassCipher: enc.ciphertext,
      incomingPassIv: enc.iv,
      incomingPassAuthTag: enc.authTag,
      smtpPassCipher: enc.ciphertext,
      smtpPassIv: enc.iv,
      smtpPassAuthTag: enc.authTag,
      status: "CONNECTED",
    });

    let tokenCalls = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/oauth2/v2.0/token")) {
        tokenCalls += 1;
        await new Promise((r) => setTimeout(r, 15));
        return new Response(
          JSON.stringify({
            access_token: freshJwt,
            refresh_token: "rt-rotated-2",
            expires_in: 3600,
            scope: "offline_access User.Read Mail.Read Mail.Send",
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as any;

    const accRow = stateStore.accounts.get("acc-concurrent");
    // Fire 5 parallel refreshes for the same account
    const results = await Promise.all([
      MicrosoftGraphMailAdapter.ensureValidToken(accRow, initialPayload, () => getPlatformOAuthCredentials("microsoft")),
      MicrosoftGraphMailAdapter.ensureValidToken(accRow, initialPayload, () => getPlatformOAuthCredentials("microsoft")),
      MicrosoftGraphMailAdapter.ensureValidToken(accRow, initialPayload, () => getPlatformOAuthCredentials("microsoft")),
      MicrosoftGraphMailAdapter.ensureValidToken(accRow, initialPayload, () => getPlatformOAuthCredentials("microsoft")),
      MicrosoftGraphMailAdapter.ensureValidToken(accRow, initialPayload, () => getPlatformOAuthCredentials("microsoft")),
    ]);

    expect(tokenCalls).toBe(1);
    for (const r of results) {
      expect(r.ok).toBe(true);
      expect(r.payload?.accessToken).toBe(freshJwt);
      expect(r.payload?.refreshToken).toBe("rt-rotated-2");
    }

    // Verify rotated refresh token was encrypted & persisted atomically
    const updatedRow = stateStore.accounts.get("acc-concurrent");
    const decrypted = parseOAuthMailSecret(
      decryptEmailSecret({
        ciphertext: updatedRow.incomingPassCipher,
        iv: updatedRow.incomingPassIv,
        authTag: updatedRow.incomingPassAuthTag,
      })
    );
    expect(decrypted?.refreshToken).toBe("rt-rotated-2");
    expect(decrypted?.accessToken).toBe(freshJwt);
  });

  it("3b. Reactive HTTP 401 on Graph API forces one refresh retry and recovers seamlessly", async () => {
    const staleServerJwt = makeMockJwt({
      aud: "00000003-0000-0000-c000-000000000000",
      oid: "oid-1",
      email: "alex@outlook.com",
      scp: "User.Read Mail.Read",
      exp: Math.floor(Date.now() / 1000) + 1800, // local clock thinks valid
    });
    const refreshedJwt = makeMockJwt({
      aud: "00000003-0000-0000-c000-000000000000",
      oid: "oid-1",
      email: "alex@outlook.com",
      scp: "User.Read Mail.Read",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const payload = {
      v: 1 as const,
      provider: "microsoft" as const,
      authority: "common",
      accessToken: staleServerJwt,
      refreshToken: "rt-1",
      expiresAt: Date.now() + 1800_000,
    };
    const enc = encryptEmailSecret(encodeOAuthMailSecret(payload));
    stateStore.accounts.set("acc-reactive", {
      id: "acc-reactive",
      userId: "user-1",
      tenantId: "tenant-1",
      email: "alex@outlook.com",
      status: "CONNECTED",
      incomingPassCipher: enc.ciphertext,
      incomingPassIv: enc.iv,
      incomingPassAuthTag: enc.authTag,
      smtpPassCipher: enc.ciphertext,
      smtpPassIv: enc.iv,
      smtpPassAuthTag: enc.authTag,
    });

    let graphAttempt = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/oauth2/v2.0/token")) {
        return new Response(
          JSON.stringify({ access_token: refreshedJwt, refresh_token: "rt-2", expires_in: 3600 }),
          { status: 200 }
        );
      }
      if (url.includes("/me/mailFolders/inbox")) {
        graphAttempt += 1;
        if (graphAttempt === 1) {
          return new Response(
            JSON.stringify({
              error: {
                code: "InvalidAuthenticationToken",
                message: "Lifetime validation failed, the token is expired.",
              },
            }),
            { status: 401, headers: { "request-id": "req-first-401" } }
          );
        }
        return new Response(JSON.stringify({ id: "inbox", displayName: "Inbox" }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }) as any;

    const callRes = await MicrosoftGraphMailAdapter.graphRequest({
      acc: stateStore.accounts.get("acc-reactive"),
      payload,
      url: "https://graph.microsoft.com/v1.0/me/mailFolders/inbox",
      getCredentials: () => getPlatformOAuthCredentials("microsoft"),
      retryDelaysMs: [0],
    });

    expect(callRes.ok).toBe(true);
    expect(graphAttempt).toBe(2);
    expect(callRes.payload.accessToken).toBe(refreshedJwt);
    expect(callRes.payload.refreshToken).toBe("rt-2");
  });

  it("5. Revoked refresh token fails cleanly, marks REAUTH_REQUIRED, and never leaks secrets", async () => {
    const expiredJwt = makeMockJwt({
      aud: "00000003-0000-0000-c000-000000000000",
      scp: "User.Read Mail.Read",
      exp: Math.floor(Date.now() / 1000) - 600,
    });
    const secretPayload = {
      v: 1 as const,
      provider: "microsoft" as const,
      authority: "common",
      accessToken: expiredJwt,
      refreshToken: "rt-revoked-secret-token-xyz",
      expiresAt: Date.now() - 600_000,
    };
    const enc = encryptEmailSecret(encodeOAuthMailSecret(secretPayload));
    stateStore.accounts.set("acc-revoked", {
      id: "acc-revoked",
      userId: "user-1",
      tenantId: "tenant-1",
      email: "alex@outlook.com",
      status: "CONNECTED",
      incomingPassCipher: enc.ciphertext,
      incomingPassIv: enc.iv,
      incomingPassAuthTag: enc.authTag,
      smtpPassCipher: enc.ciphertext,
      smtpPassIv: enc.iv,
      smtpPassAuthTag: enc.authTag,
    });

    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          error: "invalid_grant",
          error_codes: [700082],
          error_description: "AADSTS700082: The refresh token has expired due to inactivity.",
          correlation_id: "corr-revoked-001",
          timestamp: "2026-12-15T21:00:00Z",
        }),
        { status: 400 }
      );
    }) as any;

    await expect(
      MailOAuthService.resolveValidOAuthToken(stateStore.accounts.get("acc-revoked"), encodeOAuthMailSecret(secretPayload))
    ).rejects.toMatchObject({
      code: "MAIL_REAUTH_REQUIRED",
      accountStatus: "REAUTH_REQUIRED",
    });

    const row = stateStore.accounts.get("acc-revoked");
    expect(row.status).toBe("REAUTH_REQUIRED");
    expect(row.lastErrorCode).toBe("AADSTS700082");
    expect(row.lastErrorDetail).not.toContain("rt-revoked-secret-token-xyz");
    expect(row.lastErrorDetail).not.toContain("mock-client-secret");
  });

  it("6. Missing Graph permissions AND Entra #EXT# 401 empty body never mark CONNECTED", async () => {
    // 6a: Missing Mail.Read permission on callback
    const noMailState = jwt.sign(
      {
        kind: "mail_oauth",
        provider: "microsoft",
        userId: "user-1",
        tenantId: "tenant-1",
        authority: "common",
        returnOrigin: "http://localhost:3000",
        returnPath: "/email",
        oauthFlow: "tab",
        redirectUri: "http://localhost:3000/api/oauth/mail/microsoft/callback",
      },
      getJwtSecret(),
      { expiresIn: "10m" }
    );
    const noMailJwt = makeMockJwt({
      aud: "00000003-0000-0000-c000-000000000000",
      scp: "User.Read openid profile",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ access_token: noMailJwt, refresh_token: "rt-1", expires_in: 3600, scope: "User.Read" }), { status: 200 })
    ) as any;

    const missingPermRedirect = await MailOAuthService.handleOAuthCallback("microsoft", {
      code: "code-no-mail",
      state: noMailState,
    });
    expect(missingPermRedirect).toContain("mailOAuthError=");
    expect(decodeURIComponent(missingPermRedirect)).toContain("Mail.Read");
    expect(stateStore.accounts.size).toBe(0);

    // 6b: Production regression reproduction — #EXT# user passes /v1.0/me (200) and gets 401 empty body on /mailFolders/inbox
    const extJwt = makeMockJwt({
      aud: "00000003-0000-0000-c000-000000000000",
      tid: "8e019dd2-b168-4848-9806-acdffea2254f",
      unique_name: "live.com#gowthamwilsan@outlook.com",
      scp: "User.Read Mail.Read Mail.ReadWrite Mail.Send",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/oauth2/v2.0/token")) {
        return new Response(JSON.stringify({ access_token: extJwt, refresh_token: "rt-ext", expires_in: 3600 }), { status: 200 });
      }
      if (url.includes("/v1.0/me?")) {
        return new Response(
          JSON.stringify({
            id: "ext-oid",
            displayName: "Gowtham Wilsan",
            mail: null,
            userPrincipalName: "gowthamwilsan_outlook.com#EXT#@gowthamwilsanoutlook.onmicrosoft.com",
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1.0/me/mailFolders/inbox")) {
        return new Response("", {
          status: 401,
          headers: { "request-id": "req-ext-401", "client-request-id": "corr-ext-401" },
        });
      }
      return new Response("{}", { status: 404 });
    }) as any;

    const extRedirect = await MailOAuthService.handleOAuthCallback("microsoft", {
      code: "code-ext",
      state: noMailState,
    });
    expect(extRedirect).toContain("mailOAuthError=");
    expect(decodeURIComponent(extRedirect)).toContain("401");
    expect(decodeURIComponent(extRedirect)).toContain("#EXT#");
    expect(decodeURIComponent(extRedirect)).toContain("req-ext-401");
    expect(stateStore.accounts.size).toBe(0);
  });

  it("7, 8 & 9. Handles empty mailbox, multi-page @odata.nextLink pagination, multi-folder mapping, duplicate prevention & delta sync", async () => {
    const token = makeMockJwt({
      aud: "00000003-0000-0000-c000-000000000000",
      oid: "oid-sync",
      email: "sync@company.com",
      scp: "User.Read Mail.Read Mail.Send",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const payload = {
      v: 1 as const,
      provider: "microsoft" as const,
      authority: "common",
      accessToken: token,
      refreshToken: "rt-sync",
      expiresAt: Date.now() + 3600_000,
    };
    stateStore.accounts.set("acc-sync", {
      id: "acc-sync",
      userId: "user-1",
      tenantId: "tenant-1",
      email: "sync@company.com",
      authMode: "MICROSOFT_GRAPH",
      status: "CONNECTED",
    });
    const acc = stateStore.accounts.get("acc-sync");

    // 7: Empty inbox sync succeeds cleanly
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/mailFolders?$top=50")) {
        return new Response(
          JSON.stringify({
            value: [
              { id: "id-inbox", wellKnownName: "inbox", displayName: "Inbox", unreadItemCount: 0, totalItemCount: 0 },
              { id: "id-sent", wellKnownName: "sentitems", displayName: "Sent Items", unreadItemCount: 0, totalItemCount: 0 },
              { id: "id-custom", displayName: "HR Approvals", unreadItemCount: 0, totalItemCount: 0 },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/messages/delta")) {
        return new Response(
          JSON.stringify({
            value: [],
            "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/mailFolders/id-inbox/messages/delta?$deltatoken=empty-1",
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as any;

    const emptyRes = await MicrosoftGraphMailAdapter.syncAndListMessages({
      acc,
      payload,
      getCredentials: () => getPlatformOAuthCredentials("microsoft"),
      folder: "INBOX",
    });
    expect(emptyRes.success).toBe(true);
    expect(emptyRes.total).toBe(0);
    expect(emptyRes.messages).toEqual([]);
    expect(emptyRes.folders?.map((f) => f.folderKey)).toEqual(["INBOX", "Sent", "HR Approvals"]);

    // 8 & 9: Delta incremental sync using stored deltaLink + multi-page @odata.nextLink + duplicate prevention
    const requestedUrls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes("/mailFolders?$top=50")) {
        return new Response(
          JSON.stringify({
            value: [
              { id: "id-inbox", wellKnownName: "inbox", displayName: "Inbox", unreadItemCount: 2, totalItemCount: 2 },
              { id: "id-sent", wellKnownName: "sentitems", displayName: "Sent Items", unreadItemCount: 0, totalItemCount: 1 },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes("$deltatoken=empty-1")) {
        return new Response(
          JSON.stringify({
            value: [
              {
                id: "m-1",
                subject: "Page 1 Mail",
                from: { emailAddress: { name: "Alice", address: "alice@acme.com" } },
                receivedDateTime: "2026-12-15T11:00:00Z",
                isRead: false,
                bodyPreview: "First",
              },
            ],
            "@odata.nextLink": "https://graph.microsoft.com/v1.0/me/mailFolders/id-inbox/messages/delta?$skiptoken=page-2",
          }),
          { status: 200 }
        );
      }
      if (url.includes("$skiptoken=page-2")) {
        return new Response(
          JSON.stringify({
            value: [
              // Repeat m-1 intentionally to verify deduplication, plus add m-2
              {
                id: "m-1",
                subject: "Page 1 Mail (Updated)",
                from: { emailAddress: { name: "Alice", address: "alice@acme.com" } },
                receivedDateTime: "2026-12-15T11:00:00Z",
                isRead: true,
                bodyPreview: "First updated",
              },
              {
                id: "m-2",
                subject: "Page 2 Mail",
                from: { emailAddress: { name: "Bob", address: "bob@acme.com" } },
                receivedDateTime: "2026-12-15T12:00:00Z",
                isRead: false,
                bodyPreview: "Second",
              },
            ],
            "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/mailFolders/id-inbox/messages/delta?$deltatoken=next-2",
          }),
          { status: 200 }
        );
      }
      if (url.includes("/mailFolders/id-sent/messages/delta")) {
        return new Response(
          JSON.stringify({
            value: [
              {
                id: "m-sent-1",
                subject: "Sent Payslip",
                from: { emailAddress: { name: "Sync User", address: "sync@company.com" } },
                toRecipients: [{ emailAddress: { address: "emp@acme.com" } }],
                receivedDateTime: "2026-12-15T13:00:00Z",
                isRead: true,
                bodyPreview: "Attached",
              },
            ],
            "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/mailFolders/id-sent/messages/delta?$deltatoken=sent-1",
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as any;

    const inboxPageSync = await MicrosoftGraphMailAdapter.syncAndListMessages({
      acc,
      payload,
      getCredentials: () => getPlatformOAuthCredentials("microsoft"),
      folder: "INBOX",
    });
    expect(inboxPageSync.success).toBe(true);
    expect(inboxPageSync.usedDelta).toBe(true);
    expect(inboxPageSync.total).toBe(2); // Deduplicated m-1 + m-2!
    expect(inboxPageSync.messages[0].uid).toBe("m-2");
    expect(inboxPageSync.messages[1].uid).toBe("m-1");
    expect(inboxPageSync.messages[1].subject).toBe("Page 1 Mail (Updated)");
    expect(requestedUrls.some((u) => u.includes("$deltatoken=empty-1"))).toBe(true);
    expect(requestedUrls.some((u) => u.includes("$skiptoken=page-2"))).toBe(true);

    // Sync Sent folder cleanly
    const sentSync = await MicrosoftGraphMailAdapter.syncAndListMessages({
      acc,
      payload,
      getCredentials: () => getPlatformOAuthCredentials("microsoft"),
      folder: "Sent",
    });
    expect(sentSync.success).toBe(true);
    expect(sentSync.total).toBe(1);
    expect(sentSync.messages[0].subject).toBe("Sent Payslip");
  });

  it("10. Reconnection after authentication failure repairs legacy #EXT# metadata and restores CONNECTED status", async () => {
    const legacyId = "3aaca212-3e1f-4fe0-aba4-6890267dfe2c";
    stateStore.accounts.set(legacyId, {
      id: legacyId,
      userId: "user-1",
      tenantId: "tenant-1",
      email: "gowthamwilsan_outlook.com#ext#@gowthamwilsanoutlook.onmicrosoft.com",
      authMode: "MICROSOFT_GRAPH",
      provider: "microsoft",
      incomingProtocol: "IMAP",
      incomingHost: "outlook.office365.com",
      incomingPort: 993,
      status: "REAUTH_REQUIRED",
      lastErrorCode: "MICROSOFT_EXT_GUEST_NO_MAILBOX",
      isDefault: true,
    });
    stateStore.folders.set(`${legacyId}::stale`, {
      id: "fld-stale",
      accountId: legacyId,
      tenantId: "tenant-1",
      userId: "user-1",
      remoteFolderId: "stale",
      folderKey: "INBOX",
      displayName: "Inbox",
      deltaLink: "stale-delta",
    });

    const reconnectState = jwt.sign(
      {
        kind: "mail_oauth",
        provider: "microsoft",
        userId: "user-1",
        tenantId: "tenant-1",
        authority: "common",
        reconnectAccountId: legacyId,
        returnOrigin: "http://localhost:3000",
        returnPath: "/email",
        oauthFlow: "tab",
        redirectUri: "http://localhost:3000/api/oauth/mail/microsoft/callback",
      },
      getJwtSecret(),
      { expiresIn: "10m" }
    );

    const fixedJwt = makeMockJwt({
      aud: "00000003-0000-0000-c000-000000000000",
      tid: "9188040d-6c67-4c5b-b112-36a304b66dad",
      oid: "msa-real-oid",
      email: "gowthamwilsan@outlook.com",
      scp: "offline_access User.Read Mail.Read Mail.ReadWrite Mail.Send",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/common/oauth2/v2.0/token")) {
        return new Response(JSON.stringify({ access_token: fixedJwt, refresh_token: "rt-fixed", expires_in: 3600 }), { status: 200 });
      }
      if (url.includes("/v1.0/me?")) {
        return new Response(
          JSON.stringify({ id: "msa-real-oid", displayName: "Gowtham Wilsan", mail: "gowthamwilsan@outlook.com", userPrincipalName: "gowthamwilsan@outlook.com" }),
          { status: 200 }
        );
      }
      if (url.endsWith("/v1.0/me/mailFolders/inbox")) {
        return new Response(JSON.stringify({ id: "inbox-msa", displayName: "Inbox" }), { status: 200 });
      }
      if (url.includes("/v1.0/me/mailFolders?$top=50")) {
        return new Response(
          JSON.stringify({
            value: [{ id: "inbox-msa", wellKnownName: "inbox", displayName: "Inbox", totalItemCount: 1, unreadItemCount: 1 }],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/messages/delta")) {
        return new Response(
          JSON.stringify({
            value: [
              {
                id: "msa-msg-1",
                subject: "Live Outlook Inbox Message",
                from: { emailAddress: { name: "Microsoft", address: "no-reply@microsoft.com" } },
                receivedDateTime: "2026-12-15T15:00:00Z",
                isRead: false,
                bodyPreview: "Your inbox works!",
              },
            ],
            "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/mailFolders/inbox-msa/messages/delta?$deltatoken=fresh-1",
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as any;

    const redirect = await MailOAuthService.handleOAuthCallback("microsoft", {
      code: "code-reconnect",
      state: reconnectState,
    });

    expect(redirect).toContain("mailConnected=microsoft");
    expect(redirect).toContain("email=gowthamwilsan%40outlook.com");
    const repaired = stateStore.accounts.get(legacyId);
    expect(repaired.status).toBe("CONNECTED");
    expect(repaired.email).toBe("gowthamwilsan@outlook.com");
    expect(repaired.incomingProtocol).toBe("GRAPH");
    expect(repaired.incomingHost).toBe("graph.microsoft.com");
    expect(repaired.incomingPort).toBe(443);
    expect(repaired.lastErrorCode).toBeNull();
    expect(stateStore.folders.has(`${legacyId}::stale`)).toBe(false);
    expect(stateStore.messages.size).toBe(1);
  });
});
