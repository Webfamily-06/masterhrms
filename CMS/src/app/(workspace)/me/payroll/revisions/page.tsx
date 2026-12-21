"use client";

import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { PdfIcon } from "@/components/ui/document-export-icons";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { sanitizeHtml, escapeHtml } from "@/lib/html-sanitizer";

function formatInr(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  return `INR ${num.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

function formatDate(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

const ARREAR_STATUS: Record<string, { label: string; variant: "warning" | "info" | "success" | "soft" }> = {
  pending: { label: "Queued for Next Payroll", variant: "warning" },
  included_in_run: { label: "Included in Payroll Run", variant: "info" },
  paid: { label: "Disbursed", variant: "success" },
};

export default function MySalaryRevisionsPage() {
  const queryClient = useQueryClient();
  const [viewingLetter, setViewingLetter] = useState<{ letter: any; revision: any } | null>(null);

  const { data: revRes, isLoading, error } = useQuery<any>({
    queryKey: ["me-compensation-revisions"],
    queryFn: async () => {
      const res: any = await api.get("/me/compensation/my-revisions");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const revisions: any[] = Array.isArray(revRes?.revisions) ? revRes.revisions : [];
  const arrears: any[] = Array.isArray(revRes?.arrears) ? revRes.arrears : [];
  const letters: any[] = Array.isArray(revRes?.letters) ? revRes.letters : [];

  const lettersById = useMemo(() => {
    const map = new Map<string, any>();
    for (const l of letters) {
      if (l?.id) map.set(l.id, l);
    }
    return map;
  }, [letters]);

  const latestRevision = revisions[0] || null;
  const pendingEsignCount = revisions.filter((r) => r.esignStatus !== "sandbox_signed" && r.esignStatus !== "signed").length;
  const totalArrearsAmount = arrears.reduce((sum, a) => sum + Number(a.totalArrearAmount || 0), 0);
  const pendingArrearsAmount = arrears
    .filter((a) => a.status !== "paid")
    .reduce((sum, a) => sum + Number(a.totalArrearAmount || 0), 0);

  const esignMut = useMutation({
    mutationFn: async (proposalId: string) => api.post(`/me/compensation/revisions/${proposalId}/esign`, {}),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      toast.success(data.message || "Salary revision letter acknowledged via Sandbox e-Sign.");
      setViewingLetter(null);
      queryClient.invalidateQueries({ queryKey: ["me-compensation-revisions"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to e-sign revision letter."),
  });

  const handlePrintLetter = () => {
    if (!viewingLetter?.letter?.contentHtml) return;
    const win = window.open("", "_blank", "width=840,height=920");
    if (!win) return;
    const safeTitle = escapeHtml(viewingLetter.letter.title || "Salary Revision Letter");
    const safeHtml = sanitizeHtml(viewingLetter.letter.contentHtml);
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${safeTitle}</title>
          <style>body { padding: 32px; color: #0f172a; font-family: "Public Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }</style>
        </head>
        <body>${safeHtml}</body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Salary Revisions & Retroactive Arrears"
        description="Review applied increment cycles, inspect your official revision letters, sign via the Sandbox e-Sign adapter, and track auto-queued payroll arrears."
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <i className="ph ph-lock-key text-lg mt-0.5" />
              <div>
                <p className="font-semibold">Enterprise Compensation &amp; Increment Cycle Add-on Required</p>
                <p className="text-xs opacity-90">
                  Your organization has not activated the <code>compensation-planning</code> add-on yet. Ask your Tenant Admin to enable it from the App Marketplace.
                </p>
              </div>
            </div>
            <Link href="/tenant/addon">
              <Button variant="primary" size="sm">
                <i className="ph ph-storefront mr-1.5" />
                Open Marketplace
              </Button>
            </Link>
          </div>
        </Alert>
      ) : (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Latest Revised CTC</p>
                  <p className="text-xl font-bold text-foreground mt-1">
                    {latestRevision ? formatInr(latestRevision.proposedAnnualCtc) : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {latestRevision ? `Effective ${formatDate(latestRevision.effectiveDate)}` : "No applied revisions yet"}
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <i className="ph ph-currency-inr text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Latest Increment</p>
                  <p className="text-xl font-bold text-emerald-600 mt-1">
                    {latestRevision ? `+${Number(latestRevision.proposedHikePct || 0).toFixed(1)}%` : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {revisions.length} applied cycle(s)
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <i className="ph ph-trend-up text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Pending e-Sign</p>
                  <p className="text-xl font-bold text-foreground mt-1">{pendingEsignCount}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Sandbox adapter: <code>sandbox_esign_v1</code>
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                  <i className="ph ph-signature text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Retroactive Arrears</p>
                  <p className="text-xl font-bold text-foreground mt-1">{formatInr(totalArrearsAmount)}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {pendingArrearsAmount > 0 ? `${formatInr(pendingArrearsAmount)} pending payout` : "All arrears settled"}
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
                  <i className="ph ph-clock-counter-clockwise text-xl" />
                </div>
              </CardContent>
            </Card>
          </div>

          {isLoading ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-8 text-center text-muted-foreground">
                <i className="ph ph-spinner animate-spin text-2xl mb-2" />
                <p className="text-sm">Loading salary revisions and arrears...</p>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Applied Salary Revisions */}
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">Salary Revision History &amp; Official Letters</CardTitle>
                  <CardDescription className="text-xs">
                    Each applied revision automatically updates your salary structure, validates India Code on Wages 50% compliance, and issues an e-signable letter.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {revisions.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <i className="ph ph-file-text text-3xl mb-2 opacity-60" />
                      <p className="font-medium text-foreground">No Applied Salary Revisions Yet</p>
                      <p className="text-xs mt-1">
                        Once HR finalizes and applies a compensation cycle, your revision letter will appear here.
                      </p>
                    </div>
                  ) : (
                    revisions.map((rev) => {
                      const isSigned = rev.esignStatus === "sandbox_signed" || rev.esignStatus === "signed";
                      const matchedLetter = rev.revisionLetterId
                        ? lettersById.get(rev.revisionLetterId)
                        : letters[0] || null;

                      return (
                        <div
                          key={rev.id}
                          className="p-4 rounded-xl border border-border/80 bg-muted/20 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-foreground">
                                {rev.compCycle?.name || "Compensation Revision"}
                              </span>
                              {rev.compCycle?.code && <Badge variant="soft">{rev.compCycle.code}</Badge>}
                              <Badge variant="success">+{Number(rev.proposedHikePct || 0).toFixed(1)}% Hike</Badge>
                              {rev.promotionDesignation?.name && (
                                <Badge variant="purple">
                                  <i className="ph ph-arrow-fat-up mr-1" />
                                  Promoted: {rev.promotionDesignation.name}
                                </Badge>
                              )}
                              {isSigned ? (
                                <Badge variant="success">
                                  <i className="ph ph-seal-check mr-1" />
                                  Signed ({formatDate(rev.esignSignedAt)})
                                </Badge>
                              ) : (
                                <Badge variant="warning">Pending e-Sign</Badge>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                              <span>
                                Previous CTC: <strong className="text-foreground">{formatInr(rev.currentAnnualCtc)}</strong>
                              </span>
                              <span>
                                Revised CTC: <strong className="text-primary">{formatInr(rev.proposedAnnualCtc)}</strong>
                              </span>
                              <span>
                                Effective: <strong className="text-foreground">{formatDate(rev.effectiveDate)}</strong>
                              </span>
                              {Number(rev.lumpSumBonus || 0) > 0 && (
                                <span>
                                  One-Time Bonus: <strong className="text-emerald-600">{formatInr(rev.lumpSumBonus)}</strong>
                                </span>
                              )}
                              {rev.labourCode50PctCompliant !== false && (
                                <span className="text-emerald-600">
                                  <i className="ph ph-shield-check mr-1" />
                                  Code on Wages 50% Verified
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {matchedLetter && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setViewingLetter({ letter: matchedLetter, revision: rev })}
                              >
                                <i className="ph ph-file-text mr-1.5" />
                                View Letter
                              </Button>
                            )}
                            {!isSigned && (
                              <Button
                                size="sm"
                                variant="primary"
                                disabled={esignMut.isPending}
                                onClick={() => esignMut.mutate(rev.id)}
                              >
                                <i className="ph ph-signature mr-1.5" />
                                {esignMut.isPending ? "Signing..." : "Acknowledge & e-Sign"}
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>

              {/* Personal Retroactive Arrears Table */}
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">Retroactive Payroll Arrears</CardTitle>
                  <CardDescription className="text-xs">
                    Back-dated salary revisions automatically calculate prorated arrears and inject them into the next monthly payroll run.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {arrears.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6">
                      No retroactive payroll arrears entries recorded.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-border/80 rounded-lg">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border/80">
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Arrear Period</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Months</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Monthly Diff</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Total Arrear</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Payroll Status</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Remarks</th>
                          </tr>
                        </thead>
                        <tbody>
                          {arrears.map((arr) => {
                            const statusMeta = ARREAR_STATUS[arr.status] || { label: arr.status, variant: "soft" as const };
                            return (
                              <tr key={arr.id} className="border-b border-border/60 hover:bg-muted/40 transition-colors">
                                <td className="p-3 text-xs font-medium text-foreground">
                                  {formatDate(arr.effectiveFrom)} – {formatDate(arr.effectiveTo)}
                                </td>
                                <td className="p-3 text-right text-xs">{Number(arr.monthsCount || 0).toFixed(2)}</td>
                                <td className="p-3 text-right text-xs">{formatInr(arr.monthlyDiffAmount)}</td>
                                <td className="p-3 text-right font-semibold text-foreground">
                                  {formatInr(arr.totalArrearAmount)}
                                </td>
                                <td className="p-3">
                                  <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                                  {arr.paidAt && (
                                    <span className="block text-[11px] text-muted-foreground mt-0.5">
                                      Paid {formatDate(arr.paidAt)}
                                    </span>
                                  )}
                                </td>
                                <td className="p-3 text-xs text-muted-foreground">{arr.remarks || "—"}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </>
      )}

      {/* Revision Letter Viewer & Sandbox e-Sign Modal */}
      <Dialog open={Boolean(viewingLetter)} onOpenChange={(open) => !open && setViewingLetter(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{viewingLetter?.letter?.title || "Salary Revision Letter"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Issued: {formatDate(viewingLetter?.letter?.issuedAt)}</span>
              <span>Adapter: Sandbox e-Sign (<code>sandbox_esign_v1</code>)</span>
            </div>
            <div
              className="rounded-lg border border-border bg-background p-5 text-sm max-h-[60vh] overflow-y-auto prose prose-sm dark:prose-invert max-w-none"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(viewingLetter?.letter?.contentHtml || "") }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handlePrintLetter}>
              <PdfIcon className="size-4 mr-1.5" />
              Print / Save PDF
            </Button>
            {viewingLetter?.revision &&
              viewingLetter.revision.esignStatus !== "sandbox_signed" &&
              viewingLetter.revision.esignStatus !== "signed" && (
                <Button
                  variant="primary"
                  disabled={esignMut.isPending}
                  onClick={() => esignMut.mutate(viewingLetter.revision.id)}
                >
                  <i className="ph ph-signature mr-1.5" />
                  {esignMut.isPending ? "Signing..." : "Acknowledge & e-Sign"}
                </Button>
              )}
            <Button variant="ghost" onClick={() => setViewingLetter(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
