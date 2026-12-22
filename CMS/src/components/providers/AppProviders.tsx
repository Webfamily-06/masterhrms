"use client";

import dynamic from "next/dynamic";
import NextTopLoader from "nextjs-toploader";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode, useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { ApiError } from "@/lib/api";
import { IncomingCallProvider } from "@/context/incoming-call-context";
import { FormDraftAutosaveProvider } from "@/src/components/providers/FormDraftAutosaveProvider";
import { GlobalConfirmDialogHost } from "@/src/components/providers/GlobalConfirmDialogHost";
import { WorkspaceSettingsProvider } from "@/src/context/workspace-settings-context";
import { SessionExpiredModal } from "@/components/system-states/session-expired-modal";
import { OfflineBanner } from "@/components/system-states/offline-banner";

const FullScreenIncomingCall = dynamic(
  () => import("@/components/calling/full-screen-incoming-call").then((m) => m.FullScreenIncomingCall),
  { ssr: false }
);

const FloatingMiniCallWidget = dynamic(
  () => import("@/components/calling/floating-mini-call-widget").then((m) => m.FloatingMiniCallWidget),
  { ssr: false }
);

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 409, 422, 429]);

function GlobalApiEventListeners() {
  useEffect(() => {
    let lastRateLimitToastAt = 0;
    let lastForbiddenToastAt = 0;

    const onRateLimited = (ev: Event) => {
      const now = Date.now();
      if (now - lastRateLimitToastAt < 4000) return;
      lastRateLimitToastAt = now;
      const detail = (ev as CustomEvent)?.detail;
      toast.warning(detail?.message || "Too many requests. Please pause briefly and try again.", {
        id: "global-rate-limit",
      });
    };

    const onForbidden = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      const msg = String(detail?.message || "");
      if (msg.toLowerCase().includes("alumni")) return;
      const now = Date.now();
      if (now - lastForbiddenToastAt < 4000) return;
      lastForbiddenToastAt = now;
      toast.error(msg || "Access denied: you do not have permission for this action.", {
        id: "global-forbidden",
      });
    };

    window.addEventListener("api:rate-limited", onRateLimited);
    window.addEventListener("auth:forbidden", onForbidden);
    return () => {
      window.removeEventListener("api:rate-limited", onRateLimited);
      window.removeEventListener("auth:forbidden", onForbidden);
    };
  }, []);

  return null;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            gcTime: 5 * 60 * 1000,
            retry: (failureCount, error) => {
              if (failureCount >= 1) return false;
              const status = error instanceof ApiError ? error.status : (error as any)?.status;
              if (typeof status === "number" && NON_RETRYABLE_STATUSES.has(status)) {
                return false;
              }
              return true;
            },
            refetchOnWindowFocus: false,
            refetchIntervalInBackground: false,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <WorkspaceSettingsProvider>
        <IncomingCallProvider>
          <NextTopLoader color="var(--primary, #7367F0)" height={3} showSpinner={false} />
          <OfflineBanner />
          {children}
          <SessionExpiredModal />
          <GlobalConfirmDialogHost />
          <GlobalApiEventListeners />
          <FullScreenIncomingCall />
          <FloatingMiniCallWidget />
          <FormDraftAutosaveProvider />
          <Toaster richColors position="top-right" />
        </IncomingCallProvider>
      </WorkspaceSettingsProvider>
    </QueryClientProvider>
  );
}
