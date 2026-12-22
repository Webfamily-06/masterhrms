"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { PayrollTabLoader } from "../../_shared/use-payroll-tab";

const TaxDeclarationsView = dynamic(() => import("../../tax/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Tax Declarations & Proofs..." />,
});
const TaxYearEndView = dynamic(() => import("../../tax/year-end/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Year-End Tax True-Up..." />,
});

export default function TaxYearEndTab() {
  const [sub, setSub] = useState<"declarations" | "year-end">("declarations");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={sub === "declarations" ? "default" : "outline"} onClick={() => setSub("declarations")}>
          Declarations &amp; Proof Queue
        </Button>
        <Button size="sm" variant={sub === "year-end" ? "default" : "outline"} onClick={() => setSub("year-end")}>
          Year-End Tax True-Up
        </Button>
      </div>
      {sub === "declarations" ? <TaxDeclarationsView /> : <TaxYearEndView />}
    </div>
  );
}
