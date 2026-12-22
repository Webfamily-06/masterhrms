"use client";

import { ReactNode } from "react";
import { Link, useRouterState } from "@/lib/router-compat";
import { Lock, ArrowRight, ShieldAlert, CheckCircle2, AlertCircle, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCurrentProfile } from "@/lib/session";
import { isSuperAdminUser, isWorkspaceAdminUser } from "@/lib/permissions";
import { useNavigationResolver, ROUTE_ENTITLEMENT_MAP } from "@/lib/navigation-resolver";
import { useWorkspaceSubscription } from "@/hooks/use-workspace-subscription";

type PlanTier = "free" | "starter" | "growth" | "enterprise";

interface PlanGuardProps {
  requiredPlan?: PlanTier;
  currentPlan?: string;
  addonKey?: string;
  moduleName: string;
  featureDesc?: string;
  limitReached?: boolean;
  limitMessage?: string;
  children: ReactNode;
}

const PLAN_HIERARCHY: Record<string, number> = {
  free: 0,
  starter: 1,
  growth: 2,
  enterprise: 3,
};

export function PlanGuard({
  requiredPlan = "starter",
  currentPlan: explicitCurrentPlan,
  addonKey,
  moduleName,
  featureDesc = "Upgrade your workspace plan to unlock this enterprise module with unlimited capacity, automation, and real-time syncing.",
  limitReached = false,
  limitMessage,
  children,
}: PlanGuardProps) {
  const { data: profile } = useCurrentProfile();
  const { isEntitled } = useNavigationResolver();

  // Safe router pathname inspection
  let currentPath = "";
  try {
    currentPath = useRouterState({ select: (r) => r.location.pathname });
  } catch {
    if (typeof window !== "undefined") {
      currentPath = window.location.pathname;
    }
  }

  // 0. Always invoke hooks unconditionally before any early returns
  const tenantId = profile?.tenant_id;
  const { data: subscription } = useWorkspaceSubscription({
    tenantId,
    enabled: !!tenantId && !explicitCurrentPlan,
  });

  // 1. Super Admin bypass (Super Admins are entitled to all modules)
  const isSuperAdmin = Boolean(
    profile?.roles?.includes("super_admin") ||
    profile?.roles?.includes("platform_admin")
  );
  if (isSuperAdmin && !limitReached) {
    return <>{children}</>;
  }

  // 2. Addon Entitlement Check:
  // If the tenant holds an active entitlement for this addon (installed, purchased, or included),
  // they are fully authorized to access the module regardless of their base subscription tier!
  const effectiveAddonKey = addonKey || ROUTE_ENTITLEMENT_MAP[currentPath];
  if (effectiveAddonKey && isEntitled(effectiveAddonKey) && !limitReached) {
    return <>{children}</>;
  }

  // Fallback module name alias checks against known catalog slugs
  const normalizedModule = (moduleName || "").toLowerCase();
  if (normalizedModule.includes("google") && isEntitled("google-workspace-integration") && !limitReached) {
    return <>{children}</>;
  }
  if (normalizedModule.includes("tally") && isEntitled("tally-importer") && !limitReached) {
    return <>{children}</>;
  }
  if (normalizedModule.includes("ocr") && isEntitled("ai-ocr") && !limitReached) {
    return <>{children}</>;
  }

  // 3. Resolve Current Subscription Plan Tier if not explicitly passed

  const rawPlan = explicitCurrentPlan || subscription?.planName || subscription?.planId || "starter";
  let normCurrent = "starter";
  const lowerRaw = String(rawPlan).toLowerCase();
  if (lowerRaw.includes("enterprise") || lowerRaw.includes("sovereign")) {
    normCurrent = "enterprise";
  } else if (lowerRaw.includes("growth")) {
    normCurrent = "growth";
  } else if (lowerRaw.includes("starter")) {
    normCurrent = "starter";
  } else if (lowerRaw.includes("free")) {
    normCurrent = "free";
  }

  const normRequired = requiredPlan.toLowerCase();
  const currentLevel = PLAN_HIERARCHY[normCurrent] ?? 1;
  const requiredLevel = PLAN_HIERARCHY[normRequired] ?? 1;

  const isLocked = currentLevel < requiredLevel || limitReached;

  if (!isLocked) {
    return <>{children}</>;
  }

  const canManageMarketplace =
    !currentPath.startsWith("/me") && (isSuperAdminUser(profile) || isWorkspaceAdminUser(profile));

  return (
    <div className="relative rounded-[20px] overflow-hidden border border-border bg-card p-6 md:p-10 text-center space-y-6 max-w-3xl mx-auto my-8">
      {/* Lock Icon */}
      <div className="size-14 rounded-lg bg-primary/10 text-primary border border-primary/25 grid place-items-center mx-auto">
        {limitReached ? (
          <ShieldAlert className="size-7 text-amber-500" />
        ) : (
          <Lock className="size-7 text-primary" />
        )}
      </div>

      {/* Text */}
      <div className="space-y-2 max-w-xl mx-auto">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          {requiredPlan.toUpperCase()} Tier Required
        </p>
        <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
          {limitReached
            ? limitMessage || `${moduleName} Limit Reached`
            : `Unlock ${moduleName}`}
        </h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {canManageMarketplace
            ? featureDesc
            : "Contact your HR or Workspace Administrator to enable this add-on."}
        </p>
      </div>

      {/* Perks List (flattened list inside card) */}
      <div className="grid sm:grid-cols-2 gap-2.5 max-w-md mx-auto text-left text-xs text-muted-foreground pt-2">
        <div className="flex items-center gap-2 py-1">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" /> Unlimited Transactions &amp; Logs
        </div>
        <div className="flex items-center gap-2 py-1">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" /> Multi-User Team Roles
        </div>
        <div className="flex items-center gap-2 py-1">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" /> Marketplace Add-ons
        </div>
        <div className="flex items-center gap-2 py-1">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" /> 24/7 Priority Support
        </div>
      </div>

      {/* Actions */}
      <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
        {canManageMarketplace ? (
          <>
            <Button
              size="lg"
              asChild
              className="font-semibold gap-2 bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Link to="/subscription">
                Upgrade Workspace Plan <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button variant="outline" size="lg" asChild>
              <Link to="/tenant/addon">Explore Addons Marketplace</Link>
            </Button>
          </>
        ) : (
          <div className="inline-flex items-center justify-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300">
            <Info className="size-4 shrink-0" />
            <span>Contact your HR or Workspace Administrator to enable this add-on</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function PlanLimitBar({
  used,
  limit,
  label = "Plan Usage",
}: {
  used: number;
  limit: number;
  label?: string;
}) {
  const percent = Math.min(Math.round((used / limit) * 100), 100);
  const isNearLimit = percent >= 80;

  return (
    <div className="space-y-1.5 p-3 rounded-xl border bg-card text-xs">
      <div className="flex items-center justify-between font-semibold">
        <span>{label}</span>
        <span className="font-mono">
          {used} / {limit === 999999 ? "∞" : limit}
        </span>
      </div>
      <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-500 ${
            percent >= 90 ? "bg-red-500" : isNearLimit ? "bg-amber-500" : "bg-primary"
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {isNearLimit && limit !== 999999 && (
        <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1">
          <AlertCircle className="size-3 inline-block shrink-0 text-amber-500" />
          <span>Approaching plan capacity limit.</span>{" "}
          <Link to="/subscription" className="underline font-bold">
            Upgrade Plan
          </Link>
        </p>
      )}
    </div>
  );
}
