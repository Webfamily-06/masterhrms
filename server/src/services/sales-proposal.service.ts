import crypto from "crypto";
import { prisma } from "../prisma";
import { getBaseDomain } from "../lib/workspace-host";
import { getJwtSecret, timingSafeEqualHex } from "../lib/crypto-config";
import { generateSalesProposalPdf } from "./proposal-pdf.service";
import { sendMail } from "./email/mail-delivery.service";
import { MailDeliveryError } from "./email/mail-hybrid.types";

export interface ProposalTaxEntry {
  name: string;
  rate: number;
  amount: number;
}

export interface ProposalLineItem {
  id: string;
  productId?: string | null;
  name: string;
  sku?: string;
  description?: string;
  imageUrl?: string | null;
  quantity: number;
  qty: number;
  unitPrice: number;
  rate: number;
  discountPercent: number;
  discountAmount: number;
  taxes: ProposalTaxEntry[];
  taxRate: number;
  taxAmount: number;
  lineSubtotal: number;
  lineTotal: number;
  amount: number;
}

export interface ProposalMeta {
  proposalDate: string;
  dueDate: string | null;
  customerId?: string | null;
  customerAvatar?: string | null;
  warehouseId?: string | null;
  warehouseName?: string | null;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  totalAmount: number;
  balance: number;
  sentAt?: string | null;
  sentToEmail?: string | null;
  convertedInvoiceNo?: string | null;
  convertedSaleId?: string | null;
}

export interface StoredProposalItemsV2 {
  __v: 2;
  lines: ProposalLineItem[];
  meta: ProposalMeta;
}

export interface NormalizedSalesProposal {
  id: string;
  proposalNo: string;
  title: string;
  client: string;
  clientName: string;
  clientEmail: string;
  clientGstin: string;
  customerId: string | null;
  customerAvatar: string | null;
  warehouseId: string | null;
  warehouseName: string;
  proposalDate: string;
  dueDate: string | null;
  isOverdue: boolean;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  totalAmount: number;
  amount: number;
  balance: number;
  status: string;
  date: string;
  validUntil: string | null;
  terms: string;
  notes: string;
  items: ProposalLineItem[];
  sentAt: string | null;
  sentToEmail: string | null;
  convertedInvoiceNo: string | null;
  convertedSaleId: string | null;
  created_at: string;
  createdAt: string;
  updatedAt: string;
  shareToken?: string;
  publicUrl?: string;
}

/**
 * Generates a deterministic HMAC-SHA256 share token bound to a specific tenant & proposal ID.
 * Uses getJwtSecret() so production fails closed without hardcoded fallback keys.
 */
export function generateProposalShareToken(tenantId: string, proposalId: string): string {
  return crypto
    .createHmac("sha256", getJwtSecret())
    .update(`crm-proposal-share:v1:${String(tenantId).trim()}:${String(proposalId).trim()}`)
    .digest("hex");
}

/**
 * Verifies a client-supplied proposal share token in constant time.
 */
export function verifyProposalShareToken(tenantId: string, proposalId: string, token: string): boolean {
  const cleanToken = String(token || "").trim();
  if (!tenantId || !proposalId || !cleanToken) return false;
  const expected = generateProposalShareToken(tenantId, proposalId);
  return timingSafeEqualHex(cleanToken, expected);
}

/**
 * Builds the canonical public portal URL with its signed share token.
 */
export function buildProposalPublicUrl(origin: string | null | undefined, proposalId: string, shareToken: string): string {
  const pathWithToken = `/portal/proposals/${encodeURIComponent(proposalId)}?token=${encodeURIComponent(shareToken)}`;
  const cleanOrigin = String(origin || "").trim().replace(/\/+$/, "");
  return cleanOrigin ? `${cleanOrigin}${pathWithToken}` : pathWithToken;
}

function round2(val: number): number {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
}

function toIsoDateOnly(input?: string | Date | null): string | null {
  if (!input) return null;
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export function normalizeLineItems(rawItems: any[]): {
  lines: ProposalLineItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  totalAmount: number;
} {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return {
      lines: [],
      subtotal: 0,
      discountTotal: 0,
      taxTotal: 0,
      totalAmount: 0,
    };
  }

  let subtotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;

  const lines: ProposalLineItem[] = rawItems.map((raw, idx) => {
    const qty = Math.max(0, Number(raw.quantity ?? raw.qty ?? 1));
    const unitPrice = Math.max(0, Number(raw.unitPrice ?? raw.rate ?? 0));
    const discountPercent = Math.min(100, Math.max(0, Number(raw.discountPercent ?? raw.discount ?? 0)));

    const gross = round2(qty * unitPrice);
    const discountAmount = round2((gross * discountPercent) / 100);
    const taxableBase = round2(Math.max(0, gross - discountAmount));

    let taxes: ProposalTaxEntry[] = [];
    if (Array.isArray(raw.taxes) && raw.taxes.length > 0) {
      taxes = raw.taxes
        .filter((t: any) => t && Number(t.rate || 0) > 0)
        .map((t: any) => {
          const rate = Math.max(0, Number(t.rate || 0));
          return {
            name: String(t.name || "Tax").trim() || "Tax",
            rate: round2(rate),
            amount: round2((taxableBase * rate) / 100),
          };
        });
    } else if (Number(raw.taxRate || 0) > 0) {
      const rate = Math.max(0, Number(raw.taxRate));
      taxes = [
        {
          name: String(raw.taxName || "GST").trim() || "GST",
          rate: round2(rate),
          amount: round2((taxableBase * rate) / 100),
        },
      ];
    }

    const combinedTaxRate = round2(taxes.reduce((s, t) => s + t.rate, 0));
    const itemTaxAmount = round2(taxes.reduce((s, t) => s + t.amount, 0));
    const lineTotal = round2(taxableBase + itemTaxAmount);

    subtotal = round2(subtotal + gross);
    discountTotal = round2(discountTotal + discountAmount);
    taxTotal = round2(taxTotal + itemTaxAmount);

    const itemName = String(raw.name || raw.productName || raw.description || `Line Item ${idx + 1}`).trim();

    return {
      id: String(raw.id || crypto.randomUUID()),
      productId: raw.productId ? String(raw.productId) : null,
      name: itemName,
      sku: raw.sku ? String(raw.sku).trim() : "",
      description: raw.description ? String(raw.description).trim() : "",
      imageUrl: raw.imageUrl || raw.image || null,
      quantity: qty,
      qty,
      unitPrice: round2(unitPrice),
      rate: round2(unitPrice),
      discountPercent: round2(discountPercent),
      discountAmount,
      taxes,
      taxRate: combinedTaxRate,
      taxAmount: itemTaxAmount,
      lineSubtotal: gross,
      lineTotal,
      amount: lineTotal,
    };
  });

  const totalAmount = round2(Math.max(0, subtotal - discountTotal) + taxTotal);

  return {
    lines,
    subtotal,
    discountTotal,
    taxTotal,
    totalAmount,
  };
}

export function packProposalItems(lines: ProposalLineItem[], meta: ProposalMeta): StoredProposalItemsV2 {
  return {
    __v: 2,
    lines,
    meta,
  };
}

export function unpackProposalRecord(p: any): NormalizedSalesProposal {
  const rawItems = p.items;
  let lines: ProposalLineItem[] = [];
  let meta: Partial<ProposalMeta> = {};

  if (rawItems && typeof rawItems === "object" && !Array.isArray(rawItems) && rawItems.__v === 2) {
    lines = Array.isArray(rawItems.lines) ? rawItems.lines : [];
    meta = rawItems.meta || {};
  } else if (Array.isArray(rawItems) && rawItems.length > 0) {
    const computed = normalizeLineItems(rawItems);
    lines = computed.lines;
    meta = {
      subtotal: computed.subtotal,
      discountTotal: computed.discountTotal,
      taxTotal: computed.taxTotal,
      totalAmount: computed.totalAmount,
    };
  }

  const dbAmount = round2(Number(p.amount || 0));
  const subtotal = meta.subtotal !== undefined ? round2(Number(meta.subtotal)) : dbAmount;
  const discountTotal = meta.discountTotal !== undefined ? round2(Number(meta.discountTotal)) : 0;
  const taxTotal = meta.taxTotal !== undefined ? round2(Number(meta.taxTotal)) : 0;
  const totalAmount = meta.totalAmount !== undefined ? round2(Number(meta.totalAmount)) : dbAmount;
  const balance =
    p.status === "converted"
      ? 0
      : meta.balance !== undefined
        ? round2(Number(meta.balance))
        : totalAmount;

  const createdIso = p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt || new Date().toISOString());
  const updatedIso = p.updatedAt instanceof Date ? p.updatedAt.toISOString() : createdIso;
  const validUntilIso = p.validUntil ? (p.validUntil instanceof Date ? p.validUntil.toISOString() : String(p.validUntil)) : null;

  const proposalDate = toIsoDateOnly(meta.proposalDate) || toIsoDateOnly(createdIso) || new Date().toISOString().slice(0, 10);
  const dueDate = toIsoDateOnly(meta.dueDate) || toIsoDateOnly(validUntilIso);

  const todayStr = new Date().toISOString().slice(0, 10);
  const isOverdue = Boolean(
    dueDate &&
      dueDate < todayStr &&
      !["accepted", "converted", "rejected"].includes(String(p.status || "").toLowerCase())
  );

  return {
    id: p.id,
    proposalNo: p.proposalNo,
    title: p.title,
    client: p.clientName,
    clientName: p.clientName,
    clientEmail: p.clientEmail || "",
    clientGstin: p.clientGstin || "",
    customerId: meta.customerId || null,
    customerAvatar: meta.customerAvatar || null,
    warehouseId: meta.warehouseId || null,
    warehouseName: meta.warehouseName || "Main Fulfillment Center",
    proposalDate,
    dueDate,
    isOverdue,
    subtotal,
    discountTotal,
    taxTotal,
    totalAmount,
    amount: totalAmount,
    balance,
    status: p.status || "draft",
    date: dueDate || proposalDate,
    validUntil: validUntilIso,
    terms: p.terms || "",
    notes: p.notes || "",
    items: lines,
    sentAt: meta.sentAt || null,
    sentToEmail: meta.sentToEmail || null,
    convertedInvoiceNo: meta.convertedInvoiceNo || null,
    convertedSaleId: meta.convertedSaleId || null,
    created_at: createdIso,
    createdAt: createdIso,
    updatedAt: updatedIso,
  };
}

export async function generateNextProposalNumber(tenantId: string, proposalDateStr?: string | null): Promise<string> {
  const refDate = proposalDateStr && /^\d{4}-\d{2}-\d{2}$/.test(proposalDateStr)
    ? proposalDateStr
    : new Date().toISOString().slice(0, 10);
  const [yyyy, mm] = refDate.split("-");
  const prefix = `SP-${yyyy}-${mm}-`;

  const existing = await prisma.crmProposal.findMany({
    where: {
      tenantId,
      proposalNo: { startsWith: prefix },
    },
    select: { proposalNo: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const tail = row.proposalNo.slice(prefix.length);
    const parsed = parseInt(tail, 10);
    if (!Number.isNaN(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }

  // Fallback check if tenant already had legacy numbering
  if (maxSeq === 0) {
    const totalCount = await prisma.crmProposal.count({ where: { tenantId } });
    maxSeq = totalCount;
  }

  return `${prefix}${String(maxSeq + 1).padStart(3, "0")}`;
}

function escapeHtml(str: string | null | undefined): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMoney(amount: number, symbol = "$"): string {
  return `${symbol}${Number(amount || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildProposalEmailContent(params: {
  proposal: NormalizedSalesProposal;
  organizationName: string;
  portalUrl: string;
  currencySymbol?: string;
  customMessage?: string;
}): { subject: string; html: string; text: string } {
  const { proposal, organizationName, portalUrl, currencySymbol = "$", customMessage } = params;
  const subject = `Sales Proposal ${proposal.proposalNo} from ${organizationName}`;

  const itemRowsHtml =
    proposal.items.length > 0
      ? proposal.items
          .map((item) => {
            const taxSummary =
              item.taxes && item.taxes.length > 0
                ? item.taxes.map((t) => `${escapeHtml(t.name)} (${t.rate}%)`).join("<br/>")
                : item.taxRate > 0
                  ? `${item.taxRate}%`
                  : "—";
            return `
              <tr>
                <td style="padding:12px 10px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">
                  <div style="font-weight:600;">${escapeHtml(item.name)}</div>
                  ${item.sku ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">SKU: ${escapeHtml(item.sku)}</div>` : ""}
                  ${item.description ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeHtml(item.description)}</div>` : ""}
                </td>
                <td style="padding:12px 10px;border-bottom:1px solid #e2e8f0;text-align:center;font-size:13px;color:#0f172a;">${item.quantity}</td>
                <td style="padding:12px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:13px;color:#0f172a;">${escapeHtml(formatMoney(item.unitPrice, currencySymbol))}</td>
                <td style="padding:12px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:13px;color:#64748b;">${item.discountPercent > 0 ? `${item.discountPercent}%` : "—"}</td>
                <td style="padding:12px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:12px;color:#475569;">${taxSummary}</td>
                <td style="padding:12px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:13px;font-weight:600;color:#0f172a;">${escapeHtml(formatMoney(item.lineTotal, currencySymbol))}</td>
              </tr>
            `;
          })
          .join("")
      : `
        <tr>
          <td colspan="5" style="padding:12px 10px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">${escapeHtml(proposal.title)}</td>
          <td style="padding:12px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:13px;font-weight:600;color:#0f172a;">${escapeHtml(formatMoney(proposal.totalAmount, currencySymbol))}</td>
        </tr>
      `;

  const html = `
  <!doctype html>
  <html>
    <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
        <tr>
          <td style="padding:24px 28px;background:#0d6efd;color:#ffffff;">
            <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;opacity:0.85;">${escapeHtml(organizationName)}</div>
            <h1 style="margin:6px 0 4px;font-size:22px;line-height:1.3;">Sales Proposal #${escapeHtml(proposal.proposalNo)}</h1>
            <div style="font-size:13px;opacity:0.9;">Prepared for ${escapeHtml(proposal.clientName)}</div>
          </td>
        </tr>
        <tr>
          <td style="padding:24px 28px;">
            ${
              customMessage
                ? `<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(customMessage).replace(/\n/g, "<br/>")}</p>`
                : `<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">Hello ${escapeHtml(proposal.clientName)}, please find below the details for your sales proposal <strong>#${escapeHtml(proposal.proposalNo)}</strong>.</p>`
            }

            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
              <tr>
                <td style="padding:12px 16px;font-size:12px;color:#64748b;">Proposal Date<div style="font-size:14px;font-weight:600;color:#0f172a;margin-top:2px;">${escapeHtml(proposal.proposalDate)}</div></td>
                <td style="padding:12px 16px;font-size:12px;color:#64748b;">Due Date<div style="font-size:14px;font-weight:600;color:#0f172a;margin-top:2px;">${escapeHtml(proposal.dueDate || "—")}</div></td>
                <td style="padding:12px 16px;font-size:12px;color:#64748b;">Warehouse<div style="font-size:14px;font-weight:600;color:#0f172a;margin-top:2px;">${escapeHtml(proposal.warehouseName || "—")}</div></td>
                <td style="padding:12px 16px;font-size:12px;color:#64748b;">Terms<div style="font-size:14px;font-weight:600;color:#0f172a;margin-top:2px;">${escapeHtml(proposal.terms || "Standard")}</div></td>
              </tr>
            </table>

            <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:18px;">
              <thead>
                <tr style="background:#f1f5f9;">
                  <th style="padding:10px;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#475569;">Product</th>
                  <th style="padding:10px;text-align:center;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#475569;">Qty</th>
                  <th style="padding:10px;text-align:right;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#475569;">Unit Price</th>
                  <th style="padding:10px;text-align:right;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#475569;">Discount</th>
                  <th style="padding:10px;text-align:right;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#475569;">Tax</th>
                  <th style="padding:10px;text-align:right;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#475569;">Total</th>
                </tr>
              </thead>
              <tbody>${itemRowsHtml}</tbody>
            </table>

            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
              <tr>
                <td width="55%"></td>
                <td width="45%">
                  <table width="100%" cellpadding="4" cellspacing="0" style="font-size:13px;">
                    <tr>
                      <td style="color:#64748b;">Subtotal</td>
                      <td style="text-align:right;font-weight:600;">${escapeHtml(formatMoney(proposal.subtotal, currencySymbol))}</td>
                    </tr>
                    ${
                      proposal.discountTotal > 0
                        ? `<tr><td style="color:#64748b;">Discount</td><td style="text-align:right;color:#e11d48;font-weight:600;">-${escapeHtml(formatMoney(proposal.discountTotal, currencySymbol))}</td></tr>`
                        : ""
                    }
                    <tr>
                      <td style="color:#64748b;">Tax</td>
                      <td style="text-align:right;font-weight:600;">${escapeHtml(formatMoney(proposal.taxTotal, currencySymbol))}</td>
                    </tr>
                    <tr>
                      <td style="padding-top:10px;border-top:1px solid #e2e8f0;font-size:15px;font-weight:700;">Total Amount</td>
                      <td style="padding-top:10px;border-top:1px solid #e2e8f0;text-align:right;font-size:17px;font-weight:700;color:#0d6efd;">${escapeHtml(formatMoney(proposal.totalAmount, currencySymbol))}</td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            ${
              proposal.notes
                ? `<div style="margin-bottom:22px;padding:12px 14px;background:#f8fafc;border-left:3px solid #0d6efd;border-radius:4px;font-size:13px;color:#334155;"><strong>Additional Notes:</strong><br/>${escapeHtml(proposal.notes).replace(/\n/g, "<br/>")}</div>`
                : ""
            }

            <div style="text-align:center;margin:24px 0 8px;">
              <a href="${escapeHtml(portalUrl)}" style="display:inline-block;padding:12px 26px;background:#0d6efd;color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">View &amp; Respond to Proposal</a>
            </div>
            <p style="margin:12px 0 0;text-align:center;font-size:11px;color:#94a3b8;">If the button doesn&apos;t work, copy this link: ${escapeHtml(portalUrl)}</p>
          </td>
        </tr>
      </table>
    </body>
  </html>
  `;

  const text = [
    `${organizationName} — Sales Proposal #${proposal.proposalNo}`,
    `Client: ${proposal.clientName}`,
    `Proposal Date: ${proposal.proposalDate} | Due Date: ${proposal.dueDate || "N/A"}`,
    `Payment Terms: ${proposal.terms || "Standard"}`,
    customMessage ? `\n${customMessage}\n` : "",
    `Subtotal: ${formatMoney(proposal.subtotal, currencySymbol)}`,
    proposal.discountTotal > 0 ? `Discount: -${formatMoney(proposal.discountTotal, currencySymbol)}` : "",
    `Tax: ${formatMoney(proposal.taxTotal, currencySymbol)}`,
    `Total Amount: ${formatMoney(proposal.totalAmount, currencySymbol)}`,
    proposal.notes ? `\nNotes: ${proposal.notes}` : "",
    `\nView online: ${portalUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}

export async function dispatchProposalEmail(params: {
  tenantId: string;
  proposal: NormalizedSalesProposal;
  recipientEmail: string;
  originUrl?: string;
  customSubject?: string;
  customMessage?: string;
  currencySymbol?: string;
  /** Optional explicit sender id selected by the user ("account:<id>" | "shared:<id>" | "platform") */
  requestedSenderId?: string | null;
  userId?: string | null;
  actorEmail?: string | null;
  roles?: string[];
  isSuperAdmin?: boolean;
}) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: params.tenantId },
    select: { name: true, slug: true, address: true, phone: true, logoUrl: true, currency: true },
  });

  const organizationName = tenant?.name || "Master HRMS";
  const baseDomain = getBaseDomain();
  const safeOrigin =
    params.originUrl && /^https?:\/\//i.test(params.originUrl)
      ? params.originUrl.replace(/\/+$/, "")
      : `https://${tenant?.slug ? `${tenant.slug}.` : ""}${baseDomain}`;

  const shareToken = generateProposalShareToken(params.tenantId, params.proposal.id);
  const portalUrl = buildProposalPublicUrl(safeOrigin, params.proposal.id, shareToken);
  const content = buildProposalEmailContent({
    proposal: params.proposal,
    organizationName,
    portalUrl,
    currencySymbol: params.currencySymbol || "$",
    customMessage: params.customMessage,
  });

  let attachments: any[] = [];
  try {
    const pdfBuffer = await generateSalesProposalPdf({
      proposal: params.proposal,
      organization: {
        name: organizationName,
        address: tenant?.address || null,
        phone: tenant?.phone || null,
        logoUrl: tenant?.logoUrl || null,
      },
      currencyCode: tenant?.currency || "INR",
      currencySymbol: params.currencySymbol,
    });
    const safeFileName = `Sales-Proposal-${params.proposal.proposalNo.replace(/[^A-Za-z0-9._-]/g, "-")}.pdf`;
    attachments = [
      {
        filename: safeFileName,
        content: pdfBuffer,
        contentType: "application/pdf",
      },
    ];
  } catch (pdfErr: any) {
    console.warn("[dispatchProposalEmail] PDF attachment skipped:", pdfErr?.message);
  }

  // Hybrid Mail: proposal/quotation delivery goes through the centralized delivery engine
  // (sender routing, addon entitlement, platform default mail fallback, delivery logging).
  try {
    const sent = await sendMail({
      tenantId: params.tenantId,
      userId: params.userId || null,
      actorEmail: params.actorEmail || null,
      roles: params.roles || [],
      isSuperAdmin: Boolean(params.isSuperAdmin),
      sourceModule: "crm",
      sourceResourceId: params.proposal.id,
      to: params.recipientEmail,
      subject: params.customSubject?.trim() || content.subject,
      html: content.html,
      text: content.text,
      attachments: attachments as any,
      requestedSenderId: params.requestedSenderId || null,
      classification: "business",
    });
    return {
      success: true,
      messageId: sent.messageId,
      sender: sent.sender,
      deliveryId: sent.deliveryId,
      fallbackApplied: sent.fallbackApplied,
      warning: sent.warning || null,
      portalUrl,
      shareToken,
      organizationName,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to deliver proposal email.",
      status: err instanceof MailDeliveryError ? err.status : 502,
      code: err instanceof MailDeliveryError ? err.code : "MAIL_DELIVERY_FAILED",
      portalUrl,
      shareToken,
      organizationName,
    };
  }
}
