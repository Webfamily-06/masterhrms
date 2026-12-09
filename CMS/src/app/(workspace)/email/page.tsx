'use client';

import { MailboxClient } from "@/components/email/mailbox-client";
import { PageHeader } from "@/components/ui/page-header";

export default function EmailPage() {
  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Email"
        description="Inbound mailbox synchronization and outbound SMTP communication via your personal email accounts."
        breadcrumbs={[
          { label: "Dashboard", href: "/hr/dashboard" },
          { label: "Email" },
        ]}
      />
      <MailboxClient />
    </div>
  );
}
