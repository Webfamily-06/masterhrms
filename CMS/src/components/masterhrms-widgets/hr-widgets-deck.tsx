'use client';

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { WhosOutWidget } from "./hr/whos-out";
import { PayrollRunWidget } from "./hr/payroll-run";
import { LeaveRequestWidget } from "./hr/leave-request";
import { OnboardingWidget } from "./hr/onboarding";
import { OpenRolesWidget } from "./hr/open-roles";
import { EnpsWidget } from "./hr/enps";
import { AttritionWidget } from "./hr/attrition";
import { OrgChartWidget } from "./hr/org-chart";
import { WorkforcePulseWidget } from "./hr/workforce-pulse";
import type { HrMasterHrmsWidgetsPayload, MasterHrmsOnboardingTask } from "./types";

export function HrMasterHrmsWidgetsDeck({
  presentToday = 0,
  activeEmployees = 0,
}: {
  presentToday?: number;
  activeEmployees?: number;
}) {
  const queryClient = useQueryClient();

  const { data, isLoading, isFetching, refetch } = useQuery<HrMasterHrmsWidgetsPayload>({
    queryKey: ["hr-masterhrms-widgets-realtime"],
    queryFn: async () => {
      const res = await api.get<{ data?: HrMasterHrmsWidgetsPayload } | HrMasterHrmsWidgetsPayload>(
        "/hr/dashboard/masterhrms-widgets"
      );
      return ("data" in res && res.data ? res.data : res) as HrMasterHrmsWidgetsPayload;
    },
    refetchInterval: 20000,
    staleTime: 10000,
  });

  const handleLeaveDecision = useCallback(
    async (leaveId: string, action: "approve" | "reject") => {
      try {
        await api.post(`/hr/dashboard/masterhrms-widgets/leave/${leaveId}/decision`, { action });
        toast.success(action === "approve" ? "Leave request approved" : "Leave request declined");
        void queryClient.invalidateQueries({ queryKey: ["hr-masterhrms-widgets-realtime"] });
        void queryClient.invalidateQueries({ queryKey: ["hr-dashboard-realtime"] });
      } catch (err: unknown) {
        const e = err as { response?: { data?: { error?: string } }; message?: string };
        toast.error(e?.response?.data?.error || e?.message || "Failed to update leave request");
        throw err;
      }
    },
    [queryClient]
  );

  const handlePayrollApprove = useCallback(
    async (runId: string) => {
      try {
        await api.post(`/hr/dashboard/masterhrms-widgets/payroll/${runId}/approve`, { reopen: false });
        toast.success("Payroll run approved & locked");
        void queryClient.invalidateQueries({ queryKey: ["hr-masterhrms-widgets-realtime"] });
        void queryClient.invalidateQueries({ queryKey: ["hr-dashboard-realtime"] });
      } catch (err: unknown) {
        const e = err as { response?: { data?: { error?: string } }; message?: string };
        toast.error(e?.response?.data?.error || e?.message || "Failed to approve payroll run");
        throw err;
      }
    },
    [queryClient]
  );

  const handlePayrollReopen = useCallback(
    async (runId: string) => {
      try {
        await api.post(`/hr/dashboard/masterhrms-widgets/payroll/${runId}/approve`, { reopen: true });
        toast.info("Payroll run reopened");
        void queryClient.invalidateQueries({ queryKey: ["hr-masterhrms-widgets-realtime"] });
        void queryClient.invalidateQueries({ queryKey: ["hr-dashboard-realtime"] });
      } catch (err: unknown) {
        const e = err as { response?: { data?: { error?: string } }; message?: string };
        toast.error(e?.response?.data?.error || e?.message || "Failed to reopen payroll run");
        throw err;
      }
    },
    [queryClient]
  );

  const handleNudge = useCallback(async (task: MasterHrmsOnboardingTask, hireName: string) => {
    try {
      await api.post("/hr/dashboard/masterhrms-widgets/nudge", {
        taskId: task.id,
        taskName: task.name,
        owner: task.owner,
        ownerUserId: task.ownerUserId,
        hireName,
      });
      toast.success(`Reminder sent to ${task.owner}`);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: string } }; message?: string };
      toast.error(e?.response?.data?.error || e?.message || "Failed to send reminder");
      throw err;
    }
  }, []);

  const hasWidgetPayload = Boolean(
    data &&
      typeof data === "object" &&
      (data.whosOut ||
        data.payrollRun ||
        data.leaveRequests ||
        data.onboarding ||
        data.openRoles ||
        data.orgChart ||
        data.attrition ||
        data.enps)
  );

  if (isLoading || !hasWidgetPayload) {
    return (
      <section className="space-y-3" aria-label="HR Operations">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            People Operations
          </h2>
          {!isLoading ? (
            <button
              type="button"
              onClick={() => void refetch()}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-border/70 bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Retry
            </button>
          ) : null}
        </div>
        <div className="MasterHrms-shelf">
          <div className="MasterHrms-bento">
            <div className="MasterHrms-corner MasterHrms-span-small bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-small bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-medium bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-medium bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-medium bg-muted/60" />
          </div>
        </div>
      </section>
    );
  }

  const whosOut = data?.whosOut ?? { staffCount: activeEmployees, pages: [] };
  const payrollRun = data?.payrollRun ?? {
    runId: null,
    periodLabel: "Current cycle",
    payDateLabel: "Upcoming",
    currency: "INR",
    grossAmount: 0,
    netAmount: 0,
    headcount: activeEmployees,
    cutoffSeconds: 0,
    approved: false,
    status: "DRAFT",
    exceptions: [],
  };
  const leaveRequests = data?.leaveRequests ?? {
    departmentName: "Team",
    minOnShift: 0,
    team: [],
    days: [],
    booked: {},
    queue: [],
  };
  const onboarding = data?.onboarding ?? {
    hasHire: false,
    hireId: null,
    hireName: "Onboarding",
    hireRole: "Checklist",
    hireDepartment: "",
    hireAvatarUrl: null,
    todayIndex: 0,
    doneCount: 0,
    totalCount: 0,
    days: [],
  };
  const openRoles = data?.openRoles ?? { openReqs: 0, staleThreshold: 30, roles: [] };
  const orgChart = data?.orgChart ?? {
    orgTitle: "Organization",
    head: null,
    teams: [],
    totals: { people: activeEmployees, open: 0, tenure: 0, enps: null },
  };
  const attrition = data?.attrition ?? {
    employeeCount: activeEmployees,
    months: [],
    all: { values: [], target: 10 },
    voluntary: { values: [], target: 8 },
  };
  const enps = data?.enps ?? {
    surveyTitle: "eNPS",
    quarterLabel: "Current",
    totalReplies: 0,
    score: 0,
    prevScore: 0,
    goal: 40,
    promoters: 0,
    passives: 0,
    detractors: 0,
  };

  const todayOutCount = whosOut.pages?.[0]?.people?.length ?? 0;
  const effectiveActive = activeEmployees || (whosOut.staffCount ?? 0);
  const pendingApprovalsCount = leaveRequests.queue?.length ?? 0;

  return (
    <section className="space-y-3" aria-label="HR Operations">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">
          People Operations
        </h2>
        <button
          type="button"
          onClick={() => void refetch()}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-border/70 bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Exact 4x4 Flush MasterHrms HR Bento Grid (container-query adaptive 1 / 2 / 4 cols) */}
      <div className="MasterHrms-shelf">
        <div className="MasterHrms-bento">
          <WhosOutWidget data={whosOut} index={0} />
          <PayrollRunWidget
            data={payrollRun}
            index={1}
            onApprove={handlePayrollApprove}
            onReopen={handlePayrollReopen}
          />
          <LeaveRequestWidget
            data={leaveRequests}
            index={2}
            onDecision={handleLeaveDecision}
          />

          <OnboardingWidget data={onboarding} index={3} onNudge={handleNudge} />
          <OpenRolesWidget data={openRoles} index={4} />

          <OrgChartWidget data={orgChart} index={5} />
          <AttritionWidget data={attrition} index={6} />
          <EnpsWidget data={enps} index={7} />
          <WorkforcePulseWidget
            presentToday={presentToday}
            activeEmployees={effectiveActive}
            onLeaveToday={todayOutCount}
            pendingApprovals={pendingApprovalsCount}
            index={8}
          />
        </div>
      </div>
    </section>
  );
}
