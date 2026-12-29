"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { ShieldAlert, ShieldCheck, Monitor, KeyRound } from "lucide-react";
import { TenantTabLoader } from "../../_shared/use-tenant-tab";

const RoleGuardrailsTab = dynamic(() => import("../../roles/_tabs/role-guardrails-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Security Guardrails..." />,
});
const FileSecurityTab = dynamic(() => import("./file-security-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading File Quarantine & DLP..." />,
});
const SamlSsoTab = dynamic(() => import("./saml-sso-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Enterprise SAML 2.0 SSO..." />,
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

type SecuritySubTab = "guardrails" | "dlp" | "saml" | "health";

export default function SettingsSecurityTab() {
  const searchParams = useSearchParams();
  const subParam = searchParams?.get("sub") ?? "";
  const tabParam = searchParams?.get("tab") ?? "";
  const queryKey = `${subParam}|${tabParam}`;

  const urlSub: SecuritySubTab =
    subParam === "file-security" || subParam === "dlp" || tabParam === "dlp"
      ? "dlp"
      : subParam === "saml" || tabParam === "saml"
        ? "saml"
        : subParam === "health" || subParam === "retail" || tabParam === "retail"
          ? "health"
          : "guardrails";

  const [manualSelection, setManualSelection] = useState<{
    queryKey: string;
    sub: SecuritySubTab;
  } | null>(null);

  const sub: SecuritySubTab =
    manualSelection?.queryKey === queryKey ? manualSelection.sub : urlSub;
  const setSub = (next: SecuritySubTab) => setManualSelection({ queryKey, sub: next });

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border/80 bg-muted/25 p-1">
        <button
          type="button"
          onClick={() => setSub("guardrails")}
          className={`inline-flex items-center gap-1.5 rounded-md min-h-11 px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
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
          className={`inline-flex items-center gap-1.5 rounded-md min-h-11 px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "dlp"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <ShieldAlert className="h-3.5 w-3.5" /> File Security &amp; DLP
        </button>
        <button
          type="button"
          onClick={() => setSub("saml")}
          className={`inline-flex items-center gap-1.5 rounded-md min-h-11 px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "saml"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" /> Enterprise SAML 2.0 SSO
        </button>
        <button
          type="button"
          onClick={() => setSub("health")}
          className={`inline-flex items-center gap-1.5 rounded-md min-h-11 px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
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
      {sub === "saml" && <SamlSsoTab />}
      {sub === "health" && <RetailSettingsOperationsTab />}
    </div>
  );
}
