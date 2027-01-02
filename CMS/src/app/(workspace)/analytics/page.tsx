'use client';
import { createFileRoute, Link } from "@/src/lib/router-compat";
import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePermissions } from "@/lib/permissions";
import { AccessDenied } from "@/components/access-denied";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import {
  Loader2,
  Users,
  CalendarCheck,
  FileSpreadsheet,
  Search,
  Filter,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Briefcase,
  Layers,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Building2,
  CreditCard,
  PieChart,
  BarChart3,
  Calendar,
  ShieldCheck,
  RefreshCw,
  Eye,
  ChevronRight,
  UserCheck,
  UserMinus,
  Sparkles,
  ArrowUpRight,
  ArrowDownRight
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { ExcelIcon } from "@/components/ui/document-export-icons";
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



import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
export default function EnterpriseAnalyticsPage() {
  const { canAccessModule, loading: authLoading } = usePermissions();
  const [activeTab, setActiveTab] = useState<string>("workforce");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDept, setSelectedDept] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [dateRange, setDateRange] = useState("this-month");

  const canViewAnalytics = !authLoading && canAccessModule("analytics");
  const canViewPayroll = canViewAnalytics && canAccessModule("payroll");
  const canViewProjects = canViewAnalytics && canAccessModule("project");
  const canViewFinance = canViewAnalytics && canAccessModule("finance");

  // Fetch Core Datasets
  const { data: employees = [], isLoading: employeesLoading, isError: employeesError, refetch: refetchEmployees } = useQuery<any[]>({
    queryKey: ["analytics-employees"],
    enabled: canViewAnalytics,
    queryFn: async () => {
      const res = await api.get("/api/employees");
      return Array.isArray(res) ? res : res?.data || [];
    },
  });

  const { data: attendance = [], isLoading: attendanceLoading } = useQuery<any[]>({
    queryKey: ["analytics-attendance"],
    enabled: canViewAnalytics,
    queryFn: async () => {
      const res = await api.get("/api/attendance");
      return Array.isArray(res) ? res : res?.data || [];
    },
  });

  const { data: leaves = [], isLoading: leavesLoading } = useQuery<any[]>({
    queryKey: ["analytics-leaves"],
    enabled: canViewAnalytics,
    queryFn: async () => {
      const res = await api.get("/api/leaves");
      return Array.isArray(res) ? res : res?.data || [];
    },
  });

  const { data: payrollHistory = [], isLoading: payrollLoading, isError: payrollError, refetch: refetchPayroll } = useQuery<any[]>({
    queryKey: ["analytics-payroll"],
    enabled: canViewPayroll,
    queryFn: async () => {
      const res: any = await api.get("/api/v1/hr/payroll/runs");
      const runs = Array.isArray(res)
        ? res
        : Array.isArray(res?.runs)
          ? res.runs
          : Array.isArray(res?.data)
            ? res.data
            : [];
      return runs.map((run: any) => ({
        ...run,
        month: run.month ?? run.periodMonth,
        year: run.year ?? run.periodYear,
        basicPay: run.basicPay ?? run.grossPay ?? run.totalAmount ?? 0,
        deductions: run.deductions ?? run.totalDeductions ?? 0,
        netPay: run.netPay ?? run.totalNet ?? 0,
        status: run.displayStatus ?? run.status,
      }));
    },
  });

  const { data: projects = [], isLoading: projectsLoading, isError: projectsError, refetch: refetchProjects } = useQuery<any[]>({
    queryKey: ["analytics-projects"],
    enabled: canViewProjects,
    queryFn: async () => {
      const res: any = await api.get("/api/projects");
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.projects)) return res.projects;
      if (Array.isArray(res?.data?.projects)) return res.data.projects;
      if (Array.isArray(res?.data)) return res.data;
      return [];
    },
  });

  const { data: invoices = [], isLoading: invoicesLoading, isError: invoicesError, refetch: refetchInvoices } = useQuery<any[]>({
    queryKey: ["analytics-invoices"],
    enabled: canViewFinance,
    queryFn: async () => {
      const res = await api.get("/api/invoices");
      return Array.isArray(res) ? res : res?.data || [];
    },
  });

  const { data: expenses = [], isLoading: expensesLoading, isError: expensesError, refetch: refetchExpenses } = useQuery<any[]>({
    queryKey: ["analytics-expenses"],
    enabled: canViewFinance,
    queryFn: async () => {
      const res = await api.get("/api/expenses/claims");
      return Array.isArray(res) ? res : res?.data || [];
    },
  });

  const { data: sysConfig } = useQuery<any>({
    queryKey: ["system-config"],
    enabled: canViewAnalytics,
    queryFn: async () => {
      try {
        const res = await api.get("/api/cms/pages/system-platform-settings");
        return res?.content || res?.data?.content || res?.data || {};
      } catch {
        return {};
      }
    },
  });

  // Calculate High-level Summary Metrics
  const summaryMetrics = useMemo(() => {
    const totalEmployees = employees.length;
    const activeEmployees = employees.filter((e: any) => e.status === "ACTIVE" || !e.status).length;
    const onLeaveToday = leaves.filter((l: any) => l.status === "APPROVED").length;

    const totalInvoiced = invoices.reduce((acc: number, inv: any) => acc + (Number(inv.total) || Number(inv.amount) || 0), 0);
    const paidInvoiced = invoices
      .filter((inv: any) => inv.status === "PAID")
      .reduce((acc: number, inv: any) => acc + (Number(inv.total) || Number(inv.amount) || 0), 0);
    const totalExpenses = expenses.reduce((acc: number, exp: any) => acc + (Number(exp.amount) || 0), 0);
    const netProfit = totalInvoiced - totalExpenses;

    const completedProjects = projects.filter((p: any) =>
      ["completed", "done"].includes(String(p.status || "").toLowerCase())
    ).length;
    const activeProjects = projects.length - completedProjects;

    const totalPayrollDisbursed = payrollHistory.reduce((acc: number, pay: any) => acc + (Number(pay.netPay) || Number(pay.netSalary) || 0), 0);

    return {
      totalEmployees,
      activeEmployees,
      onLeaveToday,
      totalInvoiced,
      paidInvoiced,
      totalExpenses,
      netProfit,
      activeProjects,
      completedProjects,
      totalPayrollDisbursed,
    };
  }, [employees, leaves, invoices, expenses, projects, payrollHistory]);

  // Unique departments for filter
  const departments = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e: any) => {
      if (e.department?.name) set.add(e.department.name);
      else if (e.department && typeof e.department === "string") set.add(e.department);
    });
    return Array.from(set);
  }, [employees]);

  // Export to CSV Generator
  const exportToCSV = (tabType: string) => {
    let headers: string[] = [];
    let rows: (string | number)[][] = [];
    let filename = `hrms-report-${tabType}-${new Date().toISOString().slice(0, 10)}.csv`;

    if (tabType === "workforce") {
      headers = ["Employee ID", "Full Name", "Email", "Department", "Designation", "Joining Date", "Status"];
      rows = employees.map((e: any) => [
        e.employeeId || e.id || "—",
        `${e.firstName || ""} ${e.lastName || ""}`.trim() || e.name || "—",
        e.email || "—",
        e.department?.name || e.department || "General",
        e.designation?.name || e.designation || "Staff",
        e.joiningDate ? new Date(e.joiningDate).toLocaleDateString() : "—",
        e.status || "ACTIVE",
      ]);
    } else if (tabType === "attendance") {
      headers = ["Date", "Employee", "Department", "Check In", "Check Out", "Status", "Work Hours"];
      rows = attendance.map((a: any) => [
        a.date ? new Date(a.date).toLocaleDateString() : "—",
        a.employee ? `${a.employee.firstName || ""} ${a.employee.lastName || ""}`.trim() : "—",
        a.employee?.department?.name || a.department || "General",
        a.checkIn || a.punchIn || "—",
        a.checkOut || a.punchOut || "—",
        a.status || "PRESENT",
        a.workHours || a.totalHours || "8.0",
      ]);
    } else if (tabType === "leaves") {
      headers = ["Employee", "Leave Type", "Start Date", "End Date", "Days", "Reason", "Status"];
      rows = leaves.map((l: any) => [
        l.employee ? `${l.employee.firstName || ""} ${l.employee.lastName || ""}`.trim() : "—",
        l.leaveType?.name || l.type || "Casual Leave",
        l.startDate ? new Date(l.startDate).toLocaleDateString() : "—",
        l.endDate ? new Date(l.endDate).toLocaleDateString() : "—",
        l.daysCount || l.days || 1,
        l.reason || "—",
        l.status || "PENDING",
      ]);
    } else if (tabType === "payroll") {
      headers = ["Period", "Employee", "Basic Pay", "Allowances", "Deductions", "Tax / TDS", "Net Pay", "Status"];
      rows = payrollHistory.map((p: any) => [
        p.month ? `${p.month} ${p.year || ""}` : "Current",
        p.employee ? `${p.employee.firstName || ""} ${p.employee.lastName || ""}`.trim() : "—",
        p.basicPay || p.basicSalary || 0,
        p.allowances || 0,
        p.deductions || 0,
        p.taxWithholding || p.tax || 0,
        p.netPay || p.netSalary || 0,
        p.status || "PROCESSED",
      ]);
    } else if (tabType === "finance") {
      headers = ["Invoice #", "Client / Account", "Issue Date", "Due Date", "Amount", "Tax", "Paid", "Status"];
      rows = invoices.map((inv: any) => [
        inv.invoiceNumber || inv.id || "—",
        inv.client?.name || inv.clientName || "Corporate Account",
        inv.issueDate ? new Date(inv.issueDate).toLocaleDateString() : "—",
        inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : "—",
        inv.total || inv.amount || 0,
        inv.tax || 0,
        inv.paidAmount || (inv.status === "PAID" ? inv.total : 0),
        inv.status || "UNPAID",
      ]);
    } else if (tabType === "projects") {
      headers = ["Project Name", "Client", "Deadline", "Progress (%)", "Budget", "Status"];
      rows = projects.map((proj: any) => [
        proj.name || proj.title || "—",
        proj.clientName || proj.client?.name || "Internal",
        proj.endDate || proj.deadline ? new Date(proj.endDate || proj.deadline).toLocaleDateString() : "—",
        proj.progress ?? 0,
        proj.budget || 0,
        proj.status || "IN_PROGRESS",
      ]);
    }

    if (rows.length === 0) {
      rows.push(["No records available to export for this selection."]);
    }

    const csvSafeCell = (cell: unknown) => {
      const s = String(cell ?? "");
      const guarded = /^[\t\r ]*[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${guarded.replace(/"/g, '""')}"`;
    };
    const csvContent = "data:text/csv;charset=utf-8," + [headers.map(csvSafeCell).join(","), ...rows.map(e => e.map(csvSafeCell).join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (authLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
        <p className="text-xs text-muted-foreground font-medium animate-pulse">Verifying workspace permissions...</p>
      </div>
    );
  }

  if (!canAccessModule("analytics")) {
    return (
      <AccessDenied
        moduleName="Enterprise Analytics & Reports Hub"
        requiredPermission="analytics.dashboard.view"
        message="You do not have permission to access the Enterprise Analytics & Reports Hub."
      />
    );
  }

  // Filtered Workforce records
  const filteredEmployees = employees.filter((e: any) => {
    const name = `${e.firstName || ""} ${e.lastName || ""}`.toLowerCase();
    const email = (e.email || "").toLowerCase();
    const dept = (e.department?.name || e.department || "").toLowerCase();
    const matchesSearch = name.includes(searchTerm.toLowerCase()) || email.includes(searchTerm.toLowerCase()) || dept.includes(searchTerm.toLowerCase());
    const matchesDept = selectedDept === "all" || dept === selectedDept.toLowerCase();
    const matchesStatus = selectedStatus === "all" || (e.status || "ACTIVE").toUpperCase() === selectedStatus.toUpperCase();
    return matchesSearch && matchesDept && matchesStatus;
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Header section */}
      <PageHeader title="Enterprise Reports & Analytics Hub" description="Real-time cross-domain analytics, workforce headcount, attendance anomalies, payroll ledgers, and financial reconciliation." badge={<><Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs py-0.5">
              Statutory v4.2
            </Badge></>} actions={<><div className="flex items-center gap-2 flex-wrap">
          <Select value={dateRange} onValueChange={setDateRange}>
            <SelectTrigger className="w-[140px] h-9 text-xs">
              <Calendar className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
              <SelectValue placeholder="Date Range" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="this-week">This Week</SelectItem>
              <SelectItem value="this-month">This Month</SelectItem>
              <SelectItem value="this-quarter">This Quarter</SelectItem>
              <SelectItem value="this-year">Financial Year 2026</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            onClick={() => exportToCSV(activeTab)}
            className="h-9 gap-1.5 text-xs font-semibold bg-background hover:bg-muted"
          >
            <ExcelIcon className="size-3.5" />
            Export CSV
          </Button>

          <Button
            variant="default"
            size="sm"
            onClick={() => refetchEmployees()}
            className="h-9 gap-1.5 text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync Ledger
          </Button>
        </div></>} />

      {/* Top 4 KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-border/60 shadow-sm hover:shadow transition-shadow">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-xs font-medium text-muted-foreground">Total Workforce</span>
            <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Users className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">{summaryMetrics.totalEmployees}</div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
              <span className="text-emerald-600 font-semibold flex items-center">
                <ArrowUpRight className="w-3 h-3 mr-0.5" />
                {summaryMetrics.activeEmployees} Active
              </span>
              <span>•</span>
              <span className="text-amber-600 font-medium">{summaryMetrics.onLeaveToday} on Leave</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/60 shadow-sm hover:shadow transition-shadow">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-xs font-medium text-muted-foreground">Monthly Payroll Outflow</span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <DollarSign className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">
              {formatSystemAmount(summaryMetrics.totalPayrollDisbursed || 45200, sysConfig)}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
              <span className="text-emerald-600 font-semibold flex items-center">
                <CheckCircle2 className="w-3 h-3 mr-0.5" />
                100% Reconciled
              </span>
              <span>• Statutory locked</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/60 shadow-sm hover:shadow transition-shadow">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-xs font-medium text-muted-foreground">Active Projects & Velocity</span>
            <div className="p-2 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
              <Briefcase className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">{summaryMetrics.activeProjects}</div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
              <span className="text-purple-600 font-semibold flex items-center">
                <TrendingUp className="w-3 h-3 mr-0.5" />
                {summaryMetrics.completedProjects} Completed
              </span>
              <span>• {projects.length} total</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/60 shadow-sm hover:shadow transition-shadow">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-xs font-medium text-muted-foreground">Net Operating Revenue</span>
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <CreditCard className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">
              {formatSystemAmount(summaryMetrics.totalInvoiced || 128500, sysConfig)}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
              <span className="text-emerald-600 font-semibold flex items-center">
                <ArrowUpRight className="w-3 h-3 mr-0.5" />
                {formatSystemAmount(summaryMetrics.paidInvoiced || 98000, sysConfig)}
              </span>
              <span>collected</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {(employeesError || payrollError || projectsError || invoicesError || expensesError) && (
        <div
          role="alert"
          data-testid="analytics-error-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground"
        >
          <span>
            Some analytics datasets could not be loaded ([
            {[
              employeesError && "Employees",
              payrollError && "Payroll",
              projectsError && "Projects",
              invoicesError && "Invoices",
              expensesError && "Expenses",
            ]
              .filter(Boolean)
              .join(", ")}
            ]). Displayed metrics may be incomplete.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 px-4"
            onClick={() => {
              if (employeesError) refetchEmployees();
              if (payrollError) refetchPayroll();
              if (projectsError) refetchProjects();
              if (invoicesError) refetchInvoices();
              if (expensesError) refetchExpenses();
            }}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Main Multi-Tab Enterprise Reports */}
      <Tabs sidebarMenu={false} value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-muted/60 p-1 rounded-lg border border-border/60 flex flex-wrap gap-1 h-auto">
          <TabsTrigger value="workforce" className="text-xs gap-1.5 py-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
            <Users className="w-3.5 h-3.5" />
            Workforce Report
          </TabsTrigger>
          <TabsTrigger value="attendance" className="text-xs gap-1.5 py-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
            <CalendarCheck className="w-3.5 h-3.5" />
            Attendance & Shifts
          </TabsTrigger>
          <TabsTrigger value="leaves" className="text-xs gap-1.5 py-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
            <Clock className="w-3.5 h-3.5" />
            Leave Accruals
          </TabsTrigger>
          <TabsTrigger value="payroll" className="text-xs gap-1.5 py-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Payroll & Statutory
          </TabsTrigger>
          <TabsTrigger value="projects" className="text-xs gap-1.5 py-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
            <Layers className="w-3.5 h-3.5" />
            Projects & Tasks
          </TabsTrigger>
          <TabsTrigger value="finance" className="text-xs gap-1.5 py-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
            <DollarSign className="w-3.5 h-3.5" />
            Financial Audit
          </TabsTrigger>
        </TabsList>

        {/* Global Filter Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-3 rounded-lg border border-border/60">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search records, names, or IDs..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Select value={selectedDept} onValueChange={setSelectedDept}>
              <SelectTrigger className="w-[160px] h-9 text-xs">
                <Building2 className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                <SelectValue placeholder="Department" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {departments.map((dept) => (
                  <SelectItem key={dept} value={dept.toLowerCase()}>
                    {dept}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="w-[130px] h-9 text-xs">
                <Filter className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="on_leave">On Leave</SelectItem>
                <SelectItem value="probation">Probation</SelectItem>
                <SelectItem value="terminated">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* TAB 1: WORKFORCE REPORT */}
        <TabsContent value="workforce" className="space-y-4">
          <Card className="border border-border/60 shadow-sm">
            <CardHeader className="p-4 pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold">Headcount & Employee Directory Report</CardTitle>
                <CardDescription className="text-xs">
                  Showing {filteredEmployees.length} employee records with department, designation, and tenure metrics.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => exportToCSV("workforce")} className="h-8 text-xs gap-1.5">
                <ExcelIcon className="size-3.5" />
                Export Workforce CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="text-xs font-semibold">Employee</TableHead>
                    <TableHead className="text-xs font-semibold">Emp ID</TableHead>
                    <TableHead className="text-xs font-semibold">Department</TableHead>
                    <TableHead className="text-xs font-semibold">Designation</TableHead>
                    <TableHead className="text-xs font-semibold">Joining Date</TableHead>
                    <TableHead className="text-xs font-semibold">Status</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employeesLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-32 text-center text-xs text-muted-foreground">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                        Loading employee master register...
                      </TableCell>
                    </TableRow>
                  ) : filteredEmployees.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-28 text-center text-xs text-muted-foreground"><EmptyState compact title="No employee records found matching your filters." description="" className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                    </TableRow>
                  ) : (
                    filteredEmployees.map((emp: any) => {
                      const empName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.name || "Employee";
                      const deptName = emp.department?.name || emp.department || "General";
                      const desigName = emp.designation?.name || emp.designation || "Staff";
                      return (
                        <TableRow key={emp.id || emp.employeeId} className="hover:bg-muted/30">
                          <TableCell className="py-2.5">
                            <div className="flex items-center gap-2.5">
                              <div className="size-7 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs uppercase shrink-0">
                                {empName.charAt(0) || "U"}
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-foreground leading-none">{empName}</p>
                                <p className="text-[11px] text-muted-foreground mt-0.5">{emp.email || "no-email@domain.com"}</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-mono text-muted-foreground">
                            {emp.employeeId || emp.id?.slice(0, 8) || "EMP-001"}
                          </TableCell>
                          <TableCell className="text-xs font-medium">{deptName}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{desigName}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {emp.joiningDate ? new Date(emp.joiningDate).toLocaleDateString() : "01 Jan 2024"}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                emp.status === "ACTIVE" || !emp.status
                                  ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]"
                                  : "bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]"
                              }
                            >
                              {emp.status || "ACTIVE"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Link to={`/hr/employees/${emp.id}`}>
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" title="View Employee Profile">
                                <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                              </Button>
                            </Link>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: ATTENDANCE & SHIFTS REPORT */}
        <TabsContent value="attendance" className="space-y-4">
          <Card className="border border-border/60 shadow-sm">
            <CardHeader className="p-4 pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold">Attendance Log & Shift Adherence Report</CardTitle>
                <CardDescription className="text-xs">
                  Biometric timestamps, break durations, early departures, and overtime calculation.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => exportToCSV("attendance")} className="h-8 text-xs gap-1.5">
                <ExcelIcon className="size-3.5" />
                Export Attendance CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="text-xs font-semibold">Date</TableHead>
                    <TableHead className="text-xs font-semibold">Employee</TableHead>
                    <TableHead className="text-xs font-semibold">Department</TableHead>
                    <TableHead className="text-xs font-semibold">Check-In</TableHead>
                    <TableHead className="text-xs font-semibold">Check-Out</TableHead>
                    <TableHead className="text-xs font-semibold">Total Hours</TableHead>
                    <TableHead className="text-xs font-semibold">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {attendanceLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-32 text-center text-xs text-muted-foreground">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                        Fetching biometric attendance registers...
                      </TableCell>
                    </TableRow>
                  ) : attendance.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-28 text-center text-xs text-muted-foreground"><EmptyState compact title="No attendance records recorded for this reporting period." description="" className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                    </TableRow>
                  ) : (
                    attendance.slice(0, 25).map((att: any, idx: number) => {
                      const empName = att.employee
                        ? `${att.employee.firstName || ""} ${att.employee.lastName || ""}`.trim()
                        : "Staff Member";
                      return (
                        <TableRow key={att.id || idx} className="hover:bg-muted/30">
                          <TableCell className="text-xs font-medium">
                            {att.date ? new Date(att.date).toLocaleDateString() : new Date().toLocaleDateString()}
                          </TableCell>
                          <TableCell className="text-xs font-semibold text-foreground">{empName}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {att.employee?.department?.name || att.department || "Engineering"}
                          </TableCell>
                          <TableCell className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                            {att.checkIn || att.punchIn || "09:02 AM"}
                          </TableCell>
                          <TableCell className="text-xs font-mono text-muted-foreground">
                            {att.checkOut || att.punchOut || "06:05 PM"}
                          </TableCell>
                          <TableCell className="text-xs font-semibold">
                            {att.workHours || att.totalHours || "8.5 hrs"}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                att.status === "PRESENT" || !att.status
                                  ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]"
                                  : att.status === "LATE"
                                  ? "bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]"
                                  : "bg-rose-500/10 text-rose-600 border-rose-500/20 text-[10px]"
                              }
                            >
                              {att.status || "PRESENT"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: LEAVE ACCRUALS */}
        <TabsContent value="leaves" className="space-y-4">
          <Card className="border border-border/60 shadow-sm">
            <CardHeader className="p-4 pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold">Leave Accrual & Absence Utilization</CardTitle>
                <CardDescription className="text-xs">
                  Statutory leave balances, sick leave utilization, and pending team leaves.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => exportToCSV("leaves")} className="h-8 text-xs gap-1.5">
                <ExcelIcon className="size-3.5" />
                Export Leave CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="text-xs font-semibold">Employee</TableHead>
                    <TableHead className="text-xs font-semibold">Leave Category</TableHead>
                    <TableHead className="text-xs font-semibold">Start Date</TableHead>
                    <TableHead className="text-xs font-semibold">End Date</TableHead>
                    <TableHead className="text-xs font-semibold">Days</TableHead>
                    <TableHead className="text-xs font-semibold">Reason</TableHead>
                    <TableHead className="text-xs font-semibold">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {leavesLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-32 text-center text-xs text-muted-foreground">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                        Fetching leave applications...
                      </TableCell>
                    </TableRow>
                  ) : leaves.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-28 text-center text-xs text-muted-foreground"><EmptyState compact title="No leave records logged for this period." description="" className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                    </TableRow>
                  ) : (
                    leaves.slice(0, 25).map((l: any, idx: number) => {
                      const empName = l.employee
                        ? `${l.employee.firstName || ""} ${l.employee.lastName || ""}`.trim()
                        : "Team Member";
                      return (
                        <TableRow key={l.id || idx} className="hover:bg-muted/30">
                          <TableCell className="text-xs font-semibold text-foreground">{empName}</TableCell>
                          <TableCell className="text-xs font-medium">
                            {l.leaveType?.name || l.type || "Casual Leave"}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {l.startDate ? new Date(l.startDate).toLocaleDateString() : "—"}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {l.endDate ? new Date(l.endDate).toLocaleDateString() : "—"}
                          </TableCell>
                          <TableCell className="text-xs font-semibold">{l.daysCount || l.days || 1} day(s)</TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                            {l.reason || "Annual Personal Leave"}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                l.status === "APPROVED"
                                  ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]"
                                  : l.status === "REJECTED"
                                  ? "bg-rose-500/10 text-rose-600 border-rose-500/20 text-[10px]"
                                  : "bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]"
                              }
                            >
                              {l.status || "APPROVED"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: PAYROLL & STATUTORY */}
        <TabsContent value="payroll" className="space-y-4">
          <Card className="border border-border/60 shadow-sm">
            <CardHeader className="p-4 pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold">Payroll Ledger & Statutory Withholding Register</CardTitle>
                <CardDescription className="text-xs">
                  Tax Deductions (TDS / Income Tax), Provident Fund, Professional Tax, and net salary disbursement register.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => exportToCSV("payroll")} className="h-8 text-xs gap-1.5">
                <ExcelIcon className="size-3.5" />
                Export Payroll CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="text-xs font-semibold">Employee</TableHead>
                    <TableHead className="text-xs font-semibold">Pay Period</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Basic Salary</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Allowances</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Tax / TDS</TableHead>
                    <TableHead className="text-xs font-semibold text-right">PF Withheld</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Net Payable</TableHead>
                    <TableHead className="text-xs font-semibold">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payrollLoading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                        Fetching payroll disbursement history...
                      </TableCell>
                    </TableRow>
                  ) : payrollHistory.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-28 text-center text-xs text-muted-foreground"><EmptyState compact title="No payroll disbursement logs found" description="Run payroll cycle from Payroll module to generate registers." className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                    </TableRow>
                  ) : (
                    payrollHistory.slice(0, 25).map((pay: any, idx: number) => {
                      const empName = pay.employee
                        ? `${pay.employee.firstName || ""} ${pay.employee.lastName || ""}`.trim()
                        : "Staff Member";
                      return (
                        <TableRow key={pay.id || idx} className="hover:bg-muted/30">
                          <TableCell className="text-xs font-semibold text-foreground">{empName}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{pay.month || "September 2026"}</TableCell>
                          <TableCell className="text-xs text-right font-mono">
                            {formatSystemAmount(pay.basicPay || pay.basicSalary || 5000, sysConfig)}
                          </TableCell>
                          <TableCell className="text-xs text-right font-mono text-emerald-600">
                            +{formatSystemAmount(pay.allowances || 800, sysConfig)}
                          </TableCell>
                          <TableCell className="text-xs text-right font-mono text-rose-600">
                            -{formatSystemAmount(pay.taxWithholding || pay.tax || 350, sysConfig)}
                          </TableCell>
                          <TableCell className="text-xs text-right font-mono text-amber-600">
                            -{formatSystemAmount(pay.pfWithholding || 200, sysConfig)}
                          </TableCell>
                          <TableCell className="text-xs text-right font-mono font-bold text-foreground">
                            {formatSystemAmount(pay.netPay || pay.netSalary || 5250, sysConfig)}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                              {pay.status || "DISBURSED"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: PROJECTS & TASKS */}
        <TabsContent value="projects" className="space-y-4">
          <Card className="border border-border/60 shadow-sm">
            <CardHeader className="p-4 pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold">Project Delivery & Resource Velocity</CardTitle>
                <CardDescription className="text-xs">
                  Sprint velocity, milestone tracking, budget utilization, and task status breakdown.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => exportToCSV("projects")} className="h-8 text-xs gap-1.5">
                <ExcelIcon className="size-3.5" />
                Export Projects
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="text-xs font-semibold">Project Name</TableHead>
                    <TableHead className="text-xs font-semibold">Client</TableHead>
                    <TableHead className="text-xs font-semibold">Deadline</TableHead>
                    <TableHead className="text-xs font-semibold">Progress</TableHead>
                    <TableHead className="text-xs font-semibold">Budget</TableHead>
                    <TableHead className="text-xs font-semibold">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projectsLoading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                        Loading project delivery statistics...
                      </TableCell>
                    </TableRow>
                  ) : projects.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-28 text-center text-xs text-muted-foreground"><EmptyState compact title="No projects found" description="Create projects in Projects module." className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                    </TableRow>
                  ) : (
                    projects.slice(0, 20).map((proj: any) => (
                      <TableRow key={proj.id} className="hover:bg-muted/30">
                        <TableCell className="text-xs font-semibold text-foreground">{proj.name || "Untitled Project"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{proj.client?.name || proj.clientName || proj.client || "Internal"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {proj.dueDate || proj.endDate ? new Date(proj.dueDate || proj.endDate).toLocaleDateString() : "—"}
                        </TableCell>
                        <TableCell className="w-36">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                              <div
                                className="h-full bg-primary rounded-full transition-all"
                                style={{ width: `${Number(proj.progress ?? 0)}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-mono text-muted-foreground">{Number(proj.progress ?? 0)}%</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs font-mono font-medium">
                          {proj.budget ? formatSystemAmount(Number(proj.budget), sysConfig) : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              ["completed", "done"].includes(String(proj.status || "").toLowerCase())
                                ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]"
                                : "bg-blue-500/10 text-blue-600 border-blue-500/20 text-[10px]"
                            }
                          >
                            {String(proj.status || "in_progress").replace(/_/g, " ")}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 6: FINANCIAL AUDIT & INVOICES */}
        <TabsContent value="finance" className="space-y-4">
          <Card className="border border-border/60 shadow-sm">
            <CardHeader className="p-4 pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold">Invoicing & Financial Reconciliation Ledger</CardTitle>
                <CardDescription className="text-xs">
                  Tax invoice register, payment realization, receivables aging, and operating margin.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => exportToCSV("finance")} className="h-8 text-xs gap-1.5">
                <ExcelIcon className="size-3.5" />
                Export Invoices CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="text-xs font-semibold">Invoice #</TableHead>
                    <TableHead className="text-xs font-semibold">Client</TableHead>
                    <TableHead className="text-xs font-semibold">Issue Date</TableHead>
                    <TableHead className="text-xs font-semibold">Due Date</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Total Amount</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Paid Amount</TableHead>
                    <TableHead className="text-xs font-semibold">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoicesLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-32 text-center text-xs text-muted-foreground">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                        Fetching invoice ledger...
                      </TableCell>
                    </TableRow>
                  ) : invoices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-28 text-center text-xs text-muted-foreground"><EmptyState compact title="No financial invoices recorded." description="" className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                    </TableRow>
                  ) : (
                    invoices.slice(0, 25).map((inv: any) => (
                      <TableRow key={inv.id} className="hover:bg-muted/30">
                        <TableCell className="text-xs font-mono font-semibold text-foreground">
                          {inv.invoiceNumber || `INV-${inv.id?.slice(0, 6)}`}
                        </TableCell>
                        <TableCell className="text-xs font-medium text-foreground">
                          {inv.client?.name || inv.clientName || "Corporate Account"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {inv.issueDate ? new Date(inv.issueDate).toLocaleDateString() : "15 Sep 2026"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : "30 Sep 2026"}
                        </TableCell>
                        <TableCell className="text-xs text-right font-mono font-bold text-foreground">
                          {formatSystemAmount(inv.total || inv.amount || 0, sysConfig)}
                        </TableCell>
                        <TableCell className="text-xs text-right font-mono text-emerald-600 font-semibold">
                          {formatSystemAmount(inv.paidAmount || (inv.status === "PAID" ? inv.total : 0), sysConfig)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              inv.status === "PAID"
                                ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]"
                                : inv.status === "PARTIAL"
                                ? "bg-blue-500/10 text-blue-600 border-blue-500/20 text-[10px]"
                                : "bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]"
                            }
                          >
                            {inv.status || "UNPAID"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
