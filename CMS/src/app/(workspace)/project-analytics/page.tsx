"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { ApexOptions } from "apexcharts";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/system-states/empty-state";
import { ExcelIcon, PdfIcon } from "@/components/ui/document-export-icons";
import { toast } from "sonner";
import {
  Briefcase,
  CheckCircle2,
  Clock,
  ExternalLink,
  Target,
} from "lucide-react";

interface AnalyticsProject {
  id: string;
  name: string;
  clientName: string;
  dueDate: string | null;
  status: string;
  healthStatus?: string | null;
  taskCount: number;
  doneCount: number;
  progress: number;
  budget: number;
}

const INR_FMT = {
  defaultCurrency: "INR",
  currencySymbol: "₹",
  showDecimals: false,
} as const;

function isCompletedStatus(status?: string | null): boolean {
  const s = String(status || "").toLowerCase();
  return s === "completed" || s === "done";
}

export default function ProjectAnalyticsPage() {
  const { primaryHex } = useLiveChartTheme();

  const { data: projects = [], isLoading } = useQuery<AnalyticsProject[]>({
    queryKey: ["project-analytics-list"],
    queryFn: async () => {
      const [wsRes, listRes] = await Promise.all([
        api.get<any>("/projects/workspace").catch(() => null),
        api.get<any>("/projects?limit=100").catch(() => null),
      ]);

      const wsBody = wsRes?.data || wsRes || {};
      const wsProjects: any[] = [
        ...(Array.isArray(wsBody.favorites) ? wsBody.favorites : []),
        ...(Array.isArray(wsBody.allProjects) ? wsBody.allProjects : []),
        ...(Array.isArray(wsBody.companyStuff) ? wsBody.companyStuff : []),
      ];

      const listBody = listRes?.data || listRes || {};
      const listProjects: any[] = Array.isArray(listRes)
        ? listRes
        : Array.isArray(listBody.projects)
          ? listBody.projects
          : Array.isArray(listBody.data)
            ? listBody.data
            : [];
      const allTasks: any[] = Array.isArray(listBody.tasks) ? listBody.tasks : [];

      const taskStatsByProject = new Map<string, { total: number; done: number }>();
      for (const t of allTasks) {
        const pid = String(t.projectId || "");
        if (!pid) continue;
        const cur = taskStatsByProject.get(pid) || { total: 0, done: 0 };
        cur.total += 1;
        if (isCompletedStatus(t.status)) cur.done += 1;
        taskStatsByProject.set(pid, cur);
      }

      const merged = new Map<string, AnalyticsProject>();
      const upsert = (p: any) => {
        if (!p?.id) return;
        const id = String(p.id);
        const existing = merged.get(id);
        const taskStat = taskStatsByProject.get(id);
        const taskCount = Number(
          p._count?.tasks ?? p.taskCount ?? taskStat?.total ?? existing?.taskCount ?? 0
        );
        const doneCount = Number(p.doneCount ?? taskStat?.done ?? existing?.doneCount ?? 0);
        const rawProgress =
          p.progress !== undefined && p.progress !== null
            ? Number(p.progress)
            : taskCount > 0
              ? Math.round((doneCount / taskCount) * 100)
              : existing?.progress ?? 0;

        merged.set(id, {
          id,
          name: String(p.name || existing?.name || "Untitled Project"),
          clientName: String(
            p.client?.name || p.clientName || existing?.clientName || "Internal Initiative"
          ),
          dueDate: p.dueDate || p.endDate || existing?.dueDate || null,
          status: String(p.status || existing?.status || "in_progress").toLowerCase(),
          healthStatus: p.healthStatus || existing?.healthStatus || null,
          taskCount,
          doneCount,
          progress: Math.min(100, Math.max(0, Math.round(rawProgress))),
          budget: Number(p.budget ?? existing?.budget ?? 0),
        });
      };

      listProjects.forEach(upsert);
      wsProjects.forEach(upsert);
      return Array.from(merged.values());
    },
  });

  const nowTs = Date.now();

  const metrics = useMemo(() => {
    const total = projects.length;
    const completed = projects.filter(
      (p) => isCompletedStatus(p.status) || p.progress >= 100
    ).length;
    const inProgress = total - completed;
    const overdue = projects.filter((p) => {
      if (isCompletedStatus(p.status) || p.progress >= 100) return false;
      if (!p.dueDate) return false;
      const d = new Date(p.dueDate).getTime();
      return !Number.isNaN(d) && d < nowTs;
    }).length;
    const onSchedulePct =
      total > 0 ? Math.round(((total - overdue) / total) * 100) : 0;
    const avgCompletion =
      total > 0
        ? Math.round(projects.reduce((acc, p) => acc + p.progress, 0) / total)
        : 0;
    return { total, completed, inProgress, overdue, onSchedulePct, avgCompletion };
  }, [projects, nowTs]);

  const topChartProjects = useMemo(() => projects.slice(0, 8), [projects]);

  const completionBarOptions: ApexOptions = useMemo(
    () => ({
      chart: { type: "bar", height: 250, toolbar: { show: false } },
      colors: [primaryHex || "#0d6efd"],
      plotOptions: { bar: { borderRadius: 5, columnWidth: "46%" } },
      xaxis: {
        categories: topChartProjects.map((p) =>
          p.name.length > 16 ? `${p.name.slice(0, 16)}...` : p.name
        ),
      },
      yaxis: { min: 0, max: 100, labels: { formatter: (v) => `${v}%` } },
      dataLabels: { enabled: true, formatter: (v) => `${v}%` },
    }),
    [topChartProjects, primaryHex]
  );

  const completionBarSeries = useMemo(
    () => [{ name: "Completion %", data: topChartProjects.map((p) => p.progress) }],
    [topChartProjects]
  );

  const healthDonutSeries = useMemo(() => {
    let onTrack = 0;
    let overdue = 0;
    let done = 0;
    for (const p of projects) {
      if (isCompletedStatus(p.status) || p.progress >= 100) {
        done += 1;
      } else if (p.dueDate && !Number.isNaN(new Date(p.dueDate).getTime()) && new Date(p.dueDate).getTime() < nowTs) {
        overdue += 1;
      } else {
        onTrack += 1;
      }
    }
    return [done, onTrack, overdue];
  }, [projects, nowTs]);

  const healthDonutOptions: ApexOptions = useMemo(
    () => ({
      chart: { type: "donut", height: 250 },
      labels: ["Completed", "On Schedule", "Overdue"],
      colors: ["#16a34a", primaryHex || "#0d6efd", "#e11d48"],
      legend: { position: "bottom", fontSize: "12px" },
      plotOptions: {
        pie: {
          donut: {
            size: "68%",
            labels: {
              show: true,
              total: {
                show: true,
                label: "On Schedule",
                formatter: () => `${metrics.onSchedulePct}%`,
              },
            },
          },
        },
      },
    }),
    [primaryHex, metrics.onSchedulePct]
  );

  function exportCSV() {
    if (projects.length === 0) {
      toast.error("No project analytics to export.");
      return;
    }
    const headers = [
      "Project Name",
      "Client",
      "Target Deadline",
      "Tasks",
      "Completion (%)",
      "Budget (INR)",
      "Status",
    ];
    const rows = projects.map((p) => [
      `"${p.name.replace(/"/g, '""')}"`,
      `"${p.clientName.replace(/"/g, '""')}"`,
      p.dueDate ? new Date(p.dueDate).toISOString().slice(0, 10) : "Continuous",
      p.taskCount,
      p.progress,
      p.budget,
      p.status,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `project-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Project analytics CSV exported.");
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Project Portfolio & Velocity Analytics"
        description="Real-time completion velocity, schedule adherence, task throughput, and INR budget tracking."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={exportCSV} className="gap-1.5 text-xs">
              <ExcelIcon className="size-3.5" /> Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="gap-1.5 text-xs"
            >
              <PdfIcon className="size-3.5" /> Print / PDF
            </Button>
          </div>
        }
      />

      {/* KPI Strip */}
      <LiveDataTransition isLoading={isLoading} skeleton={<KpiGridSkeleton count={4} />}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Active Portfolio"
            value={metrics.total}
            description={`${metrics.inProgress} in active delivery`}
            icon={<Briefcase className="size-5" />}
            variant="primary"
          />
          <StatCard
            label="Completed Projects"
            value={metrics.completed}
            description={`${metrics.avgCompletion}% avg completion`}
            icon={<CheckCircle2 className="size-5" />}
            variant="success"
          />
          <StatCard
            label="On-Schedule Rate"
            value={`${metrics.onSchedulePct}%`}
            description={
              metrics.overdue > 0
                ? `${metrics.overdue} past target deadline`
                : "All active projects within deadline"
            }
            icon={<Target className="size-5" />}
            variant="info"
          />
          <StatCard
            label="Overdue Projects"
            value={metrics.overdue}
            description="Past dueDate and incomplete"
            icon={<Clock className="size-5" />}
            variant="rose"
          />
        </div>
      </LiveDataTransition>

      {/* Charts Row */}
      <LiveDataTransition
        isLoading={isLoading}
        skeleton={
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7">
              <ChartCardSkeleton height={250} />
            </div>
            <div className="lg:col-span-5">
              <ChartCardSkeleton height={250} />
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Completion Velocity by Project</CardTitle>
              <CardDescription className="text-xs">
                Computed live from workspace project progress and completed tasks.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {topChartProjects.length === 0 ? (
                <EmptyState
                  compact
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  illustration="charts"
                  title="No Portfolio Data"
                  description="Create projects to view completion velocity analytics."
                  className="border-0 bg-transparent my-0"
                />
              ) : (
                <AnimatedApexChart
                  type="bar"
                  height={250}
                  options={completionBarOptions}
                  series={completionBarSeries}
                />
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Schedule Health Breakdown</CardTitle>
              <CardDescription className="text-xs">
                Live split of completed, on-schedule, and overdue initiatives.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {projects.length === 0 ? (
                <EmptyState
                  compact
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  illustration="insights"
                  title="No Schedule Metrics"
                  description="Schedule health appears once projects are tracked."
                  className="border-0 bg-transparent my-0"
                />
              ) : (
                <AnimatedApexChart
                  type="donut"
                  height={250}
                  options={healthDonutOptions}
                  series={healthDonutSeries}
                />
              )}
            </CardContent>
          </Card>
        </div>
      </LiveDataTransition>

      {/* Portfolio Table */}
      <LiveDataTransition isLoading={isLoading} skeleton={<TableSkeleton rows={6} cols={7} />}>
        <Card className="border border-border/80 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="text-[11px] uppercase tracking-wider">Project Name</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider">Client</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider">Target Deadline</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-center">Tasks</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider w-44">Schedule &amp; Completion</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-right">Budget</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-center">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {projects.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="p-6">
                      <EmptyState
                        compact
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                        illustration="charts"
                        title="No projects registered"
                        description="Create a project in the Projects Workspace to populate portfolio analytics."
                        className="my-0 border-0 rounded-none bg-transparent"
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  projects.map((p) => {
                    const completed = isCompletedStatus(p.status) || p.progress >= 100;
                    const isOverdue =
                      !completed &&
                      Boolean(p.dueDate) &&
                      !Number.isNaN(new Date(p.dueDate!).getTime()) &&
                      new Date(p.dueDate!).getTime() < nowTs;

                    return (
                      <TableRow key={p.id} className="hover:bg-muted/40 transition-colors">
                        <TableCell className="text-xs font-semibold">
                          <Link
                            href={`/project/${p.id}`}
                            className="inline-flex items-center gap-1.5 text-foreground hover:text-primary hover:underline"
                          >
                            <span>{p.name}</span>
                            <ExternalLink className="size-3 text-muted-foreground" />
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {p.clientName}
                        </TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground">
                          {p.dueDate
                            ? new Date(p.dueDate).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : "Continuous"}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="soft" className="text-[10px]">
                            {p.doneCount}/{p.taskCount} Done
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span
                                className={
                                  completed
                                    ? "font-semibold text-emerald-600"
                                    : isOverdue
                                      ? "font-semibold text-rose-600"
                                      : "font-semibold text-sky-600"
                                }
                              >
                                {completed
                                  ? "Completed"
                                  : isOverdue
                                    ? "Overdue"
                                    : "On Schedule"}
                              </span>
                              <span className="font-mono font-bold text-foreground">
                                {p.progress}%
                              </span>
                            </div>
                            <Progress value={p.progress} className="h-1.5" />
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs font-mono font-semibold">
                          {p.budget > 0 ? formatSystemAmount(p.budget, INR_FMT) : "—"}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={completed ? "success" : isOverdue ? "destructive" : "soft"}
                            className="text-[10px] capitalize"
                          >
                            {p.status.replace(/_/g, " ")}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      </LiveDataTransition>
    </div>
  );
}
