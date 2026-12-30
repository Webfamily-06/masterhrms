"use strict";
/**
 * Pure Task & Search workflow helpers shared across /api/todos and Global Search (Wave FS-4).
 * Zero database mutations or schema changes.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeDaysUntilDue = computeDaysUntilDue;
exports.classifyTaskDueBucket = classifyTaskDueBucket;
exports.computeTaskBucketCounts = computeTaskBucketCounts;
exports.computeTaskFolderCounts = computeTaskFolderCounts;
exports.validateTaskCommentInput = validateTaskCommentInput;
function startOfDayUtcMs(d) {
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}
function computeDaysUntilDue(dueDate, now = new Date()) {
    if (!dueDate)
        return null;
    const parsed = dueDate instanceof Date ? dueDate : new Date(dueDate);
    if (Number.isNaN(parsed.getTime()))
        return null;
    const diffMs = startOfDayUtcMs(parsed) - startOfDayUtcMs(now);
    return Math.round(diffMs / 86_400_000);
}
function classifyTaskDueBucket(dueDate, completed, now = new Date()) {
    if (completed)
        return "completed";
    const delta = computeDaysUntilDue(dueDate, now);
    if (delta === null)
        return "upcoming";
    if (delta < 0)
        return "overdue";
    if (delta <= 3)
        return "due_soon";
    return "upcoming";
}
function computeTaskBucketCounts(tasks, now = new Date()) {
    const counts = {
        all: tasks.length,
        dueSoon: 0,
        upcoming: 0,
        overdue: 0,
        completed: 0,
    };
    for (const t of tasks) {
        const b = classifyTaskDueBucket(t.dueDate, Boolean(t.completed), now);
        if (b === "completed")
            counts.completed += 1;
        else if (b === "overdue")
            counts.overdue += 1;
        else if (b === "due_soon")
            counts.dueSoon += 1;
        else
            counts.upcoming += 1;
    }
    return counts;
}
function computeTaskFolderCounts(tasks, now = new Date()) {
    const map = {};
    for (const t of tasks) {
        const key = String(t.tag || "internal").trim().toLowerCase() || "internal";
        if (!map[key]) {
            map[key] = { total: 0, open: 0, overdue: 0, completed: 0 };
        }
        const b = classifyTaskDueBucket(t.dueDate, Boolean(t.completed), now);
        map[key].total += 1;
        if (b === "completed") {
            map[key].completed += 1;
        }
        else {
            map[key].open += 1;
            if (b === "overdue")
                map[key].overdue += 1;
        }
    }
    return map;
}
function validateTaskCommentInput(raw) {
    const text = String(raw ?? "").trim();
    if (!text) {
        return { ok: false, error: "Comment text is required." };
    }
    if (text.length > 1000) {
        return { ok: false, error: "Comment cannot exceed 1000 characters." };
    }
    return { ok: true, text };
}
