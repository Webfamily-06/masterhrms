import { SsrfGuardService } from "./security/ssrf-guard.service";
import { encryptSecret, decryptSecret } from "./settings/settings.service";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";

const ALERT_CONFIG_SETTING_GROUP = "alert_notifications";
const ALERT_CONFIG_SETTING_KEY = "alerts.channels.config";

interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  authTag: string;
  keyVersion?: number;
}

export interface AlertConfig {
  slack: {
    enabled: boolean;
    webhookUrl: string;
    channelName: string;
    highValueThreshold: number; // e.g. 20000
    alertOnLowStock: boolean;
    alertOnRegisterClose: boolean;
  };
  telegram: {
    enabled: boolean;
    botToken: string;
    chatId: string;
    highValueThreshold: number;
    alertOnLowStock: boolean;
  };
}

export interface AlertLog {
  id: string;
  tenantId: string;
  channel: "Slack" | "Telegram" | "System";
  type: "high_value_sale" | "low_stock" | "register_close" | "test";
  title: string;
  message: string;
  timestamp: string;
  status: "dispatched" | "simulated" | "failed";
}

function createDefaultAlertConfig(): AlertConfig {
  return {
    slack: {
      enabled: false,
      webhookUrl: "",
      channelName: "#pos-sales-alerts",
      highValueThreshold: 20000,
      alertOnLowStock: true,
      alertOnRegisterClose: true,
    },
    telegram: {
      enabled: false,
      botToken: "",
      chatId: "",
      highValueThreshold: 20000,
      alertOnLowStock: true,
    },
  };
}

// Strictly tenant-isolated cache backed by persistent Tenant Setting storage (never shared across tenants)
const tenantAlertConfigs = new Map<string, AlertConfig>();
const tenantAlertConfigsLoaded = new Set<string>();
const tenantAlertHistories = new Map<string, AlertLog[]>();

function isMaskedAlertSecret(val: unknown): boolean {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  return trimmed.includes("••••") || trimmed === "[REDACTED]";
}

function tryDecryptField(enc: EncryptedPayload | null | undefined, legacyPlain?: unknown): string {
  if (enc && typeof enc === "object" && enc.ciphertext && enc.iv && enc.authTag) {
    try {
      return decryptSecret(enc.ciphertext, enc.iv, enc.authTag);
    } catch {
      return "";
    }
  }
  return typeof legacyPlain === "string" ? legacyPlain : "";
}

function tryEncryptField(plaintext: string): EncryptedPayload | null {
  const clean = String(plaintext || "").trim();
  if (!clean) return null;
  try {
    return encryptSecret(clean);
  } catch {
    return null;
  }
}

export function maskAlertConfig(config: AlertConfig): AlertConfig & {
  slack: AlertConfig["slack"] & { hasWebhookUrl: boolean };
  telegram: AlertConfig["telegram"] & { hasBotToken: boolean };
} {
  const hasWebhookUrl = Boolean(config.slack.webhookUrl && config.slack.webhookUrl.trim().length > 0);
  const hasBotToken = Boolean(config.telegram.botToken && config.telegram.botToken.trim().length > 0);
  return {
    slack: {
      ...config.slack,
      webhookUrl: hasWebhookUrl ? "••••••••••••••••" : "",
      hasWebhookUrl,
    },
    telegram: {
      ...config.telegram,
      botToken: hasBotToken ? "••••••••••••••••" : "",
      hasBotToken,
    },
  };
}

export async function loadAlertConfig(tenantId: string, forceReload = false): Promise<AlertConfig> {
  const scope = requireScopeTenantId(tenantId);
  if (!forceReload && tenantAlertConfigsLoaded.has(scope) && tenantAlertConfigs.has(scope)) {
    const cached = tenantAlertConfigs.get(scope)!;
    return { slack: { ...cached.slack }, telegram: { ...cached.telegram } };
  }

  const db = rawPrisma || proxiedPrisma;
  try {
    if (db?.setting && typeof db.setting.findFirst === "function") {
      const row = await db.setting.findFirst({
        where: {
          scope: "TENANT",
          scopeId: scope,
          group: ALERT_CONFIG_SETTING_GROUP,
          key: ALERT_CONFIG_SETTING_KEY,
        },
      });
      if (row?.valueJson && typeof row.valueJson === "object") {
        const stored = row.valueJson as any;
        const defaults = createDefaultAlertConfig();
        const slackStored = stored.slack || {};
        const telegramStored = stored.telegram || {};
        const hydrated: AlertConfig = {
          slack: {
            enabled: Boolean(slackStored.enabled),
            webhookUrl: tryDecryptField(slackStored.webhookUrlEnc, slackStored.webhookUrl),
            channelName: String(slackStored.channelName || defaults.slack.channelName),
            highValueThreshold: Number(slackStored.highValueThreshold ?? defaults.slack.highValueThreshold),
            alertOnLowStock: slackStored.alertOnLowStock !== undefined ? Boolean(slackStored.alertOnLowStock) : defaults.slack.alertOnLowStock,
            alertOnRegisterClose: slackStored.alertOnRegisterClose !== undefined ? Boolean(slackStored.alertOnRegisterClose) : defaults.slack.alertOnRegisterClose,
          },
          telegram: {
            enabled: Boolean(telegramStored.enabled),
            botToken: tryDecryptField(telegramStored.botTokenEnc, telegramStored.botToken),
            chatId: String(telegramStored.chatId || defaults.telegram.chatId),
            highValueThreshold: Number(telegramStored.highValueThreshold ?? defaults.telegram.highValueThreshold),
            alertOnLowStock: telegramStored.alertOnLowStock !== undefined ? Boolean(telegramStored.alertOnLowStock) : defaults.telegram.alertOnLowStock,
          },
        };
        tenantAlertConfigs.set(scope, hydrated);
        tenantAlertConfigsLoaded.add(scope);
        return { slack: { ...hydrated.slack }, telegram: { ...hydrated.telegram } };
      }
    }
  } catch (err) {
    console.warn("[AlertNotification] Could not load persisted alert config:", (err as any)?.message || err);
  }

  const existing = tenantAlertConfigs.get(scope);
  if (existing) {
    return { slack: { ...existing.slack }, telegram: { ...existing.telegram } };
  }
  const fresh = createDefaultAlertConfig();
  tenantAlertConfigs.set(scope, fresh);
  return { slack: { ...fresh.slack }, telegram: { ...fresh.telegram } };
}

function requireScopeTenantId(tenantId: string): string {
  const cleaned = String(tenantId || "").trim();
  if (!cleaned) {
    throw new Error("tenantId is required for alert configuration and history isolation.");
  }
  return cleaned;
}

function appendTenantAlertLog(tenantId: string, entry: AlertLog) {
  const scope = requireScopeTenantId(tenantId);
  const list = tenantAlertHistories.get(scope) || [];
  list.unshift(entry);
  if (list.length > 50) list.pop();
  tenantAlertHistories.set(scope, list);
}

export async function dispatchSlackNotification(tenantId: string, text: string, blocks?: any[]) {
  const scope = requireScopeTenantId(tenantId);
  const config = await loadAlertConfig(scope);
  if (!config.slack.enabled) return;
  try {
    const isSimulated = !config.slack.webhookUrl || config.slack.webhookUrl.includes("XXXXXX");
    let status: AlertLog["status"] = isSimulated ? "simulated" : "dispatched";
    let title = "Slack Notification";

    if (!isSimulated) {
      const safe = await SsrfGuardService.assertSafeOutboundUrl(config.slack.webhookUrl, {
        allowHttpInDev: false,
      });
      const res = await fetch(safe.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, blocks }),
        redirect: "error",
      });
      if (!res.ok) {
        status = "failed";
        title = `Slack Notification Failed (HTTP ${res.status})`;
        console.warn(`[AlertNotification] Slack webhook rejected with HTTP ${res.status}`);
      }
    }

    appendTenantAlertLog(scope, {
      id: "alt-" + Date.now() + "-" + Math.random().toString(36).substring(7),
      tenantId: scope,
      channel: "Slack",
      type: "high_value_sale",
      title,
      message: text,
      timestamp: new Date().toISOString(),
      status,
    });
  } catch (err: any) {
    console.error("Slack alert error:", err);
    appendTenantAlertLog(scope, {
      id: "alt-" + Date.now() + "-" + Math.random().toString(36).substring(7),
      tenantId: scope,
      channel: "Slack",
      type: "high_value_sale",
      title: "Slack Notification Failed",
      message: `${text} (Error: ${err?.message || "request_failed"})`,
      timestamp: new Date().toISOString(),
      status: "failed",
    });
  }
}

export async function dispatchTelegramNotification(tenantId: string, text: string) {
  const scope = requireScopeTenantId(tenantId);
  const config = await loadAlertConfig(scope);
  if (!config.telegram.enabled) return;
  try {
    const isSimulated = !config.telegram.botToken || config.telegram.botToken.includes("...");
    let status: AlertLog["status"] = isSimulated ? "simulated" : "dispatched";
    let title = "Telegram Alert";

    if (!isSimulated) {
      const token = String(config.telegram.botToken).trim();
      if (!/^[0-9A-Za-z:_-]{10,128}$/.test(token)) {
        throw new Error("Invalid Telegram bot token format");
      }
      const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: config.telegram.chatId, text, parse_mode: "HTML" }),
        redirect: "error",
      });
      if (!res.ok) {
        status = "failed";
        title = `Telegram Alert Failed (HTTP ${res.status})`;
        console.warn(`[AlertNotification] Telegram webhook rejected with HTTP ${res.status}`);
      }
    }

    appendTenantAlertLog(scope, {
      id: "alt-" + Date.now() + "-" + Math.random().toString(36).substring(7),
      tenantId: scope,
      channel: "Telegram",
      type: "high_value_sale",
      title,
      message: text,
      timestamp: new Date().toISOString(),
      status,
    });
  } catch (err: any) {
    console.error("Telegram alert error:", err);
    appendTenantAlertLog(scope, {
      id: "alt-" + Date.now() + "-" + Math.random().toString(36).substring(7),
      tenantId: scope,
      channel: "Telegram",
      type: "high_value_sale",
      title: "Telegram Alert Failed",
      message: `${text} (Error: ${err?.message || "request_failed"})`,
      timestamp: new Date().toISOString(),
      status: "failed",
    });
  }
}

export async function notifySaleCompleted(
  tenantId: string,
  sale: {
    receiptNo: string;
    total: number;
    customer?: string;
    cashier?: string;
    paymentMode?: string;
    itemsCount?: number;
  }
) {
  const scope = requireScopeTenantId(tenantId);
  const config = await loadAlertConfig(scope);
  const isHighValue = sale.total >= config.slack.highValueThreshold;
  const msg = ` <b>POS SALE COMPLETED</b>: Receipt <code>#${sale.receiptNo}</code>
Total: <b>₹${sale.total.toLocaleString("en-IN")}</b> | Mode: ${sale.paymentMode || "Cash"}
Customer: ${sale.customer || "Walk-in"} | Cashier: ${sale.cashier || "Staff"}${isHighValue ? " <b>[HIGH VALUE TRANSACTION]</b>" : ""}`;

  if (config.slack.enabled) {
    await dispatchSlackNotification(scope, msg);
  }
  if (config.telegram.enabled) {
    await dispatchTelegramNotification(scope, msg);
  }
}

export async function notifyLowStock(
  tenantId: string,
  item: { name: string; sku: string; quantity: number; threshold: number }
) {
  const scope = requireScopeTenantId(tenantId);
  const msg = ` <b>LOW STOCK ALERT</b>: Product <b>${item.name}</b> (SKU: <code>${item.sku}</code>)
Current Quantity: <b>${item.quantity}</b> (Threshold: ${item.threshold})
Please trigger an inventory replenishment purchase order.`;
  await dispatchSlackNotification(scope, msg);
  await dispatchTelegramNotification(scope, msg);
}

export function getAlertConfig(tenantId: string): AlertConfig {
  const scope = requireScopeTenantId(tenantId);
  const existing = tenantAlertConfigs.get(scope);
  if (existing) {
    return {
      slack: { ...existing.slack },
      telegram: { ...existing.telegram },
    };
  }
  const fresh = createDefaultAlertConfig();
  tenantAlertConfigs.set(scope, fresh);
  return {
    slack: { ...fresh.slack },
    telegram: { ...fresh.telegram },
  };
}

export async function updateAlertConfig(
  tenantId: string,
  update: Partial<AlertConfig>,
  actorId?: string | null
): Promise<AlertConfig> {
  const scope = requireScopeTenantId(tenantId);
  const current = tenantAlertConfigs.has(scope)
    ? tenantAlertConfigs.get(scope)!
    : await loadAlertConfig(scope);

  const rawWebhook = update?.slack?.webhookUrl;
  let validatedWebhookUrl = current.slack.webhookUrl;
  if (rawWebhook !== undefined && !isMaskedAlertSecret(rawWebhook)) {
    const trimmed = String(rawWebhook || "").trim();
    if (!trimmed) {
      validatedWebhookUrl = "";
    } else {
      const safe = await SsrfGuardService.assertSafeOutboundUrl(trimmed, {
        allowHttpInDev: false,
      });
      validatedWebhookUrl = safe.url;
    }
  }

  const rawBotToken = update?.telegram?.botToken;
  let nextBotToken = current.telegram.botToken;
  if (rawBotToken !== undefined && !isMaskedAlertSecret(rawBotToken)) {
    nextBotToken = String(rawBotToken || "").trim();
  }

  const next: AlertConfig = {
    slack: {
      ...current.slack,
      ...(update?.slack || {}),
      webhookUrl: validatedWebhookUrl,
    },
    telegram: {
      ...current.telegram,
      ...(update?.telegram || {}),
      botToken: nextBotToken,
    },
  };

  // Persist to Tenant Setting with AES-256-GCM encrypted webhookUrl & botToken (never plaintext secrets in DB)
  const db = rawPrisma || proxiedPrisma;
  try {
    if (db?.setting && typeof db.setting.findFirst === "function") {
      const persistedPayload = {
        slack: {
          enabled: next.slack.enabled,
          channelName: next.slack.channelName,
          highValueThreshold: next.slack.highValueThreshold,
          alertOnLowStock: next.slack.alertOnLowStock,
          alertOnRegisterClose: next.slack.alertOnRegisterClose,
          webhookUrlEnc: tryEncryptField(next.slack.webhookUrl),
        },
        telegram: {
          enabled: next.telegram.enabled,
          chatId: next.telegram.chatId,
          highValueThreshold: next.telegram.highValueThreshold,
          alertOnLowStock: next.telegram.alertOnLowStock,
          botTokenEnc: tryEncryptField(next.telegram.botToken),
        },
      };

      const existingRow = await db.setting.findFirst({
        where: {
          scope: "TENANT",
          scopeId: scope,
          group: ALERT_CONFIG_SETTING_GROUP,
          key: ALERT_CONFIG_SETTING_KEY,
        },
      });
      if (existingRow && typeof db.setting.update === "function") {
        await db.setting.update({
          where: { id: existingRow.id },
          data: {
            valueJson: persistedPayload as any,
            updatedBy: actorId || null,
          },
        });
      } else if (typeof db.setting.create === "function") {
        await db.setting.create({
          data: {
            scope: "TENANT",
            scopeId: scope,
            group: ALERT_CONFIG_SETTING_GROUP,
            key: ALERT_CONFIG_SETTING_KEY,
            valueJson: persistedPayload as any,
            valueType: "json",
            isSecret: true,
            version: 1,
            updatedBy: actorId || null,
          },
        });
      }
    }
  } catch (persistErr) {
    console.warn("[AlertNotification] Could not persist alert config to Setting:", (persistErr as any)?.message || persistErr);
  }

  tenantAlertConfigs.set(scope, next);
  tenantAlertConfigsLoaded.add(scope);
  return {
    slack: { ...next.slack },
    telegram: { ...next.telegram },
  };
}

export function clearAlertConfigCacheForTest(tenantId?: string) {
  if (tenantId) {
    tenantAlertConfigs.delete(tenantId);
    tenantAlertConfigsLoaded.delete(tenantId);
  } else {
    tenantAlertConfigs.clear();
    tenantAlertConfigsLoaded.clear();
  }
}

export function getAlertHistory(tenantId: string): AlertLog[] {
  const scope = requireScopeTenantId(tenantId);
  return [...(tenantAlertHistories.get(scope) || [])];
}
