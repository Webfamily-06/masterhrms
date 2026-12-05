'use client';

import { useState } from "react";
import { TenantSystemSettingsConsole } from "@/components/settings/tenant-system-settings-console";
import { HzSettingsOverview } from "@/components/humanizen/hz-settings-overview";
import { HzPageHeader, HzPageShell, HzStatusPill, HzTabBar } from "@/components/humanizen/hz-ui";
import { LayoutGrid, Sliders } from "lucide-react";

export default function TenantSettingsPage() {
  const [view, setView] = useState<"overview" | "console">("overview");

  return (
    <HzPageShell>
      <HzPageHeader
        title="Workspace Settings"
        description="Manage company profile, branding, working policies, security, notifications, and integrations."
        badge={<HzStatusPill label="13 Categories" tone="brand" />}
      />

      <HzTabBar
        activeTab={view}
        onChange={(id) => setView(id as "overview" | "console")}
        tabs={[
          { id: "overview", label: "Settings Overview Hub", icon: <LayoutGrid className="size-3.5" /> },
          { id: "console", label: "System Settings Console", icon: <Sliders className="size-3.5" /> },
        ]}
      />

      {view === "overview" ? (
        <HzSettingsOverview onOpenConsole={() => setView("console")} />
      ) : (
        <TenantSystemSettingsConsole mode="tenant" />
      )}
    </HzPageShell>
  );
}
