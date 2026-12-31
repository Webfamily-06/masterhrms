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
import { Input } from "@/components/ui/input";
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
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  GraduationCap,
  Search,
} from "lucide-react";

function escapeCsv(val: any): string {
  let str = val === null || val === undefined ? "" : String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export default function HrTrainingReportPage() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [programFilter, setProgramFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const { data: overview, isLoading: overviewLoading } = useQuery<any>({
    queryKey: ["hr-report-training-overview"],
    queryFn: async () => {
      const res: any = await api.get("/hr/training/overview");
      return res?.data || res || {
        activePrograms: 0,
        sessionsScheduled: 0,
        trainersCount: 0,
        employeesEnrolled: 0,
        completedEnrollments: 0,
        completionRate: 0,
      };
    },
  });

  const { data: programsRaw = [] } = useQuery<any[]>({
    queryKey: ["hr-report-training-programs"],
    queryFn: async () => {
      const res: any = await api.get("/hr/training/programs");
      const list = res?.data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  const { data: enrollmentsRaw = [], isLoading: enrollmentsLoading } = useQuery<any[]>({
    queryKey: ["hr-report-training-enrollments"],
    queryFn: async () => {
      const res: any = await api.get("/hr/training/employee-trainings");
      const list = res?.data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  const programs: any[] = Array.isArray(programsRaw) ? programsRaw : [];
  const enrollments: any[] = Array.isArray(enrollmentsRaw) ? enrollmentsRaw : [];

  const filteredEnrollments = useMemo(() => {
    return enrollments.filter((e) => {
      if (statusFilter !== "all" && String(e.status || "").toLowerCase() !== statusFilter) return false;
      if (programFilter !== "all" && e.courseId !== programFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const empName = `${e.employee?.firstName || ""} ${e.employee?.lastName || ""}`.toLowerCase();
        const courseName = String(e.course?.title || e.programName || "").toLowerCase();
        const certId = String(e.certificateId || "").toLowerCase();
        if (!empName.includes(q) && !courseName.includes(q) && !certId.includes(q)) return false;
      }
      return true;
    });
  }, [enrollments, statusFilter, programFilter, searchQuery]);

  const programBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { courseId: string; name: string; enrolled: number; completed: number; inProgress: number; scoreSum: number; scoreCount: number }
    >();

    for (const p of programs) {
      map.set(p.id, {
        courseId: p.id,
        name: p.name || p.title || "Training Program",
        enrolled: 0,
        completed: 0,
        inProgress: 0,
        scoreSum: 0,
        scoreCount: 0,
      });
    }

    for (const e of enrollments) {
      const cid = e.courseId || "unknown";
      const entry = map.get(cid) || {
        courseId: cid,
        name: e.course?.title || e.programName || "Training Program",
        enrolled: 0,
        completed: 0,
        inProgress: 0,
        scoreSum: 0,
        scoreCount: 0,
      };
      entry.enrolled += 1;
      if (e.status === "completed") entry.completed += 1;
      if (e.status === "in_progress") entry.inProgress += 1;
      if (e.score !== null && e.score !== undefined && Number.isFinite(Number(e.score))) {
        entry.scoreSum += Number(e.score);
        entry.scoreCount += 1;
      }
      map.set(cid, entry);
    }

    return Array.from(map.values())
      .sort((a, b) => b.enrolled - a.enrolled)
      .map((p) => ({
        ...p,
        completionRate: p.enrolled > 0 ? Math.round((p.completed / p.enrolled) * 100) : 0,
        avgScore: p.scoreCount > 0 ? Math.round(p.scoreSum / p.scoreCount) : null,
      }));
  }, [programs, enrollments]);

  const certifiedCount = useMemo(
    () => enrollments.filter((e) => Boolean(e.certificateId) || e.isPassed === true).length,
    [enrollments]
  );

  const realCompletionRate = useMemo(() => {
    if (enrollments.length > 0) {
      const comp = enrollments.filter((e) => e.status === "completed").length;
      return Math.round((comp / enrollments.length) * 100);
    }
    return Number(overview?.employeesEnrolled || 0) > 0 ? Number(overview?.completionRate || 0) : 0;
  }, [enrollments, overview]);

  const handleExportCsv = () => {
    const headers = ["Employee", "Employee Code", "Program", "Status", "Progress %", "Score", "Certificate ID", "Assigned Date", "Completion Date"];
    const rows = filteredEnrollments.map((e) => [
      `${e.employee?.firstName || ""} ${e.employee?.lastName || ""}`.trim(),
      e.employee?.employeeCode || "",
      e.course?.title || e.programName || "",
      e.status || "",
      e.progressPercent ?? e.progress ?? 0,
      e.score ?? "",
      e.certificateId || "",
      e.assignedDate || "",
      e.completionDate || "",
    ]);
    const csv = [headers.map(escapeCsv).join(","), ...rows.map((r) => r.map(escapeCsv).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `training-lms-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isLoading = overviewLoading || enrollmentsLoading;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-2" />
      <PageHeader
        title="Training & LMS Analytics Report"
        description="Live program completion rates, enrollment progress, assessment scores, and issued certifications from the HR LMS."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Link href="/hr/training">
              <Button variant="outline" size="sm" className="gap-1.5">
                Training Hub <ArrowUpRight className="size-3.5" />
              </Button>
            </Link>
            <Button variant="primary" size="sm" onClick={handleExportCsv} disabled={filteredEnrollments.length === 0} className="gap-1.5">
              <Download className="size-3.5" />
              Export CSV
            </Button>
          </div>
        }
      />

      {/* Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase">Active Programs</p>
              <p className="text-2xl font-bold mt-1 tabular-nums">{overview?.activePrograms ?? programs.length}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {overview?.sessionsScheduled ?? 0} scheduled session(s)
              </p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <BookOpen className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase">Total Enrollments</p>
              <p className="text-2xl font-bold mt-1 tabular-nums">{overview?.employeesEnrolled ?? enrollments.length}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {overview?.trainersCount ?? 0} active trainer(s)
              </p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
              <GraduationCap className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase">Real Completion Rate</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1 tabular-nums">{realCompletionRate}%</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {enrollments.filter((e) => e.status === "completed").length} of {enrollments.length} completed
              </p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase">Certifications Issued</p>
              <p className="text-2xl font-bold text-amber-600 mt-1 tabular-nums">{certifiedCount}</p>
              <p className="text-xs text-muted-foreground mt-0.5">Verified passing learners</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <Award className="size-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Program Completion Breakdown */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Program-Wise Completion &amp; Assessment Breakdown</CardTitle>
          <CardDescription className="text-xs">Live completion rates computed per LMS program (0% when no enrollments are completed).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {programBreakdown.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6">No training programs created yet.</p>
          ) : (
            programBreakdown.map((p) => (
              <div key={p.courseId} className="space-y-1">
                <div className="flex flex-wrap justify-between text-xs font-semibold gap-2">
                  <span>{p.name}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {p.completed}/{p.enrolled} completed ({p.completionRate}%)
                    {p.avgScore !== null ? ` · Avg Score ${p.avgScore}%` : ""}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${p.completionRate}%` }} />
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Filters + Enrollment Ledger */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border/80">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <Input
            placeholder="Search employee, course, certificate..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-9 text-xs pl-8"
          />
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          <Select value={programFilter} onValueChange={setProgramFilter}>
            <SelectTrigger className="h-9 text-xs w-52">
              <SelectValue placeholder="All Programs" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Programs</SelectItem>
              {programs.map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.name || p.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 text-xs w-40">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="assigned">Assigned</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Employee Training &amp; Certification Ledger ({filteredEnrollments.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 text-xs">
                <TableHead>Employee</TableHead>
                <TableHead>Program</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Score</TableHead>
                <TableHead>Certificate</TableHead>
                <TableHead>Completed On</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-xs text-muted-foreground">
                    Loading training analytics...
                  </TableCell>
                </TableRow>
              ) : filteredEnrollments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-xs text-muted-foreground">
                    No training enrollments match the current filters.
                  </TableCell>
                </TableRow>
              ) : (
                filteredEnrollments.map((e) => (
                  <TableRow key={e.id} className="text-xs">
                    <TableCell className="font-medium">
                      {e.employee?.firstName} {e.employee?.lastName}
                      <span className="block text-[10px] text-muted-foreground">{e.employee?.employeeCode}</span>
                    </TableCell>
                    <TableCell className="font-medium">{e.course?.title || e.programName || "—"}</TableCell>
                    <TableCell>
                      <Badge
                        variant={e.status === "completed" ? "default" : "secondary"}
                        className="capitalize text-[10px]"
                      >
                        {String(e.status || "assigned").replace(/_/g, " ")}
                      </Badge>
                    </TableCell>
                    <TableCell className="tabular-nums font-semibold">
                      {e.progressPercent ?? e.progress ?? 0}%
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {e.score !== null && e.score !== undefined ? `${e.score}%` : "—"}
                    </TableCell>
                    <TableCell className="tabular-nums text-[11px] font-medium text-emerald-600">
                      {e.certificateId || "—"}
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {e.completionDate ? new Date(e.completionDate).toLocaleDateString() : "—"}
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
