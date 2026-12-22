"use client";

import React, { useEffect } from "react";
import dynamic from "next/dynamic";

// Lazy-load the full interactive error view (and its three.js scene) so route error boundaries add ~0 KB to healthy pages
const ServerErrorView = dynamic(
  () => import("@/components/error-pages/server-error-view").then((m) => m.ServerErrorView),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-screen flex items-center justify-center bg-background p-6 text-center">
        <div className="space-y-2 max-w-sm">
          <h1 className="text-lg font-bold text-foreground">Something went off course</h1>
          <p className="text-xs text-muted-foreground">Loading recovery screen...</p>
        </div>
      </div>
    ),
  }
);

export default function AppSegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error("[MasterHRMS Route ErrorBoundary]:", error);
    }
  }, [error]);

  return (
    <ServerErrorView
      error={error}
      reset={reset}
      customTitle="Uh-oh! Something went off course"
      customMessage="An unexpected error interrupted this page. Try recovering below or return to your dashboard."
    />
  );
}
