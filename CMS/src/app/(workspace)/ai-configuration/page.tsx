'use client';

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  FileText,
  Gauge,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

type AiGatewayProvider = "openai" | "anthropic" | "gemini";
type AiGatewayCapability = "advisor" | "assistant" | "document" | "image";

interface AiGatewayCapabilities {
  advisor: boolean;
  assistant: boolean;
  document: boolean;
  image: boolean;
}

interface AiGatewayConfig {
  tenantId: string;
  provider: AiGatewayProvider;
  defaultTextModel: string;
  defaultImageModel: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  isActive: boolean;
  piiRedactionEnabled: boolean;
  monthlyTokenLimit: number;
  retentionDays: number;
  enabledCapabilities: AiGatewayCapabilities;
  lastTestStatus: "success" | "failed" | "untested";
  lastTestAt: string | null;
  updatedAt: string | null;
}

interface ProviderCatalogItem {
  id: AiGatewayProvider;
  name: string;
  description: string;
  defaultTextModel: string;
  defaultImageModel: string;
  supportsImages: boolean;
  textModels: Array<{ id: string; label: string }>;
  imageModels: Array<{ id: string; label: string }>;
}

interface AiGatewayCapabilityUsage {
  requests: number;
  tokensIn: number;
  tokensOut: number;
  totalTokens: number;
}

interface AiGatewayUsageSummary {
  tenantId: string;
  monthKey: string;
  monthlyTokenLimit: number;
  totalTokensUsed: number;
  remainingTokens: number;
  utilizationPercent: number;
  budgetExceeded: boolean;
  totalRequests: number;
  byCapability: Record<AiGatewayCapability, AiGatewayCapabilityUsage>;
  updatedAt: string | null;
}

interface GatewayTestResult {
  success: boolean;
  message: string;
  provider: AiGatewayProvider;
  model: string;
  modelList: string[];
  imageModels: string[];
  testedAt: string;
}

interface DraftState {
  provider?: AiGatewayProvider;
  defaultTextModel?: string;
  defaultImageModel?: string;
  isActive?: boolean;
  piiRedactionEnabled?: boolean;
  monthlyTokenLimit?: number;
  retentionDays?: number;
  enabledCapabilities?: Partial<AiGatewayCapabilities>;
  newApiKey?: string;
  clearApiKey?: boolean;
}

const FALLBACK_PROVIDERS: ProviderCatalogItem[] = [
  {
    id: "openai",
    name: "OpenAI",
    description: "GPT-4o text & reasoning models plus DALL-E 3 / GPT-Image-1 generation",
    defaultTextModel: "gpt-4o",
    defaultImageModel: "dall-e-3",
    supportsImages: true,
    textModels: [
      { id: "gpt-4o", label: "GPT-4o (Omni High-Precision)" },
      { id: "gpt-4o-mini", label: "GPT-4o Mini (Fast & Cost-Effective)" },
      { id: "o1-mini", label: "o1-mini (Analytical Reasoning)" },
    ],
    imageModels: [
      { id: "dall-e-3", label: "DALL-E 3 (High Fidelity)" },
      { id: "gpt-image-1", label: "GPT-Image-1 (Next-Gen Studio)" },
    ],
  },
  {
    id: "anthropic",
    name: "Anthropic Claude",
    description: "Claude 3.5 Sonnet & Haiku enterprise reasoning and policy synthesis",
    defaultTextModel: "claude-3-5-sonnet-20241022",
    defaultImageModel: "dall-e-3",
    supportsImages: false,
    textModels: [
      { id: "claude-3-5-sonnet-20241022", label: "Claude 3.5 Sonnet (Enterprise Reasoning)" },
      { id: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku (Low-Latency)" },
    ],
    imageModels: [],
  },
  {
    id: "gemini",
    name: "Google Gemini",
    description: "Gemini 1.5 / 2.0 multimodal models plus Imagen 3 visual studio",
    defaultTextModel: "gemini-1.5-pro",
    defaultImageModel: "imagen-3",
    supportsImages: true,
    textModels: [
      { id: "gemini-1.5-pro", label: "Gemini 1.5 Pro (1M Context Multimodal)" },
      { id: "gemini-1.5-flash", label: "Gemini 1.5 Flash (Ultra-Fast)" },
      { id: "gemini-2.0-flash-exp", label: "Gemini 2.0 Flash (Next-Gen)" },
    ],
    imageModels: [{ id: "imagen-3", label: "Imagen 3 (Google Visual Studio)" }],
  },
];

const DEFAULT_CONFIG: AiGatewayConfig = {
  tenantId: "",
  provider: "openai",
  defaultTextModel: "gpt-4o",
  defaultImageModel: "dall-e-3",
  hasApiKey: false,
  apiKeyMasked: "",
  isActive: false,
  piiRedactionEnabled: true,
  monthlyTokenLimit: 500_000,
  retentionDays: 90,
  enabledCapabilities: {
    advisor: true,
    assistant: true,
    document: true,
    image: true,
  },
  lastTestStatus: "untested",
  lastTestAt: null,
  updatedAt: null,
};

const CAPABILITY_META: Array<{
  key: AiGatewayCapability;
  title: string;
  description: string;
  icon: typeof TrendingUp;
}> = [
  {
    key: "advisor",
    title: "AI Business Advisor",
    description: "Automated daily Health Scores, executive risk alerts, and Managed Scheduler digest.",
    icon: TrendingUp,
  },
  {
    key: "assistant",
    title: "AI Contextual Assistant",
    description: "Inline field generation across HR, Recruitment, OKR, Support, and Strategic Planning.",
    icon: Bot,
  },
  {
    key: "document",
    title: "AI Document Studio",
    description: "Reusable prompt templates, tone control, and formatted PDF/DOCX document exports.",
    icon: FileText,
  },
  {
    key: "image",
    title: "AI Image Generation",
    description: "PII-redacted creative generation via OpenAI DALL-E 3 / GPT-Image-1 or Google Imagen 3.",
    icon: ImageIcon,
  },
];

function formatNumber(n: number | undefined | null): string {
  return Number(n || 0).toLocaleString();
}

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "Never";
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return format(dt, "dd MMM yyyy, HH:mm");
  } catch {
    return iso;
  }
}

export default function AIConfigurationPage() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<DraftState>({});
  const [showNewApiKey, setShowNewApiKey] = useState(false);
  const [lastDiagnostic, setLastDiagnostic] = useState<GatewayTestResult | null>(null);

  const configQuery = useQuery<{ config: AiGatewayConfig; providers: ProviderCatalogItem[] }>({
    queryKey: ["ai-gateway-config"],
    queryFn: async () => {
      const res = await api.get("/api/ai/gateway/config");
      const raw = res || {};
      const cfg: AiGatewayConfig = {
        ...DEFAULT_CONFIG,
        ...(raw.data || raw.config || raw || {}),
        enabledCapabilities: {
          ...DEFAULT_CONFIG.enabledCapabilities,
          ...((raw.data || raw.config || raw)?.enabledCapabilities || {}),
        },
      };
      const providers: ProviderCatalogItem[] =
        Array.isArray(raw.providers) && raw.providers.length > 0 ? raw.providers : FALLBACK_PROVIDERS;
      return { config: cfg, providers };
    },
  });

  const usageQuery = useQuery<AiGatewayUsageSummary>({
    queryKey: ["ai-gateway-usage"],
    queryFn: async () => {
      const res = await api.get("/api/ai/gateway/usage");
      const raw = res?.data || res?.usage || res || {};
      return {
        tenantId: raw.tenantId || "",
        monthKey: raw.monthKey || new Date().toISOString().slice(0, 7),
        monthlyTokenLimit: Number(raw.monthlyTokenLimit ?? DEFAULT_CONFIG.monthlyTokenLimit),
        totalTokensUsed: Number(raw.totalTokensUsed ?? 0),
        remainingTokens: Number(raw.remainingTokens ?? DEFAULT_CONFIG.monthlyTokenLimit),
        utilizationPercent: Number(raw.utilizationPercent ?? 0),
        budgetExceeded: Boolean(raw.budgetExceeded),
        totalRequests: Number(raw.totalRequests ?? 0),
        byCapability: {
          advisor: raw.byCapability?.advisor || { requests: 0, tokensIn: 0, tokensOut: 0, totalTokens: 0 },
          assistant: raw.byCapability?.assistant || { requests: 0, tokensIn: 0, tokensOut: 0, totalTokens: 0 },
          document: raw.byCapability?.document || { requests: 0, tokensIn: 0, tokensOut: 0, totalTokens: 0 },
          image: raw.byCapability?.image || { requests: 0, tokensIn: 0, tokensOut: 0, totalTokens: 0 },
        },
        updatedAt: raw.updatedAt || null,
      };
    },
  });

  const serverConfig = configQuery.data?.config || DEFAULT_CONFIG;
  const providers = configQuery.data?.providers || FALLBACK_PROVIDERS;

  const effective = useMemo(() => {
    const provider = draft.provider ?? serverConfig.provider;
    const providerMeta = providers.find((p) => p.id === provider) || providers[0];
    return {
      provider,
      providerMeta,
      defaultTextModel: draft.defaultTextModel ?? serverConfig.defaultTextModel,
      defaultImageModel: draft.defaultImageModel ?? serverConfig.defaultImageModel,
      isActive: draft.isActive ?? serverConfig.isActive,
      piiRedactionEnabled: draft.piiRedactionEnabled ?? serverConfig.piiRedactionEnabled,
      monthlyTokenLimit: draft.monthlyTokenLimit ?? serverConfig.monthlyTokenLimit,
      retentionDays: draft.retentionDays ?? serverConfig.retentionDays,
      enabledCapabilities: {
        advisor: draft.enabledCapabilities?.advisor ?? serverConfig.enabledCapabilities.advisor,
        assistant: draft.enabledCapabilities?.assistant ?? serverConfig.enabledCapabilities.assistant,
        document: draft.enabledCapabilities?.document ?? serverConfig.enabledCapabilities.document,
        image: draft.enabledCapabilities?.image ?? serverConfig.enabledCapabilities.image,
      },
      newApiKey: draft.newApiKey ?? "",
      clearApiKey: draft.clearApiKey ?? false,
    };
  }, [draft, serverConfig, providers]);

  const hasUnsavedChanges = Object.keys(draft).length > 0;
  const enabledCapabilitiesCount = Object.values(effective.enabledCapabilities).filter(Boolean).length;

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        provider: effective.provider,
        defaultTextModel: effective.defaultTextModel,
        defaultImageModel: effective.defaultImageModel,
        isActive: effective.isActive,
        piiRedactionEnabled: effective.piiRedactionEnabled,
        monthlyTokenLimit: Math.min(100_000_000, Math.max(1_000, Number(effective.monthlyTokenLimit) || 500_000)),
        retentionDays: Math.min(3650, Math.max(1, Number(effective.retentionDays) || 90)),
        enabledCapabilities: effective.enabledCapabilities,
      };
      if (effective.clearApiKey) {
        payload.clearApiKey = true;
      } else if (effective.newApiKey.trim()) {
        payload.apiKey = effective.newApiKey.trim();
      }
      return api.put("/api/ai/gateway/config", payload);
    },
    onSuccess: (res: any) => {
      toast.success(res?.message || "AI Gateway configuration encrypted and saved.");
      setDraft({});
      setShowNewApiKey(false);
      qc.invalidateQueries({ queryKey: ["ai-gateway-config"] });
      qc.invalidateQueries({ queryKey: ["ai-gateway-usage"] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to save AI Gateway configuration.");
    },
  });

  const testMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        provider: effective.provider,
        model: effective.defaultTextModel,
      };
      if (effective.newApiKey.trim()) {
        payload.apiKey = effective.newApiKey.trim();
      }
      const res = await api.post("/api/ai/gateway/test", payload);
      return (res?.data || res) as GatewayTestResult;
    },
    onSuccess: (result) => {
      setLastDiagnostic(result);
      if (result.success) {
        toast.success(result.message || "Gateway connection diagnostics passed.");
      } else {
        toast.error(result.message || "Gateway connection diagnostics failed.");
      }
      qc.invalidateQueries({ queryKey: ["ai-gateway-config"] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Connection test failed.");
    },
  });

  const usage = usageQuery.data;
  const utilizationPercent = usage?.utilizationPercent ?? 0;

  const handleProviderChange = (nextProvider: AiGatewayProvider) => {
    const nextMeta = providers.find((p) => p.id === nextProvider) || providers[0];
    setDraft((prev) => ({
      ...prev,
      provider: nextProvider,
      defaultTextModel: nextMeta.defaultTextModel,
      defaultImageModel: nextMeta.defaultImageModel,
    }));
  };

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Unified AI Gateway Configuration"
        description="Centralize encrypted tenant LLM credentials, PII redaction middleware, monthly token budgets, and unified AI suite modules."
        icon={Sparkles}
        badge={
          serverConfig.isActive ? (
            <Badge variant="success" className="gap-1">
              <CheckCircle2 className="size-3" aria-hidden="true" />
              <span>Gateway Active</span>
            </Badge>
          ) : (
            <Badge variant="warning" className="gap-1">
              <AlertTriangle className="size-3" aria-hidden="true" />
              <span>Inactive</span>
            </Badge>
          )
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void configQuery.refetch();
                void usageQuery.refetch();
              }}
              disabled={configQuery.isFetching || usageQuery.isFetching}
            >
              <RefreshCw
                className={`size-3.5 ${configQuery.isFetching || usageQuery.isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </Button>
            <Button
              type="button"
              variant="soft"
              size="sm"
              onClick={() => testMutation.mutate()}
              disabled={testMutation.isPending}
            >
              {testMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Activity className="size-3.5" aria-hidden="true" />
              )}
              <span>Test Connection</span>
            </Button>
          </div>
        }
      />

      {/* KPI Summary Strip */}
      <StatsOverviewGrid columns={4}>
        <StatCard
          title="Active Provider"
          value={effective.providerMeta.name}
          description={effective.defaultTextModel}
          icon={Cpu}
          variant="primary"
          isLoading={configQuery.isLoading}
        />
        <StatCard
          title="Monthly Token Usage"
          value={`${utilizationPercent}%`}
          description={`${formatNumber(usage?.totalTokensUsed)} / ${formatNumber(usage?.monthlyTokenLimit ?? effective.monthlyTokenLimit)} tokens`}
          icon={Gauge}
          variant={
            usage?.budgetExceeded
              ? "rose"
              : utilizationPercent >= 80
                ? "warning"
                : "info"
          }
          isLoading={usageQuery.isLoading}
        />
        <StatCard
          title="PII Redaction"
          value={effective.piiRedactionEnabled ? "Protected" : "Disabled"}
          description="Emails, phones, IDs & bank digits"
          icon={ShieldCheck}
          variant={effective.piiRedactionEnabled ? "success" : "warning"}
          isLoading={configQuery.isLoading}
        />
        <StatCard
          title="Enabled AI Suite"
          value={`${enabledCapabilitiesCount} / 4`}
          description={`${formatNumber(usage?.totalRequests)} requests this month`}
          icon={Sparkles}
          variant="purple"
          isLoading={configQuery.isLoading}
        />
      </StatsOverviewGrid>

      {!configQuery.isLoading && !serverConfig.hasApiKey && (
        <Alert
          variant="ghost-warning"
          icon={<KeyRound className="size-4" aria-hidden="true" />}
        >
          <AlertTitle>No Workspace API Key Vaulted Yet</AlertTitle>
          <AlertDescription>
            Enter your OpenAI, Anthropic Claude, or Google Gemini API key below. Secrets are encrypted at rest with AES-256-GCM using tenant-bound AAD and are never exposed in plaintext on read endpoints.
          </AlertDescription>
        </Alert>
      )}

      {usage?.budgetExceeded && (
        <Alert
          variant="ghost-danger"
          icon={<AlertTriangle className="size-4" aria-hidden="true" />}
        >
          <AlertTitle>Monthly Token Budget Reached (HTTP 429 Enforced)</AlertTitle>
          <AlertDescription>
            This workspace has reached 100% of its monthly token ceiling ({formatNumber(usage.monthlyTokenLimit)} tokens) for {usage.monthKey}. Raise the Monthly Token Limit below to resume AI Advisor, Assistant, Document, and Image generation.
          </AlertDescription>
        </Alert>
      )}

      {lastDiagnostic && (
        <Alert
          variant={lastDiagnostic.success ? "ghost-success" : "ghost-danger"}
          icon={
            lastDiagnostic.success ? (
              <CheckCircle2 className="size-4" aria-hidden="true" />
            ) : (
              <XCircle className="size-4" aria-hidden="true" />
            )
          }
          onDismiss={() => setLastDiagnostic(null)}
        >
          <AlertTitle>
            {lastDiagnostic.success ? "Connection Diagnostics Passed" : "Connection Diagnostics Failed"}
          </AlertTitle>
          <AlertDescription>
            {lastDiagnostic.message}
            {lastDiagnostic.modelList.length > 0 && (
              <span className="block mt-1 font-mono text-[11px]">
                Available text models: {lastDiagnostic.modelList.join(", ")}
              </span>
            )}
          </AlertDescription>
        </Alert>
      )}

      <form
        aria-labelledby="ai-gateway-form-heading"
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="space-y-6"
      >
        <h2 id="ai-gateway-form-heading" className="sr-only">
          Tenant AI Gateway Settings
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: Provider, Models & Vault-Encrypted API Key */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-4 border-b border-border/60">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <KeyRound className="size-4 text-primary" aria-hidden="true" />
                    <span>Provider &amp; Vault Credentials</span>
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    Shared provider configuration across all 4 Master HRMS AI capabilities.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor="gateway-active-switch" className="text-xs font-medium cursor-pointer">
                    Active
                  </Label>
                  <Switch
                    id="gateway-active-switch"
                    checked={effective.isActive}
                    onCheckedChange={(checked) => setDraft((p) => ({ ...p, isActive: checked }))}
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="gateway-provider-select" className="text-xs font-semibold">
                  LLM Provider
                </Label>
                <Select
                  value={effective.provider}
                  onValueChange={(val) => handleProviderChange(val as AiGatewayProvider)}
                >
                  <SelectTrigger id="gateway-provider-select">
                    <SelectValue placeholder="Select AI Provider" />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {effective.providerMeta.description}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="gateway-text-model" className="text-xs font-semibold">
                    Default Text Model
                  </Label>
                  <Select
                    value={effective.defaultTextModel}
                    onValueChange={(val) => setDraft((p) => ({ ...p, defaultTextModel: val }))}
                  >
                    <SelectTrigger id="gateway-text-model">
                      <SelectValue placeholder="Select Text Model" />
                    </SelectTrigger>
                    <SelectContent>
                      {effective.providerMeta.textModels.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="gateway-image-model" className="text-xs font-semibold">
                    Default Image Model
                  </Label>
                  <Select
                    value={effective.defaultImageModel}
                    onValueChange={(val) => setDraft((p) => ({ ...p, defaultImageModel: val }))}
                    disabled={!effective.providerMeta.supportsImages}
                  >
                    <SelectTrigger id="gateway-image-model">
                      <SelectValue placeholder="Select Image Model" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dall-e-3">DALL-E 3 (OpenAI)</SelectItem>
                      <SelectItem value="gpt-image-1">GPT-Image-1 (OpenAI)</SelectItem>
                      <SelectItem value="imagen-3">Imagen 3 (Google Gemini)</SelectItem>
                    </SelectContent>
                  </Select>
                  {!effective.providerMeta.supportsImages && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      Switch provider to OpenAI or Google Gemini to enable AI Image generation.
                    </p>
                  )}
                </div>
              </div>

              {/* Vaulted API Key Management */}
              <div className="space-y-2 pt-2 border-t border-border/60">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="gateway-api-key" className="text-xs font-semibold">
                    Provider API Key (Vault-Encrypted)
                  </Label>
                  {serverConfig.hasApiKey && !effective.clearApiKey ? (
                    <Badge variant="success" className="gap-1 text-[10px]">
                      <Lock className="size-3" aria-hidden="true" />
                      <span>Stored: {serverConfig.apiKeyMasked}</span>
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px]">
                      {effective.clearApiKey ? "Will Clear on Save" : "Not Set"}
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Input
                      id="gateway-api-key"
                      name="apiKey"
                      type={showNewApiKey ? "text" : "password"}
                      value={effective.newApiKey}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          newApiKey: e.target.value,
                          clearApiKey: false,
                        }))
                      }
                      placeholder={
                        serverConfig.hasApiKey
                          ? "Enter new API key to rotate stored secret..."
                          : "sk-... / AIza... / sk-ant-..."
                      }
                      autoComplete="new-password"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      aria-describedby="gateway-api-key-help"
                      className="pr-10 font-mono text-xs"
                    />
                    <button
                      type="button"
                      aria-pressed={showNewApiKey}
                      aria-label={showNewApiKey ? "Hide API key input" : "Show API key input"}
                      onClick={() => setShowNewApiKey((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer p-1"
                    >
                      {showNewApiKey ? (
                        <EyeOff className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="size-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {serverConfig.hasApiKey && !effective.clearApiKey && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          newApiKey: "",
                          clearApiKey: true,
                        }))
                      }
                    >
                      <Trash2 className="size-3.5 text-rose-600" aria-hidden="true" />
                      <span>Clear</span>
                    </Button>
                  )}
                </div>

                <p id="gateway-api-key-help" className="text-[11px] text-muted-foreground">
                  Leave blank to keep the existing encrypted secret. Saved secrets are encrypted via AES-256-GCM and masked on all API responses.
                </p>

                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                  <span>Last connection test:</span>
                  <span className="inline-flex items-center gap-1.5">
                    {serverConfig.lastTestStatus === "success" ? (
                      <Badge variant="success" className="text-[10px]">Verified</Badge>
                    ) : serverConfig.lastTestStatus === "failed" ? (
                      <Badge variant="destructive" className="text-[10px]">Failed</Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px]">Untested</Badge>
                    )}
                    <span>{formatTimestamp(serverConfig.lastTestAt)}</span>
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Monthly Token Budget & Per-Capability Telemetry */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-4 border-b border-border/60">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Gauge className="size-4 text-primary" aria-hidden="true" />
                <span>Monthly Token Budget &amp; Usage</span>
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Hard fail-closed monthly quota (HTTP 429 when reached) across all AI modules for {usage?.monthKey || "current cycle"}.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-5 space-y-5">
              {/* Budget Progress Meter */}
              <div className="space-y-2 p-3.5 rounded-lg bg-muted/40 border border-border/70">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">
                    Cycle Utilization ({usage?.monthKey || "--"})
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatNumber(usage?.totalTokensUsed)} / {formatNumber(usage?.monthlyTokenLimit ?? effective.monthlyTokenLimit)} ({utilizationPercent}%)
                  </span>
                </div>
                <Progress
                  value={Math.min(100, utilizationPercent)}
                  className={
                    usage?.budgetExceeded
                      ? "bg-rose-500/20 [&>div]:bg-rose-600"
                      : utilizationPercent >= 80
                        ? "bg-amber-500/20 [&>div]:bg-amber-500"
                        : ""
                  }
                />
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Remaining allowance: {formatNumber(usage?.remainingTokens)} tokens</span>
                  <span>{formatNumber(usage?.totalRequests)} total calls</span>
                </div>
              </div>

              {/* Monthly Token Limit Control */}
              <div className="space-y-2">
                <Label htmlFor="gateway-token-limit" className="text-xs font-semibold">
                  Monthly Token Limit
                </Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="gateway-token-limit"
                    name="monthlyTokenLimit"
                    type="number"
                    min={1000}
                    max={100000000}
                    step={10000}
                    value={effective.monthlyTokenLimit}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        monthlyTokenLimit: Number.parseInt(e.target.value, 10) || 1000,
                      }))
                    }
                    className="w-44 font-mono text-xs"
                  />
                  {[100_000, 500_000, 1_000_000, 5_000_000].map((preset) => (
                    <Button
                      key={preset}
                      type="button"
                      variant={effective.monthlyTokenLimit === preset ? "soft" : "outline"}
                      size="xs"
                      onClick={() => setDraft((p) => ({ ...p, monthlyTokenLimit: preset }))}
                    >
                      {preset >= 1_000_000 ? `${preset / 1_000_000}M` : `${preset / 1_000}K`}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Per-Capability Breakdown Table */}
              <div className="space-y-1.5">
                <div id="ai-usage-heading" className="text-xs font-semibold text-foreground">
                  Usage Breakdown by Capability
                </div>
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="ai-usage-heading"
                  className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border/80">
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold">
                          Capability
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold text-right">
                          Calls
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold text-right">
                          Tokens In
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold text-right">
                          Tokens Out
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold text-right">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60 text-xs">
                      {CAPABILITY_META.map((cap) => {
                        const stats = usage?.byCapability?.[cap.key] || {
                          requests: 0,
                          tokensIn: 0,
                          tokensOut: 0,
                          totalTokens: 0,
                        };
                        return (
                          <tr key={cap.key} className="hover:bg-muted/40 transition-colors">
                            <th scope="row" className="p-2.5 font-medium text-foreground">
                              {cap.title}
                            </th>
                            <td className="p-2.5 text-right tabular-nums text-muted-foreground">
                              {formatNumber(stats.requests)}
                            </td>
                            <td className="p-2.5 text-right tabular-nums text-muted-foreground">
                              {formatNumber(stats.tokensIn)}
                            </td>
                            <td className="p-2.5 text-right tabular-nums text-muted-foreground">
                              {formatNumber(stats.tokensOut)}
                            </td>
                            <td className="p-2.5 text-right tabular-nums font-semibold text-foreground">
                              {formatNumber(stats.totalTokens)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 3: PII Redaction & Data Retention Guardrails */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-4 border-b border-border/60">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                <span>PII Guardrails &amp; Retention Policy</span>
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Prevent employee PII from reaching external LLM APIs and enforce log retention boundaries.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-5 space-y-5">
              <div className="p-4 rounded-lg border border-border/80 bg-muted/30 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <Label htmlFor="gateway-pii-switch" className="text-xs font-semibold cursor-pointer">
                      Deterministic PII Redaction Middleware
                    </Label>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Automatically scrubs email addresses, phone numbers, PAN / Aadhaar / SSN identifiers, and bank or payment card digit sequences prior to external LLM requests.
                    </p>
                  </div>
                  <Switch
                    id="gateway-pii-switch"
                    checked={effective.piiRedactionEnabled}
                    onCheckedChange={(checked) =>
                      setDraft((p) => ({ ...p, piiRedactionEnabled: checked }))
                    }
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="soft" className="font-mono text-[10px]">[REDACTED_EMAIL]</Badge>
                  <Badge variant="soft" className="font-mono text-[10px]">[REDACTED_PHONE]</Badge>
                  <Badge variant="soft" className="font-mono text-[10px]">[REDACTED_ID]</Badge>
                  <Badge variant="soft" className="font-mono text-[10px]">[REDACTED_ACCOUNT]</Badge>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="gateway-retention-days" className="text-xs font-semibold">
                  AI Inference &amp; History Retention (1–3650 Days)
                </Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="gateway-retention-days"
                    name="retentionDays"
                    type="number"
                    min={1}
                    max={3650}
                    value={effective.retentionDays}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        retentionDays: Number.parseInt(e.target.value, 10) || 90,
                      }))
                    }
                    aria-describedby="gateway-retention-help"
                    className="w-32 font-mono text-xs"
                  />
                  {[30, 90, 365, 1825].map((days) => (
                    <Button
                      key={days}
                      type="button"
                      variant={effective.retentionDays === days ? "soft" : "outline"}
                      size="xs"
                      onClick={() => setDraft((p) => ({ ...p, retentionDays: days }))}
                    >
                      {days}d
                    </Button>
                  ))}
                </div>
                <p id="gateway-retention-help" className="text-[11px] text-muted-foreground">
                  Applies to AI Business Advisor daily digests, generation logs, and audit history.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/60 text-[11px]">
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Lock className="size-3.5" aria-hidden="true" />
                    <span>AES-256-GCM Credential Vault</span>
                  </div>
                  <p className="mt-0.5 opacity-90">
                    Tenant AAD prevents cross-workspace ciphertext replay.
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-700 dark:text-sky-400">
                  <div className="font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    <span>Zero Plaintext Secret Reads</span>
                  </div>
                  <p className="mt-0.5 opacity-90">
                    All config GET/PUT responses strictly return masked keys.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 4: Unified AI Suite Capabilities */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-4 border-b border-border/60">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Sparkles className="size-4 text-primary" aria-hidden="true" />
                <span>Unified AI Suite Capabilities</span>
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Enable or disable individual AI capabilities backed by this shared Tenant AI Gateway.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-5">
              <fieldset className="space-y-3">
                <legend className="sr-only">Enabled AI Suite Capabilities</legend>
                {CAPABILITY_META.map((cap) => {
                  const IconComp = cap.icon;
                  const checked = effective.enabledCapabilities[cap.key];
                  const capCalls = usage?.byCapability?.[cap.key]?.requests ?? 0;

                  return (
                    <div
                      key={cap.key}
                      className="flex items-start justify-between gap-4 p-3.5 rounded-lg border border-border/80 bg-card hover:bg-muted/30 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="size-9 rounded-lg bg-primary/10 text-primary grid place-items-center shrink-0">
                          <IconComp className="size-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Label
                              htmlFor={`cap-switch-${cap.key}`}
                              className="text-xs font-semibold text-foreground cursor-pointer"
                            >
                              {cap.title}
                            </Label>
                            <Badge variant={checked ? "success" : "secondary"} className="text-[10px]">
                              {checked ? "Enabled" : "Disabled"}
                            </Badge>
                            {capCalls > 0 && (
                              <Badge variant="outline" className="text-[10px] tabular-nums">
                                {formatNumber(capCalls)} calls
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                            {cap.description}
                          </p>
                        </div>
                      </div>

                      <Switch
                        id={`cap-switch-${cap.key}`}
                        checked={checked}
                        onCheckedChange={(val) =>
                          setDraft((p) => ({
                            ...p,
                            enabledCapabilities: {
                              ...(p.enabledCapabilities || {}),
                              [cap.key]: val,
                            },
                          }))
                        }
                      />
                    </div>
                  );
                })}
              </fieldset>
            </CardContent>
          </Card>
        </div>

        {/* Form Submission Footer */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs text-muted-foreground">
              {hasUnsavedChanges ? (
                <span className="font-medium text-amber-600 dark:text-amber-400">
                  You have unsaved AI Gateway changes. Save to encrypt and apply across all AI modules.
                </span>
              ) : (
                <span>
                  Last saved: {formatTimestamp(serverConfig.updatedAt)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasUnsavedChanges || saveMutation.isPending}
                onClick={() => {
                  setDraft({});
                  setShowNewApiKey(false);
                }}
              >
                Discard Changes
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={saveMutation.isPending || configQuery.isLoading}
              >
                {saveMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="size-3.5" aria-hidden="true" />
                )}
                <span>{saveMutation.isPending ? "Saving..." : "Save Gateway Configuration"}</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
