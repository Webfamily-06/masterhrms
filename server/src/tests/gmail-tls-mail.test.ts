import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import tls from "tls";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";

const { store, mockSettings, mockTenantConn, mockSendMail, mockVerify, capturedTransportConfigs } = vi.hoisted(() => {
  const accounts = new Map<string, any>();
  const settingsValues: Record<string, any> = {
    "oauth.google_enabled": true,
    "oauth.google_client_id": "google-client-id-mock",
    "oauth.google_client_secret": "google-client-secret-mock",
    "oauth.zoho_enabled": true,
    "oauth.zoho_client_id": "zoho-client-id-mock",
    "oauth.zoho_client_secret": "zoho-client-secret-mock",
    "oauth.zoho_region": "in",
    "oauth.microsoft_enabled": true,
    "oauth.microsoft_client_id": "ms-client-id-mock",
    "oauth.microsoft_client_secret": "ms-client-secret-mock",
    "oauth.microsoft_mail_tenant_id": "common",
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
    count: vi.fn(async () => accounts.size),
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

  const capturedConfigs: any[] = [];
  const sendMailMock = vi.fn(async () => ({ messageId: "<gmail-sent-1@smtp.gmail.com>", accepted: ["to@example.com"] }));
  const verifyMock = vi.fn(async () => true);

  return {
    store: { accounts, settingsValues, makeAccountOps },
    mockSettings: { getGroup: vi.fn(async () => ({ values: settingsValues })) },
    mockTenantConn: {
      getInstance: vi.fn(() => ({
        getClientForTenant: vi.fn(async () => ({ client: null, strategy: "SHARED_SCHEMA", status: "ACTIVE" })),
      })),
    },
    mockSendMail: sendMailMock,
    mockVerify: verifyMock,
    capturedTransportConfigs: capturedConfigs,
  };
});

vi.mock("nodemailer", () => ({
  default: {
    createTransport: vi.fn((cfg: any) => {
      capturedTransportConfigs.push(cfg);
      return { sendMail: mockSendMail, verify: mockVerify };
    }),
  },
}));

vi.mock("../prisma", () => {
  const client: any = {
    userEmailAccount: store.makeAccountOps(),
    userEmailFolder: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      upsert: vi.fn(async ({ create }: any) => ({ id: "fld-1", ...create })),
      update: vi.fn(async () => null),
    },
    userEmailMessage: { findMany: vi.fn(async () => []), upsert: vi.fn(async () => ({})) },
    tenant: { findUnique: vi.fn(async ({ where }: any) => (where?.id ? { id: where.id } : null)) },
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

vi.mock("../services/email/user-email-crypto.service", async () => {
  const actual = await vi.importActual<typeof import("../services/email/user-email-crypto.service")>(
    "../services/email/user-email-crypto.service"
  );
  return {
    ...actual,
    validateHostForSsrf: vi.fn(async () => ({ valid: true })),
  };
});

vi.mock("../services/email/mail-cache.service", () => ({
  normalizeCanonicalFolderKey: (f: string) => (String(f || "").toUpperCase() === "INBOX" ? "INBOX" : String(f).toUpperCase()),
  MailCacheService: {
    upsertFolderMessages: vi.fn(async () => ({ upserted: 1 })),
    persistMessageDetail: vi.fn(async () => {}),
    applyLocalMutation: vi.fn(async () => {}),
    queryMessages: vi.fn(async () => ({ total: 0, messages: [], hasMore: false })),
    getConversationThread: vi.fn(async () => []),
  },
}));

import { prisma } from "../prisma";
import { encryptEmailSecret, decryptEmailSecret } from "../services/email/user-email-crypto.service";
import {
  MailOAuthService,
  encodeOAuthMailSecret,
  parseOAuthMailSecret,
  resolveMailOAuthPayloadForAccount,
} from "../services/email/mail-oauth.service";
import { UserMailClientService } from "../services/email/user-mail-client.service";

function resolveOpenSslBin(): string {
  const candidates = [
    "C:\\Program Files\\Git\\usr\\bin\\openssl.exe",
    "C:\\Program Files\\Git\\mingw64\\bin\\openssl.exe",
    "openssl",
  ];
  for (const c of candidates) {
    if (c === "openssl" || fs.existsSync(c)) return c;
  }
  return "openssl";
}

function generateTestCerts() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "masterhrms-tls-test-"));
  const opensslBin = resolveOpenSslBin();
  const runSsl = (args: string[]) =>
    execFileSync(opensslBin, args, { stdio: "pipe" });

  // 1. Trusted CA
  const caKey = path.join(dir, "ca.key");
  const caCrt = path.join(dir, "ca.crt");
  runSsl([
    "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2",
    "-keyout", caKey, "-out", caCrt, "-subj", "/CN=MasterHRMS Test Root CA",
  ]);

  // 2. Valid leaf cert for imap.gmail.com signed by Trusted CA
  const leafKey = path.join(dir, "leaf.key");
  const leafCsr = path.join(dir, "leaf.csr");
  const leafCrt = path.join(dir, "leaf.crt");
  const extFile = path.join(dir, "ext.cnf");
  fs.writeFileSync(extFile, "subjectAltName=DNS:imap.gmail.com,DNS:smtp.gmail.com,DNS:localhost\n");
  runSsl([
    "req", "-newkey", "rsa:2048", "-nodes",
    "-keyout", leafKey, "-out", leafCsr, "-subj", "/CN=imap.gmail.com",
  ]);
  runSsl([
    "x509", "-req", "-in", leafCsr, "-CA", caCrt, "-CAkey", caKey, "-CAcreateserial",
    "-out", leafCrt, "-days", "2", "-extfile", extFile,
  ]);

  // 3. Self-signed fallback cert mimicking imap.gmail.com when no SNI is provided
  const badKey = path.join(dir, "bad.key");
  const badCrt = path.join(dir, "bad.crt");
  runSsl([
    "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2",
    "-keyout", badKey, "-out", badCrt, "-subj", "/OU=No SNI provided - please fix your client./CN=invalid2.invalid",
  ]);

  return {
    dir,
    caCert: fs.readFileSync(caCrt, "utf8"),
    validCert: fs.readFileSync(leafCrt, "utf8"),
    validKey: fs.readFileSync(leafKey, "utf8"),
    selfSignedCert: fs.readFileSync(badCrt, "utf8"),
    selfSignedKey: fs.readFileSync(badKey, "utf8"),
  };
}

function buildSampleMimeMessage() {
  const boundary = "----MasterHRMSBoundary";
  const attContent = Buffer.from("Hello Gmail attachment!", "utf8").toString("base64");
  return [
    "From: Alice <alice@example.com>",
    "To: digitaltsv@gmail.com",
    "Subject: Gmail SNI Sync Test",
    "Date: Wed, 16 Dec 2026 08:05:00 +0000",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Body content from Gmail IMAP XOAUTH2",
    `--${boundary}`,
    'Content-Type: text/plain; name="report.txt"',
    'Content-Disposition: attachment; filename="report.txt"',
    "Content-Transfer-Encoding: base64",
    "",
    attContent,
    `--${boundary}--`,
    "",
  ].join("\r\n");
}

function startSniImapServer(certs: ReturnType<typeof generateTestCerts>, options: { alwaysServeSelfSigned?: boolean } = {}) {
  const validCtx = tls.createSecureContext({ cert: certs.validCert, key: certs.validKey });
  const badCtx = tls.createSecureContext({ cert: certs.selfSignedCert, key: certs.selfSignedKey });

  const server = tls.createServer(
    {
      cert: certs.selfSignedCert,
      key: certs.selfSignedKey,
      SNICallback: (servername, cb) => {
        if (!options.alwaysServeSelfSigned && servername === "imap.gmail.com") {
          return cb(null, validCtx);
        }
        return cb(null, badCtx);
      },
    },
    (socket) => {
      socket.write("* OK Gimap ready for requests from 127.0.0.1\r\n");
      let buf = "";
      socket.on("data", (chunk) => {
        buf += chunk.toString("utf8");
        const lines = buf.split("\r\n");
        buf = lines.pop() || "";
        for (const line of lines) {
          if (!line) continue;
          if (line.startsWith("a001 AUTHENTICATE XOAUTH2 ")) {
            if (line.includes(Buffer.from("user=digitaltsv@gmail.com\x01auth=Bearer valid-google-access\x01\x01").toString("base64"))) {
              socket.write("a001 OK digitaltsv@gmail.com authenticated (Success)\r\n");
            } else {
              const errJson = Buffer.from(JSON.stringify({ status: "400", schemes: "Bearer" })).toString("base64");
              socket.write(`+ ${errJson}\r\n`);
              // Wait for \r\n (sent via empty line) — handle next line below
            }
          } else if (line.startsWith("a002 SELECT ")) {
            socket.write("* 1 EXISTS\r\na002 OK [READ-WRITE] INBOX selected.\r\n");
          } else if (line.startsWith("a004 FETCH ")) {
            socket.write(
              "* 1 FETCH (UID 101 FLAGS (\\Seen) RFC822.SIZE 512 BODY[HEADER.FIELDS (SUBJECT FROM TO CC DATE CONTENT-TYPE)] {148}\r\n" +
                "Subject: Gmail SNI Sync Test\r\nFrom: Alice <alice@example.com>\r\nTo: digitaltsv@gmail.com\r\nDate: Wed, 16 Dec 2026 08:05:00 +0000\r\nContent-Type: multipart/mixed\r\n\r\n)\r\n" +
                "a004 OK Success\r\n"
            );
          } else if (line.startsWith("a003 UID FETCH 101 ")) {
            const rawMime = buildSampleMimeMessage();
            const len = Buffer.byteLength(rawMime, "utf8");
            socket.write(`* 1 FETCH (UID 101 BODY[] {${len}}\r\n${rawMime})\r\na003 OK Success\r\n`);
          }
        }
        // Empty line response to XOAUTH2 `+ <base64>` error challenge
        if (lines.some((l) => l === "")) {
          socket.write("a001 NO [AUTHENTICATIONFAILED] Invalid credentials\r\n");
        }
      });
    }
  );

  return new Promise<{ server: tls.Server; port: number }>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as any;
      resolve({ server, port: addr.port });
    });
  });
}

describe("Gmail TLS Certificate & IMAP SNI Regression Suite (Phase 5)", () => {
  const realTlsConnect = tls.connect;
  const realFetch = global.fetch;
  let certs: ReturnType<typeof generateTestCerts>;
  let activeServers: tls.Server[] = [];

  beforeEach(() => {
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = "test-jwt-secret-with-32-chars-ok!";
    process.env.EMAIL_CRYPTO_SECRET = "test-email-secret-with-32-chars-ok!";
    store.accounts.clear();
    capturedTransportConfigs.length = 0;
    vi.clearAllMocks();
    certs = generateTestCerts();
  });

  afterEach(async () => {
    (tls as any).connect = realTlsConnect;
    global.fetch = realFetch;
    for (const s of activeServers) {
      await new Promise<void>((r) => s.close(() => r()));
    }
    activeServers = [];
    if (certs?.dir) {
      fs.rmSync(certs.dir, { recursive: true, force: true });
    }
  });

  it("1 & 2. refreshes Google OAuth token and fetches Gmail profile + sendAs signatures via HTTPS", async () => {
    const expired = encodeOAuthMailSecret({
      v: 1,
      provider: "google",
      verifiedEmail: "digitaltsv@gmail.com",
      accessToken: "expired-google-access",
      refreshToken: "valid-google-refresh",
      expiresAt: Date.now() - 60_000,
    });
    const enc = encryptEmailSecret(expired);
    const acc = await prisma.userEmailAccount.create({
      data: {
        id: "gmail-acc-1",
        tenantId: "tenant-1",
        userId: "user-1",
        email: "digitaltsv@gmail.com",
        provider: "google",
        authMode: "GOOGLE_XOAUTH2",
        incomingProtocol: "IMAP",
        incomingHost: "imap.gmail.com",
        incomingPort: 993,
        incomingSecurity: "SSL/TLS",
        smtpHost: "smtp.gmail.com",
        smtpPort: 465,
        smtpSecurity: "SSL/TLS",
        incomingPassCipher: enc.ciphertext,
        incomingPassIv: enc.iv,
        incomingPassAuthTag: enc.authTag,
        smtpPassCipher: enc.ciphertext,
        smtpPassIv: enc.iv,
        smtpPassAuthTag: enc.authTag,
      },
    });

    global.fetch = vi.fn(async (input: any) => {
      const url = String(input);
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(
          JSON.stringify({ access_token: "refreshed-google-access", expires_in: 3600 }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://www.googleapis.com/oauth2/v2/userinfo") {
        return new Response(
          JSON.stringify({ id: "sub-123", email: "digitaltsv@gmail.com", name: "Digital TSV" }),
          { status: 200 }
        );
      }
      if (url === "https://gmail.googleapis.com/gmail/v1/users/me/settings/sendAs") {
        return new Response(
          JSON.stringify({
            sendAs: [{ sendAsEmail: "digitaltsv@gmail.com", displayName: "Digital TSV", isDefault: true, signature: "<p>Best</p>" }],
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as any;

    const resolved = await resolveMailOAuthPayloadForAccount(
      acc,
      acc.incomingPassCipher,
      acc.incomingPassIv,
      acc.incomingPassAuthTag
    );
    expect(resolved.oauth?.accessToken).toBe("refreshed-google-access");

    const updated = await prisma.userEmailAccount.findUnique({ where: { id: "gmail-acc-1" } });
    const parsedStored = parseOAuthMailSecret(
      decryptEmailSecret({
        ciphertext: updated.incomingPassCipher,
        iv: updated.incomingPassIv,
        authTag: updated.incomingPassAuthTag,
      })
    );
    expect(parsedStored?.accessToken).toBe("refreshed-google-access");

    const sigs = await MailOAuthService.fetchProviderSignatures(updated, resolved.oauth);
    expect(sigs.supported).toBe(true);
    expect(sigs.signatures[0]?.email).toBe("digitaltsv@gmail.com");
  });

  it("3, 4, 5 & 9. passes SNI servername=imap.gmail.com, verifies trusted CA, and syncs Inbox + details + attachments", async () => {
    const { server, port } = await startSniImapServer(certs);
    activeServers.push(server);

    const observedTlsOpts: any[] = [];
    (tls as any).connect = vi.fn((opts: any, cb?: any) => {
      observedTlsOpts.push({ ...opts });
      return realTlsConnect(
        {
          ...opts,
          host: "127.0.0.1",
          port,
          ca: certs.caCert,
        },
        cb
      );
    });

    const acc = {
      id: "gmail-acc-2",
      tenantId: "tenant-1",
      userId: "user-1",
      email: "digitaltsv@gmail.com",
      provider: "google",
      incomingHost: "imap.gmail.com",
      incomingPort: 993,
      incomingSecurity: "SSL/TLS",
    };
    const oauth = {
      v: 1 as const,
      provider: "google" as const,
      accessToken: "valid-google-access",
      expiresAt: Date.now() + 3600_000,
    };

    const verifyRes = await MailOAuthService.testIncomingOAuth(acc, oauth);
    expect(verifyRes.success).toBe(true);
    expect(observedTlsOpts[0].servername).toBe("imap.gmail.com");
    expect(observedTlsOpts[0].rejectUnauthorized).toBe(true);

    const listRes = await MailOAuthService.fetchMessagesOAuth(acc, oauth, { folder: "INBOX" });
    expect(listRes.success).toBe(true);
    expect(listRes.total).toBe(1);
    expect(listRes.messages[0].subject).toBe("Gmail SNI Sync Test");

    const detailRes = await MailOAuthService.fetchMessageDetailOAuth(acc, oauth, "101", "INBOX");
    expect(detailRes.success).toBe(true);
    expect(detailRes.message?.text).toContain("Body content from Gmail IMAP XOAUTH2");
    expect(detailRes.message?.attachments?.[0]?.filename).toBe("report.txt");

    const attId = detailRes.message!.attachments![0].id;
    const attRes = await MailOAuthService.fetchAttachmentOAuth(acc, oauth, "101", attId, "INBOX");
    expect(attRes.success).toBe(true);
    expect(attRes.attachment?.content.toString("utf8")).toBe("Hello Gmail attachment!");
  });

  it("10. strictly rejects self-signed certificates with rejectUnauthorized=true (never bypasses TLS)", async () => {
    const { server, port } = await startSniImapServer(certs, { alwaysServeSelfSigned: true });
    activeServers.push(server);

    (tls as any).connect = vi.fn((opts: any, cb?: any) =>
      realTlsConnect(
        {
          ...opts,
          host: "127.0.0.1",
          port,
          ca: certs.caCert,
        },
        cb
      )
    );

    const res = await UserMailClientService.fetchMessages(
      {
        protocol: "IMAP",
        host: "imap.gmail.com",
        port: 993,
        security: "SSL/TLS",
        user: "digitaltsv@gmail.com",
        pass: "",
        oauthAccessToken: "valid-google-access",
      },
      { folder: "INBOX", oauthProvider: "google" }
    );
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/self-signed certificate/i);
  });

  it("6. sends Gmail email via smtp.gmail.com:465 with rejectUnauthorized=true and servername=smtp.gmail.com", async () => {
    const res = await MailOAuthService.sendOAuthMail(
      {
        id: "gmail-acc-3",
        email: "digitaltsv@gmail.com",
        smtpHost: "smtp.gmail.com",
        smtpPort: 465,
        smtpSecurity: "SSL/TLS",
      },
      { v: 1, provider: "google", accessToken: "valid-google-access", expiresAt: Date.now() + 3600_000 },
      { to: "to@example.com", subject: "Gmail Send TLS Check", body: "Hello from MasterHRMS" }
    );
    expect(res.success).toBe(true);
    expect(capturedTransportConfigs[0].host).toBe("smtp.gmail.com");
    expect(capturedTransportConfigs[0].tls).toEqual({
      rejectUnauthorized: true,
      servername: "smtp.gmail.com",
    });
  });

  it("7 & 8. preserves Outlook Graph and Zoho HTTPS mailbox sync untouched", async () => {
    const graphToken = "opaque-msa-graph-access-token";

    global.fetch = vi.fn(async (input: any) => {
      const url = String(input);
      if (url.includes("/messages/delta")) {
        return new Response(
          JSON.stringify({ value: [], "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta?$deltatoken=ok" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/v1.0/me/mailFolders") && !url.includes("/messages")) {
        return new Response(
          JSON.stringify({
            value: [{ id: "inbox-id", displayName: "Inbox", wellKnownName: "inbox", unreadItemCount: 0, totalItemCount: 0 }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/v1.0/me")) {
        return new Response(
          JSON.stringify({ id: "sub-ms", mail: "user@outlook.com", userPrincipalName: "user@outlook.com", displayName: "MS User" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://mail.zoho.in/api/accounts/554433/folders") {
        return new Response(JSON.stringify({ data: [{ folderId: "1", folderType: "Inbox", folderName: "Inbox" }] }), { status: 200 });
      }
      if (url.startsWith("https://mail.zoho.in/api/accounts/554433/messages/view")) {
        return new Response(JSON.stringify({ status: { code: 200 }, data: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ value: [] }), { status: 200 });
    }) as any;

    const zohoRes = await MailOAuthService.fetchMessagesOAuth(
      { id: "zoho-acc-1", tenantId: "t1", userId: "u1", email: "admin@tsvhomes.in" },
      { v: 1, provider: "zoho", zohoRegion: "in", zohoAccountId: "554433", accessToken: "z-tok", expiresAt: Date.now() + 3600_000 }
    );
    expect(zohoRes.success).toBe(true);

    const msSyncRes = await MailOAuthService.fetchMessagesOAuth(
      { id: "ms-acc-1", tenantId: "t1", userId: "u1", email: "user@outlook.com", externalSubjectId: "sub-ms", verifiedMailboxEmail: "user@outlook.com" },
      { v: 1, provider: "microsoft", accessToken: graphToken, verifiedEmail: "user@outlook.com", subjectId: "sub-ms", expiresAt: Date.now() + 3600_000 }
    );
    expect(msSyncRes.success).toBe(true);
  });
});
