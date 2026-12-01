'use client';

import { Suspense } from "react";
import { PlatformIntegrationsStudio } from "@/components/super/integrations/PlatformIntegrationsStudio";
import { PlatformProductivityOAuthPanel } from "@/components/super/integrations/PlatformProductivityOAuthPanel";

export default function SuperIntegrationsPage() {
  return (
    <Suspense fallback={<div className="p-6 max-w-7xl mx-auto text-xs text-muted-foreground">Loading integrations...</div>}>
      <PlatformIntegrationsStudio />
      <div className="px-4 lg:px-6 pb-10 max-w-7xl mx-auto">
        <PlatformProductivityOAuthPanel />
      </div>
    </Suspense>
  );
}
