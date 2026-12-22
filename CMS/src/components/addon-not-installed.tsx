"use client";

import React from "react";
import { Link, useRouterState } from "@/lib/router-compat";
import { ShoppingBag, ArrowLeft, Store, Sparkles, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { useCurrentProfile } from "@/lib/session";
import { isSuperAdminUser, isWorkspaceAdminUser, isHrAdminUser } from "@/lib/permissions";

interface AddonNotInstalledProps {
  addonName: string;
  addonSlug: string;
  category?: string;
  description?: string;
}

export function AddonNotInstalled({
  addonName,
  addonSlug,
  category = "E-Commerce",
  description,
}: AddonNotInstalledProps) {
  const { data: profile } = useCurrentProfile();
  let currentPath = "";
  try {
    currentPath = useRouterState({ select: (r) => r.location.pathname });
  } catch {
    if (typeof window !== "undefined") {
      currentPath = window.location.pathname;
    }
  }

  const isSuper = isSuperAdminUser(profile);
  const isWsAdmin = isWorkspaceAdminUser(profile);
  const isHr = isHrAdminUser(profile);
  const isEmployeePortal = currentPath.startsWith("/me");
  const canOpenMarketplace = !isEmployeePortal && (isSuper || isWsAdmin);
  const dashboardRoute = isEmployeePortal
    ? "/me/dashboard"
    : isWsAdmin
      ? "/tenant/dashboard"
      : isHr
        ? "/hr/dashboard"
        : "/me/dashboard";

  return (
    <div className="min-h-[75vh] flex flex-col items-center justify-center p-6 text-center animate-in fade-in zoom-in-95 duration-200">
      <div className="relative mb-6">
        <div className="w-24 h-24 rounded-3xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shadow-xl shadow-amber-500/5">
          <ShoppingBag className="w-12 h-12 stroke-[1.75]" />
        </div>
        <div className="absolute -bottom-2 -right-2 w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-500 shadow-md">
          <Sparkles className="w-4 h-4" />
        </div>
      </div>

      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-semibold mb-3 border border-amber-500/20">
        <span>Add-on Not Enabled</span>
      </div>

      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 sm:text-4xl mb-3">
        {addonName} Not Enabled
      </h1>

      <p className="text-base text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-2 leading-relaxed">
        Your workspace does not have an active installation of <strong className="text-slate-800 dark:text-slate-200">{addonName}</strong>.
      </p>

      <p className="text-sm text-slate-500 dark:text-slate-500 max-w-md mx-auto mb-6 leading-relaxed">
        {canOpenMarketplace
          ? description || "To enable this add-on and access its real-time synchronization, configuration, and dashboards, please install it from the Add-ons Marketplace."
          : "Contact your HR or Workspace Administrator to enable this add-on."}
      </p>

      <div className="mb-8 p-3.5 rounded-xl bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 text-xs text-left max-w-sm w-full space-y-2 shadow-sm">
        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
          <span className="font-medium">Add-on Module:</span>
          <Badge variant="outline" className="text-xs font-medium bg-slate-200/50 dark:bg-slate-800">
            {addonName}
          </Badge>
        </div>
        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
          <span className="font-medium">Category:</span>
          <Badge variant="outline" className="text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20">
            {category}
          </Badge>
        </div>
        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
          <span className="font-medium">Identifier:</span>
          <code className="font-mono text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
            {addonSlug}
          </code>
        </div>
        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
          <span className="font-medium">Installation Status:</span>
          <Badge variant="outline" className="text-[10px] font-semibold border-amber-500/30 text-amber-600 dark:text-amber-400 bg-amber-500/10">
            NOT INSTALLED / DISABLED
          </Badge>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild variant="outline" size="sm" className="gap-2">
          <Link to={dashboardRoute}>
            <ArrowLeft className="w-4 h-4" />
            Return to Dashboard
          </Link>
        </Button>
        {canOpenMarketplace ? (
          <Button asChild size="sm" className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm">
            <Link to="/tenant/addon">
              <Store className="w-4 h-4" />
              Open Add-ons Marketplace
            </Link>
          </Button>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-800 dark:text-amber-300">
            <Info className="w-4 h-4 shrink-0" />
            <span>Contact your HR or Workspace Administrator to enable this add-on</span>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Inline add-on lock banner safe for both Employee Self-Service (/me/*) and Admin routes.
 * Never renders a dead /tenant/addon link to employees or non-admin roles.
 */
export function AddonLockedBanner({
  addonSlug,
  addonLabel,
}: {
  addonSlug: string;
  addonLabel?: string;
}) {
  const { data: profile } = useCurrentProfile();
  let currentPath = "";
  try {
    currentPath = useRouterState({ select: (r) => r.location.pathname });
  } catch {
    if (typeof window !== "undefined") {
      currentPath = window.location.pathname;
    }
  }

  const canOpenMarketplace =
    !currentPath.startsWith("/me") && (isSuperAdminUser(profile) || isWorkspaceAdminUser(profile));

  return (
    <Alert variant="warning">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span>
          The <code>{addonSlug}</code>{addonLabel ? ` (${addonLabel})` : ""} add-on is not enabled for your organization yet.
          {!canOpenMarketplace && " Contact your HR or Workspace Administrator to enable this add-on."}
        </span>
        {canOpenMarketplace && (
          <Link to="/tenant/addon">
            <Button size="sm" variant="primary">Open Marketplace</Button>
          </Link>
        )}
      </div>
    </Alert>
  );
}
