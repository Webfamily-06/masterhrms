"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  HrHubTabLoader,
  HrSubTabBar,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

export type ExitsSubTab = "exits" | "notice-period" | "exit-intelligence" | "post-fnf";

const ExitsClearancePage = dynamic(() => import("../exits/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Exits & Clearance..." />,
});
const NoticePeriodPage = dynamic(() => import("../notice-period/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Notice Period Tracker..." />,
});
const ExitIntelligencePage = dynamic(() => import("../exit-intelligence/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Exit 2.0 & Alumni..." />,
});
const PostFnfTab = dynamic(() => import("./post-fnf-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Post-F&F Adjustments..." />,
});

const SUB_TABS: ReadonlyArray<{ id: ExitsSubTab; label: string }> = [
  { id: "exits", label: "Exits & Clearance" },
  { id: "notice-period", label: "Notice Period" },
  { id: "exit-intelligence", label: "Exit 2.0 & Alumni" },
  { id: "post-fnf", label: "Post-F&F Adjustments" },
];

export default function LifecycleExitsTab({
  initialSub = "exits",
}: {
  initialSub?: ExitsSubTab;
}) {
  const [sub, setSub] = useState<ExitsSubTab>(initialSub);

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  return (
    <div className="space-y-4">
      <HrSubTabBar items={SUB_TABS} active={sub} onChange={setSub} />
      {sub === "exits" && <ExitsClearancePage />}
      {sub === "notice-period" && <NoticePeriodPage />}
      {sub === "exit-intelligence" && <ExitIntelligencePage />}
      {sub === "post-fnf" && <PostFnfTab />}
    </div>
  );
}
