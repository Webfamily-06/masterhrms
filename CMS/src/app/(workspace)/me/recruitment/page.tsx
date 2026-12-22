"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Briefcase, Share2, Calendar, Compass } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeSubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const RECRUITMENT_TABS = ["jobs", "referrals", "interviews", "career-skills"] as const;
type RecruitmentTab = (typeof RECRUITMENT_TABS)[number];

const TAB_ALIASES: Record<string, RecruitmentTab> = {
  "job-postings": "jobs",
  "job-locations": "jobs",
  career: "referrals",
  assessments: "interviews",
  "interview-rounds": "interviews",
  onboarding: "career-skills",
  skills: "career-skills",
};

const JobsTab = dynamic(() => import("./job-postings/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Internal Job Openings..." />,
});
const ReferralsTab = dynamic(() => import("./career/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading My Referrals..." />,
});
const InterviewsTab = dynamic(() => import("./interviews/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading My Interviews..." />,
});
const AssessmentsTab = dynamic(() => import("./assessments/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Candidate Assessments..." />,
});
const CareerSkillsTab = dynamic(() => import("../career-skills/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Career & Skills Matrix..." />,
});
const OnboardingTab = dynamic(() => import("./onboarding/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading My Onboarding Tasks..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<RecruitmentTab>> = [
  { id: "jobs", label: "Internal Jobs", icon: Briefcase },
  { id: "referrals", label: "Referrals", icon: Share2 },
  { id: "interviews", label: "Interviews & Assessments", icon: Calendar },
  { id: "career-skills", label: "Career & Skills", icon: Compass },
];

function MeRecruitmentHubContent() {
  const [activeTab, setActiveTab, subParam] = useMeHubTab(RECRUITMENT_TABS, "jobs", TAB_ALIASES);
  const [interviewSub, setInterviewSub] = useState<"interviews" | "assessments">(
    subParam === "assessments" ? "assessments" : "interviews"
  );
  const [careerSub, setCareerSub] = useState<"skills" | "onboarding">(
    subParam === "onboarding" ? "onboarding" : "skills"
  );

  useEffect(() => {
    if (subParam === "assessments") setInterviewSub("assessments");
    else if (subParam === "interviews") setInterviewSub("interviews");
    if (subParam === "onboarding") setCareerSub("onboarding");
    else if (subParam === "skills") setCareerSub("skills");
  }, [subParam]);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "jobs" && <JobsTab />}
      {activeTab === "referrals" && <ReferralsTab />}

      {activeTab === "interviews" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "interviews", label: "My Interview Panels" },
              { id: "assessments", label: "Assessments" },
            ]}
            activeTab={interviewSub}
            onSelect={(sub) => {
              setInterviewSub(sub);
              setActiveTab("interviews", { sub: sub === "assessments" ? "assessments" : null });
            }}
          />
          {interviewSub === "assessments" ? <AssessmentsTab /> : <InterviewsTab />}
        </div>
      )}

      {activeTab === "career-skills" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "skills", label: "Skills & Career Growth" },
              { id: "onboarding", label: "Onboarding Checklist" },
            ]}
            activeTab={careerSub}
            onSelect={(sub) => {
              setCareerSub(sub);
              setActiveTab("career-skills", { sub: sub === "onboarding" ? "onboarding" : null });
            }}
          />
          {careerSub === "onboarding" ? <OnboardingTab /> : <CareerSkillsTab />}
        </div>
      )}
    </div>
  );
}

export default function MeRecruitmentHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading Internal Careers Hub..." />}>
      <MeRecruitmentHubContent />
    </Suspense>
  );
}
