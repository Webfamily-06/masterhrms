"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { Bell, AlarmClock } from "lucide-react";
import { WorkspaceNotificationCenter } from "@/components/notifications/WorkspaceNotificationCenter";
import { useMeHubTab, MeHubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const NOTIF_TABS = ["alerts", "reminders"] as const;
type NotifTab = (typeof NOTIF_TABS)[number];

const RemindersTab = dynamic(() => import("./reminders/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading My Reminders..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<NotifTab>> = [
  { id: "alerts", label: "Notifications", icon: Bell },
  { id: "reminders", label: "My Reminders", icon: AlarmClock },
];

function MeNotificationsHubContent() {
  const [activeTab, setActiveTab] = useMeHubTab(NOTIF_TABS, "alerts");

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "alerts" && (
        <WorkspaceNotificationCenter
          title="My Notifications"
          description="Your personal updates, global announcements, maintenance advisories, festive wishes, and workflow alerts"
          queryPrefix="me-notifications-list"
          portalScope="me"
        />
      )}
      {activeTab === "reminders" && <RemindersTab />}
    </div>
  );
}

export default function EmployeeNotificationsPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading My Notifications..." />}>
      <MeNotificationsHubContent />
    </Suspense>
  );
}
