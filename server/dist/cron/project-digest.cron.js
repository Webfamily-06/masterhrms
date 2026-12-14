"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runProjectOverdueAndDigestCron = runProjectOverdueAndDigestCron;
const prisma_1 = require("../prisma");
const ecosystem_dispatch_service_1 = require("../services/ecosystem/ecosystem-dispatch.service");
const project_automation_service_1 = require("../services/ecosystem/project-automation.service");
const db = (prisma_1.rawPrisma || prisma_1.prisma);
/**
 * Evaluates overdue project tasks (`task.overdue` automations + user reminders)
 * while respecting each user's `ProjectNotificationPreference` (`overdueMode`,
 * `dailySummaryMode`, `weeklySummaryMode`, `monthlySummaryMode`).
 */
async function runProjectOverdueAndDigestCron() {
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
            if (overdueTasks.length === 0)
                continue;
            const prefs = await db.projectNotificationPreference
                .findMany({
                where: { tenantId },
            })
                .catch(() => []);
            const prefByUser = new Map(prefs.map((p) => [String(p.userId), p]));
            const overdueCountByUser = new Map();
            for (const task of overdueTasks) {
                const activities = Array.isArray(task.activities) ? task.activities : [];
                const alreadyCheckedToday = activities.some((a) => a?.action === `overdue_checked_${todayKey}`);
                if (!alreadyCheckedToday) {
                    const fired = await project_automation_service_1.ProjectAutomationService.evaluateAndRun({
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
                        .catch(() => { });
                }
                const assignees = Array.isArray(task.assignees) ? task.assignees : [];
                const targetIds = Array.from(new Set(assignees.map((a) => String(a?.userId || "")).filter(Boolean)));
                for (const uid of targetIds) {
                    overdueCountByUser.set(uid, (overdueCountByUser.get(uid) || 0) + 1);
                    const pref = prefByUser.get(uid);
                    const mode = String(pref?.overdueMode || "in_app").toLowerCase();
                    if (alreadyCheckedToday || mode === "none" || mode === "mute")
                        continue;
                    await ecosystem_dispatch_service_1.EcosystemDispatchService.dispatch({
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
                    }).catch(() => { });
                    remindersSent += 1;
                }
            }
            // Daily / Weekly (Monday) / Monthly (1st) preference digest dispatch once per day
            const isMonday = now.getUTCDay() === 1;
            const isFirstOfMonth = now.getUTCDate() === 1;
            for (const [uid, pref] of prefByUser.entries()) {
                const count = overdueCountByUser.get(uid) || 0;
                if (count === 0)
                    continue;
                const wantDaily = pref.dailySummaryMode && pref.dailySummaryMode !== "none";
                const wantWeekly = isMonday && pref.weeklySummaryMode && pref.weeklySummaryMode !== "none";
                const wantMonthly = isFirstOfMonth && pref.monthlySummaryMode && pref.monthlySummaryMode !== "none";
                if (!wantDaily && !wantWeekly && !wantMonthly)
                    continue;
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
                if (recentNotif)
                    continue;
                const activeMode = String(wantDaily ? pref.dailySummaryMode : wantWeekly ? pref.weeklySummaryMode : pref.monthlySummaryMode).toLowerCase();
                await ecosystem_dispatch_service_1.EcosystemDispatchService.dispatch({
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
                }).catch(() => { });
                summariesSent += 1;
            }
        }
        catch {
            // Isolate per tenant
        }
    }
    return {
        tenantsScanned: tenants.length,
        overdueAutomationsFired,
        remindersSent,
        summariesSent,
    };
}
