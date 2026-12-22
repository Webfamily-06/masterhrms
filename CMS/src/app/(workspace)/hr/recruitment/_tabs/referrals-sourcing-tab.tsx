"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  HrHubTabLoader,
  HrSubTabBar,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

export type ReferralsSourcingSubTab = "referrals" | "campus" | "sourcing";

const ReferralsPage = dynamic(() => import("../referrals/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Referrals..." />,
});
const CampusHiringPage = dynamic(() => import("../campus/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Campus Hiring..." />,
});
const SourcingCampaignsPage = dynamic(
  () => import("@/src/app/(workspace)/sourcing-campaigns/page"),
  {
    ssr: false,
    loading: () => <HrHubTabLoader label="Loading Sourcing Campaigns..." />,
  }
);

const SUB_TABS: ReadonlyArray<{ id: ReferralsSourcingSubTab; label: string }> = [
  { id: "referrals", label: "Referrals" },
  { id: "campus", label: "Campus Hiring" },
  { id: "sourcing", label: "Sourcing Campaigns" },
];

export default function RecruitmentReferralsSourcingTab({
  initialSub = "referrals",
}: {
  initialSub?: ReferralsSourcingSubTab;
}) {
  const [sub, setSub] = useState<ReferralsSourcingSubTab>(initialSub);

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  return (
    <div className="space-y-4">
      <HrSubTabBar items={SUB_TABS} active={sub} onChange={setSub} />
      {sub === "referrals" && <ReferralsPage />}
      {sub === "campus" && <CampusHiringPage />}
      {sub === "sourcing" && <SourcingCampaignsPage />}
    </div>
  );
}
