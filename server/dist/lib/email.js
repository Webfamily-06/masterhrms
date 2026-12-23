"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LIFECYCLE_EMAIL_TEMPLATES = exports.MailerFactory = void 0;
exports.getDynamicEmailConfig = getDynamicEmailConfig;
exports.getDefaultOtpEmailTemplate = getDefaultOtpEmailTemplate;
exports.sendTwoFactorOtpEmail = sendTwoFactorOtpEmail;
exports.sendSubscriptionLifecycleEmail = sendSubscriptionLifecycleEmail;
exports.sendPasswordResetEmail = sendPasswordResetEmail;
exports.sendPaymentConfirmationEmail = sendPaymentConfirmationEmail;
exports.sendPaymentRejectionEmail = sendPaymentRejectionEmail;
exports.sendCalendarNotificationEmail = sendCalendarNotificationEmail;
exports.sendTodoNotificationEmail = sendTodoNotificationEmail;
exports.sendEmailVerificationEmail = sendEmailVerificationEmail;
exports.sendWelcomeEmail = sendWelcomeEmail;
exports.renderTenantOnboardingInvitationMail = renderTenantOnboardingInvitationMail;
exports.sendTenantInvitationEmail = sendTenantInvitationEmail;
exports.sendPasswordChangedEmail = sendPasswordChangedEmail;
exports.sendTwoFactorSecurityEmail = sendTwoFactorSecurityEmail;
exports.sendTrialActivatedEmail = sendTrialActivatedEmail;
const nodemailer_1 = __importDefault(require("nodemailer"));
const prisma_1 = require("../prisma");
const workspace_host_1 = require("./workspace-host");
const branding_resolver_service_1 = require("../services/branding/branding-resolver.service");
const settings_service_1 = require("../services/settings/settings.service");
const mailer_factory_1 = require("../services/factories/mailer.factory");
Object.defineProperty(exports, "MailerFactory", { enumerable: true, get: function () { return mailer_factory_1.MailerFactory; } });
const email_deliverability_1 = require("./email-deliverability");
/**
 * Fetch latest SMTP and Email Template settings dynamically from Database.
 * Resolves brand identity (appName, logoUrl, supportEmail) via authoritative BrandingResolverService.
 */
async function getDynamicEmailConfig(options = {}) {
    const branding = await (0, branding_resolver_service_1.resolveBranding)({
        scope: options.scope,
        tenantId: options.tenantId,
        baseUrl: options.baseUrl,
    });
    // Strictly server-side SMTP credentials. Never read or fall back to client-visible VITE_* variables.
    let host = process.env.SMTP_HOST || "";
    let port = parseInt(process.env.SMTP_PORT || "465", 10);
    let user = process.env.SMTP_USER || "";
    let pass = process.env.SMTP_PASS || "";
    let encryption = (process.env.SMTP_ENCRYPTION || "ssl");
    let fromName = branding.appName || process.env.SMTP_FROM_NAME || "Master HRMS System";
    let fromEmail = branding.supportEmail || process.env.SMTP_FROM_EMAIL || user || `support@${(0, workspace_host_1.getBaseDomain)()}`;
    let ignoreTls = process.env.SMTP_IGNORE_TLS === "true";
    let otpEmailSubject = undefined;
    let otpEmailTemplate = undefined;
    let resolvedFromRegistry = false;
    // 1. Authoritative SettingsService Registry check (TENANT override -> PLATFORM Super Admin SMTP)
    const scopesToCheck = options.scope === "TENANT" && options.tenantId
        ? [
            { s: "TENANT", id: options.tenantId },
            { s: "PLATFORM", id: null },
        ]
        : [{ s: "PLATFORM", id: null }];
    for (const target of scopesToCheck) {
        try {
            const emailGroup = await settings_service_1.SettingsService.getGroup(target.s, target.id, "email", {
                decryptSecrets: true,
            });
            const v = emailGroup?.values || {};
            const hostVal = v["email.smtp_host"];
            const userVal = v["email.smtp_user"];
            if (hostVal && userVal) {
                host = String(hostVal).trim();
                port = Number(v["email.smtp_port"] || 465);
                user = String(userVal).trim();
                const passVal = v["email.smtp_password"];
                if (passVal && !String(passVal).includes("••••")) {
                    pass = String(passVal).trim();
                }
                encryption = (v["email.smtp_encryption"] || (port === 465 ? "ssl" : "tls"));
                if (v["email.from_name"])
                    fromName = String(v["email.from_name"]).trim();
                if (v["email.from_email"])
                    fromEmail = String(v["email.from_email"]).trim();
                else if (user.includes("@"))
                    fromEmail = user;
                if (v["email.ignore_tls"] !== undefined) {
                    ignoreTls = Boolean(v["email.ignore_tls"]);
                }
                resolvedFromRegistry = true;
                break;
            }
        }
        catch (settingsErr) {
            console.warn(`⚠️ Could not load email settings from SettingsService (${target.s}):`, settingsErr?.message);
        }
    }
    // 2. Legacy CMS page (only load OTP template overrides; NEVER overwrite authoritative SettingsService SMTP!)
    try {
        const page = await prisma_1.prisma.cmsPage.findFirst({
            where: { slug: "system-platform-settings" },
        });
        if (page?.content) {
            const c = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            if (!resolvedFromRegistry && c.smtpHost && c.smtpUser) {
                host = String(c.smtpHost).trim();
                port = parseInt(String(c.smtpPort || "587"), 10);
                user = String(c.smtpUser).trim();
                const passVal = c.smtpPass || c.smtpPassword;
                if (passVal && !String(passVal).includes("••••")) {
                    pass = String(passVal).trim();
                }
                encryption = (c.smtpEncryption || "tls");
                if (c.smtpFromName)
                    fromName = c.smtpFromName;
                if (c.smtpFromEmail)
                    fromEmail = c.smtpFromEmail;
                if (c.smtpIgnoreTls !== undefined) {
                    ignoreTls = c.smtpIgnoreTls === true || c.smtpIgnoreTls === "true";
                }
            }
            if (c.otpEmailSubject)
                otpEmailSubject = c.otpEmailSubject;
            if (c.otpEmailTemplate)
                otpEmailTemplate = c.otpEmailTemplate;
        }
    }
    catch (err) {
        console.warn("⚠️ Could not load dynamic SMTP settings from DB, checking .env fallback:", err.message);
    }
    if (host && user && pass) {
        console.log(`📨 [email.ts] Using SMTP host: ${host}:${port} (${encryption}) ignoreTLS=${ignoreTls} as ${user}`);
    }
    else {
        console.warn("⚠️ [email.ts] No SMTP credentials found in DB or .env — emails will not be delivered.");
    }
    return {
        smtpHost: host,
        smtpPort: port,
        smtpUser: user,
        smtpPass: pass,
        smtpEncryption: encryption,
        smtpFromName: fromName,
        smtpFromEmail: fromEmail,
        ignoreTls,
        appName: branding.appName,
        logoUrl: branding.absoluteLogoLightUrl || branding.absoluteLogoDarkUrl,
        otpEmailSubject,
        otpEmailTemplate,
        branding,
    };
}
/**
 * Default HTML Email Template with Table-based 1-Row layout & Brand Logo
 */
function getDefaultOtpEmailTemplate(params) {
    const { otp, userName, appName, isSetup, expiryMinutes = 5, logoUrl } = params;
    const logoHeaderHtml = logoUrl
        ? `<img src="${logoUrl}" alt="${appName}" style="max-height: 48px; max-width: 200px; width: auto; height: auto; margin-bottom: 12px; display: inline-block; border: 0;" />`
        : `<div style="font-size: 22px; font-weight: 900; color: #ffffff; letter-spacing: 0.5px; margin-bottom: 8px;">${appName}</div>`;
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${isSetup ? "Two-Factor Authentication Setup" : "Login Verification Code"}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px 12px; color: #1e293b; -webkit-font-smoothing: antialiased;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" align="center" style="max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05);">
    <!-- Header -->
    <tr>
      <td align="center" style="background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%); padding: 32px 24px; text-align: center;">
        ${logoHeaderHtml}
        <h1 style="color: #ffffff; font-size: 22px; margin: 0; font-weight: 800; letter-spacing: -0.5px;">${isSetup ? "Two-Factor Authentication Setup" : "Login Verification Code"}</h1>
        <p style="color: #94a3b8; font-size: 13px; margin: 6px 0 0 0;">Single-use security code for account verification</p>
      </td>
    </tr>

    <!-- Body Content -->
    <tr>
      <td style="padding: 32px 24px;">
        <p style="font-size: 16px; font-weight: 700; margin: 0 0 16px 0; color: #0f172a;">Hello ${userName},</p>
        <p style="font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 24px 0;">
          ${isSetup
        ? "You are completing mandatory Two-Factor Authentication (2FA) setup for your account. Use the verification code below to confirm your email and activate 2FA protection."
        : "We received a sign-in request for your account. Use the 6-digit verification code below to verify your identity and enter your workspace."}
        </p>

        <!-- 1-Row 1-Column Table for 6-Digit Code -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 2px dashed #cbd5e1; border-radius: 14px; margin: 0 0 24px 0; text-align: center;">
          <tr>
            <td align="center" style="padding: 20px 12px;">
              <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 2px; font-weight: 700; color: #64748b; margin-bottom: 10px;">Your 6-Digit Verification Code</div>

              <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto; display: inline-table;">
                <tr>
                  <td align="center" style="font-family: 'Courier New', Courier, monospace; font-size: 32px; font-weight: 900; color: #ea580c; letter-spacing: 8px; white-space: nowrap; word-break: keep-all; padding: 2px 8px;">
                    ${otp}
                  </td>
                </tr>
              </table>

              <div style="margin-top: 12px;">
                <span style="display: inline-block; background-color: #fff7ed; border: 1px solid #ffedd5; color: #c2410c; font-size: 12px; font-weight: 700; padding: 4px 12px; border-radius: 9999px;">⏱ Valid for ${expiryMinutes} minutes only</span>
              </div>
            </td>
          </tr>
        </table>

        <!-- Security Warning -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border-left: 4px solid #f97316; border-radius: 6px; padding: 14px 16px; margin: 0 0 24px 0; font-size: 12px; color: #475569; line-height: 1.6;">
          <tr>
            <td>
              <strong style="color: #0f172a; display: block; margin-bottom: 4px;">Important Security Reminders:</strong>
              <ul style="margin: 0; padding-left: 16px;">
                <li>Never share this code with anyone. ${appName} will NEVER ask for your OTP.</li>
                <li>This code is single-use and valid for ${expiryMinutes} minutes.</li>
                <li>If you did not initiate this request, contact your Workspace Administrator immediately.</li>
              </ul>
            </td>
          </tr>
        </table>

        <p style="font-size: 13px; color: #64748b; margin: 0;">
          Regards,<br>
          <strong style="color: #0f172a;">${appName} Security Team</strong>
        </p>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td align="center" style="padding: 20px 24px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center; font-size: 11px; color: #94a3b8; line-height: 1.5;">
        This is an automated system security notification.<br>
        © ${new Date().getFullYear()} ${appName}. All rights reserved.
      </td>
    </tr>
  </table>
</body>
</html>`;
}
/**
 * Send Two-Factor OTP Email using Super Admin configured SMTP server
 */
async function sendTwoFactorOtpEmail({ toEmail, otp, fullName, isSetup = false, tenantId, scope, }) {
    const resolvedScope = scope || (tenantId ? "TENANT" : "PLATFORM");
    const config = await getDynamicEmailConfig({ scope: resolvedScope, tenantId });
    const userName = fullName || toEmail.split("@")[0] || "User";
    const appName = config.appName || "Master HRMS & ERP";
    let subject = config.otpEmailSubject
        ? config.otpEmailSubject
            .replace(/{{appName}}/g, appName)
            .replace(/{{otp}}/g, otp)
            .replace(/{{userName}}/g, userName)
        : isSetup
            ? `${appName} — 2FA Setup Verification Code`
            : `${appName} — Your Verification Code`;
    let htmlContent = "";
    // If Super Admin provided custom HTML Template, render with variable substitution
    if (config.otpEmailTemplate && config.otpEmailTemplate.trim().length > 20) {
        htmlContent = config.otpEmailTemplate
            .replace(/{{otp}}/g, otp)
            .replace(/{{userName}}/g, userName)
            .replace(/{{userEmail}}/g, toEmail)
            .replace(/{{appName}}/g, appName)
            .replace(/{{expiryMinutes}}/g, "5")
            .replace(/{{currentYear}}/g, String(new Date().getFullYear()))
            .replace(/{{subject}}/g, subject);
    }
    else {
        htmlContent = getDefaultOtpEmailTemplate({
            otp,
            userName,
            appName,
            isSetup,
            expiryMinutes: 5,
            logoUrl: config.logoUrl,
        });
    }
    const textContent = `${appName} — ${subject}

Hello ${userName},

Your 6-digit verification code is: ${otp}
This code will expire in 5 minutes.

For your security:
- Do not share this code with anyone.
- ${appName} will never ask you to share your OTP.
- If you did not attempt to sign in, please contact your administrator.

Regards,
${appName} Security Team`;
    const fromHeader = `"${config.smtpFromName}" <${config.smtpFromEmail}>`;
    if (config.smtpHost && config.smtpUser && config.smtpPass) {
        try {
            // Port 465 = SSL/implicit TLS (secure: true)
            // Port 587 = STARTTLS/explicit TLS (secure: false, STARTTLS upgrade)
            // Port 25  = plain SMTP (secure: false)
            const isSSL = config.smtpPort === 465 || config.smtpEncryption === "ssl";
            const isSTARTTLS = config.smtpPort === 587 || config.smtpEncryption === "tls";
            const transportOptions = {
                host: config.smtpHost,
                port: config.smtpPort,
                secure: isSSL, // true = SSL wrapper on port 465; false = STARTTLS negotiation (587/25)
                auth: {
                    user: config.smtpUser,
                    pass: config.smtpPass,
                },
                tls: {
                    rejectUnauthorized: !config.ignoreTls,
                    minVersion: "TLSv1.2",
                },
                connectionTimeout: 15000, // 15s to establish TCP connection
                greetingTimeout: 10000, // 10s for SMTP EHLO/HELO greeting
                socketTimeout: 20000, // 20s for socket inactivity
            };
            // For STARTTLS (port 587)
            if (isSTARTTLS) {
                if (config.ignoreTls) {
                    transportOptions.ignoreTLS = true; // skip STARTTLS, use plain AUTH
                }
                else {
                    transportOptions.requireTLS = false; // Opportunistic STARTTLS (upgrades if available, doesn't abort)
                }
            }
            const aligned = (0, email_deliverability_1.resolveAlignedSender)({
                requestedFromEmail: config.smtpFromEmail,
                smtpUser: config.smtpUser,
            });
            const heloName = (0, email_deliverability_1.resolveHeloDomain)(aligned.fromEmail);
            if (heloName) {
                transportOptions.name = heloName;
            }
            console.log(`📨 [email.ts] Connecting to SMTP: ${config.smtpHost}:${config.smtpPort} | secure=${isSSL} | ignoreTLS=${config.ignoreTls || false} | user=${config.smtpUser}`);
            const transporter = nodemailer_1.default.createTransport(transportOptions);
            const info = await transporter.sendMail({
                from: `"${config.smtpFromName}" <${aligned.fromEmail}>`,
                to: toEmail,
                replyTo: aligned.replyTo,
                subject,
                text: textContent,
                html: htmlContent,
            });
            console.log(`📨 2FA Email delivered successfully to ${toEmail} via ${config.smtpHost} (ID: ${info.messageId})`);
            return { success: true, messageId: info.messageId };
        }
        catch (err) {
            console.error(`❌ SMTP delivery to ${toEmail} encountered an error: ${err.message}`);
            console.log(`🔑 [FALLBACK OTP] Generated OTP for ${toEmail}: [${otp}]`);
            return { success: false, error: err.message };
        }
    }
    else {
        // No SMTP configured
        console.log("==================================================================");
        console.log("🔐 [DEV 2FA EMAIL DISPATCH (No SMTP configured)]");
        console.log("   To: " + toEmail);
        console.log("   From: " + fromHeader);
        console.log("   Subject: " + subject);
        console.log("   👉 6-DIGIT OTP CODE: [" + otp + "]");
        console.log("   Expires in: 5 minutes");
        console.log("==================================================================");
        return {
            success: false,
            error: "SMTP settings not configured. Please configure SMTP host, user, and password in Super Admin Settings or .env file.",
        };
    }
}
exports.LIFECYCLE_EMAIL_TEMPLATES = {
    "subscription-reminder-15d": {
        subject: "Reminder: {{company_name}} subscription expires in 15 days",
        htmlBody: `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="padding: 28px 32px; background: #0f172a; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.5px;">Master HRMS & ERP</h1>
        <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 13px;">Subscription Expiry Reminder</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 32px;">
        <h2 style="color: #0f172a; margin: 0 0 16px 0; font-size: 18px;">Hello {{admin_name}},</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
          This is an automated courtesy reminder that your subscription for company <strong>{{company_name}}</strong> (Plan: <strong>{{plan_name}}</strong>) is scheduled to expire in <strong>15 days</strong> on <strong>{{expiry_date}}</strong>.
        </p>
        <div style="background: #f1f5f9; border-left: 4px solid #3b82f6; padding: 16px; border-radius: 6px; margin-bottom: 24px;">
          <table width="100%" style="font-size: 13px; color: #334155;">
            <tr><td style="padding: 3px 0; font-weight: 600;">Workspace:</td><td>{{company_name}} ({{tenant_id}})</td></tr>
            <tr><td style="padding: 3px 0; font-weight: 600;">Current Tier:</td><td>{{plan_name}}</td></tr>
            <tr><td style="padding: 3px 0; font-weight: 600;">Expiry Date:</td><td>{{expiry_date}}</td></tr>
            <tr><td style="padding: 3px 0; font-weight: 600;">Days Remaining:</td><td>15 Days</td></tr>
          </table>
        </div>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 24px 0;">
          To prevent any interruption to your HR, payroll, attendance, and business workflows, please renew your subscription before the expiration date.
        </p>
        <div style="text-align: center; margin-bottom: 28px;">
          <a href="{{renewal_url}}" style="background: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">Renew Subscription Now →</a>
        </div>
        <p style="color: #64748b; font-size: 12px; line-height: 1.5; margin: 0;">
          If you have questions or need assistance, contact our platform support team at <a href="mailto:{{support_email}}" style="color: #2563eb;">{{support_email}}</a>.
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding: 16px 32px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;">
        <p style="color: #94a3b8; font-size: 12px; margin: 0;">© 2026 Webfamily Tech Solutions. All rights reserved.</p>
      </td>
    </tr>
  </table>
</body>
</html>`,
    },
    "subscription-reminder-10d": {
        subject: "Reminder: {{company_name}} subscription expires in 10 days",
        htmlBody: `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden;">
    <tr><td style="padding: 28px 32px; background: #0f172a; text-align: center;"><h1 style="color: #ffffff; margin: 0; font-size: 20px;">Master HRMS & ERP</h1><p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 13px;">10-Day Expiry Notice</p></td></tr>
    <tr><td style="padding: 32px;">
      <h2 style="color: #0f172a; margin: 0 0 16px 0; font-size: 18px;">Notice for {{admin_name}},</h2>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
        Your workspace <strong>{{company_name}}</strong> has <strong>10 days remaining</strong> on its current <strong>{{plan_name}}</strong> subscription. It will expire on <strong>{{expiry_date}}</strong>.
      </p>
      <div style="text-align: center; margin: 24px 0;"><a href="{{renewal_url}}" style="background: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">Renew Subscription →</a></div>
      <p style="color: #64748b; font-size: 12px; margin: 0;">Need help? Contact <a href="mailto:{{support_email}}" style="color: #2563eb;">{{support_email}}</a>.</p>
    </td></tr>
    <tr><td style="padding: 16px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;"><p style="color: #94a3b8; font-size: 12px; margin: 0;">© 2026 Master HRMS.</p></td></tr>
  </table>
</body></html>`,
    },
    "subscription-reminder-5d": {
        subject: "Important: Only 5 days remaining for {{company_name}} subscription",
        htmlBody: `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #fed7aa; overflow: hidden;">
    <tr><td style="padding: 28px 32px; background: #ea580c; text-align: center;"><h1 style="color: #ffffff; margin: 0; font-size: 20px;">Master HRMS & ERP</h1><p style="color: #ffedd5; margin: 4px 0 0 0; font-size: 13px;">5 Days Remaining Notice</p></td></tr>
    <tr><td style="padding: 32px;">
      <h2 style="color: #0f172a; margin: 0 0 16px 0; font-size: 18px;">Action Recommended, {{admin_name}}</h2>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
        Your subscription for <strong>{{company_name}}</strong> will expire in <strong>5 days</strong> on <strong>{{expiry_date}}</strong>.
      </p>
      <div style="background: #fff7ed; border-left: 4px solid #ea580c; padding: 14px; margin-bottom: 20px; font-size: 13px; color: #9a3412;">
        When your subscription reaches expiration, workspace access for all company administrators and employees will be locked.
      </div>
      <div style="text-align: center; margin: 24px 0;"><a href="{{renewal_url}}" style="background: #ea580c; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">Renew Plan Now →</a></div>
      <p style="color: #64748b; font-size: 12px; margin: 0;">Support inquiries: <a href="mailto:{{support_email}}" style="color: #ea580c;">{{support_email}}</a>.</p>
    </td></tr>
    <tr><td style="padding: 16px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;"><p style="color: #94a3b8; font-size: 12px; margin: 0;">© 2026 Master HRMS.</p></td></tr>
  </table>
</body></html>`,
    },
    "subscription-reminder-3d": {
        subject: "Urgent: Only 3 days left for {{company_name}} subscription",
        htmlBody: `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #fca5a5; overflow: hidden;">
    <tr><td style="padding: 28px 32px; background: #dc2626; text-align: center;"><h1 style="color: #ffffff; margin: 0; font-size: 20px;">Master HRMS & ERP</h1><p style="color: #fee2e2; margin: 4px 0 0 0; font-size: 13px;">Critical 3-Day Expiry Notice</p></td></tr>
    <tr><td style="padding: 32px;">
      <h2 style="color: #0f172a; margin: 0 0 16px 0; font-size: 18px;">Critical: 3 Days Remaining</h2>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
        Hello {{admin_name}}, your workspace <strong>{{company_name}}</strong> will expire on <strong>{{expiry_date}}</strong> (3 days remaining).
      </p>
      <div style="text-align: center; margin: 24px 0;"><a href="{{renewal_url}}" style="background: #dc2626; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">Renew Plan Immediately →</a></div>
      <p style="color: #64748b; font-size: 12px; margin: 0;">Support: <a href="mailto:{{support_email}}" style="color: #dc2626;">{{support_email}}</a>.</p>
    </td></tr>
    <tr><td style="padding: 16px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;"><p style="color: #94a3b8; font-size: 12px; margin: 0;">© 2026 Master HRMS.</p></td></tr>
  </table>
</body></html>`,
    },
    "subscription-reminder-2d": {
        subject: "Urgent: 2 days left before {{company_name}} subscription expires",
        htmlBody: `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #fca5a5; overflow: hidden;">
    <tr><td style="padding: 28px 32px; background: #b91c1c; text-align: center;"><h1 style="color: #ffffff; margin: 0; font-size: 20px;">Master HRMS & ERP</h1><p style="color: #fee2e2; margin: 4px 0 0 0; font-size: 13px;">Final Notice: 2 Days Left</p></td></tr>
    <tr><td style="padding: 32px;">
      <h2 style="color: #0f172a; margin: 0 0 16px 0; font-size: 18px;">2 Days Remaining, {{admin_name}}</h2>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
        Your workspace <strong>{{company_name}}</strong> has 2 days remaining before expiration on <strong>{{expiry_date}}</strong>.
      </p>
      <div style="text-align: center; margin: 24px 0;"><a href="{{renewal_url}}" style="background: #b91c1c; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">Renew Plan Now →</a></div>
      <p style="color: #64748b; font-size: 12px; margin: 0;">Support: <a href="mailto:{{support_email}}" style="color: #b91c1c;">{{support_email}}</a>.</p>
    </td></tr>
    <tr><td style="padding: 16px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;"><p style="color: #94a3b8; font-size: 12px; margin: 0;">© 2026 Master HRMS.</p></td></tr>
  </table>
</body></html>`,
    },
    "subscription-reminder-1d": {
        subject: "Final Notice: {{company_name}} subscription expires tomorrow",
        htmlBody: `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 2px solid #991b1b; overflow: hidden;">
    <tr><td style="padding: 28px 32px; background: #991b1b; text-align: center;"><h1 style="color: #ffffff; margin: 0; font-size: 20px;">Master HRMS & ERP</h1><p style="color: #fee2e2; margin: 4px 0 0 0; font-size: 13px;">Final Expiry Reminder — 24 Hours Remaining</p></td></tr>
    <tr><td style="padding: 32px;">
      <h2 style="color: #0f172a; margin: 0 0 16px 0; font-size: 18px;">Action Required Today, {{admin_name}}</h2>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
        Your workspace <strong>{{company_name}}</strong> subscription expires <strong>tomorrow ({{expiry_date}})</strong>. Once expired, access to your HRMS dashboard and employee features will be locked.
      </p>
      <div style="text-align: center; margin: 24px 0;"><a href="{{renewal_url}}" style="background: #991b1b; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 700; font-size: 15px; display: inline-block;">Renew Immediately to Prevent Lockout →</a></div>
      <p style="color: #64748b; font-size: 12px; margin: 0;">Support: <a href="mailto:{{support_email}}" style="color: #991b1b;">{{support_email}}</a>.</p>
    </td></tr>
    <tr><td style="padding: 16px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;"><p style="color: #94a3b8; font-size: 12px; margin: 0;">© 2026 Master HRMS.</p></td></tr>
  </table>
</body></html>`,
    },
    "subscription-expired": {
        subject: "Workspace Locked: {{company_name}} subscription has expired",
        htmlBody: `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 2px solid #ef4444; overflow: hidden;">
    <tr><td style="padding: 28px 32px; background: #7f1d1d; text-align: center;"><h1 style="color: #ffffff; margin: 0; font-size: 20px;">Master HRMS & ERP</h1><p style="color: #fee2e2; margin: 4px 0 0 0; font-size: 13px;">Subscription Expired — Workspace Locked</p></td></tr>
    <tr><td style="padding: 32px;">
      <h2 style="color: #0f172a; margin: 0 0 16px 0; font-size: 18px;">Subscription Expired</h2>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
        The subscription for <strong>{{company_name}}</strong> has expired on <strong>{{expiry_date}}</strong>. Workspace access has been locked for all team members.
      </p>
      <div style="text-align: center; margin: 24px 0;"><a href="{{renewal_url}}" style="background: #dc2626; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 700; font-size: 15px; display: inline-block;">Renew Subscription to Restore Access →</a></div>
      <p style="color: #64748b; font-size: 12px; margin: 0;">Need assistance? Contact our team at <a href="mailto:{{support_email}}" style="color: #dc2626;">{{support_email}}</a>.</p>
    </td></tr>
    <tr><td style="padding: 16px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;"><p style="color: #94a3b8; font-size: 12px; margin: 0;">© 2026 Master HRMS.</p></td></tr>
  </table>
</body></html>`,
    },
    "tenant-account-suspended": {
        subject: "Workspace Suspended: {{company_name}} ({{tenant_id}})",
        htmlBody: `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 2px solid #475569; overflow: hidden;">
    <tr><td style="padding: 28px 32px; background: #1e293b; text-align: center;"><h1 style="color: #ffffff; margin: 0; font-size: 20px;">Master HRMS & ERP</h1><p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 13px;">Account Suspension Notice</p></td></tr>
    <tr><td style="padding: 32px;">
      <h2 style="color: #0f172a; margin: 0 0 16px 0; font-size: 18px;">Workspace Suspended</h2>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
        Workspace <strong>{{company_name}}</strong> has been suspended on <strong>{{suspension_date}}</strong>.
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px; border-radius: 6px; margin-bottom: 20px; font-size: 13px; color: #334155;">
        <div><strong>Tenant ID:</strong> {{tenant_id}}</div>
        <div><strong>Current Plan:</strong> {{plan_name}}</div>
        <div><strong>Suspension Reason:</strong> {{suspension_reason}}</div>
      </div>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 24px 0;">
        Access has been temporarily restricted. Please contact platform administration to resolve this matter and restore access.
      </p>
      <div style="text-align: center; margin: 24px 0;"><a href="mailto:{{support_email}}" style="background: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">Contact Platform Support →</a></div>
    </td></tr>
    <tr><td style="padding: 16px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;"><p style="color: #94a3b8; font-size: 12px; margin: 0;">© 2026 Master HRMS.</p></td></tr>
  </table>
</body></html>`,
    },
    "tenant-account-reactivated": {
        subject: "Workspace Reactivated: Welcome back to {{company_name}}",
        htmlBody: `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #86efac; overflow: hidden;">
    <tr><td style="padding: 28px 32px; background: #166534; text-align: center;"><h1 style="color: #ffffff; margin: 0; font-size: 20px;">Master HRMS & ERP</h1><p style="color: #dcfce7; margin: 4px 0 0 0; font-size: 13px;">Workspace Reactivated</p></td></tr>
    <tr><td style="padding: 32px;">
      <h2 style="color: #0f172a; margin: 0 0 16px 0; font-size: 18px;">Access Restored, {{admin_name}}!</h2>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
        Your workspace <strong>{{company_name}}</strong> has been reactivated. All team members can now sign in and resume standard operations.
      </p>
      <div style="text-align: center; margin: 24px 0;"><a href="{{renewal_url}}" style="background: #16a34a; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">Open Workspace →</a></div>
    </td></tr>
    <tr><td style="padding: 16px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;"><p style="color: #94a3b8; font-size: 12px; margin: 0;">© 2026 Master HRMS.</p></td></tr>
  </table>
</body></html>`,
    },
    "subscription-renewed": {
        subject: "Confirmed: {{company_name}} subscription has been renewed",
        htmlBody: `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #86efac; overflow: hidden;">
    <tr><td style="padding: 28px 32px; background: #0f766e; text-align: center;"><h1 style="color: #ffffff; margin: 0; font-size: 20px;">Master HRMS & ERP</h1><p style="color: #ccfbf1; margin: 4px 0 0 0; font-size: 13px;">Subscription Renewal Confirmation</p></td></tr>
    <tr><td style="padding: 32px;">
      <h2 style="color: #0f172a; margin: 0 0 16px 0; font-size: 18px;">Subscription Renewed Successfully</h2>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
        Hello {{admin_name}}, thank you for renewing your subscription for <strong>{{company_name}}</strong>. Your workspace is active through <strong>{{expiry_date}}</strong>.
      </p>
      <div style="text-align: center; margin: 24px 0;"><a href="{{renewal_url}}" style="background: #0f766e; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">Go to Workspace Dashboard →</a></div>
    </td></tr>
    <tr><td style="padding: 16px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;"><p style="color: #94a3b8; font-size: 12px; margin: 0;">© 2026 Master HRMS.</p></td></tr>
  </table>
</body></html>`,
    },
    "PASSWORD_RESET": {
        subject: "Reset Your Password — {{company_name}}",
        htmlBody: `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="padding: 28px 32px; background: #0f172a; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700;">{{company_name}}</h1>
        <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 13px;">Security & Account Authentication</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 32px;">
        <h2 style="color: #0f172a; margin: 0 0 16px 0; font-size: 18px;">Hello {{user_name}},</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
          We received a request to reset the password associated with your account on <strong>{{company_name}}</strong>.
        </p>
        <div style="background: #f1f5f9; border: 1.5px dashed #cbd5e1; border-radius: 8px; padding: 16px; margin: 20px 0; text-align: center;">
          <p style="font-size: 13px; color: #475569; margin: 0 0 8px 0; font-weight: 600;">Your 6-Digit Password Reset Code:</p>
          <div style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #0f172a; font-family: monospace;">{{otp}}</div>
          <p style="font-size: 11px; color: #94a3b8; margin: 6px 0 0 0;">Enter this code in the app to set a new password. Valid for 10 minutes.</p>
        </div>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 24px 0;">
          Alternatively, click the secure button below to set a new password. This link is single-use and will expire in <strong>{{expiry_minutes}} minutes</strong>.
        </p>
        <div style="text-align: center; margin-bottom: 28px;">
          <a href="{{reset_url}}" style="background: #2563eb; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 700; font-size: 15px; display: inline-block;">Reset Password →</a>
        </div>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px; margin-bottom: 24px;">
          <p style="font-size: 12px; color: #64748b; margin: 0 0 6px 0; font-weight: 600;">Button not working? Copy and paste this URL into your browser:</p>
          <a href="{{reset_url}}" style="font-size: 12px; color: #2563eb; word-break: break-all; text-decoration: underline;">{{reset_url}}</a>
        </div>
        <p style="color: #94a3b8; font-size: 12px; line-height: 1.5; margin: 0 0 16px 0;">
          If you did not request a password reset, you can safely ignore this email. Your existing credentials remain fully secure.
        </p>
        <p style="color: #64748b; font-size: 12px; margin: 0;">Need help? Contact <a href="mailto:{{support_email}}" style="color: #2563eb;">{{support_email}}</a>.</p>
      </td>
    </tr>
  </table>
</body></html>`,
    },
    "password-reset": {
        subject: "Reset Your Password — {{company_name}}",
        htmlBody: `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="padding: 28px 32px; background: #0f172a; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700;">{{company_name}}</h1>
        <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 13px;">Security & Account Authentication</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 32px;">
        <h2 style="color: #0f172a; margin: 0 0 16px 0; font-size: 18px;">Hello {{user_name}},</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
          We received a request to reset the password associated with your account on <strong>{{company_name}}</strong>.
        </p>
        <div style="background: #f1f5f9; border: 1.5px dashed #cbd5e1; border-radius: 8px; padding: 16px; margin: 20px 0; text-align: center;">
          <p style="font-size: 13px; color: #475569; margin: 0 0 8px 0; font-weight: 600;">Your 6-Digit Password Reset Code:</p>
          <div style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #0f172a; font-family: monospace;">{{otp}}</div>
          <p style="font-size: 11px; color: #94a3b8; margin: 6px 0 0 0;">Enter this code in the app to set a new password. Valid for 10 minutes.</p>
        </div>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 24px 0;">
          Alternatively, click the secure button below to set a new password. This link is single-use and will expire in <strong>{{expiry_minutes}} minutes</strong>.
        </p>
        <div style="text-align: center; margin-bottom: 28px;">
          <a href="{{reset_url}}" style="background: #2563eb; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 700; font-size: 15px; display: inline-block;">Reset Password →</a>
        </div>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px; margin-bottom: 24px;">
          <p style="font-size: 12px; color: #64748b; margin: 0 0 6px 0; font-weight: 600;">Button not working? Copy and paste this URL into your browser:</p>
          <a href="{{reset_url}}" style="font-size: 12px; color: #2563eb; word-break: break-all; text-decoration: underline;">{{reset_url}}</a>
        </div>
        <p style="color: #94a3b8; font-size: 12px; line-height: 1.5; margin: 0 0 16px 0;">
          If you did not request a password reset, you can safely ignore this email. Your existing credentials remain fully secure.
        </p>
        <p style="color: #64748b; font-size: 12px; margin: 0;">Need help? Contact <a href="mailto:{{support_email}}" style="color: #2563eb;">{{support_email}}</a>.</p>
      </td>
    </tr>
  </table>
</body></html>`,
    },
};
function substituteTemplateVariables(text, vars) {
    let output = text;
    for (const [key, val] of Object.entries(vars)) {
        const pattern = new RegExp(`{{${key}}}`, "g");
        output = output.replace(pattern, String(val ?? ""));
    }
    return output;
}
/**
 * Dispatch Subscription Lifecycle Email with dynamic CMS template resolution & variable substitution
 */
async function sendSubscriptionLifecycleEmail(options) {
    const { toEmail, templateId, templateFallback, variables } = options;
    const tenantId = options.tenantId || variables?.tenant_id || variables?.tenantId || null;
    const resolvedScope = options.scope || (tenantId ? "TENANT" : "PLATFORM");
    const config = await getDynamicEmailConfig({ scope: resolvedScope, tenantId });
    // Enrich variables with resolved branding
    if (!variables.app_name)
        variables.app_name = config.appName || "Master HRMS";
    if (!variables.support_email)
        variables.support_email = config.smtpFromEmail || `support@${(0, workspace_host_1.getBaseDomain)()}`;
    if (!variables.logo_url && config.logoUrl)
        variables.logo_url = config.logoUrl;
    // 1. Try to find customized template from CMS
    let subject = "";
    let htmlBody = "";
    try {
        const page = await prisma_1.prisma.cmsPage.findFirst({
            where: { slug: "system-email-templates" },
        });
        if (page?.content) {
            const c = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            if (Array.isArray(c.templates)) {
                const found = c.templates.find((t) => t.id === templateId || t.name?.toLowerCase().includes(templateId));
                if (found) {
                    subject = found.subject;
                    htmlBody = found.html_body;
                }
            }
        }
    }
    catch (err) {
        console.warn(`[email.ts] CMS template lookup error: ${err.message}`);
    }
    // 2. Fallback to predefined template (Universal Super Admin registry -> legacy LIFECYCLE_EMAIL_TEMPLATES -> caller fallback)
    if (!subject || !htmlBody) {
        let universalMatch;
        try {
            const { UNIVERSAL_SUPER_ADMIN_TEMPLATES } = await Promise.resolve().then(() => __importStar(require("./email-design-system/super-templates")));
            universalMatch = UNIVERSAL_SUPER_ADMIN_TEMPLATES.find((t) => t.id === templateId);
        }
        catch { }
        const fallback = universalMatch
            ? { subject: universalMatch.subject, htmlBody: universalMatch.html_body }
            : exports.LIFECYCLE_EMAIL_TEMPLATES[templateId] || templateFallback;
        if (fallback) {
            subject = fallback.subject;
            htmlBody = fallback.htmlBody;
        }
        else {
            subject = `Master HRMS Notification: ${variables.company_name || "Workspace"}`;
            htmlBody = `<p>Hello {{admin_name}}, this is a notice regarding workspace {{company_name}}.</p>`;
        }
    }
    // 3. Perform variable substitution
    const renderedSubject = substituteTemplateVariables(subject, variables);
    const renderedHtml = substituteTemplateVariables(htmlBody, variables);
    const plainText = renderedHtml.replace(/<[^>]*>?/gm, " ").replace(/\s+/g, " ").trim();
    // 4. Send via Nodemailer if SMTP configured
    const hasSmtp = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
    const fromHeader = `"${config.smtpFromName}" <${config.smtpFromEmail}>`;
    if (hasSmtp) {
        try {
            const scope = options.scope || "PLATFORM";
            const transporter = await mailer_factory_1.MailerFactory.getTransporter(scope, options.tenantId);
            const aligned = (0, email_deliverability_1.resolveAlignedSender)({
                requestedFromEmail: config.smtpFromEmail,
                smtpUser: config.smtpUser,
            });
            const info = await transporter.sendMail({
                from: `"${config.smtpFromName}" <${aligned.fromEmail}>`,
                to: toEmail,
                replyTo: aligned.replyTo,
                subject: renderedSubject,
                text: plainText,
                html: renderedHtml,
                ...(options.attachments && options.attachments.length > 0
                    ? { attachments: options.attachments }
                    : {}),
            });
            console.log(`📨 [Lifecycle Email] Successfully delivered [${templateId}] to ${toEmail} (ID: ${info.messageId})`);
            return { success: true, messageId: info.messageId };
        }
        catch (err) {
            console.error(`❌ [Lifecycle Email] Delivery failure to ${toEmail}: ${err.message}`);
            return { success: false, error: err.message };
        }
    }
    else {
        // Unconfigured SMTP handling
        if (process.env.NODE_ENV !== "test") {
            console.warn(`⚠️ [Lifecycle Email] Delivery skipped to ${toEmail}: SMTP is not configured in settings.`);
            return {
                success: false,
                error: "SMTP server is not configured in settings",
            };
        }
        // Test sandbox execution
        return {
            success: true,
            messageId: `test-sandbox-${Date.now()}`,
        };
    }
}
/**
 * Dispatch Password Reset Email with dynamic CMS template resolution (/super/email-templates) & variable substitution
 */
async function sendPasswordResetEmail(options) {
    const { toEmail, userName, resetUrl, otp = "", expiryMinutes = 60, tenantId, companyName, scope } = options;
    const resolvedScope = scope || (tenantId ? "TENANT" : "PLATFORM");
    const config = await getDynamicEmailConfig({ scope: resolvedScope, tenantId });
    const appName = companyName || config.appName || "Master HRMS";
    const supportEmail = config.smtpFromEmail || `support@${(0, workspace_host_1.getBaseDomain)()}`;
    const variables = {
        user_name: userName,
        company_name: appName,
        reset_url: resetUrl,
        resetUrl: resetUrl,
        otp,
        code: otp,
        verification_code: otp,
        expiry_minutes: String(expiryMinutes),
        support_email: supportEmail,
        app_name: appName,
        logo_url: config.logoUrl || "",
    };
    // 1. Try to find customized PASSWORD_RESET template from CMS (/super/email-templates)
    let subject = "";
    let htmlBody = "";
    try {
        const page = await prisma_1.prisma.cmsPage.findFirst({
            where: { slug: "system-email-templates" },
        });
        if (page?.content) {
            const c = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            if (Array.isArray(c.templates)) {
                const found = c.templates.find((t) => t.id === "PASSWORD_RESET" ||
                    t.id === "password-reset" ||
                    t.name?.toLowerCase().includes("password reset"));
                if (found) {
                    subject = found.subject;
                    htmlBody = found.html_body;
                }
            }
        }
    }
    catch (err) {
        console.warn(`[email.ts] CMS PASSWORD_RESET template lookup error: ${err.message}`);
    }
    // 2. Fallback to predefined template
    if (!subject || !htmlBody) {
        const fallback = exports.LIFECYCLE_EMAIL_TEMPLATES["PASSWORD_RESET"];
        subject = fallback.subject;
        htmlBody = fallback.htmlBody;
    }
    // 3. Perform variable substitution
    const renderedSubject = substituteTemplateVariables(subject, variables);
    const renderedHtml = substituteTemplateVariables(htmlBody, variables);
    const plainText = renderedHtml.replace(/<[^>]*>?/gm, " ").replace(/\s+/g, " ").trim();
    // 4. Send via Nodemailer if SMTP configured
    const hasSmtp = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
    const fromHeader = `"${config.smtpFromName}" <${config.smtpFromEmail}>`;
    if (hasSmtp) {
        try {
            const isSSL = config.smtpPort === 465 || config.smtpEncryption === "ssl";
            const isSTARTTLS = config.smtpPort === 587 || config.smtpEncryption === "tls";
            const transportOptions = {
                host: config.smtpHost,
                port: config.smtpPort,
                secure: isSSL,
                auth: {
                    user: config.smtpUser,
                    pass: config.smtpPass,
                },
                tls: {
                    rejectUnauthorized: !config.ignoreTls,
                    minVersion: "TLSv1.2",
                },
                connectionTimeout: 15000,
                greetingTimeout: 10000,
                socketTimeout: 20000,
            };
            if (isSTARTTLS) {
                transportOptions.requireTLS = true;
            }
            if (config.ignoreTls) {
                transportOptions.ignoreTLS = true;
                transportOptions.requireTLS = false;
            }
            const aligned = (0, email_deliverability_1.resolveAlignedSender)({
                requestedFromEmail: config.smtpFromEmail,
                smtpUser: config.smtpUser,
            });
            const heloName = (0, email_deliverability_1.resolveHeloDomain)(aligned.fromEmail);
            if (heloName) {
                transportOptions.name = heloName;
            }
            const transporter = nodemailer_1.default.createTransport(transportOptions);
            let info;
            try {
                info = await transporter.sendMail({
                    from: `"${config.smtpFromName}" <${aligned.fromEmail}>`,
                    replyTo: aligned.replyTo,
                    to: toEmail,
                    subject: renderedSubject,
                    text: plainText,
                    html: renderedHtml,
                });
            }
            catch (sendErr) {
                if (/550|5\.7\.1|relay|sender.*not allowed|SendAsDenied|mail from|owned by/i.test(String(sendErr?.message || "")) &&
                    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.smtpUser) &&
                    aligned.fromEmail.toLowerCase() !== config.smtpUser.toLowerCase()) {
                    info = await transporter.sendMail({
                        from: `"${config.smtpFromName}" <${config.smtpUser}>`,
                        replyTo: aligned.replyTo,
                        to: toEmail,
                        subject: renderedSubject,
                        text: plainText,
                        html: renderedHtml,
                    });
                }
                else {
                    throw sendErr;
                }
            }
            console.log(`📨 Password reset email delivered to ${toEmail} via ${config.smtpHost} (ID: ${info.messageId})`);
            return { success: true, messageId: info.messageId };
        }
        catch (err) {
            console.error(`❌ SMTP delivery to ${toEmail} encountered an error: ${err.message}`);
            console.log(`🔗 [DEV PASSWORD RESET LINK] ${resetUrl}`);
            return { success: false, error: err.message };
        }
    }
    else {
        console.log("==================================================================");
        console.log("🔐 [DEV PASSWORD RESET EMAIL DISPATCH (No SMTP configured)]");
        console.log(`   To: ${toEmail}`);
        console.log(`   From: ${fromHeader}`);
        console.log(`   Subject: ${renderedSubject}`);
        console.log(`   👉 RESET URL: ${resetUrl}`);
        console.log(`   Expires in: ${expiryMinutes} minutes`);
        console.log("==================================================================");
        return {
            success: true,
            messageId: `dev-reset-${Date.now()}`,
        };
    }
}
async function sendPaymentConfirmationEmail(params) {
    const resolvedScope = params.scope || (params.tenantId ? "TENANT" : "PLATFORM");
    const config = await getDynamicEmailConfig({ scope: resolvedScope, tenantId: params.tenantId });
    const { toEmail, customerName, tenantSlug, planName, amount, currency, paymentMethod, transactionRef, invoiceNo, paidAt, pdfBuffer, } = params;
    const appName = config.appName || "Master HRMS & ERP";
    const formattedDate = typeof paidAt === "string"
        ? paidAt
        : new Date(paidAt).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    const formattedAmount = `${(currency || "INR").toUpperCase()} ${Number(amount || 0).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
    const subject = `Payment Confirmed — Invoice #${invoiceNo}`;
    const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${subject}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" align="center" style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="background: linear-gradient(135deg, #059669 0%, #047857 100%); padding: 28px 24px; text-align: center; color: #ffffff;">
        <h1 style="margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">Payment Confirmed</h1>
        <p style="margin: 6px 0 0 0; font-size: 13px; color: #d1fae5;">Invoice #${invoiceNo} has been verified and settled.</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 28px 24px;">
        <p style="font-size: 15px; font-weight: 700; margin: 0 0 14px 0; color: #0f172a;">Dear ${customerName || "Workspace Administrator"},</p>
        <p style="font-size: 13px; line-height: 1.6; color: #475569; margin: 0 0 20px 0;">
          Thank you for your payment. Your workspace subscription has been updated and is active. Details of this authoritative financial settlement are summarized below:
        </p>

        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 24px; font-size: 12px;">
          <tr>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600;">Organization / Customer:</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 700; color: #0f172a;">${customerName} ${tenantSlug ? `(@${tenantSlug})` : ""}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600;">Plan / Service:</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 700; color: #0f172a;">${planName}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600;">Payment Method:</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #0f172a;">${paymentMethod}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600;">Settlement Date:</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #0f172a;">${formattedDate}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600;">Transaction Reference:</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-family: monospace; color: #0f172a;">${transactionRef}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600;">Invoice Number:</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-family: monospace; color: #0f172a;">#${invoiceNo}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600;">Subscription Status:</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 700; color: #059669;">ACTIVE</td>
          </tr>
          <tr>
            <td style="padding: 12px 14px; font-weight: 700; color: #0f172a; font-size: 13px;">Total Settled:</td>
            <td style="padding: 12px 14px; font-weight: 800; color: #059669; font-size: 14px;">${formattedAmount}</td>
          </tr>
        </table>

        ${pdfBuffer ? `<p style="font-size: 12px; color: #64748b; margin: 0 0 16px 0;">📎 Your official Tax / Commercial Invoice PDF is attached to this email.</p>` : ""}

        <p style="font-size: 12px; line-height: 1.5; color: #64748b; margin: 0;">
          You can also download this invoice at any time from your Tenant Console at <strong>Subscription &rarr; Billing History</strong>.
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding: 16px 24px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center; font-size: 11px; color: #94a3b8;">
        &copy; ${new Date().getFullYear()} ${appName}. All rights reserved. Authoritative transaction ledger copy.
      </td>
    </tr>
  </table>
</body>
</html>`;
    const plainText = `Payment Confirmed — Invoice #${invoiceNo}

Customer: ${customerName} ${tenantSlug ? `(@${tenantSlug})` : ""}
Plan: ${planName}
Payment Method: ${paymentMethod}
Amount: ${formattedAmount}
Payment Date: ${formattedDate}
Transaction Reference: ${transactionRef}
Invoice Number: #${invoiceNo}
Subscription Status: ACTIVE

Your official invoice PDF has been attached to this email. You can also view and download invoices anytime from your workspace billing dashboard.

Regards,
${appName} Billing`;
    if (config.smtpHost && config.smtpUser && config.smtpPass) {
        try {
            const isSSL = config.smtpPort === 465 || config.smtpEncryption === "ssl";
            const isSTARTTLS = config.smtpPort === 587 || config.smtpEncryption === "tls";
            const transportOptions = {
                host: config.smtpHost,
                port: config.smtpPort,
                secure: isSSL,
                auth: {
                    user: config.smtpUser,
                    pass: config.smtpPass,
                },
                tls: { rejectUnauthorized: !config.ignoreTls, minVersion: "TLSv1.2" },
                connectionTimeout: 15000,
                greetingTimeout: 10000,
                socketTimeout: 20000,
            };
            if (isSTARTTLS) {
                if (config.ignoreTls)
                    transportOptions.ignoreTLS = true;
                else
                    transportOptions.requireTLS = false;
            }
            const aligned = (0, email_deliverability_1.resolveAlignedSender)({
                requestedFromEmail: config.smtpFromEmail,
                smtpUser: config.smtpUser,
            });
            const heloName = (0, email_deliverability_1.resolveHeloDomain)(aligned.fromEmail);
            if (heloName) {
                transportOptions.name = heloName;
            }
            const transporter = nodemailer_1.default.createTransport(transportOptions);
            const attachments = pdfBuffer
                ? [
                    {
                        filename: `Invoice-${invoiceNo}.pdf`,
                        content: pdfBuffer,
                        contentType: "application/pdf",
                    },
                ]
                : [];
            const info = await transporter.sendMail({
                from: `"${config.smtpFromName}" <${aligned.fromEmail}>`,
                to: toEmail,
                replyTo: aligned.replyTo,
                subject,
                text: plainText,
                html: htmlContent,
                attachments,
            });
            console.log(`📨 [Payment Confirmation] Invoice #${invoiceNo} delivered to ${toEmail} (ID: ${info.messageId})`);
            return { success: true, messageId: info.messageId };
        }
        catch (err) {
            console.error(`❌ [Payment Confirmation] Error sending invoice to ${toEmail}: ${err.message}`);
            return { success: false, error: err.message };
        }
    }
    else {
        console.log("==================================================================");
        console.log(`📨 [DEV PAYMENT CONFIRMATION EMAIL (No SMTP configured)]`);
        console.log(`   To: ${toEmail}`);
        console.log(`   Subject: ${subject}`);
        console.log(`   Amount: ${formattedAmount} | Method: ${paymentMethod}`);
        console.log(`   Invoice: #${invoiceNo} | Ref: ${transactionRef}`);
        console.log(`   Attachment: ${pdfBuffer ? `Invoice-${invoiceNo}.pdf (${pdfBuffer.length} bytes)` : "None"}`);
        console.log("==================================================================");
        return { success: true, messageId: `dev-payment-${Date.now()}` };
    }
}
async function sendPaymentRejectionEmail(params) {
    const resolvedScope = params.scope || (params.tenantId ? "TENANT" : "PLATFORM");
    const config = await getDynamicEmailConfig({ scope: resolvedScope, tenantId: params.tenantId });
    const { toEmail, customerName, planName, amount, currency, paymentMethod, transactionRef, invoiceNo, rejectionReason, } = params;
    const appName = config.appName || "Master HRMS & ERP";
    const formattedAmount = `${(currency || "INR").toUpperCase()} ${Number(amount || 0).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
    const subject = `Payment Verification Update — Invoice #${invoiceNo}`;
    const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${subject}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" align="center" style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="background: linear-gradient(135deg, #e11d48 0%, #be123c 100%); padding: 28px 24px; text-align: center; color: #ffffff;">
        <h1 style="margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">Payment Verification Notice</h1>
        <p style="margin: 6px 0 0 0; font-size: 13px; color: #ffe4e6;">Manual payment review could not be verified.</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 28px 24px;">
        <p style="font-size: 15px; font-weight: 700; margin: 0 0 14px 0; color: #0f172a;">Dear ${customerName || "Workspace Administrator"},</p>
        <p style="font-size: 13px; line-height: 1.6; color: #475569; margin: 0 0 20px 0;">
          Our finance administration team was unable to verify your offline / bank transfer submission for invoice <strong>#${invoiceNo}</strong>.
        </p>

        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #fff1f2; border: 1px solid #fecdd3; border-radius: 8px; margin-bottom: 20px; font-size: 12px;">
          <tr>
            <td style="padding: 10px 14px; color: #9f1239; font-weight: 600;">Plan / Item:</td>
            <td style="padding: 10px 14px; font-weight: 700; color: #9f1239;">${planName}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; color: #9f1239; font-weight: 600;">Submitted Reference:</td>
            <td style="padding: 10px 14px; font-family: monospace; color: #9f1239;">${transactionRef || "N/A"}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; color: #9f1239; font-weight: 600;">Amount:</td>
            <td style="padding: 10px 14px; font-weight: 700; color: #9f1239;">${formattedAmount}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; color: #9f1239; font-weight: 600;">Status:</td>
            <td style="padding: 10px 14px; font-weight: 800; color: #e11d48;">VERIFICATION REJECTED</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; color: #9f1239; font-weight: 600;">Reason:</td>
            <td style="padding: 10px 14px; font-weight: 600; color: #881337;">${rejectionReason || "Verification failed during administrative review."}</td>
          </tr>
        </table>

        <div style="background-color: #f8fafc; border-left: 4px solid #6366f1; padding: 12px 16px; margin-bottom: 20px; border-radius: 4px;">
          <h4 style="margin: 0 0 6px 0; font-size: 13px; color: #1e1b4b;">Next Steps:</h4>
          <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #475569;">
            Please log into your Workspace Dashboard, navigate to <strong>Subscription</strong>, and resubmit with a clear receipt screenshot or complete the payment securely using Razorpay or PayPal.
          </p>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding: 16px 24px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center; font-size: 11px; color: #94a3b8;">
        &copy; ${new Date().getFullYear()} ${appName}. Authoritative finance dispatch.
      </td>
    </tr>
  </table>
</body>
</html>`;
    const plainText = `Payment Verification Update — Invoice #${invoiceNo}

Customer: ${customerName}
Plan: ${planName}
Amount: ${formattedAmount}
Status: VERIFICATION REJECTED
Reason: ${rejectionReason || "Verification failed during administrative review."}

Please visit your workspace subscription page to re-upload clear evidence or complete the checkout with an automated gateway.

Regards,
${appName} Finance`;
    if (config.smtpHost && config.smtpUser && config.smtpPass) {
        try {
            const isSSL = config.smtpPort === 465 || config.smtpEncryption === "ssl";
            const isSTARTTLS = config.smtpPort === 587 || config.smtpEncryption === "tls";
            const transportOptions = {
                host: config.smtpHost,
                port: config.smtpPort,
                secure: isSSL,
                auth: {
                    user: config.smtpUser,
                    pass: config.smtpPass,
                },
                tls: { rejectUnauthorized: !config.ignoreTls, minVersion: "TLSv1.2" },
            };
            if (isSTARTTLS) {
                if (config.ignoreTls)
                    transportOptions.ignoreTLS = true;
                else
                    transportOptions.requireTLS = false;
            }
            const aligned = (0, email_deliverability_1.resolveAlignedSender)({
                requestedFromEmail: config.smtpFromEmail,
                smtpUser: config.smtpUser,
            });
            const heloName = (0, email_deliverability_1.resolveHeloDomain)(aligned.fromEmail);
            if (heloName) {
                transportOptions.name = heloName;
            }
            const transporter = nodemailer_1.default.createTransport(transportOptions);
            const info = await transporter.sendMail({
                from: `"${config.smtpFromName}" <${aligned.fromEmail}>`,
                to: toEmail,
                replyTo: aligned.replyTo,
                subject,
                text: plainText,
                html: htmlContent,
            });
            return { success: true, messageId: info.messageId };
        }
        catch (err) {
            return { success: false, error: err.message };
        }
    }
    else {
        console.log("==================================================================");
        console.log(`📨 [DEV PAYMENT REJECTION EMAIL (No SMTP configured)]`);
        console.log(`   To: ${toEmail}`);
        console.log(`   Subject: ${subject}`);
        console.log(`   Reason: ${rejectionReason}`);
        console.log("==================================================================");
        return { success: true, messageId: `dev-reject-${Date.now()}` };
    }
}
/**
 * Dispatches a Calendar Event Invitation or Reminder Email with dynamic CMS template resolution.
 */
async function sendCalendarNotificationEmail(options) {
    const { toEmail, recipientName, eventTitle, eventDate, eventStartTime = "All Day", eventEndTime = "", eventLocation = "Virtual / Workspace", eventCategory = "Meeting", organizerName = "Calendar Organizer", eventDescription = "", reminderText = "Upcoming Event Notification", calendarUrl = `${(0, workspace_host_1.getRootUrl)()}/hr/calendar`, tenantId, scope = "TENANT", } = options;
    const config = await getDynamicEmailConfig({ scope, tenantId });
    const appName = config.appName || "Master HRMS";
    // Sanitize helper to prevent HTML injection in emails
    const escapeHtml = (str) => str.replace(/[&<>'"]/g, (tag) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[tag] || tag));
    const variables = {
        recipientName: escapeHtml(recipientName),
        recipient_name: escapeHtml(recipientName),
        eventTitle: escapeHtml(eventTitle),
        event_title: escapeHtml(eventTitle),
        eventDate: escapeHtml(eventDate),
        event_date: escapeHtml(eventDate),
        eventStartTime: escapeHtml(eventStartTime),
        event_start_time: escapeHtml(eventStartTime),
        eventEndTime: escapeHtml(eventEndTime),
        event_end_time: escapeHtml(eventEndTime),
        eventLocation: escapeHtml(eventLocation),
        event_location: escapeHtml(eventLocation),
        eventCategory: escapeHtml(eventCategory),
        event_category: escapeHtml(eventCategory),
        organizerName: escapeHtml(organizerName),
        organizer_name: escapeHtml(organizerName),
        eventDescription: escapeHtml(eventDescription),
        event_description: escapeHtml(eventDescription),
        reminderText: escapeHtml(reminderText),
        reminder_text: escapeHtml(reminderText),
        calendarUrl: calendarUrl,
        calendar_url: calendarUrl,
        appName: escapeHtml(appName),
        app_name: escapeHtml(appName),
        company_name: escapeHtml(appName),
    };
    // 1. Try to find customized CALENDAR template from CMS (/super/email-templates)
    let subject = "";
    let htmlBody = "";
    try {
        const page = await prisma_1.prisma.cmsPage.findFirst({
            where: { slug: "system-email-templates" },
        });
        if (page?.content) {
            const c = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            if (Array.isArray(c.templates)) {
                const found = c.templates.find((t) => t.id === "calendar-event-notification" || t.name?.toLowerCase().includes("calendar"));
                if (found) {
                    subject = found.subject;
                    htmlBody = found.html_body;
                }
            }
        }
    }
    catch (err) {
        console.warn(`[email.ts] CMS calendar template lookup error: ${err.message}`);
    }
    // 2. Default responsive HTML template if not overridden in CMS
    if (!subject || !htmlBody) {
        subject = `Calendar: {{eventTitle}} - {{eventDate}}`;
        htmlBody = `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="padding: 24px 32px; background: #0f172a; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700;">{{appName}}</h1>
        <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 13px;">{{reminderText}}</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 32px;">
        <h2 style="color: #0f172a; margin: 0 0 8px 0; font-size: 18px;">Hello {{recipientName}},</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
          You have an event notification on your calendar:
        </p>
        <div style="background: #f8fafc; border-left: 4px solid #6366f1; padding: 18px; border-radius: 6px; margin-bottom: 24px;">
          <h3 style="margin: 0 0 12px 0; color: #1e293b; font-size: 16px;">{{eventTitle}}</h3>
          <table width="100%" style="font-size: 13px; color: #475569;">
            <tr><td style="padding: 3px 0; width: 100px; font-weight: 600;">Date:</td><td>{{eventDate}}</td></tr>
            <tr><td style="padding: 3px 0; font-weight: 600;">Time:</td><td>{{eventStartTime}} {{eventEndTime}}</td></tr>
            <tr><td style="padding: 3px 0; font-weight: 600;">Category:</td><td><span style="background: #e0e7ff; color: #4338ca; padding: 2px 8px; border-radius: 4px; font-size: 11px;">{{eventCategory}}</span></td></tr>
            <tr><td style="padding: 3px 0; font-weight: 600;">Location:</td><td>{{eventLocation}}</td></tr>
            <tr><td style="padding: 3px 0; font-weight: 600;">Organizer:</td><td>{{organizerName}}</td></tr>
          </table>
          <p style="margin: 12px 0 0 0; font-size: 13px; color: #64748b; font-style: italic;">{{eventDescription}}</p>
        </div>
        <div style="text-align: center; margin-bottom: 24px;">
          <a href="{{calendarUrl}}" style="background: #4f46e5; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">Open in Calendar →</a>
        </div>
      </td>
    </tr>
  </table>
</body></html>`;
    }
    // 3. Render variables
    const renderedSubject = substituteTemplateVariables(subject, variables);
    const renderedHtml = substituteTemplateVariables(htmlBody, variables);
    const plainText = renderedHtml.replace(/<[^>]*>?/gm, " ").replace(/\s+/g, " ").trim();
    // 4. Send via Nodemailer if SMTP configured
    const hasSmtp = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
    const hasTestTransport = Boolean(mailer_factory_1.MailerFactory.testTransport);
    if (hasSmtp || hasTestTransport) {
        try {
            const transporter = await mailer_factory_1.MailerFactory.getTransporter(scope, tenantId);
            const fromEmail = config.smtpUser && config.smtpUser.includes("@") ? config.smtpUser : config.smtpFromEmail;
            const info = await transporter.sendMail({
                from: `"${config.smtpFromName}" <${fromEmail}>`,
                to: toEmail,
                replyTo: config.smtpFromEmail,
                subject: renderedSubject,
                text: plainText,
                html: renderedHtml,
            });
            return { success: true, messageId: info.messageId };
        }
        catch (err) {
            console.warn(`[email.ts] Calendar email delivery failed: ${err.message}`);
            return { success: false, error: err.message };
        }
    }
    else {
        console.log("==================================================================");
        console.log(`📨 [DEV CALENDAR NOTIFICATION EMAIL (No SMTP configured)]`);
        console.log(`   To: ${toEmail}`);
        console.log(`   Subject: ${renderedSubject}`);
        console.log(`   Event: ${eventTitle} on ${eventDate}`);
        console.log("==================================================================");
        return { success: true, messageId: `dev-calendar-${Date.now()}` };
    }
}
/**
 * Dispatches task creation, assignment, and due-date reminder emails
 * with CMS template resolution, HTML escaping, and reliable SMTP/fallback delivery.
 */
async function sendTodoNotificationEmail(options) {
    const { templateId, toEmail, assigneeName, taskTitle, assignerName = "Workspace Lead", taskDescription = "", priority = "Medium", startDate = "Not Specified", dueDate = "No Due Date", taskUrl = `${(0, workspace_host_1.getRootUrl)()}/hr/todo`, tenantId, scope = "TENANT", } = options;
    const config = await getDynamicEmailConfig({ scope, tenantId });
    const appName = config.appName || "Master HRMS";
    const escapeHtml = (str) => String(str || "").replace(/[&<>'"]/g, (tag) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[tag] || tag));
    const variables = {
        assignee_name: escapeHtml(assigneeName),
        assigneeName: escapeHtml(assigneeName),
        task_title: escapeHtml(taskTitle),
        taskTitle: escapeHtml(taskTitle),
        assigner_name: escapeHtml(assignerName),
        assignerName: escapeHtml(assignerName),
        task_description: escapeHtml(taskDescription),
        taskDescription: escapeHtml(taskDescription),
        priority: escapeHtml(priority.toUpperCase()),
        start_date: escapeHtml(startDate),
        startDate: escapeHtml(startDate),
        due_date: escapeHtml(dueDate),
        dueDate: escapeHtml(dueDate),
        task_url: taskUrl,
        taskUrl: taskUrl,
        app_name: escapeHtml(appName),
        appName: escapeHtml(appName),
        company_name: escapeHtml(appName),
        support_email: escapeHtml(config.smtpFromEmail || `support@${(0, workspace_host_1.getBaseDomain)()}`),
    };
    // 1. Try to find custom template from CMS system-email-templates
    let subject = "";
    let htmlBody = "";
    try {
        const page = await prisma_1.prisma.cmsPage.findFirst({
            where: { slug: "system-email-templates" },
        });
        if (page?.content) {
            const c = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            if (Array.isArray(c.templates)) {
                const found = c.templates.find((t) => t.id === templateId);
                if (found) {
                    subject = found.subject;
                    htmlBody = found.html_body;
                }
            }
        }
    }
    catch (err) {
        console.warn(`[email.ts] CMS task template lookup error: ${err.message}`);
    }
    // 2. Pre-approved fallback responsive HTML templates
    if (!subject || !htmlBody) {
        if (templateId === "todo-task-created") {
            subject = `New Task Assigned: {{task_title}}`;
            htmlBody = `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="padding: 24px 32px; background: #0f172a; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700;">{{app_name}}</h1>
        <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 13px;">Action Item Notification</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 32px;">
        <h2 style="color: #0f172a; margin: 0 0 8px 0; font-size: 18px;">Hello {{assignee_name}},</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
          A new actionable deliverable has been assigned to you by <strong>{{assigner_name}}</strong>:
        </p>
        <div style="background: #f8fafc; border-left: 4px solid #6366f1; padding: 18px; border-radius: 6px; margin-bottom: 24px;">
          <h3 style="margin: 0 0 12px 0; color: #1e293b; font-size: 16px;">{{task_title}}</h3>
          <table width="100%" style="font-size: 13px; color: #475569;">
            <tr><td style="padding: 4px 0; width: 110px; font-weight: 600;">Priority:</td><td><span style="background: #e0e7ff; color: #4338ca; padding: 2px 8px; border-radius: 4px; font-weight: 600; font-size: 11px;">{{priority}}</span></td></tr>
            <tr><td style="padding: 4px 0; font-weight: 600;">Start Date:</td><td>{{start_date}}</td></tr>
            <tr><td style="padding: 4px 0; font-weight: 600;">Due Date:</td><td><strong>{{due_date}}</strong></td></tr>
            <tr><td style="padding: 4px 0; font-weight: 600;">Assigner:</td><td>{{assigner_name}}</td></tr>
          </table>
          <p style="margin: 12px 0 0 0; font-size: 13px; color: #64748b; line-height: 1.5;">{{task_description}}</p>
        </div>
        <div style="text-align: center; margin-bottom: 24px;">
          <a href="{{task_url}}" style="background: #6366f1; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">Open Task in Workspace →</a>
        </div>
        <p style="color: #94a3b8; font-size: 12px; margin: 24px 0 0 0; text-align: center; border-top: 1px solid #f1f5f9; padding-top: 16px;">
          This is an automated notification from {{company_name}}. Need help? Contact <a href="mailto:{{support_email}}" style="color: #6366f1; text-decoration: none;">{{support_email}}</a>.
        </p>
      </td>
    </tr>
  </table>
</body></html>`;
        }
        else if (templateId === "todo-task-assigned") {
            subject = `Task Assigned: {{task_title}}`;
            htmlBody = `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="padding: 24px 32px; background: #0f172a; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700;">{{app_name}}</h1>
        <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 13px;">Task Assignment Update</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 32px;">
        <h2 style="color: #0f172a; margin: 0 0 8px 0; font-size: 18px;">Hello {{assignee_name}},</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
          You have been added as an assignee to the following task by <strong>{{assigner_name}}</strong>:
        </p>
        <div style="background: #f8fafc; border-left: 4px solid #3b82f6; padding: 18px; border-radius: 6px; margin-bottom: 24px;">
          <h3 style="margin: 0 0 12px 0; color: #1e293b; font-size: 16px;">{{task_title}}</h3>
          <table width="100%" style="font-size: 13px; color: #475569;">
            <tr><td style="padding: 4px 0; width: 110px; font-weight: 600;">Priority:</td><td><span style="background: #dbeafe; color: #1d4ed8; padding: 2px 8px; border-radius: 4px; font-weight: 600; font-size: 11px;">{{priority}}</span></td></tr>
            <tr><td style="padding: 4px 0; font-weight: 600;">Due Date:</td><td><strong>{{due_date}}</strong></td></tr>
            <tr><td style="padding: 4px 0; font-weight: 600;">Assigner:</td><td>{{assigner_name}}</td></tr>
          </table>
          <p style="margin: 12px 0 0 0; font-size: 13px; color: #64748b; line-height: 1.5;">{{task_description}}</p>
        </div>
        <div style="text-align: center; margin-bottom: 24px;">
          <a href="{{task_url}}" style="background: #3b82f6; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">View Assigned Task →</a>
        </div>
        <p style="color: #94a3b8; font-size: 12px; margin: 24px 0 0 0; text-align: center; border-top: 1px solid #f1f5f9; padding-top: 16px;">
          This is an automated notification from {{company_name}}. Need help? Contact <a href="mailto:{{support_email}}" style="color: #3b82f6; text-decoration: none;">{{support_email}}</a>.
        </p>
      </td>
    </tr>
  </table>
</body></html>`;
        }
        else if (templateId === "todo-task-reminder-2-days") {
            subject = `Reminder: Task due in 2 days — {{task_title}}`;
            htmlBody = `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="padding: 24px 32px; background: #0f172a; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700;">{{app_name}}</h1>
        <p style="color: #f59e0b; margin: 4px 0 0 0; font-size: 13px; font-weight: 600;">Upcoming Deadline — Due in 2 Days</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 32px;">
        <h2 style="color: #0f172a; margin: 0 0 8px 0; font-size: 18px;">Hello {{assignee_name}},</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
          This is an automated courtesy reminder that your assigned task is due in <strong>2 days</strong> on <strong>{{due_date}}</strong>:
        </p>
        <div style="background: #fffbeb; border-left: 4px solid #f59e0b; padding: 18px; border-radius: 6px; margin-bottom: 24px;">
          <h3 style="margin: 0 0 12px 0; color: #92400e; font-size: 16px;">{{task_title}}</h3>
          <table width="100%" style="font-size: 13px; color: #78350f;">
            <tr><td style="padding: 4px 0; width: 110px; font-weight: 600;">Target Due:</td><td><strong>{{due_date}}</strong></td></tr>
            <tr><td style="padding: 4px 0; font-weight: 600;">Priority:</td><td>{{priority}}</td></tr>
            <tr><td style="padding: 4px 0; font-weight: 600;">Assigner:</td><td>{{assigner_name}}</td></tr>
          </table>
          <p style="margin: 12px 0 0 0; font-size: 13px; color: #92400e; line-height: 1.5;">{{task_description}}</p>
        </div>
        <div style="text-align: center; margin-bottom: 24px;">
          <a href="{{task_url}}" style="background: #f59e0b; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">Review & Complete Task →</a>
        </div>
        <p style="color: #94a3b8; font-size: 12px; margin: 24px 0 0 0; text-align: center; border-top: 1px solid #f1f5f9; padding-top: 16px;">
          This is an automated notification from {{company_name}}. Need help? Contact <a href="mailto:{{support_email}}" style="color: #f59e0b; text-decoration: none;">{{support_email}}</a>.
        </p>
      </td>
    </tr>
  </table>
</body></html>`;
        }
        else {
            // todo-task-reminder-1-day
            subject = `Urgent Reminder: Task due tomorrow — {{task_title}}`;
            htmlBody = `<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 24px; margin: 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="padding: 24px 32px; background: #0f172a; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700;">{{app_name}}</h1>
        <p style="color: #ef4444; margin: 4px 0 0 0; font-size: 13px; font-weight: 700;">CRITICAL: Due Tomorrow (1 Day Remaining)</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 32px;">
        <h2 style="color: #0f172a; margin: 0 0 8px 0; font-size: 18px;">Hello {{assignee_name}},</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
          Your assigned task is due <strong>tomorrow</strong> on <strong>{{due_date}}</strong>. Please ensure all deliverables and checklists are finalized:
        </p>
        <div style="background: #fef2f2; border-left: 4px solid #ef4444; padding: 18px; border-radius: 6px; margin-bottom: 24px;">
          <h3 style="margin: 0 0 12px 0; color: #991b1b; font-size: 16px;">{{task_title}}</h3>
          <table width="100%" style="font-size: 13px; color: #991b1b;">
            <tr><td style="padding: 4px 0; width: 110px; font-weight: 600;">Due Tomorrow:</td><td><strong>{{due_date}}</strong></td></tr>
            <tr><td style="padding: 4px 0; font-weight: 600;">Priority:</td><td><strong style="color: #dc2626;">{{priority}}</strong></td></tr>
            <tr><td style="padding: 4px 0; font-weight: 600;">Assigner:</td><td>{{assigner_name}}</td></tr>
          </table>
          <p style="margin: 12px 0 0 0; font-size: 13px; color: #7f1d1d; line-height: 1.5;">{{task_description}}</p>
        </div>
        <div style="text-align: center; margin-bottom: 24px;">
          <a href="{{task_url}}" style="background: #ef4444; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">Complete Task Now →</a>
        </div>
        <p style="color: #94a3b8; font-size: 12px; margin: 24px 0 0 0; text-align: center; border-top: 1px solid #f1f5f9; padding-top: 16px;">
          This is an automated notification from {{company_name}}. Need help? Contact <a href="mailto:{{support_email}}" style="color: #ef4444; text-decoration: none;">{{support_email}}</a>.
        </p>
      </td>
    </tr>
  </table>
</body></html>`;
        }
    }
    // 3. Render variables
    const renderedSubject = substituteTemplateVariables(subject, variables);
    const renderedHtml = substituteTemplateVariables(htmlBody, variables);
    const plainText = renderedHtml.replace(/<[^>]*>?/gm, " ").replace(/\s+/g, " ").trim();
    // 4. Send via Nodemailer if SMTP configured
    const hasSmtp = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
    const hasTestTransport = Boolean(mailer_factory_1.MailerFactory.testTransport);
    if (hasSmtp || hasTestTransport) {
        try {
            const transporter = await mailer_factory_1.MailerFactory.getTransporter(scope, tenantId);
            const fromEmail = config.smtpUser && config.smtpUser.includes("@") ? config.smtpUser : config.smtpFromEmail;
            const info = await transporter.sendMail({
                from: `"${config.smtpFromName}" <${fromEmail}>`,
                to: toEmail,
                replyTo: config.smtpFromEmail,
                subject: renderedSubject,
                text: plainText,
                html: renderedHtml,
            });
            return { success: true, messageId: info.messageId };
        }
        catch (err) {
            console.warn(`[email.ts] Todo task email delivery failed: ${err.message}`);
            return { success: false, error: err.message };
        }
    }
    else {
        console.log("==================================================================");
        console.log(`📨 [DEV TASK NOTIFICATION EMAIL (${templateId})]`);
        console.log(`   To: ${toEmail}`);
        console.log(`   Subject: ${renderedSubject}`);
        console.log(`   Task: ${taskTitle} | Priority: ${priority}`);
        console.log(`   Action URL: ${taskUrl}`);
        console.log("==================================================================");
        return { success: true, messageId: `dev-todo-${Date.now()}` };
    }
}
// ─── MASTERHRMS ONBOARDING & ACCOUNT SECURITY EMAILS ──────────────────────────
const branded_email_templates_1 = require("./branded-email-templates");
const email_outbox_service_1 = require("../services/email-outbox.service");
/**
 * Send Email Verification Email (Single-use expiring token & 6-digit code)
 */
async function sendEmailVerificationEmail(options) {
    const { toEmail, userName, verificationUrl, otpCode, expiryMinutes = 60, tenantId, scope = "PLATFORM" } = options;
    const config = await getDynamicEmailConfig({ scope, tenantId });
    const html = (0, branded_email_templates_1.renderEmailVerificationTemplate)({
        userName,
        verificationUrl,
        otpCode,
        expiryMinutes,
        options: {
            appName: config.appName,
            logoUrl: config.logoUrl,
            supportEmail: config.smtpFromEmail,
        },
    });
    const subject = `Verify Your Email Address — ${config.appName || "MasterHRMS"}`;
    const text = `Hello ${userName},\n\nPlease verify your email to activate your ${config.appName || "MasterHRMS"} workspace:\n${verificationUrl}\n\nOr enter this 6-digit verification code: ${otpCode} (Valid for ${expiryMinutes} minutes).\n\nIf you did not request this, please ignore this email.`;
    const hasSmtp = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
    const hasTestTransport = Boolean(mailer_factory_1.MailerFactory.testTransport);
    if (hasSmtp || hasTestTransport) {
        try {
            const queued = await email_outbox_service_1.EmailOutboxService.queueEmail({
                tenantId,
                to: toEmail,
                subject,
                html,
                text,
                fromName: config.smtpFromName,
                fromEmail: config.smtpFromEmail,
                eventType: "auth.email_verification",
                idempotencyKey: `verify:${toEmail}:${otpCode}`,
                metadata: { scope },
            });
            return { success: true, messageId: queued.eventId };
        }
        catch (err) {
            console.warn(`[email.ts] Email verification outbox enqueue failed: ${err.message}`);
            return { success: false, error: err.message };
        }
    }
    else {
        console.log("==================================================================");
        console.log(`📨 [DEV EMAIL VERIFICATION]`);
        console.log(`   To: ${toEmail}`);
        console.log(`   Verification Link: ${verificationUrl}`);
        console.log(`   Verification Code: [${otpCode}]`);
        console.log("==================================================================");
        return { success: true, messageId: `dev-verify-${Date.now()}` };
    }
}
/**
 * Send Welcome Email after successful tenant provisioning and trial activation
 */
async function sendWelcomeEmail(options) {
    const { toEmail, userName, companyName, workspaceUrl, loginUrl, loginEmail = options.toEmail, username = options.toEmail, password, planName = "Standard Plan", trialDays = 14, tenantId, scope = "PLATFORM", } = options;
    const config = await getDynamicEmailConfig({ scope, tenantId });
    const resolvedLoginUrl = loginUrl || `${workspaceUrl.replace(/\/+$/, "")}/login`;
    const effectivePassword = password || "(Set during workspace activation)";
    // Prefer customized "et-1" Welcome Email template from CMS when available
    let subject = `Welcome to MasterHRMS — ${companyName} Account Access & Login Credentials`;
    let html = "";
    try {
        const page = await prisma_1.prisma.cmsPage.findFirst({ where: { slug: "system-email-templates" } });
        if (page?.content) {
            const c = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            const found = Array.isArray(c.templates) ? c.templates.find((t) => t.id === "et-1") : null;
            if (found?.html_body && String(found.html_body).includes("{{login_email}}")) {
                const vars = {
                    company_name: companyName,
                    admin_name: userName,
                    user_name: userName,
                    plan_name: planName,
                    login_url: resolvedLoginUrl,
                    workspace_url: workspaceUrl || resolvedLoginUrl,
                    login_email: loginEmail,
                    username,
                    email: loginEmail,
                    password: effectivePassword,
                    support_email: config.smtpFromEmail || `support@${(0, workspace_host_1.getBaseDomain)()}`,
                    app_name: config.appName || "MasterHRMS",
                    tenant_logo_url: config.logoUrl || "",
                    platform_logo_url: config.logoUrl || "",
                };
                subject = substituteTemplateVariables(found.subject || subject, vars);
                html = substituteTemplateVariables(found.html_body, vars);
            }
        }
    }
    catch {
        // Fall back to canonical renderer below
    }
    if (!html) {
        html = (0, branded_email_templates_1.renderWelcomeTemplate)({
            userName,
            companyName,
            workspaceUrl,
            loginUrl: resolvedLoginUrl,
            trialDays,
            options: {
                appName: config.appName,
                logoUrl: config.logoUrl,
                supportEmail: config.smtpFromEmail,
            },
        });
        const credsBlock = `<div style="margin:20px 0;padding:16px 20px;border-radius:10px;background:#f8fafc;border:1px solid #cbd5e1;font-family:-apple-system,Segoe UI,Roboto,sans-serif;">
      <p style="margin:0 0 10px 0;font-size:13px;font-weight:700;color:#0f172a;">Account Access &amp; Login Credentials</p>
      <table width="100%" style="font-size:13px;color:#334155;">
        <tr><td style="padding:4px 0;font-weight:600;width:160px;">Login URL:</td><td><a href="${resolvedLoginUrl}" style="color:#0d6efd;">${resolvedLoginUrl}</a></td></tr>
        <tr><td style="padding:4px 0;font-weight:600;">Username / Email ID:</td><td><strong>${loginEmail}</strong></td></tr>
        <tr><td style="padding:4px 0;font-weight:600;">Password:</td><td><code style="background:#e2e8f0;padding:2px 6px;border-radius:4px;font-weight:700;">${effectivePassword}</code></td></tr>
        <tr><td style="padding:4px 0;font-weight:600;">Assigned Plan:</td><td>${planName}</td></tr>
      </table>
    </div>`;
        html = html.includes("</body>") ? html.replace("</body>", `${credsBlock}</body>`) : `${html}${credsBlock}`;
    }
    const text = `Hello ${userName},\n\nWelcome to MasterHRMS! Your workspace for ${companyName} (${planName}) is ready.\n\nAccount Access Credentials:\n- Login URL: ${resolvedLoginUrl}\n- Username / Email ID: ${loginEmail}\n- Password: ${effectivePassword}\n\nPlease change your password after your first sign-in.\n\nBest regards,\nMasterHRMS Team`;
    const hasSmtp = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
    const hasTestTransport = Boolean(mailer_factory_1.MailerFactory.testTransport);
    if (hasSmtp || hasTestTransport) {
        try {
            const queued = await email_outbox_service_1.EmailOutboxService.queueEmail({
                tenantId,
                to: toEmail,
                subject,
                html,
                text,
                fromName: config.smtpFromName,
                fromEmail: config.smtpFromEmail,
                eventType: "onboarding.welcome_email",
                idempotencyKey: `welcome:${tenantId || toEmail}`,
                metadata: { scope },
            });
            return { success: true, messageId: queued.eventId };
        }
        catch (err) {
            console.warn(`[email.ts] Welcome email outbox enqueue failed: ${err.message}`);
            return { success: false, error: err.message };
        }
    }
    else {
        console.log("==================================================================");
        console.log(`📨 [DEV WELCOME EMAIL]`);
        console.log(`   To: ${toEmail}`);
        console.log(`   Company: ${companyName}`);
        console.log(`   Workspace URL: ${workspaceUrl}`);
        console.log("==================================================================");
        return { success: true, messageId: `dev-welcome-${Date.now()}` };
    }
}
/**
 * Compiles the canonical MasterHRMS Tenant Administrator Activation Invitation Email
 * using the Universal Email Design System (and honors any Super Admin CMS override
 * saved under `system-email-templates` with id `tenant-onboarding-invitation`).
 * Shared by both production tenant creation/resend AND the Demo Mail Generation Studio.
 */
async function renderTenantOnboardingInvitationMail(options) {
    const { toEmail, adminName, companyName, activationUrl, workspaceUrl, planName = "Enterprise Plan", expiresInHours = 72, tenantId, brandColor, logoUrl, scope = "PLATFORM", } = options;
    const config = await getDynamicEmailConfig({ scope, tenantId });
    const appName = config.appName || "MasterHRMS";
    const supportEmail = config.smtpFromEmail || `support@${(0, workspace_host_1.getBaseDomain)()}`;
    const cleanWorkspaceUrl = workspaceUrl || `https://${(0, workspace_host_1.getBaseDomain)()}`;
    const safeAdmin = adminName.replace(/[<>&"]/g, "");
    const safeCompany = companyName.replace(/[<>&"]/g, "");
    const safePlan = planName.replace(/[<>&"]/g, "");
    const vars = {
        company_name: safeCompany,
        tenant_name: safeCompany,
        admin_name: safeAdmin,
        admin_email: toEmail,
        plan_name: safePlan,
        workspace_url: cleanWorkspaceUrl,
        activation_url: activationUrl,
        expires_in_hours: String(expiresInHours),
        support_email: supportEmail,
        app_name: appName,
        tenant_logo_url: logoUrl || config.logoUrl || "",
        tenant_brand_color: brandColor || "#18181b",
        tenant_tagline: `${safePlan} · Enterprise Workforce Suite`,
        platform_name: appName,
        platform_logo_url: config.logoUrl || "",
        platform_tagline: "Smart HR. Better Workforce.",
        platform_support_email: supportEmail,
        platform_website: `https://${(0, workspace_host_1.getBaseDomain)()}`,
        platform_website_label: (0, workspace_host_1.getBaseDomain)(),
        platform_copyright: `© ${new Date().getFullYear()} ${appName}. All rights reserved.`,
    };
    let rawSubject = `Activate Your {{company_name}} Workspace on ${appName}`;
    let rawHtml = "";
    // 1. Honor customized Super Admin CMS template if present
    try {
        const page = await prisma_1.prisma.cmsPage.findFirst({ where: { slug: "system-email-templates" } });
        if (page?.content) {
            const c = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            if (Array.isArray(c.templates)) {
                const match = c.templates.find((t) => t.id === "tenant-onboarding-invitation");
                if (match?.html_body) {
                    rawSubject = match.subject || rawSubject;
                    rawHtml = match.html_body;
                }
            }
        }
    }
    catch {
        // Fall back gracefully to canonical Universal template
    }
    // 2. Fallback to Universal Email Design System template
    if (!rawHtml) {
        const { UNIVERSAL_SUPER_ADMIN_TEMPLATES } = await Promise.resolve().then(() => __importStar(require("./email-design-system/super-templates")));
        const canonical = UNIVERSAL_SUPER_ADMIN_TEMPLATES.find((t) => t.id === "tenant-onboarding-invitation");
        if (canonical) {
            rawSubject = canonical.subject;
            rawHtml = canonical.html_body;
        }
    }
    const { substituteUniversalEmailVars } = await Promise.resolve().then(() => __importStar(require("./email-design-system")));
    const subject = substituteTemplateVariables(rawSubject, vars);
    const html = rawHtml
        ? substituteUniversalEmailVars(rawHtml, vars)
        : `<p>Hello ${safeAdmin}, activate your ${safeCompany} workspace: <a href="${activationUrl}">${activationUrl}</a></p>`;
    const text = `Hello ${adminName},\n\nYour organization workspace for ${companyName} (${planName}) on ${appName} is ready for activation.\n\nOnboarding Steps:\n1. Verify Email (6-digit OTP)\n2. Create Administrator Password\n3. Set Up Personal & Company Profile\n4. Live Workspace Initialization & Guided Tour\n\nActivate your administrator account:\n${activationUrl}\n\nOrganization: ${companyName}\nAdministrator Email: ${toEmail}\nWorkspace URL: ${cleanWorkspaceUrl}\nLink Validity: Expires in ${expiresInHours} hours\n\nNeed help? Contact ${supportEmail}.`;
    return {
        subject,
        html,
        text,
        templateId: "tenant-onboarding-invitation",
        fromName: config.smtpFromName || appName,
        fromEmail: config.smtpFromEmail || supportEmail,
        supportEmail,
        variables: vars,
    };
}
/**
 * Send Tenant Administrator Activation Invitation Email (unique time-limited activation URL).
 * Uses a per-dispatch nonce in idempotencyKey so Super Admin resend-invitation always delivers.
 */
async function sendTenantInvitationEmail(options) {
    const { toEmail, adminName, companyName, activationUrl, workspaceUrl, planName = "Enterprise Plan", expiresInHours = 72, tenantId, dispatchNonce = `${Date.now()}`, scope = "PLATFORM", } = options;
    const config = await getDynamicEmailConfig({ scope, tenantId });
    const compiled = await renderTenantOnboardingInvitationMail({
        toEmail,
        adminName,
        companyName,
        activationUrl,
        workspaceUrl,
        planName,
        expiresInHours,
        tenantId,
        scope,
    });
    const { subject, html, text } = compiled;
    let hasResend = false;
    try {
        const emailGroup = await settings_service_1.SettingsService.getGroup(scope, scope === "TENANT" ? (tenantId ?? null) : null, "email", {
            decryptSecrets: true,
        });
        hasResend = emailGroup?.["email.provider_type"] === "resend" && Boolean(emailGroup?.["email.resend_api_key"]);
    }
    catch {
        hasResend = false;
    }
    const hasSmtp = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
    const hasTestTransport = Boolean(mailer_factory_1.MailerFactory.testTransport);
    if (hasSmtp || hasResend || hasTestTransport) {
        try {
            const queued = await email_outbox_service_1.EmailOutboxService.queueEmail({
                tenantId,
                to: toEmail,
                subject,
                html,
                text,
                fromName: config.smtpFromName,
                fromEmail: config.smtpFromEmail,
                eventType: "onboarding.tenant_invitation",
                idempotencyKey: `tenant-invite:${tenantId || toEmail}:${dispatchNonce}`,
                metadata: { scope, companyName },
            });
            return { success: true, messageId: queued.eventId, mode: "outbox" };
        }
        catch (err) {
            console.warn(`[email.ts] Tenant invitation email enqueue failed: ${err.message}`);
            return { success: false, error: err.message };
        }
    }
    else {
        console.log("==================================================================");
        console.log(`📨 [DEV TENANT ACTIVATION INVITATION]`);
        console.log(`   To: ${toEmail}`);
        console.log(`   Admin: ${adminName} | Company: ${companyName}`);
        console.log(`   Activation URL: ${activationUrl}`);
        console.log("==================================================================");
        return { success: true, messageId: `dev-invite-${Date.now()}`, mode: "dev_log" };
    }
}
/**
 * Send Password Changed Confirmation Security Notification
 */
async function sendPasswordChangedEmail(options) {
    const { toEmail, userName, changedAt = new Date().toUTCString(), loginUrl = "https://app.masterhrms.com/login", tenantId, scope = "PLATFORM" } = options;
    const config = await getDynamicEmailConfig({ scope, tenantId });
    const html = (0, branded_email_templates_1.renderPasswordChangedTemplate)({
        userName,
        changedAt,
        loginUrl,
        options: {
            appName: config.appName,
            logoUrl: config.logoUrl,
            supportEmail: config.smtpFromEmail,
        },
    });
    const subject = `Security Alert: Your ${config.appName || "MasterHRMS"} Password Was Changed`;
    const text = `Hello ${userName},\n\nThe password for your ${config.appName || "MasterHRMS"} account was updated on ${changedAt}.\n\nAll existing sessions have been terminated. Sign in with your new password: ${loginUrl}\n\nIf you did not make this change, please contact support immediately.`;
    const hasSmtp = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
    const hasTestTransport = Boolean(mailer_factory_1.MailerFactory.testTransport);
    if (hasSmtp || hasTestTransport) {
        try {
            const queued = await email_outbox_service_1.EmailOutboxService.queueEmail({
                tenantId,
                to: toEmail,
                subject,
                html,
                text,
                fromName: config.smtpFromName,
                fromEmail: config.smtpFromEmail,
                eventType: "security.password_changed",
                metadata: { scope },
            });
            return { success: true, messageId: queued.eventId };
        }
        catch (err) {
            console.warn(`[email.ts] Password changed notification outbox enqueue failed: ${err.message}`);
            return { success: false, error: err.message };
        }
    }
    else {
        console.log("==================================================================");
        console.log(`📨 [DEV PASSWORD CHANGED ALERT]`);
        console.log(`   To: ${toEmail}`);
        console.log(`   Timestamp: ${changedAt}`);
        console.log("==================================================================");
        return { success: true, messageId: `dev-pwd-change-${Date.now()}` };
    }
}
/**
 * Send Two-Factor Security Notification (Enabled, Disabled, or Backup Code Used)
 */
async function sendTwoFactorSecurityEmail(options) {
    const { toEmail, userName, action, timestamp = new Date().toUTCString(), tenantId, scope = "PLATFORM" } = options;
    const config = await getDynamicEmailConfig({ scope, tenantId });
    const html = (0, branded_email_templates_1.renderTwoFactorStatusTemplate)({
        userName,
        action,
        timestamp,
        options: {
            appName: config.appName,
            logoUrl: config.logoUrl,
            supportEmail: config.smtpFromEmail,
        },
    });
    const subject = `Security Alert: 2FA ${action === "ENABLED" ? "Activated" : action === "DISABLED" ? "Disabled" : "Backup Code Used"} — ${config.appName || "MasterHRMS"}`;
    const text = `Hello ${userName},\n\nSecurity Event: Two-Factor Authentication was ${action} on your account at ${timestamp}.\n\nIf you did not perform this action, contact security immediately.`;
    await email_outbox_service_1.EmailOutboxService.queueEmail({
        tenantId,
        to: toEmail,
        subject,
        html,
        text,
        eventType: `security.2fa_${action.toLowerCase()}`,
    }).catch((err) => console.warn("[EmailOutbox] 2FA security enqueue error:", err.message));
    return { success: true, messageId: `dev-2fa-${Date.now()}` };
}
/**
 * Send Free Trial Activated Notification
 */
async function sendTrialActivatedEmail(options) {
    const { toEmail, adminName, companyName, trialEndsAt, trialDays = 14, dashboardUrl, tenantId, scope = "PLATFORM" } = options;
    const config = await getDynamicEmailConfig({ scope, tenantId });
    const html = (0, branded_email_templates_1.renderTrialActivatedTemplate)({
        companyName,
        adminName,
        trialEndsAt,
        trialDays,
        dashboardUrl,
        options: {
            appName: config.appName,
            logoUrl: config.logoUrl,
            supportEmail: config.smtpFromEmail,
        },
    });
    const subject = `Free Trial Activated for ${companyName} — ${config.appName || "MasterHRMS"}`;
    const text = `Hello ${adminName},\n\nYour 14-day free trial for ${companyName} is active through ${trialEndsAt}.\n\nAccess Dashboard: ${dashboardUrl}`;
    await email_outbox_service_1.EmailOutboxService.queueEmail({
        tenantId,
        to: toEmail,
        subject,
        html,
        text,
        eventType: "billing.trial_activated",
    }).catch((err) => console.warn("[EmailOutbox] trial activated enqueue error:", err.message));
    return { success: true, messageId: `dev-trial-${Date.now()}` };
}
