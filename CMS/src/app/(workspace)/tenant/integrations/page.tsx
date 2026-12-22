"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { Plug, HardDrive, Cloud, Webhook, KeyRound } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/access-denied";
import { usePermissions } from "@/lib/permissions";
import {
  useTenantHubTab,
  TenantHubTabBar,
  TenantTabLoader,
  type TenantHubTabItem,
} from "../_shared/use-tenant-tab";

const INTEGRATIONS_TABS = ["marketplace", "scim", "storage", "connectors", "webhooks"] as const;
type IntegrationsTab = (typeof INTEGRATIONS_TABS)[number];

const TAB_ALIASES: Record<string, IntegrationsTab> = {
  apps: "marketplace",
  "all-apps": "marketplace",
  biometric: "marketplace",
  "biometric-sync": "marketplace",
  scim2: "scim",
  provisioning: "scim",
  deprovisioning: "scim",
  idp: "scim",
  vault: "storage",
  quotas: "storage",
  retention: "storage",
  r2: "storage",
  "cloud-connectors": "connectors",
  drives: "connectors",
  webdav: "connectors",
  webhook: "webhooks",
  endpoints: "webhooks",
};

const MarketplaceTab = dynamic(() => import("./_tabs/integrations-marketplace-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Integrations Marketplace..." />,
});
const ScimTab = dynamic(() => import("./_tabs/scim-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading SCIM 2.0 & Provisioning Webhooks..." />,
});
const StorageTab = dynamic(() => import("./_tabs/integrations-storage-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Storage Vault & Quotas..." />,
});
const ConnectorsTab = dynamic(() => import("./_tabs/integrations-connectors-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Cloud Connectors & WebDAV..." />,
});
const WebhooksTab = dynamic(
  () => import("@/src/app/(workspace)/addons/webhook/endpoints/page"),
  {
    ssr: false,
    loading: () => <TenantTabLoader label="Loading Outbound Webhooks..." />,
  }
);

const TAB_ITEMS: ReadonlyArray<TenantHubTabItem<IntegrationsTab>> = [
  { id: "marketplace", label: "Marketplace & Sync", icon: Plug },
  { id: "scim", label: "SCIM 2.0 & Provisioning", icon: KeyRound },
  { id: "storage", label: "Storage & Quotas", icon: HardDrive },
  { id: "connectors", label: "Cloud Connectors & WebDAV", icon: Cloud },
  { id: "webhooks", label: "Outbound Webhooks", icon: Webhook },
];

function TenantIntegrationsHubContent() {
  const { isWorkspaceAdmin, isSuperAdmin, loading } = usePermissions();
  const [activeTab, setActiveTab] = useTenantHubTab(
    INTEGRATIONS_TABS,
    "marketplace",
    TAB_ALIASES
  );

  const isAuthorized = isWorkspaceAdmin || isSuperAdmin;
  if (!loading && !isAuthorized) {
    return (
      <AccessDenied
        moduleName="Tenant Integrations & Storage"
        requiredPermission="workspace.integrations.view"
      />
    );
  }

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Integrations, Storage & Webhooks"
        description="Connect external OAuth apps, manage tenant storage quotas & R2 buckets, mount cloud drives/WebDAV, and configure webhooks."
      />

      <TenantHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onChange={setActiveTab} />

      <div>
        {activeTab === "marketplace" && <MarketplaceTab />}
        {activeTab === "scim" && <ScimTab />}
        {activeTab === "storage" && <StorageTab />}
        {activeTab === "connectors" && <ConnectorsTab />}
        {activeTab === "webhooks" && <WebhooksTab />}
      </div>
    </div>
  );
}

export default function TenantIntegrationsHubPage() {
  return (
    <Suspense fallback={<TenantTabLoader label="Loading Integrations Hub..." />}>
      <TenantIntegrationsHubContent />
    </Suspense>
  );
}
