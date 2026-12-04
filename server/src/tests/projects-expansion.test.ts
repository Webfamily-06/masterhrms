import { describe, it, expect, vi, beforeEach } from "vitest";

const mockTaskFindMany = vi.fn();
const mockTaskCount = vi.fn();
const mockTaskCreate = vi.fn();
const mockTaskUpdate = vi.fn();
const mockRuleFindMany = vi.fn();
const mockRuleUpdate = vi.fn();
const mockTodoCreate = vi.fn();

const mockDispatch = vi.fn();
const mockUpsertCalendar = vi.fn();

vi.mock("../prisma", () => {
  const db: any = {
    projectTask: {
      findMany: (...args: any[]) => mockTaskFindMany(...args),
      count: (...args: any[]) => mockTaskCount(...args),
      create: (...args: any[]) => mockTaskCreate(...args),
      update: (...args: any[]) => mockTaskUpdate(...args),
    },
    projectAutomationRule: {
      findMany: (...args: any[]) => mockRuleFindMany(...args),
      update: (...args: any[]) => mockRuleUpdate(...args),
    },
    workspaceTodo: {
      create: (...args: any[]) => mockTodoCreate(...args),
    },
  };
  return { prisma: db, rawPrisma: db };
});

vi.mock("../services/ecosystem/ecosystem-dispatch.service", () => ({
  EcosystemDispatchService: {
    dispatch: (...args: any[]) => mockDispatch(...args),
  },
}));

vi.mock("../services/ecosystem/calendar-sync.service", () => ({
  CalendarSyncService: {
    upsertLinkedCalendarEvent: (...args: any[]) => mockUpsertCalendar(...args),
  },
}));

import { ProjectAutomationService } from "../services/ecosystem/project-automation.service";

describe("Project Automation, Dependencies & Recurrence Engine", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDispatch.mockResolvedValue(undefined);
    mockUpsertCalendar.mockResolvedValue({ id: "cal-1" });
    mockRuleUpdate.mockResolvedValue({ id: "rule-1" });
  });

  it("detects circular dependencies across tasks cleanly", async () => {
    mockTaskFindMany.mockResolvedValue([
      { id: "t-1", blockedByTaskIds: ["t-2"] },
      { id: "t-2", blockedByTaskIds: ["t-3"] },
      { id: "t-3", blockedByTaskIds: [] },
    ]);

    // Proposing t-3 depends on t-1 forms t-1 -> t-2 -> t-3 -> t-1
    const hasCycle = await ProjectAutomationService.hasDependencyCycle("tenant-1", "proj-1", "t-3", ["t-1"]);
    expect(hasCycle).toBe(true);

    // Non-cyclic addition returns false
    const noCycle = await ProjectAutomationService.hasDependencyCycle("tenant-1", "proj-1", "t-1", ["t-3"]);
    expect(noCycle).toBe(false);
  });

  it("returns unfinished blocker tasks before marking a blocked task Done", async () => {
    mockTaskFindMany.mockResolvedValue([
      { id: "t-1", taskKey: "A-101", title: "Design API Schema", status: "in_progress" },
    ]);

    const blockers = await ProjectAutomationService.getUnfinishedBlockers("tenant-1", "proj-1", ["t-1"]);
    expect(blockers).toHaveLength(1);
    expect(blockers[0].taskKey).toBe("A-101");
  });

  it("auto-generates next weekly recurring task occurrence on completion", async () => {
    mockTaskCount.mockResolvedValue(5);
    mockTaskCreate.mockImplementation(async ({ data }: any) => ({ id: "t-next", ...data }));

    const nextTask = await ProjectAutomationService.generateNextRecurringTask("tenant-1", {
      id: "t-10",
      projectId: "proj-1",
      title: "Weekly Sprint Hygiene",
      priority: "medium",
      dueDate: "2026-12-04T10:00:00.000Z",
      subtasks: [{ id: "s1", title: "Verify overdue items", done: true }],
      recurrenceRule: { frequency: "weekly", interval: 1, enabled: true },
    });

    expect(nextTask?.taskKey).toBe("A-203");
    expect(nextTask?.status).toBe("todo");
    expect(nextTask?.subtasks[0].done).toBe(false);
    expect(mockUpsertCalendar).toHaveBeenCalledTimes(1);
  });

  it("evaluates matching automation rules and dispatches alerts", async () => {
    mockRuleFindMany.mockResolvedValue([
      {
        id: "rule-1",
        name: "Notify Assignees on QA Review",
        triggerEvent: "task.status_changed",
        conditionJson: { toStatus: "in_review" },
        actionType: "dispatch_notification",
        actionConfig: { title: "Ready for QA", sendEmail: true, sendWhatsApp: true },
      },
    ]);

    const executed = await ProjectAutomationService.evaluateAndRun({
      tenantId: "tenant-1",
      projectId: "proj-1",
      triggerEvent: "task.status_changed",
      previousStatus: "in_progress",
      task: {
        id: "t-1",
        title: "Build Payment Webhook",
        status: "in_review",
        assignees: [{ userId: "user-9", name: "QA Lead" }],
      },
      actorName: "Backend Engineer",
    });

    expect(executed).toBe(1);
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "tenant-1",
        userIds: ["user-9"],
        enableEmail: true,
        enableWhatsApp: true,
      })
    );
    expect(mockRuleUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "rule-1" }, data: expect.objectContaining({ triggerCount: { increment: 1 } }) })
    );
  });
});
