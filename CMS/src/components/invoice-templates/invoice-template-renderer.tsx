"use client";

import React from "react";
import type { SystemCurrencySettings } from "@/lib/currency";
import {
  type InvoiceTemplateId,
  type TenantInvoiceTemplateConfig,
  type TenantOrganizationInfo,
  type UniversalInvoiceData,
  formatDocMoney,
  getOrgInitials,
  numberToWords,
  resolveAccentColor,
} from "./types";

interface InvoiceTemplateRendererProps {
  templateId?: InvoiceTemplateId;
  invoice: UniversalInvoiceData;
  organization: TenantOrganizationInfo;
  config: TenantInvoiceTemplateConfig;
  currencyConfig?: Partial<SystemCurrencySettings> | null;
  className?: string;
}

function StatusPill({ status, isDark }: { status: string; isDark?: boolean }) {
  const s = String(status || "unpaid").toLowerCase();
  const styles =
    s === "paid"
      ? isDark
        ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
        : "bg-emerald-50 text-emerald-700 border-emerald-200"
      : s === "partial"
        ? isDark
          ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
          : "bg-amber-50 text-amber-700 border-amber-200"
        : s === "overdue"
          ? isDark
            ? "bg-rose-500/20 text-rose-300 border-rose-500/30"
            : "bg-rose-50 text-rose-700 border-rose-200"
          : isDark
            ? "bg-sky-500/20 text-sky-300 border-sky-500/30"
            : "bg-sky-50 text-sky-700 border-sky-200";

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${styles}`}
    >
      {s}
    </span>
  );
}

function OrgBrandLogo({
  org,
  accent,
  inverted = false,
  size = "md",
}: {
  org: TenantOrganizationInfo;
  accent: string;
  inverted?: boolean;
  size?: "sm" | "md";
}) {
  const dim = size === "sm" ? "h-9 max-w-[120px]" : "h-11 max-w-[150px]";
  const boxDim = size === "sm" ? "size-9 text-xs" : "size-11 text-sm";

  if (org.logoUrl) {
    return (
      <img
        src={org.logoUrl}
        alt={org.name}
        className={`${dim} object-contain rounded-md ${inverted ? "bg-white/95 p-1" : ""}`}
      />
    );
  }
  return (
    <div
      className={`${boxDim} rounded-lg font-extrabold flex items-center justify-center shrink-0 tracking-tight`}
      style={{
        backgroundColor: inverted ? "rgba(255,255,255,0.18)" : accent,
        color: "#ffffff",
        border: inverted ? "1px solid rgba(255,255,255,0.3)" : undefined,
      }}
    >
      {getOrgInitials(org.name)}
    </div>
  );
}

export function InvoiceTemplateRenderer({
  templateId,
  invoice,
  organization,
  config,
  currencyConfig,
  className = "",
}: InvoiceTemplateRendererProps) {
  const activeId: InvoiceTemplateId = templateId || config.invoiceTemplateId || "classic-clean";
  const accent = resolveAccentColor(config);
  const money = (n: number) => formatDocMoney(n, currencyConfig);

  const isDark = activeId === "dark-obsidian" || activeId === "dark-midnight" || activeId === "dark-carbon-pro";
  const isGst = activeId === "gst-tax-pro";
  const isAccentBanner = activeId === "accent-banner";
  const isGradientHero = activeId === "gradient-hero";
  const isExecutive = activeId === "executive-split";
  const isBordered = activeId === "bordered-modern";
  const isSidebar = activeId === "left-sidebar-rail";
  const isMinimal = activeId === "minimal-stripe";
  const isCompact = activeId === "compact-ledger";

  const surfaceBg =
    activeId === "dark-obsidian"
      ? "bg-[#0B1120] text-slate-100"
      : activeId === "dark-midnight"
        ? "bg-[#0F172A] text-slate-100"
        : activeId === "dark-carbon-pro"
          ? "bg-[#111318] text-slate-100"
          : "bg-white text-slate-900";

  const subCardBg = isDark ? "bg-slate-800/60 border-slate-700/80" : "bg-slate-50/90 border-slate-200/90";
  const mutedText = isDark ? "text-slate-400" : "text-slate-500";
  const borderCls = isDark ? "border-slate-800" : "border-slate-200";

  const docTitle = invoice.documentLabel || (isGst ? "TAX INVOICE" : "INVOICE");
  const notesText = invoice.notes || config.defaultNotes;
  const termsText = invoice.terms || config.defaultTerms;

  return (
    <div
      className={`w-full relative overflow-hidden rounded-xl border ${borderCls} ${surfaceBg} shadow-sm print:shadow-none print:rounded-none print:border-0 ${className}`}
      style={{
        borderColor: isBordered ? accent : undefined,
        borderWidth: isBordered ? 2 : undefined,
      }}
    >
      {/* Left Sidebar Rail Template Ribbon */}
      {isSidebar && (
        <div
          className="absolute inset-y-0 left-0 w-3.5 print:w-3"
          style={{ backgroundColor: accent }}
        />
      )}

      {/* Top Accent Bar for classic / gst / minimal / compact / dark */}
      {!isAccentBanner && !isGradientHero && !isExecutive && !isSidebar && (
        <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />
      )}

      <div className={`${isSidebar ? "pl-8 sm:pl-10 pr-6 sm:pr-8 py-7" : isCompact ? "p-5 sm:p-6" : "p-6 sm:p-8"} space-y-6`}>
        {/* ══════════════════════════════════════════════════════════════════
            HEADER VARIANTS
           ══════════════════════════════════════════════════════════════════ */}
        {isAccentBanner ? (
          /* ACCENT BANNER (general_3.html) */
          <div className="space-y-4">
            <div
              className="rounded-xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              style={{ backgroundColor: accent }}
            >
              <div className="flex items-center gap-3.5">
                {config.showLogo && <OrgBrandLogo org={organization} accent={accent} inverted />}
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-white">{organization.name}</h2>
                  {organization.address && <p className="text-xs text-white/85 max-w-sm">{organization.address}</p>}
                  {(organization.email || organization.phone) && (
                    <p className="text-[11px] text-white/80 mt-0.5">
                      {[organization.email, organization.phone].filter(Boolean).join(" • ")}
                    </p>
                  )}
                </div>
              </div>
              <div className="sm:text-right">
                <div className="text-2xl sm:text-3xl font-black uppercase tracking-widest text-white/95 leading-none">
                  {docTitle}
                </div>
                <p className="text-sm font-mono font-bold text-white mt-1.5">#{invoice.invoiceNo}</p>
                <p className="text-xs text-white/85 mt-0.5">Date: {invoice.issueDate}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
              <div className="flex items-center gap-2">
                <StatusPill status={invoice.status} />
                {invoice.dueDate && (
                  <span className={mutedText}>
                    Due Date: <strong className="text-slate-900">{invoice.dueDate}</strong>
                  </span>
                )}
              </div>
              {config.showPaymentInfo && invoice.paymentMethod && (
                <span className={mutedText}>
                  Payment Method: <strong className="text-slate-900">{invoice.paymentMethod}</strong>
                </span>
              )}
            </div>
          </div>
        ) : isGradientHero ? (
          /* GRADIENT HERO (general_6 / general_8) */
          <div
            className="rounded-xl p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            style={{
              background: `linear-gradient(135deg, ${accent} 0%, #0f172a 100%)`,
            }}
          >
            <div className="flex items-center gap-3.5">
              {config.showLogo && <OrgBrandLogo org={organization} accent={accent} inverted />}
              <div>
                <h2 className="text-lg font-bold text-white">{organization.name}</h2>
                {organization.gstin && <p className="text-[11px] font-mono text-white/80">GSTIN: {organization.gstin}</p>}
                {organization.address && <p className="text-xs text-white/80 mt-0.5 max-w-sm">{organization.address}</p>}
              </div>
            </div>
            <div className="bg-white/10 backdrop-blur-xs border border-white/20 rounded-lg px-4 py-3 sm:text-right min-w-[190px]">
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/80">{docTitle}</p>
              <p className="text-lg font-mono font-extrabold text-white">#{invoice.invoiceNo}</p>
              <p className="text-[11px] text-white/80 mt-0.5">
                Issued {invoice.issueDate} {invoice.dueDate ? `• Due ${invoice.dueDate}` : ""}
              </p>
            </div>
          </div>
        ) : isExecutive ? (
          /* EXECUTIVE SLATE (business_invoice / general_2) */
          <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-900 text-white">
            <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />
            <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {config.showLogo && <OrgBrandLogo org={organization} accent={accent} inverted />}
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-white">{organization.name}</h2>
                  {organization.address && <p className="text-xs text-slate-300 mt-0.5">{organization.address}</p>}
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {[organization.email, organization.phone, organization.gstin ? `GSTIN: ${organization.gstin}` : ""]
                      .filter(Boolean)
                      .join("  •  ")}
                  </p>
                </div>
              </div>
              <div className="sm:text-right space-y-1">
                <p className="text-xs font-bold uppercase tracking-widest" style={{ color: accent }}>
                  {docTitle}
                </p>
                <p className="text-xl font-mono font-extrabold text-white">#{invoice.invoiceNo}</p>
                <StatusPill status={invoice.status} isDark />
              </div>
            </div>
          </div>
        ) : isGst ? (
          /* GST & TAX PRO (gst-invoice.html) */
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                {config.showLogo && <OrgBrandLogo org={organization} accent={accent} />}
                <div className="space-y-0.5 text-xs">
                  <h2 className="text-base font-extrabold text-slate-900">{organization.legalName || organization.name}</h2>
                  {organization.address && <p className="text-slate-600 max-w-md">{organization.address}</p>}
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 pt-1 text-[11px]">
                    {organization.gstin && (
                      <span>
                        <strong>GSTIN:</strong> <span className="font-mono">{organization.gstin}</span>
                      </span>
                    )}
                    {organization.pan && (
                      <span>
                        <strong>PAN:</strong> <span className="font-mono">{organization.pan}</span>
                      </span>
                    )}
                    {organization.state && (
                      <span>
                        <strong>State:</strong> {organization.state}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="sm:text-right text-xs space-y-1 shrink-0">
                <p className="text-[11px] text-slate-500">
                  Invoice Total: <strong className="text-base text-slate-900 font-extrabold">{money(invoice.grandTotal)}</strong>
                </p>
                <p className="text-slate-600">
                  Invoice No: <strong className="font-mono text-slate-900">#{invoice.invoiceNo}</strong>
                </p>
                <p className="text-slate-600">
                  Invoice Date: <strong className="text-slate-900">{invoice.issueDate}</strong>
                </p>
                {invoice.dueDate && (
                  <p className="text-slate-600">
                    Due Date: <strong className="text-slate-900">{invoice.dueDate}</strong>
                  </p>
                )}
              </div>
            </div>

            {/* Centered TAX INVOICE rule */}
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-300" />
              <span className="text-xs font-extrabold uppercase tracking-[0.2em]" style={{ color: accent }}>
                {docTitle}
              </span>
              <div className="h-px flex-1 bg-slate-300" />
            </div>
          </div>
        ) : isBordered ? (
          /* BORDERED MODERN (general_7.html) */
          <div className="space-y-4">
            <div
              className="rounded-lg p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              style={{ borderColor: `${accent}40`, backgroundColor: `${accent}0D` }}
            >
              <div className="flex items-center gap-3">
                {config.showLogo && <OrgBrandLogo org={organization} accent={accent} />}
                <div>
                  <h2 className="text-base font-bold text-slate-900">{organization.name}</h2>
                  {organization.gstin && <p className="text-[11px] font-mono text-slate-500">GSTIN: {organization.gstin}</p>}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px] text-slate-600">
                {organization.email && (
                  <div>
                    <span className="font-bold block text-slate-800">Email</span>
                    {organization.email}
                  </div>
                )}
                {organization.phone && (
                  <div>
                    <span className="font-bold block text-slate-800">Phone</span>
                    {organization.phone}
                  </div>
                )}
                {organization.address && (
                  <div>
                    <span className="font-bold block text-slate-800">Address</span>
                    <span className="line-clamp-2">{organization.address}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs space-y-0.5">
                <p>
                  <strong className="text-slate-700">Invoice No:</strong>{" "}
                  <span className="font-mono font-bold text-slate-900">#{invoice.invoiceNo}</span>
                </p>
                <p>
                  <strong className="text-slate-700">Invoice Date:</strong> {invoice.issueDate}
                  {invoice.dueDate ? `  •  Due: ${invoice.dueDate}` : ""}
                </p>
              </div>
              <div
                className="rounded-lg border px-5 py-2.5 text-center"
                style={{ borderColor: `${accent}50`, backgroundColor: `${accent}12` }}
              >
                <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 block">Grand Total</span>
                <span className="text-xl font-extrabold tabular-nums" style={{ color: accent }}>
                  {money(invoice.grandTotal)}
                </span>
              </div>
            </div>
          </div>
        ) : (
          /* CLASSIC CLEAN / MINIMAL / COMPACT / SIDEBAR / DARK VARIANTS */
          <div className={`flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b ${borderCls}`}>
            <div className="flex items-start gap-3.5">
              {config.showLogo && <OrgBrandLogo org={organization} accent={accent} />}
              <div className="space-y-0.5">
                <h2 className="text-lg font-extrabold tracking-tight">{organization.name}</h2>
                {organization.address && <p className={`text-xs max-w-sm ${mutedText}`}>{organization.address}</p>}
                {(organization.email || organization.phone) && (
                  <p className={`text-[11px] ${mutedText}`}>
                    {[organization.email, organization.phone].filter(Boolean).join(" • ")}
                  </p>
                )}
                {organization.gstin && (
                  <p className="text-[11px] font-mono font-semibold mt-0.5">GSTIN: {organization.gstin}</p>
                )}
              </div>
            </div>

            <div className="sm:text-right space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-[0.18em]" style={{ color: accent }}>
                {docTitle}
              </p>
              <p className="text-xl font-mono font-black tracking-tight">#{invoice.invoiceNo}</p>
              <div className="flex sm:justify-end items-center gap-2 pt-0.5">
                <StatusPill status={invoice.status} isDark={isDark} />
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            BILL TO & DOCUMENT METADATA
           ══════════════════════════════════════════════════════════════════ */}
        <div className={`grid grid-cols-1 sm:grid-cols-12 gap-4 rounded-xl border p-4 ${subCardBg}`}>
          <div className="sm:col-span-6 space-y-1">
            <p className={`text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>Invoice To</p>
            <p className="text-sm font-bold">{invoice.customerName}</p>
            {invoice.customerAddress && <p className={`text-xs ${mutedText}`}>{invoice.customerAddress}</p>}
            {(invoice.customerEmail || invoice.customerPhone) && (
              <p className={`text-xs ${mutedText}`}>
                {[invoice.customerEmail, invoice.customerPhone].filter(Boolean).join(" • ")}
              </p>
            )}
            {invoice.customerGstin && (
              <p className="text-[11px] font-mono font-semibold pt-0.5">GSTIN: {invoice.customerGstin}</p>
            )}
          </div>

          <div className="sm:col-span-6 grid grid-cols-2 gap-3 text-xs sm:border-l sm:pl-4 border-border/40">
            <div>
              <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>Issue Date</span>
              <span className="font-semibold tabular-nums mt-0.5 block">{invoice.issueDate || "—"}</span>
            </div>
            <div>
              <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>Due Date</span>
              <span className="font-semibold tabular-nums mt-0.5 block">{invoice.dueDate || "—"}</span>
            </div>
            {config.showPaymentInfo && (
              <div>
                <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>Payment Mode</span>
                <span className="font-semibold mt-0.5 block" style={{ color: accent }}>
                  {invoice.paymentMethod || "Standard"}
                </span>
              </div>
            )}
            <div>
              <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>Balance Due</span>
              <span className="font-bold tabular-nums mt-0.5 block">{money(invoice.balanceDue)}</span>
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            LINE ITEMS TABLE
           ══════════════════════════════════════════════════════════════════ */}
        <div className={`overflow-x-auto rounded-xl border ${borderCls}`}>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr
                style={{
                  backgroundColor:
                    isAccentBanner || isGradientHero || isGst
                      ? accent
                      : isDark
                        ? "#1E293B"
                        : isMinimal
                          ? "#F8FAFC"
                          : "#0F172A",
                  color: isMinimal ? "#334155" : "#FFFFFF",
                }}
              >
                <th className="py-2.5 px-3 font-semibold text-[11px] w-9 text-center">#</th>
                <th className="py-2.5 px-3 font-semibold text-[11px]">Item &amp; Description</th>
                {config.showHsnSac && <th className="py-2.5 px-3 font-semibold text-[11px] text-center">HSN/SAC</th>}
                <th className="py-2.5 px-3 font-semibold text-[11px] text-center">Qty</th>
                <th className="py-2.5 px-3 font-semibold text-[11px] text-right">Rate</th>
                {config.showDiscount && (
                  <th className="py-2.5 px-3 font-semibold text-[11px] text-right">Disc.</th>
                )}
                {config.showTaxBreakdown && (
                  <th className="py-2.5 px-3 font-semibold text-[11px] text-right">Tax</th>
                )}
                <th className="py-2.5 px-3 font-semibold text-[11px] text-right">Total</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? "divide-slate-800" : "divide-slate-200/80"}`}>
              {(invoice.items.length > 0
                ? invoice.items
                : [{ id: "empty", name: "Invoice Charge", quantity: 1, unitPrice: invoice.grandTotal, lineTotal: invoice.grandTotal }]
              ).map((item, idx) => (
                <tr
                  key={item.id || idx}
                  className={
                    idx % 2 === 1
                      ? isDark
                        ? "bg-slate-800/30"
                        : "bg-slate-50/70"
                      : ""
                  }
                >
                  <td className={`py-2.5 px-3 text-center tabular-nums ${mutedText}`}>{idx + 1}</td>
                  <td className="py-2.5 px-3">
                    <p className="font-semibold">{item.name}</p>
                    {(item.sku || item.description) && (
                      <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                        {[item.sku ? `SKU: ${item.sku}` : "", item.description || ""].filter(Boolean).join(" — ")}
                      </p>
                    )}
                  </td>
                  {config.showHsnSac && (
                    <td className={`py-2.5 px-3 text-center font-mono text-[11px] ${mutedText}`}>
                      {item.hsnSac || "—"}
                    </td>
                  )}
                  <td className="py-2.5 px-3 text-center font-medium tabular-nums whitespace-nowrap">
                    {item.quantity} {item.unit && item.unit !== "Pcs" ? item.unit : ""}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">{money(item.unitPrice)}</td>
                  {config.showDiscount && (
                    <td className={`py-2.5 px-3 text-right tabular-nums whitespace-nowrap ${mutedText}`}>
                      {item.discountAmount && item.discountAmount > 0
                        ? `-${money(item.discountAmount)}`
                        : item.discountPercent && item.discountPercent > 0
                          ? `${item.discountPercent}%`
                          : "—"}
                    </td>
                  )}
                  {config.showTaxBreakdown && (
                    <td className={`py-2.5 px-3 text-right tabular-nums whitespace-nowrap ${mutedText}`}>
                      {item.taxAmount && item.taxAmount > 0 ? (
                        <div>
                          <span>{money(item.taxAmount)}</span>
                          {item.taxRate ? <span className="block text-[10px]">({item.taxRate}%)</span> : null}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                  )}
                  <td className="py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap">{money(item.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            LOWER SUMMARY: NOTES / BANK / AMOUNT IN WORDS (LEFT) & TOTALS (RIGHT)
           ══════════════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Left: Amount in Words, Bank Details, Notes & Terms */}
          <div className="md:col-span-7 space-y-3 text-xs">
            {config.showAmountInWords && (
              <div className={`rounded-lg border p-3 ${subCardBg}`}>
                <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>
                  Amount in Words
                </span>
                <p className="font-semibold italic mt-0.5">{numberToWords(invoice.grandTotal)}</p>
              </div>
            )}

            {config.showBankDetails && config.bankDetails?.trim() && (
              <div className={`rounded-lg border p-3 ${subCardBg}`}>
                <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>
                  Bank &amp; Payment Instructions
                </span>
                <p className="mt-1 whitespace-pre-line leading-relaxed">{config.bankDetails}</p>
              </div>
            )}

            {(notesText || termsText) && (
              <div
                className={`rounded-lg border p-3 ${subCardBg}`}
                style={{ borderLeftWidth: 3, borderLeftColor: accent }}
              >
                {notesText && (
                  <div className="mb-1.5">
                    <span className="font-bold">Notes: </span>
                    <span className={mutedText}>{notesText}</span>
                  </div>
                )}
                {termsText && (
                  <div>
                    <span className="font-bold">Terms: </span>
                    <span className={mutedText}>{termsText}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Financial Totals */}
          <div className="md:col-span-5 space-y-2 text-xs">
            <div className="flex items-center justify-between py-1">
              <span className={mutedText}>Subtotal</span>
              <span className="font-semibold tabular-nums">{money(invoice.subtotal)}</span>
            </div>

            {config.showDiscount && invoice.discountTotal > 0 && (
              <div className="flex items-center justify-between py-1">
                <span className={mutedText}>Discount</span>
                <span className="font-semibold text-rose-500 tabular-nums">-{money(invoice.discountTotal)}</span>
              </div>
            )}

            {config.showTaxBreakdown && (
              <>
                {invoice.cgst > 0 || invoice.sgst > 0 ? (
                  <>
                    <div className="flex items-center justify-between py-1">
                      <span className={mutedText}>CGST</span>
                      <span className="font-semibold tabular-nums">{money(invoice.cgst)}</span>
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <span className={mutedText}>SGST</span>
                      <span className="font-semibold tabular-nums">{money(invoice.sgst)}</span>
                    </div>
                  </>
                ) : invoice.igst > 0 ? (
                  <div className="flex items-center justify-between py-1">
                    <span className={mutedText}>IGST</span>
                    <span className="font-semibold tabular-nums">{money(invoice.igst)}</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between py-1">
                    <span className={mutedText}>Tax</span>
                    <span className="font-semibold tabular-nums">{money(invoice.taxTotal)}</span>
                  </div>
                )}
              </>
            )}

            {/* Grand Total Callout Box */}
            <div
              className="rounded-xl p-3.5 mt-2 flex items-center justify-between border"
              style={{
                backgroundColor: isAccentBanner || isGradientHero ? accent : isDark ? "#1E293B" : `${accent}12`,
                borderColor: isAccentBanner || isGradientHero ? accent : `${accent}45`,
                color: isAccentBanner || isGradientHero ? "#FFFFFF" : undefined,
              }}
            >
              <span className="text-xs font-extrabold uppercase tracking-wider">Grand Total</span>
              <span
                className="text-lg font-black tabular-nums"
                style={{ color: isAccentBanner || isGradientHero ? "#FFFFFF" : accent }}
              >
                {money(invoice.grandTotal)}
              </span>
            </div>

            {invoice.paidAmount > 0 && (
              <div className={`pt-2 space-y-1 border-t ${borderCls}`}>
                <div className="flex items-center justify-between">
                  <span className={mutedText}>Paid Amount</span>
                  <span className="font-semibold text-emerald-600 tabular-nums">{money(invoice.paidAmount)}</span>
                </div>
                <div className="flex items-center justify-between font-bold">
                  <span>Balance Due</span>
                  <span className="tabular-nums">{money(invoice.balanceDue)}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            SIGNATURE & FOOTER
           ══════════════════════════════════════════════════════════════════ */}
        {config.showSignature && (
          <div className={`grid grid-cols-2 gap-8 pt-8 border-t ${borderCls} text-xs`}>
            <div>
              <div className={`h-8 border-b ${borderCls} w-44 mb-1.5`} />
              <p className="font-bold">{config.authorizedSignatoryLabel || "Authorized Signatory"}</p>
              <p className={`text-[11px] ${mutedText}`}>{organization.name}</p>
            </div>
            <div className="text-right flex flex-col items-end">
              <div className={`h-8 border-b ${borderCls} w-44 mb-1.5`} />
              <p className="font-bold">Customer Signature</p>
              <p className={`text-[11px] ${mutedText}`}>{invoice.customerName}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
