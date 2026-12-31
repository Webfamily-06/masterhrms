import { Router } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireWorkspaceAdminRoleGuard } from "../middleware/domain-rbac.middleware";
import { matchesPermissionCode } from "../lib/permission-matcher";
import { SettingsService, normalizeScopeId } from "../services/settings/settings.service";
import { SettingScopeType } from "../services/settings/settings-registry";
import { RuntimeLifecycleService } from "../services/settings/runtime-lifecycle.service";
import { MailerFactory } from "../services/factories/mailer.factory";
import { StorageFactory } from "../services/factories/storage.factory";
import { SmsFactory } from "../services/factories/sms.factory";
import { OAuthFactory } from "../services/factories/oauth.factory";
import { extractSecretString, sendMetaWhatsAppTemplate } from "../services/whatsapp-platform.service";
import { SsrfGuardService } from "../services/security/ssrf-guard.service";
import { writeSuperAuditLog } from "../lib/super-audit";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
const prisma = proxiedPrisma;

export const settingsRouter = Router();

// P1-TENANT-002: Enforce request-scoped TenantContext (preserving Super Admin platform-mode access)
settingsRouter.use(requireAuth, (req: AuthRequest, res, next) => {
  const isPlatformSuper = Boolean(
    req.user?.roles?.includes("super_admin") && !(req.user as any)?.isImpersonating
  );
  if (isPlatformSuper && !req.user?.tenantId && !req.query?.tenantId) {
    return next();
  }
  return resolveTenantContext(req as any, res, next);
});

const requireSettingsAdminGuard = requireWorkspaceAdminRoleGuard({
  allowedPermissions: ["tenant.settings.manage", "settings.manage"],
  deniedMessage: "Forbidden: Workspace Administrator privileges are required to view settings diagnostics or change history.",
});

const SENSITIVE_TENANT_SETTINGS_GROUPS = new Set([
  "security",
  "payments",
  "storage",
  "email",
  "ai",
  "integrations",
  "sso",
  "webhooks",
]);

const RESTRICTED_WRITE_TENANT_SETTINGS_GROUPS = new Set([
  "security",
  "payments",
  "storage",
  "email",
  "ai",
  "integrations",
  "sso",
  "webhooks",
]);

function isStrictWorkspaceAdminForSettings(req: AuthRequest): boolean {
  const roles = (req.user?.roles || []).map((r: string) => String(r).toLowerCase().trim());
  const wsRole = String(req.user?.workspaceRole || "").toLowerCase().trim();
  const permissions = (req.user?.permissions || []).map((p: string) => String(p).toLowerCase().trim());
  return (
    roles.some((r: string) =>
      [
        "super_admin",
        "admin",
        "tenant_admin",
        "workspace_admin",
        "organization_admin",
        "company_admin",
        "owner",
        "settings_admin",
      ].includes(r)
    ) ||
    [
      "owner",
      "admin",
      "workspace admin",
      "tenant admin",
      "organization admin",
      "company admin",
      "administrator",
      "super admin",
    ].includes(wsRole) ||
    permissions.includes("settings.manage") ||
    permissions.includes("tenant.settings.manage") ||
    permissions.includes("*")
  );
}

function resolveScopeAndId(
  req: AuthRequest,
  requestedScope: string,
  isMutation = false,
  requestedGroups?: string | string[]
): {
  scope: SettingScopeType;
  scopeId: string | null;
} {
  const normScope = requestedScope.toUpperCase() as SettingScopeType;
  if (!["PLATFORM", "TENANT", "USER"].includes(normScope)) {
    throw new Error(`Invalid scope '${requestedScope}'. Allowed: PLATFORM, TENANT, USER`);
  }

  const isSuper = req.user?.roles?.includes("super_admin");
  const denied = Array.isArray(req.user?.deniedPermissions) ? req.user!.deniedPermissions : [];
  const isSettingsExplicitlyDenied =
    denied.length > 0 &&
    (matchesPermissionCode("settings.manage", denied) ||
      matchesPermissionCode("tenant.settings.manage", denied));

  if (normScope === "PLATFORM") {
    if (!isSuper) {
      const err: any = new Error("Forbidden: Super Admin access required for PLATFORM scope");
      err.status = 403;
      throw err;
    }
    return { scope: "PLATFORM", scopeId: null };
  }

  if (normScope === "TENANT") {
    const tenantId = isSuper && req.query.tenantId ? String(req.query.tenantId) : req.user?.tenantId;
    if (!tenantId) {
      const err: any = new Error("Tenant context is required for TENANT scope");
      err.status = 400;
      throw err;
    }

    const groupList = (Array.isArray(requestedGroups) ? requestedGroups : requestedGroups ? [requestedGroups] : [])
      .map((g) => String(g || "").trim().toLowerCase())
      .filter(Boolean);

    if (!isMutation) {
      const includesSensitiveGroup = groupList.some((g) => SENSITIVE_TENANT_SETTINGS_GROUPS.has(g));
      if (includesSensitiveGroup && !isSuper) {
        if (isSettingsExplicitlyDenied) {
          const err: any = new Error("Forbidden: Settings access is explicitly denied for your account.");
          err.status = 403;
          err.code = "RBAC_EXPLICIT_DENY";
          throw err;
        }
        if (!isStrictWorkspaceAdminForSettings(req)) {
          const err: any = new Error(
            "Forbidden: Workspace Administrator privileges are required to view sensitive tenant configuration."
          );
          err.status = 403;
          err.code = "SENSITIVE_SETTINGS_ADMIN_REQUIRED";
          throw err;
        }
      }
    }

    if (isMutation) {
      if (!isSuper && isSettingsExplicitlyDenied) {
        const err: any = new Error("Forbidden: Settings modification permission is explicitly denied for your account.");
        err.status = 403;
        err.code = "RBAC_EXPLICIT_DENY";
        throw err;
      }

      const touchesRestrictedGroup = groupList.some((g) => RESTRICTED_WRITE_TENANT_SETTINGS_GROUPS.has(g));
      if (touchesRestrictedGroup) {
        if (!isSuper && !isStrictWorkspaceAdminForSettings(req)) {
          const err: any = new Error(
            "Forbidden: Only Workspace Administrators can modify sensitive security, payment, storage, email, or AI settings."
          );
          err.status = 403;
          err.code = "WORKSPACE_ADMIN_REQUIRED";
          throw err;
        }
      } else {
        const roles = (req.user?.roles || []).map((r: string) => r.toLowerCase().trim());
        const wsRole = req.user?.workspaceRole?.toLowerCase().trim();
        const isTenantAdmin =
          isSuper ||
          isStrictWorkspaceAdminForSettings(req) ||
          roles.some((r: string) => ["hr_admin", "hr_manager"].includes(r)) ||
          (wsRole ? ["hr admin", "hr_admin", "hr manager"].includes(wsRole) : false);

        if (!isTenantAdmin) {
          const err: any = new Error("Forbidden: Administrative privilege required to modify TENANT settings");
          err.status = 403;
          throw err;
        }
      }
    }

    return { scope: "TENANT", scopeId: tenantId };
  }

  // USER scope
  const currentUserId = req.user?.userId;
  if (!currentUserId) {
    const err: any = new Error("Unauthorized: User identifier missing in session");
    err.status = 401;
    throw err;
  }
  return { scope: "USER", scopeId: currentUserId };
}

/**
 * GET /api/v1/settings/changes
 * Unified cross-group Tenant Settings Change History (secret values always redacted)
 */
settingsRouter.get("/changes", requireAuth, requireSettingsAdminGuard, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required" });
    const limit = Math.min(100, Math.max(10, Number(req.query.limit || 40)));
    const offset = Math.max(0, Number(req.query.offset || 0));
    const search = req.query.search ? String(req.query.search).trim() : "";

    const where: any = {
      scope: "TENANT",
      scopeId: normalizeScopeId("TENANT", tenantId),
      ...(search ? { key: { contains: search, mode: "insensitive" } } : {}),
    };

    const [total, audits] = await Promise.all([
      prisma.settingAudit.count({ where }),
      prisma.settingAudit.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: offset,
        take: limit,
      }),
    ]);

    return res.json({
      total,
      offset,
      limit,
      changes: audits.map((a) => ({
        id: a.id,
        when: a.createdAt.toISOString(),
        setting: a.key,
        oldValue: a.oldValueMasked,
        newValue: a.newValueMasked,
        changedBy: a.changedBy,
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load settings change history" });
  }
});

/**
 * GET /api/v1/settings/effective
 * Returns merged effective tenant settings (pos, retail_modules, company, currency) for POS & Retail UIs.
 */
settingsRouter.get("/effective", requireAuth, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.user?.tenantId || null;
    const [posGroup, retailGroup, companyGroup, currencyGroup] = await Promise.all([
      SettingsService.getGroup("TENANT", tenantId, "pos").catch(() => ({})),
      SettingsService.getGroup("TENANT", tenantId, "retail_modules").catch(() => ({})),
      SettingsService.getGroup("TENANT", tenantId, "company").catch(() => ({})),
      SettingsService.getGroup("TENANT", tenantId, "currency").catch(() => ({})),
    ]);
    return res.json({
      settings: {
        ...companyGroup,
        ...currencyGroup,
        ...retailGroup,
        ...posGroup,
      },
      groups: {
        pos: posGroup,
        retail_modules: retailGroup,
        company: companyGroup,
        currency: currencyGroup,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load effective settings" });
  }
});

/**
 * GET /api/v1/settings/system-health
 * Tenant System Health diagnostics table (Service / Status / Response)
 */
settingsRouter.get("/system-health", requireAuth, requireSettingsAdminGuard, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.user?.tenantId;
    const checks: Array<{ service: string; status: "Healthy" | "Degraded" | "Unavailable"; responseMs: number; detail: string }> = [];

    const dbStart = Date.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.push({ service: "Primary PostgreSQL Database", status: "Healthy", responseMs: Date.now() - dbStart, detail: "Connected and responsive" });
    } catch (e: any) {
      checks.push({ service: "Primary PostgreSQL Database", status: "Unavailable", responseMs: Date.now() - dbStart, detail: e?.message || "Connection failed" });
    }

    const setStart = Date.now();
    try {
      await SettingsService.getGroup("TENANT", tenantId || null, "pos");
      checks.push({ service: "Settings & Policy Registry", status: "Healthy", responseMs: Date.now() - setStart, detail: "Effective config cache active" });
    } catch (e: any) {
      checks.push({ service: "Settings & Policy Registry", status: "Degraded", responseMs: Date.now() - setStart, detail: e?.message || "Error reading group" });
    }

    const regStart = Date.now();
    try {
      const regCount = tenantId ? await prisma.cashRegister.count({ where: { tenantId } }) : 0;
      const openShifts = tenantId ? await prisma.registerShift.count({ where: { tenantId, status: "open" } }) : 0;
      checks.push({ service: "POS Register & Shift Engine", status: "Healthy", responseMs: Date.now() - regStart, detail: `${regCount} terminal(s) · ${openShifts} open shift(s)` });
    } catch (e: any) {
      checks.push({ service: "POS Register & Shift Engine", status: "Degraded", responseMs: Date.now() - regStart, detail: e?.message || "Check failed" });
    }

    const storeStart = Date.now();
    try {
      const storageProvider = process.env.STORAGE_PROVIDER || "local";
      checks.push({ service: "Media & Receipt Storage", status: "Healthy", responseMs: Date.now() - storeStart, detail: `Provider: ${storageProvider}` });
    } catch {
      checks.push({ service: "Media & Receipt Storage", status: "Degraded", responseMs: Date.now() - storeStart, detail: "Fallback local mode" });
    }

    const mailStart = Date.now();
    const smtpConfigured = Boolean(process.env.SMTP_HOST || process.env.SMTP_USER);
    checks.push({
      service: "Outbound Email Delivery",
      status: smtpConfigured ? "Healthy" : "Degraded",
      responseMs: Date.now() - mailStart,
      detail: smtpConfigured ? "SMTP relay configured" : "Configure SMTP or connected OAuth mailbox",
    });

    return res.json({
      checkedAt: new Date().toISOString(),
      overallStatus: checks.every((c) => c.status === "Healthy") ? "Healthy" : "Degraded",
      services: checks,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Health check failed" });
  }
});

/**
 * GET /api/v1/settings/:scope/batch?groups=email,payments,storage,messaging,oauth,pusher,firebase
 * Read multiple setting groups in a single batched DB round-trip (secrets masked as { set: true })
 */
settingsRouter.get("/:scope/batch", requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawGroups = String(req.query.groups || "");
    const groupsList = rawGroups
      .split(",")
      .map((g) => g.trim())
      .filter(Boolean);

    const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, false, groupsList);
    const groups = await SettingsService.getGroupsBatch(scope, scopeId, groupsList);
    return res.json({ scope, groups });
  } catch (err: any) {
    return res.status(err.status || 400).json({
      error: err.message || "Failed to fetch settings batch",
      ...(err.code ? { code: err.code } : {}),
    });
  }
});

/**
 * GET /api/v1/settings/:scope/:group
 * Read settings for a group (secrets masked as { set: true })
 */
settingsRouter.get("/:scope/:group", requireAuth, async (req: AuthRequest, res) => {
  try {
    const group = req.params.group;
    const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, false, group);

    const data = await SettingsService.getGroup(scope, scopeId, group);
    return res.json(data);
  } catch (err: any) {
    return res.status(err.status || 400).json({
      error: err.message || "Failed to fetch settings",
      ...(err.code ? { code: err.code } : {}),
    });
  }
});

/**
 * PUT /api/v1/settings/:scope/:group
 * Save settings for a group atomically via RuntimeLifecycleService.
 * Body = changed fields only.
 */
settingsRouter.put("/:scope/:group", requireAuth, async (req: AuthRequest, res) => {
  try {
    const group = req.params.group;
    const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, true, group);

    const context = {
      userId: req.user?.userId,
      ipAddress: req.ip || (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress,
      userAgent: req.headers["user-agent"],
    };

    const result = await RuntimeLifecycleService.updateSettingsGroup(scope, scopeId, group, req.body, context);
    return res.json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({
      error: err.message || "Failed to save settings",
      ...(err.code ? { code: err.code } : {}),
    });
  }
});

/**
 * POST /api/v1/settings/:scope/:group/reveal
 * Super Admin ONLY: reveal a single encrypted PLATFORM secret on explicit eye-toggle click.
 */
settingsRouter.post("/:scope/:group/reveal", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, true);
    if (scope !== "PLATFORM") {
      return res.status(403).json({ error: "Secret reveal is restricted to Super Admin platform scope." });
    }
    const group = String(req.params.group || "").trim();
    const key = String(req.body?.key || "").trim();
    if (!key) {
      return res.status(400).json({ error: "Setting key is required." });
    }
    const emailGroup = await SettingsService.getGroup(scope, scopeId, group, { decryptSecrets: true });
    const rawValue = emailGroup?.values?.[key];
    await writeSuperAuditLog(req, {
      action: "platform_secret.reveal",
      entityType: "SettingSecret",
      entityId: `${group}.${key}`,
      after: { group, key, hasValue: Boolean(rawValue) },
    });
    res.set("Cache-Control", "private, no-cache, no-store");
    return res.json({
      key,
      value: rawValue === undefined || rawValue === null ? "" : String(rawValue),
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message || "Failed to reveal secret" });
  }
});

/**
 * POST /api/v1/settings/:scope/:group/test
 * Test connection or credentials for an integration group
 */
settingsRouter.post("/:scope/:group/test", requireAuth, async (req: AuthRequest, res) => {
  const startTime = Date.now();
  try {
    const group = req.params.group;
    const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, true, group);

    if (group === "email") {
      const provider = String(req.body?.provider || "smtp").toLowerCase();
      const testEmail = String(req.body?.testEmail || "").trim();

      if (provider === "mcp") {
        const emailGroup = await SettingsService.getGroup(scope, scopeId, "email", { decryptSecrets: true }).catch(() => null);
        const ev = emailGroup?.values || {};
        const serverUrl = String(req.body?.serverUrl || ev["email.mcp_server_url"] || "").trim();
        const rawKey = req.body?.apiKey;
        const apiKey = String(
          rawKey && !String(rawKey).includes("••••") ? rawKey : ev["email.mcp_api_key"] || ""
        ).trim();

        if (!serverUrl) {
          return res.status(400).json({
            success: false,
            error: "Enter a Mail MCP Server URL (https://...) before testing.",
            latencyMs: Date.now() - startTime,
          });
        }
        let parsedUrl: URL;
        try {
          parsedUrl = new URL(serverUrl);
        } catch {
          return res.status(400).json({
            success: false,
            error: "Invalid Mail MCP Server URL format.",
            latencyMs: Date.now() - startTime,
          });
        }
        if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
          return res.status(400).json({
            success: false,
            error: "MCP Server URL must use https:// (or http:// for local gateway).",
            latencyMs: Date.now() - startTime,
          });
        }
        const { validateHostForSsrf } = await import("../services/email/user-email-crypto.service");
        const ssrf = await validateHostForSsrf(parsedUrl.hostname);
        if (!ssrf.valid) {
          return res.status(400).json({
            success: false,
            error: `Blocked MCP host: ${ssrf.reason}`,
            latencyMs: Date.now() - startTime,
          });
        }

        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 8000);
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
          };
          if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;

          const mcpRes = await fetch(parsedUrl.toString(), {
            method: "POST",
            headers,
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: 1,
              method: "initialize",
              params: {
                protocolVersion: "2024-11-05",
                capabilities: {},
                clientInfo: { name: "MasterHRMS", version: "1.0.0" },
              },
            }),
            signal: controller.signal,
          });
          clearTimeout(timeout);

          if (!mcpRes.ok) {
            return res.status(400).json({
              success: false,
              error: `MCP Server responded with HTTP ${mcpRes.status}. Verify endpoint URL and Bearer token.`,
              latencyMs: Date.now() - startTime,
            });
          }

          const rawText = await mcpRes.text().catch(() => "");
          let serverName = "Mail MCP Endpoint";
          try {
            const parsed = JSON.parse(rawText);
            if (parsed?.result?.serverInfo?.name) {
              serverName = `${parsed.result.serverInfo.name}${parsed.result.serverInfo.version ? ` v${parsed.result.serverInfo.version}` : ""}`;
            }
          } catch {}

          return res.json({
            success: true,
            message: `MCP handshake succeeded (${serverName} · HTTP ${mcpRes.status}).`,
            latencyMs: Date.now() - startTime,
          });
        } catch (mcpErr: any) {
          return res.status(400).json({
            success: false,
            error: `MCP connection failed: ${mcpErr?.message || "Network error"}`,
            latencyMs: Date.now() - startTime,
          });
        }
      }

      if (provider === "resend") {
        const emailGroup = await SettingsService.getGroup(scope, scopeId, "email", { decryptSecrets: true }).catch(() => null);
        const ev = emailGroup?.values || {};
        const rawKey = req.body?.apiKey || req.body?.["email.resend_api_key"];
        const apiKey = String(
          rawKey && !String(rawKey).includes("••••") ? rawKey : ev["email.resend_api_key"] || ""
        ).trim();
        const fromName = String(req.body?.fromName || ev["email.resend_from_name"] || "Master HRMS").trim();
        const fromEmail = String(req.body?.fromEmail || ev["email.resend_from_email"] || "").trim();

        if (!apiKey) {
          return res.status(400).json({
            success: false,
            error: "Enter a Resend API Key (re_...) before testing.",
            latencyMs: Date.now() - startTime,
          });
        }
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 8000);
          if (testEmail) {
            if (!fromEmail) {
              clearTimeout(timeout);
              return res.status(400).json({
                success: false,
                error: "Enter a verified Resend From Email to dispatch a test email.",
                latencyMs: Date.now() - startTime,
              });
            }
            const sendRes = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
              body: JSON.stringify({
                from: `${fromName} <${fromEmail}>`,
                to: [testEmail],
                subject: "Master HRMS — Resend Test Email",
                html: `<p>Your <strong>Resend</strong> integration on Master HRMS is verified and delivering mail.</p>`,
              }),
              signal: controller.signal,
            });
            clearTimeout(timeout);
            const data: any = await sendRes.json().catch(() => ({}));
            if (!sendRes.ok) {
              return res.status(400).json({
                success: false,
                error: data?.message || `Resend rejected request (HTTP ${sendRes.status})`,
                latencyMs: Date.now() - startTime,
              });
            }
            return res.json({
              success: true,
              message: `Test email sent via Resend to ${testEmail} (ID: ${data?.id || "ok"})`,
              latencyMs: Date.now() - startTime,
            });
          }

          const domRes = await fetch("https://api.resend.com/domains", {
            method: "GET",
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: controller.signal,
          });
          clearTimeout(timeout);
          const data: any = await domRes.json().catch(() => ({}));
          if (!domRes.ok) {
            return res.status(400).json({
              success: false,
              error: data?.message || `Resend rejected API key (HTTP ${domRes.status})`,
              latencyMs: Date.now() - startTime,
            });
          }
          const domainCount = Array.isArray(data?.data) ? data.data.length : 0;
          return res.json({
            success: true,
            message: `Resend API authenticated (${domainCount} verified domain${domainCount === 1 ? "" : "s"} found).`,
            latencyMs: Date.now() - startTime,
          });
        } catch (netErr: any) {
          return res.status(502).json({
            success: false,
            error: `Could not reach api.resend.com: ${netErr?.message || "Network timeout"}`,
            latencyMs: Date.now() - startTime,
          });
        }
      }

      // SMTP verification (supports inline unsaved credentials + optional test email dispatch)
      const inlineHost = String(req.body?.host || req.body?.["email.smtp_host"] || "").trim();
      if (inlineHost) {
        try {
          await SsrfGuardService.assertSafeOutboundUrl(`https://${inlineHost}`, { allowHttpInDev: false });
        } catch (ssrfErr: any) {
          return res.status(400).json({
            success: false,
            code: "SSRF_HOST_BLOCKED",
            error: ssrfErr?.message || "SMTP host rejected by outbound SSRF security policy.",
            latencyMs: Date.now() - startTime,
          });
        }
        const emailGroup = await SettingsService.getGroup(scope, scopeId, "email", { decryptSecrets: true }).catch(() => null);
        const ev = emailGroup?.values || {};
        const port = Number(req.body?.port || req.body?.["email.smtp_port"] || ev["email.smtp_port"] || 587);
        const user = String(req.body?.user ?? req.body?.["email.smtp_user"] ?? ev["email.smtp_user"] ?? "").trim();
        const rawPass = req.body?.pass ?? req.body?.["email.smtp_password"];
        const pass = String(
          rawPass && !String(rawPass).includes("••••") ? rawPass : ev["email.smtp_password"] || process.env.SMTP_PASS || ""
        ).trim();
        const encryption = String(req.body?.encryption || req.body?.["email.smtp_encryption"] || ev["email.smtp_encryption"] || "tls").toLowerCase();
        const ignoreTls = Boolean(req.body?.ignoreTls ?? req.body?.["email.ignore_tls"] ?? ev["email.ignore_tls"]);
        const fromName = String(req.body?.fromName || ev["email.from_name"] || "Master HRMS").trim();
        const fromEmail = String(req.body?.fromEmail || ev["email.from_email"] || user || "no-reply@masterhrms.com").trim();
        const nodemailer = (await import("nodemailer")).default;
        const transporter = nodemailer.createTransport({
          host: inlineHost,
          port,
          secure: encryption === "ssl" || port === 465,
          auth: user && pass ? { user, pass } : undefined,
          tls: {
            rejectUnauthorized: !ignoreTls,
            minVersion: "TLSv1.2",
          },
          connectionTimeout: 12000,
          greetingTimeout: 10000,
          socketTimeout: 15000,
        });
        try {
          await transporter.verify();
          if (testEmail) {
            const authUserIsEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user);
            let sent: any;
            try {
              sent = await transporter.sendMail({
                from: `"${fromName}" <${fromEmail}>`,
                replyTo: fromEmail,
                to: testEmail,
                subject: "Master HRMS — SMTP Verification Email",
                html: `<p>Your <strong>SMTP</strong> server (<code>${inlineHost}:${port}</code>) is verified and delivering mail.</p>`,
              });
            } catch (sendErr: any) {
              if (
                /550|5\.7\.1|relay|sender.*not allowed|SendAsDenied|mail from|owned by/i.test(
                  String(sendErr?.message || "")
                ) &&
                authUserIsEmail &&
                fromEmail.toLowerCase() !== user.toLowerCase()
              ) {
                sent = await transporter.sendMail({
                  from: `"${fromName}" <${user}>`,
                  replyTo: fromEmail,
                  to: testEmail,
                  subject: "Master HRMS — SMTP Verification Email",
                  html: `<p>Your <strong>SMTP</strong> server (<code>${inlineHost}:${port}</code>) is verified and delivering mail.</p>`,
                });
              } else {
                throw sendErr;
              }
            }
            transporter.close();
            const rejectedList = Array.isArray(sent?.rejected) ? sent.rejected : [];
            console.log(
              `[SettingsTest][SMTP] host=${inlineHost}:${port} from=${fromEmail} to=${testEmail} msgId=${sent?.messageId || "none"} accepted=${JSON.stringify(sent?.accepted || [])} rejected=${JSON.stringify(rejectedList)} response=${JSON.stringify(sent?.response || "")}`
            );
            if (rejectedList.length > 0) {
              return res.status(400).json({
                success: false,
                error: `SMTP server rejected recipient(s): ${rejectedList.join(", ")} (${sent?.response || "rejected"})`,
                latencyMs: Date.now() - startTime,
              });
            }
            // Check sender domain SPF DNS record so Super Admin gets honest deliverability feedback for Gmail/Outlook
            let deliverabilityWarning: string | undefined;
            const senderDomain = fromEmail.includes("@") ? fromEmail.split("@")[1].trim().toLowerCase() : "";
            if (senderDomain) {
              try {
                const dns = await import("dns");
                const txtRecords = await Promise.race([
                  dns.promises.resolveTxt(senderDomain),
                  new Promise<string[][]>((_, rej) => setTimeout(() => rej(new Error("dns-timeout")), 2500)),
                ]);
                const hasSpf = txtRecords.some((chunks) => /v=spf1/i.test(chunks.join("")));
                if (!hasSpf) {
                  deliverabilityWarning = `SMTP server accepted the message (${sent?.response || "250 OK"}), but "${senderDomain}" has NO SPF DNS record. Gmail/Outlook will bounce or silently drop unauthenticated mail until SPF & DKIM are published in ${senderDomain} DNS.`;
                }
              } catch {
                // Non-fatal DNS lookup failure
              }
            }
            return res.json({
              success: true,
              message: `SMTP accepted test email to ${testEmail} (${sent?.messageId || "queued"} · ${sent?.response || "250 OK"}).`,
              warning: deliverabilityWarning,
              smtpResponse: sent?.response || null,
              accepted: sent?.accepted || [],
              latencyMs: Date.now() - startTime,
            });
          }
          transporter.close();
          return res.json({
            success: true,
            message: `SMTP handshake and authentication to ${inlineHost}:${port} verified successfully.`,
            latencyMs: Date.now() - startTime,
          });
        } catch (smtpErr: any) {
          transporter.close();
          const sanitized = String(smtpErr?.message || "SMTP handshake failed").replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***");
          return res.status(400).json({
            success: false,
            error: sanitized,
            latencyMs: Date.now() - startTime,
          });
        }
      }

      const probe = await MailerFactory.verifyConnection(scope, scopeId);
      const latencyMs = Date.now() - startTime;
      if (!probe.ok) {
        return res.status(400).json({
          success: false,
          error: probe.error || "SMTP connection verification failed",
          errorType: probe.errorType || "UNKNOWN",
          latencyMs,
        });
      }
      if (testEmail) {
        const sent = await MailerFactory.sendMail({
          scope,
          tenantId: scopeId,
          to: testEmail,
          subject: "Master HRMS — SMTP Verification Email",
          html: `<p>Your <strong>SMTP</strong> server is verified and delivering mail.</p>`,
        });
        if (!sent.success) {
          return res.status(400).json({
            success: false,
            error: sent.error || "SMTP verified but test email failed to send.",
            latencyMs: Date.now() - startTime,
          });
        }
        return res.json({
          success: true,
          message: `SMTP verified and test email sent to ${testEmail}.`,
          latencyMs: Date.now() - startTime,
        });
      }
      return res.json({
        success: true,
        message: probe.message || "SMTP handshake verified successfully",
        latencyMs,
      });
    }

    if (group === "storage") {
      const requestedProvider = String(req.body?.provider || "").toLowerCase();
      const storageGroup = await SettingsService.getGroup(scope, scopeId, "storage", { decryptSecrets: true }).catch(() => null);
      const sv = storageGroup?.values || {};

      if (requestedProvider === "r2") {
        const { R2StorageProvider, normalizeR2S3Endpoint } = await import("../services/storage/r2-storage.provider");
        const { DEFAULT_R2_CONFIG } = await import("../services/storage/r2-tenant-storage.service");
        const accountId = String(req.body?.accountId || sv["storage.r2_account_id"] || DEFAULT_R2_CONFIG.accountId).trim();
        const bucketName = String(req.body?.bucket || sv["storage.s3_bucket"] || DEFAULT_R2_CONFIG.masterBucket).trim();
        const endpoint = normalizeR2S3Endpoint(
          String(req.body?.endpoint || sv["storage.s3_endpoint"] || DEFAULT_R2_CONFIG.s3Endpoint).trim(),
          accountId
        );
        const accessKeyId = String(req.body?.accessKey || sv["storage.s3_access_key"] || process.env.R2_ACCESS_KEY_ID || "").trim();
        const rawSecret = req.body?.secretKey;
        const secretAccessKey = String(
          rawSecret && !String(rawSecret).includes("••••")
            ? rawSecret
            : sv["storage.s3_secret_key"] || process.env.R2_SECRET_ACCESS_KEY || ""
        ).trim();
        const location = String(req.body?.location || sv["storage.r2_location"] || DEFAULT_R2_CONFIG.location).trim();

        if (!accessKeyId || !secretAccessKey) {
          return res.status(400).json({
            success: false,
            error: "Enter both Cloudflare R2 Access Key ID and Secret Access Key to verify bucket connectivity.",
            latencyMs: Date.now() - startTime,
          });
        }
        if (endpoint) {
          try {
            await SsrfGuardService.assertSafeOutboundUrl(endpoint, { allowHttpInDev: false });
          } catch (ssrfErr: any) {
            return res.status(400).json({
              success: false,
              code: "SSRF_HOST_BLOCKED",
              error: ssrfErr?.message || "R2 endpoint rejected by outbound SSRF security policy.",
              latencyMs: Date.now() - startTime,
            });
          }
        }
        const r2 = new R2StorageProvider({
          accountId,
          endpoint,
          bucketName,
          accessKeyId,
          secretAccessKey,
          location,
        });
        const check = await r2.headBucket(bucketName);
        if (!check.accessible) {
          return res.status(400).json({
            success: false,
            error: check.error || "Cloudflare R2 bucket handshake failed.",
            latencyMs: Date.now() - startTime,
          });
        }
        return res.json({
          success: true,
          message: `Cloudflare R2 bucket "${bucketName}" (${location}) verified successfully.`,
          latencyMs: Date.now() - startTime,
        });
      }

      if (requestedProvider === "s3") {
        const bucket = String(req.body?.bucket || sv["storage.aws_s3_bucket"] || "").trim();
        const region = String(req.body?.region || sv["storage.aws_s3_region"] || "ap-south-1").trim();
        const endpoint = String(req.body?.endpoint || sv["storage.aws_s3_endpoint"] || "").trim();
        const accessKeyId = String(req.body?.accessKey || sv["storage.aws_s3_access_key"] || "").trim();
        const rawSecret = req.body?.secretKey;
        const secretAccessKey = String(
          rawSecret && !String(rawSecret).includes("••••") ? rawSecret : sv["storage.aws_s3_secret_key"] || ""
        ).trim();

        if (!bucket || !accessKeyId || !secretAccessKey) {
          return res.status(400).json({
            success: false,
            error: "AWS S3 Bucket Name, Access Key ID, and Secret Access Key are required to test.",
            latencyMs: Date.now() - startTime,
          });
        }
        if (endpoint) {
          try {
            await SsrfGuardService.assertSafeOutboundUrl(endpoint, { allowHttpInDev: false });
          } catch (ssrfErr: any) {
            return res.status(400).json({
              success: false,
              code: "SSRF_HOST_BLOCKED",
              error: ssrfErr?.message || "S3 endpoint rejected by outbound SSRF security policy.",
              latencyMs: Date.now() - startTime,
            });
          }
        }
        try {
          const { S3Client, HeadBucketCommand } = await import("@aws-sdk/client-s3");
          const s3 = new S3Client({
            region,
            ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
            credentials: { accessKeyId, secretAccessKey },
          });
          await s3.send(new HeadBucketCommand({ Bucket: bucket }));
          return res.json({
            success: true,
            message: `AWS S3 bucket "${bucket}" (${region}) verified via HeadBucket.`,
            latencyMs: Date.now() - startTime,
          });
        } catch (s3Err: any) {
          return res.status(400).json({
            success: false,
            error: `AWS S3 verification failed: ${s3Err?.message || "Access denied or bucket not found"}`,
            latencyMs: Date.now() - startTime,
          });
        }
      }

      if (requestedProvider === "gcs") {
        const bucket = String(req.body?.bucket || sv["storage.gcs_bucket"] || "").trim();
        const projectId = String(req.body?.projectId || sv["storage.gcs_project_id"] || "").trim();
        const rawJson = req.body?.serviceAccountJson;
        const saRaw = String(
          rawJson && !String(rawJson).includes("••••") ? rawJson : sv["storage.gcs_service_account_json"] || ""
        ).trim();

        if (!bucket || !projectId || !saRaw) {
          return res.status(400).json({
            success: false,
            error: "GCS Bucket Name, GCP Project ID, and Service Account JSON are required to test.",
            latencyMs: Date.now() - startTime,
          });
        }
        try {
          const sa = JSON.parse(saRaw);
          if (!sa.client_email || !sa.private_key) {
            return res.status(400).json({
              success: false,
              error: "GCS Service Account JSON must include client_email and private_key.",
              latencyMs: Date.now() - startTime,
            });
          }
          const crypto = await import("crypto");
          const now = Math.floor(Date.now() / 1000);
          const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
          const claim = Buffer.from(
            JSON.stringify({
              iss: sa.client_email,
              scope: "https://www.googleapis.com/auth/devstorage.read_only",
              aud: "https://oauth2.googleapis.com/token",
              exp: now + 300,
              iat: now,
            })
          ).toString("base64url");
          const signer = crypto.createSign("RSA-SHA256");
          signer.update(`${header}.${claim}`);
          const sig = signer.sign(sa.private_key, "base64url");
          const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${header}.${claim}.${sig}`,
          });
          const tokenData: any = await tokenRes.json().catch(() => ({}));
          if (!tokenRes.ok || !tokenData.access_token) {
            return res.status(400).json({
              success: false,
              error: `GCS Service Account authentication failed: ${tokenData?.error_description || tokenData?.error || tokenRes.status}`,
              latencyMs: Date.now() - startTime,
            });
          }
          const bucketRes = await fetch(`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}`, {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
          });
          if (!bucketRes.ok) {
            return res.status(400).json({
              success: false,
              error: `Authenticated as ${sa.client_email}, but bucket "${bucket}" returned HTTP ${bucketRes.status}.`,
              latencyMs: Date.now() - startTime,
            });
          }
          return res.json({
            success: true,
            message: `Google Cloud Storage bucket "${bucket}" (${projectId}) verified via ${sa.client_email}.`,
            latencyMs: Date.now() - startTime,
          });
        } catch (gcsErr: any) {
          return res.status(400).json({
            success: false,
            error: `GCS verification failed: ${gcsErr?.message || "Invalid JSON or private key"}`,
            latencyMs: Date.now() - startTime,
          });
        }
      }

      const probe = await StorageFactory.testConnection(scope, scopeId);
      const latencyMs = Date.now() - startTime;
      if (!probe.ok) {
        return res.status(400).json({
          success: false,
          error: probe.error || "Storage provider test failed",
          latencyMs,
        });
      }
      return res.json({
        success: true,
        message: probe.message,
        details: probe,
        latencyMs,
      });
    }

    if (group === "sms" || group === "messaging") {
      const provider = String(req.body?.provider || (group === "sms" ? "sms" : "sms")).toLowerCase();
      if (provider === "whatsapp" || provider === "whatsapp-embedded-signup") {
        const msgGroup = await SettingsService.getGroup(scope, scopeId, "messaging", { decryptSecrets: true }).catch(() => null);
        const mv = msgGroup?.values || {};
        const phoneNumberId = String(req.body?.phoneNumberId || mv["messaging.whatsapp_phone_number_id"] || "").trim();
        const rawToken = req.body?.accessToken;
        const accessToken =
          extractSecretString(rawToken) || extractSecretString(mv["messaging.whatsapp_access_token"]);
        const metaAppId = String(req.body?.metaAppId || mv["messaging.whatsapp_meta_app_id"] || "").trim();
        const rawAppSecret = req.body?.appSecret;
        const appSecret =
          extractSecretString(rawAppSecret) || extractSecretString(mv["messaging.whatsapp_app_secret"]);
        const embeddedConfigId = String(
          req.body?.embeddedSignupConfigId || mv["messaging.whatsapp_embedded_signup_config_id"] || ""
        ).trim();
        const testPhone = String(req.body?.testPhone || "").trim();
        const templateName = String(
          req.body?.defaultTemplate || mv["messaging.whatsapp_default_template"] || "hello_world"
        ).trim();
        const languageCode = String(
          req.body?.templateLanguage || mv["messaging.whatsapp_template_language"] || "en_US"
        ).trim();

        const hasDirectCreds = Boolean(phoneNumberId && accessToken);
        const hasEmbeddedAppCreds = Boolean(metaAppId && appSecret);

        if (!hasDirectCreds && !hasEmbeddedAppCreds) {
          return res.status(400).json({
            success: false,
            error: "Enter either (Phone Number ID + Permanent Access Token) or (Meta App ID + Meta App Secret for Embedded Signup) to verify.",
            latencyMs: Date.now() - startTime,
          });
        }

        const verifiedParts: string[] = [];
        try {
          // 1. Verify Meta Embedded Signup App ID + App Secret when provided
          if (hasEmbeddedAppCreds) {
            const appController = new AbortController();
            const appTimeout = setTimeout(() => appController.abort(), 7000);
            const appRes = await fetch(
              `https://graph.facebook.com/v20.0/${encodeURIComponent(metaAppId)}?fields=id,name&access_token=${encodeURIComponent(`${metaAppId}|${appSecret}`)}`,
              { signal: appController.signal }
            );
            clearTimeout(appTimeout);
            const appData: any = await appRes.json().catch(() => ({}));
            if (!appRes.ok) {
              return res.status(400).json({
                success: false,
                error: appData?.error?.message || `Meta Embedded Signup App ID/Secret verification failed (HTTP ${appRes.status})`,
                latencyMs: Date.now() - startTime,
              });
            }
            verifiedParts.push(
              `Embedded Signup App verified (${appData.name || metaAppId}${embeddedConfigId ? ` · Config ${embeddedConfigId}` : " · Config ID pending"})`
            );
          }

          // 2. Verify Platform Phone Number ID + System User Access Token when provided
          if (hasDirectCreds) {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 7000);
            const waRes = await fetch(
              `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}?fields=verified_name,display_phone_number,quality_rating`,
              {
                headers: { Authorization: `Bearer ${accessToken}` },
                signal: controller.signal,
              }
            );
            clearTimeout(timeout);
            const waData: any = await waRes.json().catch(() => ({}));
            if (!waRes.ok) {
              return res.status(400).json({
                success: false,
                error: waData?.error?.message || `Meta WhatsApp API rejected token (HTTP ${waRes.status})`,
                latencyMs: Date.now() - startTime,
              });
            }

            const verifiedLabel = waData.verified_name || waData.display_phone_number || phoneNumberId;

            if (testPhone) {
              const sendRes = await sendMetaWhatsAppTemplate({
                phoneNumberId,
                accessToken,
                to: testPhone,
                templateName: templateName || "hello_world",
                languageCode: languageCode || "en_US",
              });
              if (!sendRes.ok) {
                return res.status(400).json({
                  success: false,
                  error: `Credentials verified (${verifiedLabel}), but sending template "${templateName}" failed: ${sendRes.error}`,
                  latencyMs: Date.now() - startTime,
                });
              }
              verifiedParts.push(`Cloud API verified (${verifiedLabel}) and sent "${templateName}" to ${testPhone} (${sendRes.messageId || "ok"})`);
            } else {
              verifiedParts.push(`Cloud API verified (${verifiedLabel}${waData.quality_rating ? ` · Quality: ${waData.quality_rating}` : ""})`);
            }
          }

          return res.json({
            success: true,
            message: verifiedParts.join(" | "),
            latencyMs: Date.now() - startTime,
          });
        } catch (waErr: any) {
          return res.status(502).json({
            success: false,
            error: `Could not reach graph.facebook.com: ${waErr?.message || "Network timeout"}`,
            latencyMs: Date.now() - startTime,
          });
        }
      }

      const tenantForSms = scopeId || "default";
      const probe = await SmsFactory.testConnection(tenantForSms);
      const latencyMs = Date.now() - startTime;
      if (!probe.ok) {
        return res.status(400).json({
          success: false,
          error: probe.error || "SMS provider test failed",
          latencyMs,
        });
      }
      return res.json({
        success: true,
        message: probe.message,
        latencyMs,
      });
    }

    if (group === "oauth") {
      const provider = String(req.body?.provider || "google").toLowerCase();
      const latencyMs = Date.now() - startTime;
      if (scope !== "PLATFORM") {
        return res.status(403).json({
          success: false,
          error: "OAuth settings can only be tested in PLATFORM scope",
          latencyMs,
        });
      }
      const oauthGroup = await SettingsService.getGroup("PLATFORM", null, "oauth", { decryptSecrets: true }).catch(() => null);
      const ov = oauthGroup?.values || {};

      if (provider === "apple") {
        const clientId = String(req.body?.clientId || ov["oauth.apple_client_id"] || "").trim();
        const teamId = String(req.body?.teamId || ov["oauth.apple_team_id"] || "").trim();
        const keyId = String(req.body?.keyId || ov["oauth.apple_key_id"] || "").trim();
        const rawPriv = req.body?.privateKey;
        const privateKey = String(
          rawPriv && !String(rawPriv).includes("••••") ? rawPriv : ov["oauth.apple_private_key"] || ""
        ).trim();
        if (!clientId || !teamId || !keyId || !privateKey) {
          return res.status(400).json({
            success: false,
            error: "Apple Sign-In requires Service/Client ID, Team ID, Key ID, and .p8 Private Key.",
            latencyMs,
          });
        }
        return res.json({
          success: true,
          verificationMode: "syntax_only",
          message: `Apple Sign-In configuration format validated (${clientId} / Team ${teamId} / Key ${keyId}). Note: syntax-only check; live Apple token exchange was not performed.`,
          provider: "apple",
          latencyMs: Date.now() - startTime,
        });
      }

      const idKey = provider === "facebook" ? "oauth.facebook_app_id" : `oauth.${provider}_client_id`;
      const secretKey = provider === "facebook" ? "oauth.facebook_app_secret" : `oauth.${provider}_client_secret`;
      const clientId = String(req.body?.clientId || ov[idKey] || "").trim();
      const rawSecret = req.body?.clientSecret;
      const clientSecret = String(
        rawSecret && !String(rawSecret).includes("••••") ? rawSecret : ov[secretKey] || ""
      ).trim();

      if (!clientId) {
        return res.status(400).json({
          success: false,
          error: `OAuth provider [${provider}] is missing Client / App ID`,
          latencyMs,
        });
      }
      if (!clientSecret) {
        const maskedOAuth = await SettingsService.getGroup("PLATFORM", null, "oauth", { decryptSecrets: false }).catch(() => null);
        const secretMeta = maskedOAuth?.values?.[secretKey];
        if (secretMeta && typeof secretMeta === "object" && (secretMeta as any).decryptFailed) {
          return res.status(400).json({
            success: false,
            error: `OAuth provider [${provider}] Client Secret is stored in DB but could not be decrypted with this server's SETTINGS_ENCRYPTION_KEY. Re-enter & save the Client Secret to re-encrypt it for this environment.`,
            latencyMs,
          });
        }
        return res.status(400).json({
          success: false,
          error: `OAuth provider [${provider}] is missing Client / App Secret`,
          latencyMs,
        });
      }
      const sampleState = OAuthFactory.generateState(provider);
      const isValid = OAuthFactory.validateState(sampleState, provider);
      return res.json({
        success: isValid,
        verificationMode: "syntax_only",
        message: `OAuth provider [${provider.toUpperCase()}] credential format and CSRF state validated (syntax-only; complete interactive OAuth login to verify live provider consent).`,
        provider,
        clientIdPrefix: clientId.slice(0, 8) + "...",
        latencyMs: Date.now() - startTime,
      });
    }

    if (group === "payments") {
      const paymentSettings = await SettingsService.getGroup(scope, scopeId, "payments", { decryptSecrets: true });
      const values = paymentSettings?.values || {};
      const provider = String(req.body?.provider || "razorpay").toLowerCase();

      if (provider === "paypal") {
        const paypalClientId = String(req.body?.paypalClientId || values["payments.paypal_client_id"] || "").trim();
        const rawSecret = req.body?.paypalSecret;
        const paypalSecret = String(
          rawSecret && !String(rawSecret).includes("••••") ? rawSecret : values["payments.paypal_secret"] || ""
        ).trim();
        const paypalMode = String(req.body?.paypalMode || values["payments.paypal_mode"] || "sandbox").toLowerCase();
        if (!paypalClientId || !paypalSecret) {
          return res.status(400).json({
            success: false,
            error: "Enter both PayPal Client ID and Client Secret to test.",
            latencyMs: Date.now() - startTime,
          });
        }
        const endpoint =
          paypalMode === "live"
            ? "https://api-m.paypal.com/v1/oauth2/token"
            : "https://api-m.sandbox.paypal.com/v1/oauth2/token";
        try {
          const authHeader = "Basic " + Buffer.from(`${paypalClientId}:${paypalSecret}`).toString("base64");
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 7000);
          const ppRes = await fetch(endpoint, {
            method: "POST",
            headers: {
              Authorization: authHeader,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: "grant_type=client_credentials",
            signal: controller.signal,
          });
          clearTimeout(timeout);
          if (!ppRes.ok) {
            return res.status(400).json({
              success: false,
              error: `PayPal ${paypalMode} rejected credentials (HTTP ${ppRes.status}). Check Client ID and Secret.`,
              latencyMs: Date.now() - startTime,
            });
          }
          return res.json({
            success: true,
            message: `PayPal ${paypalMode === "live" ? "Live" : "Sandbox"} OAuth token issued successfully (HTTP ${ppRes.status}).`,
            provider: "paypal",
            mode: paypalMode,
            latencyMs: Date.now() - startTime,
          });
        } catch (ppErr: any) {
          return res.status(502).json({
            success: false,
            error: `Could not reach PayPal API: ${ppErr?.message || "Network timeout"}`,
            latencyMs: Date.now() - startTime,
          });
        }
      }

      if (provider === "stripe") {
        const rawStripeSecret = req.body?.stripeSecretKey || req.body?.["payments.stripe_secret_key"];
        const stripeSecret = String(
          rawStripeSecret && !String(rawStripeSecret).includes("••••")
            ? rawStripeSecret
            : values["payments.stripe_secret_key"] || ""
        ).trim();
        if (!stripeSecret) {
          return res.status(400).json({
            success: false,
            error: "Stripe Secret Key must be configured before testing",
            latencyMs: Date.now() - startTime,
          });
        }
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 7000);
          const sRes = await fetch("https://api.stripe.com/v1/balance", {
            method: "GET",
            headers: { Authorization: `Bearer ${stripeSecret}` },
            signal: controller.signal,
          });
          clearTimeout(timeout);
          const latencyMs = Date.now() - startTime;
          if (!sRes.ok) {
            return res.status(400).json({
              success: false,
              error: `Stripe rejected API key (HTTP ${sRes.status}). Check your Secret Key.`,
              provider: "stripe",
              latencyMs,
            });
          }
          return res.json({
            success: true,
            message: `Stripe ${stripeSecret.startsWith("sk_live_") ? "Live" : "Test"} API verified (HTTP ${sRes.status})`,
            provider: "stripe",
            mode: stripeSecret.startsWith("sk_live_") ? "live" : "sandbox",
            latencyMs,
          });
        } catch (netErr: any) {
          return res.status(502).json({
            success: false,
            error: `Could not reach api.stripe.com: ${netErr?.message || "Network timeout"}`,
            provider: "stripe",
            latencyMs: Date.now() - startTime,
          });
        }
      }

      const rzpKey = String(req.body?.razorpayKeyId || req.body?.["payments.razorpay_key_id"] || values["payments.razorpay_key_id"] || "").trim();
      const rawSecret = req.body?.razorpayKeySecret || req.body?.["payments.razorpay_key_secret"];
      const rzpSecret = String(
        rawSecret && !String(rawSecret).includes("••••") ? rawSecret : values["payments.razorpay_key_secret"] || ""
      ).trim();
      const requestedMode = String(req.body?.razorpayMode || req.body?.environment || "").toLowerCase();

      if (!rzpKey || !rzpSecret) {
        return res.status(400).json({
          success: false,
          error: "Razorpay Key ID and Secret must be configured before testing",
          latencyMs: Date.now() - startTime,
        });
      }

      if (process.env.NODE_ENV !== "production" && rzpKey.startsWith("rzp_live_")) {
        return res.status(400).json({
          success: false,
          code: "LIVE_KEYS_PROHIBITED_IN_NON_PRODUCTION",
          error: "Live Razorpay keys (rzp_live_*) are strictly prohibited outside production environments. Use Sandbox (rzp_test_*) keys.",
          latencyMs: Date.now() - startTime,
        });
      }

      if ((requestedMode === "sandbox" || requestedMode === "test") && rzpKey.startsWith("rzp_live_")) {
        return res.status(400).json({
          success: false,
          error: "Live Razorpay key (rzp_live_*) cannot be tested in Sandbox mode. Switch Razorpay Environment Mode to Live.",
          latencyMs: Date.now() - startTime,
        });
      }

      const detectedMode = rzpKey.startsWith("rzp_live_") ? "live" : "sandbox";
      try {
        const authHeader = "Basic " + Buffer.from(`${rzpKey}:${rzpSecret}`).toString("base64");
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 7000);
        const rzpRes = await fetch("https://api.razorpay.com/v1/payments?count=1", {
          method: "GET",
          headers: { Authorization: authHeader, Accept: "application/json" },
          signal: controller.signal,
        });
        clearTimeout(timeout);
        const latencyMs = Date.now() - startTime;
        if (rzpRes.status === 401 || rzpRes.status === 403) {
          return res.status(400).json({
            success: false,
            error: `Razorpay rejected these credentials (HTTP ${rzpRes.status}). Check Key ID and Key Secret.`,
            mode: detectedMode,
            latencyMs,
          });
        }
        if (!rzpRes.ok) {
          return res.status(502).json({
            success: false,
            error: `Razorpay API returned non-2xx status (HTTP ${rzpRes.status}). Connection could not be verified.`,
            provider: "razorpay",
            mode: detectedMode,
            latencyMs,
          });
        }
        return res.json({
          success: true,
          message: `Razorpay ${detectedMode === "live" ? "Live (Production)" : "Sandbox (Test)"} API handshake verified (HTTP ${rzpRes.status})`,
          provider: "razorpay",
          mode: detectedMode,
          keyIdPrefix: rzpKey.slice(0, 12) + "...",
          latencyMs,
        });
      } catch (netErr: any) {
        return res.status(502).json({
          success: false,
          error: `Could not reach api.razorpay.com: ${netErr?.message || "Network timeout"}`,
          mode: detectedMode,
          latencyMs: Date.now() - startTime,
        });
      }
    }

    if (group === "pusher") {
      const latencyMs = Date.now() - startTime;
      if (scope !== "PLATFORM") {
        return res.status(403).json({
          success: false,
          error: "Pusher settings can only be tested in PLATFORM scope",
          latencyMs,
        });
      }
      const pusherSettings = await SettingsService.getGroup("PLATFORM", null, "pusher", { decryptSecrets: true });
      const values = pusherSettings?.values || {};
      const appId = req.body?.["pusher.app_id"] || req.body?.appId || values["pusher.app_id"];
      const key = req.body?.["pusher.key"] || req.body?.key || values["pusher.key"];
      const rawBodySecret = req.body?.["pusher.secret"] || req.body?.secret;
      const secret = rawBodySecret && !String(rawBodySecret).includes("••••") ? rawBodySecret : values["pusher.secret"];
      const cluster = req.body?.["pusher.cluster"] || req.body?.cluster || values["pusher.cluster"] || "ap2";

      if (!appId || !key || !secret) {
        return res.status(400).json({
          success: false,
          error: "Pusher App ID, Key, and Secret must all be configured before testing",
          latencyMs,
        });
      }

      const PusherClass = (await import("pusher")).default;
      const testClient = new PusherClass({
        appId: String(appId),
        key: String(key),
        secret: String(secret),
        cluster: String(cluster),
        useTLS: true,
      });
      await testClient.trigger("system-test-channel", "test-connection", {
        message: "Pusher connection verified via Settings Platform",
        timestamp: new Date().toISOString(),
      });

      return res.json({
        success: true,
        message: `Pusher Channels verified on cluster [${cluster}]`,
        provider: "pusher",
        cluster,
        latencyMs: Date.now() - startTime,
      });
    }

    if (group === "firebase") {
      const latencyMs = Date.now() - startTime;
      if (scope !== "PLATFORM") {
        return res.status(403).json({
          success: false,
          error: "Firebase settings can only be tested in PLATFORM scope",
          latencyMs,
        });
      }
      const fbSettings = await SettingsService.getGroup("PLATFORM", null, "firebase", { decryptSecrets: true });
      const values = fbSettings?.values || {};
      const apiKey = req.body?.["firebase.api_key"] || values["firebase.api_key"];
      const projectId = req.body?.["firebase.project_id"] || values["firebase.project_id"];
      const senderId = req.body?.["firebase.messaging_sender_id"] || values["firebase.messaging_sender_id"];
      const appId = req.body?.["firebase.app_id"] || values["firebase.app_id"];
      const serviceAccountRaw = req.body?.["firebase.service_account_json"] || values["firebase.service_account_json"];

      if (!apiKey || !projectId || !senderId || !appId) {
        return res.status(400).json({
          success: false,
          error: "Firebase API Key, Project ID, Messaging Sender ID, and App ID are required",
          latencyMs,
        });
      }

      if (serviceAccountRaw && typeof serviceAccountRaw === "string" && !serviceAccountRaw.includes("••••")) {
        try {
          const parsed = JSON.parse(serviceAccountRaw);
          if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
            return res.status(400).json({
              success: false,
              error: "Firebase Service Account JSON must contain project_id, client_email, and private_key",
              latencyMs,
            });
          }
        } catch {
          return res.status(400).json({
            success: false,
            error: "Firebase Service Account JSON is not valid JSON",
            latencyMs,
          });
        }
      }

      return res.json({
        success: true,
        verificationMode: "syntax_only",
        message: `Firebase configuration format validated for project [${projectId}] (syntax-only; live FCM push delivery was not performed).`,
        provider: "firebase",
        projectId,
        latencyMs: Date.now() - startTime,
      });
    }

    if (group === "ai") {
      const aiSettings = await SettingsService.getGroup(scope, scopeId, "ai", { decryptSecrets: true });
      const values = aiSettings?.values || {};
      const provider = String(req.body?.provider || req.body?.["ai.provider"] || values["ai.provider"] || "openai").toLowerCase();
      const rawKey = req.body?.apiKey || req.body?.["ai.api_key"];
      const apiKey = String(
        rawKey && !String(rawKey).includes("••••") ? rawKey : values["ai.api_key"] || ""
      ).trim();

      if (!apiKey) {
        return res.status(400).json({
          success: false,
          error: "Enter a Platform Master AI API Key before testing.",
          latencyMs: Date.now() - startTime,
        });
      }

      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 7000);
        let probeRes: globalThis.Response;
        if (provider === "gemini") {
          probeRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
            { signal: controller.signal }
          );
        } else if (provider === "anthropic" || provider === "claude") {
          probeRes = await fetch("https://api.anthropic.com/v1/models", {
            headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
            signal: controller.signal,
          });
        } else if (provider === "groq") {
          probeRes = await fetch("https://api.groq.com/openai/v1/models", {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: controller.signal,
          });
        } else if (provider === "deepseek") {
          probeRes = await fetch("https://api.deepseek.com/v1/models", {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: controller.signal,
          });
        } else {
          probeRes = await fetch("https://api.openai.com/v1/models", {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: controller.signal,
          });
        }
        clearTimeout(timeout);
        const latencyMs = Date.now() - startTime;
        if (!probeRes.ok) {
          return res.status(400).json({
            success: false,
            error: `AI provider [${provider}] rejected API key (HTTP ${probeRes.status}).`,
            provider,
            latencyMs,
          });
        }
        return res.json({
          success: true,
          message: `AI provider [${provider}] authenticated successfully (HTTP ${probeRes.status}).`,
          provider,
          latencyMs,
        });
      } catch (netErr: any) {
        return res.status(502).json({
          success: false,
          error: `Could not reach ${provider} API: ${netErr?.message || "Network timeout"}`,
          latencyMs: Date.now() - startTime,
        });
      }
    }

    if (group === "calling") {
      const callingSettings = await SettingsService.getGroup(scope, scopeId, "calling", { decryptSecrets: true });
      const values = callingSettings?.values || {};
      const urlsRaw = String(req.body?.["calling.turn_urls"] || values["calling.turn_urls"] || "").trim();
      const urls = urlsRaw
        .split(",")
        .map((u) => u.trim())
        .filter(Boolean);
      if (urls.length === 0) {
        return res.status(400).json({
          success: false,
          error: "Provide at least one STUN or TURN URI (e.g. stun:stun.l.google.com:19302).",
          latencyMs: Date.now() - startTime,
        });
      }
      const invalid = urls.filter((u) => !/^(stuns?|turns?):[^\s]+$/i.test(u));
      if (invalid.length > 0) {
        return res.status(400).json({
          success: false,
          error: `Invalid ICE URI format: ${invalid.join(", ")}. Expected stun:, stuns:, turn:, or turns:.`,
          latencyMs: Date.now() - startTime,
        });
      }
      const hasTurn = urls.some((u) => /^turns?:/i.test(u));
      return res.json({
        success: true,
        verificationMode: "syntax_only",
        message: `Validated ${urls.length} ICE server URI(s) (syntax-only; live UDP/TCP TURN relay handshake not performed)${hasTurn ? " — TURN URI present" : " — STUN only"}.`,
        latencyMs: Date.now() - startTime,
      });
    }

    return res.status(400).json({
      success: false,
      error: `Test connection not supported for settings group '${group}'`,
      latencyMs: Date.now() - startTime,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({
      success: false,
      error: err.message || "Failed to execute test connection",
      latencyMs: Date.now() - startTime,
    });
  }
});

/**
 * DELETE /api/v1/settings/:scope/:group/:key
 * Remove a single setting override (reverts to fallback).
 */
settingsRouter.delete("/:scope/:group/:key", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { group, key } = req.params;
    const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, true, group);

    const context = {
      userId: req.user?.userId,
      ipAddress: req.ip || (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress,
      userAgent: req.headers["user-agent"],
    };

    const result = await SettingsService.deleteSetting(scope, scopeId, group, key, context);
    return res.json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({
      error: err.message || "Failed to delete setting override",
      ...(err.code ? { code: err.code } : {}),
    });
  }
});

/**
 * POST /api/v1/settings/:scope/:group/reset
 * Reset settings in a group to defaults
 */
settingsRouter.post("/:scope/:group/reset", requireAuth, async (req: AuthRequest, res) => {
  try {
    const group = req.params.group;
    const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, true, group);

    const context = {
      userId: req.user?.userId,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    };

    const result = await SettingsService.resetGroup(scope, scopeId, group, context);
    return res.json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({
      error: err.message || "Failed to reset settings",
      ...(err.code ? { code: err.code } : {}),
    });
  }
});

/**
 * GET /api/v1/settings/:scope/:group/history
 * Audit trail / version history
 */
settingsRouter.get("/:scope/:group/history", requireAuth, async (req: AuthRequest, res) => {
  try {
    const requireAdmin = String(req.params.scope || "").toUpperCase() === "TENANT";
    const group = req.params.group;
    const { scope, scopeId } = resolveScopeAndId(req, req.params.scope, requireAdmin, group);

    const normScopeId = normalizeScopeId(scope, scopeId);
    const audits = await prisma.settingAudit.findMany({
      where: {
        scope,
        scopeId: normScopeId,
        key: { startsWith: `${group}.` },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return res.json(audits);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message || "Failed to fetch settings history" });
  }
});
