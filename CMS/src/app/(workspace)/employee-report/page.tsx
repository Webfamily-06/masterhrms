'use client';
import {  createFileRoute, Link, useNavigate  } from "@/src/lib/router-compat";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useSession, useCurrentProfile } from "@/lib/session";
import { Button } from "@/components/ui/button";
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
import { formatSystemAmount } from "@/lib/currency";
import { toast } from "sonner";
import {
  Users,
  Building2,
  TrendingUp,
  Loader2,
  DollarSign,
  UserCheck,
  Eye,
  Briefcase,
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

function EmployeeReportPage() {
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id || "default";
  const navigate = useNavigate();

  // Filters
  const [search, setSearch] = useState("");
  const [selectedDept, setSelectedDept] = useState("all");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [tablePage, setTablePage] = useState(1);
  const tablePageSize = 50;

  // Query platform settings for dynamic currency
  const { data: sysConfig } = useQuery({
    queryKey: ["realtime-platform-settings"],
    queryFn: async () => {
      try {
        const page = await api.get("/cms/pages/system-platform-settings");
        return page?.content || null;
      } catch {
        return null;
      }
    },
  });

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

  // Query Employees via paginated traversal so orgs with >200 staff are not silently truncated
  const { data: employeesPayload, isLoading } = useQuery({
    queryKey: ["employees-report-paginated", tenantId],
    queryFn: async () => {
      try {
        const first: any = await api.get("/employees?page=1&limit=100");
        if (Array.isArray(first)) {
          return { items: first, total: first.length };
        }
        const collected: any[] = Array.isArray(first?.data) ? [...first.data] : [];
        const total = typeof first?.total === "number" ? first.total : collected.length;
        const totalPages = typeof first?.totalPages === "number" ? Math.min(first.totalPages, 25) : 1;

        for (let p = 2; p <= totalPages; p++) {
          const next: any = await api.get(`/employees?page=${p}&limit=100`).catch(() => null);
          const batch = Array.isArray(next?.data) ? next.data : Array.isArray(next) ? next : [];
          if (batch.length === 0) break;
          collected.push(...batch);
        }
        return { items: collected, total };
      } catch {
        return { items: [], total: 0 };
      }
    },
  });

  const rawEmployees: any[] = employeesPayload?.items || [];
  const totalServerEmployees = employeesPayload?.total ?? rawEmployees.length;

  const employees = rawEmployees.map((e: any) => ({
    ...e,
    id: e.id,
    first_name: e.firstName ?? e.first_name,
    last_name: e.lastName ?? e.last_name,
    employee_code: e.employeeCode ?? e.employee_code,
    email: e.email,
    phone: e.phone,
    position: e.position,
    department_id: e.departmentId ?? e.department_id,
    department_name: e.department?.name || e.departments?.name || "General",
    salary: Number(e.salary) || 0,
    employment_type: e.employmentType ?? e.employment_type ?? "full_time",
    status: e.status ?? "active",
    joined_at: e.joinedAt ?? e.joined_at,
    avatar_url: e.user?.profile?.avatarUrl || e.avatarUrl || e.avatar_url || "",
  }));

  // Filtered employees
  const filtered = employees.filter((e: any) => {
    const fullName = `${e.first_name || ""} ${e.last_name || ""}`;
    const matchSearch =
      fullName.toLowerCase().includes(search.toLowerCase()) ||
      (e.employee_code && e.employee_code.toLowerCase().includes(search.toLowerCase())) ||
      (e.email && e.email.toLowerCase().includes(search.toLowerCase())) ||
      (e.position && e.position.toLowerCase().includes(search.toLowerCase()));

    const matchDept = selectedDept === "all" ? true : e.department_id === selectedDept;
    const matchType = selectedType === "all" ? true : e.employment_type === selectedType;
    const matchStatus = selectedStatus === "all" ? true : e.status === selectedStatus;

    return matchSearch && matchDept && matchType && matchStatus;
  });

  // KPIs
  const totalEmployees = Math.max(totalServerEmployees, employees.length);
  const activeEmployees = employees.filter((e: any) => (e.status || "").toLowerCase() === "active").length;
  const fullTimeCount = employees.filter((e: any) => {
    const t = (e.employment_type || "").toLowerCase();
    return t === "full_time" || t === "full-time";
  }).length;
  const contractInternCount = employees.filter((e: any) => {
    const t = (e.employment_type || "").toLowerCase();
    return t === "contract" || t === "intern";
  }).length;
  const departmentsCount = departments.length;

  const totalTablePages = Math.max(1, Math.ceil(filtered.length / tablePageSize));
  const safeTablePage = Math.min(tablePage, totalTablePages);
  const paginatedEmployees = filtered.slice(
    (safeTablePage - 1) * tablePageSize,
    safeTablePage * tablePageSize
  );

  function exportCSV() {
    if (filtered.length === 0) return toast.error("No employees to export");
    const headers = [
      "Employee Code",
      "Name",
      "Email",
      "Department",
      "Designation",
      "Employment Type",
      "Joining Date",
      "Monthly Salary",
      "Status",
    ];
    const rows = filtered.map((e: any) => [
      toSafeCsvCell(e.employee_code || ""),
      toSafeCsvCell(`${e.first_name || ""} ${e.last_name || ""}`.trim()),
      toSafeCsvCell(e.email || ""),
      toSafeCsvCell(e.department_name || ""),
      toSafeCsvCell(e.position || ""),
      toSafeCsvCell(e.employment_type || ""),
      toSafeCsvCell(e.joined_at ? new Date(e.joined_at).toISOString().slice(0, 10) : ""),
      toSafeCsvCell(e.salary),
      toSafeCsvCell(e.status || ""),
    ]);

    const csvContent = [headers.map(toSafeCsvCell).join(","), ...rows.map((row: string[]) => row.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `workforce-report-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Employee report exported successfully!");
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* ── PageHeader ──────────────────────────────────────────────────── */}
      <PageHeader
        title="Employee Workforce Report"
        description="Workforce demographics, departmental headcount distribution, and employment status metrics."
        breadcrumbs={[
          { label: "Home", href: "/hrm-dashboard" },
          { label: "Workforce", href: "/hr/employees" },
          { label: "Employee Report" },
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
          label="Total Active Staff"
          value={`${activeEmployees}`}
          icon={<Users className="size-5" />}
          description={`Out of ${totalEmployees} total staff roster`}
          variant="primary"
        />
        <StatCard
          label="Full-Time Employees"
          value={`${fullTimeCount}`}
          icon={<UserCheck className="size-5" />}
          description={`Permanent workforce members`}
          variant="success"
        />
        <StatCard
          label="Contract/Intern Staff"
          value={`${contractInternCount}`}
          icon={<Briefcase className="size-5" />}
          description="Contract and intern personnel"
          variant="warning"
        />
        <StatCard
          label="Departments Count"
          value={`${departmentsCount}`}
          icon={<Building2 className="size-5" />}
          description="Active organizational divisions"
          variant="purple"
        />
      </StatsOverviewGrid>

      {/* ── Filters Bar ─────────────────────────────────────────────────── */}
      <FilterToolbar
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Search employee name, code, email, or position...",
        }}
        filters={
          <div className="flex items-center gap-2 flex-wrap">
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
              value={selectedType}
              onValueChange={(v) => {
                setSelectedType(v);
                setTablePage(1);
              }}
            >
              <SelectTrigger className="w-[140px] text-xs h-9">
                <SelectValue placeholder="Work Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="full_time">Full Time</SelectItem>
                <SelectItem value="part_time">Part Time</SelectItem>
                <SelectItem value="contract">Contract</SelectItem>
                <SelectItem value="intern">Intern</SelectItem>
              </SelectContent>
            </Select>

            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="w-[130px] text-xs h-9">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="probation">Probation</SelectItem>
                <SelectItem value="on_leave">On Leave</SelectItem>
                <SelectItem value="terminated">Terminated</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />

      {/* ── Employee Records Table ──────────────────────────────────────── */}
      <Card className="border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Employee
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Code
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Department
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Position / Role
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Joining Date
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Monthly Salary
                </TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider">
                  Status
                </TableHead>
                <TableHead className="text-right text-xs font-bold uppercase tracking-wider">
                  Passport
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                    <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                    Loading workforce report...
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="p-8">
                    <EmptyState
                      title="No employees found"
                      description="No employee records match the specified search and filter criteria."
                      icon={Users}
                    />
                  </TableCell>
                </TableRow>
              ) : (
                paginatedEmployees.map((e: any) => {
                  const statusColors: Record<string, string> = {
                    active: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
                    probation: "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
                    on_leave: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
                    terminated: "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
                  };

                  return (
                    <TableRow key={e.id} className="hover:bg-muted/30 transition-colors">
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <Avatar className="size-8 border">
                            <AvatarImage src={e.avatar_url} />
                            <AvatarFallback className="font-bold text-xs bg-primary/10 text-primary">
                              {e.first_name?.[0]}{e.last_name?.[0]}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <span className="font-bold text-xs text-foreground block">
                              {e.first_name} {e.last_name}
                            </span>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              {e.email}
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-foreground">
                        {e.employee_code}
                      </TableCell>
                      <TableCell className="text-xs">
                        {e.department_name}
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {e.position || "Staff Member"}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {e.joined_at
                          ? new Date(e.joined_at).toLocaleDateString("en-GB", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })
                          : "—"}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-primary">
                        {formatSystemAmount(e.salary, sysConfig?.currency)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={`text-[10px] font-bold border-0 ${
                            statusColors[e.status] || "bg-muted text-muted-foreground"
                          }`}
                        >
                          {e.status.toUpperCase()}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => navigate({ to: `/hr/employees/${e.id}` })}
                          className="gap-1 text-xs text-primary hover:text-primary hover:bg-primary/10"
                        >
                          <Eye className="size-3.5" /> Passport
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        {totalTablePages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
            <span>
              Page {safeTablePage} of {totalTablePages} • {filtered.length} matching employee(s) ({totalEmployees} total)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="min-h-11"
                disabled={safeTablePage <= 1}
                onClick={() => setTablePage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11"
                disabled={safeTablePage >= totalTablePages}
                onClick={() => setTablePage((p) => Math.min(totalTablePages, p + 1))}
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

export default EmployeeReportPage;
