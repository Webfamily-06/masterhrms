"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { LifeBuoy, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import {
  useTenantHubTab,
  TenantHubTabBar,
  TenantTabLoader,
  type TenantHubTabItem,
} from "../_shared/use-tenant-tab";

const SUPPORT_TABS = ["tickets", "sla"] as const;
type SupportTab = (typeof SUPPORT_TABS)[number];

const TAB_ALIASES: Record<string, SupportTab> = {
  requests: "tickets",
  help: "tickets",
  policy: "sla",
  matrix: "sla",
};

const SupportTicketsTab = dynamic(() => import("./_tabs/support-tickets-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Platform Support Tickets..." />,
});
const SupportSlaTab = dynamic(() => import("./_tabs/support-sla-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Support SLA Commitments..." />,
});

const TAB_ITEMS: ReadonlyArray<TenantHubTabItem<SupportTab>> = [
  { id: "tickets", label: "Support Tickets", icon: LifeBuoy },
  { id: "sla", label: "SLA & Escalations", icon: ShieldCheck },
];

function TenantSupportHubContent() {
  const [activeTab, setActiveTab] = useTenantHubTab(SUPPORT_TABS, "tickets", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Platform Support & SLA"
        description="Submit priority engineering tickets, track live resolution threads, and review workspace SLA commitments."
      />

      <TenantHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onChange={setActiveTab} />

      <div>
        {activeTab === "tickets" && <SupportTicketsTab />}
        {activeTab === "sla" && <SupportSlaTab />}
      </div>
    </div>
  );
}

export default function TenantSupportHubPage() {
  return (
    <Suspense fallback={<TenantTabLoader label="Loading Platform Support..." />}>
      <TenantSupportHubContent />
    </Suspense>
  );
}
