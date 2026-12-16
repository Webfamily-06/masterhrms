'use client';

import { MailboxClient } from "@/components/email/mailbox-client";
import { PageHeader } from "@/components/ui/page-header";
import { useCurrentProfile } from "@/lib/session";
import { isHrAdminUser, isSuperAdminUser, isWorkspaceAdminUser } from "@/lib/permissions";

export default function EmailPage() {
  const { data: profile } = useCurrentProfile();
  const dashboardHref = isSuperAdminUser(profile)
    ? "/super"
    : isWorkspaceAdminUser(profile)
      ? "/tenant/dashboard"
      : isHrAdminUser(profile)
        ? "/hr/dashboard"
        : "/me/dashboard";

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <PageHeader
        title="Mail Inbox"
        description="Unified multi-account enterprise webmail with conversation threading, labels, rules, and MasterHRMS Tasks, Projects, Calendar & CRM integration."
        breadcrumbs={[
          { label: "Dashboard", href: dashboardHref },
          { label: "Apps", href: "/email" },
          { label: "Mail Inbox" },
        ]}
      />
      <MailboxClient />
    </div>
  );
}
