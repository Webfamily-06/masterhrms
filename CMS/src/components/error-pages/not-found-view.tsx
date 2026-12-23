"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useCurrentProfile } from "@/lib/session";
import { getAuthToken, hasActiveAuthSession } from "@/lib/api";
import { resolveDefaultRoute, extractRolesFromToken } from "@/lib/auth-navigation";
import { isTenantWorkspaceHost } from "@/lib/platform-domain";
import { useTenantBranding } from "@/lib/useTenantBranding";
import { CompassOtterErrorShell } from "./compass-otter-error-shell";

export interface NotFoundViewProps {
  customTitle?: string;
  customMessage?: React.ReactNode;
}

export function NotFoundView({
  customTitle = "Uh-oh! This page is lost",
  customMessage,
}: NotFoundViewProps) {
  const { data: profile } = useCurrentProfile();
  const { branding } = useTenantBranding();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { targetHref, isAuth } = useMemo(() => {
    if (!mounted) {
      return { targetHref: "/", isAuth: false };
    }
    const token = typeof window !== "undefined" ? getAuthToken() : "";
    const { roles } = extractRolesFromToken(token);
    const activeRoles = profile?.roles?.length ? profile.roles : roles;
    const authenticated = (Boolean(profile) || hasActiveAuthSession()) && activeRoles.length > 0;
    const isTenant = typeof window !== "undefined" && isTenantWorkspaceHost();

    if (authenticated) {
      return { targetHref: resolveDefaultRoute(activeRoles), isAuth: true };
    }
    if (isTenant) {
      return { targetHref: "/auth", isAuth: false };
    }
    return { targetHref: "/", isAuth: false };
  }, [mounted, profile]);

  return (
    <CompassOtterErrorShell
      code="404"
      brandName={mounted && branding?.name ? branding.name : "MasterHRMS"}
      brandHref={targetHref}
      topActionLabel={isAuth ? "Dashboard" : "Sign in"}
      topActionHref={isAuth ? targetHref : "/auth"}
      headline={customTitle}
      subcopy={
        customMessage || "We'll steer you back to familiar waters — the page you requested doesn't exist or was moved."
      }
      primaryLabel={isAuth ? "Back to Dashboard" : "Take me home"}
      primaryHref={targetHref}
      primaryIcon={<ArrowLeft className="h-[15px] w-[15px]" strokeWidth={2.25} />}
    />
  );
}
