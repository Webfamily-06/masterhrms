"use client";

import React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WhatsAppEmbeddedSignupPlugin } from "@/components/whatsapp/WhatsAppEmbeddedSignupPlugin";
import { AccessDenied } from "@/components/access-denied";
import { usePermissions } from "@/lib/permissions";

export default function TenantWhatsAppOnboardingPage() {
  const { isWorkspaceAdmin, isSuperAdmin, profile, loading } = usePermissions();
  const roles = (profile?.roles || []).map((r: any) => String(typeof r === "string" ? r : r?.name || "").toLowerCase());
  const isHrAdmin = roles.some((r: string) => ["hr", "hr_admin", "hr_manager", "tenant_admin", "company_admin", "admin"].includes(r));
  const isAuthorized = isWorkspaceAdmin || isSuperAdmin || isHrAdmin;

  if (!loading && !isAuthorized) {
    return (
      <AccessDenied
        moduleName="WhatsApp Business Onboarding"
        requiredPermission="workspace.integrations.manage"
      />
    );
  }

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="WhatsApp Business Onboarding"
        description="Connect your organization's WhatsApp Business Account via Meta Embedded Signup to activate ESS self-service chat and outbound HR notifications."
        actions={
          <div className="flex items-center gap-2">
            <Link href="/hr/communications/whatsapp-bot">
              <Button variant="outline" size="sm">
                <i className="ph ph-robot mr-1.5" />
                ESS Bot Console
              </Button>
            </Link>
            <Link href="/whatsapp-alerts">
              <Button variant="primary" size="sm">
                <i className="ph ph-bell-ringing mr-1.5" />
                Alerts &amp; Templates
              </Button>
            </Link>
          </div>
        }
      />

      <WhatsAppEmbeddedSignupPlugin />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <i className="ph ph-lock-key text-primary text-base" />
              Tenant-Isolated Credentials
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground leading-relaxed">
            Your Meta Business access token is exchanged server-side and encrypted with AES-256-GCM under your organization&apos;s isolated tenant scope.
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <i className="ph ph-webhooks-logo text-emerald-600 text-base" />
              Automatic Webhook Routing
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground leading-relaxed">
            Once connected, MasterHRMS automatically subscribes your WABA to <code className="font-mono text-[11px]">/api/public/whatsapp-ess/webhook</code> and links your Phone Number ID to your employee directory.
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <i className="ph ph-chat-centered-text text-sky-600 text-base" />
              Inbound ESS + Outbound Templates
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground leading-relaxed">
            Employees immediately unlock leave balance, leave application, attendance, payslips, Form 130, helpdesk tickets, and manager approvals directly on WhatsApp.
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
