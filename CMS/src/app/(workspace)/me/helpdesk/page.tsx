"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { LifeBuoy, Scale, MessageCircle, Bug } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const HELPDESK_TABS = ["tickets", "posh", "whatsapp", "report-bug"] as const;
type HelpdeskTab = (typeof HELPDESK_TABS)[number];

const TAB_ALIASES: Record<string, HelpdeskTab> = {
  support: "tickets",
  "whatsapp-assistant": "whatsapp",
  bug: "report-bug",
};

const TicketsTab = dynamic(() => import("./_tabs/tickets-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading My Support Tickets..." />,
});
const PoshTab = dynamic(() => import("../posh/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Safe Workplace (POSH)..." />,
});
const WhatsappTab = dynamic(() => import("../whatsapp-assistant/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading WhatsApp HR Assistant..." />,
});
const ReportBugTab = dynamic(() => import("../report-bug/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Bug Report Form..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<HelpdeskTab>> = [
  { id: "tickets", label: "Support Tickets", icon: LifeBuoy },
  { id: "posh", label: "Safe Workplace (POSH)", icon: Scale },
  { id: "whatsapp", label: "WhatsApp Assistant", icon: MessageCircle },
  { id: "report-bug", label: "Report a Bug", icon: Bug },
];

function MeHelpdeskHubContent() {
  const [activeTab, setActiveTab] = useMeHubTab(HELPDESK_TABS, "tickets", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "tickets" && <TicketsTab />}
      {activeTab === "posh" && <PoshTab />}
      {activeTab === "whatsapp" && <WhatsappTab />}
      {activeTab === "report-bug" && <ReportBugTab />}
    </div>
  );
}

export default function MeHelpdeskHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading Support & Helpdesk Hub..." />}>
      <MeHelpdeskHubContent />
    </Suspense>
  );
}
