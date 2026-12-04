import { prisma, rawPrisma } from "../../prisma";
import { NotificationService } from "../notification.service";
import { checkTenantEntitlement } from "../../middleware/entitlements";
import { sendTodoNotificationEmail } from "../../lib/email";
import { sendMetaWhatsAppTemplate, resolveWhatsAppGatewayConfig } from "../whatsapp-platform.service";
import { WhatsAppTemplateService } from "../whatsapp-template.service";
import { getRootUrl } from "../../lib/workspace-host";

const db = (rawPrisma || prisma) as any;

export interface EcosystemDispatchParams {
  tenantId: string;
  userIds: string[];
  eventKey: string;
  title: string;
  message: string;
  module: string;
  actionUrl?: string | null;
  priority?: string;
  actorName?: string;
  entityTitle?: string;
  dueDateLabel?: string | null;
  emailTemplateId?: string;
  whatsappEventKey?: string;
  whatsappVariables?: Record<string, string>;
  metadata?: Record<string, any>;
  enableEmail?: boolean;
  enableWhatsApp?: boolean;
}

export class EcosystemDispatchService {
  /**
   * Dispatches a unified multi-channel event across:
   * 1. In-App + Web/Native Push (`NotificationService`)
   * 2. Formatted Email Template (tenant-scoped SMTP + CMS template fallback)
   * 3. WhatsApp Add-on Template (strictly gated on tenant entitlement + connected tenant gateway)
   * Never throws into caller flows.
   */
  public static async dispatch(params: EcosystemDispatchParams): Promise<void> {
    const cleanUserIds = Array.from(
      new Set((params.userIds || []).map((u) => String(u || "").trim()).filter(Boolean))
    );
    if (!params.tenantId || cleanUserIds.length === 0) return;

    const fullActionUrl =
      params.actionUrl && params.actionUrl.startsWith("http")
        ? params.actionUrl
        : `${getRootUrl()}${params.actionUrl || "/tenant/dashboard"}`;

    // Fetch recipient emails + phones strictly within tenantId
    const [users, profiles, employees] = await Promise.all([
      db.user.findMany({
        where: { id: { in: cleanUserIds } },
        select: { id: true, email: true },
      }),
      db.profile.findMany({
        where: { tenantId: params.tenantId, userId: { in: cleanUserIds } },
        select: { userId: true, fullName: true, phone: true },
      }),
      db.employee.findMany({
        where: { tenantId: params.tenantId, userId: { in: cleanUserIds } },
        select: { userId: true, firstName: true, lastName: true, phone: true, workEmail: true },
      }),
    ]);

    const emailByUser = new Map<string, string>();
    const nameByUser = new Map<string, string>();
    const phoneByUser = new Map<string, string>();

    for (const u of users) {
      if (u.email) emailByUser.set(u.id, u.email);
    }
    for (const p of profiles) {
      if (p.fullName) nameByUser.set(p.userId, p.fullName);
      if (p.phone) phoneByUser.set(p.userId, p.phone);
    }
    for (const e of employees) {
      if (!e.userId) continue;
      const empName = `${e.firstName || ""} ${e.lastName || ""}`.trim();
      if (empName && !nameByUser.has(e.userId)) nameByUser.set(e.userId, empName);
      if (e.workEmail && !emailByUser.has(e.userId)) emailByUser.set(e.userId, e.workEmail);
      if (e.phone && !phoneByUser.has(e.userId)) phoneByUser.set(e.userId, e.phone);
    }

    // 1. In-App + Push via NotificationService
    for (const userId of cleanUserIds) {
      await NotificationService.createNotification({
        tenantId: params.tenantId,
        userId,
        title: params.title,
        message: params.message,
        type: params.module.toUpperCase(),
        actionUrl: params.actionUrl || undefined,
        metadata: {
          ...(params.metadata || {}),
          eventKey: params.eventKey,
        },
      }).catch(() => {});
    }

    // 2. Templated Email Dispatch
    if (params.enableEmail !== false) {
      for (const userId of cleanUserIds) {
        const toEmail = emailByUser.get(userId);
        if (!toEmail) continue;
        await sendTodoNotificationEmail({
          templateId: (params.emailTemplateId || "todo-task-created") as any,
          toEmail,
          assigneeName: nameByUser.get(userId) || toEmail.split("@")[0],
          taskTitle: params.entityTitle || params.title,
          assignerName: params.actorName || "Workspace Team",
          taskDescription: params.message,
          priority: params.priority || "medium",
          dueDate: params.dueDateLabel || "Scheduled",
          taskUrl: fullActionUrl,
          tenantId: params.tenantId,
          scope: "TENANT",
        }).catch(() => {});
      }
    }

    // 3. WhatsApp Cloud API Dispatch (Strictly gated on whatsapp-alerts Add-on + Tenant connection)
    if (params.enableWhatsApp !== false) {
      try {
        const waEntitlement = await checkTenantEntitlement(params.tenantId, "whatsapp-alerts", false);
        if (waEntitlement.entitled) {
          const waCreds = await resolveWhatsAppGatewayConfig({ tenantId: params.tenantId }).catch(() => null);
          if (waCreds?.enabled && waCreds.phoneNumberId && waCreds.accessToken) {
            const eventKeyToFind = params.whatsappEventKey || params.eventKey;
            const templates = await WhatsAppTemplateService.listTemplates().catch(() => []);
            const tpl = templates.find(
              (t: any) => t.eventKey === eventKeyToFind || t.id === eventKeyToFind
            );
            if (tpl && tpl.autoSendEnabled) {
              const sortedVars = [...(tpl.variableMappings || [])].sort((a: any, b: any) => a.index - b.index);
              const varsMap = params.whatsappVariables || {};
              for (const userId of cleanUserIds) {
                const phone = phoneByUser.get(userId);
                if (!phone) continue;
                const cleanPhone = String(phone).replace(/[^\d]/g, "");
                if (cleanPhone.length < 10) continue;
                const recipientName = nameByUser.get(userId) || "Team Member";
                const mergedVars: Record<string, string> = {
                  recipient_name: recipientName,
                  assignee_name: recipientName,
                  title: params.entityTitle || params.title,
                  task_title: params.entityTitle || params.title,
                  message: params.message,
                  due_date: params.dueDateLabel || "Scheduled",
                  actor_name: params.actorName || "Workspace",
                  ...varsMap,
                };
                const bodyParams = sortedVars.map((v: any) => {
                  const val = mergedVars[v.varKey];
                  return val !== undefined && val !== null && String(val).trim() !== ""
                    ? String(val)
                    : String(v.sample || "-");
                });
                await sendMetaWhatsAppTemplate({
                  phoneNumberId: waCreds.phoneNumberId,
                  accessToken: waCreds.accessToken,
                  to: cleanPhone,
                  templateName: tpl.metaTemplateName,
                  languageCode: tpl.language || "en_US",
                  bodyParams,
                }).catch(() => {});
              }
            }
          }
        }
      } catch {
        // Never block caller workflow on external WhatsApp failures
      }
    }
  }
}
