"use client";

import React from "react";
import { RefreshCw, ArrowLeft } from "lucide-react";
import { CompassOtterErrorShell } from "@/components/error-pages/compass-otter-error-shell";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: 0, backgroundColor: "#FFFFFF" }}>
        <CompassOtterErrorShell
          code="500"
          brandName="MasterHRMS"
          brandHref="/"
          topActionLabel="Home"
          topActionHref="/"
          headline="Uh-oh! The app hit rough waters"
          subcopy={
            error?.digest
              ? `A critical rendering error occurred (Ref: ${error.digest}). Let's reload and steer you back safely.`
              : "A critical rendering error occurred. Let's reload and steer you back to familiar waters."
          }
          primaryLabel="Try Again"
          onPrimaryClick={() => reset()}
          primaryIcon={<RefreshCw className="h-[15px] w-[15px]" />}
          secondaryAction={
            <a
              href="/"
              className="inline-flex h-[46px] items-center justify-center gap-2 rounded-[12px] border border-[#2A2012]/15 bg-white/80 px-4 text-[14px] font-semibold text-[#2A2012] no-underline backdrop-blur-md transition-all hover:bg-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Return Home</span>
            </a>
          }
        />
      </body>
    </html>
  );
}
