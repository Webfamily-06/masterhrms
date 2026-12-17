import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  const settingsStore = new Map<string, Record<string, any>>();
  const accounts: any[] = [];
  const outbox: any[] = [];
  const templates: any[] = [];
  const entitledAddons = new Set<string>();
  const mailerCalls: any[] = [];
  const smtpCalls: any[] = [];
  let mailerResult: any = { success: true, messageId: "platform-msg-1" };
  let smtpResult: any = { success: true, messageId: "smtp-msg-1" };
  let seq = 0;

  function matchWhere(row: any, where: any): boolean {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (k === "OR" && Array.isArray(v)) {
        if (!v.some((clause: any) => matchWhere(row, clause))) return false;
        continue;
      }
      if (k === "AND" && Array.isArray(v)) {
        if (!v.every((clause: any) => matchWhere(row, clause))) return false;
        continue;
      }
      const cond = v as any;
      if (cond && typeof cond === "object" && !(cond instanceof Date)) {
        if ("in" in cond && Array.isArray(cond.in)) {
          if (!cond.in.includes(row[k])) return false;
          continue;
        }
        if ("gte" in cond) {
          if (!(new Date(row[k]).getTime() >= new Date(cond.gte).getTime())) return false;
          continue;
        }
      }
      if (row[k] !== v) return false;
    }
    return true;
  }

  const prismaMock: any = {
    userEmailAccount: {
      findMany: vi.fn(async ({ where }: any = {}) => accounts.filter((a) => matchWhere(a, where)).map((a) => ({ ...a }))),
      findFirst: vi.fn(async ({ where }: any = {}) => {
        const found = accounts.find((a) => matchWhere(a, where));
        return found ? { ...found } : null;
      }),
    },
    tenantMailTemplate: {
      findFirst: vi.fn(async ({ where }: any = {}) => {
        const found = templates.find((t) => matchWhere(t, where));
        return found ? { ...found } : null;
      }),
    },
    outboxEvent: {
      create: vi.fn(async ({ data }: any) => {
        seq += 1;
        const row = {
          id: `del-${seq}`,
          retryCount: 0,
          error: null,
          processedAt: null,
          createdAt: new Date(),
          ...data,
        };
        outbox.push(row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = outbox.find((r) => matchWhere(r, where));
        if (!row) throw new Error("outbox row not found");
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === "object" && "increment" in (v as any)) {
            row[k] = Number(row[k] || 0) + Number((v as any).increment);
          } else {
            row[k] = v;
          }
        }
        return row;
      }),
      findFirst: vi.fn(async ({ where }: any = {}) => {
        const found = outbox.find((r) => matchWhere(r, where));
        return found ? { ...found } : null;
      }),
      findUnique: vi.fn(async ({ where }: any = {}) => {
        const found = outbox.find((r) => matchWhere(r, where));
        return found ? { ...found } : null;
      }),
      findMany: vi.fn(async ({ where }: any = {}) => outbox.filter((r) => matchWhere(r, where)).map((r) => ({ ...r }))),
      count: vi.fn(async ({ where }: any = {}) => outbox.filter((r) => matchWhere(r, where)).length),
    },
  };

  function reset() {
    settingsStore.clear();
    accounts.length = 0;
    outbox.length = 0;
    templates.length = 0;
    entitledAddons.clear();
    mailerCalls.length = 0;
    smtpCalls.length = 0;
    mailerResult = { success: true, messageId: "platform-msg-1" };
    smtpResult = { success: true, messageId: "smtp-msg-1" };
    seq = 0;
  }

  return {
    settingsStore,
    accounts,
    outbox,
    templates,
    entitledAddons,
    mailerCalls,
    smtpCalls,
    prismaMock,
    reset,
    setMailerResult: (r: any) => {
      mailerResult = r;
    },
    setSmtpResult: (r: any) => {
      smtpResult = r;
    },
    getMailerResult: () => mailerResult,
    getSmtpResult: () => smtpResult,
  };
});

vi.mock("../prisma", () => ({
  prisma: h.prismaMock,
  rawPrisma: h.prismaMock,
}));

vi.mock("../services/settings/settings.service", () => ({
  SettingsService: {
    getGroup: vi.fn(async (scope: string, scopeId: string | null, group: string) => {
      if (group === "mail") {
        const key = `${scope}:${scopeId ?? "global"}`;
        return { values: { ...(h.settingsStore.get(key) || {}) } };
      }
      if (group === "email") {
        const key = `${scope}:${scopeId ?? "global"}`;
        return { values: { ...(h.settingsStore.get(key) || {}) } };
      }
      return { values: {} };
    }),
    setGroup: vi.fn(async (scope: string, scopeId: string | null, group: string, payload: Record<string, any>) => {
      const key = `${scope}:${scopeId ?? "global"}`;
      const existing = h.settingsStore.get(key) || {};
      h.settingsStore.set(key, { ...existing, ...payload });
      return { success: true, version: 1, values: payload };
    }),
  },
}));

vi.mock("../middleware/entitlements", () => ({
  checkTenantEntitlement: vi.fn(async (_tenantId: string, key: string) => {
    if (h.entitledAddons.has(key)) {
      return { entitled: true, type: "addon", key, source: "addon", status: "active" };
    }
    return { entitled: false, type: "addon", key, status: "not_installed", reason: `Add-on '${key}' is not installed for this workspace` };
  }),
}));

vi.mock("../services/factories/mailer.factory", () => ({
  MailerFactory: {
    sendMail: vi.fn(async (options: any) => {
      h.mailerCalls.push(options);
      return h.getMailerResult();
    }),
  },
}));

vi.mock("../services/email/mail-oauth.service", () => ({
  MailOAuthService: { sendOAuthMail: vi.fn(async () => h.getSmtpResult()) },
  resolveMailOAuthPayloadForAccount: vi.fn(async () => ({ plain: "mock-password", oauth: undefined })),
  parseOAuthMailSecret: vi.fn(() => null),
}));

vi.mock("../services/email/user-mail-client.service", () => ({
  UserMailClientService: {
    sendSmtp: vi.fn(async (config: any, data: any) => {
      h.smtpCalls.push({ config, data });
      return h.getSmtpResult();
    }),
  },
}));

vi.mock("../services/email/user-email-crypto.service", () => ({
  tryDecryptEmailSecret: vi.fn(() => ({ ok: false })),
  inspectAccountCredentialHealth: vi.fn(() => ({ decryptError: false })),
  encryptEmailSecret: vi.fn(),
  decryptEmailSecret: vi.fn(),
  decryptEmailSecretDetailed: vi.fn(),
  validateHostForSsrf: vi.fn(async () => ({ valid: true })),
}));

vi.mock("../services/audit.service", () => ({
  AuditService: { logMutation: vi.fn(async () => true) },
}));

import {
  checkMailboxProviderEntitlement,
  checkAccountMailboxEntitlement,
  resolveAccountProvider,
} from "../services/email/mail-entitlement.service";
import {
  listAvailableSenders,
  resolveSenderForSend,
} from "../services/email/mail-sender-routing.service";
import {
  sendMail,
  retryMailDelivery,
  parseRecipientList,
  sanitizeOutboundHtml,
  resolveMailTemplateContent,
  MailDeliveryError,
} from "../services/email/mail-delivery.service";

const TENANT = "tenant-1";
const USER = "user-1";

function seedPlatformMail() {
  h.settingsStore.set("PLATFORM:global", {
    "email.provider_type": "smtp",
    "email.smtp_host": "smtp.platform.test",
    "email.smtp_user": "no-reply@platform.test",
    "email.smtp_password": "secret",
    "email.from_email": "no-reply@platform.test",
    "email.from_name": "MasterHRMS",
    "email.reply_to": "support@platform.test",
  });
}

function seedAccount(overrides: Record<string, any> = {}) {
  const acc = {
    id: "acc-1",
    tenantId: TENANT,
    userId: USER,
    email: "sales@company.test",
    displayName: "Sales Mailbox",
    provider: "imap",
    authMode: "PASSWORD",
    incomingProtocol: "IMAP",
    status: "CONNECTED",
    smtpHost: "imap.company.test",
    smtpPort: 465,
    smtpSecurity: "SSL/TLS",
    smtpUser: "sales@company.test",
    username: "sales@company.test",
    smtpPassCipher: "c1",
    smtpPassIv: "i1",
    smtpPassAuthTag: "t1",
    ...overrides,
  };
  h.accounts.push(acc);
  return acc;
}

beforeEach(() => {
  h.reset();
  seedPlatformMail();
  h.settingsStore.set(`TENANT:${TENANT}`, {});
  h.settingsStore.set(`USER:${USER}`, {});
});

describe("Hybrid Mail entitlements", () => {
  it("keeps default mail always available and locks external providers without an add-on", async () => {
    const state = await checkMailboxProviderEntitlement(TENANT, "google");
    expect(state.entitled).toBe(false);
    expect(state.requiredAddon).toBe("email-box");

    // Provider-specific add-on (outlook-mail) does not unlock Gmail.
    h.entitledAddons.add("outlook-mail");
    const googleWithOutlookAddon = await checkMailboxProviderEntitlement(TENANT, "google");
    expect(googleWithOutlookAddon.entitled).toBe(false);

    // Email Box unlocks every external provider.
    h.entitledAddons.add("email-box");
    expect((await checkMailboxProviderEntitlement(TENANT, "google")).entitled).toBe(true);
    expect((await checkMailboxProviderEntitlement(TENANT, "microsoft")).entitled).toBe(true);
    expect((await checkMailboxProviderEntitlement(TENANT, "imap")).entitled).toBe(true);
  });

  it("allows provider-specific addons for their own provider", async () => {
    h.entitledAddons.add("outlook-mail");
    expect((await checkMailboxProviderEntitlement(TENANT, "microsoft")).entitled).toBe(true);
    expect((await checkMailboxProviderEntitlement(TENANT, "zoho")).entitled).toBe(false);
  });

  it("infers account provider and checks mailbox entitlement", async () => {
    expect(resolveAccountProvider({ email: "someone@gmail.com", provider: null })).toBe("google");
    expect(resolveAccountProvider({ email: "x@outlook.com" })).toBe("microsoft");
    expect(resolveAccountProvider({ email: "a@company.test", incomingProtocol: "POP3" })).toBe("pop3");

    const acc = seedAccount({ provider: "imap" });
    const res = await checkAccountMailboxEntitlement(TENANT, acc);
    expect(res.entitled).toBe(false);
    expect(res.requiredAddon).toBe("email-box");
  });
});

describe("Mail sender listing and routing", () => {
  it("lists platform default as always selectable and marks non-entitled accounts unavailable", async () => {
    seedAccount();
    const listing = await listAvailableSenders({ tenantId: TENANT, userId: USER, module: "finance" });
    const platform = listing.senders.find((s) => s.id === "platform")!;
    const account = listing.senders.find((s) => s.id === "account:acc-1")!;
    expect(platform.selectable).toBe(true);
    expect(platform.isPlatformDefault).toBe(true);
    expect(account.selectable).toBe(false);
    expect(account.entitled).toBe(false);
    expect(account.notice).toContain("email-box");
    expect(listing.mailAddon.entitled).toBe(false);
  });

  it("makes an external account selectable after the mail add-on is active", async () => {
    seedAccount();
    h.entitledAddons.add("email-box");
    const listing = await listAvailableSenders({ tenantId: TENANT, userId: USER });
    const account = listing.senders.find((s) => s.id === "account:acc-1")!;
    expect(account.selectable).toBe(true);
    expect(account.entitled).toBe(true);
  });

  it("follows the routing hierarchy: explicit > user preference > module default > tenant default > platform", async () => {
    h.entitledAddons.add("email-box");
    seedAccount({ id: "acc-a", email: "a@company.test" });
    seedAccount({ id: "acc-b", email: "b@company.test" });
    seedAccount({ id: "acc-default", email: "default@company.test" });

    h.settingsStore.set(`TENANT:${TENANT}`, {
      "mail.tenant_settings": { defaultSender: { kind: "account", accountId: "acc-default" } },
      "mail.module_routing": { finance: { kind: "account", accountId: "acc-b" } },
    });

    // 1) Explicit selection wins.
    let res = await resolveSenderForSend({
      tenantId: TENANT,
      userId: USER,
      module: "finance",
      requestedSenderId: "account:acc-a",
      classification: "business",
    });
    expect(res.sender.id).toBe("account:acc-a");
    expect(res.source).toBe("explicit");

    // 2) User preference wins over tenant routing.
    h.settingsStore.set(`USER:${USER}`, {
      "mail.user_preferences": { defaultSenderId: "account:acc-a" },
    });
    res = await resolveSenderForSend({ tenantId: TENANT, userId: USER, module: "finance", classification: "business" });
    expect(res.sender.id).toBe("account:acc-a");
    expect(res.source).toBe("user_preference");

    // 3) Tenant module default.
    h.settingsStore.set(`USER:${USER}`, { "mail.user_preferences": {} });
    res = await resolveSenderForSend({ tenantId: TENANT, userId: USER, module: "finance", classification: "business" });
    expect(res.sender.id).toBe("account:acc-b");
    expect(res.source).toBe("tenant_module_default");

    // 4) Tenant general default.
    res = await resolveSenderForSend({ tenantId: TENANT, userId: USER, module: "crm", classification: "business" });
    expect(res.sender.id).toBe("account:acc-default");
    expect(res.source).toBe("tenant_default");

    // 5) Platform default fallback.
    h.settingsStore.set(`TENANT:${TENANT}`, {});
    res = await resolveSenderForSend({ tenantId: TENANT, userId: USER, module: "crm", classification: "business" });
    expect(res.sender.id).toBe("platform");
    expect(res.source).toBe("platform_default");
  });

  it("rejects unknown/unauthorized explicit sender ids (no silent fallback)", async () => {
    seedAccount();
    await expect(
      resolveSenderForSend({
        tenantId: TENANT,
        userId: USER,
        requestedSenderId: "account:someone-elses-account",
        classification: "business",
      })
    ).rejects.toMatchObject({ code: "MAIL_SENDER_NOT_AUTHORIZED", status: 403 });
  });

  it("rejects explicit selection of a non-entitled mailbox", async () => {
    seedAccount();
    await expect(
      resolveSenderForSend({
        tenantId: TENANT,
        userId: USER,
        requestedSenderId: "account:acc-1",
        classification: "business",
      })
    ).rejects.toMatchObject({ code: "MAIL_ADDON_REQUIRED", status: 403 });
  });

  it("falls back with a warning when the explicitly selected sender is disconnected", async () => {
    h.entitledAddons.add("email-box");
    seedAccount({ status: "AUTH_EXPIRED" });
    const res = await resolveSenderForSend({
      tenantId: TENANT,
      userId: USER,
      requestedSenderId: "account:acc-1",
      classification: "business",
    });
    expect(res.sender.id).toBe("platform");
    expect(res.fallbackApplied).toBe(true);
    expect(res.warning).toMatch(/unavailable/i);
  });

  it("ignores stale user preferences and resolves the next authorized sender", async () => {
    seedAccount();
    h.settingsStore.set(`USER:${USER}`, {
      "mail.user_preferences": { defaultSenderId: "account:acc-1" },
    });
    const res = await resolveSenderForSend({ tenantId: TENANT, userId: USER, classification: "business" });
    expect(res.sender.id).toBe("platform");
    expect(res.fallbackApplied).toBe(true);
  });

  it("forces transactional mail through platform default regardless of business preferences", async () => {
    h.entitledAddons.add("email-box");
    seedAccount();
    h.settingsStore.set(`USER:${USER}`, {
      "mail.user_preferences": { defaultSenderId: "account:acc-1" },
    });
    const res = await resolveSenderForSend({
      tenantId: TENANT,
      userId: USER,
      requestedSenderId: "account:acc-1",
      classification: "transactional",
    });
    expect(res.sender.id).toBe("platform");
    expect(res.source).toBe("platform_default");
    expect(res.fallbackApplied).toBe(true);
    expect(res.warning).toMatch(/Transactional/i);
  });
});

describe("Central Mail Delivery Engine", () => {
  it("sends business mail through platform default without any mail add-on", async () => {
    const result = await sendMail({
      tenantId: TENANT,
      userId: USER,
      actorEmail: "owner@company.test",
      sourceModule: "finance",
      sourceResourceId: "inv-1",
      to: "customer@example.com",
      subject: "Your invoice",
      text: "Invoice body",
    });

    expect(result.success).toBe(true);
    expect(result.sender.id).toBe("platform");
    expect(result.sender.source).toBe("platform_default");
    expect(h.mailerCalls).toHaveLength(1);
    expect(h.mailerCalls[0]).toMatchObject({
      scope: "PLATFORM",
      fromEmail: "no-reply@platform.test",
      subject: "Your invoice",
    });
    expect(h.outbox).toHaveLength(1);
    expect(h.outbox[0].status).toBe("SENT");
    expect(h.outbox[0].entityType).toBe("MAIL_DELIVERY");
    expect(h.outbox[0].payload.sender.email).toBe("no-reply@platform.test");
  });

  it("applies tenant display name, Reply-To and signature only to business mail", async () => {
    h.settingsStore.set(`TENANT:${TENANT}`, {
      "mail.tenant_settings": {
        fromDisplayName: "Acme Corp",
        replyTo: "billing@acme.test",
        signatureHtml: "<p>Acme Signature</p>",
      },
    });
    await sendMail({
      tenantId: TENANT,
      userId: USER,
      sourceModule: "finance",
      to: "customer@example.com",
      subject: "Invoice",
      text: "Hello",
    });
    expect(h.mailerCalls[0].fromName).toBe("Acme Corp");
    expect(h.mailerCalls[0].replyTo).toBe("billing@acme.test");
    expect(h.mailerCalls[0].html).toContain("Acme Signature");

    // Transactional must not apply tenant business signature / reply-to.
    await sendMail({
      tenantId: TENANT,
      userId: USER,
      classification: "transactional",
      sourceModule: "system",
      to: "user@example.com",
      subject: "Reset",
      text: "Reset link",
      replyTo: "billing@acme.test",
    });
    expect(h.mailerCalls[1].html).not.toContain("Acme Signature");
    // Transactional uses the platform policy Reply-To, never the tenant business Reply-To.
    expect(h.mailerCalls[1].replyTo).toBe("support@platform.test");
    expect(h.mailerCalls[1].fromName).toBe("MasterHRMS");
  });

  it("dispatches through an entitled connected mailbox and records the actual sender", async () => {
    h.entitledAddons.add("email-box");
    seedAccount();
    const result = await sendMail({
      tenantId: TENANT,
      userId: USER,
      sourceModule: "crm",
      to: "lead@example.com",
      subject: "Proposal",
      html: "<p>Hello</p>",
      requestedSenderId: "account:acc-1",
    });
    expect(result.sender.id).toBe("account:acc-1");
    expect(result.sender.source).toBe("explicit");
    expect(result.sender.email).toBe("sales@company.test");
    expect(h.smtpCalls).toHaveLength(1);
    expect(h.smtpCalls[0].config).toMatchObject({ fromEmail: "sales@company.test" });
    expect(h.mailerCalls).toHaveLength(0);
  });

  it("rejects forged sender ids", async () => {
    await expect(
      sendMail({
        tenantId: TENANT,
        userId: USER,
        to: "x@example.com",
        subject: "Hi",
        text: "Hi",
        requestedSenderId: "account:forged-id",
      })
    ).rejects.toMatchObject({ code: "MAIL_SENDER_NOT_AUTHORIZED", status: 403 });
    expect(h.mailerCalls).toHaveLength(0);
  });

  it("validates recipients and deduplicates", () => {
    expect(parseRecipientList("a@example.com, A@example.com; b@example.com", 5, "to")).toEqual([
      "a@example.com",
      "b@example.com",
    ]);
    expect(() => parseRecipientList("not-an-email", 5, "to")).toThrow();
    expect(() => parseRecipientList("a@example.com,b@example.com,c@example.com", 2, "to")).toThrow();
  });

  it("enforces idempotency keys", async () => {
    const input = {
      tenantId: TENANT,
      userId: USER,
      to: "x@example.com",
      subject: "Once",
      text: "Only once",
      idempotencyKey: "order-123",
    };
    const first = await sendMail(input);
    const second = await sendMail(input);
    expect(first.idempotentReplay).toBeUndefined();
    expect(second.idempotentReplay).toBe(true);
    expect(second.deliveryId).toBe(first.deliveryId);
    expect(h.mailerCalls).toHaveLength(1);
  });

  it("enforces the tenant daily quota", async () => {
    h.settingsStore.set(`TENANT:${TENANT}`, { "mail.tenant_settings": { dailyQuota: 1 } });
    await sendMail({ tenantId: TENANT, userId: USER, to: "a@example.com", subject: "One", text: "one" });
    await expect(
      sendMail({ tenantId: TENANT, userId: USER, to: "b@example.com", subject: "Two", text: "two" })
    ).rejects.toMatchObject({ code: "MAIL_QUOTA_EXCEEDED", status: 429 });
    expect(h.mailerCalls).toHaveLength(1);
  });

  it("records provider failure and supports retry on the same delivery record", async () => {
    h.setMailerResult({ success: false, error: "550 relay denied" });
    let failedId = "";
    try {
      await sendMail({ tenantId: TENANT, userId: USER, to: "x@example.com", subject: "Fail", text: "body" });
    } catch (err: any) {
      expect(err).toBeInstanceOf(MailDeliveryError);
      expect(err.code).toBe("MAIL_DELIVERY_FAILED");
      failedId = err.details.deliveryId;
    }
    expect(failedId).toBeTruthy();
    expect(h.outbox[0].status).toBe("FAILED");
    expect(h.outbox[0].error).toContain("550 relay denied");

    h.setMailerResult({ success: true, messageId: "retry-msg-1" });
    const retried = await retryMailDelivery({
      tenantId: TENANT,
      deliveryId: failedId,
      userId: USER,
      roles: [],
    });
    expect(retried.deliveryId).toBe(failedId);
    expect(h.outbox).toHaveLength(1);
    expect(h.outbox[0].status).toBe("SENT");
    expect(h.outbox[0].retryCount).toBe(1);
  });

  it("rejects malformed outbound HTML active content and renders templates", async () => {
    const cleaned = sanitizeOutboundHtml(
      '<div onclick="steal()">Hi<script>alert(1)</script><a href="javascript:alert(1)">x</a></div>'
    );
    expect(cleaned).not.toContain("<script");
    expect(cleaned).not.toContain("onclick");
    expect(cleaned).not.toContain("javascript:");

    await expect(
      resolveMailTemplateContent(TENANT, { templateId: "does-not-exist" })
    ).rejects.toMatchObject({ code: "MAIL_TEMPLATE_NOT_FOUND" });

    const tpl = await resolveMailTemplateContent(TENANT, {
      templateId: "calendar-event-notification",
      templateVariables: { recipientName: "Ada", eventTitle: "Kickoff" },
    });
    expect(tpl.source).toBe("system");
    expect(tpl.subject).toContain("Kickoff");
  });
});
