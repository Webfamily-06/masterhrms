"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Loader2 } from "lucide-react";

/**
 * `/onboarding/tour` — ensures mandatory initialization is complete,
 * marks the guided tour in_progress, and launches the interactive tour on `/tenant/dashboard?tour=1`.
 */
export default function OnboardingTourEntryPage() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/onboarding/state");
        if (cancelled) return;
        if (!res?.canOnboard) {
          router.replace("/me/dashboard");
          return;
        }
        if (res?.status !== "INITIALIZED" && res?.status !== "COMPLETED") {
          router.replace(res?.requiredRoute || "/onboarding/personal-profile");
          return;
        }
        if (res?.status === "INITIALIZED") {
          await api.post("/onboarding/welcome-action", { action: "start_tour" });
        } else {
          await api.put("/onboarding/tour", { status: "in_progress", currentStep: 0 });
        }
        window.location.href = "/tenant/dashboard?tour=1";
      } catch (err: any) {
        if (cancelled) return;
        router.replace(err?.status === 401 ? "/login" : "/tenant/dashboard?tour=1");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="min-h-screen grid place-items-center bg-slate-50 dark:bg-slate-950">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="size-7 animate-spin text-primary" />
        <p className="text-sm font-semibold text-muted-foreground">Launching your Guided Product Tour...</p>
      </div>
    </div>
  );
}
