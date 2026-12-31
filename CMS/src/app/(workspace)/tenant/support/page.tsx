"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { LifeBuoy, ShieldCheck, ShieldAlert } from "lucide-react";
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

const SUPPORT_TABS = ["tickets", "sla"] as const;
type SupportTab = (typeof SUPPORT_TABS)[number];

const TAB_ALIASES: Record<string, SupportTab> = {
  requests: "tickets",
  help: "tickets",
  policy: "sla",
  matrix: "sla",
};

const SupportTicketsTab = dynamic(() => import("./_tabs/support-tickets-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Platform Support Tickets..." />,
});
const SupportSlaTab = dynamic(() => import("./_tabs/support-sla-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Support SLA Commitments..." />,
});

const TAB_ITEMS: ReadonlyArray<TenantHubTabItem<SupportTab>> = [
  { id: "tickets", label: "Support Tickets", icon: LifeBuoy },
  { id: "sla", label: "SLA & Escalations", icon: ShieldCheck },
];

const SUPPORT_ADMIN_ROLES = new Set([
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "admin",
  "owner",
  "company_admin",
]);

const SUPPORT_ADMIN_PERMISSIONS = new Set([
  "*",
  "tenant.support.manage",
  "tenant.support.view",
  "support.manage",
]);

function canAccessTenantSupportHub(profile: ReturnType<typeof useCurrentProfile>["data"]): boolean {
  if (!profile) return false;
  const roles = (profile.roles || []).map((r) => String(r).toLowerCase());
  if (roles.some((r) => SUPPORT_ADMIN_ROLES.has(r))) return true;
  const wsRole = String(profile.workspaceRole?.name || "").toLowerCase();
  if (wsRole.includes("admin") || wsRole.includes("owner")) return true;
  const perms = (profile.permissions || []).map((p) => String(p).toLowerCase());
  return perms.some((p) => SUPPORT_ADMIN_PERMISSIONS.has(p));
}

function TenantSupportHubContent() {
  const [activeTab, setActiveTab] = useTenantHubTab(SUPPORT_TABS, "tickets", TAB_ALIASES);
  const { data: profile, isLoading: isProfileLoading } = useCurrentProfile();

  if (isProfileLoading) {
    return <TenantTabLoader label="Verifying workspace support access..." />;
  }

  if (!canAccessTenantSupportHub(profile)) {
    return (
      <div className="w-full min-w-0 space-y-5 page-enter">
        <PageHeader
          title="Platform Support & SLA"
          description="Submit priority engineering tickets, track live resolution threads, and review workspace SLA commitments."
        />
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="p-8 text-center space-y-3">
            <div className="size-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h2 className="text-base font-bold text-foreground">Workspace Administrator Access Required</h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Platform support escalations and workspace SLA metrics are restricted to Workspace Administrators. For employee IT or HR requests, please use the Employee Helpdesk.
            </p>
            <div className="pt-2 flex items-center justify-center gap-2">
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/me/helpdesk">Go to Employee Helpdesk</Link>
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
        title="Platform Support & SLA"
        description="Submit priority engineering tickets, track live resolution threads, and review workspace SLA commitments."
      />

      <TenantHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onChange={setActiveTab} />

      <div>
        {activeTab === "tickets" && <SupportTicketsTab />}
        {activeTab === "sla" && <SupportSlaTab />}
      </div>
    </div>
  );
}

export default function TenantSupportHubPage() {
  return (
    <Suspense fallback={<TenantTabLoader label="Loading Platform Support..." />}>
      <TenantSupportHubContent />
    </Suspense>
  );
}
