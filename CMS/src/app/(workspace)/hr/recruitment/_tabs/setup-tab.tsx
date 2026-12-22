"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  HrHubTabLoader,
  HrSubTabBar,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

export type RecruitmentSetupSubTab =
  | "offer-templates"
  | "job-categories"
  | "job-types"
  | "job-locations"
  | "candidate-sources"
  | "interview-types"
  | "interview-rounds"
  | "career-site"
  | "career-page-seo";

const OfferTemplates = dynamic(() => import("../offer-templates/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Offer Templates..." />,
});
const JobCategories = dynamic(() => import("../job-categories/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Job Categories..." />,
});
const JobTypes = dynamic(() => import("../job-types/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Job Types..." />,
});
const JobLocations = dynamic(() => import("../job-locations/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Job Locations..." />,
});
const CandidateSources = dynamic(() => import("../candidate-sources/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Candidate Sources..." />,
});
const InterviewTypes = dynamic(() => import("../interview-types/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Interview Types..." />,
});
const InterviewRounds = dynamic(() => import("../interview-rounds/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Interview Rounds..." />,
});
const CareerSite = dynamic(() => import("../career-site/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Career Site..." />,
});
const CareerPageSeo = dynamic(
  () => import("../../organization/career-page-seo/page"),
  {
    ssr: false,
    loading: () => <HrHubTabLoader label="Loading Career Page SEO..." />,
  }
);

const SUB_TABS: ReadonlyArray<{ id: RecruitmentSetupSubTab; label: string }> = [
  { id: "offer-templates", label: "Offer Templates" },
  { id: "job-categories", label: "Job Categories" },
  { id: "job-types", label: "Job Types" },
  { id: "job-locations", label: "Job Locations" },
  { id: "candidate-sources", label: "Candidate Sources" },
  { id: "interview-types", label: "Interview Types" },
  { id: "interview-rounds", label: "Interview Rounds" },
  { id: "career-site", label: "Career Site" },
  { id: "career-page-seo", label: "Career Page SEO" },
];

export default function RecruitmentSetupTab({
  initialSub = "offer-templates",
}: {
  initialSub?: RecruitmentSetupSubTab;
}) {
  const [sub, setSub] = useState<RecruitmentSetupSubTab>(initialSub);

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  return (
    <div className="space-y-4">
      <HrSubTabBar items={SUB_TABS} active={sub} onChange={setSub} />
      {sub === "offer-templates" && <OfferTemplates />}
      {sub === "job-categories" && <JobCategories />}
      {sub === "job-types" && <JobTypes />}
      {sub === "job-locations" && <JobLocations />}
      {sub === "candidate-sources" && <CandidateSources />}
      {sub === "interview-types" && <InterviewTypes />}
      {sub === "interview-rounds" && <InterviewRounds />}
      {sub === "career-site" && <CareerSite />}
      {sub === "career-page-seo" && <CareerPageSeo />}
    </div>
  );
}
