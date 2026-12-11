"use client";

import { WorkspaceNotificationCenter } from "@/components/notifications/WorkspaceNotificationCenter";

export default function EmployeeNotificationsPage() {
  return (
    <WorkspaceNotificationCenter
      title="My Notifications"
      description="Your personal updates, global announcements, maintenance advisories, festive wishes, and workflow alerts"
      queryPrefix="me-notifications-list"
    />
  );
}
