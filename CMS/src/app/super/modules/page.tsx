"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  CheckCircle2,
  Compass,
  HelpCircle,
  Kanban,
  Landmark,
  Layers,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  ShoppingCart,
  Users,
} from "lucide-react";
import type { CoreModuleKey, CoreModuleDefaultMode } from "@/lib/core-modules";

interface SuperCoreModuleItem {
  key: CoreModuleKey;
  order: number;
  name: string;
  shortName: string;
  description: string;
  primaryRoute: string;
  icon: string;
  highlights: string[];
  globallyAvailable: boolean;
  defaultMode: CoreModuleDefaultMode;
  monthlyPrice: number;
  annualPrice: number;
  currency: string;
  erpResourcesCount: number;
  stats: {
    totalTenants: number;
    forceDisabledCount: number;
    forceEnabledCount: number;
    purchasedCount: number;
  };
}

interface DraftModuleConfig {
  globallyAvailable: boolean;
  defaultMode: CoreModuleDefaultMode;
  monthlyPrice: string;
  annualPrice: string;
}

const MODULE_ICONS: Record<string, any> = {
  Users,
  Compass,
  Kanban,
  ShoppingCart,
  Landmark,
  HelpCircle,
};

export default function SuperCoreModulesPage() {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, DraftModuleConfig>>({});
  const [confirmGlobalDisableOpen, setConfirmGlobalDisableOpen] = useState(false);

  const { data, isLoading, error, refetch } = useQuery<{ modules: SuperCoreModuleItem[] }>({
    queryKey: ["super-core-modules"],
    queryFn: async () => {
      const res: any = await api.get("/super/core-modules");
      return res?.data || res || { modules: [] };
    },
  });

  const modules: SuperCoreModuleItem[] = data?.modules || [];

  const isDirty = useMemo(() => {
    if (!modules.length) return false;
    return modules.some((m) => {
      const d = drafts[m.key];
      if (!d) return false;
      return (
        d.globallyAvailable !== m.globallyAvailable ||
        d.defaultMode !== m.defaultMode ||
        Number(d.monthlyPrice || 0) !== Number(m.monthlyPrice || 0) ||
        Number(d.annualPrice || 0) !== Number(m.annualPrice || 0)
      );
    });
  }, [modules, drafts]);

  const newlyDisabledModules = useMemo(() => {
    return modules.filter((m) => {
      const d = drafts[m.key];
      return Boolean(m.globallyAvailable && d && !d.globallyAvailable);
    });
  }, [modules, drafts]);

  const handleSaveClick = () => {
    if (newlyDisabledModules.length > 0) {
      setConfirmGlobalDisableOpen(true);
      return;
    }
    saveMutation.mutate();
  };

  useEffect(() => {
    if (!modules.length) return;
    const initial: Record<string, DraftModuleConfig> = {};
    for (const m of modules) {
      initial[m.key] = {
        globallyAvailable: m.globallyAvailable,
        defaultMode: m.defaultMode,
        monthlyPrice: String(m.monthlyPrice ?? 0),
        annualPrice: String(m.annualPrice ?? 0),
      };
    }
    setDrafts(initial);
  }, [modules]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, any> = {};
      for (const m of modules) {
        const d = drafts[m.key];
        if (!d) continue;
        payload[m.key] = {
          globallyAvailable: d.globallyAvailable,
          defaultMode: d.defaultMode,
          monthlyPrice: Number(d.monthlyPrice) || 0,
          annualPrice: Number(d.annualPrice) || 0,
          currency: m.currency || "INR",
        };
      }
      return api.put("/super/core-modules", { modules: payload });
    },
    onSuccess: () => {
      toast.success("Platform Core Modules policy saved.");
      queryClient.invalidateQueries({ queryKey: ["super-core-modules"] });
      queryClient.invalidateQueries({ queryKey: ["auth"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save Core Modules policy");
    },
  });

  const updateDraft = (key: CoreModuleKey, patch: Partial<DraftModuleConfig>) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {
          globallyAvailable: true,
          defaultMode: "default_enabled",
          monthlyPrice: "0",
          annualPrice: "0",
        }),
        ...patch,
      },
    }));
  };

  const activeGlobalCount = Object.values(drafts).filter((d) => d.globallyAvailable).length;
  const defaultEnabledCount = Object.values(drafts).filter(
    (d) => d.globallyAvailable && d.defaultMode === "default_enabled"
  ).length;
  const paidUnlockCount = Object.values(drafts).filter(
    (d) => d.globallyAvailable && d.defaultMode === "plan_or_purchase"
  ).length;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Core Application Modules"
        description="Configure global availability, tenant default access, and standalone unlock pricing for all 6 Core ERP Suites. Layer-2 Add-ons & Integrations attach onto these Core Modules."
        actions={
          <div className="flex items-center gap-2">
            {isDirty && (
              <Badge variant="warning" className="text-xs">
                Unsaved Changes
              </Badge>
            )}
            <Button
              variant="primary"
              onClick={handleSaveClick}
              disabled={saveMutation.isPending || !modules.length || !isDirty}
              className="min-h-11"
              data-testid="btn-save-super-core-modules"
            >
              {saveMutation.isPending ? (
                <Loader2 className="size-4 animate-spin mr-1.5" />
              ) : (
                <Save className="size-4 mr-1.5" />
              )}
              Save Platform Policy
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Core Suites"
          value={modules.length || 6}
          icon={<Layers className="size-4 text-primary" />}
          description="Layer-1 Application Suites"
        />
        <StatCard
          title="Globally Available"
          value={activeGlobalCount}
          icon={<CheckCircle2 className="size-4 text-emerald-600" />}
          description="Active on Platform"
        />
        <StatCard
          title="Default-Enabled"
          value={defaultEnabledCount}
          icon={<ShieldCheck className="size-4 text-sky-600" />}
          description="Auto-applied for Tenants"
        />
        <StatCard
          title="Plan / Purchase Mode"
          value={paidUnlockCount}
          icon={<Lock className="size-4 text-amber-600" />}
          description="Requires Plan or Purchase"
        />
      </div>

      <Alert variant="info">
        <AlertDescription className="text-xs">
          Changes here set the platform baseline. You can override individual Tenants (Force Enable or Force Disable any Core Module) inside{" "}
          <strong>Tenant Workspaces &rarr; Governance &rarr; Core Modules</strong>.
        </AlertDescription>
      </Alert>

      {error && (
        <Alert variant="danger" className="flex items-center justify-between gap-4">
          <AlertDescription className="text-xs">
            {(error as any)?.message || "Unable to load platform Core Modules."}
          </AlertDescription>
          <Button variant="outline" size="sm" onClick={() => refetch()} className="min-h-11 shrink-0 gap-1.5">
            <RefreshCw className="size-3.5" /> Retry
          </Button>
        </Alert>
      )}

      {isLoading ? (
        <div className="py-12 flex items-center justify-center text-muted-foreground text-sm gap-2">
          <Loader2 className="size-4 animate-spin" />
          Loading Core Application Modules...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5" data-testid="super-core-modules-grid">
          {modules.map((mod) => {
            const Icon = MODULE_ICONS[mod.icon] || Layers;
            const draft = drafts[mod.key] || {
              globallyAvailable: mod.globallyAvailable,
              defaultMode: mod.defaultMode,
              monthlyPrice: String(mod.monthlyPrice),
              annualPrice: String(mod.annualPrice),
            };

            return (
              <Card
                key={mod.key}
                data-testid={`super-core-module-card-${mod.key}`}
                className={cn(
                  "p-5 border border-border/80 rounded-xl bg-card shadow-xs space-y-4 transition-all",
                  !draft.globallyAvailable && "opacity-75 bg-muted/20"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                      <Icon className="size-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-semibold text-foreground">{mod.name}</h3>
                        <Badge variant="soft" className="text-[10px]">
                          {mod.primaryRoute}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        {mod.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {draft.globallyAvailable ? "Enabled" : "Disabled"}
                    </span>
                    <Switch
                      checked={draft.globallyAvailable}
                      onCheckedChange={(checked) =>
                        updateDraft(mod.key, { globallyAvailable: checked })
                      }
                      data-testid={`switch-super-core-${mod.key}`}
                    />
                  </div>
                </div>

                {/* Access Mode Selector */}
                <div className="space-y-1.5 pt-2 border-t border-border/60">
                  <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    Tenant Default Access Policy
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!draft.globallyAvailable}
                      onClick={() => updateDraft(mod.key, { defaultMode: "default_enabled" })}
                      className={cn(
                        "px-3 py-2 rounded-lg border text-left text-xs transition-colors cursor-pointer",
                        draft.defaultMode === "default_enabled"
                          ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-700 font-semibold"
                          : "bg-muted/30 border-border text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Default Enabled
                      <span className="block text-[10px] font-normal opacity-80">
                        Included on all tenants
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!draft.globallyAvailable}
                      onClick={() => updateDraft(mod.key, { defaultMode: "plan_or_purchase" })}
                      className={cn(
                        "px-3 py-2 rounded-lg border text-left text-xs transition-colors cursor-pointer",
                        draft.defaultMode === "plan_or_purchase"
                          ? "bg-amber-500/10 border-amber-500/40 text-amber-700 font-semibold"
                          : "bg-muted/30 border-border text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Plan / Purchase Unlock
                      <span className="block text-[10px] font-normal opacity-80">
                        Tenant must buy or upgrade
                      </span>
                    </button>
                  </div>
                </div>

                {/* Standalone Commercial Pricing */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Monthly Price ({mod.currency || "INR"})
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      value={draft.monthlyPrice}
                      onChange={(e) => updateDraft(mod.key, { monthlyPrice: e.target.value })}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Annual Price ({mod.currency || "INR"})
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      value={draft.annualPrice}
                      onChange={(e) => updateDraft(mod.key, { annualPrice: e.target.value })}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>

                {/* Tenant Override Telemetry */}
                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border/60">
                  <span>{mod.erpResourcesCount} RBAC resources</span>
                  <div className="flex items-center gap-3">
                    <span>Purchased: {mod.stats.purchasedCount}</span>
                    <span>Forced On: {mod.stats.forceEnabledCount}</span>
                    <span>Forced Off: {mod.stats.forceDisabledCount}</span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmationDialog
        open={confirmGlobalDisableOpen}
        onOpenChange={(open) => {
          if (!open && !saveMutation.isPending) setConfirmGlobalDisableOpen(false);
        }}
        variant="destructive"
        title="Confirm Global Core Module Disable"
        description={
          <>
            You are globally disabling{" "}
            <strong className="text-foreground">
              {newlyDisabledModules.map((m) => m.name).join(", ")}
            </strong>{" "}
            across the platform. Tenants without an explicit per-tenant override will immediately lose access to these core suites.
          </>
        }
        confirmLabel={saveMutation.isPending ? "Saving..." : "Confirm & Save Policy"}
        isLoading={saveMutation.isPending}
        onConfirm={() => {
          saveMutation.mutate(undefined, {
            onSettled: () => setConfirmGlobalDisableOpen(false),
          });
        }}
      />
    </div>
  );
}
