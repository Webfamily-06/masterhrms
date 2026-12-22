"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { PageHeader } from "@/components/ui/page-header";
import { ShieldCheck, FileText } from "lucide-react";
import {
  useHrHubTab,
  HrHubTabBar,
  HrHubTabLoader,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const COMPLIANCE_TABS = ["posh-calendar", "clra"] as const;
type ComplianceTab = (typeof COMPLIANCE_TABS)[number];

const COMPLIANCE_ALIASES: Record<string, ComplianceTab> = {
  posh: "posh-calendar",
  calendar: "posh-calendar",
  labour: "clra",
};

const PoshCalendarPage = dynamic(() => import("./posh-calendar/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading POSH & Statutory Calendar..." />,
});
const ClraPage = dynamic(() => import("./clra/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading CLRA & Contract Labour Compliance..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<ComplianceTab>> = [
  { id: "posh-calendar", label: "POSH & Compliance Calendar", icon: ShieldCheck },
  { id: "clra", label: "CLRA & Contract Labour", icon: FileText },
];

function HrComplianceHubContent() {
  const [activeTab, setActiveTab] = useHrHubTab(COMPLIANCE_TABS, "posh-calendar", COMPLIANCE_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="HR Compliance Hub"
        description="Track POSH committee governance, statutory compliance deadlines, and CLRA contract labour registers."
      />

      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "posh-calendar" && <PoshCalendarPage />}
        {activeTab === "clra" && <ClraPage />}
      </div>
    </div>
  );
}

export default function HrComplianceHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Compliance Hub..." />}>
      <HrComplianceHubContent />
    </Suspense>
  );
}
