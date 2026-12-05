'use client';

import { useState } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { Button } from "@/components/ui/button";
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
  HzTabBar,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import {
  Target,
  Award,
  CheckCircle2,
  Clock,
  Star,
  Calendar,
  BarChart3,
  ArrowUpRight,
} from "lucide-react";

type MePerfTab = "goals" | "reviews" | "modules";

function statusTone(status?: string): HzTone {
  const s = String(status || "").toLowerCase();
  if (s === "completed" || s === "finalized" || s === "published") return "success";
  if (s === "pending" || s === "in_progress" || s === "draft") return "warning";
  return "brand";
}

export default function MePerformanceHubPage() {
  const [activeTab, setActiveTab] = useState<MePerfTab>("goals");

  const { data: goals = [], isLoading: loadingGoals } = useQuery({
    queryKey: ["me-performance-goals"],
    queryFn: async () => {
      try {
        const res = await api.get("/me/performance/goals");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: reviews = [], isLoading: loadingReviews } = useQuery({
    queryKey: ["me-performance-reviews"],
    queryFn: async () => {
      try {
        const res = await api.get("/me/performance/reviews");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const completedGoals = goals.filter((g: any) => String(g.status).toLowerCase() === "completed");
  const pendingSelfAssessments = reviews.filter((r: any) => !r.selfScore && r.status !== "finalized");
  const avgGoalProgress =
    goals.length > 0
      ? Math.round(goals.reduce((s: number, g: any) => s + Number(g.progress ?? g.completionPercentage ?? 0), 0) / goals.length)
      : 0;

  const modules = [
    {
      title: "My Goals & OKR Check-ins",
      description: "Update key results, log progress milestones, and align quarterly targets.",
      href: "/me/performance/goals",
      icon: <Target className="size-4" />,
      tone: "brand" as HzTone,
      badge: `${goals.length} OKRs`,
    },
    {
      title: "Appraisals & 360° Reviews",
      description: "Complete self-assessments for active cycles and view manager feedback.",
      href: "/me/performance/reviews",
      icon: <Award className="size-4" />,
      tone: "warning" as HzTone,
      badge: `${reviews.length} Reviews`,
    },
    {
      title: "Appraisal Cycles",
      description: "Inspect review timelines, self-assessment deadlines, and calibration stages.",
      href: "/me/performance/cycles",
      icon: <Calendar className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "Competency Indicators",
      description: "Review role competencies and evaluation rubrics used in appraisals.",
      href: "/me/performance/indicators",
      icon: <BarChart3 className="size-4" />,
      tone: "success" as HzTone,
    },
  ];

  return (
    <HzPageShell>
      <HzPageHeader
        title="My Performance & Reviews"
        description="Track assigned OKRs, log progress check-ins, submit self-assessments, and inspect finalized ratings."
        badge={<HzStatusPill label={`${avgGoalProgress}% Avg OKR Progress`} tone="brand" />}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
              <Link to="/me/performance/goals">Update OKRs</Link>
            </Button>
            <Button asChild size="sm" className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold">
              <Link to="/me/performance/reviews">
                My Appraisals <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            </Button>
          </>
        }
      />

      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as MePerfTab)}
        tabs={[
          { id: "goals", label: "My Goals & OKRs", count: goals.length },
          { id: "reviews", label: "My Appraisals", count: reviews.length },
          { id: "modules", label: "All Performance Tools", count: modules.length },
        ]}
      />

      <HzKpiStrip>
        <HzKpiCard
          label="Active Goals / OKRs"
          value={goals.length}
          delta={`${avgGoalProgress}% Avg`}
          deltaTone="brand"
          subtitle="Assigned corporate objectives"
          tone="brand"
          icon={<Target className="size-5" />}
          href="/me/performance/goals"
          isLoading={loadingGoals}
        />
        <HzKpiCard
          label="Goals Completed"
          value={completedGoals.length}
          delta="100% Achieved"
          deltaTone="success"
          subtitle="Completed key results"
          tone="success"
          icon={<CheckCircle2 className="size-5" />}
          isLoading={loadingGoals}
        />
        <HzKpiCard
          label="Pending Self-Reviews"
          value={pendingSelfAssessments.length}
          delta={pendingSelfAssessments.length > 0 ? "Action Needed" : "All Done"}
          deltaTone={pendingSelfAssessments.length > 0 ? "warning" : "success"}
          subtitle="Awaiting your submission"
          tone="warning"
          icon={<Clock className="size-5" />}
          href="/me/performance/reviews"
          isLoading={loadingReviews}
        />
        <HzKpiCard
          label="Total Appraisals"
          value={reviews.length}
          delta="Recorded"
          deltaTone="info"
          subtitle="Current & past cycles"
          tone="info"
          icon={<Star className="size-5" />}
          isLoading={loadingReviews}
        />
      </HzKpiStrip>

      {activeTab === "goals" && (
        <HzSectionCard
          title="My Active Goals & Key Results"
          description="Live completion status across your assigned objectives"
          actions={
            <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
              <Link to="/me/performance/goals">Log Check-In</Link>
            </Button>
          }
        >
          {goals.length === 0 ? (
            <HzEmptyState
              icon={<Target className="size-5" />}
              title="No OKRs assigned yet"
              description="Goals assigned by your manager or created for this review cycle will appear here."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {goals.map((g: any) => {
                const progress = Number(g.progress ?? g.completionPercentage ?? 0);
                return (
                  <div key={g.id} className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-sm font-semibold text-foreground truncate">{g.title || g.name}</h4>
                        {g.description && <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{g.description}</p>}
                      </div>
                      <HzStatusPill label={String(g.status || "in_progress")} tone={statusTone(g.status)} />
                    </div>
                    <HzProgressBar
                      label="Milestone Progress"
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

      {activeTab === "reviews" && (
        <HzSectionCard
          title="My Performance Appraisals"
          description="Self-assessments and finalized manager evaluations"
          actions={
            <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
              <Link to="/me/performance/reviews">Open Reviews</Link>
            </Button>
          }
        >
          {reviews.length === 0 ? (
            <HzEmptyState
              icon={<Award className="size-5" />}
              title="No appraisal reviews yet"
              description="Once an appraisal cycle launches for your team, your self-assessment and rating cards will show here."
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Review Cycle</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Self Score</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Final Rating</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {reviews.map((r: any) => (
                    <tr key={r.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3 font-semibold text-foreground">{r.cycle?.name || r.cycleName || "Performance Review"}</td>
                      <td className="p-3 text-center text-muted-foreground">{r.selfScore ?? "Pending"}</td>
                      <td className="p-3 text-center font-bold text-foreground">{r.finalRating ?? r.overallRating ?? "—"}</td>
                      <td className="p-3">
                        <HzStatusPill label={String(r.status || "pending")} tone={statusTone(r.status)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </HzSectionCard>
      )}

      {activeTab === "modules" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {modules.map((m) => (
            <HzQuickModuleCard key={m.href} {...m} />
          ))}
        </div>
      )}
    </HzPageShell>
  );
}
