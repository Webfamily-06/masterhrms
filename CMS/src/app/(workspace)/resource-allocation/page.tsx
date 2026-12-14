"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  KpiGridSkeleton,
  LiveDataTransition,
  TableSkeleton,
} from "@/components/ui/skeleton";
import { EmptyState } from "@/components/system-states/empty-state";
import { ExcelIcon, PdfIcon } from "@/components/ui/document-export-icons";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  RefreshCw,
  Scale,
  Search,
  Users,
} from "lucide-react";

interface WorkloadRow {
  employeeId: string;
  employeeCode?: string | null;
  employeeName: string;
  department?: string | null;
  assignedTasksCount: number;
  openTasksCount: number;
  completedTasksCount: number;
  loggedHours: number;
  standardCapacityHours: number;
  utilizationRate: number;
  isOverAllocated: boolean;
}

interface RebalanceSuggestion {
  fromEmployeeId: string;
  fromEmployeeName: string;
  fromUtilizationRate: number;
  toEmployeeId: string;
  toEmployeeName: string;
  toUtilizationRate: number;
  suggestedHoursToShift: number;
  department?: string | null;
}

function getUtilizationStatus(row: WorkloadRow) {
  if (row.isOverAllocated || row.utilizationRate > 100) {
    return (
      <Badge variant="destructive" className="text-[10px]">
        Over-Allocated
      </Badge>
    );
  }
  if (row.utilizationRate >= 60) {
    return (
      <Badge variant="success" className="text-[10px]">
        Optimal
      </Badge>
    );
  }
  if (row.utilizationRate > 0) {
    return (
      <Badge variant="info" className="text-[10px]">
        Available Capacity
      </Badge>
    );
  }
  return (
    <Badge variant="soft" className="text-[10px]">
      Unallocated
    </Badge>
  );
}

export default function ResourceAllocationPage() {
  const [search, setSearch] = useState("");

  const {
    data: summary,
    isLoading: summaryLoading,
    isFetching: summaryFetching,
    refetch: refetchSummary,
  } = useQuery<{
    totalEmployees: number;
    totalAssignedTasks: number;
    totalLoggedHours: number;
    overAllocatedCount: number;
    averageUtilizationRate: number;
    workloads: WorkloadRow[];
  }>({
    queryKey: ["resource-workload-summary"],
    queryFn: async () => {
      const res: any = await api.get("/team-workload/summary");
      const raw = res?.summary || res?.data?.summary || res?.data || res || {};
      const workloads: WorkloadRow[] = Array.isArray(raw.workloads)
        ? raw.workloads.map((w: any) => ({
            employeeId: String(w.employeeId || w.id || ""),
            employeeCode: w.employeeCode || null,
            employeeName: String(w.employeeName || w.name || "Team Member"),
            department: w.department || "Unassigned",
            assignedTasksCount: Number(w.assignedTasksCount ?? 0),
            openTasksCount: Number(w.openTasksCount ?? 0),
            completedTasksCount: Number(w.completedTasksCount ?? 0),
            loggedHours: Number(w.loggedHours ?? 0),
            standardCapacityHours: Number(w.standardCapacityHours ?? 40),
            utilizationRate: Number(w.utilizationRate ?? 0),
            isOverAllocated: Boolean(w.isOverAllocated),
          }))
        : [];
      return {
        totalEmployees: Number(raw.totalEmployees ?? workloads.length),
        totalAssignedTasks: Number(raw.totalAssignedTasks ?? 0),
        totalLoggedHours: Number(raw.totalLoggedHours ?? 0),
        overAllocatedCount: Number(raw.overAllocatedCount ?? 0),
        averageUtilizationRate: Number(raw.averageUtilizationRate ?? 0),
        workloads,
      };
    },
  });

  const {
    data: rebalanceData,
    isLoading: rebalanceLoading,
    refetch: refetchRebalance,
  } = useQuery<{
    weekStartDate?: string;
    weekEndDate?: string;
    overloadedCount: number;
    underutilizedCount: number;
    suggestions: RebalanceSuggestion[];
  }>({
    queryKey: ["resource-workload-rebalance"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/team-workload/rebalance");
        const rb = res?.rebalance || res?.data?.rebalance || res?.data || res || {};
        const suggestions = Array.isArray(res?.suggestions)
          ? res.suggestions
          : Array.isArray(rb.suggestions)
            ? rb.suggestions
            : [];
        return {
          weekStartDate: rb.weekStartDate,
          weekEndDate: rb.weekEndDate,
          overloadedCount: Number(rb.overloadedCount ?? 0),
          underutilizedCount: Number(rb.underutilizedCount ?? 0),
          suggestions,
        };
      } catch {
        return { overloadedCount: 0, underutilizedCount: 0, suggestions: [] };
      }
    },
  });

  const workloads = summary?.workloads || [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workloads;
    return workloads.filter(
      (w) =>
        w.employeeName.toLowerCase().includes(q) ||
        String(w.department || "").toLowerCase().includes(q) ||
        String(w.employeeCode || "").toLowerCase().includes(q)
    );
  }, [workloads, search]);

  function exportCSV() {
    if (filtered.length === 0) {
      toast.error("No allocation rows to export.");
      return;
    }
    const headers = [
      "Employee",
      "Code",
      "Department",
      "Open Tasks",
      "Completed Tasks",
      "Logged Hours",
      "Capacity Hours",
      "Utilization (%)",
      "Over-Allocated",
    ];
    const rows = filtered.map((w) => [
      `"${w.employeeName.replace(/"/g, '""')}"`,
      w.employeeCode || "",
      `"${String(w.department || "").replace(/"/g, '""')}"`,
      w.openTasksCount,
      w.completedTasksCount,
      w.loggedHours,
      w.standardCapacityHours,
      w.utilizationRate,
      w.isOverAllocated ? "Yes" : "No",
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `resource-allocation-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Resource allocation CSV exported.");
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Resource & Staff Allocation"
        description="Live workload distribution, utilization metrics, and automated department rebalancing recommendations."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                refetchSummary();
                refetchRebalance();
              }}
              className="gap-1.5 text-xs"
            >
              <RefreshCw className={`size-3.5 ${summaryFetching ? "animate-spin" : ""}`} /> Refresh
            </Button>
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

      {/* KPI Summary */}
      <LiveDataTransition isLoading={summaryLoading} skeleton={<KpiGridSkeleton count={4} />}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Active Team Members"
            value={summary?.totalEmployees ?? 0}
            description={`${summary?.totalAssignedTasks ?? 0} assigned project tasks`}
            icon={<Users className="size-5" />}
            variant="primary"
          />
          <StatCard
            label="Average Utilization"
            value={`${summary?.averageUtilizationRate ?? 0}%`}
            description="Against 40h standard weekly capacity"
            icon={<CheckCircle2 className="size-5" />}
            variant="success"
          />
          <StatCard
            label="Total Logged Hours"
            value={`${summary?.totalLoggedHours ?? 0} hrs`}
            description="Synced from project timesheets"
            icon={<Clock className="size-5" />}
            variant="info"
          />
          <StatCard
            label="Over-Allocated Staff"
            value={summary?.overAllocatedCount ?? 0}
            description="Exceeding capacity threshold"
            icon={<AlertTriangle className="size-5" />}
            variant="rose"
          />
        </div>
      </LiveDataTransition>

      {/* Automated Rebalance Suggestions Card */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-2 flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Scale className="size-4 text-primary" />
              Rebalance Suggestions
            </CardTitle>
            <CardDescription className="text-xs">
              Smart pairings shifting hours from over-allocated (&gt;100%) to available (&lt;75%) peers in the same department.
              {rebalanceData?.weekStartDate && rebalanceData?.weekEndDate
                ? ` Window: ${rebalanceData.weekStartDate} to ${rebalanceData.weekEndDate}.`
                : ""}
            </CardDescription>
          </div>
          <Badge variant="soft" className="text-[11px] shrink-0">
            {rebalanceData?.suggestions.length ?? 0} recommendations
          </Badge>
        </CardHeader>
        <CardContent className="pt-2">
          <LiveDataTransition
            isLoading={rebalanceLoading}
            skeleton={<TableSkeleton rows={2} cols={4} />}
          >
            {!rebalanceData || rebalanceData.suggestions.length === 0 ? (
              <div className="rounded-lg border border-border/60 bg-muted/25 px-4 py-3 text-xs text-muted-foreground flex items-center gap-2">
                <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                <span>
                  Team workload is balanced across departments — no overload shifts recommended for the current week.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {rebalanceData.suggestions.map((s, idx) => (
                  <div
                    key={`${s.fromEmployeeId}-${s.toEmployeeId}-${idx}`}
                    className="rounded-xl border border-border/80 bg-background/60 p-3.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-foreground">{s.fromEmployeeName}</span>
                        <Badge variant="destructive" className="text-[10px]">
                          {s.fromUtilizationRate}%
                        </Badge>
                        <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
                        <span className="font-semibold text-foreground">{s.toEmployeeName}</span>
                        <Badge variant="success" className="text-[10px]">
                          {s.toUtilizationRate}%
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Department: {s.department || "General"}
                      </p>
                    </div>
                    <Badge variant="warning" className="font-mono text-xs shrink-0">
                      Shift {s.suggestedHoursToShift}h
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </LiveDataTransition>
        </CardContent>
      </Card>

      {/* Allocation Table */}
      <Card className="border border-border/80 rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-border/60 flex items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee name, code, or department..."
              className="pl-9 h-9 text-xs"
            />
          </div>
          <span className="text-xs text-muted-foreground hidden sm:inline">
            Showing {filtered.length} of {workloads.length} staff members
          </span>
        </div>

        <LiveDataTransition
          isLoading={summaryLoading}
          skeleton={<TableSkeleton rows={6} cols={6} className="border-0 rounded-none" />}
        >
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="text-[11px] uppercase tracking-wider">Team Member</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider">Department</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-center">Open / Total Tasks</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-right">Logged / Capacity</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider w-44">Utilization</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-center">Workload Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="p-6">
                      <EmptyState
                        compact
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                        illustration="teams"
                        title="No team members loaded"
                        description="Active employees with project tasks or timesheets will appear here."
                        className="my-0 border-0 rounded-none bg-transparent"
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((e) => (
                    <TableRow key={e.employeeId} className="hover:bg-muted/40 transition-colors">
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <div className="size-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs uppercase shrink-0">
                            {e.employeeName.slice(0, 2)}
                          </div>
                          <div>
                            <div className="font-semibold text-xs text-foreground">
                              {e.employeeName}
                            </div>
                            {e.employeeCode && (
                              <div className="text-[10px] font-mono text-muted-foreground">
                                {e.employeeCode}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {e.department || "Unassigned"}
                      </TableCell>
                      <TableCell className="text-center text-xs font-mono">
                        <span className="font-bold text-foreground">{e.openTasksCount}</span>
                        <span className="text-muted-foreground"> / {e.assignedTasksCount}</span>
                      </TableCell>
                      <TableCell className="text-right text-xs font-mono">
                        <span className="font-bold text-foreground">{e.loggedHours}h</span>
                        <span className="text-muted-foreground"> / {e.standardCapacityHours}h</span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress
                            value={Math.min(100, Math.max(0, e.utilizationRate))}
                            className="h-2 flex-1"
                          />
                          <span className="font-mono text-[11px] font-bold w-10 text-right">
                            {e.utilizationRate}%
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-center">{getUtilizationStatus(e)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </LiveDataTransition>
      </Card>
    </div>
  );
}
