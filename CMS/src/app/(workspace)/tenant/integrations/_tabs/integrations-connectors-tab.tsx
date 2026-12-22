"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Cloud, FolderKey } from "lucide-react";
import { TenantTabLoader } from "../../_shared/use-tenant-tab";

const FilesConnectorsTab = dynamic(() => import("./files-connectors-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading External Cloud Connectors..." />,
});
const FilesWebdavTab = dynamic(() => import("./files-webdav-tab"), {
  ssr: false,
  loading: () => <TenantTabLoader label="Loading WebDAV Access Tokens..." />,
});

export default function IntegrationsConnectorsTab() {
  const searchParams = useSearchParams();
  const initialSub = searchParams?.get("sub") === "webdav" ? "webdav" : "cloud";
  const [sub, setSub] = useState<"cloud" | "webdav">(initialSub);

  useEffect(() => {
    const s = searchParams?.get("sub");
    if (s === "webdav") setSub("webdav");
    else if (s === "cloud") setSub("cloud");
  }, [searchParams]);

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border/80 bg-muted/25 p-1">
        <button
          type="button"
          onClick={() => setSub("cloud")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "cloud"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Cloud className="h-3.5 w-3.5" /> External Cloud Drives (Google / OneDrive / Dropbox)
        </button>
        <button
          type="button"
          onClick={() => setSub("webdav")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "webdav"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <FolderKey className="h-3.5 w-3.5" /> WebDAV Mount Tokens
        </button>
      </div>

      {sub === "cloud" ? <FilesConnectorsTab /> : <FilesWebdavTab />}
    </div>
  );
}
