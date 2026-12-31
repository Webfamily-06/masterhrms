import { SsrfGuardService } from "./security/ssrf-guard.service";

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

// Strictly tenant-isolated in-memory stores (never shared across tenants, zero mock POS records)
const tenantAlertConfigs = new Map<string, AlertConfig>();
const tenantAlertHistories = new Map<string, AlertLog[]>();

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
  const config = getAlertConfig(scope);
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
  const config = getAlertConfig(scope);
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
  const config = getAlertConfig(scope);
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

export async function updateAlertConfig(tenantId: string, update: Partial<AlertConfig>): Promise<AlertConfig> {
  const scope = requireScopeTenantId(tenantId);
  const current = tenantAlertConfigs.get(scope) || createDefaultAlertConfig();
  const rawWebhook = update?.slack?.webhookUrl;
  let validatedWebhookUrl = current.slack.webhookUrl;
  if (rawWebhook !== undefined) {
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
  const next: AlertConfig = {
    slack: { ...current.slack, ...(update?.slack || {}), webhookUrl: validatedWebhookUrl },
    telegram: { ...current.telegram, ...(update?.telegram || {}) },
  };
  tenantAlertConfigs.set(scope, next);
  return {
    slack: { ...next.slack },
    telegram: { ...next.telegram },
  };
}

export function getAlertHistory(tenantId: string): AlertLog[] {
  const scope = requireScopeTenantId(tenantId);
  return [...(tenantAlertHistories.get(scope) || [])];
}
