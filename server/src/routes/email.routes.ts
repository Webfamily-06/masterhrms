import { Router, Response } from "express";
import nodemailer from "nodemailer";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { getDynamicEmailConfig } from "../lib/email";
import { buildCleanEmailHtml, resolveAlignedSender, resolveHeloDomain } from "../lib/email-deliverability";
import { matchesPermissionCode } from "../lib/permission-matcher";
import { AuditService } from "../services/audit.service";

export const emailRouter = Router();

emailRouter.use(requireAuth, resolveTenantContext);

const EMAIL_ELEVATED_ROLES = new Set([
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "admin",
  "owner",
  "hr_admin",
  "hr_manager",
  "workspace admin",
  "tenant admin",
  "hr admin",
  "hr manager",
  "administrator",
]);

function hasMailSendPermission(req: AuthRequest): boolean {
  const user = req.user;
  if (!user) return false;
  const granted = (user.permissions || []).map((p) => String(p).toLowerCase().trim());
  const denied = (user.deniedPermissions || []).map((p) => String(p).toLowerCase().trim());
  const required = ["email.send", "mail.send", "communication.email.send", "hrm.manage"];
  if (denied.length > 0 && required.some((c) => matchesPermissionCode(c, denied))) {
    return false;
  }
  if (granted.length > 0 && required.some((c) => matchesPermissionCode(c, granted))) {
    return true;
  }
  const roles = [...(user.roles || []), String((user as any).workspaceRole || "")]
    .map((r) => String(r).toLowerCase().trim())
    .filter(Boolean);
  return roles.some((r) => EMAIL_ELEVATED_ROLES.has(r));
}

const SIMPLE_EMAIL_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

/**
 * GET /api/email/status
 * Check if outbound email gateway is configured for current tenant
 */
emailRouter.get("/status", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || null;
    const config = await getDynamicEmailConfig({ tenantId, scope: tenantId ? "TENANT" : "PLATFORM" });
    const isConfigured = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
    return res.json({
      configured: isConfigured,
      host: isConfigured ? config.smtpHost : null,
      fromEmail: isConfigured ? config.smtpFromEmail : null,
      provider: isConfigured ? "SMTP" : "UNCONFIGURED",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to check email status" });
  }
});

/**
 * POST /api/email/send
 * Real outbound email delivery using tenant-aware SMTP gateway
 */
emailRouter.post("/send", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || null;
    if (!hasMailSendPermission(req)) {
      return res.status(403).json({
        success: false,
        error: "Forbidden: Outbound mail delivery requires explicit mail-send permission.",
        code: "MAIL_SEND_FORBIDDEN",
      });
    }

    const { to, recipients, subject, body, content } = req.body;

    const toList = (Array.isArray(recipients) && recipients.length > 0
      ? recipients
      : (Array.isArray(to) ? to : (to ? [to] : [])))
      .map((entry: any) => String(entry || "").trim())
      .filter(Boolean);

    if (toList.length === 0) {
      return res.status(400).json({ error: "At least one recipient email is required.", code: "RECIPIENT_REQUIRED" });
    }

    if (toList.length > 25) {
      return res.status(400).json({ error: "Recipient list exceeds the 25-recipient per-request limit.", code: "RECIPIENT_LIMIT_EXCEEDED" });
    }

    if (toList.some((addr: string) => !SIMPLE_EMAIL_REGEX.test(addr))) {
      return res.status(400).json({ error: "One or more recipient email addresses are invalid.", code: "INVALID_RECIPIENT" });
    }

    const emailSubject = String(subject || "").trim().slice(0, 200) || "No Subject";
    const emailBody = String(body || content || "");

    const config = await getDynamicEmailConfig({ tenantId, scope: tenantId ? "TENANT" : "PLATFORM" });

    if (!config.smtpHost || !config.smtpUser || !config.smtpPass) {
      return res.status(503).json({
        success: false,
        error: "Outbound mail gateway is unconfigured for this workspace. Please configure SMTP in Settings to enable live email delivery.",
        code: "MAIL_GATEWAY_NOT_CONFIGURED",
      });
    }

    const aligned = resolveAlignedSender({
      requestedFromEmail: config.smtpFromEmail,
      smtpUser: config.smtpUser,
    });
    const heloName = resolveHeloDomain(aligned.fromEmail);

    const isSecure = config.smtpPort === 465 || config.smtpEncryption === "ssl";
    const transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: isSecure,
      ...(heloName ? { name: heloName } : {}),
      auth: {
        user: config.smtpUser,
        pass: config.smtpPass,
      },
      tls: {
        rejectUnauthorized: !config.ignoreTls,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    const info = await transporter.sendMail({
      from: `"${config.smtpFromName}" <${aligned.fromEmail}>`,
      replyTo: aligned.replyTo,
      to: toList.join(", "),
      subject: emailSubject,
      text: emailBody,
      html: buildCleanEmailHtml(emailBody),
    });

    if (tenantId) {
      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId || "SYSTEM",
        actorEmail: req.user?.email || null,
        action: "email.outbound_sent",
        entityType: "Email",
        entityId: String(info.messageId || "smtp"),
        metadata: { recipientCount: toList.length, subject: emailSubject },
      }).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      messageId: info.messageId,
      accepted: info.accepted,
      to: toList,
      subject: emailSubject,
    });
  } catch (err: any) {
    const rawMsg = err?.message || "Outbound mail dispatch failed";
    const sanitizedError = rawMsg.replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***");
    console.error("[Email Send Error]:", sanitizedError);
    return res.status(500).json({
      success: false,
      error: `Failed to deliver outbound email: ${sanitizedError}`,
      code: "MAIL_DELIVERY_FAILED",
    });
  }
});
