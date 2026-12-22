"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Calendar, Layers, ShieldCheck, Landmark, BookOpen, Lock, Play } from "lucide-react";
import { usePayrollHubTab, PayrollTabLoader } from "../_shared/use-payroll-tab";

const SETTINGS_TABS = [
  "schedule",
  "structures",
  "statutory",
  "banking",
  "gl-payslip",
  "guardrails",
] as const;

type SettingsTab = (typeof SETTINGS_TABS)[number];

const TAB_ALIASES: Record<string, SettingsTab> = {
  calendar: "schedule",
  autopilot: "schedule",
  components: "structures",
  "shift-rules": "structures",
  setup: "statutory",
  registry: "statutory",
  "bank-accounts": "banking",
  routing: "banking",
  "payslip-gl": "gl-payslip",
  "accounting-sync": "gl-payslip",
  "cost-allocation": "gl-payslip",
};

const ScheduleTab = dynamic(() => import("./_tabs/schedule-autopilot-tab"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Schedule & AutoPilot..." />,
});
const StructuresTab = dynamic(() => import("./_tabs/structures-components-tab"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Structures & Components..." />,
});
const StatutoryTab = dynamic(() => import("./_tabs/statutory-registry-tab"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Statutory & All-India Registry..." />,
});
const BankingTab = dynamic(() => import("./_tabs/banking-routing-tab"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Banking & Payout Routing..." />,
});
const GlPayslipTab = dynamic(() => import("./_tabs/gl-payslip-tab"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Accounting GL & Payslip Template..." />,
});
const GuardrailsTab = dynamic(() => import("./_tabs/guardrails-tab"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Approval Guardrails..." />,
});

const TAB_ITEMS: Array<{ id: SettingsTab; label: string; icon: any }> = [
  { id: "schedule", label: "Schedule & AutoPilot", icon: Calendar },
  { id: "structures", label: "Structures & Components", icon: Layers },
  { id: "statutory", label: "Statutory & Policies", icon: ShieldCheck },
  { id: "banking", label: "Banking & Routing", icon: Landmark },
  { id: "gl-payslip", label: "GL & Payslip", icon: BookOpen },
  { id: "guardrails", label: "Guardrails & 2FA", icon: Lock },
];

function PayrollSettingsHubContent() {
  const [activeTab, setActiveTab] = usePayrollHubTab(SETTINGS_TABS, "schedule", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Payroll Settings Hub"
        description="Single unified configuration center for pay schedule, CTC structures, 36-state statutory thresholds, banking, GL sync, and approval guardrails."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" className="gap-1.5">
            <Link href="/hr/payroll">
              <Play className="h-3.5 w-3.5" /> Run Payroll
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/hr/payroll/people">People Pay</Link>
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
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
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
        {activeTab === "schedule" && <ScheduleTab />}
        {activeTab === "structures" && <StructuresTab />}
        {activeTab === "statutory" && <StatutoryTab />}
        {activeTab === "banking" && <BankingTab />}
        {activeTab === "gl-payslip" && <GlPayslipTab />}
        {activeTab === "guardrails" && <GuardrailsTab />}
      </div>
    </div>
  );
}

export default function HrPayrollSettingsHubPage() {
  return (
    <Suspense fallback={<PayrollTabLoader label="Loading Payroll Settings Hub..." />}>
      <PayrollSettingsHubContent />
    </Suspense>
  );
}
