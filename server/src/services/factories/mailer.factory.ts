/**
 * MASTERHRMS — S-Track Step S2: Mailer Runtime Factory
 *
 * Implements a dynamic, hot-reloadable Nodemailer transporter pool with:
 * 1. Scope-aware transporter caching (PLATFORM vs TENANT).
 * 2. Automatic configuration resolution from SettingsService with fallback to .env.
 * 3. Graceful closure of obsolete transports on settings changes.
 * 4. Zero secret leakage in logs, errors, or telemetry.
 * 5. Safe connection verification without crashing calling processes.
 * 6. Test transport support for mock-driven integration tests.
 */

import nodemailer, { Transporter } from "nodemailer";
import crypto from "crypto";
import { resilientFetch } from "../../lib/resilient-http";
import { SettingsService, SettingScopeType } from "../settings/settings.service";
import { getBaseDomain } from "../../lib/workspace-host";
import { resolveAlignedSender, resolveHeloDomain } from "../../lib/email-deliverability";

export interface ResolvedSmtpSettings {
  providerType: string;
  host: string;
  port: number;
  user: string;
  pass: string;
  encryption: "ssl" | "tls" | "none";
  fromName: string;
  fromEmail: string;
  replyTo?: string;
  ignoreTls: boolean;
  fingerprint: string;
}

export interface MailerSendOptions {
  scope?: SettingScopeType;
  tenantId?: string | null;
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  subject: string;
  html?: string;
  text?: string;
  fromName?: string;
  fromEmail?: string;
  replyTo?: string;
  attachments?: any[];
}

interface CachedTransporter {
  transporter: Transporter;
  settings: ResolvedSmtpSettings;
  createdAt: number;
}

export class MailerFactory {
  // Transporter instance pool keyed by scope identity: "PLATFORM" or "TENANT:${tenantId}"
  private static transporterPool = new Map<string, CachedTransporter>();
  private static testTransport: Transporter | null = null;

  /**
   * For testing purposes only: allows injecting a test transport (e.g. mock / memory stream).
   */
  static setTestTransport(transport: Transporter | null): void {
    this.testTransport = transport;
  }

  /**
   * Build pool key from scope and tenantId
   */
  private static getPoolKey(scope: SettingScopeType, tenantId?: string | null): string {
    if (scope === "TENANT" && tenantId) {
      return `TENANT:${tenantId}`;
    }
    return "PLATFORM";
  }

  /**
   * Compute deterministic config fingerprint to detect changes
   */
  private static computeFingerprint(s: Omit<ResolvedSmtpSettings, "fingerprint">): string {
    const raw = `${s.providerType}|${s.host}|${s.port}|${s.user}|${s.pass}|${s.encryption}|${s.ignoreTls}`;
    return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
  }

  /**
   * Resolve current SMTP settings dynamically from SettingsService with fallback to environment
   */
  static async resolveSettings(
    scope: SettingScopeType = "PLATFORM",
    tenantId?: string | null
  ): Promise<ResolvedSmtpSettings> {
    let providerType = "smtp";
    let host = process.env.SMTP_HOST || "";
    let port = parseInt(process.env.SMTP_PORT || "587", 10);
    let user = process.env.SMTP_USER || "";
    let pass = process.env.SMTP_PASS || "";
    let encryption: "ssl" | "tls" | "none" = (process.env.SMTP_ENCRYPTION || "tls") as any;
    let fromName = process.env.SMTP_FROM_NAME || "Master HRMS";
    let fromEmail = process.env.SMTP_FROM_EMAIL || user || `notifications@${getBaseDomain()}`;
    let replyTo: string | undefined = undefined;
    let ignoreTls = process.env.SMTP_IGNORE_TLS === "true";

    try {
      const scopesToCheck: Array<{ s: SettingScopeType; id: string | null }> =
        scope === "TENANT" && tenantId
          ? [
              { s: "TENANT", id: tenantId },
              { s: "PLATFORM", id: null },
            ]
          : [{ s: "PLATFORM", id: null }];

      let loadedFromRegistry = false;
      for (const target of scopesToCheck) {
        const emailGroup = await SettingsService.getGroup(target.s, target.id, "email", {
          decryptSecrets: true,
        }).catch(() => null);

        if (emailGroup?.values && emailGroup.values["email.smtp_host"]) {
          const v = emailGroup.values;
          if (v["email.provider_type"]) providerType = String(v["email.provider_type"]);
          if (v["email.smtp_host"]) host = String(v["email.smtp_host"]).trim();
          if (v["email.smtp_port"] !== undefined && v["email.smtp_port"] !== null) {
            port = Number(v["email.smtp_port"]);
          }
          if (v["email.smtp_user"]) user = String(v["email.smtp_user"]).trim();
          if (v["email.smtp_password"] && !String(v["email.smtp_password"]).includes("••••")) {
            pass = String(v["email.smtp_password"]).trim();
          }
          if (v["email.smtp_encryption"]) encryption = v["email.smtp_encryption"] as any;
          if (v["email.from_name"]) fromName = String(v["email.from_name"]).trim();
          if (v["email.from_email"]) fromEmail = String(v["email.from_email"]).trim();
          else if (user.includes("@")) fromEmail = user;
          if (v["email.reply_to"]) replyTo = String(v["email.reply_to"]).trim();
          if (v["email.ignore_tls"] !== undefined) ignoreTls = Boolean(v["email.ignore_tls"]);
          loadedFromRegistry = true;
          break;
        }
      }

      if (!loadedFromRegistry) {
        // Legacy fallback check to system-platform-settings in cmsPage
        try {
          const { prisma } = await import("../../prisma");
          const page = await prisma.cmsPage.findFirst({
            where: { slug: { in: ["system-platform-settings", "global-super-settings"] } },
            orderBy: { updatedAt: "desc" },
          });
          if (page?.content) {
            const c = typeof page.content === "string" ? JSON.parse(page.content) : (page.content as any);
            if (c.smtpHost) host = String(c.smtpHost).trim();
            if (c.smtpPort) port = Number(c.smtpPort);
            if (c.smtpUser) user = String(c.smtpUser).trim();
            const passVal = c.smtpPass || c.smtpPassword;
            if (passVal && !String(passVal).includes("••••")) pass = String(passVal).trim();
            if (c.smtpEncryption) encryption = c.smtpEncryption;
            if (c.smtpFromName) fromName = c.smtpFromName;
            if (c.smtpFromEmail) fromEmail = c.smtpFromEmail;
            if (c.smtpReplyTo) replyTo = c.smtpReplyTo;
            if (c.smtpIgnoreTls !== undefined) ignoreTls = Boolean(c.smtpIgnoreTls);
          }
        } catch {}
      }
    } catch (err: any) {
      console.warn(`[MailerFactory] Failed to resolve settings for ${scope}:${tenantId}:`, err?.message);
    }

    const rawSettings = {
      providerType,
      host,
      port,
      user,
      pass,
      encryption,
      fromName,
      fromEmail,
      replyTo,
      ignoreTls,
    };

    return {
      ...rawSettings,
      fingerprint: this.computeFingerprint(rawSettings),
    };
  }

  /**
   * Build Nodemailer transport options from resolved settings
   */
  private static buildTransportOptions(settings: ResolvedSmtpSettings): any {
    const isSecure = settings.encryption === "ssl" || settings.port === 465;

    const tlsOptions: any = {
      minVersion: "TLSv1.2",
      rejectUnauthorized: !settings.ignoreTls,
    };

    const heloName = resolveHeloDomain(settings.fromEmail || settings.user);

    return {
      host: settings.host,
      port: settings.port,
      secure: isSecure,
      ...(heloName ? { name: heloName } : {}),
      auth: settings.user && settings.pass ? { user: settings.user, pass: settings.pass } : undefined,
      tls: tlsOptions,
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
      connectionTimeout: 12000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
    };
  }

  /**
   * Get or create a cached Transporter instance for the specified scope.
   * If settings changed since last creation, the obsolete transporter is closed gracefully
   * and a fresh transporter is initialized without restarting the server.
   */
  static async getTransporter(
    scope: SettingScopeType = "PLATFORM",
    tenantId?: string | null
  ): Promise<Transporter> {
    if (this.testTransport) {
      return this.testTransport;
    }

    const poolKey = this.getPoolKey(scope, tenantId);
    const currentSettings = await this.resolveSettings(scope, tenantId);
    const cached = this.transporterPool.get(poolKey);

    // Reuse existing transporter if settings fingerprint matches
    if (cached && cached.settings.fingerprint === currentSettings.fingerprint) {
      return cached.transporter;
    }

    // Settings changed or first initialization: close old transporter if any
    if (cached) {
      try {
        cached.transporter.close();
      } catch (closeErr: any) {
        console.warn(`[MailerFactory] Error closing old transporter for ${poolKey}:`, closeErr?.message);
      }
    }

    // Create new transporter
    const transportOptions = this.buildTransportOptions(currentSettings);
    const newTransporter = nodemailer.createTransport(transportOptions);

    this.transporterPool.set(poolKey, {
      transporter: newTransporter,
      settings: currentSettings,
      createdAt: Date.now(),
    });

    return newTransporter;
  }

  /**
   * Verify SMTP connection for specified scope without crashing on error
   */
  static async verifyConnection(
    scope: SettingScopeType = "PLATFORM",
    tenantId?: string | null
  ): Promise<{ ok: boolean; message: string; error?: string; errorType?: "DNS" | "TCP" | "TLS" | "AUTH" | "CONFIG" | "UNKNOWN" }> {
    try {
      const currentSettings = await this.resolveSettings(scope, tenantId);
      if (!currentSettings.host) {
        return {
          ok: false,
          message: "SMTP Host is not configured.",
          error: "CONFIGURATION_ERROR: SMTP_HOST is blank.",
          errorType: "CONFIG",
        };
      }

      const transporter = await this.getTransporter(scope, tenantId);
      if (this.testTransport) {
        return { ok: true, message: "Test transport connection verified successfully." };
      }

      await transporter.verify();
      return { ok: true, message: `SMTP socket handshake and authentication to ${currentSettings.host}:${currentSettings.port} verified successfully.` };
    } catch (err: any) {
      // Sanitize error message to prevent leaking credentials
      const rawMsg = err?.message || "Connection failed";
      const sanitized = rawMsg.replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***");
      const code = err?.code || "";
      const responseCode = err?.responseCode || 0;

      let errorType: "DNS" | "TCP" | "TLS" | "AUTH" | "CONFIG" | "UNKNOWN" = "UNKNOWN";
      if (code === "ENOTFOUND" || code === "EAI_AGAIN" || sanitized.includes("getaddrinfo")) {
        errorType = "DNS";
      } else if (code === "ECONNREFUSED" || code === "ETIMEDOUT" || code === "ECONNRESET" || sanitized.includes("connect ECONNREFUSED")) {
        errorType = "TCP";
      } else if (code === "ESOCKET" || sanitized.includes("self signed") || sanitized.includes("certificate") || sanitized.includes("TLS") || sanitized.includes("SSL")) {
        errorType = "TLS";
      } else if (responseCode === 535 || code === "EAUTH" || sanitized.includes("Username and Password not accepted") || sanitized.includes("authentication failed")) {
        errorType = "AUTH";
      }

      return {
        ok: false,
        message: `SMTP handshake failed [${errorType}]: ${sanitized}`,
        error: sanitized,
        errorType,
      };
    }
  }

  /**
   * Dispatch an email using the active dynamic transporter
   */
  static async sendMail(options: MailerSendOptions): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      const scope = options.scope || "PLATFORM";
      const emailGroup = await SettingsService.getGroup(scope, options.tenantId || null, "email", {
        decryptSecrets: true,
      }).catch(() => null);
      const ev = emailGroup?.values || {};
      const providerType = String(ev["email.provider_type"] || "smtp").toLowerCase();

      // Native Resend HTTPS API dispatch when Resend is the active email driver
      if (providerType === "resend") {
        const resendKey = String(ev["email.resend_api_key"] || process.env.RESEND_API_KEY || "").trim();
        if (!resendKey) {
          return { success: false, error: "Resend API key is not configured." };
        }
        const fromName = options.fromName || String(ev["email.resend_from_name"] || ev["email.from_name"] || "Master HRMS").trim();
        const fromEmail = options.fromEmail || String(ev["email.resend_from_email"] || ev["email.from_email"] || `notifications@${getBaseDomain()}`).trim();
        const replyTo = options.replyTo || String(ev["email.resend_reply_to"] || ev["email.reply_to"] || "").trim() || undefined;
        const resendIdempotencyKey =
          (options as any).idempotencyKey ||
          (options as any).eventId ||
          undefined;
        const resendRes = await resilientFetch("https://api.resend.com/emails", {
          provider: "resend",
          operation: "send_email",
          method: "POST",
          timeoutMs: 8000,
          maxRetries: 2,
          idempotencyKey: resendIdempotencyKey,
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: `${fromName} <${fromEmail}>`,
            to: Array.isArray(options.to) ? options.to : [options.to],
            ...(options.cc ? { cc: Array.isArray(options.cc) ? options.cc : [options.cc] } : {}),
            ...(options.bcc ? { bcc: Array.isArray(options.bcc) ? options.bcc : [options.bcc] } : {}),
            subject: options.subject,
            html: options.html,
            text: options.text,
            ...(replyTo ? { reply_to: replyTo } : {}),
          }),
        });
        const rJson: any = await resendRes.json().catch(() => ({}));
        if (!resendRes.ok) {
          return { success: false, error: rJson?.message || `Resend API rejected request (HTTP ${resendRes.status})` };
        }
        return { success: true, messageId: rJson?.id || "resend-dispatched" };
      }

      const transporter = await this.getTransporter(scope, options.tenantId);
      const settings = await this.resolveSettings(scope, options.tenantId);

      const aligned = resolveAlignedSender({
        requestedFromEmail: options.fromEmail || settings.fromEmail,
        smtpUser: settings.user,
        requestedReplyTo: options.replyTo || settings.replyTo,
      });
      const primaryFromEmail = aligned.fromEmail;
      const resolvedFromName = options.fromName || settings.fromName;
      const fromHeader = `"${resolvedFromName}" <${primaryFromEmail}>`;
      const baseMail = {
        to: options.to,
        ...(options.cc && (Array.isArray(options.cc) ? options.cc.length > 0 : options.cc) ? { cc: options.cc } : {}),
        ...(options.bcc && (Array.isArray(options.bcc) ? options.bcc.length > 0 : options.bcc) ? { bcc: options.bcc } : {}),
        subject: options.subject,
        html: options.html,
        text: options.text,
        replyTo: aligned.replyTo || primaryFromEmail,
        attachments: options.attachments,
      };

      let result: any;
      try {
        result = await transporter.sendMail({
          ...baseMail,
          from: fromHeader,
        });
      } catch (sendErr: any) {
        const authUserIsEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.user);
        if (
          /550|5\.7\.1|relay|sender.*not allowed|SendAsDenied|mail from|owned by/i.test(
            String(sendErr?.message || "")
          ) &&
          authUserIsEmail &&
          primaryFromEmail.toLowerCase() !== settings.user.toLowerCase()
        ) {
          result = await transporter.sendMail({
            ...baseMail,
            from: `"${resolvedFromName}" <${settings.user}>`,
            replyTo: primaryFromEmail,
          });
        } else {
          throw sendErr;
        }
      }

      return { success: true, messageId: result.messageId };
    } catch (err: any) {
      const sanitized = (err?.message || "Failed to dispatch email").replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***");
      console.error("[MailerFactory.sendMail] Dispatch error:", sanitized);
      return { success: false, error: sanitized };
    }
  }

  /**
   * Invalidate and close cached transporter on settings update
   */
  static async invalidate(scope?: SettingScopeType, tenantId?: string | null): Promise<void> {
    if (!scope) {
      // Invalidate all
      for (const [key, cached] of this.transporterPool.entries()) {
        try {
          cached.transporter.close();
        } catch {}
      }
      this.transporterPool.clear();
      return;
    }

    const poolKey = this.getPoolKey(scope, tenantId);
    const cached = this.transporterPool.get(poolKey);
    if (cached) {
      try {
        cached.transporter.close();
      } catch {}
      this.transporterPool.delete(poolKey);
    }

    // If platform settings invalidated, clear tenant overrides too to refresh fallback
    if (scope === "PLATFORM") {
      for (const [key, entry] of this.transporterPool.entries()) {
        try {
          entry.transporter.close();
        } catch {}
      }
      this.transporterPool.clear();
    }
  }

  /**
   * Returns current pool size and metadata for monitoring
   */
  static getPoolStats(): { poolSize: number; keys: string[] } {
    return {
      poolSize: this.transporterPool.size,
      keys: Array.from(this.transporterPool.keys()),
    };
  }
}
