'use client';

import { ManageRolesConsole } from "@/components/roles/manage-roles-console";

export default function TenantRolesPage() {
  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <ManageRolesConsole />
    </div>
  );
}
