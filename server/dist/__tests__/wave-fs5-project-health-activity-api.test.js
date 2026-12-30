"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const vitest_1 = require("vitest");
const project_health_helpers_1 = require("../lib/project-health-helpers");
(0, vitest_1.describe)("Wave FS-5: Deterministic Project Health, 7-Bar Velocity Sparkline & Activity Feed", () => {
    const fixedNow = new Date("2026-04-10T12:00:00.000Z");
    (0, vitest_1.it)("computes deterministic health score, 7-day sparkline & overloaded workload from real rows", () => {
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
        const health = (0, project_health_helpers_1.computeProjectHealthMetrics)({ tasks, risks, now: fixedNow });
        // Penalties: 2 overdue (-12), 1 blocked (-8), 1 high open risk (-10), 1 overloaded (-5) => 65
        (0, vitest_1.expect)(health.score).toBe(65);
        (0, vitest_1.expect)(health.status).toBe("at_risk");
        (0, vitest_1.expect)(health.kpis.overdueTasks).toBe(2);
        (0, vitest_1.expect)(health.kpis.blockedTasks).toBe(1);
        (0, vitest_1.expect)(health.kpis.overloadedMembers).toBe(1);
        (0, vitest_1.expect)(health.kpis.openRisks).toBe(1);
        (0, vitest_1.expect)(health.dailyVelocity).toHaveLength(7);
        (0, vitest_1.expect)(health.dailyVelocity[6]?.completed).toBe(1);
        (0, vitest_1.expect)(health.workloadByPerson[0]?.name).toBe("Priya");
        (0, vitest_1.expect)(health.workloadByPerson[0]?.overloaded).toBe(true);
    });
    (0, vitest_1.it)("merges tasks, comments, discussions, milestones & risks with person filtering", () => {
        const feed = (0, project_health_helpers_1.buildProjectActivityFeed)({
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
        (0, vitest_1.expect)(feed.items.length).toBe(4);
        (0, vitest_1.expect)(feed.actors).toContain("Priya");
        (0, vitest_1.expect)(feed.actors).toContain("Arjun");
        (0, vitest_1.expect)(feed.actors).toContain("Meera");
        const priyaOnly = (0, project_health_helpers_1.buildProjectActivityFeed)({
            tasks: [
                { id: "t1", title: "GST Filing", status: "in_progress", createdBy: "Priya", updatedAt: "2026-04-10T10:00:00.000Z" },
            ],
            discussions: [{ id: "d1", authorName: "Meera", content: "Sync at 4 PM", createdAt: "2026-04-09T12:00:00.000Z" }],
            personFilter: "Priya",
        });
        (0, vitest_1.expect)(priyaOnly.items.length).toBe(1);
        (0, vitest_1.expect)(priyaOnly.items[0]?.actor).toBe("Priya");
    });
    (0, vitest_1.it)("wires GET /:id/health and GET /:id/activity on projects-workspace.routes.ts", () => {
        const src = fs_1.default.readFileSync(path_1.default.resolve(__dirname, "../routes/projects-workspace.routes.ts"), "utf8");
        (0, vitest_1.expect)(src).toContain('"/:id/health"');
        (0, vitest_1.expect)(src).toContain('"/:id/activity"');
        (0, vitest_1.expect)(src).toContain("computeProjectHealthMetrics");
        (0, vitest_1.expect)(src).toContain("buildProjectActivityFeed");
    });
});
