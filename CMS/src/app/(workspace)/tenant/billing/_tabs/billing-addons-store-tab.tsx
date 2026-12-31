'use client';

import { useState, useMemo, useEffect, useId } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link } from "@/lib/router-compat";
import { api } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { PlanGuard } from "@/components/plan-guard";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import TenantAddonStorefront from "@/components/addons/tenant-addon-storefront";

type UnifiedSuiteDomain =
  | "Platform & AI"
  | "People & HR"
  | "Finance & Payments"
  | "Operations & Projects"
  | "Comms & Security"
  | "Industry Verticals";

type SuiteConnector = {
  key: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  defaultEnabled: boolean;
  legacySlug?: string;
  readiness: "live" | "planned";
  enabled: boolean;
};

type UnifiedSuiteItem = {
  suiteId: string;
  slug: string;
  name: string;
  domain: UnifiedSuiteDomain;
  phase: number;
  readiness: "live" | "planned";
  tagline: string;
  description: string;
  icon: string;
  isCoreIncluded: boolean;
  installableSlug: string;
  primaryRoute: string;
  consolidatedWorkdoCount: number;
  consolidatedSlugs: string[];
  isInstalled: boolean;
  isEnabled: boolean;
  isDisabled: boolean;
  isPlanIncluded: boolean;
  isFree: boolean;
  canDisable: boolean;
  canConfigureConnectors: boolean;
  lifecycleStatus: "enabled" | "disabled" | "available" | "planned";
  allowedAction: "open" | "install" | "purchase" | "enable" | "planned";
  matchedActiveSlugs: string[];
  connectors: SuiteConnector[];
  activeConnectorsCount: number;
  totalConnectorsCount: number;
};

type UnifiedSuitesSummary = {
  totalSuites: number;
  activeSuites: number;
  disabledSuites: number;
  availableSuites: number;
  liveSuites: number;
  plannedSuites: number;
  totalConsolidatedCapabilities: number;
  totalConnectors: number;
  activeConnectors: number;
};

const DOMAIN_FILTERS: Array<{ id: "All Suites" | UnifiedSuiteDomain; label: string; icon: string }> = [
  { id: "All Suites", label: "All Suites", icon: "ph-squares-four" },
  { id: "Platform & AI", label: "Platform & AI", icon: "ph-sparkle" },
  { id: "People & HR", label: "People & HR", icon: "ph-users-three" },
  { id: "Finance & Payments", label: "Finance & Payments", icon: "ph-bank" },
  { id: "Operations & Projects", label: "Operations & Projects", icon: "ph-kanban" },
  { id: "Comms & Security", label: "Comms & Security", icon: "ph-shield-check" },
  { id: "Industry Verticals", label: "Industry Verticals", icon: "ph-buildings" },
];

type StatusFilter = "all" | "active" | "available" | "planned";

function getDomainAccentClasses(domain: UnifiedSuiteDomain): string {
  switch (domain) {
    case "Platform & AI":
      return "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20";
    case "People & HR":
      return "bg-primary/10 text-primary border-primary/20";
    case "Finance & Payments":
      return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
    case "Operations & Projects":
      return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
    case "Comms & Security":
      return "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20";
    case "Industry Verticals":
      return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
    default:
      return "bg-primary/10 text-primary border-primary/20";
  }
}

export default function TenantAddonPage() {
  const qc = useQueryClient();
  const dialogIdPrefix = useId();
  const { data: profile } = useCurrentProfile();
  const tenantId = profile?.tenant_id || profile?.tenantId || "";

  const [viewMode, setViewMode] = useState<"suites" | "catalog">(() => {
    if (typeof window === "undefined") return "suites";
    const params = new URLSearchParams(window.location.search);
    if (params.get("addon") || params.get("view") === "catalog") {
      return "catalog";
    }
    return "suites";
  });

  const [selectedDomain, setSelectedDomain] = useState<"All Suites" | UnifiedSuiteDomain>("All Suites");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [busySuiteSlug, setBusySuiteSlug] = useState<string | null>(null);

  // Connector Configuration / Preview Dialog state
  const [activeSuiteForDialog, setActiveSuiteForDialog] = useState<UnifiedSuiteItem | null>(null);
  const [draftConnectors, setDraftConnectors] = useState<Record<string, boolean>>({});
  const [savingConnectors, setSavingConnectors] = useState(false);

  const {
    data: suitesPayload,
    isLoading: isSuitesLoading,
    isError: isSuitesError,
    refetch: refetchSuites,
  } = useQuery({
    queryKey: ["unified-addon-suites", tenantId],
    queryFn: async () => {
      const res: any = await api.get("/addons/suites");
      const data = res?.data || res || {};
      const suites: UnifiedSuiteItem[] = Array.isArray(data.suites) ? data.suites : [];
      const summary: UnifiedSuitesSummary = data.summary || {
        totalSuites: suites.length,
        activeSuites: suites.filter((s) => s.isEnabled).length,
        disabledSuites: suites.filter((s) => s.isDisabled).length,
        availableSuites: suites.filter((s) => !s.isInstalled && s.readiness === "live").length,
        liveSuites: suites.filter((s) => s.readiness === "live").length,
        plannedSuites: suites.filter((s) => s.readiness === "planned").length,
        totalConsolidatedCapabilities: suites.reduce((sum, s) => sum + (s.consolidatedWorkdoCount || 0), 0),
        totalConnectors: suites.reduce((sum, s) => sum + (s.totalConnectorsCount || 0), 0),
        activeConnectors: suites
          .filter((s) => s.isEnabled)
          .reduce((sum, s) => sum + (s.activeConnectorsCount || 0), 0),
      };
      return { suites, summary };
    },
    enabled: !!tenantId && viewMode === "suites",
    staleTime: 60 * 1000,
  });

  const suites = suitesPayload?.suites || [];
  const summary = suitesPayload?.summary;

  // Keep open dialog synchronized if background refetch updates suite data
  useEffect(() => {
    if (!activeSuiteForDialog) return;
    const fresh = suites.find((s) => s.slug === activeSuiteForDialog.slug);
    if (fresh && fresh !== activeSuiteForDialog && !savingConnectors) {
      setActiveSuiteForDialog(fresh);
    }
  }, [suites, activeSuiteForDialog, savingConnectors]);

  const domainCounts = useMemo(() => {
    const counts: Record<string, number> = { "All Suites": suites.length };
    for (const s of suites) {
      counts[s.domain] = (counts[s.domain] || 0) + 1;
    }
    return counts;
  }, [suites]);

  const filteredSuites = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return suites.filter((suite) => {
      if (selectedDomain !== "All Suites" && suite.domain !== selectedDomain) {
        return false;
      }
      if (statusFilter === "active" && !suite.isEnabled) {
        return false;
      }
      if (statusFilter === "available" && (suite.isEnabled || suite.readiness !== "live")) {
        return false;
      }
      if (statusFilter === "planned" && suite.readiness !== "planned") {
        return false;
      }
      if (q) {
        const matchesMeta =
          suite.name.toLowerCase().includes(q) ||
          suite.tagline.toLowerCase().includes(q) ||
          suite.description.toLowerCase().includes(q) ||
          suite.domain.toLowerCase().includes(q) ||
          suite.consolidatedSlugs.some((slug) => slug.toLowerCase().includes(q)) ||
          suite.connectors.some(
            (c) =>
              c.name.toLowerCase().includes(q) ||
              c.description.toLowerCase().includes(q) ||
              c.category.toLowerCase().includes(q)
          );
        if (!matchesMeta) return false;
      }
      return true;
    });
  }, [suites, selectedDomain, statusFilter, searchQuery]);

  const hasDirtyConnectors = useMemo(() => {
    if (!activeSuiteForDialog) return false;
    return activeSuiteForDialog.connectors.some(
      (c) => Boolean(draftConnectors[c.key]) !== Boolean(c.enabled)
    );
  }, [activeSuiteForDialog, draftConnectors]);

  function openConnectorDialog(suite: UnifiedSuiteItem) {
    const initialDraft: Record<string, boolean> = {};
    suite.connectors.forEach((c) => {
      initialDraft[c.key] = Boolean(c.enabled);
    });
    setDraftConnectors(initialDraft);
    setActiveSuiteForDialog(suite);
  }

  function closeConnectorDialog() {
    if (savingConnectors) return;
    setActiveSuiteForDialog(null);
    setDraftConnectors({});
  }

  async function invalidateMarketplaceQueries() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["unified-addon-suites", tenantId] }),
      qc.invalidateQueries({ queryKey: ["commerce-catalog", tenantId] }),
      qc.invalidateQueries({ queryKey: ["tenant-addon-entitlements"] }),
      qc.invalidateQueries({ queryKey: ["addon-entitlements"] }),
      qc.invalidateQueries({ queryKey: ["current-session-user"] }),
    ]);
  }

  async function handleInstallSuite(suite: UnifiedSuiteItem) {
    if (!tenantId) {
      toast.error("Authenticated workspace context required.");
      return;
    }
    const targetSlug = suite.installableSlug || suite.slug;
    try {
      setBusySuiteSlug(suite.slug);
      const res: any = await api.post(`/addons/${encodeURIComponent(targetSlug)}/install`);
      const data = res?.data || res || {};
      toast.success(data.message || `${suite.name} activated for your workspace.`);
      await invalidateMarketplaceQueries();
    } catch (err: any) {
      const msg = err?.message || "Failed to install suite.";
      if (msg.toLowerCase().includes("payment") || msg.toLowerCase().includes("commercial")) {
        toast.info("This suite requires commercial checkout. Opening billing catalog...");
        handleOpenBillingForSuite(suite);
      } else {
        toast.error(msg);
      }
    } finally {
      setBusySuiteSlug(null);
    }
  }

  async function handleEnableSuite(suite: UnifiedSuiteItem) {
    if (!tenantId) {
      toast.error("Authenticated workspace context required.");
      return;
    }
    try {
      setBusySuiteSlug(suite.slug);
      const res: any = await api.post(`/addons/${encodeURIComponent(suite.slug)}/enable`);
      const data = res?.data || res || {};
      toast.success(data.message || `${suite.name} re-enabled.`);
      await invalidateMarketplaceQueries();
    } catch (err: any) {
      toast.error(err?.message || "Failed to enable suite.");
    } finally {
      setBusySuiteSlug(null);
    }
  }

  async function handleDisableSuite(suite: UnifiedSuiteItem) {
    if (!tenantId) {
      toast.error("Authenticated workspace context required.");
      return;
    }
    try {
      setBusySuiteSlug(suite.slug);
      const res: any = await api.post(`/addons/${encodeURIComponent(suite.slug)}/disable`);
      const data = res?.data || res || {};
      toast.success(data.message || `${suite.name} disabled for this workspace.`);
      await invalidateMarketplaceQueries();
    } catch (err: any) {
      toast.error(err?.message || "Failed to disable suite.");
    } finally {
      setBusySuiteSlug(null);
    }
  }

  function handleOpenBillingForSuite(suite: UnifiedSuiteItem) {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      params.set("tab", params.get("tab") || "addons");
      params.set("addon", suite.installableSlug || suite.slug);
      params.delete("view");
      window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
    }
    setViewMode("catalog");
  }

  function handleSwitchToSuitesView() {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      params.delete("addon");
      params.delete("view");
      if (!params.get("tab")) {
        params.set("tab", "addons");
      }
      window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
    }
    setViewMode("suites");
  }

  function handleSwitchToCatalogView() {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      params.set("tab", params.get("tab") || "addons");
      params.set("view", "catalog");
      params.delete("addon");
      window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
    }
    setViewMode("catalog");
  }

  async function handleSaveConnectors() {
    if (!activeSuiteForDialog || !tenantId) return;
    try {
      setSavingConnectors(true);
      const res: any = await api.patch(
        `/addons/suites/${encodeURIComponent(activeSuiteForDialog.slug)}/connectors`,
        { connectors: draftConnectors }
      );
      const data = res?.data || res || {};
      if (data?.success === false) {
        throw new Error(data.error || "Failed to update connectors.");
      }
      toast.success(data.message || `Connectors updated for ${activeSuiteForDialog.name}.`);
      await invalidateMarketplaceQueries();
      setActiveSuiteForDialog(null);
      setDraftConnectors({});
    } catch (err: any) {
      toast.error(err?.message || "Failed to save suite connectors.");
    } finally {
      setSavingConnectors(false);
    }
  }

  if (viewMode === "catalog") {
    return (
      <div className="w-full min-w-0 space-y-4 page-enter">
        <div className="w-full min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-border/80 bg-card shadow-xs">
            <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
              <div className="size-8 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                <i className="ph-duotone ph-squares-four text-base" />
              </div>
              <div>
                <p className="font-semibold text-foreground text-xs">
                  Individual Add-ons &amp; Commercial Billing View
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Complete Razorpay purchases or inspect legacy SKU records, or return to the grouped 18-Suite Marketplace.
                </p>
              </div>
            </div>
            <Button size="sm" variant="primary" onClick={handleSwitchToSuitesView}>
              <i className="ph ph-stack text-sm" />
              <span>Back to Unified Enterprise Suites</span>
            </Button>
          </div>
        </div>
        <TenantAddonStorefront />
      </div>
    );
  }

  const hasActiveFilters =
    selectedDomain !== "All Suites" || statusFilter !== "all" || searchQuery.trim() !== "";

  return (
    <PlanGuard moduleName="Addons Marketplace" requiredPlan="free">
      <div className="w-full min-w-0 space-y-6 page-enter">
        {/* A. ROOT PAGE HEADER */}
        <PageHeader
          title="Enterprise Suites Marketplace"
          description="Unified platform suites consolidating 328 modular HR, AI, Finance, Payment, Operations, Security, and Vertical capabilities with in-suite connector controls."
          badge={
            <Badge variant="soft" className="gap-1.5">
              <i className="ph ph-stack text-xs" />
              <span>{summary?.totalSuites ?? 18} Unified Suites</span>
            </Badge>
          }
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              <Button size="sm" variant="outline" onClick={handleSwitchToCatalogView}>
                <i className="ph ph-receipt text-sm text-primary" />
                <span>Individual SKUs &amp; Billing</span>
              </Button>
              <Button size="sm" variant="soft" asChild>
                <Link to={"/tenant/billing?tab=subscription" as any}>
                  <i className="ph ph-credit-card text-sm" />
                  <span>Manage Subscription</span>
                </Link>
              </Button>
            </div>
          }
        />

        {/* B. LIVE KPI METRICS ROW */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Active Suites"
            value={
              <span className="tabular-nums">
                {summary?.activeSuites ?? 0} / {summary?.totalSuites ?? 18}
              </span>
            }
            description={`${summary?.availableSuites ?? 0} live suites ready to activate`}
            icon={<i className="ph-duotone ph-check-circle text-lg" />}
            variant="success"
            isLoading={isSuitesLoading}
          />
          <StatCard
            title="Consolidated Capabilities"
            value={<span className="tabular-nums">{summary?.totalConsolidatedCapabilities ?? 328}</span>}
            description={`Grouped into ${summary?.totalSuites ?? 18} cohesive enterprise suites`}
            icon={<i className="ph-duotone ph-stack text-lg" />}
            variant="primary"
            isLoading={isSuitesLoading}
          />
          <StatCard
            title="Available Connectors"
            value={
              <span className="tabular-nums">
                {summary?.activeConnectors ?? 0} / {summary?.totalConnectors ?? 0}
              </span>
            }
            description="In-suite connectors active for workspace"
            icon={<i className="ph-duotone ph-plugs-connected text-lg" />}
            variant="info"
            isLoading={isSuitesLoading}
          />
          <StatCard
            title="Platform Readiness"
            value={<span className="tabular-nums">{summary?.liveSuites ?? 0} Live</span>}
            description={`${summary?.plannedSuites ?? 0} roadmap suites scheduled`}
            icon={<i className="ph-duotone ph-rocket-launch text-lg" />}
            variant="purple"
            isLoading={isSuitesLoading}
          />
        </div>

        {/* C. DOMAIN FILTER PILLS + SEARCH & STATUS BAR */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 space-y-4">
            {/* Domain Filter Pills */}
            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter suites by domain">
              {DOMAIN_FILTERS.map((domain) => {
                const isActive = selectedDomain === domain.id;
                const count = domainCounts[domain.id] ?? 0;
                return (
                  <button
                    key={domain.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setSelectedDomain(domain.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      isActive
                        ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                        : "bg-background text-muted-foreground border-border/80 hover:bg-muted/60 hover:text-foreground"
                    }`}
                  >
                    <i className={`ph ${domain.icon} text-sm`} />
                    <span>{domain.label}</span>
                    <span
                      className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded-md ${
                        isActive
                          ? "bg-primary-foreground/20 text-primary-foreground font-semibold"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search Input & Status Quick Filters */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-border/70">
              <div className="relative flex-1 max-w-md">
                <i className="ph ph-magnifying-glass text-sm text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search suites, connectors, or legacy add-on slugs..."
                  className="pl-9 pr-8 h-9 text-sm rounded-lg"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <i className="ph ph-x text-sm" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: "all", label: "All Statuses", icon: "ph-list-bullets" },
                    { id: "active", label: "Active", icon: "ph-check-circle" },
                    { id: "available", label: "Available", icon: "ph-download-simple" },
                    { id: "planned", label: "Roadmap", icon: "ph-clock" },
                  ] as Array<{ id: StatusFilter; label: string; icon: string }>
                ).map((item) => {
                  const active = statusFilter === item.id;
                  return (
                    <Button
                      key={item.id}
                      size="xs"
                      variant={active ? "soft" : "ghost"}
                      onClick={() => setStatusFilter(item.id)}
                    >
                      <i className={`ph ${item.icon} text-xs`} />
                      <span>{item.label}</span>
                    </Button>
                  );
                })}

                {hasActiveFilters && (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setSelectedDomain("All Suites");
                      setStatusFilter("all");
                      setSearchQuery("");
                    }}
                  >
                    <i className="ph ph-arrow-counter-clockwise text-xs" />
                    <span>Reset</span>
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* D. ERROR / LOADING / EMPTY / UNIFIED SUITE CARDS GRID */}
        {isSuitesError ? (
          <Alert variant="danger">
            <div className="flex flex-wrap items-center justify-between gap-3 w-full">
              <div className="flex items-center gap-2 text-xs">
                <i className="ph ph-warning-circle text-base shrink-0" />
                <span>Unable to load Unified Enterprise Suites from server. Verify workspace authentication and retry.</span>
              </div>
              <Button size="xs" variant="outline" onClick={() => refetchSuites()}>
                <i className="ph ph-arrows-clockwise text-xs" />
                <span>Retry</span>
              </Button>
            </div>
          </Alert>
        ) : isSuitesLoading ? (
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="py-20 flex flex-col items-center justify-center gap-3">
              <i className="ph ph-spinner-gap text-3xl text-primary animate-spin" />
              <p className="text-sm text-muted-foreground">Loading Unified Enterprise Suites...</p>
            </CardContent>
          </Card>
        ) : filteredSuites.length === 0 ? (
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="py-16 text-center space-y-3">
              <div className="size-12 rounded-xl bg-muted/60 border border-border/80 flex items-center justify-center mx-auto text-muted-foreground">
                <i className="ph-duotone ph-stack text-2xl" />
              </div>
              <h3 className="text-base font-semibold text-foreground">No matching suites found</h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                No Unified Enterprise Suites matched your current domain, status, or keyword filters.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSelectedDomain("All Suites");
                  setStatusFilter("all");
                  setSearchQuery("");
                }}
              >
                Clear Filters
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredSuites.map((suite) => {
              const isBusy = busySuiteSlug === suite.slug;
              const visibleConnectors = suite.connectors.slice(0, 4);
              const hiddenConnectorCount = Math.max(0, suite.connectors.length - visibleConnectors.length);

              return (
                <Card
                  key={suite.suiteId}
                  className={`flex flex-col justify-between overflow-hidden rounded-xl border bg-card shadow-xs hover:shadow-md transition-all duration-200 ${
                    suite.isDisabled
                      ? "border-amber-500/40"
                      : suite.isEnabled
                        ? "border-emerald-500/40"
                        : "border-border/80"
                  }`}
                >
                  <CardContent className="p-4 flex-1 flex flex-col gap-3.5">
                    {/* Top Row: Suite Icon + Readiness & Entitlement Badges */}
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`size-11 rounded-xl border flex items-center justify-center shrink-0 shadow-2xs ${getDomainAccentClasses(
                          suite.domain
                        )}`}
                      >
                        <i className={`ph-duotone ${suite.icon} text-xl`} />
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center gap-1 flex-wrap justify-end">
                          {suite.isCoreIncluded ? (
                            <Badge variant="success" className="text-[11px] gap-1">
                              <i className="ph ph-shield-check text-xs" />
                              <span>Core Active</span>
                            </Badge>
                          ) : suite.isDisabled ? (
                            <Badge variant="warning" className="text-[11px] gap-1">
                              <i className="ph ph-pause-circle text-xs" />
                              <span>Disabled</span>
                            </Badge>
                          ) : suite.isEnabled ? (
                            <Badge variant="success" className="text-[11px] gap-1">
                              <i className="ph ph-check-circle text-xs" />
                              <span>Active</span>
                            </Badge>
                          ) : suite.readiness === "planned" ? (
                            <Badge variant="warning" className="text-[11px] gap-1">
                              <i className="ph ph-clock text-xs" />
                              <span>Planned</span>
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[11px] text-muted-foreground">
                              Available
                            </Badge>
                          )}

                          <Badge
                            variant={suite.readiness === "live" ? "info" : "secondary"}
                            className="text-[10px] uppercase tracking-wide"
                          >
                            Phase {suite.phase}
                          </Badge>
                        </div>

                        {suite.isPlanIncluded && !suite.isCoreIncluded && (
                          <Badge variant="purple" className="text-[10px]">
                            Included in Plan
                          </Badge>
                        )}
                      </div>
                    </div>

                    {/* Domain + Title + Tagline */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {suite.domain}
                        </p>
                        <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                          {suite.consolidatedWorkdoCount} capabilities
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-foreground leading-snug">
                        {suite.name}
                      </h3>
                      <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                        {suite.tagline}
                      </p>
                    </div>

                    {/* Included Sub-Modules & Connectors Preview */}
                    <div className="space-y-2 pt-2.5 border-t border-border/70 flex-1">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span className="font-semibold uppercase tracking-wider">
                          In-Suite Connectors
                        </span>
                        <span className="tabular-nums font-medium text-foreground">
                          {suite.isEnabled
                            ? `${suite.activeConnectorsCount}/${suite.totalConnectorsCount} active`
                            : `${suite.totalConnectorsCount} connectors`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {visibleConnectors.map((conn) => (
                          <span
                            key={conn.key}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] border ${
                              suite.isEnabled && conn.enabled
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                                : "bg-muted/50 text-muted-foreground border-border/70"
                            }`}
                          >
                            <i className={`ph ${conn.icon} text-xs shrink-0`} />
                            <span className="truncate max-w-[140px]">{conn.name}</span>
                          </span>
                        ))}
                        {hiddenConnectorCount > 0 && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] bg-muted text-muted-foreground border border-border/70">
                            +{hiddenConnectorCount} more
                          </span>
                        )}
                      </div>
                    </div>
                  </CardContent>

                  {/* Action Footer */}
                  <div className="px-4 pb-4 pt-0 flex items-center gap-2">
                    {suite.isEnabled ? (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          className="flex-1"
                          onClick={() => openConnectorDialog(suite)}
                        >
                          <i className="ph ph-sliders-horizontal text-sm" />
                          <span>Configure Connectors</span>
                        </Button>
                        <Button size="sm" variant="outline" className="shrink-0" asChild>
                          <Link to={suite.primaryRoute as any}>
                            <i className="ph ph-arrow-square-out text-sm" />
                            <span>Open</span>
                          </Link>
                        </Button>
                        {suite.canDisable && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="px-2 text-muted-foreground hover:text-destructive shrink-0"
                            disabled={isBusy}
                            onClick={() => handleDisableSuite(suite)}
                            title={`Disable ${suite.name}`}
                            aria-label={`Disable ${suite.name}`}
                          >
                            {isBusy ? (
                              <i className="ph ph-spinner-gap text-sm animate-spin" />
                            ) : (
                              <i className="ph ph-power text-sm" />
                            )}
                          </Button>
                        )}
                      </>
                    ) : suite.isDisabled ? (
                      <>
                        <Button
                          size="sm"
                          variant="warning"
                          className="flex-1"
                          disabled={isBusy}
                          onClick={() => handleEnableSuite(suite)}
                        >
                          {isBusy ? (
                            <i className="ph ph-spinner-gap text-sm animate-spin" />
                          ) : (
                            <i className="ph ph-lightning text-sm" />
                          )}
                          <span>Enable Suite</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openConnectorDialog(suite)}
                        >
                          <span>Details</span>
                        </Button>
                      </>
                    ) : suite.allowedAction === "install" ? (
                      <>
                        <Button
                          size="sm"
                          variant="success"
                          className="flex-1"
                          disabled={isBusy}
                          onClick={() => handleInstallSuite(suite)}
                        >
                          {isBusy ? (
                            <i className="ph ph-spinner-gap text-sm animate-spin" />
                          ) : (
                            <i className="ph ph-download-simple text-sm" />
                          )}
                          <span>{isBusy ? "Activating..." : "Install Suite"}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openConnectorDialog(suite)}
                        >
                          <span>Inspect</span>
                        </Button>
                      </>
                    ) : suite.allowedAction === "purchase" ? (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          className="flex-1"
                          onClick={() => handleOpenBillingForSuite(suite)}
                        >
                          <i className="ph ph-shopping-bag text-sm" />
                          <span>Purchase &amp; Activate</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openConnectorDialog(suite)}
                        >
                          <span>Inspect</span>
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => openConnectorDialog(suite)}
                      >
                        <i className="ph ph-compass text-sm" />
                        <span>Preview Roadmap Connectors</span>
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* E. CONFIGURE CONNECTORS / SUITE INSPECTOR RADIX DIALOG */}
        <Dialog
          open={!!activeSuiteForDialog}
          onOpenChange={(open) => {
            if (!open) closeConnectorDialog();
          }}
        >
          <DialogContent className="sm:max-w-2xl max-h-[88dvh] overflow-y-auto overscroll-contain">
            {activeSuiteForDialog && (
              <div className="space-y-5">
                <DialogHeader>
                  <div className="flex items-start gap-3.5 pr-6">
                    <div
                      className={`size-11 rounded-xl border flex items-center justify-center shrink-0 ${getDomainAccentClasses(
                        activeSuiteForDialog.domain
                      )}`}
                    >
                      <i className={`ph-duotone ${activeSuiteForDialog.icon} text-xl`} />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="outline" className="text-[11px]">
                          {activeSuiteForDialog.domain}
                        </Badge>
                        <Badge variant="info" className="text-[11px]">
                          Phase {activeSuiteForDialog.phase}
                        </Badge>
                        {activeSuiteForDialog.isEnabled ? (
                          <Badge variant="success" className="text-[11px]">
                            Active Suite
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[11px]">
                            {activeSuiteForDialog.readiness === "planned" ? "Roadmap Preview" : "Not Installed"}
                          </Badge>
                        )}
                      </div>
                      <DialogTitle>{activeSuiteForDialog.name}</DialogTitle>
                      <DialogDescription className="text-xs">
                        {activeSuiteForDialog.description}
                      </DialogDescription>
                    </div>
                  </div>
                </DialogHeader>

                {!activeSuiteForDialog.canConfigureConnectors && (
                  <Alert variant="info" className="text-xs">
                    <div className="flex items-center gap-2">
                      <i className="ph ph-info text-base shrink-0" />
                      <span>
                        {activeSuiteForDialog.readiness === "planned"
                          ? `This suite is scheduled for Roadmap Phase ${activeSuiteForDialog.phase}. Preview included connectors below.`
                          : "Install or enable this suite first to persist in-suite connector toggles for your workspace."}
                      </span>
                    </div>
                  </Alert>
                )}

                {/* Connector Toggle Controls */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Suite Connectors ({activeSuiteForDialog.connectors.length})
                    </h4>
                    {activeSuiteForDialog.canConfigureConnectors && (
                      <div className="flex items-center gap-2">
                        {hasDirtyConnectors && (
                          <Badge variant="warning" className="text-[10px]">
                            Unsaved Changes
                          </Badge>
                        )}
                        <Button
                          size="xs"
                          variant="ghost"
                          type="button"
                          onClick={() => {
                            const next: Record<string, boolean> = {};
                            activeSuiteForDialog.connectors.forEach((c) => {
                              next[c.key] = c.readiness === "live";
                            });
                            setDraftConnectors(next);
                          }}
                        >
                          Enable All Live
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    {activeSuiteForDialog.connectors.map((connector) => {
                      const switchId = `${dialogIdPrefix}-conn-${connector.key}`;
                      const checked = Boolean(draftConnectors[connector.key]);
                      return (
                        <div
                          key={connector.key}
                          className={`flex items-start justify-between gap-3 p-3 rounded-xl border transition-colors ${
                            checked
                              ? "border-primary/30 bg-primary/5"
                              : "border-border/80 bg-muted/20"
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div className="size-9 rounded-lg border border-border/80 bg-background flex items-center justify-center shrink-0 text-primary mt-0.5">
                              <i className={`ph-duotone ${connector.icon} text-lg`} />
                            </div>
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <Label
                                  htmlFor={switchId}
                                  className="text-sm font-semibold text-foreground cursor-pointer"
                                >
                                  {connector.name}
                                </Label>
                                <Badge variant="outline" className="text-[10px] py-0">
                                  {connector.category}
                                </Badge>
                                <Badge
                                  variant={connector.readiness === "live" ? "success" : "warning"}
                                  className="text-[10px] py-0 capitalize"
                                >
                                  {connector.readiness}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground leading-relaxed">
                                {connector.description}
                              </p>
                            </div>
                          </div>

                          <div className="pt-1 shrink-0">
                            <Switch
                              id={switchId}
                              checked={checked}
                              disabled={!activeSuiteForDialog.canConfigureConnectors || savingConnectors}
                              onCheckedChange={(nextChecked) =>
                                setDraftConnectors((prev) => ({
                                  ...prev,
                                  [connector.key]: Boolean(nextChecked),
                                }))
                              }
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Legacy Alias Compatibility Note */}
                {activeSuiteForDialog.matchedActiveSlugs.length > 0 && (
                  <div className="p-3 rounded-xl bg-muted/40 border border-border/70 text-xs text-muted-foreground flex items-start gap-2">
                    <i className="ph ph-link-simple text-sm text-primary shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-foreground">Legacy Entitlement Parity: </span>
                      Active via{" "}
                      <span className="font-mono text-[11px] text-foreground">
                        {activeSuiteForDialog.matchedActiveSlugs.join(", ")}
                      </span>
                    </div>
                  </div>
                )}

                <DialogFooter className="flex justify-between sm:justify-between items-center pt-3 border-t border-border/70 gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={closeConnectorDialog}
                    disabled={savingConnectors}
                  >
                    {activeSuiteForDialog.canConfigureConnectors ? "Cancel" : "Close"}
                  </Button>

                  <div className="flex items-center gap-2">
                    {activeSuiteForDialog.canConfigureConnectors ? (
                      <>
                        <Button size="sm" variant="soft" asChild>
                          <Link to={activeSuiteForDialog.primaryRoute as any}>
                            <i className="ph ph-arrow-square-out text-sm" />
                            <span>Open Suite</span>
                          </Link>
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          type="button"
                          disabled={savingConnectors || !hasDirtyConnectors}
                          onClick={handleSaveConnectors}
                        >
                          {savingConnectors ? (
                            <>
                              <i className="ph ph-spinner-gap text-sm animate-spin" />
                              <span>Saving...</span>
                            </>
                          ) : (
                            <>
                              <i className="ph ph-floppy-disk text-sm" />
                              <span>Save Connectors</span>
                            </>
                          )}
                        </Button>
                      </>
                    ) : activeSuiteForDialog.allowedAction === "install" ? (
                      <Button
                        size="sm"
                        variant="success"
                        type="button"
                        disabled={busySuiteSlug === activeSuiteForDialog.slug}
                        onClick={() => {
                          const target = activeSuiteForDialog;
                          closeConnectorDialog();
                          handleInstallSuite(target);
                        }}
                      >
                        <i className="ph ph-download-simple text-sm" />
                        <span>Install Suite</span>
                      </Button>
                    ) : activeSuiteForDialog.allowedAction === "purchase" ? (
                      <Button
                        size="sm"
                        variant="primary"
                        type="button"
                        onClick={() => {
                          const target = activeSuiteForDialog;
                          closeConnectorDialog();
                          handleOpenBillingForSuite(target);
                        }}
                      >
                        <i className="ph ph-shopping-bag text-sm" />
                        <span>Go to Billing Checkout</span>
                      </Button>
                    ) : null}
                  </div>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </PlanGuard>
  );
}
