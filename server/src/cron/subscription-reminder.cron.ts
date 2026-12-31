import { prisma, rawPrisma } from "../prisma";
import { runWithTenantContext } from "../context/tenant-context";
import { broadcastToTenant } from "../socket";
import { sendSubscriptionLifecycleEmail, getDynamicEmailConfig } from "../lib/email";
import { getBaseDomain, getWorkspaceUrl, getRootUrl } from "../lib/workspace-host";
import { WhatsAppTemplateService } from "../services/whatsapp-template.service";

export interface ReminderProcessResult {
  totalChecked: number;
  remindersSent: number;
  whatsappSent: number;
  remindersFailed: number;
  alreadyProcessed: number;
  paidSkipped: number;
  expiredCount: number;
  details: Array<{
    tenantId: string;
    tenantName: string;
    eventType: string;
    recipientEmail: string;
    whatsappStatus?: "sent" | "skipped" | "failed";
    status: "sent" | "failed" | "skipped";
    message?: string;
  }>;
}

const REMINDER_THRESHOLDS: Array<{ days: number; eventType: string; templateId: string; waEventKey: string }> = [
  { days: 1, eventType: "reminder_1d", templateId: "subscription-reminder-1d", waEventKey: "subscription.reminder_1d" },
  { days: 2, eventType: "reminder_2d", templateId: "subscription-reminder-2d", waEventKey: "subscription.reminder_2d" },
  { days: 3, eventType: "reminder_3d", templateId: "subscription-reminder-3d", waEventKey: "subscription.reminder_3d" },
  { days: 5, eventType: "reminder_5d", templateId: "subscription-reminder-5d", waEventKey: "subscription.reminder_5d" },
  { days: 10, eventType: "reminder_10d", templateId: "subscription-reminder-10d", waEventKey: "subscription.reminder_10d" },
  { days: 15, eventType: "reminder_15d", templateId: "subscription-reminder-15d", waEventKey: "subscription.reminder_15d" },
];

/**
 * Execute central platform cron to evaluate all tenant subscriptions dynamically:
 * 1. Dynamic Paid-Stop Guard: if the tenant has ALREADY paid a renewal invoice (online or manual)
 *    extending past current expiry or > 15 days ahead, ALL remaining expiry reminders (5d/3d/2d/1d)
 *    and Expired notices are immediately suppressed (and expiresAt is self-healed if lagged).
 * 2. Otherwise, dispatches BOTH Email & Meta-approved WhatsApp templates idempotently per cycleKey.
 */
export async function runSubscriptionExpiryRemindersCron(): Promise<ReminderProcessResult> {
  const db = rawPrisma || prisma;
  const now = new Date();
  const config = await getDynamicEmailConfig();

  const result: ReminderProcessResult = {
    totalChecked: 0,
    remindersSent: 0,
    whatsappSent: 0,
    remindersFailed: 0,
    alreadyProcessed: 0,
    paidSkipped: 0,
    expiredCount: 0,
    details: [],
  };

  // Find all active/trialing/past_due subscriptions with an authoritative expiry date
  const subscriptions = await db.tenantSubscription.findMany({
    where: {
      status: { notIn: ["suspended", "cancelled"] },
      expiresAt: { not: null },
    },
    include: {
      tenant: true,
      plan: true,
    },
  });

  result.totalChecked = subscriptions.length;

  for (const sub of subscriptions) {
    if (!sub.expiresAt) continue;

    await runWithTenantContext(
      {
        tenantId: sub.tenantId,
        userId: "system-cron",
        roles: ["system"],
        status: "ACTIVE",
        tenancyStrategy: "SHARED_SCHEMA",
        db,
      },
      async () => {
        let effectiveExpiresAt = new Date(sub.expiresAt!);
        const nowTime = now.getTime();
        let diffDays = Math.ceil((effectiveExpiresAt.getTime() - nowTime) / (1000 * 60 * 60 * 24));

        // Only inspect subscriptions entering or past the 15-day reminder window
        if (diffDays > 15) return;

        // ── DYNAMIC PAID-STOP GUARD ──
        // Check live BillingInvoice records: if the tenant already paid for the next cycle (online or manual approval),
        // immediately suppress 10d/5d/3d/2d/1d/Expired reminders and self-heal expiresAt if out of sync!
        try {
          const paidRenewal = await db.billingInvoice.findFirst({
            where: {
              tenantId: sub.tenantId,
              status: "paid",
              periodEnd: { gt: effectiveExpiresAt },
            },
            orderBy: { periodEnd: "desc" },
            select: { id: true, periodEnd: true, invoiceNo: true },
          });

          if (paidRenewal?.periodEnd && new Date(paidRenewal.periodEnd).getTime() > effectiveExpiresAt.getTime()) {
            effectiveExpiresAt = new Date(paidRenewal.periodEnd);
            await db.tenantSubscription
              .update({
                where: { id: sub.id },
                data: { status: "active", expiresAt: effectiveExpiresAt },
              })
              .catch(() => {});

            diffDays = Math.ceil((effectiveExpiresAt.getTime() - nowTime) / (1000 * 60 * 60 * 24));
            if (diffDays > 15) {
              result.paidSkipped++;
              result.details.push({
                tenantId: sub.tenantId,
                tenantName: sub.tenant?.name || sub.tenantId,
                eventType: "paid_renewal_detected",
                recipientEmail: "N/A",
                whatsappStatus: "skipped",
                status: "skipped",
                message: `Skipped expiry notifications — paid invoice ${paidRenewal.invoiceNo || paidRenewal.id} extends plan to ${formatDateDisplay(effectiveExpiresAt)}`,
              });
              return;
            }
          }
        } catch (paidCheckErr: any) {
          console.warn(`[subscription-reminder-cron] Paid renewal check warning for ${sub.tenantId}:`, paidCheckErr?.message);
        }

        const cycleKey = `exp_${effectiveExpiresAt.toISOString().slice(0, 10)}`;
        const renewalUrl = `${sub.tenant?.slug ? getWorkspaceUrl(sub.tenant.slug) : getRootUrl()}/tenant/subscription`;

        // 1. Expired state handling (only fires if NOT paid & still expired)
        if (diffDays <= 0) {
          result.expiredCount++;
          const existingExpiredEvent = await db.subscriptionNotificationEvent.findUnique({
            where: {
              subscriptionId_cycleKey_eventType: {
                subscriptionId: sub.id,
                cycleKey,
                eventType: "expired",
              },
            },
          });

          if (!existingExpiredEvent || existingExpiredEvent.status !== "sent") {
            const [recipientEmail, waPhone] = await Promise.all([
              resolveTenantAdminEmail(db, sub.tenantId),
              WhatsAppTemplateService.resolveTenantWhatsAppPhone(sub.tenantId),
            ]);

            const templateVars = {
              company_name: sub.tenant?.name || "Company Workspace",
              tenant_name: sub.tenant?.name || "Company Workspace",
              tenant_id: sub.tenantId,
              plan_name: sub.plan?.name || "Active Plan",
              expiry_date: formatDateDisplay(effectiveExpiresAt),
              days_remaining: "0",
              support_email: config.smtpFromEmail || `support@${getBaseDomain()}`,
              renewal_url: renewalUrl,
              admin_name: "Workspace Administrator",
            };

            let emailSuccess = false;
            let emailError: string | null = null;
            if (recipientEmail) {
              const emailRes = await sendSubscriptionLifecycleEmail({
                toEmail: recipientEmail,
                templateId: "subscription-expired",
                tenantId: sub.tenantId,
                scope: "TENANT",
                variables: templateVars,
              });
              emailSuccess = emailRes.success;
              emailError = emailRes.error || null;
            }

            let waStatus: "sent" | "skipped" | "failed" = "skipped";
            if (waPhone) {
              const waRes = await WhatsAppTemplateService.dispatchEventTemplate({
                eventKey: "subscription.expired",
                toPhone: waPhone,
                variables: templateVars,
              });
              if (waRes.ok) {
                waStatus = "sent";
                result.whatsappSent++;
              } else if (waRes.attempted) {
                waStatus = "failed";
              }
            }

            const anyDelivered = emailSuccess || waStatus === "sent";
            if (recipientEmail || waPhone) {
              await db.subscriptionNotificationEvent.upsert({
                where: {
                  subscriptionId_cycleKey_eventType: {
                    subscriptionId: sub.id,
                    cycleKey,
                    eventType: "expired",
                  },
                },
                create: {
                  tenantId: sub.tenantId,
                  subscriptionId: sub.id,
                  cycleKey,
                  eventType: "expired",
                  recipientEmail: recipientEmail || waPhone || "N/A",
                  status: anyDelivered ? "sent" : "failed",
                  sentAt: anyDelivered ? new Date() : null,
                  errorMessage: anyDelivered ? null : emailError,
                },
                update: {
                  recipientEmail: recipientEmail || waPhone || "N/A",
                  status: anyDelivered ? "sent" : "failed",
                  sentAt: anyDelivered ? new Date() : null,
                  errorMessage: anyDelivered ? null : emailError,
                  attemptCount: { increment: 1 },
                  lastAttemptAt: new Date(),
                },
              });

              if (anyDelivered) {
                broadcastToTenant(sub.tenantId, "subscription:expired", {
                  status: "expired",
                  expiresAt: effectiveExpiresAt,
                  message: "Workspace subscription has expired. Workspace access is locked.",
                });
              }
            }
          }
          return;
        }

        // 2. Reminder thresholds evaluation: match exact active threshold (15d -> 10d -> 5d -> 3d -> 2d -> 1d)
        const threshold = REMINDER_THRESHOLDS.find((t) => diffDays <= t.days);
        if (!threshold) return;

        // Check idempotency record
        const existingEvent = await db.subscriptionNotificationEvent.findUnique({
          where: {
            subscriptionId_cycleKey_eventType: {
              subscriptionId: sub.id,
              cycleKey,
              eventType: threshold.eventType,
            },
          },
        });

        if (existingEvent && existingEvent.status === "sent") {
          result.alreadyProcessed++;
          return;
        }

        // Target primary admin email + tenant WhatsApp phone
        const [recipientEmail, waPhone] = await Promise.all([
          resolveTenantAdminEmail(db, sub.tenantId),
          WhatsAppTemplateService.resolveTenantWhatsAppPhone(sub.tenantId),
        ]);

        if (!recipientEmail && !waPhone) {
          result.details.push({
            tenantId: sub.tenantId,
            tenantName: sub.tenant?.name || sub.tenantId,
            eventType: threshold.eventType,
            recipientEmail: "N/A",
            whatsappStatus: "skipped",
            status: "skipped",
            message: "No admin email or WhatsApp phone configured for tenant",
          });
          return;
        }

        const templateVars = {
          company_name: sub.tenant?.name || "Company Workspace",
          tenant_name: sub.tenant?.name || "Company Workspace",
          tenant_id: sub.tenantId,
          plan_name: sub.plan?.name || "Pro Plan",
          expiry_date: formatDateDisplay(effectiveExpiresAt),
          days_remaining: String(diffDays),
          support_email: config.smtpFromEmail || `support@${getBaseDomain()}`,
          renewal_url: renewalUrl,
          admin_name: "Workspace Administrator",
        };

        const emailRes = recipientEmail
          ? await sendSubscriptionLifecycleEmail({
              toEmail: recipientEmail,
              templateId: threshold.templateId,
              tenantId: sub.tenantId,
              scope: "TENANT",
              variables: templateVars,
            })
          : { success: false, error: "No admin email configured" };

        let waStatus: "sent" | "skipped" | "failed" = "skipped";
        if (waPhone) {
          const waRes = await WhatsAppTemplateService.dispatchEventTemplate({
            eventKey: threshold.waEventKey,
            toPhone: waPhone,
            variables: templateVars,
          });
          if (waRes.ok) {
            waStatus = "sent";
            result.whatsappSent++;
          } else if (waRes.attempted) {
            waStatus = "failed";
          }
        }

        const anyDelivered = emailRes.success || waStatus === "sent";

        // Record attempt in database
        await db.subscriptionNotificationEvent.upsert({
          where: {
            subscriptionId_cycleKey_eventType: {
              subscriptionId: sub.id,
              cycleKey,
              eventType: threshold.eventType,
            },
          },
          create: {
            tenantId: sub.tenantId,
            subscriptionId: sub.id,
            cycleKey,
            eventType: threshold.eventType,
            recipientEmail: recipientEmail || waPhone || "N/A",
            status: anyDelivered ? "sent" : "failed",
            sentAt: anyDelivered ? new Date() : null,
            errorMessage: anyDelivered ? null : emailRes.error || null,
          },
          update: {
            recipientEmail: recipientEmail || waPhone || "N/A",
            status: anyDelivered ? "sent" : "failed",
            sentAt: anyDelivered ? new Date() : null,
            errorMessage: anyDelivered ? null : emailRes.error || null,
            attemptCount: { increment: 1 },
            lastAttemptAt: new Date(),
          },
        });

        if (anyDelivered) {
          result.remindersSent++;
          result.details.push({
            tenantId: sub.tenantId,
            tenantName: sub.tenant?.name || sub.tenantId,
            eventType: threshold.eventType,
            recipientEmail: recipientEmail || waPhone || "N/A",
            whatsappStatus: waStatus,
            status: "sent",
          });

          broadcastToTenant(sub.tenantId, "subscription:warning", {
            remainingDays: diffDays,
            expiresAt: effectiveExpiresAt,
            planName: sub.plan?.name || "Standard",
          });
        } else {
          result.remindersFailed++;
          result.details.push({
            tenantId: sub.tenantId,
            tenantName: sub.tenant?.name || sub.tenantId,
            eventType: threshold.eventType,
            recipientEmail: recipientEmail || "N/A",
            whatsappStatus: waStatus,
            status: "failed",
            message: emailRes.error,
          });
        }
      }
    );
  }

  console.log(
    `[subscription-reminder-cron] Processed: ${result.totalChecked} checked, ${result.remindersSent} sent (${result.whatsappSent} WhatsApp), ${result.paidSkipped} paid-skipped, ${result.remindersFailed} failed, ${result.alreadyProcessed} idempotent skips.`
  );
  return result;
}

/**
 * Resolve tenant primary admin email
 */
async function resolveTenantAdminEmail(db: any, tenantId: string): Promise<string | null> {
  try {
    // 1. First search user roles for designated hr_admin or tenant admin
    const adminUserRole = await db.userRole.findFirst({
      where: {
        tenantId,
        role: { in: ["hr_admin", "super_admin"] },
      },
      include: {
        user: {
          include: { profile: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    if (adminUserRole?.user?.email) {
      return adminUserRole.user.email;
    }

    // 2. Profile fallback
    const profile = await db.profile.findFirst({
      where: { tenantId },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    });

    return profile?.email || profile?.user?.email || null;
  } catch (err: any) {
    console.error(`[resolveTenantAdminEmail] Error for ${tenantId}:`, err.message);
    return null;
  }
}

function formatDateDisplay(d: Date | string): string {
  const date = new Date(d);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
