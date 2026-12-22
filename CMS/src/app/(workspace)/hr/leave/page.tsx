"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import {
  CalendarCheck,
  PieChart,
  CalendarDays,
  Coins,
  Settings2,
} from "lucide-react";
import {
  useHrHubTab,
  HrHubTabBar,
  HrHubTabLoader,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const LEAVE_TABS = ["applications", "balances", "calendar", "encashment-compoff"] as const;
type LeaveTab = (typeof LEAVE_TABS)[number];

const LEAVE_ALIASES: Record<string, LeaveTab> = {
  requests: "applications",
  encashment: "encashment-compoff",
  "comp-off": "encashment-compoff",
  compoff: "encashment-compoff",
};

const ApplicationsPage = dynamic(() => import("./applications/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Leave Applications..." />,
});
const BalancesPage = dynamic(() => import("./balances/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Leave Balances..." />,
});
const LeaveCalendarTab = dynamic(() => import("./_tabs/leave-calendar-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Company Leave Calendar..." />,
});
const EncashmentCompOffPage = dynamic(() => import("./encashment-compoff/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Encashment & Comp-Off..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<LeaveTab>> = [
  { id: "applications", label: "Applications", icon: CalendarCheck },
  { id: "balances", label: "Balances", icon: PieChart },
  { id: "calendar", label: "Leave Calendar", icon: CalendarDays },
  { id: "encashment-compoff", label: "Encashment & Comp-Off", icon: Coins },
];

function HrLeaveHubContent() {
  const [activeTab, setActiveTab] = useHrHubTab(LEAVE_TABS, "applications", LEAVE_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Time Off & Leave Hub"
        description="Review leave applications, inspect payroll LOP impact, audit balances, view team absence calendars, and settle encashments."
      >
        <Button asChild variant="outline" size="sm" className="text-xs">
          <Link href="/hr/leave/setup">
            <Settings2 className="h-3.5 w-3.5 mr-1.5" />
            Types, Policies &amp; Holidays
          </Link>
        </Button>
      </PageHeader>

      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "applications" && <ApplicationsPage />}
        {activeTab === "balances" && <BalancesPage />}
        {activeTab === "calendar" && <LeaveCalendarTab />}
        {activeTab === "encashment-compoff" && <EncashmentCompOffPage />}
      </div>
    </div>
  );
}

export default function HrLeaveHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Leave Hub..." />}>
      <HrLeaveHubContent />
    </Suspense>
  );
}
