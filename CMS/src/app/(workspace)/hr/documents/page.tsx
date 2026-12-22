"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import {
  FolderLock,
  FileSignature,
  MailCheck,
  CheckCircle2,
  ShieldCheck,
  LayoutTemplate,
} from "lucide-react";
import {
  useHrHubTab,
  HrHubTabBar,
  HrSubTabBar,
  HrHubTabLoader,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const DOCUMENTS_TABS = [
  "vault",
  "contracts",
  "letters",
  "acknowledgements",
  "compliance",
  "templates",
] as const;

type DocumentsTab = (typeof DOCUMENTS_TABS)[number];

type TemplatesSubTab =
  | "doc-templates"
  | "contract-templates"
  | "categories"
  | "contract-types"
  | "document-types";

const DOCUMENTS_ALIASES: Record<string, DocumentsTab> = {
  "doc-templates": "templates",
  "contract-templates": "templates",
  categories: "templates",
  "contract-types": "templates",
  "document-types": "templates",
};

const VaultTab = dynamic(() => import("./_tabs/vault-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Document Vault..." />,
});
const ContractsPage = dynamic(() => import("./contracts/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Employment Contracts..." />,
});
const LettersPage = dynamic(() => import("./letters/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading HR Letters..." />,
});
const AcknowledgementsPage = dynamic(() => import("./acknowledgements/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Policy Acknowledgements..." />,
});
const CompliancePage = dynamic(() => import("./compliance/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Document Compliance..." />,
});
const DocTemplatesPage = dynamic(() => import("./templates/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Document Templates..." />,
});
const ContractTemplatesPage = dynamic(() => import("./contract-templates/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Contract Templates..." />,
});
const CategoriesPage = dynamic(() => import("./categories/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Document Categories..." />,
});
const ContractTypesPage = dynamic(() => import("./contract-types/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Contract Types..." />,
});
const DocumentTypesPage = dynamic(() => import("../organization/document-types/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Document Types..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<DocumentsTab>> = [
  { id: "vault", label: "Document Vault", icon: FolderLock },
  { id: "contracts", label: "Contracts", icon: FileSignature },
  { id: "letters", label: "HR Letters", icon: MailCheck },
  { id: "acknowledgements", label: "Acknowledgements", icon: CheckCircle2 },
  { id: "compliance", label: "Compliance", icon: ShieldCheck },
  { id: "templates", label: "Templates & Types", icon: LayoutTemplate },
];

const TEMPLATE_SUBTABS: ReadonlyArray<{ id: TemplatesSubTab; label: string }> = [
  { id: "doc-templates", label: "Document Templates" },
  { id: "contract-templates", label: "Contract Templates" },
  { id: "categories", label: "Categories" },
  { id: "contract-types", label: "Contract Types" },
  { id: "document-types", label: "Document Types" },
];

function resolveInitialTemplateSub(rawTab: string): TemplatesSubTab {
  if (
    rawTab === "contract-templates" ||
    rawTab === "categories" ||
    rawTab === "contract-types" ||
    rawTab === "document-types"
  ) {
    return rawTab;
  }
  return "doc-templates";
}

function HrDocumentsHubContent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawTab = (searchParams?.get("tab") || "").toLowerCase().trim();
  const [activeTab, setActiveTab] = useHrHubTab(DOCUMENTS_TABS, "vault", DOCUMENTS_ALIASES);
  const [templatesSub, setTemplatesSub] = useState<TemplatesSubTab>(() =>
    resolveInitialTemplateSub(rawTab)
  );

  useEffect(() => {
    if (
      rawTab === "doc-templates" ||
      rawTab === "contract-templates" ||
      rawTab === "categories" ||
      rawTab === "contract-types" ||
      rawTab === "document-types"
    ) {
      setTemplatesSub(rawTab);
    }
  }, [rawTab]);

  // Keep /me/documents re-export rendering the clean Employee Self-Service vault view directly
  if (pathname?.startsWith("/me")) {
    return <VaultTab />;
  }

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Documents & Contracts Hub"
        description="Manage the HR document vault, employment contracts, official HR letters, policy acknowledgements, KYC compliance, and templates."
      />

      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div className="space-y-4">
        {activeTab === "vault" && <VaultTab />}
        {activeTab === "contracts" && <ContractsPage />}
        {activeTab === "letters" && <LettersPage />}
        {activeTab === "acknowledgements" && <AcknowledgementsPage />}
        {activeTab === "compliance" && <CompliancePage />}
        {activeTab === "templates" && (
          <>
            <HrSubTabBar
              items={TEMPLATE_SUBTABS}
              active={templatesSub}
              onChange={setTemplatesSub}
            />
            {templatesSub === "doc-templates" && <DocTemplatesPage />}
            {templatesSub === "contract-templates" && <ContractTemplatesPage />}
            {templatesSub === "categories" && <CategoriesPage />}
            {templatesSub === "contract-types" && <ContractTypesPage />}
            {templatesSub === "document-types" && <DocumentTypesPage />}
          </>
        )}
      </div>
    </div>
  );
}

export default function HrDocumentsHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Documents Hub..." />}>
      <HrDocumentsHubContent />
    </Suspense>
  );
}
