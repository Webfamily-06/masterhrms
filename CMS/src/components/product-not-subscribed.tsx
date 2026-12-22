"use client";

import React from "react";
import { Link, useRouterState } from "@/lib/router-compat";
import { ShieldAlert, ArrowLeft, CreditCard, Sparkles, ShoppingCart, Target, Landmark, Users, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCurrentProfile } from "@/lib/session";
import { isSuperAdminUser, isWorkspaceAdminUser, isHrAdminUser } from "@/lib/permissions";

interface ProductNotSubscribedProps {
  productName: string;
  moduleKey: string;
  description?: string;
}

const PRODUCT_ICONS: Record<string, React.ElementType> = {
  crm: Target,
  pos: ShoppingCart,
  finance: Landmark,
  hrms: Users,
};

export function ProductNotSubscribed({
  productName,
  moduleKey,
  description,
}: ProductNotSubscribedProps) {
  const { data: profile } = useCurrentProfile();
  let currentPath = "";
  try {
    currentPath = useRouterState({ select: (r) => r.location.pathname });
  } catch {
    if (typeof window !== "undefined") {
      currentPath = window.location.pathname;
    }
  }

  const isEmployeePortal = currentPath.startsWith("/me");
  const isWsAdmin = isSuperAdminUser(profile) || isWorkspaceAdminUser(profile);
  const canManageSubscription = !isEmployeePortal && isWsAdmin;
  const dashboardRoute = isEmployeePortal
    ? "/me/dashboard"
    : isWsAdmin
      ? "/tenant/dashboard"
      : isHrAdminUser(profile)
        ? "/hr/dashboard"
        : "/me/dashboard";

  const Icon = PRODUCT_ICONS[moduleKey.toLowerCase()] || ShieldAlert;

  return (
    <div className="min-h-[75vh] flex flex-col items-center justify-center p-6 text-center animate-in fade-in zoom-in-95 duration-200">
      <div className="relative mb-6">
        <div className="w-24 h-24 rounded-3xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shadow-xl shadow-amber-500/5">
          <Icon className="w-12 h-12 stroke-[1.75]" />
        </div>
        <div className="absolute -bottom-2 -right-2 w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-500 shadow-md">
          <Sparkles className="w-4 h-4" />
        </div>
      </div>

      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-semibold mb-3 border border-amber-500/20">
        <span>License Entitlement Required</span>
      </div>

      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 sm:text-4xl mb-3">
        Product Not Subscribed
      </h1>

      <p className="text-base text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-2 leading-relaxed">
        Your workspace does not have an active subscription for <strong className="text-slate-800 dark:text-slate-200">{productName}</strong>.
      </p>

      <p className="text-sm text-slate-500 dark:text-slate-500 max-w-md mx-auto mb-6 leading-relaxed">
        {canManageSubscription
          ? description || "To unlock this product suite and enable its specialized dashboards, workflows, and APIs, please contact your workspace administrator or upgrade your subscription."
          : "Contact your HR or Workspace Administrator to enable this add-on."}
      </p>

      <div className="mb-8 p-3.5 rounded-xl bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 text-xs text-left max-w-sm w-full space-y-1.5 shadow-sm">
        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
          <span className="font-medium">Product Boundary:</span>
          <Badge variant="outline" className="text-xs font-medium bg-slate-200/50 dark:bg-slate-800">
            {productName}
          </Badge>
        </div>
        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
          <span className="font-medium">Module Identifier:</span>
          <code className="font-mono text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
            product_{moduleKey}
          </code>
        </div>
        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
          <span className="font-medium">Status:</span>
          <Badge variant="outline" className="text-[10px] font-semibold border-amber-500/30 text-amber-600 dark:text-amber-400 bg-amber-500/10">
            UNSUBSCRIBED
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
        {canManageSubscription ? (
          <Button asChild size="sm" className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground">
            <Link to="/subscription">
              <CreditCard className="w-4 h-4" />
              View Subscription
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
