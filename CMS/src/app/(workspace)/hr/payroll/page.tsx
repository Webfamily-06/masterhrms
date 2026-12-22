"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Play, History, ShieldCheck, Landmark, Sparkles, UserMinus, Calculator } from "lucide-react";
import { usePayrollHubTab, PayrollTabLoader } from "./_shared/use-payroll-tab";

const RUN_PAYROLL_TABS = [
  "wizard",
  "history",
  "approvals",
  "disbursements",
  "off-cycle",
  "fnf",
  "simulator",
] as const;

type RunPayrollTab = (typeof RUN_PAYROLL_TABS)[number];

const TAB_ALIASES: Record<string, RunPayrollTab> = {
  runs: "history",
  "command-hub": "wizard",
  dashboard: "wizard",
  "variable-inputs": "wizard",
  "final-pay": "fnf",
};

const WizardShell = dynamic(() => import("./_tabs/wizard-shell"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading 3-Step Payroll Wizard..." />,
});
const HistoryTab = dynamic(() => import("./runs/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Pay Run History..." />,
});
const ApprovalsTab = dynamic(() => import("./approvals/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Payroll Approvals..." />,
});
const DisbursementsTab = dynamic(() => import("./disbursements/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Bank Disbursements..." />,
});
const OffCycleTab = dynamic(() => import("./off-cycle/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Off-Cycle Runner..." />,
});
const FinalPayTab = dynamic(() => import("./final-pay/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Final Pay (F&F)..." />,
});
const SimulatorTab = dynamic(() => import("./simulator/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading What-If Simulator..." />,
});

const TAB_ITEMS: Array<{ id: RunPayrollTab; label: string; icon: any }> = [
  { id: "wizard", label: "3-Step Run Wizard", icon: Play },
  { id: "history", label: "Run History", icon: History },
  { id: "approvals", label: "Approvals (2FA)", icon: ShieldCheck },
  { id: "disbursements", label: "Disbursements", icon: Landmark },
  { id: "off-cycle", label: "Off-Cycle", icon: Sparkles },
  { id: "fnf", label: "F&F Settlement", icon: UserMinus },
  { id: "simulator", label: "Simulator", icon: Calculator },
];

function RunPayrollHubContent() {
  const [activeTab, setActiveTab] = usePayrollHubTab(RUN_PAYROLL_TABS, "wizard", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Run Payroll"
        description="Single-route 3-Step monthly payroll execution with inline blocker fixes, MoM variance bridge, real 2FA approval, liquidity gate, and balanced GL."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/hr/payroll/people">People Pay</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/hr/payroll/compliance">Compliance &amp; Tax</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/hr/payroll/settings">Payroll Settings</Link>
          </Button>
        </div>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border/80 bg-muted/30 p-1.5">
        {TAB_ITEMS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                active
                  ? "bg-background text-primary shadow-xs border border-border/80"
                  : "text-muted-foreground hover:text-foreground hover:bg-background/50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <div>
        {activeTab === "wizard" && (
          <WizardShell onOpenDisbursements={() => setActiveTab("disbursements")} />
        )}
        {activeTab === "history" && <HistoryTab />}
        {activeTab === "approvals" && <ApprovalsTab />}
        {activeTab === "disbursements" && <DisbursementsTab />}
        {activeTab === "off-cycle" && <OffCycleTab />}
        {activeTab === "fnf" && <FinalPayTab />}
        {activeTab === "simulator" && <SimulatorTab />}
      </div>
    </div>
  );
}

export default function HrRunPayrollHubPage() {
  return (
    <Suspense fallback={<PayrollTabLoader label="Loading Run Payroll Hub..." />}>
      <RunPayrollHubContent />
    </Suspense>
  );
}
