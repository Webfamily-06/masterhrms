'use client';

import { Suspense } from "react";
import { PlatformIntegrationsStudio } from "@/components/super/integrations/PlatformIntegrationsStudio";

export default function SuperIntegrationsPage() {
  return (
    <Suspense fallback={<div className="text-xs text-muted-foreground">Loading integrations...</div>}>
      <PlatformIntegrationsStudio />
    </Suspense>
  );
}
