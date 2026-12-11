"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { VersionUpdateBanner } from "@/common-flows/version/VersionUpdateBanner";
import { BugReportDialog } from "@/common-flows/bug-report/BugReportDialog";

/**
 * Centralized Web Common Flow Host mounted once in WorkspaceLayout:
 * - Tracks last active online route so `/offline` -> Try Reconnecting returns cleanly
 * - Version Policy & Stale Asset Update Banner (anti-refresh-loop guarded)
 * - Connection Restored feedback toast
 * - Global `hrms:open-bug-report` custom event listener for BugReportDialog
 */
export function CommonFlowHost() {
  const pathname = usePathname();
  const [bugOpen, setBugOpen] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined" || !pathname || pathname.startsWith("/offline")) return;
    try {
      const fullPath = `${pathname}${window.location.search || ""}`;
      window.sessionStorage.setItem("mhrms_last_online_route", fullPath);
    } catch {
      // ignore storage quota
    }
  }, [pathname]);

  React.useEffect(() => {
    const onOpenBug = () => setBugOpen(true);
    const onOnline = () => {
      toast.success("Connection restored — your workspace is back online.");
    };
    const onOffline = () => {
      toast.warning("No internet connection — some actions are paused until you reconnect.");
    };

    window.addEventListener("hrms:open-bug-report", onOpenBug);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("hrms:open-bug-report", onOpenBug);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  return (
    <>
      <VersionUpdateBanner />
      <BugReportDialog open={bugOpen} onOpenChange={setBugOpen} />
    </>
  );
}
