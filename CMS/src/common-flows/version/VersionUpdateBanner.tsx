"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const WEB_CLIENT_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "2.0.6";

interface VersionPolicyEval {
  decision: "latest" | "optional_update" | "version_deprecated" | "force_update" | "minimum_version_block";
  blocking: boolean;
  currentVersion: string;
  message: string;
  policy?: {
    latestVersion: string;
    minimumSupportedVersion: string;
    releaseNotes: string[];
    storeUrl: string;
    updateDeadline: string | null;
  };
}

/**
 * Monitors server-authoritative Web version policy and stale asset updates.
 * Uses sessionStorage guard so refreshing never creates an infinite reload loop.
 */
export function VersionUpdateBanner() {
  const [dismissed, setDismissed] = React.useState(false);
  const [refreshBlockedMsg, setRefreshBlockedMsg] = React.useState<string | null>(null);

  const { data } = useQuery<VersionPolicyEval | null>({
    queryKey: ["common-web-version-policy", WEB_CLIENT_VERSION],
    staleTime: 5 * 60 * 1000,
    refetchInterval: 10 * 60 * 1000,
    retry: false,
    queryFn: async () => {
      try {
        const res = await api.get("/v1/public/version-policy", {
          params: { platform: "web", currentVersion: WEB_CLIENT_VERSION },
        });
        return ((res as any)?.data || res || null) as VersionPolicyEval | null;
      } catch {
        // Safe fallback: never block active web users when version endpoint is transiently unreachable
        return null;
      }
    },
  });

  if (!data || data.decision === "latest") return null;
  if (!data.blocking && dismissed) return null;

  const handleHardRefresh = async () => {
    const targetVersion = data.policy?.latestVersion || "latest";
    const guardKey = `mhrms_web_refresh_${targetVersion}`;
    try {
      if (window.sessionStorage.getItem(guardKey) === "1") {
        setRefreshBlockedMsg(
          "A hard refresh already ran in this session. Press Ctrl+Shift+R (or Cmd+Shift+R) if your browser still serves cached assets."
        );
        return;
      }
      window.sessionStorage.setItem(guardKey, "1");
      if ("caches" in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      window.location.reload();
    } catch {
      window.location.reload();
    }
  };

  const isSevere = data.blocking || data.decision === "version_deprecated";

  return (
    <div className="mb-4" role="status" aria-live="polite">
      <Alert
        variant={isSevere ? "border-warning" : "ghost-info"}
        dismissible={!data.blocking}
        onDismiss={() => setDismissed(true)}
      >
        <i className="ph-duotone ph-arrows-clockwise text-lg" />
        <AlertTitle className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <span>
            {data.blocking
              ? "Web Application Update Required"
              : data.decision === "version_deprecated"
              ? "Web Version Deprecated"
              : "New Version Available"}
          </span>
          {data.policy?.latestVersion && (
            <Badge variant={isSevere ? "warning" : "info"} className="text-[10px]">
              v{data.policy.latestVersion}
            </Badge>
          )}
        </AlertTitle>
        <AlertDescription className="text-xs mt-1 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p>{refreshBlockedMsg || data.message}</p>
            {data.policy?.releaseNotes?.length ? (
              <p className="text-[11px] opacity-80 mt-0.5">
                Latest: {data.policy.releaseNotes[0]}
              </p>
            ) : null}
          </div>
          <Button size="xs" variant="primary" onClick={() => void handleHardRefresh()}>
            <i className="ph ph-arrows-clockwise mr-1" />
            Refresh &amp; Update
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}
