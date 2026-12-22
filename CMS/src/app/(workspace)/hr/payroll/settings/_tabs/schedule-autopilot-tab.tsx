"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { PayrollTabLoader } from "../../_shared/use-payroll-tab";

const AutopilotSafetyPanel = dynamic(() => import("./autopilot-safety-panel"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Zero-Touch AutoPilot (24h Gate)..." />,
});
const PayCalendarView = dynamic(() => import("../../calendar/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Pay Calendar..." />,
});
const AutopilotView = dynamic(() => import("../../autopilot/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Pre-Run Automation Log..." />,
});

export default function ScheduleAutopilotTab() {
  const searchParams = useSearchParams();
  const initialTab = searchParams?.get("tab") === "calendar" ? "calendar" : "autopilot-gate";
  const [sub, setSub] = useState<"autopilot-gate" | "calendar" | "autopilot">(initialTab);

  useEffect(() => {
    const t = searchParams?.get("tab");
    if (t === "calendar") setSub("calendar");
    else if (t === "autopilot") setSub("autopilot-gate");
  }, [searchParams]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={sub === "autopilot-gate" ? "default" : "outline"}
          onClick={() => setSub("autopilot-gate")}
        >
          Zero-Touch AutoPilot (24h Gate)
        </Button>
        <Button
          size="sm"
          variant={sub === "calendar" ? "default" : "outline"}
          onClick={() => setSub("calendar")}
        >
          Pay Calendar &amp; Cut-Offs
        </Button>
        <Button
          size="sm"
          variant={sub === "autopilot" ? "default" : "outline"}
          onClick={() => setSub("autopilot")}
        >
          Pre-Run Automation Log
        </Button>
      </div>
      {sub === "autopilot-gate" && <AutopilotSafetyPanel />}
      {sub === "calendar" && <PayCalendarView />}
      {sub === "autopilot" && <AutopilotView />}
    </div>
  );
}
