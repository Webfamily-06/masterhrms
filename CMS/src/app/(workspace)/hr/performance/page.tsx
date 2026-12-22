"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Calendar, Target, Award, MessageSquare, TrendingUp, Users, Coins } from "lucide-react";
import {
  HrHubTabBar,
  HrHubTabLoader,
  HrSubTabBar,
  useHrHubTab,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";
import type { PerformanceCyclesSubTab } from "./_tabs/unified-cycles-tab";

const PERFORMANCE_TABS = [
  "cycles",
  "goals",
  "reviews",
  "one-on-ones",
  "merit-sync",
  "feedback",
  "pip-succession",
] as const;

type PerformanceTab = (typeof PERFORMANCE_TABS)[number];

const TAB_ALIASES: Record<string, PerformanceTab> = {
  appraisals: "cycles",
  indicators: "cycles",
  "indicator-categories": "cycles",
  "goal-types": "cycles",
  "1on1": "one-on-ones",
  coaching: "one-on-ones",
  merit: "merit-sync",
  increments: "merit-sync",
  pip: "pip-succession",
  succession: "pip-succession",
  "succession-skills": "pip-succession",
};

const UnifiedCyclesTab = dynamic(() => import("./_tabs/unified-cycles-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Cycles & Appraisals..." />,
});
const GoalsTab = dynamic(() => import("./goals/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Goals & OKRs..." />,
});
const EmployeeReviewsTab = dynamic(() => import("./reviews/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Employee Reviews..." />,
});
const ScheduleReviewsTab = dynamic(() => import("./reviews/schedule/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Schedule Reviews..." />,
});
const OneOnOnesTab = dynamic(() => import("./_tabs/one-on-ones-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading 1:1 Coaching Notes..." />,
});
const MeritSyncTab = dynamic(() => import("./_tabs/merit-sync-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Appraisal → Payroll Merit Sync..." />,
});
const FeedbackTab = dynamic(() => import("./feedback/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Continuous Feedback..." />,
});
const PipPlansTab = dynamic(() => import("./pip/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Improvement Plans (PIP)..." />,
});
const SuccessionSkillsTab = dynamic(
  () => import("../talent/succession-skills/page"),
  {
    ssr: false,
    loading: () => <HrHubTabLoader label="Loading Succession & Skills..." />,
  }
);

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<PerformanceTab>> = [
  { id: "cycles", label: "Cycles & Appraisals", icon: Calendar },
  { id: "goals", label: "Goals & OKRs", icon: Target },
  { id: "reviews", label: "Reviews", icon: Award },
  { id: "one-on-ones", label: "1:1 Coaching", icon: Users },
  { id: "merit-sync", label: "Merit Sync", icon: Coins },
  { id: "feedback", label: "Feedback", icon: MessageSquare },
  { id: "pip-succession", label: "PIP & Succession", icon: TrendingUp },
];

const REVIEWS_SUB_TABS = [
  { id: "employee-reviews", label: "Employee Reviews" },
  { id: "schedule-reviews", label: "Schedule Reviews" },
] as const;

const PIP_SUB_TABS = [
  { id: "pip", label: "PIP Plans" },
  { id: "succession", label: "Succession & Skills" },
] as const;

function HrPerformanceHubContent() {
  const searchParams = useSearchParams();
  const rawTab = (searchParams?.get("tab") || "").toLowerCase().trim();
  const [activeTab, setActiveTab] = useHrHubTab(PERFORMANCE_TABS, "cycles", TAB_ALIASES);
  const [reviewsSub, setReviewsSub] = useState<"employee-reviews" | "schedule-reviews">(
    "employee-reviews"
  );
  const [pipSub, setPipSub] = useState<"pip" | "succession">(() =>
    rawTab === "succession" || rawTab === "succession-skills" ? "succession" : "pip"
  );

  useEffect(() => {
    if (rawTab === "succession" || rawTab === "succession-skills") {
      setPipSub("succession");
    } else if (rawTab === "pip") {
      setPipSub("pip");
    }
  }, [rawTab]);

  const cyclesSubMap: Record<string, PerformanceCyclesSubTab> = {
    appraisals: "appraisals",
    indicators: "indicators",
    "indicator-categories": "indicator-categories",
    "goal-types": "goal-types",
  };
  const cyclesSub: PerformanceCyclesSubTab = cyclesSubMap[rawTab] || "okr-cycles";

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Performance Management"
        description="Unified workspace for OKR review cycles, 9-Box appraisals, goals, reviews, continuous feedback, PIP plans, and succession."
      />
      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "cycles" && <UnifiedCyclesTab initialSub={cyclesSub} />}
        {activeTab === "goals" && <GoalsTab />}
        {activeTab === "reviews" && (
          <div className="space-y-4">
            <HrSubTabBar
              items={REVIEWS_SUB_TABS}
              active={reviewsSub}
              onChange={setReviewsSub}
            />
            {reviewsSub === "employee-reviews" && <EmployeeReviewsTab />}
            {reviewsSub === "schedule-reviews" && <ScheduleReviewsTab />}
          </div>
        )}
        {activeTab === "one-on-ones" && <OneOnOnesTab />}
        {activeTab === "merit-sync" && <MeritSyncTab />}
        {activeTab === "feedback" && <FeedbackTab />}
        {activeTab === "pip-succession" && (
          <div className="space-y-4">
            <HrSubTabBar items={PIP_SUB_TABS} active={pipSub} onChange={setPipSub} />
            {pipSub === "pip" && <PipPlansTab />}
            {pipSub === "succession" && <SuccessionSkillsTab />}
          </div>
        )}
      </div>
    </div>
  );
}

export default function HrPerformanceHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Performance Hub..." />}>
      <HrPerformanceHubContent />
    </Suspense>
  );
}
