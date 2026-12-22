"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Users,
  Clock,
  CalendarOff,
  Receipt,
  UserMinus,
  GraduationCap,
  SlidersHorizontal,
  TrendingUp,
  Briefcase,
  ArrowRight,
} from "lucide-react";
import {
  HrHubTabLoader,
  HrSubTabBar,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

export type ReportsOverviewSubTab = "directory" | "performance" | "recruitment";

export type ReportsHubTabId =
  | "overview"
  | "headcount"
  | "attendance"
  | "leave"
  | "payroll-statutory"
  | "attrition"
  | "training"
  | "custom";

const PerformanceReportPage = dynamic(() => import("../performance/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Performance Report..." />,
});
const RecruitmentReportPage = dynamic(() => import("../recruitment/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Recruitment Report..." />,
});

const SUB_TABS: ReadonlyArray<{ id: ReportsOverviewSubTab; label: string }> = [
  { id: "directory", label: "Report Directory" },
  { id: "performance", label: "Performance Report" },
  { id: "recruitment", label: "Recruitment Report" },
];

const DIRECTORY_CARDS: Array<{
  title: string;
  description: string;
  targetTab?: ReportsHubTabId;
  inlineSub?: ReportsOverviewSubTab;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}> = [
  {
    title: "Headcount & Demographics",
    description: "Workforce breakdown by department, branch, gender, tenure, and employment type.",
    targetTab: "headcount",
    icon: Users,
    tone: "bg-primary/10 text-primary",
  },
  {
    title: "Attendance & Punctuality",
    description: "Daily check-in trends, overtime hours, late arrivals, and shift adherence metrics.",
    targetTab: "attendance",
    icon: Clock,
    tone: "bg-sky-500/10 text-sky-600",
  },
  {
    title: "Leave Utilization & Balances",
    description: "Leave type consumption, accrual liability, and departmental absence analytics.",
    targetTab: "leave",
    icon: CalendarOff,
    tone: "bg-amber-500/10 text-amber-600",
  },
  {
    title: "Payroll & Statutory Filings",
    description: "Payslip summaries, salary register totals, PF/ESIC/PT/TDS compliance reports.",
    targetTab: "payroll-statutory",
    icon: Receipt,
    tone: "bg-emerald-500/10 text-emerald-600",
  },
  {
    title: "Attrition & Retention",
    description: "Voluntary vs involuntary exits, retention cohorts, and tenure-based turnover.",
    targetTab: "attrition",
    icon: UserMinus,
    tone: "bg-rose-500/10 text-rose-600",
  },
  {
    title: "Training & Compliance LMS",
    description: "Course completion rates, certification compliance, and training hours invested.",
    targetTab: "training",
    icon: GraduationCap,
    tone: "bg-indigo-500/10 text-indigo-600",
  },
  {
    title: "Performance Analytics",
    description: "Rating distributions, goal achievement percentages, and review completion.",
    inlineSub: "performance",
    icon: TrendingUp,
    tone: "bg-purple-500/10 text-purple-600",
  },
  {
    title: "Recruitment Funnel Report",
    description: "Time-to-hire, offer acceptance rate, source conversion, and requisition velocity.",
    inlineSub: "recruitment",
    icon: Briefcase,
    tone: "bg-teal-500/10 text-teal-600",
  },
  {
    title: "Custom Smart Report Builder",
    description: "Build ad-hoc tabular queries, apply multi-field filters, and schedule CSV/PDF exports.",
    targetTab: "custom",
    icon: SlidersHorizontal,
    tone: "bg-slate-500/10 text-slate-600",
  },
];

export default function HrReportsOverviewTab({
  initialSub = "directory",
  onSelectTab,
}: {
  initialSub?: ReportsOverviewSubTab;
  onSelectTab: (tab: ReportsHubTabId) => void;
}) {
  const [sub, setSub] = useState<ReportsOverviewSubTab>(initialSub);

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  return (
    <div className="space-y-4">
      <HrSubTabBar items={SUB_TABS} active={sub} onChange={setSub} />

      {sub === "directory" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {DIRECTORY_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Card
                key={card.title}
                className="border border-border/80 rounded-xl bg-card shadow-xs hover:border-primary/40 transition-colors"
              >
                <CardContent className="p-4 flex flex-col justify-between h-full gap-4">
                  <div className="flex items-start gap-3">
                    <div
                      className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${card.tone}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-foreground">{card.title}</h3>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        {card.description}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      className="gap-1"
                      onClick={() => {
                        if (card.targetTab) onSelectTab(card.targetTab);
                        else if (card.inlineSub) setSub(card.inlineSub);
                      }}
                    >
                      <span>Open Report</span>
                      <ArrowRight className="h-3 w-3" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {sub === "performance" && <PerformanceReportPage />}
      {sub === "recruitment" && <RecruitmentReportPage />}
    </div>
  );
}
