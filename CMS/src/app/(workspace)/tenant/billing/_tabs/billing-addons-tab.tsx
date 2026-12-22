"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Blocks, Layers } from "lucide-react";
import { TenantTabLoader } from "../../_shared/use-tenant-tab";

const AddonsStoreTab = dynamic(() => import("./billing-addons-store-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Add-on Marketplace..." />,
});
const CoreModulesTab = dynamic(() => import("./billing-core-modules-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading Core Modules..." />,
});

export default function BillingAddonsAndModulesTab() {
  const searchParams = useSearchParams();
  const initialView =
    searchParams?.get("view") === "modules" || searchParams?.get("tab") === "modules"
      ? "modules"
      : "addons";
  const [view, setView] = useState<"addons" | "modules">(initialView);

  useEffect(() => {
    const v = searchParams?.get("view");
    const t = searchParams?.get("tab");
    if (v === "modules" || t === "modules") setView("modules");
    else if (v === "addons") setView("addons");
  }, [searchParams]);

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-muted/25 p-1">
        <button
          type="button"
          onClick={() => setView("addons")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            view === "addons"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Blocks className="h-3.5 w-3.5" /> Add-on Marketplace
        </button>
        <button
          type="button"
          onClick={() => setView("modules")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            view === "modules"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Layers className="h-3.5 w-3.5" /> Core Modules (6)
        </button>
      </div>

      {view === "addons" ? <AddonsStoreTab /> : <CoreModulesTab />}
    </div>
  );
}
