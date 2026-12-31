"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import {
  Bell,
  CalendarDays,
  Hash,
  Layers,
  ShieldCheck,
  Sliders,
  Workflow,
  Building2,
} from "lucide-react";
import {
  HrHubTabBar,
  HrHubTabLoader,
  useHrHubTab,
  type HrHubTabItem,
} from "../_shared/use-hr-hub-tab";

const HR_SETTINGS_TABS = [
  "company-profile",
  "policies",
  "system-id",
  "working-days",
  "reminders",
  "approvals",
  "integrations",
  "services",
] as const;

type HrSettingsTab = (typeof HR_SETTINGS_TABS)[number];

const TAB_ALIASES: Record<string, HrSettingsTab> = {
  "hr-policies": "policies",
  "employee-id": "system-id",
  "employee-system-id": "system-id",
  organization: "working-days",
  "office-timings": "working-days",
  "workspace-branding": "company-profile",
  "leave-types": "services",
  departments: "services",
  "salary-settings": "services",
  "config-hub": "services",
  workspace: "services",
  modules: "services",
  workflows: "approvals",
  "whatsapp-bot": "integrations",
  enterprise: "integrations",
  "system-settings": "integrations",
};

const CompanyProfileTab = dynamic(
  () => import("@/components/settings/company-profile-settings").then((m) => m.CompanyProfileSettings),
  {
    ssr: false,
    loading: () => <HrHubTabLoader label="Loading Company Statutory Profile..." />,
  }
);

const PoliciesTab = dynamic(() => import("./_tabs/policies-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading HR Policies & Letters..." />,
});
const SystemIdTab = dynamic(() => import("./_tabs/system-id-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Employee System ID Settings..." />,
});
const WorkingDaysTab = dynamic(() => import("./_tabs/working-days-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Working Days & Timings..." />,
});
const RemindersTab = dynamic(() => import("./reminders/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Reminder Automation..." />,
});
const ApprovalsTab = dynamic(() => import("./_tabs/approvals-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Approval Workflows..." />,
});
const IntegrationsTab = dynamic(() => import("./_tabs/integrations-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading HR Integrations..." />,
});
const ServicesTab = dynamic(() => import("./_tabs/services-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Manage HR Services..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<HrSettingsTab>> = [
  { id: "company-profile", label: "Company Profile", icon: Building2 },
  { id: "policies", label: "HR Policies", icon: Sliders },
  { id: "system-id", label: "System ID", icon: Hash },
  { id: "working-days", label: "Working Days", icon: CalendarDays },
  { id: "reminders", label: "Reminders", icon: Bell },
  { id: "approvals", label: "Approvals", icon: Workflow },
  { id: "integrations", label: "Integrations", icon: Layers },
  { id: "services", label: "Manage HR Services", icon: ShieldCheck },
];

function HrSettingsHubContent() {
  const [activeTab, setActiveTab] = useHrHubTab(HR_SETTINGS_TABS, "policies", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="HR Settings Hub"
        description="Configure HR policies, working days, reminder automation, approval chains, HR integrations, and active HR services."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href="/tenant/settings">
              <Building2 className="h-3.5 w-3.5" /> Workspace Settings
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href="/hr/payroll/settings">Payroll Settings</Link>
          </Button>
        </div>
      </PageHeader>

      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "company-profile" && <CompanyProfileTab />}
        {activeTab === "policies" && <PoliciesTab />}
        {activeTab === "system-id" && <SystemIdTab />}
        {activeTab === "working-days" && <WorkingDaysTab />}
        {activeTab === "reminders" && <RemindersTab />}
        {activeTab === "approvals" && <ApprovalsTab />}
        {activeTab === "integrations" && <IntegrationsTab />}
        {activeTab === "services" && <ServicesTab />}
      </div>
    </div>
  );
}

export default function HrSettingsPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading HR Settings Hub..." />}>
      <HrSettingsHubContent />
    </Suspense>
  );
}
