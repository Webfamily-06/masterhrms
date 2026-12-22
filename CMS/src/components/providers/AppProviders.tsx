"use client";

import dynamic from "next/dynamic";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode, useState } from "react";
import { Toaster } from "sonner";
import { IncomingCallProvider } from "@/context/incoming-call-context";
import { FormDraftAutosaveProvider } from "@/src/components/providers/FormDraftAutosaveProvider";
import { WorkspaceSettingsProvider } from "@/src/context/workspace-settings-context";

const FullScreenIncomingCall = dynamic(
  () => import("@/components/calling/full-screen-incoming-call").then((m) => m.FullScreenIncomingCall),
  { ssr: false }
);

const FloatingMiniCallWidget = dynamic(
  () => import("@/components/calling/floating-mini-call-widget").then((m) => m.FloatingMiniCallWidget),
  { ssr: false }
);

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 1,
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
          {children}
          <FullScreenIncomingCall />
          <FloatingMiniCallWidget />
          <FormDraftAutosaveProvider />
          <Toaster richColors position="top-right" />
        </IncomingCallProvider>
      </WorkspaceSettingsProvider>
    </QueryClientProvider>
  );
}
