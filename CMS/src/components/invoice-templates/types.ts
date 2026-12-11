import type { SystemCurrencySettings } from "@/lib/currency";
import { formatSystemAmount } from "@/lib/currency";

export type InvoiceTemplateId =
  | "classic-clean"
  | "accent-banner"
  | "gst-tax-pro"
  | "bordered-modern"
  | "executive-split"
  | "minimal-stripe"
  | "gradient-hero"
  | "left-sidebar-rail"
  | "compact-ledger"
  | "dark-obsidian"
  | "dark-midnight"
  | "dark-carbon-pro";

export type ReceiptTemplateId =
  | "pos-classic-dashed"
  | "pos-modern-compact"
  | "pos-gst-retail"
  | "pos-boxed-clean"
  | "pos-dark-digital"
  | "pos-minimal-fast";

export type TemplateTone = "light" | "dark" | "gst";

export interface TemplateCatalogItem<TId extends string = string> {
  id: TId;
  name: string;
  subtitle: string;
  tone: TemplateTone;
  tags: string[];
}

export const INVOICE_TEMPLATE_CATALOG: TemplateCatalogItem<InvoiceTemplateId>[] = [
  {
    id: "classic-clean",
    name: "Classic Clean",
    subtitle: "Crisp split header, rounded bordered table, and clean totals footer.",
    tone: "light",
    tags: ["Universal", "A4 / Letter"],
  },
  {
    id: "accent-banner",
    name: "Accent Banner",
    subtitle: "Bold primary-colored header banner with high-contrast totals bar.",
    tone: "light",
    tags: ["Bold", "Branded"],
  },
  {
    id: "gst-tax-pro",
    name: "GST & Tax Pro",
    subtitle: "Full HSN/SAC, taxable value, CGST/SGST/IGST breakdown, and amount in words.",
    tone: "gst",
    tags: ["Tax Compliant", "Detailed"],
  },
  {
    id: "bordered-modern",
    name: "Bordered Modern",
    subtitle: "Framed accent border, contact strip, callout total box, and structured grids.",
    tone: "light",
    tags: ["Framed", "Clean"],
  },
  {
    id: "executive-split",
    name: "Executive Slate",
    subtitle: "Dark slate executive header with primary stripe and signature block.",
    tone: "light",
    tags: ["Corporate", "Formal"],
  },
  {
    id: "minimal-stripe",
    name: "Minimal Stripe",
    subtitle: "Airy typography, soft alternating rows, and clean hairline dividers.",
    tone: "light",
    tags: ["Minimal", "Fast Print"],
  },
  {
    id: "gradient-hero",
    name: "Modern Gradient",
    subtitle: "Vibrant primary gradient hero band with floating summary cards.",
    tone: "light",
    tags: ["Modern", "Vibrant"],
  },
  {
    id: "left-sidebar-rail",
    name: "Sidebar Accent",
    subtitle: "Full-height vertical brand ribbon with balanced document hierarchy.",
    tone: "light",
    tags: ["Editorial", "Distinctive"],
  },
  {
    id: "compact-ledger",
    name: "Compact Ledger",
    subtitle: "High-density B2B table optimized for multi-line invoices and itemized taxes.",
    tone: "gst",
    tags: ["Multi-Line", "B2B"],
  },
  {
    id: "dark-obsidian",
    name: "Dark Obsidian",
    subtitle: "Deep obsidian dark theme with luminous accent highlights and sleek table.",
    tone: "dark",
    tags: ["Dark Mode", "Digital PDF"],
  },
  {
    id: "dark-midnight",
    name: "Dark Midnight",
    subtitle: "Midnight slate canvas with crisp bordered summary cards and high readability.",
    tone: "dark",
    tags: ["Dark Mode", "Modern"],
  },
  {
    id: "dark-carbon-pro",
    name: "Dark Carbon Pro",
    subtitle: "Carbon-framed executive dark layout with highlighted grand total panel.",
    tone: "dark",
    tags: ["Dark Mode", "Executive"],
  },
];

export const RECEIPT_TEMPLATE_CATALOG: TemplateCatalogItem<ReceiptTemplateId>[] = [
  {
    id: "pos-classic-dashed",
    name: "Classic Dashed Receipt",
    subtitle: "Centered store logo, dashed dividers, itemized qty x rate, and clean bill totals.",
    tone: "light",
    tags: ["80mm / 58mm", "Thermal"],
  },
  {
    id: "pos-modern-compact",
    name: "Modern Compact Thermal",
    subtitle: "Bold top store header strip with shaded totals bar and crisp item rows.",
    tone: "light",
    tags: ["Branded", "Compact"],
  },
  {
    id: "pos-gst-retail",
    name: "GST Retail Bill",
    subtitle: "Includes Store GSTIN, Customer GSTIN, CGST/SGST/IGST split, and savings callout.",
    tone: "gst",
    tags: ["GST Split", "Retail"],
  },
  {
    id: "pos-boxed-clean",
    name: "Clean Boxed Slip",
    subtitle: "Framed border receipt with structured header card, payment badge, and barcode ID.",
    tone: "light",
    tags: ["Structured", "Print & Share"],
  },
  {
    id: "pos-dark-digital",
    name: "Dark Digital E-Receipt",
    subtitle: "Sleek dark-mode digital bill slip built for screen previews and WhatsApp/PDF sharing.",
    tone: "dark",
    tags: ["Dark Mode", "Digital"],
  },
  {
    id: "pos-minimal-fast",
    name: "Express Minimal Slip",
    subtitle: "Ultra-fast, high-contrast monochrome layout optimized for rapid 58mm thermal printing.",
    tone: "light",
    tags: ["58mm Ready", "Monochrome"],
  },
];

export interface TenantInvoiceTemplateConfig {
  invoiceTemplateId: InvoiceTemplateId;
  receiptTemplateId: ReceiptTemplateId;
  accentColorMode: "workspace" | "custom";
  customAccentColor: string;
  showLogo: boolean;
  showTaxBreakdown: boolean;
  showHsnSac: boolean;
  showDiscount: boolean;
  showPaymentInfo: boolean;
  showBankDetails: boolean;
  showSignature: boolean;
  showQrCode: boolean;
  showAmountInWords: boolean;
  bankDetails: string;
  defaultTerms: string;
  defaultNotes: string;
  receiptFooterMessage: string;
  authorizedSignatoryLabel: string;
  paperSize: "A4" | "Letter";
  receiptPaperWidth: "80mm" | "58mm";
  applyToProposals: boolean;
}

export const DEFAULT_TEMPLATE_CONFIG: TenantInvoiceTemplateConfig = {
  invoiceTemplateId: "classic-clean",
  receiptTemplateId: "pos-classic-dashed",
  accentColorMode: "workspace",
  customAccentColor: "#0D6EFD",
  showLogo: true,
  showTaxBreakdown: true,
  showHsnSac: true,
  showDiscount: true,
  showPaymentInfo: true,
  showBankDetails: true,
  showSignature: true,
  showQrCode: false,
  showAmountInWords: true,
  bankDetails: "",
  defaultTerms:
    "Payment is due within 15 days from the invoice date. Please quote the invoice number as payment reference.",
  defaultNotes: "Thank you for your business!",
  receiptFooterMessage: "Thank you for shopping with us! Visit again.",
  authorizedSignatoryLabel: "Authorized Signatory",
  paperSize: "A4",
  receiptPaperWidth: "80mm",
  applyToProposals: true,
};

export interface TenantOrganizationInfo {
  id?: string;
  name: string;
  legalName?: string;
  logoUrl?: string | null;
  address?: string;
  city?: string;
  state?: string;
  phone?: string;
  email?: string;
  website?: string;
  gstin?: string;
  pan?: string;
  currency?: string;
}

export interface UniversalInvoiceLine {
  id?: string;
  name: string;
  description?: string;
  sku?: string;
  hsnSac?: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  discountAmount?: number;
  taxRate?: number;
  taxAmount?: number;
  lineTotal: number;
}

export interface UniversalInvoiceData {
  id?: string;
  documentLabel?: string;
  invoiceNo: string;
  status: string;
  issueDate: string;
  dueDate?: string | null;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  customerAddress?: string;
  customerGstin?: string;
  paymentMethod?: string;
  warehouseName?: string;
  taxMode?: "sgst_cgst" | "igst";
  subtotal: number;
  discountTotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  taxTotal: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  notes?: string;
  terms?: string;
  items: UniversalInvoiceLine[];
  payments?: Array<{
    id?: string;
    amount: number;
    method: string;
    referenceNo?: string;
    paidAt?: string;
  }>;
}

export interface UniversalReceiptLine {
  id?: string;
  name: string;
  sku?: string;
  qty: number;
  price: number;
  total: number;
}

export interface UniversalReceiptData {
  receiptNo: string;
  date: string;
  cashier?: string;
  customerName: string;
  customerPhone?: string;
  customerGstin?: string;
  paymentMode: string;
  taxMode?: "sgst_cgst" | "igst";
  subtotal: number;
  discountAmt: number;
  cgst: number;
  sgst: number;
  igst: number;
  taxTotal: number;
  total: number;
  paidAmount?: number;
  changeDue?: number;
  items: UniversalReceiptLine[];
}

export function getOrgInitials(name?: string | null): string {
  const parts = String(name || "MH")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "MH";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function resolveAccentColor(config?: Partial<TenantInvoiceTemplateConfig> | null): string {
  if (config?.accentColorMode === "custom" && config.customAccentColor && /^#[0-9A-Fa-f]{6}$/.test(config.customAccentColor)) {
    return config.customAccentColor;
  }
  return "var(--primary, #0d6efd)";
}

export function formatDocMoney(
  amount: number,
  currencyConfig?: Partial<SystemCurrencySettings> | null,
): string {
  return formatSystemAmount(Number(amount || 0), currencyConfig || undefined);
}

export function numberToWords(amount: number): string {
  const num = Math.round(Math.max(0, Number(amount || 0)));
  if (Number.isNaN(num) || num <= 0) return "Zero Only";
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function conv(n: number): string {
    if (n === 0) return "";
    if (n < 20) return ones[n] + " ";
    if (n < 100) return tens[Math.floor(n / 10)] + " " + ones[n % 10] + " ";
    if (n < 1000) return ones[Math.floor(n / 100)] + " Hundred " + conv(n % 100);
    if (n < 100000) return conv(Math.floor(n / 1000)) + "Thousand " + conv(n % 1000);
    if (n < 10000000) return conv(Math.floor(n / 100000)) + "Lakh " + conv(n % 100000);
    return conv(Math.floor(n / 10000000)) + "Crore " + conv(n % 10000000);
  }

  return `${conv(num).trim()} Only`;
}

/**
 * Normalizes any CRM / Sales Invoice API object into UniversalInvoiceData.
 */
export function normalizeInvoiceRecord(inv: any): UniversalInvoiceData {
  const total = Number(inv?.total ?? inv?.amount ?? 0);
  const paidAmount = Number(inv?.paidAmount ?? inv?.paid_amount ?? 0);
  const balanceDue = inv?.remainingBalance !== undefined ? Number(inv.remainingBalance) : Math.max(0, total - paidAmount);
  const subtotal = Number(inv?.subtotal ?? total);
  const cgst = Number(inv?.cgst ?? 0);
  const sgst = Number(inv?.sgst ?? 0);
  const igst = Number(inv?.igst ?? 0);
  const taxTotal = Number(inv?.totalGst ?? inv?.total_gst ?? inv?.totalTax ?? cgst + sgst + igst);
  const discountTotal = Number(inv?.discount ?? inv?.discountTotal ?? 0);

  const rawLines = Array.isArray(inv?.lines) ? inv.lines : Array.isArray(inv?.items) ? inv.items : [];
  const items: UniversalInvoiceLine[] = rawLines.map((l: any, idx: number) => {
    const qty = Number(l.qty ?? l.quantity ?? 1);
    const rate = Number(l.rate ?? l.unitPrice ?? l.price ?? 0);
    const taxAmt = Number(l.gst_amount ?? l.taxAmount ?? 0);
    const baseAmt = Number(l.amount ?? qty * rate);
    return {
      id: l.id || `line-${idx}`,
      name: l.name || l.description || l.productName || `Item ${idx + 1}`,
      description: l.name && l.description && l.name !== l.description ? l.description : "",
      sku: l.sku || "",
      hsnSac: l.hsn_sac || l.hsnSac || "",
      unit: l.unit || "Pcs",
      quantity: qty,
      unitPrice: rate,
      discountPercent: Number(l.discountPercent ?? 0),
      discountAmount: Number(l.discountAmount ?? 0),
      taxRate: Number(l.gst_rate ?? l.taxRate ?? 0),
      taxAmount: taxAmt,
      lineTotal: Number(l.lineTotal ?? baseAmt + taxAmt),
    };
  });

  const formatDate = (d?: string | null) => {
    if (!d) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    const parsed = new Date(d);
    return Number.isNaN(parsed.getTime()) ? String(d) : parsed.toISOString().slice(0, 10);
  };

  return {
    id: inv?.id,
    documentLabel: inv?.documentLabel || "TAX INVOICE",
    invoiceNo: inv?.number || inv?.invoiceNo || inv?.id || "INV-0001",
    status: inv?.status || (balanceDue <= 0 ? "paid" : paidAmount > 0 ? "partial" : "sent"),
    issueDate: formatDate(inv?.date || inv?.created_at || new Date().toISOString()),
    dueDate: formatDate(inv?.dueDate || inv?.due_date),
    customerName: inv?.client || inv?.customerName || inv?.customer?.name || "Valued Customer",
    customerEmail: inv?.clientEmail || inv?.client_email || inv?.customer?.email || "",
    customerPhone: inv?.clientPhone || inv?.client_phone || inv?.customer?.phone || "",
    customerAddress: inv?.clientAddress || inv?.client_address || inv?.customer?.address || "",
    customerGstin: inv?.clientGstin || inv?.client_gstin || inv?.customerGstin || inv?.customer?.gstin || "",
    paymentMethod: inv?.paymentMethod || inv?.payments?.[0]?.method || "",
    warehouseName: inv?.warehouseName || inv?.warehouse?.name || "",
    taxMode: inv?.taxMode || inv?.tax_mode || "sgst_cgst",
    subtotal,
    discountTotal,
    cgst,
    sgst,
    igst,
    taxTotal,
    grandTotal: total,
    paidAmount,
    balanceDue,
    notes: inv?.notes || "",
    terms: inv?.terms || "",
    items,
    payments: Array.isArray(inv?.payments) ? inv.payments : [],
  };
}

/**
 * Normalizes any POS Sale object into UniversalReceiptData.
 */
export function normalizePosReceiptRecord(sale: any): UniversalReceiptData {
  const cgst = Number(sale?.cgst ?? 0);
  const sgst = Number(sale?.sgst ?? 0);
  const igst = Number(sale?.igst ?? 0);
  const rawItems = Array.isArray(sale?.items) ? sale.items : [];
  return {
    receiptNo: sale?.receiptNo || sale?.invoiceNo || "POS-000001",
    date: sale?.date || new Date().toLocaleString(),
    cashier: sale?.cashier || "",
    customerName: sale?.customer || sale?.customerName || "Walk-in Customer",
    customerPhone: sale?.customerPhone || "",
    customerGstin: sale?.customerGstin || "",
    paymentMode: sale?.paymentMode || "Cash",
    taxMode: sale?.taxMode || "sgst_cgst",
    subtotal: Number(sale?.subtotal ?? sale?.total ?? 0),
    discountAmt: Number(sale?.discountAmt ?? 0),
    cgst,
    sgst,
    igst,
    taxTotal: Number(sale?.taxTotal ?? cgst + sgst + igst),
    total: Number(sale?.total ?? 0),
    paidAmount: sale?.paidAmount !== undefined ? Number(sale.paidAmount) : Number(sale?.total ?? 0),
    changeDue: sale?.changeDue !== undefined ? Number(sale.changeDue) : 0,
    items: rawItems.map((it: any, idx: number) => ({
      id: it.id || `pos-item-${idx}`,
      name: it.name || it.productName || `Item ${idx + 1}`,
      sku: it.sku || it.code || "",
      qty: Number(it.qty ?? it.quantity ?? 1),
      price: Number(it.price ?? it.unitPrice ?? 0),
      total: Number(it.total ?? Number(it.price ?? 0) * Number(it.qty ?? 1)),
    })),
  };
}

export function buildPreviewInvoiceData(config: TenantInvoiceTemplateConfig): UniversalInvoiceData {
  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
  return {
    documentLabel: config.invoiceTemplateId === "gst-tax-pro" ? "TAX INVOICE" : "INVOICE",
    invoiceNo: `INV-${new Date().getFullYear()}-0148`,
    status: "paid",
    issueDate: today,
    dueDate: due,
    customerName: "Apex Global Enterprises",
    customerEmail: "accounts@apexglobal.com",
    customerPhone: "+91 98765 43210",
    customerAddress: "400 Commerce Boulevard, Suite 1200, Business District",
    customerGstin: "29AABCA8095Q1Z5",
    paymentMethod: "Bank Transfer / UPI",
    warehouseName: "Primary Operations Hub",
    taxMode: "sgst_cgst",
    subtotal: 42500,
    discountTotal: 2500,
    cgst: 3600,
    sgst: 3600,
    igst: 0,
    taxTotal: 7200,
    grandTotal: 47200,
    paidAmount: 47200,
    balanceDue: 0,
    notes: config.defaultNotes,
    terms: config.defaultTerms,
    items: [
      {
        id: "p1",
        name: "Enterprise Cloud Subscription",
        description: "Annual multi-user workspace license with automated backups",
        sku: "LIC-CLD-01",
        hsnSac: "998314",
        quantity: 1,
        unitPrice: 25000,
        taxRate: 18,
        taxAmount: 4500,
        lineTotal: 29500,
      },
      {
        id: "p2",
        name: "Implementation & Setup",
        description: "Onboarding, data migration, and workflow configuration",
        sku: "SVC-ONB-02",
        hsnSac: "998313",
        quantity: 1,
        unitPrice: 12500,
        discountPercent: 20,
        discountAmount: 2500,
        taxRate: 18,
        taxAmount: 1800,
        lineTotal: 11800,
      },
      {
        id: "p3",
        name: "Priority Support Package",
        description: "24/7 SLA support coverage for operations team",
        sku: "SUP-24X7",
        hsnSac: "998316",
        quantity: 2,
        unitPrice: 2500,
        taxRate: 18,
        taxAmount: 900,
        lineTotal: 5900,
      },
    ],
  };
}

export function buildPreviewReceiptData(): UniversalReceiptData {
  return {
    receiptNo: "POS-842910",
    date: new Date().toLocaleString(),
    cashier: "Desk Counter #01",
    customerName: "Walk-in Customer",
    customerPhone: "+91 98112 00452",
    customerGstin: "29AABCA8095Q1Z5",
    paymentMode: "UPI / Card",
    taxMode: "sgst_cgst",
    subtotal: 2450,
    discountAmt: 150,
    cgst: 207,
    sgst: 207,
    igst: 0,
    taxTotal: 414,
    total: 2714,
    paidAmount: 2800,
    changeDue: 86,
    items: [
      { id: "r1", name: "Wireless Barcode Scanner", sku: "POS-101", qty: 1, price: 1650, total: 1650 },
      { id: "r2", name: "Thermal Paper Roll (Pack of 5)", sku: "POS-204", qty: 2, price: 400, total: 800 },
    ],
  };
}
