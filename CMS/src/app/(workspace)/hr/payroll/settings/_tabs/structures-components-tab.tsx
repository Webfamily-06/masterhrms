"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { PayrollTabLoader } from "../../_shared/use-payroll-tab";

const StructuresView = dynamic(() => import("../../structures/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Salary Structures..." />,
});
const ComponentsView = dynamic(() => import("../../components/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Salary Components..." />,
});
const ShiftRulesView = dynamic(() => import("../../components/shift-rules/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Shift Allowance Rules..." />,
});

export default function StructuresComponentsTab() {
  const [sub, setSub] = useState<"structures" | "components" | "shift-rules">("structures");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={sub === "structures" ? "default" : "outline"} onClick={() => setSub("structures")}>
          Salary Structures
        </Button>
        <Button size="sm" variant={sub === "components" ? "default" : "outline"} onClick={() => setSub("components")}>
          Salary Components
        </Button>
        <Button size="sm" variant={sub === "shift-rules" ? "default" : "outline"} onClick={() => setSub("shift-rules")}>
          Shift Allowance Rules
        </Button>
      </div>
      {sub === "structures" && <StructuresView />}
      {sub === "components" && <ComponentsView />}
      {sub === "shift-rules" && <ShiftRulesView />}
    </div>
  );
}
