import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { getTenantDb } from "../context/tenant-context";
import { prisma, rawPrisma } from "../prisma";
import {
  WHATSAPP_MENU_TEXT,
  executeWhatsAppEssIntent,
  normalizeIndianPhoneDigits,
} from "../services/whatsapp-ess-engine.service";

const HR_WA_ROLES = [
  "super_admin",
  "tenant_admin",
  "company_admin",
  "hr_admin",
  "hr_manager",
  "hr",
];

function requireWaAdmin(req: AuthRequest, res: Response, next: any) {
  const roles = req.user?.roles || [];
  if (roles.some((r) => HR_WA_ROLES.includes(r))) return next();
  return res.status(403).json({ error: "Forbidden: HR or Tenant Admin role required." });
}

async function resolveCurrentEmployee(db: any, tenantId: string, req: AuthRequest) {
  const userId = req.user?.userId || (req.user as any)?.id;
  const email = req.user?.email;
  return db.employee.findFirst({
    where: {
      tenantId,
      OR: [...(userId ? [{ userId }] : []), ...(email ? [{ email }] : [])],
    },
    select: { id: true, employeeCode: true, firstName: true, lastName: true, phone: true, managerId: true },
  });
}

// =========================================================================
// HR WHATSAPP BOT CONSOLE & SIMULATOR (/api/hr/whatsapp-bot)
// =========================================================================

export const hrWhatsappBotRouter = Router();
hrWhatsappBotRouter.use(requireAuth, resolveTenantContext, requireAddon("whatsapp-ess-bot"), requireWaAdmin);

hrWhatsappBotRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();

    const [config, logs, employees] = await Promise.all([
      db.whatsAppBotConfig.findUnique({ where: { tenantId } }),
      db.whatsAppBotMessageLog.findMany({
        where: { tenantId },
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 80,
      }),
      db.employee.findMany({
        where: { tenantId, status: { not: "terminated" } },
        select: { id: true, employeeCode: true, firstName: true, lastName: true, phone: true, position: true },
        orderBy: { firstName: "asc" },
        take: 150,
      }),
    ]);

    const intentCounts: Record<string, number> = {};
    for (const l of logs as any[]) {
      intentCounts[l.parsedIntent] = (intentCounts[l.parsedIntent] || 0) + 1;
    }

    return res.json({
      config: config || {
        provider: "sandbox_whatsapp_v1",
        verifyToken: "masterhrms-wa-verify",
        isActive: true,
        displayPhone: "+91 90000 00000 (Sandbox)",
        enabledIntentsJson: {
          leave: true,
          attendance: true,
          payslip: true,
          form130: true,
          helpdesk: true,
          managerApprovals: true,
        },
        welcomeMessage: WHATSAPP_MENU_TEXT,
      },
      stats: {
        totalConversations: logs.length,
        processedCount: logs.filter((l: any) => l.executionStatus === "processed").length,
        leaveActions: logs.filter((l: any) => ["apply_leave", "manager_approve", "manager_reject"].includes(l.parsedIntent)).length,
        ticketsCreated: logs.filter((l: any) => l.parsedIntent === "create_ticket").length,
      },
      intentCounts,
      logs,
      employees,
      webhookUrlPath: "/api/public/whatsapp-ess/webhook",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load WhatsApp Bot console." });
  }
});

hrWhatsappBotRouter.put("/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const {
      provider = "sandbox_whatsapp_v1",
      phoneNumberId,
      businessAccountId,
      verifyToken = "masterhrms-wa-verify",
      displayPhone,
      isActive = true,
      enabledIntentsJson,
      welcomeMessage,
    } = req.body;

    const saved = await db.whatsAppBotConfig.upsert({
      where: { tenantId },
      create: {
        tenantId,
        provider,
        phoneNumberId: phoneNumberId || null,
        businessAccountId: businessAccountId || null,
        verifyToken,
        displayPhone: displayPhone || null,
        isActive: Boolean(isActive),
        enabledIntentsJson: enabledIntentsJson || null,
        welcomeMessage: welcomeMessage || WHATSAPP_MENU_TEXT,
      },
      update: {
        provider,
        phoneNumberId: phoneNumberId ?? undefined,
        businessAccountId: businessAccountId ?? undefined,
        verifyToken,
        displayPhone: displayPhone ?? undefined,
        isActive: Boolean(isActive),
        enabledIntentsJson: enabledIntentsJson ?? undefined,
        welcomeMessage: welcomeMessage ?? undefined,
      },
    });
    return res.json(saved);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to save WhatsApp Bot configuration." });
  }
});

hrWhatsappBotRouter.post("/simulate", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const { employeeId, message } = req.body;
    if (!employeeId || !message?.trim()) {
      return res.status(400).json({ error: "Employee and command message are required." });
    }

    const employee = await db.employee.findFirst({
      where: { id: employeeId, tenantId },
      select: { id: true, employeeCode: true, firstName: true, lastName: true, phone: true, managerId: true },
    });
    if (!employee) return res.status(404).json({ error: "Employee not found." });

    const result = await executeWhatsAppEssIntent({
      db,
      tenantId,
      employee,
      rawMessage: String(message).trim(),
      fromPhone: employee.phone || "+91-SANDBOX",
      channel: "sandbox",
    });

    return res.status(201).json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to simulate WhatsApp message." });
  }
});

// =========================================================================
// EMPLOYEE SELF-SERVICE WHATSAPP SANDBOX CHAT (/api/me/whatsapp-bot)
// =========================================================================

export const meWhatsappBotRouter = Router();
meWhatsappBotRouter.use(requireAuth, resolveTenantContext, requireAddon("whatsapp-ess-bot"));

meWhatsappBotRouter.get("/my-chat", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.json({ employee: null, logs: [], menuText: WHATSAPP_MENU_TEXT });

    const logs = await db.whatsAppBotMessageLog.findMany({
      where: { tenantId, employeeId: emp.id },
      orderBy: { createdAt: "desc" },
      take: 40,
    });
    return res.json({ employee: emp, logs: logs.reverse(), menuText: WHATSAPP_MENU_TEXT });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch WhatsApp assistant chat." });
  }
});

meWhatsappBotRouter.post("/send", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.status(404).json({ error: "Employee profile not found for your account." });

    const { message } = req.body;
    if (!message?.trim()) return res.status(400).json({ error: "Message is required." });

    const result = await executeWhatsAppEssIntent({
      db,
      tenantId,
      employee: emp,
      rawMessage: String(message).trim(),
      fromPhone: emp.phone || "+91-SELF-SANDBOX",
      channel: "sandbox",
    });
    return res.status(201).json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to process WhatsApp message." });
  }
});

// =========================================================================
// PUBLIC META CLOUD API / BSP WEBHOOK (/api/public/whatsapp-ess/webhook)
// =========================================================================

export const publicWhatsappWebhookRouter = Router();

publicWhatsappWebhookRouter.get("/webhook", async (req, res: Response) => {
  try {
    const mode = req.query["hub.mode"];
    const token = String(req.query["hub.verify_token"] || "");
    const challenge = req.query["hub.challenge"];

    if (mode !== "subscribe" || !challenge) {
      return res.status(400).json({ error: "Missing Meta webhook subscription verification parameters." });
    }

    const db = rawPrisma || prisma;
    const match = await db.whatsAppBotConfig.findFirst({ where: { verifyToken: token, isActive: true } });
    if (!match && token !== (process.env.WHATSAPP_VERIFY_TOKEN || "masterhrms-wa-verify")) {
      return res.status(403).send("Forbidden: Invalid verify_token");
    }

    return res.status(200).send(String(challenge));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

publicWhatsappWebhookRouter.post("/webhook", async (req, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    // Support both Meta Cloud API nested webhook format and flat BSP/Sandbox payloads
    const metaMsg = req.body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    const phoneNumberId = req.body?.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id;
    const fromPhone = String(metaMsg?.from || req.body?.from || "").trim();
    const text = String(metaMsg?.text?.body || req.body?.text || "").trim();

    if (!fromPhone || !text) {
      return res.status(200).json({ status: "ignored", reason: "No message payload present." });
    }

    let config = phoneNumberId
      ? await db.whatsAppBotConfig.findFirst({ where: { phoneNumberId, isActive: true } })
      : null;

    const normalized10 = normalizeIndianPhoneDigits(fromPhone);
    const candidateEmployees = await db.employee.findMany({
      where: {
        ...(config?.tenantId ? { tenantId: config.tenantId } : {}),
        status: { not: "terminated" },
        phone: { not: null },
      },
      select: { id: true, tenantId: true, employeeCode: true, firstName: true, lastName: true, phone: true, managerId: true },
      take: 500,
    });

    const employee = candidateEmployees.find(
      (e: any) => normalized10.length === 10 && normalizeIndianPhoneDigits(e.phone) === normalized10
    );

    if (!employee) {
      return res.status(200).json({
        status: "unmatched_phone",
        replyText: "Your WhatsApp number is not linked to an active employee profile in MasterHRMS.",
      });
    }

    const result = await executeWhatsAppEssIntent({
      db,
      tenantId: employee.tenantId,
      employee,
      rawMessage: text,
      fromPhone,
      channel: "meta_webhook",
    });

    return res.status(200).json({
      status: "ok",
      tenantId: employee.tenantId,
      employeeCode: employee.employeeCode,
      ...result,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "WhatsApp webhook execution failed." });
  }
});
