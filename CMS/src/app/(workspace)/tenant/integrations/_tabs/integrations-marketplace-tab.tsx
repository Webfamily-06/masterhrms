"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Plug, Fingerprint } from "lucide-react";
import { TenantTabLoader } from "../../_shared/use-tenant-tab";

const TenantIntegrationsStudio = dynamic(
  () =>
    import("@/components/integrations/TenantIntegrationsStudio").then((m) => ({
      default: m.TenantIntegrationsStudio,
    })),
  {
    ssr: false,
    loading: () => <TenantTabLoader label="Loading Integrations Marketplace..." />,
  }
);

const BiometricSyncConsole = dynamic(
  () => import("@/components/biometric/biometric-sync-console"),
  {
    ssr: false,
    loading: () => <TenantTabLoader label="Loading Biometric Cloud Sync..." />,
  }
);

export default function IntegrationsMarketplaceTab() {
  const searchParams = useSearchParams();
  const initialSub = searchParams?.get("sub") === "biometric" ? "biometric" : "apps";
  const [sub, setSub] = useState<"apps" | "biometric">(initialSub);

  useEffect(() => {
    const s = searchParams?.get("sub");
    if (s === "biometric") setSub("biometric");
    else if (s === "apps") setSub("apps");
  }, [searchParams]);

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border/80 bg-muted/25 p-1">
        <button
          type="button"
          onClick={() => setSub("apps")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "apps"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Plug className="h-3.5 w-3.5" /> Connected Apps &amp; OAuth Marketplace
        </button>
        <button
          type="button"
          onClick={() => setSub("biometric")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "biometric"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Fingerprint className="h-3.5 w-3.5" /> Biometric Cloud Sync
        </button>
      </div>

      {sub === "apps" ? <TenantIntegrationsStudio /> : <BiometricSyncConsole />}
    </div>
  );
}
