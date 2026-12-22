"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { Receipt, Crown, Blocks } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import {
  useTenantHubTab,
  TenantHubTabBar,
  TenantTabLoader,
  type TenantHubTabItem,
} from "../_shared/use-tenant-tab";

const BILLING_TABS = ["overview", "subscription", "addons"] as const;
type BillingTab = (typeof BILLING_TABS)[number];

const TAB_ALIASES: Record<string, BillingTab> = {
  invoices: "overview",
  transfers: "overview",
  utr: "overview",
  plan: "subscription",
  plans: "subscription",
  addon: "addons",
  marketplace: "addons",
  modules: "addons",
};

const BillingOverviewTab = dynamic(() => import("./_tabs/billing-overview-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Invoices & Bank Transfers..." />,
});
const SubscriptionPlansTab = dynamic(
  () => import("@/src/app/(workspace)/subscription/page"),
  {
    ssr: false,
    loading: () => <TenantTabLoader label="Loading Subscription Plans & Self-Serve..." />,
  }
);
const BillingAddonsTab = dynamic(() => import("./_tabs/billing-addons-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Add-on Marketplace & Modules..." />,
});

const TAB_ITEMS: ReadonlyArray<TenantHubTabItem<BillingTab>> = [
  { id: "overview", label: "Overview (Invoices & UTR)", icon: Receipt },
  { id: "subscription", label: "Subscription & Plans", icon: Crown },
  { id: "addons", label: "Add-ons & Modules", icon: Blocks },
];

function TenantBillingHubContent() {
  const [activeTab, setActiveTab] = useTenantHubTab(BILLING_TABS, "overview", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Billing, Plans & Add-ons"
        description="Manage invoices, bank transfer UTR receipts, active subscription plans, core modules, and enterprise add-ons."
      />

      <TenantHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onChange={setActiveTab} />

      <div>
        {activeTab === "overview" && <BillingOverviewTab />}
        {activeTab === "subscription" && <SubscriptionPlansTab />}
        {activeTab === "addons" && <BillingAddonsTab />}
      </div>
    </div>
  );
}

export default function TenantBillingHubPage() {
  return (
    <Suspense fallback={<TenantTabLoader label="Loading Billing & Subscription Hub..." />}>
      <TenantBillingHubContent />
    </Suspense>
  );
}
