'use client';

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  HZ_COLORS,
  HzEmptyState,
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzPageShell,
  HzProgressBar,
  HzQuickModuleCard,
  HzSectionCard,
  HzStatusPill,
  HzStepTimeline,
  HzTabBar,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import { HzCalibrationPanel, HzNewCycleWizardDialog } from "@/components/humanizen/hz-performance-extras";
import {
  TrendingUp,
  Target,
  Award,
  Calendar,
  AlertCircle,
  BarChart3,
  Layers,
  MessageSquare,
  ArrowUpRight,
  Search,
  Sparkles,
} from "lucide-react";

type PerfTab = "overview" | "reviews" | "goals" | "calibration" | "modules";

function statusTone(status?: string): HzTone {
  const s = String(status || "").toLowerCase();
  if (s.includes("active") || s.includes("complete") || s.includes("publish") || s.includes("done")) return "success";
  if (s.includes("pending") || s.includes("progress") || s.includes("draft") || s.includes("review")) return "warning";
  if (s.includes("cancel") || s.includes("overdue") || s.includes("risk")) return "danger";
  return "brand";
}

function safeDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : format(d, "dd MMM yyyy");
}

export default function HrPerformanceDashboard() {
  const [activeTab, setActiveTab] = useState<PerfTab>("overview");
  const [search, setSearch] = useState("");
  const [cycleWizardOpen, setCycleWizardOpen] = useState(false);

  const { data: overview, isLoading } = useQuery({
    queryKey: ["hr-performance-overview"],
    queryFn: async () => {
      try {
        const res = await api.get("/hr/performance/overview");
        return (res as any)?.data ?? res ?? {};
      } catch {
        return {};
      }
    },
  });

  const { data: cycles = [] } = useQuery({
    queryKey: ["hr-performance-hub-cycles"],
    queryFn: async () => {
      try {
        const res = await api.get("/hr/performance/cycles");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ["hr-performance-hub-reviews"],
    queryFn: async () => {
      try {
        const res = await api.get("/hr/performance/reviews");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: goals = [] } = useQuery({
    queryKey: ["hr-performance-hub-goals"],
    queryFn: async () => {
      try {
        const res = await api.get("/hr/performance/goals");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const filteredReviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return reviews;
    return reviews.filter((r: any) => {
      const emp = `${r.employee?.firstName || ""} ${r.employee?.lastName || ""} ${r.employeeName || ""}`.toLowerCase();
      return emp.includes(q) || String(r.status || "").toLowerCase().includes(q);
    });
  }, [reviews, search]);

  const cycleSteps = useMemo(() => {
    const hasCycle = cycles.length > 0;
    const hasReviews = reviews.length > 0;
    const completedReviews = reviews.filter((r: any) =>
      ["completed", "published", "finalized"].includes(String(r.status || "").toLowerCase())
    ).length;
    return [
      {
        id: "setup",
        title: "Cycle Basics & Participants",
        description: `${cycles.length} review cycle(s) configured across departments and levels.`,
        meta: hasCycle ? "Configured" : "Start",
        status: hasCycle ? ("done" as const) : ("active" as const),
      },
      {
        id: "goals",
        title: "Goal Setting & OKR Alignment",
        description: `${overview?.totalGoals ?? goals.length} weighted corporate and individual OKRs tracked.`,
        meta: `${overview?.totalGoals ?? goals.length} OKRs`,
        status: (overview?.totalGoals ?? goals.length) > 0 ? ("done" as const) : ("active" as const),
      },
      {
        id: "evaluations",
        title: "Self & Manager Evaluations",
        description: `${overview?.pendingReviews ?? 0} pending review(s) awaiting submission.`,
        meta: `${completedReviews}/${reviews.length} done`,
        status:
          hasReviews && (overview?.pendingReviews ?? 0) === 0
            ? ("done" as const)
            : hasReviews
              ? ("active" as const)
              : ("upcoming" as const),
      },
      {
        id: "calibration",
        title: "5-Point Calibration & Publishing",
        description: "Normalize department ratings and release final appraisal outcomes.",
        meta: "Calibration",
        status: completedReviews > 0 ? ("active" as const) : ("upcoming" as const),
      },
    ];
  }, [cycles.length, reviews, goals.length, overview]);

  const modules = [
    {
      title: "Appraisal Cycles",
      description: "Create quarterly or annual cycles, advance review stages, and publish finalized results.",
      href: "/hr/performance/cycles",
      icon: <Calendar className="size-4" />,
      tone: "brand" as HzTone,
      badge: `${overview?.activeCycles ?? cycles.length} Active`,
    },
    {
      title: "Goal Tracking & OKRs",
      description: "Assign employee OKRs with target values, weights, and real-time check-in milestones.",
      href: "/hr/performance/goals",
      icon: <Target className="size-4" />,
      tone: "success" as HzTone,
      badge: `${overview?.totalGoals ?? goals.length} Goals`,
    },
    {
      title: "Appraisals & Reviews",
      description: "Conduct self-assessments, manager evaluations, and 5-point mathematical calibrations.",
      href: "/hr/performance/reviews",
      icon: <Award className="size-4" />,
      tone: "warning" as HzTone,
    },
    {
      title: "Continuous Feedback",
      description: "Enable 360-degree peer recognition, coaching notes, and manager 1:1 check-ins.",
      href: "/hr/performance/feedback",
      icon: <MessageSquare className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "Competency Indicators",
      description: "Define behavioural, technical, and leadership competencies evaluated during reviews.",
      href: "/hr/performance/indicators",
      icon: <BarChart3 className="size-4" />,
      tone: "brand" as HzTone,
    },
    {
      title: "Goal Types & Categories",
      description: "Configure organizational taxonomies for strategic, departmental, and personal goals.",
      href: "/hr/performance/goal-types",
      icon: <Layers className="size-4" />,
      tone: "neutral" as HzTone,
    },
    {
      title: "Improvement Plans (PIP)",
      description: "Structured performance improvement plans with checkpoints and milestone tracking.",
      href: "/hr/performance/pip",
      icon: <TrendingUp className="size-4" />,
      tone: "danger" as HzTone,
      badge: `${overview?.activePips ?? 0} Active`,
    },
  ];

  return (
    <HzPageShell>
      <HzPageHeader
        title="Performance Management"
        description="Orchestrate appraisal cycles, corporate OKRs, continuous 360° feedback, calibration, and improvement plans."
        badge={<HzStatusPill label={`${overview?.activeCycles ?? 0} Active Cycles`} tone="brand" />}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
              <Link to="/hr/performance/goals">Manage OKRs</Link>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setCycleWizardOpen(true)}
              className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
            >
              <Sparkles className="size-3.5 mr-1.5" /> New Appraisal Cycle
            </Button>
          </>
        }
      />

      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as PerfTab)}
        tabs={[
          { id: "overview", label: "Overview", count: cycles.length },
          { id: "reviews", label: "Reviews", count: reviews.length },
          { id: "goals", label: "Goals & OKRs", count: goals.length },
          { id: "calibration", label: "Calibration" },
          { id: "modules", label: "All Workspaces", count: modules.length },
        ]}
      />

      <HzKpiStrip>
        <HzKpiCard
          label="Active Cycles"
          value={overview?.activeCycles ?? 0}
          delta="Live"
          deltaTone="brand"
          subtitle="Open appraisal periods"
          tone="brand"
          icon={<Calendar className="size-5" />}
          href="/hr/performance/cycles"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Total Goals / OKRs"
          value={overview?.totalGoals ?? goals.length}
          delta="Tracked"
          deltaTone="success"
          subtitle="Corporate & team objectives"
          tone="success"
          icon={<Target className="size-5" />}
          href="/hr/performance/goals"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Pending Reviews"
          value={overview?.pendingReviews ?? 0}
          delta={(overview?.pendingReviews ?? 0) > 0 ? "Action" : "Clear"}
          deltaTone={(overview?.pendingReviews ?? 0) > 0 ? "warning" : "success"}
          subtitle="Awaiting evaluation submission"
          tone="warning"
          icon={<AlertCircle className="size-5" />}
          href="/hr/performance/reviews"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Active PIPs"
          value={overview?.activePips ?? 0}
          delta="Monitored"
          deltaTone={(overview?.activePips ?? 0) > 0 ? "danger" : "neutral"}
          subtitle="Ongoing improvement plans"
          tone="danger"
          icon={<TrendingUp className="size-5" />}
          href="/hr/performance/pip"
          isLoading={isLoading}
        />
      </HzKpiStrip>

      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <HzSectionCard
            className="lg:col-span-7"
            title="Appraisal Cycles"
            description="Active and scheduled company performance cycles"
            actions={
              <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                <Link to="/hr/performance/cycles">
                  Manage Cycles <ArrowUpRight className="size-3.5 ml-1" />
                </Link>
              </Button>
            }
          >
            {cycles.length === 0 ? (
              <HzEmptyState
                icon={<Calendar className="size-5" />}
                title="No appraisal cycles yet"
                description="Launch your first quarterly or annual review cycle to kick off employee self-assessments and calibration."
                action={
                  <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                    <Link to="/hr/performance/cycles">Create Review Cycle</Link>
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto border border-border/80 rounded-xl">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/80">
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Cycle Name</th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Period</th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {cycles.slice(0, 10).map((c: any) => (
                      <tr key={c.id} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3 font-semibold text-foreground">{c.name || c.title}</td>
                        <td className="p-3 text-muted-foreground">
                          {safeDate(c.startDate)} – {safeDate(c.endDate)}
                        </td>
                        <td className="p-3">
                          <HzStatusPill label={String(c.status || "active")} tone={statusTone(c.status)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </HzSectionCard>

          <HzSectionCard
            className="lg:col-span-5"
            title="Cycle Execution Flow"
            description="End-to-end appraisal governance steps"
          >
            <HzStepTimeline steps={cycleSteps} />
          </HzSectionCard>
        </div>
      )}

      {activeTab === "reviews" && (
        <HzSectionCard
          title="Employee Reviews"
          description="Live status of self-assessments and manager evaluations"
          actions={
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search reviews..."
                  className="h-8 w-44 pl-8 text-xs rounded-lg"
                />
              </div>
              <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                <Link to="/hr/performance/reviews">Open Reviews</Link>
              </Button>
            </div>
          }
        >
          {filteredReviews.length === 0 ? (
            <HzEmptyState
              icon={<Award className="size-5" />}
              title="No reviews recorded"
              description="Assign employees to an appraisal cycle to start collecting ratings and calibration scores."
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Employee</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Cycle</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Rating</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredReviews.slice(0, 15).map((r: any) => {
                    const empName =
                      r.employeeName ||
                      `${r.employee?.firstName || ""} ${r.employee?.lastName || ""}`.trim() ||
                      "Employee";
                    return (
                      <tr key={r.id} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3 font-semibold text-foreground">{empName}</td>
                        <td className="p-3 text-muted-foreground">{r.cycle?.name || r.cycleName || "—"}</td>
                        <td className="p-3 text-center font-bold text-foreground">
                          {r.finalRating ?? r.overallRating ?? r.rating ?? "—"}
                        </td>
                        <td className="p-3">
                          <HzStatusPill label={String(r.status || "pending")} tone={statusTone(r.status)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </HzSectionCard>
      )}

      {activeTab === "goals" && (
        <HzSectionCard
          title="Active Goals & OKRs"
          description="Live progress across employee and departmental key results"
          actions={
            <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
              <Link to="/hr/performance/goals">Manage Goals</Link>
            </Button>
          }
        >
          {goals.length === 0 ? (
            <HzEmptyState
              icon={<Target className="size-5" />}
              title="No OKRs tracked yet"
              description="Create weighted employee goals and key results in the Goal Tracking workspace."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {goals.slice(0, 10).map((g: any) => {
                const progress = Number(g.progress ?? g.completionPercentage ?? 0);
                const owner =
                  g.employeeName ||
                  `${g.employee?.firstName || ""} ${g.employee?.lastName || ""}`.trim() ||
                  "Team Goal";
                return (
                  <div key={g.id} className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-xs font-semibold text-foreground truncate">{g.title || g.name}</h4>
                        <p className="text-[11px] text-muted-foreground">{owner}</p>
                      </div>
                      <HzStatusPill label={String(g.status || "in_progress")} tone={statusTone(g.status)} />
                    </div>
                    <HzProgressBar
                      label="Completion"
                      valueLabel={`${Math.round(progress)}%`}
                      percentage={progress}
                      color={progress >= 75 ? HZ_COLORS.emerald : HZ_COLORS.brand}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </HzSectionCard>
      )}

      {activeTab === "calibration" && <HzCalibrationPanel reviews={reviews} />}

      {activeTab === "modules" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {modules.map((m) => (
            <HzQuickModuleCard key={m.href} {...m} />
          ))}
        </div>
      )}

      {/* HumaniZen 12.6 – 12.10 Guided 5-Step New Appraisal Cycle Wizard */}
      <HzNewCycleWizardDialog open={cycleWizardOpen} onOpenChange={setCycleWizardOpen} />
    </HzPageShell>
  );
}
