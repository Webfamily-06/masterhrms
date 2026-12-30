import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  buildProjectActivityFeed,
  computeProjectHealthMetrics,
} from "../lib/project-health-helpers";

describe("Wave FS-5: Deterministic Project Health, 7-Bar Velocity Sparkline & Activity Feed", () => {
  const fixedNow = new Date("2026-04-10T12:00:00.000Z");

  it("computes deterministic health score, 7-day sparkline & overloaded workload from real rows", () => {
    const tasks = [
      // 6 open tasks assigned to Priya (triggers overloaded > 5) + 2 overdue + 1 blocked
      { id: "t1", title: "A", status: "in_progress", dueDate: "2026-04-08T00:00:00.000Z", updatedAt: "2026-04-10T09:00:00.000Z", assignees: [{ name: "Priya", email: "priya@co.in" }], blockedByTaskIds: ["t0"] },
      { id: "t2", title: "B", status: "todo", dueDate: "2026-04-09T00:00:00.000Z", updatedAt: "2026-04-09T09:00:00.000Z", assignees: [{ name: "Priya", email: "priya@co.in" }] },
      { id: "t3", title: "C", status: "todo", dueDate: "2026-04-15T00:00:00.000Z", updatedAt: "2026-04-10T08:00:00.000Z", assignees: [{ name: "Priya", email: "priya@co.in" }] },
      { id: "t4", title: "D", status: "todo", dueDate: "2026-04-16T00:00:00.000Z", updatedAt: "2026-04-10T08:00:00.000Z", assignees: [{ name: "Priya", email: "priya@co.in" }] },
      { id: "t5", title: "E", status: "todo", dueDate: "2026-04-17T00:00:00.000Z", updatedAt: "2026-04-10T08:00:00.000Z", assignees: [{ name: "Priya", email: "priya@co.in" }] },
      { id: "t6", title: "F", status: "todo", dueDate: "2026-04-18T00:00:00.000Z", updatedAt: "2026-04-10T08:00:00.000Z", assignees: [{ name: "Priya", email: "priya@co.in" }] },
      { id: "t7", title: "Done task", status: "done", closedAt: "2026-04-10T07:00:00.000Z", updatedAt: "2026-04-10T07:00:00.000Z", assignees: [{ name: "Arjun", email: "arjun@co.in" }] },
    ];
    const risks = [
      { id: "r1", title: "API approval", severity: "high", status: "open" },
      { id: "r2", title: "Resolved risk", severity: "high", status: "closed" },
    ];

    const health = computeProjectHealthMetrics({ tasks, risks, now: fixedNow });

    // Penalties: 2 overdue (-12), 1 blocked (-8), 1 high open risk (-10), 1 overloaded (-5) => 65
    expect(health.score).toBe(65);
    expect(health.status).toBe("at_risk");
    expect(health.kpis.overdueTasks).toBe(2);
    expect(health.kpis.blockedTasks).toBe(1);
    expect(health.kpis.overloadedMembers).toBe(1);
    expect(health.kpis.openRisks).toBe(1);
    expect(health.dailyVelocity).toHaveLength(7);
    expect(health.dailyVelocity[6]?.completed).toBe(1);
    expect(health.workloadByPerson[0]?.name).toBe("Priya");
    expect(health.workloadByPerson[0]?.overloaded).toBe(true);
  });

  it("merges tasks, comments, discussions, milestones & risks with person filtering", () => {
    const feed = buildProjectActivityFeed({
      tasks: [
        {
          id: "t1",
          title: "GST Filing",
          status: "in_progress",
          createdBy: "Priya",
          updatedAt: "2026-04-10T10:00:00.000Z",
          comments: [{ id: "c1", author: "Arjun", content: "Uploaded challan", createdAt: "2026-04-10T11:00:00.000Z" }],
        },
      ],
      discussions: [{ id: "d1", authorName: "Meera", content: "Sync at 4 PM", createdAt: "2026-04-09T12:00:00.000Z" }],
      risks: [{ id: "r1", title: "Bank delay", ownerName: "Priya", severity: "high", type: "risk", updatedAt: "2026-04-10T09:00:00.000Z" }],
    });

    expect(feed.items.length).toBe(4);
    expect(feed.actors).toContain("Priya");
    expect(feed.actors).toContain("Arjun");
    expect(feed.actors).toContain("Meera");

    const priyaOnly = buildProjectActivityFeed({
      tasks: [
        { id: "t1", title: "GST Filing", status: "in_progress", createdBy: "Priya", updatedAt: "2026-04-10T10:00:00.000Z" },
      ],
      discussions: [{ id: "d1", authorName: "Meera", content: "Sync at 4 PM", createdAt: "2026-04-09T12:00:00.000Z" }],
      personFilter: "Priya",
    });
    expect(priyaOnly.items.length).toBe(1);
    expect(priyaOnly.items[0]?.actor).toBe("Priya");
  });

  it("wires GET /:id/health and GET /:id/activity on projects-workspace.routes.ts", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../routes/projects-workspace.routes.ts"),
      "utf8"
    );
    expect(src).toContain('"/:id/health"');
    expect(src).toContain('"/:id/activity"');
    expect(src).toContain("computeProjectHealthMetrics");
    expect(src).toContain("buildProjectActivityFeed");
  });
});
