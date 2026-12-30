/**
 * Deterministic Project Health, 7-Bar Velocity Sparkline, Workload Hints & Activity Feed helpers
 * derived strictly from real database rows (Wave FS-5).
 * Zero mock data, zero DB migrations.
 */

export interface ProjectHealthVelocityPoint {
  date: string;
  label: string;
  completed: number;
  updated: number;
}

export interface ProjectMemberWorkload {
  key: string;
  name: string;
  email: string;
  openTasks: number;
  overdueTasks: number;
  overloaded: boolean;
}

export interface ProjectHealthResult {
  score: number;
  status: "on_track" | "at_risk" | "off_track";
  kpis: {
    totalTasks: number;
    completedTasks: number;
    openTasks: number;
    overdueTasks: number;
    blockedTasks: number;
    overloadedMembers: number;
    openRisks: number;
    highRisks: number;
    completedMilestones: number;
    totalMilestones: number;
  };
  dailyVelocity: ProjectHealthVelocityPoint[];
  workloadByPerson: ProjectMemberWorkload[];
}

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function toUtcDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function computeProjectHealthMetrics(params: {
  tasks: any[];
  milestones?: any[];
  risks?: any[];
  members?: any[];
  now?: Date;
}): ProjectHealthResult {
  const now = params.now || new Date();
  const todayStartMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const tasks = Array.isArray(params.tasks) ? params.tasks : [];
  const milestones = Array.isArray(params.milestones) ? params.milestones : [];
  const risks = Array.isArray(params.risks) ? params.risks : [];
  const members = Array.isArray(params.members) ? params.members : [];

  let completedTasks = 0;
  let overdueTasks = 0;
  let blockedTasks = 0;

  const workloadMap = new Map<string, ProjectMemberWorkload>();
  for (const m of members) {
    const email = String(m?.email || "").trim().toLowerCase();
    const name = String(m?.name || email || "Member").trim();
    const key = email || name.toLowerCase();
    if (!key) continue;
    workloadMap.set(key, {
      key,
      name,
      email,
      openTasks: 0,
      overdueTasks: 0,
      overloaded: false,
    });
  }

  // Build 7-day rolling window buckets (oldest -> today)
  const dayBuckets: ProjectHealthVelocityPoint[] = [];
  const bucketIndexByKey = new Map<string, number>();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(todayStartMs - offset * 86_400_000);
    const key = toUtcDayKey(d);
    bucketIndexByKey.set(key, dayBuckets.length);
    dayBuckets.push({
      date: key,
      label: DAY_LABELS[d.getUTCDay()],
      completed: 0,
      updated: 0,
    });
  }

  for (const t of tasks) {
    const st = String(t?.status || "todo").toLowerCase();
    const isDone = st === "done" || st === "completed";
    const blockedArr = Array.isArray(t?.blockedByTaskIds) ? t.blockedByTaskIds : [];
    const isBlocked = !isDone && (st === "blocked" || blockedArr.length > 0);
    let isOverdue = false;

    if (isDone) {
      completedTasks += 1;
    } else if (t?.dueDate) {
      const due = new Date(t.dueDate);
      if (!Number.isNaN(due.getTime())) {
        const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
        if (dueUtc < todayStartMs) {
          isOverdue = true;
          overdueTasks += 1;
        }
      }
    }
    if (isBlocked) blockedTasks += 1;

    // Velocity tracking
    if (isDone) {
      const closedDate = t?.closedAt || t?.updatedAt;
      if (closedDate) {
        const cd = new Date(closedDate);
        if (!Number.isNaN(cd.getTime())) {
          const idx = bucketIndexByKey.get(toUtcDayKey(cd));
          if (idx !== undefined) dayBuckets[idx].completed += 1;
        }
      }
    }
    if (t?.updatedAt) {
      const ud = new Date(t.updatedAt);
      if (!Number.isNaN(ud.getTime())) {
        const idx = bucketIndexByKey.get(toUtcDayKey(ud));
        if (idx !== undefined) dayBuckets[idx].updated += 1;
      }
    }

    // Member workload accounting (open tasks)
    if (!isDone) {
      const assigneesList = Array.isArray(t?.assignees) && t.assignees.length > 0
        ? t.assignees
        : t?.assignedTo || t?.assignee
          ? [{ name: String(t.assignedTo || t.assignee), email: "" }]
          : [];
      for (const a of assigneesList) {
        const email = String(a?.email || "").trim().toLowerCase();
        const name = String(a?.name || email || "").trim();
        if (!name || name.toLowerCase() === "unassigned") continue;
        const key = email || name.toLowerCase();
        const existing = workloadMap.get(key) || {
          key,
          name,
          email,
          openTasks: 0,
          overdueTasks: 0,
          overloaded: false,
        };
        existing.openTasks += 1;
        if (isOverdue) existing.overdueTasks += 1;
        existing.overloaded = existing.openTasks > 5;
        workloadMap.set(key, existing);
      }
    }
  }

  const workloadByPerson = Array.from(workloadMap.values()).sort(
    (a, b) => b.openTasks - a.openTasks || a.name.localeCompare(b.name)
  );
  const overloadedMembers = workloadByPerson.filter((w) => w.overloaded).length;

  let openRisks = 0;
  let highRisks = 0;
  for (const r of risks) {
    const st = String(r?.status || "open").toLowerCase();
    if (st === "closed" || st === "resolved" || st === "mitigated") continue;
    openRisks += 1;
    const sev = String(r?.severity || "medium").toLowerCase();
    if (sev === "high" || sev === "critical") highRisks += 1;
  }

  const completedMilestones = milestones.filter((m) =>
    ["completed", "done", "invoiced"].includes(String(m?.status || "").toLowerCase())
  ).length;

  const overduePenalty = Math.min(30, overdueTasks * 6);
  const blockedPenalty = Math.min(25, blockedTasks * 8);
  const riskPenalty = Math.min(25, highRisks * 10 + Math.max(0, openRisks - highRisks) * 3);
  const overloadPenalty = Math.min(15, overloadedMembers * 5);

  const score = Math.max(
    0,
    Math.min(100, 100 - overduePenalty - blockedPenalty - riskPenalty - overloadPenalty)
  );
  const status: ProjectHealthResult["status"] =
    score >= 80 ? "on_track" : score >= 55 ? "at_risk" : "off_track";

  return {
    score,
    status,
    kpis: {
      totalTasks: tasks.length,
      completedTasks,
      openTasks: Math.max(0, tasks.length - completedTasks),
      overdueTasks,
      blockedTasks,
      overloadedMembers,
      openRisks,
      highRisks,
      completedMilestones,
      totalMilestones: milestones.length,
    },
    dailyVelocity: dayBuckets,
    workloadByPerson,
  };
}

export interface ProjectActivityFeedItem {
  id: string;
  kind: "task" | "comment" | "discussion" | "milestone" | "risk";
  actor: string;
  message: string;
  timestamp: string;
  dateGroup: string;
  entityId?: string;
}

export function buildProjectActivityFeed(params: {
  tasks?: any[];
  discussions?: any[];
  milestones?: any[];
  risks?: any[];
  personFilter?: string;
}): { items: ProjectActivityFeedItem[]; actors: string[] } {
  const raw: ProjectActivityFeedItem[] = [];
  const actorSet = new Set<string>();

  const pushItem = (item: Omit<ProjectActivityFeedItem, "dateGroup">) => {
    const actor = String(item.actor || "Workspace Member").trim() || "Workspace Member";
    actorSet.add(actor);
    const ts = item.timestamp && !Number.isNaN(new Date(item.timestamp).getTime())
      ? new Date(item.timestamp).toISOString()
      : new Date().toISOString();
    raw.push({
      ...item,
      actor,
      timestamp: ts,
      dateGroup: ts.slice(0, 10),
    });
  };

  for (const t of params.tasks || []) {
    pushItem({
      id: `tsk-upd-${t.id}`,
      kind: "task",
      actor: String(t.createdBy || t.assignedTo || t.assignee || "Team Member"),
      message: `Task "${t.title}" is ${String(t.status || "todo").replace(/_/g, " ")}`,
      timestamp: t.updatedAt?.toISOString?.() || String(t.updatedAt || t.createdAt || ""),
      entityId: t.id,
    });
    if (Array.isArray(t.comments)) {
      for (const c of t.comments) {
        pushItem({
          id: `tsk-cmt-${t.id}-${c.id || Math.random()}`,
          kind: "comment",
          actor: String(c.author || "Team Member"),
          message: `Commented on "${t.title}": ${String(c.content || c.text || "").slice(0, 120)}`,
          timestamp: String(c.createdAt || t.updatedAt || ""),
          entityId: t.id,
        });
      }
    }
  }

  for (const d of params.discussions || []) {
    pushItem({
      id: `disc-${d.id}`,
      kind: "discussion",
      actor: String(d.authorName || d.author || "Team Member"),
      message: String(d.content || d.message || "").slice(0, 160),
      timestamp: d.createdAt?.toISOString?.() || String(d.createdAt || ""),
      entityId: d.id,
    });
  }

  for (const m of params.milestones || []) {
    pushItem({
      id: `ms-${m.id}`,
      kind: "milestone",
      actor: "Milestone Tracker",
      message: `Milestone "${m.title}" (${String(m.status || "pending")})`,
      timestamp: m.updatedAt?.toISOString?.() || m.createdAt?.toISOString?.() || String(m.dueDate || ""),
      entityId: m.id,
    });
  }

  for (const r of params.risks || []) {
    pushItem({
      id: `rsk-${r.id}`,
      kind: "risk",
      actor: String(r.ownerName || "Project Lead"),
      message: `${String(r.type || "risk").toUpperCase()} (${String(r.severity || "medium")}): ${r.title}`,
      timestamp: r.updatedAt?.toISOString?.() || r.createdAt?.toISOString?.() || "",
      entityId: r.id,
    });
  }

  raw.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const filter = String(params.personFilter || "").trim().toLowerCase();
  const filtered =
    filter && filter !== "all"
      ? raw.filter((item) => item.actor.toLowerCase() === filter)
      : raw;

  return {
    items: filtered.slice(0, 80),
    actors: Array.from(actorSet).sort((a, b) => a.localeCompare(b)),
  };
}
