"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runSubscriptionExpiryRemindersCron = runSubscriptionExpiryRemindersCron;
const prisma_1 = require("../prisma");
const socket_1 = require("../socket");
const email_1 = require("../lib/email");
const workspace_host_1 = require("../lib/workspace-host");
const whatsapp_template_service_1 = require("../services/whatsapp-template.service");
const REMINDER_THRESHOLDS = [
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
async function runSubscriptionExpiryRemindersCron() {
    const db = prisma_1.rawPrisma || prisma_1.prisma;
    const now = new Date();
    const config = await (0, email_1.getDynamicEmailConfig)();
    const result = {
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
        if (!sub.expiresAt)
            continue;
        let effectiveExpiresAt = new Date(sub.expiresAt);
        const nowTime = now.getTime();
        let diffDays = Math.ceil((effectiveExpiresAt.getTime() - nowTime) / (1000 * 60 * 60 * 24));
        // Only inspect subscriptions entering or past the 15-day reminder window
        if (diffDays > 15)
            continue;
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
                    .catch(() => { });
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
                    continue;
                }
            }
        }
        catch (paidCheckErr) {
            console.warn(`[subscription-reminder-cron] Paid renewal check warning for ${sub.tenantId}:`, paidCheckErr?.message);
        }
        const cycleKey = `exp_${effectiveExpiresAt.toISOString().slice(0, 10)}`;
        const renewalUrl = `${sub.tenant?.slug ? (0, workspace_host_1.getWorkspaceUrl)(sub.tenant.slug) : (0, workspace_host_1.getRootUrl)()}/tenant/subscription`;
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
                    whatsapp_template_service_1.WhatsAppTemplateService.resolveTenantWhatsAppPhone(sub.tenantId),
                ]);
                const templateVars = {
                    company_name: sub.tenant?.name || "Company Workspace",
                    tenant_name: sub.tenant?.name || "Company Workspace",
                    tenant_id: sub.tenantId,
                    plan_name: sub.plan?.name || "Active Plan",
                    expiry_date: formatDateDisplay(effectiveExpiresAt),
                    days_remaining: "0",
                    support_email: config.smtpFromEmail || `support@${(0, workspace_host_1.getBaseDomain)()}`,
                    renewal_url: renewalUrl,
                    admin_name: "Workspace Administrator",
                };
                let emailSuccess = false;
                let emailError = null;
                if (recipientEmail) {
                    const emailRes = await (0, email_1.sendSubscriptionLifecycleEmail)({
                        toEmail: recipientEmail,
                        templateId: "subscription-expired",
                        tenantId: sub.tenantId,
                        scope: "TENANT",
                        variables: templateVars,
                    });
                    emailSuccess = emailRes.success;
                    emailError = emailRes.error || null;
                }
                let waStatus = "skipped";
                if (waPhone) {
                    const waRes = await whatsapp_template_service_1.WhatsAppTemplateService.dispatchEventTemplate({
                        eventKey: "subscription.expired",
                        toPhone: waPhone,
                        variables: templateVars,
                    });
                    if (waRes.ok) {
                        waStatus = "sent";
                        result.whatsappSent++;
                    }
                    else if (waRes.attempted) {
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
                        (0, socket_1.broadcastToTenant)(sub.tenantId, "subscription:expired", {
                            status: "expired",
                            expiresAt: effectiveExpiresAt,
                            message: "Workspace subscription has expired. Workspace access is locked.",
                        });
                    }
                }
            }
            continue;
        }
        // 2. Reminder thresholds evaluation: match exact active threshold (15d -> 10d -> 5d -> 3d -> 2d -> 1d)
        const threshold = REMINDER_THRESHOLDS.find((t) => diffDays <= t.days);
        if (!threshold)
            continue;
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
            continue;
        }
        // Target primary admin email + tenant WhatsApp phone
        const [recipientEmail, waPhone] = await Promise.all([
            resolveTenantAdminEmail(db, sub.tenantId),
            whatsapp_template_service_1.WhatsAppTemplateService.resolveTenantWhatsAppPhone(sub.tenantId),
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
            continue;
        }
        const templateVars = {
            company_name: sub.tenant?.name || "Company Workspace",
            tenant_name: sub.tenant?.name || "Company Workspace",
            tenant_id: sub.tenantId,
            plan_name: sub.plan?.name || "Pro Plan",
            expiry_date: formatDateDisplay(effectiveExpiresAt),
            days_remaining: String(diffDays),
            support_email: config.smtpFromEmail || `support@${(0, workspace_host_1.getBaseDomain)()}`,
            renewal_url: renewalUrl,
            admin_name: "Workspace Administrator",
        };
        const emailRes = recipientEmail
            ? await (0, email_1.sendSubscriptionLifecycleEmail)({
                toEmail: recipientEmail,
                templateId: threshold.templateId,
                tenantId: sub.tenantId,
                scope: "TENANT",
                variables: templateVars,
            })
            : { success: false, error: "No admin email configured" };
        let waStatus = "skipped";
        if (waPhone) {
            const waRes = await whatsapp_template_service_1.WhatsAppTemplateService.dispatchEventTemplate({
                eventKey: threshold.waEventKey,
                toPhone: waPhone,
                variables: templateVars,
            });
            if (waRes.ok) {
                waStatus = "sent";
                result.whatsappSent++;
            }
            else if (waRes.attempted) {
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
            (0, socket_1.broadcastToTenant)(sub.tenantId, "subscription:warning", {
                remainingDays: diffDays,
                expiresAt: effectiveExpiresAt,
                planName: sub.plan?.name || "Standard",
            });
        }
        else {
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
    console.log(`[subscription-reminder-cron] Processed: ${result.totalChecked} checked, ${result.remindersSent} sent (${result.whatsappSent} WhatsApp), ${result.paidSkipped} paid-skipped, ${result.remindersFailed} failed, ${result.alreadyProcessed} idempotent skips.`);
    return result;
}
/**
 * Resolve tenant primary admin email
 */
async function resolveTenantAdminEmail(db, tenantId) {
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
    }
    catch (err) {
        console.error(`[resolveTenantAdminEmail] Error for ${tenantId}:`, err.message);
        return null;
    }
}
function formatDateDisplay(d) {
    const date = new Date(d);
    return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
    });
}
