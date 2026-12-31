"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { StatCard } from "@/components/ui/stat-card";
import { ShieldCheck, Save, Clock, CheckCircle2, Ticket, Printer, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

interface SlaTier {
  key: string;
  priority: string;
  responseHours: number;
  resolutionHours: number;
  targetCompliancePct: number;
  active: boolean;
}

interface SlaPolicyResponse {
  tiers?: SlaTier[];
  liveStats?: {
    totalTickets?: number;
    openTickets?: number;
    resolvedTickets?: number;
    slaCompliancePct?: number;
  };
  data?: SlaPolicyResponse;
}

export default function SlaManagementPage() {
  const qc = useQueryClient();
  const [draftTiers, setDraftTiers] = useState<SlaTier[] | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery<SlaPolicyResponse>({
    queryKey: ["helpdesk-sla-policies"],
    queryFn: async () => {
      const res = await api.get<SlaPolicyResponse>("/api/helpdesk/sla-policies");
      return res?.data || res || {};
    },
    retry: false,
  });

  const editableTiers = draftTiers ?? (Array.isArray(data?.tiers) ? data.tiers : []);

  const saveMutation = useMutation({
    mutationFn: async () => api.put("/api/helpdesk/sla-policies", { tiers: editableTiers }),
    onSuccess: () => {
      toast.success("Helpdesk SLA targets saved.");
      setDraftTiers(null);
      qc.invalidateQueries({ queryKey: ["helpdesk-sla-policies"] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Failed to save SLA policies.";
      toast.error(msg);
    },
  });

  const liveStats = data?.liveStats || {
    totalTickets: 0,
    openTickets: 0,
    resolvedTickets: 0,
    slaCompliancePct: 100,
  };

  const updateTierField = (index: number, field: keyof SlaTier, value: number | boolean) => {
    const base = draftTiers ?? editableTiers;
    setDraftTiers(base.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)));
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Service Level Agreement (SLA) Matrix"
        description="Configure response and resolution deadlines per priority tier synced with live helpdesk telemetry."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
              <Printer className="h-4 w-4" />
              Print Policy
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={saveMutation.isPending || editableTiers.length === 0}
              onClick={() => saveMutation.mutate()}
              className="gap-1.5"
            >
              <Save className="h-4 w-4" />
              {saveMutation.isPending ? "Saving..." : "Save SLA Targets"}
            </Button>
          </div>
        }
      />

      {isError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-destructive flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Failed to load SLA policy matrix</p>
              <p className="text-destructive/90">
                {(error as any)?.message || "Unable to fetch tenant helpdesk SLA policies."}
              </p>
            </div>
          </div>
          <Button type="button" size="sm" variant="outline" className="min-h-11 shrink-0" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Live SLA Compliance"
          value={`${liveStats.slaCompliancePct ?? 100}%`}
          description="Resolved vs total tickets"
          icon={<ShieldCheck className="h-4 w-4 text-emerald-600" />}
        />
        <StatCard
          title="Total Tickets"
          value={String(liveStats.totalTickets ?? 0)}
          description="Tracked in workspace helpdesk"
          icon={<Ticket className="h-4 w-4 text-primary" />}
        />
        <StatCard
          title="Open Queue"
          value={String(liveStats.openTickets ?? 0)}
          description="Open & in-progress"
          icon={<Clock className="h-4 w-4 text-amber-600" />}
        />
        <StatCard
          title="Resolved Tickets"
          value={String(liveStats.resolvedTickets ?? 0)}
          description="Closed within SLA workflow"
          icon={<CheckCircle2 className="h-4 w-4 text-sky-600" />}
        />
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Priority SLA Deadlines</CardTitle>
          <CardDescription className="text-xs">
            Adjust response and resolution hour targets persisted directly to tenant configuration.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-8 text-center text-xs text-muted-foreground">Loading SLA matrix...</div>
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Severity Tier</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Response Target (Hrs)</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Resolution Target (Hrs)</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Compliance Goal (%)</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {editableTiers.map((tier, idx) => (
                    <tr key={tier.key} className="border-b border-border/60 last:border-0 hover:bg-muted/40 transition-colors text-xs">
                      <td className="p-3 font-semibold text-foreground">{tier.priority}</td>
                      <td className="p-3">
                        <Input
                          type="number"
                          min={1}
                          value={tier.responseHours}
                          onChange={(e) => updateTierField(idx, "responseHours", Number(e.target.value) || 1)}
                          className="h-8 w-24 text-xs font-mono"
                        />
                      </td>
                      <td className="p-3">
                        <Input
                          type="number"
                          min={1}
                          value={tier.resolutionHours}
                          onChange={(e) => updateTierField(idx, "resolutionHours", Number(e.target.value) || 1)}
                          className="h-8 w-24 text-xs font-mono"
                        />
                      </td>
                      <td className="p-3">
                        <Input
                          type="number"
                          min={50}
                          max={100}
                          step={0.5}
                          value={tier.targetCompliancePct}
                          onChange={(e) => updateTierField(idx, "targetCompliancePct", Number(e.target.value) || 95)}
                          className="h-8 w-24 text-xs font-mono"
                        />
                      </td>
                      <td className="p-3 text-center">
                        <div className="inline-flex items-center justify-center gap-2 min-h-11">
                          <Switch
                            aria-label={`Toggle ${tier.priority} SLA tier`}
                            checked={tier.active !== false}
                            onCheckedChange={(checked) => updateTierField(idx, "active", checked)}
                          />
                          <Badge variant={tier.active !== false ? "success" : "soft"}>
                            {tier.active !== false ? "ACTIVE" : "PAUSED"}
                          </Badge>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
