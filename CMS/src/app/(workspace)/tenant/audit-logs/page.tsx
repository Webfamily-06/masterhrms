"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ShieldCheck, LogIn, Activity, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useCurrentProfile } from "@/lib/session";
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

const AUDIT_ALLOWED_ROLES = new Set([
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "admin",
  "owner",
  "company_admin",
  "hr_admin",
]);

const AUDIT_ALLOWED_PERMISSIONS = new Set([
  "*",
  "tenant.audit-logs.view",
  "tenant.audit.view",
  "tenant.security.manage",
  "activity_logs.view",
]);

function canViewTenantAuditLogs(profile: ReturnType<typeof useCurrentProfile>["data"]): boolean {
  if (!profile) return false;
  const roles = (profile.roles || []).map((r) => String(r).toLowerCase());
  if (roles.some((r) => AUDIT_ALLOWED_ROLES.has(r))) return true;
  const wsRole = String(profile.workspaceRole?.name || "").toLowerCase();
  if (wsRole.includes("admin") || wsRole.includes("owner")) return true;
  const perms = (profile.permissions || []).map((p) => String(p).toLowerCase());
  return perms.some((p) => AUDIT_ALLOWED_PERMISSIONS.has(p));
}

function TenantAuditLogsHubContent() {
  const [activeTab, setActiveTab] = useTenantHubTab(AUDIT_TABS, "admin", TAB_ALIASES);
  const { data: profile, isLoading: isProfileLoading } = useCurrentProfile();

  if (isProfileLoading) {
    return <TenantTabLoader label="Verifying audit log permissions..." />;
  }

  if (!canViewTenantAuditLogs(profile)) {
    return (
      <div className="w-full min-w-0 space-y-5 page-enter">
        <PageHeader
          title="Audit Logs & Compliance Activity"
          description="Inspect administrative mutation trails, user login history, and unified activity events with CSV export."
        />
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="p-8 text-center space-y-3">
            <div className="size-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h2 className="text-base font-bold text-foreground">Administrator Access Required</h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              You do not have permission to view workspace audit logs or login history. Contact your Workspace Administrator if you require audit access.
            </p>
            <div className="pt-2">
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/me/dashboard">Return to Dashboard</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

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
