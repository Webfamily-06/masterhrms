'use client';
import {  createFileRoute  } from "@/src/lib/router-compat";
import { CustomDomainSettings } from "@/components/custom-domain-settings";
import { Globe } from "lucide-react";



import { PageHeader } from "@/components/ui/page-header";
function TenantDomainPage() {
  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader title="Workspace Domain & Custom Domain" description="Manage your default platform workspace subdomain and configure custom branded CNAME domains." />

      <CustomDomainSettings />
    </div>
  );
}

export default TenantDomainPage;
