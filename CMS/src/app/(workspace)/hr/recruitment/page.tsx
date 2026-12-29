"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import {
  Briefcase,
  Users,
  Calendar,
  Gift,
  UserCheck,
  Megaphone,
  SlidersHorizontal,
} from "lucide-react";
import {
  HrHubTabBar,
  HrHubTabLoader,
  useHrHubTab,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";
import type { CandidatesSubTab } from "./_tabs/candidates-tab";
import type { OnboardingSubTab } from "./_tabs/onboarding-tab";
import type { ReferralsSourcingSubTab } from "./_tabs/referrals-sourcing-tab";
import type { RecruitmentSetupSubTab } from "./_tabs/setup-tab";

const RECRUITMENT_TABS = [
  "jobs",
  "requisitions",
  "candidates",
  "interviews",
  "offers",
  "onboarding",
  "referrals-sourcing",
  "setup",
] as const;

type RecruitmentTab = (typeof RECRUITMENT_TABS)[number];

const TAB_ALIASES: Record<string, RecruitmentTab> = {
  "job-postings": "jobs",
  overview: "jobs",
  pipeline: "candidates",
  assessments: "candidates",
  "candidate-onboarding": "onboarding",
  preboarding: "onboarding",
  checklists: "onboarding",
  "onboarding-checklists": "onboarding",
  "check-items": "onboarding",
  referrals: "referrals-sourcing",
  campus: "referrals-sourcing",
  sourcing: "referrals-sourcing",
  "sourcing-campaigns": "referrals-sourcing",
  "offer-templates": "setup",
  "job-categories": "setup",
  "job-types": "setup",
  "job-locations": "setup",
  "candidate-sources": "setup",
  "interview-types": "setup",
  "interview-rounds": "setup",
  "career-site": "setup",
  career: "setup",
  "career-page-seo": "setup",
};

const JobsTab = dynamic(() => import("./job-postings/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Job Postings..." />,
});
const RequisitionsToolsTab = dynamic(() => import("./_components/ats-wave4-tools"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Requisitions, Resume Parser & Offer CTC..." />,
});
const CandidatesTab = dynamic(() => import("./_tabs/candidates-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Candidates..." />,
});
const InterviewsTab = dynamic(() => import("./interviews/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Interviews..." />,
});
const OffersTab = dynamic(() => import("./offers/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Offers..." />,
});
const OnboardingTab = dynamic(() => import("./_tabs/onboarding-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Onboarding..." />,
});
const ReferralsSourcingTab = dynamic(() => import("./_tabs/referrals-sourcing-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Referrals & Sourcing..." />,
});
const SetupTab = dynamic(() => import("./_tabs/setup-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Recruitment Setup..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<RecruitmentTab>> = [
  { id: "jobs", label: "Jobs", icon: Briefcase },
  { id: "requisitions", label: "Requisitions & ATS Tools", icon: UserCheck },
  { id: "candidates", label: "Candidates", icon: Users },
  { id: "interviews", label: "Interviews", icon: Calendar },
  { id: "offers", label: "Offers", icon: Gift },
  { id: "onboarding", label: "Onboarding", icon: UserCheck },
  { id: "referrals-sourcing", label: "Referrals & Sourcing", icon: Megaphone },
  { id: "setup", label: "Setup", icon: SlidersHorizontal },
];

function HrRecruitmentHubContent() {
  const searchParams = useSearchParams();
  const rawTab = (searchParams?.get("tab") || "").toLowerCase().trim();
  const [activeTab, setActiveTab] = useHrHubTab(RECRUITMENT_TABS, "jobs", TAB_ALIASES);

  const candidatesSub: CandidatesSubTab =
    rawTab === "pipeline" ? "pipeline" : rawTab === "assessments" ? "assessments" : "directory";

  const onboardingSub: OnboardingSubTab =
    rawTab === "preboarding"
      ? "preboarding"
      : rawTab === "checklists" || rawTab === "onboarding-checklists"
        ? "checklists"
        : rawTab === "check-items"
          ? "check-items"
          : "tracker";

  const sourcingSub: ReferralsSourcingSubTab =
    rawTab === "campus"
      ? "campus"
      : rawTab === "sourcing" || rawTab === "sourcing-campaigns"
        ? "sourcing"
        : "referrals";

  const setupSubMap: Record<string, RecruitmentSetupSubTab> = {
    "offer-templates": "offer-templates",
    "job-categories": "job-categories",
    "job-types": "job-types",
    "job-locations": "job-locations",
    "candidate-sources": "candidate-sources",
    "interview-types": "interview-types",
    "interview-rounds": "interview-rounds",
    "career-site": "career-site",
    career: "career-site",
    "career-page-seo": "career-page-seo",
  };
  const setupSub: RecruitmentSetupSubTab = setupSubMap[rawTab] || "offer-templates";

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Recruitment & Hiring"
        description="Unified talent acquisition workspace for requisitions, candidates, interviews, offers, onboarding, sourcing, and ATS configuration."
      />
      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />
      <div>
        {activeTab === "jobs" && <JobsTab />}
        {activeTab === "requisitions" && <RequisitionsToolsTab />}
        {activeTab === "candidates" && <CandidatesTab initialSub={candidatesSub} />}
        {activeTab === "interviews" && <InterviewsTab />}
        {activeTab === "offers" && <OffersTab />}
        {activeTab === "onboarding" && <OnboardingTab initialSub={onboardingSub} />}
        {activeTab === "referrals-sourcing" && <ReferralsSourcingTab initialSub={sourcingSub} />}
        {activeTab === "setup" && <SetupTab initialSub={setupSub} />}
      </div>
    </div>
  );
}

export default function HrRecruitmentHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Recruitment Hub..." />}>
      <HrRecruitmentHubContent />
    </Suspense>
  );
}
