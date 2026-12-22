"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Laptop, UserCheck, Inbox, Wrench, Tags } from "lucide-react";
import {
  HrHubTabBar,
  HrHubTabLoader,
  HrSubTabBar,
  useHrHubTab,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const ASSET_TABS = [
  "inventory",
  "assignments",
  "requests",
  "maintenance-disposal",
  "types",
] as const;

type AssetTab = (typeof ASSET_TABS)[number];

const TAB_ALIASES: Record<string, AssetTab> = {
  depreciation: "maintenance-disposal",
  "requests-maintenance": "requests",
  maintenance: "maintenance-disposal",
};

const InventoryTab = dynamic(() => import("./_tabs/inventory-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Asset Register..." />,
});
const RequestsMaintenanceTab = dynamic(() => import("./requests-maintenance/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Asset Requests & Maintenance..." />,
});
const DepreciationTab = dynamic(() => import("./depreciation/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Asset Depreciation..." />,
});
const AssetTypesTab = dynamic(() => import("./types/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Asset Types..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<AssetTab>> = [
  { id: "inventory", label: "Inventory", icon: Laptop },
  { id: "assignments", label: "Assignments", icon: UserCheck },
  { id: "requests", label: "Requests", icon: Inbox },
  { id: "maintenance-disposal", label: "Maintenance & Disposal", icon: Wrench },
  { id: "types", label: "Types", icon: Tags },
];

const MAINTENANCE_SUB_TABS = [
  { id: "depreciation", label: "Asset Depreciation" },
  { id: "maintenance", label: "Maintenance & Disposal" },
] as const;

function HrAssetsHubContent() {
  const searchParams = useSearchParams();
  const rawTab = (searchParams?.get("tab") || "").toLowerCase().trim();
  const [activeTab, setActiveTab] = useHrHubTab(ASSET_TABS, "inventory", TAB_ALIASES);
  const [maintSub, setMaintSub] = useState<"depreciation" | "maintenance">(() =>
    rawTab === "maintenance" ? "maintenance" : "depreciation"
  );

  useEffect(() => {
    if (rawTab === "depreciation") {
      setMaintSub("depreciation");
    } else if (rawTab === "maintenance") {
      setMaintSub("maintenance");
    }
  }, [rawTab]);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Assets & Equipment"
        description="Track company hardware inventory, employee allocations, equipment requests, depreciation schedules, maintenance, and asset types."
      />
      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "inventory" && <InventoryTab initialView="inventory" />}
        {activeTab === "assignments" && <InventoryTab initialView="assignments" />}
        {activeTab === "requests" && <RequestsMaintenanceTab />}
        {activeTab === "maintenance-disposal" && (
          <div className="space-y-4">
            <HrSubTabBar
              items={MAINTENANCE_SUB_TABS}
              active={maintSub}
              onChange={setMaintSub}
            />
            {maintSub === "depreciation" && <DepreciationTab />}
            {maintSub === "maintenance" && <RequestsMaintenanceTab />}
          </div>
        )}
        {activeTab === "types" && <AssetTypesTab />}
      </div>
    </div>
  );
}

export default function HrAssetsHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Assets Hub..." />}>
      <HrAssetsHubContent />
    </Suspense>
  );
}
