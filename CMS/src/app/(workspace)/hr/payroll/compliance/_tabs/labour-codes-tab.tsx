"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { PayrollTabLoader } from "../../_shared/use-payroll-tab";

const StatutoryProgramsView = dynamic(() => import("../../statutory-programs/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Statutory Programs & Labour Codes..." />,
});
const StatutorySummaryReportView = dynamic(() => import("../../../reports/statutory/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Published Statutory Liabilities..." />,
});

export default function LabourCodesTab() {
  const [sub, setSub] = useState<"programs" | "liabilities">("programs");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={sub === "programs" ? "default" : "outline"} onClick={() => setSub("programs")}>
          Statutory Programs &amp; Labour Codes
        </Button>
        <Button size="sm" variant={sub === "liabilities" ? "default" : "outline"} onClick={() => setSub("liabilities")}>
          Published Statutory Liabilities
        </Button>
      </div>
      {sub === "programs" ? <StatutoryProgramsView /> : <StatutorySummaryReportView />}
    </div>
  );
}
