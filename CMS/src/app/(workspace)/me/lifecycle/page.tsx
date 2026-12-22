"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { LogOut, ArrowLeftRight, AlertTriangle, Plane } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeSubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const LIFECYCLE_TABS = [
  "resignation-exit",
  "transfers",
  "warnings-complaints",
  "trips",
] as const;

type LifecycleTab = (typeof LIFECYCLE_TABS)[number];

const TAB_ALIASES: Record<string, LifecycleTab> = {
  resignation: "resignation-exit",
  resignations: "resignation-exit",
  exit: "resignation-exit",
  terminations: "resignation-exit",
  promotions: "transfers",
  warnings: "warnings-complaints",
  complaints: "warnings-complaints",
};

const ResignationTab = dynamic(() => import("./resignation/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Resignation Portal..." />,
});
const ExitClearanceTab = dynamic(() => import("./exit/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Exit Clearance Tracker..." />,
});
const TransfersTab = dynamic(() => import("./transfers/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Transfers..." />,
});
const PromotionsTab = dynamic(() => import("./promotions/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Promotion History..." />,
});
const WarningsTab = dynamic(() => import("./warnings/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Warnings & Notices..." />,
});
const ComplaintsTab = dynamic(() => import("./complaints/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Grievances & Complaints..." />,
});
const TripsTab = dynamic(() => import("./trips/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Business Trips..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<LifecycleTab>> = [
  { id: "resignation-exit", label: "Resignation & Exit", icon: LogOut },
  { id: "transfers", label: "Transfers & Promotions", icon: ArrowLeftRight },
  { id: "warnings-complaints", label: "Warnings & Grievances", icon: AlertTriangle },
  { id: "trips", label: "Business Trips", icon: Plane },
];

function MeLifecycleHubContent() {
  const [activeTab, setActiveTab, subParam] = useMeHubTab(LIFECYCLE_TABS, "resignation-exit", TAB_ALIASES);
  const [exitSub, setExitSub] = useState<"resignation" | "exit">(
    subParam === "exit" ? "exit" : "resignation"
  );
  const [transferSub, setTransferSub] = useState<"transfers" | "promotions">(
    subParam === "promotions" ? "promotions" : "transfers"
  );
  const [relationsSub, setRelationsSub] = useState<"warnings" | "complaints">(
    subParam === "complaints" ? "complaints" : "warnings"
  );

  useEffect(() => {
    if (subParam === "exit") setExitSub("exit");
    else if (subParam === "resignation") setExitSub("resignation");
    if (subParam === "promotions") setTransferSub("promotions");
    else if (subParam === "transfers") setTransferSub("transfers");
    if (subParam === "complaints") setRelationsSub("complaints");
    else if (subParam === "warnings") setRelationsSub("warnings");
  }, [subParam]);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "resignation-exit" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "resignation", label: "Resignation Notice" },
              { id: "exit", label: "Exit Clearance & F&F" },
            ]}
            activeTab={exitSub}
            onSelect={(sub) => {
              setExitSub(sub);
              setActiveTab("resignation-exit", { sub: sub === "exit" ? "exit" : null });
            }}
          />
          {exitSub === "exit" ? <ExitClearanceTab /> : <ResignationTab />}
        </div>
      )}

      {activeTab === "transfers" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "transfers", label: "Transfers & Relocations" },
              { id: "promotions", label: "Promotion History" },
            ]}
            activeTab={transferSub}
            onSelect={(sub) => {
              setTransferSub(sub);
              setActiveTab("transfers", { sub: sub === "promotions" ? "promotions" : null });
            }}
          />
          {transferSub === "promotions" ? <PromotionsTab /> : <TransfersTab />}
        </div>
      )}

      {activeTab === "warnings-complaints" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "warnings", label: "Warnings & Notices" },
              { id: "complaints", label: "Grievances & Complaints" },
            ]}
            activeTab={relationsSub}
            onSelect={(sub) => {
              setRelationsSub(sub);
              setActiveTab("warnings-complaints", { sub: sub === "complaints" ? "complaints" : null });
            }}
          />
          {relationsSub === "complaints" ? <ComplaintsTab /> : <WarningsTab />}
        </div>
      )}

      {activeTab === "trips" && <TripsTab />}
    </div>
  );
}

export default function MeLifecycleHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading My Career Lifecycle Hub..." />}>
      <MeLifecycleHubContent />
    </Suspense>
  );
}
