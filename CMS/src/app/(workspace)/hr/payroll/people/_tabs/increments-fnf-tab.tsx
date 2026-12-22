"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { PayrollTabLoader } from "../../_shared/use-payroll-tab";

const FinalPayView = dynamic(() => import("../../final-pay/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Final Pay (F&F) Settlements..." />,
});
const CompensationView = dynamic(() => import("../../compensation/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Increments & Arrears..." />,
});

export default function IncrementsFnfTab() {
  const [sub, setSub] = useState<"fnf" | "increments">("fnf");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={sub === "fnf" ? "default" : "outline"} onClick={() => setSub("fnf")}>
          Final Pay (F&amp;F) Settlements
        </Button>
        <Button size="sm" variant={sub === "increments" ? "default" : "outline"} onClick={() => setSub("increments")}>
          Increments &amp; Arrears
        </Button>
      </div>
      {sub === "fnf" ? <FinalPayView /> : <CompensationView />}
    </div>
  );
}
