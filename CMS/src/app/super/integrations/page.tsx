'use client';

import { Suspense } from "react";
import { PlatformIntegrationsStudio } from "@/components/super/integrations/PlatformIntegrationsStudio";
import { PlatformProductivityOAuthPanel } from "@/components/super/integrations/PlatformProductivityOAuthPanel";

export default function SuperIntegrationsPage() {
  return (
    <Suspense fallback={<div className="text-xs text-muted-foreground">Loading integrations...</div>}>
      <PlatformIntegrationsStudio />
      <div className="w-full min-w-0 space-y-6 page-enter">
        <PlatformProductivityOAuthPanel />
      </div>
    </Suspense>
  );
}
