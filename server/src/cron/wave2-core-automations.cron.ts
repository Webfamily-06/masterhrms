/**
 * FIX-031 (GAP-024): 6 Missing Core Scheduled Automation Jobs
 *
 * Registered idempotently inside `ManagedSchedulerService` (single managed tick, zero duplicate timers):
 *   1. leave.periodic_accrual      — Monthly/yearly leave accrual sync across active tenants
 *   2. leave.year_end_rollover     — Idempotent Jan-1 carry-forward sweep respecting policy caps
 *   3. attendance.missing_punch_alert — Alerts employees with prior-day open check-in & no check-out
 *   4. lms.cert_expiry             — Alerts employees with CourseEnrollment certificates expiring in 30d/7d/expired
 *   5. helpdesk.sla_escalation     — Flags open HelpdeskTickets past their slaHours threshold
 *   6. reports.scheduled_dispatch  — Honest scheduler stub reporting when no ScheduledReport model exists yet
 */

import { rawPrisma } from "../prisma";
import { runWithTenantContext } from "../context/tenant-context";
import { LeaveService } from "../services/leave.service";
import { AuditService } from "../services/audit.service";
import { dispatchScheduledCustomReports } from "../services/reports/custom-report-builder.service";

const MS_PER_DAY = 86_400_000;

async function listActiveTenants(): Promise<Array<{ id: string }>> {
  return rawPrisma.tenant.findMany({
    where: { isOnboarded: true },
    select: { id: true },
  });
}

/** 1. Monthly / periodic leave accrual sync across active workspaces (idempotent) */
export async function runLeavePeriodicAccrualCron(opts?: { tenantId?: string }) {
  const now = new Date();
  const year = now.getUTCFullYear();
  const tenants = opts?.tenantId ? [{ id: opts.tenantId }] : await listActiveTenants();
  let syncedTenants = 0;
  let errors = 0;

  for (const t of tenants) {
    try {
      await runWithTenantContext(
        {
          tenantId: t.id,
          userId: "system-cron",
          roles: ["system"],
          status: "ACTIVE",
          tenancyStrategy: "SHARED_SCHEMA",
          db: rawPrisma,
        },
        async () => {
          await LeaveService.synchronizeEmployeeYearlyAccruals(t.id, year, "system-cron");
        }
      );
      syncedTenants++;
    } catch {
      errors++;
    }
  }
  return { job: "leave.periodic_accrual", year, tenantsChecked: tenants.length, syncedTenants, errors };
}

/** 2. Year-end leave carry-forward rollover guard (idempotent; only triggers Jan 1-3 UTC unless forced) */
export async function runLeaveYearEndRolloverCron(opts?: { tenantId?: string; force?: boolean }) {
  const now = new Date();
  const month = now.getUTCMonth(); // 0 = Jan
  const day = now.getUTCDate();
  if (!opts?.force && !(month === 0 && day <= 3)) {
    return { job: "leave.year_end_rollover", skipped: true, reason: "Outside Jan 1-3 UTC rollover window." };
  }
  const newYear = now.getUTCFullYear();
  const tenants = opts?.tenantId ? [{ id: opts.tenantId }] : await listActiveTenants();
  let rolledTenants = 0;
  let errors = 0;

  for (const t of tenants) {
    try {
      await runWithTenantContext(
        {
          tenantId: t.id,
          userId: "system-cron",
          roles: ["system"],
          status: "ACTIVE",
          tenancyStrategy: "SHARED_SCHEMA",
          db: rawPrisma,
        },
        async () => {
          await LeaveService.synchronizeEmployeeYearlyAccruals(t.id, newYear, "system-rollover-cron");
        }
      );
      rolledTenants++;
    } catch {
      errors++;
    }
  }
  return { job: "leave.year_end_rollover", skipped: false, newYear, tenantsChecked: tenants.length, rolledTenants, errors };
}

/** 3. Prior-day missing check-out punch alerts (deduplicated per attendance record per day) */
export async function runAttendanceMissingPunchAlertCron(opts?: { tenantId?: string }) {
  const now = new Date();
  const yStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1, 0, 0, 0));
  const yEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1, 23, 59, 59));

  const missing = await rawPrisma.attendance.findMany({
    where: {
      ...(opts?.tenantId ? { tenantId: opts.tenantId } : {}),
      date: { gte: yStart, lte: yEnd },
      checkIn: { not: null },
      checkOut: null,
    },
    select: {
      id: true,
      tenantId: true,
      date: true,
      employee: { select: { id: true, userId: true } },
    },
    take: 500,
  });

  let alertsSent = 0;
  for (const rec of missing) {
    const userId = rec.employee?.userId;
    if (!userId) continue;
    await runWithTenantContext(
      {
        tenantId: rec.tenantId,
        userId: "system-cron",
        roles: ["system"],
        status: "ACTIVE",
        tenancyStrategy: "SHARED_SCHEMA",
        db: rawPrisma,
      },
      async () => {
        const dateLabel = new Date(rec.date).toISOString().slice(0, 10);
        const exists = await rawPrisma.notification.findFirst({
          where: {
            tenantId: rec.tenantId,
            userId,
            module: "attendance",
            title: `Missing check-out punch (${dateLabel})`,
          },
          select: { id: true },
        });
        if (exists) return;
        await rawPrisma.notification.create({
          data: {
            tenantId: rec.tenantId,
            userId,
            module: "attendance",
            channel: "IN_APP",
            title: `Missing check-out punch (${dateLabel})`,
            body: `Your attendance record for ${dateLabel} has a check-in without a check-out punch. Please submit a regularization request if needed.`,
            linkTo: "/me/attendance",
            metadataJson: { attendanceId: rec.id, source: "attendance.missing_punch_alert" },
          },
        });
        alertsSent++;
      }
    );
  }

  return { job: "attendance.missing_punch_alert", scanned: missing.length, alertsSent };
}

/** 4. LMS certification expiry alerts (30d / 7d / expired windows, deduplicated) */
export async function runLmsCertExpiryCron(opts?: { tenantId?: string }) {
  const now = new Date();
  const in30Days = new Date(now.getTime() + 30 * MS_PER_DAY);

  const enrollments = await rawPrisma.courseEnrollment.findMany({
    where: {
      ...(opts?.tenantId ? { tenantId: opts.tenantId } : {}),
      expiryDate: { not: null, lte: in30Days },
    },
    select: {
      id: true,
      tenantId: true,
      expiryDate: true,
      course: { select: { title: true } },
      employee: { select: { userId: true } },
    },
    take: 500,
  });

  let alertsSent = 0;
  for (const en of enrollments) {
    const userId = en.employee?.userId;
    if (!userId || !en.expiryDate) continue;
    await runWithTenantContext(
      {
        tenantId: en.tenantId,
        userId: "system-cron",
        roles: ["system"],
        status: "ACTIVE",
        tenancyStrategy: "SHARED_SCHEMA",
        db: rawPrisma,
      },
      async () => {
        const daysLeft = Math.ceil((new Date(en.expiryDate!).getTime() - now.getTime()) / MS_PER_DAY);
        const bucket = daysLeft <= 0 ? "expired" : daysLeft <= 7 ? "7d" : "30d";
        const title = `Certificate ${bucket === "expired" ? "expired" : `expiring in ${bucket}`}: ${en.course?.title || "Training"}`;
        const exists = await rawPrisma.notification.findFirst({
          where: { tenantId: en.tenantId, userId, module: "learning", title },
          select: { id: true },
        });
        if (exists) return;
        await rawPrisma.notification.create({
          data: {
            tenantId: en.tenantId,
            userId,
            module: "learning",
            channel: "IN_APP",
            title,
            body: `Your training certification (${en.course?.title || "Course"}) ${bucket === "expired" ? "has expired" : `expires on ${new Date(en.expiryDate!).toISOString().slice(0, 10)}`}.`,
            linkTo: "/me/learning",
            metadataJson: { enrollmentId: en.id, bucket, source: "lms.cert_expiry" },
          },
        });
        alertsSent++;
      }
    );
  }

  return { job: "lms.cert_expiry", scanned: enrollments.length, alertsSent };
}

/** 5. Helpdesk SLA breach escalation monitor — executes tenant `helpdesk_escalation_rules` idempotently (FIX-061) */
export async function runHelpdeskSlaEscalationCron(opts?: { tenantId?: string; db?: any }) {
  const db = opts?.db || rawPrisma;
  const now = Date.now();
  const [openTickets, activeRules] = await Promise.all([
    db.helpdeskTicket.findMany({
      where: {
        ...(opts?.tenantId ? { tenantId: opts.tenantId } : {}),
        status: { in: ["open", "in_progress", "pending"] },
        resolvedAt: null,
      },
      select: {
        id: true,
        tenantId: true,
        ticketCode: true,
        subject: true,
        category: true,
        priority: true,
        slaHours: true,
        escalatedAt: true,
        createdAt: true,
        employee: { select: { userId: true } },
      },
      take: 500,
    }),
    db.helpdeskEscalationRule.findMany({
      where: {
        ...(opts?.tenantId ? { tenantId: opts.tenantId } : {}),
        isActive: true,
      },
      orderBy: { escalateAfterHours: "asc" },
    }),
  ]);

  const rulesByTenant = new Map<string, any[]>();
  for (const r of activeRules as any[]) {
    const arr = rulesByTenant.get(r.tenantId) || [];
    arr.push(r);
    rulesByTenant.set(r.tenantId, arr);
  }

  let breached = 0;
  let rulesTriggered = 0;
  let alertsSent = 0;
  let errors = 0;

  for (const ticket of openTickets as any[]) {
    await runWithTenantContext(
      {
        tenantId: ticket.tenantId,
        userId: "system-cron",
        roles: ["system"],
        status: "ACTIVE",
        tenancyStrategy: "SHARED_SCHEMA",
        db,
      },
      async () => {
        try {
          const elapsedHours = (now - new Date(ticket.createdAt).getTime()) / 3_600_000;
          const tenantRules = rulesByTenant.get(ticket.tenantId) || [];
          const matchingRule = tenantRules.find((r) => {
            const catOk = !r.category || r.category.toLowerCase() === String(ticket.category || "").toLowerCase();
            const priOk = !r.priority || r.priority.toLowerCase() === String(ticket.priority || "").toLowerCase();
            return catOk && priOk && elapsedHours >= Number(r.escalateAfterHours || 24);
          });

          const thresholdHours = matchingRule ? Number(matchingRule.escalateAfterHours) : Number(ticket.slaHours || 24);
          if (elapsedHours <= thresholdHours) return;
          breached++;

          // Idempotent duplicate-escalation guard: skip if ticket was already escalated
          if (ticket.escalatedAt) return;

          const targetRole = matchingRule?.escalateToRole || "hr_admin";
          const title = matchingRule
            ? `SLA escalated (${matchingRule.name}): ${ticket.ticketCode}`
            : `SLA breached: ${ticket.ticketCode}`;

          // Guard against duplicate notification even if escalatedAt wasn't persisted yet
          const existingNotif = await db.notification.findFirst({
            where: { tenantId: ticket.tenantId, module: "helpdesk", title },
            select: { id: true },
          });
          if (existingNotif) return;

          if (typeof db.helpdeskTicket.update === "function") {
            await db.helpdeskTicket.update({
              where: { id: ticket.id },
              data: {
                slaBreached: true,
                escalatedAt: new Date(now),
                escalatedTo: targetRole,
              },
            });
          }

          if (matchingRule) rulesTriggered++;

          // Notify ticket owner
          const recipientIds = new Set<string>();
          if (ticket.employee?.userId) recipientIds.add(ticket.employee.userId);

          // Notify tenant users matching escalation target role
          if (typeof db.user?.findMany === "function") {
            const targetUsers = await db.user.findMany({
              where: {
                tenantId: ticket.tenantId,
                isActive: true,
              },
              select: { id: true, role: true, roles: { include: { role: { select: { name: true } } } } },
              take: 50,
            });
            for (const u of targetUsers as any[]) {
              const roleNames = [
                String(u.role || "").toLowerCase(),
                ...((u.roles || []).map((ur: any) => String(ur.role?.name || "").toLowerCase())),
              ];
              if (roleNames.includes(targetRole.toLowerCase()) || roleNames.includes("hr_admin") || roleNames.includes("admin")) {
                recipientIds.add(u.id);
              }
            }
          }

          for (const userId of recipientIds) {
            await db.notification.create({
              data: {
                tenantId: ticket.tenantId,
                userId,
                module: "helpdesk",
                channel: "IN_APP",
                title,
                body: `Ticket "${ticket.subject}" exceeded ${thresholdHours}h SLA and has been escalated to ${targetRole}.`,
                linkTo: "/hr/helpdesk",
                metadataJson: {
                  ticketId: ticket.id,
                  ruleId: matchingRule?.id || null,
                  escalateToRole: targetRole,
                  slaHours: thresholdHours,
                  source: "helpdesk.sla_escalation",
                },
              },
            });
            alertsSent++;
          }

          await AuditService.logMutation(
            {
              tenantId: ticket.tenantId,
              actorId: "system-sla-cron",
              action: "HELPDESK_SLA_ESCALATED",
              entityType: "HelpdeskTicket",
              entityId: ticket.id,
              newState: {
                ticketCode: ticket.ticketCode,
                ruleId: matchingRule?.id || null,
                escalatedTo: targetRole,
                elapsedHours: Math.round(elapsedHours * 10) / 10,
              },
            },
            db
          );
        } catch (err: any) {
          errors++;
          console.warn(`[helpdesk.sla_escalation] Failed on ticket ${ticket?.id}:`, err?.message || err);
        }
      }
    );
  }

  return { job: "helpdesk.sla_escalation", scanned: openTickets.length, breached, rulesTriggered, alertsSent, errors };
}

/** 6. Scheduled reports dispatch backed by ReportDefinition & EmailOutboxService (FIX-063 / FIX-031) */
export async function runReportsScheduledDispatchCron(opts?: { tenantId?: string; db?: any }) {
  const db = opts?.db || rawPrisma;
  if (opts?.tenantId) {
    return runWithTenantContext(
      {
        tenantId: opts.tenantId,
        userId: "system-cron",
        roles: ["system"],
        status: "ACTIVE",
        tenancyStrategy: "SHARED_SCHEMA",
        db,
      },
      async () => dispatchScheduledCustomReports({ db, tenantId: opts.tenantId })
    );
  }
  return dispatchScheduledCustomReports({
    db,
    tenantId: opts?.tenantId,
  });
}
