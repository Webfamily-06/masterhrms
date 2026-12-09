'use client';

import { MailboxClient } from "@/components/email/mailbox-client";
import { PageHeader } from "@/components/ui/page-header";

export default function AppsEmailPage() {
  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Email App"
        description="Inbound mailbox synchronization and outbound SMTP communication via your personal email accounts."
        breadcrumbs={[
          { label: "Dashboard", href: "/hr/dashboard" },
          { label: "Apps" },
          { label: "Email" },
        ]}
      />
      <MailboxClient />
    </div>
  );
}
