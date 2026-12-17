'use client';

import { UserEmailAccountsSettings } from "@/components/settings/user-email-accounts-settings";
import { MailPreferencesCard } from "@/components/email/mail-preferences-card";
import { PageHeader } from "@/components/ui/page-header";
import { useCurrentProfile } from "@/lib/session";
import { isHrAdminUser, isSuperAdminUser, isWorkspaceAdminUser } from "@/lib/permissions";

export default function EmailAccountsPage() {
  const { data: profile } = useCurrentProfile();
  const dashboardHref = isSuperAdminUser(profile)
    ? "/super"
    : isWorkspaceAdminUser(profile)
      ? "/tenant/dashboard"
      : isHrAdminUser(profile)
        ? "/hr/dashboard"
        : "/me/dashboard";
  const settingsHref = isWorkspaceAdminUser(profile)
    ? "/tenant/settings"
    : isHrAdminUser(profile)
      ? "/hr/settings"
      : "/me/settings";

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Email Accounts"
        description="Configure OAuth (Gmail, Outlook, Zoho) and IMAP/POP3/SMTP credentials for your personal mailbox."
        breadcrumbs={[
          { label: "Dashboard", href: dashboardHref },
          { label: "Settings", href: settingsHref },
          { label: "Email Accounts" },
        ]}
      />
      <UserEmailAccountsSettings />
      <MailPreferencesCard />
    </div>
  );
}
