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

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}

export async function downloadInvoicePdf(params: {
  invoiceId: string;
  invoiceNo?: string;
  templateId?: InvoiceTemplateId;
  currencyConfig?: Partial<SystemCurrencySettings> | null;
}) {
  const { invoiceId, invoiceNo, templateId, currencyConfig } = params;
  const primaryHex = resolveActivePrimaryHex("#0D6EFD");
  const safeName = `Invoice-${String(invoiceNo || invoiceId).replace(/[^A-Za-z0-9._-]/g, "-")}.pdf`;

  const qs = new URLSearchParams();
  qs.set("primaryColor", primaryHex);
  if (templateId) qs.set("templateId", templateId);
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

  const blob = await resp.blob();
  triggerDownload(blob, safeName);
  toast.success(`${safeName} downloaded`);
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

  const blob = await resp.blob();
  const fileName = `Sample-Invoice-${tplId}.pdf`;
  triggerDownload(blob, fileName);
  toast.success(`${fileName} downloaded`);
}
