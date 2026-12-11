"use client";

import * as React from "react";
import { toast } from "sonner";
import { VersionUpdateBanner } from "@/common-flows/version/VersionUpdateBanner";
import { BugReportDialog } from "@/common-flows/bug-report/BugReportDialog";

/**
 * Centralized Web Common Flow Host mounted once in WorkspaceLayout:
 * - Version Policy & Stale Asset Update Banner (anti-refresh-loop guarded)
 * - Connection Restored feedback toast
 * - Global `hrms:open-bug-report` custom event listener for BugReportDialog
 */
export function CommonFlowHost() {
  const [bugOpen, setBugOpen] = React.useState(false);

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
