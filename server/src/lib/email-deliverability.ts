/**
 * Shared email deliverability utilities to prevent SPF/DMARC alignment mismatches,
 * bare HTML fragment spam penalties, and container EHLO/Message-ID leaks.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function extractEmailDomain(addr?: string | null): string | undefined {
  if (!addr) return undefined;
  const trimmed = String(addr).trim();
  const angle = trimmed.match(/<([^>]+)>/);
  const clean = (angle ? angle[1] : trimmed).trim();
  const atIdx = clean.lastIndexOf("@");
  if (atIdx < 1 || atIdx === clean.length - 1) return undefined;
  const domain = clean.slice(atIdx + 1).toLowerCase();
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain) ? domain : undefined;
}

export function resolveHeloDomain(email?: string | null): string | undefined {
  return extractEmailDomain(email);
}

/**
 * Aligns header From with SMTP authentication user whenever cross-domain spoofing
 * would cause silent SPF/DMARC failures at Gmail/Outlook, moving the requested
 * brand/support address into Reply-To so replies still go to the right mailbox.
 */
export function resolveAlignedSender(opts: {
  requestedFromEmail?: string | null;
  smtpUser?: string | null;
  requestedReplyTo?: string | null;
  fallbackEmail?: string | null;
}): { fromEmail: string; replyTo: string } {
  const reqFrom = String(opts.requestedFromEmail || "").trim();
  const smtpUser = String(opts.smtpUser || "").trim();
  const reqReplyTo = String(opts.requestedReplyTo || "").trim();
  const fallback = String(opts.fallbackEmail || "").trim();

  const smtpUserIsEmail = EMAIL_RE.test(smtpUser);
  const reqDomain = extractEmailDomain(reqFrom);
  const smtpDomain = extractEmailDomain(smtpUser);

  if (smtpUserIsEmail) {
    if (!reqFrom || (reqDomain && smtpDomain && reqDomain !== smtpDomain)) {
      return {
        fromEmail: smtpUser,
        replyTo: reqReplyTo || (EMAIL_RE.test(reqFrom) ? reqFrom : smtpUser),
      };
    }
    return {
      fromEmail: reqFrom,
      replyTo: reqReplyTo || reqFrom,
    };
  }

  const resolvedFrom = reqFrom || fallback || smtpUser;
  return {
    fromEmail: resolvedFrom,
    replyTo: reqReplyTo || resolvedFrom,
  };
}

export function escapeEmailHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildCleanEmailHtml(plainText: string): string {
  const safeBody = escapeEmailHtml(plainText).replace(/\r?\n/g, "<br/>");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#111827;background-color:#ffffff;">
  <div>${safeBody}</div>
</body>
</html>`;
}

export function stripHtmlToPlainText(html: string): string {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
