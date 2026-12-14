"use client";

import React from "react";
import { NotificationSettingsView } from "@/components/projects-addon/notification-settings-view";

export default function EmployeeProjectsNotificationSettingsPage() {
  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <NotificationSettingsView backRoute="/me/projects" />
    </div>
  );
}
