"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Wallet, Receipt, DollarSign, Percent, CreditCard, Zap, ShieldCheck, Gift } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeSubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const PAYROLL_TABS = [
  "overview",
  "payslips",
  "salary",
  "tax",
  "claims-loans",
  "ewa",
  "fbp-split",
  "benefits-statutory",
] as const;

type PayrollTab = (typeof PAYROLL_TABS)[number];

const TAB_ALIASES: Record<string, PayrollTab> = {
  slip: "overview",
  history: "payslips",
  revisions: "salary",
  reimbursements: "claims-loans",
  loans: "claims-loans",
  "reimbursements-loans": "claims-loans",
  benefits: "benefits-statutory",
  statutory: "benefits-statutory",
  "statutory-forms": "benefits-statutory",
  fbp: "fbp-split",
  "bank-splits": "fbp-split",
  "bank-split": "fbp-split",
  "paycheck-split": "fbp-split",
};

const OverviewTab = dynamic(() => import("./_tabs/overview-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Pay & Tax Overview..." />,
});
const PayslipsTab = dynamic(() => import("./payslips/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Payslips..." />,
});
const SalaryTab = dynamic(() => import("./salary/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Salary Structure..." />,
});
const RevisionsTab = dynamic(() => import("./revisions/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Salary Revisions..." />,
});
const TaxTab = dynamic(() => import("./tax/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Tax Declarations..." />,
});
const ClaimsLoansTab = dynamic(() => import("./reimbursements-loans/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Claims & Loans..." />,
});
const EwaTab = dynamic(() => import("./ewa/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Earned Wage Access..." />,
});
const FbpBankSplitTab = dynamic(() => import("./_tabs/fbp-bank-split-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading FBP & Multi-Bank Split..." />,
});
const BenefitsTab = dynamic(() => import("../benefits/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Benefits & ESOPs..." />,
});
const StatutoryFormsTab = dynamic(() => import("./statutory-forms/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Form 16 & Statutory Docs..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<PayrollTab>> = [
  { id: "overview", label: "Overview", icon: Wallet },
  { id: "payslips", label: "Payslips", icon: Receipt },
  { id: "salary", label: "Salary & CTC", icon: DollarSign },
  { id: "tax", label: "Tax & Proofs", icon: Percent },
  { id: "claims-loans", label: "Claims & Loans", icon: CreditCard },
  { id: "ewa", label: "Earned Wage (EWA)", icon: Zap },
  { id: "fbp-split", label: "FBP & Bank Split", icon: Gift },
  { id: "benefits-statutory", label: "Benefits & Form 16", icon: ShieldCheck },
];

function MePayrollHubContent() {
  const [activeTab, setActiveTab, subParam] = useMeHubTab(PAYROLL_TABS, "overview", TAB_ALIASES);
  const [salarySub, setSalarySub] = useState<"structure" | "revisions">(
    subParam === "revisions" ? "revisions" : "structure"
  );
  const [benefitsSub, setBenefitsSub] = useState<"benefits" | "statutory">(
    subParam === "statutory" ? "statutory" : "benefits"
  );

  useEffect(() => {
    if (subParam === "revisions") setSalarySub("revisions");
    else if (subParam === "structure") setSalarySub("structure");
    if (subParam === "statutory") setBenefitsSub("statutory");
    else if (subParam === "benefits") setBenefitsSub("benefits");
  }, [subParam]);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "overview" && <OverviewTab />}
      {activeTab === "payslips" && <PayslipsTab />}

      {activeTab === "salary" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "structure", label: "Salary Structure" },
              { id: "revisions", label: "Revision History" },
            ]}
            activeTab={salarySub}
            onSelect={(sub) => {
              setSalarySub(sub);
              setActiveTab("salary", { sub: sub === "revisions" ? "revisions" : null });
            }}
          />
          {salarySub === "revisions" ? <RevisionsTab /> : <SalaryTab />}
        </div>
      )}

      {activeTab === "tax" && <TaxTab />}
      {activeTab === "claims-loans" && <ClaimsLoansTab />}
      {activeTab === "ewa" && <EwaTab />}
      {activeTab === "fbp-split" && <FbpBankSplitTab />}

      {activeTab === "benefits-statutory" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "benefits", label: "Benefits & ESOPs" },
              { id: "statutory", label: "Form 16 & Statutory" },
            ]}
            activeTab={benefitsSub}
            onSelect={(sub) => {
              setBenefitsSub(sub);
              setActiveTab("benefits-statutory", { sub: sub === "statutory" ? "statutory" : null });
            }}
          />
          {benefitsSub === "statutory" ? <StatutoryFormsTab /> : <BenefitsTab />}
        </div>
      )}
    </div>
  );
}

export default function MePayrollHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading My Pay & Benefits Hub..." />}>
      <MePayrollHubContent />
    </Suspense>
  );
}
