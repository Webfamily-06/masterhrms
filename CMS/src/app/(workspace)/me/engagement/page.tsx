"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { Sparkles, ClipboardList, MessageSquare, Trophy } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const ENGAGEMENT_TABS = ["wall", "surveys", "feedback", "awards"] as const;
type EngagementTab = (typeof ENGAGEMENT_TABS)[number];

const TAB_ALIASES: Record<string, EngagementTab> = {
  "social-kudos": "wall",
  kudos: "wall",
  rewards: "wall",
  polls: "surveys",
  suggestions: "feedback",
};

const EngagementCoreTab = dynamic(() => import("./_tabs/engagement-core-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Social Wall & Surveys..." />,
});
const FeedbackTab = dynamic(() => import("../feedback/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Feedback & Suggestions..." />,
});
const AwardsTab = dynamic(() => import("../awards/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Awards & Nominations..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<EngagementTab>> = [
  { id: "wall", label: "Social Wall & Kudos", icon: Sparkles },
  { id: "surveys", label: "Pulse Surveys & Polls", icon: ClipboardList },
  { id: "feedback", label: "Feedback & Ideas", icon: MessageSquare },
  { id: "awards", label: "Awards & Nominations", icon: Trophy },
];

function MeEngagementHubContent() {
  const [activeTab, setActiveTab] = useMeHubTab(ENGAGEMENT_TABS, "wall", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "wall" && <EngagementCoreTab initialSection="wall" />}
      {activeTab === "surveys" && <EngagementCoreTab initialSection="surveys" />}
      {activeTab === "feedback" && <FeedbackTab />}
      {activeTab === "awards" && <AwardsTab />}
    </div>
  );
}

export default function MeEngagementHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading Engagement & Recognition Hub..." />}>
      <MeEngagementHubContent />
    </Suspense>
  );
}
