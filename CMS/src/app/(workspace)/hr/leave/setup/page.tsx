"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Layers, ShieldCheck, CalendarDays, ArrowLeft } from "lucide-react";
import {
  useHrHubTab,
  HrHubTabBar,
  HrHubTabLoader,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const LEAVE_SETUP_TABS = ["types", "policies", "holidays"] as const;
type LeaveSetupTab = (typeof LEAVE_SETUP_TABS)[number];

const LeaveTypesPage = dynamic(() => import("../types/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Leave Types..." />,
});
const LeavePoliciesPage = dynamic(() => import("../policies/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Leave Policies..." />,
});
const HolidaysPage = dynamic(() => import("../../organization/holidays/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Holiday Calendar..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<LeaveSetupTab>> = [
  { id: "types", label: "Leave Types", icon: Layers },
  { id: "policies", label: "Leave Policies", icon: ShieldCheck },
  { id: "holidays", label: "Holiday Calendar", icon: CalendarDays },
];

function HrLeaveSetupContent() {
  const [activeTab, setActiveTab] = useHrHubTab(LEAVE_SETUP_TABS, "types");

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Leave Setup & Holiday Calendar"
        description="Define leave categories, accrual and carry-forward policies, and regional public holidays."
      >
        <Button asChild variant="outline" size="sm" className="text-xs">
          <Link href="/hr/leave">
            <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
            Leave Hub
          </Link>
        </Button>
      </PageHeader>

      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "types" && <LeaveTypesPage />}
        {activeTab === "policies" && <LeavePoliciesPage />}
        {activeTab === "holidays" && <HolidaysPage />}
      </div>
    </div>
  );
}

export default function HrLeaveSetupHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Leave Setup..." />}>
      <HrLeaveSetupContent />
    </Suspense>
  );
}
