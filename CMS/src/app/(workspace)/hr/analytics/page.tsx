"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { PageHeader } from "@/components/ui/page-header";
import { BrainCircuit, Bot, Sparkles } from "lucide-react";
import {
  HrHubTabBar,
  HrHubTabLoader,
  useHrHubTab,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const ANALYTICS_TABS = ["people-ai", "ai-agents", "copilot"] as const;

type AnalyticsTab = (typeof ANALYTICS_TABS)[number];

const TAB_ALIASES: Record<string, AnalyticsTab> = {
  overview: "people-ai",
  ai: "people-ai",
  agents: "ai-agents",
  "super-agent": "copilot",
  assistant: "copilot",
};

const PeopleAiTab = dynamic(() => import("./people-ai/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading People Analytics AI..." />,
});
const AiAgentsTab = dynamic(() => import("../ai-agents/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading AI Agents Governance..." />,
});
const CopilotTab = dynamic(() => import("./_tabs/copilot-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Natural-Language HR Super Agent..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<AnalyticsTab>> = [
  { id: "people-ai", label: "People Analytics AI", icon: BrainCircuit },
  { id: "ai-agents", label: "AI Agents", icon: Bot },
  { id: "copilot", label: "HR Super Agent", icon: Sparkles },
];

function HrAnalyticsHubContent() {
  const [activeTab, setActiveTab] = useHrHubTab(ANALYTICS_TABS, "people-ai", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="People Analytics & AI Governance"
        description="Predictive workforce insights, attrition modeling, autonomous HR agents, and Omnichannel Natural-Language HR Super Agent."
      />
      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "people-ai" && <PeopleAiTab />}
        {activeTab === "ai-agents" && <AiAgentsTab />}
        {activeTab === "copilot" && <CopilotTab />}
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
