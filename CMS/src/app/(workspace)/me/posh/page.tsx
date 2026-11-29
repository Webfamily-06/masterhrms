"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { toast } from "sonner";

export default function MePoshReportingPage() {
  const queryClient = useQueryClient();
  const [respondentName, setRespondentName] = useState("");
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().split("T")[0]);
  const [summary, setSummary] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [conciliationRequested, setConciliationRequested] = useState(false);

  const { data: poshRes, isLoading, error } = useQuery<any>({
    queryKey: ["me-posh-cases"],
    queryFn: async () => {
      const res: any = await api.get("/me/posh/my-cases");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const iccMembers: any[] = Array.isArray(poshRes?.iccMembers) ? poshRes.iccMembers : [];
  const myCases: any[] = Array.isArray(poshRes?.myCases) ? poshRes.myCases : [];

  const lodgeMut = useMutation({
    mutationFn: async () =>
      api.post("/me/posh/cases", {
        respondentName,
        incidentDate,
        summary,
        isAnonymous,
        conciliationRequested,
      }),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      toast.success(`Confidential case ${data.caseRecord?.caseCode || ""} lodged with ICC (90-day statutory SLA active).`);
      setRespondentName("");
      setSummary("");
      queryClient.invalidateQueries({ queryKey: ["me-posh-cases"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to submit complaint."),
  });

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Confidential POSH / Safe Workplace Portal"
        description="Lodge a strictly confidential complaint under the POSH Act, 2013 directly to the Internal Complaints Committee (ICC) and track the 90-day statutory inquiry timeline."
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>The <code>posh-compliance</code> add-on is not enabled for your organization yet.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Lodge Confidential POSH Complaint</CardTitle>
              <CardDescription className="text-xs">Protected under Section 16 confidentiality provisions of the POSH Act, 2013.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className="text-xs font-medium block mb-1">Respondent Name / Role</label><input value={respondentName} onChange={(e) => setRespondentName(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium block mb-1">Incident Date</label><input type="date" value={incidentDate} onChange={(e) => setIncidentDate(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Incident Description</label>
                <textarea rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Describe the incident clearly with dates, location, and any witnesses..." className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-2"><input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} /> Mask my identity in summary tables</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={conciliationRequested} onChange={(e) => setConciliationRequested(e.target.checked)} /> Request Section 10 Conciliation first</label>
              </div>
              <Button variant="primary" disabled={!respondentName.trim() || !summary.trim() || lodgeMut.isPending} onClick={() => lodgeMut.mutate()}>
                <i className="ph ph-lock-simple mr-1.5" />
                Submit Confidentially to ICC
              </Button>
            </CardContent>
          </Card>

          <div className="lg:col-span-5 space-y-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader><CardTitle className="text-base font-semibold">Internal Complaints Committee (ICC)</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {isLoading ? (
                  <p className="text-xs text-muted-foreground">Loading ICC directory...</p>
                ) : iccMembers.length === 0 ? (
                  <p className="text-xs text-muted-foreground">ICC members are being configured by HR.</p>
                ) : (
                  iccMembers.map((m) => (
                    <div key={m.id} className="p-2.5 rounded-lg bg-muted/40 flex items-center justify-between text-xs">
                      <div><p className="font-semibold text-foreground">{m.fullName}</p><p className="text-[11px] text-muted-foreground">{m.email}</p></div>
                      <Badge variant="soft" className="capitalize">{String(m.iccRole).replace(/_/g, " ")}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader><CardTitle className="text-base font-semibold">My Submitted Cases</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {myCases.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No cases submitted.</p>
                ) : (
                  myCases.map((c) => (
                    <div key={c.id} className="p-3 rounded-lg border border-border/80 flex items-center justify-between text-xs">
                      <div><p className="font-mono font-semibold">{c.caseCode}</p><p className="text-muted-foreground">{c.sla?.daysRemaining}d remaining in 90-day SLA</p></div>
                      <Badge variant={c.status === "closed" ? "success" : "info"}>{c.status}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
