"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Building2, Globe, ShieldCheck, Database, FileText, Mail } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import {
  useTenantHubTab,
  TenantHubTabBar,
  TenantTabLoader,
  type TenantHubTabItem,
} from "../_shared/use-tenant-tab";

const SETTINGS_TABS = ["company", "domain", "security", "data", "policies"] as const;
type SettingsTab = (typeof SETTINGS_TABS)[number];

const TAB_ALIASES: Record<string, SettingsTab> = {
  overview: "company",
  brand: "company",
  branding: "company",
  system: "company",
  currency: "company",
  general: "company",
  "custom-domain": "domain",
  domains: "domain",
  dlp: "security",
  "file-security": "security",
  firewall: "security",
  retail: "security",
  export: "data",
  backup: "data",
  backups: "data",
  "hrm-setup": "policies",
  letters: "policies",
  "invoice-templates": "policies",
  "working-days": "policies",
};

const SettingsCompanyTab = dynamic(() => import("./_tabs/settings-company-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Company & Brand Settings..." />,
});
const SettingsDomainTab = dynamic(() => import("./_tabs/settings-domain-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Custom Domain Settings..." />,
});
const SettingsSecurityTab = dynamic(() => import("./_tabs/settings-security-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Security & DLP Policies..." />,
});
const SettingsDataTab = dynamic(() => import("./_tabs/settings-data-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Data Export & Backups..." />,
});
const SettingsPoliciesTab = dynamic(() => import("./_tabs/settings-policies-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Policies & Templates..." />,
});

const TAB_ITEMS: ReadonlyArray<TenantHubTabItem<SettingsTab>> = [
  { id: "company", label: "Company & Brand", icon: Building2 },
  { id: "domain", label: "Custom Domain", icon: Globe },
  { id: "security", label: "Security & DLP", icon: ShieldCheck },
  { id: "data", label: "Data & Backups", icon: Database },
  { id: "policies", label: "Policies & Templates", icon: FileText },
];

function TenantSettingsHubContent() {
  const [activeTab, setActiveTab] = useTenantHubTab(SETTINGS_TABS, "company", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Workspace Settings"
        description="Single source of truth for company profile, branding, custom domains, security guardrails, data backups, and templates."
        actions={
          <Button asChild variant="outline" size="sm" className="text-xs gap-1.5">
            <Link href="/tenant/communications">
              <Mail className="h-3.5 w-3.5" /> Email &amp; Communications Hub
            </Link>
          </Button>
        }
      />

      <TenantHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onChange={setActiveTab} />

      <div>
        {activeTab === "company" && <SettingsCompanyTab />}
        {activeTab === "domain" && <SettingsDomainTab />}
        {activeTab === "security" && <SettingsSecurityTab />}
        {activeTab === "data" && <SettingsDataTab />}
        {activeTab === "policies" && <SettingsPoliciesTab />}
      </div>
    </div>
  );
}

export default function TenantSettingsHubPage() {
  return (
    <Suspense fallback={<TenantTabLoader label="Loading Workspace Settings..." />}>
      <TenantSettingsHubContent />
    </Suspense>
  );
}
