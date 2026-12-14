"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProjectAutomationService = void 0;
const prisma_1 = require("../../prisma");
const ecosystem_dispatch_service_1 = require("./ecosystem-dispatch.service");
const calendar_sync_service_1 = require("./calendar-sync.service");
const db = (prisma_1.rawPrisma || prisma_1.prisma);
class ProjectAutomationService {
    /**
     * Detects circular dependencies (`A -> B -> A`) before saving `blockedByTaskIds`.
     */
    static async hasDependencyCycle(tenantId, projectId, taskId, proposedBlockers) {
        if (!taskId || !Array.isArray(proposedBlockers) || proposedBlockers.length === 0)
            return false;
        if (proposedBlockers.includes(taskId))
            return true;
        const allTasks = await db.projectTask.findMany({
            where: { tenantId, projectId },
            select: { id: true, blockedByTaskIds: true },
        });
        const depsMap = new Map();
        for (const t of allTasks) {
            depsMap.set(t.id, t.id === taskId
                ? proposedBlockers.map(String)
                : Array.isArray(t.blockedByTaskIds)
                    ? t.blockedByTaskIds.map(String)
                    : []);
        }
        const visited = new Set();
        const queue = [...proposedBlockers.map(String)];
        while (queue.length > 0) {
            const curr = queue.shift();
            if (curr === taskId)
                return true;
            if (visited.has(curr))
                continue;
            visited.add(curr);
            for (const nextDep of depsMap.get(curr) || []) {
                if (!visited.has(nextDep))
                    queue.push(nextDep);
            }
        }
        return false;
    }
    /**
     * Returns any blocker tasks that are not yet marked `"done"` when attempting to close a task.
     */
    static async getUnfinishedBlockers(tenantId, projectId, blockedByTaskIds) {
        const ids = Array.isArray(blockedByTaskIds) ? blockedByTaskIds.map(String).filter(Boolean) : [];
        if (ids.length === 0)
            return [];
        const blockers = await db.projectTask.findMany({
            where: { tenantId, projectId, id: { in: ids }, status: { notIn: ["done", "completed"] } },
            select: { id: true, taskKey: true, title: true, status: true },
        });
        return blockers.map((b) => ({
            id: b.id,
            taskKey: b.taskKey || "TASK",
            title: b.title,
            status: b.status,
        }));
    }
    /**
     * Generates the next occurrence when a recurring task is completed.
     */
    static async generateNextRecurringTask(tenantId, task) {
        const rule = task?.recurrenceRule;
        if (!rule || !rule.frequency || rule.enabled === false)
            return null;
        const baseDate = task.dueDate ? new Date(task.dueDate) : new Date();
        const nextDate = new Date(baseDate);
        const freq = String(rule.frequency).toLowerCase();
        const interval = Math.max(1, Number(rule.interval || 1));
        if (freq === "daily")
            nextDate.setDate(nextDate.getDate() + interval);
        else if (freq === "weekly")
            nextDate.setDate(nextDate.getDate() + 7 * interval);
        else if (freq === "monthly")
            nextDate.setMonth(nextDate.getMonth() + interval);
        else
            return null;
        const count = await db.projectTask.count({ where: { tenantId, projectId: task.projectId } });
        const resetSubtasks = Array.isArray(task.subtasks)
            ? task.subtasks.map((s) => ({ ...s, done: false }))
            : [];
        const created = await db.projectTask.create({
            data: {
                tenantId,
                projectId: task.projectId,
                sprintId: task.sprintId || null,
                parentTaskId: task.parentTaskId || null,
                taskKey: `A-${198 + count}`,
                title: task.title,
                description: task.description || null,
                status: "todo",
                priority: task.priority || "medium",
                assignedTo: task.assignedTo || null,
                assignees: task.assignees || [],
                viewers: task.viewers || [],
                tags: task.tags || [],
                subtasks: resetSubtasks,
                storyPoints: task.storyPoints || 0,
                estimatedHours: task.estimatedHours || 0,
                billable: task.billable !== false,
                recurrenceRule: task.recurrenceRule,
                progress: 0,
                dueDate: nextDate,
                createdBy: "Recurring Automation",
                activities: [
                    {
                        id: `act-${Date.now()}-rec`,
                        actor: "Workflow Engine",
                        action: `auto-scheduled next ${freq} occurrence`,
                        createdAt: new Date().toISOString(),
                    },
                ],
            },
        });
        await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
            tenantId,
            sourceModule: "project_task",
            sourceId: created.id,
            sourceUrl: `/projects?project=${task.projectId}&tab=tasks`,
            title: `Task Due: ${created.title}`,
            description: created.description || `Recurring ${freq} task`,
            startDate: nextDate,
            dueDate: nextDate,
            category: "projects",
        }).catch(() => { });
        return created;
    }
    /**
     * Evaluates & executes active ProjectAutomationRule definitions matching a trigger event.
     */
    static async evaluateAndRun(ctx) {
        const { tenantId, projectId, triggerEvent, task, previousStatus, actorName } = ctx;
        if (!tenantId || !projectId)
            return 0;
        const rules = await db.projectAutomationRule.findMany({
            where: {
                tenantId,
                isActive: true,
                triggerEvent,
                OR: [{ projectId }, { projectId: null }],
            },
            orderBy: { createdAt: "asc" },
        });
        let executed = 0;
        for (const rule of rules) {
            try {
                const cond = (rule.conditionJson || {});
                if (cond.toStatus && task && String(task.status) !== String(cond.toStatus))
                    continue;
                if (cond.fromStatus && previousStatus && String(previousStatus) !== String(cond.fromStatus))
                    continue;
                if (cond.priority && task && String(task.priority) !== String(cond.priority))
                    continue;
                const cfg = (rule.actionConfig || {});
                if (rule.actionType === "change_status" && task?.id && cfg.targetStatus) {
                    const nextStatus = String(cfg.targetStatus);
                    if (nextStatus === "done" || nextStatus === "completed") {
                        const blockers = await this.getUnfinishedBlockers(tenantId, projectId, task.blockedByTaskIds);
                        if (blockers.length > 0)
                            continue;
                    }
                    await db.projectTask.update({
                        where: { id: task.id },
                        data: { status: nextStatus },
                    });
                }
                else if (rule.actionType === "create_todo" && cfg.userId) {
                    await db.workspaceTodo.create({
                        data: {
                            tenantId,
                            userId: String(cfg.userId),
                            title: `[Auto] ${task?.title || rule.name}`,
                            description: cfg.message || `Triggered by rule: ${rule.name}`,
                            priority: task?.priority || "medium",
                            tag: "project",
                            dueDate: task?.dueDate || new Date(),
                        },
                    });
                }
                else if (rule.actionType === "dispatch_notification") {
                    const assigneeIds = Array.isArray(task?.assignees)
                        ? task.assignees.map((a) => String(a?.userId || "")).filter(Boolean)
                        : [];
                    const explicitIds = Array.isArray(cfg.userIds) ? cfg.userIds.map(String).filter(Boolean) : [];
                    const recipients = Array.from(new Set([...explicitIds, ...assigneeIds]));
                    if (recipients.length > 0) {
                        await ecosystem_dispatch_service_1.EcosystemDispatchService.dispatch({
                            tenantId,
                            userIds: recipients,
                            eventKey: `project.automation.${triggerEvent}`,
                            title: cfg.title || `Automation: ${rule.name}`,
                            message: cfg.message || `Rule "${rule.name}" fired on "${task?.title || "Project"}".`,
                            module: "PROJECTS",
                            actionUrl: `/projects?project=${projectId}&tab=tasks`,
                            actorName: actorName || "Workflow Automation",
                            entityTitle: task?.title || rule.name,
                            emailTemplateId: "project-task-assigned",
                            enableEmail: Boolean(cfg.sendEmail),
                            enableWhatsApp: Boolean(cfg.sendWhatsApp),
                        }).catch(() => { });
                    }
                }
                await db.projectAutomationRule.update({
                    where: { id: rule.id },
                    data: {
                        triggerCount: { increment: 1 },
                        lastTriggeredAt: new Date(),
                    },
                });
                executed++;
            }
            catch {
                // Isolate per-rule failures
            }
        }
        return executed;
    }
}
exports.ProjectAutomationService = ProjectAutomationService;
