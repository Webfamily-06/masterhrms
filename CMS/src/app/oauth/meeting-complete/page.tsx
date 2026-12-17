"use client";

import React, { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  createMeetingOAuthResult,
  publishMeetingOAuthResult,
} from "@/lib/meeting-oauth-bridge";

const PROVIDER_DISPLAY: Record<string, string> = {
  "zoom-meeting": "Zoom Meeting",
  "zoho-meeting": "Zoho Meeting",
  "microsoft-teams": "Microsoft Teams",
  "google-meet": "Google Meet",
};

function MeetingOAuthCompleteContent() {
  const searchParams = useSearchParams();
  const provider = searchParams.get("productivity_oauth") || "";
  const status = searchParams.get("oauth_status") === "connected" ? "connected" : "error";
  const email = searchParams.get("email") || "";
  const errorMsg = searchParams.get("oauth_error") || "";
  const label = PROVIDER_DISPLAY[provider] || "Meeting Add-on";

  useEffect(() => {
    const payload = createMeetingOAuthResult({
      status,
      provider: provider || undefined,
      email: email || undefined,
      error: status === "error" ? errorMsg || `${label} authorization failed` : undefined,
    });
    publishMeetingOAuthResult(payload);

    try {
      window.opener?.focus?.();
    } catch {}

    if (status === "connected") {
      const timer = window.setTimeout(() => {
        try {
          window.close();
        } catch {}
      }, 450);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [status, provider, email, errorMsg, label]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6 font-sans">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-lg text-center space-y-4">
        <div
          className={`mx-auto size-12 rounded-2xl flex items-center justify-center ${
            status === "connected"
              ? "bg-emerald-500/15 text-emerald-600"
              : "bg-rose-500/15 text-rose-600"
          }`}
        >
          {status === "connected" ? (
            <CheckCircle2 className="size-6" />
          ) : (
            <AlertCircle className="size-6" />
          )}
        </div>

        <div className="space-y-1.5">
          <h1 className="text-base font-bold text-foreground">
            {status === "connected"
              ? `${label} Connected!`
              : `${label} Connection Failed`}
          </h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {status === "connected"
              ? email
                ? `Signed in as ${email}. Returning to MasterHRMS so you can schedule immediately.`
                : "Authorization complete. Returning to MasterHRMS automatically."
              : errorMsg || "Unable to complete sign-in. Close this tab and try again."}
          </p>
        </div>

        <Button
          type="button"
          variant={status === "connected" ? "primary" : "outline"}
          size="sm"
          className="gap-1.5"
          onClick={() => {
            try {
              window.opener?.focus?.();
              window.close();
            } catch {}
          }}
        >
          <X className="size-3.5" />
          Return to MasterHRMS
        </Button>
      </div>
    </div>
  );
}

export default function MeetingOAuthCompletePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-xs text-muted-foreground">
          Completing authorization...
        </div>
      }
    >
      <MeetingOAuthCompleteContent />
    </Suspense>
  );
}
