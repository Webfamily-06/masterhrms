"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Users, Receipt, Briefcase, TrendingUp, FileText, Play, Gift } from "lucide-react";
import { usePayrollHubTab, PayrollTabLoader } from "../_shared/use-payroll-tab";

const PEOPLE_TABS = [
  "salaries",
  "claims-loans-ewa",
  "fbp",
  "contractors",
  "increments-fnf",
  "payslips-billing",
] as const;

type PeopleTab = (typeof PEOPLE_TABS)[number];

const TAB_ALIASES: Record<string, PeopleTab> = {
  "employee-salaries": "salaries",
  "claims-loans": "claims-loans-ewa",
  claims: "claims-loans-ewa",
  loans: "claims-loans-ewa",
  ewa: "claims-loans-ewa",
  fnf: "increments-fnf",
  "final-pay": "increments-fnf",
  compensation: "increments-fnf",
  payslips: "payslips-billing",
  billing: "payslips-billing",
  "flexible-benefits": "fbp",
};

const SalariesTab = dynamic(() => import("../employee-salaries/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Employee Salaries..." />,
});
const ClaimsLoansEwaTab = dynamic(() => import("./_tabs/claims-loans-ewa-tab"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Claims, Loans & EWA..." />,
});
const FbpTab = dynamic(() => import("./_tabs/fbp-management-tab"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Flexible Benefit Plan (FBP)..." />,
});
const ContractorsTab = dynamic(() => import("../contractors/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Contractors..." />,
});
const IncrementsFnfTab = dynamic(() => import("./_tabs/increments-fnf-tab"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Increments & F&F..." />,
});
const PayslipsBillingTab = dynamic(() => import("./_tabs/payslips-billing-tab"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Payslips & Billing..." />,
});

const TAB_ITEMS: Array<{ id: PeopleTab; label: string; icon: any }> = [
  { id: "salaries", label: "Employee Salaries", icon: Users },
  { id: "claims-loans-ewa", label: "Claims, Loans & EWA", icon: Receipt },
  { id: "fbp", label: "Flexible Benefits (FBP)", icon: Gift },
  { id: "contractors", label: "Contractors", icon: Briefcase },
  { id: "increments-fnf", label: "Increments & F&F", icon: TrendingUp },
  { id: "payslips-billing", label: "Payslips & Billing", icon: FileText },
];

function PeoplePayHubContent() {
  const [activeTab, setActiveTab] = usePayrollHubTab(PEOPLE_TABS, "salaries", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="People Pay Hub"
        description="Unified employee compensation, structure templates, claims, loans, EWA, contractors, F&F settlements, and payslips."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" className="gap-1.5">
            <Link href="/hr/payroll">
              <Play className="h-3.5 w-3.5" /> Run Monthly Payroll
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/hr/payroll/compliance">Compliance &amp; Tax</Link>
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
        {activeTab === "salaries" && <SalariesTab />}
        {activeTab === "claims-loans-ewa" && <ClaimsLoansEwaTab />}
        {activeTab === "fbp" && <FbpTab />}
        {activeTab === "contractors" && <ContractorsTab />}
        {activeTab === "increments-fnf" && <IncrementsFnfTab />}
        {activeTab === "payslips-billing" && <PayslipsBillingTab />}
      </div>
    </div>
  );
}

export default function HrPayrollPeopleHubPage() {
  return (
    <Suspense fallback={<PayrollTabLoader label="Loading People Pay Hub..." />}>
      <PeoplePayHubContent />
    </Suspense>
  );
}
