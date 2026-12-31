import { Router, Response } from "express";
import { z } from "zod";
import { requireAuth, requireSuperAdmin, AuthRequest } from "../middleware/auth";
import { superAuditMiddleware } from "../lib/super-audit";
import { resolveWhatsAppGatewayConfig } from "../services/whatsapp-platform.service";
import {
  DEFAULT_PLATFORM_WHATSAPP_TEMPLATES,
  PlatformWhatsAppTemplate,
  WhatsAppTemplateService,
  validateMetaTemplateCompliance,
} from "../services/whatsapp-template.service";

export const superWhatsappTemplatesRouter = Router();
superWhatsappTemplatesRouter.use(
  requireAuth,
  requireSuperAdmin,
  superAuditMiddleware("super_whatsapp_templates")
);

/**
 * GET /api/super/whatsapp-templates
 */
superWhatsappTemplatesRouter.get("/", async (_req: AuthRequest, res: Response) => {
  try {
    const [templates, gateway] = await Promise.all([
      WhatsAppTemplateService.listTemplates(),
      resolveWhatsAppGatewayConfig(),
    ]);

    return res.json({
      success: true,
      templates,
      complianceById: Object.fromEntries(
        templates.map((t) => [t.id, validateMetaTemplateCompliance(t)])
      ),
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
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load WhatsApp templates." });
  }
});

/**
 * PUT /api/super/whatsapp-templates
 */
const whatsappTemplateItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(200),
  metaTemplateName: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(80),
  eventKey: z.string().trim().max(120).optional().default(""),
  body: z.string().min(1).max(4096),
  variableKeys: z
    .array(z.string().trim().max(80))
    .max(30)
    .refine((arr) => !arr.some((k) => k.toLowerCase() === "password"), "Plaintext 'password' variable is prohibited in Meta WhatsApp templates.")
    .optional(),
}).passthrough();

const putWhatsappTemplatesSchema = z.object({
  templates: z.array(whatsappTemplateItemSchema).min(1).max(100),
});

superWhatsappTemplatesRouter.put("/", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = putWhatsappTemplatesSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid WhatsApp templates payload.",
        details: parsed.error.issues,
      });
    }
    const templates = parsed.data.templates as unknown as PlatformWhatsAppTemplate[];
    const saved = await WhatsAppTemplateService.saveTemplates(templates);
    return res.json({
      success: true,
      message: `Saved ${saved.length} WhatsApp template(s).`,
      templates: saved,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to save WhatsApp templates." });
  }
});

/**
 * POST /api/super/whatsapp-templates/:id/push-meta
 */
superWhatsappTemplatesRouter.post("/:id/push-meta", async (req: AuthRequest, res: Response) => {
  try {
    const result = await WhatsAppTemplateService.pushTemplateToMeta(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || "Failed to push template to Meta.",
    });
  }
});

/**
 * POST /api/super/whatsapp-templates/sync-meta
 */
superWhatsappTemplatesRouter.post("/sync-meta", async (_req: AuthRequest, res: Response) => {
  try {
    const result = await WhatsAppTemplateService.syncTemplatesFromMeta();
    return res.json(result);
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || "Failed to sync template statuses from Meta.",
    });
  }
});

/**
 * POST /api/super/whatsapp-templates/:id/test
 */
superWhatsappTemplatesRouter.post("/:id/test", async (req: AuthRequest, res: Response) => {
  try {
    const testPhone = String(req.body?.testPhone || "").trim();
    if (!testPhone) {
      return res.status(400).json({ success: false, error: "Recipient WhatsApp number (E.164 digits) is required." });
    }
    const result = await WhatsAppTemplateService.sendTestTemplate(req.params.id, testPhone);
    return res.json(result);
  } catch (err: any) {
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
superWhatsappTemplatesRouter.post("/reset-all", async (_req: AuthRequest, res: Response) => {
  try {
    const updated = await WhatsAppTemplateService.resetAllToMetaCompliantDefaults();
    return res.json({
      success: true,
      message: `Upgraded all ${updated.length} platform templates to Meta Utility-compliant defaults (with PDF Invoice headers on billing & renewal templates).`,
      templates: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to reset all templates." });
  }
});

/**
 * POST /api/super/whatsapp-templates/:id/reset
 */
superWhatsappTemplatesRouter.post("/:id/reset", async (req: AuthRequest, res: Response) => {
  try {
    const def = DEFAULT_PLATFORM_WHATSAPP_TEMPLATES.find((d) => d.id === req.params.id);
    if (!def) {
      return res.status(404).json({ error: "Default template not found." });
    }
    const current = await WhatsAppTemplateService.listTemplates();
    const updated = current.map((t) => (t.id === req.params.id ? def : t));
    await WhatsAppTemplateService.saveTemplates(updated);
    return res.json({
      success: true,
      message: `Reset "${def.name}" back to system default.`,
      template: def,
      templates: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to reset template." });
  }
});
