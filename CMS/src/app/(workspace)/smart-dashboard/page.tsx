'use client';
import {  createFileRoute, Outlet, useRouterState, redirect  } from "@/src/lib/router-compat";
import { useQueryClient } from "@tanstack/react-query";
import { useCurrentProfile } from "@/lib/session";
import { useNavigationResolver } from "@/lib/navigation-resolver";
import { AddonNotInstalled } from "@/components/addon-not-installed";
import { SmartDashboardNav } from "@/components/smart-dashboard/dashboard-nav";
import { OverviewSection } from "@/components/smart-dashboard/overview-section";
import { toast } from "sonner";



export default function SmartDashboardParentPage() {
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const { data: profile } = useCurrentProfile();
  const tenantId = profile?.tenant_id || profile?.tenant?.id;
  const { isEntitled, isLoading: isNavLoading } = useNavigationResolver();
  const queryClient = useQueryClient();

  const hasEntitlement = isEntitled("smart-dashboard");

  if (!isNavLoading && !hasEntitlement) {
    return (
      <div className="w-full min-w-0 page-enter">
        <AddonNotInstalled
          addonName="Smart Dashboard Analytics"
          addonSlug="smart-dashboard"
          category="Operations"
          description="Unified executive analytics, real-time telemetry, financial KPIs, sales pipelines, and inventory intelligence."
        />
      </div>
    );
  }

  // If URL is a sub-page (e.g. /smart-dashboard/financial), delegate to Outlet
  if (pathname !== "/smart-dashboard" && pathname !== "/smart-dashboard/") {
    return <Outlet />;
  }

  // Canonical Executive Overview page (/smart-dashboard)
  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <SmartDashboardNav
        activeSection="overview"
        onRefresh={() => {
          queryClient.invalidateQueries({ queryKey: ["smart-dashboard-overview", tenantId] });
          toast.info("Refreshed executive overview metrics");
        }}
      />
      <OverviewSection />
    </div>
  );
}
