'use client';

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/system-states";

interface CapacityResource {
  employeeId: string;
  name: string;
  role: string;
  department: string;
  weeklyCapacityHours: number;
  openTaskCount: number;
  allocatedHours: number;
  loggedHours: number;
  billableHours: number;
  utilizationPct: number;
  band: "overallocated" | "optimal" | "available";
}

interface CapacityResponse {
  summary: {
    totalProjects: number;
    activeProjects: number;
    totalResources: number;
    overallocated: number;
    optimal: number;
    available: number;
  };
  resources: CapacityResource[];
}

export default function ProjectResourceCapacityPage() {
  const [bandFilter, setBandFilter] = useState("all");
  const [search, setSearch] = useState("");

  const query = useQuery<CapacityResponse>({
    queryKey: ["masterhrms-projects-capacity"],
    queryFn: async () => {
      const res: any = await api.get("/v1/masterhrms-suite/projects/capacity");
      const data = res?.data || res || {};
      return {
        summary: data.summary || {
          totalProjects: 0,
          activeProjects: 0,
          totalResources: 0,
          overallocated: 0,
          optimal: 0,
          available: 0,
        },
        resources: Array.isArray(data.resources) ? data.resources : [],
      };
    },
    staleTime: 25_000,
  });

  const summary = query.data?.summary || {
    totalProjects: 0,
    activeProjects: 0,
    totalResources: 0,
    overallocated: 0,
    optimal: 0,
    available: 0,
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data?.resources || []).filter((r) => {
      if (bandFilter !== "all" && r.band !== bandFilter) return false;
      if (q && !r.name.toLowerCase().includes(q) && !r.department.toLowerCase().includes(q) && !r.role.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [query.data?.resources, bandFilter, search]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Resource Capacity Planning"
        description="MasterHRMS workload allocation, billable utilization, and availability matrix across active project tasks and timesheets."
        actions={
          <Button type="button" size="sm" variant="outline" onClick={() => query.refetch()}>
            <i className="ph ph-arrows-clockwise mr-1.5" />
            Refresh Capacity
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active Projects</p>
              <p className="text-2xl font-bold text-foreground mt-1">
                {summary.activeProjects} <span className="text-xs font-normal text-muted-foreground">/ {summary.totalProjects}</span>
              </p>
            </div>
            <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <i className="ph-duotone ph-kanban text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Overallocated (&gt;95%)</p>
              <p className="text-2xl font-bold text-rose-600 mt-1">{summary.overallocated}</p>
            </div>
            <div className="size-10 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <i className="ph-duotone ph-fire text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Optimal (70–95%)</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{summary.optimal}</p>
            </div>
            <div className="size-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <i className="ph-duotone ph-gauge text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Available (&lt;70%)</p>
              <p className="text-2xl font-bold text-sky-600 mt-1">{summary.available}</p>
            </div>
            <div className="size-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
              <i className="ph-duotone ph-user-circle-check text-xl" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search team member, role, or department..."
              className="pl-9 h-9 text-sm"
            />
          </div>
          <div className="flex items-center gap-1.5">
            {(["all", "overallocated", "optimal", "available"] as const).map((band) => (
              <Button
                key={band}
                type="button"
                size="sm"
                variant={bandFilter === band ? "primary" : "outline"}
                onClick={() => setBandFilter(band)}
                className="capitalize"
              >
                {band}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base font-semibold">Team Workload &amp; Utilization Matrix</CardTitle>
          <Badge variant="soft">{filtered.length} Team Members</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Calculating resource allocations...</div>
          ) : filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                illustration="assignments"
                title="No matching team capacity records"
                description="Assign tasks and timesheets to active employees to visualize workload distribution and utilization bands."
              />
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-border/80">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Member</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Department</th>
                    <th className="bg-muted/50 text-center text-[11px] uppercase tracking-wider text-muted-foreground p-3">Open Tasks</th>
                    <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Allocated / Cap</th>
                    <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Logged / Billable</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3 min-w-[200px]">Utilization</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Band</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filtered.map((r) => {
                    const barColor =
                      r.band === "overallocated"
                        ? "bg-rose-500"
                        : r.band === "optimal"
                          ? "bg-emerald-500"
                          : "bg-sky-500";
                    return (
                      <tr key={r.employeeId} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3">
                          <div className="font-medium text-foreground">{r.name}</div>
                          <div className="text-xs text-muted-foreground">{r.role}</div>
                        </td>
                        <td className="p-3 text-muted-foreground">{r.department}</td>
                        <td className="p-3 text-center font-medium text-foreground">{r.openTaskCount}</td>
                        <td className="p-3 text-right text-foreground">
                          <span className="font-semibold">{r.allocatedHours}h</span>
                          <span className="text-muted-foreground"> / {r.weeklyCapacityHours}h</span>
                        </td>
                        <td className="p-3 text-right text-foreground">
                          <span>{r.loggedHours}h</span>
                          <span className="text-xs text-emerald-600 ml-1">({r.billableHours}h bill.)</span>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                              <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(100, r.utilizationPct)}%` }} />
                            </div>
                            <span className="text-xs font-semibold w-10 text-right">{r.utilizationPct}%</span>
                          </div>
                        </td>
                        <td className="p-3">
                          <Badge
                            variant={
                              r.band === "overallocated"
                                ? "destructive"
                                : r.band === "optimal"
                                  ? "success"
                                  : "info"
                            }
                            className="capitalize"
                          >
                            {r.band}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
