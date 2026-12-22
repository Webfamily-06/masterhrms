"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  HrHubTabLoader,
  HrSubTabBar,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

export type OnboardingSubTab = "tracker" | "preboarding" | "checklists" | "check-items";

const OnboardingTracker = dynamic(() => import("../candidate-onboarding/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Onboarding Tracker..." />,
});
const PreboardingKyc = dynamic(() => import("../preboarding/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Pre-boarding & KYC..." />,
});
const OnboardingChecklists = dynamic(() => import("../onboarding-checklists/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Onboarding Checklists..." />,
});
const CheckItems = dynamic(() => import("../check-items/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Check Items..." />,
});

const SUB_TABS: ReadonlyArray<{ id: OnboardingSubTab; label: string }> = [
  { id: "tracker", label: "Onboarding Tracker" },
  { id: "preboarding", label: "Pre-boarding & KYC" },
  { id: "checklists", label: "Checklists" },
  { id: "check-items", label: "Check Items" },
];

export default function RecruitmentOnboardingTab({
  initialSub = "tracker",
}: {
  initialSub?: OnboardingSubTab;
}) {
  const [sub, setSub] = useState<OnboardingSubTab>(initialSub);

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  return (
    <div className="space-y-4">
      <HrSubTabBar items={SUB_TABS} active={sub} onChange={setSub} />
      {sub === "tracker" && <OnboardingTracker />}
      {sub === "preboarding" && <PreboardingKyc />}
      {sub === "checklists" && <OnboardingChecklists />}
      {sub === "check-items" && <CheckItems />}
    </div>
  );
}
