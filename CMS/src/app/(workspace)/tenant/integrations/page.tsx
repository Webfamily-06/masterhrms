'use client';

import React, { Suspense } from 'react';
import { TenantIntegrationsStudio } from '@/components/integrations/TenantIntegrationsStudio';
import { AccessDenied } from '@/components/access-denied';
import { usePermissions } from '@/lib/permissions';

export default function TenantIntegrationsPage() {
  const { isWorkspaceAdmin, isSuperAdmin, loading } = usePermissions();
  const isAuthorized = isWorkspaceAdmin || isSuperAdmin;

  if (!loading && !isAuthorized) {
    return (
      <AccessDenied
        moduleName="Tenant Integrations"
        requiredPermission="workspace.integrations.view"
      />
    );
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <Suspense
        fallback={
          <div className="text-xs text-muted-foreground py-8">
            Loading tenant integrations...
          </div>
        }
      >
        <TenantIntegrationsStudio />
      </Suspense>
    </div>
  );
}
