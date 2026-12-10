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
      const res = await api.get<any>("/hr/dashboard/masterhrms-widgets");
      return (res?.data || res) as HrMasterHrmsWidgetsPayload;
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
      } catch (err: any) {
        toast.error(err?.response?.data?.error || err?.message || "Failed to update leave request");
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
      } catch (err: any) {
        toast.error(err?.response?.data?.error || err?.message || "Failed to approve payroll run");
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
      } catch (err: any) {
        toast.error(err?.response?.data?.error || err?.message || "Failed to reopen payroll run");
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
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to send reminder");
      throw err;
    }
  }, []);

  if (isLoading || !data) {
    return (
      <section className="space-y-3" aria-label="Live HR MasterHrms Widgets">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              Live People Operations
            </h2>
          </div>
        </div>
        <div className="MasterHrms-shelf">
          <div className="MasterHrms-bento">
            <div className="MasterHrms-corner MasterHrms-span-small animate-pulse bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-small animate-pulse bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-medium animate-pulse bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-medium animate-pulse bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-medium animate-pulse bg-muted/60" />
          </div>
        </div>
      </section>
    );
  }

  const todayOutCount = data.whosOut.pages[0]?.people.length ?? 0;
  const effectiveActive = activeEmployees || data.whosOut.staffCount;

  return (
    <section className="space-y-3" aria-label="Live HR MasterHrms Widgets">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
          </span>
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Live People Operations
          </h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Real-time sync
          </span>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border/70 bg-card px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <RefreshCw className={`size-3 ${isFetching ? "animate-spin" : ""}`} />
          Sync live
        </button>
      </div>

      {/* Exact 4x4 Flush MasterHrms HR Bento Grid (container-query adaptive 1 / 2 / 4 cols) */}
      <div className="MasterHrms-shelf">
        <div className="MasterHrms-bento">
          <WhosOutWidget data={data.whosOut} index={0} />
          <PayrollRunWidget
            data={data.payrollRun}
            index={1}
            onApprove={handlePayrollApprove}
            onReopen={handlePayrollReopen}
          />
          <LeaveRequestWidget
            data={data.leaveRequests}
            index={2}
            onDecision={handleLeaveDecision}
          />

          <OnboardingWidget data={data.onboarding} index={3} onNudge={handleNudge} />
          <OpenRolesWidget data={data.openRoles} index={4} />

          <OrgChartWidget data={data.orgChart} index={5} />
          <AttritionWidget data={data.attrition} index={6} />
          <EnpsWidget data={data.enps} index={7} />
          <WorkforcePulseWidget
            presentToday={presentToday}
            activeEmployees={effectiveActive}
            onLeaveToday={todayOutCount}
            pendingApprovals={data.leaveRequests.queue.length}
            index={8}
          />
        </div>
      </div>
    </section>
  );
}
