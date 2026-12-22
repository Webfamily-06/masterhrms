"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  HrHubTabLoader,
  HrSubTabBar,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

export type WarningsComplaintsSubTab = "warnings" | "appeals" | "complaints";

const WarningsPage = dynamic(() => import("../warnings/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Disciplinary Warnings..." />,
});
const AppealsPage = dynamic(() => import("../appeals/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Disciplinary Appeals..." />,
});
const ComplaintsPage = dynamic(() => import("../complaints/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Complaints & Grievances..." />,
});

const SUB_TABS: ReadonlyArray<{ id: WarningsComplaintsSubTab; label: string }> = [
  { id: "warnings", label: "Warnings" },
  { id: "appeals", label: "Disciplinary Appeals" },
  { id: "complaints", label: "Complaints" },
];

export default function LifecycleWarningsComplaintsTab({
  initialSub = "warnings",
}: {
  initialSub?: WarningsComplaintsSubTab;
}) {
  const [sub, setSub] = useState<WarningsComplaintsSubTab>(initialSub);

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  return (
    <div className="space-y-4">
      <HrSubTabBar items={SUB_TABS} active={sub} onChange={setSub} />
      {sub === "warnings" && <WarningsPage />}
      {sub === "appeals" && <AppealsPage />}
      {sub === "complaints" && <ComplaintsPage />}
    </div>
  );
}
