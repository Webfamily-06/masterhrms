"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { PayrollTabLoader } from "../../_shared/use-payroll-tab";

const ReimbursementsLoansView = dynamic(() => import("../../reimbursements-loans/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Reimbursements & Loans..." />,
});
const EwaView = dynamic(() => import("../../ewa/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Earned Wage Access..." />,
});

export default function ClaimsLoansEwaTab() {
  const [sub, setSub] = useState<"claims-loans" | "ewa">("claims-loans");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={sub === "claims-loans" ? "default" : "outline"} onClick={() => setSub("claims-loans")}>
          Reimbursements &amp; Loans
        </Button>
        <Button size="sm" variant={sub === "ewa" ? "default" : "outline"} onClick={() => setSub("ewa")}>
          Earned Wage Access (EWA)
        </Button>
      </div>
      {sub === "claims-loans" ? <ReimbursementsLoansView /> : <EwaView />}
    </div>
  );
}
