"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Users, MailPlus, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import {
  useTenantHubTab,
  TenantHubTabBar,
  TenantTabLoader,
  type TenantHubTabItem,
} from "../_shared/use-tenant-tab";

const USERS_TABS = ["users", "invites", "access"] as const;
type UsersTab = (typeof USERS_TABS)[number];

const TAB_ALIASES: Record<string, UsersTab> = {
  directory: "users",
  members: "users",
  invitations: "invites",
  invite: "invites",
  overrides: "access",
  permissions: "access",
};

const UsersDirectoryTab = dynamic(() => import("./_tabs/users-directory-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Workspace Users..." />,
});
const InvitesTab = dynamic(() => import("./_tabs/invites-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading User Invitations..." />,
});
const AccessOverridesTab = dynamic(() => import("./_tabs/access-overrides-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading User Access Overrides..." />,
});

const TAB_ITEMS: ReadonlyArray<TenantHubTabItem<UsersTab>> = [
  { id: "users", label: "Users Directory", icon: Users },
  { id: "invites", label: "Invites & Provisioning", icon: MailPlus },
  { id: "access", label: "Access Overrides", icon: ShieldCheck },
];

function TenantUsersHubContent() {
  const [activeTab, setActiveTab] = useTenantHubTab(USERS_TABS, "users", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Workspace Users & Access"
        description="Manage workspace user accounts, send invitations, and configure per-user RBAC permission overrides."
        actions={
          <Button asChild variant="outline" size="sm" className="text-xs gap-1.5">
            <Link href="/tenant/roles">
              <ShieldCheck className="h-3.5 w-3.5" /> Manage Roles &amp; Templates
            </Link>
          </Button>
        }
      />

      <TenantHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onChange={setActiveTab} />

      <div>
        {activeTab === "users" && <UsersDirectoryTab />}
        {activeTab === "invites" && <InvitesTab />}
        {activeTab === "access" && <AccessOverridesTab />}
      </div>
    </div>
  );
}

export default function TenantUsersHubPage() {
  return (
    <Suspense fallback={<TenantTabLoader label="Loading Workspace Users..." />}>
      <TenantUsersHubContent />
    </Suspense>
  );
}
