'use client';
import { MeQueryErrorBanner } from "../../_shared/use-me-hub-tab";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { formatLeaveDays } from "@/lib/leave-helpers";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  HZ_COLORS,
  HzEmptyState,
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzPageShell,
  HzProgressBar,
  HzQuickModuleCard,
  HzSectionCard,
  HzStatusPill,
  HzTabBar,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import {
  Calendar,
  CalendarCheck,
  PieChart,
  ShieldCheck,
  Coins,
  Clock,
  CheckCircle2,
  Plus,
  Users,
  Loader2,
} from "lucide-react";

type MeLeaveTab = "requests" | "balances" | "modules";
type YearFilterValue = "upcoming" | number;

function leaveTone(status?: string): HzTone {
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

function isEligibleActiveLeaveType(b: any): boolean {
  const status = String(b?.status || b?.leaveType?.status || "active").toLowerCase();
  if (status === "inactive" || status === "disabled" || status === "archived") return false;
  if (b?.isActive === false || b?.enabled === false) return false;
  const label = String(b?.leaveTypeName || b?.name || b?.leaveType?.name || "").trim();
  if (/\btest\b|-\d{10,}|_\d{10,}/i.test(label)) return false;
  return true;
}

export default function MeLeaveOverviewPage() {
  const queryClient = useQueryClient();
  const currentYear = new Date().getUTCFullYear();
  const [selectedYear, setSelectedYear] = useState<YearFilterValue>("upcoming");
  const [activeTab, setActiveTab] = useState<MeLeaveTab>("requests");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [applyOpen, setApplyOpen] = useState(false);
  const [leaveTypeId, setLeaveTypeId] = useState("");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");

  const balanceYear = selectedYear === "upcoming" ? currentYear : selectedYear;

  const { data: applications = [], isLoading: loadingApps, isError: isAppsErr, refetch: refetchApps } = useQuery({
    queryKey: ["me-leave-overview", "applications", selectedYear],
    queryFn: async () => {
      if (selectedYear === "upcoming") {
        const [currRes, nextRes] = await Promise.all([
          api.get("/api/v1/me/leave/applications", { params: { year: currentYear } }),
          api.get("/api/v1/me/leave/applications", { params: { year: currentYear + 1 } }),
        ]);
        const seen = new Set<string>();
        const merged = [...unwrapArray<any>(currRes), ...unwrapArray<any>(nextRes)].filter((item) => {
          if (!item?.id || seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        });
        return merged.sort(
          (a, b) => new Date(b.startDate || b.createdAt || 0).getTime() - new Date(a.startDate || a.createdAt || 0).getTime()
        );
      }
      const res = await api.get("/api/v1/me/leave/applications", { params: { year: selectedYear } });
      return unwrapArray<any>(res);
    },
  });

  const { data: rawBalances = [], isLoading: loadingBal } = useQuery({
    queryKey: ["me-leave-overview", "balances", balanceYear],
    queryFn: async () => {
      const res = await api.get("/api/v1/me/leave/balance", { params: { year: balanceYear } });
      return unwrapArray<any>(res);
    },
  });

  // M-P1-13: Exclude inactive, disabled, and automated test leave types from KPIs & active quota cards
  const activeBalances = useMemo(
    () => rawBalances.filter((b: any) => isEligibleActiveLeaveType(b)),
    [rawBalances]
  );

  const applyMutation = useMutation({
    mutationFn: async () => {
      if (!leaveTypeId) throw new Error("Please select a leave type.");
      return api.post("/api/v1/me/leave/applications", {
        leaveTypeId,
        startDate,
        endDate,
        reason: reason.trim() || "Personal time-off request",
      });
    },
    onSuccess: () => {
      toast.success("Time-off request submitted for approval");
      setApplyOpen(false);
      setReason("");
      queryClient.invalidateQueries({ queryKey: ["me-leave-overview"] });
      queryClient.invalidateQueries({ queryKey: ["me-leave-applications"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to submit leave request"),
  });

  const pendingCount = applications.filter((r: any) => String(r.status).toLowerCase() === "pending").length;
  const approvedDays = activeBalances.reduce((sum: number, b: any) => sum + Number(b.used || 0), 0);
  const availablePaidDays = activeBalances
    .filter((b: any) => b.isPaid !== false && b.eligible !== false)
    .reduce((sum: number, b: any) => sum + Number(b.available || 0), 0);
  const activeTypesCount = activeBalances.length;

  const filteredApps = useMemo(() => {
    if (statusFilter === "all") return applications;
    return applications.filter((a: any) => String(a.status || "").toLowerCase() === statusFilter);
  }, [applications, statusFilter]);

  const modules = [
    {
      title: "Leave Applications",
      description: "Apply for leaves, attach medical documents, cancel pending requests, and track approvals.",
      href: "/me/leave/applications",
      icon: <CalendarCheck className="size-4" />,
      tone: "brand" as HzTone,
      badge: `${pendingCount} Pending`,
    },
    {
      title: "Leave Balance Ledger",
      description: "Detailed breakdown of active leave entitlements, accruals, carry-forward, and history.",
      href: "/me/leave/balance",
      icon: <PieChart className="size-4" />,
      tone: "success" as HzTone,
    },
    {
      title: "Leave Policies",
      description: "Understand accrual schedules, carry-forward caps, notice rules, and eligibility.",
      href: "/me/leave/policies",
      icon: <ShieldCheck className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "Team Calendar",
      description: "View department absence schedules, company holidays, and upcoming team time-off.",
      href: "/me/leave/team-calendar",
      icon: <Users className="size-4" />,
      tone: "warning" as HzTone,
    },
    {
      title: "Encashment & Comp-Off",
      description: "Submit leave encashment and Comp-Off earn requests, and track payroll payouts.",
      href: "/me/leave/encashment-compoff",
      icon: <Coins className="size-4" />,
      tone: "brand" as HzTone,
    },
  ];

  return (
    <HzPageShell>
      {isAppsErr && <MeQueryErrorBanner message="Unable to load leave applications." onRetry={() => void refetchApps()} />}
      <HzPageHeader
        title="My Time Off & Leave"
        description="Check live paid balances, submit new time-off requests, and track manager approvals."
        badge={
          <HzStatusPill
            label={selectedYear === "upcoming" ? `${currentYear}–${currentYear + 1}` : `FY ${selectedYear}`}
            tone="brand"
          />
        }
        actions={
          <>
            <select
              aria-label="Select leave year"
              value={String(selectedYear)}
              onChange={(e) => {
                const v = e.target.value;
                setSelectedYear(v === "upcoming" ? "upcoming" : Number(v));
              }}
              className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium"
            >
              <option value="upcoming">Current &amp; Upcoming ({currentYear}–{currentYear + 1})</option>
              <option value={String(currentYear + 1)}>Year {currentYear + 1}</option>
              <option value={String(currentYear)}>Year {currentYear}</option>
              <option value={String(currentYear - 1)}>Year {currentYear - 1}</option>
            </select>
            <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
              <Link to="/me/leave/team-calendar">Team Calendar</Link>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setApplyOpen(true)}
              className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
            >
              <Plus className="size-3.5 mr-1.5" /> Request Time Off
            </Button>
          </>
        }
      />

      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as MeLeaveTab)}
        tabs={[
          { id: "requests", label: "My Requests", count: applications.length },
          { id: "balances", label: "Leave Balances", count: activeBalances.length },
          { id: "modules", label: "All Leave Tools", count: modules.length },
        ]}
      />

      <HzKpiStrip>
        <HzKpiCard
          label="Available Paid Balance"
          value={`${formatLeaveDays(availablePaidDays)}d`}
          delta="Active Quotas"
          deltaTone="success"
          subtitle={`Remaining active paid time-off (${balanceYear})`}
          tone="brand"
          icon={<Calendar className="size-5" />}
          isLoading={loadingBal}
        />
        <HzKpiCard
          label="Pending Requests"
          value={pendingCount}
          delta={pendingCount > 0 ? "In Review" : "All Clear"}
          deltaTone={pendingCount > 0 ? "warning" : "success"}
          subtitle="Awaiting manager / HR approval"
          tone="warning"
          icon={<Clock className="size-5" />}
          isLoading={loadingApps}
        />
        <HzKpiCard
          label="Used This Year"
          value={`${formatLeaveDays(approvedDays)}d`}
          delta={`${balanceYear}`}
          deltaTone="info"
          subtitle="Approved leave days taken"
          tone="success"
          icon={<CheckCircle2 className="size-5" />}
          isLoading={loadingBal}
        />
        <HzKpiCard
          label="Active Categories"
          value={activeTypesCount}
          delta="Entitlements"
          deltaTone="brand"
          subtitle="Available in self-service"
          tone="info"
          icon={<PieChart className="size-5" />}
          href="/me/leave/policies"
          isLoading={loadingBal}
        />
      </HzKpiStrip>

      {activeTab === "requests" && (
        <HzSectionCard
          title="My Leave Requests"
          description={
            selectedYear === "upcoming"
              ? `Submitted time-off applications across ${currentYear} and ${currentYear + 1}`
              : `Submitted time-off applications for ${selectedYear}`
          }
          actions={
            <div className="flex items-center gap-1.5">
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
          }
        >
          {filteredApps.length === 0 ? (
            <HzEmptyState
              icon={<CalendarCheck className="size-5" />}
              title="No leave requests yet"
              description="Submit a time-off request to see its live approval status here."
              action={
                <Button type="button" size="sm" onClick={() => setApplyOpen(true)} className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                  Request Time Off
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Leave Type</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Dates</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Days</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Reason</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredApps.slice(0, 20).map((app: any) => (
                    <tr key={app.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3 font-semibold text-foreground">{app.leaveType?.name || app.leaveTypeName || "Leave"}</td>
                      <td className="p-3 text-muted-foreground">
                        {safeDate(app.startDate)} – {safeDate(app.endDate)}
                      </td>
                      <td className="p-3 text-center font-semibold text-foreground">{app.days ?? app.totalDays ?? 1}d</td>
                      <td className="p-3 text-muted-foreground max-w-xs truncate">{app.reason || "—"}</td>
                      <td className="p-3">
                        <HzStatusPill label={String(app.status || "pending")} tone={leaveTone(app.status)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </HzSectionCard>
      )}

      {activeTab === "balances" && (
        <HzSectionCard
          title="Leave Quota Balances"
          description="Available vs consumed days across active leave entitlements"
          actions={
            <Button asChild variant="outline" size="xs" className="text-xs">
              <Link to="/me/leave/balance">Full Ledger</Link>
            </Button>
          }
        >
          {activeBalances.length === 0 ? (
            <HzEmptyState icon={<PieChart className="size-5" />} title="No leave balances assigned" description="HR will allocate annual leave quotas to your profile." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeBalances.map((b: any, idx: number) => {
                const avail = Number(b.available || 0);
                const used = Number(b.used || 0);
                const total = Number(b.allocated || b.entitled || avail + used || 1);
                const pct = Math.min(100, Math.round((avail / Math.max(1, total)) * 100));
                return (
                  <div key={`${b.leaveTypeId || b.id || "bal"}-${idx}`} className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-foreground">{b.leaveTypeName || b.name || "Leave"}</h4>
                      <HzStatusPill label={b.isPaid === false ? "Unpaid" : "Paid"} tone={b.isPaid === false ? "neutral" : "success"} showDot={false} />
                    </div>
                    <HzProgressBar
                      label={`${formatLeaveDays(used)}d used`}
                      valueLabel={`${formatLeaveDays(avail)}d left of ${formatLeaveDays(total)}d`}
                      percentage={pct}
                      color={b.color || HZ_COLORS.brand}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </HzSectionCard>
      )}

      {activeTab === "modules" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {modules.map((m) => (
            <HzQuickModuleCard key={m.href} {...m} />
          ))}
        </div>
      )}

      {/* Request Time Off Modal */}
      <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Request Time Off</DialogTitle>
            <DialogDescription>Choose a leave type and date range to submit for supervisor approval.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Leave Type</Label>
              <select
                value={leaveTypeId}
                onChange={(e) => setLeaveTypeId(e.target.value)}
                className="w-full h-9 rounded-lg border border-input bg-background px-3 text-xs"
              >
                <option value="">Select Leave Type</option>
                {activeBalances.map((b: any, idx: number) => (
                  <option key={`${b.leaveTypeId || b.id || "opt"}-${idx}`} value={b.leaveTypeId || b.id}>
                    {b.leaveTypeName || b.name} ({formatLeaveDays(Number(b.available || 0))}d available)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">From Date</Label>
                <DatePickerInput value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">To Date</Label>
                <DatePickerInput value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Reason</Label>
              <Textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Brief note for your reporting manager..."
                className="text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setApplyOpen(false)}>Cancel</Button>
            <Button
              type="button"
              size="sm"
              disabled={!leaveTypeId || applyMutation.isPending}
              onClick={() => applyMutation.mutate()}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {applyMutation.isPending && <Loader2 className="size-3.5 mr-1.5 animate-spin" />}
              Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </HzPageShell>
  );
}
