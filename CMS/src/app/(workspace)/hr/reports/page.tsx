"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import {
  LayoutGrid,
  Users,
  Clock,
  CalendarOff,
  Receipt,
  UserMinus,
  GraduationCap,
  SlidersHorizontal,
} from "lucide-react";
import {
  HrHubTabBar,
  HrHubTabLoader,
  HrSubTabBar,
  useHrHubTab,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";
import type {
  ReportsHubTabId,
  ReportsOverviewSubTab,
} from "./_tabs/overview-tab";

const REPORTS_TABS = [
  "overview",
  "headcount",
  "attendance",
  "leave",
  "payroll-statutory",
  "attrition",
  "training",
  "custom",
] as const;

type ReportsTab = (typeof REPORTS_TABS)[number];

const TAB_ALIASES: Record<string, ReportsTab> = {
  payroll: "payroll-statutory",
  statutory: "payroll-statutory",
  performance: "overview",
  recruitment: "overview",
};

const OverviewTab = dynamic(() => import("./_tabs/overview-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Report Directory..." />,
});
const HeadcountTab = dynamic(() => import("./headcount/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Headcount Report..." />,
});
const AttendanceTab = dynamic(() => import("./attendance/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Attendance Report..." />,
});
const LeaveTab = dynamic(() => import("./leave/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Leave Report..." />,
});
const PayrollReportTab = dynamic(() => import("./payroll/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Payroll Report..." />,
});
const StatutoryReportTab = dynamic(() => import("./statutory/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Statutory Report..." />,
});
const AttritionTab = dynamic(() => import("./attrition/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Attrition Report..." />,
});
const TrainingTab = dynamic(() => import("./training/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Training Report..." />,
});
const CustomReportTab = dynamic(() => import("./custom/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Custom Report Builder..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<ReportsTab>> = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "headcount", label: "Headcount", icon: Users },
  { id: "attendance", label: "Attendance", icon: Clock },
  { id: "leave", label: "Leave", icon: CalendarOff },
  { id: "payroll-statutory", label: "Payroll & Statutory", icon: Receipt },
  { id: "attrition", label: "Attrition", icon: UserMinus },
  { id: "training", label: "Training", icon: GraduationCap },
  { id: "custom", label: "Custom", icon: SlidersHorizontal },
];

const PAYROLL_SUB_TABS = [
  { id: "payroll", label: "Payroll Report" },
  { id: "statutory", label: "Statutory Report" },
] as const;

function HrReportsHubContent() {
  const searchParams = useSearchParams();
  const rawTab = (searchParams?.get("tab") || "").toLowerCase().trim();
  const [activeTab, setActiveTab] = useHrHubTab(REPORTS_TABS, "overview", TAB_ALIASES);
  const [payrollSub, setPayrollSub] = useState<"payroll" | "statutory">(() =>
    rawTab === "statutory" ? "statutory" : "payroll"
  );

  useEffect(() => {
    if (rawTab === "statutory") {
      setPayrollSub("statutory");
    } else if (rawTab === "payroll") {
      setPayrollSub("payroll");
    }
  }, [rawTab]);

  const overviewSub: ReportsOverviewSubTab =
    rawTab === "performance"
      ? "performance"
      : rawTab === "recruitment"
        ? "recruitment"
        : "directory";

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="HR Reports & Compliance Exports"
        description="Centralized reporting center for workforce headcount, attendance, leave, payroll, statutory filings, attrition, training, and custom queries."
      />
      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "overview" && (
          <OverviewTab
            initialSub={overviewSub}
            onSelectTab={(tab: ReportsHubTabId) => setActiveTab(tab)}
          />
        )}
        {activeTab === "headcount" && <HeadcountTab />}
        {activeTab === "attendance" && <AttendanceTab />}
        {activeTab === "leave" && <LeaveTab />}
        {activeTab === "payroll-statutory" && (
          <div className="space-y-4">
            <HrSubTabBar
              items={PAYROLL_SUB_TABS}
              active={payrollSub}
              onChange={setPayrollSub}
            />
            {payrollSub === "payroll" && <PayrollReportTab />}
            {payrollSub === "statutory" && <StatutoryReportTab />}
          </div>
        )}
        {activeTab === "attrition" && <AttritionTab />}
        {activeTab === "training" && <TrainingTab />}
        {activeTab === "custom" && <CustomReportTab />}
      </div>
    </div>
  );
}

export default function HrReportsHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading HR Reports Hub..." />}>
      <HrReportsHubContent />
    </Suspense>
  );
}
