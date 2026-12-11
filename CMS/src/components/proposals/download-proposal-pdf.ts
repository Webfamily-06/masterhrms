"use client";

import { API_URL, getAuthToken } from "@/lib/api";
import type { SystemCurrencySettings } from "@/lib/currency";
import { toast } from "sonner";
import { type SalesProposal, getProposalStatusLabel } from "./types";

function rgbStringToHex(rgb: string, fallback = "#0D6EFD"): string {
  const m = rgb.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!m) return fallback;
  const toHex = (n: string) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, "0");
  return `#${toHex(m[1])}${toHex(m[2])}${toHex(m[3])}`.toUpperCase();
}

/**
 * Resolves the active workspace primary theme color as a #RRGGBB hex string.
 */
export function resolveActivePrimaryHex(fallback = "#0D6EFD"): string {
  if (typeof window === "undefined" || typeof document === "undefined") return fallback;
  try {
    const probe = document.createElement("span");
    probe.style.color = "var(--primary)";
    probe.style.display = "none";
    document.body.appendChild(probe);
    const computed = window.getComputedStyle(probe).color;
    document.body.removeChild(probe);
    if (computed && computed.startsWith("rgb")) {
      return rgbStringToHex(computed, fallback);
    }
  } catch {
    // ignore
  }
  return fallback;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  if (!/^[0-9A-Fa-f]{6}$/.test(full)) return [13, 110, 253];
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function formatClientPdfMoney(amount: number, currencyConfig?: Partial<SystemCurrencySettings> | null): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const formatted = safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sym = (currencyConfig?.currencySymbol || "").trim();
  const code = (currencyConfig?.defaultCurrency || "").trim().toUpperCase();
  if (sym === "₹" || code === "INR" || (!sym && !code)) {
    return `Rs. ${formatted}`;
  }
  if (sym === "$" || sym === "€" || sym === "£") {
    return `${sym}${formatted}`;
  }
  return `${code || sym} ${formatted}`;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const finalName = filename.toLowerCase().endsWith(".pdf") ? filename : `${filename}.pdf`;
  const typedBlob = new Blob([blob], { type: "application/pdf" });
  const url = URL.createObjectURL(typedBlob);
  const a = document.createElement("a");
  a.href = url;
  a.setAttribute("download", finalName);
  a.download = finalName;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a);
    URL.revokeObjectURL(url);
  }, 60_000);
}

/**
 * Client-side jsPDF fallback template matching the server PDFKit executive layout.
 */
async function generateClientSideProposalPdf(
  proposal: SalesProposal,
  organizationName: string,
  primaryHex: string,
  currencyConfig?: Partial<SystemCurrencySettings> | null,
) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const autoTable = (autoTableModule as any).default || autoTableModule;

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const [pr, pg, pb] = hexToRgbTuple(primaryHex);
  const money = (n: number) => formatClientPdfMoney(n, currencyConfig);

  // Top Accent Bar
  doc.setFillColor(pr, pg, pb);
  doc.rect(14, 10, 182, 2.2, "F");

  // Header Left: Organization
  doc.setFillColor(pr, pg, pb);
  doc.roundedRect(14, 17, 11, 11, 2, 2, "F");
  const initials =
    organizationName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "MH";
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text(initials, 19.5, 24, { align: "center" });

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(organizationName || "Master HRMS", 28, 22);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text("Official Sales Proposal Document", 28, 27);

  // Header Right: Document Label & Number
  doc.setTextColor(pr, pg, pb);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("SALES PROPOSAL", 196, 19, { align: "right" });
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(15);
  doc.text(`#${proposal.proposalNo}`, 196, 26, { align: "right" });
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Status: ${getProposalStatusLabel(proposal.status).toUpperCase()}`, 196, 31, { align: "right" });

  // Divider
  doc.setDrawColor(226, 232, 240);
  doc.line(14, 35, 196, 35);

  // Metadata Box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 39, 182, 28, 2.5, 2.5, "FD");
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(100, 116, 139);
  doc.text("PREPARED FOR (CUSTOMER)", 18, 45);
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(proposal.clientName || "Customer", 18, 51);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (proposal.clientEmail) doc.text(proposal.clientEmail, 18, 56.5);
  if (proposal.clientGstin) doc.text(`GSTIN: ${proposal.clientGstin}`, 18, 62);

  // Right Metadata Grid
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("PROPOSAL DATE", 108, 45);
  doc.text("DUE DATE", 152, 45);
  doc.text("WAREHOUSE", 108, 57);
  doc.text("PAYMENT TERMS", 152, 57);

  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(proposal.proposalDate || "—", 108, 50);
  if (proposal.isOverdue) doc.setTextColor(225, 29, 72);
  doc.text(`${proposal.dueDate || "—"}${proposal.isOverdue ? " (Overdue)" : ""}`, 152, 50);
  doc.setTextColor(pr, pg, pb);
  doc.text(proposal.warehouseName || "Main Fulfillment Center", 108, 62);
  doc.setTextColor(15, 23, 42);
  doc.text(proposal.terms || "Standard", 152, 62);

  // Line Items Table
  const items =
    Array.isArray(proposal.items) && proposal.items.length > 0
      ? proposal.items
      : [
          {
            id: "1",
            name: proposal.title,
            sku: "",
            description: "",
            quantity: 1,
            unitPrice: proposal.subtotal || proposal.totalAmount,
            discountPercent: 0,
            discountAmount: 0,
            taxes: [],
            taxRate: 0,
            taxAmount: proposal.taxTotal,
            lineSubtotal: proposal.subtotal || proposal.totalAmount,
            lineTotal: proposal.totalAmount,
          },
        ];

  const rows = items.map((item, i) => {
    const productCell = [item.name, item.sku ? `SKU: ${item.sku}` : "", item.description || ""]
      .filter(Boolean)
      .join("\n");
    const taxCell =
      item.taxes && item.taxes.length > 0
        ? `${item.taxes.map((t) => (t.name.includes("%") ? t.name : `${t.name} (${t.rate}%)`)).join("\n")}\n${money(item.taxAmount)}`
        : item.taxAmount > 0
          ? money(item.taxAmount)
          : "—";

    return [
      String(i + 1),
      productCell,
      String(item.quantity),
      money(item.unitPrice),
      item.discountPercent > 0 ? `${item.discountPercent}%\n(-${money(item.discountAmount)})` : "—",
      taxCell,
      money(item.lineTotal),
    ];
  });

  autoTable(doc, {
    startY: 73,
    head: [["#", "Product / Description", "Qty", "Unit Price", "Discount", "Tax", "Total"]],
    body: rows,
    theme: "striped",
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8, fontStyle: "bold" },
    bodyStyles: { fontSize: 8, textColor: [15, 23, 42], cellPadding: 3 },
    columnStyles: {
      0: { halign: "center", cellWidth: 10 },
      1: { cellWidth: 64 },
      2: { halign: "center", cellWidth: 14 },
      3: { halign: "right", cellWidth: 26 },
      4: { halign: "right", cellWidth: 20 },
      5: { halign: "right", cellWidth: 24 },
      6: { halign: "right", fontStyle: "bold", cellWidth: 24 },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 120) + 8;

  // Totals Block (Right)
  const sx = 122;
  let sy = finalY;
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text("Subtotal", sx, sy);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(money(proposal.subtotal), 196, sy, { align: "right" });
  sy += 6;

  if (proposal.discountTotal > 0) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text("Discount", sx, sy);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(225, 29, 72);
    doc.text(`-${money(proposal.discountTotal)}`, 196, sy, { align: "right" });
    sy += 6;
  }

  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text("Tax", sx, sy);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(money(proposal.taxTotal), 196, sy, { align: "right" });
  sy += 6;

  doc.setFillColor(Math.min(255, Math.round(255 - (255 - pr) * 0.1)), Math.min(255, Math.round(255 - (255 - pg) * 0.1)), Math.min(255, Math.round(255 - (255 - pb) * 0.1)));
  doc.roundedRect(sx - 3, sy, 77, 12, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text("TOTAL AMOUNT", sx, sy + 7.5);
  doc.setFontSize(11.5);
  doc.setTextColor(pr, pg, pb);
  doc.text(money(proposal.totalAmount), 194, sy + 7.5, { align: "right" });

  // Notes (Left)
  if (proposal.notes) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text("ADDITIONAL NOTES", 14, finalY);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(proposal.notes, 98);
    doc.text(wrapped, 14, finalY + 5);
  }

  const safeFileName = `Sales-Proposal-${proposal.proposalNo.replace(/[^A-Za-z0-9._-]/g, "-")}.pdf`;
  doc.save(safeFileName);
}

/**
 * Downloads a real vector .pdf file for a Sales Proposal.
 * Primary: streams PDFKit binary from GET /api/crm/proposals/:id/pdf (no popup blockers).
 * Fallback: generates matching client-side jsPDF binary if server stream is unavailable.
 */
export async function downloadProposalPdf(
  proposal: SalesProposal,
  organizationName = "Master HRMS",
  currencyConfig?: Partial<SystemCurrencySettings> | null,
): Promise<void> {
  const safeFileName = `Sales-Proposal-${proposal.proposalNo.replace(/[^A-Za-z0-9._-]/g, "-")}.pdf`;
  const primaryHex = resolveActivePrimaryHex("#0D6EFD");

  try {
    const token = getAuthToken();
    const qs = new URLSearchParams();
    qs.set("primaryColor", primaryHex);
    if (currencyConfig?.defaultCurrency) qs.set("currency", currencyConfig.defaultCurrency);
    if (currencyConfig?.currencySymbol) qs.set("currencySymbol", currencyConfig.currencySymbol);

    const headers: Record<string, string> = {
      Accept: "application/pdf",
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const base = API_URL || "/api";
    const resp = await fetch(`${base}/crm/proposals/${encodeURIComponent(proposal.id)}/pdf?${qs.toString()}`, {
      method: "GET",
      headers,
      credentials: "include",
    });

    if (!resp.ok) {
      throw new Error(`PDF endpoint returned HTTP ${resp.status}`);
    }

    const contentType = resp.headers.get("content-type") || "";
    const blob = await resp.blob();
    if (!blob || blob.size < 100 || !contentType.includes("pdf")) {
      throw new Error("Invalid PDF response received");
    }

    triggerBlobDownload(blob, safeFileName);
    toast.success(`${safeFileName} downloaded`);
  } catch (err) {
    console.warn("[downloadProposalPdf] Falling back to client-side jsPDF template:", err);
    try {
      await generateClientSideProposalPdf(proposal, organizationName, primaryHex, currencyConfig);
      toast.success(`${safeFileName} downloaded`);
    } catch (fallbackErr: any) {
      toast.error(fallbackErr?.message || "Failed to download proposal PDF");
    }
  }
}
