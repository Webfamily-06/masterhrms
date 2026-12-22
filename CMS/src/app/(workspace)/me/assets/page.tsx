"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { Laptop, Package } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const ASSETS_TABS = ["my-assets", "requests"] as const;
type AssetsTab = (typeof ASSETS_TABS)[number];

const TAB_ALIASES: Record<string, AssetsTab> = {
  assigned: "my-assets",
  dashboard: "my-assets",
  depreciations: "my-assets",
  types: "requests",
};

const MyAssetsTab = dynamic(() => import("./_tabs/my-assets-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Assigned Assets..." />,
});
const AssetRequestsTab = dynamic(() => import("./requests/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Asset Requests..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<AssetsTab>> = [
  { id: "my-assets", label: "My Assigned Assets", icon: Laptop },
  { id: "requests", label: "Asset Requests", icon: Package },
];

function MeAssetsHubContent() {
  const [activeTab, setActiveTab] = useMeHubTab(ASSETS_TABS, "my-assets", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "my-assets" && <MyAssetsTab />}
      {activeTab === "requests" && <AssetRequestsTab />}
    </div>
  );
}

export default function MeAssetsHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading My Assets Hub..." />}>
      <MeAssetsHubContent />
    </Suspense>
  );
}
