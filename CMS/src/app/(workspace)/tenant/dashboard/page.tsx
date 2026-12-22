"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { TenantTabLoader } from "../_shared/use-tenant-tab";

const TenantDashboardContent = dynamic(
  () => import("./_tabs/dashboard-content"),
  {
    ssr: false,
    loading: () => <TenantTabLoader label="Loading Tenant Executive Dashboard..." />,
  }
);

export default function TenantDashboardPage() {
  return (
    <Suspense fallback={<TenantTabLoader label="Loading Tenant Executive Dashboard..." />}>
      <TenantDashboardContent />
    </Suspense>
  );
}
