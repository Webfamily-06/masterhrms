"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { PageHeader } from "@/components/ui/page-header";
import { BrainCircuit, Bot } from "lucide-react";
import {
  HrHubTabBar,
  HrHubTabLoader,
  useHrHubTab,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const ANALYTICS_TABS = ["people-ai", "ai-agents"] as const;

type AnalyticsTab = (typeof ANALYTICS_TABS)[number];

const TAB_ALIASES: Record<string, AnalyticsTab> = {
  overview: "people-ai",
  ai: "people-ai",
  agents: "ai-agents",
};

const PeopleAiTab = dynamic(() => import("./people-ai/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading People Analytics AI..." />,
});
const AiAgentsTab = dynamic(() => import("../ai-agents/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading AI Agents Governance..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<AnalyticsTab>> = [
  { id: "people-ai", label: "People Analytics AI", icon: BrainCircuit },
  { id: "ai-agents", label: "AI Agents", icon: Bot },
];

function HrAnalyticsHubContent() {
  const [activeTab, setActiveTab] = useHrHubTab(ANALYTICS_TABS, "people-ai", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="People Analytics & AI Governance"
        description="Predictive workforce insights, attrition modeling, executive people analytics, and autonomous HR AI agent governance."
      />
      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "people-ai" && <PeopleAiTab />}
        {activeTab === "ai-agents" && <AiAgentsTab />}
      </div>
    </div>
  );
}

export default function HrAnalyticsHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Analytics Hub..." />}>
      <HrAnalyticsHubContent />
    </Suspense>
  );
}
