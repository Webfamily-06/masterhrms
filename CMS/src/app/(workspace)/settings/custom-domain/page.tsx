'use client';
import {  createFileRoute, Link  } from "@/src/lib/router-compat";
import { CustomDomainSettings } from "@/components/custom-domain-settings";
import { useTenantBranding } from "@/lib/useTenantBranding";
import { Globe, ChevronRight, ArrowLeft, ShieldCheck, Sparkles, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";



import { PageHeader } from "@/components/ui/page-header";
function TenantCustomDomainRoutePage() {
  const { branding } = useTenantBranding();

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Breadcrumb & Navigation */}
      <PageHeader title="Primary Custom Domain" description="Connect your company&apos;s apex or branded subdomain to this workspace for a seamless white-label experience." actions={<><div className="flex items-center gap-2">
          <Link to="/settings" search={{ tab: "workspace" } as any}>
            <Button size="sm" variant="outline" className="gap-1.5 text-xs h-8">
              <ArrowLeft className="size-3.5" /> Back to Settings
            </Button>
          </Link>
        </div></>} />

      {/* Main Custom Domain Settings Component */}
      <CustomDomainSettings />
    </div>
  );
}

export default TenantCustomDomainRoutePage;
