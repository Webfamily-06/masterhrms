'use client';

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Check,
  RefreshCw,
  Loader2,
  Users,
  Sparkles,
  Flame,
  Clock,
  Building2,
  Shield,
  Layers,
  Calculator,
  AlertCircle,
  Tag,
  Copy,
  Star,
} from "lucide-react";
import { formatSystemAmount } from "@/lib/currency";
import { CORE_MODULES, type CoreModuleKey } from "@/lib/core-modules";

export type BillingDurationKey = "1_month" | "1_year";

export interface PlanSubscriber {
  id: string;
  tenantId: string;
  status: string;
  expiresAt: string | null;
  tenant?: {
    id: string;
    name: string;
    slug: string;
  };
}

export type SubscriptionPlanRecord = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  planType?: "standard" | "custom" | string;
  pricingModel?: "fixed" | "per_user" | string;
  currency?: string;
  priceMonthly: number;
  priceMonthlyOriginal?: number | null;
  priceQuarterly: number | null;
  priceSemiAnnual: number | null;
  priceAnnual: number;
  priceAnnualOriginal?: number | null;
  pricePerUser?: number | null;
  pricePerUserOriginal?: number | null;
  billableUsers?: number | null;
  minUsers?: number | null;
  maxUsersLimit?: number | null;
  durationPrices: Record<string, number> | null;
  isTrial: boolean;
  trialDays: number;
  maxEmployees: number | null;
  maxUsers: number | null;
  storageLimitGb: number | null;
  features: string[];
  includedAddonIds: string[];
  includedCoreModules?: CoreModuleKey[] | null;
  isPopular: boolean;
  isDefaultSignupPlan?: boolean;
  sortOrder: number;
  isPublic: boolean;
  _count?: {
    subscriptions: number;
  };
  subscriptions?: PlanSubscriber[];
};

interface PlanCalculationResult {
  durationKey: string;
  planType: "standard" | "custom";
  pricingModel: "fixed" | "per_user";
  userCount?: number;
  unitPrice: number;
  unitPriceOriginal?: number | null;
  sellingPrice: number;
  originalPrice: number;
  discountAmount: number;
  discountPercentage: number;
  hasDiscount: boolean;
  amountInPaise: number;
}

export type SubscriptionPlan = SubscriptionPlanRecord & {
  price_monthly: number;
  price_annual: number;
  max_employees?: number;
  max_users?: number | null;
  included_addon_ids?: string[];
  popular?: boolean;
};

function SuperAdminPlansPage() {
  const queryClient = useQueryClient();
  const [selectedDuration, setSelectedDuration] = useState<BillingDurationKey>("1_month");
  const [searchTerm, setSearchTerm] = useState("");
  const [defaultPlanId, setDefaultPlanId] = useState<string | null>(null);

  // Modal & confirmation states
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Partial<SubscriptionPlanRecord> | null>(null);
  const [selectedSubscribersPlan, setSelectedSubscribersPlan] = useState<SubscriptionPlanRecord | null>(null);
  const [planToDelete, setPlanToDelete] = useState<SubscriptionPlanRecord | null>(null);
  const [planToMakeDefault, setPlanToMakeDefault] = useState<SubscriptionPlanRecord | null>(null);

  // Price Calculator state
  const [calcPlanId, setCalcPlanId] = useState<string>("");
  const [calcDuration, setCalcDuration] = useState<string>("1_month");
  const [calcUserCount, setCalcUserCount] = useState<string>("25");
  const [calcResult, setCalcResult] = useState<PlanCalculationResult | null>(null);
  const [calcError, setCalcError] = useState<string | null>(null);

  // Form states for Create/Edit
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    status: "active",
    planType: "standard" as "standard" | "custom",
    pricingModel: "fixed" as "fixed" | "per_user",
    currency: "INR",
    priceMonthly: 199,
    priceMonthlyOriginal: 249 as number | null,
    priceQuarterly: 0,
    priceSemiAnnual: 0,
    priceAnnual: 1899,
    priceAnnualOriginal: 2399 as number | null,
    pricePerUser: 100 as number | null,
    pricePerUserOriginal: 125 as number | null,
    billableUsers: 25,
    isTrial: false,
    trialDays: 3,
    combinedUserLimit: 50,
    storageLimitGb: 10,
    featuresText: "",
    includedCoreModules: CORE_MODULES.map((m) => m.key) as CoreModuleKey[],
    includedAddonIds: [] as string[],
    isPopular: false,
    sortOrder: 0,
    isPublic: true,
  });

  // Query: Fetch plans from live database via GET /api/super/plans
  const {
    data: plans = [],
    isLoading,
    isFetching,
    isError: isPlansError,
    error: plansError,
    refetch,
  } = useQuery<SubscriptionPlanRecord[]>({
    queryKey: ["super-admin-subscription-plans"],
    queryFn: async () => {
      const res = await api.get("/super/plans");
      const unwrapped = res?.data || res;
      return Array.isArray(unwrapped) ? unwrapped : unwrapped?.plans || [];
    },
  });

  // Query: Fetch published add-ons for Plan Bundling
  const { data: catalogAddons = [] } = useQuery<Array<{ id: string; slug: string; name: string; category?: string }>>({
    queryKey: ["super-admin-addons-for-plans"],
    queryFn: async () => {
      try {
        const res = await api.get("/super/addons");
        const unwrapped = res?.data || res || {};
        const arr = Array.isArray(unwrapped) ? unwrapped : unwrapped?.addons || [];
        return arr.filter((a: any) => a?.slug);
      } catch {
        return [];
      }
    },
  });

  // Sync persisted defaultPlanId + calculator selection when plans load
  useEffect(() => {
    const persistedDefault = plans.find((p) => p.isDefaultSignupPlan);
    if (persistedDefault && !defaultPlanId) {
      setDefaultPlanId(persistedDefault.id);
    }
    if (!calcPlanId && plans.length > 0) {
      setCalcPlanId(plans[0].id);
      if (plans[0].billableUsers) {
        setCalcUserCount(String(plans[0].billableUsers));
      }
    }
  }, [plans, calcPlanId]);

  const selectedCalcPlan = plans.find((p) => p.id === calcPlanId) || null;

  // Mutation: Create or Update Plan
  const savePlanMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (editingPlan?.id) {
        return await api.put(`/super/plans/${editingPlan.id}`, payload);
      }
      return await api.post("/super/plans", payload);
    },
    onSuccess: () => {
      toast.success(editingPlan?.id ? "Plan updated successfully" : "New plan created successfully");
      setIsPlanModalOpen(false);
      setEditingPlan(null);
      queryClient.invalidateQueries({ queryKey: ["super-admin-subscription-plans"] });
      queryClient.invalidateQueries({ queryKey: ["public-billing-plans"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save subscription plan");
    },
  });

  // Mutation: Delete Plan
  const deletePlanMutation = useMutation({
    mutationFn: async (planId: string) => {
      return await api.delete(`/super/plans/${planId}`);
    },
    onSuccess: () => {
      toast.success("Plan deleted successfully");
      setPlanToDelete(null);
      queryClient.invalidateQueries({ queryKey: ["super-admin-subscription-plans"] });
      queryClient.invalidateQueries({ queryKey: ["public-billing-plans"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to delete plan");
    },
  });

  // Mutation: Duplicate Plan
  const duplicatePlanMutation = useMutation({
    mutationFn: async (planId: string) => {
      return await api.post(`/super/plans/${planId}/duplicate`, {});
    },
    onSuccess: (res: any) => {
      const created = res?.data || res;
      toast.success(`Duplicated plan as "${created?.name || "Copy"}"`);
      queryClient.invalidateQueries({ queryKey: ["super-admin-subscription-plans"] });
      queryClient.invalidateQueries({ queryKey: ["public-billing-plans"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to duplicate plan");
    },
  });

  // Mutation: Make Default Signup Plan
  const makeDefaultMutation = useMutation({
    mutationFn: async (planId: string) => {
      return await api.post(`/super/plans/${planId}/make-default`, {});
    },
    onSuccess: (res: any, planId: string) => {
      setDefaultPlanId(planId);
      setPlanToMakeDefault(null);
      toast.success(res?.message || "Default signup plan updated.");
      queryClient.invalidateQueries({ queryKey: ["super-admin-subscription-plans"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to set default signup plan");
    },
  });

  // Mutation: Authoritative Server-Side Price Calculator
  const calculatePriceMutation = useMutation({
    mutationFn: async (payload: { planId: string; duration: string; userCount?: number }) => {
      const res = await api.post<PlanCalculationResult>("/super/plans/calculate", payload);
      return (res as any)?.data || res;
    },
    onSuccess: (data: PlanCalculationResult) => {
      setCalcError(null);
      setCalcResult(data);
    },
    onError: (err: any) => {
      setCalcResult(null);
      const msg = err?.message || "Failed to calculate plan pricing.";
      setCalcError(msg);
      toast.error(msg);
    },
  });

  const handleCalculatePrice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!calcPlanId) {
      toast.error("Select a subscription plan first.");
      return;
    }
    const payload: { planId: string; duration: string; userCount?: number } = {
      planId: calcPlanId,
      duration: calcDuration,
    };
    if (selectedCalcPlan?.pricingModel === "per_user" && calcUserCount.trim() !== "") {
      payload.userCount = Number(calcUserCount);
    }
    calculatePriceMutation.mutate(payload);
  };

  const openCreateModal = () => {
    setEditingPlan(null);
    setFormData({
      name: "",
      description: "",
      status: "active",
      planType: "standard",
      pricingModel: "fixed",
      currency: "INR",
      priceMonthly: 199,
      priceMonthlyOriginal: 249,
      priceQuarterly: 0,
      priceSemiAnnual: 0,
      priceAnnual: 1899,
      priceAnnualOriginal: 2399,
      pricePerUser: 100,
      pricePerUserOriginal: 125,
      billableUsers: 25,
      isTrial: false,
      trialDays: 14,
      combinedUserLimit: 50,
      storageLimitGb: 10,
      featuresText:
        "Core HR & Employee Directory\nBiometric Attendance & Leave\nEmployee Self-Service Portal\nStandard Email Support",
      includedCoreModules: CORE_MODULES.map((m) => m.key) as CoreModuleKey[],
      includedAddonIds: [],
      isPopular: false,
      sortOrder: (plans.length || 0) + 1,
      isPublic: true,
    });
    setIsPlanModalOpen(true);
  };

  const openEditModal = (plan: SubscriptionPlanRecord) => {
    setEditingPlan(plan);
    const durationPrices = plan.durationPrices || {};
    const userLimit = plan.maxUsers ?? plan.maxEmployees ?? 50;

    setFormData({
      name: plan.name || "",
      description: plan.description || "",
      status: plan.status || "active",
      planType: (plan.planType === "custom" ? "custom" : "standard") as "standard" | "custom",
      pricingModel: (plan.pricingModel === "per_user" ? "per_user" : "fixed") as "fixed" | "per_user",
      currency: plan.currency || "INR",
      priceMonthly: Number(durationPrices["1_month"] ?? plan.priceMonthly ?? 0),
      priceMonthlyOriginal:
        plan.priceMonthlyOriginal !== null && plan.priceMonthlyOriginal !== undefined
          ? Number(plan.priceMonthlyOriginal)
          : null,
      priceQuarterly: Number(durationPrices["3_months"] ?? plan.priceQuarterly ?? 0),
      priceSemiAnnual: Number(durationPrices["6_months"] ?? plan.priceSemiAnnual ?? 0),
      priceAnnual: Number(durationPrices["1_year"] ?? plan.priceAnnual ?? 0),
      priceAnnualOriginal:
        plan.priceAnnualOriginal !== null && plan.priceAnnualOriginal !== undefined
          ? Number(plan.priceAnnualOriginal)
          : null,
      pricePerUser:
        plan.pricePerUser !== null && plan.pricePerUser !== undefined ? Number(plan.pricePerUser) : null,
      pricePerUserOriginal:
        plan.pricePerUserOriginal !== null && plan.pricePerUserOriginal !== undefined
          ? Number(plan.pricePerUserOriginal)
          : null,
      billableUsers: plan.billableUsers ? Number(plan.billableUsers) : 25,
      isTrial: Boolean(plan.isTrial),
      trialDays: Number(plan.trialDays || 3),
      combinedUserLimit: userLimit,
      storageLimitGb: plan.storageLimitGb ?? 10,
      featuresText: Array.isArray(plan.features) ? plan.features.join("\n") : "",
      includedCoreModules:
        Array.isArray(plan.includedCoreModules) && plan.includedCoreModules.length > 0
          ? (plan.includedCoreModules as CoreModuleKey[])
          : CORE_MODULES.map((m) => m.key),
      includedAddonIds: Array.isArray(plan.includedAddonIds) ? plan.includedAddonIds.map(String) : [],
      isPopular: Boolean(plan.isPopular),
      sortOrder: plan.sortOrder ?? 0,
      isPublic: plan.isPublic !== false,
    });
    setIsPlanModalOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error("Plan name is required");
      return;
    }

    if (formData.planType === "custom" && formData.pricingModel === "per_user") {
      const userCount = Number(formData.billableUsers);
      if (!Number.isInteger(userCount) || userCount < 1 || userCount > 99999) {
        toast.error("Billable user count must be an integer between 1 and 99,999.");
        return;
      }
      if (formData.pricePerUser === null || formData.pricePerUser === undefined || formData.pricePerUser < 0) {
        toast.error("Price per user must be a non-negative number.");
        return;
      }
      if (formData.pricePerUserOriginal !== null && formData.pricePerUserOriginal < (formData.pricePerUser || 0)) {
        toast.error("Selling price per user cannot exceed original price per user.");
        return;
      }
    } else {
      if (formData.priceMonthly < 0 || formData.priceAnnual < 0) {
        toast.error("Plan prices must be non-negative.");
        return;
      }
      if (formData.priceMonthlyOriginal !== null && formData.priceMonthlyOriginal < formData.priceMonthly) {
        toast.error("Monthly selling price cannot exceed original price.");
        return;
      }
      if (formData.priceAnnualOriginal !== null && formData.priceAnnualOriginal < formData.priceAnnual) {
        toast.error("Annual selling price cannot exceed original price.");
        return;
      }
    }

    const durationPrices: Record<string, number> = {
      "1_month": Number(formData.priceMonthly) || 0,
      "1_year": Number(formData.priceAnnual) || 0,
      ...(Number(formData.priceQuarterly) > 0 ? { "3_months": Number(formData.priceQuarterly) } : {}),
      ...(Number(formData.priceSemiAnnual) > 0 ? { "6_months": Number(formData.priceSemiAnnual) } : {}),
    };

    const features = formData.featuresText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const userLimit = formData.combinedUserLimit ? Number(formData.combinedUserLimit) : null;

    const payload = {
      name: formData.name.trim(),
      description: formData.description.trim() || null,
      status: formData.status,
      planType: formData.planType,
      pricingModel: formData.planType === "custom" ? formData.pricingModel : "fixed",
      currency: formData.currency,
      priceMonthly: Number(formData.priceMonthly) || 0,
      priceMonthlyOriginal: formData.priceMonthlyOriginal !== null ? Number(formData.priceMonthlyOriginal) : null,
      priceQuarterly: Number(formData.priceQuarterly) || null,
      priceSemiAnnual: Number(formData.priceSemiAnnual) || null,
      priceAnnual: Number(formData.priceAnnual) || 0,
      priceAnnualOriginal: formData.priceAnnualOriginal !== null ? Number(formData.priceAnnualOriginal) : null,
      pricePerUser: formData.pricePerUser !== null ? Number(formData.pricePerUser) : null,
      pricePerUserOriginal: formData.pricePerUserOriginal !== null ? Number(formData.pricePerUserOriginal) : null,
      billableUsers: Number(formData.billableUsers) || 1,
      durationPrices,
      isTrial: formData.isTrial,
      trialDays: Number.isFinite(Number(formData.trialDays)) ? Math.max(0, Math.round(Number(formData.trialDays))) : 0,
      maxUsers: userLimit,
      maxEmployees: userLimit,
      storageLimitGb: formData.storageLimitGb ? Number(formData.storageLimitGb) : null,
      features,
      includedCoreModules: formData.includedCoreModules,
      includedAddonIds: formData.includedAddonIds,
      isPopular: formData.isPopular,
      sortOrder: Number(formData.sortOrder) || 0,
      isPublic: formData.isPublic,
    };

    savePlanMutation.mutate(payload);
  };

  const handleRequestDeletePlan = (plan: SubscriptionPlanRecord) => {
    if ((plan._count?.subscriptions || 0) > 0) {
      toast.error(
        `Cannot delete "${plan.name}": It has ${plan._count?.subscriptions} active subscriber(s). Please reassign them first.`
      );
      return;
    }
    setPlanToDelete(plan);
  };

  const getPlanPricingDetails = (plan: SubscriptionPlanRecord, duration: BillingDurationKey) => {
    const isPerUser = plan.pricingModel === "per_user";
    if (isPerUser) {
      const userCount = plan.billableUsers || 1;
      const unitSelling = Number(plan.pricePerUser || 0);
      const unitOriginal =
        plan.pricePerUserOriginal !== null && plan.pricePerUserOriginal !== undefined
          ? Number(plan.pricePerUserOriginal)
          : null;

      const multiplier = duration === "1_year" ? 12 : 1;
      const annualDiscount = duration === "1_year" ? 0.8 : 1.0;
      const totalSelling = Math.round(unitSelling * userCount * multiplier * annualDiscount);
      const totalOriginal = unitOriginal !== null ? Math.round(unitOriginal * userCount * multiplier) : totalSelling;
      const hasDiscount = totalOriginal > totalSelling;
      const discountPercent =
        hasDiscount && totalOriginal > 0 ? Math.round(((totalOriginal - totalSelling) / totalOriginal) * 100) : 0;

      return {
        isPerUser: true,
        userCount,
        unitSelling,
        unitOriginal,
        totalSelling,
        totalOriginal,
        hasDiscount,
        discountPercent,
      };
    }

    let selling = 0;
    let original: number | null = null;

    if (duration === "1_year") {
      selling = Number(
        plan.durationPrices?.["1_year"] ?? plan.priceAnnual ?? (plan.priceMonthly ? plan.priceMonthly * 12 : 0)
      );
      original =
        plan.priceAnnualOriginal !== null && plan.priceAnnualOriginal !== undefined
          ? Number(plan.priceAnnualOriginal)
          : plan.priceMonthlyOriginal
          ? Number(plan.priceMonthlyOriginal) * 12
          : null;
    } else {
      selling = Number(plan.durationPrices?.["1_month"] ?? plan.priceMonthly ?? 0);
      original =
        plan.priceMonthlyOriginal !== null && plan.priceMonthlyOriginal !== undefined
          ? Number(plan.priceMonthlyOriginal)
          : null;
    }

    const hasDiscount = original !== null && original > selling;
    const discountPercent = hasDiscount && original ? Math.round(((original - selling) / original) * 100) : 0;

    return {
      isPerUser: false,
      userCount: plan.maxUsers ?? plan.maxEmployees,
      unitSelling: selling,
      unitOriginal: original,
      totalSelling: selling,
      totalOriginal: original ?? selling,
      hasDiscount,
      discountPercent,
    };
  };

  const getDurationLabel = (duration: BillingDurationKey): string => {
    return duration === "1_year" ? "1 Year" : "1 Month";
  };

  const filteredPlans = plans.filter((p) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      p.name?.toLowerCase().includes(term) ||
      p.description?.toLowerCase().includes(term) ||
      p.features?.some((f) => f.toLowerCase().includes(term))
    );
  });

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Subscription Plans"
        description="Configure Standard and Custom SaaS pricing, per-user billing models, 3-day trials, default signup assignment, and authoritative server-side pricing simulation."
        icon={Layers}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="gap-2 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>

            <Button onClick={openCreateModal} size="sm" className="gap-2 text-xs">
              <Plus className="h-3.5 w-3.5" />
              Create Plan
            </Button>
          </>
        }
      />

      {/* Server-Side Authoritative Price Calculator Panel */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Calculator className="size-4 text-primary" />
                Authoritative Plan Price Calculator
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Simulate exact billing totals via the server-side pricing engine (<code className="font-mono">POST /super/plans/calculate</code>).
              </CardDescription>
            </div>
            {calcResult && (
              <Badge variant="outline"className="text-[10px] bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                Server Verified
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleCalculatePrice} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-4 space-y-1.5">
              <Label htmlFor="calc-plan" className="text-xs font-semibold">
                Subscription Plan
              </Label>
              <select
                id="calc-plan"
                value={calcPlanId}
                onChange={(e) => {
                  const id = e.target.value;
                  setCalcPlanId(id);
                  setCalcResult(null);
                  setCalcError(null);
                  const found = plans.find((p) => p.id === id);
                  if (found?.billableUsers) {
                    setCalcUserCount(String(found.billableUsers));
                  }
                }}
                className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-foreground"
              >
                <option value="">Select a plan...</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.pricingModel === "per_user" ? "Per-User" : "Fixed"})
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3 space-y-1.5">
              <Label htmlFor="calc-duration" className="text-xs font-semibold">
                Billing Duration
              </Label>
              <select
                id="calc-duration"
                value={calcDuration}
                onChange={(e) => setCalcDuration(e.target.value)}
                className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-foreground"
              >
                <option value="1_month">1 Month</option>
                <option value="3_months">3 Months (Quarterly)</option>
                <option value="6_months">6 Months (Semi-Annual)</option>
                <option value="1_year">1 Year (Annual)</option>
              </select>
            </div>

            <div className="lg:col-span-3 space-y-1.5">
              <Label htmlFor="calc-users" className="text-xs font-semibold">
                Billable Seats {selectedCalcPlan?.pricingModel === "per_user" ? "*" : "(Per-User Only)"}
              </Label>
              <Input
                id="calc-users"
                type="number"
                min={1}
                max={99999}
                disabled={selectedCalcPlan?.pricingModel !== "per_user"}
                value={calcUserCount}
                onChange={(e) => setCalcUserCount(e.target.value)}
                placeholder="e.g. 25"
                className="h-9 text-xs"
              />
            </div>

            <div className="lg:col-span-2">
              <Button
                type="submit"
                size="sm"
                disabled={!calcPlanId || calculatePriceMutation.isPending}
                className="w-full h-9 gap-1.5 text-xs"
              >
                {calculatePriceMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Calculator className="size-3.5" />
                )}
                Calculate
              </Button>
            </div>
          </form>

          {calcError && (
            <Alert variant="danger">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">{calcError}</AlertDescription>
            </Alert>
          )}

          {calcResult && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-lg bg-muted/40 border border-border text-xs">
              <div>
                <span className="text-[11px] text-muted-foreground block">Pricing Model</span>
                <span className="font-semibold text-foreground capitalize">
                  {calcResult.pricingModel.replace("_", " ")}
                  {calcResult.userCount ? ` (${calcResult.userCount} seats)` : ""}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground block">List / Original Price</span>
                <span className="tabular-nums font-semibold text-muted-foreground">
                  {formatSystemAmount(calcResult.originalPrice, { showDecimals: true })}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground block">Discount Savings</span>
                <span className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                  {calcResult.hasDiscount
                    ? `-${formatSystemAmount(calcResult.discountAmount, { showDecimals: true })} (${calcResult.discountPercentage}%)`
                    : "None"}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground block">Final Payable Total</span>
                <span className="tabular-nums font-extrabold text-sm text-primary">
                  {formatSystemAmount(calcResult.sellingPrice, { showDecimals: true })}
                </span>
                <span className="block text-[10px] tabular-nums text-muted-foreground">
                  {calcResult.amountInPaise.toLocaleString()} paise
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Duration Selector & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-card p-3 rounded-xl border border-border/80 shadow-xs">
        <div className="flex items-center gap-1.5 bg-muted/60 p-1 rounded-lg w-full sm:w-auto">
          {(["1_month", "1_year"] as BillingDurationKey[]).map((dur) => (
            <button
              key={dur}
              type="button"
              onClick={() => setSelectedDuration(dur)}
              className={`flex-1 sm:flex-initial px-4 py-1.5 text-xs font-medium rounded-md transition-all ${
                selectedDuration === dur
                  ? "bg-background text-foreground shadow-xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {getDurationLabel(dur)}
              {dur === "1_year" && (
                <span className="ml-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                  Annual (1 Year)
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            id="super-plans-search"
            name="superPlansSearch"
            aria-label="Search plans or features"
            placeholder="Search plans or features..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-8 text-xs h-9"
          />
        </div>
      </div>

      {/* Plans Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 py-12">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-96 rounded-2xl bg-muted/40 animate-pulse border" />
          ))}
        </div>
      ) : filteredPlans.length === 0 ? (
        <Card className="py-16 text-center border-dashed">
          <CardContent className="space-y-3">
            <div className="h-12 w-12 rounded-full bg-primary/10 text-primary mx-auto flex items-center justify-center">
              <Sparkles className="h-6 w-6" />
            </div>
            <h3 className="font-semibold text-lg">No subscription plans found</h3>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              {searchTerm
                ? "No plans match your current search query."
                : "Get started by creating your first subscription plan."}
            </p>
            <Button onClick={openCreateModal} size="sm" className="mt-2">
              <Plus className="h-4 w-4 mr-1.5" />
              Create First Plan
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPlans.map((plan) => {
            const pricing = getPlanPricingDetails(plan, selectedDuration);
            const activeSubs = plan._count?.subscriptions || plan.subscriptions?.length || 0;
            const userQuota = plan.maxUsers ?? plan.maxEmployees;
            const isDefaultPlan = defaultPlanId === plan.id;

            return (
              <Card
                key={plan.id}
                className={`relative flex flex-col border border-border/80 rounded-xl bg-card shadow-xs transition-all duration-300 hover:shadow-md ${
                  plan.isPopular ? "border-primary shadow-sm ring-1 ring-primary/20" : ""
                } ${plan.status !== "active" ? "opacity-75 bg-muted/20" : ""}`}
              >
                {/* Popular / Default / Trial Ribbon */}
                <div className="absolute -top-3 left-4 right-4 flex justify-between items-center gap-1 pointer-events-none">
                  <div className="flex items-center gap-1">
                    {plan.isPopular && (
                      <Badge className="bg-primary text-primary-foreground font-semibold text-[11px] gap-1 shadow-xs pointer-events-auto">
                        <Flame className="h-3 w-3 fill-current" />
                        Most Popular
                      </Badge>
                    )}
                    {isDefaultPlan && (
                      <Badge className="bg-amber-500 text-white font-semibold text-[11px] gap-1 shadow-xs pointer-events-auto">
                        <Star className="h-3 w-3 fill-current" />
                        Default Signup
                      </Badge>
                    )}
                  </div>

                  {plan.isTrial && (
                    <Badge
                      variant="secondary"
                      className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 font-semibold text-[11px] gap-1 pointer-events-auto"
                    >
                      <Clock className="h-3 w-3" />
                      3-Day Free Trial
                    </Badge>
                  )}
                </div>

                <CardHeader className="pt-6 pb-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <CardTitle className="text-lg font-bold tracking-tight">{plan.name}</CardTitle>
                        {plan.planType === "custom" && (
                          <Badge
                            variant="outline"
                            className="text-[10px] bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20"
                          >
                            Custom Plan
                          </Badge>
                        )}
                      </div>
                      <CardDescription className="text-xs line-clamp-2 mt-1">
                        {plan.description || "Comprehensive enterprise HRM & ERP capabilities."}
                      </CardDescription>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge
                        variant={plan.status === "active" ? "default" : "secondary"}
                        className={`text-[10px] uppercase font-semibold ${
                          plan.status === "active"
                            ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {plan.status}
                      </Badge>
                    </div>
                  </div>

                  {/* Price display */}
                  <div className="pt-4 border-t mt-3">
                    {pricing.isPerUser ? (
                      <div>
                        <div className="flex items-baseline gap-2 flex-wrap">
                          {pricing.hasDiscount && pricing.unitOriginal && (
                            <del className="text-sm font-semibold text-muted-foreground line-through tabular-nums">
                              {formatSystemAmount(pricing.unitOriginal, { showDecimals: false })}
                            </del>
                          )}
                          <span className="text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
                            {formatSystemAmount(pricing.unitSelling, { showDecimals: false })}
                          </span>
                          <span className="text-xs text-muted-foreground font-medium">/ user / mo</span>
                          {pricing.hasDiscount && (
                            <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-[10px] border-emerald-500/20 ml-1">
                              Save {pricing.discountPercent}%
                            </Badge>
                          )}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                          <span>
                            Total:{" "}
                            <strong className="text-foreground">
                              {formatSystemAmount(pricing.totalSelling, { showDecimals: false })}
                            </strong>
                          </span>
                          <span className="text-[11px]">
                            ({pricing.userCount} users &bull; {getDurationLabel(selectedDuration)})
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-baseline gap-2 flex-wrap">
                          {pricing.hasDiscount && pricing.unitOriginal && (
                            <del className="text-base font-semibold text-muted-foreground line-through tabular-nums">
                              {formatSystemAmount(pricing.unitOriginal, { showDecimals: false })}
                            </del>
                          )}
                          <span className="text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
                            {formatSystemAmount(pricing.totalSelling, { showDecimals: false })}
                          </span>
                          <span className="text-xs text-muted-foreground font-medium">
                            / {getDurationLabel(selectedDuration)}
                          </span>
                          {pricing.hasDiscount && (
                            <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-[10px] border-emerald-500/20 ml-1">
                              Save {pricing.discountPercent}%
                            </Badge>
                          )}
                        </div>

                        {selectedDuration === "1_year" && (
                          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
                            Effective {formatSystemAmount(pricing.totalSelling / 12, { showDecimals: false })} / month
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="flex-1 space-y-4 pb-4">
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-muted/40 border border-border/40 text-xs">
                    <span className="text-muted-foreground font-medium flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-primary" />
                      {pricing.isPerUser ? "Billable User Basis" : "Combined User Limit"}
                    </span>
                    <span className="font-bold text-foreground">
                      {pricing.isPerUser
                        ? `${pricing.userCount} Configured Users (Up to 99,999)`
                        : userQuota
                        ? `Up to ${userQuota} Users`
                        : "Unlimited Users"}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      Features & Entitlements
                    </p>
                    <ul className="space-y-1.5 text-xs">
                      {(plan.features || []).slice(0, 6).map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                          <span className="text-foreground/90">{feat}</span>
                        </li>
                      ))}
                      {(plan.features || []).length > 6 && (
                        <li className="text-[11px] text-muted-foreground pl-5.5 font-medium">
                          +{(plan.features || []).length - 6} more capabilities
                        </li>
                      )}
                    </ul>
                  </div>

                  <div className="pt-2 border-t">
                    <button
                      type="button"
                      onClick={() => setSelectedSubscribersPlan(plan)}
                      className="w-full flex items-center justify-between text-xs p-2 rounded-md hover:bg-muted/50 transition-colors text-muted-foreground hover:text-foreground group"
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        <Users className="h-3.5 w-3.5 text-primary" />
                        {activeSubs} {activeSubs === 1 ? "Subscriber" : "Subscribers"}
                      </span>
                      <span className="text-[11px] text-primary group-hover:underline">View tenants &rarr;</span>
                    </button>
                  </div>
                </CardContent>

                <CardFooter className="pt-3 border-t bg-muted/10 flex flex-col gap-2">
                  <div className="w-full flex items-center justify-between gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEditModal(plan)}
                      className="flex-1 gap-1.5 text-xs h-8"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={duplicatePlanMutation.isPending && duplicatePlanMutation.variables === plan.id}
                      onClick={() => duplicatePlanMutation.mutate(plan.id)}
                      className="gap-1.5 text-xs h-8"
                      title="Duplicate Plan"
                    >
                      {duplicatePlanMutation.isPending && duplicatePlanMutation.variables === plan.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Duplicate
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRequestDeletePlan(plan)}
                      className="h-8 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      title="Delete Plan"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <Button
                    variant={isDefaultPlan ? "secondary" : "ghost"}
                    size="sm"
                    disabled={isDefaultPlan || makeDefaultMutation.isPending}
                    onClick={() => setPlanToMakeDefault(plan)}
                    className="w-full h-7.5 text-[11px] gap-1.5 font-semibold"
                  >
                    <Star className={`h-3 w-3 ${isDefaultPlan ? "fill-amber-500 text-amber-500" : "text-amber-600"}`} />
                    {isDefaultPlan ? "Active Default Signup Plan" : "Make Default Signup Plan"}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* CREATE / EDIT PLAN DIALOG */}
      <Dialog open={isPlanModalOpen} onOpenChange={setIsPlanModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingPlan?.id ? "Edit Subscription Plan" : "Create New Subscription Plan"}</DialogTitle>
            <DialogDescription>
              Configure duration-specific pricing, original vs selling prices, custom per-user models, and 3-day trial settings.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleFormSubmit} className="space-y-4 pt-2">
            {/* PLAN TYPE SELECTOR */}
            <div className="p-3.5 rounded-lg border bg-muted/20 space-y-2">
              <Label className="text-xs font-bold uppercase tracking-wider text-foreground">Plan Type</Label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, planType: "standard", pricingModel: "fixed" })}
                  className={`p-3 rounded-lg border text-left flex flex-col gap-1 transition-all ${
                    formData.planType === "standard"
                      ? "border-primary bg-primary/5 text-primary ring-1 ring-primary/20"
                      : "border-border bg-card text-muted-foreground hover:border-primary/50"
                  }`}
                >
                  <span className="font-semibold text-xs flex items-center gap-1.5 text-foreground">
                    <Layers className="h-3.5 w-3.5 text-primary" />
                    Standard Plan
                  </span>
                  <span className="text-[11px] text-muted-foreground">Fixed pricing tiers for standard organizations</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, planType: "custom" })}
                  className={`p-3 rounded-lg border text-left flex flex-col gap-1 transition-all ${
                    formData.planType === "custom"
                      ? "border-primary bg-primary/5 text-primary ring-1 ring-primary/20"
                      : "border-border bg-card text-muted-foreground hover:border-primary/50"
                  }`}
                >
                  <span className="font-semibold text-xs flex items-center gap-1.5 text-foreground">
                    <Calculator className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                    Custom Plan
                  </span>
                  <span className="text-[11px] text-muted-foreground">Flexible fixed or per-user dynamic pricing model</span>
                </button>
              </div>

              {formData.planType === "custom" && (
                <div className="pt-2 border-t mt-2 space-y-1.5">
                  <Label className="text-xs font-semibold">Custom Pricing Model</Label>
                  <div className="grid grid-cols-2 gap-3">
                    <label
                      className={`flex items-center gap-2 p-2 rounded-md border text-xs cursor-pointer ${
                        formData.pricingModel === "fixed" ? "bg-primary/5 border-primary font-semibold" : "bg-card"
                      }`}
                    >
                      <input
                        type="radio"
                        name="pricingModel"
                        value="fixed"
                        checked={formData.pricingModel === "fixed"}
                        onChange={() => setFormData({ ...formData, pricingModel: "fixed" })}
                        className="text-primary"
                      />
                      Fixed Price
                    </label>

                    <label
                      className={`flex items-center gap-2 p-2 rounded-md border text-xs cursor-pointer ${
                        formData.pricingModel === "per_user" ? "bg-primary/5 border-primary font-semibold" : "bg-card"
                      }`}
                    >
                      <input
                        type="radio"
                        name="pricingModel"
                        value="per_user"
                        checked={formData.pricingModel === "per_user"}
                        onChange={() => setFormData({ ...formData, pricingModel: "per_user" })}
                        className="text-primary"
                      />
                      Per-User Price
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="plan-name">Plan Name *</Label>
                <Input
                  id="plan-name"
                  required
                  placeholder="e.g. Enterprise Sovereign"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="plan-status">Status</Label>
                <select
                  id="plan-status"
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plan-desc">Short Description</Label>
              <Input
                id="plan-desc"
                placeholder="High-level target audience or value proposition..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>

            {formData.planType === "custom" && formData.pricingModel === "per_user" ? (
              <div className="p-3.5 rounded-lg border bg-purple-500/5 border-purple-500/20 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-purple-900 dark:text-purple-300">
                      Per-User Pricing Model (INR)
                    </h4>
                    <p className="text-[11px] text-muted-foreground">Charge based on the number of configured billable seats.</p>
                  </div>
                  <Badge variant="outline"className="text-[10px] border-purple-500/30 text-purple-700 dark:text-purple-300">
                    Per-User Engine
                  </Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Price Per User (Selling) *</Label>
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      required
                      placeholder="100"
                      value={formData.pricePerUser ?? ""}
                      onChange={(e) => setFormData({ ...formData, pricePerUser: Number(e.target.value) || 0 })}
                      className="h-9 text-sm tabular-nums font-semibold"
                    />
                    <p className="text-[10px] text-muted-foreground">Charged to customer</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Original Price Per User</Label>
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="125"
                      value={formData.pricePerUserOriginal ?? ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          pricePerUserOriginal: e.target.value === "" ? null : Number(e.target.value),
                        })
                      }
                      className="h-9 text-sm"
                    />
                    <p className="text-[10px] text-muted-foreground">List price for strikethrough</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Number of Users *</Label>
                    <Input
                      type="number"
                      min="1"
                      max="99999"
                      step="1"
                      required
                      value={formData.billableUsers}
                      onChange={(e) => setFormData({ ...formData, billableUsers: Number(e.target.value) })}
                      className="h-9 text-sm font-semibold"
                    />
                    <p className="text-[10px] text-muted-foreground">Range: 1 to 99,999</p>
                  </div>
                </div>

                {(formData.billableUsers < 1 ||
                  formData.billableUsers > 99999 ||
                  !Number.isInteger(Number(formData.billableUsers))) && (
                  <div className="flex items-center gap-2 p-2 rounded bg-destructive/10 text-destructive text-xs font-medium">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    User count must be a whole integer between 1 and 99,999.
                  </div>
                )}

                {formData.pricePerUserOriginal !== null &&
                  (formData.pricePerUserOriginal || 0) < (formData.pricePerUser || 0) && (
                    <div className="flex items-center gap-2 p-2 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-medium">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      Selling price per user cannot be greater than original price per user.
                    </div>
                  )}

                <div className="p-2.5 rounded-md bg-background border flex items-center justify-between text-xs">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Calculator className="h-3.5 w-3.5 text-purple-600" />
                    Calculated Monthly Total:
                  </span>
                  <div className="text-right">
                    <span className="font-extrabold text-foreground tabular-nums text-sm">
                      {formatSystemAmount((formData.pricePerUser || 0) * (formData.billableUsers || 1))}
                    </span>
                    <span className="text-[11px] text-muted-foreground ml-1.5">
                      ({formatSystemAmount(formData.pricePerUser || 0)} &times; {formData.billableUsers || 1} users)
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-lg border bg-muted/20 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">Duration Pricing (INR)</h4>
                    <p className="text-[11px] text-muted-foreground">
                      Original vs Selling prices for 1 Month and 1 Year billing cycles.
                    </p>
                  </div>
                  <Badge variant="outline"className="text-[10px]">
                    Currency: INR
                  </Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-2.5 rounded-md bg-background border space-y-2">
                    <span className="text-xs font-bold text-primary flex items-center gap-1">
                      <Tag className="h-3 w-3" />
                      1 Month Billing
                    </span>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Selling Price *</Label>
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        required
                        value={formData.priceMonthly}
                        onChange={(e) => setFormData({ ...formData, priceMonthly: Number(e.target.value) })}
                        className="h-8 text-xs tabular-nums font-semibold"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Original Price</Label>
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="Leave blank if no discount"
                        value={formData.priceMonthlyOriginal ?? ""}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            priceMonthlyOriginal: e.target.value === "" ? null : Number(e.target.value),
                          })
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                    {formData.priceMonthlyOriginal !== null && formData.priceMonthlyOriginal > formData.priceMonthly && (
                      <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                        Discount: {formatSystemAmount(formData.priceMonthlyOriginal - formData.priceMonthly)} (
                        {Math.round(
                          ((formData.priceMonthlyOriginal - formData.priceMonthly) / formData.priceMonthlyOriginal) *
                            100
                        )}
                        % off)
                      </p>
                    )}
                    {formData.priceMonthlyOriginal !== null && formData.priceMonthlyOriginal < formData.priceMonthly && (
                      <p className="text-[10px] text-destructive font-medium">
                        Selling price cannot exceed original price.
                      </p>
                    )}
                  </div>

                  <div className="p-2.5 rounded-md bg-background border space-y-2">
                    <span className="text-xs font-bold text-primary flex items-center gap-1">
                      <Tag className="h-3 w-3" />
                      1 Year Billing
                    </span>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Selling Price *</Label>
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        required
                        value={formData.priceAnnual}
                        onChange={(e) => setFormData({ ...formData, priceAnnual: Number(e.target.value) })}
                        className="h-8 text-xs tabular-nums font-semibold"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Original Price</Label>
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="Leave blank if no discount"
                        value={formData.priceAnnualOriginal ?? ""}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            priceAnnualOriginal: e.target.value === "" ? null : Number(e.target.value),
                          })
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                    {formData.priceAnnualOriginal !== null && formData.priceAnnualOriginal > formData.priceAnnual && (
                      <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                        Discount: {formatSystemAmount(formData.priceAnnualOriginal - formData.priceAnnual)} (
                        {Math.round(
                          ((formData.priceAnnualOriginal - formData.priceAnnual) / formData.priceAnnualOriginal) * 100
                        )}
                        % off)
                      </p>
                    )}
                    {formData.priceAnnualOriginal !== null && formData.priceAnnualOriginal < formData.priceAnnual && (
                      <p className="text-[10px] text-destructive font-medium">
                        Selling price cannot exceed original price.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="combined-users" className="text-xs font-semibold">
                  Combined User Limit (Admins + Employees)
                </Label>
                <span className="text-[11px] text-muted-foreground">Leave empty or 0 for unlimited</span>
              </div>
              <Input
                id="combined-users"
                type="number"
                placeholder="e.g. 50"
                value={formData.combinedUserLimit || ""}
                onChange={(e) => setFormData({ ...formData, combinedUserLimit: Number(e.target.value) || 0 })}
                className="h-9 text-xs"
              />
            </div>

            <div className="p-3 rounded-lg border border-border/60 bg-muted/10 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <Shield className="h-3.5 w-3.5" />
                Internal Entitlement Quota (Hidden from Public Cards)
              </div>
              <div className="space-y-1">
                <Label htmlFor="storage-limit" className="text-xs">
                  Storage Quota (GB)
                </Label>
                <Input
                  id="storage-limit"
                  type="number"
                  placeholder="e.g. 10"
                  value={formData.storageLimitGb || ""}
                  onChange={(e) => setFormData({ ...formData, storageLimitGb: Number(e.target.value) || 0 })}
                  className="h-8 text-xs max-w-xs"
                />
              </div>
            </div>

            <div className="p-3 rounded-lg border bg-emerald-500/5 border-emerald-500/20 space-y-2">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                    3-Day Free Trial Eligibility
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Allow new tenants to activate an exact 3-day evaluation on this plan
                  </p>
                </div>
                <Switch
                  checked={formData.isTrial}
                  onCheckedChange={(checked) => setFormData({ ...formData, isTrial: checked })}
                />
              </div>

              {formData.isTrial && (
                <div className="pt-2 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                  <Clock className="h-3.5 w-3.5" />
                  <span>
                    Fixed trial duration: <strong>3 Days</strong> from tenant activation timestamp.
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="plan-features">Features & Entitlements (One per line)</Label>
                <span className="text-[11px] text-muted-foreground">Rendered as feature entitlements</span>
              </div>
              <Textarea
                id="plan-features"
                rows={4}
                placeholder="Core HR & Employee Directory&#10;Biometric Attendance & Leave&#10;Employee Self-Service Portal"
                value={formData.featuresText}
                onChange={(e) => setFormData({ ...formData, featuresText: e.target.value })}
                className="text-xs"
              />
            </div>

            <div className="p-3 rounded-lg border border-border/70 bg-muted/15 space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">Included Core Application Modules</Label>
                <span className="text-[11px] text-muted-foreground">
                  Selected: {formData.includedCoreModules.length}/{CORE_MODULES.length}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CORE_MODULES.map((mod) => {
                  const checked = formData.includedCoreModules.includes(mod.key);
                  return (
                    <label
                      key={mod.key}
                      className="flex items-center gap-2 p-2 rounded-md border border-border/60 bg-card text-xs cursor-pointer hover:bg-muted/40"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setFormData((prev) => ({
                            ...prev,
                            includedCoreModules: checked
                              ? prev.includedCoreModules.filter((k) => k !== mod.key)
                              : [...prev.includedCoreModules, mod.key],
                          }))
                        }
                        className="rounded border-border"
                      />
                      <span className="font-medium text-foreground">{mod.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {catalogAddons.length > 0 && (
              <div className="p-3 rounded-lg border border-border/70 bg-muted/15 space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Included Layer-2 Add-ons Bundle</Label>
                  <span className="text-[11px] text-muted-foreground">
                    Selected: {formData.includedAddonIds.length}/{catalogAddons.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                  {catalogAddons.map((addon) => {
                    const slug = addon.slug.toLowerCase();
                    const checked = formData.includedAddonIds.some((s) => s.toLowerCase() === slug);
                    return (
                      <label
                        key={addon.id || addon.slug}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-md border border-border/60 bg-card text-xs cursor-pointer hover:bg-muted/40"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setFormData((prev) => ({
                              ...prev,
                              includedAddonIds: checked
                                ? prev.includedAddonIds.filter((s) => s.toLowerCase() !== slug)
                                : [...prev.includedAddonIds, addon.slug],
                            }))
                          }
                          className="rounded border-border"
                        />
                        <span className="truncate font-medium text-foreground">{addon.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t">
              <div className="flex items-center justify-between p-2 rounded-md border">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium">Most Popular</p>
                  <p className="text-[10px] text-muted-foreground">Highlight with badge</p>
                </div>
                <Switch
                  checked={formData.isPopular}
                  onCheckedChange={(checked) => setFormData({ ...formData, isPopular: checked })}
                />
              </div>

              <div className="flex items-center justify-between p-2 rounded-md border">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium">Public in CMS</p>
                  <p className="text-[10px] text-muted-foreground">Show on /pricing</p>
                </div>
                <Switch
                  checked={formData.isPublic}
                  onCheckedChange={(checked) => setFormData({ ...formData, isPublic: checked })}
                />
              </div>

              <div className="flex items-center justify-between p-2 rounded-md border">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium">Sort Order</p>
                  <p className="text-[10px] text-muted-foreground">Display sequence</p>
                </div>
                <Input
                  type="number"
                  min="0"
                  value={formData.sortOrder}
                  onChange={(e) => setFormData({ ...formData, sortOrder: Number(e.target.value) || 0 })}
                  className="h-8 w-16 text-xs text-right"
                />
              </div>
            </div>

            <DialogFooter className="pt-3 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsPlanModalOpen(false)}
                disabled={savePlanMutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savePlanMutation.isPending} className="gap-2">
                {savePlanMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingPlan?.id ? "Update Plan" : "Create Plan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* SUBSCRIBERS INSPECTOR DIALOG */}
      <Dialog
        open={Boolean(selectedSubscribersPlan)}
        onOpenChange={(open) => !open && setSelectedSubscribersPlan(null)}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              Subscribers: {selectedSubscribersPlan?.name}
            </DialogTitle>
            <DialogDescription>Active and past tenant workspaces subscribed to this plan.</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 pt-2">
            {!selectedSubscribersPlan?.subscriptions || selectedSubscribersPlan.subscriptions.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No active tenant subscriptions found for this plan.
              </div>
            ) : (
              <div className="border rounded-md divide-y max-h-72 overflow-y-auto">
                {selectedSubscribersPlan.subscriptions.map((sub) => (
                  <div key={sub.id} className="p-3 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-foreground">{sub.tenant?.name || "Workspace"}</p>
                      <p className="text-[11px] text-muted-foreground">Slug: {sub.tenant?.slug || sub.tenantId}</p>
                    </div>
                    <div className="text-right space-y-0.5">
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${
                          sub.status === "active"
                            ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {sub.status}
                      </Badge>
                      <p className="text-[10px] text-muted-foreground">
                        {sub.expiresAt ? `Expires: ${new Date(sub.expiresAt).toLocaleDateString()}` : "Ongoing"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedSubscribersPlan(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DELETE PLAN CONFIRMATION DIALOG */}
      <ConfirmationDialog
        open={Boolean(planToDelete)}
        onOpenChange={(open) => !open && setPlanToDelete(null)}
        title={`Delete plan "${planToDelete?.name}"?`}
        description="This permanently removes the subscription plan from the catalog. Plans with active subscribers cannot be deleted."
        confirmLabel="Delete Plan"
        variant="destructive"
        isLoading={deletePlanMutation.isPending}
        onConfirm={() => {
          if (planToDelete) deletePlanMutation.mutate(planToDelete.id);
        }}
      />

      {/* MAKE DEFAULT PLAN CONFIRMATION DIALOG */}
      <ConfirmationDialog
        open={Boolean(planToMakeDefault)}
        onOpenChange={(open) => !open && setPlanToMakeDefault(null)}
        title={`Set "${planToMakeDefault?.name}" as Default Signup Plan?`}
        description="New workspaces created during self-service onboarding will automatically inherit this plan unless another tier is explicitly selected."
        confirmLabel="Set as Default"
        variant="default"
        icon={<Star className="size-5" />}
        isLoading={makeDefaultMutation.isPending}
        onConfirm={() => {
          if (planToMakeDefault) makeDefaultMutation.mutate(planToMakeDefault.id);
        }}
      />
    </div>
  );
}

export default SuperAdminPlansPage;
