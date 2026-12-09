"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { EmptyState } from "@/components/system-states/empty-state";

const STATUS_STYLE: Record<string, { label: string; badge: string; bar: string }> = {
  overloaded: {
    label: "Overloaded",
    badge: "bg-rose-500/10 text-rose-600 border-rose-500/20",
    bar: "bg-rose-600",
  },
  optimal: {
    label: "Optimal",
    badge: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    bar: "bg-emerald-600",
  },
  available: {
    label: "Available",
    badge: "bg-sky-500/10 text-sky-600 border-sky-500/20",
    bar: "bg-primary",
  },
  on_leave: {
    label: "On Leave",
    badge: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    bar: "bg-amber-500",
  },
};

export default function ProjectWorkloadPage() {
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [selectedDept, setSelectedDept] = useState("all");
  const [selectedCapacityStatus, setSelectedCapacityStatus] = useState("all");
  const [searchEmployee, setSearchEmployee] = useState("");

  const targetWeekStart = useMemo(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + weekOffset * 7);
    return dt.toISOString().slice(0, 10);
  }, [weekOffset]);

  const { data, isLoading } = useQuery<any>({
    queryKey: ["projects-workload-matrix", targetWeekStart, selectedProjectId],
    queryFn: async () => {
      const qs = new URLSearchParams({ weekStart: targetWeekStart });
      if (selectedProjectId) qs.set("projectId", selectedProjectId);
      const res: any = await api.get(`/projects/workload/matrix?${qs.toString()}`);
      return res?.data || res || {};
    },
  });

  const summary = data?.summary || { totalMembers: 0, overloadedCount: 0, onLeaveCount: 0, availableCount: 0 };
  const allMembers: any[] = Array.isArray(data?.members) ? data.members : [];
  const holidays: any[] = Array.isArray(data?.holidays) ? data.holidays : [];
  const activeProjects: any[] = Array.isArray(data?.projects) ? data.projects : [];
  const departments: string[] = Array.isArray(data?.departments) ? data.departments : [];

  const filteredMembers = useMemo(() => {
    const q = searchEmployee.trim().toLowerCase();
    return allMembers.filter((m) => {
      if (selectedDept !== "all" && m.department !== selectedDept) return false;
      if (selectedCapacityStatus !== "all" && m.status !== selectedCapacityStatus) return false;
      if (
        q &&
        !String(m.name || "").toLowerCase().includes(q) &&
        !String(m.email || "").toLowerCase().includes(q) &&
        !String(m.position || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allMembers, selectedDept, selectedCapacityStatus, searchEmployee]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Team Workload & HRMS Capacity Planner"
        description="Live weekly utilization combining assigned project hours, logged timesheets, approved HRMS leaves, and company holidays."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button type="button" variant="outline" size="sm" onClick={() => setWeekOffset((w) => w - 1)}>
              <ChevronLeft className="size-4" />
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setWeekOffset(0)}>
              {data?.weekStart ? `${data.weekStart} to ${data.weekEnd}` : "Current Week"}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setWeekOffset((w) => w + 1)}>
              <ChevronRight className="size-4" />
            </Button>
            <Link href="/projects/portfolio">
              <Button variant="outline" size="sm" className="gap-1.5">
                <i className="ph ph-chart-bar" />
                Portfolio
              </Button>
            </Link>
            <Link href="/projects">
              <Button variant="primary" size="sm" className="gap-1.5">
                <i className="ph ph-kanban" />
                Back to Projects
              </Button>
            </Link>
          </div>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Active Organization Staff</p>
            <p className="text-2xl font-bold mt-1">{summary.totalMembers}</p>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Overallocated (&gt;100%)</p>
            <p className="text-2xl font-bold mt-1 text-rose-600">{summary.overloadedCount}</p>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">On Approved HRMS Leave</p>
            <p className="text-2xl font-bold mt-1 text-amber-600">{summary.onLeaveCount}</p>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Available for Rebalancing</p>
            <p className="text-2xl font-bold mt-1 text-emerald-600">{summary.availableCount}</p>
          </CardContent>
        </Card>
      </div>

      {holidays.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl border border-amber-500/20 bg-amber-500/10 text-xs text-amber-700">
          <i className="ph ph-calendar-star text-base" />
          <span className="font-semibold">Company Holidays this Week:</span>
          {holidays.map((h) => (
            <Badge key={h.id} variant="outline" className="bg-card text-amber-700 border-amber-500/30">
              {h.name} ({h.date})
            </Badge>
          ))}
        </div>
      )}

      {/* Workload Heatmap Table */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <CardTitle className="text-base font-semibold">Capacity vs Assigned Tasks ({filteredMembers.length})</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
              <Input
                value={searchEmployee}
                onChange={(e) => setSearchEmployee(e.target.value)}
                placeholder="Search employee or role..."
                className="h-8 pl-8 w-48 text-xs"
              />
            </div>
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs max-w-[210px]"
            >
              <option value="">All Active Projects ({activeProjects.length})</option>
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={selectedCapacityStatus}
              onChange={(e) => setSelectedCapacityStatus(e.target.value)}
              className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs"
            >
              <option value="all">All Capacity</option>
              <option value="overloaded">Overloaded</option>
              <option value="optimal">Optimal</option>
              <option value="available">Available</option>
              <option value="on_leave">On Leave</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto border border-border/80 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="p-3">Employee</th>
                  <th className="p-3">Department</th>
                  <th className="p-3">HR Leave Deduction</th>
                  <th className="p-3">Weekly Utilization</th>
                  <th className="p-3">Logged Hrs</th>
                  <th className="p-3">Active Tasks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground">Computing HR + Project capacity...</td>
                  </tr>
                ) : filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground"><EmptyState compact title="No matching organization employees found." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                  </tr>
                ) : (
                  filteredMembers.map((m) => {
                    const st = STATUS_STYLE[m.status] || STATUS_STYLE.available;
                    const initials = String(m.name || "M")
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p: string) => p[0])
                      .join("")
                      .toUpperCase();
                    return (
                      <tr key={m.employeeId} className="hover:bg-muted/40 transition-colors align-top">
                        <td className="p-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar className="size-8">
                              {m.avatarUrl && <AvatarImage src={m.avatarUrl} alt={m.name} />}
                              <AvatarFallback className="text-[10px] font-semibold bg-primary/10 text-primary">
                                {initials}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="font-semibold text-foreground">{m.name}</div>
                              <div className="text-[11px] text-muted-foreground">{m.position}</div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3 text-muted-foreground">{m.department}</td>
                        <td className="p-3">
                          {m.leaveDays > 0 ? (
                            <div className="space-y-1">
                              <Badge variant="outline" className="bg-amber-500/10 text-amber-700 border-amber-500/20">
                                {m.leaveDays}d Approved Leave
                              </Badge>
                              {m.leaves.map((l: any, idx: number) => (
                                <div key={idx} className="text-[10px] text-muted-foreground">
                                  {l.label}: {l.startDate} to {l.endDate}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Full Availability ({m.availableCapacity}h)</span>
                          )}
                        </td>
                        <td className="p-3 min-w-[200px]">
                          <div className="flex items-center justify-between mb-1">
                            <Badge variant="outline" className={st.badge}>
                              {st.label} ({m.utilizationPct}%)
                            </Badge>
                            <span className="text-[11px] font-medium">
                              {m.committedHours}h / {m.availableCapacity}h
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                            <div
                              className={`h-full rounded-full ${st.bar}`}
                              style={{ width: `${Math.min(100, m.utilizationPct)}%` }}
                            />
                          </div>
                        </td>
                        <td className="p-3 font-semibold">{m.loggedHours}h</td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1">
                            {m.tasks.length === 0 ? (
                              <span className="text-muted-foreground">No open tasks</span>
                            ) : (
                              m.tasks.map((t: any) => (
                                <Link
                                  key={t.id}
                                  href={`/projects?project=${t.projectId}&tab=tasks`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted/60 border border-border/70 text-[11px] hover:border-primary"
                                >
                                  <span className="font-mono text-primary">{t.taskKey}</span>
                                  <span className="truncate max-w-[140px]">{t.title}</span>
                                </Link>
                              ))
                            )}
                          </div>
                        </td>
                      </tr>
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
