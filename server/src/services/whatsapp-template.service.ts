import crypto from "crypto";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { resolveWhatsAppGatewayConfig, sendMetaWhatsAppTemplate } from "./whatsapp-platform.service";

const META_GRAPH_VERSION = "v20.0";
const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;
const CMS_SLUG = "system-whatsapp-templates";

export interface WhatsAppTemplateVarMapping {
  index: number;
  varKey: string;
  label: string;
  sample: string;
}

export interface PlatformWhatsAppTemplate {
  id: string;
  emailTemplateId: string;
  eventKey: string;
  eventLabel: string;
  name: string;
  metaTemplateName: string;
  category: "Onboarding" | "Subscription" | "Billing" | "Security" | string;
  metaCategory: "UTILITY" | "MARKETING" | "AUTHENTICATION";
  language: string;
  headerText: string;
  bodyText: string;
  footerText: string;
  buttonText?: string;
  buttonUrl?: string;
  variableMappings: WhatsAppTemplateVarMapping[];
  metaTemplateId?: string | null;
  metaStatus: "DRAFT" | "PENDING" | "APPROVED" | "REJECTED" | "PAUSED";
  metaRejectionReason?: string | null;
  lastSyncedAt?: string | null;
  autoSendEnabled: boolean;
}

function buildSubscriptionWaTemplate(params: {
  id: string;
  eventKey: string;
  name: string;
  metaTemplateName: string;
  daysText: string;
  urgencyLine: string;
  sampleDays: string;
}): PlatformWhatsAppTemplate {
  return {
    id: params.id,
    emailTemplateId: params.id,
    eventKey: params.eventKey,
    eventLabel: params.name,
    name: params.name,
    metaTemplateName: params.metaTemplateName,
    category: "Subscription",
    metaCategory: "UTILITY",
    language: "en_US",
    headerText: `Subscription Reminder (${params.daysText})`,
    bodyText: [
      `Hello *{{1}}* Team,`,
      ``,
      `Your *{{2}}* workspace plan expires on *{{3}}* (*{{4}}* day(s) remaining).`,
      ``,
      params.urgencyLine,
      `Renew here: {{5}}`,
    ].join("\n"),
    footerText: "MasterHRMS Subscription Desk",
    buttonText: "Renew Subscription",
    buttonUrl: "https://masterhrms.com/tenant/subscription",
    variableMappings: [
      { index: 1, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
      { index: 2, varKey: "plan_name", label: "Plan Name", sample: "Enterprise Tier" },
      { index: 3, varKey: "expiry_date", label: "Expiry Date", sample: "Oct 18, 2026" },
      { index: 4, varKey: "days_remaining", label: "Days Remaining", sample: params.sampleDays },
      { index: 5, varKey: "renewal_url", label: "Renewal URL", sample: "https://acme.masterhrms.com/tenant/subscription" },
    ],
    metaTemplateId: null,
    metaStatus: "DRAFT",
    metaRejectionReason: null,
    lastSyncedAt: null,
    autoSendEnabled: true,
  };
}

/**
 * Exact 1:1 WhatsApp clones of ALL 12 Super Admin Email Templates + Billing Invoice Notice.
 */
export const DEFAULT_PLATFORM_WHATSAPP_TEMPLATES: PlatformWhatsAppTemplate[] = [
  {
    id: "et-1",
    emailTemplateId: "et-1",
    eventKey: "tenant.welcome",
    eventLabel: "New Company Created (Welcome + Login Credentials)",
    name: "Welcome & Workspace Setup WhatsApp",
    metaTemplateName: "tenant_welcome_access",
    category: "Onboarding",
    metaCategory: "UTILITY",
    language: "en_US",
    headerText: "Welcome to MasterHRMS",
    bodyText: [
      `Hello *{{1}}*,`,
      ``,
      `Your organization workspace for *{{2}}* is now active on the *{{3}}* plan.`,
      ``,
      `*Account Access Credentials:*`,
      `Login URL: {{4}}`,
      `Username / Email ID: {{5}}`,
      `Password: {{6}}`,
      ``,
      `Please sign in and update your password under Profile & Security.`,
    ].join("\n"),
    footerText: "MasterHRMS Enterprise Onboarding",
    buttonText: "Open Workspace Login",
    buttonUrl: "https://masterhrms.com/auth",
    variableMappings: [
      { index: 1, varKey: "admin_name", label: "Administrator Name", sample: "Sarah Jenkins" },
      { index: 2, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
      { index: 3, varKey: "plan_name", label: "Assigned Plan", sample: "Enterprise Tier" },
      { index: 4, varKey: "login_url", label: "Account Access Login URL", sample: "https://acme.masterhrms.com/auth" },
      { index: 5, varKey: "login_email", label: "Username / Email ID", sample: "admin@acmeglobal.com" },
      { index: 6, varKey: "password", label: "Initial Password", sample: "Welcome@2026#9x" },
    ],
    metaTemplateId: null,
    metaStatus: "DRAFT",
    metaRejectionReason: null,
    lastSyncedAt: null,
    autoSendEnabled: true,
  },
  {
    id: "invoice-generated",
    emailTemplateId: "invoice-generated",
    eventKey: "billing.invoice_generated",
    eventLabel: "Plan Assigned & Invoice Generated",
    name: "Subscription Invoice & Billing Notice",
    metaTemplateName: "subscription_invoice_generated",
    category: "Billing",
    metaCategory: "UTILITY",
    language: "en_US",
    headerText: "Invoice Generated",
    bodyText: [
      `Hello *{{1}}*,`,
      ``,
      `An invoice has been generated for *{{2}}* on the *{{3}}* plan.`,
      ``,
      `Invoice No: *{{4}}*`,
      `Billing Cycle: {{5}}`,
      `Total Amount: *{{6}}*`,
      `Billing Portal: {{7}}`,
    ].join("\n"),
    footerText: "MasterHRMS Billing & Invoices",
    buttonText: "View Invoice",
    buttonUrl: "https://masterhrms.com/tenant/subscription",
    variableMappings: [
      { index: 1, varKey: "admin_name", label: "Administrator Name", sample: "Sarah Jenkins" },
      { index: 2, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
      { index: 3, varKey: "plan_name", label: "Plan Name", sample: "Enterprise Tier" },
      { index: 4, varKey: "invoice_number", label: "Invoice Number", sample: "INV-2026-000142" },
      { index: 5, varKey: "billing_cycle", label: "Billing Cycle", sample: "Monthly" },
      { index: 6, varKey: "total_amount", label: "Total Amount", sample: "INR 4,708.20" },
      { index: 7, varKey: "renewal_url", label: "Billing Portal URL", sample: "https://acme.masterhrms.com/tenant/subscription" },
    ],
    metaTemplateId: null,
    metaStatus: "DRAFT",
    metaRejectionReason: null,
    lastSyncedAt: null,
    autoSendEnabled: true,
  },
  buildSubscriptionWaTemplate({
    id: "subscription-reminder-15d",
    eventKey: "subscription.reminder_15d",
    name: "Subscription Expiry — 15 Days",
    metaTemplateName: "subscription_expiry_15d",
    daysText: "15 Days Left",
    urgencyLine: "Plan ahead and renew anytime over the next 15 days for uninterrupted HR & Payroll access.",
    sampleDays: "15",
  }),
  buildSubscriptionWaTemplate({
    id: "subscription-reminder-10d",
    eventKey: "subscription.reminder_10d",
    name: "Subscription Expiry — 10 Days",
    metaTemplateName: "subscription_expiry_10d",
    daysText: "10 Days Left",
    urgencyLine: "Review your billing details and renew your plan to avoid service interruption.",
    sampleDays: "10",
  }),
  buildSubscriptionWaTemplate({
    id: "subscription-reminder-5d",
    eventKey: "subscription.reminder_5d",
    name: "Subscription Expiry — 5 Days",
    metaTemplateName: "subscription_expiry_5d",
    daysText: "5 Days Left",
    urgencyLine: "Your renewal window is closing soon. Renew now to keep attendance, leave, and payroll active.",
    sampleDays: "5",
  }),
  buildSubscriptionWaTemplate({
    id: "subscription-reminder-3d",
    eventKey: "subscription.reminder_3d",
    name: "Subscription Expiry — 3 Days",
    metaTemplateName: "subscription_expiry_3d",
    daysText: "3 Days Left",
    urgencyLine: "Urgent: Complete renewal before expiry to prevent automatic workspace restriction.",
    sampleDays: "3",
  }),
  buildSubscriptionWaTemplate({
    id: "subscription-reminder-2d",
    eventKey: "subscription.reminder_2d",
    name: "Subscription Expiry — 2 Days",
    metaTemplateName: "subscription_expiry_2d",
    daysText: "48 Hours Left",
    urgencyLine: "Urgent action required: Only 48 hours remain before subscription expiration.",
    sampleDays: "2",
  }),
  buildSubscriptionWaTemplate({
    id: "subscription-reminder-1d",
    eventKey: "subscription.reminder_1d",
    name: "Subscription Expiry — 1 Day",
    metaTemplateName: "subscription_expiry_1d",
    daysText: "Final 24 Hours",
    urgencyLine: "Final warning: Complete payment today to keep your workspace active without interruption.",
    sampleDays: "1",
  }),
  {
    id: "subscription-expired",
    emailTemplateId: "subscription-expired",
    eventKey: "subscription.expired",
    eventLabel: "Subscription Expired Notice",
    name: "Subscription Expired",
    metaTemplateName: "subscription_expired_notice",
    category: "Subscription",
    metaCategory: "UTILITY",
    language: "en_US",
    headerText: "Subscription Expired",
    bodyText: [
      `Hello *{{1}}* Team,`,
      ``,
      `Your *{{2}}* subscription expired on *{{3}}*.`,
      `Your organization data remains safely preserved. Renew now to restore instant access: {{4}}`,
    ].join("\n"),
    footerText: "MasterHRMS Subscription Desk",
    buttonText: "Renew & Restore Access",
    buttonUrl: "https://masterhrms.com/tenant/subscription",
    variableMappings: [
      { index: 1, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
      { index: 2, varKey: "plan_name", label: "Plan Name", sample: "Enterprise Tier" },
      { index: 3, varKey: "expiry_date", label: "Expired On", sample: "Oct 18, 2026" },
      { index: 4, varKey: "renewal_url", label: "Renewal URL", sample: "https://acme.masterhrms.com/tenant/subscription" },
    ],
    metaTemplateId: null,
    metaStatus: "DRAFT",
    metaRejectionReason: null,
    lastSyncedAt: null,
    autoSendEnabled: true,
  },
  {
    id: "tenant-account-suspended",
    emailTemplateId: "tenant-account-suspended",
    eventKey: "tenant.suspended",
    eventLabel: "Tenant Account Suspended",
    name: "Tenant Account Suspended",
    metaTemplateName: "tenant_account_suspended",
    category: "Subscription",
    metaCategory: "UTILITY",
    language: "en_US",
    headerText: "Workspace Account Suspended",
    bodyText: [
      `Hello *{{1}}* Administrator,`,
      ``,
      `Your workspace (*{{2}}*) was temporarily suspended on *{{3}}*.`,
      `Reason: {{4}}`,
      ``,
      `Your data remains encrypted and safe. Resolve & reactivate here: {{5}}`,
    ].join("\n"),
    footerText: "MasterHRMS Account Compliance",
    buttonText: "Resolve & Reactivate",
    buttonUrl: "https://masterhrms.com/tenant/subscription",
    variableMappings: [
      { index: 1, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
      { index: 2, varKey: "tenant_id", label: "Tenant ID", sample: "ten_acme_891" },
      { index: 3, varKey: "suspension_date", label: "Suspended On", sample: "Oct 03, 2026" },
      { index: 4, varKey: "suspension_reason", label: "Suspension Reason", sample: "Billing cycle overdue beyond grace period" },
      { index: 5, varKey: "renewal_url", label: "Reactivation URL", sample: "https://acme.masterhrms.com/tenant/subscription" },
    ],
    metaTemplateId: null,
    metaStatus: "DRAFT",
    metaRejectionReason: null,
    lastSyncedAt: null,
    autoSendEnabled: true,
  },
  {
    id: "tenant-account-reactivated",
    emailTemplateId: "tenant-account-reactivated",
    eventKey: "tenant.reactivated",
    eventLabel: "Tenant Account Reactivated",
    name: "Tenant Account Reactivated",
    metaTemplateName: "tenant_account_reactivated",
    category: "Subscription",
    metaCategory: "UTILITY",
    language: "en_US",
    headerText: "Workspace Reactivated",
    bodyText: [
      `Hello *{{1}}* Team,`,
      ``,
      `Great news! Your organization workspace on the *{{2}}* plan has been reactivated.`,
      `All users and employees can sign in now: {{3}}`,
    ].join("\n"),
    footerText: "MasterHRMS Account Status",
    buttonText: "Sign In to Workspace",
    buttonUrl: "https://masterhrms.com/auth",
    variableMappings: [
      { index: 1, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
      { index: 2, varKey: "plan_name", label: "Active Plan", sample: "Enterprise Tier" },
      { index: 3, varKey: "login_url", label: "Login URL", sample: "https://acme.masterhrms.com/auth" },
    ],
    metaTemplateId: null,
    metaStatus: "DRAFT",
    metaRejectionReason: null,
    lastSyncedAt: null,
    autoSendEnabled: true,
  },
  {
    id: "subscription-renewed",
    emailTemplateId: "subscription-renewed",
    eventKey: "subscription.renewed",
    eventLabel: "Subscription Renewed Confirmation",
    name: "Subscription Renewed",
    metaTemplateName: "subscription_renewed_confirm",
    category: "Subscription",
    metaCategory: "UTILITY",
    language: "en_US",
    headerText: "Subscription Renewed",
    bodyText: [
      `Hello *{{1}}* Team,`,
      ``,
      `Thank you! Your *{{2}}* subscription has been renewed and remains active through *{{3}}*.`,
      `Open Workspace Dashboard: {{4}}`,
    ].join("\n"),
    footerText: "MasterHRMS Billing Desk",
    buttonText: "Open Dashboard",
    buttonUrl: "https://masterhrms.com/auth",
    variableMappings: [
      { index: 1, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
      { index: 2, varKey: "plan_name", label: "Plan Name", sample: "Enterprise Tier" },
      { index: 3, varKey: "expiry_date", label: "Valid Through", sample: "Oct 18, 2027" },
      { index: 4, varKey: "login_url", label: "Login URL", sample: "https://acme.masterhrms.com/auth" },
    ],
    metaTemplateId: null,
    metaStatus: "DRAFT",
    metaRejectionReason: null,
    lastSyncedAt: null,
    autoSendEnabled: true,
  },
  {
    id: "PASSWORD_RESET",
    emailTemplateId: "PASSWORD_RESET",
    eventKey: "security.password_reset",
    eventLabel: "Password Reset Security Request",
    name: "Password Reset Request",
    metaTemplateName: "password_reset_request",
    category: "Security",
    metaCategory: "UTILITY",
    language: "en_US",
    headerText: "Password Reset Request",
    bodyText: [
      `Hello *{{1}}*,`,
      ``,
      `We received a request to reset the password for your *{{2}}* account.`,
      `Reset Link: {{3}}`,
      `This link expires in *{{4}}* minutes. Ignore if you did not request this.`,
    ].join("\n"),
    footerText: "MasterHRMS Security",
    buttonText: "Reset Password",
    buttonUrl: "https://masterhrms.com/auth",
    variableMappings: [
      { index: 1, varKey: "user_name", label: "User Name", sample: "Sarah Jenkins" },
      { index: 2, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
      { index: 3, varKey: "reset_url", label: "Reset URL", sample: "https://acme.masterhrms.com/auth?mode=reset" },
      { index: 4, varKey: "expiry_minutes", label: "Expiry Minutes", sample: "60" },
    ],
    metaTemplateId: null,
    metaStatus: "DRAFT",
    metaRejectionReason: null,
    lastSyncedAt: null,
    autoSendEnabled: true,
  },
];

export function sanitizeMetaTemplateName(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 128);
}

export class WhatsAppTemplateService {
  static async listTemplates(): Promise<PlatformWhatsAppTemplate[]> {
    const db = rawPrisma || proxiedPrisma;
    const page = await db.cmsPage.findUnique({ where: { slug: CMS_SLUG } }).catch(() => null);
    const savedList: PlatformWhatsAppTemplate[] = Array.isArray((page?.content as any)?.templates)
      ? (page!.content as any).templates
      : [];

    if (savedList.length === 0) {
      return DEFAULT_PLATFORM_WHATSAPP_TEMPLATES;
    }

    const savedMap = new Map(savedList.map((t) => [t.id, t]));
    const merged: PlatformWhatsAppTemplate[] = [];
    for (const def of DEFAULT_PLATFORM_WHATSAPP_TEMPLATES) {
      const existing = savedMap.get(def.id);
      merged.push(existing ? { ...def, ...existing } : def);
      savedMap.delete(def.id);
    }
    for (const custom of savedMap.values()) {
      merged.push(custom);
    }
    return merged;
  }

  static async saveTemplates(templates: PlatformWhatsAppTemplate[]): Promise<PlatformWhatsAppTemplate[]> {
    const db = rawPrisma || proxiedPrisma;
    const normalized = templates.map((t) => ({
      ...t,
      metaTemplateName: sanitizeMetaTemplateName(t.metaTemplateName || t.id),
      language: String(t.language || "en_US").trim() || "en_US",
      variableMappings: Array.isArray(t.variableMappings) ? t.variableMappings : [],
    }));

    await db.cmsPage.upsert({
      where: { slug: CMS_SLUG },
      update: {
        title: "System WhatsApp Templates",
        content: { templates: normalized } as any,
        published: true,
      },
      create: {
        id: crypto.randomUUID(),
        slug: CMS_SLUG,
        title: "System WhatsApp Templates",
        content: { templates: normalized } as any,
        published: true,
      },
    });
    return normalized;
  }

  /**
   * Build official Meta Cloud API v20.0 message_templates submission payload.
   */
  static buildMetaSubmissionPayload(tpl: PlatformWhatsAppTemplate) {
    const components: any[] = [];

    if (tpl.headerText && tpl.headerText.trim()) {
      components.push({
        type: "HEADER",
        format: "TEXT",
        text: tpl.headerText.trim().slice(0, 60),
      });
    }

    const bodyComponent: any = {
      type: "BODY",
      text: tpl.bodyText.trim(),
    };
    const sortedVars = [...(tpl.variableMappings || [])].sort((a, b) => a.index - b.index);
    if (sortedVars.length > 0) {
      bodyComponent.example = {
        body_text: [sortedVars.map((v) => String(v.sample || "Sample"))],
      };
    }
    components.push(bodyComponent);

    if (tpl.footerText && tpl.footerText.trim()) {
      components.push({
        type: "FOOTER",
        text: tpl.footerText.trim().slice(0, 60),
      });
    }

    if (tpl.buttonText && tpl.buttonText.trim() && tpl.buttonUrl && tpl.buttonUrl.trim()) {
      components.push({
        type: "BUTTONS",
        buttons: [
          {
            type: "URL",
            text: tpl.buttonText.trim().slice(0, 25),
            url: tpl.buttonUrl.trim(),
          },
        ],
      });
    }

    return {
      name: sanitizeMetaTemplateName(tpl.metaTemplateName || tpl.id),
      category: tpl.metaCategory || "UTILITY",
      language: tpl.language || "en_US",
      components,
    };
  }

  /**
   * Submit a template directly to Meta WABA for approval (`POST /{wabaId}/message_templates`).
   */
  static async pushTemplateToMeta(templateId: string) {
    const gateway = await resolveWhatsAppGatewayConfig();
    if (!gateway.wabaId || !gateway.accessToken) {
      throw new Error(
        "Platform WhatsApp Business Account ID (WABA ID) and Permanent Access Token must be connected first in Super Admin -> Platform Integrations -> WhatsApp Business Gateway."
      );
    }

    const templates = await this.listTemplates();
    const target = templates.find((t) => t.id === templateId);
    if (!target) {
      throw new Error(`WhatsApp template "${templateId}" not found.`);
    }

    const metaPayload = this.buildMetaSubmissionPayload(target);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      const res = await fetch(
        `${META_GRAPH_BASE}/${encodeURIComponent(gateway.wabaId)}/message_templates`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${gateway.accessToken}`,
          },
          body: JSON.stringify(metaPayload),
          signal: controller.signal,
        }
      );
      clearTimeout(timeout);
      const data: any = await res.json().catch(() => ({}));

      if (!res.ok) {
        const msg =
          data?.error?.error_user_msg ||
          data?.error?.message ||
          `Meta rejected template submission (HTTP ${res.status}).`;
        throw new Error(msg);
      }

      const newStatus = String(data?.status || "PENDING").toUpperCase() as PlatformWhatsAppTemplate["metaStatus"];
      const updated = templates.map((t) =>
        t.id === templateId
          ? {
              ...t,
              metaTemplateName: metaPayload.name,
              metaTemplateId: data?.id ? String(data.id) : t.metaTemplateId,
              metaStatus: newStatus,
              metaRejectionReason: null,
              lastSyncedAt: new Date().toISOString(),
            }
          : t
      );
      await this.saveTemplates(updated);

      return {
        success: true,
        metaTemplateId: data?.id || null,
        metaStatus: newStatus,
        message: `Template "${metaPayload.name}" pushed to Meta WABA (${gateway.wabaId}). Current Meta status: ${newStatus}.`,
        template: updated.find((t) => t.id === templateId),
      };
    } catch (err: any) {
      clearTimeout(timeout);
      throw err;
    }
  }

  /**
   * Pull live approval statuses (`APPROVED`, `PENDING`, `REJECTED`, `PAUSED`) from Meta WABA.
   */
  static async syncTemplatesFromMeta() {
    const gateway = await resolveWhatsAppGatewayConfig();
    if (!gateway.wabaId || !gateway.accessToken) {
      throw new Error(
        "Platform WhatsApp Business Account ID (WABA ID) and Permanent Access Token are required to sync approval statuses from Meta."
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(
      `${META_GRAPH_BASE}/${encodeURIComponent(gateway.wabaId)}/message_templates?limit=100&fields=id,name,status,category,language,rejected_reason`,
      {
        headers: { Authorization: `Bearer ${gateway.accessToken}` },
        signal: controller.signal,
      }
    );
    clearTimeout(timeout);
    const data: any = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data?.error?.message || `Failed to fetch Meta templates (HTTP ${res.status}).`);
    }

    const metaList: any[] = Array.isArray(data?.data) ? data.data : [];
    const byName = new Map<string, any>();
    for (const m of metaList) {
      const key = `${String(m.name || "").toLowerCase()}::${String(m.language || "")}`;
      byName.set(key, m);
      byName.set(String(m.name || "").toLowerCase(), m);
    }

    const templates = await this.listTemplates();
    let matchedCount = 0;
    const nowIso = new Date().toISOString();

    const updated = templates.map((t) => {
      const nameKey = sanitizeMetaTemplateName(t.metaTemplateName || t.id);
      const match = byName.get(`${nameKey}::${t.language}`) || byName.get(nameKey);
      if (!match) return t;
      matchedCount++;
      const status = String(match.status || "PENDING").toUpperCase() as PlatformWhatsAppTemplate["metaStatus"];
      return {
        ...t,
        metaTemplateId: match.id ? String(match.id) : t.metaTemplateId,
        metaStatus: status,
        metaRejectionReason: match.rejected_reason && match.rejected_reason !== "NONE" ? String(match.rejected_reason) : null,
        lastSyncedAt: nowIso,
      };
    });

    await this.saveTemplates(updated);

    return {
      success: true,
      syncedFromMetaCount: metaList.length,
      matchedCount,
      templates: updated,
      metaRemoteTemplates: metaList.map((m) => ({
        id: String(m.id || ""),
        name: String(m.name || ""),
        status: String(m.status || ""),
        category: String(m.category || ""),
        language: String(m.language || ""),
      })),
      message: `Synced ${metaList.length} Meta WABA template(s); updated ${matchedCount} mapped platform template(s).`,
    };
  }

  /**
   * Dispatch a live test WhatsApp template message using sample variable mappings.
   */
  static async sendTestTemplate(templateId: string, testPhone: string) {
    const gateway = await resolveWhatsAppGatewayConfig();
    if (!gateway.phoneNumberId || !gateway.accessToken) {
      throw new Error(
        "Connect your Platform WhatsApp Phone Number ID & Access Token in Super Admin -> Platform Integrations -> WhatsApp Business Gateway first."
      );
    }

    const templates = await this.listTemplates();
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) throw new Error(`Template "${templateId}" not found.`);

    const sortedVars = [...(tpl.variableMappings || [])].sort((a, b) => a.index - b.index);
    const bodyParams = sortedVars.map((v) => String(v.sample || "Sample"));

    const sendRes = await sendMetaWhatsAppTemplate({
      phoneNumberId: gateway.phoneNumberId,
      accessToken: gateway.accessToken,
      to: testPhone,
      templateName: sanitizeMetaTemplateName(tpl.metaTemplateName || tpl.id),
      languageCode: tpl.language || "en_US",
      bodyParams,
    });

    if (!sendRes.ok) {
      throw new Error(sendRes.error || "Meta Cloud API rejected the WhatsApp template message.");
    }

    return {
      success: true,
      messageId: sendRes.messageId,
      message: `Sent WhatsApp template "${tpl.metaTemplateName}" to ${testPhone} (ID: ${sendRes.messageId || "ok"}).`,
    };
  }

  /**
   * Runtime event dispatcher (e.g. "tenant.welcome", "billing.invoice_generated").
   * Never throws into caller flows — always returns a structured delivery status.
   */
  static async dispatchEventTemplate(params: {
    eventKey: string;
    toPhone: string;
    variables: Record<string, string>;
  }): Promise<{
    attempted: boolean;
    ok: boolean;
    templateName?: string;
    messageId?: string;
    reason?: string;
  }> {
    try {
      const cleanPhone = String(params.toPhone || "").replace(/[^\d]/g, "");
      if (cleanPhone.length < 10) {
        return { attempted: false, ok: false, reason: "Missing or invalid recipient WhatsApp number." };
      }

      const templates = await this.listTemplates();
      const tpl = templates.find((t) => t.eventKey === params.eventKey || t.id === params.eventKey);
      if (!tpl) {
        return { attempted: false, ok: false, reason: `No WhatsApp template mapped to event "${params.eventKey}".` };
      }
      if (!tpl.autoSendEnabled) {
        return { attempted: false, ok: false, templateName: tpl.metaTemplateName, reason: "Auto-send disabled for this template." };
      }

      const gateway = await resolveWhatsAppGatewayConfig();
      if (!gateway.enabled || !gateway.phoneNumberId || !gateway.accessToken) {
        return {
          attempted: false,
          ok: false,
          templateName: tpl.metaTemplateName,
          reason: "Platform WhatsApp Cloud API credentials are not connected yet.",
        };
      }

      const sortedVars = [...(tpl.variableMappings || [])].sort((a, b) => a.index - b.index);
      const bodyParams = sortedVars.map((v) => {
        const val = params.variables[v.varKey];
        return val !== undefined && val !== null && String(val).trim() !== "" ? String(val) : v.sample;
      });

      const sendRes = await sendMetaWhatsAppTemplate({
        phoneNumberId: gateway.phoneNumberId,
        accessToken: gateway.accessToken,
        to: cleanPhone,
        templateName: sanitizeMetaTemplateName(tpl.metaTemplateName || tpl.id),
        languageCode: tpl.language || "en_US",
        bodyParams,
      });

      return {
        attempted: true,
        ok: sendRes.ok,
        templateName: tpl.metaTemplateName,
        messageId: sendRes.messageId,
        reason: sendRes.ok ? undefined : sendRes.error,
      };
    } catch (err: any) {
      return { attempted: true, ok: false, reason: err?.message || "WhatsApp dispatch error." };
    }
  }
}
