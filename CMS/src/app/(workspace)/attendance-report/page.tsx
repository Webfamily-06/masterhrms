'use client';
import {  createFileRoute, Link  } from "@/src/lib/router-compat";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useSession, useCurrentProfile } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  CalendarCheck,
} from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import { StatsOverviewGrid } from "@/components/ui/stats-overview-grid";
import { StatCard } from "@/components/ui/stat-card";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { EmptyState } from "@/components/system-states/empty-state";
import { ExcelIcon } from "@/components/ui/document-export-icons";



function toSafeCsvCell(val: unknown): string {
  let str = val === null || val === undefined ? "" : String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function resolveWorkHours(record: any): number | null {
  const raw = record?.hours ?? record?.workHours;
  if (raw === null || raw === undefined || raw === "") return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

function countWeekdaysInMonth(ym: string): number {
  const [yStr, mStr] = String(ym || "").split("-");
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return 0;
  }
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  let weekdays = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(Date.UTC(year, monthIdx, d)).getUTCDay();
    if (dow !== 0 && dow !== 6) weekdays++;
  }
  return weekdays;
}

function AttendanceReportPage() {
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id || "default";

  // Filter states
  const currentMonth = new Date().toISOString().slice(0, 7); // e.g. 2026-09
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedDept, setSelectedDept] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 100;

  // Query Departments
  const { data: departments = [] } = useQuery({
    queryKey: ["departments", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/employees/departments");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  // Query Employees
  const { data: employees = [] } = useQuery({
    queryKey: ["employees", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/employees");
        return Array.isArray(res) ? res : (res?.data || []);
      } catch {
        return [];
      }
    },
  });

  // Query Attendance records (paginated with server total & lowercase Prisma enum status)
  const { data: attendancePage, isLoading } = useQuery({
    queryKey: ["attendance-report", tenantId, selectedMonth, selectedStatus, page],
    queryFn: async () => {
      try {
        const params = new URLSearchParams();
        if (selectedMonth) params.append("month", selectedMonth);
        if (selectedStatus !== "all") params.append("status", selectedStatus.toLowerCase());
        params.append("page", String(page));
        params.append("limit", String(pageSize));
        const res: any = await api.get(`/attendance?${params.toString()}`);
        if (Array.isArray(res)) {
          return { data: res, total: res.length, totalPages: 1 };
        }
        const rows = Array.isArray(res?.data) ? res.data : [];
        const total = typeof res?.total === "number" ? res.total : rows.length;
        const totalPages = typeof res?.totalPages === "number" ? Math.max(1, res.totalPages) : Math.max(1, Math.ceil(total / pageSize));
        return { data: rows, total, totalPages };
      } catch {
        return { data: [], total: 0, totalPages: 1 };
      }
    },
  });

  const records: any[] = Array.isArray(attendancePage?.data) ? attendancePage.data : [];
  const totalServerRecords = attendancePage?.total ?? records.length;
  const totalPages = attendancePage?.totalPages ?? 1;

  // Filter records locally by department & search
  const filtered = records.filter((r) => {
    const emp = r.employee || {};
    const empName = `${emp.firstName || emp.first_name || ""} ${emp.lastName || emp.last_name || ""}`;
    const empCode = emp.employeeCode || emp.employee_code || "";
    const matchSearch =
      empName.toLowerCase().includes(search.toLowerCase()) ||
      empCode.toLowerCase().includes(search.toLowerCase());

    const deptId = emp.departmentId || emp.department_id || emp.department?.id;
    const matchDept = selectedDept === "all" ? true : deptId === selectedDept;

    return matchSearch && matchDept;
  });

  // KPIs (P4-HR08-002: real working days, case-insensitive status match, real hours & honest "—")
  const statusOf = (r: any) => String(r?.status || "").toUpperCase();
  const workingDaysInMonth = countWeekdaysInMonth(selectedMonth);
  const distinctLoggedDays = new Set(
    filtered
      .map((r) => (r.date ? new Date(r.date).toISOString().slice(0, 10) : ""))
      .filter(Boolean)
  ).size;
  const presentCount = filtered.filter((r) => statusOf(r) === "PRESENT").length;
  const lateCount = filtered.filter((r) => statusOf(r) === "LATE").length;
  const halfDayCount = filtered.filter((r) => statusOf(r) === "HALF_DAY").length;
  const absentCount = filtered.filter((r) => statusOf(r) === "ABSENT").length;

  const totalLogs = filtered.length;
  const attendanceRate = totalLogs > 0 ? (((presentCount + lateCount) / totalLogs) * 100).toFixed(1) : "—";

  function exportCSV() {
    if (filtered.length === 0) return toast.error("No records to export");
    const headers = [
      "Employee Code",
      "Employee Name",
      "Department",
      "Date",
      "Check In",
      "Check Out",
      "Work Hours",
      "Status",
    ];
    const rows = filtered.map((r) => {
      const emp = r.employee || {};
      const hours = resolveWorkHours(r);
      return [
        toSafeCsvCell(emp.employeeCode || emp.employee_code || ""),
        toSafeCsvCell(`${emp.firstName || emp.first_name || ""} ${emp.lastName || emp.last_name || ""}`.trim()),
        toSafeCsvCell(emp.department?.name || "General"),
        toSafeCsvCell(r.date ? new Date(r.date).toISOString().slice(0, 10) : ""),
        toSafeCsvCell(r.checkIn ? new Date(r.checkIn).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"),
        toSafeCsvCell(r.checkOut ? new Date(r.checkOut).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"),
        toSafeCsvCell(hours !== null ? hours.toFixed(1) : ""),
        toSafeCsvCell(r.status || ""),
      ];
    });

    const csvContent = [headers.map(toSafeCsvCell).join(","), ...rows.map((row) => row.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `attendance-report-${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Attendance report exported successfully!");
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* ── PageHeader ──────────────────────────────────────────────────── */}
      <PageHeader
        title="Attendance Report"
        description="Workforce attendance analytics, punctuality metrics, and work duration records."
        breadcrumbs={[
          { label: "Home", href: "/hrm-dashboard" },
          { label: "Attendance", href: "/hr/attendance" },
          { label: "Attendance Report" },
        ]}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={exportCSV}
            className="gap-1.5 text-xs font-bold"
          >
            <ExcelIcon className="size-3.5" /> Export Report (CSV)
          </Button>
        }
      />

      {/* ── KPI Visual Progress Cards ───────────────────────────────────── */}
      <StatsOverviewGrid columns={4}>
        <StatCard
          label="Working Weekdays"
          value={`${workingDaysInMonth} Days`}
          icon={<Calendar className="size-5" />}
          description={`${distinctLoggedDays} day(s) with logs in ${selectedMonth}`}
          variant="primary"
        />
        <StatCard
          label="Present Days"
          value={`${presentCount} Logs`}
          icon={<CheckCircle2 className="size-5" />}
          description={lateCount > 0 ? `Plus ${lateCount} late arrival(s)` : `On-time rate: ${attendanceRate === "—" ? "—" : `${attendanceRate}%`}`}
          variant="success"
        />
        <StatCard
          label="Absent Days"
          value={`${absentCount} Logs`}
          icon={<AlertCircle className="size-5" />}
          description={`Half days: ${halfDayCount}`}
          variant="rose"
        />
        <StatCard
          label="Attendance Rate"
          value={attendanceRate === "—" ? "—" : `${attendanceRate}%`}
          icon={<Clock className="size-5" />}
          description={`${totalServerRecords} total period record(s) (${totalLogs} shown)`}
          variant="warning"
        />
      </StatsOverviewGrid>

      {/* ── Filters Bar ─────────────────────────────────────────────────── */}
      <FilterToolbar
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Search employee name or employee code...",
        }}
        filters={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-[140px]">
              <Input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setPage(1);
                }}
                className="text-xs h-9 font-mono"
              />
            </div>

            <Select value={selectedDept} onValueChange={setSelectedDept}>
              <SelectTrigger className="w-[150px] text-xs h-9">
                <SelectValue placeholder="Department" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {departments.map((d: any) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={selectedStatus}
              onValueChange={(val) => {
                setSelectedStatus(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[130px] text-xs h-9">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="present">Present</SelectItem>
                <SelectItem value="late">Late</SelectItem>
                <SelectItem value="half_day">Half Day</SelectItem>
                <SelectItem value="absent">Absent</SelectItem>
                <SelectItem value="on_leave">On Leave</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />

      {/* ── Attendance Records Table ────────────────────────────────────── */}
      <Card className="border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Employee
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Date
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Check In
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Check Out
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Production Hours
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Status
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                    <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                    Loading attendance report...
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="p-8">
                    <EmptyState
                      title="No attendance records found"
                      description="No employee attendance records match the selected month, department, and status filters."
                      icon={CalendarCheck}
                    />
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((r) => {
                  const emp = r.employee || {};
                  const empName = `${emp.firstName || emp.first_name || "Employee"} ${emp.lastName || emp.last_name || ""}`;
                  const empCode = emp.employeeCode || emp.employee_code || "EMP";
                  const empAvatar = emp.user?.profile?.avatarUrl || emp.avatar_url || "";
                  const deptName = emp.department?.name || "Operations";

                  const checkInTime = r.checkIn
                    ? new Date(r.checkIn).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                    : "—";
                  const checkOutTime = r.checkOut
                    ? new Date(r.checkOut).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                    : "—";

                  const statusConfig: Record<string, { label: string; className: string }> = {
                    PRESENT: {
                      label: "PRESENT",
                      className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
                    },
                    LATE: {
                      label: "LATE",
                      className: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
                    },
                    HALF_DAY: {
                      label: "HALF DAY",
                      className: "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
                    },
                    ABSENT: {
                      label: "ABSENT",
                      className: "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
                    },
                    ON_LEAVE: {
                      label: "ON LEAVE",
                      className: "bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300",
                    },
                  };

                  const normalizedStatus = String(r.status || "").toUpperCase();
                  const currentStatusCfg = statusConfig[normalizedStatus] || {
                    label: normalizedStatus || "—",
                    className: "bg-muted text-muted-foreground",
                  };
                  const resolvedHours = resolveWorkHours(r);

                  return (
                    <TableRow key={r.id} className="hover:bg-muted/30 transition-colors">
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <Avatar className="size-8 border">
                            <AvatarImage src={empAvatar} />
                            <AvatarFallback className="font-bold text-xs bg-primary/10 text-primary">
                              {empName.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <span className="font-bold text-xs text-foreground block">
                              {empName}
                            </span>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              {empCode} • {deptName}
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {r.date ? new Date(r.date).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        }) : "—"}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold text-emerald-600">
                        {checkInTime}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold text-muted-foreground">
                        {checkOutTime}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-primary">
                        {resolvedHours !== null ? `${resolvedHours.toFixed(1)} hrs` : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge className={`text-[10px] font-bold border-0 ${currentStatusCfg.className}`}>
                          {currentStatusCfg.label}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
            <span>
              Page {page} of {totalPages} • {totalServerRecords} total attendance record(s)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="min-h-11"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11"
                disabled={page >= totalPages || isLoading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

export default AttendanceReportPage;
