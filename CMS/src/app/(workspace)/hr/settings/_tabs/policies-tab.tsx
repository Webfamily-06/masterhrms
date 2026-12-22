"use client";

import Link from "next/link";
import { Building2, ExternalLink } from "lucide-react";
import { TenantSystemSettingsConsole } from "@/components/settings/tenant-system-settings-console";
import { Button } from "@/components/ui/button";

export default function HrSettingsPoliciesTab() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-muted/30 px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Building2 className="size-4 text-primary shrink-0" />
          <span>
            Company profile, workspace branding, custom domain, SMTP email, and invoice templates are managed centrally in{" "}
            <strong className="text-foreground">Workspace Settings</strong>.
          </span>
        </div>
        <Button asChild variant="outline" size="sm" className="h-8 text-xs gap-1.5">
          <Link href="/tenant/settings">
            Open Workspace Settings <ExternalLink className="size-3" />
          </Link>
        </Button>
      </div>
      <TenantSystemSettingsConsole mode="hr" />
    </div>
  );
}
