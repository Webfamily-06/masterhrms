"use client";

import { Link, Route } from "@/src/lib/router-compat";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Printer,
  ArrowLeft,
  Loader2,
  AlertCircle,
  Palette,
} from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_TEMPLATE_CONFIG,
  INVOICE_TEMPLATE_CATALOG,
  type InvoiceTemplateId,
  normalizeInvoiceRecord,
} from "@/components/invoice-templates/types";
import {
  useInvoiceTemplateSettings,
  downloadInvoicePdf,
  printInvoicePdfOnly,
} from "@/components/invoice-templates/use-invoice-template-settings";
import { InvoiceTemplateRenderer } from "@/components/invoice-templates/invoice-template-renderer";
import { PdfIcon } from "@/components/ui/document-export-icons";

function InvoicePrintPage() {
  const { id } = Route.useParams();
  const [autoPrinted, setAutoPrinted] = useState(false);
  const [previewTemplateOverride, setPreviewTemplateOverride] = useState<InvoiceTemplateId | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [printingPdf, setPrintingPdf] = useState(false);

  const { data: invoice, isLoading, error } = useQuery<any>({
    queryKey: ["invoice", id],
    queryFn: async () => {
      const res: any = await api.get(`/invoices/${id}`);
      return res?.data || res;
    },
    staleTime: 30_000,
  });

  const { data: sysConfig } = useQuery({
    queryKey: ["realtime-platform-settings"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/cms/pages/system-platform-settings");
        return res?.content || res?.data?.content || null;
      } catch {
        return null;
      }
    },
  });

  const { data: templateSettings } = useInvoiceTemplateSettings();

  const config = templateSettings?.config || DEFAULT_TEMPLATE_CONFIG;
  const organization = templateSettings?.organization || {
    name: "Master HRMS",
    logoUrl: null,
    address: "",
    phone: "",
    email: "",
    gstin: "",
    currency: "INR",
  };
  const activeTemplateId = previewTemplateOverride || config.invoiceTemplateId;

  async function handlePrintInvoiceOnly() {
    if (!invoice) return;
    setPrintingPdf(true);
    try {
      await printInvoicePdfOnly({
        invoiceId: invoice.id || id,
        invoiceNo: invoice.number || invoice.invoiceNo || id,
        templateId: activeTemplateId,
        currencyConfig: sysConfig,
      });
    } catch (err: any) {
      toast.error(err?.message || "Failed to prepare invoice print PDF");
    } finally {
      setPrintingPdf(false);
    }
  }

  useEffect(() => {
    if (invoice && !autoPrinted) {
      const params = new URLSearchParams(window.location.search);
      if (params.get("auto") === "true") {
        setAutoPrinted(true);
        const timer = setTimeout(() => {
          handlePrintInvoiceOnly();
        }, 400);
        return () => clearTimeout(timer);
      }
    }
  }, [invoice, autoPrinted]);

  async function handleDownloadPdf() {
    if (!invoice) return;
    setDownloadingPdf(true);
    try {
      await downloadInvoicePdf({
        invoiceId: invoice.id || id,
        invoiceNo: invoice.number || invoice.invoiceNo || id,
        templateId: activeTemplateId,
        currencyConfig: sysConfig,
      });
    } catch (err: any) {
      toast.error(err?.message || "Failed to download invoice PDF");
    } finally {
      setDownloadingPdf(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-sm font-medium text-muted-foreground">Preparing printable invoice layout...</p>
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <AlertCircle className="size-10 text-destructive mx-auto" />
        <h2 className="text-lg font-bold">Invoice Not Found</h2>
        <p className="text-xs text-muted-foreground">
          Could not load the invoice for printing. It may have been deleted or belong to another workspace.
        </p>
        <Link to="/invoices">
          <Button size="sm" variant="outline">
            <ArrowLeft className="size-3.5 mr-1.5" /> Back to Invoices
          </Button>
        </Link>
      </div>
    );
  }

  const normalized = normalizeInvoiceRecord(invoice);

  return (
    <div className="min-h-screen bg-muted/30 p-4 sm:p-8 print:p-0 print:bg-white print:m-0">
      {/* Action Bar (Hidden in Print) */}
      <div className="max-w-4xl mx-auto mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden bg-card border border-border/80 p-4 rounded-xl shadow-xs">
        <div className="flex items-center gap-3">
          <Link to="/invoice/$id" params={{ id }}>
            <Button size="sm" variant="outline" className="text-xs">
              <ArrowLeft className="size-3.5 mr-1.5" /> Back to Invoice
            </Button>
          </Link>
          <div>
            <h2 className="text-sm font-bold flex items-center gap-2">
              Invoice Document: <span className="font-mono text-primary">#{normalized.invoiceNo}</span>
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Using workspace active template • {config.paperSize} Print &amp; Vector PDF Export
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={activeTemplateId}
            onChange={(e) => setPreviewTemplateOverride(e.target.value as InvoiceTemplateId)}
            aria-label="Preview with template"
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground"
          >
            {INVOICE_TEMPLATE_CATALOG.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.id === config.invoiceTemplateId ? " (Active)" : ""}
              </option>
            ))}
          </select>

          <Link to="/settings/invoice-templates">
            <Button size="sm" variant="outline" className="text-xs gap-1.5">
              <Palette className="size-3.5" /> Templates
            </Button>
          </Link>

          <Button
            size="sm"
            variant="outline"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="gap-1.5 text-xs font-semibold"
          >
            {downloadingPdf ? <Loader2 className="size-3.5 animate-spin" /> : <PdfIcon className="size-3.5" />}
            Download PDF
          </Button>

          <Button
            size="sm"
            variant="primary"
            onClick={handlePrintInvoiceOnly}
            disabled={printingPdf}
            className="gap-1.5 text-xs font-bold"
          >
            {printingPdf ? <Loader2 className="size-3.5 animate-spin" /> : <Printer className="size-3.5" />}
            {printingPdf ? "Preparing..." : "Print"}
          </Button>
        </div>
      </div>

      {/* Rendered Invoice Document */}
      <div
        data-invoice-print-sheet="true"
        className="max-w-4xl mx-auto print:max-w-none print:m-0 print:p-0"
      >
        <InvoiceTemplateRenderer
          templateId={activeTemplateId}
          invoice={normalized}
          organization={organization}
          config={config}
          currencyConfig={sysConfig}
        />
      </div>
    </div>
  );
}

export default InvoicePrintPage;
