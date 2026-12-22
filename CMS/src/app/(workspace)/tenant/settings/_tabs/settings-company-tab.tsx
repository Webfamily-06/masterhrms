"use client";

import { useState } from "react";
import { TenantSystemSettingsConsole } from "@/components/settings/tenant-system-settings-console";
import { HzSettingsOverview } from "@/components/humanizen/hz-settings-overview";
import { LayoutGrid, Sliders } from "lucide-react";

export default function SettingsCompanyTab() {
  const [subView, setSubView] = useState<"console" | "overview">("console");

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-muted/25 p-1">
        <button
          type="button"
          onClick={() => setSubView("console")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            subView === "console"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Sliders className="h-3.5 w-3.5" /> Company, Brand &amp; Locale
        </button>
        <button
          type="button"
          onClick={() => setSubView("overview")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            subView === "overview"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <LayoutGrid className="h-3.5 w-3.5" /> Quick Readiness Overview
        </button>
      </div>

      {subView === "overview" ? (
        <HzSettingsOverview onOpenConsole={() => setSubView("console")} />
      ) : (
        <TenantSystemSettingsConsole mode="tenant" />
      )}
    </div>
  );
}
