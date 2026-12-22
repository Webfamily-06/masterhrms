"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Megaphone, Calendar, Users } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeSubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const ORG_TABS = ["announcements", "holidays", "directory"] as const;
type OrgTab = (typeof ORG_TABS)[number];

const TAB_ALIASES: Record<string, OrgTab> = {
  structure: "directory",
  "org-chart": "directory",
  employees: "directory",
};

const AnnouncementsTab = dynamic(() => import("./announcements/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Company Announcements..." />,
});
const HolidaysTab = dynamic(() => import("./holidays/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Company Holidays..." />,
});
const DirectoryTab = dynamic(() => import("../employees/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Colleague Directory..." />,
});
const OrgChartTab = dynamic(() => import("./structure/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Organization Chart..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<OrgTab>> = [
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "holidays", label: "Holidays", icon: Calendar },
  { id: "directory", label: "Directory & Org Chart", icon: Users },
];

function MeOrganizationHubContent() {
  const [activeTab, setActiveTab, subParam] = useMeHubTab(ORG_TABS, "announcements", TAB_ALIASES);
  const [dirSub, setDirSub] = useState<"directory" | "org-chart">(
    subParam === "org-chart" || subParam === "structure" ? "org-chart" : "directory"
  );

  useEffect(() => {
    if (subParam === "org-chart" || subParam === "structure") setDirSub("org-chart");
    else if (subParam === "directory") setDirSub("directory");
  }, [subParam]);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "announcements" && <AnnouncementsTab />}
      {activeTab === "holidays" && <HolidaysTab />}

      {activeTab === "directory" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "directory", label: "Colleague Directory" },
              { id: "org-chart", label: "Organization Chart" },
            ]}
            activeTab={dirSub}
            onSelect={(sub) => {
              setDirSub(sub);
              setActiveTab("directory", { view: sub === "org-chart" ? "org-chart" : null, sub: null });
            }}
          />
          {dirSub === "org-chart" ? <OrgChartTab /> : <DirectoryTab />}
        </div>
      )}
    </div>
  );
}

export default function MeOrganizationHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading Company & Organization Hub..." />}>
      <MeOrganizationHubContent />
    </Suspense>
  );
}
