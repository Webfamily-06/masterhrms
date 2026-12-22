"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import {
  UserX,
  LogOut,
  ArrowRightLeft,
  ShieldAlert,
  Plane,
} from "lucide-react";
import {
  HrHubTabBar,
  HrHubTabLoader,
  useHrHubTab,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";
import type { ExitsSubTab } from "./_tabs/exits-tab";
import type { ResignationsSubTab } from "./_tabs/resignations-terminations-tab";
import type { TransfersPromotionsSubTab } from "./_tabs/transfers-promotions-tab";
import type { WarningsComplaintsSubTab } from "./_tabs/warnings-complaints-tab";

const LIFECYCLE_TABS = [
  "exits",
  "resignations-terminations",
  "transfers-promotions",
  "warnings-complaints",
  "trips",
] as const;

type LifecycleTab = (typeof LIFECYCLE_TABS)[number];

const TAB_ALIASES: Record<string, LifecycleTab> = {
  "notice-period": "exits",
  "exit-intelligence": "exits",
  "post-fnf": "exits",
  "post-fnf-adjustments": "exits",
  resignations: "resignations-terminations",
  terminations: "resignations-terminations",
  probation: "resignations-terminations",
  transfers: "transfers-promotions",
  promotions: "transfers-promotions",
  warnings: "warnings-complaints",
  appeals: "warnings-complaints",
  complaints: "warnings-complaints",
};

const ExitsTab = dynamic(() => import("./_tabs/exits-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Exits & Clearance..." />,
});
const ResignationsTerminationsTab = dynamic(
  () => import("./_tabs/resignations-terminations-tab"),
  {
    ssr: false,
    loading: () => <HrHubTabLoader label="Loading Resignations & Probation..." />,
  }
);
const TransfersPromotionsTab = dynamic(
  () => import("./_tabs/transfers-promotions-tab"),
  {
    ssr: false,
    loading: () => <HrHubTabLoader label="Loading Transfers & Promotions..." />,
  }
);
const WarningsComplaintsTab = dynamic(
  () => import("./_tabs/warnings-complaints-tab"),
  {
    ssr: false,
    loading: () => <HrHubTabLoader label="Loading Warnings & Complaints..." />,
  }
);
const TripsTab = dynamic(() => import("./trips/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Business Trips..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<LifecycleTab>> = [
  { id: "exits", label: "Exits & Clearance", icon: UserX },
  { id: "resignations-terminations", label: "Resignations & Probation", icon: LogOut },
  { id: "transfers-promotions", label: "Transfers & Promotions", icon: ArrowRightLeft },
  { id: "warnings-complaints", label: "Warnings & Complaints", icon: ShieldAlert },
  { id: "trips", label: "Business Trips", icon: Plane },
];

function HrLifecycleHubContent() {
  const searchParams = useSearchParams();
  const rawTab = (searchParams?.get("tab") || "").toLowerCase().trim();
  const [activeTab, setActiveTab] = useHrHubTab(LIFECYCLE_TABS, "exits", TAB_ALIASES);

  const exitsSub: ExitsSubTab =
    rawTab === "notice-period"
      ? "notice-period"
      : rawTab === "exit-intelligence"
        ? "exit-intelligence"
        : rawTab === "post-fnf" || rawTab === "post-fnf-adjustments"
          ? "post-fnf"
          : "exits";

  const resignSub: ResignationsSubTab =
    rawTab === "terminations"
      ? "terminations"
      : rawTab === "probation"
        ? "probation"
        : "resignations";

  const mobilitySub: TransfersPromotionsSubTab =
    rawTab === "promotions" ? "promotions" : "transfers";

  const disciplineSub: WarningsComplaintsSubTab =
    rawTab === "appeals"
      ? "appeals"
      : rawTab === "complaints"
        ? "complaints"
        : "warnings";

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Employee Lifecycle Management"
        description="Unified workspace for exits, notice periods, resignations, probation, transfers, promotions, disciplinary cases, and business travel."
      />
      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "exits" && <ExitsTab initialSub={exitsSub} />}
        {activeTab === "resignations-terminations" && (
          <ResignationsTerminationsTab initialSub={resignSub} />
        )}
        {activeTab === "transfers-promotions" && (
          <TransfersPromotionsTab initialSub={mobilitySub} />
        )}
        {activeTab === "warnings-complaints" && (
          <WarningsComplaintsTab initialSub={disciplineSub} />
        )}
        {activeTab === "trips" && <TripsTab />}
      </div>
    </div>
  );
}

export default function HrLifecycleHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Lifecycle Hub..." />}>
      <HrLifecycleHubContent />
    </Suspense>
  );
}
