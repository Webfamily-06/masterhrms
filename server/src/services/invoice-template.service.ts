import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";
import { prisma } from "../prisma";
import { getUploadsRoot } from "./media/media.service";
import { SsrfGuardService } from "./security/ssrf-guard.service";

// Ensure serverless NFT bundles PDFKit standard fonts cleanly
try {
  require.resolve("pdfkit/js/standard-fonts/Helvetica.cjs");
  require.resolve("pdfkit/js/standard-fonts/HelveticaBold.cjs");
  require.resolve("pdfkit/js/standard-fonts/HelveticaOblique.cjs");
  require.resolve("pdfkit/js/standard-fonts/HelveticaBoldOblique.cjs");
} catch {
  // Handled gracefully when running in bundled/standalone mode
}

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

export const DEFAULT_INVOICE_TEMPLATE_CONFIG: TenantInvoiceTemplateConfig = {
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
  defaultTerms: "Payment is due within 15 days from the invoice date. Please quote the invoice number as payment reference.",
  defaultNotes: "Thank you for your business!",
  receiptFooterMessage: "Thank you for shopping with us! Visit again.",
  authorizedSignatoryLabel: "Authorized Signatory",
  paperSize: "A4",
  receiptPaperWidth: "80mm",
  applyToProposals: true,
};

export const VALID_INVOICE_TEMPLATE_IDS: InvoiceTemplateId[] = [
  "classic-clean",
  "accent-banner",
  "gst-tax-pro",
  "bordered-modern",
  "executive-split",
  "minimal-stripe",
  "gradient-hero",
  "left-sidebar-rail",
  "compact-ledger",
  "dark-obsidian",
  "dark-midnight",
  "dark-carbon-pro",
];

export const VALID_RECEIPT_TEMPLATE_IDS: ReceiptTemplateId[] = [
  "pos-classic-dashed",
  "pos-modern-compact",
  "pos-gst-retail",
  "pos-boxed-clean",
  "pos-dark-digital",
  "pos-minimal-fast",
];

const SETTING_GROUP = "billing_templates";
const SETTING_KEY = "invoice.template.config";

export interface ResolvedTenantOrganization {
  id: string;
  name: string;
  legalName: string;
  logoUrl: string | null;
  address: string;
  city: string;
  state: string;
  phone: string;
  email: string;
  website: string;
  gstin: string;
  pan: string;
  currency: string;
}

export async function resolveTenantOrganization(tenantId: string): Promise<ResolvedTenantOrganization> {
  const [tenant, companyProfile, gstReg] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, logoUrl: true, address: true, phone: true, currency: true },
    }),
    (prisma as any).companyProfile
      ? (prisma as any).companyProfile
          .findUnique({
            where: { tenantId },
            select: {
              legalName: true,
              tradeName: true,
              pan: true,
              phone: true,
              email: true,
              website: true,
              registeredAddress: true,
              registeredCity: true,
              registeredState: true,
            },
          })
          .catch(() => null)
      : Promise.resolve(null),
    prisma.gSTRegistration
      ? prisma.gSTRegistration
          .findFirst({
            where: { tenantId },
            orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
            select: { gstin: true, legalName: true, tradeName: true, stateCode: true },
          })
          .catch(() => null)
      : Promise.resolve(null),
  ]);

  const addressParts = [
    companyProfile?.registeredAddress || tenant?.address || "",
    companyProfile?.registeredCity || "",
    companyProfile?.registeredState || gstReg?.stateCode || "",
  ].filter(Boolean);

  return {
    id: tenantId,
    name: companyProfile?.tradeName || tenant?.name || companyProfile?.legalName || "Master HRMS",
    legalName: companyProfile?.legalName || tenant?.name || "Master HRMS",
    logoUrl: tenant?.logoUrl || null,
    address: addressParts.join(", "),
    city: companyProfile?.registeredCity || "",
    state: companyProfile?.registeredState || gstReg?.stateCode || "",
    phone: companyProfile?.phone || tenant?.phone || "",
    email: companyProfile?.email || "",
    website: companyProfile?.website || "",
    gstin: gstReg?.gstin || "",
    pan: companyProfile?.pan || "",
    currency: tenant?.currency || "INR",
  };
}

export async function getTenantTemplateSettings(tenantId: string): Promise<{
  config: TenantInvoiceTemplateConfig;
  organization: ResolvedTenantOrganization;
}> {
  const [row, organization] = await Promise.all([
    prisma.setting
      .findUnique({
        where: {
          scope_scopeId_key: {
            scope: "TENANT",
            scopeId: tenantId,
            key: SETTING_KEY,
          },
        },
      })
      .catch(() => null),
    resolveTenantOrganization(tenantId),
  ]);

  const stored = (row?.valueJson && typeof row.valueJson === "object" ? row.valueJson : {}) as Partial<TenantInvoiceTemplateConfig>;

  const merged: TenantInvoiceTemplateConfig = {
    ...DEFAULT_INVOICE_TEMPLATE_CONFIG,
    ...stored,
    invoiceTemplateId: VALID_INVOICE_TEMPLATE_IDS.includes(stored.invoiceTemplateId as InvoiceTemplateId)
      ? (stored.invoiceTemplateId as InvoiceTemplateId)
      : DEFAULT_INVOICE_TEMPLATE_CONFIG.invoiceTemplateId,
    receiptTemplateId: VALID_RECEIPT_TEMPLATE_IDS.includes(stored.receiptTemplateId as ReceiptTemplateId)
      ? (stored.receiptTemplateId as ReceiptTemplateId)
      : DEFAULT_INVOICE_TEMPLATE_CONFIG.receiptTemplateId,
    accentColorMode: stored.accentColorMode === "custom" ? "custom" : "workspace",
    customAccentColor:
      typeof stored.customAccentColor === "string" && /^#[0-9A-Fa-f]{6}$/.test(stored.customAccentColor.trim())
        ? stored.customAccentColor.trim().toUpperCase()
        : DEFAULT_INVOICE_TEMPLATE_CONFIG.customAccentColor,
    paperSize: stored.paperSize === "Letter" ? "Letter" : "A4",
    receiptPaperWidth: stored.receiptPaperWidth === "58mm" ? "58mm" : "80mm",
  };

  return { config: merged, organization };
}

export async function saveTenantTemplateSettings(
  tenantId: string,
  input: Partial<TenantInvoiceTemplateConfig>,
  userId?: string | null,
): Promise<{
  config: TenantInvoiceTemplateConfig;
  organization: ResolvedTenantOrganization;
}> {
  const existing = await getTenantTemplateSettings(tenantId);
  const next: TenantInvoiceTemplateConfig = {
    ...existing.config,
    ...input,
    invoiceTemplateId: VALID_INVOICE_TEMPLATE_IDS.includes(input.invoiceTemplateId as InvoiceTemplateId)
      ? (input.invoiceTemplateId as InvoiceTemplateId)
      : existing.config.invoiceTemplateId,
    receiptTemplateId: VALID_RECEIPT_TEMPLATE_IDS.includes(input.receiptTemplateId as ReceiptTemplateId)
      ? (input.receiptTemplateId as ReceiptTemplateId)
      : existing.config.receiptTemplateId,
    accentColorMode: input.accentColorMode === "custom" ? "custom" : input.accentColorMode === "workspace" ? "workspace" : existing.config.accentColorMode,
    customAccentColor:
      typeof input.customAccentColor === "string" && /^#[0-9A-Fa-f]{6}$/.test(input.customAccentColor.trim())
        ? input.customAccentColor.trim().toUpperCase()
        : existing.config.customAccentColor,
    paperSize: input.paperSize === "Letter" ? "Letter" : input.paperSize === "A4" ? "A4" : existing.config.paperSize,
    receiptPaperWidth:
      input.receiptPaperWidth === "58mm"
        ? "58mm"
        : input.receiptPaperWidth === "80mm"
          ? "80mm"
          : existing.config.receiptPaperWidth,
  };

  await prisma.setting.upsert({
    where: {
      scope_scopeId_key: {
        scope: "TENANT",
        scopeId: tenantId,
        key: SETTING_KEY,
      },
    },
    create: {
      scope: "TENANT",
      scopeId: tenantId,
      group: SETTING_GROUP,
      key: SETTING_KEY,
      valueJson: next as any,
      valueType: "json",
      isSecret: false,
      updatedBy: userId || null,
    },
    update: {
      valueJson: next as any,
      updatedBy: userId || null,
      version: { increment: 1 },
    },
  });

  return { config: next, organization: existing.organization };
}

// =========================================================================
// UNIVERSAL TEMPLATE-AWARE PDF GENERATOR (PDFKit)
// =========================================================================

export interface UniversalPdfLine {
  name: string;
  description?: string;
  sku?: string;
  hsnSac?: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  discountAmount?: number;
  taxRate?: number;
  taxAmount?: number;
  lineTotal: number;
}

export interface UniversalInvoicePdfPayload {
  documentLabel?: string; // e.g., "TAX INVOICE", "INVOICE", "SALES RECEIPT"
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
  subtotal: number;
  discountTotal: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  taxTotal: number;
  grandTotal: number;
  paidAmount?: number;
  balanceDue?: number;
  notes?: string;
  terms?: string;
  items: UniversalPdfLine[];
  currencyCode?: string;
  currencySymbol?: string;
}

function sanitizeHex(hex?: string | null, fallback = "#0D6EFD"): string {
  if (!hex) return fallback;
  const t = hex.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(t)) return t;
  return fallback;
}

function softTint(hex: string, alpha = 0.1): string {
  const clean = sanitizeHex(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const mix = (c: number) => Math.round(255 - (255 - c) * alpha).toString(16).padStart(2, "0");
  return `#${mix(r)}${mix(g)}${mix(b)}`;
}

function formatMoneyForPdf(amount: number, symbol?: string, code?: string): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const formatted = safe.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sym = (symbol || "").trim();
  const c = (code || "").trim().toUpperCase();
  if (sym === "₹" || c === "INR") return `Rs. ${formatted}`;
  if (sym === "$" || sym === "€" || sym === "£") return `${sym}${formatted}`;
  return `${c || "$"} ${formatted}`;
}

function numberToWordsSimple(amount: number): string {
  const num = Math.round(Math.max(0, Number(amount || 0)));
  if (num === 0) return "Zero Only";
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const conv = (n: number): string => {
    if (n === 0) return "";
    if (n < 20) return ones[n] + " ";
    if (n < 100) return tens[Math.floor(n / 10)] + " " + ones[n % 10] + " ";
    if (n < 1000) return ones[Math.floor(n / 100)] + " Hundred " + conv(n % 100);
    if (n < 100000) return conv(Math.floor(n / 1000)) + "Thousand " + conv(n % 1000);
    if (n < 10000000) return conv(Math.floor(n / 100000)) + "Lakh " + conv(n % 100000);
    return conv(Math.floor(n / 10000000)) + "Crore " + conv(n % 10000000);
  };
  return `${conv(num).trim()} Only`;
}

async function resolveLogoBuf(logoUrl?: string | null): Promise<Buffer | null> {
  if (!logoUrl) return null;
  const clean = logoUrl.trim();
  try {
    if (clean.startsWith("/uploads/") || clean.startsWith("uploads/")) {
      const uploadsRoot = path.resolve(getUploadsRoot());
      const relPath = clean.replace(/^\/?uploads\/+/i, "");
      const localPath = path.resolve(uploadsRoot, relPath);
      if (
        (localPath === uploadsRoot || localPath.startsWith(uploadsRoot + path.sep)) &&
        fs.existsSync(localPath) &&
        /\.(png|jpe?g)$/i.test(localPath)
      ) {
        return fs.readFileSync(localPath);
      }
    }
    if (/^https?:\/\//i.test(clean) && /\.(png|jpe?g)(\?|$)/i.test(clean)) {
      const safe = await SsrfGuardService.assertSafeOutboundUrl(clean, {
        allowHttpInDev: process.env.NODE_ENV !== "production",
      });
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 2000);
      try {
        const res = await fetch(safe.url, { signal: controller.signal, redirect: "error" });
        if (res.ok && /image\/(png|jpe?g)/i.test(res.headers.get("content-type") || "")) {
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length > 0 && buf.length <= 2_000_000) return buf;
        }
      } finally {
        clearTimeout(t);
      }
    }
  } catch {
    // fallback monogram
  }
  return null;
}

export async function generateThemedInvoicePdf(params: {
  invoice: UniversalInvoicePdfPayload;
  organization: ResolvedTenantOrganization;
  config: TenantInvoiceTemplateConfig;
  workspacePrimaryColor?: string | null;
}): Promise<Buffer> {
  const { invoice, organization, config, workspacePrimaryColor } = params;
  const templateId = config.invoiceTemplateId || "classic-clean";
  const isDark = templateId.startsWith("dark-");
  const isBanner = templateId === "accent-banner" || templateId === "gradient-hero" || templateId === "executive-split";
  const isSidebar = templateId === "left-sidebar-rail";
  const isBordered = templateId === "bordered-modern";
  const isGst = templateId === "gst-tax-pro";

  const accent =
    config.accentColorMode === "custom"
      ? sanitizeHex(config.customAccentColor, "#0D6EFD")
      : sanitizeHex(workspacePrimaryColor, "#0D6EFD");
  const accentSoft = isDark ? "#1E293B" : softTint(accent, 0.09);
  const accentBorder = isDark ? "#334155" : softTint(accent, 0.3);

  const pageBg = isDark ? "#0B1120" : "#FFFFFF";
  const cardBg = isDark ? "#111827" : "#F8FAFC";
  const borderCol = isDark ? "#1F2937" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#64748B";
  const tableHeaderBg = isDark ? "#1E293B" : isBanner || isGst ? accent : "#0F172A";

  const logoBuf = config.showLogo ? await resolveLogoBuf(organization.logoUrl) : null;
  const money = (n: number) => formatMoneyForPdf(n, invoice.currencySymbol, invoice.currencyCode || organization.currency);

  return new Promise<Buffer>((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: config.paperSize === "Letter" ? "LETTER" : "A4",
        margin: 40,
        bufferPages: true,
        info: {
          Title: `${invoice.documentLabel || "Invoice"} #${invoice.invoiceNo}`,
          Author: organization.name,
        },
      });

      const chunks: Buffer[] = [];
      doc.on("data", (c: Buffer) => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", (err: Error) => reject(err));

      const paintPageChrome = () => {
        if (isDark) {
          doc.rect(0, 0, doc.page.width, doc.page.height).fill(pageBg);
        }
        if (isSidebar) {
          doc.rect(0, 0, 14, doc.page.height).fill(accent);
        }
        if (isBordered) {
          doc.roundedRect(24, 24, doc.page.width - 48, doc.page.height - 48, 8).strokeColor(accentBorder).lineWidth(1.2).stroke();
        }
      };

      paintPageChrome();

      const leftX = isSidebar ? 46 : 40;
      const rightEdgeX = doc.page.width - 40;
      const contentWidth = rightEdgeX - leftX;
      const bottomLimit = doc.page.height - 76;
      let y = 34;

      // ─── HEADER ───
      if (isBanner) {
        const bannerBg = templateId === "executive-split" ? "#0F172A" : accent;
        doc.roundedRect(leftX, y, contentWidth, 74, 8).fill(bannerBg);
        if (templateId === "executive-split") {
          doc.rect(leftX, y, contentWidth, 4).fill(accent);
        }
        if (logoBuf) {
          try {
            doc.image(logoBuf, leftX + 16, y + 16, { fit: [110, 38] });
          } catch {}
        } else if (config.showLogo) {
          doc.font("Helvetica-Bold").fontSize(15).fillColor("#FFFFFF").text(organization.name, leftX + 18, y + 18, { width: 280 });
          if (organization.address) {
            doc.font("Helvetica").fontSize(8).fillColor("#E2E8F0").text(organization.address, leftX + 18, y + 38, { width: 280, ellipsis: true });
          }
          if (organization.gstin) {
            doc.font("Helvetica").fontSize(8).fillColor("#E2E8F0").text(`GSTIN: ${organization.gstin}`, leftX + 18, y + 51, { width: 280 });
          }
        }
        doc.font("Helvetica-Bold").fontSize(18).fillColor("#FFFFFF").text((invoice.documentLabel || "INVOICE").toUpperCase(), rightEdgeX - 210, y + 16, { width: 194, align: "right" });
        doc.font("Helvetica-Bold").fontSize(11).fillColor("#FFFFFF").text(`#${invoice.invoiceNo}`, rightEdgeX - 210, y + 39, { width: 194, align: "right" });
        doc.font("Helvetica").fontSize(8).fillColor("#E2E8F0").text(`Status: ${String(invoice.status || "UNPAID").toUpperCase()}`, rightEdgeX - 210, y + 54, { width: 194, align: "right" });
        y += 88;
      } else {
        // Top accent bar
        doc.rect(leftX, y, contentWidth, 4).fill(accent);
        y += 16;
        const topY = y;

        // Left: Logo & Organization
        if (logoBuf) {
          try {
            doc.image(logoBuf, leftX, y, { fit: [120, 36] });
            y += 42;
          } catch {
            y += 4;
          }
        } else if (config.showLogo) {
          const initials = (organization.name || "MH").split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join("").toUpperCase();
          doc.roundedRect(leftX, y, 34, 34, 6).fill(accent);
          doc.font("Helvetica-Bold").fontSize(12).fillColor("#FFFFFF").text(initials, leftX, y + 10, { width: 34, align: "center" });
          doc.font("Helvetica-Bold").fontSize(14).fillColor(textPrimary).text(organization.name, leftX + 44, y + 2, { width: 250 });
          let subY = y + 19;
          doc.font("Helvetica").fontSize(8).fillColor(textMuted);
          if (organization.address) {
            doc.text(organization.address, leftX + 44, subY, { width: 250 });
            subY += 11;
          }
          const contact = [organization.email, organization.phone].filter(Boolean).join("  •  ");
          if (contact) {
            doc.text(contact, leftX + 44, subY, { width: 250 });
            subY += 11;
          }
          if (organization.gstin) {
            doc.font("Helvetica-Bold").fillColor(textPrimary).text(`GSTIN: ${organization.gstin}`, leftX + 44, subY, { width: 250 });
            subY += 11;
          }
          y = Math.max(y + 40, subY);
        } else {
          doc.font("Helvetica-Bold").fontSize(14).fillColor(textPrimary).text(organization.name, leftX, y, { width: 280 });
          y += 22;
        }

        // Right: Invoice Title & Number
        const rW = 200;
        const rX = rightEdgeX - rW;
        doc.font("Helvetica-Bold").fontSize(9).fillColor(accent).text((invoice.documentLabel || (isGst ? "TAX INVOICE" : "INVOICE")).toUpperCase(), rX, topY, { width: rW, align: "right" });
        doc.font("Helvetica-Bold").fontSize(17).fillColor(textPrimary).text(`#${invoice.invoiceNo}`, rX, topY + 13, { width: rW, align: "right" });
        doc.font("Helvetica-Bold").fontSize(8.5).fillColor(accent).text(String(invoice.status || "UNPAID").toUpperCase(), rX, topY + 34, { width: rW, align: "right" });

        y = Math.max(y, topY + 48) + 10;
        doc.strokeColor(borderCol).lineWidth(1).moveTo(leftX, y).lineTo(rightEdgeX, y).stroke();
        y += 14;
      }

      // ─── METADATA CARD (Customer + Dates) ───
      const metaH = 78;
      doc.roundedRect(leftX, y, contentWidth, metaH, 6).fillAndStroke(cardBg, borderCol);
      const half = (contentWidth - 32) / 2;

      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(textMuted).text("BILL TO", leftX + 14, y + 10, { width: half });
      doc.font("Helvetica-Bold").fontSize(11).fillColor(textPrimary).text(invoice.customerName || "Valued Customer", leftX + 14, y + 22, { width: half });
      let cY = y + 36;
      doc.font("Helvetica").fontSize(8).fillColor(textMuted);
      if (invoice.customerEmail) {
        doc.text(invoice.customerEmail, leftX + 14, cY, { width: half });
        cY += 11;
      }
      if (invoice.customerAddress) {
        doc.text(invoice.customerAddress, leftX + 14, cY, { width: half, ellipsis: true });
        cY += 11;
      }
      if (invoice.customerGstin) {
        doc.font("Helvetica-Bold").fillColor(textPrimary).text(`GSTIN: ${invoice.customerGstin}`, leftX + 14, cY, { width: half });
      }

      const col2X = leftX + half + 18;
      const qW = half / 2 - 4;
      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(textMuted).text("INVOICE DATE", col2X, y + 10, { width: qW });
      doc.font("Helvetica-Bold").fontSize(9).fillColor(textPrimary).text(invoice.issueDate || "—", col2X, y + 21, { width: qW });

      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(textMuted).text("DUE DATE", col2X + qW + 6, y + 10, { width: qW });
      doc.font("Helvetica-Bold").fontSize(9).fillColor(textPrimary).text(invoice.dueDate || "—", col2X + qW + 6, y + 21, { width: qW });

      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(textMuted).text("PAYMENT", col2X, y + 44, { width: qW });
      doc.font("Helvetica-Bold").fontSize(9).fillColor(accent).text(invoice.paymentMethod || "Standard", col2X, y + 55, { width: qW });

      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(textMuted).text("TOTAL DUE", col2X + qW + 6, y + 44, { width: qW });
      doc.font("Helvetica-Bold").fontSize(9.5).fillColor(textPrimary).text(money(invoice.balanceDue ?? invoice.grandTotal), col2X + qW + 6, y + 55, { width: qW });

      y += metaH + 18;

      // ─── LINE ITEMS TABLE ───
      const cols = [
        { label: "#", x: leftX, w: 22, align: "center" as const },
        { label: config.showHsnSac ? "ITEM / HSN-SAC" : "ITEM / DESCRIPTION", x: leftX + 22, w: 210, align: "left" as const },
        { label: "QTY", x: leftX + 232, w: 40, align: "center" as const },
        { label: "RATE", x: leftX + 272, w: 76, align: "right" as const },
        { label: "TAX", x: leftX + 348, w: 76, align: "right" as const },
        { label: "AMOUNT", x: leftX + 424, w: contentWidth - 424, align: "right" as const },
      ];

      const drawHead = () => {
        doc.roundedRect(leftX, y, contentWidth, 24, 4).fill(tableHeaderBg);
        doc.font("Helvetica-Bold").fontSize(7.5).fillColor("#FFFFFF");
        for (const c of cols) {
          doc.text(c.label, c.x + 4, y + 8, { width: c.w - 8, align: c.align });
        }
        y += 26;
      };
      drawHead();

      const items = invoice.items.length > 0 ? invoice.items : [{ name: "Invoice Charge", quantity: 1, unitPrice: invoice.grandTotal, lineTotal: invoice.grandTotal }];
      items.forEach((item, idx) => {
        doc.font("Helvetica-Bold").fontSize(8.5);
        const nameH = doc.heightOfString(item.name || "Item", { width: cols[1].w - 8 });
        const metaLine = [config.showHsnSac && item.hsnSac ? `HSN: ${item.hsnSac}` : "", item.sku ? `SKU: ${item.sku}` : "", item.description || ""].filter(Boolean).join(" • ");
        doc.font("Helvetica").fontSize(7.2);
        const metaH2 = metaLine ? doc.heightOfString(metaLine, { width: cols[1].w - 8 }) + 2 : 0;
        const rowH = Math.max(28, nameH + metaH2 + 12);

        if (y + rowH > bottomLimit) {
          doc.addPage();
          paintPageChrome();
          y = 40;
          drawHead();
        }

        if (idx % 2 === 1) {
          doc.rect(leftX, y, contentWidth, rowH).fill(cardBg);
        }

        const rTop = y + 7;
        doc.font("Helvetica").fontSize(8).fillColor(textMuted).text(String(idx + 1), cols[0].x + 2, rTop, { width: cols[0].w - 4, align: "center" });
        doc.font("Helvetica-Bold").fontSize(8.5).fillColor(textPrimary).text(item.name || "Item", cols[1].x + 4, rTop, { width: cols[1].w - 8 });
        if (metaLine) {
          doc.font("Helvetica").fontSize(7.2).fillColor(textMuted).text(metaLine, cols[1].x + 4, rTop + nameH + 2, { width: cols[1].w - 8 });
        }
        doc.font("Helvetica-Bold").fontSize(8.5).fillColor(textPrimary).text(String(item.quantity), cols[2].x + 2, rTop, { width: cols[2].w - 4, align: "center" });
        doc.font("Helvetica").fontSize(8.5).fillColor(textPrimary).text(money(item.unitPrice), cols[3].x + 4, rTop, { width: cols[3].w - 8, align: "right" });
        const taxDisplay = item.taxAmount && item.taxAmount > 0 ? `${money(item.taxAmount)}${item.taxRate ? ` (${item.taxRate}%)` : ""}` : "—";
        doc.font("Helvetica").fontSize(8).fillColor(textMuted).text(taxDisplay, cols[4].x + 4, rTop, { width: cols[4].w - 8, align: "right" });
        doc.font("Helvetica-Bold").fontSize(8.5).fillColor(textPrimary).text(money(item.lineTotal), cols[5].x + 4, rTop, { width: cols[5].w - 6, align: "right" });

        y += rowH;
        doc.strokeColor(borderCol).lineWidth(0.5).moveTo(leftX, y).lineTo(rightEdgeX, y).stroke();
      });

      y += 16;

      // ─── SUMMARY + NOTES/BANK ───
      if (y + 130 > bottomLimit) {
        doc.addPage();
        paintPageChrome();
        y = 40;
      }

      const startY = y;
      const sumW = 220;
      const sumX = rightEdgeX - sumW;
      const leftW = contentWidth - sumW - 18;

      let leftEnd = startY;
      const notesBody = invoice.notes || config.defaultNotes;
      const termsBody = invoice.terms || config.defaultTerms;
      if (notesBody || (config.showBankDetails && config.bankDetails) || termsBody) {
        let blockY = startY;
        if (config.showAmountInWords) {
          doc.font("Helvetica-Bold").fontSize(7.5).fillColor(textMuted).text("AMOUNT IN WORDS", leftX, blockY, { width: leftW });
          doc.font("Helvetica-Oblique").fontSize(8.5).fillColor(textPrimary).text(numberToWordsSimple(invoice.grandTotal), leftX, blockY + 11, { width: leftW });
          blockY += 28;
        }
        if (config.showBankDetails && config.bankDetails) {
          doc.font("Helvetica-Bold").fontSize(7.5).fillColor(textMuted).text("BANK / PAYMENT DETAILS", leftX, blockY, { width: leftW });
          doc.font("Helvetica").fontSize(8).fillColor(textPrimary).text(config.bankDetails, leftX, blockY + 11, { width: leftW });
          blockY += doc.heightOfString(config.bankDetails, { width: leftW }) + 18;
        }
        if (notesBody || termsBody) {
          doc.font("Helvetica-Bold").fontSize(7.5).fillColor(textMuted).text("TERMS & NOTES", leftX, blockY, { width: leftW });
          const combined = [notesBody, termsBody].filter(Boolean).join("\n");
          doc.font("Helvetica").fontSize(8).fillColor(textMuted).text(combined, leftX, blockY + 11, { width: leftW });
          blockY += doc.heightOfString(combined, { width: leftW }) + 18;
        }
        leftEnd = blockY;
      }

      let sY = startY;
      const rowS = (label: string, val: string, col = textPrimary) => {
        doc.font("Helvetica").fontSize(8.5).fillColor(textMuted).text(label, sumX + 8, sY, { width: 95 });
        doc.font("Helvetica-Bold").fontSize(8.5).fillColor(col).text(val, sumX + 102, sY, { width: sumW - 110, align: "right" });
        sY += 17;
      };
      rowS("Subtotal", money(invoice.subtotal));
      if (config.showDiscount && invoice.discountTotal > 0) {
        rowS("Discount", `-${money(invoice.discountTotal)}`, "#E11D48");
      }
      if (config.showTaxBreakdown) {
        if ((invoice.cgst || 0) > 0 || (invoice.sgst || 0) > 0) {
          rowS("CGST", money(invoice.cgst || 0));
          rowS("SGST", money(invoice.sgst || 0));
        } else if ((invoice.igst || 0) > 0) {
          rowS("IGST", money(invoice.igst || 0));
        } else {
          rowS("Tax", money(invoice.taxTotal));
        }
      }

      sY += 4;
      doc.roundedRect(sumX, sY, sumW, 34, 6).fillAndStroke(accentSoft, accentBorder);
      doc.font("Helvetica-Bold").fontSize(9).fillColor(textPrimary).text("GRAND TOTAL", sumX + 10, sY + 11, { width: 92 });
      doc.font("Helvetica-Bold").fontSize(12.5).fillColor(accent).text(money(invoice.grandTotal), sumX + 100, sY + 9, { width: sumW - 110, align: "right" });
      sY += 42;

      if (typeof invoice.paidAmount === "number" && invoice.paidAmount > 0) {
        rowS("Amount Paid", money(invoice.paidAmount), "#16A34A");
        rowS("Balance Due", money(Math.max(0, invoice.grandTotal - invoice.paidAmount)));
      }

      y = Math.max(leftEnd, sY) + 22;

      // ─── SIGNATURE ───
      if (config.showSignature) {
        if (y + 62 > bottomLimit) {
          doc.addPage();
          paintPageChrome();
          y = 48;
        }
        const sigW = (contentWidth - 40) / 2;
        doc.strokeColor(borderCol).lineWidth(0.75).moveTo(leftX, y + 28).lineTo(leftX + sigW, y + 28).stroke();
        doc.font("Helvetica-Bold").fontSize(8.5).fillColor(textPrimary).text(config.authorizedSignatoryLabel || "Authorized Signatory", leftX, y + 34, { width: sigW, lineBreak: false });
        doc.font("Helvetica").fontSize(7.5).fillColor(textMuted).text(organization.name, leftX, y + 46, { width: sigW, lineBreak: false });

        const s2X = leftX + sigW + 40;
        doc.strokeColor(borderCol).lineWidth(0.75).moveTo(s2X, y + 28).lineTo(s2X + sigW, y + 28).stroke();
        doc.font("Helvetica-Bold").fontSize(8.5).fillColor(textPrimary).text("Customer Signature", s2X, y + 34, { width: sigW, lineBreak: false });
        doc.font("Helvetica").fontSize(7.5).fillColor(textMuted).text(invoice.customerName || "Customer", s2X, y + 46, { width: sigW, lineBreak: false });
      }

      // ─── FOOTER ON EVERY PAGE (zero bottom margin to avoid blank overflow pages) ───
      const range = doc.bufferedPageRange();
      const today = new Date().toISOString().slice(0, 10);
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const savedBM = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        const fy = doc.page.height - 30;
        doc.strokeColor(borderCol).lineWidth(0.5).moveTo(leftX, fy - 7).lineTo(rightEdgeX, fy - 7).stroke();
        doc.font("Helvetica").fontSize(7.5).fillColor(textMuted).text(`${organization.name}  •  #${invoice.invoiceNo}  •  Generated ${today}`, leftX, fy, { width: contentWidth - 85, lineBreak: false });
        doc.font("Helvetica").fontSize(7.5).fillColor(textMuted).text(`Page ${i + 1} of ${range.count}`, rightEdgeX - 80, fy, { width: 80, align: "right", lineBreak: false });
        doc.page.margins.bottom = savedBM;
      }

      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}
