"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import {
  Clock,
  CalendarRange,
  ShieldCheck,
  Fingerprint,
  ScanFace,
  ArrowLeft,
} from "lucide-react";
import {
  useHrHubTab,
  HrHubTabBar,
  HrHubTabLoader,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const SETUP_TABS = ["shifts", "rosters", "policies", "devices", "verification"] as const;
type SetupTab = (typeof SETUP_TABS)[number];

const ShiftsPage = dynamic(() => import("../shifts/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Shift Definitions..." />,
});
const RostersTab = dynamic(() => import("./_tabs/rosters-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Shift Rosters & Assignments..." />,
});
const PoliciesPage = dynamic(() => import("../policies/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Attendance Policies..." />,
});
const DevicesPage = dynamic(() => import("../devices/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Biometric Terminals..." />,
});
const VerificationPage = dynamic(() => import("../verification/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Verification & Geo-Fence Rules..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<SetupTab>> = [
  { id: "shifts", label: "Shifts", icon: Clock },
  { id: "rosters", label: "Rosters", icon: CalendarRange },
  { id: "policies", label: "Policies", icon: ShieldCheck },
  { id: "devices", label: "Biometric Devices", icon: Fingerprint },
  { id: "verification", label: "Verification", icon: ScanFace },
];

function HrAttendanceSetupContent() {
  const [activeTab, setActiveTab] = useHrHubTab(SETUP_TABS, "shifts");

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Attendance Setup & Hardware"
        description="Configure shift schedules, weekly staff rosters, attendance policies, physical biometric terminals, and punch verification rules."
      >
        <Button asChild variant="outline" size="sm" className="text-xs">
          <Link href="/hr/attendance">
            <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
            Attendance Hub
          </Link>
        </Button>
      </PageHeader>

      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "shifts" && <ShiftsPage />}
        {activeTab === "rosters" && <RostersTab />}
        {activeTab === "policies" && <PoliciesPage />}
        {activeTab === "devices" && <DevicesPage />}
        {activeTab === "verification" && <VerificationPage />}
      </div>
    </div>
  );
}

export default function HrAttendanceSetupHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Attendance Setup..." />}>
      <HrAttendanceSetupContent />
    </Suspense>
  );
}
