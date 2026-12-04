"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.superWhatsappTemplatesRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const whatsapp_platform_service_1 = require("../services/whatsapp-platform.service");
const whatsapp_template_service_1 = require("../services/whatsapp-template.service");
exports.superWhatsappTemplatesRouter = (0, express_1.Router)();
exports.superWhatsappTemplatesRouter.use(auth_1.requireAuth, auth_1.requireSuperAdmin);
/**
 * GET /api/super/whatsapp-templates
 */
exports.superWhatsappTemplatesRouter.get("/", async (_req, res) => {
    try {
        const [templates, gateway] = await Promise.all([
            whatsapp_template_service_1.WhatsAppTemplateService.listTemplates(),
            (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)(),
        ]);
        return res.json({
            success: true,
            templates,
            complianceById: Object.fromEntries(templates.map((t) => [t.id, (0, whatsapp_template_service_1.validateMetaTemplateCompliance)(t)])),
            gateway: {
                enabled: gateway.enabled,
                hasPhoneNumberId: Boolean(gateway.phoneNumberId),
                hasWabaId: Boolean(gateway.wabaId),
                hasAppId: Boolean(gateway.appId),
                hasAccessToken: Boolean(gateway.accessToken),
                wabaId: gateway.wabaId || "",
                phoneNumberId: gateway.phoneNumberId || "",
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load WhatsApp templates." });
    }
});
/**
 * PUT /api/super/whatsapp-templates
 */
exports.superWhatsappTemplatesRouter.put("/", async (req, res) => {
    try {
        const templates = req.body?.templates;
        if (!Array.isArray(templates) || templates.length === 0) {
            return res.status(400).json({ error: "A valid templates array is required." });
        }
        const saved = await whatsapp_template_service_1.WhatsAppTemplateService.saveTemplates(templates);
        return res.json({
            success: true,
            message: `Saved ${saved.length} WhatsApp template(s).`,
            templates: saved,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to save WhatsApp templates." });
    }
});
/**
 * POST /api/super/whatsapp-templates/:id/push-meta
 */
exports.superWhatsappTemplatesRouter.post("/:id/push-meta", async (req, res) => {
    try {
        const result = await whatsapp_template_service_1.WhatsAppTemplateService.pushTemplateToMeta(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(400).json({
            success: false,
            error: err?.message || "Failed to push template to Meta.",
        });
    }
});
/**
 * POST /api/super/whatsapp-templates/sync-meta
 */
exports.superWhatsappTemplatesRouter.post("/sync-meta", async (_req, res) => {
    try {
        const result = await whatsapp_template_service_1.WhatsAppTemplateService.syncTemplatesFromMeta();
        return res.json(result);
    }
    catch (err) {
        return res.status(400).json({
            success: false,
            error: err?.message || "Failed to sync template statuses from Meta.",
        });
    }
});
/**
 * POST /api/super/whatsapp-templates/:id/test
 */
exports.superWhatsappTemplatesRouter.post("/:id/test", async (req, res) => {
    try {
        const testPhone = String(req.body?.testPhone || "").trim();
        if (!testPhone) {
            return res.status(400).json({ success: false, error: "Recipient WhatsApp number (E.164 digits) is required." });
        }
        const result = await whatsapp_template_service_1.WhatsAppTemplateService.sendTestTemplate(req.params.id, testPhone);
        return res.json(result);
    }
    catch (err) {
        return res.status(400).json({
            success: false,
            error: err?.message || "Failed to send test WhatsApp template.",
        });
    }
});
/**
 * POST /api/super/whatsapp-templates/reset-all
 * Upgrades all 13 default templates to Meta Utility-compliant defaults (with PDF headers on billing/renewal invoices).
 */
exports.superWhatsappTemplatesRouter.post("/reset-all", async (_req, res) => {
    try {
        const updated = await whatsapp_template_service_1.WhatsAppTemplateService.resetAllToMetaCompliantDefaults();
        return res.json({
            success: true,
            message: `Upgraded all ${updated.length} platform templates to Meta Utility-compliant defaults (with PDF Invoice headers on billing & renewal templates).`,
            templates: updated,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to reset all templates." });
    }
});
/**
 * POST /api/super/whatsapp-templates/:id/reset
 */
exports.superWhatsappTemplatesRouter.post("/:id/reset", async (req, res) => {
    try {
        const def = whatsapp_template_service_1.DEFAULT_PLATFORM_WHATSAPP_TEMPLATES.find((d) => d.id === req.params.id);
        if (!def) {
            return res.status(404).json({ error: "Default template not found." });
        }
        const current = await whatsapp_template_service_1.WhatsAppTemplateService.listTemplates();
        const updated = current.map((t) => (t.id === req.params.id ? def : t));
        await whatsapp_template_service_1.WhatsAppTemplateService.saveTemplates(updated);
        return res.json({
            success: true,
            message: `Reset "${def.name}" back to system default.`,
            template: def,
            templates: updated,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to reset template." });
    }
});
