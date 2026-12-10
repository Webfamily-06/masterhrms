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
  const availRatio = Math.min(1, Math.max(0.05, remaining / total));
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
      const res = await api.get<any>("/me/dashboard/masterhrms-widgets");
      return (res?.data || res) as MeMasterHrmsWidgetsPayload;
    },
    refetchInterval: 20000,
    staleTime: 10000,
  });

  if (isLoading || !data) {
    return (
      <section className="space-y-3" aria-label="Live Employee Widgets">
        <div className="MasterHrms-shelf">
          <div className="MasterHrms-bento">
            <div className="MasterHrms-corner MasterHrms-span-small animate-pulse bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-small animate-pulse bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-small animate-pulse bg-muted/60" />
            <div className="MasterHrms-corner MasterHrms-span-small animate-pulse bg-muted/60" />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-3" aria-label="Live Employee Widgets">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
          </span>
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Live Workspace Pulse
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

      {/* Container-query flush Bento Strip (1 / 2 / 4 cols) + optional full-width live Work Track */}
      <div className="MasterHrms-shelf">
        <div className="MasterHrms-bento">
          <AttendanceRingsWidget data={data.activityRings} index={0} />
          <WhosOutWidget data={data.teamWhosOut} title="Team Out" index={1} />
          <NextPayrollWidget data={data.nextPayroll} index={2} />
          <MyLeavePulseWidget
            remaining={remainingLeaves}
            taken={totalTakenLeaves}
            pending={pendingLeaves}
            index={3}
          />
          {data.myTrack.totalCount > 0 ? (
            <div className="MasterHrms-span-full">
              <OnboardingWidget data={data.myTrack} titleSuffix="work track" index={4} />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
