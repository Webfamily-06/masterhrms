"use client";

import React from "react";
import type { SystemCurrencySettings } from "@/lib/currency";
import {
  type ReceiptTemplateId,
  type TenantInvoiceTemplateConfig,
  type TenantOrganizationInfo,
  type UniversalReceiptData,
  formatDocMoney,
  getOrgInitials,
  resolveAccentColor,
} from "./types";

interface ReceiptTemplateRendererProps {
  templateId?: ReceiptTemplateId;
  receipt: UniversalReceiptData;
  organization: TenantOrganizationInfo;
  config: TenantInvoiceTemplateConfig;
  currencyConfig?: Partial<SystemCurrencySettings> | null;
  paperWidth?: "80mm" | "58mm";
  className?: string;
}

export function ReceiptTemplateRenderer({
  templateId,
  receipt,
  organization,
  config,
  currencyConfig,
  paperWidth,
  className = "",
}: ReceiptTemplateRendererProps) {
  const activeId: ReceiptTemplateId = templateId || config.receiptTemplateId || "pos-classic-dashed";
  const widthMode = paperWidth || config.receiptPaperWidth || "80mm";
  const accent = resolveAccentColor(config);
  const money = (n: number) => formatDocMoney(n, currencyConfig);

  const isDark = activeId === "pos-dark-digital";
  const isModern = activeId === "pos-modern-compact";
  const isGst = activeId === "pos-gst-retail";
  const isBoxed = activeId === "pos-boxed-clean";
  const isMinimal = activeId === "pos-minimal-fast";

  const widthCls = widthMode === "58mm" ? "max-w-[260px] text-[10px]" : "max-w-[340px] text-[11px]";
  const containerBg = isDark
    ? "bg-[#0F172A] text-slate-100 border-slate-700"
    : "bg-white text-slate-900 border-slate-200";
  const muted = isDark ? "text-slate-400" : "text-slate-500";
  const dashed = isDark ? "border-slate-700" : "border-slate-300";

  return (
    <div
      className={`mx-auto w-full ${widthCls} ${containerBg} ${
        isBoxed ? "border-2 rounded-xl" : "border rounded-lg"
      } shadow-xs overflow-hidden font-mono leading-relaxed ${className}`}
      style={{ borderColor: isBoxed ? accent : undefined }}
    >
      {/* Top Banner for Modern Compact */}
      {isModern && (
        <div className="px-4 py-3 text-white text-center" style={{ backgroundColor: accent }}>
          {config.showLogo && organization.logoUrl && (
            <img
              src={organization.logoUrl}
              alt={organization.name}
              className="h-8 mx-auto mb-1.5 object-contain bg-white/95 rounded px-1.5 py-0.5"
            />
          )}
          <div className="font-bold text-xs uppercase tracking-wider">{organization.name}</div>
          {organization.address && <div className="text-[10px] text-white/85">{organization.address}</div>}
        </div>
      )}

      <div className="p-4 space-y-3">
        {/* Centered Header for Non-Modern Templates */}
        {!isModern && (
          <div className="text-center space-y-1">
            {config.showLogo && !isMinimal && (
              <div className="flex justify-center mb-1.5">
                {organization.logoUrl ? (
                  <img
                    src={organization.logoUrl}
                    alt={organization.name}
                    className={`h-9 max-w-[120px] object-contain ${isDark ? "bg-white/95 rounded p-1" : ""}`}
                  />
                ) : (
                  <div
                    className="size-9 rounded-lg text-white font-bold text-xs flex items-center justify-center"
                    style={{ backgroundColor: accent }}
                  >
                    {getOrgInitials(organization.name)}
                  </div>
                )}
              </div>
            )}
            <div className="font-extrabold text-xs uppercase tracking-wide">{organization.name}</div>
            {organization.address && <div className={`text-[10px] ${muted}`}>{organization.address}</div>}
            {(organization.phone || organization.email) && (
              <div className={`text-[10px] ${muted}`}>
                {[organization.phone, organization.email].filter(Boolean).join(" • ")}
              </div>
            )}
            {organization.gstin && (
              <div className="text-[10px] font-semibold">GSTIN: {organization.gstin}</div>
            )}
          </div>
        )}

        {/* Heading Rule (receipt_1.html style) */}
        <div className="relative flex items-center justify-center py-0.5">
          <div className={`w-full border-t border-dashed ${dashed}`} />
          <span
            className={`px-2 text-[10px] font-bold uppercase tracking-widest absolute ${
              isDark ? "bg-[#0F172A] text-slate-200" : "bg-white text-slate-800"
            }`}
          >
            {isGst ? "GST Tax Receipt" : "Sales Receipt"}
          </span>
        </div>

        {/* Receipt Meta */}
        <div className="grid grid-cols-2 gap-y-1 text-[10px]">
          <div>
            <span className={muted}>Bill No: </span>
            <strong>{receipt.receiptNo}</strong>
          </div>
          <div className="text-right">
            <span className={muted}>Date: </span>
            <span>{receipt.date}</span>
          </div>
          <div>
            <span className={muted}>Customer: </span>
            <strong>{receipt.customerName || "Walk-in"}</strong>
          </div>
          <div className="text-right">
            <span className={muted}>Pay: </span>
            <strong style={{ color: isMinimal ? undefined : accent }}>{receipt.paymentMode}</strong>
          </div>
          {receipt.cashier && (
            <div className="col-span-2">
              <span className={muted}>Cashier: </span>
              <span>{receipt.cashier}</span>
            </div>
          )}
          {receipt.customerGstin && (
            <div className="col-span-2">
              <span className={muted}>Customer GSTIN: </span>
              <strong>{receipt.customerGstin}</strong>
            </div>
          )}
        </div>

        {/* Items Table */}
        <div className={`border-y border-dashed ${dashed} py-2`}>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr
                className={`border-b border-dashed ${dashed} text-[10px]`}
                style={
                  isBoxed
                    ? { backgroundColor: `${accent}14` }
                    : undefined
                }
              >
                <th className="py-1 font-bold">Item</th>
                <th className="py-1 text-center font-bold">Qty</th>
                <th className="py-1 text-right font-bold">Price</th>
                <th className="py-1 text-right font-bold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dotted divide-slate-300/60">
              {receipt.items.map((item, idx) => (
                <tr key={item.id || idx}>
                  <td className="py-1.5 pr-1 font-medium break-words">
                    {item.name}
                    {item.sku && !isMinimal && (
                      <span className={`block text-[9px] ${muted}`}>{item.sku}</span>
                    )}
                  </td>
                  <td className="py-1.5 text-center tabular-nums whitespace-nowrap">{item.qty}</td>
                  <td className="py-1.5 text-right tabular-nums whitespace-nowrap">{money(item.price)}</td>
                  <td className="py-1.5 text-right font-semibold tabular-nums whitespace-nowrap">{money(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="space-y-1 text-[10.5px]">
          <div className="flex justify-between">
            <span className={muted}>Subtotal</span>
            <span className="tabular-nums">{money(receipt.subtotal)}</span>
          </div>

          {config.showDiscount && receipt.discountAmt > 0 && (
            <div className="flex justify-between text-emerald-600 font-semibold">
              <span>Discount</span>
              <span className="tabular-nums">-{money(receipt.discountAmt)}</span>
            </div>
          )}

          {config.showTaxBreakdown && (
            <>
              {receipt.taxMode === "sgst_cgst" || receipt.cgst > 0 || receipt.sgst > 0 ? (
                <>
                  <div className="flex justify-between">
                    <span className={muted}>CGST</span>
                    <span className="tabular-nums">{money(receipt.cgst)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={muted}>SGST</span>
                    <span className="tabular-nums">{money(receipt.sgst)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between">
                  <span className={muted}>Tax / IGST</span>
                  <span className="tabular-nums">{money(receipt.igst || receipt.taxTotal)}</span>
                </div>
              )}
            </>
          )}

          {/* Grand Total Row */}
          <div
            className={`flex justify-between items-center font-extrabold text-xs pt-2 mt-1.5 border-t border-dashed ${dashed} ${
              isModern || isBoxed ? "px-2.5 py-2 rounded-md border-0" : ""
            }`}
            style={
              isModern
                ? { backgroundColor: accent, color: "#FFFFFF" }
                : isBoxed
                  ? { backgroundColor: `${accent}16`, color: accent }
                  : undefined
            }
          >
            <span>GRAND TOTAL</span>
            <span className="tabular-nums">{money(receipt.total)}</span>
          </div>

          {typeof receipt.paidAmount === "number" && receipt.paidAmount > 0 && (
            <div className={`pt-1 space-y-0.5 text-[10px] ${muted}`}>
              <div className="flex justify-between">
                <span>Paid ({receipt.paymentMode})</span>
                <span className="tabular-nums">{money(receipt.paidAmount)}</span>
              </div>
              {typeof receipt.changeDue === "number" && receipt.changeDue > 0 && (
                <div className="flex justify-between font-semibold">
                  <span>Change Due</span>
                  <span className="tabular-nums">{money(receipt.changeDue)}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`text-center pt-2 border-t border-dashed ${dashed} space-y-1`}>
          <p className="text-[10px] font-semibold">
            {config.receiptFooterMessage || "Thank you for your business!"}
          </p>
          <p className={`text-[9px] tracking-[0.2em] ${muted}`}>*{receipt.receiptNo}*</p>
        </div>
      </div>
    </div>
  );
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
 * Generates clean, printable 80mm / 58mm HTML matching the tenant's selected POS Receipt Template.
 */
export function buildThemedThermalReceiptHtml(params: {
  receipt: UniversalReceiptData;
  organization: TenantOrganizationInfo;
  config: TenantInvoiceTemplateConfig;
  accentHex?: string;
  currencyConfig?: Partial<SystemCurrencySettings> | null;
  paperWidth?: "80mm" | "58mm";
}): string {
  const { receipt, organization, config, currencyConfig } = params;
  const tpl = config.receiptTemplateId || "pos-classic-dashed";
  const width = params.paperWidth || config.receiptPaperWidth || "80mm";
  const accent = params.accentHex || (config.accentColorMode === "custom" ? config.customAccentColor : "#0D6EFD");
  const is58 = width === "58mm";
  const isDark = tpl === "pos-dark-digital";
  const isModern = tpl === "pos-modern-compact";
  const isBoxed = tpl === "pos-boxed-clean";
  const isGst = tpl === "pos-gst-retail";
  const money = (n: number) => formatDocMoney(n, currencyConfig);

  const itemsHtml = receipt.items
    .map(
      (it) => `
      <tr>
        <td style="padding:4px 2px;font-weight:600;word-break:break-word;">${escapeHtml(it.name)}</td>
        <td style="padding:4px 2px;text-align:center;">${it.qty}</td>
        <td style="padding:4px 2px;text-align:right;">${escapeHtml(money(it.price))}</td>
        <td style="padding:4px 2px;text-align:right;font-weight:700;">${escapeHtml(money(it.total))}</td>
      </tr>
    `,
    )
    .join("");

  const taxRows = config.showTaxBreakdown
    ? receipt.taxMode === "sgst_cgst" || receipt.cgst > 0 || receipt.sgst > 0
      ? `<div class="row"><span>CGST</span><span>${escapeHtml(money(receipt.cgst))}</span></div>
         <div class="row"><span>SGST</span><span>${escapeHtml(money(receipt.sgst))}</span></div>`
      : `<div class="row"><span>Tax / IGST</span><span>${escapeHtml(money(receipt.igst || receipt.taxTotal))}</span></div>`
    : "";

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Receipt ${escapeHtml(receipt.receiptNo)}</title>
    <style>
      @page { size: ${width} auto; margin: 0; }
      * { box-sizing: border-box; }
      body {
        margin: 0; padding: 8px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: ${is58 ? "10px" : "11px"};
        background: ${isDark ? "#0F172A" : "#FFFFFF"};
        color: ${isDark ? "#F8FAFC" : "#0F172A"};
      }
      .wrap {
        width: 100%; max-width: ${is58 ? "54mm" : "76mm"}; margin: 0 auto;
        ${isBoxed ? `border: 1.5px solid ${accent}; border-radius: 6px;` : ""}
        overflow: hidden;
      }
      .banner { background: ${accent}; color: #fff; text-align: center; padding: 10px 8px; }
      .inner { padding: 10px 8px; }
      .center { text-align: center; }
      .muted { color: ${isDark ? "#94A3B8" : "#64748B"}; font-size: ${is58 ? "9px" : "10px"}; }
      .dash { border-top: 1px dashed ${isDark ? "#475569" : "#94A3B8"}; margin: 8px 0; }
      .row { display: flex; justify-content: space-between; margin: 2px 0; }
      table { width: 100%; border-collapse: collapse; font-size: ${is58 ? "9.5px" : "10.5px"}; }
      th { border-bottom: 1px dashed ${isDark ? "#475569" : "#94A3B8"}; padding: 4px 2px; text-align: left; }
      .grand {
        display: flex; justify-content: space-between; font-weight: 800; font-size: ${is58 ? "11.5px" : "13px"};
        padding: ${isModern || isBoxed ? "6px 8px" : "6px 0 2px"};
        ${isModern ? `background:${accent};color:#fff;border-radius:4px;` : isBoxed ? `background:${accent}18;color:${accent};border-radius:4px;` : `border-top:1px dashed ${isDark ? "#475569" : "#94A3B8"};`}
        margin-top: 6px;
      }
    </style>
  </head>
  <body>
    <div class="wrap">
      ${
        isModern
          ? `<div class="banner">
              ${config.showLogo && organization.logoUrl ? `<img alt="" src="${escapeHtml(organization.logoUrl)}" style="max-height:32px;margin-bottom:4px;background:#fff;padding:2px 4px;border-radius:3px;" />` : ""}
              <div style="font-weight:800;font-size:12px;">${escapeHtml(organization.name)}</div>
              ${organization.address ? `<div style="font-size:9px;opacity:0.9;">${escapeHtml(organization.address)}</div>` : ""}
            </div>`
          : ""
      }
      <div class="inner">
        ${
          !isModern
            ? `<div class="center">
                ${config.showLogo && organization.logoUrl ? `<img alt="" src="${escapeHtml(organization.logoUrl)}" style="max-height:36px;margin-bottom:4px;" />` : ""}
                <div style="font-weight:800;font-size:12px;">${escapeHtml(organization.name)}</div>
                ${organization.address ? `<div class="muted">${escapeHtml(organization.address)}</div>` : ""}
                ${organization.phone ? `<div class="muted">${escapeHtml(organization.phone)}</div>` : ""}
                ${organization.gstin ? `<div style="font-weight:700;font-size:9.5px;">GSTIN: ${escapeHtml(organization.gstin)}</div>` : ""}
              </div>`
            : ""
        }
        <div class="dash"></div>
        <div class="center" style="font-weight:800;letter-spacing:0.12em;text-transform:uppercase;">
          ${isGst ? "GST Tax Receipt" : "Sales Receipt"}
        </div>
        <div class="dash"></div>
        <div class="row"><span>Bill: <strong>${escapeHtml(receipt.receiptNo)}</strong></span><span>${escapeHtml(receipt.date)}</span></div>
        <div class="row"><span>Cust: <strong>${escapeHtml(receipt.customerName)}</strong></span><span>${escapeHtml(receipt.paymentMode)}</span></div>
        ${receipt.customerGstin ? `<div class="muted">Cust GSTIN: ${escapeHtml(receipt.customerGstin)}</div>` : ""}
        <div class="dash"></div>
        <table>
          <thead><tr><th>Item</th><th style="text-align:center;">Qty</th><th style="text-align:right;">Rate</th><th style="text-align:right;">Total</th></tr></thead>
          <tbody>${itemsHtml}</tbody>
        </table>
        <div class="dash"></div>
        <div class="row"><span>Subtotal</span><span>${escapeHtml(money(receipt.subtotal))}</span></div>
        ${config.showDiscount && receipt.discountAmt > 0 ? `<div class="row"><span>Discount</span><span>-${escapeHtml(money(receipt.discountAmt))}</span></div>` : ""}
        ${taxRows}
        <div class="grand"><span>GRAND TOTAL</span><span>${escapeHtml(money(receipt.total))}</span></div>
        <div class="dash"></div>
        <div class="center" style="font-weight:600;">${escapeHtml(config.receiptFooterMessage || "Thank you for your business!")}</div>
        <div class="center muted" style="letter-spacing:0.18em;margin-top:3px;">*${escapeHtml(receipt.receiptNo)}*</div>
      </div>
    </div>
    <script>window.onload = function(){ window.focus(); window.print(); };</script>
  </body>
</html>`;
}
