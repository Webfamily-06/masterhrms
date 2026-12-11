'use client';

import { Suspense } from "react";
import { PlatformIntegrationsStudio } from "@/components/super/integrations/PlatformIntegrationsStudio";
import { PlatformProductivityOAuthPanel } from "@/components/super/integrations/PlatformProductivityOAuthPanel";
import { PlatformDigitalWalletPanel } from "@/components/super/integrations/PlatformDigitalWalletPanel";

export default function SuperIntegrationsPage() {
  return (
    <Suspense fallback={<div className="text-xs text-muted-foreground">Loading integrations...</div>}>
      <PlatformIntegrationsStudio />
      <div className="w-full min-w-0 space-y-6 page-enter">
        <PlatformDigitalWalletPanel />
        <PlatformProductivityOAuthPanel />
      </div>
    </Suspense>
  );
}
