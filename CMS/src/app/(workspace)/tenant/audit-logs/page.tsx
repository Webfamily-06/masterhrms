"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { ShieldCheck, LogIn, Activity } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import {
  useTenantHubTab,
  TenantHubTabBar,
  TenantTabLoader,
  type TenantHubTabItem,
} from "../_shared/use-tenant-tab";

const AUDIT_TABS = ["admin", "logins", "activity"] as const;
type AuditTab = (typeof AUDIT_TABS)[number];

const TAB_ALIASES: Record<string, AuditTab> = {
  "admin-audit": "admin",
  audit: "admin",
  "login-history": "logins",
  login: "logins",
  "activity-logs": "activity",
  feed: "activity",
};

const AuditLogsConsoleTab = dynamic(() => import("./_tabs/audit-logs-console-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Compliance Audit Trail..." />,
});
const ActivityFeedTab = dynamic(
  () => import("@/src/app/(workspace)/activity-logs/page"),
  {
    ssr: false,
    loading: () => <TenantTabLoader label="Loading Workspace Activity Feed..." />,
  }
);

const TAB_ITEMS: ReadonlyArray<TenantHubTabItem<AuditTab>> = [
  { id: "admin", label: "Admin Audit Logs (+ CSV)", icon: ShieldCheck },
  { id: "logins", label: "Login History", icon: LogIn },
  { id: "activity", label: "Activity Feed", icon: Activity },
];

function TenantAuditLogsHubContent() {
  const [activeTab, setActiveTab] = useTenantHubTab(AUDIT_TABS, "admin", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Audit Logs & Compliance Activity"
        description="Inspect administrative mutation trails, user login history, and unified activity events with CSV export."
      />

      <TenantHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onChange={setActiveTab} />

      <div>
        {activeTab === "admin" && <AuditLogsConsoleTab forcedTab="admin-audit" />}
        {activeTab === "logins" && <AuditLogsConsoleTab forcedTab="login-history" />}
        {activeTab === "activity" && <ActivityFeedTab />}
      </div>
    </div>
  );
}

export default function TenantAuditLogsHubPage() {
  return (
    <Suspense fallback={<TenantTabLoader label="Loading Audit Logs Hub..." />}>
      <TenantAuditLogsHubContent />
    </Suspense>
  );
}
