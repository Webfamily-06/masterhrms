"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { usePermissions } from "@/lib/permissions";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  KpiGridSkeleton,
  LiveDataTransition,
  TableSkeleton,
} from "@/components/ui/skeleton";
import { EmptyState } from "@/components/system-states/empty-state";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import { toast } from "sonner";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Edit2,
  FolderGit2,
  Loader2,
  Lock,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  XCircle,
} from "lucide-react";

export interface TimesheetEntry {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode?: string | null;
  projectId?: string | null;
  projectName: string;
  taskId?: string | null;
  date: string;
  hours: number;
  billable: boolean;
  description: string;
  status: string;
  reviewNotes?: string | null;
  reviewedAt?: string | null;
}

interface PayrollSummaryResponse {
  dailyStandardHours: number;
  startDate: string | null;
  endDate: string | null;
  totals: {
    employeeCount: number;
    totalHours: number;
    regularHours: number;
    overtimeHours: number;
    approvedCount: number;
    lockedCount: number;
    pendingCount: number;
    rejectedCount: number;
  };
  employees: Array<{
    employeeId: string;
    employeeName: string;
    employeeCode: string | null;
    totalHours: number;
    regularHours: number;
    overtimeHours: number;
    approvedCount: number;
    lockedCount: number;
    pendingCount: number;
    rejectedCount: number;
    daysWorked: number;
  }>;
}

function getStatusBadge(status: string) {
  const s = String(status || "pending").toLowerCase();
  if (s === "locked") {
    return (
      <Badge variant="info" className="text-[10px] gap-1">
        <Lock className="size-2.5" />
        Locked
      </Badge>
    );
  }
  if (s === "approved") {
    return (
      <Badge variant="success" className="text-[10px]">
        Approved
      </Badge>
    );
  }
  if (s === "rejected") {
    return (
      <Badge variant="destructive" className="text-[10px]">
        Rejected
      </Badge>
    );
  }
  return (
    <Badge variant="warning" className="text-[10px]">
      Pending
    </Badge>
  );
}

export default function TimesheetsPage() {
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const { isSuperAdmin, isWorkspaceAdmin, isHrAdmin, hasManagementAccess } = usePermissions();
  const tenantId = profile?.tenant_id || "default";
  const qc = useQueryClient();

  const canManageTeamTimesheets = useMemo(() => {
    const roles = (profile?.roles || []).map((r) => String(r).toLowerCase());
    const roleName = String(profile?.workspaceRole?.name || "").toLowerCase();
    return Boolean(
      isSuperAdmin ||
        isWorkspaceAdmin ||
        isHrAdmin ||
        hasManagementAccess ||
        roles.includes("manager") ||
        roleName.includes("manager") ||
        (profile as any)?.hasDirectReports ||
        (profile as any)?.directReportsCount > 0 ||
        (profile as any)?.hasManagerDelegation
    );
  }, [profile, isSuperAdmin, isWorkspaceAdmin, isHrAdmin, hasManagementAccess]);

  // Search & Filter state
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showPayrollSummary, setShowPayrollSummary] = useState(false);

  // Dialogs
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimesheetEntry | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<TimesheetEntry | null>(null);
  const [rejectTarget, setRejectTarget] = useState<TimesheetEntry | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [lockOpen, setLockOpen] = useState(false);

  // Lock Period & Summary period window (defaults to current month)
  const todayIso = new Date().toISOString().slice(0, 10);
  const monthStartIso = `${todayIso.slice(0, 7)}-01`;
  const [periodStart, setPeriodStart] = useState(monthStartIso);
  const [periodEnd, setPeriodEnd] = useState(todayIso);
  const [lockNotes, setLockNotes] = useState("");
  const [stdDailyHours, setStdDailyHours] = useState("8");

  // Entry form inputs
  const [formEmployeeId, setFormEmployeeId] = useState("");
  const [formProjectId, setFormProjectId] = useState("__none__");
  const [formTaskId, setFormTaskId] = useState("__none__");
  const [formDate, setFormDate] = useState(todayIso);
  const [formHours, setFormHours] = useState("8");
  const [formBillable, setFormBillable] = useState(true);
  const [formDesc, setFormDesc] = useState("");

  // Real employees (only needed for managers/admins logging for team members)
  const { data: rawEmployees = [] } = useQuery<any[]>({
    queryKey: ["timesheet-employees", tenantId],
    enabled: canManageTeamTimesheets,
    queryFn: async () => {
      try {
        const res: any = await api.get("/employees");
        if (Array.isArray(res)) return res;
        if (Array.isArray(res?.employees)) return res.employees;
        if (Array.isArray(res?.data)) return res.data;
        if (Array.isArray(res?.data?.employees)) return res.data.employees;
        return [];
      } catch {
        return [];
      }
    },
  });

  // Real projects + tasks from GET /projects
  const { data: projectsBundle } = useQuery<{ projects: any[]; tasks: any[] }>({
    queryKey: ["timesheet-projects-bundle", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/projects");
        const projects = Array.isArray(res)
          ? res
          : res?.projects || res?.data?.projects || (Array.isArray(res?.data) ? res.data : []);
        const tasks = res?.tasks || res?.data?.tasks || [];
        return { projects, tasks };
      } catch {
        return { projects: [], tasks: [] };
      }
    },
  });

  const projectsList = projectsBundle?.projects || [];
  const allProjectTasks = projectsBundle?.tasks || [];

  const tasksForSelectedProject = useMemo(() => {
    if (!formProjectId || formProjectId === "__none__") return [];
    return allProjectTasks.filter((t: any) => String(t.projectId) === formProjectId);
  }, [allProjectTasks, formProjectId]);

  // Real Timesheets from GET /workspace/timesheets ({ items, total })
  const { data: timesheetPayload, isLoading } = useQuery<{
    items: TimesheetEntry[];
    total: number;
  }>({
    queryKey: ["workspace-timesheets", tenantId],
    queryFn: async () => {
      const res: any = await api.get("/workspace/timesheets?limit=200");
      const rawItems = Array.isArray(res)
        ? res
        : Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res?.data?.items)
            ? res.data.items
            : Array.isArray(res?.data)
              ? res.data
              : [];
      const total = Number(res?.total ?? res?.data?.total ?? rawItems.length);
      const items: TimesheetEntry[] = rawItems.map((t: any) => ({
        id: String(t.id),
        employeeId: String(t.employeeId || ""),
        employeeName:
          t.employeeName ||
          (t.employee
            ? `${t.employee.firstName || ""} ${t.employee.lastName || ""}`.trim()
            : "Team Member"),
        employeeCode: t.employeeCode || t.employee?.employeeCode || null,
        projectId: t.projectId || null,
        projectName: t.projectName || t.project?.name || "General Work",
        taskId: t.taskId || null,
        date:
          typeof t.date === "string"
            ? t.date.slice(0, 10)
            : new Date(t.date).toISOString().slice(0, 10),
        hours: Number(t.hours ?? t.hoursWorked ?? 0),
        billable: t.billable !== undefined ? Boolean(t.billable) : true,
        description: String(t.description || ""),
        status: String(t.status || "pending").toLowerCase(),
        reviewNotes: t.reviewNotes || null,
        reviewedAt: t.reviewedAt || null,
      }));
      return { items, total };
    },
  });

  const timesheets = timesheetPayload?.items || [];

  // Payroll summary query (loaded when Payroll Summary panel is toggled open)
  const { data: payrollSummary, isLoading: summaryLoading } = useQuery<PayrollSummaryResponse | null>({
    queryKey: ["workspace-timesheets-payroll-summary", tenantId, periodStart, periodEnd, stdDailyHours],
    enabled: showPayrollSummary,
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (periodStart) qs.set("startDate", periodStart);
      if (periodEnd) qs.set("endDate", periodEnd);
      if (stdDailyHours) qs.set("dailyStandardHours", stdDailyHours);
      const res: any = await api.get(`/workspace/timesheets/payroll-summary?${qs.toString()}`);
      return (res?.data || res || null) as PayrollSummaryResponse | null;
    },
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["workspace-timesheets", tenantId] });
    qc.invalidateQueries({ queryKey: ["workspace-timesheets-payroll-summary", tenantId] });
  };

  const createMut = useMutation({
    mutationFn: async (payload: any) => api.post("/workspace/timesheets", payload),
    onSuccess: () => {
      invalidateAll();
      setIsAddOpen(false);
      toast.success("Timesheet entry logged.");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to log timesheet."),
  });

  const updateMut = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) =>
      api.put(`/workspace/timesheets/${id}`, data),
    onSuccess: () => {
      invalidateAll();
      setEditingEntry(null);
      toast.success("Timesheet entry updated.");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to update timesheet."),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/workspace/timesheets/${id}`),
    onSuccess: () => {
      invalidateAll();
      setDeletingEntry(null);
      toast.success("Timesheet entry deleted.");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to delete timesheet."),
  });

  const approveMut = useMutation({
    mutationFn: async (id: string) => api.put(`/workspace/timesheets/${id}/approve`, {}),
    onSuccess: () => {
      invalidateAll();
      toast.success("Timesheet approved.");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to approve timesheet."),
  });

  const rejectMut = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) =>
      api.put(`/workspace/timesheets/${id}/reject`, { reason }),
    onSuccess: () => {
      invalidateAll();
      setRejectTarget(null);
      setRejectReason("");
      toast.success("Timesheet rejected.");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to reject timesheet."),
  });

  const lockPeriodMut = useMutation({
    mutationFn: async () =>
      api.post("/workspace/timesheets/lock-period", {
        startDate: periodStart,
        endDate: periodEnd,
        notes: lockNotes.trim() || undefined,
      }),
    onSuccess: (res: any) => {
      const count = res?.lockedCount ?? res?.data?.lockedCount ?? 0;
      invalidateAll();
      setLockOpen(false);
      setLockNotes("");
      toast.success(`Locked ${count} approved timesheet ${count === 1 ? "entry" : "entries"} for payroll.`);
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to lock timesheet period."),
  });

  // Unique project filters
  const uniqueProjectNames = useMemo(
    () => Array.from(new Set(timesheets.map((t) => t.projectName).filter(Boolean))),
    [timesheets]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return timesheets.filter((t) => {
      const matchSearch =
        !q ||
        t.employeeName.toLowerCase().includes(q) ||
        t.projectName.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.date.includes(q);
      const matchProj = projectFilter === "all" || t.projectName === projectFilter;
      const matchStatus = statusFilter === "all" || t.status === statusFilter;
      return matchSearch && matchProj && matchStatus;
    });
  }, [timesheets, search, projectFilter, statusFilter]);

  const stats = useMemo(() => {
    const totalHours = timesheets.reduce((acc, t) => acc + Number(t.hours || 0), 0);
    const approvedHours = timesheets
      .filter((t) => t.status === "approved" || t.status === "locked")
      .reduce((acc, t) => acc + Number(t.hours || 0), 0);
    const pendingCount = timesheets.filter((t) => t.status === "pending").length;
    const lockedCount = timesheets.filter((t) => t.status === "locked").length;
    return {
      totalHours: Math.round(totalHours * 100) / 100,
      approvedHours: Math.round(approvedHours * 100) / 100,
      pendingCount,
      lockedCount,
    };
  }, [timesheets]);

  function handleOpenAdd() {
    setFormEmployeeId(rawEmployees[0]?.id || "");
    setFormProjectId(projectsList[0]?.id || "__none__");
    setFormTaskId("__none__");
    setFormDate(todayIso);
    setFormHours("8");
    setFormBillable(true);
    setFormDesc("");
    setIsAddOpen(true);
  }

  function handleOpenEdit(entry: TimesheetEntry) {
    setEditingEntry(entry);
    setFormEmployeeId(entry.employeeId);
    setFormProjectId(entry.projectId || "__none__");
    setFormTaskId(entry.taskId || "__none__");
    setFormDate(entry.date);
    setFormHours(String(entry.hours));
    setFormBillable(entry.billable);
    setFormDesc(entry.description || "");
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const numHours = Number(formHours);
    if (!Number.isFinite(numHours) || numHours <= 0 || numHours > 24) {
      toast.error("Hours must be between 0.5 and 24.");
      return;
    }
    createMut.mutate({
      ...(canManageTeamTimesheets && formEmployeeId ? { employeeId: formEmployeeId } : {}),
      date: formDate,
      hours: numHours,
      projectId: formProjectId !== "__none__" ? formProjectId : null,
      taskId: formTaskId !== "__none__" ? formTaskId : null,
      description: formDesc.trim() || undefined,
      billable: formBillable,
    });
  }

  function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEntry) return;
    const numHours = Number(formHours);
    if (!Number.isFinite(numHours) || numHours <= 0 || numHours > 24) {
      toast.error("Hours must be between 0.5 and 24.");
      return;
    }
    updateMut.mutate({
      id: editingEntry.id,
      data: {
        date: formDate,
        hours: numHours,
        projectId: formProjectId !== "__none__" ? formProjectId : null,
        taskId: formTaskId !== "__none__" ? formTaskId : null,
        description: formDesc.trim(),
        billable: formBillable,
      },
    });
  }

  function exportCSV() {
    if (filtered.length === 0) {
      toast.error("No timesheet entries to export.");
      return;
    }
    const headers = ["Employee", "Date", "Project", "Hours", "Billable", "Status", "Description"];
    const rows = filtered.map((t) => [
      `"${t.employeeName.replace(/"/g, '""')}"`,
      t.date,
      `"${t.projectName.replace(/"/g, '""')}"`,
      t.hours,
      t.billable ? "Yes" : "No",
      t.status,
      `"${(t.description || "").replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `timesheets-${todayIso}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Timesheets CSV exported.");
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Project Timesheets"
        description="Log project work hours, review team approvals, inspect payroll summaries, and lock payroll periods."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {canManageTeamTimesheets && (
              <>
                <Button
                  variant={showPayrollSummary ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => setShowPayrollSummary((v) => !v)}
                  className="gap-1.5 text-xs"
                >
                  <BarChart3 className="size-3.5" />
                  Payroll Summary
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setLockOpen(true)}
                  className="gap-1.5 text-xs"
                >
                  <Lock className="size-3.5" />
                  Lock Period
                </Button>
              </>
            )}
            <Button variant="outline" size="sm" onClick={exportCSV} className="gap-1.5 text-xs">
              <ExcelIcon className="size-3.5" /> Export CSV
            </Button>
            <Button size="sm" variant="primary" onClick={handleOpenAdd} className="gap-1.5 text-xs">
              <Plus className="size-4" /> Log Work Hours
            </Button>
          </div>
        }
      />

      {/* KPI Cards */}
      <LiveDataTransition isLoading={isLoading} skeleton={<KpiGridSkeleton count={4} />}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Total Logged Hours"
            value={`${stats.totalHours} hrs`}
            description={`${timesheetPayload?.total ?? timesheets.length} entries recorded`}
            icon={<Clock className="size-5" />}
            variant="primary"
          />
          <StatCard
            label="Approved & Locked"
            value={`${stats.approvedHours} hrs`}
            description={`${stats.lockedCount} locked for payroll`}
            icon={<CheckCircle2 className="size-5" />}
            variant="success"
          />
          <StatCard
            label="Pending Approval"
            value={stats.pendingCount}
            description="Awaiting manager sign-off"
            icon={<TrendingUp className="size-5" />}
            variant="warning"
          />
          <StatCard
            label="Tracked Projects"
            value={uniqueProjectNames.length}
            description="Projects with logged effort"
            icon={<FolderGit2 className="size-5" />}
            variant="info"
          />
        </div>
      </LiveDataTransition>

      {/* Collapsible Payroll Summary Panel */}
      {canManageTeamTimesheets && showPayrollSummary && (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-3 border-b border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Timesheet Payroll Summary</CardTitle>
              <CardDescription className="text-xs">
                Regular vs. overtime breakdown calculated against standard daily shift hours.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <DatePickerInput
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="h-8 w-36 text-xs font-mono"
              />
              <span className="text-muted-foreground">to</span>
              <DatePickerInput
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="h-8 w-36 text-xs font-mono"
              />
              <Input
                type="number"
                min={1}
                max={24}
                step={0.5}
                value={stdDailyHours}
                onChange={(e) => setStdDailyHours(e.target.value)}
                className="h-8 w-20 text-xs font-mono"
                title="Standard Daily Hours"
              />
              <span className="text-muted-foreground text-[11px]">h/day</span>
            </div>
          </CardHeader>
          <CardContent className="p-4 space-y-4">
            <LiveDataTransition
              isLoading={summaryLoading}
              skeleton={<TableSkeleton rows={3} cols={6} />}
            >
              {!payrollSummary || payrollSummary.employees.length === 0 ? (
                <EmptyState
                  compact
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  illustration="hours-logged"
                  title="No Timesheets in Selected Window"
                  description="Adjust the start and end dates to inspect regular and overtime hours."
                  className="my-0 border-0 bg-transparent"
                />
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                      <span className="text-muted-foreground block text-[11px]">Employees</span>
                      <span className="text-lg font-bold font-mono">
                        {payrollSummary.totals.employeeCount}
                      </span>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                      <span className="text-muted-foreground block text-[11px]">Regular Hours</span>
                      <span className="text-lg font-bold font-mono text-emerald-600">
                        {payrollSummary.totals.regularHours}h
                      </span>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                      <span className="text-muted-foreground block text-[11px]">Overtime Hours</span>
                      <span className="text-lg font-bold font-mono text-amber-600">
                        {payrollSummary.totals.overtimeHours}h
                      </span>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                      <span className="text-muted-foreground block text-[11px]">Locked / Approved</span>
                      <span className="text-lg font-bold font-mono text-primary">
                        {payrollSummary.totals.lockedCount} / {payrollSummary.totals.approvedCount}
                      </span>
                    </div>
                  </div>
                  <div className="overflow-x-auto border border-border/80 rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/50">
                          <TableHead className="text-[11px] uppercase tracking-wider">Employee</TableHead>
                          <TableHead className="text-[11px] uppercase tracking-wider text-center">Days</TableHead>
                          <TableHead className="text-[11px] uppercase tracking-wider text-right">Regular</TableHead>
                          <TableHead className="text-[11px] uppercase tracking-wider text-right">Overtime</TableHead>
                          <TableHead className="text-[11px] uppercase tracking-wider text-right">Total</TableHead>
                          <TableHead className="text-[11px] uppercase tracking-wider text-center">Locked / Pending</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {payrollSummary.employees.map((emp) => (
                          <TableRow key={emp.employeeId} className="hover:bg-muted/40">
                            <TableCell className="text-xs font-semibold">
                              {emp.employeeName}
                              {emp.employeeCode && (
                                <span className="ml-1.5 text-[10px] font-mono text-muted-foreground">
                                  ({emp.employeeCode})
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-xs font-mono text-center">{emp.daysWorked}</TableCell>
                            <TableCell className="text-xs font-mono text-right text-emerald-600">
                              {emp.regularHours}h
                            </TableCell>
                            <TableCell className="text-xs font-mono text-right text-amber-600">
                              {emp.overtimeHours}h
                            </TableCell>
                            <TableCell className="text-xs font-mono font-bold text-right">
                              {emp.totalHours}h
                            </TableCell>
                            <TableCell className="text-xs text-center">
                              <span className="font-mono text-sky-600 font-semibold">{emp.lockedCount}</span>
                              {" / "}
                              <span className="font-mono text-amber-600 font-semibold">{emp.pendingCount}</span>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </LiveDataTransition>
          </CardContent>
        </Card>
      )}

      {/* Search & Filters */}
      <Card className="p-4 border border-border/80 rounded-xl shadow-xs">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee, project, date, or task notes..."
              className="pl-9 text-xs h-9"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto flex-wrap">
            <Select value={projectFilter} onValueChange={setProjectFilter}>
              <SelectTrigger className="w-[180px] text-xs h-9">
                <SelectValue placeholder="All Projects" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Projects</SelectItem>
                {uniqueProjectNames.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[140px] text-xs h-9">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="locked">Locked</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {/* Timesheets Table */}
      <LiveDataTransition isLoading={isLoading} skeleton={<TableSkeleton rows={6} cols={6} />}>
        <Card className="border border-border/80 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider">Employee</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider">Date</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider">Project &amp; Work Note</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider">Hours</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider">Status</TableHead>
                  <TableHead className="text-right text-[11px] font-bold uppercase tracking-wider">Actions</TableHead>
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
                        illustration="hours-logged"
                        title="No timesheet logs found"
                        description="Log daily project hours or clear active filters to view entries."
                        actionLabel="Log Work Hours"
                        onAction={handleOpenAdd}
                        className="my-0 border-0 rounded-none bg-transparent"
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((entry) => {
                    const isLocked = entry.status === "locked";
                    const isPending = entry.status === "pending";
                    return (
                      <TableRow key={entry.id} className="hover:bg-muted/40 transition-colors">
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <Avatar className="size-8 border">
                              <AvatarFallback className="font-bold text-xs bg-primary/10 text-primary">
                                {entry.employeeName.slice(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <span className="font-semibold text-xs text-foreground block">
                                {entry.employeeName}
                              </span>
                              {entry.employeeCode && (
                                <span className="text-[10px] font-mono text-muted-foreground">
                                  {entry.employeeCode}
                                </span>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs whitespace-nowrap">
                          {new Date(entry.date).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </TableCell>
                        <TableCell className="max-w-xs">
                          <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                            <span>{entry.projectName}</span>
                            {entry.billable && (
                              <Badge variant="soft" className="text-[9px] px-1.5 py-0">
                                Billable
                              </Badge>
                            )}
                          </div>
                          {entry.description && (
                            <p className="text-[11px] text-muted-foreground truncate mt-0.5" title={entry.description}>
                              {entry.description}
                            </p>
                          )}
                          {entry.reviewNotes && (
                            <p className="text-[10px] text-muted-foreground italic truncate">
                              Note: {entry.reviewNotes}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs font-bold text-primary whitespace-nowrap">
                          {entry.hours} hrs
                        </TableCell>
                        <TableCell>{getStatusBadge(entry.status)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {canManageTeamTimesheets && isPending && (
                              <>
                                <Button aria-label="Approve Timesheet"
                                  size="icon"
                                  variant="ghost"
                                  className="size-7 text-emerald-600 hover:bg-emerald-500/10"
                                  disabled={approveMut.isPending}
                                  onClick={() => approveMut.mutate(entry.id)}
                                  title="Approve Timesheet"
                                >
                                  <CheckCircle2 className="size-3.5" />
                                </Button>
                                <Button aria-label="Reject Timesheet"
                                  size="icon"
                                  variant="ghost"
                                  className="size-7 text-amber-600 hover:bg-amber-500/10"
                                  onClick={() => {
                                    setRejectTarget(entry);
                                    setRejectReason("");
                                  }}
                                  title="Reject Timesheet"
                                >
                                  <XCircle className="size-3.5" />
                                </Button>
                              </>
                            )}
                            <Button aria-label={isLocked ? "Locked for payroll" : "Edit Timesheet"}
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              disabled={isLocked}
                              onClick={() => handleOpenEdit(entry)}
                              title={isLocked ? "Locked for payroll" : "Edit Timesheet"}
                            >
                              <Edit2 className="size-3.5 text-muted-foreground" />
                            </Button>
                            <Button aria-label={isLocked ? "Locked for payroll" : "Delete Entry"}
                              size="icon"
                              variant="ghost"
                              className="size-7 text-rose-500 hover:text-rose-600 hover:bg-rose-500/10"
                              disabled={isLocked}
                              onClick={() => setDeletingEntry(entry)}
                              title={isLocked ? "Locked for payroll" : "Delete Entry"}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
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

      {/* ADD TIMESHEET MODAL */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Clock className="size-4 text-primary" /> Log Work Hours
            </DialogTitle>
            <DialogDescription className="text-xs">
              Record billable or internal project effort against a real workspace project.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4 text-xs">
            {canManageTeamTimesheets && rawEmployees.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Employee</Label>
                <Select value={formEmployeeId} onValueChange={setFormEmployeeId}>
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Choose employee" />
                  </SelectTrigger>
                  <SelectContent>
                    {rawEmployees.map((e: any) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.first_name || e.firstName} {e.last_name || e.lastName}
                        {e.employee_code || e.employeeCode
                          ? ` (${e.employee_code || e.employeeCode})`
                          : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Project</Label>
              <Select
                value={formProjectId}
                onValueChange={(val) => {
                  setFormProjectId(val);
                  setFormTaskId("__none__");
                }}
              >
                <SelectTrigger className="text-xs">
                  <SelectValue placeholder="General Work (No Project)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">General Work (No Project)</SelectItem>
                  {projectsList.map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {tasksForSelectedProject.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Task (Optional)</Label>
                <Select value={formTaskId} onValueChange={setFormTaskId}>
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Select project task" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No specific task</SelectItem>
                    {tasksForSelectedProject.map((t: any) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Date *</Label>
                <DatePickerInput
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="text-xs font-mono"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Hours Worked *</Label>
                <Input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="24"
                  value={formHours}
                  onChange={(e) => setFormHours(e.target.value)}
                  className="text-xs font-mono"
                  required
                />
              </div>
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={formBillable}
                onChange={(e) => setFormBillable(e.target.checked)}
                className="rounded border-border accent-primary size-4"
              />
              Billable client hours
            </label>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Work / Task Description</Label>
              <Textarea
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder="Describe completed deliverables or sprint tasks..."
                rows={3}
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddOpen(false)}
                disabled={createMut.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={createMut.isPending}>
                {createMut.isPending ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin mr-1.5" /> Logging...
                  </>
                ) : (
                  "Log Timesheet"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT TIMESHEET MODAL */}
      <Dialog open={Boolean(editingEntry)} onOpenChange={(o) => !o && setEditingEntry(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Edit2 className="size-4 text-primary" /> Edit Timesheet Entry
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Project</Label>
              <Select
                value={formProjectId}
                onValueChange={(val) => {
                  setFormProjectId(val);
                  setFormTaskId("__none__");
                }}
              >
                <SelectTrigger className="text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">General Work (No Project)</SelectItem>
                  {projectsList.map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {tasksForSelectedProject.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Task (Optional)</Label>
                <Select value={formTaskId} onValueChange={setFormTaskId}>
                  <SelectTrigger className="text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No specific task</SelectItem>
                    {tasksForSelectedProject.map((t: any) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Date *</Label>
                <DatePickerInput
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="text-xs font-mono"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Hours Worked *</Label>
                <Input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="24"
                  value={formHours}
                  onChange={(e) => setFormHours(e.target.value)}
                  className="text-xs font-mono"
                  required
                />
              </div>
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={formBillable}
                onChange={(e) => setFormBillable(e.target.checked)}
                className="rounded border-border accent-primary size-4"
              />
              Billable client hours
            </label>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Work / Task Description</Label>
              <Textarea
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                rows={3}
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingEntry(null)}
                disabled={updateMut.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={updateMut.isPending}>
                {updateMut.isPending ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin mr-1.5" /> Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* REJECT MODAL */}
      <Dialog open={Boolean(rejectTarget)} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent variant="modal" className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Reject Timesheet Entry</DialogTitle>
            <DialogDescription className="text-xs">
              {rejectTarget?.employeeName} · {rejectTarget?.date} ({rejectTarget?.hours} hrs)
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs font-semibold">Reason for rejection</Label>
            <Textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why these hours need correction..."
              className="text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={rejectMut.isPending}
              onClick={() =>
                rejectTarget &&
                rejectMut.mutate({ id: rejectTarget.id, reason: rejectReason.trim() })
              }
            >
              {rejectMut.isPending && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
              Confirm Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* LOCK PERIOD MODAL */}
      <Dialog open={lockOpen} onOpenChange={setLockOpen}>
        <DialogContent variant="modal" className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Lock className="size-4 text-primary" /> Lock Timesheet Period for Payroll
            </DialogTitle>
            <DialogDescription className="text-xs">
              Locks all approved timesheets inside the selected date window so they cannot be edited or deleted after payroll sync.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Start Date *</Label>
                <DatePickerInput
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">End Date *</Label>
                <DatePickerInput
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Payroll Lock Notes (Optional)</Label>
              <Input
                value={lockNotes}
                onChange={(e) => setLockNotes(e.target.value)}
                placeholder="e.g. Monthly payroll cutoff"
                className="text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setLockOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!periodStart || !periodEnd || lockPeriodMut.isPending}
              onClick={() => lockPeriodMut.mutate()}
              className="gap-1.5"
            >
              {lockPeriodMut.isPending && <Loader2 className="size-3.5 animate-spin" />}
              Lock Approved Entries
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DELETE MODAL */}
      <Dialog open={Boolean(deletingEntry)} onOpenChange={(o) => !o && setDeletingEntry(null)}>
        <DialogContent variant="modal" className="max-w-sm text-center">
          <div className="size-12 rounded-full bg-rose-500/10 text-rose-600 mx-auto grid place-items-center mb-2">
            <AlertTriangle className="size-6" />
          </div>
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-center">
              Delete Timesheet Entry?
            </DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground py-2">
            Remove the work log for <strong>{deletingEntry?.employeeName}</strong> on{" "}
            {deletingEntry?.date}?
          </p>
          <DialogFooter className="gap-2 sm:justify-center pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeletingEntry(null)}
              disabled={deleteMut.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={deleteMut.isPending}
              onClick={() => deletingEntry && deleteMut.mutate(deletingEntry.id)}
            >
              {deleteMut.isPending ? (
                <>
                  <Loader2 className="size-3.5 animate-spin mr-1.5" /> Deleting...
                </>
              ) : (
                "Confirm Delete"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
