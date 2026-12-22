"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Target, ClipboardCheck, Award, MessageSquareHeart, Users } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeSubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const PERFORMANCE_TABS = ["goals", "reviews", "appraisals", "one-on-ones", "feedback"] as const;
type PerformanceTab = (typeof PERFORMANCE_TABS)[number];

const TAB_ALIASES: Record<string, PerformanceTab> = {
  okrs: "goals",
  cycles: "reviews",
  indicators: "reviews",
  "360": "appraisals",
  "1on1": "one-on-ones",
  coaching: "one-on-ones",
};

const GoalsTab = dynamic(() => import("./goals/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading My Goals & OKRs..." />,
});
const ReviewsTab = dynamic(() => import("./reviews/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Performance Reviews..." />,
});
const CyclesTab = dynamic(() => import("./cycles/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Appraisal Cycles..." />,
});
const AppraisalsTab = dynamic(() => import("./appraisals/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Appraisals & 360°..." />,
});
const OneOnOnesTab = dynamic(() => import("./_tabs/one-on-ones-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading 1:1 Coaching Notes..." />,
});
const FeedbackTab = dynamic(() => import("../feedback/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Feedback & Recognition..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<PerformanceTab>> = [
  { id: "goals", label: "Goals & OKRs", icon: Target },
  { id: "reviews", label: "Reviews & Cycles", icon: ClipboardCheck },
  { id: "appraisals", label: "Appraisals & 360°", icon: Award },
  { id: "one-on-ones", label: "1:1 Coaching", icon: Users },
  { id: "feedback", label: "Feedback", icon: MessageSquareHeart },
];

function MePerformanceHubContent() {
  const [activeTab, setActiveTab, subParam] = useMeHubTab(PERFORMANCE_TABS, "goals", TAB_ALIASES);
  const [reviewSub, setReviewSub] = useState<"reviews" | "cycles">(
    subParam === "cycles" ? "cycles" : "reviews"
  );

  useEffect(() => {
    if (subParam === "cycles") setReviewSub("cycles");
    else if (subParam === "reviews") setReviewSub("reviews");
  }, [subParam]);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "goals" && <GoalsTab />}

      {activeTab === "reviews" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "reviews", label: "My Reviews" },
              { id: "cycles", label: "Appraisal Cycles" },
            ]}
            activeTab={reviewSub}
            onSelect={(sub) => {
              setReviewSub(sub);
              setActiveTab("reviews", { sub: sub === "cycles" ? "cycles" : null });
            }}
          />
          {reviewSub === "cycles" ? <CyclesTab /> : <ReviewsTab />}
        </div>
      )}

      {activeTab === "appraisals" && <AppraisalsTab />}
      {activeTab === "one-on-ones" && <OneOnOnesTab />}
      {activeTab === "feedback" && <FeedbackTab />}
    </div>
  );
}

export default function MePerformanceHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading My Performance Hub..." />}>
      <MePerformanceHubContent />
    </Suspense>
  );
}
