import { describe, it, expect, vi, afterEach } from "vitest";
import {
  parseMailSearchQuery,
  classifyMessageCategory,
  parseIcsEvent,
  detectCalendarInviteInEmail,
  MailRulesService,
} from "../services/email/mail-rules-and-search.service";
import { MailOAuthService } from "../services/email/mail-oauth.service";
import { isAdminUser } from "../routes/projects-workspace.routes";
import { MailCacheService, normalizeCanonicalFolderKey } from "../services/email/mail-cache.service";
import { rawPrisma } from "../prisma";

describe("Mail Search Operators & Classification", () => {
  it("parses Gmail/Outlook search operators cleanly while preserving free text", () => {
    const parsed = parseMailSearchQuery(
      'from:payroll@masterhrms.com to:hr@masterhrms.com subject:"Q4 Tax" has:attachment is:unread is:starred is:important label:Finance after:2026-12-01 before:2026-12-31 filename:payslip.pdf bonus'
    );
    expect(parsed.from).toBe("payroll@masterhrms.com");
    expect(parsed.to).toBe("hr@masterhrms.com");
    expect(parsed.subject).toBe("Q4 Tax");
    expect(parsed.hasAttachment).toBe(true);
    expect(parsed.isUnread).toBe(true);
    expect(parsed.isStarred).toBe(true);
    expect(parsed.isImportant).toBe(true);
    expect(parsed.label).toBe("Finance");
    expect(parsed.filename).toBe("payslip.pdf");
    expect(parsed.afterDate?.toISOString().startsWith("2026-12-01")).toBe(true);
    expect(parsed.beforeDate?.toISOString().startsWith("2026-12-31")).toBe(true);
    expect(parsed.freeText).toBe("bonus");
  });

  it("classifies emails into primary, updates, and promotions categories", () => {
    expect(
      classifyMessageCategory({
        from: "deals@store.com",
        subject: "50% Off Discount Coupon — Unsubscribe anytime",
      })
    ).toBe("promotions");

    expect(
      classifyMessageCategory({
        from: "noreply@razorpay.com",
        subject: "Invoice #85214 Payment Receipt",
      })
    ).toBe("updates");

    expect(
      classifyMessageCategory({
        from: "manager@company.com",
        subject: "Project review tomorrow morning",
      })
    ).toBe("primary");
  });

  it("detects calendar meeting invites from .ics attachments and meeting URLs", () => {
    const icsInvite = detectCalendarInviteInEmail({
      subject: "Invitation: Sprint Review",
      attachments: [{ filename: "invite.ics", contentType: "text/calendar" }],
    });
    expect(icsInvite.detected).toBe(true);
    expect(icsInvite.title).toBe("Sprint Review");

    const meetInvite = detectCalendarInviteInEmail({
      subject: "Interview Call",
      text: "Join here: https://meet.google.com/abc-defg-hij",
    });
    expect(meetInvite.detected).toBe(true);
    expect(meetInvite.meetingLink).toBe("https://meet.google.com/abc-defg-hij");

    const plainMail = detectCalendarInviteInEmail({
      subject: "Monthly newsletter",
      text: "Here are the product updates for this week.",
    });
    expect(plainMail.detected).toBe(false);
  });

  it("normalizes canonical virtual and provider folder names consistently", () => {
    expect(normalizeCanonicalFolderKey("[Gmail]/Sent Mail")).toBe("Sent");
    expect(normalizeCanonicalFolderKey("JunkEmail")).toBe("Spam");
    expect(normalizeCanonicalFolderKey("DeletedItems")).toBe("Trash");
    expect(normalizeCanonicalFolderKey("snoozed")).toBe("Snoozed");
    expect(normalizeCanonicalFolderKey("all_mail")).toBe("All");
  });
});

describe("Mail Rules & Cache Operations", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("evaluates blocked senders and custom filter rules safely inside tenant scope", async () => {
    const updateCalls: any[] = [];
    const ruleUpdateCalls: any[] = [];

    const accMock = {
      findFirst: vi.fn().mockResolvedValue({
        id: "acc-1",
        blockedSendersJson: ["spam@badactor.test"],
        mutedThreadsJson: ["conv-muted"],
      }),
    };
    const msgMock = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "m1",
          externalMessageId: "uid-1",
          fromAddress: "spam@badactor.test",
          fromFormatted: "Spam <spam@badactor.test>",
          subject: "Win prize",
          snippet: "Click now",
          conversationId: "conv-1",
          labelsJson: [],
          hasAttachments: false,
        },
        {
          id: "m2",
          externalMessageId: "uid-2",
          fromAddress: "boss@company.com",
          fromFormatted: "Boss <boss@company.com>",
          subject: "Quarterly Budget",
          snippet: "Please review",
          conversationId: "conv-2",
          labelsJson: [],
          hasAttachments: true,
        },
      ]),
      update: vi.fn().mockImplementation(async (arg: any) => {
        updateCalls.push(arg);
        return {};
      }),
    };
    const ruleMock = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "rule-1",
          name: "Important Budget",
          isActive: true,
          conditions: { subject: "Budget", hasAttachment: true },
          actions: { applyLabel: "Finance", markImportant: true },
        },
      ]),
      update: vi.fn().mockImplementation(async (arg: any) => {
        ruleUpdateCalls.push(arg);
        return {};
      }),
    };

    const origAcc = (rawPrisma as any).userEmailAccount;
    const origMsg = (rawPrisma as any).userEmailMessage;
    const origRule = (rawPrisma as any).userEmailRule;
    try {
      (rawPrisma as any).userEmailAccount = accMock;
      (rawPrisma as any).userEmailMessage = msgMock;
      (rawPrisma as any).userEmailRule = ruleMock;

      const result = await MailRulesService.evaluateForAccountMessages({
        accountId: "acc-1",
        tenantId: "t-1",
        userId: "u-1",
      });

      expect(result.evaluated).toBe(2);
      expect(result.matched).toBe(2);
      expect(updateCalls).toHaveLength(2);
      expect(updateCalls[0].data.folderKey).toBe("Spam");
      expect(updateCalls[1].data.isImportant).toBe(true);
      expect(updateCalls[1].data.labelsJson).toContain("Finance");
      expect(ruleUpdateCalls).toHaveLength(1);
    } finally {
      (rawPrisma as any).userEmailAccount = origAcc;
      (rawPrisma as any).userEmailMessage = origMsg;
      (rawPrisma as any).userEmailRule = origRule;
    }
  });

  it("applies local DB cache label and snooze mutations cleanly", async () => {
    const origMsg = (rawPrisma as any).userEmailMessage;
    const updates: any[] = [];
    try {
      (rawPrisma as any).userEmailMessage = {
        findMany: vi.fn().mockResolvedValue([
          { id: "m-10", folderKey: "INBOX", labelsJson: ["Projects"] },
        ]),
        update: vi.fn().mockImplementation(async (arg: any) => {
          updates.push(arg);
          return {};
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      };

      await MailCacheService.applyLocalMutation({
        accountId: "acc-1",
        tenantId: "t-1",
        userId: "u-1",
        uids: ["10"],
        action: "apply_label",
        label: "Urgent",
      });
      expect(updates[0].data.labelsJson).toEqual(["Projects", "Urgent"]);

      await MailCacheService.applyLocalMutation({
        accountId: "acc-1",
        tenantId: "t-1",
        userId: "u-1",
        uids: ["10"],
        action: "snooze",
        snoozedUntil: "2026-12-20T09:00:00.000Z",
      });
      expect(updates[1].data.folderKey).toBe("Snoozed");
      expect(updates[1].data.preSnoozeFolderKey).toBe("INBOX");
    } finally {
      (rawPrisma as any).userEmailMessage = origMsg;
    }
  });
});

describe("Mail Ecosystem Integration Contracts (ICS, Signatures, Project Roles)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("parses RFC 5545 folded VEVENT .ics invites accurately", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "METHOD:REQUEST",
      "BEGIN:VEVENT",
      "UID:evt-123@masterhrms.com",
      "SUMMARY:Q4 Architecture ",
      " Review Sync",
      "DTSTART:20261220T100000Z",
      "DTEND:20261220T110000Z",
      "ORGANIZER:mailto:lead@masterhrms.com",
      "ATTENDEE:mailto:dev@masterhrms.com",
      "LOCATION:https://meet.google.com/abc-defg-hij",
      "DESCRIPTION:Agenda line 1\\nAgenda line 2",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const parsed = parseIcsEvent(ics);
    expect(parsed?.title).toBe("Q4 Architecture Review Sync");
    expect(parsed?.startDate).toBe("2026-12-20T10:00:00.000Z");
    expect(parsed?.endDate).toBe("2026-12-20T11:00:00.000Z");
    expect(parsed?.organizer).toBe("lead@masterhrms.com");
    expect(parsed?.attendees).toEqual(["dev@masterhrms.com"]);
    expect(parsed?.meetingLink).toBe("https://meet.google.com/abc-defg-hij");

    const detected = detectCalendarInviteInEmail({ subject: "Invitation: Sync", icsText: ics });
    expect(detected.detected).toBe(true);
    expect(detected.source).toBe("ics");
    expect(detected.method).toBe("REQUEST");
    expect(detected.uid).toBe("evt-123@masterhrms.com");
  });

  it("enforces honest provider signature discovery across Gmail, Microsoft Graph, and IMAP", async () => {
    const imapRes = await MailOAuthService.fetchProviderSignatures({ protocol: "IMAP", email: "user@corp.com" }, null);
    expect(imapRes.supported).toBe(false);
    expect(imapRes.signatures).toHaveLength(0);

    const msRes = await MailOAuthService.fetchProviderSignatures(
      { email: "user@outlook.com" },
      { v: 1, provider: "microsoft", accessToken: "tok", expiresAt: Date.now() + 60000 }
    );
    expect(msRes.supported).toBe(false);
    expect(msRes.reason).toContain("mailboxSettings");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          sendAs: [
            {
              sendAsEmail: "alex@gmail.com",
              displayName: "Alex Work",
              signature: "<div>Regards,<br/>Alex</div>",
              isPrimary: true,
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    const gmailRes = await MailOAuthService.fetchProviderSignatures(
      { email: "alex@gmail.com" },
      { v: 1, provider: "google", accessToken: "gtok", expiresAt: Date.now() + 60000 }
    );
    expect(gmailRes.supported).toBe(true);
    expect(gmailRes.signatures).toHaveLength(1);
    expect(gmailRes.signatures[0].htmlBody).toContain("Alex");
  });

  it("grants Project Manager and tenant-scoped Projects callers admin visibility while restricting plain employees", () => {
    expect(isAdminUser({ user: { roles: ["project_manager"] } } as any)).toBe(true);
    expect(
      isAdminUser({ user: { roles: ["employee"], permissionScopes: { projects: "tenant" } } } as any)
    ).toBe(true);
    expect(
      isAdminUser({ user: { roles: ["employee"], permissionScopes: { projects: "assigned" } } } as any)
    ).toBe(false);
  });
});
