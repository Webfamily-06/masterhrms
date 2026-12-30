import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  buildDailyDigestPayload,
  draftAiProjectPlan,
  parseVoiceCaptureToDiffs,
} from "../lib/ai-teammate-helpers";

describe("Wave FS-6: Voice AI Teammate, Diff Review, Daily Digest, Risk Triage & 4-Week Planner", () => {
  const fixedNow = new Date("2026-04-12T10:00:00.000Z");

  it("extracts structured diffs and clarifications deterministically and rejects too-short captures", () => {
    const tooShort = parseVoiceCaptureToDiffs({ transcript: "hi", now: fixedNow });
    expect(tooShort.ok).toBe(false);
    expect(tooShort.providerMode).toBe("deterministic_parser");
    expect(tooShort.proposedDiffs).toHaveLength(0);

    const parsed = parseVoiceCaptureToDiffs({
      transcript:
        "Completed Form 24Q validation. Also blocked on branch geofence approval. Push payroll reconciliation deadline next week. Add task to audit EPF register tomorrow.",
      existingTasks: [
        { id: "t1", title: "Form 24Q validation", status: "in_progress" },
        { id: "t2", title: "Payroll reconciliation", status: "todo" },
      ],
      now: fixedNow,
    });

    expect(parsed.ok).toBe(true);
    expect(parsed.providerMode).toBe("deterministic_parser");
    expect(parsed.spans.length).toBeGreaterThanOrEqual(4);
    expect(parsed.proposedDiffs.some((d) => d.kind === "update_status" && d.targetTaskId === "t1" && d.proposedStatus === "done")).toBe(true);
    expect(parsed.proposedDiffs.some((d) => d.kind === "log_risk" && d.severity === "high")).toBe(true);
    expect(parsed.proposedDiffs.some((d) => d.kind === "move_deadline" && d.targetTaskId === "t2")).toBe(true);
    expect(parsed.proposedDiffs.some((d) => d.kind === "create_task" && /audit epf register/i.test(d.title))).toBe(true);

    const ambiguous = parseVoiceCaptureToDiffs({
      transcript: "Finished the pending review item",
      existingTasks: [{ id: "t9", title: "Salary structure setup", status: "todo" }],
      now: fixedNow,
    });
    expect(ambiguous.ok).toBe(true);
    expect(ambiguous.clarifications.length).toBeGreaterThan(0);
  });

  it("builds live Daily Digest counts, open risks & 48h updates excluding archived/closed rows", () => {
    const digest = buildDailyDigestPayload({
      projects: [
        { id: "p1", name: "FY27 Rollout", isArchived: false, isDeleted: false },
        { id: "p2", name: "Legacy Archive", isArchived: true, isDeleted: false },
      ],
      tasks: [
        { id: "tk1", projectId: "p1", title: "Overdue KYC", status: "todo", dueDate: "2026-04-10T00:00:00.000Z", updatedAt: "2026-04-12T08:00:00.000Z" },
        { id: "tk2", projectId: "p1", title: "Due Tomorrow", status: "in_progress", dueDate: "2026-04-13T00:00:00.000Z", updatedAt: "2026-04-11T12:00:00.000Z" },
        { id: "tk3", projectId: "p1", title: "Already Done", status: "done", dueDate: "2026-04-09T00:00:00.000Z", updatedAt: "2026-04-01T12:00:00.000Z" },
      ],
      risks: [
        { id: "r1", projectId: "p1", title: "Challan delay", severity: "high", status: "open", ownerName: "Priya" },
        { id: "r2", projectId: "p1", title: "Mitigated item", severity: "high", status: "mitigated", ownerName: "Arjun" },
      ],
      now: fixedNow,
    });

    expect(digest.counts.activeProjects).toBe(1);
    expect(digest.counts.overdueTasks).toBe(1);
    expect(digest.counts.dueSoonTasks).toBe(1);
    expect(digest.counts.highRisks).toBe(1);
    expect(digest.risks).toHaveLength(1);
    expect(digest.updates).toHaveLength(2);
  });

  it("drafts 4-week AI project plan with milestones & small-team workload conflict hints", () => {
    const invalid = draftAiProjectPlan({ goal: "ab" });
    expect(invalid.ok).toBe(false);

    const drafted = draftAiProjectPlan({
      goal: "Launch FY27 Payroll & Attendance Geofencing",
      template: "hrms_rollout",
      startDate: "2026-05-01",
      teamSize: 2,
    });
    expect(drafted.ok).toBe(true);
    expect(drafted.plan?.weeks).toHaveLength(4);
    expect(drafted.plan?.milestones).toHaveLength(4);
    expect(drafted.plan?.startDate).toBe("2026-05-01");
    const hasConflictHint = drafted.plan?.weeks.some((w) =>
      w.tasks.some((t) => Boolean(t.conflictWarning))
    );
    expect(hasConflictHint).toBe(true);
  });

  it("registers all 5 Wave FS-6 routes cleanly with /ai/* static routes before /:id parameterized routes", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../routes/projects-workspace.routes.ts"),
      "utf8"
    );
    const idxCapture = src.indexOf('"/ai/capture-diff"');
    const idxApply = src.indexOf('"/ai/apply-diffs"');
    const idxDigest = src.indexOf('"/ai/daily-digest"');
    const idxDraft = src.indexOf('"/ai/draft-plan"');
    const idxWorkspaceDetail = src.indexOf('"/:id/workspace-detail"');
    const idxTriage = src.indexOf('"/:id/risks/:riskId/triage"');

    expect(idxCapture).toBeGreaterThan(-1);
    expect(idxApply).toBeGreaterThan(-1);
    expect(idxDigest).toBeGreaterThan(-1);
    expect(idxDraft).toBeGreaterThan(-1);
    expect(idxTriage).toBeGreaterThan(-1);
    expect(idxCapture).toBeLessThan(idxWorkspaceDetail);
    expect(idxApply).toBeLessThan(idxWorkspaceDetail);
    expect(idxDigest).toBeLessThan(idxWorkspaceDetail);
    expect(idxDraft).toBeLessThan(idxWorkspaceDetail);
  });
});
