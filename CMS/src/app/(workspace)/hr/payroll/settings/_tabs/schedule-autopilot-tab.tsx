"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { PayrollTabLoader } from "../../_shared/use-payroll-tab";

const PayCalendarView = dynamic(() => import("../../calendar/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Pay Calendar..." />,
});
const AutopilotView = dynamic(() => import("../../autopilot/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Payroll AutoPilot..." />,
});

export default function ScheduleAutopilotTab() {
  const [sub, setSub] = useState<"calendar" | "autopilot">("calendar");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={sub === "calendar" ? "default" : "outline"} onClick={() => setSub("calendar")}>
          Pay Calendar &amp; Cut-Offs
        </Button>
        <Button size="sm" variant={sub === "autopilot" ? "default" : "outline"} onClick={() => setSub("autopilot")}>
          Payroll AutoPilot
        </Button>
      </div>
      {sub === "calendar" ? <PayCalendarView /> : <AutopilotView />}
    </div>
  );
}
