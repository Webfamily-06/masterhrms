"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { FileText, Receipt } from "lucide-react";
import { TenantSystemSettingsConsole } from "@/components/settings/tenant-system-settings-console";
import { TenantTabLoader } from "../../_shared/use-tenant-tab";

const InvoiceTemplatesTab = dynamic(() => import("./invoice-templates-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Invoice & Receipt Templates..." />,
});

export default function SettingsPoliciesTab() {
  const searchParams = useSearchParams();
  const initialSub =
    searchParams?.get("sub") === "invoice-templates" ||
    searchParams?.get("tab") === "invoice-templates"
      ? "invoice-templates"
      : "letters";

  const [sub, setSub] = useState<"letters" | "invoice-templates">(initialSub);

  useEffect(() => {
    const s = searchParams?.get("sub");
    const t = searchParams?.get("tab");
    if (s === "invoice-templates" || t === "invoice-templates") {
      setSub("invoice-templates");
    } else if (s === "letters") {
      setSub("letters");
    }
  }, [searchParams]);

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border/80 bg-muted/25 p-1">
        <button
          type="button"
          onClick={() => setSub("letters")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "letters"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileText className="h-3.5 w-3.5" /> HR Letter Policies (NOC / Experience / Joining)
        </button>
        <button
          type="button"
          onClick={() => setSub("invoice-templates")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "invoice-templates"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Receipt className="h-3.5 w-3.5" /> Invoice &amp; Receipt Templates
        </button>
      </div>

      {sub === "letters" ? (
        <TenantSystemSettingsConsole mode="hrm-setup" />
      ) : (
        <InvoiceTemplatesTab />
      )}
    </div>
  );
}
