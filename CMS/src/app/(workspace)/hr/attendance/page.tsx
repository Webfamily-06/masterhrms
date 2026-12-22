"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import {
  ClipboardList,
  Radio,
  Grid3X3,
  FileCheck2,
  Clock,
  FileBarChart,
  CalendarClock,
  Settings2,
  MonitorSmartphone,
} from "lucide-react";
import {
  useHrHubTab,
  HrHubTabBar,
  HrSubTabBar,
  HrHubTabLoader,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const ATTENDANCE_TABS = [
  "records",
  "live",
  "matrix",
  "regularizations",
  "wfh-overtime",
  "daily-reports",
  "timesheets",
] as const;

type AttendanceTab = (typeof ATTENDANCE_TABS)[number];

const ATTENDANCE_ALIASES: Record<string, AttendanceTab> = {
  wfh: "wfh-overtime",
  overtime: "wfh-overtime",
  "shift-swaps": "wfh-overtime",
  smart: "live",
  timesheet: "timesheets",
};

const RecordsPage = dynamic(() => import("./records/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Attendance Records..." />,
});
const LivePage = dynamic(() => import("./live/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Live Attendance..." />,
});
const SmartPage = dynamic(() => import("./smart/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Smart Attendance..." />,
});
const MatrixPage = dynamic(() => import("./matrix/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Attendance Matrix..." />,
});
const RegularizationsPage = dynamic(() => import("./regularizations/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Regularization Requests..." />,
});
const WfhPage = dynamic(() => import("./wfh/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading WFH Requests..." />,
});
const OvertimePage = dynamic(() => import("./overtime/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Overtime Requests..." />,
});
const ShiftSwapsPage = dynamic(() => import("./shift-swaps/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Shift Swaps..." />,
});
const DailyReportsPage = dynamic(() => import("./daily-reports/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Daily Reports..." />,
});
const TimesheetsPage = dynamic(() => import("./timesheets/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Timesheets..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<AttendanceTab>> = [
  { id: "records", label: "Records", icon: ClipboardList },
  { id: "live", label: "Live & Smart", icon: Radio },
  { id: "matrix", label: "Matrix", icon: Grid3X3 },
  { id: "regularizations", label: "Regularizations", icon: FileCheck2 },
  { id: "wfh-overtime", label: "WFH / OT / Swaps", icon: Clock },
  { id: "daily-reports", label: "Daily Reports", icon: FileBarChart },
  { id: "timesheets", label: "Timesheets", icon: CalendarClock },
];

function HrAttendanceHubContent() {
  const searchParams = useSearchParams();
  const rawTab = (searchParams?.get("tab") || "").toLowerCase().trim();
  const [activeTab, setActiveTab] = useHrHubTab(ATTENDANCE_TABS, "records", ATTENDANCE_ALIASES);

  const [liveSub, setLiveSub] = useState<"live" | "smart">(() =>
    rawTab === "smart" ? "smart" : "live"
  );
  const [requestsSub, setRequestsSub] = useState<"wfh" | "overtime" | "shift-swaps">(() =>
    rawTab === "overtime" ? "overtime" : rawTab === "shift-swaps" ? "shift-swaps" : "wfh"
  );

  useEffect(() => {
    if (rawTab === "smart") setLiveSub("smart");
    if (rawTab === "wfh") setRequestsSub("wfh");
    if (rawTab === "overtime") setRequestsSub("overtime");
    if (rawTab === "shift-swaps") setRequestsSub("shift-swaps");
  }, [rawTab]);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Attendance Hub"
        description="Track daily attendance logs, live presence, monthly matrix, regularizations, WFH, overtime, shift swaps, and timesheets."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="text-xs">
            <Link href="/hr/attendance/kiosk">
              <MonitorSmartphone className="h-3.5 w-3.5 mr-1.5" />
              Kiosk Mode
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="text-xs">
            <Link href="/hr/attendance/setup">
              <Settings2 className="h-3.5 w-3.5 mr-1.5" />
              Shifts &amp; Devices Setup
            </Link>
          </Button>
        </div>
      </PageHeader>

      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div className="space-y-4">
        {activeTab === "records" && <RecordsPage />}

        {activeTab === "live" && (
          <>
            <HrSubTabBar
              items={[
                { id: "live" as const, label: "Live Attendance" },
                { id: "smart" as const, label: "Smart Attendance" },
              ]}
              active={liveSub}
              onChange={setLiveSub}
              extra={
                <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                  <Link href="/hr/attendance/kiosk">
                    <MonitorSmartphone className="h-3.5 w-3.5 mr-1.5" />
                    Launch Attendance Kiosk
                  </Link>
                </Button>
              }
            />
            {liveSub === "live" ? <LivePage /> : <SmartPage />}
          </>
        )}

        {activeTab === "matrix" && <MatrixPage />}
        {activeTab === "regularizations" && <RegularizationsPage />}

        {activeTab === "wfh-overtime" && (
          <>
            <HrSubTabBar
              items={[
                { id: "wfh" as const, label: "WFH Requests" },
                { id: "overtime" as const, label: "Overtime Requests" },
                { id: "shift-swaps" as const, label: "Shift Swaps" },
              ]}
              active={requestsSub}
              onChange={setRequestsSub}
            />
            {requestsSub === "wfh" && <WfhPage />}
            {requestsSub === "overtime" && <OvertimePage />}
            {requestsSub === "shift-swaps" && <ShiftSwapsPage />}
          </>
        )}

        {activeTab === "daily-reports" && <DailyReportsPage />}
        {activeTab === "timesheets" && <TimesheetsPage />}
      </div>
    </div>
  );
}

export default function HrAttendanceHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Attendance Hub..." />}>
      <HrAttendanceHubContent />
    </Suspense>
  );
}
