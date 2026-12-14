"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { toast } from "sonner";

export default function HrEnterpriseIntegrationsPage() {
  const queryClient = useQueryClient();
  const [selectedJob, setSelectedJob] = useState<any>(null);

  const { data: resData, isLoading, error } = useQuery<any>({
    queryKey: ["hr-enterprise-integrations"],
    queryFn: async () => {
      const res: any = await api.get("/hr/enterprise-integrations/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const integrations: any[] = Array.isArray(resData?.integrations) ? resData.integrations : [];
  const jobs: any[] = Array.isArray(resData?.jobs) ? resData.jobs : [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["hr-enterprise-integrations"] });

  const toggleMut = useMutation({
    mutationFn: async ({ key, status }: { key: string; status: string }) =>
      api.put(`/hr/enterprise-integrations/configs/${key}`, { status }),
    onSuccess: () => {
      toast.success("Connector status updated.");
      invalidate();
    },
  });

  const exportMut = useMutation({
    mutationFn: async (exportType: string) => api.post("/hr/enterprise-integrations/export", { exportType }),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      setSelectedJob(data);
      toast.success(`Generated ${data.exportType} export (${data.recordCount} record(s)).`);
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Export failed."),
  });

  const copyPayload = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Export payload copied to clipboard.");
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Enterprise Integrations (SSO, Bank H2H, Tally/Zoho & ChatOps)"
        description="Configure SAML/OIDC SSO providers and export Bank Host-to-Host NEFT salary files, TallyPrime Payroll XML, Zoho Books journals, and Slack/Teams cards."
        actions={
          !addonLocked && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="primary" disabled={exportMut.isPending} onClick={() => exportMut.mutate("bank_h2h_neft")}>
                <ExcelIcon className="size-3.5 mr-1.5" />Bank H2H CSV
              </Button>
              <Button size="sm" variant="outline" disabled={exportMut.isPending} onClick={() => exportMut.mutate("tally_payroll_xml")}>
                <i className="ph ph-file-code mr-1.5" />TallyPrime XML
              </Button>
              <Button size="sm" variant="outline" disabled={exportMut.isPending} onClick={() => exportMut.mutate("zoho_books_csv")}>
                <ExcelIcon className="size-3.5 mr-1.5" />Zoho Books CSV
              </Button>
              <Button size="sm" variant="outline" disabled={exportMut.isPending} onClick={() => exportMut.mutate("chatops_test")}>
                <i className="ph ph-chat-teardrop-dots mr-1.5" />Slack/Teams Card
              </Button>
            </div>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>Activate the <code>enterprise-integrations</code> add-on from the App Marketplace to unlock SSO, Bank H2H, and accounting exports.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : isLoading ? (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs"><CardContent className="p-8 text-center text-muted-foreground text-sm">Loading enterprise connectors...</CardContent></Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {integrations.map((conn) => (
              <Card key={conn.integrationKey} className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-foreground">{conn.displayName}</p>
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground mt-0.5">{conn.category}</p>
                    </div>
                    <Badge variant={conn.status === "configured" ? "success" : "info"}>{conn.status}</Badge>
                  </div>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      toggleMut.mutate({
                        key: conn.integrationKey,
                        status: conn.status === "configured" ? "sandbox" : "configured",
                      })
                    }
                  >
                    {conn.status === "configured" ? "Switch to Sandbox" : "Mark Active"}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>

          {selectedJob && (
            <Card className="border border-primary/30 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm font-semibold">Live Export Preview — {selectedJob.exportType} ({selectedJob.periodLabel})</CardTitle>
                    <CardDescription className="text-xs">{selectedJob.recordCount} employees • Total INR {Number(selectedJob.totalAmountInr || 0).toLocaleString("en-IN")}</CardDescription>
                  </div>
                  <Button size="xs" variant="primary" onClick={() => copyPayload(selectedJob.payloadPreview)}>Copy Payload</Button>
                </div>
              </CardHeader>
              <CardContent>
                <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 text-[11px] overflow-x-auto max-h-64">
                  {selectedJob.payloadPreview}
                </pre>
              </CardContent>
            </Card>
          )}

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader><CardTitle className="text-base font-semibold">Recent Export &amp; Sync Jobs</CardTitle></CardHeader>
            <CardContent>
              {jobs.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">Click any export button above to generate live Bank H2H, Tally XML, or Zoho Books payroll files.</p>
              ) : (
                <div className="space-y-2">
                  {jobs.map((j) => (
                    <div key={j.id} className="p-3 rounded-lg border border-border/80 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-foreground">{j.exportType}</span>
                        <span className="text-muted-foreground"> • {j.periodLabel} • {j.recordCount} rows • INR {Number(j.totalAmountInr).toLocaleString("en-IN")}</span>
                      </div>
                      <Button size="xs" variant="outline" onClick={() => setSelectedJob(j)}>Inspect</Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
