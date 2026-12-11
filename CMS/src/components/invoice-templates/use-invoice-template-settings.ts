"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { API_URL, api, getAuthToken } from "@/lib/api";
import type { SystemCurrencySettings } from "@/lib/currency";
import { resolveActivePrimaryHex } from "@/components/proposals/download-proposal-pdf";
import { toast } from "sonner";
import {
  DEFAULT_TEMPLATE_CONFIG,
  type InvoiceTemplateId,
  type TenantInvoiceTemplateConfig,
  type TenantOrganizationInfo,
} from "./types";

export interface TenantTemplateSettingsResponse {
  config: TenantInvoiceTemplateConfig;
  organization: TenantOrganizationInfo;
}

export function useInvoiceTemplateSettings() {
  return useQuery<TenantTemplateSettingsResponse>({
    queryKey: ["tenant-invoice-template-settings"],
    staleTime: 60_000,
    queryFn: async () => {
      try {
        const res: any = await api.get("/invoices/template-settings");
        const payload = res?.data || res || {};
        return {
          config: {
            ...DEFAULT_TEMPLATE_CONFIG,
            ...(payload.config || {}),
          },
          organization: payload.organization || {
            name: "Master HRMS",
            logoUrl: null,
            address: "",
            phone: "",
            email: "",
            gstin: "",
            currency: "INR",
          },
        };
      } catch {
        return {
          config: DEFAULT_TEMPLATE_CONFIG,
          organization: {
            name: "Master HRMS",
            logoUrl: null,
            address: "",
            phone: "",
            email: "",
            gstin: "",
            currency: "INR",
          },
        };
      }
    },
  });
}

export function useSaveInvoiceTemplateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<TenantInvoiceTemplateConfig>) => {
      const res: any = await api.put("/invoices/template-settings", patch);
      return (res?.data || res || {}) as {
        success: boolean;
        message?: string;
        config: TenantInvoiceTemplateConfig;
        organization: TenantOrganizationInfo;
      };
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["tenant-invoice-template-settings"] });
      toast.success(data?.message || "Invoice & receipt template saved for your workspace.");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save template settings.");
    },
  });
}

function ensurePdfFilename(rawName: string): string {
  const cleaned = String(rawName || "Invoice")
    .replace(/\.pdf$/i, "")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${cleaned || "Invoice"}.pdf`;
}

function triggerDownload(pdfBlob: Blob, filename: string) {
  const finalName = ensurePdfFilename(filename);
  const typedBlob = new Blob([pdfBlob], { type: "application/pdf" });
  const url = URL.createObjectURL(typedBlob);
  const a = document.createElement("a");
  a.href = url;
  a.setAttribute("download", finalName);
  a.download = finalName;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  // Keep ObjectURL alive 60s so Windows "Save As" dialog preserves the exact .pdf filename
  setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a);
    URL.revokeObjectURL(url);
  }, 60_000);
}

async function fetchInvoicePdfBlob(params: {
  invoiceId: string;
  templateId?: InvoiceTemplateId;
  currencyConfig?: Partial<SystemCurrencySettings> | null;
  inline?: boolean;
}): Promise<Blob> {
  const { invoiceId, templateId, currencyConfig, inline } = params;
  const primaryHex = resolveActivePrimaryHex("#0D6EFD");

  const qs = new URLSearchParams();
  qs.set("primaryColor", primaryHex);
  if (templateId) qs.set("templateId", templateId);
  if (inline) qs.set("inline", "1");
  if (currencyConfig?.defaultCurrency) qs.set("currency", currencyConfig.defaultCurrency);
  if (currencyConfig?.currencySymbol) qs.set("currencySymbol", currencyConfig.currencySymbol);

  const token = getAuthToken();
  const headers: Record<string, string> = { Accept: "application/pdf" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const resp = await fetch(`${API_URL || "/api"}/invoices/${encodeURIComponent(invoiceId)}/pdf?${qs.toString()}`, {
    method: "GET",
    headers,
    credentials: "include",
  });

  if (!resp.ok) {
    const errJson = await resp.json().catch(() => ({}));
    throw new Error(errJson?.error || `Failed to generate PDF (HTTP ${resp.status})`);
  }

  const buffer = await resp.arrayBuffer();
  return new Blob([buffer], { type: "application/pdf" });
}

export async function downloadInvoicePdf(params: {
  invoiceId: string;
  invoiceNo?: string;
  templateId?: InvoiceTemplateId;
  currencyConfig?: Partial<SystemCurrencySettings> | null;
}) {
  const safeName = ensurePdfFilename(`Invoice-${params.invoiceNo || params.invoiceId}`);
  const blob = await fetchInvoicePdfBlob({
    invoiceId: params.invoiceId,
    templateId: params.templateId,
    currencyConfig: params.currencyConfig,
    inline: false,
  });
  triggerDownload(blob, safeName);
  toast.success(`${safeName} downloaded`);
}

/**
 * Prints ONLY the clean vector Invoice PDF via an isolated hidden iframe —
 * never prints the workspace sidebar/header/footer and never produces blank duplicate pages.
 */
export async function printInvoicePdfOnly(params: {
  invoiceId: string;
  invoiceNo?: string;
  templateId?: InvoiceTemplateId;
  currencyConfig?: Partial<SystemCurrencySettings> | null;
}) {
  const blob = await fetchInvoicePdfBlob({
    invoiceId: params.invoiceId,
    templateId: params.templateId,
    currencyConfig: params.currencyConfig,
    inline: true,
  });

  const blobUrl = URL.createObjectURL(blob);
  const existing = document.getElementById("masterhrms-pdf-print-frame");
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }

  const iframe = document.createElement("iframe");
  iframe.id = "masterhrms-pdf-print-frame";
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  iframe.src = blobUrl;

  iframe.onload = () => {
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // Fallback: open clean PDF directly if browser restricts iframe PDF print
        window.open(blobUrl, "_blank", "noopener,noreferrer");
      }
    }, 250);
  };

  document.body.appendChild(iframe);
  setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 120_000);
}

export async function downloadSampleTemplatePdf(params: {
  config: TenantInvoiceTemplateConfig;
  templateId?: InvoiceTemplateId;
}) {
  const primaryHex = resolveActivePrimaryHex("#0D6EFD");
  const tplId = params.templateId || params.config.invoiceTemplateId;
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/pdf",
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const resp = await fetch(`${API_URL || "/api"}/invoices/template-settings/sample-pdf`, {
    method: "POST",
    headers,
    credentials: "include",
    body: JSON.stringify({
      templateId: tplId,
      config: params.config,
      primaryColor: primaryHex,
    }),
  });

  if (!resp.ok) {
    const errJson = await resp.json().catch(() => ({}));
    throw new Error(errJson?.error || `Sample PDF generation failed (HTTP ${resp.status})`);
  }

  const buffer = await resp.arrayBuffer();
  const blob = new Blob([buffer], { type: "application/pdf" });
  const fileName = ensurePdfFilename(`Sample-Invoice-${tplId}`);
  triggerDownload(blob, fileName);
  toast.success(`${fileName} downloaded`);
}
