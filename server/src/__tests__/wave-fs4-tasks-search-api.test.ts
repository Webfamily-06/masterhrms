import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  classifyTaskDueBucket,
  computeDaysUntilDue,
  computeTaskBucketCounts,
  computeTaskFolderCounts,
  validateTaskCommentInput,
} from "../lib/task-workflow-helpers";

describe("Wave FS-4: Task Due Buckets, Folder Counts, Comment Validation & Global Task Search", () => {
  const fixedNow = new Date("2026-04-10T10:00:00.000Z");

  it("classifies overdue, due_soon (0..3d), upcoming (>3d or unset), and completed buckets accurately", () => {
    expect(classifyTaskDueBucket("2026-04-08T00:00:00.000Z", false, fixedNow)).toBe("overdue");
    expect(computeDaysUntilDue("2026-04-08T00:00:00.000Z", fixedNow)).toBe(-2);

    expect(classifyTaskDueBucket("2026-04-10T18:00:00.000Z", false, fixedNow)).toBe("due_soon");
    expect(classifyTaskDueBucket("2026-04-13T00:00:00.000Z", false, fixedNow)).toBe("due_soon");

    expect(classifyTaskDueBucket("2026-04-18T00:00:00.000Z", false, fixedNow)).toBe("upcoming");
    expect(classifyTaskDueBucket(null, false, fixedNow)).toBe("upcoming");
    expect(classifyTaskDueBucket("2026-04-01T00:00:00.000Z", true, fixedNow)).toBe("completed");
  });

  it("aggregates live bucketCounts and folderCounts cleanly", () => {
    const sample = [
      { tag: "projects", dueDate: "2026-04-08T00:00:00.000Z", completed: false },
      { tag: "projects", dueDate: "2026-04-11T00:00:00.000Z", completed: false },
      { tag: "internal", dueDate: "2026-04-20T00:00:00.000Z", completed: false },
      { tag: "internal", dueDate: "2026-04-05T00:00:00.000Z", completed: true },
    ];

    const buckets = computeTaskBucketCounts(sample, fixedNow);
    expect(buckets).toEqual({
      all: 4,
      dueSoon: 1,
      upcoming: 1,
      overdue: 1,
      completed: 1,
    });

    const folders = computeTaskFolderCounts(sample, fixedNow);
    expect(folders.projects).toEqual({ total: 2, open: 2, overdue: 1, completed: 0 });
    expect(folders.internal).toEqual({ total: 2, open: 1, overdue: 0, completed: 1 });
  });

  it("validates task comment length bounds", () => {
    expect(validateTaskCommentInput("   ").ok).toBe(false);
    expect(validateTaskCommentInput("x".repeat(1001)).ok).toBe(false);
    const valid = validateTaskCommentInput("  Checked payroll reconciliation  ");
    expect(valid.ok).toBe(true);
    expect(valid.text).toBe("Checked payroll reconciliation");
  });

  it("wires GET /api/todos/:id, bucketCounts/folderCounts meta, and tasks in globalSearch", () => {
    const todosSrc = fs.readFileSync(
      path.resolve(__dirname, "../routes/todos.routes.ts"),
      "utf8"
    );
    const searchSrc = fs.readFileSync(
      path.resolve(__dirname, "../services/paydesk-payroll.service.ts"),
      "utf8"
    );

    expect(todosSrc).toContain('todosRouter.get("/:id"');
    expect(todosSrc).toContain("bucketCounts");
    expect(todosSrc).toContain("folderCounts");
    expect(todosSrc).toContain("validateTaskCommentInput");
    expect(searchSrc).toContain('wants("tasks")');
    expect(searchSrc).toContain('category === "people"');
  });
});
