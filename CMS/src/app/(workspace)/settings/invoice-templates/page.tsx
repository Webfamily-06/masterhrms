"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  FileText,
  Receipt,
  Check,
  Printer,
  Palette,
  SlidersHorizontal,
  Save,
  Loader2,
  Eye,
  ExternalLink,
  RotateCcw,
} from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  DEFAULT_TEMPLATE_CONFIG,
  INVOICE_TEMPLATE_CATALOG,
  RECEIPT_TEMPLATE_CATALOG,
  type InvoiceTemplateId,
  type ReceiptTemplateId,
  type TemplateTone,
  type TenantInvoiceTemplateConfig,
  buildPreviewInvoiceData,
  buildPreviewReceiptData,
  resolveAccentColor,
} from "@/components/invoice-templates/types";
import {
  useInvoiceTemplateSettings,
  useSaveInvoiceTemplateSettings,
  downloadSampleTemplatePdf,
} from "@/components/invoice-templates/use-invoice-template-settings";
import { InvoiceTemplateRenderer } from "@/components/invoice-templates/invoice-template-renderer";
import {
  ReceiptTemplateRenderer,
  buildThemedThermalReceiptHtml,
} from "@/components/invoice-templates/receipt-template-renderer";
import { openThermalPrintWindow } from "@/lib/qz-print";
import { resolveActivePrimaryHex } from "@/components/proposals/download-proposal-pdf";
import { PdfIcon } from "@/components/ui/document-export-icons";

const ACCENT_SWATCHES = ["#0D6EFD", "#F97316", "#16A34A", "#7C3AED", "#E11D48", "#0F172A", "#0284C7", "#D97706"];

function InvoiceMiniThumb({ id, accent }: { id: InvoiceTemplateId; accent: string }) {
  const isDark = id.startsWith("dark-");
  const isBanner = id === "accent-banner" || id === "gradient-hero" || id === "executive-split";
  const isSidebar = id === "left-sidebar-rail";
  const isBordered = id === "bordered-modern";
  const isGst = id === "gst-tax-pro";

  return (
    <div
      className={`relative h-28 w-full rounded-lg border overflow-hidden p-2.5 flex flex-col justify-between transition-transform ${
        isDark ? "bg-slate-900 border-slate-700" : "bg-white border-border/80"
      }`}
      style={{
        borderColor: isBordered ? accent : undefined,
        borderWidth: isBordered ? 2 : undefined,
      }}
    >
      {isSidebar && <div className="absolute inset-y-0 left-0 w-2" style={{ backgroundColor: accent }} />}
      {!isBanner && !isSidebar && <div className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: accent }} />}

      {/* Mini Header */}
      <div
        className={`rounded-sm p-1.5 flex items-center justify-between ${isSidebar ? "ml-2" : ""}`}
        style={{
          background:
            id === "gradient-hero"
              ? `linear-gradient(135deg, ${accent}, #0f172a)`
              : id === "accent-banner"
                ? accent
                : id === "executive-split"
                  ? "#0f172a"
                  : isDark
                    ? "#1e293b"
                    : "#f8fafc",
        }}
      >
        <div className="flex items-center gap-1.5">
          <span
            className="size-3.5 rounded-xs inline-block"
            style={{ backgroundColor: isBanner ? "rgba(255,255,255,0.35)" : accent }}
          />
          <div className="space-y-0.5">
            <span className={`block h-1.5 w-10 rounded-full ${isBanner || isDark ? "bg-white/80" : "bg-slate-700"}`} />
            <span className={`block h-1 w-7 rounded-full ${isBanner || isDark ? "bg-white/40" : "bg-slate-300"}`} />
          </div>
        </div>
        <div className="space-y-0.5 text-right">
          <span
            className="block h-1.5 w-8 rounded-full ml-auto"
            style={{ backgroundColor: isBanner ? "#ffffff" : accent }}
          />
          <span className={`block h-1 w-6 rounded-full ml-auto ${isBanner || isDark ? "bg-white/50" : "bg-slate-300"}`} />
        </div>
      </div>

      {/* Mini GST Divider */}
      {isGst && (
        <div className="flex items-center gap-1 px-1">
          <span className="h-px flex-1 bg-slate-300" />
          <span className="h-1 w-8 rounded-full" style={{ backgroundColor: accent }} />
          <span className="h-px flex-1 bg-slate-300" />
        </div>
      )}

      {/* Mini Table Rows */}
      <div className={`space-y-1 ${isSidebar ? "ml-2" : ""}`}>
        <div
          className="h-2.5 rounded-xs w-full"
          style={{
            backgroundColor: isBanner || isGst ? accent : isDark ? "#334155" : id === "minimal-stripe" ? "#f1f5f9" : "#0f172a",
          }}
        />
        <div className={`h-1.5 rounded-xs w-full ${isDark ? "bg-slate-800" : "bg-slate-100"}`} />
        <div className={`h-1.5 rounded-xs w-5/6 ${isDark ? "bg-slate-800/60" : "bg-slate-100/70"}`} />
      </div>

      {/* Mini Totals Footer */}
      <div className={`flex items-center justify-between pt-1 ${isSidebar ? "ml-2" : ""}`}>
        <span className={`h-1.5 w-12 rounded-full ${isDark ? "bg-slate-700" : "bg-slate-200"}`} />
        <span
          className="h-3 w-12 rounded-xs"
          style={{ backgroundColor: isBanner ? accent : isDark ? "#1e293b" : `${accent}25`, border: `1px solid ${accent}60` }}
        />
      </div>
    </div>
  );
}

function ReceiptMiniThumb({ id, accent }: { id: ReceiptTemplateId; accent: string }) {
  const isDark = id === "pos-dark-digital";
  const isModern = id === "pos-modern-compact";
  const isBoxed = id === "pos-boxed-clean";

  return (
    <div className="h-28 w-full rounded-lg border border-border/70 bg-muted/30 flex items-center justify-center p-2">
      <div
        className={`w-24 h-full rounded-md border overflow-hidden flex flex-col justify-between p-1.5 ${
          isDark ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"
        }`}
        style={{ borderColor: isBoxed ? accent : undefined, borderWidth: isBoxed ? 1.5 : undefined }}
      >
        <div
          className={`rounded-xs p-1 flex flex-col items-center gap-0.5 ${isModern ? "-mx-1.5 -mt-1.5 mb-1 px-2 py-1.5" : ""}`}
          style={{ backgroundColor: isModern ? accent : undefined }}
        >
          <span
            className="size-2.5 rounded-full"
            style={{ backgroundColor: isModern ? "#ffffff" : accent }}
          />
          <span className={`h-1 w-10 rounded-full ${isModern || isDark ? "bg-white/80" : "bg-slate-700"}`} />
        </div>
        <div className="border-y border-dashed border-slate-400/50 py-1 space-y-1">
          <div className="flex justify-between">
            <span className={`h-1 w-9 rounded-full ${isDark ? "bg-slate-600" : "bg-slate-300"}`} />
            <span className={`h-1 w-4 rounded-full ${isDark ? "bg-slate-500" : "bg-slate-400"}`} />
          </div>
          <div className="flex justify-between">
            <span className={`h-1 w-8 rounded-full ${isDark ? "bg-slate-600" : "bg-slate-300"}`} />
            <span className={`h-1 w-4 rounded-full ${isDark ? "bg-slate-500" : "bg-slate-400"}`} />
          </div>
        </div>
        <div
          className="h-2.5 rounded-xs w-full"
          style={{
            backgroundColor: isModern ? accent : isBoxed ? `${accent}22` : isDark ? "#1e293b" : "#f1f5f9",
          }}
        />
      </div>
    </div>
  );
}

export default function InvoiceTemplatesStudioPage() {
  const { data: settingsData, isLoading } = useInvoiceTemplateSettings();
  const saveMutation = useSaveInvoiceTemplateSettings();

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

  const [activeTab, setActiveTab] = useState<"invoices" | "receipts">("invoices");
  const [toneFilter, setToneFilter] = useState<"all" | TemplateTone>("all");
  const [draft, setDraft] = useState<TenantInvoiceTemplateConfig>(DEFAULT_TEMPLATE_CONFIG);
  const [hydrated, setHydrated] = useState(false);
  const [downloadingSample, setDownloadingSample] = useState(false);

  useEffect(() => {
    if (settingsData?.config && !hydrated) {
      setDraft(settingsData.config);
      setHydrated(true);
    }
  }, [settingsData, hydrated]);

  const savedConfig = settingsData?.config || DEFAULT_TEMPLATE_CONFIG;
  const organization = settingsData?.organization || {
    name: "Master HRMS",
    logoUrl: null,
    address: "",
    phone: "",
    email: "",
    gstin: "",
    currency: "INR",
  };

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedConfig),
    [draft, savedConfig],
  );

  const filteredInvoiceTemplates = useMemo(() => {
    if (toneFilter === "all") return INVOICE_TEMPLATE_CATALOG;
    return INVOICE_TEMPLATE_CATALOG.filter((t) => t.tone === toneFilter);
  }, [toneFilter]);

  const filteredReceiptTemplates = useMemo(() => {
    if (toneFilter === "all") return RECEIPT_TEMPLATE_CATALOG;
    return RECEIPT_TEMPLATE_CATALOG.filter((t) => t.tone === toneFilter);
  }, [toneFilter]);

  const previewInvoice = useMemo(() => buildPreviewInvoiceData(draft), [draft]);
  const previewReceipt = useMemo(() => buildPreviewReceiptData(), []);
  const effectiveAccent = resolveAccentColor(draft);

  function updateDraft<K extends keyof TenantInvoiceTemplateConfig>(
    key: K,
    value: TenantInvoiceTemplateConfig[K],
  ) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave() {
    await saveMutation.mutateAsync(draft);
  }

  function handleReset() {
    setDraft(savedConfig);
    toast.info("Reverted unsaved changes.");
  }

  async function handleDownloadSamplePdf() {
    setDownloadingSample(true);
    try {
      await downloadSampleTemplatePdf({ config: draft, templateId: draft.invoiceTemplateId });
    } catch (err: any) {
      toast.error(err?.message || "Failed to download sample PDF");
    } finally {
      setDownloadingSample(false);
    }
  }

  function handleTestPrintReceipt() {
    const accentHex =
      draft.accentColorMode === "custom" ? draft.customAccentColor : resolveActivePrimaryHex("#0D6EFD");
    const html = buildThemedThermalReceiptHtml({
      receipt: previewReceipt,
      organization,
      config: draft,
      accentHex,
      currencyConfig: sysConfig,
      paperWidth: draft.receiptPaperWidth,
    });
    openThermalPrintWindow(html, `Sample_Receipt_${draft.receiptTemplateId}`);
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Settings", href: "/settings" },
          { label: "Invoice & Receipt Templates" },
        ]}
        title="Invoice & Receipt Templates"
        description="Select a universal template for all CRM invoices, bills, and POS receipts. Your company logo, tax details, and billing data populate dynamically."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {hasUnsavedChanges && (
              <Button type="button" variant="outline" size="sm" onClick={handleReset} disabled={saveMutation.isPending}>
                <RotateCcw className="size-3.5" />
                Reset
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={activeTab === "invoices" ? handleDownloadSamplePdf : handleTestPrintReceipt}
              disabled={downloadingSample}
            >
              {downloadingSample ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : activeTab === "invoices" ? (
                <PdfIcon className="size-3.5" />
              ) : (
                <Printer className="size-3.5" />
              )}
              {activeTab === "invoices" ? "Download Sample PDF" : "Test Print Receipt"}
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handleSave}
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="size-4" />
                  Save &amp; Apply Template
                </>
              )}
            </Button>
          </div>
        }
      />

      {/* Mode Switcher Bar + Tone Filter Pills */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-3.5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-muted/60 p-1">
            <button
              type="button"
              onClick={() => setActiveTab("invoices")}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                activeTab === "invoices"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileText className="size-3.5" />
              <span>Invoices &amp; CRM Bills</span>
              <Badge
                variant="outline"
                className={`text-[10px] px-1.5 py-0 ${
                  activeTab === "invoices" ? "border-white/30 text-white" : ""
                }`}
              >
                {INVOICE_TEMPLATE_CATALOG.length}
              </Badge>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("receipts")}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                activeTab === "receipts"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Receipt className="size-3.5" />
              <span>POS &amp; Thermal Receipts</span>
              <Badge
                variant="outline"
                className={`text-[10px] px-1.5 py-0 ${
                  activeTab === "receipts" ? "border-white/30 text-white" : ""
                }`}
              >
                {RECEIPT_TEMPLATE_CATALOG.length}
              </Badge>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-background p-0.5 text-xs">
              {(
                [
                  { id: "all", label: "All Styles" },
                  { id: "light", label: "Light" },
                  { id: "gst", label: "Tax / GST" },
                  { id: "dark", label: "Dark" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setToneFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    toneFilter === f.id
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="xs" asChild>
                <Link href="/invoices">
                  <ExternalLink className="size-3" />
                  Invoices
                </Link>
              </Button>
              <Button variant="outline" size="xs" asChild>
                <Link href="/pos">
                  <ExternalLink className="size-3" />
                  POS Register
                </Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <Loader2 className="size-7 animate-spin text-primary" />
          <p className="text-xs font-medium">Loading workspace template settings...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT: TEMPLATE GALLERY & DYNAMIC CUSTOMIZATION CONTROLS */}
          <div className="xl:col-span-6 space-y-6">
            {/* Template Gallery */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3 border-b border-border/60">
                <CardTitle className="text-sm font-bold flex items-center justify-between gap-2">
                  <span>
                    {activeTab === "invoices"
                      ? "Choose Universal Invoice Template"
                      : "Choose Universal POS Receipt Template"}
                  </span>
                  <Badge variant="outline" className="text-[11px] bg-primary/10 text-primary border-primary/20">
                    Active:{" "}
                    {activeTab === "invoices"
                      ? INVOICE_TEMPLATE_CATALOG.find((t) => t.id === draft.invoiceTemplateId)?.name
                      : RECEIPT_TEMPLATE_CATALOG.find((t) => t.id === draft.receiptTemplateId)?.name}
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs">
                  All templates are universal (not restricted to any business category) and dynamically bind your logo, tax IDs, and line items.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {activeTab === "invoices"
                    ? filteredInvoiceTemplates.map((tpl) => {
                        const selected = draft.invoiceTemplateId === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => updateDraft("invoiceTemplateId", tpl.id)}
                            className={`group text-left rounded-xl border p-2.5 transition-all cursor-pointer flex flex-col gap-2 ${
                              selected
                                ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-xs"
                                : "border-border/80 bg-card hover:border-primary/40 hover:bg-muted/20"
                            }`}
                          >
                            <div className="relative">
                              <InvoiceMiniThumb id={tpl.id} accent={effectiveAccent} />
                              {selected && (
                                <span className="absolute top-2 right-2 inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                                  <Check className="size-3" />
                                </span>
                              )}
                            </div>
                            <div className="space-y-0.5 px-0.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-bold text-foreground truncate">{tpl.name}</span>
                              </div>
                              <p className="text-[10.5px] text-muted-foreground line-clamp-2 leading-snug">
                                {tpl.subtitle}
                              </p>
                              <div className="flex items-center gap-1 pt-1 flex-wrap">
                                {tpl.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="text-[9.5px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </button>
                        );
                      })
                    : filteredReceiptTemplates.map((tpl) => {
                        const selected = draft.receiptTemplateId === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => updateDraft("receiptTemplateId", tpl.id)}
                            className={`group text-left rounded-xl border p-2.5 transition-all cursor-pointer flex flex-col gap-2 ${
                              selected
                                ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-xs"
                                : "border-border/80 bg-card hover:border-primary/40 hover:bg-muted/20"
                            }`}
                          >
                            <div className="relative">
                              <ReceiptMiniThumb id={tpl.id} accent={effectiveAccent} />
                              {selected && (
                                <span className="absolute top-2 right-2 inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                                  <Check className="size-3" />
                                </span>
                              )}
                            </div>
                            <div className="space-y-0.5 px-0.5">
                              <span className="text-xs font-bold text-foreground block truncate">{tpl.name}</span>
                              <p className="text-[10.5px] text-muted-foreground line-clamp-2 leading-snug">
                                {tpl.subtitle}
                              </p>
                              <div className="flex items-center gap-1 pt-1 flex-wrap">
                                {tpl.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="text-[9.5px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                </div>
              </CardContent>
            </Card>

            {/* Dynamic Branding & Visibility Controls */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3 border-b border-border/60">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                    <SlidersHorizontal className="size-3.5" />
                  </span>
                  Dynamic Branding &amp; Content Options
                </CardTitle>
                <CardDescription className="text-xs">
                  Customize accent colors, visible fields, bank instructions, and default notes for all generated documents.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4 space-y-5 text-xs">
                {/* Accent Color Mode */}
                <div className="space-y-2.5">
                  <label className="font-semibold text-foreground flex items-center gap-1.5">
                    <Palette className="size-3.5 text-primary" />
                    Template Accent Color
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="xs"
                      variant={draft.accentColorMode === "workspace" ? "primary" : "outline"}
                      onClick={() => updateDraft("accentColorMode", "workspace")}
                    >
                      Use Workspace Primary Color
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant={draft.accentColorMode === "custom" ? "primary" : "outline"}
                      onClick={() => updateDraft("accentColorMode", "custom")}
                    >
                      Custom Color
                    </Button>
                  </div>

                  {draft.accentColorMode === "custom" && (
                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      {ACCENT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => updateDraft("customAccentColor", hex)}
                          title={hex}
                          className={`size-6 rounded-full border-2 transition-transform cursor-pointer ${
                            draft.customAccentColor.toUpperCase() === hex
                              ? "border-foreground scale-110"
                              : "border-transparent"
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <Input
                        type="color"
                        value={draft.customAccentColor}
                        onChange={(e) => updateDraft("customAccentColor", e.target.value.toUpperCase())}
                        className="w-10 h-7 p-0.5 cursor-pointer"
                        aria-label="Custom accent color picker"
                      />
                      <span className="font-mono text-[11px] text-muted-foreground">{draft.customAccentColor}</span>
                    </div>
                  )}
                </div>

                {/* Paper Sizes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="font-semibold text-foreground">Invoice Paper Size</label>
                    <div className="flex gap-2">
                      {(["A4", "Letter"] as const).map((sz) => (
                        <Button
                          key={sz}
                          type="button"
                          size="xs"
                          variant={draft.paperSize === sz ? "primary" : "outline"}
                          onClick={() => updateDraft("paperSize", sz)}
                          className="flex-1"
                        >
                          {sz}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="font-semibold text-foreground">POS Thermal Paper Width</label>
                    <div className="flex gap-2">
                      {(["80mm", "58mm"] as const).map((w) => (
                        <Button
                          key={w}
                          type="button"
                          size="xs"
                          variant={draft.receiptPaperWidth === w ? "primary" : "outline"}
                          onClick={() => updateDraft("receiptPaperWidth", w)}
                          className="flex-1"
                        >
                          {w}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Visibility Checkboxes */}
                <div className="space-y-2">
                  <label className="font-semibold text-foreground block">Visible Document Sections</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { key: "showLogo", label: "Company Logo" },
                        { key: "showTaxBreakdown", label: "Tax / GST Breakdown" },
                        { key: "showHsnSac", label: "HSN / SAC Codes" },
                        { key: "showDiscount", label: "Discount Column" },
                        { key: "showPaymentInfo", label: "Payment Method" },
                        { key: "showAmountInWords", label: "Amount in Words" },
                        { key: "showBankDetails", label: "Bank Details" },
                        { key: "showSignature", label: "Signature Block" },
                      ] as const
                    ).map((opt) => (
                      <label
                        key={opt.key}
                        className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/20 px-2.5 py-2 cursor-pointer hover:bg-muted/40 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(draft[opt.key])}
                          onChange={(e) => updateDraft(opt.key, e.target.checked)}
                          className="rounded border-input accent-primary"
                        />
                        <span className="text-[11px] font-medium text-foreground">{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Dynamic Reusable Text Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="font-semibold text-foreground">Authorized Signatory Label</label>
                    <Input
                      value={draft.authorizedSignatoryLabel}
                      onChange={(e) => updateDraft("authorizedSignatoryLabel", e.target.value)}
                      placeholder="Authorized Signatory"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="font-semibold text-foreground">POS Receipt Footer Message</label>
                    <Input
                      value={draft.receiptFooterMessage}
                      onChange={(e) => updateDraft("receiptFooterMessage", e.target.value)}
                      placeholder="Thank you for shopping with us!"
                      className="h-9 text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-foreground">Bank &amp; Payment Instructions (Optional)</label>
                  <Textarea
                    rows={2}
                    value={draft.bankDetails}
                    onChange={(e) => updateDraft("bankDetails", e.target.value)}
                    placeholder="Bank Name: HDFC Bank | A/C No: 50200012345678 | IFSC: HDFC0001234 | UPI: payments@company"
                    className="text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="font-semibold text-foreground">Default Invoice Notes</label>
                    <Textarea
                      rows={2}
                      value={draft.defaultNotes}
                      onChange={(e) => updateDraft("defaultNotes", e.target.value)}
                      placeholder="Thank you for your business!"
                      className="text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="font-semibold text-foreground">Default Payment Terms</label>
                    <Textarea
                      rows={2}
                      value={draft.defaultTerms}
                      onChange={(e) => updateDraft("defaultTerms", e.target.value)}
                      placeholder="Payment is due within 15 days..."
                      className="text-xs"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* RIGHT: LIVE FULL-FIDELITY DYNAMIC PREVIEW */}
          <div className="xl:col-span-6 xl:sticky xl:top-6 space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                  <Eye className="size-3.5" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-foreground">Live Dynamic Preview</h2>
                  <p className="text-[11px] text-muted-foreground">
                    Rendered live with{" "}
                    <strong className="text-foreground">{organization.name}</strong> branding, logo, and dynamic fields.
                  </p>
                </div>
              </div>
              {hasUnsavedChanges && (
                <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]">
                  Unsaved Changes
                </Badge>
              )}
            </div>

            <div className="rounded-xl border border-border/80 bg-muted/30 p-3 sm:p-5 overflow-x-auto">
              {activeTab === "invoices" ? (
                <InvoiceTemplateRenderer
                  templateId={draft.invoiceTemplateId}
                  invoice={previewInvoice}
                  organization={organization}
                  config={draft}
                  currencyConfig={sysConfig}
                />
              ) : (
                <div className="py-4 flex justify-center">
                  <ReceiptTemplateRenderer
                    templateId={draft.receiptTemplateId}
                    receipt={previewReceipt}
                    organization={organization}
                    config={draft}
                    currencyConfig={sysConfig}
                    paperWidth={draft.receiptPaperWidth}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
