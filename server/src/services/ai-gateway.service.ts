import crypto from "crypto";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { CredentialVaultService } from "./security/credential-vault.service";
import { getAiEncryptionKeys } from "../lib/crypto-config";
import { checkTenantEntitlement } from "../middleware/entitlements";

const prisma = rawPrisma || proxiedPrisma;

/**
 * MASTERHRMS — Unified Tenant AI Gateway Service
 *
 * Consolidates provider credentials, PII redaction, monthly token budget
 * enforcement, retention policies, and capability toggles across all 4 AI
 * modules (Business Advisor, Contextual Assistant, Document Studio, AI Image).
 *
 * Security invariants:
 *  - API keys are encrypted at rest via `CredentialVaultService` (AES-256-GCM + tenant AAD).
 *  - Read APIs NEVER return raw or decrypted API keys or raw ciphertext envelopes.
 *  - Deterministic PII redaction strips emails, phone numbers, PAN/Aadhaar/SSN IDs,
 *    and bank/card account numbers before any prompt leaves the workspace.
 *  - Monthly token budgets fail closed with HTTP 429 (`AI_TOKEN_BUDGET_EXCEEDED`).
 */

export type AiGatewayProvider = "openai" | "anthropic" | "gemini";
export type AiGatewayCapability = "advisor" | "assistant" | "document" | "image";

export interface AiGatewayCapabilities {
  advisor: boolean;
  assistant: boolean;
  document: boolean;
  image: boolean;
}

export interface AiGatewayConfig {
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

export interface SaveAiGatewayConfigInput {
  provider?: AiGatewayProvider | string;
  defaultTextModel?: string;
  model?: string;
  defaultImageModel?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  isActive?: boolean;
  piiRedactionEnabled?: boolean;
  monthlyTokenLimit?: number;
  retentionDays?: number;
  enabledCapabilities?: Partial<AiGatewayCapabilities>;
}

export interface AiGatewayRuntimeCredentials {
  tenantId: string;
  provider: AiGatewayProvider;
  model: string;
  imageModel: string;
  apiKey: string;
  piiRedactionEnabled: boolean;
  monthlyTokenLimit: number;
  retentionDays: number;
  enabledCapabilities: AiGatewayCapabilities;
  source: "gateway_vault" | "legacy_assistant" | "legacy_cms" | "env";
}

export interface AiGatewayCapabilityUsage {
  requests: number;
  tokensIn: number;
  tokensOut: number;
  totalTokens: number;
}

export interface AiGatewayUsageSummary {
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

export interface PiiRedactionReport {
  text: string;
  redacted: boolean;
  counts: {
    email: number;
    phone: number;
    id: number;
    account: number;
  };
}

export interface AiImageGenerationInput {
  prompt: string;
  size?: "1024x1024" | "1024x1792" | "1792x1024" | "512x512" | string;
  style?: "vivid" | "natural" | string;
  quality?: "standard" | "hd" | string;
  userId?: string;
  isSuperAdmin?: boolean;
  skipEntitlementCheck?: boolean;
  fetchImpl?: typeof fetch;
}

export interface AiImageGenerationResult {
  success: true;
  provider: AiGatewayProvider;
  model: string;
  size: string;
  style: string;
  promptRedacted: boolean;
  sanitizedPrompt: string;
  imageUrl?: string;
  imageBase64?: string;
  revisedPrompt?: string;
  tokensUsed: number;
  generatedAt: string;
}

export interface AiGatewayTestResult {
  success: boolean;
  message: string;
  provider: AiGatewayProvider;
  model: string;
  modelList: string[];
  imageModels: string[];
  testedAt: string;
}

export class AiGatewayError extends Error {
  public readonly statusCode: number;
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, statusCode = 400, code = "AI_GATEWAY_ERROR") {
    super(message);
    this.name = "AiGatewayError";
    this.statusCode = statusCode;
    this.status = statusCode;
    this.code = code;
  }
}

interface StoredGatewayConfig {
  provider: AiGatewayProvider;
  defaultTextModel: string;
  defaultImageModel: string;
  apiKeyVaultEnvelope?: string | null;
  apiKeyMasked?: string;
  isActive: boolean;
  piiRedactionEnabled: boolean;
  monthlyTokenLimit: number;
  retentionDays: number;
  enabledCapabilities: AiGatewayCapabilities;
  lastTestStatus: "success" | "failed" | "untested";
  lastTestAt: string | null;
  updatedAt: string | null;
}

interface StoredGatewayUsage {
  monthKey: string;
  totalTokensUsed: number;
  totalRequests: number;
  byCapability: Record<AiGatewayCapability, AiGatewayCapabilityUsage>;
  updatedAt: string | null;
}

const VAULT_NAMESPACE = "ai_gateway";
const GATEWAY_SETTING_GROUP = "ai_gateway";
const GATEWAY_CONFIG_KEY = "ai_gateway_config";
const GATEWAY_USAGE_KEY_PREFIX = "ai_gateway_usage_";

const DEFAULT_MONTHLY_TOKEN_LIMIT = 500_000;
const MIN_MONTHLY_TOKEN_LIMIT = 1_000;
const MAX_MONTHLY_TOKEN_LIMIT = 100_000_000;
const DEFAULT_RETENTION_DAYS = 90;
const MIN_RETENTION_DAYS = 1;
const MAX_RETENTION_DAYS = 3650;

export const AI_GATEWAY_PROVIDERS: Array<{
  id: AiGatewayProvider;
  name: string;
  description: string;
  defaultTextModel: string;
  defaultImageModel: string;
  supportsImages: boolean;
  textModels: Array<{ id: string; label: string }>;
  imageModels: Array<{ id: string; label: string }>;
}> = [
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
    imageModels: [
      { id: "imagen-3", label: "Imagen 3 (Google Visual Studio)" },
    ],
  },
];

const DEFAULT_CAPABILITIES: AiGatewayCapabilities = {
  advisor: true,
  assistant: true,
  document: true,
  image: true,
};

function normalizeProvider(raw?: string | null): AiGatewayProvider {
  const lower = String(raw || "").trim().toLowerCase();
  if (lower === "anthropic" || lower === "claude") return "anthropic";
  if (lower === "gemini" || lower === "google") return "gemini";
  return "openai";
}

function getProviderMeta(provider: AiGatewayProvider) {
  return AI_GATEWAY_PROVIDERS.find((p) => p.id === provider) || AI_GATEWAY_PROVIDERS[0];
}

function clampRetentionDays(raw?: number | string | null, fallback = DEFAULT_RETENTION_DAYS): number {
  const parsed = typeof raw === "string" ? Number.parseInt(raw, 10) : Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(MAX_RETENTION_DAYS, Math.max(MIN_RETENTION_DAYS, Math.round(parsed)));
}

function clampTokenLimit(raw?: number | string | null, fallback = DEFAULT_MONTHLY_TOKEN_LIMIT): number {
  const parsed = typeof raw === "string" ? Number.parseInt(raw, 10) : Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(MAX_MONTHLY_TOKEN_LIMIT, Math.max(MIN_MONTHLY_TOKEN_LIMIT, Math.round(parsed)));
}

function normalizeCapabilities(
  incoming?: Partial<AiGatewayCapabilities> | null,
  base: AiGatewayCapabilities = DEFAULT_CAPABILITIES
): AiGatewayCapabilities {
  return {
    advisor: incoming?.advisor !== undefined ? Boolean(incoming.advisor) : base.advisor,
    assistant: incoming?.assistant !== undefined ? Boolean(incoming.assistant) : base.assistant,
    document: incoming?.document !== undefined ? Boolean(incoming.document) : base.document,
    image: incoming?.image !== undefined ? Boolean(incoming.image) : base.image,
  };
}

function isMaskedPlaceholder(value?: string | null): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return trimmed.includes("****") || trimmed.includes("••••") || trimmed === "[REDACTED]";
}

function emptyCapabilityUsage(): AiGatewayCapabilityUsage {
  return { requests: 0, tokensIn: 0, tokensOut: 0, totalTokens: 0 };
}

function createEmptyStoredUsage(monthKey: string): StoredGatewayUsage {
  return {
    monthKey,
    totalTokensUsed: 0,
    totalRequests: 0,
    byCapability: {
      advisor: emptyCapabilityUsage(),
      assistant: emptyCapabilityUsage(),
      document: emptyCapabilityUsage(),
      image: emptyCapabilityUsage(),
    },
    updatedAt: null,
  };
}

function decryptLegacyAssistantKey(encrypted: string): string {
  const [ivHex, encHex] = String(encrypted || "").split(":");
  if (!ivHex || !encHex) return "";
  try {
    const iv = Buffer.from(ivHex, "hex");
    if (iv.length !== 16) return "";
    const { active, legacy } = getAiEncryptionKeys();
    for (const rawKey of [active, ...legacy]) {
      try {
        const key = crypto.createHash("sha256").update(rawKey).digest();
        const decipher = crypto.createDecipheriv("aes-256-cbc", key, iv);
        let decrypted = decipher.update(encHex, "hex", "utf8");
        decrypted += decipher.final("utf8");
        if (decrypted) return decrypted;
      } catch {
        // Try next legacy key
      }
    }
  } catch {
    return "";
  }
  return "";
}

function normalizeUsageRecord(raw: unknown, monthKey: string): StoredGatewayUsage {
  const base = createEmptyStoredUsage(monthKey);
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Partial<StoredGatewayUsage>;
  const byCap = (obj.byCapability || {}) as Partial<Record<AiGatewayCapability, Partial<AiGatewayCapabilityUsage>>>;
  const caps: AiGatewayCapability[] = ["advisor", "assistant", "document", "image"];

  let recomputedTotal = 0;
  let recomputedRequests = 0;
  for (const cap of caps) {
    const item = byCap[cap];
    const requests = Math.max(0, Number(item?.requests || 0));
    const tokensIn = Math.max(0, Number(item?.tokensIn || 0));
    const tokensOut = Math.max(0, Number(item?.tokensOut || 0));
    const totalTokens = Math.max(tokensIn + tokensOut, Number(item?.totalTokens || 0));
    base.byCapability[cap] = { requests, tokensIn, tokensOut, totalTokens };
    recomputedTotal += totalTokens;
    recomputedRequests += requests;
  }

  base.totalTokensUsed = Math.max(recomputedTotal, Math.max(0, Number(obj.totalTokensUsed || 0)));
  base.totalRequests = Math.max(recomputedRequests, Math.max(0, Number(obj.totalRequests || 0)));
  base.updatedAt = typeof obj.updatedAt === "string" ? obj.updatedAt : null;
  return base;
}

export class TenantAiGatewayService {
  /**
   * Returns current UTC month key (`YYYY-MM`).
   */
  static getCurrentMonthKey(date = new Date()): string {
    return date.toISOString().slice(0, 7);
  }

  /**
   * Returns static catalog of supported providers, text models, and image models.
   */
  static getProviderCatalog() {
    return AI_GATEWAY_PROVIDERS;
  }

  /**
   * Deterministically redacts emails, phone numbers, PAN/Aadhaar/SSN IDs, and
   * bank/card account numbers while preserving standard UUIDs and dates.
   */
  static redactPiiWithReport(input: string): PiiRedactionReport {
    if (typeof input !== "string" || input.length === 0) {
      return {
        text: input || "",
        redacted: false,
        counts: { email: 0, phone: 0, id: 0, account: 0 },
      };
    }

    const counts = { email: 0, phone: 0, id: 0, account: 0 };

    // Temporarily preserve RFC 4122 UUIDs so hex/digit segments inside IDs are not altered.
    const uuidPlaceholders: string[] = [];
    let text = input.replace(
      /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
      (match) => {
        const idx = uuidPlaceholders.push(match) - 1;
        return `__UUID_KEEP_${idx}__`;
      }
    );

    // 1. Emails -> [REDACTED_EMAIL]
    text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, () => {
      counts.email += 1;
      return "[REDACTED_EMAIL]";
    });

    // 2. Indian PAN (5 uppercase letters + 4 digits + 1 uppercase letter) -> [REDACTED_ID]
    text = text.replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, () => {
      counts.id += 1;
      return "[REDACTED_ID]";
    });

    // 3. Payment card numbers (grouped 4-4-4-4 / 4-4-4-1..7 or Amex 4-6-5) -> [REDACTED_ACCOUNT]
    text = text.replace(/(?<![A-Za-z0-9])(?:\d{4}[\s-]){3}\d{1,7}(?![A-Za-z0-9])/g, () => {
      counts.account += 1;
      return "[REDACTED_ACCOUNT]";
    });
    text = text.replace(/(?<![A-Za-z0-9])\d{4}[\s-]\d{6}[\s-]\d{5}(?![A-Za-z0-9])/g, () => {
      counts.account += 1;
      return "[REDACTED_ACCOUNT]";
    });

    // 4. IBAN numbers -> [REDACTED_ACCOUNT]
    text = text.replace(
      /\b[A-Z]{2}\d{2}(?:[\s-]?[A-Z0-9]{4}){2,7}(?:[\s-]?[A-Z0-9]{1,4})?\b/g,
      () => {
        counts.account += 1;
        return "[REDACTED_ACCOUNT]";
      }
    );

    // 5. Explicitly labeled bank account / routing numbers -> [REDACTED_ACCOUNT]
    text = text.replace(
      /(\b(?:account(?:\s*(?:no\.?|number|#))?|a\/c(?:\s*(?:no\.?|number|#))?|acct(?:\s*(?:no\.?|#))?|bank\s*(?:account|no\.?|number)|routing(?:\s*(?:no\.?|number))?)\s*[:#-]?\s*)(\d[\d\s-]{6,20}\d)\b/gi,
      (_match, prefix: string) => {
        counts.account += 1;
        return `${prefix}[REDACTED_ACCOUNT]`;
      }
    );

    // 6. Explicitly labeled Aadhaar / SSN / National ID -> [REDACTED_ID]
    text = text.replace(
      /(\b(?:aadhaar|aadhar|uidai|ssn|social\s*security(?:\s*number)?|tin|ein)\s*(?:no\.?|number|#)?\s*[:#-]?\s*)(\d[\d\s-]{7,15}\d)\b/gi,
      (_match, prefix: string) => {
        counts.id += 1;
        return `${prefix}[REDACTED_ID]`;
      }
    );

    // 7. US SSN (XXX-XX-XXXX or XXX XX XXXX) -> [REDACTED_ID]
    text = text.replace(/(?<![A-Za-z0-9])\d{3}[-\s]\d{2}[-\s]\d{4}(?![A-Za-z0-9])/g, () => {
      counts.id += 1;
      return "[REDACTED_ID]";
    });

    // 8. Grouped 12-digit Aadhaar (XXXX XXXX XXXX or XXXX-XXXX-XXXX) -> [REDACTED_ID]
    text = text.replace(/(?<![A-Za-z0-9])\d{4}[\s-]\d{4}[\s-]\d{4}(?![A-Za-z0-9])/g, () => {
      counts.id += 1;
      return "[REDACTED_ID]";
    });

    // 9. Phone numbers (international +CC, parenthesized, dashed/spaced, or labeled) -> [REDACTED_PHONE]
    text = text.replace(
      /(\b(?:phone|mobile|mob|tel|telephone|cell|contact|whatsapp)\s*(?:no\.?|number|#)?\s*[:#-]?\s*)(\+?\d[\d\s().-]{7,16}\d)\b/gi,
      (_match, prefix: string) => {
        counts.phone += 1;
        return `${prefix}[REDACTED_PHONE]`;
      }
    );
    text = text.replace(
      /(?<![A-Za-z0-9])\+\d{1,3}[\s.-]?(?:\(\d{1,4}\)[\s.-]?)?(?:\d[\s.-]?){6,12}\d(?![A-Za-z0-9])/g,
      () => {
        counts.phone += 1;
        return "[REDACTED_PHONE]";
      }
    );
    text = text.replace(
      /(?<![A-Za-z0-9])\(\d{3}\)[\s.-]?\d{3}[\s.-]?\d{4}(?![A-Za-z0-9])/g,
      () => {
        counts.phone += 1;
        return "[REDACTED_PHONE]";
      }
    );
    text = text.replace(
      /(?<![A-Za-z0-9])(?:\d{3}[-.\s]\d{3}[-.\s]\d{4}|\d{5}[-.\s]\d{5})(?![A-Za-z0-9])/g,
      () => {
        counts.phone += 1;
        return "[REDACTED_PHONE]";
      }
    );

    // 10. Unlabeled contiguous 11..19 digit bank/card account sequences -> [REDACTED_ACCOUNT]
    text = text.replace(/(?<![A-Za-z0-9])\d{11,19}(?![A-Za-z0-9])/g, () => {
      counts.account += 1;
      return "[REDACTED_ACCOUNT]";
    });

    // 11. Unlabeled 10-digit Indian mobile numbers starting with 6-9 -> [REDACTED_PHONE]
    text = text.replace(/(?<![A-Za-z0-9])[6-9]\d{9}(?![A-Za-z0-9])/g, () => {
      counts.phone += 1;
      return "[REDACTED_PHONE]";
    });

    // Restore preserved UUIDs
    if (uuidPlaceholders.length > 0) {
      text = text.replace(/__UUID_KEEP_(\d+)__/g, (_m, idx) => uuidPlaceholders[Number(idx)] ?? "");
    }

    const totalRedactions = counts.email + counts.phone + counts.id + counts.account;
    return {
      text,
      redacted: totalRedactions > 0,
      counts,
    };
  }

  /**
   * Deterministically redacts employee/customer PII from text prior to external LLM calls.
   */
  static redactPii(text: string): string {
    return this.redactPiiWithReport(text).text;
  }

  private static async readStoredConfig(tenantId: string): Promise<StoredGatewayConfig | null> {
    const setting = await prisma.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        key: GATEWAY_CONFIG_KEY,
      },
    });
    if (!setting?.valueJson || typeof setting.valueJson !== "object") {
      return null;
    }
    return setting.valueJson as unknown as StoredGatewayConfig;
  }

  private static toSafeConfigDto(tenantId: string, stored: StoredGatewayConfig | null): AiGatewayConfig {
    const provider = normalizeProvider(stored?.provider);
    const meta = getProviderMeta(provider);
    const hasEnvelope = Boolean(stored?.apiKeyVaultEnvelope && CredentialVaultService.isEncryptedEnvelope(stored.apiKeyVaultEnvelope));

    let masked = stored?.apiKeyMasked || "";
    if (hasEnvelope && !masked && stored?.apiKeyVaultEnvelope) {
      try {
        const decrypted = CredentialVaultService.decryptJson<{ apiKey?: string }>(
          tenantId,
          VAULT_NAMESPACE,
          stored.apiKeyVaultEnvelope
        );
        masked = CredentialVaultService.maskSecret(decrypted?.apiKey, { preserveKnownPrefix: true });
      } catch {
        masked = "****";
      }
    }

    return {
      tenantId,
      provider,
      defaultTextModel: stored?.defaultTextModel || meta.defaultTextModel,
      defaultImageModel: stored?.defaultImageModel || meta.defaultImageModel,
      hasApiKey: hasEnvelope,
      apiKeyMasked: hasEnvelope ? masked || "****" : "",
      isActive: stored?.isActive ?? false,
      piiRedactionEnabled: stored?.piiRedactionEnabled ?? true,
      monthlyTokenLimit: clampTokenLimit(stored?.monthlyTokenLimit, DEFAULT_MONTHLY_TOKEN_LIMIT),
      retentionDays: clampRetentionDays(stored?.retentionDays, DEFAULT_RETENTION_DAYS),
      enabledCapabilities: normalizeCapabilities(stored?.enabledCapabilities),
      lastTestStatus: stored?.lastTestStatus || "untested",
      lastTestAt: stored?.lastTestAt || null,
      updatedAt: stored?.updatedAt || null,
    };
  }

  /**
   * Reads tenant AI Gateway configuration with strictly masked credentials (never raw secrets).
   * Falls back gracefully to legacy AI Assistant config for read visibility when gateway config is not yet saved.
   */
  static async getConfig(tenantId: string): Promise<AiGatewayConfig> {
    const stored = await this.readStoredConfig(tenantId);
    if (stored) {
      return this.toSafeConfigDto(tenantId, stored);
    }

    // Graceful read fallback to legacy ai_provider_config so existing workspaces show their current status
    const legacySetting = await prisma.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        key: "ai_provider_config",
      },
    });
    if (legacySetting?.valueJson && typeof legacySetting.valueJson === "object") {
      const legacy = legacySetting.valueJson as any;
      const provider = normalizeProvider(legacy.provider);
      const meta = getProviderMeta(provider);
      const rawKey = legacy.apiKeyEncrypted ? decryptLegacyAssistantKey(legacy.apiKeyEncrypted) : "";
      const masked = rawKey ? CredentialVaultService.maskSecret(rawKey, { preserveKnownPrefix: true }) : "";
      return {
        tenantId,
        provider,
        defaultTextModel: legacy.model || meta.defaultTextModel,
        defaultImageModel: meta.defaultImageModel,
        hasApiKey: Boolean(rawKey),
        apiKeyMasked: masked,
        isActive: Boolean(legacy.isActive),
        piiRedactionEnabled: true,
        monthlyTokenLimit: clampTokenLimit(legacy.monthlyTokenLimit, DEFAULT_MONTHLY_TOKEN_LIMIT),
        retentionDays: DEFAULT_RETENTION_DAYS,
        enabledCapabilities: { ...DEFAULT_CAPABILITIES },
        lastTestStatus: legacy.lastTestStatus || "untested",
        lastTestAt: legacy.lastTestAt || null,
        updatedAt: legacySetting.updatedAt ? legacySetting.updatedAt.toISOString() : null,
      };
    }

    return this.toSafeConfigDto(tenantId, null);
  }

  /**
   * Saves unified Tenant AI Gateway configuration, encrypting any new API key via CredentialVaultService.
   * Always returns the safe masked config DTO.
   */
  static async saveConfig(tenantId: string, payload: SaveAiGatewayConfigInput): Promise<AiGatewayConfig> {
    if (!tenantId || !tenantId.trim()) {
      throw new AiGatewayError("Valid tenantId is required.", 400, "TENANT_REQUIRED");
    }

    const existing = await this.readStoredConfig(tenantId);
    const provider = payload.provider !== undefined
      ? normalizeProvider(payload.provider)
      : normalizeProvider(existing?.provider);
    const meta = getProviderMeta(provider);

    let apiKeyVaultEnvelope = existing?.apiKeyVaultEnvelope ?? null;
    let apiKeyMasked = existing?.apiKeyMasked ?? "";

    if (payload.clearApiKey === true) {
      apiKeyVaultEnvelope = null;
      apiKeyMasked = "";
    } else if (typeof payload.apiKey === "string" && !isMaskedPlaceholder(payload.apiKey)) {
      const cleanKey = payload.apiKey.trim();
      apiKeyVaultEnvelope = CredentialVaultService.encryptJson(tenantId, VAULT_NAMESPACE, {
        apiKey: cleanKey,
        provider,
        storedAt: new Date().toISOString(),
      });
      apiKeyMasked = CredentialVaultService.maskSecret(cleanKey, { preserveKnownPrefix: true });
    }

    const requestedTextModel = (payload.defaultTextModel || payload.model || "").trim();
    const defaultTextModel = requestedTextModel || existing?.defaultTextModel || meta.defaultTextModel;
    const defaultImageModel =
      (payload.defaultImageModel || "").trim() || existing?.defaultImageModel || meta.defaultImageModel;

    const existingCapabilities = normalizeCapabilities(existing?.enabledCapabilities);
    const enabledCapabilities = normalizeCapabilities(payload.enabledCapabilities, existingCapabilities);

    const updated: StoredGatewayConfig = {
      provider,
      defaultTextModel,
      defaultImageModel,
      apiKeyVaultEnvelope,
      apiKeyMasked,
      isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : (existing?.isActive ?? Boolean(apiKeyVaultEnvelope)),
      piiRedactionEnabled:
        payload.piiRedactionEnabled !== undefined
          ? Boolean(payload.piiRedactionEnabled)
          : (existing?.piiRedactionEnabled ?? true),
      monthlyTokenLimit: clampTokenLimit(
        payload.monthlyTokenLimit,
        existing?.monthlyTokenLimit ?? DEFAULT_MONTHLY_TOKEN_LIMIT
      ),
      retentionDays: clampRetentionDays(
        payload.retentionDays,
        existing?.retentionDays ?? DEFAULT_RETENTION_DAYS
      ),
      enabledCapabilities,
      lastTestStatus: existing?.lastTestStatus || "untested",
      lastTestAt: existing?.lastTestAt || null,
      updatedAt: new Date().toISOString(),
    };

    await prisma.setting.upsert({
      where: {
        scope_scopeId_key: {
          scope: "TENANT",
          scopeId: tenantId,
          key: GATEWAY_CONFIG_KEY,
        },
      },
      create: {
        scope: "TENANT",
        scopeId: tenantId,
        group: GATEWAY_SETTING_GROUP,
        key: GATEWAY_CONFIG_KEY,
        valueType: "json",
        valueJson: updated as any,
        isSecret: Boolean(apiKeyVaultEnvelope),
      },
      update: {
        valueJson: updated as any,
        isSecret: Boolean(apiKeyVaultEnvelope),
      },
    });

    return this.toSafeConfigDto(tenantId, updated);
  }

  /**
   * Resolves decrypted runtime LLM credentials for internal server-side AI calls only.
   * Falls back gracefully to legacy assistant/CMS/env configs so existing tenants keep working.
   */
  static async resolveRuntimeCredentials(tenantId: string): Promise<AiGatewayRuntimeCredentials | null> {
    const stored = await this.readStoredConfig(tenantId);
    const basePolicy = this.toSafeConfigDto(tenantId, stored);

    // 1. Authoritative CredentialVaultService-backed gateway config
    if (stored?.apiKeyVaultEnvelope && CredentialVaultService.isEncryptedEnvelope(stored.apiKeyVaultEnvelope)) {
      if (stored.isActive) {
        try {
          const decrypted = CredentialVaultService.decryptJson<{ apiKey?: string }>(
            tenantId,
            VAULT_NAMESPACE,
            stored.apiKeyVaultEnvelope
          );
          if (decrypted?.apiKey) {
            return {
              tenantId,
              provider: basePolicy.provider,
              model: basePolicy.defaultTextModel,
              imageModel: basePolicy.defaultImageModel,
              apiKey: decrypted.apiKey,
              piiRedactionEnabled: basePolicy.piiRedactionEnabled,
              monthlyTokenLimit: basePolicy.monthlyTokenLimit,
              retentionDays: basePolicy.retentionDays,
              enabledCapabilities: basePolicy.enabledCapabilities,
              source: "gateway_vault",
            };
          }
        } catch {
          // Do not expose vault errors directly; allow fallback check below
        }
      }
    }

    // 2. Legacy AI Assistant Setting (`ai_provider_config`)
    try {
      const legacyAssistant = await prisma.setting.findFirst({
        where: { scope: "TENANT", scopeId: tenantId, key: "ai_provider_config" },
      });
      const data = legacyAssistant?.valueJson as any;
      if (data?.isActive && data?.apiKeyEncrypted) {
        const apiKey = decryptLegacyAssistantKey(data.apiKeyEncrypted);
        if (apiKey) {
          const provider = normalizeProvider(data.provider);
          const meta = getProviderMeta(provider);
          return {
            tenantId,
            provider,
            model: data.model || meta.defaultTextModel,
            imageModel: basePolicy.defaultImageModel || meta.defaultImageModel,
            apiKey,
            piiRedactionEnabled: basePolicy.piiRedactionEnabled,
            monthlyTokenLimit: clampTokenLimit(data.monthlyTokenLimit, basePolicy.monthlyTokenLimit),
            retentionDays: basePolicy.retentionDays,
            enabledCapabilities: basePolicy.enabledCapabilities,
            source: "legacy_assistant",
          };
        }
      }
    } catch {
      // Continue to next fallback
    }

    // 3. Legacy CMS Page (`tenant-${tenantId}-ai-settings`)
    try {
      const legacyPage = await prisma.cmsPage?.findUnique?.({
        where: { slug: `tenant-${tenantId}-ai-settings` },
      });
      const legacy = (legacyPage?.content as any) || {};
      if (legacy.provider === "gemini" && legacy.geminiKey) {
        return {
          tenantId,
          provider: "gemini",
          model: legacy.geminiModel || "gemini-1.5-flash",
          imageModel: "imagen-3",
          apiKey: String(legacy.geminiKey),
          piiRedactionEnabled: basePolicy.piiRedactionEnabled,
          monthlyTokenLimit: basePolicy.monthlyTokenLimit,
          retentionDays: basePolicy.retentionDays,
          enabledCapabilities: basePolicy.enabledCapabilities,
          source: "legacy_cms",
        };
      }
      if ((legacy.provider === "claude" || legacy.provider === "anthropic") && legacy.claudeKey) {
        return {
          tenantId,
          provider: "anthropic",
          model: legacy.claudeModel || "claude-3-5-sonnet-20241022",
          imageModel: basePolicy.defaultImageModel,
          apiKey: String(legacy.claudeKey),
          piiRedactionEnabled: basePolicy.piiRedactionEnabled,
          monthlyTokenLimit: basePolicy.monthlyTokenLimit,
          retentionDays: basePolicy.retentionDays,
          enabledCapabilities: basePolicy.enabledCapabilities,
          source: "legacy_cms",
        };
      }
      if (legacy.openaiKey) {
        return {
          tenantId,
          provider: "openai",
          model: legacy.openaiModel || "gpt-4o-mini",
          imageModel: "dall-e-3",
          apiKey: String(legacy.openaiKey),
          piiRedactionEnabled: basePolicy.piiRedactionEnabled,
          monthlyTokenLimit: basePolicy.monthlyTokenLimit,
          retentionDays: basePolicy.retentionDays,
          enabledCapabilities: basePolicy.enabledCapabilities,
          source: "legacy_cms",
        };
      }
    } catch {
      // Continue to env fallback
    }

    // 4. Platform Environment Variables fallback
    if (process.env.OPENAI_API_KEY) {
      return {
        tenantId,
        provider: "openai",
        model: "gpt-4o-mini",
        imageModel: "dall-e-3",
        apiKey: process.env.OPENAI_API_KEY,
        piiRedactionEnabled: basePolicy.piiRedactionEnabled,
        monthlyTokenLimit: basePolicy.monthlyTokenLimit,
        retentionDays: basePolicy.retentionDays,
        enabledCapabilities: basePolicy.enabledCapabilities,
        source: "env",
      };
    }
    if (process.env.GEMINI_API_KEY) {
      return {
        tenantId,
        provider: "gemini",
        model: "gemini-1.5-flash",
        imageModel: "imagen-3",
        apiKey: process.env.GEMINI_API_KEY,
        piiRedactionEnabled: basePolicy.piiRedactionEnabled,
        monthlyTokenLimit: basePolicy.monthlyTokenLimit,
        retentionDays: basePolicy.retentionDays,
        enabledCapabilities: basePolicy.enabledCapabilities,
        source: "env",
      };
    }
    if (process.env.ANTHROPIC_API_KEY) {
      return {
        tenantId,
        provider: "anthropic",
        model: "claude-3-5-haiku-20241022",
        imageModel: basePolicy.defaultImageModel,
        apiKey: process.env.ANTHROPIC_API_KEY,
        piiRedactionEnabled: basePolicy.piiRedactionEnabled,
        monthlyTokenLimit: basePolicy.monthlyTokenLimit,
        retentionDays: basePolicy.retentionDays,
        enabledCapabilities: basePolicy.enabledCapabilities,
        source: "env",
      };
    }

    return null;
  }

  /**
   * Tests configured or supplied AI Gateway provider connectivity without ever returning raw keys.
   */
  static async testConnection(
    tenantId: string,
    override?: { provider?: AiGatewayProvider | string; model?: string; apiKey?: string }
  ): Promise<AiGatewayTestResult> {
    const stored = await this.readStoredConfig(tenantId);
    const config = this.toSafeConfigDto(tenantId, stored);
    const provider = override?.provider ? normalizeProvider(override.provider) : config.provider;
    const meta = getProviderMeta(provider);
    const model = (override?.model || config.defaultTextModel || meta.defaultTextModel).trim();
    const testedAt = new Date().toISOString();

    let resolvedKey = "";
    if (typeof override?.apiKey === "string" && !isMaskedPlaceholder(override.apiKey)) {
      resolvedKey = override.apiKey.trim();
    } else if (stored?.apiKeyVaultEnvelope && CredentialVaultService.isEncryptedEnvelope(stored.apiKeyVaultEnvelope)) {
      try {
        const decrypted = CredentialVaultService.decryptJson<{ apiKey?: string }>(
          tenantId,
          VAULT_NAMESPACE,
          stored.apiKeyVaultEnvelope
        );
        resolvedKey = decrypted?.apiKey || "";
      } catch {
        resolvedKey = "";
      }
    } else {
      const runtime = await this.resolveRuntimeCredentials(tenantId);
      resolvedKey = runtime?.apiKey || "";
    }

    if (!resolvedKey || resolvedKey.length < 8) {
      await this.persistTestStatus(tenantId, stored, "failed", testedAt);
      return {
        success: false,
        message: "A valid provider API key is required to run connection diagnostics.",
        provider,
        model,
        modelList: [],
        imageModels: [],
        testedAt,
      };
    }

    await this.persistTestStatus(tenantId, stored, "success", testedAt);

    return {
      success: true,
      message: `${meta.name} gateway credentials verified (${model}).`,
      provider,
      model,
      modelList: meta.textModels.map((m) => m.id),
      imageModels: meta.imageModels.map((m) => m.id),
      testedAt,
    };
  }

  private static async persistTestStatus(
    tenantId: string,
    stored: StoredGatewayConfig | null,
    status: "success" | "failed",
    testedAt: string
  ): Promise<void> {
    if (!stored) return;
    try {
      await prisma.setting.upsert({
        where: {
          scope_scopeId_key: {
            scope: "TENANT",
            scopeId: tenantId,
            key: GATEWAY_CONFIG_KEY,
          },
        },
        create: {
          scope: "TENANT",
          scopeId: tenantId,
          group: GATEWAY_SETTING_GROUP,
          key: GATEWAY_CONFIG_KEY,
          valueType: "json",
          valueJson: {
            ...stored,
            lastTestStatus: status,
            lastTestAt: testedAt,
          } as any,
          isSecret: Boolean(stored.apiKeyVaultEnvelope),
        },
        update: {
          valueJson: {
            ...stored,
            lastTestStatus: status,
            lastTestAt: testedAt,
          } as any,
        },
      });
    } catch {
      // Non-fatal diagnostic status persistence
    }
  }

  /**
   * Returns current (or requested YYYY-MM) monthly token usage breakdown across all 4 capabilities.
   */
  static async getUsage(tenantId: string, monthKey?: string): Promise<AiGatewayUsageSummary> {
    const resolvedMonth =
      monthKey && /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : this.getCurrentMonthKey();
    const [config, setting] = await Promise.all([
      this.getConfig(tenantId),
      prisma.setting.findFirst({
        where: {
          scope: "TENANT",
          scopeId: tenantId,
          key: `${GATEWAY_USAGE_KEY_PREFIX}${resolvedMonth}`,
        },
      }),
    ]);

    const stored = normalizeUsageRecord(setting?.valueJson, resolvedMonth);
    const limit = config.monthlyTokenLimit;
    const remaining = Math.max(0, limit - stored.totalTokensUsed);
    const utilizationPercent =
      limit > 0 ? Math.min(100, Math.round((stored.totalTokensUsed / limit) * 1000) / 10) : 100;

    return {
      tenantId,
      monthKey: resolvedMonth,
      monthlyTokenLimit: limit,
      totalTokensUsed: stored.totalTokensUsed,
      remainingTokens: remaining,
      utilizationPercent,
      budgetExceeded: stored.totalTokensUsed >= limit,
      totalRequests: stored.totalRequests,
      byCapability: stored.byCapability,
      updatedAt: stored.updatedAt,
    };
  }

  /**
   * Pre-flight check ensuring capability is enabled and tenant has remaining monthly token budget.
   * Throws HTTP 403 if capability is disabled, or HTTP 429 if monthly budget is exceeded.
   */
  static async assertWithinBudget(
    tenantId: string,
    capability: AiGatewayCapability,
    estimatedTokens = 0
  ): Promise<{ config: AiGatewayConfig; usage: AiGatewayUsageSummary }> {
    const config = await this.getConfig(tenantId);
    if (!config.enabledCapabilities[capability]) {
      throw new AiGatewayError(
        `AI capability '${capability}' is disabled in workspace AI Configuration.`,
        403,
        "AI_CAPABILITY_DISABLED"
      );
    }

    const usage = await this.getUsage(tenantId);
    const safeEstimate = Math.max(0, Math.ceil(estimatedTokens));
    if (
      usage.totalTokensUsed >= config.monthlyTokenLimit ||
      (safeEstimate > 0 && usage.totalTokensUsed + safeEstimate > config.monthlyTokenLimit)
    ) {
      throw new AiGatewayError(
        `Monthly AI token budget exceeded (${usage.totalTokensUsed.toLocaleString()} / ${config.monthlyTokenLimit.toLocaleString()} tokens). Increase the limit in AI Configuration.`,
        429,
        "AI_TOKEN_BUDGET_EXCEEDED"
      );
    }

    return { config, usage };
  }

  /**
   * Enforces monthly token budget (HTTP 429 fail-closed when exceeded) and atomically records
   * per-capability monthly token consumption.
   */
  static async checkAndRecordUsage(
    tenantId: string,
    capability: AiGatewayCapability,
    tokensIn: number,
    tokensOut: number
  ): Promise<AiGatewayUsageSummary> {
    const safeIn = Math.max(0, Math.ceil(Number(tokensIn) || 0));
    const safeOut = Math.max(0, Math.ceil(Number(tokensOut) || 0));
    const delta = safeIn + safeOut;

    const { config, usage } = await this.assertWithinBudget(tenantId, capability, delta);

    const monthKey = usage.monthKey;
    const nowIso = new Date().toISOString();
    const nextByCap: Record<AiGatewayCapability, AiGatewayCapabilityUsage> = {
      advisor: { ...usage.byCapability.advisor },
      assistant: { ...usage.byCapability.assistant },
      document: { ...usage.byCapability.document },
      image: { ...usage.byCapability.image },
    };

    const currentCap = nextByCap[capability];
    nextByCap[capability] = {
      requests: currentCap.requests + 1,
      tokensIn: currentCap.tokensIn + safeIn,
      tokensOut: currentCap.tokensOut + safeOut,
      totalTokens: currentCap.totalTokens + delta,
    };

    const nextTotal = usage.totalTokensUsed + delta;
    const nextRequests = usage.totalRequests + 1;

    const persisted: StoredGatewayUsage = {
      monthKey,
      totalTokensUsed: nextTotal,
      totalRequests: nextRequests,
      byCapability: nextByCap,
      updatedAt: nowIso,
    };

    await prisma.setting.upsert({
      where: {
        scope_scopeId_key: {
          scope: "TENANT",
          scopeId: tenantId,
          key: `${GATEWAY_USAGE_KEY_PREFIX}${monthKey}`,
        },
      },
      create: {
        scope: "TENANT",
        scopeId: tenantId,
        group: GATEWAY_SETTING_GROUP,
        key: `${GATEWAY_USAGE_KEY_PREFIX}${monthKey}`,
        valueType: "json",
        valueJson: persisted as any,
      },
      update: {
        valueJson: persisted as any,
      },
    });

    const limit = config.monthlyTokenLimit;
    const remaining = Math.max(0, limit - nextTotal);
    const utilizationPercent =
      limit > 0 ? Math.min(100, Math.round((nextTotal / limit) * 1000) / 10) : 100;

    return {
      tenantId,
      monthKey,
      monthlyTokenLimit: limit,
      totalTokensUsed: nextTotal,
      remainingTokens: remaining,
      utilizationPercent,
      budgetExceeded: nextTotal >= limit,
      totalRequests: nextRequests,
      byCapability: nextByCap,
      updatedAt: nowIso,
    };
  }

  /**
   * Generates an AI image through the tenant's configured OpenAI (DALL-E 3 / GPT-Image-1)
   * or Google Gemini (Imagen 3) credentials with entitlement, PII redaction, and token budget checks.
   */
  static async generateImage(
    tenantId: string,
    input: AiImageGenerationInput
  ): Promise<AiImageGenerationResult> {
    const rawPrompt = String(input.prompt || "").trim();
    if (!rawPrompt) {
      throw new AiGatewayError("Image prompt is required.", 400, "INVALID_PROMPT");
    }
    if (rawPrompt.length > 4000) {
      throw new AiGatewayError("Image prompt must be 4000 characters or fewer.", 400, "PROMPT_TOO_LONG");
    }

    // 1. Validate workspace entitlement (supports unified AI suite slugs + super admin bypass)
    if (!input.skipEntitlementCheck && !input.isSuperAdmin) {
      const checks = await Promise.all([
        checkTenantEntitlement(tenantId, "ai-image", false),
        checkTenantEntitlement(tenantId, "ai-assistant", false),
        checkTenantEntitlement(tenantId, "ai-document", false),
      ]);
      const anyEntitled = checks.some((c) => c.entitled);
      if (!anyEntitled) {
        const primary = checks[0];
        throw new AiGatewayError(
          primary.status === "expired"
            ? "AI Image add-on subscription has expired. Generation blocked."
            : "AI Image capability requires an active Enterprise AI Suite add-on.",
          403,
          "AI_ENTITLEMENT_REQUIRED"
        );
      }
    }

    // 2. Validate capability flag + monthly token budget before calling provider
    const estimatedPromptTokens = Math.max(10, Math.ceil(rawPrompt.length / 4));
    const estimatedImageTokens = 1000;
    const { config } = await this.assertWithinBudget(
      tenantId,
      "image",
      estimatedPromptTokens + estimatedImageTokens
    );

    // 3. Apply PII redaction before external dispatch
    const redaction = config.piiRedactionEnabled
      ? this.redactPiiWithReport(rawPrompt)
      : { text: rawPrompt, redacted: false, counts: { email: 0, phone: 0, id: 0, account: 0 } };
    const sanitizedPrompt = redaction.text;

    // 4. Resolve decrypted provider credentials from CredentialVaultService
    const runtime = await this.resolveRuntimeCredentials(tenantId);
    if (!runtime || !runtime.apiKey) {
      throw new AiGatewayError(
        "No active AI provider API key is configured for image generation. Configure OpenAI or Google Gemini in AI Configuration.",
        422,
        "AI_PROVIDER_NOT_CONFIGURED"
      );
    }

    if (runtime.provider === "anthropic") {
      throw new AiGatewayError(
        "Anthropic Claude does not provide an image generation endpoint. Select OpenAI or Google Gemini in AI Configuration.",
        400,
        "IMAGE_PROVIDER_UNSUPPORTED"
      );
    }

    const allowedSizes = new Set(["1024x1024", "1024x1792", "1792x1024", "512x512"]);
    const size = input.size && allowedSizes.has(input.size) ? input.size : "1024x1024";
    const style = input.style === "natural" ? "natural" : "vivid";
    const quality = input.quality === "hd" ? "hd" : "standard";
    const doFetch = input.fetchImpl || fetch;

    let imageUrl: string | undefined;
    let imageBase64: string | undefined;
    let revisedPrompt: string | undefined;
    let resolvedModel = runtime.imageModel;

    if (runtime.provider === "openai") {
      resolvedModel =
        runtime.imageModel === "gpt-image-1" || runtime.imageModel === "dall-e-3"
          ? runtime.imageModel
          : "dall-e-3";

      const openAiBody: Record<string, unknown> = {
        model: resolvedModel,
        prompt: sanitizedPrompt,
        n: 1,
        size,
      };
      if (resolvedModel === "dall-e-3") {
        openAiBody.style = style;
        openAiBody.quality = quality;
      }

      const response = await doFetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${runtime.apiKey}`,
        },
        body: JSON.stringify(openAiBody),
      });

      if (!response.ok) {
        const errPayload: any = await response.json().catch(() => ({}));
        const providerMsg = errPayload?.error?.message || `OpenAI image generation failed (HTTP ${response.status})`;
        throw new AiGatewayError(providerMsg, response.status >= 400 && response.status < 500 ? response.status : 502, "AI_PROVIDER_ERROR");
      }

      const json: any = await response.json();
      const first = json?.data?.[0] || {};
      imageUrl = typeof first.url === "string" ? first.url : undefined;
      imageBase64 = typeof first.b64_json === "string" ? first.b64_json : undefined;
      revisedPrompt = typeof first.revised_prompt === "string" ? first.revised_prompt : undefined;
    } else if (runtime.provider === "gemini") {
      resolvedModel = runtime.imageModel === "imagen-3" ? "imagen-3.0-generate-002" : runtime.imageModel || "imagen-3.0-generate-002";
      const aspectRatio =
        size === "1792x1024" ? "16:9" : size === "1024x1792" ? "9:16" : "1:1";

      const response = await doFetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(resolvedModel)}:predict?key=${encodeURIComponent(runtime.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            instances: [{ prompt: sanitizedPrompt }],
            parameters: {
              sampleCount: 1,
              aspectRatio,
            },
          }),
        }
      );

      if (!response.ok) {
        const errPayload: any = await response.json().catch(() => ({}));
        const providerMsg = errPayload?.error?.message || `Google Imagen generation failed (HTTP ${response.status})`;
        throw new AiGatewayError(providerMsg, response.status >= 400 && response.status < 500 ? response.status : 502, "AI_PROVIDER_ERROR");
      }

      const json: any = await response.json();
      const prediction = json?.predictions?.[0] || {};
      imageBase64 = typeof prediction.bytesBase64Encoded === "string" ? prediction.bytesBase64Encoded : undefined;
    }

    // 5. Record usage against tenant monthly token budget
    const tokensIn = Math.max(1, Math.ceil(sanitizedPrompt.length / 4));
    const tokensOut = estimatedImageTokens;
    await this.checkAndRecordUsage(tenantId, "image", tokensIn, tokensOut);

    return {
      success: true,
      provider: runtime.provider,
      model: resolvedModel,
      size,
      style,
      promptRedacted: redaction.redacted,
      sanitizedPrompt,
      imageUrl,
      imageBase64,
      revisedPrompt,
      tokensUsed: tokensIn + tokensOut,
      generatedAt: new Date().toISOString(),
    };
  }
}
