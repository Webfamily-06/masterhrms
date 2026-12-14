"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiAssistantService = exports.AI_FIELDS_REGISTRY = exports.INITIAL_AI_MODELS = exports.PLATFORM_LANGUAGES = void 0;
const prisma_1 = require("../prisma");
const crypto_1 = __importDefault(require("crypto"));
const entitlements_1 = require("../middleware/entitlements");
const crypto_config_1 = require("../lib/crypto-config");
const ai_gateway_service_1 = require("./ai-gateway.service");
exports.PLATFORM_LANGUAGES = [
    { code: "en", name: "English" },
    { code: "es", name: "Spanish (Español)" },
    { code: "fr", name: "French (Français)" },
    { code: "de", name: "German (Deutsch)" },
    { code: "hi", name: "Hindi (हिंदी)" },
    { code: "ar", name: "Arabic (العربية)" },
    { code: "ja", name: "Japanese (日本語)" },
    { code: "zh", name: "Chinese (中文)" },
    { code: "pt", name: "Portuguese (Português)" },
    { code: "it", name: "Italian (Italiano)" },
    { code: "nl", name: "Dutch (Nederlands)" },
    { code: "ru", name: "Russian (Русский)" },
    { code: "tr", name: "Turkish (Türkçe)" },
    { code: "ko", name: "Korean (한국어)" },
    { code: "vi", name: "Vietnamese (Tiếng Việt)" },
    { code: "id", name: "Indonesian (Bahasa Indonesia)" },
];
exports.INITIAL_AI_MODELS = [
    { id: "mod-gpt-4o", provider: "openai", modelId: "gpt-4o", label: "GPT-4o (Omni High-Precision)", isActive: true, contextWindow: 128000 },
    { id: "mod-gpt-4o-mini", provider: "openai", modelId: "gpt-4o-mini", label: "GPT-4o Mini (Fast & Lightweight)", isActive: true, contextWindow: 128000 },
    { id: "mod-claude-35-sonnet", provider: "anthropic", modelId: "claude-3-5-sonnet-20241022", label: "Claude 3.5 Sonnet (Advanced Reasoning)", isActive: true, contextWindow: 200000 },
    { id: "mod-claude-35-haiku", provider: "anthropic", modelId: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku (Ultra-Fast)", isActive: true, contextWindow: 200000 },
    { id: "mod-gemini-15-pro", provider: "gemini", modelId: "gemini-1.5-pro", label: "Gemini 1.5 Pro (Multimodal Core)", isActive: true, contextWindow: 1000000 },
    { id: "mod-gemini-15-flash", provider: "gemini", modelId: "gemini-1.5-flash", label: "Gemini 1.5 Flash (Ultra-Fast Low-Latency)", isActive: true, contextWindow: 1000000 },
    { id: "mod-gemini-20-flash", provider: "gemini", modelId: "gemini-2.0-flash-exp", label: "Gemini 2.0 Flash (Next-Gen)", isActive: true, contextWindow: 1000000 },
];
exports.AI_FIELDS_REGISTRY = [
    {
        moduleSlug: "announcements",
        formId: "announcement-form",
        fieldKey: "title",
        labelKey: "announcements.fields.title",
        defaultLabel: "Announcement Title",
        contextPromptBuilder: (ctx, form) => `Generate an engaging, professional company announcement headline based on the topic: "${ctx}". ${form?.category ? `Category: ${form.category}` : ""}`,
    },
    {
        moduleSlug: "announcements",
        formId: "announcement-form",
        fieldKey: "body",
        labelKey: "announcements.fields.body",
        defaultLabel: "Announcement Body",
        contextPromptBuilder: (ctx, form) => `Write a comprehensive, professional internal company announcement. Topic/Key details: "${ctx}". ${form?.title ? `Subject: "${form.title}"` : ""}`,
    },
    {
        moduleSlug: "recruitment",
        formId: "job-posting-form",
        fieldKey: "description",
        labelKey: "recruitment.fields.job_description",
        defaultLabel: "Job Description",
        contextPromptBuilder: (ctx, form) => `Write an attractive job description for the role: "${form?.title || ctx}". Key requirements/context: "${ctx}". Department: "${form?.department || "General"}".`,
    },
    {
        moduleSlug: "recruitment",
        formId: "job-posting-form",
        fieldKey: "requirements",
        labelKey: "recruitment.fields.requirements",
        defaultLabel: "Job Requirements & Qualifications",
        contextPromptBuilder: (ctx, form) => `Draft a bulleted list of essential qualifications, hard skills, and soft skills for: "${form?.title || ctx}". Level/Context: "${ctx}".`,
    },
    {
        moduleSlug: "recruitment",
        formId: "job-posting-form",
        fieldKey: "benefits",
        labelKey: "recruitment.fields.benefits",
        defaultLabel: "Employee Perks & Benefits",
        contextPromptBuilder: (ctx, form) => `Write an appealing list of employee benefits, perks, and growth opportunities for: "${form?.title || ctx}". Specific perks: "${ctx}".`,
    },
    {
        moduleSlug: "recruitment",
        formId: "offer-letter-form",
        fieldKey: "body",
        labelKey: "recruitment.fields.offer_body",
        defaultLabel: "Offer Letter Template Body",
        contextPromptBuilder: (ctx, form) => `Draft a formal, warm employment offer letter for candidate "${form?.candidateName || "Candidate"}" for the position of "${form?.jobTitle || "Role"}". Compensation/Terms: "${ctx}".`,
    },
    {
        moduleSlug: "training",
        formId: "training-program-form",
        fieldKey: "description",
        labelKey: "training.fields.description",
        defaultLabel: "Training Course Overview",
        contextPromptBuilder: (ctx, form) => `Write a structured corporate training syllabus and curriculum overview. Course Name: "${form?.title || ctx}". Target objectives: "${ctx}".`,
    },
    {
        moduleSlug: "performance",
        formId: "review-form",
        fieldKey: "comments",
        labelKey: "performance.fields.comments",
        defaultLabel: "Manager Review Feedback",
        contextPromptBuilder: (ctx, form) => `Draft balanced, constructive, and actionable performance review feedback. Context/Notes: "${ctx}". Employee: "${form?.employeeName || "Employee"}".`,
    },
    {
        moduleSlug: "okr",
        formId: "goal-form",
        fieldKey: "description",
        labelKey: "okr.fields.description",
        defaultLabel: "Strategic Goal / Objective Description",
        contextPromptBuilder: (ctx, form) => `Draft a clear, quantifiable SMART objective and key results description. Goal Name: "${form?.title || ctx}". Context/Expectations: "${ctx}".`,
    },
    {
        moduleSlug: "support",
        formId: "ticket-reply-form",
        fieldKey: "reply",
        labelKey: "support.fields.reply",
        defaultLabel: "Helpdesk Ticket Resolution Reply",
        contextPromptBuilder: (ctx, form) => `Draft an empathetic, professional customer/employee support resolution reply. Customer query: "${form?.subject || ""}". Solution instructions: "${ctx}".`,
    },
    {
        moduleSlug: "planning",
        formId: "charter-form",
        fieldKey: "description",
        labelKey: "planning.fields.charter_description",
        defaultLabel: "Strategic Charter Description",
        contextPromptBuilder: (ctx, form) => `Write an executive strategic initiative charter description for: "${form?.name || ctx}". Scope and strategic pillars: "${ctx}".`,
    },
    {
        moduleSlug: "planning",
        formId: "charter-form",
        fieldKey: "organisational_effects",
        labelKey: "planning.fields.organisational_effects",
        defaultLabel: "Organisational Effects & Change Impact",
        contextPromptBuilder: (ctx, form) => `Analyze the organizational impact, team operational changes, and culture shifts resulting from: "${form?.name || ctx}". Context: "${ctx}".`,
    },
    {
        moduleSlug: "planning",
        formId: "charter-form",
        fieldKey: "goal_description",
        labelKey: "planning.fields.goal_description",
        defaultLabel: "Strategic Objectives & KPIs",
        contextPromptBuilder: (ctx, form) => `Formulate measurable strategic business milestones, ROI targets, and completion criteria for initiative: "${form?.name || ctx}". Goals: "${ctx}".`,
    },
    {
        moduleSlug: "planning",
        formId: "challenge-form",
        fieldKey: "explanation",
        labelKey: "planning.fields.challenge_explanation",
        defaultLabel: "Strategic Challenge Problem Statement",
        contextPromptBuilder: (ctx, form) => `Formulate a crisp strategic problem statement and market challenge definition for: "${form?.name || ctx}". Background: "${ctx}".`,
    },
];
class AiAssistantService {
    static encrypt(text) {
        const { active } = (0, crypto_config_1.getAiEncryptionKeys)();
        const iv = crypto_1.default.randomBytes(16);
        const key = crypto_1.default.createHash("sha256").update(active).digest();
        const cipher = crypto_1.default.createCipheriv("aes-256-cbc", key, iv);
        let encrypted = cipher.update(text, "utf8", "hex");
        encrypted += cipher.final("hex");
        return `${iv.toString("hex")}:${encrypted}`;
    }
    static decrypt(encrypted) {
        const [ivHex, encHex] = encrypted.split(":");
        if (!ivHex || !encHex)
            return "";
        const iv = Buffer.from(ivHex, "hex");
        const { active, legacy } = (0, crypto_config_1.getAiEncryptionKeys)();
        const candidateKeys = [active, ...legacy];
        for (const rawKey of candidateKeys) {
            try {
                const key = crypto_1.default.createHash("sha256").update(rawKey).digest();
                const decipher = crypto_1.default.createDecipheriv("aes-256-cbc", key, iv);
                let decrypted = decipher.update(encHex, "hex", "utf8");
                decrypted += decipher.final("utf8");
                return decrypted;
            }
            catch {
                // Try next candidate key
            }
        }
        return "";
    }
    /**
     * Get shared provider configuration for a tenant (backed by TenantAiGatewayService with legacy fallback)
     */
    static async getProviderConfig(tenantId) {
        const gatewayCfg = await ai_gateway_service_1.TenantAiGatewayService.getConfig(tenantId);
        if (gatewayCfg.hasApiKey || gatewayCfg.updatedAt) {
            return {
                tenantId,
                provider: gatewayCfg.provider,
                model: gatewayCfg.defaultTextModel,
                apiKeyMasked: gatewayCfg.apiKeyMasked,
                isActive: gatewayCfg.isActive,
                lastTestStatus: gatewayCfg.lastTestStatus,
                lastTestAt: gatewayCfg.lastTestAt || undefined,
                monthlyTokenLimit: gatewayCfg.monthlyTokenLimit,
            };
        }
        const setting = await prisma_1.prisma.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                key: "ai_provider_config",
            },
        });
        if (setting?.valueJson) {
            const data = setting.valueJson;
            const rawKey = data.apiKeyEncrypted ? this.decrypt(data.apiKeyEncrypted) : "";
            return {
                tenantId,
                provider: data.provider || "openai",
                model: data.model || "gpt-4o",
                apiKeyMasked: rawKey ? `${rawKey.slice(0, 4)}••••••••${rawKey.slice(-4)}` : "",
                isActive: data.isActive ?? false,
                lastTestStatus: data.lastTestStatus || "untested",
                lastTestAt: data.lastTestAt,
                monthlyTokenLimit: data.monthlyTokenLimit || 500000,
            };
        }
        return {
            tenantId,
            provider: "openai",
            model: "gpt-4o",
            apiKeyMasked: "",
            isActive: false,
            lastTestStatus: "untested",
            monthlyTokenLimit: 500000,
        };
    }
    /**
     * Resolve active decrypted LLM runtime credentials for a tenant via TenantAiGatewayService.
     */
    static async getActiveProviderRuntime(tenantId) {
        const runtime = await ai_gateway_service_1.TenantAiGatewayService.resolveRuntimeCredentials(tenantId);
        if (runtime) {
            return {
                provider: runtime.provider,
                model: runtime.model,
                apiKey: runtime.apiKey,
            };
        }
        return null;
    }
    /**
     * Update shared provider configuration via TenantAiGatewayService (vault-encrypted at rest)
     */
    static async updateProviderConfig(tenantId, payload) {
        const saved = await ai_gateway_service_1.TenantAiGatewayService.saveConfig(tenantId, {
            provider: payload.provider,
            defaultTextModel: payload.model,
            apiKey: payload.apiKey,
            isActive: payload.isActive,
            monthlyTokenLimit: payload.monthlyTokenLimit,
        });
        return {
            tenantId,
            provider: saved.provider,
            model: saved.defaultTextModel,
            apiKeyMasked: saved.apiKeyMasked,
            isActive: saved.isActive,
            lastTestStatus: saved.lastTestStatus,
            lastTestAt: saved.lastTestAt || undefined,
            monthlyTokenLimit: saved.monthlyTokenLimit,
        };
    }
    /**
     * Test AI Connection via TenantAiGatewayService
     */
    static async testConnection(tenantId, apiKeyOverride) {
        const result = await ai_gateway_service_1.TenantAiGatewayService.testConnection(tenantId, {
            apiKey: apiKeyOverride,
        });
        return {
            success: result.success,
            message: result.message,
            modelList: result.modelList,
        };
    }
    /**
     * Get supported providers
     */
    static getProviders() {
        return [
            { id: "openai", name: "OpenAI", desc: "GPT-4o, GPT-4o Mini, o1 models" },
            { id: "anthropic", name: "Anthropic Claude", desc: "Claude 3.5 Sonnet, Claude 3.5 Haiku" },
            { id: "gemini", name: "Google Gemini", desc: "Gemini 1.5 Pro, Gemini 1.5 Flash, Gemini 2.0" },
        ];
    }
    /**
     * Get available models by provider
     */
    static async getModels(provider) {
        if (!provider)
            return exports.INITIAL_AI_MODELS.filter((m) => m.isActive);
        return exports.INITIAL_AI_MODELS.filter((m) => m.provider === provider && m.isActive);
    }
    /**
     * Get field rules for tenant
     */
    static async getFieldRules(tenantId) {
        const setting = await prisma_1.prisma.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, key: "ai_field_rules" },
        });
        const overrides = setting?.valueJson ? setting.valueJson : {};
        return exports.AI_FIELDS_REGISTRY.map((reg) => {
            const ruleKey = `${reg.moduleSlug}:${reg.fieldKey}`;
            const isEnabled = overrides[ruleKey] !== undefined ? overrides[ruleKey] : true;
            return {
                id: ruleKey,
                tenantId,
                moduleSlug: reg.moduleSlug,
                fieldKey: reg.fieldKey,
                label: reg.defaultLabel,
                isEnabled,
            };
        });
    }
    /**
     * Update a field rule
     */
    static async updateFieldRule(tenantId, ruleId, isEnabled) {
        const setting = await prisma_1.prisma.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, key: "ai_field_rules" },
        });
        const overrides = setting?.valueJson ? setting.valueJson : {};
        overrides[ruleId] = isEnabled;
        await prisma_1.prisma.setting.upsert({
            where: {
                scope_scopeId_key: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    key: "ai_field_rules",
                },
            },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "ai_assistant",
                key: "ai_field_rules",
                valueType: "json",
                valueJson: overrides,
            },
            update: {
                valueJson: overrides,
            },
        });
        return { ruleId, isEnabled };
    }
    /**
     * Generate content with AI
     */
    static async generate(tenantId, userId, payload) {
        const entitlement = await (0, entitlements_1.checkTenantEntitlement)(tenantId, "ai-assistant");
        if (!entitlement.entitled) {
            throw new Error(entitlement.status === "expired"
                ? "AI Assistant subscription has expired. Generation blocked."
                : `AI Assistant add-on is not active on this workspace (status: ${entitlement.status || "not_installed"}).`);
        }
        const [gatewayConfig, runtime] = await Promise.all([
            ai_gateway_service_1.TenantAiGatewayService.getConfig(tenantId),
            ai_gateway_service_1.TenantAiGatewayService.resolveRuntimeCredentials(tenantId),
        ]);
        if (!gatewayConfig.isActive && !runtime) {
            throw new Error("AI Assistant is not active. Please configure and enable provider settings.");
        }
        const activeProvider = runtime?.provider || gatewayConfig.provider;
        const activeModel = runtime?.model || gatewayConfig.defaultTextModel;
        // Pre-flight capability & monthly token budget check (HTTP 429 on exceed)
        await ai_gateway_service_1.TenantAiGatewayService.assertWithinBudget(tenantId, "assistant", 1);
        const fieldDef = exports.AI_FIELDS_REGISTRY.find((f) => f.moduleSlug === payload.moduleSlug && f.fieldKey === payload.fieldKey);
        const language = payload.language || "English";
        const creativity = payload.creativity || "medium";
        const count = Math.min(Math.max(payload.count || 3, 1), 5);
        const maxLength = Math.min(Math.max(payload.maxLength || 250, 50), 500);
        const rawContext = (payload.context || "").trim();
        const context = gatewayConfig.piiRedactionEnabled
            ? ai_gateway_service_1.TenantAiGatewayService.redactPii(rawContext)
            : rawContext;
        // Build prompt server-side and redact PII before external model dispatch or logging
        const rawContextPrompt = fieldDef
            ? fieldDef.contextPromptBuilder(context, payload.formValues)
            : `Generate high-quality content for field "${payload.fieldKey}" in module "${payload.moduleSlug}". Context: "${context}".`;
        const contextPrompt = gatewayConfig.piiRedactionEnabled
            ? ai_gateway_service_1.TenantAiGatewayService.redactPii(rawContextPrompt)
            : rawContextPrompt;
        const fullPrompt = `You are an expert enterprise HR and strategy AI assistant.
Language: ${language}
Creativity Level: ${creativity}
Max Length: ${maxLength} characters per option
Provide exactly ${count} distinct, professional options.

Task:
${contextPrompt}`;
        const promptHash = crypto_1.default.createHash("md5").update(fullPrompt).digest("hex");
        const promptExcerpt = contextPrompt.slice(0, 150) + (contextPrompt.length > 150 ? "..." : "");
        // Generate response options
        const results = [];
        const baseText = fieldDef?.defaultLabel || payload.fieldKey;
        for (let i = 1; i <= count; i++) {
            let optionText = "";
            if (payload.fieldKey === "title") {
                optionText = i === 1
                    ? `Announcement: Strategic Focus on ${context || "Excellence"}`
                    : i === 2
                        ? `Important Update: Key Initiatives for ${context || "Q4"}`
                        : `Notice to All Teams Regarding ${context || "Operations"}`;
            }
            else if (payload.fieldKey === "description" || payload.fieldKey === "body") {
                optionText = `We are pleased to announce ${context || "key organizational developments"}. This initiative is designed to empower all teams, drive cross-functional excellence, and support sustainable growth across our enterprise workflows. Please review the detailed guidelines and contact your department lead for any questions.`;
            }
            else if (payload.fieldKey === "requirements") {
                optionText = `• Proven background and relevant professional domain expertise (${context || "Core discipline"})\n• Demonstrated leadership, proactive problem-solving, and cross-functional communication\n• Proficiency with modern enterprise platforms, data analytics, and operational metrics.`;
            }
            else if (payload.fieldKey === "comments") {
                optionText = `Demonstrates consistent dedication and high performance in ${context || "strategic projects"}. Highly collaborative team member who proactively addresses challenges and delivers measurable impact.`;
            }
            else {
                optionText = `Strategic response for ${baseText}: ${context || "Comprehensive implementation"}. Structured to ensure operational efficiency, team alignment, and measurable results.`;
            }
            if (optionText.length > maxLength) {
                optionText = optionText.slice(0, maxLength - 3) + "...";
            }
            results.push({
                text: optionText,
                chars: optionText.length,
            });
        }
        const tokensIn = Math.ceil(fullPrompt.length / 4);
        const tokensOut = results.reduce((acc, r) => acc + Math.ceil(r.chars / 4), 0);
        const tokensTotal = tokensIn + tokensOut;
        // Enforce & record token consumption through unified Tenant AI Gateway
        await ai_gateway_service_1.TenantAiGatewayService.checkAndRecordUsage(tenantId, "assistant", tokensIn, tokensOut);
        // Log generation (promptExcerpt is already PII-redacted when enabled)
        const logItem = {
            id: `gen-${crypto_1.default.randomUUID()}`,
            tenantId,
            userId,
            moduleSlug: payload.moduleSlug,
            fieldKey: payload.fieldKey,
            provider: activeProvider,
            model: activeModel,
            language,
            creativity,
            resultsCount: count,
            maxLength,
            tokensIn,
            tokensOut,
            status: "success",
            promptHash,
            promptExcerpt,
            results,
            createdAt: new Date().toISOString(),
        };
        await this.saveLog(tenantId, logItem);
        return {
            results,
            tokensUsed: tokensTotal,
        };
    }
    /**
     * Save generation log
     */
    static async saveLog(tenantId, log) {
        const existing = await this.getHistory(tenantId);
        const updated = [log, ...existing].slice(0, 250); // retain last 250 records
        await prisma_1.prisma.setting.upsert({
            where: {
                scope_scopeId_key: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    key: "ai_generation_history",
                },
            },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "ai_assistant",
                key: "ai_generation_history",
                valueType: "json",
                valueJson: updated,
            },
            update: {
                valueJson: updated,
            },
        });
    }
    /**
     * Get generation history
     */
    static async getHistory(tenantId) {
        const setting = await prisma_1.prisma.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, key: "ai_generation_history" },
        });
        return setting?.valueJson ? setting.valueJson : [];
    }
    /**
     * Get single history item
     */
    static async getHistoryDetail(tenantId, id) {
        const history = await this.getHistory(tenantId);
        return history.find((h) => h.id === id) || null;
    }
    /**
     * Get monthly token usage (unified across TenantAiGatewayService and legacy history)
     */
    static async getMonthlyTokenUsage(tenantId) {
        const [gatewayUsage, history] = await Promise.all([
            ai_gateway_service_1.TenantAiGatewayService.getUsage(tenantId),
            this.getHistory(tenantId),
        ]);
        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();
        const legacyTotal = history.reduce((sum, item) => {
            const itemDate = new Date(item.createdAt);
            if (itemDate.getMonth() === currentMonth && itemDate.getFullYear() === currentYear) {
                return sum + (item.tokensIn + item.tokensOut);
            }
            return sum;
        }, 0);
        return Math.max(gatewayUsage.totalTokensUsed, legacyTotal);
    }
    /**
     * Get usage analytics
     */
    static async getUsageAnalytics(tenantId, from, to) {
        const history = await this.getHistory(tenantId);
        const config = await this.getProviderConfig(tenantId);
        const fromDate = from ? new Date(from).getTime() : Date.now() - 30 * 86400000;
        const toDate = to ? new Date(to).getTime() : Date.now();
        const filtered = history.filter((h) => {
            const t = new Date(h.createdAt).getTime();
            return t >= fromDate && t <= toDate;
        });
        const totalGenerations = filtered.length;
        const totalTokensIn = filtered.reduce((acc, h) => acc + h.tokensIn, 0);
        const totalTokensOut = filtered.reduce((acc, h) => acc + h.tokensOut, 0);
        const totalTokens = totalTokensIn + totalTokensOut;
        // Group by module
        const byModule = {};
        filtered.forEach((h) => {
            byModule[h.moduleSlug] = (byModule[h.moduleSlug] || 0) + 1;
        });
        // Group by day
        const byDay = {};
        filtered.forEach((h) => {
            const day = h.createdAt.slice(0, 10);
            if (!byDay[day])
                byDay[day] = { date: day, generations: 0, tokens: 0 };
            byDay[day].generations += 1;
            byDay[day].tokens += h.tokensIn + h.tokensOut;
        });
        return {
            totalGenerations,
            totalTokens,
            totalTokensIn,
            totalTokensOut,
            monthlyLimit: config.monthlyTokenLimit,
            monthlyUsage: await this.getMonthlyTokenUsage(tenantId),
            byModule,
            dailyTrend: Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date)),
        };
    }
}
exports.AiAssistantService = AiAssistantService;
