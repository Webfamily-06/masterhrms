'use client';

import { motion } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { CalendarCheck2, RefreshCw } from "lucide-react";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "./primitives";
import { AttendanceRingsWidget } from "./me/attendance-rings";
import { NextPayrollWidget } from "./me/next-payroll";
import { WhosOutWidget } from "./hr/whos-out";
import { OnboardingWidget } from "./hr/onboarding";
import type { MeMasterHrmsWidgetsPayload } from "./types";

function MyLeavePulseWidget({
  remaining,
  taken,
  pending,
  index = 3,
}: {
  remaining: number;
  taken: number;
  pending: number;
  index?: number;
}) {
  const total = Math.max(remaining + taken, 1);
  const availRatio = remaining > 0 ? Math.min(1, Math.max(0.05, remaining / total)) : 0;
  const delay = 0.3 + index * 0.06;

  return (
    <MasterHrmsWidget size="small" index={index} label="Leave balance">
      <MasterHrmsWidgetHeader
        icon={<CalendarCheck2 className="size-4" />}
        tint="var(--ios-orange)"
        title="Leave Balance"
        subtitle={pending > 0 ? `${pending} pending approval` : "Paid annual allowance"}
      />

      <div className="mt-2.5 flex items-baseline gap-1.5">
        <AnimatedNumber
          value={remaining}
          className="text-[30px] leading-none font-semibold tracking-tight"
          style={{ color: "var(--widget-heading)" }}
        />
        <span className="text-[12px] font-medium" style={{ color: "var(--widget-tertiary)" }}>
          days left
        </span>
      </div>

      <div className="mt-auto space-y-1.5 pt-2">
        <div
          className="h-2 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: "var(--widget-fill-secondary)" }}
        >
          <motion.div
            className="h-full origin-left rounded-full"
            style={{ backgroundColor: "var(--ios-orange)" }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: availRatio }}
            transition={{ type: "spring", stiffness: 90, damping: 18, delay }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] MasterHrms-tabular" style={{ color: "var(--widget-tertiary)" }}>
          <span>Used: {taken}d</span>
          <span className="font-semibold MasterHrms-text-orange">{Math.round(availRatio * 100)}% left</span>
        </div>
      </div>
    </MasterHrmsWidget>
  );
}

export function MeMasterHrmsWidgetsDeck({
  remainingLeaves = 0,
  totalTakenLeaves = 0,
  pendingLeaves = 0,
}: {
  remainingLeaves?: number;
  totalTakenLeaves?: number;
  pendingLeaves?: number;
}) {
  const { data, isLoading, isFetching, refetch } = useQuery<MeMasterHrmsWidgetsPayload>({
    queryKey: ["me-masterhrms-widgets-realtime"],
    queryFn: async () => {
      const res = await api.get<{ data?: MeMasterHrmsWidgetsPayload } | MeMasterHrmsWidgetsPayload>(
        "/me/dashboard/masterhrms-widgets"
      );
      return ("data" in res && res.data ? res.data : res) as MeMasterHrmsWidgetsPayload;
    },
    refetchInterval: 20000,
    staleTime: 10000,
  });

  const hasWidgetPayload = Boolean(
    data &&
      typeof data === "object" &&
      (data.activityRings || data.teamWhosOut || data.nextPayroll || data.myTrack)
  );

  if (isLoading || !hasWidgetPayload) {
    return (
      <section className="space-y-3" aria-label="Workspace Summary">
        <div className="MasterHrms-shelf">
          <div className="MasterHrms-bento">
            <div className="MasterHrms-corner MasterHrms-span-small bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-small bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-small bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-small bg-muted/60" />
          </div>
        </div>
      </section>
    );
  }

  const activityRings: MeMasterHrmsWidgetsPayload["activityRings"] = data?.activityRings ?? {
    rings: [
      { key: "hours", label: "Hours", value: 0, goal: 8, unit: "h" },
      { key: "attendance", label: "Attendance", value: 0, goal: 100, unit: "%" },
      { key: "tasks", label: "Tasks", value: 0, goal: 5, unit: "" },
    ],
    primaryPct: 0,
    streak: 0,
    bestStreak: 0,
    brokenLabel: null,
    week: [],
  };
  const teamWhosOut = data?.teamWhosOut ?? { staffCount: 0, pages: [] };
  const nextPayroll: MeMasterHrmsWidgetsPayload["nextPayroll"] = data?.nextPayroll ?? {
    hasPayslip: false,
    periodLabel: "Current cycle",
    payDateLabel: "Upcoming",
    currency: "INR",
    netSalary: 0,
    grossSalary: 0,
    cutoffSeconds: 0,
    status: "SCHEDULED",
  };
  const myTrack = data?.myTrack;
  const widgetLeave = (data as any)?.leaveSummary ?? (data as any)?.leaveBalance ?? null;
  const resolvedRemainingLeaves = Number(
    remainingLeaves ||
      widgetLeave?.remaining ||
      widgetLeave?.remainingDays ||
      widgetLeave?.availableDays ||
      0
  );
  const resolvedTakenLeaves = Number(
    totalTakenLeaves ||
      widgetLeave?.taken ||
      widgetLeave?.takenDays ||
      widgetLeave?.usedDays ||
      0
  );
  const resolvedPendingLeaves = Number(
    pendingLeaves ||
      widgetLeave?.pendingRequests ||
      widgetLeave?.pending ||
      0
  );

  return (
    <section className="space-y-3" aria-label="Workspace Summary">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">
          Workspace Summary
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

      {/* Container-query flush Bento Strip (1 / 2 / 4 cols) + optional full-width live Work Track */}
      <div className="MasterHrms-shelf">
        <div className="MasterHrms-bento">
          <AttendanceRingsWidget data={activityRings} index={0} />
          <WhosOutWidget data={teamWhosOut} title="Team Out" index={1} />
          <NextPayrollWidget data={nextPayroll} index={2} />
          <MyLeavePulseWidget
            remaining={resolvedRemainingLeaves}
            taken={resolvedTakenLeaves}
            pending={resolvedPendingLeaves}
            index={3}
          />
          {myTrack && (myTrack.totalCount ?? 0) > 0 ? (
            <div className="MasterHrms-span-full">
              <OnboardingWidget data={myTrack} titleSuffix="work track" index={4} />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
