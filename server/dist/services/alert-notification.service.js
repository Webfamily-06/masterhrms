"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dispatchSlackNotification = dispatchSlackNotification;
exports.dispatchTelegramNotification = dispatchTelegramNotification;
exports.notifySaleCompleted = notifySaleCompleted;
exports.notifyLowStock = notifyLowStock;
exports.getAlertConfig = getAlertConfig;
exports.updateAlertConfig = updateAlertConfig;
exports.getAlertHistory = getAlertHistory;
const ssrf_guard_service_1 = require("./security/ssrf-guard.service");
function createDefaultAlertConfig() {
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
const tenantAlertConfigs = new Map();
const tenantAlertHistories = new Map();
function requireScopeTenantId(tenantId) {
    const cleaned = String(tenantId || "").trim();
    if (!cleaned) {
        throw new Error("tenantId is required for alert configuration and history isolation.");
    }
    return cleaned;
}
function appendTenantAlertLog(tenantId, entry) {
    const scope = requireScopeTenantId(tenantId);
    const list = tenantAlertHistories.get(scope) || [];
    list.unshift(entry);
    if (list.length > 50)
        list.pop();
    tenantAlertHistories.set(scope, list);
}
async function dispatchSlackNotification(tenantId, text, blocks) {
    const scope = requireScopeTenantId(tenantId);
    const config = getAlertConfig(scope);
    if (!config.slack.enabled)
        return;
    try {
        if (config.slack.webhookUrl && !config.slack.webhookUrl.includes("XXXXXX")) {
            const safe = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(config.slack.webhookUrl, {
                allowHttpInDev: false,
            });
            await fetch(safe.url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text, blocks }),
                redirect: "error",
            });
        }
        appendTenantAlertLog(scope, {
            id: "alt-" + Date.now() + "-" + Math.random().toString(36).substring(7),
            tenantId: scope,
            channel: "Slack",
            type: "high_value_sale",
            title: "Slack Notification",
            message: text,
            timestamp: new Date().toISOString(),
            status: !config.slack.webhookUrl || config.slack.webhookUrl.includes("XXXXXX") ? "simulated" : "dispatched",
        });
    }
    catch (err) {
        console.error("Slack alert error:", err);
    }
}
async function dispatchTelegramNotification(tenantId, text) {
    const scope = requireScopeTenantId(tenantId);
    const config = getAlertConfig(scope);
    if (!config.telegram.enabled)
        return;
    try {
        if (config.telegram.botToken && !config.telegram.botToken.includes("...")) {
            const token = String(config.telegram.botToken).trim();
            if (!/^[0-9A-Za-z:_-]{10,128}$/.test(token)) {
                throw new Error("Invalid Telegram bot token format");
            }
            const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`;
            await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ chat_id: config.telegram.chatId, text, parse_mode: "HTML" }),
                redirect: "error",
            });
        }
        appendTenantAlertLog(scope, {
            id: "alt-" + Date.now() + "-" + Math.random().toString(36).substring(7),
            tenantId: scope,
            channel: "Telegram",
            type: "high_value_sale",
            title: "Telegram Alert",
            message: text,
            timestamp: new Date().toISOString(),
            status: !config.telegram.botToken || config.telegram.botToken.includes("...") ? "simulated" : "dispatched",
        });
    }
    catch (err) {
        console.error("Telegram alert error:", err);
    }
}
async function notifySaleCompleted(tenantId, sale) {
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
async function notifyLowStock(tenantId, item) {
    const scope = requireScopeTenantId(tenantId);
    const msg = ` <b>LOW STOCK ALERT</b>: Product <b>${item.name}</b> (SKU: <code>${item.sku}</code>)
Current Quantity: <b>${item.quantity}</b> (Threshold: ${item.threshold})
Please trigger an inventory replenishment purchase order.`;
    await dispatchSlackNotification(scope, msg);
    await dispatchTelegramNotification(scope, msg);
}
function getAlertConfig(tenantId) {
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
async function updateAlertConfig(tenantId, update) {
    const scope = requireScopeTenantId(tenantId);
    const current = tenantAlertConfigs.get(scope) || createDefaultAlertConfig();
    const rawWebhook = update?.slack?.webhookUrl;
    let validatedWebhookUrl = current.slack.webhookUrl;
    if (rawWebhook !== undefined) {
        const trimmed = String(rawWebhook || "").trim();
        if (!trimmed) {
            validatedWebhookUrl = "";
        }
        else {
            const safe = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(trimmed, {
                allowHttpInDev: false,
            });
            validatedWebhookUrl = safe.url;
        }
    }
    const next = {
        slack: { ...current.slack, ...(update?.slack || {}), webhookUrl: validatedWebhookUrl },
        telegram: { ...current.telegram, ...(update?.telegram || {}) },
    };
    tenantAlertConfigs.set(scope, next);
    return {
        slack: { ...next.slack },
        telegram: { ...next.telegram },
    };
}
function getAlertHistory(tenantId) {
    const scope = requireScopeTenantId(tenantId);
    return [...(tenantAlertHistories.get(scope) || [])];
}
