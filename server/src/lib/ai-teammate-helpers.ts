/**
 * Deterministic Voice-First AI Teammate, Diff Review, Daily Digest & 4-Week AI Project Planner
 * helpers backed strictly by live tenant database records (Wave FS-6).
 *
 * Honest providerMode: reports "deterministic_parser" when no external paid LLM gateway is configured,
 * while remaining 100% functional, safe, and fail-closed on invalid/too-short captures.
 */

export interface TranscriptSpan {
  id: string;
  text: string;
  startChar: number;
  endChar: number;
  intent: "create_task" | "update_status" | "log_risk" | "move_deadline" | "clarify_needed";
}

export interface ProposedAiDiff {
  id: string;
  kind: "create_task" | "update_status" | "log_risk" | "move_deadline";
  title: string;
  summary: string;
  sourceSpanId: string;
  targetTaskId?: string | null;
  proposedStatus?: string;
  proposedPriority?: "low" | "medium" | "high" | "critical";
  proposedDueDate?: string | null;
  severity?: "low" | "medium" | "high";
  confidence: number;
  conflictHint?: string | null;
}

export interface CaptureClarification {
  id: string;
  question: string;
  options: string[];
  sourceSpanId: string;
}

export interface ParsedVoiceCaptureResult {
  ok: boolean;
  error?: string;
  providerMode: "deterministic_parser";
  transcript: string;
  spans: TranscriptSpan[];
  proposedDiffs: ProposedAiDiff[];
  clarifications: CaptureClarification[];
}

function addDaysIso(base: Date, days: number): string {
  const d = new Date(base.getTime() + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function parseVoiceCaptureToDiffs(params: {
  transcript: string;
  existingTasks?: Array<{ id: string; title: string; status?: string; dueDate?: string | Date | null }>;
  now?: Date;
}): ParsedVoiceCaptureResult {
  const now = params.now || new Date();
  const transcript = String(params.transcript || "").trim();
  if (transcript.length < 4) {
    return {
      ok: false,
      error: "Recording or note is too short. Please share at least one task, update, or blocker.",
      providerMode: "deterministic_parser",
      transcript,
      spans: [],
      proposedDiffs: [],
      clarifications: [],
    };
  }

  const tasks = Array.isArray(params.existingTasks) ? params.existingTasks : [];
  const rawClauses = transcript
    .split(/(?:[.!?\n]+|;\s*|\band also\b|\balso\b)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);

  const clauses = rawClauses.length > 0 ? rawClauses : [transcript];
  const spans: TranscriptSpan[] = [];
  const proposedDiffs: ProposedAiDiff[] = [];
  const clarifications: CaptureClarification[] = [];

  let cursor = 0;
  clauses.forEach((clause, idx) => {
    const startChar = Math.max(0, transcript.indexOf(clause, cursor));
    const endChar = startChar + clause.length;
    cursor = endChar;
    const spanId = `span_${idx + 1}`;
    const lower = clause.toLowerCase();

    const isRisk = /\b(block|blocked|risk|delay|delayed|issue|waiting on|stuck|escalation)\b/i.test(lower);
    const isComplete = /\b(done|completed|finished|closed|shipped|resolved)\b/i.test(lower);
    const isProgress = /\b(working on|in progress|started|underway)\b/i.test(lower);
    const isDeadline = /\b(move deadline|push deadline|reschedule|extend due|due tomorrow|by friday|next week)\b/i.test(lower);

    const matchedTask = tasks.find((t) => {
      const words = String(t.title || "")
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 4);
      return words.some((w) => lower.includes(w));
    });

    if (isRisk) {
      spans.push({ id: spanId, text: clause, startChar, endChar, intent: "log_risk" });
      const severity: "low" | "medium" | "high" = /\b(critical|urgent|blocker|blocked|stuck|payroll)\b/i.test(lower)
        ? "high"
        : "medium";
      proposedDiffs.push({
        id: `diff_${idx + 1}`,
        kind: "log_risk",
        title: clause.slice(0, 110),
        summary: `Log ${severity.toUpperCase()} risk in project RAID register`,
        sourceSpanId: spanId,
        targetTaskId: matchedTask?.id || null,
        severity,
        confidence: 0.88,
        conflictHint: matchedTask ? `Impacts active task "${matchedTask.title}"` : null,
      });
      return;
    }

    if ((isComplete || isProgress) && matchedTask) {
      const nextStatus = isComplete ? "done" : "in_progress";
      spans.push({ id: spanId, text: clause, startChar, endChar, intent: "update_status" });
      proposedDiffs.push({
        id: `diff_${idx + 1}`,
        kind: "update_status",
        title: matchedTask.title,
        summary: `Update status to ${nextStatus === "done" ? "Done" : "In Progress"}`,
        sourceSpanId: spanId,
        targetTaskId: matchedTask.id,
        proposedStatus: nextStatus,
        confidence: 0.91,
      });
      return;
    }

    if (isDeadline && matchedTask) {
      const shiftDays = /next week/i.test(lower) ? 7 : /tomorrow/i.test(lower) ? 1 : 3;
      const newDue = addDaysIso(now, shiftDays);
      spans.push({ id: spanId, text: clause, startChar, endChar, intent: "move_deadline" });
      proposedDiffs.push({
        id: `diff_${idx + 1}`,
        kind: "move_deadline",
        title: matchedTask.title,
        summary: `Reschedule due date to ${newDue}`,
        sourceSpanId: spanId,
        targetTaskId: matchedTask.id,
        proposedDueDate: newDue,
        confidence: 0.84,
        conflictHint: shiftDays >= 5 ? "May cascade into downstream milestone schedule" : null,
      });
      return;
    }

    if ((isComplete || isDeadline) && !matchedTask && tasks.length > 0) {
      spans.push({ id: spanId, text: clause, startChar, endChar, intent: "clarify_needed" });
      clarifications.push({
        id: `clr_${idx + 1}`,
        question: `Which task does "${clause.slice(0, 65)}" refer to?`,
        options: tasks.slice(0, 3).map((t) => t.title),
        sourceSpanId: spanId,
      });
    } else {
      spans.push({ id: spanId, text: clause, startChar, endChar, intent: "create_task" });
    }

    const priority: "low" | "medium" | "high" | "critical" = /\b(urgent|asap|critical|immediately)\b/i.test(lower)
      ? "high"
      : /\b(later|whenever|low)\b/i.test(lower)
        ? "low"
        : "medium";
    const dueDays = /\btomorrow\b/i.test(lower)
      ? 1
      : /\bnext week\b/i.test(lower)
        ? 7
        : /\btoday\b/i.test(lower)
          ? 0
          : 3;

    proposedDiffs.push({
      id: `diff_${idx + 1}`,
      kind: "create_task",
      title: clause.replace(/^(add|create|remind me to|need to|please)\s+/i, "").slice(0, 120),
      summary: `Create ${priority.toUpperCase()} task · Due ${addDaysIso(now, dueDays)}`,
      sourceSpanId: spanId,
      proposedStatus: "todo",
      proposedPriority: priority,
      proposedDueDate: addDaysIso(now, dueDays),
      confidence: 0.82,
    });
  });

  return {
    ok: true,
    providerMode: "deterministic_parser",
    transcript,
    spans,
    proposedDiffs,
    clarifications,
  };
}

export interface DailyDigestPayload {
  generatedAt: string;
  summary: string;
  counts: {
    activeProjects: number;
    dueSoonTasks: number;
    overdueTasks: number;
    highRisks: number;
  };
  risks: Array<{
    id: string;
    projectId: string;
    projectName: string;
    title: string;
    severity: string;
    type: string;
    ownerName: string;
    status: string;
    dueDate: string | null;
  }>;
  updates: Array<{
    id: string;
    projectId: string;
    projectName: string;
    title: string;
    status: string;
    updatedAt: string;
  }>;
}

export function buildDailyDigestPayload(params: {
  projects: any[];
  tasks: any[];
  risks: any[];
  now?: Date;
}): DailyDigestPayload {
  const now = params.now || new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const projectMap = new Map<string, string>();
  const activeProjects = (params.projects || []).filter((p) => !p.isArchived && !p.isDeleted);
  for (const p of activeProjects) {
    projectMap.set(String(p.id), String(p.name || "Workspace Project"));
  }

  let dueSoonTasks = 0;
  let overdueTasks = 0;
  const recentUpdates: DailyDigestPayload["updates"] = [];
  const cutoff48h = now.getTime() - 48 * 3_600_000;

  for (const t of params.tasks || []) {
    const st = String(t.status || "todo").toLowerCase();
    const done = st === "done" || st === "completed";
    if (!done && t.dueDate) {
      const due = new Date(t.dueDate);
      if (!Number.isNaN(due.getTime())) {
        const diffDays = Math.round(
          (Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate()) - todayUtc) /
            86_400_000
        );
        if (diffDays < 0) overdueTasks += 1;
        else if (diffDays <= 3) dueSoonTasks += 1;
      }
    }
    const updMs = t.updatedAt ? new Date(t.updatedAt).getTime() : 0;
    if (updMs >= cutoff48h) {
      recentUpdates.push({
        id: String(t.id),
        projectId: String(t.projectId || ""),
        projectName: projectMap.get(String(t.projectId || "")) || "Project",
        title: String(t.title || "Task"),
        status: st,
        updatedAt: new Date(updMs).toISOString(),
      });
    }
  }

  const openRisks = (params.risks || [])
    .filter((r) => !["closed", "resolved", "mitigated"].includes(String(r.status || "open").toLowerCase()))
    .map((r) => ({
      id: String(r.id),
      projectId: String(r.projectId || ""),
      projectName: projectMap.get(String(r.projectId || "")) || "Project",
      title: String(r.title || "Risk"),
      severity: String(r.severity || "medium").toLowerCase(),
      type: String(r.type || "risk").toLowerCase(),
      ownerName: String(r.ownerName || "Unassigned"),
      status: String(r.status || "open").toLowerCase(),
      dueDate: r.dueDate ? new Date(r.dueDate).toISOString().slice(0, 10) : null,
    }));

  const highRisks = openRisks.filter((r) => r.severity === "high" || r.severity === "critical").length;

  const summary =
    activeProjects.length === 0
      ? "No active projects yet. Use AI Project Planner to draft a 4-week rollout plan."
      : `${activeProjects.length} active project(s): ${overdueTasks} overdue, ${dueSoonTasks} due within 3 days, and ${highRisks} high-severity risk(s) requiring attention.`;

  return {
    generatedAt: now.toISOString(),
    summary,
    counts: {
      activeProjects: activeProjects.length,
      dueSoonTasks,
      overdueTasks,
      highRisks,
    },
    risks: openRisks.slice(0, 12),
    updates: recentUpdates
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 12),
  };
}

export type AiPlanTemplateKey =
  | "hrms_rollout"
  | "product_launch"
  | "compliance_audit"
  | "client_delivery";

export interface DraftedProjectPlan {
  projectName: string;
  description: string;
  template: AiPlanTemplateKey;
  startDate: string;
  dueDate: string;
  weeks: Array<{
    weekNumber: number;
    title: string;
    tasks: Array<{
      id: string;
      title: string;
      priority: "low" | "medium" | "high" | "critical";
      estimatedHours: number;
      dueDate: string;
      conflictWarning?: string | null;
    }>;
  }>;
  milestones: Array<{
    title: string;
    weekNumber: number;
    dueDate: string;
  }>;
}

const TEMPLATE_BLUEPRINTS: Record<
  AiPlanTemplateKey,
  {
    prefix: string;
    weeks: Array<{ title: string; tasks: Array<{ title: string; priority: "low" | "medium" | "high" | "critical"; hours: number }> }>;
  }
> = {
  hrms_rollout: {
    prefix: "HRMS Rollout",
    weeks: [
      {
        title: "Week 1 · Discovery & Org Master Setup",
        tasks: [
          { title: "Finalize legal entities, branches & departments", priority: "high", hours: 6 },
          { title: "Configure attendance shifts, geofence & holiday calendar", priority: "high", hours: 5 },
        ],
      },
      {
        title: "Week 2 · Statutory & Payroll Configuration",
        tasks: [
          { title: "Verify EPF, ESIC, PT & FY TDS salary structures", priority: "critical", hours: 8 },
          { title: "Import employee roster & validate bank IFSC / PAN", priority: "high", hours: 6 },
        ],
      },
      {
        title: "Week 3 · Parallel Payroll & ESS UAT",
        tasks: [
          { title: "Run shadow payroll & reconcile net payout parity", priority: "critical", hours: 8 },
          { title: "Enable Employee Self-Service mobile app pilot", priority: "medium", hours: 4 },
        ],
      },
      {
        title: "Week 4 · Go-Live & Handover",
        tasks: [
          { title: "Publish first live payslips & Form 24Q checklist", priority: "high", hours: 6 },
          { title: "Conduct HR & manager training session", priority: "medium", hours: 4 },
        ],
      },
    ],
  },
  product_launch: {
    prefix: "Product Launch",
    weeks: [
      {
        title: "Week 1 · Scope Lock & Architecture",
        tasks: [
          { title: "Lock PRD acceptance criteria & milestone owners", priority: "high", hours: 6 },
          { title: "Prepare release checklist & staging environment", priority: "medium", hours: 5 },
        ],
      },
      {
        title: "Week 2 · Core Implementation",
        tasks: [
          { title: "Deliver primary workflows & API integration", priority: "critical", hours: 12 },
          { title: "Complete accessibility & responsive UI QA", priority: "high", hours: 6 },
        ],
      },
      {
        title: "Week 3 · QA & Beta Sign-off",
        tasks: [
          { title: "Run regression tests & security review", priority: "critical", hours: 8 },
          { title: "Collect internal beta feedback & polish", priority: "medium", hours: 5 },
        ],
      },
      {
        title: "Week 4 · Launch & Monitoring",
        tasks: [
          { title: "Publish release notes & customer enablement", priority: "high", hours: 4 },
          { title: "Monitor production telemetry & post-launch retro", priority: "medium", hours: 4 },
        ],
      },
    ],
  },
  compliance_audit: {
    prefix: "Compliance Audit",
    weeks: [
      {
        title: "Week 1 · Evidence Inventory",
        tasks: [
          { title: "Collect statutory registers (EPF, ESIC, PT, Bonus)", priority: "high", hours: 6 },
          { title: "Audit employee KYC, PAN & DPDP biometric consents", priority: "critical", hours: 8 },
        ],
      },
      {
        title: "Week 2 · Gap Analysis",
        tasks: [
          { title: "Reconcile Form 24Q challans & TDS deductions", priority: "critical", hours: 8 },
          { title: "Document control exceptions & remediation owners", priority: "high", hours: 5 },
        ],
      },
      {
        title: "Week 3 · Remediation Sprint",
        tasks: [
          { title: "Close high-severity access & PII encryption findings", priority: "critical", hours: 10 },
          { title: "Re-verify automated audit trail exports", priority: "medium", hours: 4 },
        ],
      },
      {
        title: "Week 4 · Sign-off & Filing",
        tasks: [
          { title: "Present executive compliance summary to leadership", priority: "high", hours: 4 },
          { title: "Archive signed audit pack for statutory retention", priority: "medium", hours: 3 },
        ],
      },
    ],
  },
  client_delivery: {
    prefix: "Client Delivery",
    weeks: [
      {
        title: "Week 1 · Kickoff & Alignment",
        tasks: [
          { title: "Host client kickoff & confirm milestone billing schedule", priority: "high", hours: 4 },
          { title: "Provision client portal & shared status link", priority: "medium", hours: 3 },
        ],
      },
      {
        title: "Week 2 · Execution Sprint 1",
        tasks: [
          { title: "Complete Phase 1 deliverables & internal review", priority: "critical", hours: 12 },
          { title: "Share mid-point demo & capture change requests", priority: "high", hours: 4 },
        ],
      },
      {
        title: "Week 3 · UAT & Sign-off",
        tasks: [
          { title: "Resolve UAT defects & finalize documentation", priority: "high", hours: 8 },
          { title: "Obtain written client milestone acceptance", priority: "critical", hours: 3 },
        ],
      },
      {
        title: "Week 4 · Handover & Invoicing",
        tasks: [
          { title: "Trigger milestone invoice & timesheet reconciliation", priority: "high", hours: 4 },
          { title: "Run transition support & project retrospective", priority: "low", hours: 3 },
        ],
      },
    ],
  },
};

export function draftAiProjectPlan(params: {
  goal: string;
  template?: string;
  startDate?: string;
  teamSize?: number;
}): { ok: boolean; error?: string; plan?: DraftedProjectPlan } {
  const goal = String(params.goal || "").trim();
  if (goal.length < 4) {
    return { ok: false, error: "Describe your project goal in at least 4 characters." };
  }

  const tplRaw = String(params.template || "hrms_rollout").toLowerCase();
  const template: AiPlanTemplateKey =
    tplRaw === "product_launch" || tplRaw === "compliance_audit" || tplRaw === "client_delivery"
      ? tplRaw
      : "hrms_rollout";

  const start = params.startDate && !Number.isNaN(new Date(params.startDate).getTime())
    ? new Date(params.startDate)
    : new Date();
  const startIso = start.toISOString().slice(0, 10);
  const dueIso = addDaysIso(start, 28);
  const blueprint = TEMPLATE_BLUEPRINTS[template];
  const smallTeam = Number(params.teamSize || 3) <= 2;

  const weeks = blueprint.weeks.map((wk, wIdx) => {
    const weekNumber = wIdx + 1;
    const weekDue = addDaysIso(start, weekNumber * 7);
    const totalHours = wk.tasks.reduce((s, t) => s + t.hours, 0);
    return {
      weekNumber,
      title: wk.title,
      tasks: wk.tasks.map((tk, tIdx) => ({
        id: `plan_w${weekNumber}_t${tIdx + 1}`,
        title: tk.title,
        priority: tk.priority,
        estimatedHours: tk.hours,
        dueDate: addDaysIso(start, wIdx * 7 + (tIdx === 0 ? 4 : 7)),
        conflictWarning:
          smallTeam && totalHours > 12 && tIdx === wk.tasks.length - 1
            ? `Heavy ${totalHours}h load in Week ${weekNumber} for a ${params.teamSize || 2}-person team`
            : null,
      })),
    };
  });

  const milestones = weeks.map((w) => ({
    title: w.title.replace(/^Week \d+\s*·\s*/, ""),
    weekNumber: w.weekNumber,
    dueDate: addDaysIso(start, w.weekNumber * 7),
  }));

  const cleanName = goal.length <= 64 ? goal : `${blueprint.prefix}: ${goal.slice(0, 48)}`;

  return {
    ok: true,
    plan: {
      projectName: cleanName,
      description: `4-week delivery plan drafted for goal: ${goal}`,
      template,
      startDate: startIso,
      dueDate: dueIso,
      weeks,
      milestones,
    },
  };
}
