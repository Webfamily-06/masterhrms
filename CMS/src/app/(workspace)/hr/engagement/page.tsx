"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { HeartHandshake, ClipboardList, MessageSquareHeart, Award } from "lucide-react";
import {
  HrHubTabBar,
  HrHubTabLoader,
  HrSubTabBar,
  useHrHubTab,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";
import type { EngagementSectionId } from "./_tabs/engagement-suite-tab";

const ENGAGEMENT_TABS = ["overview", "surveys", "social-wall", "awards"] as const;

type EngagementTab = (typeof ENGAGEMENT_TABS)[number];

const TAB_ALIASES: Record<string, EngagementTab> = {
  enps: "overview",
  kudos: "overview",
  rewards: "overview",
  polls: "surveys",
  social: "social-wall",
  "award-types": "awards",
};

const EngagementSuiteTab = dynamic(() => import("./_tabs/engagement-suite-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Engagement Suite..." />,
});
const AwardsDirectoryTab = dynamic(() => import("../awards/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Awards Directory..." />,
});
const AwardTypesTab = dynamic(() => import("../organization/award-types/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Award Types..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<EngagementTab>> = [
  { id: "overview", label: "Overview & eNPS", icon: HeartHandshake },
  { id: "surveys", label: "Surveys & Polls", icon: ClipboardList },
  { id: "social-wall", label: "Social Wall", icon: MessageSquareHeart },
  { id: "awards", label: "Awards", icon: Award },
];

const AWARDS_SUB_TABS = [
  { id: "directory", label: "Awards Directory" },
  { id: "types", label: "Award Types" },
] as const;

function HrEngagementHubContent() {
  const searchParams = useSearchParams();
  const rawTab = (searchParams?.get("tab") || "").toLowerCase().trim();
  const [activeTab, setActiveTab] = useHrHubTab(ENGAGEMENT_TABS, "overview", TAB_ALIASES);
  const [awardsSub, setAwardsSub] = useState<"directory" | "types">(() =>
    rawTab === "award-types" ? "types" : "directory"
  );

  useEffect(() => {
    if (rawTab === "award-types") {
      setAwardsSub("types");
    } else if (rawTab === "awards") {
      setAwardsSub("directory");
    }
  }, [rawTab]);

  const overviewSection: EngagementSectionId =
    rawTab === "kudos" ? "kudos" : rawTab === "rewards" ? "rewards" : "enps";

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Engagement & Recognition"
        description="Unified employee engagement hub for anonymous eNPS, live polls, peer kudos, social wall moderation, rewards, and awards."
      />
      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "overview" && (
          <EngagementSuiteTab initialSection={overviewSection} />
        )}
        {activeTab === "surveys" && <EngagementSuiteTab initialSection="polls" />}
        {activeTab === "social-wall" && <EngagementSuiteTab initialSection="social" />}
        {activeTab === "awards" && (
          <div className="space-y-4">
            <HrSubTabBar
              items={AWARDS_SUB_TABS}
              active={awardsSub}
              onChange={setAwardsSub}
            />
            {awardsSub === "directory" && <AwardsDirectoryTab />}
            {awardsSub === "types" && <AwardTypesTab />}
          </div>
        )}
      </div>
    </div>
  );
}

export default function HrEngagementHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Engagement Hub..." />}>
      <HrEngagementHubContent />
    </Suspense>
  );
}
