'use client';
import {  createFileRoute, Link  } from "@/src/lib/router-compat";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";



import { PageHeader } from "@/components/ui/page-header";
export default function AISettingsPage() {
  const qc = useQueryClient();
  const { data: profile } = useCurrentProfile();
  const tenantId = profile?.tenant_id || "default";

  const [activeProvider, setActiveProvider] = useState<"gemini" | "anthropic" | "openai">("gemini");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [anthropicApiKey, setAnthropicApiKey] = useState("");
  const [openAiApiKey, setOpenAiApiKey] = useState("");
  const [monthlyTokenCap, setMonthlyTokenCap] = useState("50000000");
  const [configuredMasks, setConfiguredMasks] = useState<{
    gateway?: string;
    gemini?: string;
    claude?: string;
    openai?: string;
  }>({});

  const isMaskedPlaceholder = (val: string) => {
    const s = val.trim();
    return s.includes("•") || /^\*{3,}$/.test(s);
  };

  const { isLoading } = useQuery({
    queryKey: ["app-ai-keys", tenantId],
    queryFn: async () => {
      const [gatewayRes, settingsRes] = await Promise.allSettled([
        api.get("/ai/gateway/config"),
        api.get("/ai/settings"),
      ]);

      const gateway =
        gatewayRes.status === "fulfilled"
          ? gatewayRes.value?.data || gatewayRes.value?.config || gatewayRes.value
          : null;
      const settings =
        settingsRes.status === "fulfilled"
          ? settingsRes.value?.data || settingsRes.value
          : null;

      if (gateway?.provider && ["gemini", "anthropic", "openai"].includes(gateway.provider)) {
        setActiveProvider(gateway.provider);
      }
      if (gateway?.monthlyTokenLimit) {
        setMonthlyTokenCap(String(gateway.monthlyTokenLimit));
      } else if (settings?.monthlyTokenCap) {
        setMonthlyTokenCap(String(settings.monthlyTokenCap));
      }

      setConfiguredMasks({
        gateway: gateway?.apiKeyMasked || "",
        gemini: settings?.geminiKey || (gateway?.provider === "gemini" ? gateway?.apiKeyMasked || "" : ""),
        claude: settings?.claudeKey || (gateway?.provider === "anthropic" ? gateway?.apiKeyMasked || "" : ""),
        openai: settings?.openaiKey || (gateway?.provider === "openai" ? gateway?.apiKeyMasked || "" : ""),
      });

      return { gateway, settings };
    },
    enabled: !!tenantId,
  });

  const resolveActiveKeyInput = (): { provider: "gemini" | "anthropic" | "openai"; apiKey?: string } => {
    const candidates: Array<{ provider: "gemini" | "anthropic" | "openai"; value: string }> = [
      { provider: "gemini", value: geminiApiKey.trim() },
      { provider: "anthropic", value: anthropicApiKey.trim() },
      { provider: "openai", value: openAiApiKey.trim() },
    ];
    const selected = candidates.find((c) => c.provider === activeProvider);
    if (selected && selected.value && !isMaskedPlaceholder(selected.value)) {
      return { provider: selected.provider, apiKey: selected.value };
    }
    const firstProvided = candidates.find((c) => c.value && !isMaskedPlaceholder(c.value));
    if (firstProvided) {
      return { provider: firstProvided.provider, apiKey: firstProvided.value };
    }
    return { provider: activeProvider };
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const parsedCap = Number(monthlyTokenCap);
      const safeTokenLimit = Number.isFinite(parsedCap) && parsedCap > 0 ? Math.floor(parsedCap) : 50000000;
      const { provider, apiKey } = resolveActiveKeyInput();

      await api.put("/ai/gateway/config", {
        provider,
        ...(apiKey ? { apiKey } : {}),
        monthlyTokenLimit: safeTokenLimit,
        isActive: true,
      });

      const settingsPayload: Record<string, any> = {
        provider: provider === "anthropic" ? "claude" : provider,
        monthlyTokenCap: safeTokenLimit,
      };
      if (geminiApiKey.trim() && !isMaskedPlaceholder(geminiApiKey)) {
        settingsPayload.geminiKey = geminiApiKey.trim();
      }
      if (anthropicApiKey.trim() && !isMaskedPlaceholder(anthropicApiKey)) {
        settingsPayload.claudeKey = anthropicApiKey.trim();
      }
      if (openAiApiKey.trim() && !isMaskedPlaceholder(openAiApiKey)) {
        settingsPayload.openaiKey = openAiApiKey.trim();
      }

      await api.post("/ai/settings", settingsPayload);
    },
    onSuccess: () => {
      setGeminiApiKey("");
      setAnthropicApiKey("");
      setOpenAiApiKey("");
      qc.invalidateQueries({ queryKey: ["app-ai-keys", tenantId] });
      qc.invalidateQueries({ queryKey: ["tenant-ai-settings-page", tenantId] });
      toast.success("AI API credentials and quota caps saved securely.");
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to save AI credentials");
    },
  });

  const verifyMutation = useMutation({
    mutationFn: async () => {
      const { provider, apiKey } = resolveActiveKeyInput();
      return api.post("/ai/gateway/test", {
        provider,
        ...(apiKey ? { apiKey } : {}),
      });
    },
    onSuccess: (res: any) => {
      const payload = res?.data || res;
      if (payload?.success === false || payload?.ok === false) {
        toast.error(payload?.message || payload?.error || "AI provider key verification failed.");
        return;
      }
      toast.success(payload?.message || "AI provider connection verified successfully.");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to verify AI provider credentials.");
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  const isSaving = saveMutation.isPending;
  const isVerifying = verifyMutation.isPending;

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      {/* ── Page Header / Breadcrumb (Master HRMS Standard) ── */}
      <PageHeader title="AI API Credentials" actions={<><div className="flex items-center gap-2">
          <Link
            to="/ai-configuration"
            className="min-h-11 px-3 py-2 text-xs font-semibold rounded-md border border-border-color bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 hover:bg-light dark:hover:bg-slate-700 cursor-pointer flex items-center gap-1.5 shadow-xs"
          >
            <i className="ph-duotone ph-sliders text-sm"></i>
            <span>Engine Configuration</span>
          </Link>
        </div></>} />

      {/* ── Settings Subnav ── */}
      <div className="inline-flex items-center gap-2 border border-border-color rounded-md p-1 bg-white dark:bg-slate-900 flex-wrap text-xs font-semibold">
        <Link
          to="/tenant/settings"
          className="min-h-11 px-3 py-2 text-gray-900 dark:text-gray-100 hover:bg-light dark:hover:bg-slate-800 rounded-md inline-flex items-center gap-1.5"
        >
          <i className="ph-duotone ph-user"></i> General
        </Link>
        <Link
          to="/tenant/settings"
          className="min-h-11 px-3 py-2 text-gray-900 dark:text-gray-100 hover:bg-light dark:hover:bg-slate-800 rounded-md inline-flex items-center gap-1.5"
        >
          <i className="ph-duotone ph-shield-check"></i> Security
        </Link>
        <div className="min-h-11 px-3 py-2 bg-dark text-white rounded-md inline-flex items-center gap-1.5">
          <i className="ph-duotone ph-cpu"></i> AI Keys
        </div>
      </div>

      {/* ── Credentials Form Card ── */}
      <div className="bg-white dark:bg-slate-900 border border-border-color rounded-md p-5 max-w-3xl">
        <div className="border-b border-border-color pb-3 mb-4">
          <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">AI Provider Secrets</h2>
          <p className="text-xs text-default mt-0.5">
            API keys are encrypted at rest via the Tenant AI Gateway vault (AES-256-GCM). Leave a field blank to keep the existing stored key.
          </p>
        </div>

        <form onSubmit={handleSave} className="space-y-5 text-sm">
          <input type="text" name="username" autoComplete="username" value={tenantId || "ai-keys"} readOnly tabIndex={-1} aria-hidden="true" className="sr-only" />
          <div>
            <label htmlFor="ai-primary-provider" className="font-semibold text-gray-900 dark:text-gray-100 mb-1 block">
              Primary AI Gateway Provider
            </label>
            <select
              id="ai-primary-provider"
              value={activeProvider}
              onChange={(e) => setActiveProvider(e.target.value as "gemini" | "anthropic" | "openai")}
              disabled={isLoading}
              className="w-full min-h-11 px-3 py-2 text-base border border-border-color rounded-md bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="gemini">Google Gemini</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="openai">OpenAI</option>
            </select>
          </div>

          <div>
            <label htmlFor="gemini-api-key" className="font-semibold text-gray-900 dark:text-gray-100 mb-1 block">
              Google Gemini API Key
            </label>
            <input
              id="gemini-api-key"
              type="password"
              value={geminiApiKey}
              placeholder={configuredMasks.gemini ? `Configured (${configuredMasks.gemini})` : "Enter Gemini API key"}
              autoComplete="new-password"
              onChange={(e) => setGeminiApiKey(e.target.value)}
              className="w-full min-h-11 px-3 py-2 text-base border border-border-color rounded-md bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 font-mono focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <span className="text-xs text-muted-foreground mt-1 block">Used for document extraction, vision biometrics, and analytics summaries.</span>
          </div>

          <div>
            <label htmlFor="anthropic-api-key" className="font-semibold text-gray-900 dark:text-gray-100 mb-1 block">
              Anthropic Claude API Key
            </label>
            <input
              id="anthropic-api-key"
              type="password"
              value={anthropicApiKey}
              placeholder={configuredMasks.claude ? `Configured (${configuredMasks.claude})` : "Enter Anthropic API key"}
              autoComplete="new-password"
              onChange={(e) => setAnthropicApiKey(e.target.value)}
              className="w-full min-h-11 px-3 py-2 text-base border border-border-color rounded-md bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 font-mono focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <span className="text-xs text-muted-foreground mt-1 block">Used for policy drafting and complex multi-step reasoning.</span>
          </div>

          <div>
            <label htmlFor="openai-api-key" className="font-semibold text-gray-900 dark:text-gray-100 mb-1 block">
              OpenAI API Key
            </label>
            <input
              id="openai-api-key"
              type="password"
              value={openAiApiKey}
              placeholder={configuredMasks.openai ? `Configured (${configuredMasks.openai})` : "Enter OpenAI API key"}
              autoComplete="new-password"
              onChange={(e) => setOpenAiApiKey(e.target.value)}
              className="w-full min-h-11 px-3 py-2 text-base border border-border-color rounded-md bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 font-mono focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <span className="text-xs text-muted-foreground mt-1 block">Used for secondary fallback and text embeddings.</span>
          </div>

          <div className="pt-2 border-t border-border-color">
            <label htmlFor="monthly-token-cap" className="font-semibold text-gray-900 dark:text-gray-100 mb-1 block">
              Monthly Token Expenditure Hard Cap
            </label>
            <input
              id="monthly-token-cap"
              type="number"
              value={monthlyTokenCap}
              onChange={(e) => setMonthlyTokenCap(e.target.value)}
              className="w-full min-h-11 px-3 py-2 text-base border border-border-color rounded-md bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 font-mono focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <span className="text-xs text-muted-foreground mt-1 block">Prevents billing overages across all tenant AI actions.</span>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border-color">
            <button
              type="button"
              disabled={isVerifying || isSaving}
              onClick={() => verifyMutation.mutate()}
              className="min-h-11 px-4 py-2 rounded-md border border-border-color bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 hover:bg-light cursor-pointer disabled:opacity-60"
            >
              {isVerifying ? "Verifying..." : "Verify Keys"}
            </button>
            <button
              type="submit"
              disabled={isSaving || isVerifying}
              className="min-h-11 px-4 py-2 rounded-md bg-primary hover:bg-primary-hover text-white font-semibold cursor-pointer shadow-xs disabled:opacity-60"
            >
              {isSaving ? "Saving..." : "Save API Credentials"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
