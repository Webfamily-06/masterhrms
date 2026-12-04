"use client";

import React from "react";
import { Link } from "@/lib/router-compat";
import {
  ArrowLeft,
  Compass,
  CreditCard,
  HelpCircle,
  Kanban,
  Landmark,
  Layers,
  Lock,
  Power,
  ShieldAlert,
  ShoppingCart,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCurrentProfile } from "@/lib/session";
import { isSuperAdminUser, isWorkspaceAdminUser } from "@/lib/permissions";
import {
  getCoreModuleDefinition,
  resolveCoreModuleKey,
  type CoreModuleKey,
  type ResolvedCoreModuleState,
} from "@/lib/core-modules";

const MODULE_ICONS: Record<string, React.ElementType> = {
  hrms: Users,
  crm: Compass,
  projects: Kanban,
  commerce: ShoppingCart,
  finance: Landmark,
  support: HelpCircle,
};

interface CoreModuleLockedViewProps {
  moduleKey: CoreModuleKey | string;
  state?: ResolvedCoreModuleState | null;
  reason?: string;
}

export function CoreModuleLockedView({
  moduleKey,
  state,
  reason,
}: CoreModuleLockedViewProps) {
  const { data: profile } = useCurrentProfile();
  const resolvedKey = resolveCoreModuleKey(moduleKey) || "hrms";
  const def = getCoreModuleDefinition(resolvedKey);
  const Icon = MODULE_ICONS[resolvedKey] || ShieldAlert;
  const isAdmin = isSuperAdminUser(profile) || isWorkspaceAdminUser(profile);

  const source = state?.source || "locked_unpurchased";
  const isSuperLocked = source === "disabled_by_superadmin";
  const isTenantPaused = source === "disabled_by_tenant";

  const title = isSuperLocked
    ? `${def?.name || "Core Module"} Disabled by Platform Admin`
    : isTenantPaused
    ? `${def?.name || "Core Module"} Is Paused`
    : `${def?.name || "Core Module"} Requires Activation`;

  const subtitle =
    reason ||
    (isSuperLocked
      ? "The Platform Super Administrator has disabled this Core Application Module for your organization. Contact platform support to restore access."
      : isTenantPaused
      ? "Your Workspace Administrator has turned off this Core Application Module. Re-enable it in Core Modules to restore access."
      : "This Core Application Module is not yet unlocked for your workspace. Purchase or activate it under Core Modules.");

  return (
    <div
      className="min-h-[72vh] flex flex-col items-center justify-center p-6 text-center"
      data-testid={`core-module-locked-${resolvedKey}`}
    >
      <div className="mb-5">
        <div
          className={`w-20 h-20 rounded-2xl border flex items-center justify-center shadow-sm ${
            isSuperLocked
              ? "bg-rose-500/10 border-rose-500/25 text-rose-600"
              : isTenantPaused
              ? "bg-slate-500/10 border-border text-muted-foreground"
              : "bg-amber-500/10 border-amber-500/25 text-amber-600"
          }`}
        >
          <Icon className="w-10 h-10 stroke-[1.75]" />
        </div>
      </div>

      <Badge
        variant={isSuperLocked ? "destructive" : isTenantPaused ? "secondary" : "warning"}
        className="mb-3 text-[11px]"
      >
        {isSuperLocked
          ? "Platform Policy Lock"
          : isTenantPaused
          ? "Module Disabled in Workspace"
          : "Purchase / Plan Required"}
      </Badge>

      <h1 className="text-2xl font-bold tracking-tight text-foreground mb-2">{title}</h1>
      <p className="text-sm text-muted-foreground max-w-md mx-auto mb-6 leading-relaxed">
        {subtitle}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <Link to={isAdmin ? "/tenant/dashboard" : "/me/dashboard"}>
            <ArrowLeft className="size-4" />
            Return to Dashboard
          </Link>
        </Button>

        {isAdmin && !isSuperLocked && (
          <Button asChild variant="primary" size="sm" className="gap-1.5">
            <Link to="/tenant/modules">
              {isTenantPaused ? (
                <>
                  <Power className="size-4" />
                  Enable in Core Modules
                </>
              ) : (
                <>
                  <CreditCard className="size-4" />
                  Purchase &amp; Enable Module
                </>
              )}
            </Link>
          </Button>
        )}

        {isSuperLocked && (
          <Badge variant="outline" className="gap-1.5 px-3 py-1.5 text-xs">
            <Lock className="size-3.5" />
            Super Admin Override Active
          </Badge>
        )}
      </div>
    </div>
  );
}

interface CoreModuleGuardProps {
  moduleKey: CoreModuleKey | string;
  children: React.ReactNode;
}

export function CoreModuleGuard({ moduleKey, children }: CoreModuleGuardProps) {
  const { data: profile, isLoading } = useCurrentProfile();

  if (isLoading || !profile) {
    return <>{children}</>;
  }

  if (isSuperAdminUser(profile)) {
    return <>{children}</>;
  }

  const resolvedKey = resolveCoreModuleKey(moduleKey);
  if (!resolvedKey) {
    return <>{children}</>;
  }

  const coreModules: ResolvedCoreModuleState[] = (profile as any)?.coreModules || [];
  const state = coreModules.find((m) => m.key === resolvedKey);

  if (state) {
    if (!state.effectiveEnabled) {
      return <CoreModuleLockedView moduleKey={resolvedKey} state={state} />;
    }
    return <>{children}</>;
  }

  const enabledModules: string[] =
    profile?.enabledModules || (profile as any)?.tenant?.enabledModules || [];
  if (enabledModules.length > 0) {
    const def = getCoreModuleDefinition(resolvedKey);
    const hasAny =
      enabledModules.includes(resolvedKey) ||
      Boolean(def?.aliases.some((a) => enabledModules.includes(a)));
    if (!hasAny) {
      return <CoreModuleLockedView moduleKey={resolvedKey} />;
    }
  }

  return <>{children}</>;
}

export function CoreModuleStatusIcon() {
  return <Layers className="size-4" />;
}
