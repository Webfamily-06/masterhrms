'use client';

import { Link } from "@/src/lib/router-compat";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface EngineConfig {
  nlp: boolean;
  cv: boolean;
  contentGen: boolean;
  predictive: boolean;
  recommendations: boolean;
  autoRetrain: boolean;
  modelType: string;
  temperature: number;
  maxTokens: number;
  fallbackModel: string;
  retrainFreq: string;
  retentionDays: string;
}

interface AiSettingsResponse {
  geminiModel?: string;
  claudeModel?: string;
  engineConfig?: Partial<EngineConfig>;
  data?: AiSettingsResponse;
}

const DEFAULT_CONFIG: EngineConfig = {
  nlp: true,
  cv: true,
  contentGen: false,
  predictive: true,
  recommendations: true,
  autoRetrain: false,
  modelType: "gemini-1.5-pro",
  temperature: 0.7,
  maxTokens: 4096,
  fallbackModel: "claude-3-5-sonnet-20240620",
  retrainFreq: "Weekly",
  retentionDays: "90",
};

export default function AIConfigurationPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<"general" | "models" | "training" | "permissions">("general");
  const [draft, setDraft] = useState<Partial<EngineConfig>>({});

  const { data: settingsResp, isLoading } = useQuery<AiSettingsResponse>({
    queryKey: ["ai-engine-configuration"],
    queryFn: async () => {
      const res = await api.get<AiSettingsResponse>("/api/ai/settings");
      return res?.data || res || {};
    },
  });

  const serverCfg = settingsResp?.engineConfig || {};
  const config: EngineConfig = {
    nlp: draft.nlp ?? serverCfg.nlp ?? DEFAULT_CONFIG.nlp,
    cv: draft.cv ?? serverCfg.cv ?? DEFAULT_CONFIG.cv,
    contentGen: draft.contentGen ?? serverCfg.contentGen ?? DEFAULT_CONFIG.contentGen,
    predictive: draft.predictive ?? serverCfg.predictive ?? DEFAULT_CONFIG.predictive,
    recommendations: draft.recommendations ?? serverCfg.recommendations ?? DEFAULT_CONFIG.recommendations,
    autoRetrain: draft.autoRetrain ?? serverCfg.autoRetrain ?? DEFAULT_CONFIG.autoRetrain,
    modelType: draft.modelType ?? serverCfg.modelType ?? settingsResp?.geminiModel ?? DEFAULT_CONFIG.modelType,
    temperature: draft.temperature ?? serverCfg.temperature ?? DEFAULT_CONFIG.temperature,
    maxTokens: draft.maxTokens ?? serverCfg.maxTokens ?? DEFAULT_CONFIG.maxTokens,
    fallbackModel: draft.fallbackModel ?? serverCfg.fallbackModel ?? settingsResp?.claudeModel ?? DEFAULT_CONFIG.fallbackModel,
    retrainFreq: draft.retrainFreq ?? serverCfg.retrainFreq ?? DEFAULT_CONFIG.retrainFreq,
    retentionDays: draft.retentionDays ?? serverCfg.retentionDays ?? DEFAULT_CONFIG.retentionDays,
  };

  const diagnosticsMutation = useMutation({
    mutationFn: async () =>
      api.post<{ message?: string }>("/api/addons/ai-assistant/settings/test", { model: config.modelType }),
    onSuccess: (res) => {
      toast.success(res?.message || `AI Diagnostics Complete: ${config.modelType} operational.`);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "AI connection test failed.");
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const merged = {
        ...(settingsResp || {}),
        geminiModel: config.modelType,
        claudeModel: config.fallbackModel,
        engineConfig: config,
      };
      return api.post("/api/ai/settings", merged);
    },
    onSuccess: () => {
      toast.success("AI configuration saved to database.");
      setDraft({});
      qc.invalidateQueries({ queryKey: ["ai-engine-configuration"] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to save AI configuration.");
    },
  });

  const isScanning = diagnosticsMutation.isPending;
  const isSaving = saveMutation.isPending || isLoading;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1 border-b border-border-color">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-0.5">AI Engine Configuration</h1>
          <div className="flex items-center gap-1.5 text-xs text-default">
            <Link to="/hr/dashboard" className="hover:text-primary">Dashboard</Link>
            <i className="ph ph-caret-right text-[10px]"></i>
            <span className="text-gray-900 dark:text-gray-100 font-medium">Enterprise Intelligence Suite</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => diagnosticsMutation.mutate()}
            disabled={isScanning}
            className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border-color bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 hover:bg-light dark:hover:bg-slate-700 cursor-pointer flex items-center gap-1.5 shadow-xs"
          >
            <i className={`ph-bold ${isScanning ? "ph-spinner animate-spin" : "ph-activity"} text-sm text-primary`}></i>
            <span>{isScanning ? "Running Diagnostics..." : "Test Connection"}</span>
          </button>
        </div>
      </div>

      <div className="inline-flex items-center gap-1 border border-border-color rounded-md p-1 bg-white dark:bg-slate-900 flex-wrap text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab("general")}
          className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === "general"
              ? "bg-dark text-white"
              : "text-gray-900 dark:text-gray-100 hover:bg-light dark:hover:bg-slate-800"
          }`}
        >
          <i className="ph-duotone ph-sliders"></i> Features &amp; Modules
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("models")}
          className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === "models"
              ? "bg-dark text-white"
              : "text-gray-900 dark:text-gray-100 hover:bg-light dark:hover:bg-slate-800"
          }`}
        >
          <i className="ph-duotone ph-cpu"></i> LLM &amp; Vision Models
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("training")}
          className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === "training"
              ? "bg-dark text-white"
              : "text-gray-900 dark:text-gray-100 hover:bg-light dark:hover:bg-slate-800"
          }`}
        >
          <i className="ph-duotone ph-database"></i> Data &amp; Fine-Tuning
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("permissions")}
          className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === "permissions"
              ? "bg-dark text-white"
              : "text-gray-900 dark:text-gray-100 hover:bg-light dark:hover:bg-slate-800"
          }`}
        >
          <i className="ph-duotone ph-shield-check"></i> Security &amp; Guardrails
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-border-color rounded-md p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-6"
        >
          {activeTab === "general" && (
            <div className="space-y-4">
              <div className="border-b border-border-color pb-3">
                <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">Enterprise AI Capabilities</h2>
                <p className="text-xs text-default mt-0.5">Toggle automated intelligence models across HRM, CRM, and ERP modules.</p>
              </div>

              <div className="divide-y divide-border-color/60">
                <div className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xs font-bold text-gray-900 dark:text-gray-100">Natural Language Document Parsing</h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Extract invoices, resumes, and receipts directly into database records.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.nlp}
                    onChange={(e) => setDraft((p) => ({ ...p, nlp: e.target.checked }))}
                    className="size-4 rounded border-border-color text-primary focus:ring-0 cursor-pointer"
                  />
                </div>

                <div className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xs font-bold text-gray-900 dark:text-gray-100">Computer Vision Biometric Verification</h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Facial validation for mobile check-ins and spoof prevention.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.cv}
                    onChange={(e) => setDraft((p) => ({ ...p, cv: e.target.checked }))}
                    className="size-4 rounded border-border-color text-primary focus:ring-0 cursor-pointer"
                  />
                </div>

                <div className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xs font-bold text-gray-900 dark:text-gray-100">Generative Job Descriptions &amp; Offer Letters</h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Draft automated role requisitions tailored to department skill gaps.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.contentGen}
                    onChange={(e) => setDraft((p) => ({ ...p, contentGen: e.target.checked }))}
                    className="size-4 rounded border-border-color text-primary focus:ring-0 cursor-pointer"
                  />
                </div>

                <div className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xs font-bold text-gray-900 dark:text-gray-100">Predictive Payroll &amp; Attrition Forecasting</h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Statistical regression on flight risks and next quarter bonus allocations.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.predictive}
                    onChange={(e) => setDraft((p) => ({ ...p, predictive: e.target.checked }))}
                    className="size-4 rounded border-border-color text-primary focus:ring-0 cursor-pointer"
                  />
                </div>

                <div className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xs font-bold text-gray-900 dark:text-gray-100">Automated Training &amp; Upskilling Recommendations</h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Suggest employee courses based on evaluation feedback.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.recommendations}
                    onChange={(e) => setDraft((p) => ({ ...p, recommendations: e.target.checked }))}
                    className="size-4 rounded border-border-color text-primary focus:ring-0 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "models" && (
            <div className="space-y-4">
              <div className="border-b border-border-color pb-3">
                <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">Model Orchestration</h2>
                <p className="text-xs text-default mt-0.5">Configure inference parameters, primary providers, and token limits.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="font-semibold text-gray-900 dark:text-gray-100 mb-1 block">Primary LLM Provider</label>
                  <select
                    value={config.modelType}
                    onChange={(e) => setDraft((p) => ({ ...p, modelType: e.target.value }))}
                    className="w-full px-3 py-2 border border-border-color rounded-md bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="gemini-1.5-pro">Google Gemini 1.5 Pro</option>
                    <option value="claude-3-5-sonnet-20240620">Anthropic Claude 3.5 Sonnet</option>
                    <option value="gpt-4o">OpenAI GPT-4o</option>
                    <option value="llama3-70b-8192">Groq Llama 3 70B</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-gray-900 dark:text-gray-100 mb-1 block">Failover Provider</label>
                  <select
                    value={config.fallbackModel}
                    onChange={(e) => setDraft((p) => ({ ...p, fallbackModel: e.target.value }))}
                    className="w-full px-3 py-2 border border-border-color rounded-md bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="claude-3-5-sonnet-20240620">Anthropic Claude 3.5 Sonnet</option>
                    <option value="gemini-1.5-pro">Google Gemini 1.5 Pro</option>
                    <option value="gpt-4o">OpenAI GPT-4o</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-gray-900 dark:text-gray-100 mb-1 block">
                    Sampling Temperature ({config.temperature})
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={config.temperature}
                    onChange={(e) => setDraft((p) => ({ ...p, temperature: parseFloat(e.target.value) }))}
                    className="w-full"
                  />
                  <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                    <span>Deterministic (0.0)</span>
                    <span>Creative (1.0)</span>
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-gray-900 dark:text-gray-100 mb-1 block">Max Context Window Tokens</label>
                  <input
                    type="number"
                    value={config.maxTokens}
                    onChange={(e) => setDraft((p) => ({ ...p, maxTokens: parseInt(e.target.value, 10) || 2048 }))}
                    className="w-full px-3 py-2 border border-border-color rounded-md bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "training" && (
            <div className="space-y-4">
              <div className="border-b border-border-color pb-3">
                <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">Data Fine-Tuning &amp; Embeddings</h2>
                <p className="text-xs text-default mt-0.5">Control indexing intervals for employee manuals and workspace policies.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="font-semibold text-gray-900 dark:text-gray-100 mb-1 block">Vector Re-indexing Schedule</label>
                  <select
                    value={config.retrainFreq}
                    onChange={(e) => setDraft((p) => ({ ...p, retrainFreq: e.target.value }))}
                    className="w-full px-3 py-2 border border-border-color rounded-md bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="Daily">Daily at 02:00 AM UTC</option>
                    <option value="Weekly">Weekly on Sunday</option>
                    <option value="Monthly">Monthly</option>
                    <option value="Manual">Manual Trigger Only</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-gray-900 dark:text-gray-100 mb-1 block">Chat &amp; Inference Retention (Days)</label>
                  <select
                    value={config.retentionDays}
                    onChange={(e) => setDraft((p) => ({ ...p, retentionDays: e.target.value }))}
                    className="w-full px-3 py-2 border border-border-color rounded-md bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="30">30 Days</option>
                    <option value="60">60 Days</option>
                    <option value="90">90 Days</option>
                    <option value="365">365 Days (Full Audit Log)</option>
                  </select>
                </div>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded border border-border-color/60 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-gray-900 dark:text-gray-100">Automated Vector Embeddings Sync</h4>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Sync changes made to HR policy documents immediately into knowledge graph.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.autoRetrain}
                    onChange={(e) => setDraft((p) => ({ ...p, autoRetrain: e.target.checked }))}
                    className="size-4 rounded border-border-color text-primary focus:ring-0 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "permissions" && (
            <div className="space-y-4">
              <div className="border-b border-border-color pb-3">
                <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">Security &amp; PII Guardrails</h2>
                <p className="text-xs text-default mt-0.5">Enforce strict data anonymization before external model transmission.</p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3 rounded border border-border-color bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-gray-900 dark:text-gray-100">PII Data Masking</h4>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Automatically mask SSNs, salaries, and phone numbers in model prompts.</p>
                  </div>
                  <span className="text-[11px] font-semibold text-success bg-success-transparent px-2 py-0.5 rounded">Enforced</span>
                </div>

                <div className="p-3 rounded border border-border-color bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-gray-900 dark:text-gray-100">Tenant Data Isolation</h4>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Ensure vector indexes strictly partition by tenant_id during semantic lookups.</p>
                  </div>
                  <span className="text-[11px] font-semibold text-success bg-success-transparent px-2 py-0.5 rounded">Constitutional</span>
                </div>

                <div className="p-3 rounded border border-border-color bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-gray-900 dark:text-gray-100">Audit Trail Logging</h4>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Log every user prompt, model response hash, and token usage into system audits.</p>
                  </div>
                  <span className="text-[11px] font-semibold text-success bg-success-transparent px-2 py-0.5 rounded">Active</span>
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4 border-t border-border-color">
            <button
              type="button"
              onClick={() => {
                setDraft(DEFAULT_CONFIG);
                toast.info("Default values staged. Click Save Configuration to persist.");
              }}
              className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border-color bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 hover:bg-light cursor-pointer"
            >
              Reset Defaults
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-1.5 text-xs font-semibold rounded-md bg-primary hover:bg-primary-hover text-white cursor-pointer shadow-xs"
            >
              {isSaving ? "Saving..." : "Save Configuration"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
