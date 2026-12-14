"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AnimatedFileUpload } from "@/components/file-upload";
import { PdfIcon } from "@/components/ui/document-export-icons";
import {
  ExplainabilityStrip,
  PayRunStageBar,
  PaydeskCardHeader,
  PaydeskSettingRow,
  formatCurrency,
  getStatutoryLabels,
} from "@/components/payroll-ui";
import { toast } from "sonner";

interface PayslipTemplateState {
  name: string;
  logoUrl: string | null;
  accentColor: string;
  showYtdTotals: boolean;
  showOvertimeDetail: boolean;
  showLeaveBalance: boolean;
  showAuthorizedSignature: boolean;
  signatureName: string;
  showHrNote: boolean;
  hrNoteText: string;
  showEmployerStatutory: boolean;
  showQrVerify: boolean;
  showMaskedBank: boolean;
  emailSubject: string;
  emailBody: string;
}

const DEFAULT_TEMPLATE: PayslipTemplateState = {
  name: "Master HRMS Standard Template",
  logoUrl: null,
  accentColor: "",
  showYtdTotals: true,
  showOvertimeDetail: true,
  showLeaveBalance: true,
  showAuthorizedSignature: true,
  signatureName: "Authorized Payroll Signatory",
  showHrNote: true,
  hrNoteText: "Thank you for your contributions. Reach out to People Operations for any payroll queries.",
  showEmployerStatutory: true,
  showQrVerify: true,
  showMaskedBank: true,
  emailSubject: "Your Payslip for {{period}} is Ready",
  emailBody:
    "Hi {{employeeName}}, your itemized payslip for {{period}} has been published and credited to your verified bank account.",
};

const ACCENT_SWATCHES = [
  { name: "Workspace Root", hex: "" },
  { name: "Primary Blue", hex: "#0D6EFD" },
  { name: "Slate", hex: "#0F172A" },
  { name: "Violet", hex: "#7C3AED" },
  { name: "Emerald", hex: "#059669" },
] as const;

const VISIBILITY_ROWS: Array<{
  key: keyof Pick<
    PayslipTemplateState,
    | "showYtdTotals"
    | "showOvertimeDetail"
    | "showLeaveBalance"
    | "showAuthorizedSignature"
    | "showHrNote"
    | "showEmployerStatutory"
    | "showQrVerify"
    | "showMaskedBank"
  >;
  title: string;
  description: string;
  icon: string;
}> = [
  {
    key: "showYtdTotals",
    title: "Year-to-date totals",
    description: "Display cumulative fiscal year Gross, Tax, Pension, and Net totals on every slip.",
    icon: "ph ph-chart-bar",
  },
  {
    key: "showOvertimeDetail",
    title: "Overtime hours detail",
    description: "Break out approved overtime hours and shift multiplier earnings line by line.",
    icon: "ph ph-timer",
  },
  {
    key: "showLeaveBalance",
    title: "Leave balance",
    description: "Print remaining annual, sick, and comp-off balances as of pay period close.",
    icon: "ph ph-calendar-check",
  },
  {
    key: "showAuthorizedSignature",
    title: "Authorized signature",
    description: "Include digital payroll signatory stamp and authorized name in the footer.",
    icon: "ph ph-signature",
  },
  {
    key: "showHrNote",
    title: "Note from People team",
    description: "Show an organization-wide announcement or payroll clarification message.",
    icon: "ph ph-chat-centered-text",
  },
  {
    key: "showEmployerStatutory",
    title: "Employer statutory line",
    description: "Disclose company-paid pension, health, and gratuity contributions separately.",
    icon: "ph ph-buildings",
  },
  {
    key: "showQrVerify",
    title: "QR code to verify",
    description: "Embed a scannable authenticity QR code for banks, landlords, and visa checks.",
    icon: "ph ph-qr-code",
  },
  {
    key: "showMaskedBank",
    title: "Masked bank account",
    description: "Show last 4 digits of the credited salary account for deposit reconciliation.",
    icon: "ph ph-bank",
  },
];

function inferCountryCode(currencyCode: string): string {
  const c = String(currencyCode || "INR").toUpperCase();
  if (c === "USD") return "US";
  if (c === "IDR") return "ID";
  if (c === "GBP") return "GB";
  if (c === "AED") return "AE";
  return "IN";
}

function normalizeTemplatePayload(raw: any): PayslipTemplateState {
  if (!raw || typeof raw !== "object") return DEFAULT_TEMPLATE;
  return {
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name : DEFAULT_TEMPLATE.name,
    logoUrl: typeof raw.logoUrl === "string" && raw.logoUrl.trim() ? raw.logoUrl : null,
    accentColor:
      typeof raw.accentColor === "string" && raw.accentColor.trim()
        ? raw.accentColor
        : DEFAULT_TEMPLATE.accentColor,
    showYtdTotals: raw.showYtdTotals !== false,
    showOvertimeDetail: raw.showOvertimeDetail !== false,
    showLeaveBalance: raw.showLeaveBalance !== false,
    showAuthorizedSignature: raw.showAuthorizedSignature !== false,
    signatureName:
      typeof raw.signatureName === "string" ? raw.signatureName : DEFAULT_TEMPLATE.signatureName,
    showHrNote: raw.showHrNote !== false,
    hrNoteText: typeof raw.hrNoteText === "string" ? raw.hrNoteText : DEFAULT_TEMPLATE.hrNoteText,
    showEmployerStatutory: raw.showEmployerStatutory !== false,
    showQrVerify: raw.showQrVerify !== false,
    showMaskedBank: raw.showMaskedBank !== false,
    emailSubject:
      typeof raw.emailSubject === "string" && raw.emailSubject.trim()
        ? raw.emailSubject
        : DEFAULT_TEMPLATE.emailSubject,
    emailBody:
      typeof raw.emailBody === "string" && raw.emailBody.trim()
        ? raw.emailBody
        : DEFAULT_TEMPLATE.emailBody,
  };
}

/** Deterministic crisp vector QR code matrix for live payslip verification preview. */
function VerificationQrSvg({ accent }: { accent: string }) {
  const cells = [
    "11111110101101111111",
    "10000010011001000001",
    "10111010110101011101",
    "10111010001001011101",
    "10111010100101011101",
    "10000010110001000001",
    "11111110101011111111",
    "00000000110100000000",
    "10110111001011010110",
    "01001001110100101001",
    "11100110101011011010",
    "00111001010100100101",
    "10010110111010110011",
    "00000000100101001010",
    "11111110110110110101",
    "10000010011001001010",
    "10111010101110110111",
    "10111010010001011001",
    "10000010111010100110",
    "11111110010101110101",
  ];

  return (
    <svg
      viewBox="0 0 20 20"
      width="56"
      height="56"
      role="img"
      aria-label="Payslip authenticity QR code"
      className="rounded-md bg-white p-1 border border-border/80"
    >
      {cells.map((row, y) =>
        row.split("").map((bit, x) =>
          bit === "1" ? (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width="1"
              height="1"
              fill={y < 7 && x < 7 ? accent : "#0F172A"}
            />
          ) : null,
        ),
      )}
    </svg>
  );
}

export default function HrPayrollPayslipTemplatePage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency, brand, tenant } = useWorkspaceSettings();
  const currencyCode = workspaceCurrency?.defaultCurrency || "INR";
  const statutory = useMemo(() => getStatutoryLabels(inferCountryCode(currencyCode)), [currencyCode]);

  const [draft, setDraft] = useState<PayslipTemplateState>(DEFAULT_TEMPLATE);
  const [savedSnapshot, setSavedSnapshot] = useState<PayslipTemplateState>(DEFAULT_TEMPLATE);
  const [previewTab, setPreviewTab] = useState<"pdf" | "email">("pdf");
  const [logoFileName, setLogoFileName] = useState<string | null>(null);

  const templateQuery = useQuery<any>({
    queryKey: ["paydesk-payslip-template"],
    queryFn: () => paydeskApi.getPayslipTemplate(),
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (templateQuery.data) {
      const normalized = normalizeTemplatePayload(templateQuery.data);
      setDraft(normalized);
      setSavedSnapshot(normalized);
    }
  }, [templateQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (payload: PayslipTemplateState) => paydeskApi.updatePayslipTemplate(payload),
    onSuccess: (res: any) => {
      const normalized = normalizeTemplatePayload(res || draft);
      setDraft(normalized);
      setSavedSnapshot(normalized);
      queryClient.invalidateQueries({ queryKey: ["paydesk-payslip-template"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-payslip-detail"] });
      toast.success("Payslip template saved and applied to future releases");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save payslip template");
    },
  });

  const updateField = <K extends keyof PayslipTemplateState>(key: K, value: PayslipTemplateState[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedSnapshot),
    [draft, savedSnapshot],
  );

  const enabledSectionsCount = useMemo(
    () => VISIBILITY_ROWS.filter((row) => Boolean(draft[row.key])).length,
    [draft],
  );

  const handleLogoUpload = async (
    file: File,
    onProgress: (pct: number) => void,
  ): Promise<{ url?: string }> => {
    setLogoFileName(file.name);
    onProgress(0.25);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", "tenant/payslip-branding");
    formData.append("tags", "payslip,logo");

    try {
      const res: any = await api.upload("/api/v1/media/upload", formData);
      onProgress(0.85);
      const uploadedUrl = res?.url || res?.data?.url || res?.fileUrl || null;
      if (uploadedUrl) {
        updateField("logoUrl", uploadedUrl);
        onProgress(1);
        toast.success("Company logo uploaded — click Save Template to publish");
        return { url: uploadedUrl };
      }
      throw new Error("Upload completed without file URL");
    } catch (err: any) {
      const localUrl = URL.createObjectURL(file);
      updateField("logoUrl", localUrl);
      onProgress(1);
      toast.warning(
        err?.message
          ? `Using local preview (${err.message}). Provide an image URL or retry upload before saving.`
          : "Using local logo preview.",
      );
      return { url: localUrl };
    }
  };

  const companyName = brand?.companyName || tenant?.name || "Master HRMS Technologies";
  const activeLogo = draft.logoUrl || brand?.logoLight || null;
  const accent = draft.accentColor || "var(--primary)";

  const now = new Date();
  const samplePeriodLabel = now.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const samplePayDate = now.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const sampleMultiplier = currencyCode === "USD" || currencyCode === "GBP" || currencyCode === "EUR" ? 0.08 : currencyCode === "IDR" ? 200 : 1;
  const sBasic = Math.round(55000 * sampleMultiplier);
  const sHra = Math.round(22000 * sampleMultiplier);
  const sSpecial = Math.round(14500 * sampleMultiplier);
  const sOvertime = Math.round(4200 * sampleMultiplier);
  const sGross = sBasic + sHra + sSpecial + (draft.showOvertimeDetail ? sOvertime : 0);
  const sTax = Math.round(8400 * sampleMultiplier);
  const sPension = Math.round(3600 * sampleMultiplier);
  const sLocalTax = Math.round(200 * sampleMultiplier);
  const sTotalDeductions = sTax + sPension + sLocalTax;
  const sNet = sGross - sTotalDeductions;
  const sEmpPension = Math.round(3600 * sampleMultiplier);
  const sEmpGratuity = Math.round(2640 * sampleMultiplier);
  const sEmpTotal = sEmpPension + sEmpGratuity;

  const resolvedEmailSubject = (draft.emailSubject || DEFAULT_TEMPLATE.emailSubject)
    .replace(/\{\{period\}\}/gi, samplePeriodLabel)
    .replace(/\{\{employeeName\}\}/gi, "Aarav Sharma");
  const resolvedEmailBody = (draft.emailBody || DEFAULT_TEMPLATE.emailBody)
    .replace(/\{\{period\}\}/gi, samplePeriodLabel)
    .replace(/\{\{employeeName\}\}/gi, "Aarav Sharma");

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Page Header */}
      <PageHeader
        title="Payslip Template"
        description="Customize company logo, accent theme, section visibility, and email notification copy with live PDF & Email preview."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
              <Link href="/hr/payroll/payslips">
                <i aria-hidden="true" className="ph ph-arrow-left text-sm" />
                <span>Back to Payslips</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
              <Link href="/hr/payroll/payslips/insights">
                <i aria-hidden="true" className="ph ph-chart-line-up text-sm text-sky-600" />
                <span>Delivery Insights</span>
              </Link>
            </Button>
            {hasUnsavedChanges && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9"
                onClick={() => setDraft(savedSnapshot)}
              >
                Discard
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="h-9 gap-1.5"
              disabled={saveMutation.isPending || templateQuery.isLoading}
              onClick={() => saveMutation.mutate(draft)}
            >
              <i
                aria-hidden="true"
                className={
                  saveMutation.isPending
                    ? "ph ph-spinner-gap animate-spin text-sm"
                    : "ph ph-floppy-disk text-sm"
                }
              />
              <span>{saveMutation.isPending ? "Saving..." : "Save Template"}</span>
            </Button>
          </div>
        }
      />

      {/* Pay Run Stage Bar */}
      <PayRunStageBar
        activeStage="payslips"
        periodLabel="Template & Branding Studio"
        statusText={
          hasUnsavedChanges
            ? "Unsaved edits in preview"
            : templateQuery.data?.updatedByName
              ? `Updated by ${templateQuery.data.updatedByName}`
              : "Active across all runs"
        }
      />

      {/* 2-Column Split Live Customizer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Controls Column */}
        <div className="xl:col-span-5 space-y-5">
          {/* Card 1: Branding & Accent */}
          <Card className="border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Brand Identity & Accent"
              subtitle="Logo and accent color tint PDF headers, totals banners, and email buttons."
              icon="ph ph-palette"
            />
            <CardContent className="p-4 sm:p-5 space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="template-name" className="text-xs font-semibold">
                  Template Name
                </Label>
                <Input
                  id="template-name"
                  value={draft.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  placeholder="Master HRMS Standard Template"
                  className="h-9 text-xs"
                />
              </div>

              {/* Company Logo Upload */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold">Company Logo</Label>
                <AnimatedFileUpload
                  variant="compact"
                  title="Company Logo"
                  subtitle="PNG, JPG, WebP, or SVG · recommended transparent background"
                  hintTitle="Drop logo or click to browse"
                  badgeLabel="IMG · SVG"
                  accept="image/*,.svg"
                  multiple={false}
                  maxSizeBytes={4 * 1024 * 1024}
                  currentFileName={logoFileName || (draft.logoUrl ? "Active template logo" : null)}
                  currentFileUrl={draft.logoUrl}
                  onClearCurrent={
                    draft.logoUrl
                      ? () => {
                          updateField("logoUrl", null);
                          setLogoFileName(null);
                        }
                      : undefined
                  }
                  onUploadFile={handleLogoUpload}
                />
              </div>

              {/* Accent Color Swatch Picker */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Accent Color</Label>
                  <span className="font-mono text-[11px] text-muted-foreground uppercase">
                    {draft.accentColor ? draft.accentColor : "Root Theme"}
                  </span>
                </div>
                <div role="radiogroup" aria-label="Payslip accent color" className="grid grid-cols-5 gap-2">
                  {ACCENT_SWATCHES.map((swatch) => {
                    const isSelected = (draft.accentColor || "").toUpperCase() === swatch.hex.toUpperCase();
                    return (
                      <button
                        key={swatch.name}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => updateField("accentColor", swatch.hex)}
                        className={`group flex flex-col items-center gap-1.5 rounded-xl border p-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          isSelected
                            ? "border-foreground bg-muted/50 shadow-2xs"
                            : "border-border/80 hover:border-border hover:bg-muted/30"
                        }`}
                      >
                        <span
                          className="size-7 rounded-full flex items-center justify-center shadow-xs ring-2 ring-background"
                          style={{ backgroundColor: swatch.hex || "var(--primary)" }}
                        >
                          {isSelected && <i aria-hidden="true" className="ph-bold ph-check text-white text-xs" />}
                        </span>
                        <span className="text-[10px] font-medium text-foreground text-center leading-tight">
                          {swatch.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: 8 Visibility Switches */}
          <Card className="border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Section Visibility"
              subtitle="Toggle components shown on employee payslip PDFs and portal stubs."
              icon="ph ph-sliders-horizontal"
              badge={{ label: `${enabledSectionsCount}/8 enabled`, variant: "soft" }}
            />
            <div>
              {VISIBILITY_ROWS.map((item) => (
                <PaydeskSettingRow
                  key={item.key}
                  title={item.title}
                  description={item.description}
                  icon={item.icon}
                  checked={draft[item.key]}
                  onCheckedChange={(checked) => updateField(item.key, checked)}
                />
              ))}
            </div>
          </Card>

          {/* Card 3: HR Note, Signatory & Email Copy */}
          <Card className="border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Notes, Signatory & Email Copy"
              subtitle="Personalize the footer note and automated payslip dispatch email."
              icon="ph ph-envelope-simple-open"
            />
            <CardContent className="p-4 sm:p-5 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="hr-note-input" className="text-xs font-semibold">
                  Note from People Team
                </Label>
                <Input
                  id="hr-note-input"
                  value={draft.hrNoteText}
                  onChange={(e) => updateField("hrNoteText", e.target.value)}
                  placeholder="e.g. Q4 performance bonuses are reflected under Variable Pay."
                  className="h-9 text-xs"
                />
                {!draft.showHrNote && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    Currently hidden — toggle &ldquo;Note from People team&rdquo; above to display on payslips.
                  </p>
                )}
              </div>

              {draft.showAuthorizedSignature && (
                <div className="space-y-1.5">
                  <Label htmlFor="signature-name-input" className="text-xs font-semibold">
                    Authorized Signatory Title
                  </Label>
                  <Input
                    id="signature-name-input"
                    value={draft.signatureName}
                    onChange={(e) => updateField("signatureName", e.target.value)}
                    placeholder="Authorized Payroll Signatory"
                    className="h-9 text-xs"
                  />
                </div>
              )}

              <div className="space-y-1.5 pt-2 border-t border-border/60">
                <Label htmlFor="email-subject-input" className="text-xs font-semibold">
                  Dispatch Email Subject
                </Label>
                <Input
                  id="email-subject-input"
                  value={draft.emailSubject}
                  onChange={(e) => updateField("emailSubject", e.target.value)}
                  placeholder="Your Payslip for {{period}} is Ready"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email-body-input" className="text-xs font-semibold">
                  Dispatch Email Body
                </Label>
                <textarea
                  id="email-body-input"
                  rows={3}
                  value={draft.emailBody}
                  onChange={(e) => updateField("emailBody", e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  placeholder="Hi {{employeeName}}, your payslip for {{period}} is now available."
                />
                <p className="text-[11px] text-muted-foreground">
                  Variables: <code className="font-mono text-foreground">{"{{employeeName}}"}</code>,{" "}
                  <code className="font-mono text-foreground">{"{{period}}"}</code>
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!hasUnsavedChanges}
                  onClick={() => setDraft(savedSnapshot)}
                >
                  Reset
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={saveMutation.isPending}
                  onClick={() => saveMutation.mutate(draft)}
                  className="gap-1.5"
                >
                  <i
                    aria-hidden="true"
                    className={
                      saveMutation.isPending
                        ? "ph ph-spinner-gap animate-spin text-sm"
                        : "ph ph-check-circle text-sm"
                    }
                  />
                  <span>{saveMutation.isPending ? "Saving..." : "Save Template"}</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Sticky Live Preview Card (PDF | Email tabs) */}
        <div className="xl:col-span-7 xl:sticky xl:top-4">
          <Card className="border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <Tabs
              sidebarMenu={false}
              value={previewTab}
              onValueChange={(v) => setPreviewTab(v as "pdf" | "email")}
            >
              <PaydeskCardHeader
                title="Live Payslip Preview"
                subtitle="Every toggle, logo, and swatch updates immediately below."
                icon="ph ph-eye"
                action={
                  <TabsList className="h-8 p-0.5">
                    <TabsTrigger value="pdf" className="h-7 px-3 text-xs gap-1.5">
                      <PdfIcon className="size-3.5" />
                      <span>PDF</span>
                    </TabsTrigger>
                    <TabsTrigger value="email" className="h-7 px-3 text-xs gap-1.5">
                      <i aria-hidden="true" className="ph ph-envelope-simple text-sm" />
                      <span>Email</span>
                    </TabsTrigger>
                  </TabsList>
                }
              />

              {/* TAB 1: LIVE PDF PREVIEW */}
              <TabsContent value="pdf" className="mt-0 p-4 sm:p-6 bg-muted/30">
                <div className="w-full rounded-xl border border-border/90 bg-card shadow-sm overflow-hidden">
                  {/* Accent Top Ribbon */}
                  <div className="h-2 w-full transition-colors" style={{ backgroundColor: accent }} />

                  {/* Document Header */}
                  <div className="p-5 sm:p-6 border-b border-border/70 flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className="size-12 shrink-0 rounded-xl border flex items-center justify-center overflow-hidden bg-background"
                        style={{ borderColor: `color-mix(in srgb, ${accent} 30%, transparent)` }}
                      >
                        {activeLogo ? (
                          <img
                            src={activeLogo}
                            alt={companyName}
                            className="h-full w-full object-contain p-1.5"
                          />
                        ) : (
                          <span className="text-sm font-bold" style={{ color: accent }}>
                            {companyName.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-foreground truncate">{companyName}</h3>
                        <p className="text-xs text-muted-foreground">
                          {brand?.companyAddress || "Registered Corporate Payroll Statement"}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
                        style={{ backgroundColor: accent }}
                      >
                        Payslip · {samplePeriodLabel}
                      </span>
                      <div className="text-[11px] text-muted-foreground mt-1 tabular-nums">
                        Pay Date: {samplePayDate}
                      </div>
                    </div>
                  </div>

                  {/* Employee Metadata Grid */}
                  <div className="px-5 sm:px-6 py-4 bg-muted/20 border-b border-border/70 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                        Employee
                      </span>
                      <span className="font-semibold text-foreground">Aarav Sharma</span>
                      <span className="block text-[11px] text-muted-foreground">EMP-1042 · Engineering</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                        {statutory.taxIdLabel} / {statutory.socialSecurityIdLabel}
                      </span>
                      <span className="font-mono font-medium text-foreground">ABCDE1234F</span>
                      <span className="block text-[11px] text-muted-foreground font-mono">100984726150</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                        {draft.showMaskedBank ? "Credited Bank Account" : "Payment Mode"}
                      </span>
                      <span className="font-semibold text-foreground font-mono">
                        {draft.showMaskedBank ? "HDFC Bank •••• 4821" : "Direct Bank Transfer"}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">Paid Days: 30 / 30</span>
                    </div>
                  </div>

                  {/* Earnings & Deductions Ledger */}
                  <div className="p-5 sm:p-6 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Earnings */}
                      <div className="rounded-xl border border-border/75 overflow-hidden">
                        <div
                          className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider border-b border-border/70 flex justify-between"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${accent} 10%, transparent)`,
                            color: accent,
                          }}
                        >
                          <span>Earnings</span>
                          <span>Amount</span>
                        </div>
                        <div className="divide-y divide-border/60 text-xs">
                          <div className="px-3.5 py-2 flex justify-between">
                            <span className="text-muted-foreground">Basic Salary</span>
                            <span className="font-semibold tabular-nums">
                              {formatCurrency(sBasic, currencyCode)}
                            </span>
                          </div>
                          <div className="px-3.5 py-2 flex justify-between">
                            <span className="text-muted-foreground">Housing Allowance</span>
                            <span className="font-semibold tabular-nums">
                              {formatCurrency(sHra, currencyCode)}
                            </span>
                          </div>
                          <div className="px-3.5 py-2 flex justify-between">
                            <span className="text-muted-foreground">Special Allowance</span>
                            <span className="font-semibold tabular-nums">
                              {formatCurrency(sSpecial, currencyCode)}
                            </span>
                          </div>
                          {draft.showOvertimeDetail && (
                            <div className="px-3.5 py-2 flex justify-between bg-emerald-500/[0.05]">
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                Overtime (6.5 hrs · 1.5x)
                              </span>
                              <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                {formatCurrency(sOvertime, currencyCode)}
                              </span>
                            </div>
                          )}
                          <div className="px-3.5 py-2.5 flex justify-between bg-muted/40 font-bold">
                            <span>Gross Earnings</span>
                            <span className="tabular-nums">{formatCurrency(sGross, currencyCode)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Deductions */}
                      <div className="rounded-xl border border-border/75 overflow-hidden flex flex-col justify-between">
                        <div>
                          <div className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider border-b border-border/70 bg-rose-500/[0.08] text-rose-700 dark:text-rose-400 flex justify-between">
                            <span>Deductions</span>
                            <span>Amount</span>
                          </div>
                          <div className="divide-y divide-border/60 text-xs">
                            <div className="px-3.5 py-2 flex justify-between">
                              <span className="text-muted-foreground">{statutory.incomeTax}</span>
                              <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                                −{formatCurrency(sTax, currencyCode)}
                              </span>
                            </div>
                            <div className="px-3.5 py-2 flex justify-between">
                              <span className="text-muted-foreground">Employee {statutory.pension}</span>
                              <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                                −{formatCurrency(sPension, currencyCode)}
                              </span>
                            </div>
                            <div className="px-3.5 py-2 flex justify-between">
                              <span className="text-muted-foreground">
                                {statutory.localTax || statutory.healthInsurance}
                              </span>
                              <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                                −{formatCurrency(sLocalTax, currencyCode)}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="px-3.5 py-2.5 flex justify-between bg-muted/40 border-t border-border/70 text-xs font-bold">
                          <span>Total Deductions</span>
                          <span className="tabular-nums text-rose-600 dark:text-rose-400">
                            −{formatCurrency(sTotalDeductions, currencyCode)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Conditional: Employer Statutory Line */}
                    {draft.showEmployerStatutory && (
                      <div className="rounded-xl border border-border/75 bg-muted/25 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <i aria-hidden="true" className="ph ph-buildings text-sm" style={{ color: accent }} />
                          <span className="font-semibold text-foreground">
                            Employer Statutory Contributions
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            (Employer {statutory.pension} {formatCurrency(sEmpPension, currencyCode)} · Gratuity{" "}
                            {formatCurrency(sEmpGratuity, currencyCode)})
                          </span>
                        </div>
                        <span className="font-bold tabular-nums text-foreground">
                          {formatCurrency(sEmpTotal, currencyCode)}
                        </span>
                      </div>
                    )}

                    {/* Net Pay Banner */}
                    <div
                      className="rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-white transition-colors"
                      style={{ backgroundColor: accent }}
                    >
                      <div>
                        <span className="text-[10px] uppercase tracking-wider opacity-85 block font-semibold">
                          Net Take-Home Pay
                        </span>
                        <span className="text-2xl font-bold tabular-nums">
                          {formatCurrency(sNet, currencyCode)}
                        </span>
                      </div>
                      <div className="text-right text-xs opacity-90">
                        <div>Credited on {samplePayDate}</div>
                        <div className="text-[11px] opacity-80">Gross Earnings − Total Deductions</div>
                      </div>
                    </div>

                    {/* Conditional: YTD Totals Strip */}
                    {draft.showYtdTotals && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Year-to-Date Totals (FY)
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                          <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                            <span className="text-[10px] text-muted-foreground block">Gross YTD</span>
                            <span className="font-bold tabular-nums">{formatCurrency(sGross * 9, currencyCode)}</span>
                          </div>
                          <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                            <span className="text-[10px] text-muted-foreground block">{statutory.incomeTax} YTD</span>
                            <span className="font-bold tabular-nums text-rose-600 dark:text-rose-400">
                              {formatCurrency(sTax * 9, currencyCode)}
                            </span>
                          </div>
                          <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                            <span className="text-[10px] text-muted-foreground block">{statutory.pension} YTD</span>
                            <span className="font-bold tabular-nums">{formatCurrency(sPension * 9, currencyCode)}</span>
                          </div>
                          <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                            <span className="text-[10px] text-muted-foreground block">Net YTD</span>
                            <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(sNet * 9, currencyCode)}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Conditional: Leave Balance */}
                    {draft.showLeaveBalance && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 px-3.5 py-2.5 text-xs">
                        <span className="font-semibold text-foreground flex items-center gap-1.5">
                          <i aria-hidden="true" className="ph ph-calendar-check text-sm" style={{ color: accent }} />
                          <span>Leave Balance</span>
                        </span>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                          <Badge variant="soft">Annual: 11.5d</Badge>
                          <Badge variant="info">Sick: 6.0d</Badge>
                          <Badge variant="success">Comp-Off: 2.0d</Badge>
                        </div>
                      </div>
                    )}

                    {/* Conditional: HR Note */}
                    {draft.showHrNote && draft.hrNoteText.trim() && (
                      <div
                        className="rounded-xl border border-l-[3px] px-3.5 py-2.5 text-xs bg-muted/25"
                        style={{ borderLeftColor: accent }}
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-0.5">
                          Note from People Team
                        </div>
                        <p className="text-foreground leading-relaxed">{draft.hrNoteText}</p>
                      </div>
                    )}

                    {/* Footer: Authorized Signature & QR Verify */}
                    {(draft.showAuthorizedSignature || draft.showQrVerify) && (
                      <div className="pt-4 border-t border-border/70 flex flex-wrap items-end justify-between gap-4">
                        <div>
                          {draft.showAuthorizedSignature ? (
                            <div className="space-y-1">
                              <svg
                                viewBox="0 0 140 34"
                                width="120"
                                height="28"
                                aria-hidden="true"
                                className="overflow-visible"
                              >
                                <path
                                  d="M6 25 C 22 6, 34 28, 52 14 C 66 4, 72 28, 92 16 C 106 8, 118 22, 134 15"
                                  fill="none"
                                  stroke={accent}
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                />
                              </svg>
                              <div className="text-xs font-semibold text-foreground">
                                {draft.signatureName || "Authorized Payroll Signatory"}
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                Digitally signed · {companyName}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">
                              Computer-generated payroll statement.
                            </span>
                          )}
                        </div>

                        {draft.showQrVerify && (
                          <div className="flex items-center gap-2.5">
                            <div className="text-right">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-foreground">
                                Scan to Verify
                              </div>
                              <div className="text-[10px] font-mono text-muted-foreground">
                                ID: PAY-2026-98F2
                              </div>
                            </div>
                            <VerificationQrSvg accent={accent} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </TabsContent>

              {/* TAB 2: LIVE EMAIL PREVIEW */}
              <TabsContent value="email" className="mt-0 p-4 sm:p-6 bg-muted/30">
                <div className="w-full rounded-xl border border-border/90 bg-card shadow-sm overflow-hidden">
                  {/* Email Envelope Header */}
                  <div className="px-4 py-3 bg-muted/40 border-b border-border/70 space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground w-14 shrink-0">From:</span>
                      <span className="font-medium text-foreground">
                        {companyName} Payroll &lt;payroll@{tenant?.slug || "company"}.com&gt;
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground w-14 shrink-0">To:</span>
                      <span className="text-foreground">Aarav Sharma &lt;aarav.sharma@company.com&gt;</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground w-14 shrink-0">Subject:</span>
                      <span className="font-semibold text-foreground">{resolvedEmailSubject}</span>
                    </div>
                  </div>

                  {/* Email Body Canvas */}
                  <div className="p-5 sm:p-6 space-y-5">
                    <div className="flex items-center justify-between gap-3 pb-4 border-b border-border/60">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="size-9 rounded-lg border flex items-center justify-center overflow-hidden bg-background"
                          style={{ borderColor: `color-mix(in srgb, ${accent} 30%, transparent)` }}
                        >
                          {activeLogo ? (
                            <img
                              src={activeLogo}
                              alt={companyName}
                              className="h-full w-full object-contain p-1"
                            />
                          ) : (
                            <span className="text-xs font-bold" style={{ color: accent }}>
                              {companyName.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <span className="text-sm font-bold text-foreground">{companyName}</span>
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        {samplePeriodLabel}
                      </Badge>
                    </div>

                    <p className="text-xs sm:text-sm text-foreground leading-relaxed whitespace-pre-line">
                      {resolvedEmailBody}
                    </p>

                    {/* Highlighted Net Pay Summary Box */}
                    <div
                      className="rounded-xl border p-4 space-y-2"
                      style={{
                        borderColor: `color-mix(in srgb, ${accent} 25%, transparent)`,
                        backgroundColor: `color-mix(in srgb, ${accent} 7%, transparent)`,
                      }}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground font-medium">Net Take-Home Credited</span>
                        <span className="text-lg font-bold tabular-nums" style={{ color: accent }}>
                          {formatCurrency(sNet, currencyCode)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground pt-2 border-t border-border/60">
                        <span>Pay Date: {samplePayDate}</span>
                        {draft.showMaskedBank && (
                          <span className="font-mono text-foreground">Account: HDFC •••• 4821</span>
                        )}
                      </div>
                    </div>

                    {draft.showHrNote && draft.hrNoteText.trim() && (
                      <div className="rounded-lg border border-border/75 bg-muted/30 p-3 text-xs text-muted-foreground">
                        <strong className="text-foreground block mb-0.5">Note from People Team</strong>
                        {draft.hrNoteText}
                      </div>
                    )}

                    {/* CTA Button Preview */}
                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white shadow-xs"
                        style={{ backgroundColor: accent }}
                      >
                        <PdfIcon className="size-4" />
                        <span>View &amp; Download Payslip PDF</span>
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        Attached: Payslip_EMP-1042.pdf
                      </span>
                    </div>

                    <ExplainabilityStrip
                      compact
                      tone="neutral"
                      icon="ph ph-lock-key"
                      title="Password Protected Attachment"
                      description="Enter your Date of Birth (DDMMYYYY) to unlock the attached PDF."
                    />
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </Card>
        </div>
      </div>
    </div>
  );
}
