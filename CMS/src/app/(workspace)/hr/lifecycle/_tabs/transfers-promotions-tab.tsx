"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  HrHubTabLoader,
  HrSubTabBar,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

export type TransfersPromotionsSubTab = "transfers" | "promotions";

const TransfersPage = dynamic(() => import("../transfers/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Transfers..." />,
});
const PromotionsPage = dynamic(() => import("../promotions/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Promotions..." />,
});

const SUB_TABS: ReadonlyArray<{ id: TransfersPromotionsSubTab; label: string }> = [
  { id: "transfers", label: "Transfers" },
  { id: "promotions", label: "Promotions" },
];

export default function LifecycleTransfersPromotionsTab({
  initialSub = "transfers",
}: {
  initialSub?: TransfersPromotionsSubTab;
}) {
  const [sub, setSub] = useState<TransfersPromotionsSubTab>(initialSub);

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  return (
    <div className="space-y-4">
      <HrSubTabBar items={SUB_TABS} active={sub} onChange={setSub} />
      {sub === "transfers" && <TransfersPage />}
      {sub === "promotions" && <PromotionsPage />}
    </div>
  );
}
