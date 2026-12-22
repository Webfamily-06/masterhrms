"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Clock, FileEdit, Home, CalendarRange, CalendarCheck, FileText } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeSubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const ATTENDANCE_TABS = [
  "overview",
  "regularizations",
  "wfh-overtime",
  "shifts-policies",
  "timesheet",
  "daily-report",
] as const;

type AttendanceTab = (typeof ATTENDANCE_TABS)[number];

const TAB_ALIASES: Record<string, AttendanceTab> = {
  records: "overview",
  log: "overview",
  matrix: "overview",
  smart: "overview",
  wfh: "wfh-overtime",
  overtime: "wfh-overtime",
  requests: "wfh-overtime",
  shifts: "shifts-policies",
  "shift-swaps": "shifts-policies",
  policies: "shifts-policies",
  timesheets: "timesheet",
};

const OverviewTab = dynamic(() => import("./_tabs/overview-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Punch & Attendance Log..." />,
});
const SmartPunchTab = dynamic(() => import("./smart/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Selfie & Field Punch..." />,
});
const RegularizationsTab = dynamic(() => import("./regularizations/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Regularization Requests..." />,
});
const WfhTab = dynamic(() => import("./wfh/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading WFH Requests..." />,
});
const AttendanceRequestsTab = dynamic(() => import("./requests/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Attendance & Overtime Requests..." />,
});
const ShiftsTab = dynamic(() => import("./shifts/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading My Shift Schedule..." />,
});
const ShiftSwapsTab = dynamic(() => import("./shift-swaps/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Shift Swaps..." />,
});
const PoliciesTab = dynamic(() => import("./policies/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Attendance Policies..." />,
});
const TimesheetTab = dynamic(() => import("./timesheet/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Timesheet..." />,
});
const DailyReportTab = dynamic(() => import("./daily-report/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Daily Work Report..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<AttendanceTab>> = [
  { id: "overview", label: "Punch & Log", icon: Clock },
  { id: "regularizations", label: "Regularizations", icon: FileEdit },
  { id: "wfh-overtime", label: "WFH & Overtime", icon: Home },
  { id: "shifts-policies", label: "Shifts & Policies", icon: CalendarRange },
  { id: "timesheet", label: "Timesheet", icon: CalendarCheck },
  { id: "daily-report", label: "Daily Report", icon: FileText },
];

function MeAttendanceHubContent() {
  const [activeTab, setActiveTab, subParam] = useMeHubTab(ATTENDANCE_TABS, "overview", TAB_ALIASES);
  const [overviewSub, setOverviewSub] = useState<"log" | "smart">(subParam === "smart" ? "smart" : "log");
  const [wfhSub, setWfhSub] = useState<"wfh" | "requests">(subParam === "requests" ? "requests" : "wfh");
  const [shiftsSub, setShiftsSub] = useState<"shifts" | "swaps" | "policies">(
    subParam === "swaps" ? "swaps" : subParam === "policies" ? "policies" : "shifts"
  );

  useEffect(() => {
    if (subParam === "smart") setOverviewSub("smart");
    else if (subParam === "log") setOverviewSub("log");
    if (subParam === "requests") setWfhSub("requests");
    else if (subParam === "wfh") setWfhSub("wfh");
    if (subParam === "swaps") setShiftsSub("swaps");
    else if (subParam === "policies") setShiftsSub("policies");
    else if (subParam === "shifts") setShiftsSub("shifts");
  }, [subParam]);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "overview" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "log", label: "Web Punch & Monthly Log" },
              { id: "smart", label: "Selfie & Field Punch" },
            ]}
            activeTab={overviewSub}
            onSelect={(sub) => {
              setOverviewSub(sub);
              setActiveTab("overview", { sub: sub === "smart" ? "smart" : null });
            }}
          />
          {overviewSub === "smart" ? <SmartPunchTab /> : <OverviewTab />}
        </div>
      )}

      {activeTab === "regularizations" && <RegularizationsTab />}

      {activeTab === "wfh-overtime" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "wfh", label: "Work From Home" },
              { id: "requests", label: "Overtime & All Requests" },
            ]}
            activeTab={wfhSub}
            onSelect={(sub) => {
              setWfhSub(sub);
              setActiveTab("wfh-overtime", { sub: sub === "requests" ? "requests" : null });
            }}
          />
          {wfhSub === "requests" ? <AttendanceRequestsTab /> : <WfhTab />}
        </div>
      )}

      {activeTab === "shifts-policies" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "shifts", label: "My Shift" },
              { id: "swaps", label: "Shift Swaps" },
              { id: "policies", label: "Attendance Policy" },
            ]}
            activeTab={shiftsSub}
            onSelect={(sub) => {
              setShiftsSub(sub);
              setActiveTab("shifts-policies", { sub: sub === "shifts" ? null : sub });
            }}
          />
          {shiftsSub === "swaps" ? (
            <ShiftSwapsTab />
          ) : shiftsSub === "policies" ? (
            <PoliciesTab />
          ) : (
            <ShiftsTab />
          )}
        </div>
      )}

      {activeTab === "timesheet" && <TimesheetTab />}
      {activeTab === "daily-report" && <DailyReportTab />}
    </div>
  );
}

export default function MeAttendanceHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading My Attendance Hub..." />}>
      <MeAttendanceHubContent />
    </Suspense>
  );
}
