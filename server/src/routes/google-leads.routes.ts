import { Router, Request, Response } from "express";
import crypto from "crypto";
import { GoogleLeadsService } from "../services/google-leads.service";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireCoreModule } from "../middleware/entitlements";
import { resolveTenantId } from "../lib/tenant";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { SettingsService } from "../services/settings/settings.service";

const db = rawPrisma || proxiedPrisma;
export const googleLeadsRouter = Router();

function timingSafeEqualKey(a: string, b: string): boolean {
  if (!a || !b) return false;
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

async function resolveTenantGoogleLeadsKey(tenantId: string): Promise<string> {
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
    const raw =
      typeof setting?.valueJson === "string"
        ? setting.valueJson
        : (setting?.valueJson as any)?.google_key ||
          (setting?.valueJson as any)?.webhookKey ||
          (setting?.valueJson as any)?.key;
    if (typeof raw === "string" && raw.trim()) {
      return raw.trim();
    }
  } catch {
    // Fall through
  }

  // 2. Check SettingsService encrypted/decrypted group
  try {
    const grp = await SettingsService.getGroup("TENANT", tenantId, "google_leads", {
      decryptSecrets: true,
      noFallback: true,
    });
    const vals = grp?.values || {};
    const candidate =
      vals["google_leads.google_key"] ||
      vals["google_leads.webhook_key"] ||
      vals["google_key"] ||
      vals["webhook_key"];
    if (typeof candidate === "string" && candidate.trim() && !candidate.includes("••••")) {
      return candidate.trim();
    }
  } catch {
    // Fall through
  }

  return String(process.env.GOOGLE_LEADS_WEBHOOK_KEY || "").trim();
}

/**
 * POST /api/google-leads/webhook/:tenantId
 * Webhook endpoint for Google Ads Lead Form webhook delivery (fail-closed google_key check)
 */
googleLeadsRouter.post("/webhook/:tenantId", async (req: Request, res: Response) => {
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

    const providedKey = String(
      payload.google_key ||
        payload.googleKey ||
        req.headers["x-google-key"] ||
        req.query.google_key ||
        ""
    ).trim();

    if (!timingSafeEqualKey(providedKey, expectedKey)) {
      return res.status(401).json({
        error: "Invalid or missing Google Ads webhook key.",
        code: "INVALID_GOOGLE_KEY",
      });
    }

    const result = await GoogleLeadsService.ingestLead(tenantId, payload);
    return res.status(200).json(result);
  } catch (err: any) {
    console.error("[google-leads:webhook] error:", err);
    return res.status(500).json({ error: err.message || "Failed to ingest Google lead." });
  }
});

googleLeadsRouter.use(requireAuth, resolveTenantContext as any, requireCoreModule("crm") as any);

/**
 * GET /api/google-leads
 * List ingested leads for tenant
 */
googleLeadsRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const leads = await GoogleLeadsService.listLeads(tenantId);
    return res.json({ leads, total: leads.length });
  } catch (err: any) {
    console.error("[google-leads:list] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load Google leads." });
  }
});
