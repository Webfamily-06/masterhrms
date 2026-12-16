import { simpleParser, type ParsedMail } from "mailparser";
import { buildCleanEmailHtml } from "../../lib/email-deliverability";

export interface MailboxAttachmentMeta {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  contentId?: string | null;
  isInline?: boolean;
}

export interface ParsedEmailAttachment extends MailboxAttachmentMeta {
  content: Buffer;
}

export interface ParsedRfc822Result {
  uid: string;
  internetMessageId?: string;
  subject: string;
  from: string;
  to: string;
  cc?: string;
  date: string;
  text: string;
  html: string;
  rawHeadersText: string;
  attachments: MailboxAttachmentMeta[];
  attachmentPayloads: ParsedEmailAttachment[];
}

/**
 * Decodes RFC2047 encoded-words (`=?UTF-8?B?...?=` / `=?UTF-8?Q?...?=`) cleanly for IMAP header lists.
 */
export function decodeRfc2047Header(input?: string | null): string {
  if (!input || typeof input !== "string") return "";
  const unfolded = input.replace(/\r?\n[ \t]+/g, " ").trim();
  return unfolded.replace(
    /=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g,
    (_full, charset: string, enc: string, encodedText: string) => {
      try {
        let buf: Buffer;
        if (enc.toUpperCase() === "B") {
          buf = Buffer.from(encodedText, "base64");
        } else {
          const qp = encodedText.replace(/_/g, " ").replace(/=([0-9A-Fa-f]{2})/g, (_m, hex) =>
            String.fromCharCode(parseInt(hex, 16))
          );
          buf = Buffer.from(qp, "latin1");
        }
        const normalizedCharset = charset.trim().toLowerCase();
        if (normalizedCharset === "utf-8" || normalizedCharset === "utf8") {
          return buf.toString("utf8");
        }
        return new TextDecoder(normalizedCharset, { fatal: false }).decode(buf);
      } catch {
        return encodedText;
      }
    }
  );
}

/**
 * Extracts exact literal byte slice `{<len>}\r\n` from raw binary IMAP FETCH response
 * without corrupting binary attachment bytes via UTF-8 re-encoding.
 */
export function extractImapFetchLiteral(rawBuffer: Buffer, okTag = "a003 OK"): Buffer {
  const headerProbe = rawBuffer.subarray(0, Math.min(rawBuffer.length, 1024)).toString("latin1");
  const litMatch = headerProbe.match(/\* \d+ FETCH [^\r\n]*\{(\d+)\}\r?\n/i);
  if (litMatch && litMatch.index !== undefined) {
    const literalBytes = parseInt(litMatch[1], 10);
    const startIdx = litMatch.index + litMatch[0].length;
    if (Number.isFinite(literalBytes) && literalBytes > 0 && startIdx + literalBytes <= rawBuffer.length) {
      return rawBuffer.subarray(startIdx, startIdx + literalBytes);
    }
    const endMarker = rawBuffer.lastIndexOf(Buffer.from(okTag, "latin1"));
    if (endMarker > startIdx) {
      let slice = rawBuffer.subarray(startIdx, endMarker);
      // Trim trailing IMAP closing parenthesis line `)\r\n`
      const textTail = slice.subarray(Math.max(0, slice.length - 16)).toString("latin1");
      const closeMatch = textTail.match(/\)\s*\r?\n(?:a\d+\s+)?$/i);
      if (closeMatch && closeMatch.index !== undefined) {
        slice = slice.subarray(0, Math.max(0, slice.length - textTail.length + closeMatch.index));
      }
      return slice;
    }
  }

  // Fallback for non-literal or POP3 responses
  const asLatin = rawBuffer.toString("latin1");
  const firstCrLf = asLatin.indexOf("\r\n");
  if (firstCrLf > 0 && (asLatin.startsWith("* ") || asLatin.startsWith("+OK"))) {
    const startIdx = firstCrLf + 2;
    const okIdx = rawBuffer.lastIndexOf(Buffer.from(okTag, "latin1"));
    const endIdx = okIdx > startIdx ? okIdx : rawBuffer.length;
    return rawBuffer.subarray(startIdx, endIdx);
  }
  return rawBuffer;
}

function formatAddressList(addrObj: ParsedMail["from"] | ParsedMail["to"] | ParsedMail["cc"]): string {
  if (!addrObj) return "";
  const groups = Array.isArray(addrObj) ? addrObj : [addrObj];
  const formatted: string[] = [];
  for (const g of groups) {
    if (g?.text) {
      formatted.push(g.text);
    } else if (Array.isArray(g?.value)) {
      for (const v of g.value) {
        if (v?.address) {
          formatted.push(v.name ? `${v.name} <${v.address}>` : v.address);
        }
      }
    }
  }
  return formatted.filter(Boolean).join(", ");
}

/**
 * Parses a raw RFC822 MIME message Buffer using `mailparser` into clean text, HTML,
 * headers, and binary attachments (`cid:` inline images + downloadable files).
 */
export async function parseRfc822WithAttachments(
  rawInput: Buffer | string,
  meta: { uid: string; fallbackTo?: string }
): Promise<ParsedRfc822Result> {
  const buf = Buffer.isBuffer(rawInput) ? rawInput : Buffer.from(rawInput, "utf8");
  const parsed = await simpleParser(buf);

  const fromStr = formatAddressList(parsed.from) || "Unknown Sender";
  const toStr = formatAddressList(parsed.to) || meta.fallbackTo || "";
  const ccStr = formatAddressList(parsed.cc) || undefined;
  const textBody = String(parsed.text || "").trim();
  const rawHtmlBody = typeof parsed.html === "string" ? parsed.html : "";
  const htmlBody = rawHtmlBody || buildCleanEmailHtml(textBody || "(No message content)");

  const attachmentPayloads: ParsedEmailAttachment[] = (parsed.attachments || []).map((att, idx) => {
    const rawCid = att.contentId ? String(att.contentId).replace(/^<|>$/g, "").trim() : null;
    const isInline = att.contentDisposition === "inline" || Boolean(rawCid);
    return {
      id: `att-${idx}`,
      filename: att.filename || (rawCid ? `inline-${idx}.${att.contentType?.split("/")[1] || "bin"}` : `attachment-${idx}`),
      contentType: att.contentType || "application/octet-stream",
      size: Number(att.size || att.content?.length || 0),
      contentId: rawCid,
      isInline,
      content: Buffer.isBuffer(att.content) ? att.content : Buffer.from(att.content || []),
    };
  });

  const attachments: MailboxAttachmentMeta[] = attachmentPayloads.map(({ content: _c, ...rest }) => rest);
  const rawHeadersText = Array.isArray(parsed.headerLines)
    ? parsed.headerLines.map((h) => h.line).join("\n")
    : "";

  return {
    uid: meta.uid,
    internetMessageId: parsed.messageId ? String(parsed.messageId) : undefined,
    subject: parsed.subject || "(No Subject)",
    from: fromStr,
    to: toStr,
    cc: ccStr,
    date: parsed.date ? parsed.date.toISOString() : new Date().toISOString(),
    text: textBody || (rawHtmlBody ? rawHtmlBody.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : ""),
    html: htmlBody,
    rawHeadersText,
    attachments,
    attachmentPayloads,
  };
}

/**
 * Maps `cid:` image references inside email HTML to authenticated attachment API URLs.
 */
export function rewriteCidUrlsInHtml(
  html: string,
  attachments: MailboxAttachmentMeta[],
  resolveAttachmentUrl: (attachmentId: string) => string
): string {
  if (!html || !attachments || attachments.length === 0) return html;
  let next = html;
  for (const att of attachments) {
    if (!att.contentId) continue;
    const cidClean = att.contentId.replace(/^<|>$/g, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const targetUrl = resolveAttachmentUrl(att.id);
    const pattern = new RegExp(`(["'])cid:${cidClean}\\1`, "gi");
    next = next.replace(pattern, `$1${targetUrl}$1`);
  }
  return next;
}
