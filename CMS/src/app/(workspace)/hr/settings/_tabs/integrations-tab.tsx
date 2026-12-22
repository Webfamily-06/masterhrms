"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { HrHubTabLoader, HrSubTabBar } from "../../_shared/use-hr-hub-tab";

const EnterpriseIntegrationsView = dynamic(() => import("../../integrations/enterprise/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Enterprise Integrations..." />,
});
const WhatsappBotView = dynamic(() => import("../../communications/whatsapp-bot/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading WhatsApp HR Bot..." />,
});

export default function HrSettingsIntegrationsTab() {
  const [sub, setSub] = useState<"enterprise" | "whatsapp">("enterprise");

  return (
    <div className="space-y-4">
      <HrSubTabBar
        active={sub}
        onChange={setSub}
        items={[
          { id: "enterprise", label: "Enterprise Connectors (SSO, Bank H2H, Tally)" },
          { id: "whatsapp", label: "WhatsApp HR Bot" },
        ]}
      />
      {sub === "enterprise" && <EnterpriseIntegrationsView />}
      {sub === "whatsapp" && <WhatsappBotView />}
    </div>
  );
}
