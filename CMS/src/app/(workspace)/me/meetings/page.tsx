"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { Calendar, CheckSquare, Video } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const MEETINGS_TABS = ["meetings", "action-items", "video"] as const;
type MeetingsTab = (typeof MEETINGS_TABS)[number];

const TAB_ALIASES: Record<string, MeetingsTab> = {
  zoom: "video",
  "zoom-meetings": "video",
};

const MeetingsListTab = dynamic(() => import("./_tabs/meetings-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading My Meetings..." />,
});
const ActionItemsTab = dynamic(() => import("./action-items/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Meeting Action Items..." />,
});
const VideoMeetingsTab = dynamic(() => import("../zoom-meetings/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Video Meetings..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<MeetingsTab>> = [
  { id: "meetings", label: "My Meetings", icon: Calendar },
  { id: "action-items", label: "Action Items", icon: CheckSquare },
  { id: "video", label: "Video Meetings", icon: Video },
];

function MeMeetingsHubContent() {
  const [activeTab, setActiveTab] = useMeHubTab(MEETINGS_TABS, "meetings", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "meetings" && <MeetingsListTab />}
      {activeTab === "action-items" && <ActionItemsTab />}
      {activeTab === "video" && <VideoMeetingsTab />}
    </div>
  );
}

export default function MeMeetingsHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading My Meetings Hub..." />}>
      <MeMeetingsHubContent />
    </Suspense>
  );
}
