import { prisma, rawPrisma } from "../prisma";
import { runWithTenantContext } from "../context/tenant-context";
import { EcosystemDispatchService } from "../services/ecosystem/ecosystem-dispatch.service";
import { ProjectAutomationService } from "../services/ecosystem/project-automation.service";

const db = (rawPrisma || prisma) as any;

/**
 * Evaluates overdue project tasks (`task.overdue` automations + user reminders)
 * while respecting each user's `ProjectNotificationPreference` (`overdueMode`,
 * `dailySummaryMode`, `weeklySummaryMode`, `monthlySummaryMode`).
 */
export async function runProjectOverdueAndDigestCron(): Promise<{
  tenantsScanned: number;
  overdueAutomationsFired: number;
  remindersSent: number;
  summariesSent: number;
}> {
  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));

  let overdueAutomationsFired = 0;
  let remindersSent = 0;
  let summariesSent = 0;

  const tenants = await db.tenant
    .findMany({
      where: { status: "active" },
      select: { id: true },
    })
    .catch(() => []);

  for (const t of tenants) {
    const tenantId = String(t.id);
    await runWithTenantContext(
      {
        tenantId,
        userId: "system-cron",
        roles: ["system"],
        status: "ACTIVE",
        tenancyStrategy: "SHARED_SCHEMA",
        db,
      },
      async () => {
        try {
          const overdueTasks = await db.projectTask.findMany({
            where: {
              tenantId,
              dueDate: { lt: startOfDay },
              status: { notIn: ["done", "completed", "cancelled"] },
              project: { isDeleted: false, isArchived: false, isTemplate: false },
            },
            include: {
              project: { select: { id: true, name: true } },
            },
            take: 150,
          });

          if (overdueTasks.length === 0) return;

          const prefs = await db.projectNotificationPreference
            .findMany({
              where: { tenantId },
            })
            .catch(() => []);
          const prefByUser = new Map<string, any>(prefs.map((p: any) => [String(p.userId), p]));

          const overdueCountByUser = new Map<string, number>();

          for (const task of overdueTasks) {
            const activities = Array.isArray(task.activities) ? task.activities : [];
            const alreadyCheckedToday = activities.some(
              (a: any) => a?.action === `overdue_checked_${todayKey}`
            );
            if (!alreadyCheckedToday) {
              const fired = await ProjectAutomationService.evaluateAndRun({
                tenantId,
                projectId: task.projectId,
                triggerEvent: "task.overdue",
                task,
                actorName: "Schedule Watchdog",
              }).catch(() => 0);
              overdueAutomationsFired += fired;

              await db.projectTask
                .update({
                  where: { id: task.id },
                  data: {
                    activities: [
                      {
                        id: `act-${Date.now()}-od`,
                        actor: "Schedule Watchdog",
                        action: `overdue_checked_${todayKey}`,
                        createdAt: now.toISOString(),
                      },
                      ...activities,
                    ].slice(0, 50),
                  },
                })
                .catch(() => {});
            }

            const assignees = Array.isArray(task.assignees) ? task.assignees : [];
            const targetIds = Array.from(
              new Set(assignees.map((a: any) => String(a?.userId || "")).filter(Boolean))
            ) as string[];

            for (const uid of targetIds) {
              overdueCountByUser.set(uid, (overdueCountByUser.get(uid) || 0) + 1);
              const pref = prefByUser.get(uid);
              const mode = String(pref?.overdueMode || "in_app").toLowerCase();
              if (alreadyCheckedToday || mode === "none" || mode === "mute") continue;

              await EcosystemDispatchService.dispatch({
                tenantId,
                userIds: [uid],
                eventKey: "project.task_overdue",
                title: `Overdue Task: ${task.title}`,
                message: `"${task.title}" in ${task.project?.name || "Project"} passed its due date.`,
                module: "PROJECTS",
                actionUrl: `/projects?project=${task.projectId}&tab=tasks`,
                entityTitle: task.title,
                emailTemplateId: "project-deadline-reminder",
                enableEmail: mode === "all" || mode === "email",
                enableWhatsApp: false,
              }).catch(() => {});
              remindersSent += 1;
            }
          }

          // Daily / Weekly (Monday) / Monthly (1st) preference digest dispatch once per day
          const isMonday = now.getUTCDay() === 1;
          const isFirstOfMonth = now.getUTCDate() === 1;
          for (const [uid, pref] of prefByUser.entries()) {
            const count = overdueCountByUser.get(uid) || 0;
            if (count === 0) continue;

            const wantDaily = pref.dailySummaryMode && pref.dailySummaryMode !== "none";
            const wantWeekly = isMonday && pref.weeklySummaryMode && pref.weeklySummaryMode !== "none";
            const wantMonthly = isFirstOfMonth && pref.monthlySummaryMode && pref.monthlySummaryMode !== "none";

            if (!wantDaily && !wantWeekly && !wantMonthly) continue;

            const recentNotif = await db.notification
              .findFirst({
                where: {
                  tenantId,
                  userId: uid,
                  type: "PROJECTS",
                  createdAt: { gte: startOfDay },
                  title: { contains: "Project Digest" },
                },
              })
              .catch(() => null);
            if (recentNotif) continue;

            const activeMode = String(
              wantDaily ? pref.dailySummaryMode : wantWeekly ? pref.weeklySummaryMode : pref.monthlySummaryMode
            ).toLowerCase();

            await EcosystemDispatchService.dispatch({
              tenantId,
              userIds: [uid],
              eventKey: "project.digest",
              title: `Project Digest: ${count} overdue task${count > 1 ? "s" : ""}`,
              message: `You have ${count} overdue project task${count > 1 ? "s" : ""} needing attention.`,
              module: "PROJECTS",
              actionUrl: `/me/projects?tab=tasks`,
              emailTemplateId: "project-deadline-reminder",
              enableEmail: activeMode === "all" || activeMode === "email",
              enableWhatsApp: false,
            }).catch(() => {});
            summariesSent += 1;
          }
        } catch {
          // Isolate per tenant
        }
      }
    );
  }

  return {
    tenantsScanned: tenants.length,
    overdueAutomationsFired,
    remindersSent,
    summariesSent,
  };
}
