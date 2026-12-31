"use client";

import { useState } from "react";
import { Link } from "@/lib/router-compat";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { openRazorpayCheckout } from "@/lib/razorpay";
import { cn } from "@/lib/utils";
import { formatSystemAmount, getCurrencySymbol } from "@/lib/currency";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  CreditCard,
  HelpCircle,
  Kanban,
  Landmark,
  Layers,
  Loader2,
  Lock,
  Puzzle,
  Shield,
  ShoppingCart,
  Sparkles,
  Users,
} from "lucide-react";
import type { ResolvedCoreModuleState } from "@/lib/core-modules";

const MODULE_ICONS: Record<string, any> = {
  Users,
  Compass,
  Kanban,
  ShoppingCart,
  Landmark,
  HelpCircle,
};

export default function TenantCoreModulesPage() {
  const queryClient = useQueryClient();
  const [purchaseTarget, setPurchaseTarget] = useState<ResolvedCoreModuleState | null>(null);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");

  const { data, isLoading, isError, error, refetch } = useQuery<{ coreModules: ResolvedCoreModuleState[] }>({
    queryKey: ["workspace-core-modules"],
    queryFn: async () => {
      const res: any = await api.get("/workspace/core-modules");
      return res?.data || res || { coreModules: [] };
    },
  });

  const coreModules: ResolvedCoreModuleState[] = data?.coreModules || [];

  const toggleMutation = useMutation({
    mutationFn: async ({ moduleKey, isEnabled }: { moduleKey: string; isEnabled: boolean }) =>
      api.put("/workspace/modules", { moduleKey, isEnabled }),
    onSuccess: (res: any) => {
      const payload = res?.data || res || {};
      if (Array.isArray(payload.coreModules)) {
        queryClient.setQueryData(["workspace-core-modules"], { coreModules: payload.coreModules });
      }
      toast.success(payload?.message || res?.message || "Core Module status updated");
      queryClient.invalidateQueries({ queryKey: ["workspace-core-modules"] });
      queryClient.invalidateQueries({ queryKey: ["current-session-user"] });
      queryClient.invalidateQueries({ queryKey: ["addon-entitlements"] });
      queryClient.invalidateQueries({ queryKey: ["tenant-addon-entitlements"] });
      queryClient.invalidateQueries({ queryKey: ["addons", "entitlements"] });
    },
    onError: (err: any) => {
      const payload = err?.response?.data;
      if (err?.response?.status === 402 && payload?.moduleKey) {
        const mod = coreModules.find((m) => m.key === payload.moduleKey);
        if (mod) setPurchaseTarget(mod);
      }
      toast.error(payload?.error || err?.message || "Could not update module state");
    },
  });

  const purchaseMutation = useMutation({
    mutationFn: async ({ moduleKey, cycle }: { moduleKey: string; cycle: "monthly" | "annual" }) => {
      const targetMod = coreModules.find((m) => m.key === moduleKey);
      const amount = targetMod
        ? cycle === "annual"
          ? Number(targetMod.annualPrice || 0)
          : Number(targetMod.monthlyPrice || 0)
        : 0;

      if (amount > 0) {
        const orderRes: any = await api.post("/payments/razorpay/create-order", {
          amount,
          currency: targetMod?.currency || "INR",
          receipt: `core_${moduleKey}_${Date.now()}`.slice(0, 40),
          notes: { moduleKey, billingCycle: cycle, type: "core_module_purchase" },
        });
        const orderData = orderRes?.data || orderRes || {};
        const rzp = await openRazorpayCheckout({
          amount,
          currency: orderData.currency || targetMod?.currency || "INR",
          name: targetMod?.name || moduleKey,
          description: `Core module (${cycle})`,
          keyId: orderData.keyId,
          orderId: orderData.orderId,
        });
        return api.post(`/workspace/core-modules/${moduleKey}/purchase`, {
          billingCycle: cycle,
          gateway: "razorpay",
          paymentReference: rzp.razorpay_payment_id,
          razorpay_order_id: rzp.razorpay_order_id,
          razorpay_payment_id: rzp.razorpay_payment_id,
          razorpay_signature: rzp.razorpay_signature,
        });
      }

      return api.post(`/workspace/core-modules/${moduleKey}/purchase`, {
        billingCycle: cycle,
        gateway: "included_activation",
      });
    },
    onSuccess: (res: any) => {
      const payload = res?.data || res || {};
      if (Array.isArray(payload.coreModules)) {
        queryClient.setQueryData(["workspace-core-modules"], { coreModules: payload.coreModules });
      }
      toast.success(payload?.message || res?.message || "Core Module unlocked and enabled!");
      setPurchaseTarget(null);
      queryClient.invalidateQueries({ queryKey: ["workspace-core-modules"] });
      queryClient.invalidateQueries({ queryKey: ["current-session-user"] });
      queryClient.invalidateQueries({ queryKey: ["addon-entitlements"] });
      queryClient.invalidateQueries({ queryKey: ["tenant-addon-entitlements"] });
      queryClient.invalidateQueries({ queryKey: ["addons", "entitlements"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to complete module activation");
    },
  });

  const activeCount = coreModules.filter((m) => m.effectiveEnabled).length;
  const purchasableCount = coreModules.filter((m) => m.canPurchase).length;
  const lockedCount = coreModules.filter((m) => m.source === "disabled_by_superadmin").length;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter" data-testid="tenant-core-modules-page">
      <PageHeader
        title="Core Application Modules"
        description="Manage your organization's 6 Core Application Modules. Enable or pause suites anytime, purchase locked suites, and attach Layer-2 Add-ons & Integrations from the Marketplace."
        actions={
          <div className="flex items-center gap-2">
            <Link to="/tenant/roles">
              <Button variant="outline" size="sm">
                <Shield className="size-4 mr-1.5" />
                Role Permissions
              </Button>
            </Link>
            <Link to="/tenant/billing?tab=addons">
              <Button variant="primary" size="sm">
                <Puzzle className="size-4 mr-1.5" />
                Browse Enhancer Add-ons
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Core Suites"
          value={coreModules.length || 6}
          icon={<Layers className="size-4 text-primary" />}
          description="Platform Foundation"
        />
        <StatCard
          title="Active Modules"
          value={activeCount}
          icon={<CheckCircle2 className="size-4 text-emerald-600" />}
          description="Available to Workspace Roles"
        />
        <StatCard
          title="Available to Unlock"
          value={purchasableCount}
          icon={<CreditCard className="size-4 text-amber-600" />}
          description="Self-Serve Upgrade"
        />
        <StatCard
          title="Platform Locked"
          value={lockedCount}
          icon={<Lock className="size-4 text-rose-600" />}
          description="Controlled by Super Admin"
        />
      </div>

      <Alert variant="info">
        <AlertDescription className="text-xs">
          Core Modules belong to your main ERP workspace. Once enabled here, grant granular employee &amp; manager access per page inside{" "}
          <Link to="/tenant/roles" className="font-semibold underline">
            User Management &rarr; Roles
          </Link>
          . Disabling a Core Module automatically suspends its dependent Add-ons &amp; Integrations.
        </AlertDescription>
      </Alert>

      {(isError || error) && (
        <Alert variant="danger">
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <AlertDescription className="text-xs">
              {(error as any)?.message || "Failed to load workspace Core Modules."}
            </AlertDescription>
            <Button size="xs" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {isLoading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading Core Application Modules...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {coreModules.map((mod) => {
            const Icon = MODULE_ICONS[mod.icon] || Layers;
            const isSuperLocked = mod.source === "disabled_by_superadmin";
            const isUnpurchased = mod.canPurchase;

            return (
              <Card
                key={mod.key}
                data-testid={`tenant-core-module-card-${mod.key}`}
                className={cn(
                  "p-5 border border-border/80 rounded-xl bg-card shadow-xs flex flex-col justify-between gap-4 transition-all",
                  !mod.effectiveEnabled && "bg-muted/20"
                )}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          "size-10 rounded-xl flex items-center justify-center border shrink-0",
                          mod.effectiveEnabled
                            ? "bg-primary/10 text-primary border-primary/20"
                            : "bg-muted text-muted-foreground border-border"
                        )}
                      >
                        <Icon className="size-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-foreground">{mod.name}</h3>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          {mod.effectiveEnabled ? (
                            <Badge variant="success" className="text-[10px]">
                              {mod.source === "purchased"
                                ? "Purchased & Active"
                                : mod.source === "plan"
                                ? "Plan Included"
                                : mod.source === "super_admin"
                                ? "Enabled by Admin"
                                : "Active (Default)"}
                            </Badge>
                          ) : isSuperLocked ? (
                            <Badge variant="destructive" className="text-[10px]">
                              Locked by Super Admin
                            </Badge>
                          ) : isUnpurchased ? (
                            <Badge variant="warning" className="text-[10px]">
                              Unlock Available
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[10px]">
                              Paused by Workspace
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    <Switch
                      checked={mod.effectiveEnabled}
                      disabled={!mod.canToggle || toggleMutation.isPending}
                      onCheckedChange={(checked) =>
                        toggleMutation.mutate({ moduleKey: mod.key, isEnabled: checked })
                      }
                      data-testid={`switch-tenant-core-${mod.key}`}
                    />
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed">{mod.description}</p>

                  <ul className="space-y-1 pt-1">
                    {mod.highlights.map((h) => (
                      <li key={h} className="text-[11px] text-foreground/80 flex items-center gap-1.5">
                        <CheckCircle2 className="size-3 text-emerald-600 shrink-0" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                  {isSuperLocked ? (
                    <span className="text-[11px] text-rose-600 font-medium flex items-center gap-1">
                      <Lock className="size-3.5" />
                      Contact Platform Super Admin
                    </span>
                  ) : isUnpurchased ? (
                    <Button
                      variant="primary"
                      size="sm"
                      className="w-full"
                      onClick={() => {
                        setBillingCycle("monthly");
                        setPurchaseTarget(mod);
                      }}
                      data-testid={`btn-purchase-core-${mod.key}`}
                    >
                      <Sparkles className="size-3.5 mr-1.5" />
                      Purchase &amp; Enable (
                      {mod.monthlyPrice > 0
                        ? formatSystemAmount(mod.monthlyPrice, {
                            defaultCurrency: mod.currency,
                            currencySymbol: getCurrencySymbol(mod.currency),
                          })
                        : "Free"}
                      /mo)
                    </Button>
                  ) : (
                    <>
                      <Link
                        to={`/tenant/billing?tab=addons&coreModule=${mod.key}`}
                        className="text-[11px] font-medium text-muted-foreground hover:text-primary inline-flex items-center gap-1"
                      >
                        <Puzzle className="size-3" />
                        Add-ons
                      </Link>
                      {mod.effectiveEnabled ? (
                        <Link to={mod.primaryRoute}>
                          <Button variant="soft" size="xs" className="gap-1">
                            Open {mod.shortName}
                            <ArrowRight className="size-3" />
                          </Button>
                        </Link>
                      ) : (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() =>
                            toggleMutation.mutate({ moduleKey: mod.key, isEnabled: true })
                          }
                        >
                          Enable Module
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Self-Serve Core Module Purchase & Enable Modal */}
      <Dialog open={Boolean(purchaseTarget)} onOpenChange={(o) => !o && setPurchaseTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Unlock {purchaseTarget?.name}</DialogTitle>
            <DialogDescription className="text-xs">
              Activate this Core Application Module across your workspace and assign team permissions under Roles.
            </DialogDescription>
          </DialogHeader>

          {purchaseTarget && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setBillingCycle("monthly")}
                  className={cn(
                    "p-3 rounded-xl border text-left transition-all cursor-pointer",
                    billingCycle === "monthly"
                      ? "bg-primary/10 border-primary text-foreground"
                      : "border-border bg-muted/20 text-muted-foreground"
                  )}
                >
                  <span className="text-[11px] uppercase font-semibold block">Monthly</span>
                  <span className="text-base font-bold">
                    {formatSystemAmount(purchaseTarget.monthlyPrice, {
                      defaultCurrency: purchaseTarget.currency,
                      currencySymbol: getCurrencySymbol(purchaseTarget.currency),
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle("annual")}
                  className={cn(
                    "p-3 rounded-xl border text-left transition-all cursor-pointer",
                    billingCycle === "annual"
                      ? "bg-primary/10 border-primary text-foreground"
                      : "border-border bg-muted/20 text-muted-foreground"
                  )}
                >
                  <span className="text-[11px] uppercase font-semibold block">Annual</span>
                  <span className="text-base font-bold">
                    {formatSystemAmount(purchaseTarget.annualPrice, {
                      defaultCurrency: purchaseTarget.currency,
                      currencySymbol: getCurrencySymbol(purchaseTarget.currency),
                    })}
                  </span>
                </button>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPurchaseTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={purchaseMutation.isPending || !purchaseTarget}
              onClick={() =>
                purchaseTarget &&
                purchaseMutation.mutate({ moduleKey: purchaseTarget.key, cycle: billingCycle })
              }
              data-testid="btn-confirm-purchase-core-module"
            >
              {purchaseMutation.isPending && <Loader2 className="size-4 animate-spin mr-1.5" />}
              Purchase &amp; Enable
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
