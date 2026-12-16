import { describe, it, expect, vi, beforeEach } from "vitest";
import net from "net";

const { mockDb } = vi.hoisted(() => {
  const settings = new Map<string, any>();
  const addons = new Map<string, any>([
    [
      "icloud-mail",
      {
        id: "addon-icloud-1",
        slug: "icloud-mail",
        name: "iCloud Mail",
        category: "Integrations",
        status: "coming_soon",
        tagline: "Pre-Booking (Coming Soon)",
        description: "Pre-Booking (Coming Soon)",
        icon: "/addons-icons/ICloud.svg",
        features: [],
      },
    ],
  ]);

  const rawPrisma = {
    setting: {
      findMany: vi.fn(async ({ where }: any = {}) => {
        return Array.from(settings.values()).filter((s) => {
          if (where?.scope && s.scope !== where.scope) return false;
          if (where?.scopeId && s.scopeId !== where.scopeId) return false;
          if (where?.group && s.group !== where.group) return false;
          return true;
        });
      }),
      upsert: vi.fn(async ({ where, update, create }: any) => {
        const k = where?.scope_scopeId_key;
        const mapKey = `${k.scope}:${k.scopeId}:${k.key}`;
        const existing = settings.get(mapKey);
        if (existing) {
          const updated = { ...existing, ...update };
          settings.set(mapKey, updated);
          return updated;
        }
        const created = { id: `set-${settings.size + 1}`, ...create };
        settings.set(mapKey, created);
        return created;
      }),
    },
    addon: {
      findUnique: vi.fn(async ({ where }: any) => {
        const slug = String(where?.slug || "");
        const row = addons.get(slug);
        return row ? { ...row } : null;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const [slug, row] of addons.entries()) {
          if (row.id === where?.id || slug === where?.slug) {
            const next = { ...row, ...data };
            addons.set(slug, next);
            return { ...next };
          }
        }
        throw new Error("Addon not found");
      }),
    },
  };

  return {
    mockDb: { settings, addons, rawPrisma },
  };
});

vi.mock("../prisma", () => ({
  rawPrisma: mockDb.rawPrisma,
  prisma: mockDb.rawPrisma,
}));

vi.mock("../services/email/user-email-crypto.service", async () => {
  const actual = await vi.importActual<typeof import("../services/email/user-email-crypto.service")>(
    "../services/email/user-email-crypto.service"
  );
  return {
    ...actual,
    // Allow ephemeral localhost test sockets inside unit tests without weakening TLS verification
    validateHostForSsrf: vi.fn(async (host: string) => {
      if (!host) throw new Error("Host is required");
    }),
  };
});

vi.mock("../seeds/canonical-133-addons.seed", () => ({
  syncCanonical133Addons: vi.fn(async () => ({ createdCount: 0, updatedCount: 0 })),
}));

import {
  getSanitizedIcloudMailConfig,
  getPublicIcloudMailAvailability,
  saveIcloudMailConfig,
  testIcloudMailConnection,
  setIcloudMailPublishStatus,
} from "../services/email/icloud-mail-config.service";

describe("iCloud Mail Super Admin Configuration, Testing & Publishing", () => {
  beforeEach(() => {
    mockDb.settings.clear();
    mockDb.addons.set("icloud-mail", {
      id: "addon-icloud-1",
      slug: "icloud-mail",
      name: "iCloud Mail",
      category: "Integrations",
      status: "coming_soon",
      tagline: "Pre-Booking (Coming Soon)",
      description: "Pre-Booking (Coming Soon)",
      icon: "/addons-icons/ICloud.svg",
      features: [],
    });
  });

  it("defaults to Pre-Booking (coming_soon) until Super Admin publishes it", async () => {
    const initial = await getSanitizedIcloudMailConfig();
    expect(initial.published).toBe(false);
    expect(initial.comingSoon).toBe(true);
    expect(initial.ready).toBe(false);
    expect(initial.incomingHost).toBe("imap.mail.me.com");
    expect(initial.incomingPort).toBe(993);
    expect(initial.smtpHost).toBe("smtp.mail.me.com");
    expect(initial.smtpPort).toBe(587);
  });

  it("saves Super Admin server config and encrypts optional test App-Specific Password", async () => {
    const saved = await saveIcloudMailConfig(
      {
        enabled: true,
        incomingProtocol: "IMAP",
        incomingHost: "imap.mail.me.com",
        incomingPort: 993,
        incomingSecurity: "SSL/TLS",
        smtpHost: "smtp.mail.me.com",
        smtpPort: 587,
        smtpSecurity: "STARTTLS",
        testEmail: "admin@icloud.com",
        testAppPassword: "abcd-efgh-ijkl-mnop",
      },
      "super-admin-1"
    );

    expect(saved.enabled).toBe(true);
    expect(saved.configured).toBe(true);
    expect(saved.testEmail).toBe("admin@icloud.com");
    expect(saved.hasTestAppPassword).toBe(true);
    // Still comingSoon until explicitly published
    expect(saved.published).toBe(false);

    const rawSecret = mockDb.settings.get("PLATFORM:PLATFORM:icloud_mail.test_app_password");
    expect(rawSecret?.isSecret).toBe(true);
    expect(rawSecret?.valueJson?.ciphertext).toBeTruthy();
    expect(JSON.stringify(rawSecret?.valueJson)).not.toContain("abcd-efgh-ijkl-mnop");
  });

  it("rejects mismatched single-field credentials during connection test", async () => {
    const res = await testIcloudMailConnection(
      {
        testEmail: "only-email@icloud.com",
        testAppPassword: "",
      },
      "super-admin-1"
    );

    expect(res.ok).toBe(false);
    expect(res.message).toMatch(/Provide both an Apple ID email and an App-Specific Password/i);
  });

  it("publishes iCloud Mail live and updates public availability and Addon status atomically", async () => {
    const published = await setIcloudMailPublishStatus(true, "super-admin-1");
    expect(published.published).toBe(true);
    expect(published.comingSoon).toBe(false);
    expect(published.addonStatus).toBe("active");
    expect(published.enabled).toBe(true);
    expect(published.ready).toBe(true);

    const publicAvail = await getPublicIcloudMailAvailability();
    expect(publicAvail.published).toBe(true);
    expect(publicAvail.comingSoon).toBe(false);
    expect(publicAvail.ready).toBe(true);
    expect(mockDb.addons.get("icloud-mail")?.status).toBe("active");

    const unpublished = await setIcloudMailPublishStatus(false, "super-admin-1");
    expect(unpublished.published).toBe(false);
    expect(unpublished.comingSoon).toBe(true);
    expect(unpublished.addonStatus).toBe("coming_soon");
  });

  it("verifies IMAP banner + SMTP banner in probe mode against reachable sockets", async () => {
    const imapServer = net.createServer((sock) => {
      sock.write("* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN] Apple iCloud IMAP ready\r\n");
    });
    const smtpServer = net.createServer((sock) => {
      sock.write("220 smtp.mail.me.com ESMTP ready\r\n");
    });

    await new Promise<void>((resolve) => imapServer.listen(0, "127.0.0.1", resolve));
    await new Promise<void>((resolve) => smtpServer.listen(0, "127.0.0.1", resolve));
    const imapPort = (imapServer.address() as net.AddressInfo).port;
    const smtpPort = (smtpServer.address() as net.AddressInfo).port;

    try {
      const testRes = await testIcloudMailConnection(
        {
          incomingProtocol: "IMAP",
          incomingHost: "127.0.0.1",
          incomingPort: imapPort,
          incomingSecurity: "STARTTLS",
          smtpHost: "127.0.0.1",
          smtpPort,
          smtpSecurity: "NONE",
          testEmail: "",
          testAppPassword: "",
        },
        "super-admin-1"
      );

      expect(testRes.ok).toBe(true);
      expect(testRes.authenticated).toBe(false);
      expect(testRes.message).toMatch(/Strict TLS verified/i);
    } finally {
      imapServer.close();
      smtpServer.close();
    }
  });
});
