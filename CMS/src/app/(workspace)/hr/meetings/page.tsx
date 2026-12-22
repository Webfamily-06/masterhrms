"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Calendar, CheckSquare, DoorOpen, Tag, Video } from "lucide-react";
import {
  useHrHubTab,
  HrHubTabBar,
  HrHubTabLoader,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const MEETINGS_TABS = ["meetings", "action-items", "rooms", "types", "video"] as const;
type MeetingsTab = (typeof MEETINGS_TABS)[number];

const MEETINGS_ALIASES: Record<string, MeetingsTab> = {
  zoom: "video",
  "zoom-meetings": "video",
  conferencing: "video",
  "meeting-rooms": "rooms",
  "meeting-types": "types",
};

const MeetingsMainTab = dynamic(() => import("./_tabs/meetings-main-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Meetings & Calendar..." />,
});
const ActionItemsPage = dynamic(() => import("./action-items/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Action Items..." />,
});
const RoomsPage = dynamic(() => import("./rooms/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Meeting Rooms..." />,
});
const TypesPage = dynamic(() => import("./types/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Meeting Types..." />,
});
const VideoMeetingsPage = dynamic(() => import("../zoom-meetings/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Video Conferencing..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<MeetingsTab>> = [
  { id: "meetings", label: "Meetings", icon: Calendar },
  { id: "action-items", label: "Action Items", icon: CheckSquare },
  { id: "rooms", label: "Rooms", icon: DoorOpen },
  { id: "types", label: "Meeting Types", icon: Tag },
  { id: "video", label: "Video Conferencing", icon: Video },
];

function HrMeetingsHubContent() {
  const pathname = usePathname();
  const [activeTab, setActiveTab] = useHrHubTab(MEETINGS_TABS, "meetings", MEETINGS_ALIASES);

  if (pathname?.startsWith("/me")) {
    return <MeetingsMainTab />;
  }

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Meetings & Conferencing Hub"
        description="Schedule meetings, track action items, reserve conference rooms, configure meeting types, and manage video links."
      />

      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "meetings" && <MeetingsMainTab />}
        {activeTab === "action-items" && <ActionItemsPage />}
        {activeTab === "rooms" && <RoomsPage />}
        {activeTab === "types" && <TypesPage />}
        {activeTab === "video" && <VideoMeetingsPage />}
      </div>
    </div>
  );
}

export default function HrMeetingsHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Meetings Hub..." />}>
      <HrMeetingsHubContent />
    </Suspense>
  );
}
