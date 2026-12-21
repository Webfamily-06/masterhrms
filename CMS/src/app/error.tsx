"use client";

import React, { useEffect } from "react";
import { ServerErrorView } from "@/components/error-pages/server-error-view";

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
