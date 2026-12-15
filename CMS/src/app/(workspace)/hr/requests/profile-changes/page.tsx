"use client";

import { useEffect } from "react";
import { useNavigate } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { ProfileChangeRequestsPanel } from "@/components/approvals/profile-change-requests-panel";

export default function CMSHRProfileChangeRequestsPage() {
  const navigate = useNavigate();

  useEffect(() => {
    navigate({ to: "/hr/approvals" as any, replace: true });
  }, [navigate]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Profile Change Requests Queue"
        description="Redirecting to Approvals Center..."
        breadcrumbs={[
          { label: "HR Workspace", href: "/hr" },
          { label: "Approvals Center", href: "/hr/approvals" },
          { label: "Profile Change Requests" },
        ]}
      />
      <ProfileChangeRequestsPanel />
    </div>
  );
}
