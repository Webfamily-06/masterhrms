'use client';

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Users,
  Building,
  Mail,
  Briefcase,
  CheckCircle2,
  Phone,
  CalendarDays,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";

interface TeamMember {
  id: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  employeeCode?: string;
  email?: string;
  phone?: string;
  position?: string;
  department?: { id: string; name: string };
  branch?: { id: string; name: string };
  designation?: { id: string; name: string };
  status?: string;
  todayAttendance?: {
    status?: string;
    checkIn?: string | null;
    checkOut?: string | null;
    hours?: number | null;
  };
}

function formatTodayAttendanceLabel(status?: string): { label: string; className: string } {
  const s = String(status || "not_checked_in").toLowerCase();
  if (s === "present") {
    return {
      label: "Present Today",
      className: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800",
    };
  }
  if (s === "late") {
    return {
      label: "Late Today",
      className: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
    };
  }
  if (s === "wfh") {
    return {
      label: "WFH Today",
      className: "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800",
    };
  }
  if (s === "on_leave") {
    return {
      label: "On Leave",
      className: "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-800",
    };
  }
  if (s === "half_day") {
    return {
      label: "Half Day",
      className: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
    };
  }
  return {
    label: "Not Checked In",
    className: "bg-muted text-foreground border-border",
  };
}

function MyTeamPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | "all">("active");

  // Strictly load authenticated employee's actual direct reports (NEVER fall back to company directory or swallow errors)
  const {
    data: directReports = [],
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery<TeamMember[]>({
    queryKey: ["my-team-direct-reports", statusFilter],
    queryFn: async () => {
      const res = await api.get("/api/v1/me/team", {
        params: { status: statusFilter },
      });
      return unwrapArray<TeamMember>(res);
    },
  });

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return directReports;
    return directReports.filter((emp) => {
      const name = (emp.fullName || `${emp.firstName || ""} ${emp.lastName || ""}`).toLowerCase();
      return (
        name.includes(q) ||
        String(emp.employeeCode || "").toLowerCase().includes(q) ||
        String(emp.email || "").toLowerCase().includes(q) ||
        String(emp.department?.name || "").toLowerCase().includes(q) ||
        String(emp.branch?.name || "").toLowerCase().includes(q) ||
        String(emp.designation?.name || emp.position || "").toLowerCase().includes(q)
      );
    });
  }, [directReports, search]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PageHeader
          title="My Team"
          description="Manage and review your direct reports, today's attendance statuses, and team approvals."
        />
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/me/leave/team-calendar">
            <Button size="sm" variant="outline" className="gap-1.5 min-h-11 px-4 font-semibold text-sm">
              <CalendarDays className="size-4" />
              Team Calendar
            </Button>
          </Link>
          <Link to="/me/team/hub">
            <Button size="sm" variant="outline" className="gap-1.5 min-h-11 px-4 font-semibold text-sm">
              <Users className="size-4" />
              Manager Hub
            </Button>
          </Link>
          <Link to="/me/approvals">
            <Button size="sm" className="gap-1.5 min-h-11 px-4 font-semibold text-sm">
              <CheckCircle2 className="size-4" />
              Team Approvals
            </Button>
          </Link>
        </div>
      </div>

      {isError && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertTriangle className="size-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Unable to load your direct reports</p>
                <p className="text-xs opacity-90">
                  {error instanceof Error ? error.message : "Please check your connection and try again."}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 px-4 gap-1.5 shrink-0"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={`size-4 ${isFetching ? "animate-spin" : ""}`} />
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex-1 min-w-0">
          <FilterToolbar
            searchPlaceholder="Search direct reports by name, code, or department..."
            searchQuery={search}
            onSearchChange={setSearch}
          />
        </div>
        <div
          className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-1 gap-1 self-start sm:self-center"
          role="group"
          aria-label="Filter team by status"
        >
          <Button
            type="button"
            variant={statusFilter === "active" ? "primary" : "ghost"}
            size="sm"
            className="min-h-11 px-4 text-sm font-semibold"
            onClick={() => setStatusFilter("active")}
          >
            Active
          </Button>
          <Button
            type="button"
            variant={statusFilter === "all" ? "primary" : "ghost"}
            size="sm"
            className="min-h-11 px-4 text-sm font-semibold"
            onClick={() => setStatusFilter("all")}
          >
            All
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-5 h-40" />
            </Card>
          ))}
        </div>
      ) : !isError && directReports.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center text-muted-foreground flex flex-col items-center gap-3">
            <div className="size-12 rounded-full bg-muted flex items-center justify-center">
              <Users className="size-6 text-foreground/70" />
            </div>
            <div className="space-y-1 max-w-md">
              <p className="font-semibold text-base text-foreground">
                {statusFilter === "active"
                  ? "You currently have no active direct reports"
                  : "You currently have no direct reports"}
              </p>
              <p className="text-sm text-muted-foreground">
                Team members who report directly to you will appear here automatically once assigned in HR. To browse colleagues across the company, visit the Colleague Directory.
              </p>
            </div>
            <Link to="/me/employees">
              <Button variant="outline" size="sm" className="mt-1 min-h-11 px-4 text-sm">
                View Colleague Directory
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : filteredReports.length === 0 && !isError ? (
        <Card className="border-dashed">
          <CardContent className="p-8 text-center text-muted-foreground flex flex-col items-center gap-2">
            <Users className="size-8 text-foreground/60" />
            <p className="font-semibold text-base text-foreground">No matching direct reports</p>
            <p className="text-sm">Try clearing or refining your search query.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredReports.map((emp) => {
            const name =
              emp.fullName ||
              `${emp.firstName || ""} ${emp.lastName || ""}`.trim() ||
              "Team Member";
            const attBadge = formatTodayAttendanceLabel(emp.todayAttendance?.status);
            return (
              <Card key={emp.id} className="hover:border-primary/40 transition-colors">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="size-11 shrink-0 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-base border border-primary/20">
                        {name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-base leading-tight text-foreground truncate">{name}</h4>
                        <p className="text-xs text-muted-foreground tabular-nums">{emp.employeeCode || "EMP"}</p>
                      </div>
                    </div>
                    <Badge
                      variant="outline"
                      className={`text-xs font-medium shrink-0 ${attBadge.className}`}
                    >
                      {attBadge.label}
                    </Badge>
                  </div>

                  <div className="space-y-1.5 text-sm text-foreground/80 pt-2 border-t border-border/60">
                    <div className="flex items-center gap-2">
                      <Briefcase className="size-4 text-muted-foreground shrink-0" />
                      <span className="truncate">
                        {emp.designation?.name || emp.position || "Team Member"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Building className="size-4 text-muted-foreground shrink-0" />
                      <span className="truncate">
                        {emp.department?.name || "Department"}
                        {emp.branch?.name ? ` • ${emp.branch.name}` : ""}
                      </span>
                    </div>
                    {emp.email && (
                      <div className="flex items-center gap-2">
                        <Mail className="size-4 text-muted-foreground shrink-0" />
                        <span className="truncate">{emp.email}</span>
                      </div>
                    )}
                    {emp.phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="size-4 text-muted-foreground shrink-0" />
                        <span className="truncate">{emp.phone}</span>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default MyTeamPage;
