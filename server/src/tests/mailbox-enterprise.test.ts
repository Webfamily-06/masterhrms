import { describe, it, expect } from "vitest";
import {
  buildCleanEmailHtml,
  resolveAlignedSender,
  resolveHeloDomain,
} from "../lib/email-deliverability";
import {
  decodeRfc2047Header,
  extractImapFetchLiteral,
  parseRfc822WithAttachments,
  rewriteCidUrlsInHtml,
} from "../services/email/mail-mime.helper";
import { normalizeCanonicalFolderKey } from "../services/email/mail-cache.service";

describe("Outbound Email Deliverability & DMARC Alignment", () => {
  it("aligns header From with SMTP user when domains differ and preserves Reply-To", () => {
    const res = resolveAlignedSender({
      requestedFromEmail: "support@tenant-custom.com",
      smtpUser: "mailer@masterhrms.com",
    });
    expect(res.fromEmail).toBe("mailer@masterhrms.com");
    expect(res.replyTo).toBe("support@tenant-custom.com");
  });

  it("keeps requested From when domain matches SMTP user domain", () => {
    const res = resolveAlignedSender({
      requestedFromEmail: "noreply@masterhrms.com",
      smtpUser: "smtp@masterhrms.com",
    });
    expect(res.fromEmail).toBe("noreply@masterhrms.com");
    expect(res.replyTo).toBe("noreply@masterhrms.com");
  });

  it("resolves EHLO domain and escapes HTML cleanly inside a full document", () => {
    expect(resolveHeloDomain('"MasterHRMS" <alerts@masterhrms.com>')).toBe("masterhrms.com");
    const html = buildCleanEmailHtml("<script>alert(1)</script>\nHello team");
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;<br/>Hello team");
    expect(html).not.toContain("<script>");
  });
});

describe("MIME Attachment & RFC2047 Parsing", () => {
  it("decodes UTF-8 base64 encoded RFC2047 subjects cleanly", () => {
    const raw = "=?UTF-8?B?TWFzdGVySFJNUyBJbnZvaWNlICMxMjM=?=";
    expect(decodeRfc2047Header(raw)).toBe("MasterHRMS Invoice #123");
  });

  it("extracts IMAP literal payloads byte-accurately and parses multipart attachments", async () => {
    const rawEmail = [
      "From: Payroll Team <payroll@masterhrms.com>",
      "To: employee@masterhrms.com",
      "Cc: hr@masterhrms.com",
      "Subject: =?UTF-8?B?UGF5c2xpcCBBdHRhY2hlZA==?=",
      'Content-Type: multipart/mixed; boundary="BOUNDARY123"',
      "",
      "--BOUNDARY123",
      'Content-Type: text/html; charset="utf-8"',
      "",
      '<p>Hello!</p><img src="cid:logo1@masterhrms.com" />',
      "",
      "--BOUNDARY123",
      'Content-Type: image/png; name="logo.png"',
      "Content-Transfer-Encoding: base64",
      "Content-ID: <logo1@masterhrms.com>",
      'Content-Disposition: inline; filename="logo.png"',
      "",
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "",
      "--BOUNDARY123",
      'Content-Type: application/pdf; name="payslip.pdf"',
      "Content-Transfer-Encoding: base64",
      'Content-Disposition: attachment; filename="payslip.pdf"',
      "",
      Buffer.from("%PDF-1.4\n%test").toString("base64"),
      "",
      "--BOUNDARY123--",
      "",
    ].join("\r\n");

    const imapFramed = Buffer.concat([
      Buffer.from(`* 1 FETCH (UID 42 BODY[] {${Buffer.byteLength(rawEmail, "utf8")}}\r\n`, "latin1"),
      Buffer.from(rawEmail, "utf8"),
      Buffer.from("\r\n)\r\na003 OK FETCH completed\r\n", "latin1"),
    ]);

    const extracted = extractImapFetchLiteral(imapFramed, "a003 OK");
    const parsed = await parseRfc822WithAttachments(extracted, { uid: "42" });

    expect(parsed.subject).toBe("Payslip Attached");
    expect(parsed.from).toContain("payroll@masterhrms.com");
    expect(parsed.cc).toContain("hr@masterhrms.com");
    expect(parsed.attachments.length).toBe(2);
    expect(parsed.attachments[0].isInline).toBe(true);
    expect(parsed.attachments[0].contentId).toBe("logo1@masterhrms.com");
    expect(parsed.attachments[1].filename).toBe("payslip.pdf");
    expect(parsed.attachmentPayloads[1].content.toString("utf8")).toContain("%PDF-1.4");

    expect(parsed.html).toContain("data:image/png;base64,");
    const rewritten = rewriteCidUrlsInHtml(
      '<img src="cid:logo1@masterhrms.com" />',
      parsed.attachments,
      (attId) => `/api/user/email-accounts/acc1/messages/42/attachments/${attId}?inline=1`
    );
    expect(rewritten).toContain("/api/user/email-accounts/acc1/messages/42/attachments/att-0?inline=1");
  });

  it("normalizes canonical folder names across IMAP/Gmail/Graph conventions", () => {
    expect(normalizeCanonicalFolderKey("[Gmail]/Sent Mail")).toBe("Sent");
    expect(normalizeCanonicalFolderKey("Deleted Items")).toBe("Trash");
    expect(normalizeCanonicalFolderKey("Junk Email")).toBe("Spam");
    expect(normalizeCanonicalFolderKey("inbox")).toBe("INBOX");
  });
});
