"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Clock, Headphones, CheckCircle2 } from "lucide-react";

const SLA_TIERS = [
  {
    priority: "Urgent (P0)",
    firstResponse: "15 mins",
    resolutionTarget: "4 hours",
    coverage: "24×7 Platform On-Call",
    tone: "destructive" as const,
    examples: "Production outage, login lockout, payroll disbursement blocker",
  },
  {
    priority: "High (P1)",
    firstResponse: "1 hour",
    resolutionTarget: "8 business hours",
    coverage: "Business + Extended Hours",
    tone: "warning" as const,
    examples: "Statutory filing mismatch, integration sync error, role access issue",
  },
  {
    priority: "Medium (P2)",
    firstResponse: "4 business hours",
    resolutionTarget: "2 business days",
    coverage: "Standard Support Hours",
    tone: "info" as const,
    examples: "Template customization, custom domain DNS guidance, data export questions",
  },
  {
    priority: "Low (P3)",
    firstResponse: "1 business day",
    resolutionTarget: "5 business days",
    coverage: "Standard Support Hours",
    tone: "soft" as const,
    examples: "Feature requests, workflow optimization consultations, general training",
  },
];

export default function SupportSlaTab() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Platform Uptime Target</p>
              <p className="text-lg font-bold text-foreground">99.95% SLA</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Urgent First Response</p>
              <p className="text-lg font-bold text-foreground">&lt; 15 Minutes</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="size-10 rounded-xl bg-sky-500/10 text-sky-600 flex items-center justify-center shrink-0">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Escalation Channel</p>
              <p className="text-lg font-bold text-foreground">Direct Engineering Desk</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Platform Support Response &amp; Resolution SLA Matrix
          </CardTitle>
          <CardDescription className="text-xs">
            Guaranteed turnaround commitments by ticket severity for your workspace plan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border/80 text-muted-foreground">
                  <th className="py-2.5 px-3 font-semibold">Severity</th>
                  <th className="py-2.5 px-3 font-semibold">First Response</th>
                  <th className="py-2.5 px-3 font-semibold">Target Resolution</th>
                  <th className="py-2.5 px-3 font-semibold">Coverage</th>
                  <th className="py-2.5 px-3 font-semibold">Typical Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {SLA_TIERS.map((tier) => (
                  <tr key={tier.priority}>
                    <td className="py-3 px-3">
                      <Badge variant={tier.tone} className="text-[11px]">
                        {tier.priority}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 font-semibold text-foreground">{tier.firstResponse}</td>
                    <td className="py-3 px-3 font-medium text-foreground">{tier.resolutionTarget}</td>
                    <td className="py-3 px-3 text-muted-foreground">{tier.coverage}</td>
                    <td className="py-3 px-3 text-muted-foreground">{tier.examples}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
