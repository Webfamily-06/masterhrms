"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { PageHeader } from "@/components/ui/page-header";
import { MapPin, Briefcase } from "lucide-react";
import {
  useHrHubTab,
  HrHubTabBar,
  HrHubTabLoader,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const FIELD_TABS = ["monitoring", "sales-ops"] as const;
type FieldTab = (typeof FIELD_TABS)[number];

const FIELD_ALIASES: Record<string, FieldTab> = {
  tracking: "monitoring",
  "field-ops": "monitoring",
  sales: "sales-ops",
};

const MonitoringPage = dynamic(() => import("./monitoring/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Field Monitoring..." />,
});
const SalesOpsPage = dynamic(() => import("./sales-ops/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Field Sales Operations..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<FieldTab>> = [
  { id: "monitoring", label: "Field Monitoring", icon: MapPin },
  { id: "sales-ops", label: "Sales Ops & Visits", icon: Briefcase },
];

function HrFieldHubContent() {
  const [activeTab, setActiveTab] = useHrHubTab(FIELD_TABS, "monitoring", FIELD_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Field Workforce Hub"
        description="Monitor live GPS check-ins, route compliance, beat coverage, and field sales visit operations."
      />

      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "monitoring" && <MonitoringPage />}
        {activeTab === "sales-ops" && <SalesOpsPage />}
      </div>
    </div>
  );
}

export default function HrFieldHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Field Workforce Hub..." />}>
      <HrFieldHubContent />
    </Suspense>
  );
}
