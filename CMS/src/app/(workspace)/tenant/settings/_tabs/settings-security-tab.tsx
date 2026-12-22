"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { ShieldAlert, ShieldCheck, Monitor } from "lucide-react";
import { TenantTabLoader } from "../../_shared/use-tenant-tab";

const RoleGuardrailsTab = dynamic(() => import("../../roles/_tabs/role-guardrails-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Security Guardrails..." />,
});
const FileSecurityTab = dynamic(() => import("./file-security-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading File Quarantine & DLP..." />,
});
const RetailSettingsOperationsTab = dynamic(
  () =>
    import("@/components/settings/retail-settings-panels").then((m) => ({
      default: m.RetailSettingsOperationsTab,
    })),
  {
    ssr: false,
    loading: () => <TenantTabLoader label="Loading POS & System Health..." />,
  }
);

export default function SettingsSecurityTab() {
  const searchParams = useSearchParams();
  const initialSub =
    searchParams?.get("sub") === "file-security" || searchParams?.get("tab") === "dlp"
      ? "dlp"
      : searchParams?.get("sub") === "health" || searchParams?.get("tab") === "retail"
        ? "health"
        : "guardrails";

  const [sub, setSub] = useState<"guardrails" | "dlp" | "health">(initialSub);

  useEffect(() => {
    const s = searchParams?.get("sub");
    if (s === "file-security" || s === "dlp") setSub("dlp");
    else if (s === "health" || s === "retail") setSub("health");
  }, [searchParams]);

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border/80 bg-muted/25 p-1">
        <button
          type="button"
          onClick={() => setSub("guardrails")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "guardrails"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" /> Auth &amp; Approval Guardrails
        </button>
        <button
          type="button"
          onClick={() => setSub("dlp")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "dlp"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <ShieldAlert className="h-3.5 w-3.5" /> File Security &amp; DLP
        </button>
        <button
          type="button"
          onClick={() => setSub("health")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "health"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Monitor className="h-3.5 w-3.5" /> POS Terminals &amp; System Health
        </button>
      </div>

      {sub === "guardrails" && <RoleGuardrailsTab />}
      {sub === "dlp" && <FileSecurityTab />}
      {sub === "health" && <RetailSettingsOperationsTab />}
    </div>
  );
}
