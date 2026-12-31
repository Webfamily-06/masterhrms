/**
 * Shared Platform Settings Secret Redaction & Sanitization Utility
 *
 * Ensures plaintext credentials are NEVER returned from legacy CmsPage("system-platform-settings")
 * endpoints and NEVER written back into CmsPage JSON (encrypted credentials live exclusively in
 * `SettingsService` / `SettingSecret`).
 */

export const PLATFORM_SETTINGS_SENSITIVE_KEYS = new Set<string>([
  "smtpPass",
  "smtpPassword",
  "smtp_password",
  "razorpayKeySecret",
  "razorpayWebhookSecret",
  "razorpay_key_secret",
  "stripeSecretKey",
  "stripeWebhookSecret",
  "stripe_secret_key",
  "paypalSecret",
  "paypalClientSecret",
  "paypal_secret",
  "pusherSecret",
  "pusher_secret",
  "firebaseServiceAccountJson",
  "firebase_service_account_json",
  "recaptchaSecretKey",
  "turnstileSecretKey",
  "googleClientSecret",
  "applePrivateKey",
  "linkedinClientSecret",
  "facebookAppSecret",
  "twilioAuthToken",
  "msg91AuthKey",
  "whatsappAccessToken",
  "whatsappAppSecret",
  "r2SecretAccessKey",
  "r2CfApiToken",
  "awsSecretAccessKey",
  "gcsPrivateKey",
  "aiApiKey",
  "apiKey",
  "apiToken",
  "accessToken",
  "authToken",
  "secret",
  "botToken",
  "webhookSecret",
  "openaiKey",
  "openaiApiKey",
  "geminiKey",
  "geminiApiKey",
  "claudeKey",
  "claudeApiKey",
  "anthropicKey",
  "anthropicApiKey",
  "openrouterKey",
  "openrouterApiKey",
  "groqKey",
  "groqApiKey",
  "deepseekKey",
  "deepseekApiKey",
  "turnCredential",
]);

const SENSITIVE_KEY_PATTERN =
  /(?:pass(?:word)?|secret|token|private[_-]?key|service[_-]?account[_-]?json|api[_-]?key|auth[_-]?key|credential|(?:openai|gemini|claude|anthropic|groq|deepseek|openrouter)[_-]?key)/i;

const PLACEHOLDER_SECRET_PATTERN = /^(?:•+|\*+|\[REDACTED\]|6Ld_sec_x+|6Ld_x+)$/i;

export function isSensitivePlatformSettingKey(key: string): boolean {
  if (!key) return false;
  if (PLATFORM_SETTINGS_SENSITIVE_KEYS.has(key)) return true;
  // Explicit allowlist of non-secret public identifiers that contain "key"
  if (
    key === "pusherKey" ||
    key === "recaptchaSiteKey" ||
    key === "turnstileSiteKey" ||
    key === "razorpayKeyId" ||
    key === "appleKeyId" ||
    key === "firebaseVapidKey" ||
    key === "firebaseApiKey"
  ) {
    return false;
  }
  return SENSITIVE_KEY_PATTERN.test(key);
}

export function isPlaceholderSecretValue(val: unknown): boolean {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  if (!trimmed) return true;
  return trimmed.includes("••••") || PLACEHOLDER_SECRET_PATTERN.test(trimmed);
}

/**
 * Redacts every sensitive key in a platform-settings object before returning it over HTTP.
 * Non-empty secrets become `"[REDACTED]"` (and a boolean `<key>Configured` indicator is safe).
 */
export function redactPlatformSettingsContent<T extends Record<string, any>>(content: T | null | undefined): Record<string, any> {
  if (!content || typeof content !== "object" || Array.isArray(content)) {
    return {};
  }
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(content)) {
    if (isSensitivePlatformSettingKey(k)) {
      if (typeof v === "string" && v.trim().length > 0 && !isPlaceholderSecretValue(v)) {
        out[k] = "[REDACTED]";
      } else if (v && typeof v === "object") {
        out[k] = "[REDACTED]";
      } else {
        out[k] = "";
      }
    } else if (Array.isArray(v)) {
      out[k] = v.map((item) =>
        item && typeof item === "object" && !Array.isArray(item)
          ? redactPlatformSettingsContent(item)
          : item
      );
    } else if (v && typeof v === "object") {
      out[k] = redactPlatformSettingsContent(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Strips all sensitive keys and placeholder values prior to persisting `CmsPage("system-platform-settings")`,
 * ensuring plaintext secrets are never mirrored into the CMS pages table.
 */
export function stripSecretsFromPlatformCmsContent(
  incoming: Record<string, any> | null | undefined,
  existing?: Record<string, any> | null
): Record<string, any> {
  const base: Record<string, any> = {};
  if (existing && typeof existing === "object" && !Array.isArray(existing)) {
    for (const [k, v] of Object.entries(existing)) {
      if (!isSensitivePlatformSettingKey(k)) {
        base[k] = v;
      }
    }
  }
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
    return base;
  }
  for (const [k, v] of Object.entries(incoming)) {
    if (isSensitivePlatformSettingKey(k)) {
      // Never persist plaintext secrets into CmsPage JSON
      continue;
    }
    if (typeof v === "string" && PLACEHOLDER_SECRET_PATTERN.test(v.trim())) {
      continue;
    }
    if (v && typeof v === "object" && !Array.isArray(v)) {
      base[k] = stripSecretsFromPlatformCmsContent(v, base[k]);
    } else {
      base[k] = v;
    }
  }
  return base;
}
