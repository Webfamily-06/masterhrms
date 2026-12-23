import React from "react";

export const metadata = {
  title: "Workspace Onboarding — MasterHRMS",
};

/**
 * Standalone Onboarding Route Layout — intentionally OUTSIDE `(workspace)`.
 * Guarantees mandatory first-time tenant onboarding renders in a clean,
 * distraction-free full-screen flow and NEVER inside the dashboard shell.
 */
export default function StandaloneOnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
