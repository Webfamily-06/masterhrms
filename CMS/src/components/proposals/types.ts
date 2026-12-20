import { formatSystemAmount, type SystemCurrencySettings } from "@/lib/currency";

export type ProposalStatus = "draft" | "sent" | "accepted" | "rejected" | "converted";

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
  qty?: number;
  unitPrice: number;
  rate?: number;
  discountPercent: number;
  discountAmount: number;
  taxes: ProposalTaxEntry[];
  taxRate: number;
  taxAmount: number;
  lineSubtotal: number;
  lineTotal: number;
  amount?: number;
}

export interface SalesProposal {
  id: string;
  proposalNo: string;
  title: string;
  client: string;
  clientName: string;
  clientEmail: string;
  clientGstin?: string;
  customerId?: string | null;
  customerAvatar?: string | null;
  warehouseId?: string | null;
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
  status: ProposalStatus;
  date: string;
  validUntil?: string | null;
  terms: string;
  notes: string;
  items: ProposalLineItem[];
  sentAt?: string | null;
  sentToEmail?: string | null;
  shareToken?: string;
  publicUrl?: string;
  convertedInvoiceNo?: string | null;
  convertedSaleId?: string | null;
  created_at: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProposalLookupCustomer {
  id: string;
  name: string;
  email: string;
  phone?: string;
  gstin?: string;
  source?: "customer" | "contact";
}

export interface ProposalLookupWarehouse {
  id: string;
  name: string;
  location?: string | null;
  city?: string | null;
  isDefault?: boolean;
}

export interface ProposalLookupProduct {
  id: string;
  name: string;
  sku: string;
  shortDescription?: string;
  description?: string;
  salePrice: number;
  image?: string | null;
  taxRateId?: string | null;
  taxRate: number;
  taxName?: string;
}

export interface ProposalLookupTaxRate {
  id: string;
  name: string;
  rate: number;
  isDefault?: boolean;
}

export interface ProposalLookupsResponse {
  customers: ProposalLookupCustomer[];
  warehouses: ProposalLookupWarehouse[];
  products: ProposalLookupProduct[];
  taxRates: ProposalLookupTaxRate[];
  organization?: {
    name: string;
    logoUrl?: string | null;
  };
}

export interface ProposalDraftLine {
  id: string;
  productId: string;
  isCustom: boolean;
  name: string;
  sku: string;
  description: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxes: Array<{ name: string; rate: number }>;
}

export function round2(n: number): number {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

export function computeDraftLine(line: ProposalDraftLine) {
  const qty = Math.max(0, Number(line.quantity || 0));
  const unitPrice = Math.max(0, Number(line.unitPrice || 0));
  const discountPercent = Math.min(100, Math.max(0, Number(line.discountPercent || 0)));

  const gross = round2(qty * unitPrice);
  const discountAmount = round2((gross * discountPercent) / 100);
  const taxableBase = round2(Math.max(0, gross - discountAmount));

  const computedTaxes: ProposalTaxEntry[] = (line.taxes || [])
    .filter((t) => Number(t.rate || 0) > 0)
    .map((t) => ({
      name: t.name || "Tax",
      rate: round2(Number(t.rate)),
      amount: round2((taxableBase * Number(t.rate)) / 100),
    }));

  const taxAmount = round2(computedTaxes.reduce((sum, t) => sum + t.amount, 0));
  const taxRate = round2(computedTaxes.reduce((sum, t) => sum + t.rate, 0));
  const lineTotal = round2(taxableBase + taxAmount);

  return {
    gross,
    discountAmount,
    taxableBase,
    taxes: computedTaxes,
    taxRate,
    taxAmount,
    lineTotal,
  };
}

export function computeDraftSummary(lines: ProposalDraftLine[]) {
  let subtotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;

  for (const line of lines) {
    const c = computeDraftLine(line);
    subtotal = round2(subtotal + c.gross);
    discountTotal = round2(discountTotal + c.discountAmount);
    taxTotal = round2(taxTotal + c.taxAmount);
  }

  const totalAmount = round2(Math.max(0, subtotal - discountTotal) + taxTotal);
  return { subtotal, discountTotal, taxTotal, totalAmount };
}

export function getInitials(name?: string | null): string {
  const parts = String(name || "C")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "C";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getAvatarAccent(name?: string | null): string {
  const palette = [
    "bg-primary/10 text-primary border-primary/20",
    "bg-sky-500/10 text-sky-600 border-sky-500/20",
    "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    "bg-amber-500/10 text-amber-600 border-amber-500/20",
    "bg-violet-500/10 text-violet-600 border-violet-500/20",
    "bg-rose-500/10 text-rose-600 border-rose-500/20",
  ];
  const str = String(name || "A");
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) % palette.length;
  }
  return palette[Math.abs(hash) % palette.length];
}

export function getProposalStatusBadgeClass(status: string): string {
  switch (String(status || "").toLowerCase()) {
    case "accepted":
      return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
    case "sent":
      return "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20";
    case "rejected":
      return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
    case "converted":
      return "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20";
    default:
      return "bg-muted text-muted-foreground border-border/80";
  }
}

export function getProposalStatusLabel(status: string): string {
  const s = String(status || "draft").toLowerCase();
  if (!s) return "Draft";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function escapeHtml(val?: string | null): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Generates a clean print-to-PDF window for any sales proposal without needing external PDF binaries.
 */
export function printProposalPdf(
  proposal: SalesProposal,
  organizationName = "Master HRMS",
  currencyConfig?: Partial<SystemCurrencySettings> | null,
) {
  if (typeof window === "undefined") return;
  const win = window.open("", "_blank", "noopener,noreferrer,width=960,height=780");
  if (!win) {
    window.print();
    return;
  }

  const fmt = (n: number) => formatSystemAmount(n, currencyConfig || undefined);
  const items = proposal.items && proposal.items.length > 0
    ? proposal.items
    : [
        {
          id: "fallback",
          name: proposal.title,
          sku: "",
          description: "",
          quantity: 1,
          unitPrice: proposal.totalAmount,
          discountPercent: 0,
          discountAmount: 0,
          taxes: [],
          taxRate: 0,
          taxAmount: proposal.taxTotal,
          lineSubtotal: proposal.subtotal,
          lineTotal: proposal.totalAmount,
        },
      ];

  const rowsHtml = items
    .map((item) => {
      const taxHtml =
        item.taxes && item.taxes.length > 0
          ? item.taxes
              .map((t) => `<div><strong>${escapeHtml(t.name)}</strong> (${t.rate.toFixed(2)}%)</div>`)
              .join("") + `<div style="color:#64748b;margin-top:2px;">${escapeHtml(fmt(item.taxAmount))}</div>`
          : item.taxAmount > 0
            ? `<div>${escapeHtml(fmt(item.taxAmount))}</div>`
            : "—";

      return `
        <tr>
          <td>
            <div style="font-weight:600;color:#0f172a;">${escapeHtml(item.name)}</div>
            ${item.sku ? `<span style="display:inline-block;margin-top:4px;padding:1px 6px;border:1px solid #cbd5e1;border-radius:4px;font-size:10px;color:#475569;">SKU: ${escapeHtml(item.sku)}</span>` : ""}
            ${item.description ? `<div style="font-size:11px;color:#64748b;margin-top:4px;">${escapeHtml(item.description)}</div>` : ""}
          </td>
          <td style="text-align:center;">${item.quantity}</td>
          <td style="text-align:right;">${escapeHtml(fmt(item.unitPrice))}</td>
          <td style="text-align:right;">${item.discountPercent > 0 ? `${item.discountPercent}%` : "—"}</td>
          <td style="text-align:right;font-size:11px;">${taxHtml}</td>
          <td style="text-align:right;font-weight:600;">${escapeHtml(fmt(item.lineTotal))}</td>
        </tr>
      `;
    })
    .join("");

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Sales Proposal #${escapeHtml(proposal.proposalNo)}</title>
    <style>
      * { box-sizing: border-box; }
      body { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 0; padding: 32px; background: #fff; }
      .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0d6efd; padding-bottom: 18px; margin-bottom: 24px; }
      .brand { font-size: 20px; font-weight: 700; color: #0d6efd; }
      .doc-title { font-size: 22px; font-weight: 700; margin: 4px 0 0; }
      .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; margin-bottom: 24px; }
      .meta-label { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
      .meta-value { font-size: 13px; font-weight: 600; margin-top: 4px; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
      th { background: #f1f5f9; text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #475569; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
      td { padding: 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; vertical-align: top; }
      .totals { width: 320px; margin-left: auto; }
      .totals-row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 13px; color: #475569; }
      .totals-grand { display: flex; justify-content: space-between; padding: 12px 0 0; margin-top: 8px; border-top: 2px solid #e2e8f0; font-size: 18px; font-weight: 700; color: #0d6efd; }
      .notes { margin-top: 24px; padding: 14px 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; font-size: 12px; color: #334155; }
      .status { display: inline-block; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 600; background: #eff6ff; color: #0d6efd; border: 1px solid #bfdbfe; text-transform: uppercase; }
      @media print { body { padding: 12px; } }
    </style>
  </head>
  <body>
    <div class="header">
      <div>
        <div class="brand">${escapeHtml(organizationName)}</div>
        <div class="doc-title">Sales Proposal #${escapeHtml(proposal.proposalNo)}</div>
        <div style="font-size:12px;color:#64748b;margin-top:4px;">Prepared for ${escapeHtml(proposal.clientName)} ${proposal.clientEmail ? `(${escapeHtml(proposal.clientEmail)})` : ""}</div>
      </div>
      <div style="text-align:right;">
        <span class="status">${escapeHtml(getProposalStatusLabel(proposal.status))}</span>
      </div>
    </div>

    <div class="meta-grid">
      <div><div class="meta-label">Proposal Date</div><div class="meta-value">${escapeHtml(proposal.proposalDate)}</div></div>
      <div><div class="meta-label">Due Date</div><div class="meta-value">${escapeHtml(proposal.dueDate || "—")}</div></div>
      <div><div class="meta-label">Warehouse</div><div class="meta-value">${escapeHtml(proposal.warehouseName || "—")}</div></div>
      <div><div class="meta-label">Payment Terms</div><div class="meta-value">${escapeHtml(proposal.terms || "—")}</div></div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Product</th>
          <th style="text-align:center;">Qty</th>
          <th style="text-align:right;">Unit Price</th>
          <th style="text-align:right;">Discount</th>
          <th style="text-align:right;">Tax</th>
          <th style="text-align:right;">Total</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="totals">
      <div class="totals-row"><span>Subtotal</span><strong style="color:#0f172a;">${escapeHtml(fmt(proposal.subtotal))}</strong></div>
      ${proposal.discountTotal > 0 ? `<div class="totals-row"><span>Discount</span><strong style="color:#e11d48;">-${escapeHtml(fmt(proposal.discountTotal))}</strong></div>` : ""}
      <div class="totals-row"><span>Tax</span><strong style="color:#0f172a;">${escapeHtml(fmt(proposal.taxTotal))}</strong></div>
      <div class="totals-grand"><span>Total Amount</span><span>${escapeHtml(fmt(proposal.totalAmount))}</span></div>
    </div>

    ${proposal.notes ? `<div class="notes"><strong style="display:block;margin-bottom:4px;color:#0f172a;">Additional Notes</strong>${escapeHtml(proposal.notes).replace(/\n/g, "<br/>")}</div>` : ""}
    <script>window.onload = function(){ window.focus(); window.print(); };</script>
  </body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}
