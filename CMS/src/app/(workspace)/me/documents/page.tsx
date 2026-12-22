"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { Folder, FilePlus2, FileSignature, ShieldCheck } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const DOCS_TABS = ["vault", "requests", "contracts", "acknowledgements"] as const;
type DocsTab = (typeof DOCS_TABS)[number];

const TAB_ALIASES: Record<string, DocsTab> = {
  letters: "vault",
  compliance: "vault",
  documents: "vault",
};

const VaultTab = dynamic(() => import("@/app/(workspace)/hr/documents/_tabs/vault-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading My Documents Vault..." />,
});
const RequestsTab = dynamic(() => import("./requests/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Letter Requests..." />,
});
const ContractsTab = dynamic(() => import("./contracts/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Employment Contracts..." />,
});
const AcknowledgementsTab = dynamic(() => import("./acknowledgements/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Policy Acknowledgements..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<DocsTab>> = [
  { id: "vault", label: "Documents & HR Letters", icon: Folder },
  { id: "requests", label: "Letter Requests", icon: FilePlus2 },
  { id: "contracts", label: "Contracts", icon: FileSignature },
  { id: "acknowledgements", label: "Policy Acknowledgements", icon: ShieldCheck },
];

function MeDocumentsHubContent() {
  const [activeTab, setActiveTab] = useMeHubTab(DOCS_TABS, "vault", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "vault" && <VaultTab />}
      {activeTab === "requests" && <RequestsTab />}
      {activeTab === "contracts" && <ContractsTab />}
      {activeTab === "acknowledgements" && <AcknowledgementsTab />}
    </div>
  );
}

export default function MeDocumentsHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading My Documents Hub..." />}>
      <MeDocumentsHubContent />
    </Suspense>
  );
}
