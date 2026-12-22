"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { PayrollTabLoader } from "../../_shared/use-payroll-tab";

const PayslipsView = dynamic(() => import("../../payslips/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Payslips Archive..." />,
});
const PayslipInsightsView = dynamic(() => import("../../payslips/insights/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Payslip Delivery Insights..." />,
});
const BillingView = dynamic(() => import("../../billing/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Staffing Billing & GST..." />,
});

export default function PayslipsBillingTab() {
  const [sub, setSub] = useState<"payslips" | "insights" | "billing">("payslips");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={sub === "payslips" ? "default" : "outline"} onClick={() => setSub("payslips")}>
          Payslips Archive
        </Button>
        <Button size="sm" variant={sub === "insights" ? "default" : "outline"} onClick={() => setSub("insights")}>
          Delivery Insights
        </Button>
        <Button size="sm" variant={sub === "billing" ? "default" : "outline"} onClick={() => setSub("billing")}>
          Staffing Billing &amp; GST
        </Button>
      </div>
      {sub === "payslips" && <PayslipsView />}
      {sub === "insights" && <PayslipInsightsView />}
      {sub === "billing" && <BillingView />}
    </div>
  );
}
