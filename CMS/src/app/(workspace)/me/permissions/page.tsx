"use client";

import * as React from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  queryWebPermission,
  requestWebPermission,
  type WebPermissionId,
  type WebPermissionResult,
} from "@/common-flows/permissions/browser-permissions";

const PERM_LIST: Array<{ id: WebPermissionId; label: string; icon: string; purpose: string }> = [
  { id: "notifications", label: "Browser Notifications", icon: "ph-duotone ph-bell-ringing", purpose: "Receive realtime HR announcements, chat alerts, and maintenance advisories." },
  { id: "camera", label: "Camera Access", icon: "ph-duotone ph-camera", purpose: "Used for smart selfie attendance and team video calls." },
  { id: "microphone", label: "Microphone Access", icon: "ph-duotone ph-microphone", purpose: "Used for audio/video meetings and voice notes in chat." },
  { id: "location", label: "Location / Geolocation", icon: "ph-duotone ph-map-pin", purpose: "Used for geofenced attendance verification when punching in on web." },
  { id: "gallery", label: "Photo Gallery / Library", icon: "ph-duotone ph-images", purpose: "Mobile-only runtime permission (Web uses browser file picker directly)." },
  { id: "biometrics", label: "Biometric Unlock (Face ID / Fingerprint)", icon: "ph-duotone ph-fingerprint", purpose: "Mobile-only hardware capability supported on Android & iOS apps." },
];

export default function WebPermissionsPage() {
  const [states, setStates] = React.useState<Record<string, WebPermissionResult>>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const refreshAll = React.useCallback(async () => {
    const entries = await Promise.all(
      PERM_LIST.map(async (p) => [p.id, await queryWebPermission(p.id)] as const)
    );
    setStates(Object.fromEntries(entries));
  }, []);

  React.useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleRequest = async (id: WebPermissionId) => {
    setBusyId(id);
    try {
      const next = await requestWebPermission(id);
      setStates((prev) => ({ ...prev, [id]: next }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Browser & Device Permissions"
        description="Manage browser permissions used by Master HRMS. Native-only mobile permissions are clearly marked rather than simulated."
        actions={
          <Button size="sm" variant="outline" onClick={() => void refreshAll()}>
            <i className="ph ph-arrows-clockwise mr-1.5" />
            Refresh Status
          </Button>
        }
      />

      <Alert variant="ghost-info">
        <i className="ph-duotone ph-shield-check text-lg" />
        <AlertTitle>Need to unblock a denied browser permission?</AlertTitle>
        <AlertDescription className="text-xs">
          Browsers do not allow websites to open OS settings automatically. Click the padlock or site-settings icon in your browser address bar, change the permission to Allow, and click Refresh Status above.
        </AlertDescription>
      </Alert>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PERM_LIST.map((p) => {
          const st = states[p.id];
          const state = st?.state || "prompt";
          return (
            <Card key={p.id} className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <i className={`${p.icon} text-xl`} />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">{p.label}</span>
                      <Badge
                        variant={
                          state === "granted"
                            ? "success"
                            : state === "denied"
                            ? "destructive"
                            : state === "unsupported"
                            ? "secondary"
                            : "warning"
                        }
                        className="text-[10px] uppercase"
                      >
                        {state}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{p.purpose}</p>
                    {st?.detail && <p className="text-[11px] text-foreground/80">{st.detail}</p>}
                    {st?.settingsHint && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">{st.settingsHint}</p>
                    )}
                  </div>
                </div>
                {state !== "unsupported" && state !== "granted" && (
                  <Button
                    size="xs"
                    variant="primary"
                    disabled={busyId === p.id}
                    onClick={() => void handleRequest(p.id)}
                  >
                    {busyId === p.id ? "Checking..." : state === "denied" ? "Retry" : "Allow"}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
