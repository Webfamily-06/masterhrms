"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import {
  Building2,
  Network,
  Briefcase,
  Layers,
  CalendarDays,
  Megaphone,
  Award,
} from "lucide-react";
import {
  useHrHubTab,
  HrHubTabBar,
  HrSubTabBar,
  HrHubTabLoader,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const ORG_TABS = [
  "branches",
  "departments",
  "designations",
  "grades",
  "holidays",
  "announcements",
  "certificates",
] as const;

type OrgTab = (typeof ORG_TABS)[number];

const ORG_ALIASES: Record<string, OrgTab> = {
  structure: "branches",
  chart: "branches",
  tree: "branches",
  entities: "branches",
  "legal-entities": "branches",
  positions: "branches",
  "cost-centers": "branches",
  "manager-changes": "grades",
  suggestions: "announcements",
  "certificate-templates": "certificates",
  "certificate-branding": "certificates",
};

const BranchesPage = dynamic(() => import("./branches/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Branches..." />,
});
const OrgStructurePage = dynamic(() => import("./structure/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Org Chart & Structure..." />,
});
const OrgEntitiesTab = dynamic(() => import("./_tabs/org-entities-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Entities, Positions & Cost Centers..." />,
});
const DepartmentsPage = dynamic(() => import("./departments/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Departments..." />,
});
const DesignationsPage = dynamic(() => import("./designations/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Designations..." />,
});
const GradesTab = dynamic(() => import("./_tabs/grades-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Pay Grades & Manager Changes..." />,
});
const HolidaysPage = dynamic(() => import("./holidays/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Holiday Calendar..." />,
});
const AnnouncementsPage = dynamic(() => import("./announcements/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Announcements..." />,
});
const SuggestionsPage = dynamic(() => import("./suggestions/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Employee Suggestions..." />,
});
const CertificateTemplatesPage = dynamic(() => import("./certificate-templates/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Certificate Templates..." />,
});
const CertificateBrandingPage = dynamic(() => import("./certificate-branding/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Branding & Seals..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<OrgTab>> = [
  { id: "branches", label: "Branches & Chart", icon: Building2 },
  { id: "departments", label: "Departments", icon: Network },
  { id: "designations", label: "Designations", icon: Briefcase },
  { id: "grades", label: "Grades & Reporting", icon: Layers },
  { id: "holidays", label: "Holidays", icon: CalendarDays },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "certificates", label: "Certificates", icon: Award },
];

function HrOrganizationHubContent() {
  const searchParams = useSearchParams();
  const rawTab = (searchParams?.get("tab") || "").toLowerCase().trim();
  const [activeTab, setActiveTab] = useHrHubTab(ORG_TABS, "branches", ORG_ALIASES);

  const [branchesSub, setBranchesSub] = useState<"branches" | "structure" | "entities" | "positions" | "cost-centers">(() => {
    if (["structure", "chart", "tree"].includes(rawTab)) return "structure";
    if (rawTab === "entities" || rawTab === "legal-entities") return "entities";
    if (rawTab === "positions") return "positions";
    if (rawTab === "cost-centers") return "cost-centers";
    return "branches";
  });
  const [announcementsSub, setAnnouncementsSub] = useState<"announcements" | "suggestions">(() =>
    rawTab === "suggestions" ? "suggestions" : "announcements"
  );
  const [certificatesSub, setCertificatesSub] = useState<"templates" | "branding">(() =>
    rawTab === "certificate-branding" ? "branding" : "templates"
  );

  useEffect(() => {
    if (["structure", "chart", "tree"].includes(rawTab)) setBranchesSub("structure");
    if (rawTab === "entities" || rawTab === "legal-entities") setBranchesSub("entities");
    if (rawTab === "positions") setBranchesSub("positions");
    if (rawTab === "cost-centers") setBranchesSub("cost-centers");
    if (rawTab === "suggestions") setAnnouncementsSub("suggestions");
    if (rawTab === "certificate-branding") setCertificatesSub("branding");
  }, [rawTab]);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Organization Hub"
        description="Manage branches, org chart structure, departments, designations, pay grades, holidays, company announcements, and certificate studio."
      />

      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div className="space-y-4">
        {activeTab === "branches" && (
          <>
            <HrSubTabBar
              items={[
                { id: "branches" as const, label: "Branches" },
                { id: "structure" as const, label: "Org Chart / Structure" },
                { id: "entities" as const, label: "Legal Entities" },
                { id: "positions" as const, label: "Positions & Headcount" },
                { id: "cost-centers" as const, label: "Cost Centers" },
              ]}
              active={branchesSub}
              onChange={setBranchesSub}
            />
            {branchesSub === "branches" && <BranchesPage />}
            {branchesSub === "structure" && <OrgStructurePage />}
            {branchesSub === "entities" && <OrgEntitiesTab mode="entities" />}
            {branchesSub === "positions" && <OrgEntitiesTab mode="positions" />}
            {branchesSub === "cost-centers" && <OrgEntitiesTab mode="cost-centers" />}
          </>
        )}

        {activeTab === "departments" && <DepartmentsPage />}
        {activeTab === "designations" && <DesignationsPage />}
        {activeTab === "grades" && (
          <GradesTab
            key={rawTab === "manager-changes" ? "manager-changes" : "grades"}
            initialSubTab={rawTab === "manager-changes" ? "manager-changes" : "grades"}
          />
        )}
        {activeTab === "holidays" && <HolidaysPage />}

        {activeTab === "announcements" && (
          <>
            <HrSubTabBar
              items={[
                { id: "announcements" as const, label: "Announcements" },
                { id: "suggestions" as const, label: "Suggestions" },
              ]}
              active={announcementsSub}
              onChange={setAnnouncementsSub}
            />
            {announcementsSub === "announcements" ? <AnnouncementsPage /> : <SuggestionsPage />}
          </>
        )}

        {activeTab === "certificates" && (
          <>
            <HrSubTabBar
              items={[
                { id: "templates" as const, label: "Certificate Templates" },
                { id: "branding" as const, label: "Branding & Seals" },
              ]}
              active={certificatesSub}
              onChange={setCertificatesSub}
            />
            {certificatesSub === "templates" ? (
              <CertificateTemplatesPage />
            ) : (
              <CertificateBrandingPage />
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function HrOrganizationHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Organization Hub..." />}>
      <HrOrganizationHubContent />
    </Suspense>
  );
}
