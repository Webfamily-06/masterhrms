import { describe, it, expect, beforeEach, vi } from "vitest";
import express from "express";
import http from "http";

const h = vi.hoisted(() => {
  const settingsMap = new Map<string, any>();
  const accounts: any[] = [];
  const tenantAddons: any[] = [];
  const outbox: any[] = [];
  const profiles: any[] = [];
  const payslips: any[] = [];
  const payslipLogs: any[] = [];
  const sales: any[] = [];
  const audits: any[] = [];
  let actor: any = {
    userId: "user-1",
    id: "user-1",
    email: "alice@tenant-a.test",
    tenantId: "tenant-1",
    roles: ["tenant_admin"],
    permissions: ["email.send", "email.manage", "finance.invoices.view"],
    deniedPermissions: [],
  };
  let mailerSendResult: any = { success: true, messageId: "mock-msg-id" };
  const capturedSendMails: any[] = [];

  const mockPrisma: any = {
    tenant: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === "tenant-1" ? { id: "tenant-1", name: "Acme Tenant", slug: "acme", currency: "INR" } : null
      ),
    },
    profile: {
      findMany: vi.fn(async ({ where }: any) => {
        const ids: string[] | undefined = where?.userId?.in;
        return profiles.filter((p) => p.tenantId === where?.tenantId && (!ids || ids.includes(p.userId)));
      }),
    },
    userRoleAssignment: { findMany: vi.fn(async () => []) },
    employee: { findMany: vi.fn(async () => []) },
    tenantAddon: {
      findMany: vi.fn(async ({ where }: any) =>
        tenantAddons.filter(
          (ta) => ta.tenantId === where?.tenantId && (!where?.status || ta.status === where.status)
        )
      ),
    },
    userEmailAccount: {
      findMany: vi.fn(async ({ where }: any) =>
        accounts.filter((a) => (!where?.tenantId || a.tenantId === where.tenantId) && (!where?.userId || a.userId === where.userId))
      ),
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          accounts.find((a) => {
            if (where?.id && a.id !== where.id) return false;
            if (where?.tenantId && a.tenantId !== where.tenantId) return false;
            if (where?.userId && a.userId !== where.userId) return false;
            if (where?.email && String(a.email).toLowerCase() !== String(where.email).toLowerCase()) return false;
            return true;
          }) || null
        );
      }),
      create: vi.fn(async ({ data }: any) => {
        const created = { id: `acc-${accounts.length + 1}`, ...data };
        accounts.push(created);
        return created;
      }),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    outboxEvent: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.id) return outbox.find((o) => o.id === where.id && (!where.tenantId || o.tenantId === where.tenantId)) || null;
        if (where?.eventId) return outbox.find((o) => o.eventId === where.eventId && (!where.tenantId || o.tenantId === where.tenantId)) || null;
        return null;
      }),
      findMany: vi.fn(async () => outbox),
      count: vi.fn(async () => outbox.length),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `del-${outbox.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...data };
        outbox.push(rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = outbox.find((o) => o.id === where.id);
        if (row) Object.assign(row, data);
        return row;
      }),
    },
    payslip: {
      findFirst: vi.fn(async ({ where }: any) => payslips.find((p) => p.id === where?.id && p.tenantId === where?.tenantId) || null),
      findMany: vi.fn(async () => payslips),
      update: vi.fn(async ({ where, data }: any) => {
        const p = payslips.find((x) => x.id === where?.id);
        if (p) Object.assign(p, data);
        return p;
      }),
    },
    payslipDeliveryLog: {
      create: vi.fn(async ({ data }: any) => {
        const l = { id: `plog-${payslipLogs.length + 1}`, ...data };
        payslipLogs.push(l);
        return l;
      }),
    },
    sale: {
      findFirst: vi.fn(async ({ where }: any) => sales.find((s) => s.tenantId === where?.tenantId && (s.id === where?.OR?.[0]?.id || s.invoiceNo === where?.OR?.[1]?.invoiceNo)) || null),
    },
    cmsPage: {
      findUnique: vi.fn(async () => null),
    },
  };

  return {
    settingsMap,
    accounts,
    tenantAddons,
    outbox,
    profiles,
    payslips,
    payslipLogs,
    sales,
    audits,
    mockPrisma,
    getActor: () => actor,
    setActor: (next: any) => {
      actor = next;
    },
    getMailerResult: () => mailerSendResult,
    setMailerResult: (r: any) => {
      mailerSendResult = r;
    },
    capturedSendMails,
    reset() {
      settingsMap.clear();
      accounts.length = 0;
      tenantAddons.length = 0;
      outbox.length = 0;
      profiles.length = 0;
      payslips.length = 0;
      payslipLogs.length = 0;
      sales.length = 0;
      audits.length = 0;
      capturedSendMails.length = 0;
      mailerSendResult = { success: true, messageId: "mock-msg-id" };
      actor = {
        userId: "user-1",
        id: "user-1",
        email: "alice@tenant-a.test",
        tenantId: "tenant-1",
        roles: ["tenant_admin"],
        permissions: ["email.send", "email.manage", "finance.invoices.view"],
        deniedPermissions: [],
      };
    },
  };
});

vi.mock("../prisma", () => ({
  prisma: h.mockPrisma,
  rawPrisma: h.mockPrisma,
}));

vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => h.mockPrisma,
}));

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = h.getActor();
    req.tenantId = h.getActor().tenantId;
    next();
  },
  requirePermission: () => (_req: any, _res: any, next: any) => next(),
  requireSuperAdmin: (req: any, res: any, next: any) => {
    if (!req.user?.roles?.includes("super_admin")) {
      return res.status(403).json({ error: "Forbidden: Super Admin required" });
    }
    next();
  },
  getUserEffectivePermissions: vi.fn(async () => h.getActor().permissions || []),
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    if (!req.tenantId && req.user?.tenantId) req.tenantId = req.user.tenantId;
    next();
  },
}));

vi.mock("../middleware/entitlements", () => ({
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  checkTenantEntitlement: vi.fn(async (tenantId: string, key: string) => {
    const ok = h.tenantAddons.some(
      (ta: any) => ta.tenantId === tenantId && ta.status === "ACTIVE" && ta.addon?.slug === key
    );
    return ok
      ? { entitled: true, type: "addon", key, source: "addon", status: "active" }
      : { entitled: false, type: "addon", key, status: "not_installed", reason: `Add-on '${key}' is not installed.` };
  }),
}));

vi.mock("../middleware/hr-rbac.middleware", () => ({
  requireHrOrAdmin: () => (_req: any, _res: any, next: any) => next(),
  isHrOrAdminUser: () => true,
}));

vi.mock("../services/settings/settings.service", () => ({
  SettingsService: {
    get: vi.fn(async (scope: string, scopeId: string | null, key: string) => h.settingsMap.get(`${scope}:${scopeId || "PLATFORM"}:${key}`) ?? null),
    set: vi.fn(async (scope: string, scopeId: string | null, key: string, value: any) => {
      h.settingsMap.set(`${scope}:${scopeId || "PLATFORM"}:${key}`, value);
    }),
    getGroup: vi.fn(async (scope: string, scopeId: string | null, group: string) => {
      const storeKey = `${scope}:${scopeId || "PLATFORM"}:${group}`;
      const existing = h.settingsMap.get(storeKey);
      if (existing) {
        return { values: { ...existing }, mediaUrls: {}, sources: {} };
      }
      if (group === "email" && scope === "PLATFORM") {
        return {
          values: {
            "email.provider_type": "smtp",
            "email.smtp_host": "smtp.masterhrms.test",
            "email.smtp_port": 587,
            "email.smtp_user": "platform@masterhrms.test",
            "email.smtp_pass": "secret",
            "email.from_email": "platform@masterhrms.test",
            "email.from_name": "MasterHRMS Mail",
          },
          mediaUrls: {},
          sources: {},
        };
      }
      return { values: {}, mediaUrls: {}, sources: {} };
    }),
    setGroup: vi.fn(async (scope: string, scopeId: string | null, group: string, values: Record<string, any>) => {
      const storeKey = `${scope}:${scopeId || "PLATFORM"}:${group}`;
      const prev = h.settingsMap.get(storeKey) || {};
      h.settingsMap.set(storeKey, { ...prev, ...values });
      return { success: true, version: 1, values };
    }),
  },
}));

vi.mock("../services/factories/mailer.factory", () => ({
  MailerFactory: {
    sendMail: vi.fn(async (opts: any) => {
      h.capturedSendMails.push(opts);
      const r = h.getMailerResult();
      if (r instanceof Error) throw r;
      return r;
    }),
  },
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    log: vi.fn(async (entry: any) => {
      h.audits.push(entry);
    }),
    logMutation: vi.fn(async () => {}),
  },
}));

vi.mock("../services/email/user-email-crypto.service", async () => {
  const actual = await vi.importActual<any>("../services/email/user-email-crypto.service");
  return {
    ...actual,
    validateHostForSsrf: vi.fn(async () => ({ valid: true })),
  };
});

vi.mock("../services/invoice-template.service", () => ({
  VALID_INVOICE_TEMPLATE_IDS: ["modern"],
  VALID_RECEIPT_TEMPLATE_IDS: ["modern"],
  getTenantTemplateSettings: vi.fn(async () => ({
    config: { invoiceTemplateId: "modern", defaultNotes: "", defaultTerms: "" },
    organization: { name: "Acme Tenant", currency: "INR" },
  })),
  generateThemedInvoicePdf: vi.fn(async () => Buffer.from("%PDF-1.4\n%MockInvoice\n")),
  saveTenantTemplateSettings: vi.fn(async () => {}),
}));

vi.mock("../routes/hr-payroll.routes", () => ({
  generatePayslipPdfBuffer: vi.fn(async () => ({
    buffer: Buffer.from("%PDF-1.4\n%MockPayslip\n"),
    fileName: "Payslip_EMP001.pdf",
  })),
}));

import { mailRouter } from "../routes/mail.routes";
import { userEmailAccountsRouter } from "../routes/user-email-accounts.routes";
import { invoicesRouter } from "../routes/invoices.routes";
import { sendMail } from "../services/email/mail-delivery.service";
import { listAvailableSenders, resolveSenderForSend } from "../services/email/mail-sender-routing.service";
import { PaydeskPayrollService } from "../services/paydesk-payroll.service";
import { ConferencingInvitationService } from "../services/video-conferencing/conferencing-invitation.service";
import { encryptEmailSecret } from "../services/email/user-email-crypto.service";
import { MailDeliveryError } from "../services/email/mail-hybrid.types";

async function reqJson(app: express.Express, method: string, path: string, body?: any) {
  return new Promise<{ status: number; data: any }>((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", async () => {
      try {
        const addr = server.address() as any;
        const r = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
          method,
          headers: { "Content-Type": "application/json" },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const data = await r.json().catch(() => null);
        resolve({ status: r.status, data });
      } catch (e) {
        reject(e);
      } finally {
        server.close();
      }
    });
  });
}

describe("Hybrid Mail — Route Security, Cipher Health & Module Coverage", () => {
  const app = express();
  app.use(express.json());
  app.use("/api/mail", mailRouter);
  app.use("/api/user/email-accounts", userEmailAccountsRouter);
  app.use("/api/invoices", invoicesRouter);

  beforeEach(() => {
    h.reset();
    vi.clearAllMocks();
  });

  it("enforces explicit DENY precedence on /api/mail/send and /api/mail/tenant-settings even for tenant_admin", async () => {
    h.setActor({
      userId: "user-1",
      id: "user-1",
      email: "admin@tenant-a.test",
      tenantId: "tenant-1",
      roles: ["tenant_admin"],
      permissions: ["email.send", "email.manage"],
      deniedPermissions: ["email.send"],
    });

    const denySend = await reqJson(app, "POST", "/api/mail/send", {
      to: ["client@example.com"],
      subject: "Blocked by DENY",
      text: "Hello",
    });
    expect(denySend.status).toBe(403);
    expect(denySend.data.code).toBe("MAIL_SEND_FORBIDDEN");

    h.setActor({
      userId: "user-1",
      id: "user-1",
      email: "admin@tenant-a.test",
      tenantId: "tenant-1",
      roles: ["tenant_admin"],
      permissions: ["email.manage"],
      deniedPermissions: ["email.manage"],
    });

    const denyAdmin = await reqJson(app, "GET", "/api/mail/tenant-settings");
    expect(denyAdmin.status).toBe(403);
    expect(denyAdmin.data.code).toBe("MAIL_ADMIN_FORBIDDEN");
  });

  it("rejects duplicate mailbox connection with HTTP 409", async () => {
    h.tenantAddons.push({ tenantId: "tenant-1", status: "ACTIVE", addon: { slug: "email-box" } });
    h.accounts.push({
      id: "acc-existing",
      userId: "user-1",
      tenantId: "tenant-1",
      email: "sales@acme.test",
      provider: "imap",
      status: "CONNECTED",
    });

    const res = await reqJson(app, "POST", "/api/user/email-accounts", {
      providerKey: "manual_imap",
      email: "Sales@Acme.test",
      incomingHost: "mail.custom-company.test",
      incomingPort: 993,
      incomingPassword: "pw1",
      smtpHost: "smtp.custom-company.test",
      smtpPort: 465,
      smtpPassword: "pw2",
    });
    expect(res.status).toBe(409);
    expect(res.data.code).toBe("MAIL_ACCOUNT_ALREADY_EXISTS");
  });

  it("validates shared mailbox authorizedUserIds belong to active tenant and rejects foreign users", async () => {
    h.tenantAddons.push({ tenantId: "tenant-1", status: "ACTIVE", addon: { slug: "email-box" } });
    h.accounts.push({
      id: "acc-1",
      userId: "user-1",
      tenantId: "tenant-1",
      email: "shared@custom-company.test",
      provider: "imap",
      status: "CONNECTED",
    });
    h.profiles.push({ userId: "user-1", tenantId: "tenant-1", fullName: "Alice", email: "alice@acme.test" });

    const invalidRes = await reqJson(app, "PUT", "/api/mail/shared-mailboxes", {
      sharedMailboxes: [
        {
          id: "mb-1",
          accountId: "acc-1",
          email: "shared@custom-company.test",
          authorizedUserIds: ["foreign-tenant-user"],
          authorizedRoles: [],
          enabled: true,
        },
      ],
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.data.code).toBe("INVALID_SHARED_MAILBOX_USER");

    const validRes = await reqJson(app, "PUT", "/api/mail/shared-mailboxes", {
      sharedMailboxes: [
        {
          id: "mb-1",
          accountId: "acc-1",
          email: "shared@custom-company.test",
          authorizedUserIds: ["user-1"],
          authorizedRoles: [],
          enabled: true,
        },
      ],
    });
    expect(validRes.status).toBe(200);

    // Non-authorized user cannot use shared mailbox
    h.setActor({
      userId: "user-other",
      id: "user-other",
      email: "bob@acme.test",
      tenantId: "tenant-1",
      roles: ["employee"],
      permissions: ["email.send"],
      deniedPermissions: [],
    });
    const unauthSend = await reqJson(app, "POST", "/api/mail/send", {
      to: ["client@example.com"],
      subject: "Attempt shared",
      text: "Body",
      requestedSenderId: "shared:mb-1",
      sourceModule: "crm",
    });
    expect(unauthSend.status).toBe(403);
    expect(unauthSend.data.code).toBe("MAIL_SENDER_NOT_AUTHORIZED");
  });

  it("enforces attachment count (max 5) and total size limits (20 MB)", async () => {
    const sixFiles = Array.from({ length: 6 }, (_, i) => ({
      filename: `f${i}.txt`,
      content: Buffer.from("hi"),
      contentType: "text/plain",
    }));
    await expect(
      sendMail({
        tenantId: "tenant-1",
        to: "dest@example.com",
        subject: "Too many",
        text: "Body",
        attachments: sixFiles,
      })
    ).rejects.toMatchObject({ code: "ATTACHMENT_LIMIT_EXCEEDED" });

    const singleOversized = [{ filename: "huge.bin", content: Buffer.alloc(16 * 1024 * 1024), contentType: "application/octet-stream" }];
    await expect(
      sendMail({
        tenantId: "tenant-1",
        to: "dest@example.com",
        subject: "Single too large",
        text: "Body",
        attachments: singleOversized,
      })
    ).rejects.toMatchObject({ code: "ATTACHMENT_TOO_LARGE" });

    const twoCumulativeOversized = [
      { filename: "part1.bin", content: Buffer.alloc(12 * 1024 * 1024), contentType: "application/octet-stream" },
      { filename: "part2.bin", content: Buffer.alloc(12 * 1024 * 1024), contentType: "application/octet-stream" },
    ];
    await expect(
      sendMail({
        tenantId: "tenant-1",
        to: "dest@example.com",
        subject: "Cumulative too large",
        text: "Body",
        attachments: twoCumulativeOversized,
      })
    ).rejects.toMatchObject({ code: "ATTACHMENT_TOTAL_TOO_LARGE" });
  });

  it("marks undecryptable cipher accounts as REAUTH_REQUIRED / unselectable and falls back cleanly", async () => {
    h.tenantAddons.push({ tenantId: "tenant-1", status: "ACTIVE", addon: { slug: "email-box" } });
    // Encrypt using wrong key (different 32-byte Buffer)
    const wrongKey = Buffer.alloc(32, 0xaa);
    const crypto = await import("crypto");
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", wrongKey, iv);
    const ciphertext = cipher.update('{"accessToken":"bad"}', "utf8", "hex") + cipher.final("hex");
    const authTag = cipher.getAuthTag().toString("hex");

    h.accounts.push({
      id: "acc-corrupt",
      userId: "user-1",
      tenantId: "tenant-1",
      email: "broken@outlook.com",
      provider: "microsoft",
      status: "CONNECTED",
      incomingPassCipher: ciphertext,
      incomingPassIv: iv.toString("hex"),
      incomingPassAuthTag: authTag,
    });

    const listed = await listAvailableSenders({
      tenantId: "tenant-1",
      userId: "user-1",
      roles: ["tenant_admin"],
      isSuperAdmin: false,
      module: "general",
    });
    const brokenOpt = listed.senders.find((s) => s.id === "account:acc-corrupt");
    expect(brokenOpt).toBeTruthy();
    expect(brokenOpt!.selectable).toBe(false);
    expect(brokenOpt!.status).toBe("reauth_required");
    expect(listed.defaultSenderId).toBe("platform");

    // Admin API also reports REAUTH_REQUIRED cleanly
    const adminRes = await reqJson(app, "GET", "/api/mail/tenant-settings");
    expect(adminRes.status).toBe(200);
    expect(adminRes.data.connectedAccounts[0].status).toBe("REAUTH_REQUIRED");

    // Sending with fallbackToPlatform falls back instead of crashing on undecryptable key
    const resolved = await resolveSenderForSend({
      tenantId: "tenant-1",
      userId: "user-1",
      roles: ["tenant_admin"],
      isSuperAdmin: false,
      module: "general",
      requestedSenderId: "account:acc-corrupt",
      fallbackToPlatform: true,
    });
    expect(resolved.sender.id).toBe("platform");
    expect(resolved.fallbackApplied).toBe(true);
    expect(resolved.warning).toContain("could not be decrypted");
  });

  it("wires Finance Invoice email (with PDF), Confidential Payslip check, and Calendar ICS invites through sendMail", async () => {
    // 1. Finance Invoice send
    h.sales.push({
      id: "sale-1",
      tenantId: "tenant-1",
      invoiceNo: "INV-2026-0001",
      date: new Date("2026-04-01"),
      dueDate: new Date("2026-04-15"),
      customerName: "Apex Buyer",
      customer: { name: "Apex Buyer", email: "ap@apex.test" },
      warehouse: { name: "Main" },
      details: [],
      payments: [],
      subtotal: 1000,
      totalTax: 180,
      total: 1180,
      paidAmount: 0,
      paymentStatus: "unpaid",
    });

    const invRes = await reqJson(app, "POST", "/api/invoices/sale-1/send", {
      requestedSenderId: "platform",
    });
    expect(invRes.status).toBe(200);
    expect(invRes.data.success).toBe(true);
    expect(invRes.data.sender.email).toBe("platform@masterhrms.test");
    expect(h.capturedSendMails[0].attachments).toHaveLength(1);
    expect(h.capturedSendMails[0].attachments[0].filename).toBe("Invoice-INV-2026-0001.pdf");

    // 2. Payroll confidential payslip recipient enforcement + honest failure reporting
    h.payslips.push({
      id: "ps-1",
      tenantId: "tenant-1",
      payrollRunId: "run-1",
      employeeId: "emp-1",
      periodMonth: 4,
      periodYear: 2026,
      employee: { firstName: "Ravi", lastName: "Kumar", email: "ravi@tenant-a.test" },
    });

    await expect(
      PaydeskPayrollService.remindPayslip("tenant-1", "ps-1", "email", {
        recipientEmail: "attacker@external.test",
      })
    ).rejects.toMatchObject({ code: "CONFIDENTIAL_PAYSLIP_RECIPIENT", status: 403 });

    const psOk = await PaydeskPayrollService.remindPayslip("tenant-1", "ps-1", "email", {
      userId: "user-1",
      requestedSenderId: "platform",
    });
    expect(psOk.payslip.deliveryStatus).toBe("sent");
    expect(h.capturedSendMails[1].to).toEqual(["ravi@tenant-a.test"]);
    expect(h.capturedSendMails[1].attachments[0].filename).toBe("Payslip_EMP001.pdf");

    // Simulate real SMTP failure — Paydesk must record failed, NOT fake sent
    h.setMailerResult({ success: false, error: "554 SMTP quota exceeded" });
    await expect(
      PaydeskPayrollService.remindPayslip("tenant-1", "ps-1", "email", { userId: "user-1" })
    ).rejects.toMatchObject({ status: 502 });
    expect(h.payslips[0].deliveryStatus).toBe("failed");

    // 3. Video Conferencing external invite routes through Hybrid Mail + preserves security (no hostUrl)
    h.setMailerResult({ success: true, messageId: "vc-ics-1" });
    const vcRes = await ConferencingInvitationService.sendExternalInvitations({
      meeting: {
        id: "vc-1",
        tenantId: "tenant-1",
        title: "Customer Demo",
        sourceModule: "crm",
        mode: "online",
        providerId: "zoom",
        externalMeetingId: "z-123",
        roomCode: "123",
        joinUrl: "https://zoom.us/j/123",
        hostUrl: "https://zoom.us/s/123?zak=SUPER_SECRET_HOST_KEY",
        startIso: "2026-05-01T10:00:00Z",
        endIso: "2026-05-01T10:30:00Z",
        durationMinutes: 30,
        timezone: "UTC",
        status: "scheduled",
        syncStatus: "synced",
        createdByUserId: "user-1",
        internalEmployeeIds: [],
        externalInvitations: [],
        options: {},
        createdAt: "2026-04-01T00:00:00Z",
        updatedAt: "2026-04-01T00:00:00Z",
      },
      invitations: [
        {
          id: "ext-1",
          meetingRecordId: "vc-1",
          email: "guest@client.test",
          name: "Guest",
          role: "guest",
          rsvpToken: "tok123",
          deliveryStatus: "pending",
          rsvpStatus: "pending",
          sentAt: null,
          respondedAt: null,
          lastError: null,
          retryCount: 0,
        },
      ],
      kind: "invite",
      actorUserId: "user-1",
      actorEmail: "alice@tenant-a.test",
    });
    expect(vcRes[0].deliveryStatus).toBe("sent");
    const lastMail = h.capturedSendMails[h.capturedSendMails.length - 1];
    expect(lastMail.to).toEqual(["guest@client.test"]);
    expect(lastMail.attachments[0].filename).toBe("invite.ics");
    expect(lastMail.html).not.toContain("SUPER_SECRET_HOST_KEY");
  });
});
