"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const vitest_1 = require("vitest");
const task_workflow_helpers_1 = require("../lib/task-workflow-helpers");
(0, vitest_1.describe)("Wave FS-4: Task Due Buckets, Folder Counts, Comment Validation & Global Task Search", () => {
    const fixedNow = new Date("2026-04-10T10:00:00.000Z");
    (0, vitest_1.it)("classifies overdue, due_soon (0..3d), upcoming (>3d or unset), and completed buckets accurately", () => {
        (0, vitest_1.expect)((0, task_workflow_helpers_1.classifyTaskDueBucket)("2026-04-08T00:00:00.000Z", false, fixedNow)).toBe("overdue");
        (0, vitest_1.expect)((0, task_workflow_helpers_1.computeDaysUntilDue)("2026-04-08T00:00:00.000Z", fixedNow)).toBe(-2);
        (0, vitest_1.expect)((0, task_workflow_helpers_1.classifyTaskDueBucket)("2026-04-10T18:00:00.000Z", false, fixedNow)).toBe("due_soon");
        (0, vitest_1.expect)((0, task_workflow_helpers_1.classifyTaskDueBucket)("2026-04-13T00:00:00.000Z", false, fixedNow)).toBe("due_soon");
        (0, vitest_1.expect)((0, task_workflow_helpers_1.classifyTaskDueBucket)("2026-04-18T00:00:00.000Z", false, fixedNow)).toBe("upcoming");
        (0, vitest_1.expect)((0, task_workflow_helpers_1.classifyTaskDueBucket)(null, false, fixedNow)).toBe("upcoming");
        (0, vitest_1.expect)((0, task_workflow_helpers_1.classifyTaskDueBucket)("2026-04-01T00:00:00.000Z", true, fixedNow)).toBe("completed");
    });
    (0, vitest_1.it)("aggregates live bucketCounts and folderCounts cleanly", () => {
        const sample = [
            { tag: "projects", dueDate: "2026-04-08T00:00:00.000Z", completed: false },
            { tag: "projects", dueDate: "2026-04-11T00:00:00.000Z", completed: false },
            { tag: "internal", dueDate: "2026-04-20T00:00:00.000Z", completed: false },
            { tag: "internal", dueDate: "2026-04-05T00:00:00.000Z", completed: true },
        ];
        const buckets = (0, task_workflow_helpers_1.computeTaskBucketCounts)(sample, fixedNow);
        (0, vitest_1.expect)(buckets).toEqual({
            all: 4,
            dueSoon: 1,
            upcoming: 1,
            overdue: 1,
            completed: 1,
        });
        const folders = (0, task_workflow_helpers_1.computeTaskFolderCounts)(sample, fixedNow);
        (0, vitest_1.expect)(folders.projects).toEqual({ total: 2, open: 2, overdue: 1, completed: 0 });
        (0, vitest_1.expect)(folders.internal).toEqual({ total: 2, open: 1, overdue: 0, completed: 1 });
    });
    (0, vitest_1.it)("validates task comment length bounds", () => {
        (0, vitest_1.expect)((0, task_workflow_helpers_1.validateTaskCommentInput)("   ").ok).toBe(false);
        (0, vitest_1.expect)((0, task_workflow_helpers_1.validateTaskCommentInput)("x".repeat(1001)).ok).toBe(false);
        const valid = (0, task_workflow_helpers_1.validateTaskCommentInput)("  Checked payroll reconciliation  ");
        (0, vitest_1.expect)(valid.ok).toBe(true);
        (0, vitest_1.expect)(valid.text).toBe("Checked payroll reconciliation");
    });
    (0, vitest_1.it)("wires GET /api/todos/:id, bucketCounts/folderCounts meta, and tasks in globalSearch", () => {
        const todosSrc = fs_1.default.readFileSync(path_1.default.resolve(__dirname, "../routes/todos.routes.ts"), "utf8");
        const searchSrc = fs_1.default.readFileSync(path_1.default.resolve(__dirname, "../services/paydesk-payroll.service.ts"), "utf8");
        (0, vitest_1.expect)(todosSrc).toContain('todosRouter.get("/:id"');
        (0, vitest_1.expect)(todosSrc).toContain("bucketCounts");
        (0, vitest_1.expect)(todosSrc).toContain("folderCounts");
        (0, vitest_1.expect)(todosSrc).toContain("validateTaskCommentInput");
        (0, vitest_1.expect)(searchSrc).toContain('wants("tasks")');
        (0, vitest_1.expect)(searchSrc).toContain('category === "people"');
    });
});
