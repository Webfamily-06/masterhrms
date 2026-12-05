'use client';

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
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
  HzTabBar,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import {
  GraduationCap,
  Calendar,
  Layers,
  Sliders,
  Users,
  CheckCircle2,
  Clock,
  Search,
  ArrowUpRight,
} from "lucide-react";

type HrTrainingTab = "enrollments" | "modules";

function trainingTone(status?: string): HzTone {
  const s = String(status || "").toLowerCase();
  if (s === "completed" || s === "passed") return "success";
  if (s === "in_progress" || s === "enrolled" || s === "ongoing") return "brand";
  if (s === "pending" || s === "scheduled") return "warning";
  return "neutral";
}

export default function HrTrainingOverviewPage() {
  const [activeTab, setActiveTab] = useState<HrTrainingTab>("enrollments");
  const [search, setSearch] = useState("");

  const { data: trainings = [], isLoading } = useQuery({
    queryKey: ["hr-trainings-overview"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/v1/hr/training/employee-trainings");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const completedCount = trainings.filter((t: any) =>
    ["completed", "passed"].includes(String(t.status || "").toLowerCase())
  ).length;
  const inProgressCount = trainings.filter((t: any) =>
    ["in_progress", "ongoing", "enrolled"].includes(String(t.status || "").toLowerCase())
  ).length;
  const completionRate = trainings.length > 0 ? Math.round((completedCount / trainings.length) * 100) : 0;
  const uniqueEmployees = new Set(trainings.map((t: any) => t.employeeId || t.employee?.id).filter(Boolean)).size;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return trainings;
    return trainings.filter((t: any) => {
      const emp = `${t.employee?.firstName || ""} ${t.employee?.lastName || ""} ${t.employeeName || ""}`.toLowerCase();
      const prog = String(t.program?.name || t.trainingProgram?.name || t.title || "").toLowerCase();
      return emp.includes(q) || prog.includes(q);
    });
  }, [trainings, search]);

  const modules = [
    {
      title: "Employee Trainings",
      description: "Manage enrolled participants, track attendance, and record assessment scores.",
      href: "/hr/training/trainings",
      icon: <GraduationCap className="size-4" />,
      tone: "brand" as HzTone,
      badge: `${trainings.length} Enrolled`,
    },
    {
      title: "Training Sessions",
      description: "Schedule live webinars, classrooms, assign instructors, and manage venues.",
      href: "/hr/training/sessions",
      icon: <Calendar className="size-4" />,
      tone: "success" as HzTone,
    },
    {
      title: "Training Programs",
      description: "Design structured corporate curriculums, learning tracks, and compliance modules.",
      href: "/hr/training/programs",
      icon: <Layers className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "Training Types",
      description: "Categorize technical competencies, soft skills, compliance, and leadership tracks.",
      href: "/hr/training/types",
      icon: <Sliders className="size-4" />,
      tone: "warning" as HzTone,
    },
  ];

  return (
    <HzPageShell>
      <HzPageHeader
        title="Training & Development"
        description="Plan organizational learning initiatives, manage enrollments, schedule sessions, and measure completion."
        badge={<HzStatusPill label={`${completionRate}% Completion`} tone="brand" />}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
              <Link to="/hr/training/programs">Programs</Link>
            </Button>
            <Button asChild size="sm" className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold">
              <Link to="/hr/training/trainings">
                Manage Enrollments <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            </Button>
          </>
        }
      />

      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as HrTrainingTab)}
        tabs={[
          { id: "enrollments", label: "Active Enrollments", count: trainings.length },
          { id: "modules", label: "All Training Modules", count: modules.length },
        ]}
      />

      <HzKpiStrip>
        <HzKpiCard
          label="Total Enrollments"
          value={trainings.length}
          delta="Live LMS"
          deltaTone="brand"
          subtitle="Assigned employee trainings"
          tone="brand"
          icon={<Layers className="size-5" />}
          href="/hr/training/trainings"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Employees Participating"
          value={uniqueEmployees}
          delta="Active Learners"
          deltaTone="info"
          subtitle="Across all departments"
          tone="info"
          icon={<Users className="size-5" />}
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Completion Rate"
          value={`${completionRate}%`}
          delta={`${completedCount} Completed`}
          deltaTone="success"
          subtitle="Certified completions"
          tone="success"
          icon={<CheckCircle2 className="size-5" />}
          isLoading={isLoading}
        />
        <HzKpiCard
          label="In Progress"
          value={inProgressCount}
          delta="Ongoing"
          deltaTone="warning"
          subtitle="Active training tracks"
          tone="warning"
          icon={<Clock className="size-5" />}
          href="/hr/training/sessions"
          isLoading={isLoading}
        />
      </HzKpiStrip>

      {activeTab === "enrollments" && (
        <HzSectionCard
          title="Employee Training Enrollments"
          description="Live learner progress across assigned corporate courses"
          actions={
            <div className="relative">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search learner or course..."
                className="h-8 w-48 pl-8 text-xs rounded-lg"
              />
            </div>
          }
        >
          {filtered.length === 0 ? (
            <HzEmptyState
              icon={<GraduationCap className="size-5" />}
              title="No training enrollments yet"
              description="Enroll employees into corporate programs or compliance courses to track completion."
              action={
                <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                  <Link to="/hr/training/trainings">Assign Training</Link>
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Employee</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Program / Course</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left w-48">Progress</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filtered.slice(0, 15).map((t: any) => {
                    const empName =
                      t.employeeName ||
                      `${t.employee?.firstName || ""} ${t.employee?.lastName || ""}`.trim() ||
                      "Employee";
                    const prog = t.program?.name || t.trainingProgram?.name || t.title || "Training Track";
                    const pct = Number(t.progress ?? (String(t.status).toLowerCase() === "completed" ? 100 : 0));
                    return (
                      <tr key={t.id} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3 font-semibold text-foreground">{empName}</td>
                        <td className="p-3 text-muted-foreground">{prog}</td>
                        <td className="p-3">
                          <HzProgressBar label="" valueLabel={`${pct}%`} percentage={pct} color={pct >= 100 ? HZ_COLORS.emerald : HZ_COLORS.brand} />
                        </td>
                        <td className="p-3">
                          <HzStatusPill label={String(t.status || "enrolled")} tone={trainingTone(t.status)} />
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

      {activeTab === "modules" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {modules.map((m) => (
            <HzQuickModuleCard key={m.href} {...m} />
          ))}
        </div>
      )}
    </HzPageShell>
  );
}
