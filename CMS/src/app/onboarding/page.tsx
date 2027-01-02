"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Loader2 } from "lucide-react";

/**
 * Smart Server-State Entry Router for `/onboarding`.
 * Queries `GET /api/onboarding/state` and redirects directly to the tenant's
 * exact server-validated next required step (or `/tenant/dashboard` if completed).
 */
export default function OnboardingIndexRedirectPage() {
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
        if (res?.isCompleted) {
          router.replace("/tenant/dashboard");
          return;
        }
        const target =
          typeof res?.requiredRoute === "string" && res.requiredRoute.startsWith("/onboarding/")
            ? res.requiredRoute
            : "/onboarding/personal-profile";
        router.replace(target);
      } catch (err: any) {
        if (cancelled) return;
        if (err?.status === 401) {
          router.replace("/login");
        } else {
          router.replace("/onboarding/personal-profile");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="min-h-screen w-full grid place-items-center bg-slate-50 dark:bg-slate-950">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
        <h1 className="text-base font-semibold text-foreground">Loading your onboarding progress...</h1>
      </div>
    </div>
  );
}
