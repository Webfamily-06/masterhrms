'use client';

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowUpRight,
  Building2,
  Download,
  TrendingDown,
  UserMinus,
  Users,
} from "lucide-react";

function isVoluntaryExit(exit: any): boolean {
  const t = String(exit?.exitType || "").toLowerCase();
  return t === "resignation" || t === "voluntary" || t === "retirement";
}

function escapeCsv(val: any): string {
  let str = val === null || val === undefined ? "" : String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export default function HrAttritionReportPage() {
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [deptFilter, setDeptFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  const { data: exitsRaw = [], isLoading: exitsLoading } = useQuery<any[]>({
    queryKey: ["hr-report-attrition-exits"],
    queryFn: async () => {
      const res: any = await api.get("/hr/lifecycle/exits");
      const list = res?.data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  // Paginate employee roster cleanly (parsePaginationParams caps limit at 100 per page)
  const { data: employeesRaw = [], isLoading: employeesLoading } = useQuery<any[]>({
    queryKey: ["hr-report-attrition-employees"],
    queryFn: async () => {
      const fetchPaginatedEmployees = async (basePath: string): Promise<any[]> => {
        const first: any = await api.get(`${basePath}?page=1&limit=100`);
        if (Array.isArray(first)) return first;
        const firstList = first?.data?.employees || first?.employees || first?.data || [];
        const collected: any[] = Array.isArray(firstList) ? [...firstList] : [];
        const totalPages =
          typeof first?.totalPages === "number"
            ? Math.min(first.totalPages, 25)
            : typeof first?.total === "number"
              ? Math.min(Math.ceil(first.total / 100), 25)
              : 1;

        for (let p = 2; p <= totalPages; p++) {
          const next: any = await api.get(`${basePath}?page=${p}&limit=100`).catch(() => null);
          const batch = next?.data?.employees || next?.employees || next?.data || next;
          if (!Array.isArray(batch) || batch.length === 0) break;
          collected.push(...batch);
        }
        return collected;
      };

      try {
        return await fetchPaginatedEmployees("/hr/employees");
      } catch {
        return await fetchPaginatedEmployees("/employees").catch(() => []);
      }
    },
  });

  const allExits: any[] = useMemo(
    () => (Array.isArray(exitsRaw) ? exitsRaw : []).filter((e) => !["withdrawn", "cancelled", "rejected"].includes(String(e.status || "").toLowerCase())),
    [exitsRaw]
  );
  const allEmployees: any[] = useMemo(
    () => (Array.isArray(employeesRaw) ? employeesRaw : []),
    [employeesRaw]
  );

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    for (const e of allExits) {
      const d = e.lastWorkingDay || e.resignationDate || e.createdAt;
      if (d) {
        const yr = new Date(d).getFullYear();
        if (Number.isFinite(yr)) set.add(String(yr));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allExits]);

  const availableDepts = useMemo(() => {
    const set = new Set<string>();
    for (const emp of allEmployees) {
      if (emp?.department?.name) set.add(String(emp.department.name));
    }
    for (const e of allExits) {
      if (e?.employee?.department?.name) set.add(String(e.employee.department.name));
    }
    return Array.from(set).sort();
  }, [allEmployees, allExits]);

  const filteredExits = useMemo(() => {
    return allExits.filter((e) => {
      if (yearFilter !== "all") {
        const refDate = e.lastWorkingDay || e.resignationDate || e.createdAt;
        if (!refDate || String(new Date(refDate).getFullYear()) !== yearFilter) return false;
      }
      if (deptFilter !== "all") {
        const deptName = e.employee?.department?.name || "Unassigned";
        if (deptName !== deptFilter) return false;
      }
      if (typeFilter === "voluntary" && !isVoluntaryExit(e)) return false;
      if (typeFilter === "involuntary" && isVoluntaryExit(e)) return false;
      return true;
    });
  }, [allExits, yearFilter, deptFilter, typeFilter]);

  const activeHeadcount = useMemo(() => {
    const scoped = allEmployees.filter((emp) => {
      if (deptFilter !== "all") {
        const deptName = emp?.department?.name || "Unassigned";
        if (deptName !== deptFilter) return false;
      }
      return String(emp?.status || "active").toLowerCase() !== "terminated";
    });
    return scoped.length;
  }, [allEmployees, deptFilter]);

  const analytics = useMemo(() => {
    const totalExits = filteredExits.length;
    const voluntaryCount = filteredExits.filter(isVoluntaryExit).length;
    const involuntaryCount = totalExits - voluntaryCount;

    // Standard HR attrition formula: Exits / Average Headcount (Active + Exits/2) * 100
    const avgHeadcount = activeHeadcount + totalExits / 2;
    const attritionRate = avgHeadcount > 0 ? Math.round((totalExits / avgHeadcount) * 1000) / 10 : 0;
    const retentionRate = Math.max(0, Math.round((100 - attritionRate) * 10) / 10);
    const voluntaryPct = totalExits > 0 ? Math.round((voluntaryCount / totalExits) * 100) : 0;
    const involuntaryPct = totalExits > 0 ? 100 - voluntaryPct : 0;

    // Active headcount per department
    const deptHeadcount = new Map<string, number>();
    for (const emp of allEmployees) {
      if (String(emp?.status || "active").toLowerCase() === "terminated") continue;
      const d = emp?.department?.name || "Unassigned";
      deptHeadcount.set(d, (deptHeadcount.get(d) || 0) + 1);
    }

    // Exits by department
    const deptMap = new Map<string, { department: string; exits: number; voluntary: number; involuntary: number }>();
    const reasonMap = new Map<string, number>();

    for (const e of filteredExits) {
      const dept = e.employee?.department?.name || "Unassigned";
      const cur = deptMap.get(dept) || { department: dept, exits: 0, voluntary: 0, involuntary: 0 };
      cur.exits += 1;
      if (isVoluntaryExit(e)) cur.voluntary += 1;
      else cur.involuntary += 1;
      deptMap.set(dept, cur);

      const reason = String(e.reason || "Not Specified").trim() || "Not Specified";
      reasonMap.set(reason, (reasonMap.get(reason) || 0) + 1);
    }

    const byDepartment = Array.from(deptMap.values())
      .sort((a, b) => b.exits - a.exits)
      .map((d) => {
        const hc = deptHeadcount.get(d.department) || 0;
        const avg = hc + d.exits / 2;
        return {
          ...d,
          headcount: hc,
          sharePct: totalExits > 0 ? Math.round((d.exits / totalExits) * 100) : 0,
          deptAttritionRate: avg > 0 ? Math.round((d.exits / avg) * 1000) / 10 : 0,
        };
      });

    const byReason = Array.from(reasonMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([reason, count]) => ({
        reason,
        count,
        pct: totalExits > 0 ? Math.round((count / totalExits) * 100) : 0,
      }));

    return {
      totalExits,
      voluntaryCount,
      involuntaryCount,
      voluntaryPct,
      involuntaryPct,
      attritionRate,
      retentionRate,
      byDepartment,
      byReason,
    };
  }, [filteredExits, activeHeadcount, allEmployees]);

  const handleExportCsv = () => {
    const headers = ["Exit Code", "Employee", "Employee Code", "Department", "Exit Type", "Resignation Date", "Last Working Day", "Reason", "Status"];
    const rows = filteredExits.map((e) => [
      e.exitCode || "",
      `${e.employee?.firstName || ""} ${e.employee?.lastName || ""}`.trim(),
      e.employee?.employeeCode || "",
      e.employee?.department?.name || "Unassigned",
      e.exitType || "",
      e.resignationDate ? new Date(e.resignationDate).toISOString().slice(0, 10) : "",
      e.lastWorkingDay ? new Date(e.lastWorkingDay).toISOString().slice(0, 10) : "",
      e.reason || "",
      e.status || "",
    ]);
    const csv = [headers.map(escapeCsv).join(","), ...rows.map((r) => r.map(escapeCsv).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attrition-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isLoading = exitsLoading || employeesLoading;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-2" />
      <PageHeader
        title="Attrition & Retention Report"
        description="Live workforce turnover analytics computed from canonical EmployeeExit records and active HR headcount."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Link href="/hr/lifecycle/exits">
              <Button variant="outline" size="sm" className="gap-1.5">
                Exit Hub <ArrowUpRight className="size-3.5" />
              </Button>
            </Link>
            <Button variant="primary" size="sm" onClick={handleExportCsv} disabled={filteredExits.length === 0} className="gap-1.5">
              <Download className="size-3.5" />
              Export CSV
            </Button>
          </div>
        }
      />

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-3 bg-card p-3 rounded-xl border border-border/80">
        <Select value={yearFilter} onValueChange={setYearFilter}>
          <SelectTrigger className="h-9 text-xs w-36">
            <SelectValue placeholder="All Years" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Years</SelectItem>
            {availableYears.map((yr) => (
              <SelectItem key={yr} value={yr}>{yr}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={deptFilter} onValueChange={setDeptFilter}>
          <SelectTrigger className="h-9 text-xs w-48">
            <SelectValue placeholder="All Departments" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Departments</SelectItem>
            {availableDepts.map((d) => (
              <SelectItem key={d} value={d}>{d}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="h-9 text-xs w-44">
            <SelectValue placeholder="All Exit Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Exit Types</SelectItem>
            <SelectItem value="voluntary">Voluntary (Resignation)</SelectItem>
            <SelectItem value="involuntary">Involuntary (Termination)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase">Active Headcount</p>
              <p className="text-2xl font-bold mt-1 tabular-nums">{activeHeadcount}</p>
              <p className="text-xs text-muted-foreground mt-0.5">Retention Rate: {analytics.retentionRate}%</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Users className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase">Total Exits</p>
              <p className="text-2xl font-bold text-rose-600 mt-1 tabular-nums">{analytics.totalExits}</p>
              <p className="text-xs text-muted-foreground mt-0.5">Excluding withdrawn cases</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <UserMinus className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase">Attrition Rate</p>
              <p className="text-2xl font-bold text-amber-600 mt-1 tabular-nums">{analytics.attritionRate}%</p>
              <p className="text-xs text-muted-foreground mt-0.5">Exits / average headcount</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <TrendingDown className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase">Voluntary vs Involuntary</p>
            <div className="flex items-baseline justify-between">
              <span className="text-lg font-bold text-sky-600 tabular-nums">{analytics.voluntaryCount} Vol</span>
              <span className="text-lg font-bold text-rose-600 tabular-nums">{analytics.involuntaryCount} Invol</span>
            </div>
            <div className="h-2 rounded-full bg-muted overflow-hidden flex">
              <div className="bg-sky-500" style={{ width: `${analytics.voluntaryPct}%` }} />
              <div className="bg-rose-500" style={{ width: `${analytics.involuntaryPct}%` }} />
            </div>
            <p className="text-[11px] text-muted-foreground">
              {analytics.voluntaryPct}% Voluntary · {analytics.involuntaryPct}% Involuntary
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Department & Reason Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Building2 className="size-4 text-primary" /> Exits by Department
            </CardTitle>
            <CardDescription className="text-xs">Department-level turnover share and attrition rate.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {analytics.byDepartment.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">No department exits recorded for this filter.</p>
            ) : (
              analytics.byDepartment.map((d) => (
                <div key={d.department} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>{d.department}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {d.exits} exit(s) · {d.deptAttritionRate}% rate ({d.voluntary}V / {d.involuntary}I)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-primary rounded-full" style={{ width: `${d.sharePct}%` }} />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Top Attrition Drivers &amp; Exit Reasons</CardTitle>
            <CardDescription className="text-xs">Aggregated from recorded resignation and termination reasons.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {analytics.byReason.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">No exit reasons recorded yet.</p>
            ) : (
              analytics.byReason.map((r) => (
                <div key={r.reason} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold gap-2">
                    <span className="truncate" title={r.reason}>{r.reason}</span>
                    <span className="tabular-nums text-muted-foreground shrink-0">
                      {r.count} ({r.pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-amber-500 rounded-full" style={{ width: `${r.pct}%` }} />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Exits Table */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Recent Exits Ledger ({filteredExits.length})</CardTitle>
          <CardDescription className="text-xs">Live exit records with clearance progress and F&amp;F handoff.</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 text-xs">
                <TableHead>Exit Code</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Last Working Day</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-xs text-muted-foreground">
                    Loading attrition report...
                  </TableCell>
                </TableRow>
              ) : filteredExits.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-xs text-muted-foreground">
                    No employee exits recorded for the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                filteredExits.map((e) => (
                  <TableRow key={e.id} className="text-xs">
                    <TableCell className="tabular-nums font-semibold text-primary">{e.exitCode}</TableCell>
                    <TableCell className="font-medium">
                      {e.employee?.firstName} {e.employee?.lastName}
                      <span className="block text-[10px] text-muted-foreground">{e.employee?.employeeCode}</span>
                    </TableCell>
                    <TableCell>{e.employee?.department?.name || "Unassigned"}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize text-[10px]">
                        {isVoluntaryExit(e) ? "Voluntary" : "Involuntary"} ({e.exitType})
                      </Badge>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {e.lastWorkingDay ? new Date(e.lastWorkingDay).toLocaleDateString() : "—"}
                    </TableCell>
                    <TableCell className="max-w-[240px] truncate" title={e.reason || ""}>
                      {e.reason || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={e.status === "completed" ? "default" : "secondary"} className="capitalize text-[10px]">
                        {String(e.status || "").replace(/_/g, " ")}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
