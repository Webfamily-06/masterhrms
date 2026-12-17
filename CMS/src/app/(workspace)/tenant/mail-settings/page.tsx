"use client";

import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/access-denied";
import { TenantMailSettings } from "@/components/email/tenant-mail-settings";
import { useCurrentProfile } from "@/lib/session";
import { isSuperAdminUser, isWorkspaceAdminUser, usePermissions } from "@/lib/permissions";

export default function TenantMailSettingsPage() {
  const { data: profile } = useCurrentProfile();
  const { canAny, loading } = usePermissions();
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
    return <AccessDenied moduleName="Tenant Mail Administration" />;
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Mail Settings"
        description="Administer the MasterHRMS Default Mail sender, module routing, shared mailboxes, connected accounts and delivery logs for this workspace."
        breadcrumbs={[
          { label: "Dashboard", href: "/tenant/dashboard" },
          { label: "Workspace Settings", href: "/tenant/settings" },
          { label: "Mail Settings" },
        ]}
      />
      <TenantMailSettings />
    </div>
  );
}
