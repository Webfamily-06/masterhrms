"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.googleLeadsRouter = void 0;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const google_leads_service_1 = require("../services/google-leads.service");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_1 = require("../lib/tenant");
const prisma_1 = require("../prisma");
const settings_service_1 = require("../services/settings/settings.service");
const db = prisma_1.rawPrisma || prisma_1.prisma;
exports.googleLeadsRouter = (0, express_1.Router)();
function timingSafeEqualKey(a, b) {
    if (!a || !b)
        return false;
    const ba = Buffer.from(a, "utf8");
    const bb = Buffer.from(b, "utf8");
    if (ba.length !== bb.length)
        return false;
    return crypto_1.default.timingSafeEqual(ba, bb);
}
async function resolveTenantGoogleLeadsKey(tenantId) {
    // 1. Check tenant Setting rows in google_leads group
    try {
        const setting = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "google_leads",
                key: { in: ["google_key", "webhook_key", "google_leads.webhook_key"] },
            },
            select: { valueJson: true },
        });
        const raw = typeof setting?.valueJson === "string"
            ? setting.valueJson
            : setting?.valueJson?.google_key ||
                setting?.valueJson?.webhookKey ||
                setting?.valueJson?.key;
        if (typeof raw === "string" && raw.trim()) {
            return raw.trim();
        }
    }
    catch {
        // Fall through
    }
    // 2. Check SettingsService encrypted/decrypted group
    try {
        const grp = await settings_service_1.SettingsService.getGroup("TENANT", tenantId, "google_leads", {
            decryptSecrets: true,
            noFallback: true,
        });
        const vals = grp?.values || {};
        const candidate = vals["google_leads.google_key"] ||
            vals["google_leads.webhook_key"] ||
            vals["google_key"] ||
            vals["webhook_key"];
        if (typeof candidate === "string" && candidate.trim() && !candidate.includes("••••")) {
            return candidate.trim();
        }
    }
    catch {
        // Fall through
    }
    return String(process.env.GOOGLE_LEADS_WEBHOOK_KEY || "").trim();
}
/**
 * POST /api/google-leads/webhook/:tenantId
 * Webhook endpoint for Google Ads Lead Form webhook delivery (fail-closed google_key check)
 */
exports.googleLeadsRouter.post("/webhook/:tenantId", async (req, res) => {
    try {
        const { tenantId } = req.params;
        const payload = req.body;
        if (!tenantId || !payload || !payload.leadId) {
            return res.status(400).json({ error: "Invalid Google lead form payload: missing leadId" });
        }
        const expectedKey = await resolveTenantGoogleLeadsKey(tenantId);
        if (!expectedKey) {
            return res.status(503).json({
                error: "Google Ads Lead Form webhook key is not configured for this workspace.",
                code: "GOOGLE_LEADS_KEY_NOT_CONFIGURED",
            });
        }
        const providedKey = String(payload.google_key ||
            payload.googleKey ||
            req.headers["x-google-key"] ||
            req.query.google_key ||
            "").trim();
        if (!timingSafeEqualKey(providedKey, expectedKey)) {
            return res.status(401).json({
                error: "Invalid or missing Google Ads webhook key.",
                code: "INVALID_GOOGLE_KEY",
            });
        }
        const result = await google_leads_service_1.GoogleLeadsService.ingestLead(tenantId, payload);
        return res.status(200).json(result);
    }
    catch (err) {
        console.error("[google-leads:webhook] error:", err);
        return res.status(500).json({ error: err.message || "Failed to ingest Google lead." });
    }
});
exports.googleLeadsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("crm"));
/**
 * GET /api/google-leads
 * List ingested leads for tenant
 */
exports.googleLeadsRouter.get("/", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const leads = await google_leads_service_1.GoogleLeadsService.listLeads(tenantId);
        return res.json({ leads, total: leads.length });
    }
    catch (err) {
        console.error("[google-leads:list] error:", err);
        return res.status(500).json({ error: err.message || "Failed to load Google leads." });
    }
});
