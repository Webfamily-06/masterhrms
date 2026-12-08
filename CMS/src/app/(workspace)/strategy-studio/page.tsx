'use client';

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { useNavigationResolver } from "@/lib/navigation-resolver";
import { AddonNotInstalled } from "@/components/addon-not-installed";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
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
import {
  Target,
  Plus,
  Loader2,
  FileText,
  AlertCircle,
  TrendingUp,
  ShieldCheck,
  Layers,
  Sparkles,
  Users,
  Building2,
  Trash2,
  RefreshCw,
  FileCode2,
} from "lucide-react";

type CanonicalFramework =
  | "swot"
  | "pestel"
  | "porter-five-forces"
  | "mckinsey-7s"
  | "business-model-canvas"
  | "business-plan"
  | "marketing-plan"
  | "planning-roadmap";

type CategoryAccent = "primary" | "success" | "warning" | "danger" | "info" | "purple" | "slate";

interface FrameworkCategory {
  key: string;
  label: string;
  description?: string;
  placeholder?: string;
  accent?: CategoryAccent;
}

interface FrameworkDefinition {
  matrixType: CanonicalFramework;
  shortLabel: string;
  title: string;
  description: string;
  icon: string;
  aliases?: string[];
  replacesWorkdoSkus?: string[];
  gridColumns?: 2 | 3;
  categories: FrameworkCategory[];
}

interface StrategySectionItem {
  id: string;
  category: string;
  text: string;
  impactScore?: number;
  tags?: string[];
  source?: "manual" | "ai_gateway" | "template_fallback";
  createdAt?: string;
  updatedAt?: string;
}

interface StrategyDocument {
  id: string;
  tenantId: string;
  matrixType: CanonicalFramework;
  title: string;
  description?: string;
  sections?: Record<string, StrategySectionItem[]>;
  categories?: Record<string, StrategySectionItem[]>;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

interface DepartmentAggregate {
  departmentId: string | null;
  departmentName: string;
  activeCount: number;
  sharePct: number;
}

interface HrmsTelemetrySnapshot {
  tenantId: string;
  capturedAt: string;
  periodLabel: string;
  workforce: {
    activeHeadcount: number;
    totalHeadcount: number;
    departmentCount: number;
    departments: DepartmentAggregate[];
  };
  okrs: {
    activeObjectives: number;
    completedObjectives: number;
    totalObjectives: number;
    averageProgressPct: number;
  };
  financials: {
    monthlyRevenue: number;
    monthlyPayroll: number;
    netMarginAfterPayroll: number;
    marginPct: number | null;
    payrollToRevenuePct: number | null;
    revenuePerEmployee: number | null;
  };
  sanitized: boolean;
}

interface AiDraftFeedback {
  source: "ai_gateway" | "template_fallback";
  provider: string | null;
  model: string | null;
  piiRedacted: boolean;
  count: number;
  fallbackReason?: string;
}

// Structural fallback descriptors only (never telemetry data) so the 8 framework tabs render cleanly immediately
const FALLBACK_FRAMEWORKS: FrameworkDefinition[] = [
  {
    matrixType: "swot",
    shortLabel: "SWOT",
    title: "SWOT Strategic Analysis",
    description: "Evaluate internal Strengths & Weaknesses alongside external Opportunities & Threats.",
    icon: "ph-squares-four",
    gridColumns: 2,
    categories: [
      { key: "strengths", label: "Strengths (Internal)", accent: "success" },
      { key: "weaknesses", label: "Weaknesses (Internal)", accent: "warning" },
      { key: "opportunities", label: "Opportunities (External)", accent: "info" },
      { key: "threats", label: "Threats (External)", accent: "danger" },
    ],
  },
  {
    matrixType: "pestel",
    shortLabel: "PESTEL",
    title: "PESTEL & PEST Macro Analysis",
    description: "Macro-environment scanning across Political, Economic, Social, Technological, Environmental, and Legal forces.",
    icon: "ph-globe-hemisphere-west",
    aliases: ["pest"],
    gridColumns: 3,
    categories: [
      { key: "political", label: "Political", accent: "primary" },
      { key: "economic", label: "Economic", accent: "success" },
      { key: "social", label: "Social", accent: "purple" },
      { key: "technological", label: "Technological", accent: "info" },
      { key: "environmental", label: "Environmental", accent: "warning" },
      { key: "legal", label: "Legal", accent: "danger" },
    ],
  },
  {
    matrixType: "porter-five-forces",
    shortLabel: "Porter's 5 Forces",
    title: "Porter's Five Forces Analysis",
    description: "Industry competitiveness and structural profitability across five market forces.",
    icon: "ph-shield-chevron",
    gridColumns: 3,
    categories: [
      { key: "competitive_rivalry", label: "Competitive Rivalry", accent: "danger" },
      { key: "threat_of_new_entrants", label: "Threat of New Entrants", accent: "warning" },
      { key: "bargaining_power_of_suppliers", label: "Bargaining Power of Suppliers", accent: "purple" },
      { key: "bargaining_power_of_buyers", label: "Bargaining Power of Buyers", accent: "info" },
      { key: "threat_of_substitutes", label: "Threat of Substitutes", accent: "slate" },
    ],
  },
  {
    matrixType: "mckinsey-7s",
    shortLabel: "McKinsey 7-S",
    title: "McKinsey 7-S Organizational Alignment",
    description: "Align Strategy, Structure, Systems, Shared Values, Style, Staff, and Skills.",
    icon: "ph-circles-seven",
    gridColumns: 3,
    categories: [
      { key: "strategy", label: "Strategy (Hard)", accent: "primary" },
      { key: "structure", label: "Structure (Hard)", accent: "info" },
      { key: "systems", label: "Systems (Hard)", accent: "slate" },
      { key: "shared_values", label: "Shared Values (Soft)", accent: "purple" },
      { key: "style", label: "Style (Soft)", accent: "warning" },
      { key: "staff", label: "Staff (Soft)", accent: "success" },
      { key: "skills", label: "Skills (Soft)", accent: "danger" },
    ],
  },
  {
    matrixType: "business-model-canvas",
    shortLabel: "Business Model Canvas",
    title: "Business Model Canvas (Osterwalder)",
    description: "Map all 9 building blocks of value creation, delivery, and revenue capture.",
    icon: "ph-grid-nine",
    aliases: ["bmc"],
    gridColumns: 3,
    categories: [
      { key: "key_partners", label: "Key Partners", accent: "slate" },
      { key: "key_activities", label: "Key Activities", accent: "primary" },
      { key: "key_resources", label: "Key Resources", accent: "info" },
      { key: "value_propositions", label: "Value Propositions", accent: "purple" },
      { key: "customer_relationships", label: "Customer Relationships", accent: "warning" },
      { key: "channels", label: "Channels", accent: "info" },
      { key: "customer_segments", label: "Customer Segments", accent: "success" },
      { key: "cost_structure", label: "Cost Structure", accent: "danger" },
      { key: "revenue_streams", label: "Revenue Streams", accent: "success" },
    ],
  },
  {
    matrixType: "business-plan",
    shortLabel: "Business Plan",
    title: "Executive Business Plan",
    description: "Structure executive summary, market analysis, headcount plan, operations, financials, and milestones.",
    icon: "ph-briefcase",
    gridColumns: 3,
    categories: [
      { key: "executive_summary", label: "Executive Summary", accent: "primary" },
      { key: "market_analysis", label: "Market Analysis", accent: "info" },
      { key: "org_headcount_plan", label: "Org & Headcount Plan", accent: "purple" },
      { key: "operations", label: "Operations", accent: "slate" },
      { key: "financial_projections", label: "Financial Projections", accent: "success" },
      { key: "milestones", label: "Milestones", accent: "warning" },
    ],
  },
  {
    matrixType: "marketing-plan",
    shortLabel: "Marketing Plan",
    title: "Go-to-Market & Marketing Plan",
    description: "Define target personas, positioning, acquisition channels, campaign calendar, and KPIs.",
    icon: "ph-megaphone",
    gridColumns: 3,
    categories: [
      { key: "target_personas", label: "Target Personas", accent: "purple" },
      { key: "positioning", label: "Positioning", accent: "primary" },
      { key: "channels", label: "Channels", accent: "info" },
      { key: "campaign_calendar", label: "Campaign Calendar", accent: "warning" },
      { key: "budget_kpis", label: "Budget & KPIs", accent: "success" },
    ],
  },
  {
    matrixType: "planning-roadmap",
    shortLabel: "Strategic Planning",
    title: "Strategic Planning & Charters Roadmap",
    description: "Track challenges, strategic initiatives, owners, target quarters, and portfolio status.",
    icon: "ph-compass",
    aliases: ["planning"],
    gridColumns: 3,
    categories: [
      { key: "challenges", label: "Challenges", accent: "danger" },
      { key: "strategic_initiatives", label: "Strategic Initiatives", accent: "primary" },
      { key: "owners", label: "Owners", accent: "purple" },
      { key: "target_quarters", label: "Target Quarters", accent: "info" },
      { key: "status", label: "Status", accent: "success" },
    ],
  },
];

const ACCENT_DOT_CLASS: Record<CategoryAccent, string> = {
  primary: "bg-primary",
  success: "bg-emerald-600",
  warning: "bg-amber-500",
  danger: "bg-rose-600",
  info: "bg-sky-600",
  purple: "bg-purple-600",
  slate: "bg-slate-600",
};

function formatCompactMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${Math.round(abs).toLocaleString()}`;
}

function getImpactBadgeVariant(score: number): "destructive" | "warning" | "info" | "secondary" {
  if (score >= 5) return "destructive";
  if (score === 4) return "warning";
  if (score === 3) return "info";
  return "secondary";
}

function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
}

function StrategyStudioPage() {
  const qc = useQueryClient();
  const { data: profile } = useCurrentProfile();
  const tenantId = profile?.tenant_id || "default";
  const { isEntitled, isLoading: isNavLoading } = useNavigationResolver();

  const hasEntitlement =
    isEntitled("swot") ||
    isEntitled("strategy-studio") ||
    isEntitled("executive-strategy-studio") ||
    isEntitled("planning") ||
    isEntitled("pestel");

  // Filter & selection state
  const [activeFrameworkTab, setActiveFrameworkTab] = useState<"all" | CanonicalFramework>("all");
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);

  // Create Canvas dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newMatrixType, setNewMatrixType] = useState<CanonicalFramework>("swot");

  // Add Factor dialog state
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [targetCategoryKey, setTargetCategoryKey] = useState<string>("");
  const [targetCategoryLabel, setTargetCategoryLabel] = useState<string>("");
  const [targetCategoryPlaceholder, setTargetCategoryPlaceholder] = useState<string>("");
  const [itemText, setItemText] = useState("");
  const [itemScore, setItemScore] = useState<number>(3);

  // AI Draft Assist dialog & feedback state
  const [aiDraftOpen, setAiDraftOpen] = useState(false);
  const [aiPromptContext, setAiPromptContext] = useState("");
  const [lastAiDraftFeedback, setLastAiDraftFeedback] = useState<AiDraftFeedback | null>(null);

  // Delete confirmations & loading state
  const [deleteDocConfirmOpen, setDeleteDocConfirmOpen] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);

  // 1. Fetch all 8 consolidated framework definitions
  const { data: frameworksData } = useQuery({
    queryKey: ["strategy-studio-frameworks", tenantId],
    queryFn: async () => {
      const res = await api.get("/strategy-studio/frameworks");
      const unwrapped = res?.data || res || {};
      const list = Array.isArray(unwrapped?.frameworks)
        ? unwrapped.frameworks
        : Array.isArray(unwrapped)
          ? unwrapped
          : [];
      return list as FrameworkDefinition[];
    },
    enabled: hasEntitlement,
    staleTime: 5 * 60 * 1000,
  });

  const frameworks = frameworksData && frameworksData.length > 0 ? frameworksData : FALLBACK_FRAMEWORKS;

  const frameworkMap = useMemo(() => {
    const map = new Map<string, FrameworkDefinition>();
    for (const fw of frameworks) {
      map.set(fw.matrixType, fw);
    }
    return map;
  }, [frameworks]);

  // 2. Fetch live Master HRMS aggregate telemetry (zero employee PII)
  const {
    data: telemetry,
    isLoading: isTelemetryLoading,
    isFetching: isTelemetryFetching,
    refetch: refetchTelemetry,
  } = useQuery({
    queryKey: ["strategy-studio-telemetry", tenantId],
    queryFn: async () => {
      const res = await api.get("/strategy-studio/telemetry-snapshot");
      const unwrapped = res?.data || res || {};
      return (unwrapped?.telemetry || unwrapped || null) as HrmsTelemetrySnapshot | null;
    },
    enabled: hasEntitlement,
  });

  // 3. Fetch durable strategy documents
  const {
    data: documentsData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["strategy-studio-documents", tenantId],
    queryFn: async () => {
      const res = await api.get("/strategy-studio/documents");
      const unwrapped = res?.data || res || {};
      const list = Array.isArray(unwrapped?.documents)
        ? unwrapped.documents
        : Array.isArray(unwrapped)
          ? unwrapped
          : [];
      return list as StrategyDocument[];
    },
    enabled: hasEntitlement,
  });

  const allDocuments = documentsData || [];

  const docCountByFramework = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const doc of allDocuments) {
      counts[doc.matrixType] = (counts[doc.matrixType] || 0) + 1;
    }
    return counts;
  }, [allDocuments]);

  const filteredDocuments = useMemo(() => {
    if (activeFrameworkTab === "all") return allDocuments;
    return allDocuments.filter((d) => d.matrixType === activeFrameworkTab);
  }, [allDocuments, activeFrameworkTab]);

  const selectedDoc = useMemo(() => {
    if (filteredDocuments.length === 0) return null;
    return filteredDocuments.find((d) => d.id === selectedDocId) || filteredDocuments[0] || null;
  }, [filteredDocuments, selectedDocId]);

  const selectedFrameworkDef = useMemo(() => {
    if (!selectedDoc) {
      return activeFrameworkTab !== "all" ? frameworkMap.get(activeFrameworkTab) || null : null;
    }
    return frameworkMap.get(selectedDoc.matrixType) || null;
  }, [selectedDoc, activeFrameworkTab, frameworkMap]);

  const selectedDocSections = useMemo(() => {
    if (!selectedDoc) return {} as Record<string, StrategySectionItem[]>;
    return selectedDoc.sections || selectedDoc.categories || {};
  }, [selectedDoc]);

  const orderedCategoryEntries = useMemo(() => {
    if (!selectedDoc) return [];
    const seen = new Set<string>();
    const entries: Array<{
      key: string;
      label: string;
      description?: string;
      placeholder?: string;
      accent: CategoryAccent;
      items: StrategySectionItem[];
    }> = [];

    if (selectedFrameworkDef) {
      for (const cat of selectedFrameworkDef.categories) {
        seen.add(cat.key);
        entries.push({
          key: cat.key,
          label: cat.label,
          description: cat.description,
          placeholder: cat.placeholder,
          accent: cat.accent || "primary",
          items: selectedDocSections[cat.key] || [],
        });
      }
    }

    for (const [k, items] of Object.entries(selectedDocSections)) {
      if (seen.has(k)) continue;
      entries.push({
        key: k,
        label: k.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase()),
        accent: "primary",
        items: Array.isArray(items) ? items : [],
      });
    }

    return entries;
  }, [selectedDoc, selectedFrameworkDef, selectedDocSections]);

  const selectedDocStats = useMemo(() => {
    let totalItems = 0;
    let scoreSum = 0;
    for (const entry of orderedCategoryEntries) {
      totalItems += entry.items.length;
      for (const item of entry.items) {
        scoreSum += Number(item.impactScore || 3);
      }
    }
    const avgScore = totalItems > 0 ? (scoreSum / totalItems).toFixed(1) : "0.0";
    return { totalItems, avgScore };
  }, [orderedCategoryEntries]);

  // 4. Create Document Mutation
  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post("/strategy-studio/documents", {
        matrixType: newMatrixType,
        title: newTitle.trim(),
        description: newDescription.trim() || undefined,
      });
      const unwrapped = res?.data || res || {};
      return (unwrapped?.document || unwrapped) as StrategyDocument;
    },
    onSuccess: (newDoc) => {
      qc.invalidateQueries({ queryKey: ["strategy-studio-documents", tenantId] });
      setCreateOpen(false);
      setNewTitle("");
      setNewDescription("");
      setLastAiDraftFeedback(null);
      if (newDoc?.matrixType) {
        setActiveFrameworkTab(newDoc.matrixType);
      }
      if (newDoc?.id) {
        setSelectedDocId(newDoc.id);
      }
      toast.success("Strategic canvas created and saved.");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to create strategy document.");
    },
  });

  // 5. Add Item Mutation
  const addItemMutation = useMutation({
    mutationFn: async () => {
      if (!selectedDoc) throw new Error("No active document selected.");
      const res = await api.post(`/strategy-studio/documents/${selectedDoc.id}/items`, {
        category: targetCategoryKey,
        text: itemText.trim(),
        impactScore: itemScore,
      });
      const unwrapped = res?.data || res || {};
      return (unwrapped?.document || unwrapped) as StrategyDocument;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["strategy-studio-documents", tenantId] });
      setAddItemOpen(false);
      setItemText("");
      setItemScore(3);
      toast.success("Strategic factor added.");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to add factor.");
    },
  });

  // 6. Delete Item Mutation
  const deleteItemMutation = useMutation({
    mutationFn: async ({ docId, itemId }: { docId: string; itemId: string }) => {
      setDeletingItemId(itemId);
      const res = await api.delete(`/strategy-studio/documents/${docId}/items/${itemId}`);
      return res?.data || res || {};
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["strategy-studio-documents", tenantId] });
      toast.success("Factor removed from canvas.");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to delete factor.");
    },
    onSettled: () => {
      setDeletingItemId(null);
    },
  });

  // 7. Delete Document Mutation
  const deleteDocumentMutation = useMutation({
    mutationFn: async (docId: string) => {
      const res = await api.delete(`/strategy-studio/documents/${docId}`);
      return res?.data || res || {};
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["strategy-studio-documents", tenantId] });
      setDeleteDocConfirmOpen(false);
      setSelectedDocId(null);
      setLastAiDraftFeedback(null);
      toast.success("Strategy canvas deleted.");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to delete strategy canvas.");
    },
  });

  // 8. AI Draft Assist Mutation
  const aiDraftMutation = useMutation({
    mutationFn: async () => {
      if (!selectedDoc) throw new Error("No active document selected.");
      const res = await api.post(`/strategy-studio/documents/${selectedDoc.id}/ai-draft`, {
        promptContext: aiPromptContext.trim() || undefined,
        appendToDocument: true,
      });
      return res?.data || res || {};
    },
    onSuccess: (payload: any) => {
      qc.invalidateQueries({ queryKey: ["strategy-studio-documents", tenantId] });
      const items = Array.isArray(payload?.generatedItems) ? payload.generatedItems : [];
      const feedback: AiDraftFeedback = {
        source: payload?.source === "ai_gateway" ? "ai_gateway" : "template_fallback",
        provider: payload?.provider || null,
        model: payload?.model || null,
        piiRedacted: Boolean(payload?.piiRedacted),
        count: items.length,
        fallbackReason: payload?.fallbackReason,
      };
      setLastAiDraftFeedback(feedback);
      setAiDraftOpen(false);
      setAiPromptContext("");
      toast.success(
        feedback.source === "ai_gateway"
          ? `Added ${feedback.count} AI-drafted factors via ${feedback.provider}.`
          : `Added ${feedback.count} telemetry-backed draft factors.`
      );
    },
    onError: (err: any) => {
      toast.error(err?.message || "AI Draft Assist failed.");
    },
  });

  // Entitlement gate (after all React hooks to preserve hook ordering)
  if (!isNavLoading && !hasEntitlement) {
    return (
      <AddonNotInstalled
        addonName="Executive Strategy Studio"
        addonSlug="swot"
        category="Strategy"
        description="Unified strategic planning canvas combining SWOT, PESTEL, Porter's Five Forces, McKinsey 7-S, Business Model Canvas, Business Plan, Marketing Plan, and Strategic Charters."
      />
    );
  }

  function openCreateDialog(preferredFramework?: CanonicalFramework) {
    if (preferredFramework) {
      setNewMatrixType(preferredFramework);
    } else if (activeFrameworkTab !== "all") {
      setNewMatrixType(activeFrameworkTab);
    }
    setCreateOpen(true);
  }

  async function handleExport(format: "json" | "markdown") {
    if (!selectedDoc) return;
    try {
      const res = await api.get(`/strategy-studio/documents/${selectedDoc.id}/export`, {
        params: { format },
      });
      const payload = res?.data || res || {};
      const safeName = selectedDoc.title.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "strategy_canvas";

      if (format === "markdown") {
        const md =
          typeof payload?.markdown === "string"
            ? payload.markdown
            : `# ${selectedDoc.title}\n\n${JSON.stringify(payload?.document || selectedDoc, null, 2)}`;
        triggerFileDownload(md, `${safeName}.md`, "text/markdown;charset=utf-8");
        toast.success("Exported strategy canvas as Markdown.");
      } else {
        triggerFileDownload(
          JSON.stringify(payload, null, 2),
          `${safeName}.json`,
          "application/json;charset=utf-8"
        );
        toast.success("Exported strategy canvas as JSON.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to export strategy document.");
    }
  }

  // Telemetry display helpers (100% live aggregate values, zero hardcoded mock numbers)
  const activeHeadcount = telemetry?.workforce?.activeHeadcount ?? 0;
  const totalHeadcount = telemetry?.workforce?.totalHeadcount ?? 0;
  const departmentCount = telemetry?.workforce?.departmentCount ?? 0;
  const topDepts = telemetry?.workforce?.departments?.slice(0, 4) || [];
  const activeOkrs = telemetry?.okrs?.activeObjectives ?? 0;
  const completedOkrs = telemetry?.okrs?.completedObjectives ?? 0;
  const avgOkrProgress = telemetry?.okrs?.averageProgressPct ?? 0;
  const monthlyRevenue = telemetry?.financials?.monthlyRevenue ?? 0;
  const monthlyPayroll = telemetry?.financials?.monthlyPayroll ?? 0;
  const marginPct = telemetry?.financials?.marginPct ?? null;
  const payrollRatioPct = telemetry?.financials?.payrollToRevenuePct ?? null;

  const marginDisplayValue =
    marginPct !== null
      ? `${marginPct}%`
      : monthlyPayroll > 0
        ? formatCompactMoney(monthlyPayroll)
        : "0";
  const marginDescription =
    monthlyRevenue > 0 || monthlyPayroll > 0
      ? `Rev ${formatCompactMoney(monthlyRevenue)} vs Payroll ${formatCompactMoney(monthlyPayroll)}${
          payrollRatioPct !== null ? ` (${payrollRatioPct}% ratio)` : ""
        }`
      : `Cycle ${telemetry?.periodLabel || "current"} · No revenue/payroll entries`;

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Authoritative Root Page Header */}
      <PageHeader
        title="Executive Strategy Studio"
        description="Unified planning canvas consolidating SWOT, PESTEL (incl. PEST), Porter's Five Forces, McKinsey 7-S, Business Model Canvas, Business Plan, Marketing Plan, and Strategic Charters with live Master HRMS telemetry."
        icon={<i className="ph-duotone ph-compass text-2xl" aria-hidden="true" />}
        badge={
          <Badge variant="soft" className="gap-1">
            <i className="ph ph-stack text-xs" aria-hidden="true" />
            8 Unified Frameworks
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetchTelemetry()}
              disabled={isTelemetryFetching}
            >
              <RefreshCw className={`size-3.5 ${isTelemetryFetching ? "animate-spin" : ""}`} />
              Sync Telemetry
            </Button>
            <Button variant="primary" size="sm" onClick={() => openCreateDialog()}>
              <Plus className="size-4" />
              New Strategy Canvas
            </Button>
          </div>
        }
      />

      {/* Live Master HRMS Telemetry KPI Strip (Zero Personal Employee PII) */}
      <section aria-label="Live Master HRMS Telemetry" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <i className="ph-duotone ph-pulse text-primary text-base" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-foreground">
              Live Master HRMS Telemetry Snapshot
            </h2>
            {telemetry?.periodLabel && (
              <Badge variant="outline" className="text-[11px] font-mono">
                {telemetry.periodLabel}
              </Badge>
            )}
          </div>
          <Badge variant="success" className="gap-1 text-[11px]">
            <ShieldCheck className="size-3" />
            Sanitized Aggregates Only · Zero Employee PII
          </Badge>
        </div>

        <StatsOverviewGrid columns={4}>
          <StatCard
            title="Active Headcount"
            value={activeHeadcount.toLocaleString()}
            description={`${totalHeadcount.toLocaleString()} total workforce records`}
            icon={Users}
            variant="primary"
            isLoading={isTelemetryLoading}
          />
          <StatCard
            title="Departments"
            value={departmentCount.toLocaleString()}
            description={
              topDepts.length > 0
                ? topDepts.map((d) => `${d.departmentName} (${d.activeCount})`).join(" · ")
                : "Active organizational units"
            }
            icon={Building2}
            variant="info"
            isLoading={isTelemetryLoading}
          />
          <StatCard
            title="Active Initiatives (OKRs)"
            value={activeOkrs.toLocaleString()}
            description={`${avgOkrProgress}% avg attainment · ${completedOkrs} completed`}
            icon={Target}
            variant="purple"
            isLoading={isTelemetryLoading}
          />
          <StatCard
            title={marginPct !== null ? "Monthly Margin After Payroll" : "Monthly Payroll Baseline"}
            value={marginDisplayValue}
            description={marginDescription}
            icon={TrendingUp}
            variant={marginPct !== null && marginPct < 15 ? "warning" : "success"}
            isLoading={isTelemetryLoading}
          />
        </StatsOverviewGrid>
      </section>

      {/* Unified 8-Framework Switcher Bar */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-3 sm:p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <i className="ph-duotone ph-squares-four text-primary text-base" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Consolidated Planning Frameworks (9 WorkDo SKUs Unified)
              </span>
            </div>
            <span className="text-xs text-muted-foreground">
              {allDocuments.length} saved {allDocuments.length === 1 ? "canvas" : "canvases"}
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Strategy frameworks"
            className="flex items-center gap-1.5 flex-wrap"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeFrameworkTab === "all"}
              onClick={() => {
                setActiveFrameworkTab("all");
                setLastAiDraftFeedback(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                activeFrameworkTab === "all"
                  ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                  : "bg-background hover:bg-muted text-foreground border-border/80"
              }`}
            >
              <i className="ph ph-stack text-sm" aria-hidden="true" />
              <span>All Frameworks</span>
              <span
                className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${
                  activeFrameworkTab === "all"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {allDocuments.length}
              </span>
            </button>

            {frameworks.map((fw) => {
              const isSelected = activeFrameworkTab === fw.matrixType;
              const count = docCountByFramework[fw.matrixType] || 0;
              return (
                <button
                  key={fw.matrixType}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setActiveFrameworkTab(fw.matrixType);
                    setSelectedDocId(null);
                    setLastAiDraftFeedback(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                      : "bg-background hover:bg-muted text-foreground border-border/80"
                  }`}
                >
                  <i className={`ph ${fw.icon} text-sm`} aria-hidden="true" />
                  <span>{fw.shortLabel}</span>
                  {count > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${
                        isSelected
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-primary/10 text-primary"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeFrameworkTab !== "all" && frameworkMap.get(activeFrameworkTab) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs text-muted-foreground">
              <p>{frameworkMap.get(activeFrameworkTab)?.description}</p>
              <div className="flex items-center gap-1.5 shrink-0">
                <Badge variant="soft" className="text-[10px]">
                  {frameworkMap.get(activeFrameworkTab)?.categories.length} Sections
                </Badge>
                {frameworkMap.get(activeFrameworkTab)?.aliases?.includes("pest") && (
                  <Badge variant="info" className="text-[10px]">
                    Includes PEST Alias
                  </Badge>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* AI Draft Assist Status Banner */}
      {lastAiDraftFeedback && (
        <Alert
          variant={lastAiDraftFeedback.source === "ai_gateway" ? "ghost-success" : "ghost-info"}
          dismissible
          onDismiss={() => setLastAiDraftFeedback(null)}
          icon={<i className="ph-duotone ph-sparkle text-lg" aria-hidden="true" />}
        >
          <AlertTitle>
            {lastAiDraftFeedback.source === "ai_gateway"
              ? `AI Draft Assist completed via ${lastAiDraftFeedback.provider} (${lastAiDraftFeedback.model})`
              : "Structured Telemetry Draft Applied (AI Gateway Fallback)"}
          </AlertTitle>
          <AlertDescription>
            Appended {lastAiDraftFeedback.count} prioritized factors to the active canvas.
            {lastAiDraftFeedback.piiRedacted
              ? " Sensitive identifiers in your prompt context were automatically redacted before processing."
              : ""}
            {lastAiDraftFeedback.fallbackReason ? ` ${lastAiDraftFeedback.fallbackReason}` : ""}
          </AlertDescription>
        </Alert>
      )}

      {/* Main Workspace Area */}
      {isLoading ? (
        <Card className="p-12 flex flex-col items-center justify-center text-center border border-border/80 rounded-xl bg-card shadow-xs">
          <Loader2 className="size-8 animate-spin text-primary mb-3" />
          <p className="text-sm font-medium text-muted-foreground">Loading durable strategy canvases...</p>
        </Card>
      ) : isError ? (
        <Alert
          variant="ghost-danger"
          icon={<AlertCircle className="size-5" />}
          className="items-center"
        >
          <AlertTitle>Failed to load Executive Strategy Studio</AlertTitle>
          <AlertDescription className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-1">
            <span>
              {(error as any)?.message ||
                "A server or entitlement error occurred while fetching strategic canvases."}
            </span>
            <Button variant="outline" size="xs" onClick={() => refetch()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : filteredDocuments.length === 0 ? (
        <Card className="p-10 text-center border border-dashed border-border/80 rounded-xl bg-card shadow-xs">
          <div className="size-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
            <Layers className="size-6" />
          </div>
          <h3 className="text-base font-semibold text-foreground">
            {activeFrameworkTab === "all"
              ? "No Strategy Canvases Created Yet"
              : `No ${frameworkMap.get(activeFrameworkTab)?.shortLabel || activeFrameworkTab} Canvases Yet`}
          </h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1.5 mb-5">
            {activeFrameworkTab === "all"
              ? "Create your workspace's first durable SWOT, PESTEL, Porter's Five Forces, McKinsey 7-S, Business Model Canvas, Business Plan, Marketing Plan, or Strategic Planning charter."
              : frameworkMap.get(activeFrameworkTab)?.description ||
                "Launch a new durable strategic canvas backed by live Master HRMS telemetry and AI Draft Assist."}
          </p>
          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              openCreateDialog(activeFrameworkTab === "all" ? "swot" : activeFrameworkTab)
            }
          >
            <Plus className="size-4" />
            {activeFrameworkTab === "all"
              ? "Create First Strategy Canvas"
              : `Create ${frameworkMap.get(activeFrameworkTab)?.shortLabel} Canvas`}
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Canvas Selector Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {filteredDocuments.map((doc) => {
              const isActive = (selectedDoc?.id || "") === doc.id;
              const fw = frameworkMap.get(doc.matrixType);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => {
                    setSelectedDocId(doc.id);
                    setLastAiDraftFeedback(null);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 border shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-slate-900 text-white border-slate-900 dark:bg-primary dark:text-primary-foreground dark:border-primary shadow-xs"
                      : "bg-card hover:bg-muted text-foreground border-border/80"
                  }`}
                >
                  <Badge
                    variant={isActive ? "secondary" : "soft"}
                    className="text-[10px] uppercase tracking-wide"
                  >
                    {fw?.shortLabel || doc.matrixType}
                  </Badge>
                  <span className="max-w-[220px] truncate">{doc.title}</span>
                  <span className="text-[10px] opacity-70 font-mono">v{doc.version || 1}</span>
                </button>
              );
            })}
          </div>

          {/* Active Strategy Canvas Card */}
          {selectedDoc && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
              <CardHeader className="border-b border-border/70 bg-muted/30 pb-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle className="text-lg font-bold text-foreground">
                        {selectedDoc.title}
                      </CardTitle>
                      <Badge variant="soft" className="text-[11px]">
                        {selectedFrameworkDef?.title || selectedDoc.matrixType}
                      </Badge>
                      <Badge variant="outline" className="text-[11px] font-mono">
                        v{selectedDoc.version || 1}
                      </Badge>
                    </div>
                    {selectedDoc.description && (
                      <CardDescription className="text-xs leading-relaxed">
                        {selectedDoc.description}
                      </CardDescription>
                    )}
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground pt-1 flex-wrap">
                      <span>
                        {selectedDocStats.totalItems}{" "}
                        {selectedDocStats.totalItems === 1 ? "factor" : "factors"}
                      </span>
                      <span>Avg Impact: {selectedDocStats.avgScore}/5</span>
                      <span>
                        Updated {new Date(selectedDoc.updatedAt).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Canvas Action Controls */}
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => setAiDraftOpen(true)}
                      disabled={aiDraftMutation.isPending}
                    >
                      {aiDraftMutation.isPending ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="size-3.5" />
                      )}
                      AI Draft Assist
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleExport("markdown")}
                    >
                      <FileText className="size-3.5" />
                      Export MD
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleExport("json")}
                    >
                      <FileCode2 className="size-3.5" />
                      Export JSON
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Delete strategy canvas"
                      onClick={() => setDeleteDocConfirmOpen(true)}
                      className="text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-4 sm:p-6">
                <div
                  className={`grid gap-4 ${
                    selectedFrameworkDef?.gridColumns === 2
                      ? "grid-cols-1 md:grid-cols-2"
                      : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
                  }`}
                >
                  {orderedCategoryEntries.map((section) => (
                    <div
                      key={section.key}
                      className="rounded-xl border border-border/80 bg-card p-4 flex flex-col justify-between shadow-2xs"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2 border-b border-border/60 pb-2.5">
                          <div className="min-w-0">
                            <h3 className="font-semibold text-sm tracking-tight flex items-center gap-2 text-foreground">
                              <span
                                className={`size-2 rounded-full shrink-0 ${
                                  ACCENT_DOT_CLASS[section.accent] || "bg-primary"
                                }`}
                              />
                              <span className="truncate">{section.label}</span>
                            </h3>
                            {section.description && (
                              <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                                {section.description}
                              </p>
                            )}
                          </div>
                          <Badge variant="outline" className="text-[10px] font-mono shrink-0">
                            {section.items.length}
                          </Badge>
                        </div>

                        {section.items.length === 0 ? (
                          <p className="text-xs text-muted-foreground italic py-5 text-center">
                            No items recorded in this section yet.
                          </p>
                        ) : (
                          <ul className="space-y-2">
                            {section.items.map((item) => {
                              const score = Number(item.impactScore || 3);
                              const isAiItem =
                                item.tags?.includes("ai-draft") ||
                                item.source === "ai_gateway" ||
                                item.source === "template_fallback";
                              const isDeleting = deletingItemId === item.id;

                              return (
                                <li
                                  key={item.id}
                                  className="group p-2.5 rounded-lg bg-muted/40 hover:bg-muted/60 border border-border/60 text-xs transition-colors space-y-1.5"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="leading-relaxed flex-1 text-foreground">
                                      {item.text}
                                    </span>
                                    <button
                                      type="button"
                                      aria-label={`Remove factor from ${section.label}`}
                                      disabled={isDeleting}
                                      onClick={() =>
                                        deleteItemMutation.mutate({
                                          docId: selectedDoc.id,
                                          itemId: item.id,
                                        })
                                      }
                                      className="p-1 rounded-md text-muted-foreground opacity-60 group-hover:opacity-100 hover:text-rose-600 hover:bg-rose-500/10 transition-all shrink-0 cursor-pointer disabled:opacity-40"
                                    >
                                      {isDeleting ? (
                                        <Loader2 className="size-3.5 animate-spin" />
                                      ) : (
                                        <Trash2 className="size-3.5" />
                                      )}
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <Badge
                                      variant={getImpactBadgeVariant(score)}
                                      className="text-[10px] px-1.5 py-0 font-mono"
                                    >
                                      Impact {score}/5
                                    </Badge>
                                    {isAiItem && (
                                      <Badge
                                        variant="purple"
                                        className="text-[10px] px-1.5 py-0 gap-1"
                                      >
                                        <Sparkles className="size-2.5" />
                                        AI Draft
                                      </Badge>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setTargetCategoryKey(section.key);
                          setTargetCategoryLabel(section.label);
                          setTargetCategoryPlaceholder(
                            section.placeholder || `Add a strategic factor for ${section.label}...`
                          );
                          setItemText("");
                          setItemScore(3);
                          setAddItemOpen(true);
                        }}
                        className="mt-4 w-full text-xs text-muted-foreground hover:text-foreground justify-center border border-dashed border-border"
                      >
                        <Plus className="size-3.5" />
                        Add to {section.label}
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Dialog: Create New Strategy Canvas */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Strategic Canvas</DialogTitle>
            <DialogDescription>
              Select one of the 8 unified executive planning frameworks. Canvases are persisted durably for your workspace.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newTitle.trim() && !createMutation.isPending) {
                createMutation.mutate();
              }
            }}
            className="space-y-4 py-1"
          >
            <div className="space-y-1.5">
              <Label htmlFor="matrixType">Framework</Label>
              <Select
                value={newMatrixType}
                onValueChange={(v) => setNewMatrixType(v as CanonicalFramework)}
              >
                <SelectTrigger id="matrixType">
                  <SelectValue placeholder="Select Framework" />
                </SelectTrigger>
                <SelectContent>
                  {frameworks.map((fw) => (
                    <SelectItem key={fw.matrixType} value={fw.matrixType}>
                      {fw.title} ({fw.categories.length} sections)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="canvasTitle">Canvas Title</Label>
              <Input
                id="canvasTitle"
                autoFocus
                placeholder="e.g., FY 2026 Enterprise Expansion Strategy"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="canvasDescription">Executive Context / Scope</Label>
              <Textarea
                id="canvasDescription"
                rows={3}
                placeholder="Optional strategic goal, target business unit, or fiscal period notes..."
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={!newTitle.trim() || createMutation.isPending}
              >
                {createMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Create Canvas
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Add Section Factor */}
      <Dialog open={addItemOpen} onOpenChange={setAddItemOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Strategic Factor</DialogTitle>
            <DialogDescription>
              Recording factor under{" "}
              <span className="font-semibold text-foreground">{targetCategoryLabel}</span>.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (itemText.trim() && !addItemMutation.isPending) {
                addItemMutation.mutate();
              }
            }}
            className="space-y-4 py-1"
          >
            <div className="space-y-1.5">
              <Label htmlFor="factorText">Factor Description</Label>
              <Textarea
                id="factorText"
                autoFocus
                rows={3}
                placeholder={targetCategoryPlaceholder}
                value={itemText}
                onChange={(e) => setItemText(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="factorScore">Impact Score (1 to 5)</Label>
              <Select
                value={String(itemScore)}
                onValueChange={(v) => setItemScore(parseInt(v, 10))}
              >
                <SelectTrigger id="factorScore">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 — Minor Significance</SelectItem>
                  <SelectItem value="2">2 — Low Impact</SelectItem>
                  <SelectItem value="3">3 — Moderate Priority</SelectItem>
                  <SelectItem value="4">4 — High Significance</SelectItem>
                  <SelectItem value="5">5 — Critical Priority</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddItemOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={!itemText.trim() || addItemMutation.isPending}
              >
                {addItemMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Save Factor
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: AI Draft Assist */}
      <Dialog open={aiDraftOpen} onOpenChange={setAiDraftOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" />
              AI Draft Assist
            </DialogTitle>
            <DialogDescription>
              Generate structured draft factors across every section of{" "}
              <span className="font-semibold text-foreground">{selectedDoc?.title}</span> grounded in your live Master HRMS aggregate telemetry.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!aiDraftMutation.isPending) {
                aiDraftMutation.mutate();
              }
            }}
            className="space-y-4 py-1"
          >
            <Alert
              variant="ghost-info"
              icon={<ShieldCheck className="size-4" />}
              className="p-3"
            >
              <AlertDescription>
                Protected by Tenant AI Gateway: emails, phone numbers, tax/national IDs, and bank accounts are automatically redacted before any prompt leaves the workspace. If no LLM API key is configured, a structured telemetry-backed draft is generated locally.
              </AlertDescription>
            </Alert>

            <div className="space-y-1.5">
              <Label htmlFor="aiPromptContext">Strategic Focus Context (Optional)</Label>
              <Textarea
                id="aiPromptContext"
                autoFocus
                rows={3}
                placeholder="e.g., Expanding into APAC mid-market while maintaining payroll ratio below 45%..."
                value={aiPromptContext}
                onChange={(e) => setAiPromptContext(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAiDraftOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={aiDraftMutation.isPending}
              >
                {aiDraftMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Sparkles className="size-4" />
                )}
                Generate & Append Drafts
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog: Delete Strategy Canvas */}
      <ConfirmationDialog
        open={deleteDocConfirmOpen}
        onOpenChange={setDeleteDocConfirmOpen}
        title="Delete Strategy Canvas?"
        description={
          selectedDoc
            ? `This will permanently remove "${selectedDoc.title}" and all ${selectedDocStats.totalItems} recorded factors. This action cannot be undone.`
            : "This action cannot be undone."
        }
        confirmLabel="Delete Canvas"
        cancelLabel="Keep Canvas"
        variant="destructive"
        isLoading={deleteDocumentMutation.isPending}
        onConfirm={() => {
          if (selectedDoc) {
            deleteDocumentMutation.mutate(selectedDoc.id);
          }
        }}
      />
    </div>
  );
}

export default StrategyStudioPage;
