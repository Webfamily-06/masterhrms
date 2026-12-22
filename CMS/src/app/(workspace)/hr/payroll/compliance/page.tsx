"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { FileCheck, BookOpen, Percent, Scale, Play } from "lucide-react";
import { usePayrollHubTab, PayrollTabLoader } from "../_shared/use-payroll-tab";

const COMPLIANCE_TABS = ["filings", "registers", "tax-yearend", "labour-codes"] as const;
type ComplianceTab = (typeof COMPLIANCE_TABS)[number];

const TAB_ALIASES: Record<string, ComplianceTab> = {
  forms: "filings",
  "statutory-registers": "registers",
  tax: "tax-yearend",
  "year-end": "tax-yearend",
  "statutory-programs": "labour-codes",
};

const FilingsTab = dynamic(() => import("../forms/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Monthly Statutory Filings..." />,
});
const RegistersTab = dynamic(() => import("../statutory-registers/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Statutory Registers (Forms U/V/W/X/S)..." />,
});
const TaxYearEndTab = dynamic(() => import("./_tabs/tax-yearend-tab"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Tax & Year-End True-Up..." />,
});
const LabourCodesTab = dynamic(() => import("./_tabs/labour-codes-tab"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Labour Codes & Programs..." />,
});

const TAB_ITEMS: Array<{ id: ComplianceTab; label: string; icon: any }> = [
  { id: "filings", label: "Monthly Filings & ECR", icon: FileCheck },
  { id: "registers", label: "Statutory Registers", icon: BookOpen },
  { id: "tax-yearend", label: "Tax & Year-End", icon: Percent },
  { id: "labour-codes", label: "Labour Codes & Liabilities", icon: Scale },
];

function ComplianceHubContent() {
  const [activeTab, setActiveTab] = usePayrollHubTab(COMPLIANCE_TABS, "filings", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Compliance & Tax Hub"
        description="EPF, ESIC, PT, TDS filings, legal Forms U/V/W/X/S (Excel & PDF), employee tax proofs, and Four Labour Codes compliance."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" className="gap-1.5">
            <Link href="/hr/payroll">
              <Play className="h-3.5 w-3.5" /> Run Payroll
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/hr/payroll/settings?tab=statutory">Statutory Rules</Link>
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
        {activeTab === "filings" && <FilingsTab />}
        {activeTab === "registers" && <RegistersTab />}
        {activeTab === "tax-yearend" && <TaxYearEndTab />}
        {activeTab === "labour-codes" && <LabourCodesTab />}
      </div>
    </div>
  );
}

export default function HrPayrollComplianceHubPage() {
  return (
    <Suspense fallback={<PayrollTabLoader label="Loading Compliance & Tax Hub..." />}>
      <ComplianceHubContent />
    </Suspense>
  );
}
