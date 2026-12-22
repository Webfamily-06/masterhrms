"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { Server, FileCode2, Bell } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/access-denied";
import { useCurrentProfile } from "@/lib/session";
import { isSuperAdminUser, isWorkspaceAdminUser, usePermissions } from "@/lib/permissions";
import {
  useTenantHubTab,
  TenantHubTabBar,
  TenantTabLoader,
  type TenantHubTabItem,
} from "../_shared/use-tenant-tab";

const COMMS_TABS = ["email-server", "templates", "notifications"] as const;
type CommsTab = (typeof COMMS_TABS)[number];

const TAB_ALIASES: Record<string, CommsTab> = {
  smtp: "email-server",
  mail: "email-server",
  "mail-settings": "email-server",
  accounts: "email-server",
  "email-accounts": "email-server",
  "mail-templates": "templates",
  "email-templates": "templates",
  alerts: "notifications",
  whatsapp: "notifications",
  "whatsapp-onboarding": "notifications",
};

const CommsEmailServerTab = dynamic(() => import("./_tabs/comms-email-server-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Mail Server & Routing..." />,
});
const CommsTemplatesTab = dynamic(() => import("./_tabs/comms-templates-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Email Templates Studio..." />,
});
const CommsNotificationsTab = dynamic(() => import("./_tabs/comms-notifications-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Notification Triggers & WhatsApp..." />,
});

const TAB_ITEMS: ReadonlyArray<TenantHubTabItem<CommsTab>> = [
  { id: "email-server", label: "Email Server & Routing", icon: Server },
  { id: "templates", label: "Email Templates", icon: FileCode2 },
  { id: "notifications", label: "Notifications & WhatsApp", icon: Bell },
];

function TenantCommunicationsHubContent() {
  const { data: profile } = useCurrentProfile();
  const { canAny, loading } = usePermissions();
  const [activeTab, setActiveTab] = useTenantHubTab(COMMS_TABS, "email-server", TAB_ALIASES);

  const authorized =
    loading ||
    !profile ||
    isWorkspaceAdminUser(profile) ||
    isSuperAdminUser(profile) ||
    canAny(
      "email.manage",
      "mail.manage",
      "communication.email.manage",
      "tenant.settings.manage",
      "tenant.integrations.manage"
    );

  if (!authorized) {
    return <AccessDenied moduleName="Tenant Communications Hub" />;
  }

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Communications Hub"
        description="Unified workspace mail server, module routing, HTML email templates, automated HR alerts, and WhatsApp onboarding."
      />

      <TenantHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onChange={setActiveTab} />

      <div>
        {activeTab === "email-server" && <CommsEmailServerTab />}
        {activeTab === "templates" && <CommsTemplatesTab />}
        {activeTab === "notifications" && <CommsNotificationsTab />}
      </div>
    </div>
  );
}

export default function TenantCommunicationsHubPage() {
  return (
    <Suspense fallback={<TenantTabLoader label="Loading Communications Hub..." />}>
      <TenantCommunicationsHubContent />
    </Suspense>
  );
}
