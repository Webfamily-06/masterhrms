"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  HrHubTabLoader,
  HrSubTabBar,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

export type ResignationsSubTab = "resignations" | "terminations" | "probation";

const ResignationsPage = dynamic(() => import("../resignations/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Resignations..." />,
});
const TerminationsPage = dynamic(() => import("../terminations/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Terminations..." />,
});
const ProbationPage = dynamic(() => import("../probation/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Probation Tracking..." />,
});

const SUB_TABS: ReadonlyArray<{ id: ResignationsSubTab; label: string }> = [
  { id: "resignations", label: "Resignations" },
  { id: "terminations", label: "Terminations" },
  { id: "probation", label: "Probation Tracking" },
];

export default function LifecycleResignationsTerminationsTab({
  initialSub = "resignations",
}: {
  initialSub?: ResignationsSubTab;
}) {
  const [sub, setSub] = useState<ResignationsSubTab>(initialSub);

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  return (
    <div className="space-y-4">
      <HrSubTabBar items={SUB_TABS} active={sub} onChange={setSub} />
      {sub === "resignations" && <ResignationsPage />}
      {sub === "terminations" && <TerminationsPage />}
      {sub === "probation" && <ProbationPage />}
    </div>
  );
}
