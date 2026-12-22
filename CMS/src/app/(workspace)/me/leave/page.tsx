"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { PieChart, CalendarCheck, ShieldCheck, Users, Coins } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const LEAVE_TABS = [
  "overview",
  "applications",
  "policies",
  "calendar",
  "encashment-compoff",
] as const;

type LeaveTab = (typeof LEAVE_TABS)[number];

const TAB_ALIASES: Record<string, LeaveTab> = {
  balance: "overview",
  balances: "overview",
  requests: "applications",
  "team-calendar": "calendar",
  "comp-off": "encashment-compoff",
  compoff: "encashment-compoff",
};

const OverviewTab = dynamic(() => import("./_tabs/overview-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Leave Balances & Overview..." />,
});
const ApplicationsTab = dynamic(() => import("./applications/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Leave Applications..." />,
});
const PoliciesTab = dynamic(() => import("./policies/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Leave Policies..." />,
});
const TeamCalendarTab = dynamic(() => import("./team-calendar/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Team Leave Calendar..." />,
});
const EncashmentCompOffTab = dynamic(() => import("./encashment-compoff/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Comp-Off & Encashment..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<LeaveTab>> = [
  { id: "overview", label: "Balances & Quick Apply", icon: PieChart },
  { id: "applications", label: "Applications", icon: CalendarCheck },
  { id: "policies", label: "Policies", icon: ShieldCheck },
  { id: "calendar", label: "Team Calendar", icon: Users },
  { id: "encashment-compoff", label: "Comp-Off & Encashment", icon: Coins },
];

function MeLeaveHubContent() {
  const [activeTab, setActiveTab] = useMeHubTab(LEAVE_TABS, "overview", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "overview" && <OverviewTab />}
      {activeTab === "applications" && <ApplicationsTab />}
      {activeTab === "policies" && <PoliciesTab />}
      {activeTab === "calendar" && <TeamCalendarTab />}
      {activeTab === "encashment-compoff" && <EncashmentCompOffTab />}
    </div>
  );
}

export default function MeLeaveHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading My Leave Hub..." />}>
      <MeLeaveHubContent />
    </Suspense>
  );
}
