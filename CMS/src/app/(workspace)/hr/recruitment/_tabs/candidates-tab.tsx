"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  HrHubTabLoader,
  HrSubTabBar,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

export type CandidatesSubTab = "directory" | "pipeline" | "assessments";

const CandidatesDirectory = dynamic(() => import("../candidates/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Candidates Directory..." />,
});
const HiringPipeline = dynamic(() => import("../pipeline/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Hiring Pipeline..." />,
});
const CandidateAssessments = dynamic(() => import("../assessments/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Assessments..." />,
});

const SUB_TABS: ReadonlyArray<{ id: CandidatesSubTab; label: string }> = [
  { id: "directory", label: "Candidates Directory" },
  { id: "pipeline", label: "Hiring Pipeline" },
  { id: "assessments", label: "Assessments" },
];

export default function RecruitmentCandidatesTab({
  initialSub = "directory",
}: {
  initialSub?: CandidatesSubTab;
}) {
  const [sub, setSub] = useState<CandidatesSubTab>(initialSub);

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  return (
    <div className="space-y-4">
      <HrSubTabBar items={SUB_TABS} active={sub} onChange={setSub} />
      {sub === "directory" && <CandidatesDirectory />}
      {sub === "pipeline" && <HiringPipeline />}
      {sub === "assessments" && <CandidateAssessments />}
    </div>
  );
}
