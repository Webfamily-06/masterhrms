"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";
import {
  Save,
  RefreshCw,
  Loader2,
  Send,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Search,
  RotateCcw,
  ExternalLink,
  Plus,
  Trash2,
  Mail,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
} from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import { PdfIcon } from "@/components/ui/document-export-icons";
export type WhatsAppHeaderFormat = "NONE" | "TEXT" | "DOCUMENT";

export interface WhatsAppTemplateVarMapping {
  index: number;
  varKey: string;
  label: string;
  sample: string;
}

export interface PlatformWhatsAppTemplate {
  id: string;
  emailTemplateId: string;
  eventKey: string;
  eventLabel: string;
  name: string;
  metaTemplateName: string;
  category: string;
  metaCategory: "UTILITY" | "MARKETING" | "AUTHENTICATION";
  language: string;
  headerFormat?: WhatsAppHeaderFormat;
  headerText: string;
  sampleDocumentFilename?: string;
  bodyText: string;
  footerText: string;
  buttonText?: string;
  buttonUrl?: string;
  variableMappings: WhatsAppTemplateVarMapping[];
  metaTemplateId?: string | null;
  metaStatus: "DRAFT" | "PENDING" | "APPROVED" | "REJECTED" | "PAUSED";
  metaRejectionReason?: string | null;
  lastSyncedAt?: string | null;
  autoSendEnabled: boolean;
}

function getEffectiveHeaderFormat(tpl: PlatformWhatsAppTemplate): WhatsAppHeaderFormat {
  if (tpl.headerFormat === "DOCUMENT" || tpl.headerFormat === "TEXT" || tpl.headerFormat === "NONE") {
    return tpl.headerFormat;
  }
  return tpl.headerText && tpl.headerText.trim() ? "TEXT" : "NONE";
}

function checkClientMetaCompliance(tpl: PlatformWhatsAppTemplate): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const body = String(tpl.bodyText || "").trim();
  const headerFmt = getEffectiveHeaderFormat(tpl);

  if (!tpl.metaTemplateName || !/^[a-z0-9_]{1,128}$/.test(tpl.metaTemplateName)) {
    errors.push("Meta template name must be lowercase snake_case (a-z, 0-9, _).");
  }
  if (!body) {
    errors.push("Message body cannot be empty.");
  } else {
    if (body.length > 1024) errors.push(`Body exceeds 1024 chars (${body.length}).`);
    if (/^\s*\{\{\d+\}\}/.test(body)) errors.push("Body cannot start directly with a variable ({{1}}).");
    if (/\{\{\d+\}\}\s*[.!?*]*\s*$/.test(body)) errors.push("Body cannot end with a variable ({{N}}). Add a closing sentence.");
    if (/\{\{\d+\}\}\s*\{\{\d+\}\}/.test(body)) errors.push("Adjacent variables ({{1}} {{2}}) must have text between them.");
    if (/\t/.test(body) || /\n{3,}/.test(body)) errors.push("Remove tabs and triple blank lines from the body.");
    if (/\bpassword\s*:\s*\{\{\d+\}\}/i.test(body)) {
      errors.push("Do not send plaintext passwords (Password: {{N}}) in WhatsApp templates — Meta auto-rejects credentials.");
    }
    const matches = Array.from(body.matchAll(/\{\{(\d+)\}\}/g)).map((m) => Number(m[1]));
    const uniqueNums = Array.from(new Set(matches)).sort((a, b) => a - b);
    for (let i = 0; i < uniqueNums.length; i++) {
      if (uniqueNums[i] !== i + 1) {
        errors.push(`Placeholders must be sequential starting at {{1}} (expected {{${i + 1}}}).`);
        break;
      }
    }
    const mappings = tpl.variableMappings || [];
    if (uniqueNums.length !== mappings.length) {
      errors.push(`Body uses ${uniqueNums.length} placeholder(s), but ${mappings.length} mapping(s) are defined.`);
    }
    if (mappings.some((m) => !String(m.sample || "").trim())) {
      errors.push("Every variable needs a realistic sample value for Meta review.");
    }
  }

  if (tpl.buttonText && tpl.buttonText.trim()) {
    const url = String(tpl.buttonUrl || "").trim();
    if (!url.startsWith("https://") || /localhost|127\.0\.0\.1/i.test(url)) {
      errors.push("CTA Button URL must be a public https:// URL (no localhost).");
    }
  }

  if (tpl.metaCategory === "UTILITY") {
    const combined = `${headerFmt === "TEXT" ? tpl.headerText || "" : ""} ${body} ${tpl.footerText || ""} ${tpl.buttonText || ""}`;
    if (/\bwelcome\s+to\b/i.test(combined)) {
      warnings.push('"Welcome to..." greetings frequently trigger INCORRECT_CATEGORY under UTILITY.');
    }
    if (/\bgreat\s+news\b/i.test(combined)) {
      warnings.push('"Great news" can trigger MARKETING reclassification under Meta UTILITY review.');
    }
    if (/\b(renew\s+now|plan\s+ahead|final\s+warning|urgent\s+action)\b/i.test(combined)) {
      warnings.push("Urgency/promotional phrasing may trigger INCORRECT_CATEGORY under UTILITY.");
    }
    if (/\*\{\{\d+\}\}\*/.test(body)) {
      warnings.push("Avoid wrapping variables directly in asterisks (*{{1}}*); use plain {{1}}.");
    }
  }

  return { errors, warnings };
}

interface TemplatesApiResponse {
  success: boolean;
  templates: PlatformWhatsAppTemplate[];
  gateway: {
    enabled: boolean;
    hasPhoneNumberId: boolean;
    hasWabaId: boolean;
    hasAccessToken: boolean;
    wabaId: string;
    phoneNumberId: string;
  };
}

const AVAILABLE_EVENT_MAPPINGS = [
  { key: "tenant.welcome", label: "New Company Created (Account Provisioned)" },
  { key: "org.user_created", label: "New Organization User & Employee Created" },
  { key: "billing.invoice_generated", label: "Plan Assigned & Tax Invoice PDF Generated" },
  { key: "billing.addon_purchased", label: "Add-on Purchased & Tax Invoice PDF" },
  { key: "storage.over_usage", label: "Account Storage Over Usage Alert" },
  { key: "subscription.reminder_15d", label: "Subscription Expiry — 15 Days" },
  { key: "subscription.reminder_10d", label: "Subscription Expiry — 10 Days" },
  { key: "subscription.reminder_5d", label: "Subscription Expiry — 5 Days" },
  { key: "subscription.reminder_3d", label: "Subscription Expiry — 3 Days" },
  { key: "subscription.reminder_2d", label: "Subscription Expiry — 2 Days" },
  { key: "subscription.reminder_1d", label: "Subscription Expiry — 1 Day" },
  { key: "subscription.expired", label: "Subscription Expired" },
  { key: "tenant.suspended", label: "Tenant Account Suspended" },
  { key: "tenant.reactivated", label: "Tenant Account Reactivated" },
  { key: "subscription.renewed", label: "Subscription Renewed & Receipt (PDF)" },
];

const AVAILABLE_HRMS_VAR_KEYS = [
  "admin_name",
  "user_name",
  "user_role",
  "department_name",
  "employee_code",
  "company_name",
  "tenant_id",
  "plan_name",
  "addon_name",
  "login_url",
  "login_email",
  "username",
  "invoice_number",
  "billing_cycle",
  "total_amount",
  "payment_method",
  "renews_at",
  "billing_url",
  "storage_used",
  "storage_limit",
  "usage_percent",
  "storage_url",
  "expiry_date",
  "days_remaining",
  "renewal_url",
  "suspension_date",
  "suspension_reason",
  "reset_url",
  "expiry_minutes",
  "support_email",
];

function statusBadgeVariant(status: PlatformWhatsAppTemplate["metaStatus"]) {
  if (status === "APPROVED") return "success" as const;
  if (status === "PENDING") return "warning" as const;
  if (status === "REJECTED") return "destructive" as const;
  if (status === "PAUSED") return "info" as const;
  return "soft" as const;
}

function renderWhatsAppFormattedLine(text: string): React.ReactNode[] {
  const parts = text.split(/(\*[^*]+\*)/g);
  return parts.map((p, i) => {
    if (p.startsWith("*") && p.endsWith("*") && p.length > 2) {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {p.slice(1, -1)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

export default function SuperWhatsAppTemplatesPage() {
  const qc = useQueryClient();
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>("et-1");
  const [localTemplates, setLocalTemplates] = useState<PlatformWhatsAppTemplate[]>([]);
  const [dirty, setDirty] = useState(false);
  const [metaEditedIds, setMetaEditedIds] = useState<Record<string, boolean>>({});

  // Action states
  const [isPushing, setIsPushing] = useState(false);
  const [isSyncingMeta, setIsSyncingMeta] = useState(false);
  const [isResettingAll, setIsResettingAll] = useState(false);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [isSendingTest, setIsSendingTest] = useState(false);

  const { data, isLoading, isError, error: templatesError, refetch } = useQuery<TemplatesApiResponse>({
    queryKey: ["super-whatsapp-templates"],
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const res: any = await api.get("/super/whatsapp-templates");
      return res?.data || res;
    },
  });

  useEffect(() => {
    if (data?.templates && data.templates.length > 0 && !dirty) {
      setLocalTemplates(data.templates);
      if (!data.templates.some((t) => t.id === selectedId)) {
        setSelectedId(data.templates[0].id);
      }
    }
  }, [data?.templates, dirty, selectedId]);

  const gateway = data?.gateway;
  const list = localTemplates.length > 0 ? localTemplates : data?.templates || [];
  const current = list.find((t) => t.id === selectedId) || list[0];

  const categories = useMemo(() => {
    return Array.from(new Set(["All", "Onboarding", "Billing", "Subscription", "Storage", ...list.map((t) => t.category)]));
  }, [list]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter((t) => {
      if (selectedCategory !== "All" && t.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.metaTemplateName.toLowerCase().includes(q) ||
        t.eventKey.toLowerCase().includes(q)
      );
    });
  }, [list, searchQuery, selectedCategory]);

  const approvedCount = useMemo(() => list.filter((t) => t.metaStatus === "APPROVED").length, [list]);

  const saveMutation = useMutation({
    mutationFn: async (templatesToSave: PlatformWhatsAppTemplate[]) => {
      return api.put("/super/whatsapp-templates", { templates: templatesToSave });
    },
    onSuccess: async (res: any) => {
      const saved = res?.templates || res?.data?.templates;
      if (Array.isArray(saved)) setLocalTemplates(saved);
      setDirty(false);
      toast.success("WhatsApp templates & event mappings saved.");
      await qc.invalidateQueries({ queryKey: ["super-whatsapp-templates"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to save templates."),
  });

  const updateCurrent = (patch: Partial<PlatformWhatsAppTemplate>) => {
    if (!current) return;
    setDirty(true);
    const metaFields: Array<keyof PlatformWhatsAppTemplate> = [
      "metaTemplateName",
      "metaCategory",
      "language",
      "headerFormat",
      "headerText",
      "sampleDocumentFilename",
      "bodyText",
      "footerText",
      "buttonText",
      "buttonUrl",
      "variableMappings",
    ];
    if (metaFields.some((k) => k in patch)) {
      setMetaEditedIds((prev) => ({ ...prev, [current.id]: true }));
    }
    setLocalTemplates((prev) => prev.map((t) => (t.id === current.id ? { ...t, ...patch } : t)));
  };

  const updateVariableMapping = (idx: number, patch: Partial<WhatsAppTemplateVarMapping>) => {
    if (!current) return;
    const next = (current.variableMappings || []).map((v, i) => (i === idx ? { ...v, ...patch } : v));
    updateCurrent({ variableMappings: next });
  };

  const addVariableMapping = () => {
    if (!current) return;
    const existing = current.variableMappings || [];
    const nextIdx = existing.length + 1;
    updateCurrent({
      variableMappings: [
        ...existing,
        { index: nextIdx, varKey: "company_name", label: `Variable ${nextIdx}`, sample: "Sample Value" },
      ],
    });
  };

  const removeVariableMapping = (idx: number) => {
    if (!current) return;
    const next = (current.variableMappings || [])
      .filter((_, i) => i !== idx)
      .map((v, i) => ({ ...v, index: i + 1 }));
    updateCurrent({ variableMappings: next });
  };

  const handlePushToMeta = async () => {
    if (!current) return;
    const confirmed = await confirmAction(`Submit WhatsApp template "${current.metaTemplateName}" to Meta WABA for review?`);
    if (!confirmed) return;
    setIsPushing(true);
    try {
      if (dirty) {
        await api.put("/super/whatsapp-templates", { templates: list });
        setDirty(false);
      }
      const res: any = await api.post(`/super/whatsapp-templates/${current.id}/push-meta`, {});
      const payload = res?.data || res || {};
      setMetaEditedIds((prev) => {
        const next = { ...prev };
        delete next[current.id];
        return next;
      });
      toast.success(payload.message || "Template pushed to Meta for approval.");
      await qc.invalidateQueries({ queryKey: ["super-whatsapp-templates"] });
      await refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to push template to Meta.");
    } finally {
      setIsPushing(false);
    }
  };

  const handleSyncFromMeta = async () => {
    setIsSyncingMeta(true);
    try {
      const res: any = await api.post("/super/whatsapp-templates/sync-meta", {});
      const payload = res?.data || res || {};
      if (Array.isArray(payload.templates)) {
        setLocalTemplates(payload.templates);
        setDirty(false);
        setMetaEditedIds({});
      }
      toast.success(payload.message || "Synced Meta approval statuses.");
      await qc.invalidateQueries({ queryKey: ["super-whatsapp-templates"] });
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Meta sync failed.");
    } finally {
      setIsSyncingMeta(false);
    }
  };

  const handleResetAllCompliant = async () => {
    const confirmed = await confirmAction("Reset ALL WhatsApp templates to Meta-compliant defaults? Custom copy changes will be overwritten.");
    if (!confirmed) return;
    setIsResettingAll(true);
    try {
      const res: any = await api.post("/super/whatsapp-templates/reset-all", {});
      const payload = res?.data || res || {};
      if (Array.isArray(payload.templates)) {
        setLocalTemplates(payload.templates);
        setDirty(false);
        setMetaEditedIds({});
      }
      toast.success(payload.message || "Upgraded all templates to Meta-compliant Utility defaults with Invoice PDF headers.");
      await qc.invalidateQueries({ queryKey: ["super-whatsapp-templates"] });
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to upgrade templates.");
    } finally {
      setIsResettingAll(false);
    }
  };

  const handleResetDefault = async () => {
    if (!current) return;
    try {
      const res: any = await api.post(`/super/whatsapp-templates/${current.id}/reset`, {});
      const payload = res?.data || res || {};
      if (Array.isArray(payload.templates)) {
        setLocalTemplates(payload.templates);
        setDirty(false);
      }
      toast.success(payload.message || "Template reset to default.");
      await qc.invalidateQueries({ queryKey: ["super-whatsapp-templates"] });
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to reset template.");
    }
  };

  const handleSendTest = async () => {
    if (!current) return;
    const digits = testPhone.replace(/\D/g, "");
    if (digits.length < 10) {
      toast.error("Enter a valid E.164 WhatsApp number (numbers only with country code, e.g. 919876543210).");
      return;
    }
    setIsSendingTest(true);
    try {
      const res: any = await api.post(`/super/whatsapp-templates/${current.id}/test`, { testPhone: digits });
      const payload = res?.data || res || {};
      toast.success(payload.message || "Test WhatsApp template dispatched.");
      setTestModalOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Test WhatsApp delivery failed.");
    } finally {
      setIsSendingTest(false);
    }
  };

  // Render WhatsApp preview text substituting {{1}}, {{2}}, ... with sample values
  const previewBodyLines = useMemo(() => {
    if (!current) return [];
    let body = current.bodyText || "";
    for (const v of current.variableMappings || []) {
      body = body.replace(new RegExp(`\\{\\{${v.index}\\}\\}`, "g"), v.sample || `{{${v.index}}}`);
    }
    return body.split("\n");
  }, [current]);

  const currentCompliance = useMemo(() => {
    if (!current) return { errors: [], warnings: [] };
    return checkClientMetaCompliance(current);
  }, [current]);

  const currentHeaderFormat: WhatsAppHeaderFormat = current ? getEffectiveHeaderFormat(current) : "NONE";

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav />

      {/* Header */}
      <PageHeader title="WhatsApp Templates Studio" description="Exact 1:1 WhatsApp equivalents of your System Email Templates — push directly to Meta WABA for approval, sync approval status, and map variables to automated platform triggers." icon={<div className="size-9 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-label="WhatsApp Templates">
                <circle cx="12" cy="12" r="10.5" fill="#25D366" />
                <path
                  d="M16.9 14.3c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1-.2.2-.7.8-.8 1-.2.2-.3.2-.5.1-.2-.1-1-.4-2-1.2-.7-.6-1.2-1.4-1.4-1.7-.1-.2 0-.4.1-.5.1-.1.2-.3.4-.4.1-.1.2-.2.2-.4.1-.1 0-.3 0-.4-.1-.1-.6-1.4-.8-1.9-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.2-.9.9-.9 2.1s.9 2.5 1 2.6c.1.2 1.8 2.8 4.4 3.9.6.3 1.1.4 1.5.5.6.2 1.2.2 1.6.1.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.1-.2-.2-.4-.3z"
                  fill="#ffffff"
                />
              </svg>
            </div>} badge={<><Badge variant="soft" className="text-[11px]">
              {list.length} Cloned Templates
            </Badge> <Badge variant="success" className="text-[11px]">
              {approvedCount} Meta Approved
            </Badge></>} actions={<><div className="flex items-center gap-2 flex-wrap">
          <Link href="/super/email-templates">
            <Button variant="outline" size="sm" className="h-9 text-xs gap-1.5">
              <Mail className="size-3.5" /> Email Templates
            </Button>
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="reset-all-meta-compliant-btn"
            disabled={isResettingAll}
            onClick={handleResetAllCompliant}
            className="h-9 text-xs gap-1.5"
            title="Apply strict Meta Utility-compliant copy and PDF Invoice headers to all 13 default templates"
          >
            {isResettingAll ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5 text-emerald-600" />}
            Apply Meta-Compliant Defaults
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="sync-meta-templates-btn"
            disabled={isSyncingMeta}
            onClick={handleSyncFromMeta}
            className="h-9 text-xs gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${isSyncingMeta ? "animate-spin" : ""}`} />
            Sync Meta Status
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            data-testid="save-whatsapp-templates-btn"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate(list)}
            className="h-9 text-xs gap-1.5"
          >
            {saveMutation.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            {dirty ? "Save Changes*" : "Save Templates"}
          </Button>
        </div></>} />

      {/* Meta WABA Connection Banner */}
      {gateway && (!gateway.hasWabaId || !gateway.hasAccessToken) ? (
        <div
          data-testid="whatsapp-templates-gateway-warning"
          className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="size-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-foreground">Connect Platform WhatsApp Business Account (WABA) to Push &amp; Sync with Meta</p>
              <p className="text-muted-foreground mt-0.5">
                You can edit and map all 13 WhatsApp templates right now. To submit them to Meta for approval or send live WhatsApp messages, connect your WABA ID and Access Token in Platform Integrations.
              </p>
            </div>
          </div>
          <Link href="/super/integrations?provider=whatsapp">
            <Button size="sm" variant="primary" className="h-8 text-xs gap-1.5 shrink-0">
              Open WhatsApp Gateway <ExternalLink className="size-3.5" />
            </Button>
          </Link>
        </div>
      ) : gateway?.hasWabaId ? (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] px-4 py-2.5 flex items-center justify-between gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
            <span className="font-semibold text-foreground">Connected to Meta WABA</span>
            <span className="font-mono text-muted-foreground">{gateway.wabaId}</span>
          </div>
          <span className="text-[11px] text-muted-foreground">Ready to push templates for Meta approval &amp; dispatch mapped flows</span>
        </div>
      ) : null}

      {isError ? (
        <Alert variant="destructive" className="flex items-center justify-between gap-4">
          <span className="text-xs">Failed to load WhatsApp templates: {(templatesError as any)?.message || "Request failed."}</span>
          <Button variant="outline" size="sm" onClick={() => refetch()} className="min-h-11 shrink-0">Retry</Button>
        </Alert>
      ) : isLoading ? (
        <div className="py-20 grid place-items-center">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : !current ? (
        <Card className="p-12 text-center text-xs text-muted-foreground space-y-3">
          <p>No WhatsApp templates found.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>Reload</Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[320px_1fr] gap-5 items-start">
          {/* Left Sidebar: Cloned Template Directory */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-3 space-y-3">
              <div className="relative">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search templates or event..."
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-muted/40 border border-border/50 text-[11px]">
                {categories.map((cat) => {
                  const count = cat === "All" ? list.length : list.filter((t) => t.category === cat).length;
                  if (count === 0 && cat !== "All") return null;
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-2 py-0.5 rounded-md font-medium transition-colors flex items-center gap-1 ${
                        active ? "bg-background text-foreground shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span>{cat}</span>
                      <span className="text-[9px] opacity-75">{count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1 max-h-[680px] overflow-y-auto pr-1">
                {filteredList.map((tpl) => {
                  const isActive = tpl.id === current.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      data-testid={`wa-template-item-${tpl.id}`}
                      onClick={() => setSelectedId(tpl.id)}
                      className={`w-full text-left p-2.5 rounded-lg text-xs transition-all border ${
                        isActive
                          ? "bg-primary/10 border-primary/40 text-foreground"
                          : "border-transparent hover:bg-muted/50 text-foreground"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold leading-snug line-clamp-1">{tpl.name}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {getEffectiveHeaderFormat(tpl) === "DOCUMENT" && (
                            <Badge variant="info" className="text-[9px] px-1.5 py-0 gap-0.5">
                              <PdfIcon className="size-3" /> PDF
                            </Badge>
                          )}
                          <Badge variant={statusBadgeVariant(tpl.metaStatus)} className="text-[9px] px-1.5 py-0">
                            {tpl.metaStatus}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span className="text-[10px] font-mono text-muted-foreground truncate">
                          {tpl.metaTemplateName}
                        </span>
                        <span
                          className={`text-[9px] font-semibold ${
                            tpl.autoSendEnabled ? "text-emerald-600" : "text-muted-foreground"
                          }`}
                        >
                          {tpl.autoSendEnabled ? "Auto ON" : "Manual"}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Right Studio: Editor + Mapping + Live WhatsApp Preview */}
          <div className="grid grid-cols-1 2xl:grid-cols-[1fr_360px] gap-5 items-start">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-5 space-y-5">
                {/* Action Toolbar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-bold text-foreground truncate">{current.name}</h2>
                      <Badge variant={statusBadgeVariant(current.metaStatus)} className="text-[10px]">
                        Meta: {current.metaStatus}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        Email Clone: {current.emailTemplateId}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Trigger Event: <code className="font-mono text-foreground">{current.eventKey}</code>
                      {current.metaTemplateId ? ` · Meta ID: ${current.metaTemplateId}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleResetDefault}
                      className="h-8 text-xs gap-1"
                    >
                      <RotateCcw className="size-3.5" /> Reset
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={current.metaStatus === "APPROVED" && !metaEditedIds[current.id] ? "primary" : "outline"}
                      data-testid="wa-template-test-btn"
                      onClick={() => setTestModalOpen(true)}
                      className={
                        current.metaStatus === "APPROVED" && !metaEditedIds[current.id]
                          ? "h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                          : "h-8 text-xs gap-1.5"
                      }
                    >
                      <Send className="size-3.5" /> Send Test
                    </Button>

                    {current.metaStatus === "APPROVED" && !metaEditedIds[current.id] ? (
                      <div
                        data-testid="wa-template-approved-pill"
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                        title="Approved on Meta WABA and ready for automated live dispatch. Edit template copy to push an update."
                      >
                        <CheckCircle2 className="size-3.5 text-emerald-600" />
                        <span>Approved on Meta</span>
                      </div>
                    ) : current.metaStatus === "PENDING" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        data-testid="wa-template-pending-sync-btn"
                        disabled={isSyncingMeta}
                        onClick={handleSyncFromMeta}
                        className="h-8 text-xs gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
                        title="Currently under Meta review. Click to refresh live approval status."
                      >
                        <RefreshCw className={`size-3.5 ${isSyncingMeta ? "animate-spin" : ""}`} />
                        In Meta Review
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        data-testid="wa-template-push-meta-btn"
                        disabled={isPushing || currentCompliance.errors.length > 0}
                        onClick={handlePushToMeta}
                        className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                        title={
                          currentCompliance.errors.length > 0
                            ? "Fix Meta compliance errors below before pushing"
                            : "Push or resubmit template directly to Meta WABA"
                        }
                      >
                        {isPushing ? <Loader2 className="size-3.5 animate-spin" /> : <UploadCloud className="size-3.5" />}
                        {current.metaStatus === "APPROVED"
                          ? "Push Update to Meta"
                          : current.metaStatus === "REJECTED" || current.metaStatus === "PAUSED"
                            ? "Resubmit to Meta"
                            : "Push to Meta for Approval"}
                      </Button>
                    )}
                  </div>
                </div>

                {current.metaRejectionReason && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Meta Rejection Reason: {current.metaRejectionReason}</p>
                      <p className="mt-0.5">
                        {current.metaRejectionReason === "INCORRECT_CATEGORY"
                          ? "Meta classified the previous version as MARKETING (e.g. welcome greeting, promotional wording, or plaintext password). Use strict transactional UTILITY copy (or click Reset / Apply Meta-Compliant Defaults) and click Resubmit to Meta."
                          : "Review the Meta compliance checks below, adjust the template, and click Resubmit to Meta."}
                      </p>
                    </div>
                  </div>
                )}

                {/* Real-Time Meta Policy Compliance Pre-Flight Validator */}
                {currentCompliance.errors.length > 0 ? (
                  <div
                    data-testid="meta-compliance-errors"
                    className="rounded-lg border border-rose-500/30 bg-rose-500/[0.07] p-3 text-xs text-rose-700 dark:text-rose-300 space-y-1"
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertCircle className="size-4 shrink-0" />
                      <span>Meta Policy Pre-Flight Errors ({currentCompliance.errors.length}) — Fix Before Pushing</span>
                    </div>
                    <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                      {currentCompliance.errors.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  </div>
                ) : currentCompliance.warnings.length > 0 ? (
                  <div
                    data-testid="meta-compliance-warnings"
                    className="rounded-lg border border-amber-500/30 bg-amber-500/[0.08] p-3 text-xs text-amber-800 dark:text-amber-300 space-y-1"
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="size-4 shrink-0" />
                      <span>Meta UTILITY Review Warnings ({currentCompliance.warnings.length})</span>
                    </div>
                    <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                      {currentCompliance.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div
                    data-testid="meta-compliance-pass"
                    className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.05] px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
                  >
                    <ShieldCheck className="size-4 shrink-0 text-emerald-600" />
                    <span>
                      <strong>Meta Policy Pre-Flight Passed</strong> — formatted for {current.metaCategory} approval
                      {currentHeaderFormat === "DOCUMENT" ? " with official Resumable Upload PDF Document header." : "."}
                    </span>
                  </div>
                )}

                {/* Meta Template Identity & Trigger Mapping */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Meta Template Name (snake_case)</Label>
                    <Input
                      data-testid="wa-meta-template-name"
                      value={current.metaTemplateName}
                      onChange={(e) =>
                        updateCurrent({
                          metaTemplateName: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"),
                        })
                      }
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Meta Approval Category</Label>
                    <Select
                      value={current.metaCategory}
                      onValueChange={(v) => updateCurrent({ metaCategory: v as PlatformWhatsAppTemplate["metaCategory"] })}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="UTILITY">UTILITY (Transactional / Onboarding)</SelectItem>
                        <SelectItem value="AUTHENTICATION">AUTHENTICATION (OTP / Security)</SelectItem>
                        <SelectItem value="MARKETING">MARKETING (Promotional)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Language Code</Label>
                    <Input
                      value={current.language}
                      onChange={(e) => updateCurrent({ language: e.target.value })}
                      placeholder="en_US"
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                </div>

                {/* Flow Mapping + Auto-Send Switch */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center rounded-lg border border-border/70 bg-muted/20 p-3">
                  <div className="sm:col-span-8 space-y-1">
                    <Label className="text-xs font-semibold">Mapped Platform Trigger Flow</Label>
                    <Select
                      value={current.eventKey}
                      onValueChange={(v) => {
                        const found = AVAILABLE_EVENT_MAPPINGS.find((e) => e.key === v);
                        updateCurrent({ eventKey: v, eventLabel: found?.label || v });
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs bg-background">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {AVAILABLE_EVENT_MAPPINGS.map((ev) => (
                          <SelectItem key={ev.key} value={ev.key}>
                            {ev.label} ({ev.key})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-4 flex items-center justify-between sm:justify-end gap-2.5 pt-2 sm:pt-4">
                    <span className="text-xs font-semibold text-foreground">Auto-Send on Flow</span>
                    <Switch
                      checked={Boolean(current.autoSendEnabled)}
                      onCheckedChange={(v) => updateCurrent({ autoSendEnabled: v })}
                    />
                  </div>
                </div>

                {/* Header / Body / Footer / Button Editor */}
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5 space-y-1.5">
                      <Label className="text-xs font-semibold">Header Format</Label>
                      <Select
                        value={currentHeaderFormat}
                        onValueChange={(v) => {
                          const fmt = v as WhatsAppHeaderFormat;
                          updateCurrent({
                            headerFormat: fmt,
                            headerText: fmt === "TEXT" ? current.headerText || current.name.slice(0, 60) : "",
                            sampleDocumentFilename:
                              fmt === "DOCUMENT"
                                ? current.sampleDocumentFilename || "Invoice-INV-2026-000142.pdf"
                                : current.sampleDocumentFilename,
                          });
                        }}
                      >
                        <SelectTrigger className="h-9 text-xs" data-testid="wa-header-format-select">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="TEXT">Text Header (max 60 chars)</SelectItem>
                          <SelectItem value="DOCUMENT">PDF Document Attachment (Invoice / Receipt PDF)</SelectItem>
                          <SelectItem value="NONE">No Header</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {currentHeaderFormat === "TEXT" && (
                      <div className="sm:col-span-7 space-y-1.5">
                        <Label className="text-xs font-semibold">Header Text (max 60 chars)</Label>
                        <Input
                          maxLength={60}
                          value={current.headerText || ""}
                          onChange={(e) => updateCurrent({ headerText: e.target.value })}
                          placeholder="Workspace Account Activated"
                          className="h-9 text-xs"
                        />
                      </div>
                    )}

                    {currentHeaderFormat === "DOCUMENT" && (
                      <div className="sm:col-span-7 space-y-1.5">
                        <Label className="text-xs font-semibold">Sample Invoice PDF Filename (Meta Approval &amp; Test)</Label>
                        <Input
                          value={current.sampleDocumentFilename || "Invoice-INV-2026-000142.pdf"}
                          onChange={(e) => updateCurrent({ sampleDocumentFilename: e.target.value })}
                          placeholder="Invoice-INV-2026-000142.pdf"
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                    )}
                  </div>

                  {currentHeaderFormat === "DOCUMENT" && (
                    <div className="rounded-lg border border-sky-500/25 bg-sky-500/[0.06] px-3.5 py-2.5 text-[11px] text-sky-800 dark:text-sky-200 flex items-start gap-2">
                      <PdfIcon className="size-4 shrink-0 mt-0.5" />
                      <p className="leading-relaxed">
                        <strong>Live Invoice PDF Attachment Enabled:</strong> When pushing for Meta approval, MasterHRMS automatically uploads a real sample Tax Invoice PDF via Meta&apos;s Resumable Upload API (<code className="font-mono text-[10px]">header_handle</code>). When subscription or billing invoices fire in production, the tenant&apos;s actual Invoice PDF is uploaded privately via Meta Media API and delivered right at the top of the WhatsApp message.
                      </p>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <Label className="text-xs font-semibold">WhatsApp Message Body (Meta Positional Variables)</Label>
                      <div className="flex items-center gap-1 flex-wrap">
                        {(current.variableMappings || []).map((v) => (
                          <button
                            key={v.index}
                            type="button"
                            onClick={() => updateCurrent({ bodyText: `${current.bodyText}{{${v.index}}}` })}
                            className="px-1.5 py-0.5 rounded bg-primary/10 text-primary font-mono text-[10px] hover:bg-primary/20 transition-colors"
                            title={`Insert {{${v.index}}} (${v.label})`}
                          >
                            {`{{${v.index}}}`} {v.varKey}
                          </button>
                        ))}
                      </div>
                    </div>
                    <Textarea
                      rows={8}
                      value={current.bodyText}
                      onChange={(e) => updateCurrent({ bodyText: e.target.value })}
                      className="text-xs font-mono leading-relaxed"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Use <code>*bold*</code> for emphasis and numbered Meta placeholders (<code>{`{{1}}`}</code>, <code>{`{{2}}`}</code>...) mapped below.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Footer Text (max 60 chars)</Label>
                      <Input
                        maxLength={60}
                        value={current.footerText || ""}
                        onChange={(e) => updateCurrent({ footerText: e.target.value })}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">CTA Button Label (max 25 chars)</Label>
                      <Input
                        maxLength={25}
                        value={current.buttonText || ""}
                        onChange={(e) => updateCurrent({ buttonText: e.target.value })}
                        placeholder="Open Workspace Login"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">CTA Button URL</Label>
                      <Input
                        value={current.buttonUrl || ""}
                        onChange={(e) => updateCurrent({ buttonUrl: e.target.value })}
                        placeholder="https://masterhrms.com/auth"
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* Variable-to-Meta Positional Mapping Table */}
                <div className="space-y-2.5 pt-2 border-t border-border/60">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-foreground">Meta Placeholder Mapping &amp; Approval Samples</p>
                      <p className="text-[11px] text-muted-foreground">
                        Maps Meta&apos;s positional <code>{`{{1}}`}</code>..<code>{`{{N}}`}</code> tokens to live HRMS fields and sends these sample values during Meta review.
                      </p>
                    </div>
                    <Button type="button" size="xs" variant="outline" onClick={addVariableMapping} className="gap-1">
                      <Plus className="size-3" /> Add Variable
                    </Button>
                  </div>

                  <div className="overflow-x-auto border border-border/80 rounded-lg">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border/80 bg-muted/50 text-[10px] uppercase tracking-wider text-muted-foreground">
                          <th className="p-2 text-left w-16">Meta Tag</th>
                          <th className="p-2 text-left">HRMS Variable Key</th>
                          <th className="p-2 text-left">Sample Value (Sent to Meta)</th>
                          <th className="p-2 w-10"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {(current.variableMappings || []).map((v, idx) => (
                          <tr key={idx} className="border-b border-border/60 last:border-0">
                            <td className="p-2 font-mono font-bold text-primary">{`{{${v.index}}}`}</td>
                            <td className="p-2">
                              <select
                                value={v.varKey}
                                onChange={(e) => updateVariableMapping(idx, { varKey: e.target.value })}
                                className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs font-mono"
                              >
                                {!AVAILABLE_HRMS_VAR_KEYS.includes(v.varKey) && (
                                  <option value={v.varKey}>{v.varKey}</option>
                                )}
                                {AVAILABLE_HRMS_VAR_KEYS.map((k) => (
                                  <option key={k} value={k}>
                                    {k}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="p-2">
                              <Input
                                value={v.sample}
                                onChange={(e) => updateVariableMapping(idx, { sample: e.target.value })}
                                className="h-8 text-xs"
                              />
                            </td>
                            <td className="p-2 text-center">
                              <Button aria-label="Delete"
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => removeVariableMapping(idx)}
                                className="size-7 text-rose-600 hover:bg-rose-500/10"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Live WhatsApp Phone Preview */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs sticky top-4">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground">Live WhatsApp Preview</span>
                  <Badge variant="success" className="text-[10px]">
                    {current.metaCategory} · {current.language}
                  </Badge>
                </div>

                {/* Phone Mock Header */}
                <div
                  data-testid="whatsapp-live-preview-bubble"
                  className="rounded-2xl overflow-hidden border border-border/80 bg-[#ECE5DD] dark:bg-slate-900 shadow-xs"
                >
                  <div className="bg-[#075E54] text-white px-3.5 py-2.5 flex items-center gap-2.5">
                    <div className="size-8 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                      <i className="ph ph-whatsapp-logo text-base" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">MasterHRMS Business</p>
                      <p className="text-[10px] text-emerald-100">Official Business Account</p>
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="bg-white dark:bg-slate-800 rounded-xl rounded-tl-none shadow-xs border border-black/5 overflow-hidden">
                      <div className="p-3 space-y-1.5 text-xs text-slate-800 dark:text-slate-100">
                        {currentHeaderFormat === "DOCUMENT" && (
                          <div
                            data-testid="whatsapp-preview-pdf-header"
                            className="rounded-lg border border-border/80 bg-muted/40 p-2.5 flex items-center gap-2.5 mb-1.5"
                          >
                            <div className="size-9 rounded-md bg-rose-500/10 border border-rose-500/20 flex items-center justify-center shrink-0">
                              <PdfIcon className="size-6" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-semibold text-foreground truncate">
                                {current.sampleDocumentFilename || "Invoice-INV-2026-000142.pdf"}
                              </p>
                              <p className="text-[10px] text-muted-foreground">PDF Document &middot; Tax Invoice Attachment</p>
                            </div>
                          </div>
                        )}
                        {currentHeaderFormat === "TEXT" && current.headerText && (
                          <p className="font-bold text-[13px] text-foreground">{current.headerText}</p>
                        )}
                        <div className="space-y-1 leading-relaxed break-words">
                          {previewBodyLines.map((line, i) =>
                            line.trim() === "" ? (
                              <div key={i} className="h-1.5" />
                            ) : (
                              <p key={i}>{renderWhatsAppFormattedLine(line)}</p>
                            )
                          )}
                        </div>
                        {current.footerText && (
                          <p className="text-[10px] text-muted-foreground pt-1">{current.footerText}</p>
                        )}
                        <div className="flex justify-end items-center gap-1 text-[10px] text-muted-foreground">
                          <span>10:30 AM</span>
                          <i className="ph ph-checks text-sky-500 text-xs" />
                        </div>
                      </div>

                      {current.buttonText && (
                        <div className="border-t border-border/60 py-2 px-3 text-center text-xs font-semibold text-sky-600 dark:text-sky-400 flex items-center justify-center gap-1.5">
                          <ExternalLink className="size-3.5" />
                          <span>{current.buttonText}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5 text-[11px] text-muted-foreground space-y-1">
                  <p className="font-semibold text-foreground">How Approval &amp; Dispatch Work</p>
                  <p>1. Customize copy &amp; verify variable mappings.</p>
                  <p>2. Click <strong>Push to Meta for Approval</strong> (submits via Graph API v20.0).</p>
                  <p>3. Click <strong>Sync Meta Status</strong> until status turns <strong>APPROVED</strong>.</p>
                  <p>4. Leave <strong>Auto-Send on Flow</strong> ON to dispatch automatically when triggered.</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Send Test WhatsApp Dialog */}
      <Dialog open={testModalOpen} onOpenChange={setTestModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send Test WhatsApp Template</DialogTitle>
            <DialogDescription className="text-xs">
              Dispatches Meta template <code className="font-mono">{current?.metaTemplateName}</code> ({current?.language}) using your configured sample variables.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Recipient WhatsApp Number (E.164 Digits) *</Label>
              <Input
                inputMode="numeric"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value.replace(/\D/g, "").slice(0, 15))}
                placeholder="919876543210"
                className="h-9 text-xs font-mono"
              />
              <p className="text-[11px] text-muted-foreground">
                Include country code without <code>+</code>. Template must be approved in Meta WABA to deliver outside a 24h session.
                {currentHeaderFormat === "DOCUMENT" && (
                  <>
                    {" "}A live sample Tax Invoice PDF (<code>{current?.sampleDocumentFilename || "Sample-Invoice.pdf"}</code>) will be generated and attached automatically.
                  </>
                )}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setTestModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={isSendingTest}
              onClick={handleSendTest}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isSendingTest ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
              Send Test WhatsApp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
