'use client';

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  HzEmptyState,
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzPageShell,
  HzQuickModuleCard,
  HzSectionCard,
  HzStatusPill,
  HzTabBar,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import {
  CalendarCheck,
  PieChart,
  Layers,
  ShieldCheck,
  Coins,
  Clock,
  Users,
  Search,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
} from "lucide-react";

type LeaveHubTab = "requests" | "types" | "policies" | "modules";

function statusToTone(status?: string): HzTone {
  const s = String(status || "").toLowerCase();
  if (s === "approved") return "success";
  if (s === "pending") return "warning";
  if (s === "rejected" || s === "cancelled") return "danger";
  return "neutral";
}

function safeDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : format(d, "dd MMM yyyy");
}

export default function HrLeaveOverviewPage() {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [activeTab, setActiveTab] = useState<LeaveHubTab>("requests");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [search, setSearch] = useState("");

  const { data: requests = [], isLoading: loadingRequests } = useQuery({
    queryKey: ["hr-leave-overview", "applications"],
    queryFn: async () => {
      try {
        const res = await api.get("/api/v1/hr/leave/applications", { params: { limit: 200 } });
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: leaveTypes = [] } = useQuery({
    queryKey: ["hr-leave-overview", "types"],
    queryFn: async () => {
      try {
        const res = await api.get("/api/v1/hr/leave/types", { params: { status: "active", limit: 100 } });
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: policies = [] } = useQuery({
    queryKey: ["hr-leave-overview", "policies"],
    queryFn: async () => {
      try {
        const res = await api.get("/api/v1/hr/leave/policies", { params: { status: "active", limit: 100 } });
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const pendingCount = requests.filter((r: any) => String(r.status).toLowerCase() === "pending").length;
  const approvedCount = requests.filter((r: any) => String(r.status).toLowerCase() === "approved").length;
  const onLeaveToday = requests.filter((r: any) => {
    if (String(r.status).toLowerCase() !== "approved") return false;
    const s = String(r.startDate || "").slice(0, 10);
    const e = String(r.endDate || "").slice(0, 10);
    return s <= todayIso && e >= todayIso;
  }).length;

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r: any) => {
      const st = String(r.status || "").toLowerCase();
      if (statusFilter !== "all" && st !== statusFilter) return false;
      if (!q) return true;
      const empName = `${r.employee?.firstName || ""} ${r.employee?.lastName || ""} ${r.employeeName || ""}`.toLowerCase();
      const typeName = String(r.leaveType?.name || r.leaveTypeName || "").toLowerCase();
      return empName.includes(q) || typeName.includes(q) || String(r.reason || "").toLowerCase().includes(q);
    });
  }, [requests, statusFilter, search]);

  const modules = [
    {
      title: "Leave Applications",
      description: "Review, approve, reject, or reverse company-wide leave requests with live ledger updates.",
      href: "/hr/leave/applications",
      icon: <CalendarCheck className="size-4" />,
      tone: "brand" as HzTone,
      badge: `${pendingCount} Pending`,
    },
    {
      title: "Leave Balances",
      description: "Monitor and adjust staff leave quotas, credit accruals, and immutable ledger trails.",
      href: "/hr/leave/balances",
      icon: <PieChart className="size-4" />,
      tone: "success" as HzTone,
    },
    {
      title: "Leave Types",
      description: "Define paid and unpaid leave categories with custom allocations, colors, and carry-forward.",
      href: "/hr/leave/types",
      icon: <Layers className="size-4" />,
      tone: "info" as HzTone,
      badge: `${leaveTypes.length} Active`,
    },
    {
      title: "Leave Policies",
      description: "Configure notice rules, min/max days, probation restrictions, half-days, and sandwich rules.",
      href: "/hr/leave/policies",
      icon: <ShieldCheck className="size-4" />,
      tone: "warning" as HzTone,
      badge: `${policies.length} Rules`,
    },
    {
      title: "Encashment & Comp-Off",
      description: "Manage leave encashment payouts, payroll processing, Comp-Off credits, and FIFO expiry.",
      href: "/hr/leave/encashment-compoff",
      icon: <Coins className="size-4" />,
      tone: "brand" as HzTone,
    },
    {
      title: "Holiday Calendar",
      description: "Maintain branch and regional public holidays automatically integrated into leave day counts.",
      href: "/hr/organization/holidays",
      icon: <CalendarDays className="size-4" />,
      tone: "info" as HzTone,
    },
  ];

  return (
    <HzPageShell>
      <HzPageHeader
        title="Time Off & Leave Management"
        description="Oversee company-wide leave requests, team absence schedules, leave types, and accrual policies."
        badge={<HzStatusPill label={`${onLeaveToday} Away Today`} tone={onLeaveToday > 0 ? "info" : "success"} />}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
              <Link to="/hr/leave/balances">Leave Balances</Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
            >
              <Link to="/hr/leave/applications">
                Review Applications <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            </Button>
          </>
        }
      />

      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as LeaveHubTab)}
        tabs={[
          { id: "requests", label: "Requests", count: requests.length },
          { id: "types", label: "Leave Types", count: leaveTypes.length },
          { id: "policies", label: "Leave Policies", count: policies.length },
          { id: "modules", label: "All Workspaces", count: modules.length },
        ]}
      />

      <HzKpiStrip>
        <HzKpiCard
          label="On Leave Today"
          value={onLeaveToday}
          delta="Approved"
          deltaTone="info"
          subtitle="Employees out of office today"
          tone="info"
          icon={<Users className="size-5" />}
          href="/hr/leave/applications"
          isLoading={loadingRequests}
        />
        <HzKpiCard
          label="Pending Approvals"
          value={pendingCount}
          delta={pendingCount > 0 ? "Needs Action" : "All Clear"}
          deltaTone={pendingCount > 0 ? "warning" : "success"}
          subtitle="Awaiting HR / Manager decision"
          tone="warning"
          icon={<Clock className="size-5" />}
          href="/hr/leave/applications"
          isLoading={loadingRequests}
        />
        <HzKpiCard
          label="Approved Requests"
          value={approvedCount}
          delta={`${requests.length} Total`}
          deltaTone="success"
          subtitle="Recorded across recent applications"
          tone="success"
          icon={<CheckCircle2 className="size-5" />}
          isLoading={loadingRequests}
        />
        <HzKpiCard
          label="Types & Policies"
          value={`${leaveTypes.length} / ${policies.length}`}
          delta="Configured"
          deltaTone="brand"
          subtitle="Active categories & policy rules"
          tone="brand"
          icon={<ShieldCheck className="size-5" />}
          href="/hr/leave/policies"
        />
      </HzKpiStrip>

      {/* REQUESTS TAB */}
      {activeTab === "requests" && (
        <HzSectionCard
          title="Recent Time Off Requests"
          description="Filter by approval status or open the full applications workbench to approve, reject, or inspect attachments"
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search employee or type..."
                  className="h-8 w-48 pl-8 text-xs rounded-lg"
                />
              </div>
              <div className="flex items-center gap-1">
                {(["all", "pending", "approved", "rejected"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
                      statusFilter === st
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/60 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          }
        >
          {filteredRequests.length === 0 ? (
            <HzEmptyState
              icon={<CalendarCheck className="size-5" />}
              title="No matching leave requests"
              description="No applications match your current filter. Open Leave Applications to submit or manage company requests."
              action={
                <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                  <Link to="/hr/leave/applications">Open Leave Applications</Link>
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Employee</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Leave Type</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Dates</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Duration</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredRequests.slice(0, 15).map((r: any) => {
                    const name =
                      r.employeeName ||
                      `${r.employee?.firstName || ""} ${r.employee?.lastName || ""}`.trim() ||
                      "Employee";
                    const typeName = r.leaveType?.name || r.leaveTypeName || "Leave";
                    return (
                      <tr key={r.id} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3">
                          <div className="font-semibold text-foreground">{name}</div>
                          {r.employee?.employeeCode && (
                            <div className="text-[11px] text-muted-foreground">{r.employee.employeeCode}</div>
                          )}
                        </td>
                        <td className="p-3 font-medium text-foreground">{typeName}</td>
                        <td className="p-3 text-muted-foreground">
                          {safeDate(r.startDate)} – {safeDate(r.endDate)}
                        </td>
                        <td className="p-3 text-center font-semibold text-foreground">
                          {r.days ?? r.totalDays ?? 1}d
                        </td>
                        <td className="p-3">
                          <HzStatusPill label={String(r.status || "pending")} tone={statusToTone(r.status)} />
                        </td>
                        <td className="p-3 text-right">
                          <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                            <Link to="/hr/leave/applications">Inspect</Link>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </HzSectionCard>
      )}

      {/* LEAVE TYPES TAB */}
      {activeTab === "types" && (
        <HzSectionCard
          title="Configured Leave Categories"
          description="Active leave entitlements visible in Employee Self-Service"
          actions={
            <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
              <Link to="/hr/leave/types">Manage Leave Types</Link>
            </Button>
          }
        >
          {leaveTypes.length === 0 ? (
            <HzEmptyState
              icon={<Layers className="size-5" />}
              title="No active leave types"
              description="Define Annual, Sick, Casual, or Maternity leave categories to enable employee applications."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {leaveTypes.map((lt: any) => (
                <div key={lt.id} className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-foreground truncate">{lt.name}</h4>
                    <HzStatusPill label={lt.isPaid === false ? "Unpaid" : "Paid"} tone={lt.isPaid === false ? "neutral" : "success"} showDot={false} />
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {lt.description || "Standard organizational leave entitlement."}
                  </p>
                  <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Annual Quota</span>
                    <span className="font-bold text-foreground">
                      {lt.daysPerYear ?? lt.annualAllocation ?? lt.maxDays ?? "—"} days
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </HzSectionCard>
      )}

      {/* POLICIES TAB */}
      {activeTab === "policies" && (
        <HzSectionCard
          title="Active Leave Policies"
          description="Automated validation rules applied during employee leave submission"
          actions={
            <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
              <Link to="/hr/leave/policies">Configure Policies</Link>
            </Button>
          }
        >
          {policies.length === 0 ? (
            <HzEmptyState
              icon={<ShieldCheck className="size-5" />}
              title="No leave policies defined"
              description="Configure notice periods, probation rules, and carry-forward caps in Leave Policies."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {policies.map((pol: any) => (
                <div key={pol.id} className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-foreground">{pol.name || pol.title || "Leave Policy"}</h4>
                    <HzStatusPill label="Active" tone="success" />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {pol.description || "Enforced automatically on matching employee leave requests."}
                  </p>
                </div>
              ))}
            </div>
          )}
        </HzSectionCard>
      )}

      {/* ALL MODULES TAB */}
      {activeTab === "modules" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {modules.map((m) => (
            <HzQuickModuleCard key={m.href} {...m} />
          ))}
        </div>
      )}
    </HzPageShell>
  );
}
