import http from "http";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CredentialVaultError, CredentialVaultService } from "../security/credential-vault.service";
import { SsrfGuardError, type DnsLookupFn } from "../security/ssrf-guard.service";

// ─── Hoisted Prisma & Middleware Mocks for Isolated Route + Persistence Tests ──

const mockState = vi.hoisted(() => ({
  settings: new Map<string, any>(),
}));

function settingMapKey(scope: string, scopeId: string | null | undefined, key: string) {
  return `${scope}::${scopeId ?? ""}::${key}`;
}

const mockPrisma = vi.hoisted(() => ({
  setting: {
    findFirst: vi.fn(async (args: any) => {
      const w = args?.where || {};
      const entry = mockState.settings.get(settingMapKey(w.scope || "TENANT", w.scopeId, w.key));
      if (!entry) return null;
      if (w.group && entry.group !== w.group) return null;
      return entry;
    }),
    findMany: vi.fn(async (args: any) => {
      const w = args?.where || {};
      const prefix = w?.key?.startsWith || "";
      const results: any[] = [];
      for (const entry of mockState.settings.values()) {
        if (w.scope && entry.scope !== w.scope) continue;
        if (w.scopeId && entry.scopeId !== w.scopeId) continue;
        if (w.group && entry.group !== w.group) continue;
        if (prefix && !String(entry.key || "").startsWith(prefix)) continue;
        results.push(entry);
      }
      return results;
    }),
    upsert: vi.fn(async (args: any) => {
      const uniq = args?.where?.scope_scopeId_key;
      const k = settingMapKey(uniq.scope, uniq.scopeId, uniq.key);
      const existing = mockState.settings.get(k);
      const now = new Date();
      const record = existing
        ? { ...existing, ...args.update, updatedAt: now }
        : {
            id: `set_${mockState.settings.size + 1}`,
            ...args.create,
            createdAt: now,
            updatedAt: now,
          };
      mockState.settings.set(k, record);
      return record;
    }),
  },
}));

const mockLegacySmsService = vi.hoisted(() => ({
  getConfig: vi.fn(async () => ({
    provider: "mock-sandbox",
    enabled: true,
    sandboxMode: true,
    senderId: "HRMS",
  })),
  updateConfig: vi.fn(async (_tenantId: string, _userId: string, input: any) => ({
    provider: input.provider || "mock-sandbox",
    enabled: input.enabled ?? true,
    sandboxMode: input.sandboxMode ?? true,
    senderId: input.senderId,
  })),
  testConnection: vi.fn(async () => ({ ok: true, message: "Legacy SMS sandbox OK" })),
  sendSms: vi.fn(async (opts: any) => ({
    success: true,
    messageId: "legacy_sms_123",
    provider: "mock-sandbox",
    recipientPhone: opts.recipientPhone,
  })),
}));

vi.mock("../../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    return next();
  },
}));

vi.mock("../../middleware/entitlements", () => ({
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../../modules/sms-gateway/sms-gateway.service", () => ({
  SmsGatewayService: mockLegacySmsService,
}));

import {
  InMemoryOmnichannelStore,
  OMNICHANNEL_PROVIDER_CATALOG,
  OMNICHANNEL_PROVIDER_KEYS,
  OMNICHANNEL_SETTING_GROUP,
  OmnichannelBrokerError,
  OmnichannelBrokerService,
  PrismaOmnichannelStore,
  interpolateTemplate,
  maskRecipient,
  normalizeE164Phone,
} from "../omnichannel-broker.service";
import { smsGatewayRouter } from "../../modules/sms-gateway/sms-gateway.routes";

// ─── Deterministic DNS Lookup for SSRF & Rebinding Tests ──────────────

const deterministicDnsLookup: DnsLookupFn = async (hostname) => {
  if (hostname === "rebind-imds.evil.test") {
    return [{ address: "169.254.169.254", family: 4 }];
  }
  if (hostname === "rebind-loopback.evil.test") {
    return [{ address: "127.0.0.1", family: 4 }];
  }
  if (hostname === "rebind-private.evil.test") {
    return [{ address: "10.0.0.42", family: 4 }];
  }
  if (
    hostname === "chat.acme.example" ||
    hostname === "sms.partner.example" ||
    hostname === "hooks.slack.com" ||
    hostname === "zulip.acme.example"
  ) {
    return [{ address: "93.184.216.34", family: 4 }];
  }
  throw new Error(`ENOTFOUND ${hostname}`);
};

// ─── Lightweight In-Process Express HTTP Helper ───────────────────────

async function invokeApp(
  app: express.Express,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {}
): Promise<{ status: number; json: any; text: string }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", async () => {
      try {
        const addr = server.address();
        const port = typeof addr === "object" && addr ? addr.port : 0;
        const res = await fetch(`http://127.0.0.1:${port}${path}`, {
          method,
          headers: {
            ...(body !== undefined ? { "content-type": "application/json" } : {}),
            ...headers,
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const text = await res.text();
        let json: any = null;
        try {
          json = JSON.parse(text);
        } catch {
          json = null;
        }
        resolve({ status: res.status, json, text });
      } catch (err) {
        reject(err);
      } finally {
        server.close();
      }
    });
    server.on("error", reject);
  });
}

function createTestApp(authUser?: Record<string, unknown> | null) {
  const app = express();
  app.use(express.json());
  if (authUser) {
    app.use((req: any, _res, next) => {
      req.user = authUser;
      req.tenantId = authUser.tenantId;
      next();
    });
  }
  app.use("/api/sms-gateway", smsGatewayRouter);
  return app;
}

describe("OmnichannelBrokerService & Unified Conversation Inbox", () => {
  let memStore: InMemoryOmnichannelStore;

  beforeEach(() => {
    mockState.settings.clear();
    vi.clearAllMocks();
    memStore = new InMemoryOmnichannelStore();
    OmnichannelBrokerService.resetStore();
    OmnichannelBrokerService.setStore(memStore);
    OmnichannelBrokerService.setSsrfOptions({ dnsLookup: deterministicDnsLookup });
  });

  afterEach(() => {
    OmnichannelBrokerService.resetStore();
  });

  // ─── 1. 21-Provider Registry, Vault Encryption & Masked Reads ──────

  describe("21-Provider Catalog, Credential Vault Encryption & Masked Reads", () => {
    const EXPECTED_SMS_PROVIDERS = [
      "twilio",
      "vonage",
      "plivo",
      "msg91",
      "fast2sms",
      "clicksend",
      "sinch",
      "telesign",
      "zita",
      "africas_talking",
      "custom_sms",
    ];

    const EXPECTED_CHAT_HELPDESK_PROVIDERS = [
      "whatsapp",
      "telegram",
      "slack",
      "discord",
      "rocketchat",
      "zulip",
      "instagram",
      "facebook_messenger",
      "email_smtp",
      "zendesk",
    ];

    it("registers all 21 exact omnichannel providers (11 SMS + 10 Chat/Social/Helpdesk)", async () => {
      expect(OMNICHANNEL_PROVIDER_CATALOG).toHaveLength(21);
      expect(OMNICHANNEL_PROVIDER_KEYS).toHaveLength(21);

      const smsDefs = OMNICHANNEL_PROVIDER_CATALOG.filter((p) => p.category === "sms");
      const chatSocialDefs = OMNICHANNEL_PROVIDER_CATALOG.filter(
        (p) => p.category === "chat_social"
      );
      const helpdeskDefs = OMNICHANNEL_PROVIDER_CATALOG.filter(
        (p) => p.category === "helpdesk_email"
      );

      expect(smsDefs).toHaveLength(11);
      expect(chatSocialDefs).toHaveLength(8);
      expect(helpdeskDefs).toHaveLength(2);
      expect(chatSocialDefs.length + helpdeskDefs.length).toBe(10);

      expect(smsDefs.map((p) => p.providerKey)).toEqual(EXPECTED_SMS_PROVIDERS);
      expect([...chatSocialDefs, ...helpdeskDefs].map((p) => p.providerKey)).toEqual(
        EXPECTED_CHAT_HELPDESK_PROVIDERS
      );

      for (const entry of OMNICHANNEL_PROVIDER_CATALOG) {
        expect(entry.providerKey).toBeTruthy();
        expect(entry.name).toBeTruthy();
        expect(["sms", "chat_social", "helpdesk_email"]).toContain(entry.category);
        expect(typeof entry.supportsInbound).toBe("boolean");
        expect(typeof entry.supportsBulk).toBe("boolean");
        expect(Array.isArray(entry.requiredFields)).toBe(true);
        expect(entry.requiredFields.length).toBeGreaterThan(0);
        expect(Array.isArray(entry.secretFields)).toBe(true);
        expect(entry.secretFields.length).toBeGreaterThan(0);
        expect(typeof entry.requiresCustomUrl).toBe("boolean");
      }

      const listed = await OmnichannelBrokerService.listProviders("tenant-catalog");
      expect(listed).toHaveLength(21);
      expect(listed.every((p) => p.configured === false && p.enabled === false)).toBe(true);
    });

    it("encrypts secrets via CredentialVaultService with tenant+provider AAD, isolates tenants, and masks reads", async () => {
      const rawToken = "twilio_live_secret_token_99887766";
      const saved = await OmnichannelBrokerService.saveProviderConfig(
        "tenant-alpha",
        "twilio",
        {
          enabled: true,
          sandboxMode: false,
          priority: 1,
          accountSid: "AC1234567890",
          fromNumber: "+14155550100",
          authToken: rawToken,
        },
        "user-admin"
      );

      // Masked response never contains plaintext secret
      expect(saved.configured).toBe(true);
      expect(saved.enabled).toBe(true);
      expect(saved.sandboxMode).toBe(false);
      expect(saved.priority).toBe(1);
      expect(saved.fields.accountSid).toBe("AC1234567890");
      expect(saved.fields.authToken).toBeUndefined();
      expect(saved.hasSecrets).toBe(true);
      expect(saved.maskedFields.authToken).toBe("****...7766");
      expect(JSON.stringify(saved)).not.toContain(rawToken);
      expect((saved as any).encryptedSecrets).toBeUndefined();

      // Raw stored record holds a valid v1 AES-256-GCM envelope and ZERO plaintext secret
      const stored = await memStore.getProviderRecord("tenant-alpha", "twilio");
      expect(stored).not.toBeNull();
      expect(CredentialVaultService.isEncryptedEnvelope(stored!.encryptedSecrets)).toBe(true);
      expect(JSON.stringify(stored)).not.toContain(rawToken);

      // Correct tenant + provider AAD decrypts cleanly
      const decrypted = CredentialVaultService.decryptJson<Record<string, string>>(
        "tenant-alpha",
        OmnichannelBrokerService.vaultNamespace("twilio"),
        stored!.encryptedSecrets!
      );
      expect(decrypted.authToken).toBe(rawToken);

      // Cross-tenant AAD decryption MUST fail closed
      expect(() =>
        CredentialVaultService.decryptJson(
          "tenant-beta",
          OmnichannelBrokerService.vaultNamespace("twilio"),
          stored!.encryptedSecrets!
        )
      ).toThrowError(CredentialVaultError);

      // Wrong provider AAD decryption MUST fail closed
      expect(() =>
        CredentialVaultService.decryptJson(
          "tenant-alpha",
          OmnichannelBrokerService.vaultNamespace("msg91"),
          stored!.encryptedSecrets!
        )
      ).toThrowError(CredentialVaultError);

      // Sending masked placeholder or empty string preserves existing secret
      const updated = await OmnichannelBrokerService.saveProviderConfig(
        "tenant-alpha",
        "twilio",
        {
          enabled: true,
          priority: 2,
          authToken: "****...7766",
          apiSecret: "",
        },
        "user-admin"
      );
      expect(updated.priority).toBe(2);
      expect(updated.maskedFields.authToken).toBe("****...7766");
      const resolvedAfterMasked = await OmnichannelBrokerService.resolveProviderSecrets(
        "tenant-alpha",
        "twilio"
      );
      expect(resolvedAfterMasked.authToken).toBe(rawToken);

      // Sending empty string for authToken also preserves existing secret
      await OmnichannelBrokerService.saveProviderConfig(
        "tenant-alpha",
        "twilio",
        { enabled: true, authToken: "" },
        "user-admin"
      );
      const resolvedAfterEmpty = await OmnichannelBrokerService.resolveProviderSecrets(
        "tenant-alpha",
        "twilio"
      );
      expect(resolvedAfterEmpty.authToken).toBe(rawToken);
    });

    it("persists cleanly to Prisma Setting under scope TENANT and group omnichannel_broker", async () => {
      OmnichannelBrokerService.setStore(new PrismaOmnichannelStore());

      const saved = await OmnichannelBrokerService.saveProviderConfig(
        "tenant-prisma",
        "msg91",
        {
          enabled: true,
          senderId: "HRMS01",
          authKey: "msg91_secret_authkey_4321",
        },
        "u-1"
      );
      expect(saved.maskedFields.authKey).toBe("****...4321");

      const row = mockState.settings.get("TENANT::tenant-prisma::omni:cfg:msg91");
      expect(row).toBeDefined();
      expect(row.scope).toBe("TENANT");
      expect(row.scopeId).toBe("tenant-prisma");
      expect(row.group).toBe(OMNICHANNEL_SETTING_GROUP);
      expect(row.isSecret).toBe(true);
      expect(JSON.stringify(row)).not.toContain("msg91_secret_authkey_4321");

      const listed = await OmnichannelBrokerService.listProviders("tenant-prisma");
      const msg91 = listed.find((p) => p.providerKey === "msg91")!;
      expect(msg91.configured).toBe(true);
      expect(msg91.maskedFields.authKey).toBe("****...4321");
    });
  });

  // ─── 2. SSRF Egress Protection on Custom Endpoints ─────────────────

  describe("SSRF Guard on Custom Endpoints (rocketchat, custom_sms, slack)", () => {
    it("blocks IMDS (169.254.169.254), loopback (127.0.0.1), RFC-1918, and DNS rebinding", async () => {
      // IMDS over HTTP on rocketchat
      await expect(
        OmnichannelBrokerService.saveProviderConfig("tenant-ssrf", "rocketchat", {
          enabled: true,
          serverUrl: "http://169.254.169.254/latest/meta-data",
          authToken: "rc_tok_1234567890",
        })
      ).rejects.toThrow(SsrfGuardError);

      // IMDS over HTTPS on custom_sms
      await expect(
        OmnichannelBrokerService.saveProviderConfig("tenant-ssrf", "custom_sms", {
          enabled: true,
          endpointUrl: "https://169.254.169.254/latest/meta-data/iam",
          apiKey: "custom_key_1234567890",
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "PRIVATE_IP_BLOCKED" });

      // Loopback on custom_sms
      await expect(
        OmnichannelBrokerService.saveProviderConfig("tenant-ssrf", "custom_sms", {
          enabled: true,
          endpointUrl: "http://127.0.0.1:8080/internal-sms",
          apiKey: "custom_key_1234567890",
        })
      ).rejects.toThrow(SsrfGuardError);

      // RFC-1918 private IP on slack webhookUrl
      await expect(
        OmnichannelBrokerService.saveProviderConfig("tenant-ssrf", "slack", {
          enabled: true,
          webhookUrl: "https://10.0.0.15/services/internal",
          botToken: "xoxb-secret-token-12345678",
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "PRIVATE_IP_BLOCKED" });

      // DNS rebinding to IMDS on rocketchat
      await expect(
        OmnichannelBrokerService.saveProviderConfig("tenant-ssrf", "rocketchat", {
          enabled: true,
          serverUrl: "https://rebind-imds.evil.test/api/v1/chat.postMessage",
          authToken: "rc_tok_1234567890",
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "PRIVATE_IP_BLOCKED" });

      // DNS rebinding to loopback on slack
      await expect(
        OmnichannelBrokerService.saveProviderConfig("tenant-ssrf", "slack", {
          enabled: true,
          webhookUrl: "https://rebind-loopback.evil.test/services/T1/B1/X1",
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "PRIVATE_IP_BLOCKED" });

      // DNS rebinding to RFC-1918 on custom_sms
      await expect(
        OmnichannelBrokerService.saveProviderConfig("tenant-ssrf", "custom_sms", {
          enabled: true,
          endpointUrl: "https://rebind-private.evil.test/v1/send",
          apiKey: "custom_key_1234567890",
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "PRIVATE_IP_BLOCKED" });
    });

    it("accepts verified public HTTPS URLs and requires custom URL for custom_sms/rocketchat/zulip", async () => {
      await expect(
        OmnichannelBrokerService.saveProviderConfig("tenant-ssrf", "rocketchat", {
          enabled: true,
          authToken: "rc_tok_1234567890",
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "CUSTOM_URL_REQUIRED" });

      const rc = await OmnichannelBrokerService.saveProviderConfig("tenant-ssrf", "rocketchat", {
        enabled: true,
        serverUrl: "https://chat.acme.example/api/v1",
        userId: "bot-user",
        authToken: "rc_live_token_987654",
      });
      expect(rc.serverUrl).toBe("https://chat.acme.example/api/v1");
      expect(rc.maskedFields.authToken).toBe("****...7654");

      const slack = await OmnichannelBrokerService.saveProviderConfig("tenant-ssrf", "slack", {
        enabled: true,
        webhookUrl: "https://hooks.slack.com/services/T000/B000/XXXX",
        botToken: "xoxb-real-bot-token-445566",
      });
      expect(slack.webhookUrl).toBe("https://hooks.slack.com/services/T000/B000/XXXX");
      expect(slack.maskedFields.botToken).toBe("****...5566");
    });
  });

  // ─── 3. Dispatch, E.164, Templates, Failover, Idempotency, Bulk & 429 ──

  describe("Dispatch Engine: E.164, Templates, Failover, Idempotency, Bulk & Rate Limit", () => {
    it("normalizes E.164 phone numbers, masks PII, and safely interpolates templates", () => {
      expect(normalizeE164Phone("+1 (415) 555-2671")).toBe("+14155552671");
      expect(normalizeE164Phone("0044 7911 123456")).toBe("+447911123456");
      expect(normalizeE164Phone("91-98765-43210")).toBe("+919876543210");
      expect(() => normalizeE164Phone("12345")).toThrow(OmnichannelBrokerError);
      expect(() => normalizeE164Phone("+0123456789")).toThrow(OmnichannelBrokerError);

      const masked = maskRecipient("+14155552671", "sms");
      expect(masked).toBe("+14****2671");
      expect(masked).not.toContain("415555");

      expect(
        interpolateTemplate("Hi {{name}}, OTP {{otp}} ({{__proto__}})", {
          name: "Priya",
          otp: 482910,
        })
      ).toBe("Hi Priya, OTP 482910 ()");
    });

    it("fails over automatically from twilio to msg91 and masks recipient phone in telemetry logs", async () => {
      const tenantId = "tenant-failover";
      const twilioSecret = "twilio_secret_DO_NOT_LEAK_1122";
      const msg91Secret = "msg91_secret_DO_NOT_LEAK_3344";

      await OmnichannelBrokerService.saveProviderConfig(tenantId, "twilio", {
        enabled: true,
        sandboxMode: true,
        priority: 1,
        authToken: twilioSecret,
      });
      await OmnichannelBrokerService.saveProviderConfig(tenantId, "msg91", {
        enabled: true,
        sandboxMode: true,
        priority: 2,
        authKey: msg91Secret,
      });

      const rawPhone = "+1 (415) 555-2671";
      const res = await OmnichannelBrokerService.dispatchMessage(
        tenantId,
        {
          channel: "sms",
          providerKey: "twilio",
          fallbackProviderKey: "msg91",
          recipient: rawPhone,
          body: "Hello {{firstName}}, your verification code is {{code}} <script>alert(1)</script>",
          templateVars: { firstName: "Elena", code: "774920" },
          simulatePrimaryFailure: true,
        },
        "actor-ops"
      );

      expect(res.status).toBe("delivered");
      expect(res.primaryProviderKey).toBe("twilio");
      expect(res.providerKey).toBe("msg91");
      expect(res.failedOver).toBe(true);
      expect(res.failoverFrom).toBe("twilio");
      expect(res.failoverTo).toBe("msg91");
      expect(res.attempts).toHaveLength(2);
      expect(res.attempts[0]).toMatchObject({ providerKey: "twilio", status: "failed" });
      expect(res.attempts[1]).toMatchObject({ providerKey: "msg91", status: "delivered" });
      expect(res.bodySanitized).toBe("Hello Elena, your verification code is 774920");
      expect(res.recipientMasked).toBe("+14****2671");

      // Never leak full phone or secrets in result or delivery logs
      const logs = await OmnichannelBrokerService.listDeliveryLogs(tenantId);
      expect(logs).toHaveLength(1);
      expect(logs[0].failedOver).toBe(true);
      expect(logs[0].failoverFrom).toBe("twilio");
      expect(logs[0].failoverTo).toBe("msg91");

      const serialized = JSON.stringify({ res, logs });
      expect(serialized).not.toContain("+14155552671");
      expect(serialized).not.toContain("4155552671");
      expect(serialized).not.toContain(twilioSecret);
      expect(serialized).not.toContain(msg91Secret);
      expect(serialized).not.toContain("<script>");

      // Also verify automatic failover discovery WITHOUT explicit fallbackProviderKey
      const autoFailover = await OmnichannelBrokerService.dispatchMessage(tenantId, {
        channel: "sms",
        providerKey: "twilio",
        recipient: "+14155559988",
        body: "Auto fallback test",
        simulatePrimaryFailure: true,
      });
      expect(autoFailover.failedOver).toBe(true);
      expect(autoFailover.providerKey).toBe("msg91");
    });

    it("deduplicates replayed dispatches by ${tenantId}:${idempotencyKey}", async () => {
      const first = await OmnichannelBrokerService.dispatchMessage("tenant-idem-a", {
        channel: "sms",
        providerKey: "twilio",
        recipient: "+14155550111",
        body: "Payroll slip ready",
        idempotencyKey: "pay-2026-12-001",
      });
      expect(first.duplicate).toBe(false);

      const replay = await OmnichannelBrokerService.dispatchMessage("tenant-idem-a", {
        channel: "sms",
        providerKey: "twilio",
        recipient: "+14155550111",
        body: "Payroll slip ready",
        idempotencyKey: "pay-2026-12-001",
      });
      expect(replay.duplicate).toBe(true);
      expect(replay.deliveryId).toBe(first.deliveryId);

      // Delivery log should contain only ONE entry (not double-sent)
      const logsA = await OmnichannelBrokerService.listDeliveryLogs("tenant-idem-a");
      expect(logsA).toHaveLength(1);

      // Different tenant with the same idempotencyKey must dispatch independently
      const otherTenant = await OmnichannelBrokerService.dispatchMessage("tenant-idem-b", {
        channel: "sms",
        providerKey: "twilio",
        recipient: "+14155550222",
        body: "Payroll slip ready",
        idempotencyKey: "pay-2026-12-001",
      });
      expect(otherTenant.duplicate).toBe(false);
      expect(otherTenant.deliveryId).not.toBe(first.deliveryId);
    });

    it("deduplicates normalized recipients in bulk dispatch and returns exact counts", async () => {
      const bulk = await OmnichannelBrokerService.dispatchBulk("tenant-bulk", {
        channel: "sms",
        providerKey: "msg91",
        recipients: [
          "+1 (415) 555-0101",
          "+14155550101", // duplicate after E.164 normalization
          "0014155550101", // duplicate after E.164 normalization
          "+14155550102",
          "invalid-phone", // fails validation
          "   ", // empty -> skipped
        ],
        body: "Reminder for {{event}}",
        templateVars: { event: "All-Hands" },
      });

      expect(bulk.batchId).toMatch(/^batch_/);
      expect(bulk.total).toBe(6);
      expect(bulk.sent).toBe(2);
      expect(bulk.failed).toBe(1);
      expect(bulk.skipped).toBe(3);
      expect(bulk.sent + bulk.failed + bulk.skipped).toBe(bulk.total);
      expect(bulk.deliveries).toHaveLength(6);
      expect(JSON.stringify(bulk)).not.toContain("+14155550101");
      expect(JSON.stringify(bulk)).not.toContain("+14155550102");
    });

    it("enforces per-tenant sliding-window rate limiting with HTTP 429 OMNICHANNEL_RATE_LIMITED", async () => {
      OmnichannelBrokerService.configureRateLimit({ maxRequests: 3, windowMs: 60_000 });

      for (let i = 1; i <= 3; i++) {
        const ok = await OmnichannelBrokerService.dispatchMessage("tenant-rl-1", {
          channel: "sms",
          providerKey: "twilio",
          recipient: `+1415555000${i}`,
          body: `Alert #${i}`,
        });
        expect(ok.status).toBe("delivered");
      }

      // 4th dispatch in window must fail with HTTP 429 OMNICHANNEL_RATE_LIMITED
      await expect(
        OmnichannelBrokerService.dispatchMessage("tenant-rl-1", {
          channel: "sms",
          providerKey: "twilio",
          recipient: "+14155550004",
          body: "Alert #4",
        })
      ).rejects.toMatchObject({
        statusCode: 429,
        code: "OMNICHANNEL_RATE_LIMITED",
      });

      // Another tenant has its own isolated sliding window and succeeds
      const otherTenantRes = await OmnichannelBrokerService.dispatchMessage("tenant-rl-2", {
        channel: "sms",
        providerKey: "twilio",
        recipient: "+14155550009",
        body: "Tenant 2 unaffected",
      });
      expect(otherTenantRes.status).toBe("delivered");
    });
  });

  // ─── 4. Unified Omnichannel Inbox (XSS, Threading, Escalation, Isolation) ──

  describe("Unified Omnichannel Inbox: XSS Stripping, Reply, Escalation & Tenant Isolation", () => {
    it("strips XSS from inbound & reply bodies, threads messages, assigns, updates status, and escalates to Helpdesk Ticket", async () => {
      const tenantA = "tenant-inbox-a";
      const tenantB = "tenant-inbox-b";

      // 1. Ingest malicious XSS inbound message on WhatsApp
      const ingested = await OmnichannelBrokerService.ingestInboundMessage(tenantA, {
        channel: "whatsapp",
        providerKey: "whatsapp",
        externalThreadId: "wa-thread-8842",
        senderName: "<b>Alex</b><script>alert('name')</script>",
        senderHandle: "+1 (415) 555-7700",
        body: 'Need payroll help <script>alert("xss")</script><img src=x onerror="stealCookies()"><svg onload="evil()"></svg><a href="javascript:alert(1)">link</a>',
        priority: "high",
      });

      expect(ingested.created).toBe(true);
      expect(ingested.conversation.status).toBe("open");
      expect(ingested.conversation.slaDueAt).toBeTruthy();
      expect(ingested.conversation.senderName).toBe("Alex");
      expect(ingested.message.body).toContain("Need payroll help");
      expect(ingested.message.body).not.toContain("<script");
      expect(ingested.message.body).not.toContain("onerror");
      expect(ingested.message.body).not.toContain("onload");
      expect(ingested.message.body).not.toContain("javascript:");
      expect(ingested.message.body).not.toContain("<svg");

      // 2. Second message on same externalThreadId appends to same thread
      const appended = await OmnichannelBrokerService.ingestInboundMessage(tenantA, {
        channel: "whatsapp",
        providerKey: "whatsapp",
        externalThreadId: "wa-thread-8842",
        senderName: "Alex",
        senderHandle: "+14155557700",
        body: "Following up on invoice #42",
      });
      expect(appended.created).toBe(false);
      expect(appended.conversation.id).toBe(ingested.conversation.id);
      expect(appended.conversation.messages).toHaveLength(2);

      // 3. Agent reply sanitizes body and dispatches outbound
      const replied = await OmnichannelBrokerService.replyToConversation(
        tenantA,
        ingested.conversation.id,
        {
          agentId: "agent-007",
          agentName: "Jordan Lee",
          body: 'Checking now <script>evil()</script><img src="https://cdn.example.com/ok.png" onerror="bad()">',
        }
      );
      expect(replied.dispatch.providerKey).toBe("whatsapp");
      expect(replied.message.direction).toBe("outbound");
      expect(replied.message.body).not.toContain("<script");
      expect(replied.message.body).not.toContain("onerror");
      expect(replied.conversation.firstResponseAt).toBeTruthy();
      expect(replied.conversation.messages).toHaveLength(3);

      // 4. Assign & update status
      const assigned = await OmnichannelBrokerService.assignConversation(
        tenantA,
        ingested.conversation.id,
        { agentId: "agent-099", agentName: "Maya Patel" }
      );
      expect(assigned.assignedAgentId).toBe("agent-099");
      expect(assigned.assignedAgentName).toBe("Maya Patel");

      const pending = await OmnichannelBrokerService.updateConversationStatus(
        tenantA,
        ingested.conversation.id,
        { status: "pending" }
      );
      expect(pending.status).toBe("pending");

      // 5. Escalate to deterministic Helpdesk ticket
      const escalated = await OmnichannelBrokerService.escalateConversationToTicket(
        tenantA,
        ingested.conversation.id,
        {
          priority: "urgent",
          summary: "Payroll discrepancy <script>alert(9)</script> urgent review",
          actor: "agent-099",
        }
      );
      expect(escalated.ticketRef).toMatch(/^TKT-OMNI-[A-F0-9]{8}$/);
      expect(escalated.conversation.status).toBe("escalated");
      expect(escalated.conversation.escalatedTicketRef).toBe(escalated.ticketRef);
      expect(escalated.summary).not.toContain("<script");

      // Deterministic re-escalation yields identical ticketRef
      const escalatedAgain = await OmnichannelBrokerService.escalateConversationToTicket(
        tenantA,
        ingested.conversation.id,
        {
          priority: "urgent",
          summary: "Still urgent",
          actor: "agent-099",
        }
      );
      expect(escalatedAgain.ticketRef).toBe(escalated.ticketRef);

      // 6. Cross-tenant isolation: Tenant B cannot see or mutate Tenant A's conversation
      const tenantBList = await OmnichannelBrokerService.listConversations(tenantB);
      expect(tenantBList).toHaveLength(0);

      await expect(
        OmnichannelBrokerService.replyToConversation(tenantB, ingested.conversation.id, {
          agentId: "intruder",
          body: "Cross-tenant hijack",
        })
      ).rejects.toMatchObject({ statusCode: 404, code: "CONVERSATION_NOT_FOUND" });

      await expect(
        OmnichannelBrokerService.escalateConversationToTicket(tenantB, ingested.conversation.id, {
          priority: "high",
          summary: "Cross-tenant escalate",
          actor: "intruder",
        })
      ).rejects.toMatchObject({ statusCode: 404, code: "CONVERSATION_NOT_FOUND" });
    });
  });

  // ─── 5. Express Router HTTP Integration & Legacy Route Preservation ──

  describe("Express HTTP Integration (/api/sms-gateway/* legacy + /omnichannel/* + /inbox/*)", () => {
    it("enforces HTTP 401 when unauthenticated", async () => {
      const unauthApp = createTestApp(null);

      const r1 = await invokeApp(unauthApp, "GET", "/api/sms-gateway/omnichannel/providers");
      expect(r1.status).toBe(401);

      const r2 = await invokeApp(unauthApp, "POST", "/api/sms-gateway/omnichannel/dispatch", {
        channel: "sms",
        recipient: "+14155550100",
        body: "test",
      });
      expect(r2.status).toBe(401);

      const r3 = await invokeApp(unauthApp, "GET", "/api/sms-gateway/inbox/conversations");
      expect(r3.status).toBe(401);
    });

    it("preserves all 5 legacy /api/sms-gateway routes (/config GET/PUT, /test, /send, /test-send)", async () => {
      // Inspect Express router stack directly for all 5 legacy paths
      const registeredRoutes = (smsGatewayRouter as any).stack
        .filter((layer: any) => layer.route)
        .map((layer: any) => ({
          path: layer.route.path,
          methods: Object.keys(layer.route.methods).map((m) => m.toUpperCase()),
        }));

      expect(registeredRoutes).toEqual(
        expect.arrayContaining([
          { path: "/config", methods: ["GET"] },
          { path: "/config", methods: ["PUT"] },
          { path: "/test", methods: ["POST"] },
          { path: "/send", methods: ["POST"] },
          { path: "/test-send", methods: ["POST"] },
        ])
      );

      const app = createTestApp({
        userId: "u-legacy",
        tenantId: "tenant-legacy",
        email: "admin@legacy.test",
        roles: ["tenant_admin"],
      });

      const getCfg = await invokeApp(app, "GET", "/api/sms-gateway/config");
      expect(getCfg.status).toBe(200);
      expect(getCfg.json.config.provider).toBe("mock-sandbox");

      const putCfg = await invokeApp(app, "PUT", "/api/sms-gateway/config", {
        provider: "twilio",
        enabled: true,
        sandboxMode: true,
        senderId: "HRMS",
      });
      expect(putCfg.status).toBe(200);
      expect(putCfg.json.success).toBe(true);

      const testConn = await invokeApp(app, "POST", "/api/sms-gateway/test");
      expect(testConn.status).toBe(200);
      expect(testConn.json.ok).toBe(true);

      const sendRes = await invokeApp(app, "POST", "/api/sms-gateway/send", {
        recipientPhone: "+14155550100",
        messageText: "Legacy send works",
      });
      expect(sendRes.status).toBe(200);
      expect(sendRes.json.success).toBe(true);
      expect(sendRes.json.messageId).toBe("legacy_sms_123");

      const testSendRes = await invokeApp(app, "POST", "/api/sms-gateway/test-send", {
        recipient: "+14155550100",
        message: "Legacy test-send alias works",
      });
      expect(testSendRes.status).toBe(200);
      expect(testSendRes.json.success).toBe(true);
    });

    it("executes full HTTP lifecycle: 21 providers, SSRF 400, masked Vault save, failover dispatch, bulk, rate limit 429, and XSS-safe inbox escalation", async () => {
      const app = createTestApp({
        userId: "u-ops",
        tenantId: "tenant-http",
        email: "ops@acme.test",
        roles: ["tenant_admin"],
        profile: { fullName: "Ops Manager" },
      });

      // 1. GET /omnichannel/providers returns all 21 providers
      const providersRes = await invokeApp(app, "GET", "/api/sms-gateway/omnichannel/providers");
      expect(providersRes.status).toBe(200);
      expect(providersRes.json.total).toBe(21);
      expect(providersRes.json.counts).toEqual({
        sms: 11,
        chat_social: 8,
        helpdesk_email: 2,
      });

      // 2. PUT /omnichannel/providers/rocketchat rejects IMDS SSRF with 400
      const ssrfRes = await invokeApp(
        app,
        "PUT",
        "/api/sms-gateway/omnichannel/providers/rocketchat",
        {
          enabled: true,
          serverUrl: "http://169.254.169.254/latest/meta-data",
          authToken: "rc_secret_12345678",
        }
      );
      expect(ssrfRes.status).toBe(400);
      expect(ssrfRes.json.code).toBeTruthy();

      // 3. PUT /omnichannel/providers/custom_sms rejects DNS rebinding with 400
      const rebindRes = await invokeApp(
        app,
        "PUT",
        "/api/sms-gateway/omnichannel/providers/custom_sms",
        {
          enabled: true,
          endpointUrl: "https://rebind-imds.evil.test/sms",
          apiKey: "custom_secret_987654",
        }
      );
      expect(rebindRes.status).toBe(400);
      expect(rebindRes.json.code).toBe("PRIVATE_IP_BLOCKED");

      // 4. PUT configures twilio + msg91 with strictly masked read response
      const saveTwilio = await invokeApp(
        app,
        "PUT",
        "/api/sms-gateway/omnichannel/providers/twilio",
        {
          enabled: true,
          sandboxMode: true,
          priority: 1,
          accountSid: "AC_HTTP_001",
          authToken: "twilio_http_secret_token_8899",
        }
      );
      expect(saveTwilio.status).toBe(200);
      expect(saveTwilio.json.provider.maskedFields.authToken).toBe("****...8899");
      expect(saveTwilio.text).not.toContain("twilio_http_secret_token_8899");

      const saveMsg91 = await invokeApp(
        app,
        "PUT",
        "/api/sms-gateway/omnichannel/providers/msg91",
        {
          enabled: true,
          sandboxMode: true,
          priority: 2,
          senderId: "ACMEHR",
          authKey: "msg91_http_secret_key_5544",
        }
      );
      expect(saveMsg91.status).toBe(200);
      expect(saveMsg91.text).not.toContain("msg91_http_secret_key_5544");

      // 5. POST /omnichannel/dispatch executes twilio -> msg91 failover
      const dispatchRes = await invokeApp(app, "POST", "/api/sms-gateway/omnichannel/dispatch", {
        channel: "sms",
        providerKey: "twilio",
        fallbackProviderKey: "msg91",
        recipient: "+1 (415) 555-3344",
        body: "Welcome {{name}}!",
        templateVars: { name: "Devon" },
        idempotencyKey: "http-idem-1",
        simulatePrimaryFailure: true,
      });
      expect(dispatchRes.status).toBe(200);
      expect(dispatchRes.json.failedOver).toBe(true);
      expect(dispatchRes.json.providerKey).toBe("msg91");
      expect(dispatchRes.json.recipientMasked).toBe("+14****3344");
      expect(dispatchRes.text).not.toContain("4155553344");

      // Replay with same idempotencyKey returns duplicate: true
      const dupRes = await invokeApp(app, "POST", "/api/sms-gateway/omnichannel/dispatch", {
        channel: "sms",
        providerKey: "twilio",
        recipient: "+14155553344",
        body: "Welcome {{name}}!",
        templateVars: { name: "Devon" },
        idempotencyKey: "http-idem-1",
      });
      expect(dupRes.status).toBe(200);
      expect(dupRes.json.duplicate).toBe(true);

      // 6. POST /omnichannel/bulk-dispatch deduplicates recipients
      const bulkRes = await invokeApp(app, "POST", "/api/sms-gateway/omnichannel/bulk-dispatch", {
        channel: "sms",
        providerKey: "msg91",
        recipients: ["+14155551001", "+1 (415) 555-1001", "+14155551002"],
        body: "Holiday notice",
      });
      expect(bulkRes.status).toBe(200);
      expect(bulkRes.json.total).toBe(3);
      expect(bulkRes.json.sent).toBe(2);
      expect(bulkRes.json.skipped).toBe(1);

      // 7. GET /omnichannel/logs returns masked telemetry
      const logsRes = await invokeApp(app, "GET", "/api/sms-gateway/omnichannel/logs");
      expect(logsRes.status).toBe(200);
      expect(logsRes.json.total).toBe(3); // 1 failover + 2 bulk unique
      expect(logsRes.text).not.toContain("4155553344");

      // 8. Unified Inbox HTTP workflow: inbound XSS strip -> list -> reply -> patch -> escalate
      const inboundRes = await invokeApp(app, "POST", "/api/sms-gateway/inbox/inbound", {
        channel: "slack",
        providerKey: "slack",
        externalThreadId: "slack-ts-17600001",
        senderName: "Taylor<script>alert(1)</script>",
        senderHandle: "#hr-helpdesk",
        body: 'Cannot access payslip <script>fetch("http://evil")</script><img src=x onerror=alert(1)>',
      });
      expect(inboundRes.status).toBe(201);
      const convId = inboundRes.json.conversation.id;
      expect(inboundRes.json.message.body).not.toContain("<script");
      expect(inboundRes.json.message.body).not.toContain("onerror");
      expect(inboundRes.json.conversation.senderName).toBe("Taylor");

      const listConv = await invokeApp(app, "GET", "/api/sms-gateway/inbox/conversations");
      expect(listConv.status).toBe(200);
      expect(listConv.json.total).toBe(1);

      const replyRes = await invokeApp(
        app,
        "POST",
        `/api/sms-gateway/inbox/conversations/${convId}/reply`,
        {
          body: "We have reset your payslip portal link.",
        }
      );
      expect(replyRes.status).toBe(200);
      expect(replyRes.json.message.direction).toBe("outbound");
      expect(replyRes.json.conversation.messages).toHaveLength(2);

      const patchRes = await invokeApp(
        app,
        "PATCH",
        `/api/sms-gateway/inbox/conversations/${convId}`,
        {
          assignedAgentId: "agent-55",
          assignedAgentName: "Casey Support",
          status: "pending",
        }
      );
      expect(patchRes.status).toBe(200);
      expect(patchRes.json.conversation.assignedAgentId).toBe("agent-55");
      expect(patchRes.json.conversation.status).toBe("pending");

      const escalateRes = await invokeApp(
        app,
        "POST",
        `/api/sms-gateway/inbox/conversations/${convId}/escalate`,
        {
          priority: "urgent",
          summary: "Payslip access escalation <script>x()</script>",
        }
      );
      expect(escalateRes.status).toBe(200);
      expect(escalateRes.json.ticketRef).toMatch(/^TKT-OMNI-[A-F0-9]{8}$/);
      expect(escalateRes.json.conversation.status).toBe("escalated");
      expect(escalateRes.json.summary).not.toContain("<script");

      // 9. Rate limit returns HTTP 429 over Express route
      OmnichannelBrokerService.resetRateLimits();
      OmnichannelBrokerService.configureRateLimit({ maxRequests: 1, windowMs: 60_000 });

      const firstRl = await invokeApp(app, "POST", "/api/sms-gateway/omnichannel/dispatch", {
        channel: "sms",
        providerKey: "msg91",
        recipient: "+14155558801",
        body: "Within limit",
      });
      expect(firstRl.status).toBe(200);

      const secondRl = await invokeApp(app, "POST", "/api/sms-gateway/omnichannel/dispatch", {
        channel: "sms",
        providerKey: "msg91",
        recipient: "+14155558802",
        body: "Exceeds limit",
      });
      expect(secondRl.status).toBe(429);
      expect(secondRl.json.code).toBe("OMNICHANNEL_RATE_LIMITED");
    });
  });
});
