"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ShieldCheck, UserCog, Lock, Users, Network } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import {
  useTenantHubTab,
  TenantHubTabBar,
  TenantTabLoader,
  type TenantHubTabItem,
} from "../_shared/use-tenant-tab";

const ROLES_TABS = ["roles", "supergroups", "overrides", "guardrails"] as const;
type RolesTab = (typeof ROLES_TABS)[number];

const TAB_ALIASES: Record<string, RolesTab> = {
  templates: "roles",
  matrix: "roles",
  groups: "supergroups",
  graph: "supergroups",
  delegations: "supergroups",
  ooo: "supergroups",
  access: "overrides",
  security: "guardrails",
  policies: "guardrails",
};

const RolesSimplifiedTab = dynamic(() => import("./_tabs/roles-simplified-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Roles & Module Matrix..." />,
});
const SupergroupsTab = dynamic(() => import("./_tabs/supergroups-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Dynamic Supergroups & OOO Delegations..." />,
});
const RoleOverridesTab = dynamic(() => import("../users/_tabs/access-overrides-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading User Permission Overrides..." />,
});
const RoleGuardrailsTab = dynamic(() => import("./_tabs/role-guardrails-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Security Guardrails..." />,
});

const TAB_ITEMS: ReadonlyArray<TenantHubTabItem<RolesTab>> = [
  { id: "roles", label: "Roles & Quick Matrix", icon: ShieldCheck },
  { id: "supergroups", label: "Dynamic Supergroups", icon: Network },
  { id: "overrides", label: "User Overrides", icon: UserCog },
  { id: "guardrails", label: "Security Guardrails", icon: Lock },
];

function TenantRolesHubContent() {
  const [activeTab, setActiveTab] = useTenantHubTab(ROLES_TABS, "roles", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Roles & Permissions (RBAC)"
        description="Configure access quickly with Role Templates and a None / View / Manage module matrix, plus optional granular overrides."
        actions={
          <Button asChild variant="outline" size="sm" className="text-xs gap-1.5">
            <Link href="/tenant/users">
              <Users className="h-3.5 w-3.5" /> Workspace Users
            </Link>
          </Button>
        }
      />

      <TenantHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onChange={setActiveTab} />

      <div>
        {activeTab === "roles" && <RolesSimplifiedTab />}
        {activeTab === "supergroups" && <SupergroupsTab />}
        {activeTab === "overrides" && <RoleOverridesTab />}
        {activeTab === "guardrails" && <RoleGuardrailsTab />}
      </div>
    </div>
  );
}

export default function TenantRolesHubPage() {
  return (
    <Suspense fallback={<TenantTabLoader label="Loading Roles & Permissions..." />}>
      <TenantRolesHubContent />
    </Suspense>
  );
}
