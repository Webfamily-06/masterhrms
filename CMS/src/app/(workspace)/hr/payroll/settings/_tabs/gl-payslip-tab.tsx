"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { PayrollTabLoader } from "../../_shared/use-payroll-tab";

const AccountingSyncView = dynamic(() => import("../../accounting-sync/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Accounting & GL Sync..." />,
});
const CostAllocationView = dynamic(() => import("../../cost-allocation/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Cost Allocation..." />,
});
const PayslipTemplateView = dynamic(() => import("../../payslips/template/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Payslip Template..." />,
});

export default function GlPayslipTab() {
  const [sub, setSub] = useState<"gl" | "cost-allocation" | "template">("gl");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={sub === "gl" ? "default" : "outline"} onClick={() => setSub("gl")}>
          Accounting &amp; GL Sync
        </Button>
        <Button size="sm" variant={sub === "cost-allocation" ? "default" : "outline"} onClick={() => setSub("cost-allocation")}>
          Cost Center Allocation
        </Button>
        <Button size="sm" variant={sub === "template" ? "default" : "outline"} onClick={() => setSub("template")}>
          Payslip Branding &amp; Template
        </Button>
      </div>
      {sub === "gl" && <AccountingSyncView />}
      {sub === "cost-allocation" && <CostAllocationView />}
      {sub === "template" && <PayslipTemplateView />}
    </div>
  );
}
