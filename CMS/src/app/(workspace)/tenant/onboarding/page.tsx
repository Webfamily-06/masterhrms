"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { TenantTabLoader } from "../_shared/use-tenant-tab";

const OnboardingWizardContent = dynamic(
  () => import("./_tabs/onboarding-wizard-content"),
  {
    ssr: false,
    loading: () => <TenantTabLoader label="Loading Workspace Onboarding Wizard..." />,
  }
);

export default function TenantOnboardingPage() {
  return (
    <Suspense fallback={<TenantTabLoader label="Loading Workspace Onboarding Wizard..." />}>
      <OnboardingWizardContent />
    </Suspense>
  );
}
