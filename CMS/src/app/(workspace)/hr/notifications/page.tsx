"use client";

import { WorkspaceNotificationCenter } from "@/components/notifications/WorkspaceNotificationCenter";

export default function HrNotificationsPage() {
  return (
    <WorkspaceNotificationCenter
      title="Notification Center"
      description="Comprehensive audit of administrative alerts, global broadcasts, maintenance updates, and HR workflow triggers"
      queryPrefix="hr-notifications-list"
    />
  );
}
