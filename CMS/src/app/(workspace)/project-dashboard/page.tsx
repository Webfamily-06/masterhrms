"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { ApexOptions } from "apexcharts";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { usePermissions } from "@/lib/permissions";
import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { AnimatedApexChart, useLiveChartTheme } from "@/components/ui/animated-chart";
import {
  ChartCardSkeleton,
  KpiGridSkeleton,
  LiveDataTransition,
  TableSkeleton,
} from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/system-states/empty-state";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  FolderKanban,
  IndianRupee,
  Layers,
  Loader2,
  RefreshCw,
  Sliders,
} from "lucide-react";

const INR_FMT = {
  defaultCurrency: "INR",
  currencySymbol: "₹",
  showDecimals: false,
} as const;

export default function ProjectDashboardPage() {
  const { canAccessModule, loading } = usePermissions();
  const [hiddenWidgets, setHiddenWidgets] = useState<string[]>([]);
  const [widgetDrawerOpen, setWidgetDrawerOpen] = useState(false);
  const { primaryHex } = useLiveChartTheme();

  const {
    data: dashRes,
    isLoading: dashLoading,
    isFetching: dashFetching,
    refetch: refetchDash,
  } = useQuery<any>({
    queryKey: ["live-project-dashboard"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/dashboard/projects");
        return res?.data || res || {};
      } catch {
        return {};
      }
    },
    refetchInterval: 30000,
  });

  const {
    data: workspaceRes,
    isLoading: wsLoading,
    refetch: refetchWs,
  } = useQuery<any>({
    queryKey: ["projects-workspace-directory-summary"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/projects/workspace");
        return res?.data || res || {};
      } catch {
        return {};
      }
    },
  });

  const allProjects: any[] = useMemo(() => {
    const wsProjects = [
      ...(Array.isArray(workspaceRes?.favorites) ? workspaceRes.favorites : []),
      ...(Array.isArray(workspaceRes?.allProjects) ? workspaceRes.allProjects : []),
      ...(Array.isArray(workspaceRes?.companyStuff) ? workspaceRes.companyStuff : []),
    ];
    if (wsProjects.length > 0) {
      const dedup = new Map<string, any>();
      for (const p of wsProjects) {
        if (p?.id && !dedup.has(p.id)) dedup.set(p.id, p);
      }
      return Array.from(dedup.values());
    }
    if (Array.isArray(dashRes?.recentProjects)) return dashRes.recentProjects;
    if (Array.isArray(dashRes?.projects)) return dashRes.projects;
    return [];
  }, [workspaceRes, dashRes]);

  const recentTasks: any[] = useMemo(() => {
    if (Array.isArray(dashRes?.recentTasks)) return dashRes.recentTasks;
    if (Array.isArray(dashRes?.tasks)) return dashRes.tasks;
    return [];
  }, [dashRes]);

  const recentMilestones: any[] = useMemo(() => {
    if (Array.isArray(dashRes?.recentMilestones)) return dashRes.recentMilestones;
    if (Array.isArray(dashRes?.milestones)) return dashRes.milestones;
    return [];
  }, [dashRes]);

  const totalProjects = Number(dashRes?.totalProjects ?? allProjects.length ?? 0);
  const activeProjects = Number(
    dashRes?.activeProjects ??
      allProjects.filter((p) => !["completed", "done"].includes(String(p.status || "").toLowerCase())).length
  );
  const completedTasks = Number(dashRes?.completedTasks ?? 0);
  const inProgressTasks = Number(dashRes?.inProgressTasks ?? 0);
  const overdueTasks = Number(dashRes?.overdueTasks ?? 0);

  const totalPortfolioBudget = useMemo(
    () => allProjects.reduce((acc, p) => acc + (Number(p?.budget) || 0), 0),
    [allProjects]
  );

  // Real chart 1: Task Priority Distribution from backend `priorityBreakdown` (or computed from recentTasks)
  const priorityData = useMemo(() => {
    if (Array.isArray(dashRes?.priorityBreakdown) && dashRes.priorityBreakdown.length > 0) {
      return dashRes.priorityBreakdown.map((item: any) => ({
        label: String(item.priority || "Normal"),
        count: Number(item.count || 0),
      }));
    }
    const counts = { Urgent: 0, High: 0, Medium: 0, Low: 0 };
    for (const t of recentTasks) {
      const p = String(t.priority || "medium").toLowerCase();
      if (p === "urgent" || p === "critical") counts.Urgent += 1;
      else if (p === "high") counts.High += 1;
      else if (p === "low") counts.Low += 1;
      else counts.Medium += 1;
    }
    return [
      { label: "Urgent", count: counts.Urgent },
      { label: "High", count: counts.High },
      { label: "Medium", count: counts.Medium },
      { label: "Low", count: counts.Low },
    ];
  }, [dashRes?.priorityBreakdown, recentTasks]);

  const priorityChartOptions: ApexOptions = useMemo(
    () => ({
      chart: { type: "bar", height: 240, toolbar: { show: false } },
      colors: ["#e11d48", "#f59e0b", primaryHex || "#0d6efd", "#16a34a"],
      plotOptions: {
        bar: {
          distributed: true,
          columnWidth: "48%",
          borderRadius: 6,
        },
      },
      xaxis: { categories: priorityData.map((d: { label: string }) => d.label) },
      yaxis: { min: 0, forceNiceScale: true },
      legend: { show: false },
      dataLabels: { enabled: true },
    }),
    [priorityData, primaryHex]
  );

  const priorityChartSeries = useMemo(
    () => [{ name: "Tasks", data: priorityData.map((d: { count: number }) => d.count) }],
    [priorityData]
  );

  // Real chart 2: Project Completion % across top active projects
  const progressProjects = useMemo(() => allProjects.slice(0, 6), [allProjects]);

  const progressChartOptions: ApexOptions = useMemo(
    () => ({
      chart: { type: "bar", height: 240, toolbar: { show: false } },
      colors: [primaryHex || "#0d6efd"],
      plotOptions: {
        bar: {
          horizontal: true,
          barHeight: "55%",
          borderRadius: 5,
        },
      },
      xaxis: {
        categories: progressProjects.map((p) =>
          String(p.name || "Project").length > 22
            ? `${String(p.name).slice(0, 22)}...`
            : String(p.name || "Project")
        ),
        max: 100,
        labels: { formatter: (val) => `${val}%` },
      },
      dataLabels: {
        enabled: true,
        formatter: (val) => `${val}%`,
      },
    }),
    [progressProjects, primaryHex]
  );

  const progressChartSeries = useMemo(
    () => [
      {
        name: "Completion %",
        data: progressProjects.map((p) => Math.min(100, Math.max(0, Number(p.progress || 0)))),
      },
    ],
    [progressProjects]
  );

  const toggleWidget = (key: string) => {
    setHiddenWidgets((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[300px]">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }
  if (!canAccessModule("project")) {
    return <AccessDenied moduleName="Project Dashboard" requiredPermission="project.dashboard.view" />;
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Projects Executive Dashboard"
        description="Live portfolio velocity, priority distribution, milestone health, and INR budget tracking."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setWidgetDrawerOpen((v) => !v)}
              className="gap-1.5"
            >
              <Sliders className="size-3.5" /> Customize Widgets
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                refetchDash();
                refetchWs();
              }}
              className="gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${dashFetching ? "animate-spin" : ""}`} /> Refresh
            </Button>
            <Link href="/projects">
              <Button size="sm" variant="primary">
                Open Workspace
              </Button>
            </Link>
          </div>
        }
      />

      {/* Toggle Widgets Strip */}
      {widgetDrawerOpen && (
        <Card className="border border-primary/30 bg-primary/5 rounded-xl shadow-xs">
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold text-foreground">Visible Dashboard Widgets:</span>
            <div className="flex flex-wrap gap-2">
              {[
                { key: "kpis", label: "Portfolio KPIs" },
                { key: "charts", label: "Velocity & Priority Charts" },
                { key: "tasks", label: "Recent Tasks & Milestones" },
                { key: "projects_table", label: "All Projects Directory" },
              ].map((w) => {
                const active = !hiddenWidgets.includes(w.key);
                return (
                  <button
                    key={w.key}
                    type="button"
                    onClick={() => toggleWidget(w.key)}
                    className={`px-3 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {active ? "Shown: " : "Hidden: "}
                    {w.label}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      {!hiddenWidgets.includes("kpis") && (
        <LiveDataTransition
          isLoading={dashLoading && wsLoading}
          skeleton={<KpiGridSkeleton count={4} />}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <StatCard
              label="Total Projects"
              value={totalProjects}
              description={`${activeProjects} active in delivery`}
              icon={<FolderKanban className="size-5" />}
              variant="primary"
            />
            <StatCard
              label="Completed Tasks"
              value={completedTasks}
              description="Delivered across projects"
              icon={<CheckCircle2 className="size-5" />}
              variant="success"
            />
            <StatCard
              label="In Progress"
              value={inProgressTasks}
              description="Active sprints & columns"
              icon={<Layers className="size-5" />}
              variant="info"
            />
            <StatCard
              label="Overdue Tasks"
              value={overdueTasks}
              description="Needs immediate review"
              icon={<Clock className="size-5" />}
              variant="rose"
            />
            <StatCard
              label="Portfolio Budget"
              value={formatSystemAmount(totalPortfolioBudget, INR_FMT)}
              description={`Across ${allProjects.length} workspace projects`}
              icon={<IndianRupee className="size-5" />}
              variant="warning"
            />
          </div>
        </LiveDataTransition>
      )}

      {/* Real Data Charts */}
      {!hiddenWidgets.includes("charts") && (
        <LiveDataTransition
          isLoading={dashLoading && wsLoading}
          skeleton={
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ChartCardSkeleton height={240} />
              <ChartCardSkeleton height={240} />
            </div>
          }
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Task Priority Distribution</CardTitle>
                <CardDescription className="text-xs">
                  Live task breakdown grouped by priority across your workspace.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AnimatedApexChart
                  type="bar"
                  height={240}
                  options={priorityChartOptions}
                  series={priorityChartSeries}
                  isLoading={dashLoading}
                />
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Project Delivery Progress</CardTitle>
                <CardDescription className="text-xs">
                  Completion percentage across your top active projects.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {progressProjects.length === 0 ? (
                  <EmptyState
                    compact
                    appearance="filled"
                    accent="primary"
                    backdrop="floor"
                    illustration="charts"
                    title="No Project Metrics Yet"
                    description="Create a project to start tracking delivery progress."
                    className="border-0 bg-transparent my-0"
                  />
                ) : (
                  <AnimatedApexChart
                    type="bar"
                    height={240}
                    options={progressChartOptions}
                    series={progressChartSeries}
                    isLoading={wsLoading}
                  />
                )}
              </CardContent>
            </Card>
          </div>
        </LiveDataTransition>
      )}

      {/* Recent Tasks + Recent Milestones */}
      {!hiddenWidgets.includes("tasks") && (
        <LiveDataTransition
          isLoading={dashLoading}
          skeleton={
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <TableSkeleton rows={4} cols={3} />
              <TableSkeleton rows={4} cols={3} />
            </div>
          }
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">Recent &amp; Urgent Tasks</CardTitle>
                  <CardDescription className="text-xs">
                    Latest tasks synced across workspace projects.
                  </CardDescription>
                </div>
                <Link
                  href="/projects?tab=tasks&view=kanban"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Open Board
                </Link>
              </CardHeader>
              <CardContent className="space-y-2">
                {recentTasks.length === 0 ? (
                  <EmptyState
                    compact
                    appearance="filled"
                    accent="primary"
                    backdrop="floor"
                    illustration="assignments"
                    title="No Tasks Yet"
                    description="Open a project workspace to create or assign tasks."
                    className="border-0 bg-transparent my-0"
                  />
                ) : (
                  recentTasks.slice(0, 6).map((t: any) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-border/70 text-xs hover:bg-muted/30 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground truncate">{t.title}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {t.projectName || "Project"} · {String(t.priority || "medium")} ·{" "}
                          {t.assignedTo || "Unassigned"}
                        </p>
                      </div>
                      <Badge variant="soft" className="text-[10px] capitalize shrink-0">
                        {String(t.status || "todo").replace(/_/g, " ")}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">Recent Milestones</CardTitle>
                  <CardDescription className="text-xs">
                    Upcoming phase gates and deliverable sign-offs.
                  </CardDescription>
                </div>
                <Link
                  href="/milestones"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  All Milestones
                </Link>
              </CardHeader>
              <CardContent className="space-y-2">
                {recentMilestones.length === 0 ? (
                  <EmptyState
                    compact
                    appearance="filled"
                    accent="primary"
                    backdrop="floor"
                    illustration="achievements"
                    title="No Milestones Recorded"
                    description="Define milestone gates in the Milestones Hub to track deliverables."
                    className="border-0 bg-transparent my-0"
                  />
                ) : (
                  recentMilestones.slice(0, 6).map((m: any) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-border/70 text-xs hover:bg-muted/30 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Flag className="size-3.5 text-primary shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground truncate">{m.title}</p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {m.projectName || "Project"}
                            {m.dueDate
                              ? ` · Due ${new Date(m.dueDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {m.cost !== undefined && Number(m.cost) > 0 && (
                          <span className="font-mono font-semibold text-foreground">
                            {formatSystemAmount(Number(m.cost), INR_FMT)}
                          </span>
                        )}
                        <Badge
                          variant={
                            String(m.status || "").toLowerCase() === "completed" ? "success" : "soft"
                          }
                          className="text-[10px] capitalize"
                        >
                          {String(m.status || "pending").replace(/_/g, " ")}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </LiveDataTransition>
      )}

      {/* All Live Projects Directory */}
      {!hiddenWidgets.includes("projects_table") && (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">
                Active Workspace Projects ({allProjects.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Direct links into project boards, budgets, and completion tracking.
              </CardDescription>
            </div>
            <Link href="/projects">
              <Button size="xs" variant="outline">
                Manage in Workspace
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <LiveDataTransition
              isLoading={wsLoading && dashLoading}
              skeleton={<TableSkeleton rows={5} cols={6} className="border-0 rounded-none" />}
            >
              <div className="overflow-x-auto border-t border-border/60">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 border-b border-border/60 text-muted-foreground uppercase text-[11px] tracking-wider">
                    <tr>
                      <th className="p-3">Project</th>
                      <th className="p-3">Client</th>
                      <th className="p-3 w-44">Progress</th>
                      <th className="p-3 text-right">Budget (INR)</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Open</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {allProjects.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6">
                          <EmptyState
                            compact
                            appearance="filled"
                            accent="primary"
                            backdrop="floor"
                            illustration="pipelines"
                            title="No projects created yet in this workspace."
                            description="Create a project from the Projects Workspace to populate this dashboard."
                            className="my-0 border-0 rounded-none bg-transparent"
                          />
                        </td>
                      </tr>
                    ) : (
                      allProjects.slice(0, 12).map((p: any) => (
                        <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3">
                            <Link
                              href={`/project/${p.id}`}
                              className="font-semibold text-foreground hover:text-primary transition-colors flex items-center gap-2"
                            >
                              <span
                                className="size-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: p.color || "#0d6efd" }}
                              />
                              <span className="truncate">{p.name}</span>
                            </Link>
                          </td>
                          <td className="p-3 text-muted-foreground">
                            {p.clientName || "Internal"}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              <Progress value={Number(p.progress || 0)} className="h-2 flex-1" />
                              <span className="font-mono text-[11px] font-semibold w-9 text-right">
                                {Number(p.progress || 0)}%
                              </span>
                            </div>
                          </td>
                          <td className="p-3 text-right font-mono font-semibold text-foreground">
                            {p.budget ? formatSystemAmount(Number(p.budget), INR_FMT) : "—"}
                          </td>
                          <td className="p-3">
                            <Badge
                              variant={
                                ["completed", "done"].includes(String(p.status || "").toLowerCase())
                                  ? "success"
                                  : "soft"
                              }
                              className="text-[10px] capitalize"
                            >
                              {String(p.status || "active").replace(/_/g, " ")}
                            </Badge>
                          </td>
                          <td className="p-3 text-right">
                            <Link
                              href={`/project/${p.id}`}
                              className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                            >
                              Open Board
                              <ExternalLink className="size-3" />
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </LiveDataTransition>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
