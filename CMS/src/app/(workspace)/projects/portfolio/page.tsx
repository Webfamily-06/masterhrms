"use client";

import React, { Suspense, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { useRootPrimaryHex } from "@/components/humanizen/hz-ui";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { EmptyState } from "@/components/system-states/empty-state";
import { ExcelIcon } from "@/components/ui/document-export-icons";

const ReactApexChart = dynamic(() => import("react-apexcharts"), { ssr: false });

const HEALTH_BADGE: Record<string, { label: string; cls: string }> = {
  on_track: { label: "On Track", cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" },
  at_risk: { label: "At Risk", cls: "bg-amber-500/10 text-amber-600 border-amber-500/20" },
  off_track: { label: "Off Track", cls: "bg-rose-500/10 text-rose-600 border-rose-500/20" },
};

export default function ProjectPortfolioPage() {
  const queryClient = useQueryClient();
  const primaryHex = useRootPrimaryHex();
  const [search, setSearch] = useState("");
  const [healthFilter, setHealthFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editClientName, setEditClientName] = useState("");
  const [editPriority, setEditPriority] = useState("medium");
  const [editStartDate, setEditStartDate] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [editBudget, setEditBudget] = useState("");
  const [editRate, setEditRate] = useState("");
  const [editSummary, setEditSummary] = useState("");

  const { data, isLoading } = useQuery<any>({
    queryKey: ["projects-portfolio-summary"],
    queryFn: async () => {
      const res: any = await api.get("/projects/portfolio/summary");
      return res?.data || res || {};
    },
  });

  const updateHealthMutation = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: any }) =>
      api.patch(`/projects/${id}/health`, patch),
    onSuccess: () => {
      toast.success("Portfolio project updated & synced");
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: ["projects-portfolio-summary"] });
      queryClient.invalidateQueries({ queryKey: ["projects-workspace-directory"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Update failed"),
  });

  const kpis = data?.kpis || {
    activeProjects: 0,
    onTrack: 0,
    atRisk: 0,
    offTrack: 0,
    totalBudget: 0,
    totalLaborCost: 0,
    totalBilledRevenue: 0,
  };
  const allProjects: any[] = Array.isArray(data?.projects) ? data.projects : [];

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allProjects.filter((p) => {
      if (healthFilter !== "all" && p.healthStatus !== healthFilter) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (q && !String(p.name || "").toLowerCase().includes(q) && !String(p.clientName || "").toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allProjects, search, healthFilter, statusFilter]);

  const handleExportPortfolioCsv = () => {
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = [
      "Project Name",
      "Client",
      "Status",
      "Priority",
      "RAG Health",
      "Start Date",
      "Due Date",
      "Progress %",
      "Est Hours",
      "Logged Hours",
      "Budget",
      "Labor Cost",
      "Billed Revenue",
    ];
    const rows = filteredProjects.map((p) => [
      esc(p.name),
      esc(p.clientName || "Internal"),
      esc(p.status),
      esc(p.priority),
      esc(p.healthStatus),
      esc(p.startDate || ""),
      esc(p.dueDate || ""),
      `${p.progress}%`,
      p.estimatedHours,
      p.loggedHours,
      p.budget,
      p.laborCost,
      p.billedRevenue,
    ]);
    const csv = "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.style.display = "none";
    a.download = `projects-portfolio-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1500);
    toast.success(`Exported ${filteredProjects.length} project(s)`);
  };

  const financialChart = useMemo(() => {
    const top = filteredProjects.slice(0, 8);
    return {
      series: [
        { name: "Budget", data: top.map((p) => Number(p.budget || 0)) },
        { name: "Labor Cost", data: top.map((p) => Number(p.laborCost || 0)) },
        { name: "Billed Revenue", data: top.map((p) => Number(p.billedRevenue || 0)) },
      ],
      options: {
        chart: { toolbar: { show: false }, fontFamily: "inherit" },
        colors: [primaryHex, "#f59e0b", "#16a34a"],
        plotOptions: { bar: { borderRadius: 4, columnWidth: "52%" } },
        xaxis: { categories: top.map((p) => p.name.slice(0, 16)) },
        legend: { position: "top" as const },
      },
    };
  }, [filteredProjects, primaryHex]);

  const healthDonut = useMemo(
    () => ({
      series: [kpis.onTrack || 0, kpis.atRisk || 0, kpis.offTrack || 0],
      options: {
        labels: ["On Track", "At Risk", "Off Track"],
        colors: ["#16a34a", "#f59e0b", "#e11d48"],
        legend: { position: "bottom" as const },
      },
    }),
    [kpis]
  );

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Project Portfolio & Financial Health"
        description="Executive health tracking, budget burn vs timesheet labor costs, and billed milestone revenue across active projects."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button type="button" variant="outline" size="sm" onClick={handleExportPortfolioCsv} className="gap-1.5">
              <ExcelIcon className="size-3.5" />
              Export CSV
            </Button>
            <Link href="/projects/workload">
              <Button variant="outline" size="sm" className="gap-1.5">
                <i className="ph ph-users-three" />
                Team Workload
              </Button>
            </Link>
            <Link href="/projects">
              <Button variant="primary" size="sm" className="gap-1.5">
                <i className="ph ph-kanban" />
                Open Workspace
              </Button>
            </Link>
          </div>
        }
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active Projects</p>
              <p className="text-2xl font-bold mt-1">{kpis.activeProjects}</p>
              <p className="text-[11px] text-emerald-600 mt-0.5">{kpis.onTrack} On Track &bull; {kpis.atRisk} At Risk</p>
            </div>
            <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <i className="ph ph-briefcase text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Allocated Budget</p>
              <p className="text-2xl font-bold mt-1">${Number(kpis.totalBudget || 0).toLocaleString()}</p>
            </div>
            <div className="size-10 rounded-xl bg-sky-500/10 text-sky-600 flex items-center justify-center">
              <i className="ph ph-wallet text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Timesheet Labor Burn</p>
              <p className="text-2xl font-bold mt-1 text-amber-600">${Number(kpis.totalLaborCost || 0).toLocaleString()}</p>
            </div>
            <div className="size-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <i className="ph ph-timer text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Billed Milestones</p>
              <p className="text-2xl font-bold mt-1 text-emerald-600">${Number(kpis.totalBilledRevenue || 0).toLocaleString()}</p>
            </div>
            <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <i className="ph ph-receipt text-xl" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-8 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Budget vs Labor Cost vs Milestone Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<div className="h-[260px] flex items-center justify-center text-xs text-muted-foreground">Loading telemetry...</div>}>
              <ReactApexChart options={financialChart.options} series={financialChart.series} type="bar" height={260} />
            </Suspense>
          </CardContent>
        </Card>
        <Card className="lg:col-span-4 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Delivery Health Mix</CardTitle>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<div className="h-[260px] flex items-center justify-center text-xs text-muted-foreground">Loading chart...</div>}>
              <ReactApexChart options={healthDonut.options} series={healthDonut.series} type="donut" height={260} />
            </Suspense>
          </CardContent>
        </Card>
      </div>

      {/* Portfolio Matrix Table */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CardTitle className="text-base font-semibold">Executive Health &amp; Budget Ledger ({filteredProjects.length})</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search project or client..."
                className="h-8 pl-8 w-52 text-xs"
              />
            </div>
            <select
              value={healthFilter}
              onChange={(e) => setHealthFilter(e.target.value)}
              className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs"
            >
              <option value="all">All Health States</option>
              <option value="on_track">On Track</option>
              <option value="at_risk">At Risk</option>
              <option value="off_track">Off Track</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="in_progress">In Progress</option>
              <option value="active">Active</option>
              <option value="on_hold">On Hold</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto border border-border/80 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="p-3">Project &amp; Client</th>
                  <th className="p-3">Status &amp; Due Date</th>
                  <th className="p-3">RAG Health</th>
                  <th className="p-3">Progress</th>
                  <th className="p-3">Hours (Est / Log)</th>
                  <th className="p-3">Budget / Labor Burn</th>
                  <th className="p-3">Billed</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {isLoading ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-muted-foreground">Loading portfolio telemetry...</td>
                  </tr>
                ) : filteredProjects.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-muted-foreground"><EmptyState compact title="No matching projects found." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                  </tr>
                ) : (
                  filteredProjects.map((p) => {
                    const hb = HEALTH_BADGE[p.healthStatus] || HEALTH_BADGE.on_track;
                    const isEditing = editingId === p.id;
                    return (
                      <React.Fragment key={p.id}>
                        <tr className="hover:bg-muted/40 transition-colors">
                          <td className="p-3">
                            <Link href={`/projects?project=${p.id}`} className="font-semibold text-primary hover:underline block">
                              {p.name}
                            </Link>
                            <span className="text-[11px] text-muted-foreground">{p.clientName || "Internal Project"}</span>
                          </td>
                          <td className="p-3">
                            <select
                              value={p.status || "in_progress"}
                              onChange={(e) =>
                                updateHealthMutation.mutate({ id: p.id, patch: { status: e.target.value } })
                              }
                              className="h-7 rounded-md border border-border bg-card px-2 text-[11px] font-medium"
                            >
                              <option value="in_progress">In Progress</option>
                              <option value="active">Active</option>
                              <option value="on_hold">On Hold</option>
                              <option value="completed">Completed</option>
                            </select>
                            <div className="text-[10px] text-muted-foreground mt-1">
                              {p.dueDate ? `Due ${p.dueDate}` : "No due date"}
                            </div>
                          </td>
                          <td className="p-3">
                            <select
                              value={p.healthStatus}
                              onChange={(e) =>
                                updateHealthMutation.mutate({ id: p.id, patch: { healthStatus: e.target.value } })
                              }
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border cursor-pointer ${hb.cls}`}
                            >
                              <option value="on_track">On Track</option>
                              <option value="at_risk">At Risk</option>
                              <option value="off_track">Off Track</option>
                            </select>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              <div className="w-20 h-1.5 rounded-full bg-muted overflow-hidden">
                                <div className="h-full bg-primary rounded-full" style={{ width: `${p.progress}%` }} />
                              </div>
                              <span className="font-medium">{p.progress}%</span>
                            </div>
                            <span className="text-[10px] text-muted-foreground">
                              {p.doneTasks}/{p.totalTasks} done {p.overdueTasks > 0 ? `(${p.overdueTasks} overdue)` : ""}
                            </span>
                          </td>
                          <td className="p-3">
                            {p.estimatedHours}h / <span className="font-semibold">{p.loggedHours}h</span>
                          </td>
                          <td className="p-3">
                            <div className="font-semibold">
                              ${p.laborCost.toLocaleString()} / ${p.budget.toLocaleString()}
                            </div>
                            <span className="text-[10px] text-muted-foreground">{p.budgetUtilizationPct}% utilized (${p.hourlyRate}/hr)</span>
                          </td>
                          <td className="p-3 font-semibold text-emerald-600">${p.billedRevenue.toLocaleString()}</td>
                          <td className="p-3 text-right">
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => {
                                if (isEditing) setEditingId(null);
                                else {
                                  setEditingId(p.id);
                                  setEditClientName(p.clientName || "");
                                  setEditPriority(p.priority || "medium");
                                  setEditStartDate(p.startDate || "");
                                  setEditDueDate(p.dueDate || "");
                                  setEditBudget(String(p.budget || 0));
                                  setEditRate(String(p.hourlyRate || 50));
                                  setEditSummary(p.healthSummary || "");
                                }
                              }}
                            >
                              {isEditing ? "Close" : "Edit Details"}
                            </Button>
                          </td>
                        </tr>
                        {isEditing && (
                          <tr className="bg-muted/30">
                            <td colSpan={8} className="p-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                <div className="space-y-1">
                                  <label className="text-[10px] font-semibold uppercase text-muted-foreground">Client / Owner</label>
                                  <Input
                                    value={editClientName}
                                    onChange={(e) => setEditClientName(e.target.value)}
                                    placeholder="Client name..."
                                    className="h-8 text-xs bg-card"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-semibold uppercase text-muted-foreground">Priority</label>
                                  <select
                                    value={editPriority}
                                    onChange={(e) => setEditPriority(e.target.value)}
                                    className="w-full h-8 rounded-md border border-border bg-card px-2 text-xs"
                                  >
                                    <option value="low">Low</option>
                                    <option value="medium">Medium</option>
                                    <option value="high">High</option>
                                    <option value="critical">Critical</option>
                                  </select>
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-semibold uppercase text-muted-foreground">Start Date</label>
                                  <Input
                                    type="date"
                                    value={editStartDate}
                                    onChange={(e) => setEditStartDate(e.target.value)}
                                    className="h-8 text-xs bg-card"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-semibold uppercase text-muted-foreground">Due Date (Calendar Sync)</label>
                                  <Input
                                    type="date"
                                    value={editDueDate}
                                    onChange={(e) => setEditDueDate(e.target.value)}
                                    className="h-8 text-xs bg-card"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-semibold uppercase text-muted-foreground">Allocated Budget ($)</label>
                                  <Input
                                    type="number"
                                    value={editBudget}
                                    onChange={(e) => setEditBudget(e.target.value)}
                                    className="h-8 text-xs bg-card"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-semibold uppercase text-muted-foreground">Hourly Rate ($/hr)</label>
                                  <Input
                                    type="number"
                                    value={editRate}
                                    onChange={(e) => setEditRate(e.target.value)}
                                    className="h-8 text-xs bg-card"
                                  />
                                </div>
                                <div className="sm:col-span-2 flex items-end gap-2">
                                  <div className="flex-1 space-y-1">
                                    <label className="text-[10px] font-semibold uppercase text-muted-foreground">Executive Health Summary</label>
                                    <Input
                                      value={editSummary}
                                      onChange={(e) => setEditSummary(e.target.value)}
                                      placeholder="Status notes or blockers..."
                                      className="h-8 text-xs bg-card"
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="primary"
                                    disabled={updateHealthMutation.isPending}
                                    onClick={() =>
                                      updateHealthMutation.mutate({
                                        id: p.id,
                                        patch: {
                                          clientName: editClientName,
                                          priority: editPriority,
                                          startDate: editStartDate || null,
                                          dueDate: editDueDate || null,
                                          budget: Number(editBudget || 0),
                                          hourlyRate: Number(editRate || 0),
                                          healthSummary: editSummary,
                                        },
                                      })
                                    }
                                    className="h-8 text-xs"
                                  >
                                    Save Changes
                                  </Button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
