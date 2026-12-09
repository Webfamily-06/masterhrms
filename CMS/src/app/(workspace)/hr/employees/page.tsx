'use client';
import { useState, useMemo } from "react";
import { createFileRoute, Link, useRouterState } from "@/src/lib/router-compat";
import { format } from "date-fns";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useMasterList } from "@/hooks/use-master-list";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { StandardPagination } from "@/components/ui/standard-pagination";
import { GlobalExportDropdown } from "@/components/ui/global-export-dropdown";
import { exportToExcel, exportToPdf, ExportColumn } from "@/lib/export-utils";
import { useGlobalListSelection } from "@/hooks/useGlobalListSelection";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
  Users,
  UserPlus,
  UploadCloud,
  Eye,
  EyeOff,
  Edit,
  KeyRound,
  Lock,
  Unlock,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  UserX,
  Calendar,
  Filter,
  List,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  ArrowUpDown,
  Trash2,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzStatusPill,
} from "@/components/humanizen/hz-ui";


export interface EmployeeItem {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  position?: string | null;
  employmentType: "full_time" | "part_time" | "contract" | "intern" | "fixed_term" | string;
  status: "active" | "on_leave" | "terminated" | string;
  joinedAt?: string | null;
  avatarUrl?: string | null;
  loginStatus?: "active" | "inactive" | string;
  userId?: string | null;
  department?: { id: string; name: string } | null;
  branch?: { id: string; name: string; code?: string } | null;
  designation?: { id: string; name: string } | null;
  manager?: { id: string; firstName: string; lastName: string; employeeCode: string } | null;
  allowedActions?: string[];
}

function formatEmploymentType(type?: string): string {
  if (!type) return "—";
  switch (type.toLowerCase()) {
    case "full_time":
      return "Full Time";
    case "part_time":
      return "Part Time";
    case "contract":
      return "Contract";
    case "intern":
      return "Intern";
    case "fixed_term":
      return "Fixed-Term (FTE)";
    default:
      return type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }
}
function getStatusBadge(status?: string) {
  const norm = (status || "").toLowerCase();
  switch (norm) {
    case "active":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
          Active
        </span>
      );
    case "probation":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
          Probation
        </span>
      );
    case "on_leave":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
          On Leave
        </span>
      );
    case "terminated":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
          Terminated
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 capitalize">
          {status || "Inactive"}
        </span>
      );
  }
}

function getLoginStatusBadge(loginStatus?: string, userId?: string | null) {
  const isActive = loginStatus === "active" || (!loginStatus && Boolean(userId));
  if (isActive) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
        Active
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
      Inactive
    </span>
  );
}

const employeeExportColumns: ExportColumn[] = [
  { header: "Employee Code", key: "employeeCode" },
  { header: "First Name", key: "firstName" },
  { header: "Last Name", key: "lastName" },
  { header: "Email", key: "email" },
  { header: "Phone", key: "phone" },
  { header: "Department", key: "department" },
  { header: "Designation", key: "designation" },
  { header: "Branch", key: "branch" },
  { header: "Employment Type", key: "employmentType" },
  {
    header: "Joining Date",
    key: "joinedAt",
    format: (val: any) => (val ? format(new Date(val), "yyyy-MM-dd") : ""),
  },
  { header: "Status", key: "status" },
];

export default function EmployeesDirectoryPage() {
  const currentPath = useRouterState({ select: (r) => r.location.pathname });
  const isEmployeePortal = currentPath.startsWith("/me");
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [compactRows, setCompactRows] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    employeeCode: true,
    department: true,
    designation: true,
    type: true,
    branch: true,
    status: true,
    joined: true,
    login: true,
  });
  const toggleCol = (key: keyof typeof visibleCols) =>
    setVisibleCols((prev) => ({ ...prev, [key]: !prev[key] }));
  const [selectedBranch, setSelectedBranch] = useState("all");
  const [selectedDept, setSelectedDept] = useState("all");
  const [selectedDesignation, setSelectedDesignation] = useState("all");
  const [selectedEmploymentType, setSelectedEmploymentType] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");

  // Action Dialog States
  const [passwordTargetEmployee, setPasswordTargetEmployee] = useState<EmployeeItem | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const [statusTargetEmployee, setStatusTargetEmployee] = useState<EmployeeItem | null>(null);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);

  const [deleteTargetEmployee, setDeleteTargetEmployee] = useState<EmployeeItem | null>(null);
  const [isDeletingEmployee, setIsDeletingEmployee] = useState(false);

  const handleOpenPasswordModal = (emp: EmployeeItem) => {
    setPasswordTargetEmployee(emp);
    setNewPassword("");
    setConfirmPassword("");
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setPasswordError(null);
  };

  const handleClosePasswordModal = () => {
    setPasswordTargetEmployee(null);
    setNewPassword("");
    setConfirmPassword("");
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setPasswordError(null);
  };

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTargetEmployee) return;

    if (!newPassword.trim()) {
      setPasswordError("New password is required.");
      return;
    }
    if (newPassword.trim().length < 6) {
      setPasswordError("Password must be at least 6 characters long.");
      return;
    }
    if (!confirmPassword.trim()) {
      setPasswordError("Please confirm your new password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }

    try {
      setIsChangingPassword(true);
      setPasswordError(null);

      const res = await api.post(`/hr/employees/${passwordTargetEmployee.id}/password`, {
        newPassword: newPassword.trim(),
        confirmPassword: confirmPassword.trim(),
      });

      toast.success(res?.message || `Password successfully changed for ${passwordTargetEmployee.firstName} ${passwordTargetEmployee.lastName}.`);
      handleClosePasswordModal();
      queryClient.invalidateQueries({ queryKey: ["hr-employees-list"] });
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || "Failed to update employee password.";
      setPasswordError(msg);
      toast.error(msg);
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!statusTargetEmployee) return;

    try {
      setIsTogglingStatus(true);
      const res = await api.post(`/hr/employees/${statusTargetEmployee.id}/toggle-account-status`);
      toast.success(res?.message || "Employee account status updated successfully.");
      setStatusTargetEmployee(null);
      queryClient.invalidateQueries({ queryKey: ["hr-employees-list"] });
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || "Failed to update account status.";
      toast.error(msg);
    } finally {
      setIsTogglingStatus(false);
    }
  };

  const handleDeleteEmployee = async () => {
    if (!deleteTargetEmployee) return;

    try {
      setIsDeletingEmployee(true);
      const res = await api.delete(`/employees/${deleteTargetEmployee.id}`);
      toast.success(
        res?.message ||
          `Employee ${deleteTargetEmployee.firstName} ${deleteTargetEmployee.lastName} deleted successfully.`
      );
      setDeleteTargetEmployee(null);
      queryClient.invalidateQueries({ queryKey: ["hr-employees-list"] });
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || "Failed to delete employee.";
      toast.error(msg);
    } finally {
      setIsDeletingEmployee(false);
    }
  };

  // Fetch branches, departments, and designations for filter toolbars
  const { data: branches = [] } = useQuery({
    queryKey: ["filter-branches"],
    queryFn: async () => {
      const res = await api.get("/hr/organization/branches", { params: { limit: 100 } });
      return res?.items || res?.data || (Array.isArray(res) ? res : []);
    },
  });

  const { data: departments = [] } = useQuery({
    queryKey: ["filter-departments"],
    queryFn: async () => {
      const res = await api.get("/hr/organization/departments", { params: { limit: 100 } });
      return res?.items || res?.data || (Array.isArray(res) ? res : []);
    },
  });

  const { data: designations = [] } = useQuery({
    queryKey: ["filter-designations"],
    queryFn: async () => {
      const res = await api.get("/hr/organization/designations", { params: { limit: 100 } });
      return res?.items || res?.data || (Array.isArray(res) ? res : []);
    },
  });

  const {
    data: employees,
    total,
    totalPages,
    statusCounts,
    page,
    limit,
    setPage,
    setLimit,
    search,
    setSearch,
    sortBy,
    setSortBy,
    sortOrder,
    setSortOrder,
    isLoading,
    isError,
    refetch,
  } = useMasterList<EmployeeItem>({
    endpoint: isEmployeePortal ? "/me/employees" : "/hr/employees",
    queryKey: isEmployeePortal ? "me-employees-list" : "hr-employees-list",
    defaultLimit: 10,
    defaultSortBy: "joinedAt",
    defaultSortOrder: "desc",
    extraParams: {
      branchId: selectedBranch !== "all" ? selectedBranch : undefined,
      departmentId: selectedDept !== "all" ? selectedDept : undefined,
      designationId: selectedDesignation !== "all" ? selectedDesignation : undefined,
      employmentType: selectedEmploymentType !== "all" ? selectedEmploymentType : undefined,
      status: selectedStatus !== "all" ? selectedStatus : undefined,
    },
  });

  const handleResetFilters = () => {
    setSelectedBranch("all");
    setSelectedDept("all");
    setSelectedDesignation("all");
    setSelectedEmploymentType("all");
    setSelectedStatus("all");
    setSearch("");
    setPage(1);
  };

  const startRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = Math.min(page * limit, total);

  // Status counts from real database records
  const allCount = statusCounts?.all ?? total;
  const activeCount = statusCounts?.active ?? 0;
  const inactiveCount = statusCounts?.inactive ?? 0;
  const probationCount = statusCounts?.probation ?? 0;
  const termCount = statusCounts?.terminated ?? 0;

  const visibleEmployeeIds = useMemo(() => employees.map((e) => e.id), [employees]);

  const {
    selectedIds,
    selectedCount,
    isSelected,
    toggleRow,
    selectAllVisible,
    clearSelection,
    isAllVisibleSelected,
    isSomeVisibleSelected,
  } = useGlobalListSelection(employees);

  const bulkStatusMutation = useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: string }) => {
      const res = await api.post("/hr/employees/bulk-status", { ids, status });
      return (res as any)?.data ?? res;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["hr-employees-list"] });
      toast.success(data?.message || "Employee statuses updated successfully.");
      clearSelection();
    },
    onError: (err: any) => {
      toast.error((err?.response?.data?.error || err?.message) || "Failed to update employee status.");
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const res = await api.post("/hr/employees/bulk-delete", { ids });
      return (res as any)?.data ?? res;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["hr-employees-list"] });
      toast.success(data?.message || "Selected employees deactivated.");
      clearSelection();
    },
    onError: (err: any) => {
      toast.error((err?.response?.data?.error || err?.message) || "Failed to deactivate employees.");
    },
  });

  const getExportData = () => {
    const source = selectedCount > 0
      ? employees.filter((e) => selectedIds.has(e.id))
      : employees;

    return source.map((emp) => ({
      employeeCode: emp.employeeCode || "—",
      firstName: emp.firstName,
      lastName: emp.lastName,
      email: emp.email || "—",
      phone: emp.phone || "—",
      department: emp.department?.name || "—",
      designation: emp.designation?.name || emp.position || "—",
      branch: emp.branch?.name || "—",
      employmentType: formatEmploymentType(emp.employmentType),
      joinedAt: emp.joinedAt,
      status: emp.status || "active",
    }));
  };

  const handleExportExcel = async () => {
    await exportToExcel({
      title: "Employees Directory",
      columns: employeeExportColumns,
      data: getExportData(),
      filename: `employees-directory-${format(new Date(), "yyyyMMdd")}`,
      sheetName: "Employees",
    });
    toast.success(`Exported ${getExportData().length} employees to Excel.`);
  };

  const handleExportPdf = () => {
    exportToPdf({
      title: "Employees Directory",
      columns: employeeExportColumns,
      data: getExportData(),
      filename: `employees-directory-${format(new Date(), "yyyyMMdd")}`,
    });
    toast.success(`Exported ${getExportData().length} employees to PDF.`);
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <HzPageHeader
        title="Employees Directory"
        description="Search, filter, import, export, and manage employee records across all branches and departments."
        badge={<HzStatusPill label={`${allCount} Total`} tone="brand" />}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {!isEmployeePortal && (
              <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs gap-1.5">
                <Link to="/hr/employees/import">
                  <UploadCloud className="h-3.5 w-3.5 text-primary" />
                  Bulk Import
                </Link>
              </Button>
            )}
            <GlobalExportDropdown
              onExportExcel={handleExportExcel}
              onExportPdf={handleExportPdf}
              disabled={employees.length === 0}
            />
            {!isEmployeePortal && (
              <Button
                asChild
                size="sm"
                className="gap-1.5 h-9 rounded-lg text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs"
              >
                <Link to="/hr/employees/new">
                  <UserPlus className="h-3.5 w-3.5" />
                  Add Employee
                </Link>
              </Button>
            )}
          </div>
        }
      />

      {/* HumaniZen Module 04 Live Workforce KPI Strip */}
      <HzKpiStrip>
        <HzKpiCard
          label="Total Workforce"
          value={allCount}
          delta={`${departments.length} Depts`}
          deltaTone="brand"
          subtitle={`${branches.length} branch(es) configured`}
          tone="brand"
          icon={<Users className="size-5" />}
        />
        <HzKpiCard
          label="Active Employees"
          value={activeCount}
          delta={allCount > 0 ? `${Math.round((activeCount / allCount) * 100)}%` : "0%"}
          deltaTone="success"
          subtitle="Currently active in directory"
          tone="success"
          icon={<CheckCircle2 className="size-5" />}
        />
        <HzKpiCard
          label="On Probation"
          value={probationCount}
          delta="Review Track"
          deltaTone="warning"
          subtitle="Trial evaluation period"
          tone="warning"
          icon={<Clock className="size-5" />}
        />
        <HzKpiCard
          label="Inactive / Exited"
          value={inactiveCount + termCount}
          delta={`${termCount} Exited`}
          deltaTone="neutral"
          subtitle={`${inactiveCount} inactive accounts`}
          tone="neutral"
          icon={<UserX className="size-5" />}
        />
      </HzKpiStrip>

      {/* ── Filter & Search Toolbar Container ── */}
      <div className="rounded-xl border bg-card p-4 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search..."
              className="pl-9 h-10 text-xs bg-background"
            />
          </div>

          {/* Quick Selects */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Branch Filter */}
            <Select
              value={selectedBranch}
              onValueChange={(val) => {
                setSelectedBranch(val);
                setSelectedDept("all");
                setSelectedDesignation("all");
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[145px] h-10 text-xs bg-background">
                <SelectValue placeholder="All Branches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Branches</SelectItem>
                {branches.map((b: any) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Department Filter (Cascaded by Branch) */}
            <Select
              value={selectedDept}
              onValueChange={(val) => {
                setSelectedDept(val);
                setSelectedDesignation("all");
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[160px] h-10 text-xs bg-background">
                <SelectValue placeholder="All Departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {(selectedBranch === "all"
                  ? departments
                  : departments.filter(
                      (d: any) => d.branchId === selectedBranch || d.branch?.id === selectedBranch
                    )
                ).map((d: any) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Designation Filter (Cascaded by Department / Branch) */}
            <Select
              value={selectedDesignation}
              onValueChange={(val) => {
                setSelectedDesignation(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[160px] h-10 text-xs bg-background">
                <SelectValue placeholder="All Designations" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Designations</SelectItem>
                {designations
                  .filter((dg: any) => {
                    if (selectedDept !== "all") {
                      return dg.departmentId === selectedDept || dg.department?.id === selectedDept;
                    }
                    if (selectedBranch !== "all") {
                      return (
                        dg.department?.branchId === selectedBranch ||
                        dg.department?.branch?.id === selectedBranch
                      );
                    }
                    return true;
                  })
                  .map((d: any) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>

            {/* Advanced Filters Popover */}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="h-10 text-xs gap-1.5 px-3 bg-background">
                  <Filter className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Filters</span>
                  {(selectedEmploymentType !== "all" || selectedStatus !== "all") && (
                    <span className="ml-1 h-2 w-2 rounded-full bg-emerald-500" />
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-4 space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                  <h4 className="font-semibold text-sm text-foreground">Advanced Filters</h4>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1"
                    onClick={handleResetFilters}
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </Button>
                </div>
                <div className="space-y-3 text-xs">
                  <div className="space-y-1.5">
                    <label className="font-medium text-foreground">Employee Type</label>
                    <Select
                      value={selectedEmploymentType}
                      onValueChange={(val) => {
                        setSelectedEmploymentType(val);
                        setPage(1);
                      }}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="All Employee Types" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Employee Types</SelectItem>
                        <SelectItem value="full_time">Full Time</SelectItem>
                        <SelectItem value="part_time">Part Time</SelectItem>
                        <SelectItem value="contract">Contract</SelectItem>
                        <SelectItem value="fixed_term">Fixed-Term (FTE)</SelectItem>
                        <SelectItem value="intern">Intern</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            {/* HumaniZen 04.3 View Settings Popover (Columns & Density) */}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="h-10 text-xs gap-1.5 px-3 bg-background">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                  <span>View</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 p-4 space-y-3 rounded-xl">
                <div className="flex items-center justify-between border-b border-border/60 pb-2">
                  <h4 className="font-semibold text-xs text-foreground">View Settings</h4>
                  <button
                    type="button"
                    onClick={() => {
                      setCompactRows(false);
                      setVisibleCols({
                        employeeCode: true,
                        department: true,
                        designation: true,
                        type: true,
                        branch: true,
                        status: true,
                        joined: true,
                        login: true,
                      });
                    }}
                    className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
                <div className="space-y-2 text-xs">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Visible Columns
                  </p>
                  {[
                    { key: "employeeCode" as const, label: "Employee ID" },
                    { key: "department" as const, label: "Department" },
                    { key: "designation" as const, label: "Designation" },
                    { key: "type" as const, label: "Employment Type" },
                    { key: "branch" as const, label: "Branch" },
                    { key: "status" as const, label: "Status" },
                    { key: "joined" as const, label: "Joined Date" },
                    { key: "login" as const, label: "Login Status" },
                  ].map((col) => (
                    <label key={col.key} className="flex items-center gap-2 cursor-pointer py-0.5">
                      <Checkbox
                        checked={visibleCols[col.key]}
                        onCheckedChange={() => toggleCol(col.key)}
                      />
                      <span className="text-foreground">{col.label}</span>
                    </label>
                  ))}
                </div>
                <div className="border-t border-border/60 pt-2.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">Compact Row Density</span>
                  <Checkbox
                    checked={compactRows}
                    onCheckedChange={(v) => setCompactRows(Boolean(v))}
                  />
                </div>
              </PopoverContent>
            </Popover>

            {/* View Mode Toggle Button Group */}
            <div className="flex items-center rounded-lg border bg-muted/40 p-0.5 gap-0.5">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-label="List View"
                title="List View"
                className={cn(
                  "flex items-center justify-center h-9 w-9 rounded-md transition-colors",
                  viewMode === "list"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Grid View"
                title="Grid View"
                className={cn(
                  "flex items-center justify-center h-9 w-9 rounded-md transition-colors",
                  viewMode === "grid"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* ── Status Tabs Row (Real Database Tallies) ── */}
        <div className="flex items-center gap-2 overflow-x-auto pt-1 scrollbar-none border-t border-border/50">
          {[
            { id: "all", label: "All", count: allCount, icon: LayoutGrid },
            { id: "active", label: "Active", count: activeCount, icon: CheckCircle2, color: "text-emerald-500" },
            { id: "inactive", label: "Inactive", count: inactiveCount, icon: XCircle, color: "text-slate-400" },
            { id: "probation", label: "Probation", count: probationCount, icon: Clock, color: "text-amber-500" },
            { id: "terminated", label: "Terminated", count: termCount, icon: UserX, color: "text-rose-500" },
          ].map((tab) => {
            const Icon = tab.icon;
            const isSelected = selectedStatus === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSelectedStatus(tab.id);
                  setPage(1);
                }}
                className={cn(
                  "flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap",
                  isSelected
                    ? "bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary font-semibold ring-1 ring-primary/30"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                )}
              >
                <Icon className={cn("h-3.5 w-3.5", tab.color)} />
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[11px] font-semibold transition-colors",
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Error Banner State ── */}
      {isError && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-center space-y-2">
          <p className="text-sm font-medium text-destructive">Failed to load employee records from backend.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()} className="text-xs gap-1.5">
            <RotateCcw className="h-3 w-3" />
            Retry
          </Button>
        </div>
      )}

      {/* ── Selection Action Bar ── */}
      {!isEmployeePortal && selectedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-muted/60 border rounded-lg animate-in fade-in-50">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-primary/10 text-primary">
              {selectedCount} selected
            </span>
            <Button variant="ghost" size="sm" onClick={clearSelection} className="h-7 text-xs">
              Clear
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs text-emerald-600 border-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
              onClick={() => bulkStatusMutation.mutate({ ids: Array.from(selectedIds), status: "active" })}
              disabled={bulkStatusMutation.isPending}
            >
              Activate
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs text-amber-600 border-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40"
              onClick={() => bulkStatusMutation.mutate({ ids: Array.from(selectedIds), status: "inactive" })}
              disabled={bulkStatusMutation.isPending}
            >
              Deactivate
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
                >
                  Deactivate Selected
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Deactivate Selected Employees</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to deactivate {selectedCount} selected employee(s)? Their account access will be revoked while preserving history.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                    onClick={() => bulkDeleteMutation.mutate(Array.from(selectedIds))}
                  >
                    Confirm Deactivate
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      )}

      {/* ── Data Display: List View vs Grid View ── */}
      {viewMode === "list" ? (
        <div className="rounded-xl border bg-card shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10 text-center">
                    <Checkbox
                      checked={isAllVisibleSelected(visibleEmployeeIds) ? true : isSomeVisibleSelected(visibleEmployeeIds) ? "indeterminate" : false}
                      onCheckedChange={() => selectAllVisible(visibleEmployeeIds)}
                      aria-label="Select all visible employees"
                    />
                  </TableHead>
                  <TableHead className="min-w-[180px] px-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (sortBy === "firstName") {
                          setSortOrder(sortOrder === "asc" ? "desc" : "asc");
                        } else {
                          setSortBy("firstName");
                          setSortOrder("asc");
                        }
                      }}
                      className="flex items-center gap-1.5 hover:text-foreground text-xs font-semibold"
                    >
                      <span>Name</span>
                      <ArrowUpDown className="h-3 w-3 text-muted-foreground" />
                    </button>
                  </TableHead>
                  {visibleCols.employeeCode && <TableHead className="text-xs font-semibold px-2.5 whitespace-nowrap">Employee ID</TableHead>}
                  {visibleCols.department && <TableHead className="text-xs font-semibold px-2.5">Department</TableHead>}
                  {visibleCols.designation && <TableHead className="text-xs font-semibold px-2.5">Designation</TableHead>}
                  {visibleCols.type && <TableHead className="text-xs font-semibold px-2.5 whitespace-nowrap">Type</TableHead>}
                  {visibleCols.branch && <TableHead className="text-xs font-semibold px-2.5">Branch</TableHead>}
                  {visibleCols.status && <TableHead className="text-xs font-semibold px-2.5 whitespace-nowrap">Status</TableHead>}
                  {visibleCols.joined && <TableHead className="text-xs font-semibold px-2.5 whitespace-nowrap">Joined</TableHead>}
                  {visibleCols.login && <TableHead className="text-xs font-semibold px-2.5 whitespace-nowrap">Login</TableHead>}
                  <TableHead className="sticky right-0 z-10 bg-muted/95 backdrop-blur-xs text-right text-xs font-semibold px-3 shadow-[-6px_0_10px_-6px_rgba(0,0,0,0.1)] whitespace-nowrap">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={11} className="py-16 text-center text-sm text-muted-foreground">
                      Loading employee workforce...
                    </TableCell>
                  </TableRow>
                ) : employees.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="py-16 text-center text-sm text-muted-foreground">
                      <div className="space-y-3">
                        <Users className="mx-auto h-8 w-8 text-muted-foreground/60" />
                        <p className="font-medium text-foreground">No employees found matching the specified filters.</p>
                        <Button variant="outline" size="sm" onClick={handleResetFilters} className="text-xs gap-1.5">
                          <RotateCcw className="h-3 w-3" />
                          Reset Filters
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  employees.map((emp) => {
                    const checked = isSelected(emp.id);
                    return (
                      <TableRow
                        key={emp.id}
                        data-state={checked ? "selected" : undefined}
                        className={cn(
                          "hover:bg-muted/40 transition-colors cursor-pointer",
                          compactRows && "[&>td]:py-1.5"
                        )}
                        onClick={() => toggleRow(emp.id)}
                      >
                        <TableCell className="w-10 text-center" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleRow(emp.id)}
                            aria-label={`Select employee ${emp.firstName} ${emp.lastName}`}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9 shrink-0 ring-1 ring-border/50">
                              {emp.avatarUrl ? (
                                <AvatarImage src={emp.avatarUrl} alt={`${emp.firstName} ${emp.lastName}`} />
                              ) : null}
                              <AvatarFallback className="bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold text-xs">
                                {emp.firstName?.slice(0, 1)?.toUpperCase()}
                                {emp.lastName?.slice(0, 1)?.toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="font-semibold text-sm text-foreground">
                                {emp.firstName} {emp.lastName}
                              </div>
                              <div className="text-xs text-muted-foreground truncate max-w-[200px]">
                                {emp.email}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        {visibleCols.employeeCode && (
                          <TableCell>
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                              {emp.employeeCode}
                            </span>
                          </TableCell>
                        )}
                        {visibleCols.department && (
                          <TableCell className="text-sm font-medium text-foreground">
                            {emp.department?.name || "—"}
                          </TableCell>
                        )}
                        {visibleCols.designation && (
                          <TableCell className="text-sm text-foreground">
                            {emp.designation?.name || emp.position || "—"}
                          </TableCell>
                        )}
                        {visibleCols.type && (
                          <TableCell className="text-xs text-muted-foreground capitalize">
                            {formatEmploymentType(emp.employmentType)}
                          </TableCell>
                        )}
                        {visibleCols.branch && (
                          <TableCell className="text-sm text-muted-foreground">
                            {emp.branch?.name || "—"}
                          </TableCell>
                        )}
                        {visibleCols.status && <TableCell>{getStatusBadge(emp.status)}</TableCell>}
                        {visibleCols.joined && (
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            {emp.joinedAt ? (
                              <span className="inline-flex items-center gap-1.5">
                                <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                                {format(new Date(emp.joinedAt), "yyyy-MM-dd")}
                              </span>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                        )}
                        {visibleCols.login && (
                          <TableCell className="px-2.5">{getLoginStatusBadge(emp.loginStatus, emp.userId)}</TableCell>
                        )}
                        <TableCell className="sticky right-0 z-10 bg-card/95 backdrop-blur-xs text-right px-2.5 shadow-[-6px_0_10px_-6px_rgba(0,0,0,0.1)]" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-0.5">
                            {!isEmployeePortal && (
                              <Link to="/hr/employees/$id" params={{ id: emp.id }}>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted"
                                  aria-label={`View 360 profile for ${emp.firstName} ${emp.lastName}`}
                                  title="View 360 Profile"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </Button>
                              </Link>
                            )}
                            {!isEmployeePortal && (
                              <>
                                <Link to="/hr/employees/$id/edit" params={{ id: emp.id }}>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted"
                                    aria-label={`Edit ${emp.firstName} ${emp.lastName}`}
                                    title="Edit Employee"
                                  >
                                    <Edit className="h-3.5 w-3.5" />
                                  </Button>
                                </Link>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted"
                                  aria-label={`Change password for ${emp.firstName} ${emp.lastName}`}
                                  title="Change Password"
                                  onClick={() => handleOpenPasswordModal(emp)}
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className={cn(
                                    "h-7 w-7 transition-colors",
                                    emp.loginStatus === "active"
                                      ? "text-muted-foreground hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                                      : "text-muted-foreground hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                  )}
                                  aria-label={
                                    emp.loginStatus === "active"
                                      ? `Deactivate login account for ${emp.firstName} ${emp.lastName}`
                                      : `Activate login account for ${emp.firstName} ${emp.lastName}`
                                  }
                                  title={emp.loginStatus === "active" ? "Deactivate Account" : "Activate Account"}
                                  onClick={() => setStatusTargetEmployee(emp)}
                                >
                                  {emp.loginStatus === "active" ? (
                                    <Lock className="h-3.5 w-3.5" />
                                  ) : (
                                    <Unlock className="h-3.5 w-3.5" />
                                  )}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                  aria-label={`Delete ${emp.firstName} ${emp.lastName}`}
                                  title="Delete Employee"
                                  onClick={() => setDeleteTargetEmployee(emp)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : (
        /* ── Grid View: Exact Screenshot Card Grid Layout ── */
        <div>
          {isLoading ? (
            <div className="py-24 text-center text-sm text-muted-foreground">
              Loading employee workforce...
            </div>
          ) : employees.length === 0 ? (
            <div className="rounded-xl border bg-card p-12 text-center space-y-3">
              <Users className="mx-auto h-8 w-8 text-muted-foreground/60" />
              <p className="font-medium text-foreground">No employees found matching the specified filters.</p>
              <Button variant="outline" size="sm" onClick={handleResetFilters} className="text-xs gap-1.5">
                <RotateCcw className="h-3 w-3" />
                Reset Filters
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {employees.map((emp) => (
                <Card
                  key={emp.id}
                  data-testid="employee-grid-card"
                  className="relative overflow-hidden rounded-xl border border-border/80 bg-card shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                >
                  {/* Card Header: Avatar + Name/Email + Status Pill */}
                  <div className="p-4 pb-3 flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar className="h-11 w-11 shrink-0 ring-1 ring-border/60">
                        {emp.avatarUrl ? (
                          <AvatarImage src={emp.avatarUrl} alt={`${emp.firstName} ${emp.lastName}`} />
                        ) : null}
                        <AvatarFallback className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-sm font-bold">
                          {emp.firstName?.slice(0, 1)?.toUpperCase()}
                          {emp.lastName?.slice(0, 1)?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-foreground leading-snug truncate">
                          {emp.firstName} {emp.lastName}
                        </h3>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {emp.email}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0">{getStatusBadge(emp.status)}</div>
                  </div>

                  {/* Card Middle: Key-Value Metadata Block */}
                  <div className="px-4 py-3 border-t border-border/50 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-medium text-foreground shrink-0">Employee Id:</span>
                      <span className="text-muted-foreground truncate">{emp.employeeCode || "—"}</span>
                    </div>
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-medium text-foreground shrink-0">Branch:</span>
                      <span className="text-muted-foreground truncate">{emp.branch?.name || "—"}</span>
                    </div>
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-medium text-foreground shrink-0">Department:</span>
                      <span className="text-muted-foreground truncate">{emp.department?.name || "—"}</span>
                    </div>
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-medium text-foreground shrink-0">Designation:</span>
                      <span className="text-muted-foreground truncate">
                        {emp.designation?.name || emp.position || "—"}
                      </span>
                    </div>
                  </div>

                  {/* Card Footer: Joined Date + 5 Compact Action Icons */}
                  <div className="px-4 py-2.5 border-t border-border/50 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground whitespace-nowrap">
                      <Calendar className="h-3.5 w-3.5 text-muted-foreground/80" />
                      {emp.joinedAt ? format(new Date(emp.joinedAt), "yyyy-MM-dd") : "—"}
                    </span>

                    <div className="flex items-center gap-0.5">
                      {!isEmployeePortal && (
                        <Link to="/hr/employees/$id" params={{ id: emp.id }}>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted"
                            aria-label={`View 360 profile for ${emp.firstName} ${emp.lastName}`}
                            title="View 360 Profile"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      )}
                      {!isEmployeePortal && (
                        <>
                          <Link to="/hr/employees/$id/edit" params={{ id: emp.id }}>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted"
                              aria-label={`Edit ${emp.firstName} ${emp.lastName}`}
                              title="Edit Employee"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted"
                            aria-label={`Change password for ${emp.firstName} ${emp.lastName}`}
                            title="Change Password"
                            onClick={() => handleOpenPasswordModal(emp)}
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className={cn(
                              "h-7 w-7 transition-colors",
                              emp.loginStatus === "active"
                                ? "text-muted-foreground hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                                : "text-muted-foreground hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                            )}
                            aria-label={
                              emp.loginStatus === "active"
                                ? `Deactivate login account for ${emp.firstName} ${emp.lastName}`
                                : `Activate login account for ${emp.firstName} ${emp.lastName}`
                            }
                            title={emp.loginStatus === "active" ? "Deactivate Account" : "Activate Account"}
                            onClick={() => setStatusTargetEmployee(emp)}
                          >
                            {emp.loginStatus === "active" ? (
                              <Lock className="h-3.5 w-3.5" />
                            ) : (
                              <Unlock className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            aria-label={`Delete ${emp.firstName} ${emp.lastName}`}
                            title="Delete Employee"
                            onClick={() => setDeleteTargetEmployee(emp)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Standard Pagination Footer ── */}
      <StandardPagination
        page={page}
        pageSize={limit}
        total={total}
        onPageChange={setPage}
        onPageSizeChange={(newSize) => {
          setLimit(newSize);
          setPage(1);
        }}
      />

      {/* ── Modal: Change Employee Password ── */}
      <Dialog
        open={Boolean(passwordTargetEmployee)}
        onOpenChange={(open) => {
          if (!open) handleClosePasswordModal();
        }}
      >
        <DialogContent className="sm:max-w-md p-6">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              Change Employee Password
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {passwordTargetEmployee && (
                <>
                  Set a new login password for{" "}
                  <span className="font-semibold text-foreground">
                    {passwordTargetEmployee.firstName} {passwordTargetEmployee.lastName}
                  </span>{" "}
                  ({passwordTargetEmployee.employeeCode}).
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitPassword} className="space-y-4 pt-2">
            {passwordError && (
              <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-2.5 text-xs text-rose-600 dark:text-rose-400">
                {passwordError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground flex items-center gap-1">
                New Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Input
                  type={showNewPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  placeholder="Enter new password (min. 6 characters)"
                  className="pr-10 text-xs h-9"
                  autoComplete="new-password"
                  disabled={isChangingPassword}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-0.5"
                  tabIndex={-1}
                  aria-label={showNewPassword ? "Hide password" : "Show password"}
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground flex items-center gap-1">
                Confirm Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Input
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  placeholder="Confirm new password"
                  className="pr-10 text-xs h-9"
                  autoComplete="new-password"
                  disabled={isChangingPassword}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-0.5"
                  tabIndex={-1}
                  aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <DialogFooter className="pt-2 gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClosePasswordModal}
                disabled={isChangingPassword}
                className="text-xs h-9"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isChangingPassword || !newPassword || !confirmPassword}
                className="text-xs h-9 bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
              >
                {isChangingPassword ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Dialog: Toggle Employee Account Status ── */}
      <Dialog
        open={Boolean(statusTargetEmployee)}
        onOpenChange={(open) => {
          if (!open && !isTogglingStatus) setStatusTargetEmployee(null);
        }}
      >
        <DialogContent className="sm:max-w-md p-6">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
              {statusTargetEmployee?.loginStatus === "active" ? (
                <>
                  <Lock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  Deactivate Employee Account
                </>
              ) : (
                <>
                  <Unlock className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  Activate Employee Account
                </>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {statusTargetEmployee && (
                <>
                  {statusTargetEmployee.loginStatus === "active" ? (
                    <>
                      Are you sure you want to deactivate login account access for{" "}
                      <span className="font-semibold text-foreground">
                        {statusTargetEmployee.firstName} {statusTargetEmployee.lastName}
                      </span>{" "}
                      ({statusTargetEmployee.employeeCode})?
                    </>
                  ) : (
                    <>
                      Are you sure you want to activate login account access for{" "}
                      <span className="font-semibold text-foreground">
                        {statusTargetEmployee.firstName} {statusTargetEmployee.lastName}
                      </span>{" "}
                      ({statusTargetEmployee.employeeCode})?
                    </>
                  )}
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {statusTargetEmployee && (
            <div className="space-y-3 pt-2">
              <div className="rounded-lg border bg-muted/30 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Employee:</span>
                  <span className="font-semibold text-foreground">
                    {statusTargetEmployee.firstName} {statusTargetEmployee.lastName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Login Email:</span>
                  <span className="text-muted-foreground">{statusTargetEmployee.email}</span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-border/60">
                  <span className="text-muted-foreground">Current Account Status:</span>
                  <span className="font-medium">
                    {statusTargetEmployee.loginStatus === "active" ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        Inactive
                      </span>
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">New Account Status:</span>
                  <span className="font-medium">
                    {statusTargetEmployee.loginStatus === "active" ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        Inactive
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        Active
                      </span>
                    )}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground">
                <span className="font-semibold text-foreground">Note:</span> This action only alters authentication and login portal access. Employment lifecycle records, payroll history, leave balances, and documents will remain fully intact.
              </p>
            </div>
          )}

          <DialogFooter className="pt-2 gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStatusTargetEmployee(null)}
              disabled={isTogglingStatus}
              className="text-xs h-9"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant={statusTargetEmployee?.loginStatus === "active" ? "destructive" : "default"}
              disabled={isTogglingStatus}
              onClick={handleToggleStatus}
              className={cn(
                "text-xs h-9 gap-1.5",
                statusTargetEmployee?.loginStatus !== "active" && "bg-primary hover:bg-primary/90 text-primary-foreground"
              )}
            >
              {isTogglingStatus ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Updating...
                </>
              ) : statusTargetEmployee?.loginStatus === "active" ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Deactivate Account
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  Activate Account
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Dialog: Delete Employee Confirmation ── */}
      <Dialog
        open={Boolean(deleteTargetEmployee)}
        onOpenChange={(open) => {
          if (!open && !isDeletingEmployee) setDeleteTargetEmployee(null);
        }}
      >
        <DialogContent className="sm:max-w-md p-6">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-rose-600 dark:text-rose-400" />
              Delete Employee
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {deleteTargetEmployee && (
                <>
                  Are you sure you want to delete{" "}
                  <span className="font-semibold text-foreground">
                    {deleteTargetEmployee.firstName} {deleteTargetEmployee.lastName}
                  </span>{" "}
                  ({deleteTargetEmployee.employeeCode})? This action cannot be undone.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="pt-3 gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeleteTargetEmployee(null)}
              disabled={isDeletingEmployee}
              className="text-xs h-9"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={isDeletingEmployee}
              onClick={handleDeleteEmployee}
              className="text-xs h-9 gap-1.5"
            >
              {isDeletingEmployee ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="h-3.5 w-3.5" />
                  Confirm Delete
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
